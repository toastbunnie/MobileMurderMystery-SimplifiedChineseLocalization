// Mobile Murder Mystery 简体中文补丁安装器
// 作用：把 files 里的汉化文件装进你自己 Steam 库里的游戏，装之前会备份原版，卸载时还原。
// 补丁包里不含任何游戏本体文件（只有汉化文本、中文字体与字体插件）。
// 本脚本只用 Node 自带功能，不需要额外安装任何东西（Node 本体除外）。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const PATCH_DIR = __dirname;
const FILES_DIR = path.join(PATCH_DIR, 'files');
const BACKUP_NAME = 'zh-CN-backup';
const GAME_FOLDER_NAME = 'Mobile Murder Mystery';
const BUILD_ID = 'Steam Build 24601719';

// 需要替换的游戏文件：[相对路径, 原版 SHA-256, 汉化版 SHA-256]
const FILES = [
  ['data/Actors.json', '7d63b5e31e8d0f8ee47493a8d88968ef4ab1b310f730eb6a38031db502d0539b', '24583e7b009e42fac45d5d5b48fc23d95f4ae3bdc6748f7df47e6b7085c77620'],
  ['data/Armors.json', 'd295e898ee2010cd44a6dbeb93c6c98731cec1662fc7db538114b677a9319722', 'f98d9f55e0a8abc68fecad81e584ee64156159f4fb2bbd19b1874c016955ed40'],
  ['data/Classes.json', '1a398462c39607a8d942a5bcb1d637f6d0388821654cb60e7031276ce9fa0420', 'f22f62d6e6ff4fe8d273f5f923f6f2da261aff0a5c893568f4b404cf66e66c35'],
  ['data/Enemies.json', 'ad3431af018cfa5e5efc2f368fe85ffe52dcee3bf38d1188acab759949b7940e', 'b0d53f7452d9f5fd88cbdf356300508a438c1dbc760d30be4c58f4501a76ddf2'],
  ['data/Items.json', 'de87c256e674b1dd13ee3978554b00ebe9728f8fa79e0429f8fe4a36180f279d', 'f50de7cf1d038c5db699452ef4094d8932ca2cc6deb13b23fd88693c3bc9ab1d'],
  ['data/Map001.json', '14ecb1ba838485cf5bdbb273e3bd57405a72329e54edf24b2a86d5fe40a91dec', '8318eaa9c33a265ee00cf6c4fbfd29870aafbddb9210314b79db8872d3026886'],
  ['data/MapInfos.json', '074d73e4099255a2c7b9b4d4b2d15ea239b78fbe82bb86a7b49ed957ee298a57', '390e45095066b527960355d48a06e7c47c3e9d5e41af5fc410fd2bcff93734b0'],
  ['data/Skills.json', '0f1d7d72b3bca2b3e33dd2976217b49838bb0c51584a821b9df534e7acf11617', '061af9748edb879c9742df6a2e21e98b2fc5332ef5de4bf1e53f1f9710d690d7'],
  ['data/States.json', '837a72b6c2df75d5b0470dc286346714463c0d0a1474fd4ddc3966197e625139', '9e0257433f2beec93460707273e53edcab910cc195a0797d74ddd563c12d31cd'],
  ['data/System.json', '15e233a7ef6fea1ffe5226aac0a99e5aa5421f43a92897ba04af160bc0ae44e0', '3d36dbcc4f32dad96cb4db7cc90c35f64bdad16da9f2b1d49e2f41799c8b2963'],
  ['data/Troops.json', '527ac27df233dc856eaf3418d25ab5cb7cee6be956cac8fed1a927d565d05832', '01af7f7871d14bcfa581f668ff0dc83d63788a47455f1cee6cfe611bf6554925'],
  ['data/Weapons.json', 'a7b4825f17198214a0d94977a8abbe597ac3a5ffd167e41853d5988c46ea59b1', '1c61e2e9ded23e644d057bddab3826e991d36ee4127911d4ba0456e770fee9ed'],
  ['data/Languages.tsv', '45319dddf2573cdc10081813f5f72391f14622bf5bcdbd068f2d4d57cf8b5f11', 'd2680bef0073abe7453449833be9d1d98d88d95547f8585cd608e1662bbcc273'],
  ['js/plugins.js', 'fb7bada729df8e5a653b1f81ed5d9d1763688f6befd4e2e7ee0ca069d85f93c6', 'a468a5c81134c1690307b21243cdf797c8eb8a1a5af4f49500f1084f58e1e440'],
];

