// Mobile Murder Mystery 简体中文补丁打包脚本
// 作用：先核对 patch/files 里的成品与 patch/install.js 校验表是否一致（不一致就停，不打包），
// 核对通过后，把 patch/ 文件夹的全部内容打成一个发布用 zip（zip 根目录就是 patch/ 的内容）。
// 用法：在仓库根目录或任意目录运行  node tools/build-release.js [版本号]
// 例：node tools/build-release.js v0.2  →  生成 dist/MobileMurderMystery-SimplifiedChinese-Patch-v0.2.zip
// 本脚本只用 Node 自带功能，不需要额外安装任何东西（Node 本体除外）。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const PATCH_DIR = path.join(ROOT, 'patch');
const FILES_DIR = path.join(PATCH_DIR, 'files');
const BACKUP_DIR = path.join(ROOT, 'tools', 'backup_original');
const DIST_DIR = path.join(ROOT, 'dist');

function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function fail(msg) { console.error('✗ ' + msg); process.exitCode = 1; }

// ---- 从 install.js 里读出 FILES / ADD_FILES 两张校验表 ----
function readTable(source, name, fields) {
  const start = source.indexOf('const ' + name + ' = [');
  if (start < 0) throw new Error('install.js 里找不到 ' + name + ' 表');
  const end = source.indexOf('];', start);
  const block = source.slice(start, end);
  const re = new RegExp("\\[\\s*'([^']+)'" + "\\s*,\\s*'([0-9a-f]{64})'".repeat(fields - 1) + '\\s*\\]', 'g');
  const rows = [];
  let m;
  while ((m = re.exec(block)) !== null) rows.push(m.slice(1, fields + 1));
  if (rows.length === 0) throw new Error(name + ' 表解析出 0 行，install.js 格式可能变了');
  return rows;
}

// ---- CRC32（zip 必需，Node 自带库不提供，自己算） ----
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function walk(dir, base, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function dosDateTime(d) {
  const time = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() >> 1) & 0x1F);
  const date = (((Math.max(1980, d.getFullYear()) - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0xF) << 5) | (d.getDate() & 0x1F);
  return { time, date };
}

function buildZip(zipPath, entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const rel of entries) {
    const data = fs.readFileSync(path.join(PATCH_DIR, ...rel.split('/')));
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const { time, date } = dosDateTime(fs.statSync(path.join(PATCH_DIR, ...rel.split('/'))).mtime);
    const nameBuf = Buffer.from(rel, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 文件名标志
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(deflated.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, deflated);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(time, 12);
    cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(deflated.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + deflated.length;
  }
  const centralSize = central.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  fs.writeFileSync(zipPath, Buffer.concat([...chunks, ...central, eocd]));
}

function main() {
  const installPath = path.join(PATCH_DIR, 'install.js');
  if (!fs.existsSync(installPath)) { fail('找不到 patch/install.js，请在完整仓库里运行'); return; }
  const source = fs.readFileSync(installPath, 'utf8');
  const files = readTable(source, 'FILES', 3);
  const addFiles = readTable(source, 'ADD_FILES', 2);
  console.log('校验表：FILES ' + files.length + ' 条，ADD_FILES ' + addFiles.length + ' 条');

  // ---- 核对成品哈希 ----
  let bad = 0;
  for (const [rel, origSha, zhSha] of files) {
    const f = path.join(FILES_DIR, ...rel.split('/'));
    if (!fs.existsSync(f)) { fail('成品缺失：patch/files/' + rel); bad++; continue; }
    if (sha256(f) !== zhSha) { fail('汉化版哈希对不上：' + rel + '（改过成品后要同步更新 install.js 的 FILES 表）'); bad++; }
    const b = path.join(BACKUP_DIR, ...rel.split('/'));
    if (fs.existsSync(b) && sha256(b) !== origSha) { fail('原版备份哈希对不上：tools/backup_original/' + rel); bad++; }
  }
  for (const [rel, hash] of addFiles) {
    const f = path.join(FILES_DIR, ...rel.split('/'));
    if (!fs.existsSync(f)) { fail('新增文件缺失：patch/files/' + rel); bad++; continue; }
    if (sha256(f) !== hash) { fail('新增文件哈希对不上：' + rel); bad++; }
  }
  if (bad > 0) { console.error('共 ' + bad + ' 处对不上，已停止打包。先修好校验表再运行。'); process.exit(1); }
  console.log('✓ patch/files 与 install.js 校验表全部对得上');

  // ---- 提醒：files 里有校验表之外的文件（会进包，但安装器不会装它） ----
  const listed = new Set([...files.map(r => r[0]), ...addFiles.map(r => r[0])]);
  for (const rel of walk(FILES_DIR, FILES_DIR, [])) {
    if (!listed.has(rel)) console.log('! 提醒：patch/files/' + rel + ' 不在校验表里，会被打进包里，但安装器不会安装它');
  }

  // ---- 打包 patch/ 的全部内容 ----
  const entries = walk(PATCH_DIR, PATCH_DIR, []);
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const version = process.argv[2] ? '-' + process.argv[2].replace(/[^\w.\-]/g, '') : '';
  const zipName = 'MobileMurderMystery-SimplifiedChinese-Patch' + version + '.zip';
  const zipPath = path.join(DIST_DIR, zipName);
  buildZip(zipPath, entries);
  const size = fs.statSync(zipPath).size;
  console.log('✓ 已生成 ' + path.relative(ROOT, zipPath) + '（' + entries.length + ' 个文件，' + (size / 1024 / 1024).toFixed(2) + ' MB）');
  console.log('  zip 的 SHA-256：' + sha256(zipPath));
}

main();
