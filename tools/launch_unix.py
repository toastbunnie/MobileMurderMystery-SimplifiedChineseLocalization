import argparse
import hashlib
import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PATCH = Path(__file__).resolve().parent
MAC = sys.platform == "darwin"
TITLE = "Mobile Murder Mystery"
APP_ID = "4036110"
STATE_NAME = "MobileMurderMystery-zh-CN"
LOCALE = "Chinese(Simplified)"
JSON_PATTERN = re.compile(r"(\bvar\s+\$plugins\s*=\s*)(\[.*\])\s*;\s*\Z", re.S)


def game_data(path):
    if MAC:
        resources = path / "Game.app/Contents/Resources"
        for candidate in (resources / "app.nw", resources / "package.nw", resources):
            if (candidate / "package.json").is_file():
                return candidate
        return resources / "app.nw"
    app = path / "package.nw"
    return app if app.is_dir() else path


def valid_game(path):
    data = game_data(path)
    executable = path / ("Game.app" if MAC else "nw")
    try:
        package = json.loads((data / "package.json").read_bytes())
        return executable.exists() and package["window"]["title"] == TITLE
    except (OSError, ValueError, KeyError, TypeError):
        return False


def find_game():
    for candidate in PATCH.parents:
        if valid_game(candidate):
            return candidate
    home = Path.home()
    base = [home / "Library/Application Support/Steam"] if MAC else [
        home / ".local/share/Steam", home / ".steam/steam", home / ".steam/root",
        home / ".var/app/com.valvesoftware.Steam/.local/share/Steam",
    ]
    libraries = list(base)
    for steam in base:
        vdf = steam / "steamapps/libraryfolders.vdf"
        if vdf.is_file():
            for library in re.findall(r'"path"\s+"([^"]+)"', vdf.read_text(encoding="utf-8")):
                libraries.append(Path(library.replace("\\\\", "\\")))
    for library in libraries:
        candidate = library / "steamapps/common" / TITLE
        if valid_game(candidate):
            return candidate
    if MAC:
        result = subprocess.run(["osascript", "-e", 'POSIX path of (choose folder with prompt "请选择 Steam 中 Mobile Murder Mystery 的游戏文件夹")'],
                                capture_output=True, text=True)
        return Path(result.stdout.strip()) if result.returncode == 0 else None
    if shutil.which("zenity") and (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        result = subprocess.run(["zenity", "--file-selection", "--directory", "--title=选择 Mobile Murder Mystery 游戏目录"],
                                capture_output=True, text=True)
        return Path(result.stdout.strip()) if result.returncode == 0 else None
    return None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_game(game, data, manifest):
    steamapps = game.parent.parent
    acf = steamapps / f"appmanifest_{APP_ID}.acf"
    if game.parent.name == "common" and acf.is_file():
        build = re.search(r'"buildid"\s+"(\d+)"', acf.read_text(encoding="utf-8"))
        if build and build[1] != manifest["build"]:
            raise ValueError(f"补丁适用于 Steam Build {manifest['build']}，当前是 {build[1]}。")
    for entry in manifest["files"]:
        content = (data / entry["path"]).read_bytes()
        normalized = content.decode("utf-8-sig").replace("\r\n", "\n").encode("utf-8")
        if sha(content) not in (entry["original"], entry["patched"]) and sha(normalized) not in entry["normalized"]:
            raise ValueError(f"游戏文件与测试版本不符：{entry['path']}。请在 Steam 验证游戏文件完整性。")


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def apply_delta(data, manifest, delta):
    for asset in manifest["assets"]:
        name = asset["path"]
        payload = (PATCH / name).read_bytes()
        if sha(payload) != asset["sha256"]:
            raise ValueError(f"补丁文件校验失败：{name}")
        target = data / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)

    table = data / "data/Languages.tsv"
    rows = table.read_text(encoding="utf-8-sig").splitlines()
    header = rows[0].split("\t")
    column = header.index(LOCALE) if LOCALE in header else len(header)
    if column == len(header):
        header.append(LOCALE)
    rows[0] = "\t".join(header)
    for index, row in enumerate(rows[1:], 1):
        if row.strip():
            cells = row.split("\t")
            cells[column:column + 1] = [delta["languages"][cells[0]]]
            rows[index] = "\t".join(cells)
    table.write_bytes(("\n".join(rows) + "\n").encode("utf-8"))

    for name, edits in delta["database"].items():
        path = data / name
        content = json.loads(path.read_bytes())
        for edit in edits:
            node = content
            for part in edit["path"][:-1]:
                node = node[part]
            node[edit["path"][-1]] = edit["text"] if "text" in edit else "\\tl{" + edit["languageKey"] + "}"
        write_json(path, content)

    system = data / "data/System.json"
    content = json.loads(system.read_bytes())
    advanced = content["advanced"]
    if "Microsoft YaHei" not in advanced["fallbackFonts"]:
        advanced["fallbackFonts"] = advanced["fallbackFonts"].replace(
            ", sans-serif", ", Microsoft YaHei, PingFang SC, SimHei, sans-serif")
        write_json(system, content)

    path = data / "js/plugins.js"
    code = path.read_text(encoding="utf-8-sig")
    match = JSON_PATTERN.search(code)
    if not match:
        raise ValueError("无法读取游戏插件配置。")
    plugins = json.loads(match[2])
    message = next(plugin for plugin in plugins if plugin["name"] == "VisuMZ_1_MessageCore")
    params = message["parameters"]
    config = json.loads(params["Localization:struct"])
    languages = json.loads(config["Languages:arraystr"])
    if LOCALE not in languages:
        languages.append(LOCALE)
    config["Languages:arraystr"] = json.dumps(languages)
    config["DefaultLocale:str"] = LOCALE
    params["Localization:struct"] = json.dumps(config, ensure_ascii=False)
    for name in ("MMM_ZhCNFonts", "MMM_ZhCNSaves"):
        if not any(plugin["name"] == name for plugin in plugins):
            plugins.append({"name": name, "status": True, "description": "", "parameters": {}})
    path.write_text(code[:match.end(1)] + json.dumps(plugins, ensure_ascii=False) + ";\n", encoding="utf-8")

    package = data / "package.json"
    content = json.loads(package.read_bytes())
    content["name"] = "mobile-murder-mystery-zh-cn"
    content["window"]["title"] = TITLE + " - 简体中文"
    write_json(package, content)


