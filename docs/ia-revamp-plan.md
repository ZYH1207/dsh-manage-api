# dsh-manage-api 前端 IA 修改方案

> 版本：v1，2026-11-03，基于 `docs/frontend-ia-plan.md`（v0.12.1 实测版）。
> 目标不是"把 9 个页签做得更好看"，而是把**进入深度、单屏信息量、每次刷新的传输量**三件事收进可控范围。
> 所有改动都在插件侧；只有一项可选改动会碰母仓（标注为「需母仓」）。

---

## 0. 一句话方案

**把"一个 9 页签的工作台同时挂在主面板和设置页"拆成「分组导航的主面板 + 只留摘要的设置页 + 站点/模型详情的二级层」，同时把"每 15 秒拉 473KB"改成"按页签只拉需要的字段"。**

阶段零 + 四期，合计约 2.5–3 个工作日，每一期都能独立上线、独立回滚。

---

## 1. 现状基线（改之前必须记住的数字）

| 指标 | 现在 | 目标 |
| --- | --- | --- |
| 页签是否溢出 | ≥900px 正常，**≤860px 溢出且无提示** | 溢出不静默：细滚动条 + 实测渐隐，任何宽度都保留页签条（下拉版 0.16.4 已移除） |
| 设置页内容 | 完整 9 页签工作台 | 摘要 + 3 个开关 + 入口 |
| 站点列表一屏 | 9 张卡 × 8 个按钮 + 告警 + 公告 + 排名 | 卡片只留 3 个元素 + 「进入」 |
| 每 15s 传输 | 473 KB（`routing` 占 181KB） | 按页签 30–250KB，页面不可见时 0 |
| 死代码 | 787 行随包发布 | 0 |
| `npm run check` | 129 项全绿 | 全绿 + 新增 ≥12 项 |

---

## 2. 阶段零（0.5 天）：对齐网页端的币种口径 ✅ 已完成（0.12.2）

**根因不是"多拼了个符号"，是概览页根本没走显示币种折算。**

网页端（母仓）有一整套口径：顶栏 `#cur-switch`（¥CNY / $USD）→ `settings.displayCurrency` →
`showUsd() / rateCny() / dispPrice(cny) / dispAmount(value, currency)`，余额这类"站点原生币种"
先折成人民币、再按显示币种出；代码注释里就写着"以前余额直接用站点币种硬拼 ¥/$ 符号，顶栏切到人民币它还是显示美元"。

插件端只搬了一半：

| 位置 | 现状 | 应为（同网页端） |
| --- | --- | --- |
| 概览「站点速览」余额 | `sym + fmtMoney(q)`：站点币种 + `fmtMoney` 硬拼 ¥，且**没折算** → 秋 `$¥6.93` | `dispAmount(6.93,'USD')` → **¥46.20** |
| 概览 KPI 总余额 | `overviewBalanceCny()` 已折算（¥175） | 同（正确）——但它和下面表格的 `$¥6.93` 自相矛盾 |
| 站点页余额 | `monitorCnyOf()` 折算正确（¥46.20），但符号写死 `'¥'`（`monitorPriceText` 注释：插件统一按人民币显示） | 跟随 `displayCurrency` |
| 站点页汇率 | 读 `fxUsdCny` → `fx.USD` → 7.2 | 读 `fx.rates.CNY` → `fxUsdCny` → 7.2 |
| 币种开关入口 | 只有「基准价」页右上一个下拉（写的就是全局 `displayCurrency`） | 顶栏常驻，与网页端同款；基准价页那个可保留 |
| 比价页 | `pricingSym/pricingFx/pricingPriceText` 正确 | 同（可顺手合并到公共实现） |

**做法**（约 25 行 + 一个顶栏控件）：

