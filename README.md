# Mobile Murder Mystery 简体中文汉化 · 源码仓库

这是《Mobile Murder Mystery》简体中文汉化补丁的全部源码。玩家补丁包的使用说明在 `patch/使用说明.txt`，与本文件分开。

## 下载

当前版本：定稿版。译文已逐行重译并经多轮人工校对（对话与叙述以引号区分），不再是早期的机翻稿；定稿版补丁包待发布。

- [下载补丁包 v0.1（早期机翻测试版）](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases/download/v0.1/Mobile_Murder_Mystery_zh-CN_Patch.zip)
- [全部版本](https://github.com/toastbunnie/MobileMurderMystery-SimplifiedChineseLocalization/releases)

## 游戏与补丁

- 原作：Mobile Murder Mystery（Arlen Szabo），Steam 免费视觉小说，RPG Maker MZ + VisuMZ MessageCore 本地化，原版无中文。
- 适用版本：Steam Build **24601719**。安装器逐个核对文件校验值，版本对不上会停止安装。
- 汉化范围：语言表 1,955 个键 + 数据库文本 973 条，含字体配对系统。
- 汉化：Toastbunnie。非官方同人汉化，免费发布；游戏版权归原作者。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `patch/` | 玩家补丁包源文件，整个文件夹打包即发布包 |
| `working/` | 翻译工作稿（语言表、数据库文本） |
| `tools/` | 维护工具与原版文件备份，流程见 `tools/README_维护说明.md` |
| `archive/reference/` | 原始英文语言表、未译稿、JSON 文本审计表等参考材料 |

外置启动器版和 C# 安装器版已废弃删除，提交历史里可找回。

## 补丁包（patch/）

就地安装：装进玩家自己 Steam 库里的游戏本体，不复制游戏。

- `install.js` —— 安装/卸载脚本（Node，无第三方依赖）。替换 14 个文件前逐个核对 SHA-256（文本文件忽略 LF/CRLF 行尾差异）；原版备份到游戏目录的 `zh-CN-backup/`，卸载时还原。
- `安装汉化.bat` / `卸载汉化.bat` —— 玩家双击入口。
- `使用说明.txt` —— 玩家向说明。
- `files/` —— 写入游戏的文件：
  - `data/` 13 个汉化数据文件 + `Languages.tsv`；
  - `js/plugins.js` —— 默认语言设为简体中文，并注册字体插件；
  - `js/plugins/MMM_ZhCNFonts.js` —— 字体配对插件：「设置 → 通用 → 文本字体」的每个原版选项配一款中文字体；
  - `fonts/zh-CN/` —— 六款中文字体及许可证（融合像素 12px、思源黑体、思源宋体、霞鹜文楷、得意黑、站酷庆科黄油体），新增文件，卸载时删除。

补丁包不含任何游戏本体文件。

## 打包发布

`patch/` 整体压缩成 zip 即发布包。发布前在干净原版上走一遍：安装 → 启动确认中文与字体切换 → 重复安装 → 卸载确认还原。
