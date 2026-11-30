# dsh-manage-api

DSH 的 [ManageAPI](https://github.com/ZYH1207/ManageAPI) 插件端：把 ManageAPI 的守护进程、站点比价、智能决策、探针与真实用量，变成 DSH 里的原生功能。

## 安装

```bash
# 本地链接（开发/自用）
dsh plugin --profile desktop add "link:D:/AgentWorkPlace/DSH/dsh-manage-api"

# 或直接从 GitHub 安装
dsh plugin --profile desktop add "github:ZYH1207/dsh-manage-api"
```

装好后重启 DSH（或在插件页重载），打开 **设置 → ManageAPI**。
**不需要另外安装 ManageAPI**：发布包里自带运行时（`runtime/` = `core/ + daemon/`），首次打开会自动起守护进程并在 `~/.manage-api` 建库。
如果你本机已经有一份 ManageAPI 仓库并想用它（开发期常见），在 `config.runtimeDir` 指过去即可，优先于内嵌。

发布者注意：`npm publish` 前会由 `prepack` 自动跑 `npm run runtime:bundle`（从同级 `../ManageAPI` 拷运行时）。
只改了插件、不带运行时的话，`node tools/_smoke_standalone.mjs` 会直接失败。

## 它做什么

| 能力 | 落点 | 状态 |
|---|---|---|
| **主面板（左侧栏图标 + 中央功能区，和 plugins / task-board 平级）** | `sidebar.panellist`（id `manage-api`）+ `main`（key `manage-api`） | ✅ |
| 设置页常驻面板（概览 / 比价 / 决策 / 探针 / 用量） | `settings.section`（id `manage-api`） | ✅ |
| daemon 生命周期托管（attach-or-spawn、孤儿防护） | host 半边 | ✅ |
| 同源只读代理（只认 loopback + 自建 Origin 校验） | `webServer.register('/api/manage-api/*')` | ✅ |
| **站点 / Key 可管理（加站点向导、同步模型、查余额、删站点、加删 Key、账号登录）** | `webServer.register` + 白名单写代理 `lib/write-proxy.js` | ✅ |
| **比价页改价（模式切换 / 单价 / 币种 / 标为免费 / 复制供给，失焦即存）** | 比价页 → `PATCH /api/offers/:id` + `POST /api/offers/:id/duplicate` | ✅ |
| **决策页手动排序（↑↓ / 恢复自动）** | 智能决策 → `PUT /api/decisions/:key/order` | ✅ |
| **站点落价工具集（应用分组 / 改分组倍率 / 恢复站点值 / 识别分组 / 站点排序 / 账号登录）** | 站点卡 → `apply-group` / `group-ratio` / `restore-ratio` / `detect-groups` / `reorder` / `login` | ✅ |
| **基准价全量写（单条编辑 / 删除 / 从站导入 / 广场导入 / 内置参考价）** | 基准价页 → `PUT/DELETE /api/benchmarks*` + 三种导入 | ✅ |
| **免费池写操作（配额上限 / 平台增删 / 连接轮询 / 签到 / 刷新 / 诊断 / 账号管理）** | 免费页 → `/api/free/*`（14 条路由全接通） | ✅ |
| **网关开关（打开 / 关闭，带确认）** | 接入页 → `PATCH /api/gateway` | ✅ |
| **忽略模型（按厂牌分组、整组勾选、搜索，写 `ignoredModels`）** | 比价页弹窗 → `PATCH /api/settings` | ✅ |
| **模型接入（原「自动 DSH」）：选一个未忽略模型 → 写进 DSH 的 manage-api provider 并设为默认模型** | 接入页卡片（原网关页，第 2 个页签）→ `POST /api/manage-api/dsh-model`（`configEditor` + `agentDefaultModel`） | ✅ |
| **接入免费模型（开关在免费页；免费池模型以 `free/模型名` 接入，调用强制走免费通道）** | 免费页开关 → `PATCH /api/settings`（daemon `applyDshSettings`） | ✅ |
| 模型选择器刷新（写完立刻让输入框下方的选择器看到新模型） | host 广播 `llm/adapters-updated` + 客户端 `ctx.modelDirectories.catalog.refresh()` | ✅ |
| 诊断：宿主真实可选的 provider × 模型（含 `resolveModelInfo` 逐条结果） | `GET /api/manage-api/dsh-catalog` | ✅ |
| 最近请求路由决策（**不再展示 / 导出 Key**；接入地址收进模型接入卡） | 接入页底部（原网关页） | ✅ |
| 请求观测（`llm/stream` tee，取 usage/finish/ttft） | host 半边 | ✅ |
| 会话成本 chip（本会话 token / 调用次数） | `conversation.chat.assistant-actions` | ✅ |
| 真实流量回写评分（非 ManageAPI 渠道用量） | `POST /api/ingest/usage`（daemon 侧 ~50 行） | ✅ |
| 系统提示注入实时上下文 | `systemPrompt.context`（30s 刷新缓存） | ✅ |
| 模型/用量工具（给模型用） | `tools.register`：`manageapi_status/models/usage` | ✅ |
| `/manage` 命令（给人用，不进模型上下文） | `commands.register` | ✅ |
| 预算熔断 + 面板告警 | `tools.guard` + `settings.section` 顶部横幅 | ✅ |
| 模型列表动态化 | `llm.registerModelDiscovery` | ⛔ 受限（改由「模型接入」写 provider 模型列表，见下） |

### 为什么"模型列表动态化"没做成

`llm.registerModelDiscovery(settingsNs, discover)` 只能为**插件自己拥有的 settings 命名空间**注册发现器；
ManageAPI 这个 provider 的命名空间属于 `llm-pi-ai`，第三方插件无权注册（会与它冲突）。
所以模型选择器里那两条硬编码模型仍由 `llm-pi-ai` 的配置管理，插件侧改用三条路覆盖同一需求：
`manageapi_models` 工具（模型可自查）、`/manage models` 命令（人可自查）、设置页「比价」子页（全量视图）。

## 入口在哪

- **主面板**：左侧栏的 ManageAPI 图标（和「插件」「任务板」同一列）→ 在中央主视图整页打开，宽屏布局、可滚动。
- **设置页**：设置 → ManageAPI（同一面板的紧凑版，随时可达）。
- **会话里**：每条助手消息下方的 `⇄ N tok / M 次` 成本 chip；以及 `/manage` 命令。

## 模型接入（原「自动 DSH」）与「不再展示 Key」

两件事是一起的：DSH 用户不需要拿 ManageAPI 的网关 Key 去填别的客户端——模型直接写进 DSH 自己的 provider 即可。

- **模型接入**（接入页卡片，原网关页、第 2 个页签）：列出 `modelIndex` 里**未被忽略**的模型，点选即保存。
  host 半边用 `configEditor.edit()` 把 `{id, name}` 幂等追加到 provider（`dshProvider`，默认 `manage-api`）的 `models` 列表，
  再调 `agentDefaultModel.saveSelection({provider, model})` 设为默认模型。纯写 DSH 配置，不碰 ManageAPI 的库。
  卡片内附接入地址（原「网关入口」卡收编成一行）与「网关未启用」告警。
- **接入免费模型**（开关在免费页）：daemon 侧裸名只路由付费池、`free/模型名` 前缀强制免费池，
  所以免费池独有的模型只有在开关打开时才以 `free/模型名` 进接入列表（设置键 `settings.dshFreeModels`，默认关）。
- **不展示 Key**：接入页只留「最近请求」路由决策表；`/state` 响应里
  `gateway.keys[].key`（明文）与 `providers[].adminToken`（AES 密文）在 host 侧 `sanitizeState()` 剔除后才下发到渲染进程。
  daemon 的 `/v1` 与 Key 鉴权**保持不变**（DSH 的 manage-api provider 仍然走它），只是插件不再展示、不再引导复制。

## 界面与网页版一致（怎么做到的）

面板不是另画一套 UI，而是**把 ManageAPI 网页版（`web/style.css`）的样式表作用域化后内置进插件**：

- `tools/vendor-theme.mjs` 读 `../ManageAPI/web/style.css`，把 `:root` → `.ma-root`、
  `[data-theme='dark']` → `.ma-root[data-ma-theme='dark']`、`html/body/*` 这些宿主级锚点改写掉，
  其余 710 个选择器全部加 `.ma-root` 前缀（越界 0），产出 `lib/theme.js`；
- `tools/embed-theme.mjs` 把这张表灌进 `lib/client.js` 的 `// >>> theme:begin … // <<< theme:end`
  标记块之间（客户端是手写 bundle、没有构建步骤，所以样式必须内联）；
- `lib/client.js` 用 React 重写 DOM，但**沿用网页版的 class 与结构**（`.topbar` / `.card` /
  `.table-wrap` / `.stats` / `.badge` / `.notice` / `.score-wrap` …），所以配色、圆角、字阶、
  状态色、表格样式与网页版一致；明暗主题跟随宿主（`prefers-color-scheme`），深色 token 直接复用。

改了网页版样式后重新生成：

```bash
npm run theme        # = vendor-theme.mjs && embed-theme.mjs
npm run check        # 70 项自检（含渲染冒烟）
```

不做的两件事：**不用 iframe**（拿不到主题 token / 明暗切换 / locale），**不重写 `web/app.js`**
（5700 行、47 处全量 innerHTML 重渲染，搬不动也没必要）。

## 写操作怎么走（为什么不直连 4319）

面板上的「加站点 / 加 Key / 同步模型 / 删站点」**不直连 daemon**，而是发到插件自己的
`POST /api/manage-api/write`，由 `lib/write-proxy.js` 按白名单转发：

- 白名单只有 12 条（站点 CRUD、同步、识别系别、查余额/用量、账号登录、Key 增删、改设置、跑探针），
  不在表里的一律 403 —— 避免把 daemon 的整个管理面变成免鉴权插件路由；
- 请求体固定 `{ method, path, payload }`，**不接受 query**（防止绕过瘦身裁剪）；
- daemon 的写接口多数 `return buildState()`（实测 416KB），这里只回传小字段
  （`sync` / `loginResult` / 新建站点的 id），客户端写完后自己重拉 `/api/manage-api/state`；
- 失败文案原样透传 daemon 的中文提示（「站点名称不能为空」「该 API 端点已存在」）。

## 常用命令

```text
/manage            概览：站点数 / 供给数 / 最划算的站 / 今日用量 / 预算
/manage models     模型比价（★ = 该模型最便宜的站）
/manage models glm 只看匹配的模型
/manage usage      今日全渠道用量 + 本进程观测到的会话
/manage budget     本会话 / 今日预算与是否已熔断
```

命令结果直接显示在会话里，**不会进入消息历史、不发给模型**。

## 依赖关系（重要）

- **不重复造轮子**：选站、换站、记账、探针都在 ManageAPI 的 daemon 里，插件只做"让 DSH 知道这些"。
- **daemon 在跑 = 最有利状态**：插件探测到 `/api/health` 通就 **attach**（不抢实例锁、不写库、退出时不动它）。
- **只装了插件端也能用**：插件会自己 spawn 内置/依赖的 ManageAPI 运行时（`ELECTRON_RUN_AS_NODE=1`），DSH 退出时一起停。
- **唯一写通道是 daemon HTTP**：插件不在宿主进程里写 `db.json`（两个进程同时写会互相覆盖）。

## 运行时解析顺序

1. `cordis.patch.yml` 里的 `config.runtimeDir`（显式配置永远第一）
2. 包内 `runtime/`（内嵌形态，**默认**：发布包里自带，装完即用）
3. npm 依赖 `manage-api`（用户自己在同一个 profile 里装了才命中）
4. 同仓开发目录（`dsh-plugin/..`）

内嵌运行时由 `npm run runtime:bundle`（= `prepack`）从 `../ManageAPI` 的 `core/` + `daemon/` 拷来，
只带运行时、不带 `web/`；版本写在 `runtime/runtime.json`，面板顶栏显示「运行时 x.y.z」。
内嵌优先于依赖，是为了让运行时的版本和面板本身始终出自同一次发布。

因为没有 `web/`，`http://127.0.0.1:<端口>/`（以及 `/#help`）只有 API，页面是 404。
面板按 `health.runtime.web` 判断：没有网页端时就不显示顶栏「文档」和设置页「网页版」按钮，
运行时徽章的 title 里写明怎么拿回网页端（另装 ManageAPI + `runtimeDir`）。

## 配置项（都在 `cordis.patch.yml` 的 `config` 里）

```yaml
- insert:
    - id: manage-api
      name: dsh-manage-api
      config:
        port: 4319              # daemon 端口（默认 4319）
        autoStart: true         # 探不到 daemon 就自己拉起
        runtimeDir: ""          # 显式指定 ManageAPI 目录；空则按「运行时解析顺序」找
        waitMs: 10000           # 冷启动等待上限
        ingestExternalUsage: true  # 把非 ManageAPI 渠道的真实用量回写给 daemon
        promptContext: true     # 把站点/比价/用量注入系统提示词上下文
        mainPanel: true         # 注册左侧栏图标 + 中央主面板；false 则只留设置页分区
        budget:                 # 0 = 不设限；超限后拒绝一切工具调用逼模型收尾
          sessionTokens: 0
          dailyTokens: 0
```

> 预算只作用于**工具调用**：模型请求由宿主直接发出，插件是旁观者。拒绝一切工具后 agent
> 无法继续扩大动作面，配合提示词里的超限警告通常会自己收尾。

## 安装（开发期）

```bash
# 在 profile 里安装并注册 bundle
dsh plugin --profile desktop add "link:D:/AgentWorkPlace/DSH/dsh-manage-api"
# 或：dsh plugin --profile desktop add "github:ZYH1207/dsh-manage-api"
# 再把 "dsh-manage-api" 加进 profile package.json 的 dsh.profile.bundles
```

## 排障

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 面板显示「宿主路由返回了非 JSON 响应」 | 客户端与宿主的 API 前缀不一致（曾是 `dsh-manage-api` vs `manage-api`） | 已修；刷新页面即可。`scripts/check.mjs` 有一致性断言 |
| 重启 DSH 后面板一直 401 / 非 JSON，但 `/manage` 和工具都正常 | 路由注册用了 `ctx.get('webServer')` 一次性探，激活早于 webServer 就绪时**永久跳过注册** | 已改为 `ctx.inject(['webServer'], …)`，等依赖就绪再注册；自检里有断言 |
| 面板状态「未运行」但端口 4319 有进程 | 那个是旧进程，不认识 `/api/ingest/usage` | 关掉旧进程让插件自己 spawn（`mode: owned`），或用面板的「重启托管」 |
| DSH 能看到模型但调不通 | daemon 没跑（provider 指向 `127.0.0.1:4319`） | 设置页 → ManageAPI → 「启动托管」 |

## 安全

- 所有插件路由只允许 **loopback** 来源；跨站请求（`Sec-Fetch-Site: cross-site` / 非回环 Origin）一律 403。
- 写操作强制 `application/json`（`<form>` 发不出来），堵掉恶意网页的表单/图片触发。
- 本机环境装了 `dsh-remote-web-ui` 且开着隧道，所以这条约束不是可选项。

## 变更记录

- **0.29.3** —— 暂停的站，状态灯变灰（用户：「暂停站状态灯变灰」）。灰档排在四档之前：暂停的站不参与选站、也不采集账单，此刻的登录态没有意义，红灯会让人以为需要去续期。灰灯同时关掉呼吸动画（`login-dot.grey{animation:none}`）——一闪一闪的灰灯看起来像在报告实时状态。颜色用 `--faint`，卡片本身已有 `is-paused` 虚线与瓦片降透明度，两者叠起来「这张不参与」一眼可辨；恢复启用后立刻回到红/绿/黄。判据写进自检（暂停优先于 `hasAdminToken`，且灰灯必须无动画），`tools/_smoke_card.mjs` 增加一段「把第一张卡临时置为暂停再渲染」的冒烟，实测输出 `状态灯：dot login-dot grey → 灰灯且不呼吸 ✓`。
- **0.29.2** —— 站点卡头部两处细节（用户贴图：名字「秋」后面空一大截，外链和站系徽章像停在半空；并要求复查状态灯）。① 名字空格来自面板自带的覆盖样式 `.prov-card .prov-id b{flex:0 1 auto;min-width:4.2em;max-width:320px}`：`4.2em`（15px 字号 ≈ 63px）是给长名字留的宽度下限，短名字就把这段空白吐在名字后面。网页端 `.prov-id b`（`web/style.css:912-915`）只有 `max-width:320px` + 省略号、没有 `min-width`，所以插件这边也去掉下限，名字按内容占位，外链与徽章紧贴名字；真窄到放不下时先裁名字（徽标是 `flex:none` 不让位）。② 状态灯照网页端 `loginLightDot` 重新对了一遍：判序必须是「未登录 → 已失效 → 可自动续 → 其余」，因为没登录的站 `tokenStatus` 可能还留着上一次的 `invalid`，先判 invalid 会把「从没登录过」说成「已失效」；颜色/文案（红：未登录 / 登录态已失效，绿：可以自动续期，黄：有令牌但不会自动续期）与 daemon `renewModeOf()` 的三个取值（`refresh` / `login` / `null`）一一对得上。自检 **258 项**（呼吸灯那条从「有函数就行」升级成逐档判据 + 判序 + 文案；站点名那条改为禁止 `min-width` 下限）。
- **0.29.1** —— 用户确认「运行时不带 web」之后，补掉由此产生的 404：内嵌运行时不打包 `web/`，而 `daemon/server.js` 的静态根就是 `<运行时>/web`（`WEB_DIR = resolve(__dirname,'../web')`），所以 `http://127.0.0.1:4319/` 和 `/#help` 都会 404——面板顶栏的「文档」、设置页的「网页版」正好点进去。现在 `lib/runtime.js` 新增 `hasWeb()`（查 `web/index.html`），`health.runtime` 多报一个 `web: true|false`；面板拿到 `false` 时：① 顶栏「文档」按钮整颗不渲染；② 设置页「网页版」换成一行「未随包提供网页端」，title 说明怎么恢复（另装 ManageAPI + `runtimeDir`）；③ 运行时徽章的 title 追加「没有网页端：`http://127.0.0.1:<port>/` 只有 API」；④ 「打开工作台」在宿主没给 layout 时的兜底文案不再叫人「用右边网页版」。判据来自运行时目录而不是版本号，所以你把 `runtimeDir` 指向一份带 `web/` 的仓库后，这三个入口会自动回来。自检 **258 项**（新增 1 条：hasWeb 接进 health + 面板按 `runtime.web` 隐藏入口 + 有「未随包提供网页端」兜底）。
- **0.29.0** —— 用户：「如果他们只在 dsh 下载这个插件，能用完整的功能吗」。答案是**不能**，而且原因不在运行时本身，在打包：`peerDependencies` 里把 `manage-api` 标成 optional（包管理器不会装），`files` 又不带 `runtime/`，于是 `lib/runtime.js` 的四条候选路径全部落空，新用户装完只看到「daemon 未运行 / 读不到 db.json」的空壳。这次把「下载即用」补齐：① 新增 `scripts/bundle-runtime.mjs`（= `npm run runtime:bundle`，挂在 `prepack`）：从 `../ManageAPI` 只拷 `core/ + daemon/`（**不**拷 `web/`，面板自己渲染）到 `runtime/`，写 `runtime/runtime.json` 记录版本；源目录不可用但已有 `runtime/` 时保留旧产物并退出 0，这样 CI 只 checkout 插件也能打包。② 运行时解析顺序改成 **config → 内嵌 → npm 依赖 → 同仓**：内嵌和面板出自同一次发布，版本口径最稳。③ `health` 新增 `runtime: { dir, source, version, tried }`，面板顶栏多一个「运行时 0.5.0」徽章；缺运行时则变成红色「缺运行时」，title 里列出所有候选路径与补救办法，而不是只让数据区报读不到。④ 站点页空态从「还没有站点 / 先添加一个中转站」升级成三步引导（新增站点 → 密钥 → 完整同步 → 账号登录），并写明「插件自带运行时，不需要另外安装 ManageAPI」。⑤ 新增 `tools/_smoke_standalone.mjs`：按 `files` 把发布内容拷到一个空目录，从那里解析运行时（必须命中 `embedded`）→ 用独立 `MANAGE_API_HOME` 与独立端口真起 daemon → 等 `/api/health` → 断言首跑自己建出 `db.json` → 打 `/api/state`。这一步不碰本机 ManageAPI 仓库、不碰 `node_modules`，是「只装插件也能跑」的硬证据（实测 0.5.0 通过）。自检 **257 项**（新增 5 条：发布包带 runtime、解析顺序、运行时徽章、首次引导、打包脚本边界）。
- **0.28.4** —— 用户：「修改决策按钮时，颜色变化并不跟手，还有为什么插件端侧重变化之后，网页端也会变化呢，这两个不是应该分离吗」。两件都是真问题，根在同一个地方：面板的「决策侧重」原来直接 `PATCH /api/settings { decisionMode }`——那是 daemon 的**全局路由偏好**，网页端和网关的真实选站都读它，插件一改当然全跟着变；而按钮的 `active` 只认 `state.decisionMode`，得等下一次 `useApi` 轮询（最长 15s）回来才变色，所以点击像没反应。现在：① 档位改成**面板本地**（模块级 `decisionViewMode` + `useState`），点下去立刻变色、不发请求、不写 daemon；② 新增 `decisionCandidatesForPanel()` 本地重排，口径照抄 `core/decision-mode.js#orderKey / compareByMode`（价格档比名义价、性价比档比有效成本、质量档先比质量再比价，可用性永远优先，打平按样本多→offerId），所以本地档位与 daemon 档位相同时顺序和原来完全一致；③ 手动顺序（`decision.manual`，即用户点过置顶/↑↓）时**不**本地重排——那份顺序是用户点出来的，重排等于抹掉它；④ 面板头部与底部提示写明「本页按 X 重排；真实选站仍按 Y」，不再让人以为这里改的是路由偏好。想改真实选站口径就去网页端改一次，面板默认跟随它。自检 252 项（新增 1 条断言：不允许再写 `settings.decisionMode`，且必须有本地重排函数）。
- **0.28.3** —— 用户：「这块也不一样，插件端的刷新决策按钮可以删掉」。决策页工具条上确实多了一个网页端没有的「刷新决策」（`loadDecisions(true)`）：它和顶栏的「全站刷新」重复，还把同排的搜索框挤成一条窄缝。删掉之后工具条与网页端 `toolbar` 完全同构——左边「决策侧重」+「按对话长度看」两段 `mode-inline`，右边只剩搜索框与「可见 / N 个模型」计数；重新取决策改由顶栏全站刷新触发。`DecisionView` 里的 `loading` 仍被两段开关与错误条使用，`loadDecisions` 也仍被别处调用，没有留死代码。自检 **251 项**仍全绿。
- **0.28.2** —— 用户又贴了两张对比图：「阈值瓦片有两个¥，自动续期多了好多字，分组没显示倍率，分组名字截取也没做全局」。四项都是真 bug。① **阈值双符号**：`monitorMoney()` 本身已经带 `priceSym()`，卡片又手写了一个 `'¥'`，于是渲染成 `¥¥10.00`——改成只调 `monitorMoney(limit)`，符号只出现一次。② **续期瓦片太长**：那句「会自动续期：快到期时用刷新令牌换新的…」原来渲染成一个可见的 `div`，把瓦片撑成两行；按网页端 `renewalTile` 收成「徽章 + 到期日 + 一个按钮」，说明只进 `k` 的 `title`，错误尾巴截到 16 字，`已过期` 也落在日期位。③ **分组胶囊没倍率**：卡片一直在读 `g.tag`，而 `monitorKeyGroupsOf()` 从来没产出过 `tag` 字段——标签是一段死代码；新增 `monitorGroupChipTag(groupOffers, group)` 一比一照网页端 `groupChipTag`：同组倍率不一致 → 「混合」，没有倍率时按价格形态给「免费 ×0 / 手填价 / 未落价」，有倍率 → `×N` 并按 `ratioToneClass` 上色；供给还没拉回来时退回分组公布倍率。④ **分组名截断没做全局**：壳的 `EXTRA_CSS` 补一条 `!important` 兜底（`.group-name` / `.group-chip .chip-name` / `.gtag` 统一按 `--gn-max` 截，容器只负责给 112 / 180 / 210 / 150px），站点卡胶囊名再写一层内联兜底；网关页分组原来是裸文字、改套 `.group-name`，免费页 `gtag` 补 `title`，决策页分组徽章补 `title`。另把 `monitorSiteCard / monitorBuildViews` 挂进 `__internals`，新增 `tools/_smoke_card.mjs`：拉真实快照渲染站点卡，逐项核对「无双符号 / 无可见续期长句 / 胶囊带倍率标签 / 分组名带截断」。自检 **251 项**全绿（新增 4 条断言）。
- **0.28.1** —— 用户：「站点页、比价页和决策页的前端页面还是我网页端不一样」。上一版只对齐了行为和字段，**页面骨架**还是插件自己的那套，这次按网页端 0.5 的 DOM 一页页重排。① **决策页**：列从「# / 站点 / 分组 / 价格 / 质量 / 有效成本 / 首字 / 状态」8 列改成网页端的 **9 列**「# / 站点 / 首字TTFS / 输出速度TPS / 价格 / 质量 / **排序键** / **命中率** / 状态」——分组徽章与上游模型名缩进站点格的第二行，原「分组」「有效成本」两列撤掉，命中率从价格格下面的小字升成独立一列（副行 `实测 / 实测·少 / 探针 / 先验`），排序键列按当前「决策侧重」显示主值（质量 / 名义价 / 有效成本）与副行说明（首行「最低/最高」，其后「比上一条高出/低了 X%」，`orderReason` 其余取值给短标签）。工具条合并成一行：左「决策侧重」+「按对话长度看」两段 `seg`，右侧搜索 + 刷新，不再各占一整行。底部提示改口成「按上方『决策侧重』排序（…）」，不再写死「有效成本」。② **比价页**：从 12 列收到网页端同款 **9 列**，撤掉「币种/单位」「首字」两列（币种由顶栏全局开关决定，首字属于决策页的分档口径），表头「综合成本」保留 `¥/M` 副行。③ **站点页**：续期瓦片并进第三格 `.prov-tiles--3`（阈值·状态 / 充值汇率 / 自动续期），删掉单独占一行的 `.prov-renew`；动作行收敛成网页端 7 个——**账号登录 / 完整同步 / 同步详情 / 密钥 / 分组倍率 / 用量核对 / 导出配置**（「应用分组」「查余额」「整理分组」撤掉，分组倍率窗格里的「重新读取」承担读分组）；新增「同步详情」弹窗：把 `full-sync` 回执（`identity / pricing / keys / models / changes / balance / notes / errors / elapsedMs`）逐阶段列出来，没有回执时退回站点自述与上次同步时间。同步设置面板的占位符改回网页端原文（`同步间隔（分钟）` / `告警阈值（$）` / `默认充值汇率`）并带同名 title。自检 **247 项**全绿（新增 3 条骨架断言：决策九列 / 比价九列 / 站点三格 + 同步详情；两条旧断言从「续期独占一行」改成「续期并进三格」）。
- **0.28.0** —— 跟母仓 ManageAPI **0.5.0** 对齐（网页端这一轮的改动全部落进面板）。① **决策页**：真实速度改按对话长度分档（短 <60k / 中等 60–180k / 长 ≥180k token），工具条多一段「按对话长度看」，表头拆成「首字TTFS」「输出速度TPS」两列（原来一节「首字」塞 mmss），质量列把「体验」改口「快慢」并标 `实测 / 实测·未同档 / 探针（压回）`；第一行改成「置顶」（写 `PUT /api/decisions/:model/order`，再点一次清空回自动），其余行保留 ↑↓。数据全用 daemon 新字段 `trafficSpeedByBucket / trafficTtftBucket / trafficTtftMatched / trafficSpeedSamples` 与 `experienceDetail.bucketMatched / confidence / samples`，没有真实流量样本时逐级退回全档实测、再退回探针，并在第二行写明是哪种数。② **站点页**：手填令牌整体下线（卡片不再有「填写/更换」、弹窗不再有 token 窗格），换成「自动续期」瓦片——徽章 `未登录 / 已过期 / 自动 / 不续期`，没有登录态给「账号登录」、有的话给「立即续期」（`POST /renew {}`）；「整理分组」按钮也撤了（网页端同款精简）。③ **未采集要说话**：概览「真实花费」三分支——`N 个站点登录态已失效，续上才读得到账单`（带「全部续期」，串行续期后重采）、`还没有站点登录态`、`有站点没开账单接口`。④ **断流分四态**：`ok` 成功 / `ok-cut` 「已交付 · 客户端先关」/ `client-aborted` 「取消」/ 其余「断流 · 失败」，接入页成功计数与告警聚合也把 `ok-cut` 当成功。⑤ **探针**：一次最多 20 个、按最久没探的轮转，toast 单独报「K 个在冷却中跳过」。⑥ **全站刷新**：顶栏刷新除了重拉 `health/state`，还会给 `MonitorView / OverviewView` 一个 `refreshSeq`，让监控与账单绕过 60s 缓存一起重拉。⑦ 分组名统一截断（`--gn-max`：站点卡 112px / 按钮 210px / 比价列 180px），比价页低样本提示改「已向全局水平收缩」。自检 244 项全绿（原 4 条手填令牌/旧 `gatewayOutcomeCell` 断言的断言改成新口径）。
- **0.25.0** —— 用户报「登录提示系别识别不出之后，没有继续按钮」。根因是这版宿主渲染层里 **`window.confirm` 不弹**：插件在 409 `needConfirm` 时调 `window.confirm(...)` 问「要不要试探」，它直接返回、界面毫无反应，于是用户只看到一行红字、没有可点的按钮，流程断在那里。同一个坑还影响「删除站点」「删除 Key」「全部恢复为站点值」——以前点了像没发生。三处一起改：① 新增 `ctx.askConfirm(text, run)`：把动作挂起、在面板里画一层确认条（遮罩 + 问句 + 确认/取消 + alertdialog 语义），12 秒没人理会自动收起且**不执行**任何动作；② 登录窗格收到 409 不再弹原生框，改成表单下面的行内确认条「继续尝试两种协议 / 取消」，点继续才带 `confirmUnknown: true` 重发；③ 宿主 `daemonSend` 以前只把 `body.error` 字符串带回来，**`needConfirm` 这个附加字段会被丢掉**，面板根本收不到信号——现在整个错误体透传（`Object.assign({}, body, {message})`）。实测（预览壳）：点删除 → 确认条出现「删除站点「秋」？它的 Key 和模型列表会一起删掉…」，按钮为 确认 / 取消，点取消后确认条消失且没有发出任何写请求。⚠️ 这次也动了宿主半边（`lib/daemon.js`），**要重启 DSH**。自检 220 → **228 项**。
- **0.24.0** —— 用户报「配额清空之后保存，还是会显示失败」，弹的是 daemon 原话「配额需要包含一个不小于 0 的上限」。查下来是**清空这条路从来没通过**，三层各折了一次 null：① 客户端把清空表达成 `{ quota: null }`；② 客户端 `writeOp` 用 `payload || {}` 兜底、宿主 `daemonSend` 用 `payload ?? {}` 兜底——好在它们折的是**外层** payload，没影响 quota 字段；③ 真正的坑在 daemon 的 `const quota = ctx.body?.quota ?? ctx.body ?? null`：`ctx.body.quota` 是 `null` 属于 nullish，`??` 于是回退成**整个 body** `{quota:null}`，`setFreeQuota` 收到一个没有 limit 的对象 → `normalizeQuota` 返回 null → 抛这句话。daemon 的 clearing 分支只在「整个 body 是 null」时才命中。改法（不动 daemon）：清空时客户端把 payload 发成 **`null`**（不是 `{quota:null}`），并把两处 `|| {}` / `?? {}` 兜底改成只折 `undefined`，这样宿主转发出去的 body 就是字面量 `null`，daemon 直接走 clearing。实测：先把上限设成 1，再用 payload null 清空 → 返回 200、`freeQuota = null`。⚠️ 这次动了宿主半边（`lib/daemon.js`），**要重启 DSH 才生效**，光刷新面板不够。自检 217 → **220 项**。
- **0.23.0** —— 用户说「最右侧三个按钮紧凑一点，要不然挤的站点名字一点都看不到了」。量了一下才看清有多狠：347px 宽的站点卡上，右边那一簇（同步时间 + 名次拖手柄 + 编辑 + 暂停 + 删除）要 **135px**，`codexpert` 的站点名只剩 **0px**、`哈利恩` 只剩 7px——名字直接被挤没了，不是显示得难看的问题。改法：① 三颗图标按钮从 26px 收到 **22px**、间距 6px→2px、删除键左边距 4px→2px，右边整簇降到 **107px**；② 站点名改 `flex: 1 1 auto` 抢剩余宽度，并加 4.2em 下限——放不下时**先裁徽标**，绝不把名字压成一个字；③ 类型 / 免费 N / 已暂停三枚徽标 `flex: none` 且字号收到 10px。改完名字宽度：普通卡 107px、长名卡 63px、最挤的 `codexpert` 从 0 → 63px（4 个字 + 省略号）。自检 214 → **217 项**。
- **0.22.0** —— 用户问「这一块的配额是怎么设计的，为什么选择 1 之后就没办法调回 0 了，重新思考下该怎么设计」。先查清事实：daemon 的 `core/quota.js normalizeQuota` 只拒绝 `limit === null || limit < 0`，**0 完全合法**；宿主白名单 `lib/write-proxy.js` 放行 `POST /api/offers/:id/free-quota`；用预览壳猴补 `window.fetch` 实测，输入框改成 0 后客户端**确实**发出了 `limit: 0`。所以写通路没坏，坏在输入框本身：① 用的是 `<input type=number>`，这种输入框**不支持 `select()` / `selectionStart`**，聚焦时光标只会停在「1」后面，直接敲 0 就变成「10」——这就是「改不回 0」的真正原因；② 只在 `onBlur` 提交，敲完不点别处等于没改；③ 填 0 成功后渲染成「0/0 次 + 满格灰进度条 + 状态：额度用尽」，看着像坏了，而不像「我把它停用了」；④ 「清空 = 不限量」和「0 = 停用」两个相反意图挤在同一个输入框里，还没有校验和回滚。改法：输入框换成 `type: 'text'` + `inputMode: 'numeric'` + **聚焦全选**（敲什么就是什么），回车提交、Esc 还原，只收「不小于 0 的整数」，非法值或写失败一律把输入框改回原值；配额列对 `limit <= 0` 显示「停用中」而不是满格灰条，状态列把服务端的「额度用尽」改说成「已停用」；「不限」（null）与「上限 0」（停用）在读取层就分成两种状态。自检 208 → **214 项**。
- **0.21.0** —— 用户对着接入页的「最近请求」表问了三件事：「这个标头是怎么回事」「为什么选中站点没有显示站点，我想显示站点/分组」「为什么 token 显示都是 —」。三处都是真 bug，根因各不同：① **标头**是「h3 最近请求」直接塞进了 `.table-wrap`（表格容器）里，下面又有一行 `.group-head` 写着「路由决策 37 / 40 成功」——那是网页版的分区标签，在这里既没有分区也没有卡，看着像残留的 tab。改成页面里其它卡一致的 `card` + `card-head`：标题「最近请求」+ 副标「按时间倒序 · 最近 N 条 · 成功 37 / 40」，右侧一句「站点 / 分组 = 这次请求实际选中的供给」。② **选中站点看不到站点**：这一格只调了 `gatewayGroupChip()`，而它渲染的是**分组**胶囊——所以只显示「国模-0055 p哥」这类分组名，站点名根本没进 DOM。现在两段都渲染：站点名 → `/` → 分组胶囊（列名同步改成「站点 / 分组」，站点名过长省略，`title` 留 id）。③ **token 整列「—」**：daemon 里 `usage` 存的是 **OpenAI 字段**（`prompt_tokens` / `completion_tokens` / `total_tokens` / `prompt_cache_hit_tokens`），插件读的是 Anthropic 的 `usage.input` / `usage.output`，两个都是 `undefined` → 0 → 打印「—」。现在优先 `total_tokens`，回退 `prompt + completion`（顺带兼容 input/output），hover 显示「prompt 115.9K / completion 214（prompt 里 115.5K 命中缓存）」。真机/预览核对：表里现在是 `秋 / 国模-0055 p哥`、token 列 `116.1K` 这种真实数值。
- 自检 204 → **208 项**（新增 `[3o/4]` 四条：token 口径、站点/分组两段、卡片头、配套样式）。

- **0.20.0** —— 用户问「站点卡片右上角暂停、恢复监控的按钮是不是得优化一下」。查下来四处可优化：① **两种状态画的是同一个 ⏸**：暂停中的站点上那颗「暂停」点下去其实是恢复，图标在说反话。现在按状态选图标（运行中 ⏸、已暂停 ▶），标题和读屏文案跟着换（`aria-label="暂停监控：秋"` / `"恢复监控：哈利恩"`），并按 WAI-ARIA 的规范不再加 `aria-pressed`——标签本身随状态变，再给 `aria-pressed` 会被念成「恢复监控，未按下」。② **提示把后果写清楚**：暂停是「不进比价、决策、探针和同步，随时可恢复」，恢复是「重新接请求、跑探针、进比价」（网页版 toast 同款口径），比原来干巴巴的「已暂停」有用。③ **命中区 19px → 26px**：13px 图标配上主题的紧内边距，这颗按钮只有 19px 见方，而它右边就是删除键——两个「点错代价很大」的按钮贴在一起，现在统一 26px，删除再往右让 4px。④ **暂停态要看得出来**：▶ 用警示底色（`--warn-soft` / `--warn-strong`）点出来，卡片描边改虚线、数据格子降一点对比。真机点验：哈利恩（原本暂停）点 ▶ → 图标变 ⏸、`已暂停` 徽标消失、已定价从 0/0 变 1/1；再点回 ⏸ → 恢复原状。
- 自检 200 → **204 项**（新增 `[3n/4]` 四条：图标随状态切换、aria-label 与 aria-pressed 的取舍、提示文案、命中区与配色）。

- **0.19.0** —— 用户要求重排站点页：「加一个最近倍率变动的组件？还有同步记录的组件（参考网页端），站点排名和最近路由明细的组件删掉；最近倍率变动和上游公告放在同一高度，告警动态放到最下面」。① **删两张卡**：「站点排名」（探针得分 / 在线率 / 首字，数据来自 `state.siteRanking`，而站点卡上已经有阈值、倍率、在线状态）和「最近路由明细」（40 条 routing，概览页的实时流量已经覆盖）；自检里原来的断言改成断言这两个组件「已经不在了」。② **新增「最近倍率变动」**：读 `/api/monitor` 的 `changes`（daemon 每次同步跟上一次比，`{providerId,key,from,to,pct,at}`），涨红跌绿、最多 12 条，和上游公告并排等高。倍率用 `×0.2 → ×0.24` 的倍率口径写，不能走金额格式化（原来换个写法就会被印成「¥0.2 → ¥0.24」）。③ **新增「同步记录」**：时间 / 站点 / 耗时 / 结果表，失败行直接给原因——站点的报错正文里常带整段 JSON（`{"code":"TOKEN_EXPIRED","message":"Token has expired"}`）或 Cloudflare 的 HTML 文档，原样铺出去会把整张表撑到横向滚动，现在掐掉 JSON 尾巴、截到 58 字，完整原文留在 `title`。④ **告警动态沉到最底**，并按「站点 + 标题」合并重复项、标 `×N`：一轮同步失败会给每个站点各写一条一模一样的「采集失败」，未读一度堆到 300 条，40 行列表里几乎全是同一条，真正要处理的那条被挤没了；合并后同一原因的告警只占一行。
- 关于「告警动态用不用和同步记录合并」：**不合并成一张列表**。两者语义和写入频率都不同——同步记录是「跑」的日志（每轮每站一条，成功也记，回答「刚才采到了没有」），告警是「事」（派生事件、带已读状态，回答「我现在要不要动手」）；混成一条会把真告警淹在「同步成功」里。真正重复的地方在告警内部（同一条失败被反复记），所以这次做的是**告警去重**，不是并表。如果以后嫌页面太长，更合适的做法是把这两张卡收成一个「告警 / 同步记录」双页签卡，而不是合成一条流水。
- 自检 197 → **200 项**（新增 `[3m/4]` 七条：倍率变动卡、同步记录卡、旧组件下线、版式顺序、告警合并、报错截断、配套样式）。

- **0.18.1** —— 真机（DSH Desktop 窗口）复核 0.18.0 时发现：概览 KPI 卡片的两条副标在窄卡片里被**硬裁**，总金额只显示到「≈ $25.84 · 9/16 个站 · 余额截至 11-02 10:」，真实花费只显示到「今天还没拉到站点账单 · 10 个站采集失败」的前半截。查下来是主题里 `.stat .sub{white-space:nowrap}` 在我们的 `.sub--wrap` 之后生效——**在真机上特异性、`!important` 都没用**（预览壳里同样是这段 CSS 却能正常换行，说明真机里两条规则的注入顺序和我们预期相反，而 `!important` 拼不过同样 `!important` 的 nowrap）。既然改不动样式，就把字省下来：① 总金额副标「9/16 个站 · 余额截至 11-02 10:59」压缩成「9/16 站 · 快照 11-02」（口径没丢，完整说明在 hint 里：近 7 天采集到余额的站点合计、采集失败会停在旧值）；② 真实花费副标「今天还没拉到站点账单 · 10 个站采集失败」压缩成「账单未采集 · 10 站采集失败」。两条现在都能在一行里读完，真机截图逐字核对过。自检仍 193 项（断言跟着改文案）。
- **0.18.0** —— 用户问「余额概览图左边的数轴是怎么设计的，是不是得优化一下」。原来的设计是**直接拿数据最小～最大值四等分**，于是刻度成了 ¥174.12 / ¥173.66 / ¥173.19 / ¥172.72：每格差 0.46 元，既不是整数、也读不出意义，数据一变刻度全变。改成「**取好看的数**」：步长只从 1／2／2.5／5 × 10^k 里选，上下界落在步长整数倍上，同样这段余额现在印 **¥172.50 / ¥173.00 / ¥173.50 / ¥174.00**。三处配套：① **双轴不再共用刻度线**——网格只跟余额走，花费轴刻度单摆右边缘；原来两条轴共用四条网格，余额（¥172.7～174.1）和花费（¥0～1.5）量纲差 100 倍，看着像「花费涨一半余额就崩了」。② **花费轴钉 0、余额轴不钉 0**：花费从 0 起柱高才可比；余额钉 0 会把 1 元波动压成一条直线（`monitorNiceAxis(min, max, intervals, floorZero)` 的第四个参数）。③ **副标题直接写首尾差**——折线画得再准，用户也不该靠数格子猜「掉了多少」，现在是「7 天 ¥173.94 → ¥172.72（-¥1.22，-0.70%）」；首尾都用两位小数，因为 `fmtAmount` 过百会取整，写成「¥174 → ¥173（-¥1.22）」自相矛盾。顺带：图表 `aria-label` 补上「¥173.94 → ¥172.72」，读屏用户也能知道这几天是涨是跌；步长取整后只剩两三条线时（花费数据很小）自动把格数翻倍重算，最多试三次。自检 189 → **193 项**（新增四条：刻度落在整步长、双轴零点策略、副标题首尾差、aria-label 带首尾值）。- **0.17.4** —— 用户问「站点页那几个按钮点开的弹窗，和网页端一不一样」。逐个对着 `ManageAPI/web/app.js` 比了一遍，四处不一样，都补上了：① **密钥面板**多了网页端那条 **API 端点行**（`PATCH {baseUrl}`，整站共用一份，回车即存）；Key 行补上**分组胶囊**（配色同卡片，点一下直接切到「应用分组」并预选这把 Key，省掉「先记住是哪把 Key 再开分组窗口」）和**模型数**；② **用量核对**在面板里原本是「点一下直接 POST」——请求发出去了，结果却只留在 `runWrite` 的 `summary` 里没人看。现在改成开弹窗：**扣费核验**（`N 条上报异常 / 样本正常 / 还没有样本`）、网关用量、站点全站账单、样本对账表（时间 / 模型 / 本地估算 / 站点上报 / 其中缓存 / 差值）、可折叠的站点原始返回，口径照抄网页版 —— **上报要先减掉缓存命中部分再比**，少于 800 token 的短请求一律不判定（字符启发式误差在短请求上会被放大成 +200%），差值为负是正常的（本地按全文数、站点只对未命中收全价）。回执缓存在模块作用域，关掉弹窗再打开还在，进来没有缓存就自动拉一次。③ 为了让回执能回来，`lib/write-proxy.js` 的 `SMALL_KEYS` 补了 `usageCheck` 与 `kind`——宿主 `runWrite` 只回 `summary` 不回 `body`，所以「存完令牌报识别成哪一系」之前一直是 `undefined`。④ 编辑面板补了那句容易填反的提示：「网站地址是卡片上『打开站点』跳的页面；API 端点是程序请求的地址」。**导出配置**仍是禁用：宿主白名单没开这个接口，属已知能力差异，不假装能点。自检 184 → **189 项**（新增 `[3l/4]` 五条：API 端点行、Key 行胶囊与模型数、用量核对口径、按钮开弹窗、回执字段）。

- **0.17.3** —— 0.17.2 那两笔修完还不够：CSS 覆盖顶不掉主题的 `!important`，真实 GUI 里「更换」依旧是「更」；拖动手柄上的名次也一直是空的。① **令牌格改成 badge 与按钮上下两行**（不再塞进同一个 `<b>` 里），按钮独占一行宽 78px，任何窗口宽度都读得全；主题的 `.prov-tiles--3` 列宽覆盖仍保留，但不再指望它救场——`grid-template-columns` 两边都带 `!important` 时谁赢只看注入顺序，赌这个不划算。② **拖动手柄显示名次**：`monitorBuildViews()` 现在给出 `rank: index + 1`，手柄上的 `.prov-pri-no` 显示 1/2/3…，一眼知道这张卡当前排第几。自检仍 184 项（令牌格那条断言改成校验「badge/按钮分行 + rank + 列宽覆盖」）。

- **0.17.2** —— 把「用眼睛看真实 GUI」变成常规手段，顺手修掉它照出来的两个错。① **看见真实页面**：面板一直只能在仓库外的预览壳里截图，真实宿主 GUI（DSH Desktop 的 Electron 窗口，`127.0.0.1:63395`）有启动令牌门禁、token 只在宿主进程内存里，无头浏览器进不去。现在改用 `D:/AgentWorkPlace/DSH/.preview-harness/cap-gui.ps1`（`CopyFromScreen` 截窗口，`PrintWindow` 对 GPU 合成窗口只给白图）与 `gui-click.ps1`（`SetCursorPos` + `mouse_event` 点击/滚轮/组合键）直接操作这台机器上的窗口，截图位图与窗口 1:1，可用像素坐标点击。② **分组胶囊全是「未分组」**：卡片还在读 `monitorBuildViews` 的 `groups`（只有 `key`/`label`/`ratio`），却渲染 `g.name`、`g.mixed`、`g.chipClass`，于是组名一律退化成「未分组」、也不上色。改成读 `monitorGroupStatsOf()` 的聚合结果，并给聚合补上 `label` 与数值 `ratio`——现在显示「国模-0055 p哥 ×0.06」并带 `vchip-cn` 底色。③ **令牌格「更换」被裁成半个字**：3 格布局里第 3 格只有 `0.9fr`，真实 GUI 里按钮只剩「更」。放宽到 `1.18fr 0.8fr 1fr`、允许格内 badge 与按钮换行，并把 `.ghost.tiny` 收紧到 11px。自检 182 → **184** 项（分组胶囊数据源 / 令牌格裁字各一条）。

- **0.17.1** —— 拖拽补上网页端的两件事：跨页落点与靠边滚动。0.17.0 的拖拽只能在**当前这一页**的卡片之间换位置——网站点一多就分页（每页 9 张），别的页的卡片根本不在 DOM 里，于是「把这张挪到第二页开头」没有任何可放的地方；而且拖到列表边缘也不滚动，得先松手、翻页、再拖一次。读 `web/app.js:5130-5246` 后按它的做法补齐：① **页首/页尾落点区**（`.drop-zone[data-drop=prev|next]`，文案「放到上一页 / 放到下一页」，只在拖动时出现、首末页自动隐藏），放上去就插到上一页最后一格 / 下一页第一格；越界时提示「已经是第一页了，没有上一页可以放」（网页端同款文案）。② **靠边自动滚动**：`monitorAutoScroll()` 每帧检查指针离滚动盒上下沿是否 <72px，是就 `scrollTop ±18`，整个页面都能滚，不用瞄准卡片之间的缝隙。③ **落位后翻到那一页**：原来只在当前页内提示「站点顺序已保存」，现在照 `persistOrder()` 改成「「站名」已移到第 N 位」并 `setPage` 到落位所在页——跨页拖完立刻看得到结果。④ **手感对齐**：拖动时源卡 `opacity` 降到 0.45、目标卡出现上下放置线（`.drop-before/.drop-after`），`dragover` 挂在 document 上而不是卡片上。这里踩了一个 vendored 主题的坑：网页端把「正在拖」的类挂在 `body`（`body.prov-dragging .drop-zone{display:flex}`），而 `tools/vendor-theme.mjs` 会把 `body.` 改写成 `.ma-root.`，所以面板必须把 `prov-dragging` 挂到面板根节点——挂 body 上落点区永远 `display:none`（CDP 里量到 `zones[].display` 全是 none 才发现）。自检 179 → **182** 项（跨页落点/靠边滚动/拖动状态宿主/落位提示各一条）。

- **0.17.0** —— 站点卡整成网页端那一套。以前面板的站点卡是自己的一套：状态灯只有一个「有令牌/没令牌」的点、排序靠两张卡各一个 ↑↓ 按钮、密钥和倍率在卡片里**就地展开**、分组胶囊只是灰底文字、没填令牌的站在卡片上没有任何补录入口。现在按用户反馈逐项对齐 `web/app.js` 的 `providersHtml()`：① **呼吸灯**：照抄 `loginLightDot()` 四档（没填令牌=红 / 登录态续期中=绿 / 令牌已失效=黄 / 已填但不是登录态=黄），带 `login-dot` 呼吸动画。② **弹窗**：卡片上「密钥 / 分组倍率 / 用量核对 / 编辑 / 站点令牌 / 账号登录 / 应用分组」全部改成弹窗（`#prov-modal` 的等价物）：`role="dialog"` + `aria-modal` + 点遮罩或按 Esc 关闭，标题沿用网页端的「站名 · 分区名」，卡片本身回到只显示摘要（余额 / 已定价 / Key 数 / 阈值状态 / 汇率 / 令牌）。顺带补齐网页版弹窗里本来就有的两件事——**添加 Key**（标签 / 密钥 / 分组 → `POST /api/credentials`）与**站点信息四栏**（名称 / 网站地址 / API 端点 / 备注 → `PATCH /api/providers/:id`）。③ **拖动排序**：↑↓ 按钮换成网页端同款 `.prov-pri` 手柄（名次 + 六点 grip），按住拖到目标卡上/下半区即插入，落库仍是 `POST /api/providers/reorder {ids}`；手柄聚焦后 ↑/↓ 仍可用，键盘不至于没法排序。④ **令牌格有「填写 / 更换」**：`prompt` 换成弹窗输入，保存后**自动** `POST /api/providers/:id/detect-kind` 并回显识别出的系别（网页端 `set-admin-token` 的流程），省掉「填完还得自己去点一次识别」。⑤ **分组胶囊配色**：照抄 `vendorChipClass()` / `groupChipClass()`——按分组里模型系列上色（`vchip-cn` 国产系 / `vchip-openai` / `vchip-anthropic` / `vchip-google` / 全免费 `vchip-free`），组名在前、倍率跟 `ratio-tone`（>1.2 黄、>2 红）、混杂显示「混合」。主题里这些 class 早就都 vendored 进 `lib/theme.js`，所以**没有新写视觉**，只是把 class 吐对。⑥ 排序/弹窗状态收在 `MonitorView` 一处（`modal`、`drag`），卡片只吃 `ctx`。自检 170 → **179** 项（新增 `[3k/4] 站点卡与网页端对齐` 9 条）。

- **0.16.6** —— 概览三项数字说真话。① **余额折线纵轴刻度**：刻度原来借 `fmtAmount`，而它 ≥100 一律取整，于是 172.72~174.12 四条刻度全印成「¥174 / ¥174 / ¥173 / ¥173」；改成新增的 `monitorAxisText(value, step)` 按**刻度间隔**定小数位（≥10 取整、≥1 一位、≥0.1 两位、更细三位），左边距 54 → 64，首末柱子也夹进绘图区（以前第一根直接盖住「¥173.66」的后半截）。② **真实花费不再把「没采到」画成「花了 0」**：`siteSpend.today.actual = 0` 有两种含义——今天真没花钱，或账单压根没拉到；现在看 `todayFetchedAt / todayRequests` 判断，拉不到就显示「未采集」（有接口时）或「读不到账单」，副标写「今天还没拉到站点账单 · N 个站采集失败」。③ **总金额副标带时间戳**：`≈ $25.84 · 9/16 个站 · 余额截至 11-02 10:59`——余额是逐站采集的快照，站点 Key 一过期就停在旧值，只写覆盖数挡不住「这钱现在还在不在」；副标两行要靠提权覆盖（主题的 `.stat .sub{white-space:nowrap}` 比 `.sub--wrap` 更具体，不改主题、在插件 CSS 里提到 `.ma-root .stat .sub.sub--wrap`）。④ **「需要关注」多一条采集失败**：`runs[].ok===false` 聚合成「余额/账单采集失败 · N 个站」，理由取错误码前缀（这次是 `倍率 ×10`，实际是站点 Key 全过期 `TOKEN_EXPIRED`）。实测这轮 `POST /api/monitor/collect` 10 个站全失败：6 个 401 `TOKEN_EXPIRED`、Nexus 超时、TNT 被 Cloudflare 挡。自检 164 → 170 项（新增 `[3j/4]`）。
- **0.16.5** —— 修 0.16.3 带来的兼容坑：决策页直接 404「未知路由」。host 侧的路由要宿主重载插件才生效，而客户端是刷新面板就生效——插件升级、宿主没重启的这段时间里，决策页会去请求一条还**不存在**的 `/api/manage-api/decisions`，于是整页只剩「读不到决策数据 / 未知路由：GET /api/manage-api/decisions」。现在改成：首选 `/decisions`，请求失败（404 或其它错误）就回退到旧的 `state?full=1` 自己解 `decisions`，等宿主重载后自动走窄路径。自检里那条「决策页只请求 /decisions」也跟着改成「首选 + 必须有回退」，并把「除决策页这一处兼容回退外不许再拉整份快照」写成计数断言（`60-decision.js` 允许 1 处，其它 8 个子页 0 处）。
- **0.16.4** —— 去掉窄窗的「分区」下拉。0.15.0 里 <860px 会把整条页签收进一个 `select`（`分区 [概览 · 状态与排名 ▾]`），多占一行、切换要多点一次，而且它只是页签条的替代品而不是新能力——按用户要求删掉：任何宽度都保留页签条本身，溢出时靠 4px 细滚动条 + 右侧渐隐 + `←/→/Home/End` 走。`lib/client.js` 少 19 行（下拉的 JSX + 三条样式 + 860px 媒体查询），自检里原来那条「窄窗换成下拉」改成反向守卫「不许再有 `ma-tabs-select`」。自检 164 项不变。
- **0.16.3** —— 决策页不再为了 4KB 搬 350KB。`state.decisions` 只出现在 daemon 的全量快照里，于是决策页自己去拉 `GET /api/manage-api/state?full=1` 再从里面挖一个字段——整份 357KB 的 state 就为了那 4KB 的候选排序。现在 host 新增 `GET /api/manage-api/decisions`：由 host 向 daemon 取全量、只把 `decisions` 发回渲染进程（daemon 挂掉时同样有直读 `db.json` 的兜底），实测响应 **3,920B / 44ms**（vs 之前一次全量 357KB），页面提示文案也从「正在读取全量快照…大概 400KB」改成实际做的事。9 个子页现在**没有任何一处**再请求整份快照（自检加了断言，防止又被写回去）。`?full=1` 本身保留，排障仍可用。自检 161 → **164** 项（新增 `[2d3] 决策数据只拉一个字段` 3 条）。
- **0.16.2** —— 比价表 12 列排得下了。实测面板宽度 1062px 时表格自然宽度 1161px（溢出 99px），而主题把**最后两列**（综合成本、价差）`position:sticky; right:0` 吸附在右边缘——于是溢出部分不是被滚动条接住，而是被吸附列**盖住**：「首字」（TTFT）列只露出半截数字（`35(` `40!` `36:`），综合成本列整列看不到，看着像表格坏了。现在把两侧可省略的列收紧：上游模型名 190→158px、分组 chip 200→146px、输入价/输出价输入框 64→56px、币种下拉 70→64px、`.seg-mini` 按钮内边距 8→5px，表格自然宽度降到 1062px，与容器等宽，吸附列不再压住任何内容（1440 截图：12 列全部可读，`3811ms`/`¥0.358`/`+83%` 都在）。顺带两件事：① 币种下拉第一版收到 56px 后 `USD` 被截成 `US`，已拿回 64px（自检里加了「宽度 ≥60px」断言，防止再被压窄）；② `.table-wrap` 横向溢出时现在有 8px 细滚动条（`scrollbar-width:thin` + `::-webkit-scrollbar`），1024px 以下表格仍会溢出（主题给 `.pricing-table` 定了 `min-width:1000px`），但至少看得见「能往右滚」，不再是静默吃掉列。自检 158 → **161** 项（新增 `[3i/4] 比价表横向排布` 3 条）。
- **0.16.1** —— 金额与计数格式只剩一份实现。① **金额**：站点页的 `monitorMoneyShort()` 与比价页的 `pricingMoney()` 各写了一遍网页版 `money()` 的取整规则（≥100 取整 / ≥1 两位 / 其余三位），而且**还不一样**——一个用 `Math.abs(n)` 判档、一个用 `n`，负数金额（价差）在两边会显示成不同位数。现在两者都转调基座 `fmtAmount()`（顺带把 `-0.000` 归一成 `0.000`，与 `-0` 同理）。② **token 计数**：用量页 `usageFormatTokens()` 与接入页 `gatewayTokens()` 是逐字相同的两份 `B/M/K` 实现，现在都转调基座 `fmtTokenCount()`。四个页面级函数只剩一行转调，规则改动只有一个落点；自检加断言：函数体里**不许再出现 `toFixed(`**，否则说明又有人在页面里各算一遍。自检 155 → **158** 项（新增 `[3h/4] 金额与计数格式统一` 3 条，含口径数值用例与 `-0.000` 边界）。
- **0.16.0** —— 阶段二「别白搬」：每次刷新少搬一半字节，切到后台就不再搬。① **路由候选不再下发**：`GET /api/state` 以前把 daemon 的 `routing[].candidates`（每条请求**当时算出来的全部候选快照**）整包转给渲染进程——实测 40 条事件里它就占 163KB／353KB（46%），而面板**没有任何页面渲染它**（决策页的候选来自另一份 `state.decisions`，不是这个字段）。现在 host 侧 `trimPanelState()` 把它摘掉：同一份数据 353,544B → 190,169B，渲染出来的接入页路由表（时间/模型/选中站点/token/尝试/首字/耗时/结果）与概览页实时流量一字未变；要排障临时加 `?verbose=1` 拿回全量，响应信封多一个 `stripped` 字段告诉你摘了几条。② **切到后台不轮询**：`useApi` 的 15 秒定时器现在先看 `document.visibilityState`，隐藏时跳过这一次；切回可见立刻补一次，不让人干等一个周期。面板常年挂在侧栏、或者切去别的页面时，这是绝大部分空耗。自检 151 → **155** 项（新增 `[2d2] 面板 payload 瘦身` 3 条 + 「后台不再轮询」1 条）。
- **0.15.0** —— 阶段一「找得到」：页签不再藏分区，设置页不再嵌整台工作台。① **页签可发现性**：9 个分区在 860px 左右就溢出，而旧样式用 `scrollbar-width:none` 把滚动条藏了，溢出后右侧分区**静默消失**（800px 时看不见「基准价」，720px 连「用量」也没了）。现在改成细滚动条（4px，`overscroll-behavior-x:contain`）+ 只在真能往右滚时才点亮的右侧渐隐（`data-more` 由 `scrollWidth - clientWidth - scrollLeft > 4` 实测决定，不遮最后一页签）+ 860px 以下整条换成下拉（`分区 [概览 · 状态与排名 ▾]`），三档都验过：1440 全见无渐隐、880 一行九个全见、800 走下拉。② **键盘与语义**：`role="tablist"/"tab"/"tabpanel"` + `aria-selected` + `aria-controls` + `aria-labelledby`，roving tabindex（Tab 键只落在当前分区），←/→ 循环、Home/End 跳首尾，切换时焦点跟着走、选中项自动滚进视野。③ **记住上次停留的分区**：`localStorage` 键 `dsh-manage-api:tab:v1`，读回时按 `TABS` 白名单校验——分区改名/删除后旧值直接作废，不会把面板推进空态。④ 顺手修掉一个**既有**的顶栏 bug：主题里 `.ma-root .topbar` 写死 `height:52px`，右侧 7 个控件（0.13.0 补齐的文档/通知/刷新/自动刷新/币种/两个徽标/状态点）在 880px 换行后第二行**溢出盒子压在页签条上**（回退 HEAD 截图确认不是本次引入）；现在 `flex-wrap:wrap` + `height:auto` + `min-height:44px`，窄屏顶栏独占两行、页签整齐一行。⑤ **设置页瘦身**：设置页的 ManageAPI 分区以前直接渲染 `ManageShell(variant:'section')`——等于在设置里又开一个面板，第二套顶栏、9 个页签、独立 15 秒轮询、滚动条套滚动条。现在换成独立的 `SettingsPanel`：状态摘要（守护进程/端口、站点·供给·模型数、今日 token 与调用、网关开关、数据目录）+ 两个开关（自动刷新、通知铃铛）+ 币种切换 + 「打开工作台」（走宿主 `ctx.get('layout').selectPanel('manage-api')`，layout 服务没暴露时按钮置灰、右侧给网页版兜底，而不是静默跳走）。`ManageShell` 随之去掉 `section` 变体（只剩主面板一种形态）。⑥ **偏好两个开关会记住**：`dsh-manage-api:auto:v1` / `dsh-manage-api:notify:v1`；设置页与工作台是**两棵独立的 React 树**，只落盘不广播的话另一棵树要重挂才生效，所以写偏好时广播 `dsh-manage-api:prefs`、两边都监听，点了立刻两边一致。自检 145 → **151** 项（新增 `[3g/4] 偏好开关与设置页瘦身` 5 条 + 「设置页不含页签条/顶栏」1 条）。
- **0.14.0** —— 清掉 791 行死代码，并修好「改了不生效」的构建管线。① 面板里还有一整套改名前的旧组件（`SitesTab` / `KeysTab` / `SiteWizard` / `PricesTab` / `DecisionsTab` / `ProbesTab` / `UsageTab`，`lib/client.js` 原 760–1545 行）被 `__internals` 导出、被自检用例渲染，但界面上根本没有入口——活的那套是 `src/parts/*` 合并进来的 `MonitorView` / `PricesView` / …。它们不只是占体积：旧 `KeysTab` 仍然会把凭据尾号渲染出来，与「不展示 Key」的决定相反。现在整块删除，`lib/client.js` 9029 → 8238 行（-792/+1），`__internals` 只导出真正在用的组件；自检用例改为只渲染活视图（空数据态 9 个视图 + 信封解包断言），并新增一条守卫：「旧 Tab 组件不得再被导出」，防止它们被重新引回来。② `tools/merge-views.mjs` 之前写死 `\n`，而这个仓 `core.autocrlf=true`（HEAD 里是 LF、检出到磁盘是 CRLF），于是每跑一次合并就把 6800 行片段区块从 CRLF 翻成 LF，`git diff` 里出现一整块看不出改动的假差异；现在换行跟随目标文件、内容没变就不写盘（打印「无变化」）。③ 补上缺失的构建脚本：`npm run merge`（只合并片段）与 `npm run build`（合并片段 + 搬运主题 CSS）。此前 `src/parts` 改完没有任何脚本入口，只能手敲 `node tools/merge-views.mjs`。自检 141 → 138 项（删掉 8 条针对死组件的用例，新增 3 条活视图信封断言 + 1 条守卫）。
- **0.13.1** —— 修层级泄漏：面板顶栏会盖住别的插件的弹窗。`.ma-head` 原本 `z-index:30`，而面板外层没有层叠上下文，于是这个 30 会逃出面板去和宿主弹窗（如 `dsh-plugin-mobile-gateway` 的「移动设备」设置窗，z-index 20）比大小；加上 `.ma-head` 带不透明底色，表现就是打开别的插件后，ManageAPI 的顶栏和页签**压在对方弹窗上半部分**，像两个界面打架。现在给 `.ma-root` 加 `isolation:isolate`（面板自成层叠上下文，内部 z-index 只在本面板内生效），`.ma-head` 降到 `z-index:10`（仍高于面板内内容，吸顶实测正常）。顺手核对：通知面板 `z-index:60`、忽略模型弹窗 `z-index:60` 都在面板内部比较，不受影响。
- **0.13.0** —— 顶栏对齐网页端。右侧按网页端顺序补齐：**文档**（打开 daemon 自带的 `#help`，不另写一份帮助）→ **通知**（铃铛 + 未读红点 + 下拉面板 + 全部已读）→ 刷新 → 自动刷新 → **¥ CNY / $ USD** → **N 条供给可路由** → **网关运行中/已关闭** → 守护进程状态点。通知规则与网页端 `buildNotifications()` 同源：① 余额偏低（阈值取 `settings.balanceWarnUsd`，人民币站按汇率折算后比，0 = 关闭）；② 站点异常（`degraded`/`unstable`/`stale` 按站聚合，避免同站刷屏）；③ 最近路由事件（全部失败 / 自动切换）。已读状态按 id 存 `localStorage`（`dsh-manage-api:notify-read:v1`，只留最近 300 条），与网页端一样不落服务端。样式全部复用主题里已有的 `.notify-*` / `.top-btn` / `.badge`，没有新写视觉。窄屏顶栏允许换行（900px 实测仍单行）。自检 136 → 140 项。

- **0.12.3** —— 总金额口径与网页端对齐。概览「总金额」原先由前端把所有 `provider.quotaRemaining` 相加（¥175.34），而网页端用的是 `/api/monitor` 里后端算好的 `balanceSeries` 末点 `total`（¥172.24）。差的 ¥3.10 不是汇率也不是舍入：5 个人民币站的余额停在 10-22（令牌失效，采集全失败），前端求和把 13 天前的旧值当成了当前余额。现在改用 `balanceSeries` 末点（数据本来就在概览已拉的 `/monitor` 里，不多一次请求），副标题标注覆盖数「≈ $25.84（9/16 个站，按汇率折算）」，没采集记录的站不计入。同时母仓 `core/providers.js` 修了一个 TDZ：`lastError` 声明在 `if (adminToken)` 块之后，块内 `catch` 先赋值 → 抛 `Cannot access 'lastError' before initialization`，把「管理令牌已失效（401）」降级成 JS 报错，导致带令牌但失效的站余额永远刷不出来（见 ManageAPI 仓同名改动）。

- **0.12.2** —— 显示币种对齐网页端（母仓 `web/app.js:37-80`）。① 顶栏新增 `¥ CNY / $ USD` 分段开关（写 `settings.displayCurrency`），此前这个开关只藏在「基准价」页右上角。② 概览「站点速览」的余额改成 `dispAmount()`：站点原生币种先折人民币、再按显示币种出；此前是 `sym + fmtMoney()`，符号按站点币种拼、数字不折算，于是「秋」显示成 `$¥6.93`（同一站点的站点页却是 ¥46.20，网页端 ¥46.20），未探测的负数还会渲染成 `$¥-0.000`。③ 站点页余额/卡片/图表刻度、概览头条价格、总金额 KPI 及其副标题（另一个币种等值）全部跟随显示币种。④ 汇率统一走 `rateCny()`：真源 `settings.fx.rates.CNY`，`fxUsdCny` 只作镜像回退——此前站点页读的是另一个键。⑤ 自检 129 → 135 项，新增「显示币种口径」6 条断言（含"概览不得再用 `sym + fmtMoney`"）。

- **0.12.1** —— 老 daemon 兼容兑底：`panelIgnoredModels` 是 daemon 0.3.1 才有的字段，而面板可能连着一个更早启动的 daemon（插件只 attach、不重启别人的进程）。0.12.0 在这种情况下会请求 `?panel=1` 被忽略、面板名单被旧 daemon 静默丢弃，表现是「点了忽略没反应」。现在读侧 `panelIgnoreList()`、写侧 `panelIgnorePayload()` 统一判断：`settings.panelIgnoredModels` 存在才用面板名单，不存在就退回 `settings.ignoredModels`（旧行为，点了照样生效）。要和路由端彻底分开，仍需把 daemon 升到 0.3.1 并重启。

- **0.12.0** —— 忽略名单「插件端与路由端各走各的」：面板里忽略模型以前写的是 daemon 的 `settings.ignoredModels`，而那是**路由级**名单——在插件面板里点一下忽略，网页版也跟着消失，网关也不再给别的客户端发这个模型。现在两份分开：面板写 `settings.panelIgnoredModels`（`PATCH /api/settings`），只决定**本面板怎么显示**（比价行、决策候选、自动 DSH 列表），网关、探针、网页版仍只看 `ignoredModels`，两边互不影响。读侧配套：面板拉状态改用 `GET /api/state?panel=1`（daemon 相应把路由端名单放开、再按面板名单裁一次），弹窗与工具栏文案同步改成「只影响本面板显示」。

- **0.11.0** —— 插件端独立化：网页版能力全部搬进面板，4319 网页从「被迫路径」降级为「可选项」（同时完成「接入页」改版）。① 网关页挪到第 2 个页签改名「接入」，模型接入卡自概览挪入，入口地址收编成卡内一行；免费页新增「接入免费模型」开关（daemon applyDshSettings 配套），免费池独有模型以 free/ 前缀接入。② 写白名单 +24 条（Key 增删轮换仍刻意不开放）：改价/复制供给/免费额度、决策排序、站点排序/登录、应用分组/改倍率/恢复/识别分组、网关开关、基准价 PUT/DELETE + 三导入、免费平台与账号全套。③ UI：比价页改价全量启用＋「＋」复制供给；决策页 ↑↓/恢复自动；站点卡登录表单（双协议 + needConfirm）、应用分组窗格、分组倍率可编辑（自定义/站点值）、↑↓ 排序；基准价单条编辑/删除/三导入 + 汇率刷新/恢复自动；免费页配额/平台增删/连接轮询/签到/刷新/诊断/手动建平台/预设添加；接入页网关真开关；站点页上游公告卡。④ 五处跨页死按钮接 onGoTab，全部「请到 daemon 网页版」过期文案清除；读代理 +GET providers/:id/groups。daemon 配套：applyDshSettings（见 ManageAPI 仓库）。

- **0.10.2** —— 修「自动 DSH」两个显示 bug：① 开关点击后状态不更新 —— 宿主 `GET /dsh-model` 下发的 `models` 是 id 字符串数组，前端却按 `{id,name}` 对象读，`registered` 永远为空，开关永远显示关；现在两种形态都吃。② 模型行高度失控（卡片下方一大片空白）—— `.auto-dsh-name` 沿用了旧横向列表的 `flex:1 1 240px`，搬进纵向 `.switch-text` 后 flex-basis 变成「高 240px」，每行撑到 280px；改为 `flex:none`，并让行自己 flex、列表不再 46vh 内滚。
- **0.10.1** —— 「自动 DSH」由单选改多选开关：每个模型一个开关，打开＝写进选择器分组 `dsh-manage-api` 并设为 DSH 默认模型，关闭＝从分组里摘掉；多个模型可同时存在于该组、互不影响，默认模型可以在任意已打开的模型上点「设为默认」切换。关掉当前默认模型时自动改指组里剩下的第一个；组里最后一个模型且正是当前默认时拒绝关闭（避免 DSH 默认模型指向不存在的模型），摘空则整组删除。`POST /api/manage-api/dsh-model` 新增 `enabled` 字段（缺省 true）。
- **0.10.0** —— 模型选择器里给插件单独一组：`dsh-manage-api`（分组名「DSH ManageAPI」）。以前「自动 DSH」是往你手写的 `llm-pi-ai` → `manage-api` 路由里追加模型，在会话输入框下方的模型选择器里就混在「ManageAPI」那组里、和客户端网关路由分不开。现在插件独占 provider id `dsh-manage-api`：面板里选中一个模型 → 该组第一次写入时自动建出完整路由（`api: openai-completions` + `baseURL` 指向本机 daemon `/v1` + `apiKeyEnv: MANAGE_API_API_KEY` + `displayName: DSH ManageAPI`）并追加模型，同时设为 DSH 默认模型；你手写的 `manage-api` 网关路由完全不动。`lib/index.js` 的 `dshProvider` 默认值同步改为 `dsh-manage-api`。
- **0.9.3** —— 修「加完模型，会话输入框下方的模型选择器里看不到」。根因不在写入链路：宿主 `ctx.llm` 注册表里 `manage-api` 与模型都在（模型选择器的数据源是 `buildModelCatalog()`），但客户端把这份目录按 Host generation 缓存，只有 `llm/adapters-updated` / `settings/document-updated` 等远端事件到达时才重拉；插件写 provider 走的是宿主 `configEditor`，事件不保证送到客户端，于是「配置已生效、选择器还是旧快照」。现在双保险：① host 侧 `configure()` 成功后主动广播一次 `llm/adapters-updated`（`notifyAdaptersUpdated()`，返回体带 `nudged`）；② 面板「自动 DSH」写入成功后调用客户端 `ctx.modelDirectories.catalog.refresh()`（`nudgeModelCatalog()`），选择器立即重拉。另加诊断端点 `GET /api/manage-api/dsh-catalog`：返回宿主真实可选的 `provider × 模型`（含逐个 `resolveModelInfo` 的成功/失败原因），排查「某个 provider 整组消失」时直接看它。
- **0.9.2** —— ①「自动 DSH」的 provider 写入再补一层：合并继承层时若仍缺路由字段，用 `baseUrl` 兜底补 `api: openai-completions` + `baseURL`（`createDshModel({ baseUrl })`），并把 `apiKeyEnv` 一起带上；真机 `POST /api/manage-api/dsh-model` 往返验证 provider 块始终保持 `api`/`baseURL`/`apiKeyEnv`/`models` 完整。② 决策页「放行可疑供给」开关增加布局兜底：`.switch-text` 加 `flex:1 1 auto; min-width:12em`，避免 flex 收缩把中文标题压成「每行一个字」的竖排。
- **0.9.1** —— 修「自动 DSH」接入必失败：写 `providers.<name>.models` 时原先把整个 provider 块替换成只剩 `models`，把继承来的 `api`/`baseURL`/`apiKeyEnv` 顶掉，`llm-pi-ai` 随即报 `model "x" needs an api; the installed catalog does not describe it`。现在先合并继承层 + 已有覆盖层再写入，缺字段时补兜底路由；接入失败/成功原因也直接显示在卡片上（`msg-line.is-err` / `.is-ok`），模型名不再被省略号截断。
- **0.9.0** —— 前端数据层按 `docs/our-free-model-eval.md` 改造：`useApi` 加竞态序号 + 错误态（断网/daemon 挂掉不再永久「加载中」）、首答前显示骨架、`fetchJson` 不再把 HTML 错误页吞成 `ok:true`；`scripts/check.mjs` 99 项。
- **0.8.1** —— 修写操作全 403：DSH 渲染进程的 POST 不带 `Origin/Referer`，改为「拒绝 `Sec-Fetch-Site: cross-site` + 强制 JSON」双保险（跨站发 JSON 必走 CORS 预检，本服务不回 ACK）。
- **0.8.0** —— 网关页不再展示 API Key（`/state` 侧剥离 `gateway.keys[].key` 与 `providers[].adminToken`）；概览新增「自动 DSH」模型选择卡（写入 provider 模型列表 + 设为默认模型）。
- **0.7.x** —— 站点页改为「真实花费」（新增 `GET /api/manage-api/monitor`）；比价页补齐「忽略模型」弹窗。

## 许可

MIT
