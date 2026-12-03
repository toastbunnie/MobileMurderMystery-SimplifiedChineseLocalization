# Mobile Murder Mystery 简体中文汉化

《Mobile Murder Mystery》（Arlen Szabo 作）的简体中文汉化补丁，源码仓库。游戏是 Steam 免费视觉小说，原版无中文。

## 下载

当前版本：1.1 正式版。译文已经过逐行校对，对话与叙述以引号区分。

- [下载补丁包 v1.1（正式版）](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases/download/v1.1/MobileMurderMystery-SimplifiedChinese-Patch-v1.1.zip)
- [全部版本](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases)

## 补丁说明

- 适用版本：Steam Build 24601719（Windows）
- 汉化范围：语言表 1,955 个键 + 数据库文本 973 条，含中文字体配对（在「设置 → 通用 → 文本字体」切换）
- 就地安装：装进玩家自己 Steam 库里的游戏本体；安装前自动备份原版到游戏目录的 `zh-CN-backup/`，卸载时还原；补丁包不含游戏本体文件
- 安装器校验：替换文件前逐个核对 SHA-256（文本文件忽略 LF/CRLF 行尾差异），版本对不上会停止安装
- 安装方法见补丁包内的 `使用说明.txt`
- 汉化：Toastbunnie。代码部分使用 Codex 与 agy 辅助构建，非官方同人汉化，免费发布；游戏版权归原作者。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `patch/` | 补丁包源文件，打包即发布包 |
| `working/` | 翻译工作稿（语言表、数据库文本） |
| `tools/` | 维护工具、打包脚本与原版文件备份，流程见 `tools/README_维护说明.md` |
| `archive/reference/` | 原始英文语言表等参考材料 |

## 补丁包内容（patch/）

- `install.js`：安装/卸载脚本（Node，无第三方依赖），替换 14 个文件、新增 17 个文件
- `安装汉化.bat` / `卸载汉化.bat`：双击入口
- `使用说明.txt`：玩家向说明
- `files/`：写入游戏的文件——`data/` 汉化数据与 `Languages.tsv`、`js/plugins.js`（默认语言设为简体中文、注册字体插件）、`js/plugins/MMM_ZhCNFonts.js`（字体配对插件）、`fonts/zh-CN/` 六款中文字体及许可证

## 打包发布

`node tools/build-release.js v1.1`：核对校验表与原版备份哈希无误后，把 `patch/` 打成 zip 放到 `dist/`。
