import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

TOOLS = Path(__file__).resolve().parent
WORKSPACE = TOOLS.parent
GAME = WORKSPACE.parent
RELEASE_NAME = "Mobile_Murder_Mystery_zh-CN_External.zip"
GAME_BUILD = "24601719"
LANGUAGE = "Chinese(Simplified)"
LANGUAGE_TABLE = "data/Languages.tsv"
PLUGIN_CONFIG = "js/plugins.js"
FONT_PLUGIN = "js/plugins/MMM_ZhCNFonts.js"
SAVE_PLUGIN = "js/plugins/MMM_ZhCNSaves.js"
TRANSLATED_FIELDS = {"name", "description", "message1", "message2", "message3", "message4"}
FONT_FALLBACKS = ["Microsoft YaHei", "PingFang SC", "SimHei"]


def load_patch_files():
    entries = {}
    names = set()
    for line in (TOOLS / "patch-files.txt").read_text(encoding="utf-8-sig").splitlines():
        name = line.strip()
        if not name or name.startswith("#"):
            continue
        path = PurePosixPath(name)
        if (
            len(path.parts) < 2
            or path.parts[0] not in {"data", "fonts", "js"}
            or path.as_posix() != name
            or ".." in path.parts
            or "\\" in name
            or ":" in name
        ):
            raise ValueError(f"清单路径无效：{name}")
        if name.casefold() in names:
            raise ValueError(f"清单路径重复：{name}")
        names.add(name.casefold())
        source = (GAME / name).resolve()
        if not source.is_relative_to(GAME):
            raise ValueError(f"文件路径超出游戏目录：{name}")
        if not source.is_file():
            raise ValueError(f"找不到待打包文件：{name}")
        entries[name] = source.read_bytes()
    return entries


def validate_language_table(data):
    lines = data.decode("utf-8-sig").splitlines()
    if len(lines) < 2:
        raise ValueError("Languages.tsv 缺少语言数据")
    header = lines[0].split("\t")
    if header[0] != "Key" or header.count(LANGUAGE) != 1:
        raise ValueError(f"Languages.tsv 表头应包含 Key 和唯一的 {LANGUAGE} 列")
    chinese_column = header.index(LANGUAGE)
    keys = set()
    for number, line in enumerate(lines[1:], start=2):
        if not line.strip():
            continue
        cells = line.split("\t")
        if len(cells) != len(header):
            raise ValueError(f"Languages.tsv 第 {number} 行列数有误")
        key = cells[0].strip()
        if not key or key in keys:
            raise ValueError(f"Languages.tsv 第 {number} 行的键为空或重复：{key}")
        if not cells[chinese_column].strip():
            raise ValueError(f"Languages.tsv 第 {number} 行缺少中文译文：{key}")
        keys.add(key)
    if not keys:
        raise ValueError("Languages.tsv 缺少文本行")
    return len(keys)


def validate_plugin_config(data):
    plugins = parse_plugins(data)
    plugin = next((item for item in plugins if item["name"] == "VisuMZ_1_MessageCore"), None)
    if not plugin or not plugin["status"]:
        raise ValueError("js/plugins.js 中的 Message Core 未启用")
    localization = json.loads(plugin["parameters"]["Localization:struct"])
    languages = json.loads(localization["Languages:arraystr"])
    if (
        localization["Enable:eval"] != "true"
        or localization["LangFiletype:str"] != "tsv"
        or localization["TsvFilename:str"] != "Languages.tsv"
        or LANGUAGE not in languages
    ):
        raise ValueError("Message Core 应启用 Languages.tsv 并支持简体中文")


def parse_plugins(data):
    text = data.decode("utf-8-sig")
    _, marker, declaration = text.partition("var $plugins")
    assignment, separator, contents = declaration.lstrip().partition("=")
    if not marker or not separator or assignment.strip():
        raise ValueError("js/plugins.js 缺少有效的 $plugins 声明")
    return json.loads(contents.strip().removesuffix(";"))