def mac_executable(game):
    bundle = game / "Game.app"
    plist = plistlib.loads((bundle / "Contents/Info.plist").read_bytes())
    return bundle / "Contents/MacOS" / plist["CFBundleExecutable"]


def original_is_running(executable):
    if not MAC and Path("/proc").is_dir():
        for process in Path("/proc").iterdir():
            if process.name.isdecimal():
                try:
                    if (process / "exe").readlink() == executable:
                        return True
                except OSError:
                    pass
        return False
    processes = subprocess.run(["ps", "-axww", "-o", "command="], capture_output=True, text=True, check=True)
    name = str(executable)
    return any(line.strip() == name or line.strip().startswith(name + " ") for line in processes.stdout.splitlines())


def prepare(game, runtime, manifest, delta):
    if runtime.exists():
        return
    print("正在准备独立运行目录，首次启动需要一点时间…", flush=True)
    runtime.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".building-", dir=runtime.parent) as tmp:
        staging = Path(tmp) / "game"
        staging.mkdir()
        if MAC:
            subprocess.run(["ditto", str(game / "Game.app"), str(staging / "Game.app")], check=True)
            copied = game_data(staging)
            if not copied.resolve().is_relative_to(staging.resolve()):
                raise ValueError("游戏资源链接指向应用包以外的目录。")
            for name in ("data", "fonts", "js", "package.json"):
                folder = copied / name
                if folder.is_symlink():
                    source = folder.resolve()
                    folder.unlink()
                    if source.is_dir():
                        shutil.copytree(source, folder)
                    else:
                        shutil.copy2(source, folder)
                elif folder.is_dir():
                    for entry in folder.rglob("*"):
                        if entry.is_symlink():
                            raise ValueError(f"游戏数据目录含有外部链接：{entry.name}")
            copied_save = copied / "save"
            if copied_save.is_symlink():
                copied_save.unlink()
            elif copied_save.is_dir():
                shutil.rmtree(copied_save)
        else:
            source_data = game_data(game)
            for item in game.iterdir():
                target = staging / item.name
                if item == source_data and item != game:
                    target.mkdir()
                elif item.name in {"data", "fonts", "js", "package.json", "save"}:
                    continue
                elif item.is_dir() or item.name != "nw":
                    target.symlink_to(item, target_is_directory=item.is_dir())
                else:
                    shutil.copy2(item, target)
            dest_data = game_data(staging)
            for item in source_data.iterdir():
                target = dest_data / item.name
                if target.exists() or target.is_symlink() or item.name == "save":
                    continue
                if item.name in {"data", "fonts", "js"}:
                    shutil.copytree(item, target)
                elif item.name == "package.json":
                    shutil.copy2(item, target)
                else:
                    target.symlink_to(item, target_is_directory=item.is_dir())
        apply_delta(game_data(staging), manifest, delta)
        if MAC:
            subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(staging / "Game.app")], check=True)
        try:
            staging.rename(runtime)
        except OSError:
            if not runtime.is_dir():
                raise


