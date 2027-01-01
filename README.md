# 口袋幻想 简体中文汉化

> 原版名称：`ポケットファンタジー`（简称 `ポケファン`），站点 https://pokefan.app/
>
> 本仓库为第三方托管日文网页网游的**油猴脚本汉化层**，不含、也不分发游戏本体源码与素材。

## 汉化概览

- 依据：https://pokefan.app/ ，静态全量镜像抓取日期 2026-12-22、卡牌系统跟版更新 2027-01-01（`site/` + `MIRROR.md5`，不入库）
- 选定路线：**O 运行时覆盖层**（无 i18n、无源码与构建链、账号态接口 401、进度存服务端）
- 成品：`pokefan-zh.user.js`（v1.2.1，单文件自包含，约 269 KB，无外部请求，MD5 `3f5222121099e41a29904259ee4aaaf6`）
- 配套：`pokefan-zh-missing-extractor.user.js`（漏翻提取器，用于登录后收集服务端下发文案）
- 词典：`dict/zh.json`（3,948 条，MD5 `1d9b40fbf4511fc1e8319a774c3ecc7c`）；卡牌系统增量定译见 `dict/card_game.json`（723 条）
- 术语表：`glossary.md`；方案：`docs/汉化方案.md`；验收：`report/acceptance.md`

## 发布与安装地址

- **脚本猫商店**：https://scriptcat.org/script-show-page/9814 （脚本 ID `9814`，线上 v1.2.1，GitHub push 后由 Webhook 自动同步）
- **GitHub 仓库**：https://github.com/LinLei0102/pokefan-zh
- **免商店 raw 直装**：https://raw.githubusercontent.com/LinLei0102/pokefan-zh/main/pokefan-zh.user.js

## v1.2.0 / v1.2.1 卡牌系统跟版（2027-01-01）

上游上线了卡牌对战系统（新 chunk `page-c9539a07f9b60d7f.js` 等，游戏侧 `Ver 1.2.1`）。本次本地跟版新增 465 条静态日文串 + 59 条效果拼接模板，覆盖：卡牌屋卡尔塔、卡组/卡包/卡套/碎片、练习教学与回合规则、100 只新魔物音译、31 个技能与 4 种置物、NPC 对战/自由对战/房间对战/排位赛及动态伤害/治疗/抽牌/粉碎文案。占位符模板现会自动翻译已知卡牌专名，玩家自建卡组名仍原样保留。v1.2.1 按截图漏翻补齐能力标签独立词条与效果模板全家族（能力赋予、属性增减、召唤、卡面简写），引擎新增多效果逐段翻译，覆盖「Aに1ダメージ、次のターン攻撃できない」等逗号拼接文案。

## 安装

1. 浏览器安装脚本猫（ScriptCat）或 Tampermonkey，打开上方脚本猫商店页点「安装」；或用 raw 直装链接；也可新建脚本把 `pokefan-zh.user.js` 全文粘贴覆盖后保存。
2. 打开 https://pokefan.app/ ，硬刷新 `Ctrl+Shift+R`。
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
node tools/scriptcat-sync.mjs     # 比对脚本猫远程版本，落后则 PUT 更新（Key 自动读取，不入库）
```

## 自动发布与版本管理

- 仓库已配置脚本猫 Webhook：`Payload URL` 为 `https://scriptcat.org/api/v2/webhook/177553`，`Content-Type: application/json`，仅监听 `push`；Secret 只存在仓库 Settings，不入库。
- 脚本猫侧若要走仓库同步，绑定「同步地址」必须填 raw 直链 `https://raw.githubusercontent.com/LinLei0102/pokefan-zh/main/pokefan-zh.user.js`，不能填仓库首页。
- 手动补发：递增 `VERSION` 与 `build/engine.js` 顶部的 `@version` 后重建脚本，执行 `node tools/scriptcat-sync.mjs`；凭据优先读环境变量 `SCRIPT_CAT_KEY`，未设置时从 `game-localization` Skill 发布文档读取，绝不写进 `.user.js` 或入库文件。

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
