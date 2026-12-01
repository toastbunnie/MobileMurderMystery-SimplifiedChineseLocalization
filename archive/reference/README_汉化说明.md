# Mobile Murder Mystery 汉化工作包

## 已确认的文本入口

游戏是 RPG Maker MZ / NW.js。主语言表是 data/Languages.tsv，文件采用 UTF-8、Tab 分隔，共 1955 条唯一键。它覆盖开场和流程对白、选项、角色名、菜单、设置、制作人员名单等文本。数据库中的技能、装备、状态和物品说明保存在 data/*.json，工作表单独导出了这些字段。

js/plugins.js 中的 VisuMZ_1_MessageCore 已启用 TSV 本地化，文件名是 Languages.tsv。当前启用的语言是 English、Spanish、French、Tamil。工作表新增的列名使用插件识别的精确名称 Chinese(Simplified)。

## 文件

- Languages_zh-CN_working.tsv。完整工作表，保留所有现有参考语言，并新增空白的 Chinese(Simplified) 列。
- Languages_zh-CN_untranslated.tsv。当前全部 1955 条待填写中文。
- database_texts_zh-CN_working.tsv。数据库名称、说明、战斗提示、地图名等 829 条原始文本，带 JSON 路径和空白中文列。完成后按文件和路径回填到对应 JSON。
- json_text_audit.tsv。从 data/*.json 提取的文本审计，带文件和 JSON 路径，已解析 \tl{...} 语言键。
- translation_status.txt。导出统计。

## 翻译时的格式要求

保留原文中的控制码和占位符。常见形式包括 \tl{...}、<WordWrap>、\n、%1、\I[...]、\C[...]、变量和角色控制码。只翻译可见文字，控制码保持原样。

保持 Key 列和其他原语言列不变。把中文填写到 Chinese(Simplified) 列。建议先翻译菜单、选项、角色名，再翻译剧情对白，最后检查长度和换行。

## 应用汉化

完成翻译后，将 Languages_zh-CN_working.tsv 复制为游戏根目录的 data/Languages.tsv。

再按 database_texts_zh-CN_working.tsv 的 File、JSON Path 定位字段，把中文写回对应 JSON。JSON 中的换行继续使用 \n。

然后编辑 js/plugins.js 中 VisuMZ_1_MessageCore 的 Localization:struct 参数，完成以下设置。

- LangFiletype:str 保持 tsv
- TsvFilename:str 保持 Languages.tsv
- Languages:arraystr 加入 Chinese(Simplified)
- Chinese(Simplified):str 设置为 简体中文
- DefaultLocale:str 可设置为 Chinese(Simplified)，让新安装默认显示中文

游戏设置中的 Text Language 会读取这列。打包给其他人时，保留目录结构并分发修改后的 data/Languages.tsv、js/plugins.js，以及你实际替换的字体文件。

## 检查流程

先备份原始 data/Languages.tsv 和 js/plugins.js。启动游戏后进入设置，确认 Text Language 出现简体中文。新建游戏并检查开场对白、选项、菜单、存档、战斗界面和结局文本。存档和读档都要各测试一次。