1. 在 `lib/client.js` 基座（`fmtMoney` 旁边）补 `showUsd / rateCny / dispPrice / dispAmount`，与母仓 `web/app.js:37-80` 同口径；
2. 概览速览表余额改 `dispAmount(q, p.currency)`；KPI 与表格从此同源；
3. `monitorPriceText` / `monitorFx` 改走同一套（站点页符号跟随显示币种，汇率优先 `fx.rates.CNY`）；
4. `ManageShell` 顶栏加 `¥ CNY / $ USD` 分段按钮（写 `PATCH /api/settings {displayCurrency}`），位置照网页端（刷新/自动刷新右边）；
5. **不要**只删掉 `sym`：那会把 `$¥6.93` 变成 `¥6.93`，符号对了但数字差 6.665 倍，比现在更糟。

验收：秋的余额在「概览 ⇄ 站点」两页显示同一个数（¥46.20）；切到 USD 后两页同时变 `$6.93`；渲染结果里不再出现 `¥¥` / `$¥`。`check.mjs` 加两条断言：`dispAmount` 存在且被余额列调用、DOM 里无双符号。

**交付记录（0.12.2）**：上述全部完成，实测——
概览速览表 CNY `¥46.20` / USD `$6.93`，与站点页、网页端一致；KPI 总金额 `$26.31`（副标题 `≈ ¥175`）随开关联动；头条价格 `$0.054/百万 token`；负零归一为 `0.000`。
自检 129 → 135 项（新增 6 条口径断言）。另外发现并一并修掉：`monitorMoney()`（站点卡余额/阈值）也在硬编码 `fmtMoney`，以及站点页图表刻度、`monitorFx` 读错汇率键。

---

## 3. 阶段一（P0，0.5–1 天）：页签可发现性 + 设置页瘦身

### 3.1 页签：默认平铺，分组可选

先明确一件事：**"分三组"是我的设计主张，不是实测结论**。实测只证明「≤860px 会溢出且没有提示」，
没证明「分组解决了什么」。同类插件 `dsh-ui-usage-billing` 的主面板就是平铺 `role=tablist`，没有分组；
`task-board` 用的是顶部工具条。所以下面给两个档，**默认 A**。

**A（默认，推荐）平铺 + 兜底，顺序不动**

- **保持现有 9 个页签的顺序**（概览 → 接入 → 站点 → 免费 → 比价 → 智能决策 → 探针 → 用量 → 基准价）：
  用户已经形成肌肉记忆，重排的收益远小于"找不到了"的代价。
- 溢出兜底：去掉 `scrollbar-width:none`（`:56-57`），改 `thin` + 右侧渐隐；<900px 整行换下拉。
- 成本：约 2 小时，结构零变化。

**B（可选）细线分段，不加组标题**

- 真要表达"供给 / 优化"的区别，只在组间插一条 1px 分隔线 + 8px 间距（`TABS` 加 `group` 字段驱动），
  **不写组标题文字**，因此不占额外一行高度。

**C（不建议）组标题 + 页签**

- 收益是语义，代价是多一行高度——与"顶栏+页签两层导航吃掉首屏"这条批评自相矛盾。除非将来页签涨到 12+ 个，不做。

三个档都不改点击深度：仍是"点一下到页"。

### 3.2 页签可见性与键盘

- 补语义与键盘：`role="tablist"` / `role="tab"` / `aria-selected` / `aria-controls`；`←/→` 循环、`Home/End` 跳首尾；只有选中项 `tabIndex=0`，其余 `-1`。
- 记住上次页签：`localStorage['dsh-manage-api:tab:v1']`，读回时校验在 `TABS` 白名单内（照 skill-explorer 的四道保险，存不进去降级为内存，不报错）。
- 窄屏：~~整行换成自绘下拉~~ —— **0.16.4 按用户要求移除**。任何宽度都保留页签条，溢出靠细滚动条 + 右侧渐隐 + `←/→/Home/End`；下拉那版在设置页/窄面板里反而多占一行、还要两次点击。

### 3.3 设置分区瘦身

