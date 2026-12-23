# 口袋幻想 简体中文汉化

> 原版名称：`ポケットファンタジー`（简称 `ポケファン`），站点 https://pokefan.app/
>
> 本仓库为第三方托管日文网页网游的**油猴脚本汉化层**，不含、也不分发游戏本体源码与素材。

## 汉化概览

- 依据：https://pokefan.app/ ，静态全量镜像抓取日期 2026-12-22（`site/` + `MIRROR.md5`，不入库）
- 选定路线：**O 运行时覆盖层**（无 i18n、无源码与构建链、账号态接口 401、进度存服务端）
- 成品：`pokefan-zh.user.js`（v1.1.3，单文件自包含，约 222 KB，无外部请求，MD5 `e96f19c97fc39ca2edc53e1ba9a4a836`）
- 配套：`pokefan-zh-missing-extractor.user.js`（漏翻提取器，用于登录后收集服务端下发文案）
- 词典：`dict/zh.json`（3,227 条，MD5 `0bb62afa2ea10459eed4f99584d52224`）
- 术语表：`glossary.md`；方案：`docs/汉化方案.md`；验收：`report/acceptance.md`

## 安装

1. 浏览器安装油猴 / 脚本猫（Tampermonkey / ScriptCat）。
2. 新建脚本，把 `pokefan-zh.user.js` 全文粘贴覆盖后保存。
3. 打开 https://pokefan.app/ ，硬刷新 `Ctrl+Shift+R`。
4. 控制台自检：`__pokefanZH.version`、`__pokefanZH.dictSize`、`__pokefanZH.lang`、`__pokefanZH.translate('とじる')`。
5. 升级时**必须覆盖脚本全文再保存 + 硬刷新**，只刷新页面仍会跑旧版本；同时确认没有留下旧版脚本副本同时启用。
6. 建议对 `pokefan.app` 关闭「沉浸式翻译」等同类翻译扩展，避免两层翻译互相覆盖文本节点。

### 登录后发现漏翻怎么办

游戏有大量**服务端下发文案**（收件箱、任务奖励、NPC 称呼等），静态 bundle 里不存在。装上 `pokefan-zh-missing-extractor.user.js` 后，在菜单点「扫描当前页面漏翻并导出」或「导出累计漏翻清单（跨页面）」，把导出的 JSON 发回即可补译进词典。

## 语言切换

游戏为第三方托管网游，脚本无权改动其设置面板，且不往游戏画面注入任何按钮。切换入口在**脚本管理器菜单**与快捷键：

- `Alt+L`：简体中文 ↔ 日文（菜单项显示当前语言）
- `Alt+R`：强制重扫当前页面
- 菜单「添加玩家名到不译名单」/「清空不译名单」：保护玩家自建名字不被误译
- 默认简体中文，语言偏好持久化；`<html lang>` 同步 `zh-CN` / `ja`，切回日文逐字还原原版

## 构建与验证（开发者）

```bash
python tools/build_dict.py        # 合并 dict/out/part*.json + dict/fix.json -> dict/zh.json
node tools/build_userscript.js    # 内联词典 -> pokefan-zh.user.js
node --check pokefan-zh.user.js   # 语法检查
node tools/static_check.js        # 同源静态语料校验（直接加载成品脚本）
node tools/crawl.mjs              # 真浏览器爬屏残留扫描 + 截图
node tools/ab_check.mjs           # 日文模式逐字还原 + 切语言交互回归
```

> `tools/crawl.mjs` 与 `tools/ab_check.mjs` 依赖本地 `playwright-core` 与 Microsoft Edge，`npm install --no-save playwright-core` 即可。

## 残局存档

不适用：服务端托管网游，进度存于账号与服务端数据库，无法导出或交付存档文件。替代验收证据见 `report/acceptance.md` 与 `report/screenshots/`。

## 跟版

1. 重抓 `https://pokefan.app/` 及全部 `/_next/static/chunks/*.js`，重算 `MIRROR.md5`；chunk hash 变化即定位改动块。
2. 重跑 `tools/extract.py` → `tools/clean_extract.py`，与 `dict/zh.json` 做键集合 diff 得新增日文串。
3. 补译新增串后重跑 `python tools/build_dict.py && node tools/build_userscript.js && node tools/static_check.js`。
4. 同步递增 `VERSION` 与 `build/engine.js` 顶部的 `@version`（脚本猫只认递增版本）。

## 已知限制

- 图片内的文字、服务端下发的玩家原创内容（角色名、公会名、动态正文、邮件正文）不翻译，属刻意保护。
- 极少数运行时由服务端动态拼装、且未出现在静态 chunk 字面量中的文案，首次遇到可能保留日文；反馈后可追加进词典。
- 标题画面以外的后期内容需登录账号才能实测；本验收覆盖未登录状态的首页、注册/登录、外观创建全流程及全量静态语料。

## 许可与致谢

原作归 https://pokefan.app/ 运营方所有。本项目仅包含汉化词典、覆盖层引擎与校验脚本，不含原游戏代码与素材；图标元数据复用游戏公开 favicon 直链。