// 需要新增的文件（原版游戏里没有，卸载时删除）：[相对路径, SHA-256]
const ADD_FILES = [
  ['js/plugins/MMM_ZhCNFonts.js', 'c30b55c3e1d4453a46c2a358de8f11d2d2ba68925e187aab2bc8c27622c2c1d9'],
  ['fonts/zh-CN/FusionPixel12-SC.woff2', '4f0ccc75b874c97b79d0cbfa5babcd51d1fdc7da5be4ddc7f2895ccae3bc301d'],
  ['fonts/zh-CN/LXGWWenKai-Regular.ttf', '2d73eea94ad808999d90c0000c239a84a33b09d4bc6ab6c5b8bbf1eda8a7fc8b'],
  ['fonts/zh-CN/NotoSansSC-Regular.woff2', '5cfcab17258865fe8cb50d30307eaace4f111108a1fd1be87f4d9eb9ff9b4bdd'],
  ['fonts/zh-CN/NotoSerifSC-Regular.woff2', 'cecbae8cb22296fbe9eb574dd08722c77d763c35be85d5a28bec6d8cad05eaa5'],
  ['fonts/zh-CN/SmileySans-Oblique.otf.woff2', '4895e7a5b72753b7d4bf090581fbc4375e0ec53484944f369a584588f1eeaf08'],
  ['fonts/zh-CN/ZCOOLQingKeHuangYou-Regular.woff2', '5d684a1c3d6b2e9cd6200e229abce01712ded531da3c306e5632428c1178ba9e'],
  ['fonts/zh-CN/licenses/LXGWWenKai-OFL.txt', '1a25e35da1031c6c3436fde545bb9cb5aca954e9873afe510c834b8b79bd21a0'],
  ['fonts/zh-CN/licenses/NotoSansSC-OFL.txt', '1c05c68c34f9708415aada51f17e1b0092d2cea709bf4a94cd38114f9e73d7d9'],
  ['fonts/zh-CN/licenses/NotoSerifSC-OFL.txt', '5e0da210fb04058a8c0087985d2d456b931c2579811a49655721d3cf0c36b6d6'],
  ['fonts/zh-CN/licenses/SOURCES.txt', '38e3902298531fb0c2ab461bdf70b8ba641f0547615ce6862835324f99101693'],
  ['fonts/zh-CN/licenses/SmileySans-OFL.txt', '9401f4050f1b66c26b6ccdc8b0e14a3c1cc37aac122eda84386f25854a9bec72'],
  ['fonts/zh-CN/licenses/ZCOOLQingKeHuangYou-OFL.txt', 'f1bce31b817dee01c1e4ef8bc45d8ecb95f01f4abbf0a985007cb3cd0fd8123d'],
  ['fonts/zh-CN/licenses/FusionPixel/OFL.txt', 'bc518cf64b8032c07690f33cc270c35c179255a6ac8efa7c165ebae7e8f76a63'],
  ['fonts/zh-CN/licenses/FusionPixel/LICENSES/ark-pixel/OFL.txt', '3ab41567e68e3988ba1ef16dd2644eca95ca5648ea12e7d46e6287fc0bbe5aee'],
  ['fonts/zh-CN/licenses/FusionPixel/LICENSES/cubic-11/OFL.txt', '2b6e5938e5cffa0b9e183bd05f8c363e174e7ebed1a0556e2855fd1707fa2188'],
  ['fonts/zh-CN/licenses/FusionPixel/LICENSES/galmuri/LICENSE.txt', '86a3ee9495f942f0243f18c103da9faca27adb88142613edb8bb852e56c892c1'],
];