- 新增 `SettingsPanel`，`PanelSection`（`:8448-8450`）改为渲染它，`settings.section` 注册不变。
- 内容三块：
  1. **状态摘要**：daemon 模式、站点/供给数、今日花费、预算是否超限（读 `/health`，不读 `/state`）；
  2. **开关**：自动刷新、主面板入口（只读展示当前配置，改它要动 `cordis.patch.yml`）、提示词上下文开关（只读展示）；
  3. **入口**：「打开工作台」→ 调宿主的 layout 面板服务 `panel.select('manage-api')`。
     已核对同类插件的实际用法（`dsh-client-ui-task-board` / `skill-explorer` 的 `selectPanel()` 都是
     `deps.panel?.select(panelId)`，传 `null` 表示回到对话），所以这里同样要 `ctx.get('panel', false)` 软取，
     拿不到就退化为一行说明文字（别让按钮变死按钮）。
- 验收：设置分区在 720px 下不需要横向滚动，也不需要滚动就能看到全部内容。

### 3.4 验收清单（阶段一）

- [ ] 1440 / 900 / 800 / 720 四个宽度截图：无页签越界、无横向滚动；
- [ ] 键盘：Tab 进页签组后 `→` 可切换，`Esc` 回到内容区；
- [ ] 刷新页面后回到上次页签；
- [ ] 设置分区只剩摘要 + 开关 + 按钮，截图对比 `settings-section.png`；
- [ ] `check.mjs` 新增：页签顺序与 `TABS` 一致、无 `scrollbar-width:none`、有 `role=tablist`、有 `aria-selected`、localStorage 有白名单校验（若采纳 B，再加"组间有分隔且无组标题"）。

---

## 4. 阶段二（P0，0.5 天）：按页签取数

### 4.1 先做插件侧裁剪（零母仓风险）

`lib/routes.js` 的 `state` handler（`:191-231`）：

```
GET /api/manage-api/state?fields=summary,providers,offers&light=1
```

- 内部仍向 daemon 取全量（本机回环、27ms，可接受）；
- 按**白名单**挑字段后下发，未声明的字段一律不出现（防越权）；
- 不传 `fields` 时行为不变（兼容旧客户端与 `/manage` 命令）。

客户端 `useApi`（`:436-534`）接受字段列表，`ManageShell` 按当前页签给出需要的字段——`frontend-ia-plan.md` §3.3 那张表就是映射表：

| 页签 | fields |
| --- | --- |
| usage | gateway,providers,usage |
| free | catalog,freePool,providers,settings |
| decision | offers,providers,settings,decisions |
| benchmark | benchmarks,offers,providers,reference,settings |
| probes | offers,providers,scores,settings |
| monitor | credentials,offers,providers,routing,settings,siteRanking,probeTotal |
| pricing | benchmarks,modelIndex,offers,providers,ranked,scores,settings,unpriced |
| gateway | gateway,modelIndex,offers,ranked,routing,settings |
| overview | credentials,headline,offers,providers,routing,scores,settings,siteRanking,summary |

### 4.2 顺手修三件事

- **轮询降噪**：`document.visibilityState !== 'visible'` 时暂停；切页签时只重取该页签的字段（当前是"切页签不做任何事，等下一轮 15s"）。
- **去重 `monitor`**：概览图表（`:1674`）与站点页（`:3368`）各自拉 `/monitor?days=`，合并到壳层按需取一次。
- **决策页 `state?full=1`**（`:6911`）改为 `fields` 周边界，不再是"全量 + 自己 catch"。

### 4.3 可选：母仓 `fields`（需母仓）

daemon 侧支持 `?fields=` 可让**插件与 daemon 之间**也省掉那 473KB（20 行左右）。收益主要在 CPU/序列化，不在网络（回环）。建议放到阶段二末尾按需做。

### 4.4 验收

- [ ] 停在"用量"页，DevTools 里单次 `/state` <40KB；
- [ ] 切到"概览"后请求字段变化，且页面数据不缺（每个页签截图与改前一致）；
- [ ] 后台标签页 60s 内不再有轮询请求；
- [ ] `check.mjs` 新增：fields 映射表完整、每个 part 读到的 `state.x` 都在其 fields 里（用 grep 生成清单做断言，防漏）。

---