def validate_plugin_delta(original, patched):
    plugins = parse_plugins(original)
    message = next(item for item in plugins if item["name"] == "VisuMZ_1_MessageCore")
    parameters = message["parameters"]
    localization = json.loads(parameters["Localization:struct"])
    languages = json.loads(localization["Languages:arraystr"])
    localization["DefaultLocale:str"] = LANGUAGE
    localization["Languages:arraystr"] = json.dumps([*languages, LANGUAGE], separators=(",", ":"))
    updated = parse_plugins(patched)
    expected = next(item for item in updated if item["name"] == "VisuMZ_1_MessageCore")
    if localization != json.loads(expected["parameters"]["Localization:struct"]):
        raise ValueError("游戏插件配置包含未列入启动脚本的本地化改动")
    parameters["Localization:struct"] = expected["parameters"]["Localization:struct"]
    plugins.append({
        "name": "MMM_ZhCNFonts", "status": True,
        "description": "Simplified Chinese font choices", "parameters": {},
    })
    if plugins != updated:
        raise ValueError("游戏插件配置包含未列入启动脚本的改动")


def language_translations(original, patched):
    def rows(data):
        return [line.split("\t") for line in data.decode("utf-8-sig").splitlines() if line.strip()]

    old_header, *old_rows = rows(original)
    new_header, *new_rows = rows(patched)
    if new_header != [*old_header, LANGUAGE] or [row[0] for row in old_rows] != [row[0] for row in new_rows]:
        raise ValueError("语言表的原版列和键应与本地备份对应")
    return {row[0]: row[-1] for row in new_rows}


def json_changes(before, after, path=()):
    if before == after:
        return
    if isinstance(before, dict) and isinstance(after, dict) and before.keys() == after.keys():
        for key in before:
            yield from json_changes(before[key], after[key], (*path, key))
    elif isinstance(before, list) and isinstance(after, list) and len(before) == len(after):
        for index, (old, new) in enumerate(zip(before, after)):
            yield from json_changes(old, new, (*path, index))
    else:
        yield path, before, after


def database_translations(name, original, patched, translations):
    changes = []
    for path, before, after in json_changes(json.loads(original), json.loads(patched)):
        if name == "data/System.json" and path == ("advanced", "fallbackFonts"):
            expected = before.removesuffix(", sans-serif") + ", " + ", ".join(FONT_FALLBACKS) + ", sans-serif"
            if after == expected:
                continue
        if isinstance(before, str) and isinstance(after, str):
            reference = re.fullmatch(r"\\tl\{([^{}]+)\}", after)
            if name == "data/Map001.json" and reference and reference[1] in translations:
                changes.append({"path": path, "languageKey": reference[1]})
                continue
            if path and path[-1] in TRANSLATED_FIELDS and re.search(r"[\u3400-\u9fff]", after):
                changes.append({"path": path, "text": after})
                continue
        raise ValueError(f"{name} 包含非译文字段或未定义的本地化改动：{path}")
    return changes


def write_zip(destination, entries):
    with ZipFile(destination, mode="w", compression=ZIP_DEFLATED) as archive:
        for name, data in entries.items():
            if name.endswith((".command", ".sh")):
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100755 << 16
                archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
            else:
                archive.writestr(name, data)
    with ZipFile(destination) as archive:
        if archive.namelist() != list(entries) or archive.testzip() is not None:
            raise ValueError("ZIP 内容校验失败")