const report = [];
function log(line) { console.log(line); report.push(line); }
function sha256(file) {
  let data = fs.readFileSync(file);
  // Steam's Windows install may use CRLF while the manifest is generated from LF.
  // Normalize only UTF-8 text files; font binaries must remain byte-for-byte hashed.
  if (/\.(?:json|tsv|js|txt)$/i.test(file)) {
    data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  }
  return crypto.createHash('sha256').update(data).digest('hex');
}
function isGameDir(dir) {
  try { return fs.existsSync(path.join(dir, 'data', 'Languages.tsv')) && fs.existsSync(path.join(dir, 'js', 'plugins.js')); }
  catch { return false; }
}

function findGameDir(argDir) {
  const candidates = [];
  if (argDir) candidates.push(argDir);
  candidates.push(path.dirname(PATCH_DIR));
  candidates.push(PATCH_DIR);
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8' });
      const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/);
      if (m) {
        const steam = m[1].trim().replace(/\//g, '\\');
        const libraries = [steam];
        const vdf = path.join(steam, 'steamapps', 'libraryfolders.vdf');
        if (fs.existsSync(vdf)) {
          const text = fs.readFileSync(vdf, 'utf8');
          for (const pm of text.matchAll(/"path"\s+"([^\"]+)"/g)) libraries.push(pm[1].replace(/\\\\/g, '\\'));
        }
        for (const lib of libraries) candidates.push(path.join(lib, 'steamapps', 'common', GAME_FOLDER_NAME));
      }
    } catch { /* 注册表读不到就跳过自动查找 */ }
    for (const drive of ['C:', 'D:', 'E:', 'F:']) {
      candidates.push(path.join(drive + '\\', 'Program Files (x86)', 'Steam', 'steamapps', 'common', GAME_FOLDER_NAME));
      candidates.push(path.join(drive + '\\', 'SteamLibrary', 'steamapps', 'common', GAME_FOLDER_NAME));
    }
  }
  for (const c of candidates) { if (c && isGameDir(c)) return path.resolve(c); }
  return null;
}

function classify(gameDir) {
  return FILES.map(([rel, orig, patch]) => {
    const target = path.join(gameDir, ...rel.split('/'));
    if (!fs.existsSync(target)) return { rel, orig, patch, now: 'missing' };
    const h = sha256(target);
    return { rel, orig, patch, now: h === orig ? 'original' : h === patch ? 'patched' : 'unknown' };
  });
}
function classifyAdds(gameDir) {
  return ADD_FILES.map(([rel, hash]) => {
    const target = path.join(gameDir, ...rel.split('/'));
    if (!fs.existsSync(target)) return { rel, hash, now: 'absent' };
    return { rel, hash, now: sha256(target) === hash ? 'installed' : 'different' };
  });
}

