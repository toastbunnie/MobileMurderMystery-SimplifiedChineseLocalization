# Mobile Murder Mystery 汉化维护

翻译者 toastbunnie/兔司

## 在哪里改译文

- **对白、剧情选项和菜单**。打开游戏目录的 [`data/Languages.tsv`](../../data/Languages.tsv)，用英文原文或 `Key` 搜索，修改最后一列 `Chinese(Simplified)`。保存为 UTF-8，保留 `Key`、其他语言列、制表符和 `<WordWrap>`、`%1`、`\C[3]` 等控制码。
- **物品、技能、装备和状态**。在 [`working/database_texts_zh-CN_working.tsv`](../working/database_texts_zh-CN_working.tsv) 中找对应条目。`File` 指明游戏 `data` 目录里的 JSON 文件，`JSON Path` 指明要改的字段。例如 `Items.json` 中的 `[2].description` 表示下标为 `2` 的条目的 `description` 字段。

`working` 下的两份翻译稿可以用来查找和校对。在翻译稿里编辑的内容需要同步回对应的游戏文件，打包脚本直接读取游戏目录里的文件。

## 简体中文字体

游戏内打开「设置 → 通用 → 文本字体」，用左右方向键浏览原版的 16 个选项。每项保留原有拉丁字体，并自动搭配下表中的中文字体。

| 原版选项 | 中文字体 |
| --- | --- |
| Default | 融合像素字体 12px |
| Arial、Helvetica、Lato、Verdana、Segoe UI、Tahoma | Noto Sans SC |
| Georgia、Rockwell、Times | Noto Serif SC |
| Candara、Calibri、Gill Sans MT、Trebuchet MS | 站酷庆科黄油体 |
| Impact | 得意黑 |
| Garamond | 霞鹜文楷 |

简体中文保存自己的字体选择。字体文件和许可证位于游戏的 fonts/zh-CN 目录。

## 重新打包

1. 保存游戏文件，启动游戏确认修改后的文字显示正常。
2. 双击 [打包发布版.cmd](打包发布版.cmd)。脚本使用本机 Python 3.9 或以上版本。命令行打包可传入 `--no-pause`，打包后直接退出。
3. 发布项目根目录的 [Mobile_Murder_Mystery_zh-CN_External.zip](../Mobile_Murder_Mystery_zh-CN_External.zip)。ZIP 根目录含 [README.md](../README.md) 和 Windows、macOS、Linux 的启动脚本。

脚本按 `patch-files.txt` 读取工作文件，只打包中文列、数据库译文增量、自制补丁插件、字体和许可证。玩家启动时，脚本从本机安装生成完整语言表、数据库文件和插件配置。两个入口共用游戏目录里的进度，中文版设置由 `MMM_ZhCNSaves.js` 单独保存。新增汉化字体时，把字体及许可证的相对路径加到清单，每行一个。当前补丁基于 Steam Build 24601719。

`backup_original` 保存改动前的 14 个原版文件，启动脚本用这些文件的 SHA-256 校验游戏版本。新增替换内容时，在这里按原目录保存它的原版文件。项目根目录的 `archive` 保存旧补丁和导出参考资料。
