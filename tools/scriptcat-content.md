# 《口袋幻想》（ポケットファンタジー / ポケファン）简体中文汉化

> 为日文网页 RPG [pokefan.app](https://pokefan.app/) 提供全量简体中文运行时覆盖层。默认中文，脚本管理器菜单或 `Alt+L` 即时切换 简体中文 / 日文。

## 功能

- 界面、按钮、任务、奖励、道具、装备、职业、剧情对话、系统提示、Canvas 绘制的 NPC 名牌与战斗飘字中文化；内置 3,227 条词典、数字泛化模板、占位符模板与动态拼接兜底。
- **打字机同步**：逐字显示的中文与游戏打字机同步推进，不闪回日文；前导省略号与全半角标点变体同样命中。
- 服务端下发的动态文案通过长词优先子串兜底与归一化精确匹配覆盖；玩家自建角色名、公会名与聊天内容刻意保留原样，菜单可添加不译名单。
- 只修改文本节点 `nodeValue`、安全属性与 Canvas 文本参数，不重建 React DOM 节点；无外部网络请求，切换日文逐字还原原版。

## 使用方法

1. 在脚本猫（ScriptCat）或 Tampermonkey 安装本脚本。
2. 打开 https://pokefan.app/ ，硬刷新 `Ctrl+Shift+R`，默认即为简体中文。
3. `Alt+L` 切换中/日文；`Alt+R` 强制重扫当前页面；脚本管理器菜单显示当前语言并提供玩家名不译名单管理。
4. 建议对 `pokefan.app` 关闭「沉浸式翻译」等同类翻译扩展，避免两层翻译互相覆盖 DOM 文本。
5. 控制台自检：`__pokefanZH.version`、`__pokefanZH.dictSize`、`__pokefanZH.lang`。

## 权限与隐私

- `@match https://pokefan.app/*`：仅在原游戏站点运行。
- `GM_getValue / GM_setValue`：只保存语言偏好与不译名单。
- `GM_registerMenuCommand`：提供语言切换与不译名单菜单。
- `@noframes`：不注入iframe。
- 不收集账号、密码、游戏进度或聊天内容，不向第三方发送数据。

## 源码、更新与反馈

- GitHub：https://github.com/LinLei0102/pokefan-zh
- 免商店直装：https://raw.githubusercontent.com/LinLei0102/pokefan-zh/main/pokefan-zh.user.js
- 验收报告：https://github.com/LinLei0102/pokefan-zh/blob/main/report/acceptance.md
- 发现服务端下发的漏翻，可装配套 `pokefan-zh-missing-extractor.user.js` 导出 JSON 反馈，或直接提 GitHub Issue。

## 说明

- 这是面向原站的本地化覆盖层，仍需在原站联网游玩；脚本不分发游戏本体源码、素材或存档。
- 游戏本体、素材与原始文案的权利归 https://pokefan.app/ 运营方所有。本脚本仅提供中文展示层。
- 脚本图标复用游戏公开 favicon 直链 `https://pokefan.app/icons/icon-192.png`。