## 5. 阶段三（P1，1 天）：站点详情层

动机：站点页 1808 行、一屏 9 卡 × 8 按钮。把"实体"还原成实体。

- 新增 `SiteDetailView`，由壳层的 `detail = { tab: 'monitor', id }` 驱动，**不新增顶层页签**（退出即回列表）。
- 详情内四个分区（复用现有组件，不重写）：
  - **概览**：余额、今日/本月花费、分组倍率、状态与最近验证时间；
  - **账单**：该站的余额/花费曲线（复用 `MonitorChartCard`）；
  - **探针**：该站的探测结果（复用 `probesOfferRows`）；
  - **模型/凭据**：该站供给列表、Key 列表（tail）、同步与登录动作。
- 站点卡瘦身成：`名称 + 状态点 + 余额 + ›`，动作全部搬进详情页顶部"更多操作"。
- 验收：16 个站点时，首屏能看到 ≥12 张卡且无按钮噪声；加站点入口仍在列表页顶部；每个原有动作在详情页可达（列一张对照表逐条勾）。

---

## 6. 阶段四（P2，0.5 天）：清理与统一

| 项 | 做法 | 风险 |
| --- | --- | --- |
| 死代码 | 删 `lib/client.js:660-1446`（SitesTab/KeysTab/SiteWizard/PricesTab/DecisionsTab/ProbesTab/UsageTab）与 `__internals` 里对应 7 个导出（`:8523-8546`），保留测试用导出 | 低：先 grep 确认无引用 |
| 格式化统一 | 新增 `fmt.{money,compact,int,rate,ms,duration}`，替换 5 套实现；金额只在一处拼 `¥` | 中：约 40 个调用点，机械替换 + 截图比对 |
| toast | 新增 `ToastHost` + `notify()`，`writeOp` 失败自动弹；保留页面内错误条 | 低 |
| 弹窗无障碍 | 忽略模型弹窗、添加站点向导补 `Esc`、`aria-modal`、焦点进入/归还 | 低 |

主题桥接（`--dsw-*`）**不放在这四期里**：它会改变整体观感，需要单独决策（见 §7）。

---

## 7. 回归与验证方式

1. `npm run check` 现有 **129 项必须全绿**，每期新增断言（阶段一 6 条、阶段二 4 条、阶段三 2 条）；
2. 每期改动前后用预览壳拍同一组截图（1440 / 900 / 800 / 720 × 概览/站点/比价/用量 + 设置分区），肉眼比对"除了要改的地方，别的地方不变"；
3. 真机验证只在每期末做一次（重载面板），避免反复重启 DSH。

预览壳用法见 `frontend-ia-plan.md` §9；`?metrics=1` 用来断言页签不再越界。

---

## 8. 需要你拍板的四件事

1. **页签要不要分组**：默认 A（平铺 + 按频率排序 + 溢出兜底）；想保留"供给/优化"的视觉区分就选 B（细线分段、不加标题）；C（组标题）不建议。这条不影响开工，A 先做，B 可以随时补。
2. **窄屏断点**：900px 收下拉够不够早？（1280 笔记本外接就还好，13 寸内屏可能会撞上）
3. **设置页瘦身**：砍成"摘要 + 开关 + 入口"会不会影响你的日常用法——你现在是不是直接从设置里看数？
4. **主题**：要不要改成跟随 DSH 令牌（观感会变成"宿主风格"，不再等于网页版原色）。这条我建议单独一期，不混在 IA 里。

---

## 9. 建议的开工顺序

```
阶段一（导航 + 设置页）   ← 先做：不碰数据层，风险最低，效果最直观
阶段二（按页签取数）      ← 依赖阶段一的页签模型
阶段四（清死代码）        ← 可以插在阶段二后，先把 787 行清掉，后面改起来更安全
阶段三（详情层）          ← 改动面最大，放最后
```

阶段一做完你就能看到"9 个页签变成三组、设置页不再是一整个工作台"；阶段二做完，面板的请求量会从 1.9MB/min 掉到几十 KB/min 级别。
