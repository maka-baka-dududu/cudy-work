# Cudy ODM 工作台架构与性能防劣化规范（给未来开发者与 AI 的 8 条铁律）

> 以后每次给 `cudy-work` 加新功能或改代码前，请先核对以下 8 条准则，防止越改越慢、越改越乱或引入安全隐患。

## 1. 重型资源必须按需懒加载（绝不阻塞首屏）
- 超过 **20 KB** 的独立工具脚本（如 `toolbox.js`、`vendor/sheetjs/`、`vendor/pdfjs/`、`cudy-catalog.json`）**严禁**在 `index.html` 直接 `<script>` 加载，必须像 `ensureToolbox()` / `ensureCatalogLoaded()` 一样在用户点击对应功能时动态加载。
- 静态版本化数据（如 `cudy-catalog.json?v=32`）必须配合 `{ cache: 'force-cache' }`，数据更新时只升 `?v=` 版本号，避免每次访问重下几 MB。

## 2. 新功能优先拆分独立模块，不要无限塞进 `app.js`
- `app.js` 已超过 3,700 行（gzip 68 KB）。今后新增独立计算器、独立弹窗组件（如报价速算、录音整理）时，应新建独立 `.js`（参照 `meeting.js` / `toolbox.js`），通过 `window.ODM*` 暴露挂载接口，由 `app.js` 按需触发。

## 3. 严控 `data.json` 体积（保持 < 500 KB，红线 1 MB）
- 私有仓 `cudy-work-data/data.json` 目前仅约 **60 KB**，可单次直出。
- **绝不**把大文件、长录音、Base64 图片、原始邮件正文或大块历史归档塞进 `data.json`；附件一律走 `files/`（>8 MB 自动 8 MB 分片），独立专题数据参考 `vpn-guides.json` 单独拆文件，防止触发 GitHub 1 MB 二次 Blob 拉取拖慢全站同步。

## 4. 避免无谓的全页 DOM 重绘与高频循环开销
- `render()` 会重建整个 `#app` DOM。后台静默同步（`loadData(true)`）必须比对 `sha` 未变则直接跳过 `render()`；局部定时刷新（如大区时钟 `refreshRegionClocks()`）只更新目标 DOM 节点，绝不调用整页 `render()`。
- 搜索输入框必须保留防抖（≥140 ms）与中文输入法 `compositionstart/compositionend` 保护。
- 正则表达式（如频段匹配 `bandRegexes`）与索引 `Map` 必须在模块初始化时预编译一次，严禁在 452 款产品 `.filter()` 循环内反复 `new RegExp()` 或 `.find()`。

## 5. 所有动态拼接到 HTML 属性的数据必须严格转义
- `onclick="..."` 中传任何变量（即使是 `id`）一律使用 `${esc(JSON.stringify(val))}`，严禁手写 `'${id}'`。
- 任何用户可编辑的外链（如客户官网、资料库链接）渲染 `<a href>` 前必须经过 `safeHttpUrl()` 校验，仅允许 `http:` / `https:` 且禁止含 `username/password`，并强制加 `rel="noopener noreferrer"`。

## 6. 所有网络请求必须有超时兜底（防弱网永久卡死）
- 前端任何 `fetch()`、后端 Worker 转发 `fetch()` 都必须显式传 `signal: AbortSignal.timeout(...)`（普通读 15–25s，大文件写 45s）。
- 解析上游响应时使用 `.json().catch(() => ({}))`，防止 Cloudflare 502/503 HTML 页面触发未捕获 `SyntaxError`。

## 7. 后端 Worker 新增接口必须复用公共安检函数
- `accounts/worker.mjs` 中：
  - 所有需要登录的路由统一调用 `verifySession(env, user, req)`；
  - 所有接收 JSON 的路由（无论是否带 `Content-Length`）统一通过 `readJsonLimit(req, maxBytes)` 流式限流防分块 DoS；
  - 公开访客写接口（如 `/guest-feedback`）必须具备 `Origin` 白名单 + IP/全局双重限流 + 过期限流桶自动清理。

## 8. 资源版本同步与公私库严格隔离
- 修改 `style.css` / `members.js` 后，务必同步更新 **`index.html` 与 `shipment.html`** 两处的 `?v=` 参数，防止子页面加载旧缓存。
- 公开仓 `cudy-work` 严禁提交任何客户数据、Token、密码或私有附件；定期清理未被引用的 `vendor/` 依赖。