function install(gameDir) {
  const backupDir = path.join(gameDir, BACKUP_NAME);
  const state = classify(gameDir);
  const unknown = state.filter(s => s.now === 'unknown' || s.now === 'missing');
  if (unknown.length) {
    log('以下文件和补丁预期的原版对不上，可能是游戏版本不同（本补丁适用于 ' + BUILD_ID + '），安装已停止：');
    for (const u of unknown) log('  - ' + u.rel + (u.now === 'missing' ? '（文件缺失）' : ''));
    log('如果游戏更新过，请等补丁更新；也可以在 Steam 里对游戏「验证游戏文件完整性」后重试。');
    return false;
  }
  const adds = classifyAdds(gameDir);
  const conflicts = adds.filter(a => a.now === 'different');
  if (conflicts.length) {
    log('以下位置已经有不同的文件，为避免覆盖你已有的内容，安装已停止：');
    for (const c of conflicts) log('  - ' + c.rel);
    return false;
  }
  if (state.every(s => s.now === 'patched') && adds.every(a => a.now === 'installed')) {
    log('汉化已经装好了，不用重复安装。');
    return true;
  }
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
    for (const s of state) {
      if (s.now !== 'original') continue;
      const from = path.join(gameDir, ...s.rel.split('/'));
      const to = path.join(backupDir, ...s.rel.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
    fs.writeFileSync(path.join(backupDir, '说明.txt'), '这是汉化补丁备份的原版游戏文件，卸载补丁时用它还原。请不要删除或修改。\n', 'utf8');
    log('已把原版文件备份到游戏目录的 ' + BACKUP_NAME + ' 文件夹。');
  }
  for (const s of state) {
    if (s.now === 'patched') continue;
    fs.copyFileSync(path.join(FILES_DIR, ...s.rel.split('/')), path.join(gameDir, ...s.rel.split('/')));
  }
  for (const a of adds) {
    if (a.now === 'installed') continue;
    const to = path.join(gameDir, ...a.rel.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(FILES_DIR, ...a.rel.split('/')), to);
  }
  const okFiles = classify(gameDir).every(s => s.now === 'patched');
  const okAdds = classifyAdds(gameDir).every(a => a.now === 'installed');
  if (!okFiles || !okAdds) { log('安装后校验没通过，请把安装报告发给补丁作者。'); return false; }
  log('安装完成。从 Steam 启动游戏就是简体中文了。');
  log('想换字体：游戏内「设置 → 通用 → 文本字体」按左右方向键切换，每项都配了对应的中文字体。');
  return true;
}

function uninstall(gameDir) {
  const backupDir = path.join(gameDir, BACKUP_NAME);
  const state = classify(gameDir);
  const adds = classifyAdds(gameDir);
  if (state.every(s => s.now === 'original') && adds.every(a => a.now === 'absent')) {
    log('游戏文件已经是原版，没有需要卸载的汉化。');
    return true;
  }
  if (!fs.existsSync(backupDir) && state.some(s => s.now === 'patched')) {
    log('找不到备份文件夹 ' + BACKUP_NAME + '，无法自动还原被替换的文件。');
    log('可以在 Steam 里右键游戏 → 属性 → 已安装文件 → 验证游戏文件完整性，Steam 会把文件恢复成原版。');
    return false;
  }
  for (const [rel] of FILES) {
    const backed = path.join(backupDir, ...rel.split('/'));
    const target = path.join(gameDir, ...rel.split('/'));
    if (fs.existsSync(backed)) fs.copyFileSync(backed, target);
  }
  for (const a of adds) {
    const target = path.join(gameDir, ...a.rel.split('/'));
    if (fs.existsSync(target) && sha256(target) === a.hash) fs.rmSync(target);
  }
  // 清掉字体目录里空掉的文件夹
  const fontsRoot = path.join(gameDir, 'fonts', 'zh-CN');
  if (fs.existsSync(fontsRoot)) {
    const prune = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(dir, e.name));
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    };
    prune(fontsRoot);
  }
  const okFiles = classify(gameDir).every(s => s.now === 'original');
  const okAdds = classifyAdds(gameDir).every(a => a.now === 'absent');
  if (!okFiles || !okAdds) { log('还原后校验没通过，请把卸载报告发给补丁作者。'); return false; }
  fs.rmSync(backupDir, { recursive: true, force: true });
  log('卸载完成，游戏已恢复原版。');
  return true;
}

function main() {
  const args = process.argv.slice(2);
  const mode = args.includes('--uninstall') ? 'uninstall' : 'install';
  const dirArg = args.find(a => !a.startsWith('--'));
  log('Mobile Murder Mystery 简体中文补丁' + (mode === 'install' ? '安装' : '卸载') + '（适用于 ' + BUILD_ID + '）');
  const gameDir = findGameDir(dirArg ? path.resolve(dirArg) : null);
  if (!gameDir) {
    log('没有自动找到游戏目录。请把 Steam 里「管理 → 浏览本地文件」打开的游戏文件夹，拖到「' + (mode === 'install' ? '安装' : '卸载') + '汉化.bat」上。');
    process.exitCode = 1;
  } else {
    log('游戏目录：' + gameDir);
    const ok = mode === 'install' ? install(gameDir) : uninstall(gameDir);
    if (!ok) process.exitCode = 1;
  }
  try { fs.writeFileSync(path.join(PATCH_DIR, mode === 'install' ? '安装报告.txt' : '卸载报告.txt'), report.join('\n') + '\n', 'utf8'); } catch { /* 报告写不出来不影响结果 */ }
}
main();
