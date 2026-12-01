// Mobile Murder Mystery 简体中文补丁安装器
// 作用：把 files 里的汉化文件装进你自己 Steam 库里的游戏，装之前会备份原版，卸载时还原。
// 补丁包里不含任何游戏文件。本脚本只用 Node 自带功能，不需要额外安装任何东西（Node 本体除外）。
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

// rel: 游戏内相对路径；orig: 原版文件的 SHA-256；patch: 汉化文件的 SHA-256
const FILES = [
  ['data/Actors.json',   '7d63b5e31e8d0f8ee47493a8d88968ef4ab1b310f730eb6a38031db502d0539b', '24583e7b009e42fac45d5d5b48fc23d95f4ae3bdc6748f7df47e6b7085c77620'],
  ['data/Armors.json',   'd295e898ee2010cd44a6dbeb93c6c98731cec1662fc7db538114b677a9319722', 'f98d9f55e0a8abc68fecad81e584ee64156159f4fb2bbd19b1874c016955ed40'],
  ['data/Classes.json',   '1a398462c39607a8d942a5bcb1d637f6d0388821654cb60e7031276ce9fa0420', 'f22f62d6e6ff4fe8d273f5f923f6f2da261aff0a5c893568f4b404cf66e66c35'],
  ['data/Enemies.json',   'ad3431af018cfa5e5efc2f368fe85ffe52dcee3bf38d1188acab759949b7940e', 'b0d53f7452d9f5fd88cbdf356300508a438c1dbc760d30be4c58f4501a76ddf2'],
  ['data/Items.json',   'de87c256e674b1dd13ee3978554b00ebe9728f8fa79e0429f8fe4a36180f279d', 'f50de7cf1d038c5db699452ef4094d8932ca2cc6deb13b23fd88693c3bc9ab1d'],
  ['data/Map001.json',   '14ecb1ba838485cf5bdbb273e3bd57405a72329e54edf24b2a86d5fe40a91dec', '8318eaa9c33a265ee00cf6c4fbfd29870aafbddb9210314b79db8872d3026886'],
  ['data/MapInfos.json',   '074d73e4099255a2c7b9b4d4b2d15ea239b78fbe82bb86a7b49ed957ee298a57', '390e45095066b527960355d48a06e7c47c3e9d5e41af5fc410fd2bcff93734b0'],
  ['data/Skills.json',   '0f1d7d72b3bca2b3e33dd2976217b49838bb0c51584a821b9df534e7acf11617', '061af9748edb879c9742df6a2e21e98b2fc5332ef5de4bf1e53f1f9710d690d7'],
  ['data/States.json',   '837a72b6c2df75d5b0470dc286346714463c0d0a1474fd4ddc3966197e625139', '9e0257433f2beec93460707273e53edcab910cc195a0797d74ddd563c12d31cd'],
  ['data/System.json',   '15e233a7ef6fea1ffe5226aac0a99e5aa5421f43a92897ba04af160bc0ae44e0', '3d36dbcc4f32dad96cb4db7cc90c35f64bdad16da9f2b1d49e2f41799c8b2963'],
  ['data/Troops.json',   '527ac27df233dc856eaf3418d25ab5cb7cee6be956cac8fed1a927d565d05832', '01af7f7871d14bcfa581f668ff0dc83d63788a47455f1cee6cfe611bf6554925'],
  ['data/Weapons.json',   'a7b4825f17198214a0d94977a8abbe597ac3a5ffd167e41853d5988c46ea59b1', '1c61e2e9ded23e644d057bddab3826e991d36ee4127911d4ba0456e770fee9ed'],
  ['data/Languages.tsv', '45319dddf2573cdc10081813f5f72391f14622bf5bcdbd068f2d4d57cf8b5f11', '85db0da5b6192329949ff3894b0f17453957f6f657e5f79be384b38d5d0c4a36'],
  ['js/plugins.js',      'fb7bada729df8e5a653b1f81ed5d9d1763688f6befd4e2e7ee0ca069d85f93c6', '01523b5adc16cbad2a9c62db6a7f841309db7f9e86fa348604a8612c8a06f291'],
];

const report = [];
function log(line) { console.log(line); report.push(line); }
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function isGameDir(dir) {
  try { return fs.existsSync(path.join(dir, 'data', 'Languages.tsv')) && fs.existsSync(path.join(dir, 'js', 'plugins.js')); }
  catch { return false; }
}

function findGameDir(argDir) {
  const candidates = [];
  if (argDir) candidates.push(argDir);
  candidates.push(path.dirname(PATCH_DIR)); // 补丁文件夹就放在游戏目录里时
  candidates.push(PATCH_DIR);               // 补丁文件直接解压进游戏目录时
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
          for (const pm of text.matchAll(/"path"\s+"([^"]+)"/g)) libraries.push(pm[1].replace(/\\\\/g, '\\'));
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
  const state = [];
  for (const [rel, orig, patch] of FILES) {
    const target = path.join(gameDir, ...rel.split('/'));
    if (!fs.existsSync(target)) { state.push({ rel, orig, patch, now: 'missing' }); continue; }
    const h = sha256(target);
    state.push({ rel, orig, patch, now: h === orig ? 'original' : h === patch ? 'patched' : 'unknown' });
  }
  return state;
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
  if (state.every(s => s.now === 'patched')) { log('汉化已经装好了，不用重复安装。'); return true; }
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
    const from = path.join(FILES_DIR, ...s.rel.split('/'));
    const to = path.join(gameDir, ...s.rel.split('/'));
    fs.copyFileSync(from, to);
  }
  const after = classify(gameDir);
  if (!after.every(s => s.now === 'patched')) { log('安装后校验没通过，请把安装报告发给补丁作者。'); return false; }
  log('安装完成。从 Steam 启动游戏就是简体中文了（设置里可以切回其他语言）。');
  return true;
}

function uninstall(gameDir) {
  const backupDir = path.join(gameDir, BACKUP_NAME);
  const state = classify(gameDir);
  if (state.every(s => s.now === 'original')) { log('游戏文件已经是原版，没有需要卸载的汉化。'); return true; }
  if (!fs.existsSync(backupDir)) {
    log('找不到备份文件夹 ' + BACKUP_NAME + '，无法自动还原。');
    log('可以在 Steam 里右键游戏 → 属性 → 已安装文件 → 验证游戏文件完整性，Steam 会把文件恢复成原版。');
    return false;
  }
  for (const [rel, orig] of FILES) {
    const backed = path.join(backupDir, ...rel.split('/'));
    const target = path.join(gameDir, ...rel.split('/'));
    if (fs.existsSync(backed)) fs.copyFileSync(backed, target);
  }
  const after = classify(gameDir);
  if (!after.every(s => s.now === 'original')) { log('还原后校验没通过，请把安装报告发给补丁作者。'); return false; }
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
    log('没有自动找到游戏目录。请把 Steam 里「管理 → 浏览本地文件」打开的游戏文件夹，拖到「安装汉化.bat」上再试。');
    process.exitCode = 1;
  } else {
    log('游戏目录：' + gameDir);
    const ok = mode === 'install' ? install(gameDir) : uninstall(gameDir);
    if (!ok) process.exitCode = 1;
  }
  try { fs.writeFileSync(path.join(PATCH_DIR, mode === 'install' ? '安装报告.txt' : '卸载报告.txt'), report.join('\n') + '\n', 'utf8'); } catch { /* 报告写不出来不影响结果 */ }
}
main();