def make_release(entries):
    base = TOOLS / "backup_original"
    translations = language_translations((base / LANGUAGE_TABLE).read_bytes(), entries[LANGUAGE_TABLE])
    validate_plugin_delta((base / PLUGIN_CONFIG).read_bytes(), entries[PLUGIN_CONFIG])
    files, assets, database = [], [], {}
    packaged_assets = {}
    for name, data in entries.items():
        path = PurePosixPath(name)
        font = path.parts[:2] == ("fonts", "zh-CN") and len(path.parts) == 3 and path.suffix in {".woff2", ".ttf"}
        license_file = path.parts[:3] == ("fonts", "zh-CN", "licenses") and path.suffix == ".txt"
        if name == FONT_PLUGIN or font or license_file:
            assets.append({"path": name, "sha256": hashlib.sha256(data).hexdigest()})
            packaged_assets[f"patch/{name}"] = data
            continue
        original = (base / name).read_bytes()
        if name.endswith(".json") and name.startswith("data/"):
            changes = database_translations(name, original, data, translations)
            if changes:
                database[name] = changes
        elif name not in {LANGUAGE_TABLE, PLUGIN_CONFIG}:
            raise ValueError(f"发布包不支持携带完整游戏文件：{name}")
        files.append({
            "path": name,
            "original": hashlib.sha256(original).hexdigest(),
            "patched": hashlib.sha256(data).hexdigest(),
            "normalized": [
                hashlib.sha256(version.decode("utf-8-sig").replace("\r\n", "\n").encode("utf-8")).hexdigest()
                for version in (original, data)
            ],
        })
    save_plugin = (TOOLS / PurePosixPath(SAVE_PLUGIN).name).read_bytes()
    assets.append({"path": SAVE_PLUGIN, "sha256": hashlib.sha256(save_plugin).hexdigest()})
    packaged_assets[f"patch/{SAVE_PLUGIN}"] = save_plugin
    batch = (TOOLS / "launch.cmd").read_text(encoding="ascii").replace("\n", "\r\n")
    script = (TOOLS / "launch.ps1").read_text(encoding="utf-8-sig")
    unix_launcher = (TOOLS / "launch_unix.py").read_bytes()
    unix_wrapper = (TOOLS / "launch_unix.sh").read_text(encoding="utf-8").encode("utf-8")
    delta = json.dumps({"languages": translations, "database": database}, ensure_ascii=False, indent=2).encode("utf-8")
    manifest = {
        "build": GAME_BUILD,
        "launcher": hashlib.sha256(script.encode("utf-8")).hexdigest(),
        "unixLauncher": hashlib.sha256(unix_launcher).hexdigest(),
        "translations": hashlib.sha256(delta).hexdigest(),
        "files": files,
        "assets": assets,
    }
    return {
        "README.md": (WORKSPACE / "README.md").read_bytes(),
        "启动中文版.cmd": batch.encode("ascii"),
        "启动中文版.command": unix_wrapper,
        "启动中文版.sh": unix_wrapper,
        "patch/launch.ps1": script.encode("utf-8-sig"),
        "patch/launch_unix.py": unix_launcher,
        "patch/manifest.json": json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"),
        "patch/translations.json": delta,
        **packaged_assets,
    }


def build_patch():
    if not (GAME / "Game.exe").is_file():
        raise ValueError(f"请将汉化工作目录放在含 Game.exe 的游戏目录下：{GAME}")

    entries = load_patch_files()
    for required in (LANGUAGE_TABLE, PLUGIN_CONFIG):
        if required not in entries:
            raise ValueError(f"打包清单缺少：{required}")
    language_rows = validate_language_table(entries[LANGUAGE_TABLE])
    validate_plugin_config(entries[PLUGIN_CONFIG])
    for name, data in entries.items():
        if name.endswith(".json"):
            try:
                json.loads(data.decode("utf-8-sig"))
            except ValueError as error:
                raise ValueError(f"{name} 无法解析：{error}") from error

    release = WORKSPACE / RELEASE_NAME
    with tempfile.TemporaryDirectory(prefix=".patch-", dir=WORKSPACE) as temporary:
        staging = Path(temporary) / RELEASE_NAME
        write_zip(staging, make_release(entries))
        os.replace(staging, release)

    print(f"打包完成：{len(entries)} 个游戏文件，{language_rows} 条简体中文译文")
    print(release)


if __name__ == "__main__":
    try:
        build_patch()
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"打包失败：{error}", file=sys.stderr)
        sys.exit(1)
