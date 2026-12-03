# Mobile Murder Mystery 简体中文汉化

《Mobile Murder Mystery》（Arlen Szabo 作）的简体中文汉化补丁，源码仓库。游戏是 Steam 免费视觉小说（RPG Maker MZ + VisuMZ MessageCore 本地化），原版无中文。

玩家向的安装说明在补丁包内的 `使用说明.txt`。

## 下载

当前版本：1.1 正式版。译文已经过逐行校对，对话与叙述以引号区分。

- [下载补丁包 v1.1（正式版）](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases/download/v1.1/MobileMurderMystery-SimplifiedChinese-Patch-v1.1.zip)
- [全部版本](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases)

## 补丁说明

- 适用版本：Steam Build **24601719**（Windows）。
- 汉化范围：语言表 1,955 个键 + 数据库文本 973 条。
- 就地安装：装进玩家自己 Steam 库里的游戏本体，不复制游戏。安装器替换文件前逐个核对 SHA-256（文本文件忽略 LF/CRLF 行尾差异），版本对不上会停止安装；原版文件备份在游戏目录的 `zh-CN-backup/`，卸载时还原。
- 字体：原版的每个字体选项都配了对应的中文字体，在「设置 → 通用 → 文本字体」切换。
- 汉化：Toastbunnie。非官方同人汉化，免费发布；游戏版权归原作者。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `patch/` | 玩家补丁包源文件，整个文件夹打包即发布包 |
| `working/` | 翻译工作稿（语言表、数据库文本） |
| `tools/` | 维护工具、打包脚本与原版文件备份，流程见 `tools/README_维护说明.md` |
| `archive/reference/` | 原始英文语言表等参考材料 |

## 补丁包内容（patch/）

- `install.js` —— 安装/卸载脚本（Node，无第三方依赖）：替换 14 个文件，新增 17 个文件。
- `安装汉化.bat` / `卸载汉化.bat` —— 玩家双击入口。
- `使用说明.txt` —— 玩家向说明。
- `files/` —— 写入游戏的文件：
  - `data/` —— 13 个汉化数据文件 + `Languages.tsv`；
  - `js/plugins.js` —— 默认语言设为简体中文，并注册字体插件；
  - `js/plugins/MMM_ZhCNFonts.js` —— 字体配对插件；
  - `fonts/zh-CN/` —— 六款中文字体及许可证（融合像素 12px、思源黑体、思源宋体、霞鹜文楷、得意黑、站酷庆科黄油体）。

补丁包不含任何游戏本体文件。

## 打包发布

运行 `node tools/build-release.js v1.1`：先核对 `patch/files/` 与 `install.js` 校验表、以及原版备份的哈希，全部对得上才把 `patch/` 打成 zip 放到 `dist/`。
