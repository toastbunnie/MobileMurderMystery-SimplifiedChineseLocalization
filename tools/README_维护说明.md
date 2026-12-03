# 维护说明（就地补丁版）

当前补丁是就地安装版：`patch/` 文件夹打包即发布包。本文件记录维护流程；玩家向说明在 `patch/使用说明.txt`，仓库总览在根目录 `README.md`。

> 旧的外置启动器方案（launch.ps1 / launch_unix.py / build_patch.py 打包外置版等）已于 2026-12-02 废弃并从仓库删除，需要时从提交历史找回。`MMM_ZhCNSaves.js` 只服务于外置版（给中文版单独存设置），就地版不注册它，一并删除了。

## 目录

- `backup_original/` —— Steam Build 24601719 的 14 个原版文件（data/ 13 个 + js/plugins.js），是安装器校验哈希的基准，也是回滚参考，不要改动。
- 翻译工作稿在 `working/`：`Languages_zh-CN_working.tsv`（1,955 键）、`database_texts_zh-CN_working.tsv`（973 条，含 File + JSON Path 列）。

## 译文如何进入补丁

1. 在 `working/` 两份工作稿里润色译文。
2. 语言表：把工作稿的中文列填回 `data/Languages.tsv` 的 Chinese(Simplified) 列，成品放到 `patch/files/data/Languages.tsv`。
3. 数据库文本：按工作稿的 File + JSON Path 把译文写回对应 `data/*.json`，成品放到 `patch/files/data/`。
4. `patch/files/js/plugins.js` 以 `backup_original/js/plugins.js` 为基准改两处：VisuMZ_1_MessageCore 的本地化参数（DefaultLocale 设为 Chinese(Simplified)，Languages 数组加入 Chinese(Simplified)），并在插件列表末尾追加一条 `{"name":"MMM_ZhCNFonts","status":true,"description":"Simplified Chinese font choices","parameters":{}}`。
5. 改完任何成品文件后，**必须同步更新 `patch/install.js` 里的校验表**（见下节），否则安装器会把新文件判为「对不上」而拒绝安装。

## install.js 的校验表

- `FILES`：14 个替换文件，每行 `[相对路径, 原版 SHA-256, 汉化版 SHA-256]`。原版哈希对 `backup_original/` 里的文件算，汉化版哈希对 `patch/files/` 里的成品算。
- `ADD_FILES`：17 个新增文件（字体插件 + `fonts/zh-CN/` 下 6 个字体与 10 个许可证），每行 `[相对路径, SHA-256]`，哈希对 `patch/files/` 里的文件算。
- 注意：install.js 计算哈希前会先把文本内容统一为 LF 行尾再算（Steam 的 Windows 版游戏文件是 CRLF，不归一化会对不上）。校验表中的哈希以 LF 归一化后的内容为准；仓库里的成品文件本身保持 LF。
- 译文体例（语言表）：对话（说出口的话，含电话通话）加中文双引号“”，叙述、内心独白与转述句不加；省略号统一用「……」；专名以工作稿术语表为准。改稿时保持一致。
- 换字体：把新字体和它的许可证放进 `patch/files/fonts/zh-CN/`（许可证放 `licenses/`），在 `MMM_ZhCNFonts.js` 的配对表里加上对应关系，再更新 `ADD_FILES`。

## 游戏更新后适配新版本

1. 从更新后的游戏里取出新的 14 个原版文件，替换 `backup_original/`。
2. 对照新旧原版差异：语言表新增键补进工作稿翻译；数据库 JSON 结构有变的，按 JSON Path 重新套用译文。
3. 重新生成 `patch/files/` 成品与 `install.js` 校验表，更新根目录 README 里的适用 Build 号。
4. 在新版原版游戏上完整走一遍安装/卸载自测再发布。

## 打包发布

运行 `node tools/build-release.js [版本号]`（如 `node tools/build-release.js v1.1`）。脚本会先核对 `patch/files/` 与 `install.js` 校验表、以及 `backup_original/` 的原版哈希，全部对得上才把 `patch/` 的内容打成 zip 放到 `dist/`；有一处对不上就停下并指出哪一行，先修校验表再打包。

## 发布检查清单

- [ ] `patch/files/` 与 `install.js` 校验表一致（哈希全部对得上）
- [ ] 干净原版上安装、启动、切字体、重复安装、卸载各走一遍
- [ ] 压缩包里只有 `patch/` 的内容，没有混入工作稿和原版备份