def default_state():
    if MAC:
        return Path.home() / "Library/Application Support" / STATE_NAME
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / STATE_NAME


def original_save(game, data):
    for folder in dict.fromkeys((data / "save", game / "save")):
        if (folder / "global.rmmzsave").is_file() or any(folder.glob("file*.rmmzsave")):
            return folder
    return data / "save"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--game-dir", type=Path)
    parser.add_argument("--data-dir", type=Path, default=default_state())
    parser.add_argument("--prepare-only", action="store_true")
    args = parser.parse_args()
    if not (MAC or sys.platform.startswith("linux")):
        raise ValueError("请选择适用于系统的启动入口。")
    game = args.game_dir or find_game()
    if game is None or not valid_game(game):
        raise ValueError("找不到游戏目录。可用 --game-dir 指定 Steam 游戏目录。")
    game = game.resolve()
    data = game_data(game)
    state = args.data_dir.resolve()
    if state == game or game in state.parents:
        raise ValueError("运行目录须位于 Steam 游戏目录之外。")
    raw_manifest = (PATCH / "manifest.json").read_bytes()
    manifest = json.loads(raw_manifest)
    delta = (PATCH / "translations.json").read_bytes()
    if sha(delta) != manifest["translations"]:
        raise ValueError("译文校验失败。请重新解压发布包。")
    verify_game(game, data, manifest)
    runtime = state / "runtime" / sha(os.fsencode(game) + raw_manifest)[:24]
    prepare(game, runtime, manifest, json.loads(delta))
    if args.prepare_only:
        print(runtime)
        return
    source_executable = mac_executable(game) if MAC else game / "nw"
    if original_is_running(source_executable):
        raise ValueError("请先退出正在运行的 Steam 版游戏，再启动中文版。")
    settings = state / "save"
    settings.mkdir(parents=True, exist_ok=True)
    save = original_save(game, data)
    save.mkdir(parents=True, exist_ok=True)
    environment = dict(os.environ, MMM_ZHCN_SETTINGS_DIR=str(settings),
                       MMM_ZHCN_SHARED_SAVE_DIR=str(save))
    executable = mac_executable(runtime) if MAC else runtime / "nw"
    profile = state / "profile"
    profile.mkdir(parents=True, exist_ok=True)
    os.chdir(executable.parent)
    os.execve(executable, [str(executable), "--user-data-dir=" + str(profile)], environment)


if __name__ == "__main__":
    try:
        if sys.version_info < (3, 9):
            raise ValueError("请使用 Python 3.9 或以上版本。")
        main()
    except (OSError, ValueError, KeyError, StopIteration, subprocess.CalledProcessError) as error:
        print(f"启动失败：{error}", file=sys.stderr)
        sys.exit(1)
