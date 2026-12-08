// ── 站点（移植网页版 renderMonitor：KPI → 余额概览 → 实时流量 → 站点卡网格 →
//    最近倍率变动 / 上游公告 → 同步记录 → 告警动态）──
// 数据源是宿主新通道 GET /api/manage-api/monitor?days=N（转 daemon 的 /api/monitor 产物：余额曲线 /
// 站点账单花费 / 告警 / 公告 / 同步记录）。站点卡网格仍读 /api/state 快照（那是每张卡自己的用量口径，
// 网页版也是分开的）。class 名与文案尽量和网页版 1:1。

var MONITOR_PAGE_SIZE = 9
var MONITOR_CHART_WINDOWS = [7, 14, 30]
var MONITOR_FX_FALLBACK = 7.2

// 网页版 SPEND_RANGES：真实花费卡的三个时间段（今天 / 本周 / 本月）
var MONITOR_SPEND_RANGES = [
  { key: 'today', label: '今天' },
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
]

// 网页版 SERIES_COLORS：站点胶囊与堆叠柱的兜底色（和 theme.js 里的 .series-N 一一对应）。
// 实际取色走 monitorSeriesVarsOf：按 providerId 散列，站点增删/余额排序变化都不会换色。
var MONITOR_SERIES_COLORS = [
  'hsl(226 55% 52%)', 'hsl(18 60% 52%)', 'hsl(166 45% 38%)', 'hsl(268 42% 56%)',
  'hsl(340 48% 55%)', 'hsl(43 65% 45%)', 'hsl(200 50% 45%)', 'hsl(100 30% 42%)',
]

/** 站点配色：FNV-1a 散列只决定「从哪个槽开始找」，同一张图的站点共用一张色相表。
 *  直接拿哈希当色相会把不同站凑成 120°/122°/123° 这种肉眼分不清的组合；
 *  分槽之后最多 18 个站两两至少差 20°。 */
var MONITOR_SERIES_SLOTS = 18

function monitorSeriesSlot(providerId) {
  var text = String(providerId === null || providerId === undefined ? '' : providerId)
  var hash = 2166136261
  for (var i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % MONITOR_SERIES_SLOTS
}

/** 给一组 providerId 分槽：按 id 排序依次落座，槽被占了就往后顺延，对同一组站点结果稳定 */
function monitorSeriesHueMap(providerIds) {
  var ids = []
  ;(providerIds || []).forEach(function (id) {
    if (id !== null && id !== undefined && id !== '' && ids.indexOf(id) < 0) ids.push(id)
  })
  ids.sort()
  var used = {}
  var map = {}
  ids.forEach(function (id) {
    var slot = monitorSeriesSlot(id)
    var guard = 0
    while (used[slot] && guard < MONITOR_SERIES_SLOTS) {
      slot = (slot + 1) % MONITOR_SERIES_SLOTS
      guard += 1
    }
    used[slot] = true
    map[id] = Math.round((slot * 360) / MONITOR_SERIES_SLOTS)
  })
  return map
}

function monitorSeriesColor(providerId, dark, hueMap) {
  var hue = hueMap && hueMap[providerId] !== undefined
    ? hueMap[providerId]
    : Math.round((monitorSeriesSlot(providerId) * 360) / MONITOR_SERIES_SLOTS)
  return dark ? 'hsl(' + hue + ' 62% 66%)' : 'hsl(' + hue + ' 52% 45%)'
}

/** 明暗两套色挂在元素上，切主题只换 CSS 变量，不重渲染。 */
function monitorSeriesVarsOf(providerId, hueMap) {
  return '--series:' + monitorSeriesColor(providerId, false, hueMap) +
    ';--series-dark:' + monitorSeriesColor(providerId, true, hueMap)
}

// ── 数值 / 时间 ───────────────────────────────────────────────

/** null / '' / 非数字一律当「没有数据」，不能变成 0。 */
function monitorNum(value) {
  if (value === null || value === undefined || value === '') return null
  var n = typeof value === 'number' ? value : Number(value)
  return isFinite(n) ? n : null
}

function monitorTs(ts) {
  if (typeof ts === 'number') return isFinite(ts) ? ts : 0
  var t = Date.parse(String(ts || ''))
  return isFinite(t) ? t : 0
}

function monitorAgo(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var m = Math.max(0, Math.floor((Date.now() - t) / 60000))
  if (m < 1) return '刚刚'
  if (m < 60) return m + ' 分钟前'
  var hr = Math.floor(m / 60)
  if (hr < 24) return hr + ' 小时前'
  var d = Math.floor(hr / 24)
  return d < 30 ? d + ' 天前' : Math.floor(d / 30) + ' 个月前'
}

function monitorStamp(ts) {
  var t = monitorTs(ts)
  if (!t) return '—'
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

function monitorMs(value) {
  var n = monitorNum(value)
  if (n === null || n <= 0) return '—'
  if (n < 1000) return Math.round(n) + 'ms'
  var s = n / 1000
  return (s < 10 ? s.toFixed(1) : String(Math.round(s))) + 's'
}

/** 0..1 → 百分比 */
function monitorPct(value) {
  var n = monitorNum(value)
  return n === null ? '—' : (n * 100).toFixed(1) + '%'
}

/** 人民币金额 → 显示币种（符号 + 数字）。与 monitorPriceText 等价，
    保留这个名字是因为站点卡的余额/阈值都走它。 */
function monitorMoney(value) {
  var n = monitorNum(value)
  if (n === null) return '—'
  var v = dispPrice(n)
  return v === null ? '—' : priceSym() + fmtAmount(v)
}

function monitorTokens(value) {
  var n = monitorNum(value)
  return n === null ? '—' : n >= 10000 ? fmtCompact(n) : fmtInt(n)
}

/** 美元 → 人民币：settings.fxUsdCny，其次 settings.fx.USD，最后 7.2 */
/** 1 USD = ? CNY。统一走基座的 rateCny()：真源 settings.fx.rates.CNY，回退 fxUsdCny，
    最后 7.2。以前这里只读 fxUsdCny / fx.USD，和比价页读的不是同一个键。 */
function monitorFx(settings) {
  return typeof rateCny === 'function' ? rateCny(settings) : MONITOR_FX_FALLBACK
}

/** 站点余额折成人民币；没有余额数据返回 null（不能拿 0 冒充）。 */
function monitorCnyOf(provider, fx) {
  var p = provider || {}
  var q = monitorNum(p.quotaRemaining)
  if (q === null) return null
  var cur = String(p.currency || 'USD').toUpperCase()
  return cur === 'CNY' || cur === 'RMB' ? q : q * (fx || MONITOR_FX_FALLBACK)
}

/** 网页版 money()：不带符号——>=100 取整、>=1 两位、其余三位，没有数据给「—」。
 *  口径统一走基座的 fmtAmount()（与比价页 pricingMoney 同一份实现）。 */
function monitorMoneyShort(value) {
  return fmtAmount(monitorNum(value))
}

/** 人民币金额按「显示币种」出符号与数字（母仓 priceText/priceSym 同口径）。
    以前这里写死 '¥'，顶栏切到美元时整页仍是 ¥，和比价页对不上。 */
function monitorPriceText(cny, settings) {
  var v = dispPrice(cny, settings)
  return v === null ? '—' : priceSym(settings) + fmtAmount(v)
}

function monitorTimeOnly(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getHours()) + ':' + p(d.getMinutes())
}

/**
 * 「11-02 06:02」：余额快照/账单的时间戳必须带日期。
 * 只有 HH:mm 的话，三天前采到的旧值看起来和刚刚采到的没区别——用户就是这么被误导的。
 */
function monitorShortAt(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

/** 余额快照最晚一次采集时刻：/api/monitor 里每站只有一条 balanceByProvider.at。 */
function monitorBalanceFetchedAt(data) {
  var rows = Array.isArray(data && data.balanceByProvider) ? data.balanceByProvider : []
  var latest = ''
  for (var i = 0; i < rows.length; i += 1) {
    var at = String((rows[i] && rows[i].at) || '')
    if (at > latest) latest = at
  }
  return latest
}

/** 最近一轮采集失败的站点（Key 过期 / 超时 / 403）：概览的「需要关注」要把它说清楚。 */
function monitorFailedRuns(data) {
  var runs = Array.isArray(data && data.runs) ? data.runs : []
  var out = []
  for (var i = 0; i < runs.length; i += 1) {
    var run = runs[i]
    if (!run || run.ok !== false) continue
    out.push({
      name: String(run.providerName || run.providerId || '未知站点'),
      error: String(run.error || '采集失败'),
      at: String(run.at || ''),
    })
  }
  return out
}

/** 网页版 siteUnitPriceForTotal()：站点账单金额按「1 单位值多少人民币」换算，默认 1。 */
function monitorUnitPrice(settings) {
  var n = monitorNum((settings || {}).defaultUnitPrice)
  return n !== null && n > 0 ? n : 1
}

/** 网页版 latestSiteFetchedAt()：所有站点里最晚一次读到账单的时间（字符串比较即可）。 */
function monitorLatestSiteFetchedAt(data) {
  var by = (data && data.siteSpend && data.siteSpend.byProvider) || {}
  var latest = ''
  Object.keys(by).forEach(function (pid) {
    var at = String((by[pid] && by[pid].todayFetchedAt) || '')
    if (at > latest) latest = at
  })
  return latest
}

/** SVG 要当字符串塞进 DOM，站点名里的 & / < 得先转义。 */
function monitorEsc(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ── 数据整形 ──────────────────────────────────────────────────

function monitorDayKeys(usage) {
  var keys = Object.keys((usage && usage.byDay) || {})
  if (keys.length === 0 && usage && Array.isArray(usage.days)) keys = usage.days.slice()
  return keys.sort()
}

/** 取最后 N 天的逐日序列；整段没数据时返回空数组，由调用方兜底。 */
function monitorDaySeries(usage, days) {
  var byDay = (usage && usage.byDay) || {}
  var keys = monitorDayKeys(usage)
  if (keys.length === 0) return []
  return keys.slice(Math.max(0, keys.length - days)).map(function (day) {
    var s = byDay[day] || {}
    return {
      day: String(day), requests: monitorNum(s.requests) || 0, ttft: monitorNum(s.avgTtftMs) || 0,
      input: monitorNum(s.input) || 0, output: monitorNum(s.output) || 0, cached: monitorNum(s.cached) || 0,
    }
  })
}

/** 站点卡上的分组：以 **Key** 为单一真源（daemon 0.4 起的约定）。
 *
 *  为什么不能再从供给行反推：换过分组的 Key，旧行还挂在旧分组上（`syncOffers` 的去重键
 *  是「分组 + 上游模型名」，换组后老行不会被覆盖），于是卡片把「默认分组」和真分组
 *  并列显示、还把未指定算成一个分组；快手还出现过同一把 Key 下「默认分组 + 真分组」两个胶囊。
 *
 *  三个真源里挑一个当准：provider.siteGroups（站点公布的，常常二三十个，用户只买了其中几个）
 *  → 不用；offer.group（落价快照，可能滞后）→ 只用来附带倍率；credential.group → 用它。
 *
 *  倍率按「行 → Key 分组倍率 → 站点公布」三层回落，与网页版 groupChipTag 同序：
 *  行上一致就显示行上的；不一致显示「混合」；整档 0 价显示 ×0（不要写「免费/未落价」）；
 *  行上查不到再退到这把 Key 在站点侧配的倍率，最后退到站点公布的分组倍率。
 */
function monitorKeyGroupsOf(view, provider) {
  var keys = Array.isArray(view.credentials) ? view.credentials : []
  var byName = {}
  keys.forEach(function (key) {
    var name = String((key && key.group) || '').trim()
    if (!name) return
    if (!byName[name]) byName[name] = { name: name, keyRates: [], keyCount: 0 }
    byName[name].keyCount += 1
    var rate = monitorNum(key && key.tokenRate)
    if (rate !== null) byName[name].keyRates.push(rate)
  })
  var norm = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase() }
  var rows = Array.isArray(view.groups) ? view.groups : []
  var published = Array.isArray(provider && provider.siteGroups) ? provider.siteGroups : []
  return Object.keys(byName).map(function (name) {
    var acc = byName[name]
    // ① 行上的倍率：同名分组的所有在售行
    var hitRows = rows.filter(function (row) { return norm(row.label) === norm(name) })
    var rates = hitRows.map(function (row) { return monitorNum(row.ratio) }).filter(function (v) { return v !== null })
    var mixed = false
    for (var i = 1; i < rates.length; i++) if (Math.abs(rates[i] - rates[0]) > 0.0001) mixed = true
    var ratio = null
    var source = ''
    if (rates.length) {
      ratio = rates[0]
      source = 'rows'
    } else if (acc.keyRates.length) {
      // ② 站点给这把 Key 配的倍率（令牌列表里带的分组倍率）
      ratio = acc.keyRates[0]
      source = 'key'
    } else {
      // ③ 站点公布的分组倍率（还没落到价格）
      var pub = published.filter(function (g) { return g && norm(g.name || g.group) === norm(name) })
      var pubRate = pub.map(function (g) { return monitorNum(g.rate != null ? g.rate : g.ratio) }).filter(function (v) { return v !== null })
      if (pubRate.length) {
        ratio = pubRate[0]
        source = 'site'
      }
    }
    return {
      key: name,
      name: name,
      label: name,
      ratio: ratio,
      mixed: mixed,
      free: ratio === 0,
      source: source,
      keyCount: acc.keyCount,
      offerCount: hitRows.length,
    }
  }).sort(function (a, b) {
    if (a.ratio === null && b.ratio === null) return a.name.localeCompare(b.name)
    if (a.ratio === null) return 1
    if (b.ratio === null) return -1
    return a.ratio - b.ratio
  })
}

/** 每个站点一份「落价分组」表：行上的 offer.group，倍率优先取行上的 ratio，没有回落站点原价。
 *  注意：这**不是**站点卡上那个「N 个分组」——那个按 Key 统计（见 monitorKeyGroupsOf）。
 *  两者不一致说明有行的分组还停在改 Key 之前，去站点页工具栏点「整理分组」即可对齐。 */
function monitorBuildViews(state) {
  var fx = monitorFx(state.settings)
  var credBy = {}
  var offerBy = {}
  ;(Array.isArray(state.credentials) ? state.credentials : []).forEach(function (c) {
    if (c && c.providerId) (credBy[c.providerId] = credBy[c.providerId] || []).push(c)
  })
  ;(Array.isArray(state.offers) ? state.offers : []).forEach(function (o) {
    if (o && o.providerId) (offerBy[o.providerId] = offerBy[o.providerId] || []).push(o)
  })
  var providers = Array.isArray(state.providers) ? state.providers : []
  return providers.map(function (p, index) {
    var offs = offerBy[p.id] || []
    var priced = 0
    var groups = []
    var seen = {}
    offs.forEach(function (o) {
      if (monitorNum(o.inPrice) !== null || monitorNum(o.outPrice) !== null) priced += 1
      var label = String(o.group || '').trim() || '默认分组'
      if (seen[label]) return
      seen[label] = true
      var ratio = monitorNum(o.ratio)
      groups.push({ key: label, label: label, ratio: ratio === null ? monitorNum(o.siteRatio) : ratio })
    })
    groups.sort(function (a, b) { return (a.ratio || 0) - (b.ratio || 0) })
    return { provider: p, rank: index + 1, credentials: credBy[p.id] || [], priced: priced, total: offs.length, groups: groups, cny: monitorCnyOf(p, fx) }
  })
}

/** 告警由快照派生：令牌失效 / 余额低于阈值 / 已暂停 / 最近路由失败。 */
function monitorBuildAlerts(state, views) {
  var settings = state.settings || {}
  var fx = monitorFx(settings)
  var warnCny = monitorNum(settings.balanceWarnCny)
  var warnUsd = monitorNum(settings.balanceWarnUsd)
  var limit = warnCny !== null ? warnCny : warnUsd !== null ? warnUsd * fx : null
  var items = []
  views.forEach(function (view) {
    var p = view.provider
    var name = p.name || p.id
    if (p.tokenStatus === 'invalid') {
      items.push({
        key: 'tok:' + p.id, level: 'red', title: name + ' 的令牌已失效',
        detail: p.tokenStatusMessage || '站点返回鉴权失败，重新填一次后台令牌就会恢复采集。',
        meta: name + ' · ' + (monitorAgo(p.tokenStatusAt || p.updatedAt) || '刚刚'),
        at: monitorTs(p.tokenStatusAt || p.updatedAt),
      })
    }
    if (limit !== null && view.cny !== null && view.cny < limit) {
      items.push({
        key: 'bal:' + p.id, level: 'yellow', title: name + ' 余额低于阈值',
        detail: '剩余 ' + monitorMoney(view.cny) + '，阈值 ' + monitorMoney(limit) + '。',
        meta: name + ' · ' + (monitorAgo(p.quotaUpdatedAt) || '还没同步过'), at: monitorTs(p.quotaUpdatedAt),
      })
    }
    if (p.paused) {
      items.push({
        key: 'pause:' + p.id, level: 'yellow', title: name + ' 已暂停',
        detail: '暂停后不接新请求、不跑探针，也不进比价和决策。',
        meta: name + ' · 手动暂停', at: monitorTs(p.updatedAt),
      })
    }
  })
  ;(Array.isArray(state.routing) ? state.routing : []).slice(0, 12).forEach(function (r, i) {
    // ok-cut = 流已经交付给客户端、只是客户端自己先关了连接（0.5 新口径），不是失败。
    if (!r || r.outcome === 'ok' || r.outcome === 'ok-cut') return
    var fails = Array.isArray(r.failures) ? r.failures : []
    items.push({
      key: 'route:' + (r.id || i), level: 'red', title: '路由失败：' + (r.model || '未知模型'),
      detail: fails.length ? String(fails[0].error || fails[0].reason || '') || '所有候选站点都没打通。' : '所有候选站点都没打通，看一眼探针和令牌。',
      meta: (r.chosenProviderName || '未选中站点') + ' · ' + (monitorAgo(r.ts) || '刚刚'), at: monitorTs(r.ts),
    })
  })
  return items.sort(function (a, b) { return b.at - a.at })
}

/** 同步设置面板的初始值（settings 变化后也用它回填）。 */
function monitorSyncForm(settings) {
  var s = settings || {}
  var fill = function (v, fallback) { var n = monitorNum(v); return n === null ? fallback : String(n) }
  return {
    interval: fill(s.monitorIntervalMinutes, '30'),
    warn: fill(s.balanceWarnUsd, '1.5'),
    price: fill(s.defaultUnitPrice, ''),
  }
}

// ── 网页版独有图标（ICONS 表里没有的，就地内联）─────────────────

function monitorSvg(size, paths) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  }, paths.map(function (d, i) { return h('path', { key: 'p' + i, d: d }) }))
}

function monitorPauseIcon(size) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', stroke: 'none', 'aria-hidden': 'true',
  }, h('rect', { x: 7, y: 5, width: 3.5, height: 14, rx: 1 }), h('rect', { x: 13.5, y: 5, width: 3.5, height: 14, rx: 1 }))
}

/** 已暂停的站点这颗按钮要做的是「恢复」，图标必须是 ▶ 而不是 ⏸——否则按钮永远在说反话。 */
function monitorPlayIcon(size) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', stroke: 'none', 'aria-hidden': 'true',
  }, h('path', { d: 'M8.5 4.8v14.4L19 12z' }))
}

function monitorLoginIcon(size) { return monitorSvg(size, ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'M15 8l4 4-4 4', 'M19 12H9']) }
function monitorDownloadIcon(size) { return monitorSvg(size, ['M12 4v10', 'M8 10l4 4 4-4', 'M5 19h14']) }

// ── KPI ──────────────────────────────────────────────────────

/**
 * 一张 KPI 卡。item 里的 k / v 是 React 节点（真实花费卡要塞时间段按钮），
 * hint 走 title，wrap 对应网页版的 sub--wrap。
 */
function monitorKpiCard(key, item) {
  var it = item || {}
  return h('div', { key: key, className: 'stat' },
    h('div', { className: 'stat-main' },
      h('div', { className: 'k', title: it.hint || '' }, it.k || ''),
      h('div', { className: 'v' }, it.v === undefined || it.v === null ? '—' : it.v),
      h('div', { className: 'sub' + (it.wrap ? ' sub--wrap' : '') }, it.sub || '')),
    h('div', { className: 'stat-icon ' + (it.tint || 'tint-muted') }, Icon(it.ic || 'info', { size: 18 })))
}

/**
 * 网页版 spendStat(range)：真实花费只认站点自己的账单（siteSpend），不是估算口径。
 * 时间段按钮只改上层状态，不重新拉数据。
 */
function monitorSpendKpi(data, settings, range, onRange, opts) {
  var siteSpend = (data && data.siteSpend) || {}
  var site = siteSpend[range] || null
  var siteCount = site ? monitorNum(site.providers) : null
  var hasSite = siteCount !== null && siteCount > 0
  // 「今天」的账单是按天采集的。采集没跑通时后端照样返回 actual: 0，
  // 直接画成 ¥0.000 等于告诉用户「今天一分没花」——必须先确认数据到底拉没拉到。
  var fetchedAt = range === 'today' ? monitorLatestSiteFetchedAt(data) : ''
  var billKnown = range !== 'today' || !!fetchedAt || (monitorNum(site && site.requests) || 0) > 0
  var failedCount = range === 'today' ? monitorFailedRuns(data).length : 0
  var actualCny = hasSite && billKnown ? (monitorNum(site.actual) || 0) * monitorUnitPrice(settings) : null

  // 「未采集」到底为什么没采到，直接说清楚，别让人去猜（0.5 网页版三分支）：
  // 登录态失效的站最多 → 先给「全部续期」；一个登录态都没有 → 指去站点页登录；
  // 其余多半是站点没开账单接口。
  var providers = (opts && opts.providers) || []
  var expiredCount = 0
  var tokenCount = 0
  providers.forEach(function (p) {
    if (!p || !p.hasAdminToken) return
    tokenCount += 1
    if (!p.paused && p.tokenStatus === 'invalid') expiredCount += 1
  })
  var reason = ''
  if (!hasSite) {
    if (expiredCount > 0) reason = expiredCount + ' 个站点登录态已失效，续上才读得到账单'
    else if (tokenCount === 0) reason = '还没有站点登录态：先到站点页「账号登录」'
    else reason = '有站点没开账单接口，读不到就显示未采集'
  } else if (billKnown) reason = siteCount + ' 个站点账单'
  else reason = '账单未采集'

  var label = '今天'
  MONITOR_SPEND_RANGES.forEach(function (item) { if (item.key === range) label = item.label })

  var seg = h('span', { className: 'spend-range' }, MONITOR_SPEND_RANGES.map(function (item) {
    return h('button', {
      key: 'spend-' + item.key, type: 'button', className: item.key === range ? 'is-on' : '',
      onClick: function () { if (typeof onRange === 'function') onRange(item.key) },
    }, item.label)
  }))

  var asOf = ''
  if (range === 'today') {
    // 带日期：账单可能是昨天甚至上周采到的，「截至 21:20」看不出这一点
    var timeText = monitorShortAt(fetchedAt)
    if (timeText) asOf = '截至 ' + timeText
  }
  var truncated = range === 'today' && !!siteSpend.anyTruncated
  var sub = [
    reason,
    asOf,
    truncated ? '有明细未拉全' : '',
    // 副标在真机只有一行的高度（主题的 .stat .sub{white-space:nowrap} 压过我们的换行覆盖），
    // 所以这里一律用最短说法：「10 个站采集失败」→「10 站采集失败」。
    !billKnown && failedCount > 0 ? failedCount + ' 站采集失败' : '',
  ].filter(function (part) { return !!part }).join(' · ')

  var renewAll = null
  if (opts && typeof opts.onRenewAll === 'function' && expiredCount > 0 && actualCny === null) {
    renewAll = h('button', {
      key: 'renew-all', type: 'button', className: 'ghost tiny',
      disabled: !!opts.renewing,
      title: '把登录态失效的站点依次续期一次（刷新令牌优先），再重新采集账单',
      onClick: function () { opts.onRenewAll() },
    }, opts.renewing ? '续期中…' : '全部续期')
  }
  var note = opts && opts.renewNote
    ? h('div', { key: 'renew-note', className: 'hint', style: { margin: '2px 0 0' } }, opts.renewNote)
    : null

  return {
    k: [h('span', { key: 'k-em', className: 'k-em' }, '真实花费'), ' · ' + label],
    v: [
      actualCny !== null
        ? h('b', { key: 'amount', className: 'spend-actual' }, monitorPriceText(actualCny))
        : h('b', { key: 'amount', className: 'spend-actual spend-muted' }, '未采集'),
      renewAll,
      h('span', { key: 'range-row', className: 'spend-range-row' }, seg),
      note,
    ].filter(function (node) { return !!node }),
    sub: sub,
    wrap: true,
    ic: 'receipt',
    tint: 'tint-warn',
    hint: '站点账单接口读到的真实扣费 | 按「默认充值汇率」换算成人民币 | 只有「今天」会标未拉全的明细 | 采集失败多数是站点登录态过期，点「全部续期」或去站点页重新账号登录',
  }
}

/** 依次续期一批登录态失效的站点（0.5 的「全部续期」）：
 *  一次只续一个（daemon 写入是串行的），失败的站继续试下一个，最后回一份汇总。
 *  返回 Promise<{ok, fail, error}>。 */
function monitorRenewAllExpired(providers) {
  var list = (providers || []).filter(function (p) {
    return p && !p.paused && p.hasAdminToken && p.tokenStatus === 'invalid'
  })
  var ok = 0
  var fail = 0
  var lastError = ''
  var chain = Promise.resolve()
  list.forEach(function (p) {
    chain = chain.then(function () {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(p.id) + '/renew', {}).then(function (res) {
        if (res && res.ok) ok += 1
        else {
          fail += 1
          var body = (res && res.body) || {}
          lastError = errText(body.error) || '续期失败'
        }
      })
    })
  })
  return chain.then(function () { return { ok: ok, fail: fail, error: lastError } })
}

// ── 余额概览（网页版 monitorChartSvg + chartCard 的移植）─────────

/** 图表几何：和网页版 760×240 / 54 边距保持一致。 */
var MONITOR_CHART_W = 760
var MONITOR_CHART_H = 240
// 左边距 54 → 64：刻度改成按间隔定小数位后是「¥174.12」这种宽度，54 会把首位数字切掉。
var MONITOR_CHART_PAD_L = 64
var MONITOR_CHART_PAD_R = 54
var MONITOR_CHART_PAD_T = 14
var MONITOR_CHART_PAD_B = 26

/** 第 i 天的横坐标；只有一天时居中。 */
function monitorChartX(i, n) {
  var innerW = MONITOR_CHART_W - MONITOR_CHART_PAD_L - MONITOR_CHART_PAD_R
  return MONITOR_CHART_PAD_L + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW)
}

/** 折线的一段（至少两个点才画得出来）。 */
function monitorChartPath(points) {
  if (!points || points.length < 2) return ''
  return '<path class="line" d="' + points.map(function (p, idx) {
    return (idx === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)
  }).join(' ') + '"/>'
}

/**
 * 轴刻度文字：小数位跟着刻度间隔走。
 *
 * 以前一律走 fmtAmount()，而它 ≥100 就四舍五入到整数——余额在 ¥172.7～¥174.1 之间
 * 徘徊时，四个刻度全印成「¥174 / ¥174 / ¥173 / ¥173」，看着像刻度画错了。
 * 现在按 step（相邻刻度差）定小数位，刻度之间一定能看出区别。
 */
function monitorAxisText(value, step, settings) {
  var v = monitorNum(value)
  if (v === null) return '—'
  var s = Math.abs(monitorNum(step) || 0)
  var digits = s >= 10 ? 0 : s >= 1 ? 1 : s >= 0.1 ? 2 : 3
  return priceSym(settings) + v.toFixed(digits)
}

/**
 * 纵轴取「好看的数」：步长只从 1／2／2.5／5 × 10^k 里挑，上下界都落在步长的整数倍上。
 *
 * 以前是直接拿 min..max 四等分，刻度就成了「¥174.12 / ¥173.66 / ¥173.19 / ¥172.72」
 * ——每格差 0.46，读不出意义；用户问「左边的数轴是怎么设计的」时答不上来。
 * 现在余额在 ¥172.72～¥173.94 之间波动时，刻度会是 ¥172.50 / ¥173.00 / ¥173.50 / ¥174.00。
 *
 * floorZero 用于花费轴：花费从 0 起（柱高才有可比性），余额轴不钉 0——余额钉 0 会把
 * 1 元的波动压成一条直线，看不出趋势。
 */
function monitorNiceAxis(min, max, intervals, floorZero) {
  var lo = monitorNum(min)
  var hi = monitorNum(max)
  if (lo === null || hi === null) { lo = 0; hi = 1 }
  if (floorZero) lo = Math.min(0, lo)
  var count = Math.max(1, Math.round(monitorNum(intervals) || 3))
  var span = hi - lo
  if (!(span > 0)) {
    var base = Math.abs(hi) || Math.abs(lo) || 1
    span = base * 0.02
    hi = (lo + hi) / 2 + span / 2
    lo = hi - span
  }
  // 数据贴着绘图区上下边缘不好看，上下各留 8% 余量再取整
  var pad = span * 0.08
  // 步长取整后可能只剩两三条线（花费数据很小、一格就盖住整个区间时），
  // 那就把目标格数翻倍重算，最多试三次——否则右轴只剩「0」和「最大值」两个刻度。
  var step = 0
  var ticks = []
  var decimals = 0
  var round = function (v) { return Number(v.toFixed(decimals)) }
  for (var attempt = 0; attempt < 3; attempt += 1) {
    var count0 = count * Math.pow(2, attempt)
    var raw = span * 1.16 / count0
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10))
    var norm = raw / mag
    var mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
    step = mult * mag
    decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3
    var start0 = round(Math.floor((lo - pad) / step) * step)
    if (floorZero) start0 = Math.max(0, start0)
    ticks = []
    for (var v0 = start0; v0 <= hi + pad + step * 0.001 && ticks.length < 12; v0 += step) ticks.push(round(v0))
    if (ticks.length >= count + 1) break
  }
  if (ticks.length < 2) ticks.push(round(ticks[0] + step))
  // 步长恰好卡在边界上时可能多出一格，裁回「区间数 + 2」
  if (ticks.length > count * 4 + 2) ticks = ticks.slice(0, count * 4 + 2)
  return { min: ticks[0], max: ticks[ticks.length - 1], step: step, ticks: ticks }
}

/**
 * 余额折线 + 各站花费堆叠柱。网页版 monitorChartSvg() 的 1:1 移植，只是返回字符串
 * （挂到 dangerouslySetInnerHTML 上）——170 行 SVG 用 h() 重写一遍可读性反而更差。
 *
 * options: { selected, providerIds, colorOf, seriesClassOf, fx, settings }
 */
function monitorChartSvg(balanceSeries, spendSeries, options) {
  var bal = Array.isArray(balanceSeries) ? balanceSeries : []
  var spend = Array.isArray(spendSeries) ? spendSeries : []
  var opt = options || {}
  var selected = opt.selected || 'ALL'
  var providerIds = Array.isArray(opt.providerIds) ? opt.providerIds : []
  var fx = monitorNum(opt.fx) || MONITOR_FX_FALLBACK
  var settings = opt.settings || {}
  var colorOf = typeof opt.colorOf === 'function'
    ? opt.colorOf
    : function () { return MONITOR_SERIES_COLORS[0] }
  var seriesVarsOf = typeof opt.seriesVarsOf === 'function'
    ? opt.seriesVarsOf
    : function () { return '' }
  var isAll = selected === 'ALL'
  var accent = isAll ? 'var(--accent)' : colorOf(selected)
  // 深色主题下同一站用亮一档的色（切主题只换 CSS 变量，不重新渲染）
  var accentDark = isAll ? 'var(--accent)' : colorOf(selected, true)
  var W = MONITOR_CHART_W
  var H = MONITOR_CHART_H
  var padL = MONITOR_CHART_PAD_L
  var padR = MONITOR_CHART_PAD_R
  var padT = MONITOR_CHART_PAD_T
  var padB = MONITOR_CHART_PAD_B
  var innerW = W - padL - padR
  var innerH = H - padT - padB
  var n = Math.max(bal.length, spend.length)
  if (n === 0) return ''
  var i

  // 余额序列：全部站点用 total（已折人民币），单站用 perProvider × 汇率
  var balVals = []
  for (i = 0; i < n; i += 1) {
    var brow = bal[i] || {}
    if (isAll) {
      balVals.push(typeof brow.total === 'number' ? brow.total : null)
    } else {
      var per = (brow.perProvider || {})[selected]
      balVals.push(typeof per === 'number' ? per * fx : null)
    }
  }
  var known = balVals.filter(function (v) { return v !== null })

  var hasSpend = false
  for (i = 0; i < n && !hasSpend; i += 1) {
    var srow = spend[i] || {}
    var by = srow.byProvider || {}
    if (isAll) {
      for (var k = 0; k < providerIds.length; k += 1) {
        if ((monitorNum(by[providerIds[k]]) || 0) > 0) { hasSpend = true; break }
      }
    } else if ((monitorNum(by[selected]) || 0) > 0) {
      hasSpend = true
    }
  }
  // 余额和花费全空时不画图，交给调用方出 .empty
  if (known.length === 0 && !hasSpend) return ''

  // 左轴：余额。不从 0 起——余额钉 0 会把 1 元的波动压成直线；但刻度落在整步长上，
  // 相邻刻度差固定，读得出「这几天掉了多少」。
  var balAxis = monitorNiceAxis(
    known.length ? Math.min.apply(null, known) : 0,
    known.length ? Math.max.apply(null, known) : 1,
    3
  )
  var min = balAxis.min
  var max = balAxis.max

  var spendVals = []
  for (i = 0; i < n; i += 1) {
    var spRow = spend[i] || {}
    if (isAll) {
      var sum = 0
      providerIds.forEach(function (pid) { sum += monitorNum((spRow.byProvider || {})[pid]) || 0 })
      spendVals.push(sum)
    } else {
      spendVals.push(monitorNum((spRow.byProvider || {})[selected]) || 0)
    }
  }
  // 右轴：花费。柱高要「占比」可比，所以从 0 起；上限同样落在整步长上
  var spendAxis = monitorNiceAxis(0, Math.max.apply(null, [0].concat(spendVals)), 3, true)
  var spendMax = spendAxis.max

  var x = function (idx) { return monitorChartX(idx, n) }
  var yBal = function (v) { return padT + innerH * (1 - (v - min) / (max - min || 1)) }
  var slot = innerW / Math.max(n, 1)
  var barW = Math.max(3, Math.min(24, slot * 0.5))
  var parts = []

  // 网格只跟左轴走（余额）；右轴刻度单独摆在右边缘。
  // 两条轴量纲完全不同——共用同一批刻度线时，人会把「花费涨了 50%」和余额折线的斜率混在一起读。
  balAxis.ticks.forEach(function (tick) {
    var y = padT + innerH * (1 - (tick - min) / (max - min || 1))
    parts.push('<line class="grid-line" x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '"/>')
    parts.push('<text class="axis-label" x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' +
      monitorEsc(monitorAxisText(tick, balAxis.step, settings)) + '</text>')
  })
  spendAxis.ticks.forEach(function (tick) {
    var y = padT + innerH * (1 - (tick - spendAxis.min) / (spendMax - spendAxis.min || 1))
    parts.push('<text class="axis-label" x="' + (W - padR + 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="start">' +
      monitorEsc(monitorAxisText(tick, spendAxis.step, settings)) + '</text>')
  })

  // 柱：全部站点时按站堆叠，选中单站时只有一根淡色柱
  for (i = 0; i < n; i += 1) {
    // 首/末日的柱子要夹在绘图区内：以前直接从 x(i)-barW/2 起画，第一根会把左边的
    // 纵轴标签盖掉一半（「¥173.66」只剩「¥173.6」）。
    var left = Math.min(Math.max(padL, x(i) - barW / 2), W - padR - barW).toFixed(1)
    if (isAll) {
      var stackRow = spend[i] || {}
      var cum = 0
      providerIds.forEach(function (pid) {
        var v = monitorNum((stackRow.byProvider || {})[pid]) || 0
        if (v <= 0) return
        var hgt = Math.max(0.8, (v / spendMax) * innerH)
        var top = padT + innerH - ((cum + v) / spendMax) * innerH
        parts.push('<rect class="spend-seg" style="' + monitorEsc(seriesVarsOf(pid)) + '" x="' + left + '" y="' + top.toFixed(1) + '" width="' + barW.toFixed(1) +
          '" height="' + hgt.toFixed(1) + '" opacity="0.85"/>')
        cum += v
      })
    } else if (spendVals[i] > 0) {
      var h2 = Math.max(1, (spendVals[i] / spendMax) * innerH)
      parts.push('<rect x="' + left + '" y="' + (padT + innerH - h2).toFixed(1) + '" width="' + barW.toFixed(1) +
        '" height="' + h2.toFixed(1) + '" fill="' + monitorEsc(accent) + '" opacity="0.3"/>')
    }
  }

  // 折线：中间断档（那天没采到余额）要断开，不能连成一条假线
  var seg = []
  balVals.forEach(function (v, idx) {
    if (v === null) {
      if (seg.length) { parts.push(monitorChartPath(seg)); seg = [] }
      return
    }
    seg.push([x(idx), yBal(v)])
  })
  if (seg.length) parts.push(monitorChartPath(seg))

  var dots = []
  balVals.forEach(function (v, idx) {
    if (v === null) return
    dots.push('<circle cx="' + x(idx).toFixed(1) + '" cy="' + yBal(v).toFixed(1) + '" r="2.6"/>')
  })
  if (dots.length) parts.push('<g class="dots">' + dots.join('') + '</g>')

  // 日标签：太密就抽稀，最后一天永远显示
  var labelStep = Math.max(1, Math.ceil(n / 7))
  for (i = 0; i < n; i += 1) {
    var keep = (i > 0 && i % labelStep === 0) || (i === n - 1 && n > 1)
    if (!keep) continue
    var dayRow = bal[i] || spend[i] || {}
    var day = String(dayRow.day || '')
    if (!day) continue
    parts.push('<text class="axis-label" x="' + x(i).toFixed(1) + '" y="' + (H - 8) +
      '" text-anchor="' + (i === n - 1 ? 'end' : 'middle') + '">' + monitorEsc(day.slice(5)) + '</text>')
  }

  // 每列一块透明命中区，hover 靠 data-chart-day 定位
  for (i = 0; i < n; i += 1) {
    parts.push('<rect x="' + (x(i) - slot / 2).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) +
      '" height="' + innerH + '" fill="transparent" pointer-events="all" data-chart-day="' + i + '"/>')
  }

  // 读屏软件读不出折线走势，把「第一天 → 最后一天」直接写进 aria-label
  var ariaText = selected === 'ALL' ? '余额合计与花费趋势' : '该站余额与花费趋势'
  if (known.length) {
    ariaText += '：' + monitorAxisText(known[0], balAxis.step, settings) + ' → ' +
      monitorAxisText(known[known.length - 1], balAxis.step, settings)
  }
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + monitorEsc(ariaText) + '"' +
    ' style="--chart-accent:' + monitorEsc(accent) + ';--chart-accent-dark:' + monitorEsc(accentDark) + '">' + parts.join('') + '</svg>'
}

/** 「余额概览」卡片：7/14/30 天、站点胶囊、hover 明细。 */
function MonitorChartCard(props) {
  var data = props.data || {}
  var days = props.days || 7
  var balanceSeries = Array.isArray(data.balanceSeries) ? data.balanceSeries : []
  var spendSeries = Array.isArray(data.spendSeries) ? data.spendSeries : []
  var rows = Array.isArray(data.balanceByProvider) ? data.balanceByProvider : []
  var fx = monitorFx(props.settings)
  var hoverPair = React.useState(-1)
  var hover = hoverPair[0]
  var setHover = hoverPair[1]

  // 有余额或有花费的站点才进图例与胶囊（否则一排 0 线只会误导）
  var chartProviders = []
  var nameOf = {}
  rows.forEach(function (row) {
    if (!row || row.providerId === undefined || row.providerId === null) return
    nameOf[row.providerId] = row.name || String(row.providerId)
    if (row.balance !== null && row.balance !== undefined) { chartProviders.push(row.providerId); return }
    var spent = spendSeries.some(function (d) {
      return (monitorNum(((d && d.byProvider) || {})[row.providerId]) || 0) > 0
    })
    if (spent) chartProviders.push(row.providerId)
  })

  // 配色跟着站点走（providerId 分槽），不再按余额排序里的位置分配：
  // 否则某站余额一浮动、或新站补上余额，后面所有站整体换色，两次刷新同一站两个颜色。
  var hueMap = monitorSeriesHueMap(chartProviders)
  var colorOf = function (pid, dark) { return monitorSeriesColor(pid, dark, hueMap) }
  var seriesVarsOf = function (pid) { return monitorSeriesVarsOf(pid, hueMap) }

  var selected = props.selected || 'ALL'
  if (selected !== 'ALL' && chartProviders.indexOf(selected) < 0) selected = 'ALL'

  var n = Math.max(balanceSeries.length, spendSeries.length)
  var svg = monitorChartSvg(balanceSeries, spendSeries, {
    selected: selected, providerIds: chartProviders, colorOf: colorOf, seriesVarsOf: seriesVarsOf, fx: fx,
    settings: props.settings || {},
  })

  var balAt = function (idx) {
    var row = balanceSeries[idx] || {}
    if (selected === 'ALL') return typeof row.total === 'number' ? row.total : null
    var v = (row.perProvider || {})[selected]
    return typeof v === 'number' ? v * fx : null
  }
  var spendAt = function (idx, pid) {
    return monitorNum((((spendSeries[idx] || {}).byProvider) || {})[pid]) || 0
  }
  var spendSum = function (idx) {
    if (selected !== 'ALL') return spendAt(idx, selected)
    var sum = 0
    chartProviders.forEach(function (pid) { sum += spendAt(idx, pid) })
    return sum
  }
  var dayAt = function (idx) {
    var row = balanceSeries[idx] || spendSeries[idx] || {}
    return String(row.day || '')
  }

  // 折线画得再准，也得让人一眼知道「这几天掉了多少」——把首尾差写进副标题，
  // 不然得去数纵轴格子（而纵轴现在只是「好看的数」，格距不一定是整数元）。
  var deltaText = (function () {
    var settings = props.settings || {}
    var first = null
    var last = null
    for (var i = 0; i < n; i += 1) {
      var v = balAt(i)
      if (v === null) continue
      if (first === null) first = v
      last = v
    }
    if (first === null || last === null || n < 2) return ''
    var diff = last - first
    var pct = first ? (diff / Math.abs(first)) * 100 : 0
    var sign = diff > 0 ? '+' : diff < 0 ? '-' : ''
    // 首尾都用两位小数：fmtAmount 过了百就取整，会写成「¥174 → ¥173（-¥1.22）」自相矛盾
    var two = function (value) {
      var d = dispPrice(value, settings)
      return d === null ? '—' : priceSym(settings) + Number(d).toFixed(2)
    }
    var pctText = (pct > 0 ? '+' : pct < 0 ? '-' : '') + Math.abs(pct).toFixed(2) + '%'
    return days + ' 天 ' + two(first) + ' → ' + two(last) + '（' + sign + two(Math.abs(diff)) + '，' + pctText + '）'
  })()

  var tipRows = null
  if (hover >= 0 && hover < n) {
    var balValue = balAt(hover)
    tipRows = [
      h('div', { key: 'head', className: 'chart-tip-head' },
        dayAt(hover) + (selected === 'ALL' ? '' : ' · ' + (nameOf[selected] || selected))),
    ]
    if (selected === 'ALL') {
      // 先「这一天花了多少」，再拆各站，最后余额（余额放最上面会被那排小数误读成各站余额）
      tipRows.push(h('div', { key: 'sum', className: 'chart-tip-row' },
        h('span', null, '花费合计（站点账单）'), h('b', null, monitorPriceText(spendSum(hover)))))
      var ranked = chartProviders.map(function (pid) {
        return { id: pid, value: spendAt(hover, pid) }
      }).filter(function (row) { return row.value > 0 }).sort(function (a, b) { return b.value - a.value })
      ranked.forEach(function (row) {
        tipRows.push(h('div', { key: 'site-' + row.id, className: 'chart-tip-row' },
          h('span', null, h('i', { className: 'chart-tip-dot', style: { background: colorOf(row.id) } }),
            nameOf[row.id] || String(row.id)),
          h('b', null, monitorPriceText(row.value))))
      })
      tipRows.push(h('div', { key: 'sep', className: 'chart-tip-sep' }))
      tipRows.push(h('div', { key: 'bal', className: 'chart-tip-row' },
        h('span', null, '余额合计'),
        h('b', null, balValue === null ? '—' : monitorPriceText(balValue))))
    } else {
      tipRows.push(h('div', { key: 'bal', className: 'chart-tip-row' },
        h('span', null, '余额'), h('b', null, balValue === null ? '—' : monitorPriceText(balValue))))
      tipRows.push(h('div', { key: 'spend', className: 'chart-tip-row' },
        h('span', null, '花费'), h('b', null, monitorPriceText(spendSum(hover)))))
    }
  }

  var tip = h('div', {
    className: 'chart-tip' + (tipRows ? ' is-on' : ''),
    role: 'tooltip',
    style: tipRows ? { left: (monitorChartX(hover, n) / MONITOR_CHART_W) * 100 + '%' } : undefined,
  }, tipRows)

  var seg = h('span', { className: 'seg' }, MONITOR_CHART_WINDOWS.map(function (w) {
    return h('button', {
      key: 'days-' + w, type: 'button', className: days === w ? 'active' : '',
      onClick: function () { setHover(-1); if (typeof props.onDays === 'function') props.onDays(w) },
    }, w + ' 天')
  }))

  var chips = h('div', { className: 'monitor-chips' },
    h('button', {
      key: 'chip-all', type: 'button', className: 'monitor-chip' + (selected === 'ALL' ? ' is-on' : ''),
      onClick: function () { setHover(-1); if (typeof props.onSelect === 'function') props.onSelect('ALL') },
    }, h('span', { className: 'dot' }), '全部站点'),
    chartProviders.map(function (pid) {
      return h('button', {
        key: 'chip-' + pid, type: 'button',
        className: 'monitor-chip' + (selected === pid ? ' is-on' : ''),
        style: { '--series': monitorSeriesColor(pid, false, hueMap), '--series-dark': monitorSeriesColor(pid, true, hueMap) },
        onClick: function () { setHover(-1); if (typeof props.onSelect === 'function') props.onSelect(pid) },
      }, h('span', { className: 'dot' }), nameOf[pid] || String(pid))
    }))

  var body = svg
    ? h('div', {
        className: 'chart-wrap',
        onMouseMove: function (e) {
          var target = e && e.target
          var raw = target && target.getAttribute ? target.getAttribute('data-chart-day') : null
          if (raw === null || raw === undefined || raw === '') return
          var idx = Number(raw)
          if (isFinite(idx) && idx >= 0 && idx < n && idx !== hover) setHover(idx)
        },
        onMouseLeave: function () { setHover(-1) },
      },
      h('div', { dangerouslySetInnerHTML: { __html: svg } }),
      tip)
    : h('div', { className: 'empty small' }, h('p', null, '还没有同步到余额。点右上角「立即同步」跑一轮。'))

  return h('div', { className: 'card monitor-chart-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '余额概览'), h('div', { className: 'meta' }, deltaText || '余额合计与各站花费，按天')),
      seg),
    body,
    h('div', { className: 'chart-legend' },
      h('span', null, h('i', { className: 'legend-line' }),
        selected === 'ALL' ? '余额合计（¥，其他币种按汇率折算）' : '该站余额（¥）'),
      h('span', null, h('i', { className: 'legend-bar' }),
        selected === 'ALL' ? '各站花费（堆叠）' : '该站每日花费')),
    chips)
}

// ── 实时流量（最近路由决策）────────────────────────────────────

function MonitorFlowCard(props) {
  var list = (props.routing || []).slice(0, 14)
  var body = list.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有路由记录。经 ManageAPI 网关转发的请求会实时出现在这里。'))
    : h('div', { className: 'monitor-flow-list' }, list.map(function (r, i) {
        // 0.5 把「断流」拆成两种：ok-cut = 内容已经交付、只是客户端先关了连接（算成功）；
        // client-aborted = 客户端中途取消；其余才是真断流/失败。
        var outcome = r.outcome
        var ok = outcome === 'ok'
        var cleanCut = outcome === 'ok-cut'
        var aborted = outcome === 'client-aborted'
        var badge = ok
          ? h('span', { className: 'badge ok' }, '成功')
          : cleanCut
            ? h('span', { className: 'badge ok', title: '流已经完整交付，是客户端自己先关掉了连接' }, '已交付 · 客户端先关')
            : aborted
              ? h('span', { className: 'badge', title: '客户端中途取消，不算站点的问题' }, '取消')
              : h('span', { className: 'badge danger' }, '断流 · 失败')
        return h('div', { key: r.id || 'route' + i, className: 'monitor-flow-row' },
          h('div', { className: 'monitor-flow-top' },
            h('span', { className: 'monitor-flow-key', title: r.model || '' }, r.model || '未知模型'),
            badge),
          h('div', { className: 'monitor-flow-meta' },
            h('span', null, r.chosenProviderName || '未选中站点'),
            h('span', null, monitorMs(monitorNum(r.ttftMs) !== null ? r.ttftMs : r.latencyMs)),
            monitorNum(r.attempts) > 1 ? h('span', null, r.attempts + ' 次尝试') : null,
            h('span', null, monitorAgo(r.ts) || '刚刚')))
      }))

  return h('div', { className: 'card monitor-flow-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '实时流量'), h('div', { className: 'meta' }, '最近 ' + list.length + ' 条路由决策')),
      h('span', { className: 'hint', style: { margin: 0 } }, '模型 → 实际选中的站点')),
    body)
}

// ── 告警动态 / 倍率变动 / 同步记录 ─────────────────────────────────

/** 告警正文同理：daemon 把站点的原始报错整段塞进 detail，JSON/HTML 要掐掉，否则一条告警占半屏。 */
function monitorShortDetail(detail) {
  var text = String(detail || '').replace(/\s+/g, ' ').trim()
  var cut = text.indexOf('{"')
  if (cut > 0) text = text.slice(0, cut).trim()
  text = text.replace(/[：:，,；;\s]+$/, '')
  if (text.length > 110) text = text.slice(0, 108) + '…'
  return text
}

/**
 * 同站点同标题告警合成一条：一轮同步失败就会写 N 条一模一样的「采集失败」，
 * 300 条未读里 290 条是这么堆出来的，铺开会把真正要处理的那条挤没。
 */
function monitorGroupAlerts(rows) {
  var out = []
  var index = {}
  rows.forEach(function (a) {
    var key = String(a.providerId || a.providerName || '') + '|' + String(a.title || '')
    var hit = index[key]
    if (!hit) {
      hit = { row: a, count: 1 }
      index[key] = hit
      out.push(hit)
      return
    }
    hit.count += 1
  })
  return out
}

function MonitorAlertsCard(props) {
  // 优先用 daemon 的告警流水（有已读状态）；拿不到时退回由快照派生的本地提醒
  var fromDaemon = Array.isArray(props.monitorAlerts)
  var rows = fromDaemon && props.monitorAlerts.length ? props.monitorAlerts : (props.alerts || []).slice(0, 40)
  var unread = monitorNum(props.unread)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' },
      h('p', null, fromDaemon
        ? '还没有告警。余额低于阈值、倍率变化、同步失败都会记在这里。'
        : '没有需要处理的告警，余额、令牌和路由都正常。'))
    : h('div', { className: 'monitor-feed-scroll' }, monitorGroupAlerts(rows.slice(0, 40)).map(function (item) {
        var a = item.row
        var level = a.level === 'danger' ? 'red' : 'yellow'
        var meta = [a.providerName, monitorAgo(a.at) || '刚刚'].filter(function (part) { return !!part }).join(' · ')
        return h('div', { key: a.id || a.key, className: 'monitor-feed-row' + (a.readAt ? ' read' : '') },
          h('span', { className: 'dot ' + level }),
          h('div', { className: 'monitor-feed-body' },
            h('div', { className: 'monitor-feed-title' },
              a.title,
              item.count > 1 ? h('span', { className: 'monitor-feed-count', title: '同站点同原因的告警合成了这一条' }, '×' + item.count) : null),
            a.detail ? h('div', { className: 'monitor-feed-detail', title: a.detail }, monitorShortDetail(a.detail)) : null,
            h('div', { className: 'monitor-feed-meta' }, meta)))
      }))

  var readDisabled = props.busy === 'alerts' || (unread !== null && unread <= 0)
  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '告警动态'),
        h('div', { className: 'meta' }, unread === null
          ? '由当前快照派生：令牌 / 余额 / 暂停 / 路由失败'
          : '余额低于阈值、倍率变化、同步失败都会记在这里')),
      h('div', { className: 'monitor-head-actions' },
        h('span', { className: 'hint', style: { margin: 0 } },
          unread === null ? rows.length + ' 条' : unread + ' 条未读'),
        h('button', {
          type: 'button', className: 'ghost tiny', disabled: readDisabled,
          title: readDisabled ? '没有未读告警' : '把 daemon 里所有未读告警标成已读',
          onClick: function () { if (!readDisabled && typeof props.onRead === 'function') props.onRead() },
        }, '全部已读'))),
    body)
}

/** 倍率涨跌：from/to 是分组倍率（不是钱），用 ×0.200 这种写法才不会被当成金额。 */
function monitorRatioPoint(value) {
  var n = monitorNum(value)
  return n === null ? '—' : '×' + n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}

function MonitorChangesCard(props) {
  var all = Array.isArray(props.changes) ? props.changes : []
  var rows = all.slice(0, 12)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' },
      h('p', null, '还没有变动。第一次同步只记基线，之后才开始比较。'))
    : h('div', { className: 'monitor-feed-scroll' }, rows.map(function (row, i) {
        var pct = monitorNum(row.pct)
        // 涨 = 变贵 = danger，跌 = 变便宜 = ok（照网页版 changesCard 的语义）
        var dir = pct === null ? 'flat' : pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'
        var tone = dir === 'up' ? 'danger' : dir === 'down' ? 'ok' : ''
        var label = pct === null ? '—' : (pct > 0 ? '+' : '') + Math.round(pct) + '%'
        var when = monitorAgo(row.at)
        return h('div', { key: row.id || (row.providerId || 'chg') + i, className: 'monitor-flow-row' },
          h('div', { className: 'monitor-flow-top' },
            h('span', { className: 'monitor-flow-key', title: row.key || '' }, row.key || '—'),
            h('span', { className: 'badge ' + tone }, label)),
          h('div', { className: 'monitor-flow-meta' },
            h('span', null, row.providerName || ''),
            h('span', null, monitorRatioPoint(row.from) + ' → ' + monitorRatioPoint(row.to)),
            when ? h('span', null, when) : null))
      }))

  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '最近倍率变动'),
        h('div', { className: 'meta' }, '分组倍率涨跌，只记和上次同步的差')),
      h('span', { className: 'hint', style: { margin: 0 } }, all.length + ' 条')),
    body)
}

/** 失败原因压成一行：站点的报错里常带整段 JSON 或 Cloudflare 的 HTML，原样铺出去会把表格撑爆。 */
function monitorRunReason(error) {
  var text = String(error || '').replace(/\s+/g, ' ').trim()
  var cut = text.indexOf('{"')
  if (cut > 0) text = text.slice(0, cut).trim()
  text = text.replace(/[：:，,；;\s]+$/, '')
  if (text.length > 60) text = text.slice(0, 58) + '…'
  return text
}

/** 同步记录：每次采集的真值与失败原因都在这儿，跟告警分开——那是「事」，这是「跑」的记录。 */
function MonitorRunsCard(props) {
  var all = Array.isArray(props.runs) ? props.runs : []
  var rows = all.slice(0, 12)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有同步记录。点「立即同步」或等下一轮定时采集。'))
    : h('div', { className: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null,
        h('th', null, '时间'), h('th', null, '站点'), h('th', { className: 'num' }, '耗时'), h('th', null, '结果'))),
      h('tbody', null, rows.map(function (run, i) {
        return h('tr', { key: run.providerId + '-' + (run.at || i) },
          h('td', { className: 'mono' }, monitorStamp(run.at)),
          h('td', null, run.providerName || run.providerId || '—'),
          h('td', { className: 'num' }, monitorMs(run.ms)),
          h('td', { className: 'run-result' },
            h('span', { className: 'badge ' + (run.ok ? 'ok' : 'danger') }, run.ok ? '成功' : '失败'),
            run.ok ? null : h('span', { className: 'hint run-reason', title: run.error || '' }, monitorRunReason(run.error))))
      }))))

  return h('div', { className: 'card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '同步记录'),
        h('div', { className: 'meta' }, '只读站点公开 / 后台数据，不打真实对话请求')),
      h('span', { className: 'hint', style: { margin: 0 } }, '最近 ' + all.length + ' 次')),
    body,
    h('p', { className: 'hint' }, '余额要走站点后台接口，得先在站点卡上填「令牌」；令牌过期时这里会整排失败。'))
}

/** 公告正文压成纯文本：剥图片/链接/标题/粗体/行内码/列表/引用（与网页版 plainNotice 同口径）。 */
function monitorPlainNotice(text) {
  return String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '· ')
    .replace(/^\s*>\s?/gm, '')
    .trim()
}

// ── 上游公告（按站点分组 + 全部已读；数据来自 /api/monitor 的 announcements）──

function MonitorAnnouncementsCard(props) {
  var rows = Array.isArray(props.announcements) ? props.announcements : []
  var groups = []
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i]
    var key = row.providerId || 'p'
    var group = null
    for (var g = 0; g < groups.length; g++) if (groups[g].id === key) group = groups[g]
    if (!group) {
      group = { id: key, name: row.providerName || key, rows: [], unread: 0 }
      groups.push(group)
    }
    group.rows.push(row)
    if (!row.readAt) group.unread += 1
  }
  var unread = groups.reduce(function (sum, g) { return sum + g.unread }, 0)
  var body = groups.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有读到公告。多数站点是公共接口，加了站点就会自动拉。'))
    : h('div', { className: 'monitor-feed-scroll' },
        groups.map(function (group) {
          return h('div', { key: group.id },
            h('div', { className: 'monitor-feed-group' },
              h('span', null, group.name),
              h('span', { className: 'hint' }, group.rows.length + ' 条' + (group.unread ? ' · ' + group.unread + ' 条未读' : ''))),
            group.rows.map(function (row, idx) {
              var content = monitorPlainNotice(row.content)
              return h('div', { key: row.sourceKey || row.publishedAt || 'a' + idx, className: 'monitor-feed-row' + (row.readAt ? ' read' : '') },
                h('div', { className: 'monitor-feed-body' },
                  h('div', { className: 'monitor-feed-title' }, row.title || '（无标题）'),
                  content ? h('div', { className: 'monitor-feed-detail' }, content) : null,
                  h('div', { className: 'monitor-feed-meta' }, monitorAgo(row.publishedAt) || '')))
            }))
        }))
  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '上游公告'), h('div', { className: 'meta' }, '站点发的变化与维护通知')),
      h('span', { className: 'hint', style: { margin: 0 } }, unread + ' 条未读'),
      unread > 0
        ? h('button', { type: 'button', className: 'ghost tiny', disabled: props.busy, onClick: props.onReadAll }, '全部已读')
        : null),
    body)
}

// ── 路由明细表已移除（2026-11-04 用户要求：站点排名与最近路由明细都删掉，
//    站点页只保留倍率变动、同步记录、上游公告、告警动态）──────────

// ── 新增站点（POST /api/providers，再 POST /api/credentials）─────

function MonitorAddProvider(props) {
  var formPair = React.useState({ name: '', baseUrl: '', siteUrl: '', secret: '', kind: 'unknown' })
  var form = formPair[0]
  var setForm = formPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var errPair = React.useState('')
  var err = errPair[0]
  var setErr = errPair[1]
  var inputStyle = { minWidth: '150px', flex: '1 1 180px' }

  /** 每个输入框共用一份样板 onChange，省掉五份重复的 setState。 */
  function input(key, placeholder, extra) {
    var p = {
      key: key, style: inputStyle, placeholder: placeholder, value: form[key],
      onChange: function (e) { var next = Object.assign({}, form); next[key] = e.target.value; setForm(next) },
    }
    Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k] })
    return h('input', p)
  }

  function submit() {
    if (busy) return
    if (!String(form.name).trim()) { setErr('站点名称不能为空'); return }
    if (!String(form.baseUrl).trim() && !String(form.siteUrl).trim()) { setErr('网站地址和 API 端点至少要填一个'); return }
    setErr('')
    setBusy(true)
    writeOp('POST', '/api/providers', {
      name: String(form.name).trim(), baseUrl: String(form.baseUrl).trim(),
      siteUrl: String(form.siteUrl).trim(), kind: form.kind || 'unknown',
    }).then(function (res) {
      if (!res.ok) throw new Error(res.error || 'HTTP ' + res.status)
      var created = res.summary && res.summary.provider
      var secret = String(form.secret).trim()
      if (!created || !created.id || !secret) return null
      return writeOp('POST', '/api/credentials', { providerId: created.id, label: '默认', secret: secret })
        .then(function (rk) {
          if (!rk.ok) throw new Error('站点建好了，但 Key 没存上：' + (rk.error || 'HTTP ' + rk.status))
          return null
        })
    }).then(function () {
      setBusy(false)
      setForm({ name: '', baseUrl: '', siteUrl: '', secret: '', kind: 'unknown' })
      if (props.onDone) props.onDone()
    }).catch(function (error) {
      setBusy(false)
      setErr((error && error.message) || String(error))
    })
  }

  return h('div', { className: 'card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '新增站点'), h('div', { className: 'meta' }, '填地址和一个 Key，保存后自动探测系别并拉模型列表')),
      h('button', { type: 'button', className: 'ghost tiny', onClick: props.onCancel }, '关闭')),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' } },
      input('name', '站点名称，例如「凌风」'),
      input('baseUrl', 'API 端点，例如 https://api.example.com/v1'),
      input('siteUrl', '网站地址（可选，卡片上的「打开站点」）'),
      h('select', {
        key: 'kind', style: { minWidth: '120px', flex: '0 0 auto' }, value: form.kind,
        title: '站点系别，留空由 daemon 自动探测',
        onChange: function (e) { var next = Object.assign({}, form); next.kind = e.target.value; setForm(next) },
      },
        h('option', { value: 'unknown' }, '自动识别'),
        h('option', { value: 'new-api' }, 'NewAPI'),
        h('option', { value: 'one-api' }, 'OneAPI'),
        h('option', { value: 'sub2api' }, 'Sub2API'),
        h('option', { value: 'vendor' }, '厂商直连')),
      input('secret', 'API Key（可选，填了立刻能同步）', { type: 'password' }),
      h('button', { key: 'save', type: 'button', className: 'primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存站点')),
    err ? h('p', { className: 'hint', style: { color: 'var(--danger)' } }, err) : null,
    h('p', { className: 'hint' }, '只有站点名是必填；Key 可以之后再补，但没 Key 就同步不了模型。'))
}

/**
 * 分组倍率行：站点值 / 自定义 徽章 + 倍率输入框 + 恢复按钮。
 * 输入框失焦即 POST group-ratio（group 为空串 = 未指定分组）；恢复走 restore-ratio。
 */
function monitorGroupRow(st, providerId, ctx) {
  var inputKey = providerId + ':gr:' + st.name + ':' + (st.uniform === '' ? '' : st.uniform)
  function commit(event) {
    var raw = String(event.target.value == null ? '' : event.target.value).trim()
    var ratio = raw === '' ? null : Number(raw)
    if (ratio !== null && !isFinite(ratio)) return
    var current = st.uniform === '' ? null : Number(st.uniform)
    if (ratio === current) return
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/group-ratio', { group: st.name, ratio: ratio }).then(function (res) {
      if (res && res.ok) {
        var gr = (res.summary && res.summary.groupRatioResult) || {}
        var isSite = gr.siteRatio !== null && gr.siteRatio !== undefined && Number(gr.siteRatio) === ratio
        ctx.notify(isSite
          ? '「' + (st.name || '未指定分组') + '」' + (gr.updated || 0) + ' 个模型已更新，和站点值一致'
          : '「' + (st.name || '未指定分组') + '」' + (gr.updated || 0) + ' 个模型已改为自定义倍率' + (gr.siteRatio !== null && gr.siteRatio !== undefined ? '（站点值 ×' + gr.siteRatio + '，可随时恢复）' : ''))
        if (typeof ctx.reload === 'function') ctx.reload()
      } else {
        var err = res && res.error
        ctx.notify('失败：' + (err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')))
      }
    })
  }
  return h('div', { key: 'gr:' + st.name, className: 'keyrow', 'data-group-ratio': st.name },
    h('span', { title: st.name || '默认分组' }, st.name || h('span', { style: { color: 'var(--faint)' } }, '未指定分组')),
    h('span', { className: 'dim' }, st.count + ' 个模型'),
    h('span', { className: 'grow' }),
    st.mixed ? h('span', { style: { color: 'var(--warn)', fontSize: '11px' } }, '混合') : null,
    st.custom ? h('span', { className: 'badge warn' }, '自定义') : st.siteRatio !== '' ? h('span', { className: 'badge' }, '站点值') : null,
    st.siteRatio !== '' ? h('span', { className: 'dim' }, '站点 ×' + st.siteRatio) : null,
    h('input', {
      key: inputKey, type: 'number', step: '0.01', min: 0, placeholder: '倍率',
      defaultValue: st.uniform, style: { width: '86px' },
      title: '改这里就是自定义倍率，不影响站点原始值',
      onBlur: commit,
    }),
    st.custom
      ? h('button', {
          type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '', title: '恢复成站点公布的倍率',
          onClick: function () {
            ctx.run('restore:' + providerId + ':' + st.name, '「' + (st.name || '未指定分组') + '」已恢复站点倍率', function () {
              return writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/restore-ratio', { group: st.name })
            })
          },
        }, '恢复')
      : null)
}

/** 站点卡「应用分组」窗格：GET groups（读代理透传）列分组 → POST apply-group 落价。
 *  顶部补「成本口径」chip（billingUnitCny / billingUnitSource）与实测按钮：
 *  页面数字和人民币不是一回事，实测值决定审价和账单对不对得上。 */
function MonitorGroupPickPane(props) {
  var providerId = props.providerId
  var name = props.name
  var ctx = props.ctx
  var provider = props.provider || {}
  var dataPair = React.useState(null)
  var data = dataPair[0]
  var setData = dataPair[1]
  var loadErrPair = React.useState('')
  var loadErr = loadErrPair[0]
  var setLoadErr = loadErrPair[1]
  var selectedPair = React.useState(null)
  var selected = selectedPair[0]
  var setSelected = selectedPair[1]
  var credPair = React.useState(props.credentialId || '')
  var credId = credPair[0]
  var setCredId = credPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var tickPair = React.useState(0)
  var tick = tickPair[0]
  var setTick = tickPair[1]

  React.useEffect(
    function () {
      var alive = true
      setLoadErr('')
      setData(null)
      fetchJson('providers/' + encodeURIComponent(providerId) + '/groups').then(function (res) {
        if (!alive) return
        var body = (res && res.body) || null
        if (res && res.ok && body && Array.isArray(body.groups)) {
          setData(body)
          setCredId(body.credentialId || '')
        } else {
          var err = res && res.error
          setLoadErr(err && typeof err === 'object' && err.message ? err.message : String(err || '读取分组失败'))
        }
      })
      return function () { alive = false }
    },
    [providerId, tick],
  )

  function errText(err) {
    return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
  }

  function apply() {
    if (busy || !selected) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/apply-group', {
      group: selected,
      credentialId: credId || undefined,
    }).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var r = (res.summary && res.summary.groupResult) || {}
        var parts = ['「' + (r.group || selected || '未指定分组') + '」已应用']
        if (r.rate !== null && r.rate !== undefined) parts.push('倍率 ×' + r.rate)
        if (r.updated !== null && r.updated !== undefined) parts.push(r.updated + ' 个模型已更新')
        ctx.notify(parts.join('，'))
        if (typeof ctx.reload === 'function') ctx.reload()
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('应用失败：' + errText(res && res.error))
      }
    })
  }

  function redetect() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/detect-groups', {}).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        ctx.notify('分组已重新识别')
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('识别失败：' + errText(res && res.error))
      }
    })
  }

  /**
   * 实测成本口径：发一次最小请求（几十 token，约 ¥0.00002），用余额差反推
   * 「价目表上 1 个数字实际花多少元」。不靠页面符号 —— 站点印的 $ / ¥ 经常只是标签。
   * 写代理把回执瘦身成白名单字段，unit 读不到；写完重拉 state，chip 自然会变。
   */
  function probeUnit() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/probe-unit').then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var body = (res && res.body) || {}
        var unit = res.unit !== undefined ? res.unit : body.unit
        ctx.notify(unit ? '成本口径实测完成：×' + unit : '成本口径实测完成')
        if (typeof ctx.reload === 'function') ctx.reload()
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('实测失败：' + errText(res && res.error))
      }
    })
  }

  /** 成本口径 chip：有值标来源（实测 / 手填），没有就说「未实测」。 */
  function unitChip() {
    var raw = Number(provider.billingUnitCny)
    var value = isFinite(raw) && raw > 0 ? raw : null
    var source = provider.billingUnitSource || null
    var why = provider.billingUnitEvidence && provider.billingUnitEvidence.reason
    var text = value === null
      ? '未实测'
      : '×' + value + (source === 'probe' ? '（实测）' : source === 'manual' ? '（手填）' : '')
    var title = value === null
      ? '还没实测过：页面数字暂按 1:1 当人民币'
      : source === 'probe'
        ? '实测：发一次最小请求，余额差 ÷ 页面数字 = ' + value + (why ? '。' + why : '')
        : '你手填的成本口径：页面数字 × ' + value + ' = 元'
    return h('span', { className: 'hint', style: { margin: 0 }, title: title }, '成本口径 ', h('b', null, text))
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'pick' },
    loadErr ? h('p', { className: 'hint', style: { color: 'var(--danger)', margin: '0 0 6px' } }, loadErr) : null,
    !loadErr && !data ? h('p', { className: 'hint', style: { margin: 0 } }, '读取分组中…（首次会去站点拉分组，慢几秒）') : null,
    h('div', { className: 'keyrow' },
      unitChip(),
      h('span', { className: 'grow' }),
      h('button', {
        type: 'button', className: 'ghost tiny', disabled: busy,
        title: '发一次最小请求（约 ¥0.00002），用余额差算出「页面数字 1 元还是 1 美元」。不看页面符号，站点自己印的 $/¥ 常常是假的。',
        onClick: probeUnit,
      }, busy ? '实测中…' : Number(provider.billingUnitCny) > 0 ? '重测成本口径' : '实测成本口径')),
    data
      ? [
          h('p', { className: 'hint', style: { margin: '0 0 6px' } },
            h('b', null, name),
            ' 共 ' + data.groups.length + ' 个分组，数据来自 ' + (data.source === 'channels' ? '「可用渠道」' : '「模型广场」') + '。',
            data.keyCount > 1 ? '选的分组只作用于选中的那把 Key。' : '',
            ' 选你实际买的那个，倍率会立刻落到这把 Key 对应的模型上。'),
          data.groups.length === 0 || !data.hasGroupInfo
            ? h('p', { className: 'hint', style: { color: 'var(--warn)', margin: '4px 0' } }, '这个站读不到分组倍率，只能填绝对价。')
            : null,
          data.keyCount > 1
            ? h('div', { className: 'keyrow' },
                h('span', null, '作用于哪把 Key'),
                h('span', { className: 'grow' }),
                h('select', { value: credId, onChange: function (event) { setCredId(event.target.value) }, style: { width: '150px' } },
                  (data.credentials || []).map(function (c) {
                    return h('option', { key: c.id, value: c.id }, (c.label || '默认') + (c.group ? '（' + c.group + '）' : ''))
                  })))
            : null,
          h(
            'div',
            { className: 'group-pick' },
            data.groups.map(function (g) {
              return h('label', {
                key: g.name,
                style: {
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 8px',
                  borderRadius: '8px', cursor: 'pointer',
                  background: selected === g.name ? 'var(--accent-soft)' : 'transparent',
                },
                onClick: function () { setSelected(g.name) },
              },
                h('input', { type: 'radio', name: 'pick-group-' + providerId, checked: selected === g.name, onChange: function () { setSelected(g.name) } }),
                h('span', null, h('span', { className: 'group-name', title: g.name || '未指定分组' }, g.name || '未指定分组')),
                g.isCurrent ? h('span', { className: 'badge ok' }, '当前') : null,
                h('span', { className: 'grow' }),
                h('span', { className: 'hint', style: { margin: 0 } }, (g.rate === null || g.rate === undefined ? '÷' : '×' + Number(g.rate).toFixed(2)) + ' · ' + g.modelCount + ' 个模型'))
            })),
          h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' } },
            h('span', { className: 'hint', style: { margin: 0 } }, '选中的分组会记在这把 Key 上，下次不用再选'),
            h('span', { className: 'grow' }),
            h('button', { type: 'button', className: 'ghost tiny', onClick: function () { ctx.closeModal() } }, '取消'),
            h('button', { type: 'button', className: 'primary', disabled: busy || !selected, onClick: apply }, busy ? '应用中…' : '应用倍率')),
        ]
      : null,
    h('div', { style: { marginTop: '8px' } },
      h('button', {
        type: 'button', className: 'ghost tiny', disabled: busy,
        title: '从站点的「可用渠道 / 模型广场」重新读一遍分组与倍率',
        onClick: redetect,
      }, '重新识别分组')))
}

// ── 站点卡（1:1 照 providersHtml）───────────────────────────────

/**
 * 站点登录态呼吸灯（照网页版 loginLightDot 0.5 口径）：
 * 绿 = 有登录态且能自动续期（刷新令牌或账号密码）；红 = 没登录 / 登录态已失效；
 * 黄 = 有令牌但没法自动续期（只能等它过期后再登录一次）。
 * 颜色语义和网页版完全一致，别在这里另发明一档。
 */
function monitorLoginDot(p) {
  var cls = ''
  var title = ''
  // 暂停的站不参与选站、也不采集账单，此刻的登录态没有意义：灰灯常亮，不参与呼吸动画，
  // 否则灰灯一闪一闪，看起来像在报告某种实时状态。
  if (p.paused) {
    return h('span', { className: 'dot login-dot grey', title: '站点已暂停：不参与选站，也不采集账单' })
  }
  var renewable = p.renewable === 'refresh' || p.renewable === 'login'
  if (!p.hasAdminToken) {
    cls = 'red'
    title = '未登录：余额、公告、分组识别、用量核对都不可用'
  } else if (p.tokenStatus === 'invalid') {
    cls = 'red'
    title = '登录态已失效：余额、公告、分组识别暂时不可用，请重新账号登录'
  } else if (renewable) {
    cls = 'green'
    title = '登录态有效：过期会自动续期'
  } else {
    cls = 'yellow'
    title = '登录态可用，但不会自动续期'
  }
  return h('span', { className: 'dot login-dot ' + cls, title: title })
}

/** 国产厂商前缀（与网页版 free-relay.js CN_PREFIXES 同表） */
var MONITOR_CN_PREFIXES = {
  deepseek: 1, glm: 1, chatglm: 1, qwen: 1, kimi: 1, moonshot: 1, doubao: 1,
  hunyuan: 1, ernie: 1, minimax: 1, abab: 1, spark: 1, yi: 1, k3: 1,
}
var MONITOR_OVERSEAS_CHIP = {
  gpt: 'vchip-openai', o1: 'vchip-openai', o3: 'vchip-openai', o4: 'vchip-openai',
  codex: 'vchip-openai', claude: 'vchip-anthropic', gemini: 'vchip-google',
}

/** 模型名 → 厂商胶囊色：国产统一蓝、海外主流各一色、认不出就中性（不猜） */
function monitorVendorChip(modelName) {
  var first = String(modelName || '').toLowerCase().split(/[-_./:]/)[0]
  if (!first) return ''
  if (MONITOR_CN_PREFIXES[first]) return 'vchip-cn'
  if (MONITOR_OVERSEAS_CHIP[first]) return MONITOR_OVERSEAS_CHIP[first]
  if (first.indexOf('0') < 0 && first.indexOf('1') < 0 && first.indexOf('2') < 0 && first.indexOf('3') < 0 &&
    first.indexOf('4') < 0 && first.indexOf('5') < 0 && first.indexOf('6') < 0 && first.indexOf('7') < 0 &&
    first.indexOf('8') < 0 && first.indexOf('9') < 0) return ''
  var stem = (first.match(/^[a-z]+/) || [''])[0]
  if (!stem) return ''
  if (MONITOR_CN_PREFIXES[stem]) return 'vchip-cn'
  return MONITOR_OVERSEAS_CHIP[stem] || ''
}

/**
 * 站点 × 分组 → 胶囊色（1:1 照网页版 groupChipClass）：
 * 整组免费=免费紫；剩下全是国产=蓝；恰好一家海外厂=该厂色；混厂商=中性灰。
 * 「免费」是展示层近似（倍率 0 或手填双零价），权威判定在 daemon。
 */
function monitorGroupChipClass(offers) {
  if (!Array.isArray(offers) || offers.length === 0) return ''
  var isFree = function (o) {
    return o.pricingMode === 'manual'
      ? Number(o.inPrice) === 0 && Number(o.outPrice) === 0
      : Number(o.ratio) === 0
  }
  var allFree = true
  for (var i = 0; i < offers.length; i += 1) {
    if (!isFree(offers[i])) { allFree = false; break }
  }
  if (allFree) return 'vchip-free'
  var chips = {}
  var count = 0
  for (var j = 0; j < offers.length; j += 1) {
    var cls = monitorVendorChip(offers[j].modelKey || offers[j].upstreamName)
    if (cls && !chips[cls]) { chips[cls] = 1; count += 1 }
  }
  if (count === 0) return ''
  var keys = Object.keys(chips)
  if (keys.length === 1) return keys[0]
  // 全是国产（多家国产模型混在一组）仍算国产蓝，与网页版 groupChipClass 一致；
  // 混了海外厂才回落中性灰。这条差异会让同一分组在插件与网页里两个颜色。
  var allCn = true
  for (var k = 0; k < keys.length; k += 1) {
    if (keys[k] !== 'vchip-cn') { allCn = false; break }
  }
  if (allCn) return 'vchip-cn'
  return ''
}

/** 倍率数字的颜色档位（与网页版 ratioToneClass 同口径：只有加价才上色） */
function monitorRatioTone(rate) {
  var n = Number(rate)
  if (!isFinite(n)) return ''
  if (n > 2) return 'bad'
  if (n > 1.2) return 'warn'
  return ''
}

/**
 * 胶囊右侧的倍率标签（1:1 照网页版 groupChipTag）：
 * 同一分组的多条供给倍率不一致就写「混合」；没有倍率时按价格形态分「免费 / 手填价 / 未落价」；
 * 有倍率就写 ×N 并按加价幅度上色。标签永远不参与截断（CSS 只截 .chip-name 那一层）。
 */
function monitorGroupChipTag(groupOffers, group) {
  var rows = Array.isArray(groupOffers) ? groupOffers : []
  if (rows.length > 0) {
    var seen = {}
    var keys = []
    for (var i = 0; i < rows.length; i += 1) {
      var raw = rows[i] && rows[i].ratio
      var k = (raw === null || raw === undefined) ? '' : String(raw)
      if (!seen[k]) { seen[k] = 1; keys.push(k) }
    }
    if (keys.length > 1) return h('span', { className: 'chip-note' }, '混合')
    var only = keys[0] || ''
    if (only === '') {
      var allFree = true
      var hasPrice = false
      for (var j = 0; j < rows.length; j += 1) {
        var o = rows[j] || {}
        if (Number(o.inPrice) !== 0 || Number(o.outPrice) !== 0) allFree = false
        if (o.inPrice !== null && o.inPrice !== undefined) hasPrice = true
      }
      if (allFree) return h('span', { className: 'ratio-tone', title: '免费' }, '×0')
      if (hasPrice) return h('span', { className: 'chip-note' }, '手填价')
      return h('span', { className: 'chip-note', title: '这个分组下的供给还没落价' }, '未落价')
    }
    return h('span', { className: 'ratio-tone ' + monitorRatioTone(only) }, '×' + only)
  }
  // 供给还没拉回来时退回站点公布/Key 自带的倍率，总比什么都不显示强
  var rate = group && group.ratio
  if (rate !== null && rate !== undefined && isFinite(Number(rate))) {
    return h('span', { className: 'ratio-tone ' + monitorRatioTone(rate), title: '站点给这个分组公布的倍率' }, '×' + rate)
  }
  return null
}

/** 分组倍率统计：从本站供给聚合（数量 / 统一倍率 / 混合 / 站点值 / 自定义 / 胶囊色） */
function monitorGroupStatsOf(offers, providerId) {
  var list = Array.isArray(offers) ? offers : []
  var byKey = {}
  var order = []
  for (var oi = 0; oi < list.length; oi++) {
    var of = list[oi]
    if (!of || of.providerId !== providerId) continue
    var gname = of.group || ''
    var gst = byKey[gname]
    if (!gst) { gst = byKey[gname] = { name: gname, count: 0, ratios: {}, siteRatios: {}, custom: false, offers: [] }; order.push(gname) }
    gst.count += 1
    gst.offers.push(of)
    if (of.ratio !== null && of.ratio !== undefined) gst.ratios[String(of.ratio)] = true
    if (of.siteRatio !== null && of.siteRatio !== undefined) gst.siteRatios[String(of.siteRatio)] = true
    if (of.ratioSource === 'custom') gst.custom = true
  }
  var out = []
  for (var i = 0; i < order.length; i++) {
    var stt = byKey[order[i]]
    var ratioKeys = Object.keys(stt.ratios)
    var siteKeys = Object.keys(stt.siteRatios)
    // 胶囊要显示「组名 + ×倍率」，所以这里顺手给出 label 与数值倍率：
    // 卡片原先读的是 monitorBuildViews 的 groups（只有 key/label/ratio），拿不到配色与「混合」，
    // 结果胶囊成了「未分组」；统一改读这里。
    var ratioValue = ratioKeys.length === 1
      ? monitorNum(ratioKeys[0])
      : monitorNum(siteKeys.length === 1 ? siteKeys[0] : '')
    out.push({
      key: stt.name || '未分组',
      name: stt.name || '未分组',
      label: stt.name || '未分组',
      ratio: ratioValue,
      count: stt.count,
      uniform: ratioKeys.length === 1 ? ratioKeys[0] : '',
      mixed: ratioKeys.length > 1,
      siteRatio: siteKeys.length === 1 ? siteKeys[0] : '',
      custom: stt.custom,
      chipClass: monitorGroupChipClass(stt.offers),
    })
  }
  return out
}

// ── 拖拽辅助（照网页版：边缘 72px、每次滚 18px）─────────────────────
/** 找最近的可滚动祖先：面板里列表在 .content 里滚，设置页那种不滚的返回 null。 */
function monitorScrollerOf(node) {
  var el = node && node.parentElement
  var doc = currentDoc()
  while (el) {
    var style = null
    try { style = window.getComputedStyle(el) } catch (e) { style = null }
    var oy = style ? style.overflowY : ''
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el
    if (!el.parentElement && doc && doc.scrollingElement) return doc.scrollingElement
    el = el.parentElement
  }
  return doc && doc.scrollingElement ? doc.scrollingElement : null
}

/** 拖动到滚动容器上下沿时自己滚——不滚的话第二页的卡片永远拖不到第一页。 */
function monitorAutoScroll(event) {
  var scroller = monitorScrollerOf(event && event.currentTarget)
  if (!scroller) return
  var box = scroller.getBoundingClientRect()
  var edge = 72
  if (event.clientY < box.top + edge) scroller.scrollTop -= 18
  else if (event.clientY > box.bottom - edge) scroller.scrollTop += 18
}

// ── 站点弹窗（照网页版 #prov-modal：卡片只留摘要，细活都进这个弹窗）────
var MONITOR_MODAL_TITLES = {
  keys: '密钥', groups: '分组与价格', rates: '分组倍率', prices: '价目表', usage: '用量核对',
  settings: '编辑', login: '账号登录', pick: '应用分组', sync: '同步详情',
}

/** 上一次「完整同步」的回执（网页端 syncReports 同款，只在内存里活到下次同步/刷新页面）。
 *  同步是六阶段长跑，用户想知道「到底读到了什么、哪一阶段没读到」，只给一句 toast 不够。 */
var MONITOR_SYNC_REPORTS = {}

function monitorSyncReportSet(providerId, report) {
  if (!providerId || !report) return
  MONITOR_SYNC_REPORTS[String(providerId)] = report
}

function monitorSyncReportOf(providerId) {
  return MONITOR_SYNC_REPORTS[String(providerId)] || null
}

/** 同步详情窗格（照网页版 renderSyncReport）：有回执就逐阶段列，没有回执就退回
 *  站点自述那几项（至少告诉用户上次同步是什么时候、站点叫什么）。 */
function MonitorSyncPane(props) {
  var view = props.view
  var p = view.provider
  var report = monitorSyncReportOf(p.id)
  var rows = []
  function row(label, value, tone) {
    rows.push(h('div', { key: 'r' + rows.length, className: 'keyrow', style: { border: 'none', padding: '2px 0', gap: '8px' } },
      h('span', { style: { color: 'var(--muted)', fontSize: '12px', minWidth: '88px' } }, label),
      h('span', { style: tone ? { color: tone } : null }, value)))
  }
  if (report) {
    var identity = report.identity
    if (identity) {
      row('站点', (identity.siteName || '未命名') + (identity.version ? ' · v' + String(identity.version) : '') + (identity.kind ? ' · ' + identity.kind : ''))
    }
    if (report.pricing) {
      row('价目表', (report.pricing.source || '—') + ' · ' + report.pricing.groups + ' 个分组 · ' + report.pricing.models + ' 条模型倍率')
    }
    if (report.keys) {
      row('令牌', report.keys.existing + ' 把已存在 · 对上 ' + report.keys.matched + ' 把' +
        (report.keys.imported ? ' · 新导入 ' + report.keys.imported + ' 把' : ''))
      if (report.keys.importedKeys && report.keys.importedKeys.length) {
        row('新导入', report.keys.importedKeys.map(function (k) {
          return 'sk-••••' + (k.tail || '????') + (k.name ? '（' + k.name + '）' : '')
        }).join('、'))
      }
    }
    if (report.models) {
      row('模型', '拉到 ' + report.models.fetched + ' 个 · 新增 ' + report.models.added +
        (report.models.pruned ? ' · 下架 ' + report.models.pruned : ''))
    }
    if (report.changes) {
      row('价格', report.changes.offersPriced + ' 条已按分组落价' +
        (report.changes.offersUnpriced ? ' · ' + report.changes.offersUnpriced + ' 条缺基准价，需要手填' : '') +
        ' · 认出 ' + report.changes.groups + ' 个分组')
    }
    if (report.peak && report.peak.checked) {
      var op = report.peak.offpeak || []
      var peakLabel = op.length
        ? '按谷价挂 ' + op.length + ' 条：' + op.slice(0, 3).map(function (x) {
            return (x.group || x.model) + ' ×' + x.factor
          }).join('、') + (op.length > 3 ? ' 等 ' + op.length + ' 条' : '')
        : '没有站点按谷价挂'
      var undCount = (report.peak.undetermined || []).length
      row('峰谷', peakLabel + ' · 按峰价 ' + report.peak.peak + ' 条 · 单档价 ' + Math.max(0, (report.peak.none || 0) - undCount) + ' 条 · 判断不了 ' + undCount + ' 条')
      rows.push(h('p', { key: 'peaktip', className: 'hint' },
        '按站点原价和基准价的两档价比对识别：命中谷价 → 按谷价挂，真实倍率 = 站点倍率 × 2；命中峰价 → 直接乘倍率。官方只有一档价的模型本来就不分峰谷，单档就是对的；只有「官方有两档、站点标价对不上任何一档」才算判断不了。'))
      // 判不了的做成一张卡：面板没有跨页跳转，就写清「缺什么、去哪一页补」。
      var und = report.peak.undetermined || []
      if (und.length) {
        rows.push(h('div', { key: 'pending', className: 'pending-basis' },
          h('div', { className: 'pending-head' }, '待补价 ' + und.length + ' 条 ',
            h('span', { className: 'pending-sub' }, '官方这个模型有两档价，但站点标价对不上任何一档')),
          h('ul', { className: 'pending-list' }, und.slice(0, 5).map(function (x, i) {
            var need = x.needs === 'site-base' ? '站点没给原价' : '站点标价和官方两档都对不上'
            return h('li', { key: 'u' + i, className: 'mono' },
              (x.group || x.model) + ' · ' + x.model, h('span', { className: 'pending-need' }, need))
          }), und.length > 5 ? h('li', { key: 'more' }, '等 ' + und.length + ' 条') : null),
          h('div', { className: 'pending-actions' },
            h('button', {
              type: 'button', className: 'ghost tiny',
              title: '打开这个站的价目表：看倍率、填单价',
              onClick: function () { ctx.openModal(p.id, 'groups') },
            }, '打开价目表'),
            h('span', { className: 'hint', style: { marginLeft: '8px' } },
              '基准价缺谷价的去「基准价」页补上，补完下次同步自动重判。'))))
      }
      // 价格体检：站点价已经写进去了，这里只报「和基准价差多少」
      var diffs = report.priceDiffs || []
      if (diffs.length) {
        rows.push(h('div', { key: 'pricediff', className: 'pending-basis' },
          h('div', { className: 'pending-head' }, '与基准价不一致 ' + diffs.length + ' 条 ',
            h('span', { className: 'pending-sub' }, '站点价已按价目表写入，这里只提示差额')),
          h('ul', { className: 'pending-list' }, diffs.slice(0, 6).map(function (x, i) {
            var sign = x.diffPct > 0 ? '+' : ''
            return h('li', { key: 'd' + i },
              h('b', null, x.model), ' 站内 ¥' + x.siteIn + '/' + x.siteOut +
              ' · 基准 ¥' + x.benchIn + '/' + x.benchOut + (x.offPeakRef ? '（谷价档）' : ''),
              h('span', { className: 'pending-need' }, sign + x.diffPct + '%'))
          }), diffs.length > 6 ? h('li', { key: 'more' }, '等 ' + diffs.length + ' 条') : null),
          h('div', { className: 'pending-actions' },
            h('button', {
              type: 'button', className: 'ghost tiny',
              onClick: function () { ctx.openModal(p.id, 'groups') },
            }, '打开价目表核对'))))
      }
    }
    if (report.balance) {
      row('余额', report.balance.ok
        ? report.balance.remaining + ' ' + (report.balance.currency || '') + (report.balance.via ? '（' + report.balance.via + '）' : '')
        : '读不到：' + (report.balance.reason || ''), report.balance.ok ? null : 'var(--muted)')
    }
    if (report.notes && report.notes.length) row('提示', report.notes.join('；'))
    if (report.errors && report.errors.length) row('没读到的', report.errors.join('；'), 'var(--warn)')
    if (typeof report.elapsedMs === 'number') row('用时', (report.elapsedMs / 1000).toFixed(1) + ' 秒')
  } else {
    if (p.siteName || p.siteVersion) {
      row('站点', (p.siteName || '未命名') + (p.siteVersion ? ' · v' + String(p.siteVersion) : ''))
    }
    if (p.kind) row('系别', p.kind)
    row('上次同步', p.quotaUpdatedAt ? monitorAgo(p.quotaUpdatedAt) : '还没同步过')
    rows.push(h('p', { key: 'tip', className: 'hint' },
      '还没有调用过「完整同步」：点卡片上的「完整同步」跑一次，这里会逐阶段写清读到了什么、哪一阶段没读到。'))
  }
  return h('div', { className: 'keylist' }, rows)
}

/** 价目表 pane（照网页版 renderPriceList）：本站每条供给的倍率 / 输入 / 输出 / 折算后的峰谷价。
 *  为什么要有：判不了峰谷的供给原来只在同步回执里提一句「去填倍率或单价」，
 *  但站点卡上并没有一处能同时看到倍率和落价；这里把两边摊开，改完立刻重算。
 *  判不了的行标「待补」，面板没有跨页跳转，所以只给「去基准价页补谷价」的指引。 */
function MonitorPricesPane(props) {
  var view = props.view
  var ctx = props.ctx
  var state = props.state || {}
  var settings = state.settings || {}
  var p = view.provider
  var mine = (ctx.offers || []).filter(function (o) { return o && o.providerId === p.id })
  var rowOf = {}
  ;(Array.isArray(state.ranked) ? state.ranked : []).forEach(function (g) {
    ;(g.rows || []).forEach(function (r) { if (r && r.offerId) rowOf[r.offerId] = r })
  })

  // 这页自己的保存状态：MonitorView 的 ctx 只有 busy/notify，没有 setBusy/setMsg，
  // 比价页的 pricingSaveOffer 在这里会直接抛 TypeError。
  var savingPair = React.useState('')
  var saving = savingPair[0]
  var setSaving = savingPair[1]
  function saveOffer(offerId, body, okText) {
    if (saving) return
    setSaving(offerId)
    writeOp('PATCH', '/api/offers/' + encodeURIComponent(offerId), body).then(function (res) {
      setSaving('')
      if (res && res.ok) {
        if (typeof ctx.notify === 'function') ctx.notify(okText || '已保存')
        if (typeof ctx.reload === 'function') ctx.reload()
        return
      }
      var err = res && res.error
      var text = err && typeof err === 'object' ? err.message || String(err) : String(err || '未知错误')
      if (typeof ctx.notify === 'function') ctx.notify('保存失败：' + text)
    })
  }

  // 「这几把 Key 所在分组还有哪些模型」——点一下才拉，接口要走令牌、有延迟
  var groupsPair = React.useState(null)
  var groupsState = groupsPair[0]
  var setGroupsState = groupsPair[1]
  var loadGroups = function () {
    setGroupsState({ loading: true })
    // 路径不带前导 /api：fetchJson 会拼成 api/manage-api/<path>，
    // 写成 /api/... 会变成 api/manage-api/api/...（404）。
    fetchJson('providers/' + encodeURIComponent(p.id) + '/price-list')
      .then(function (data) {
        if (data && Array.isArray(data.groups)) setGroupsState({ data: data })
        else setGroupsState({ error: '网关没有返回分组模型清单' })
      })
      .catch(function (err) { setGroupsState({ error: (err && err.message) || String(err) }) })
  }
  function groupSection() {
    if (!groupsState) {
      return h('div', { className: 'row-actions', style: { marginTop: '10px' } },
        h('button', { className: 'ghost tiny', type: 'button', onClick: loadGroups }, '读取价目表'),
        h('span', { className: 'hint' }, '按 Key 所在分组列出全部模型；面板里只读，改价去网页版价目表。'))
    }
    if (groupsState.loading) return h('p', { className: 'hint' }, '读取中…')
    if (groupsState.error) {
      return h('p', { className: 'hint' }, '读不到站点价目表：' + groupsState.error + '。已接入的模型仍可在这里改价。')
    }
    var list = (groupsState.data.groups || []).filter(function (g) { return (g.models || []).length })
    if (!list.length) return h('p', { className: 'hint' }, '站点没有返回这些分组的模型清单。')
    return h('div', { style: { marginTop: '12px' } },
      h('div', { className: 'hint', style: { margin: '0 0 6px' } }, '价格 = 站点原价 × 分组倍率；谷价按官方比例自动算。'),
      list.map(function (g) {
        return h('div', { key: g.group },
          h('div', { className: 'group-title', style: { marginTop: '10px' } },
            g.group,
            h('span', { className: 'hint' }, ' ' + (g.rate == null ? '倍率未知' : '×' + g.rate) + ' · ' + g.models.length + ' 个模型')),
          h('div', { className: 'table-wrap' },
            h('table', null,
              h('thead', null, h('tr', null,
                h('th', null, '模型'), h('th', { className: 'num' }, '输入价'),
                h('th', { className: 'num' }, '输出价'), h('th', { className: 'num' }, '谷价'))),
              h('tbody', null, g.models.map(function (m) {
                var tag = m.ignored
                  ? h('span', { className: 'badge' }, '已忽略')
                  : m.manual ? h('span', { className: 'badge' }, '手填') : null
                var offText = !m.offPeak ? h('span', { className: 'hint' }, '—') : (m.offIn == null && m.offOut == null)
                  ? h('span', { className: 'hint' }, '自动')
                  : (m.offIn == null ? '—' : dispMoney(m.offIn, settings)) + ' / ' + (m.offOut == null ? '—' : dispMoney(m.offOut, settings))
                return h('tr', { key: m.model, className: m.ignored ? 'is-off' : '' },
                  h('td', null, h('span', { className: 'mono' }, m.model), tag),
                  h('td', { className: 'num' }, m.inPrice == null ? '—' : dispMoney(m.inPrice, settings)),
                  h('td', { className: 'num' }, m.outPrice == null ? '—' : dispMoney(m.outPrice, settings)),
                  h('td', { className: 'num' }, offText))
              }))))
        )
      }))
  }

  if (!mine.length) {
    return h('div', null,
      h('p', { className: 'hint' }, '这个站还没有同步到模型。点「完整同步」读一次站点价目表。'),
      groupSection())
  }

  function numInput(offer, field, label) {
    return h('input', {
      key: field,
      type: 'number',
      step: '0.001',
      placeholder: field === 'ratio' ? (offer.siteRatio == null ? '倍率' : String(offer.siteRatio)) : '—',
      defaultValue: offer[field] == null ? '' : offer[field],
      style: { width: '78px' },
      disabled: saving !== '',
      title: field === 'ratio'
        ? '站点公布的倍率（乘在基准价上）；手填单价优先于倍率'
        : label,
      onBlur: function (event) {
        var raw = String(event.target.value == null ? '' : event.target.value).trim()
        var next = raw === '' ? null : Number(raw)
        if (next !== null && !isFinite(next)) return
        var current = offer[field] == null ? null : Number(offer[field])
        if (next === current) return
        saveOffer(offer.id, { [field]: next }, label + '已保存')
      },
    })
  }

  var body = mine.map(function (offer) {
    var row = rowOf[offer.id]
    var factor = row && Number(row.peakFactor) || 1
    // 和比价页「标价折算」同口径：期望口径，不是 25/75 老权重
    var peakCost = row ? pricingExpectedPeak(row) : null
    var offCost = row ? pricingExpectedOff(row) : null
    var peakText = row && peakCost !== null
      ? row.hasOffPeak && offCost !== null
        ? '峰 ' + dispMoney(peakCost, settings)
        : '单档 ' + dispMoney(peakCost, settings)
      : '还没定价'
    var basisText = !row ? '' : row.hasOffPeak ? '峰谷价' : '单档价'
    // 谷价不是输入框：有峰谷的模型按官方比例（多数站 ÷2）自动算
    var offCell = row && row.hasOffPeak && offCost !== null
      ? h('span', { className: 'tail', title: '按基准价的谷/峰比自动算，不用手填' }, '自动 ' + dispMoney(offCost, settings))
      : '—'
    return h('tr', { key: offer.id },
      h('td', null, h('div', { className: 'mono' }, offer.upstreamName || offer.modelKey),
        offer.group ? h('div', { className: 'sub' }, offer.group) : null),
      h('td', { className: 'num' }, numInput(offer, 'ratio', '倍率')),
      h('td', { className: 'num' }, numInput(offer, 'inPrice', '每百万 token。有峰谷的模型填峰价，没峰谷的填唯一价')),
      h('td', { className: 'num' }, numInput(offer, 'outPrice', '每百万 token。有峰谷的模型填峰价，没峰谷的填唯一价')),
      h('td', { className: 'num' }, offCell),
      h('td', null,
        h('div', null, peakText),
        h('div', { className: 'sub' }, basisText + (row && row.peakBasisSource === 'manual' ? ' · 已手动指定' : ''))))
  })

  return h('div', { className: 'keylist', style: { borderTop: '1px solid var(--border)', paddingTop: '8px' } },
    h('div', { className: 'hint', style: { margin: '0 0 8px' } },
      '有峰谷的模型：输入价、输出价填峰价，谷价按官方比例自动算（多数站就是除以 2）；没峰谷的模型填一次价，按单档算。折算综合价按你的真实 token 结构加权，和比价页「标价折算」同一口径。'),
    h('div', { className: 'table-wrap' },
      h('table', null,
        h('thead', null, h('tr', null,
          h('th', null, '上游模型'), h('th', { className: 'num' }, '倍率'),
          h('th', { className: 'num' }, '输入价'), h('th', { className: 'num' }, '输出价'),
          h('th', { className: 'num' }, '谷价'),
          h('th', null, '折算综合价 /M'))),
        h('tbody', null, body))),
    groupSection())
}

function MonitorSiteModal(props) {
  var view = props.view
  var ctx = props.ctx
  var pane = props.pane
  var p = view.provider
  var title = (p.name || p.id) + ' · ' + (MONITOR_MODAL_TITLES[pane] || '详情')

  // Esc 关闭：弹窗是「浮在整页之上」的一层，键盘用户必须能一键退出。
  React.useEffect(function () {
    var doc = currentDoc()
    if (!doc) return
    function onKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        ctx.closeModal()
      }
    }
    doc.addEventListener('keydown', onKey)
    return function () { doc.removeEventListener('keydown', onKey) }
  }, [])

  var body = null
  if (pane === 'keys') body = h(MonitorKeysPane, { view: view, ctx: ctx })
  // 分组与价格 = 网页版 renderSiteGroupList + renderPriceList：先列站点分组（应用/倍率），
  // 再摊开每条供给的价目表。两块原来各占一个按钮，网页版 0.5 已合并。
  else if (pane === 'groups') body = h('div', null,
    h(MonitorGroupPickPane, { providerId: p.id, name: p.name || p.id, ctx: ctx, credentialId: props.credentialId || '', provider: p }),
    h(MonitorRatesPane, { view: view, ctx: ctx }),
    h(MonitorPricesPane, { view: view, ctx: ctx, state: props.state }))
  else if (pane === 'rates') body = h(MonitorRatesPane, { view: view, ctx: ctx })
  else if (pane === 'prices') body = h(MonitorPricesPane, { view: view, ctx: ctx, state: props.state })
  else if (pane === 'usage') body = h(MonitorUsagePane, { view: view, ctx: ctx })
  else if (pane === 'settings') body = h(MonitorSiteForm, { view: view, ctx: ctx })
  else if (pane === 'login') body = h(MonitorLoginForm, { providerId: p.id, name: p.name || p.id, ctx: ctx })
  else if (pane === 'pick') body = h(MonitorGroupPickPane, { providerId: p.id, name: p.name || p.id, ctx: ctx, credentialId: props.credentialId || '', provider: p })
  else if (pane === 'sync') body = h(MonitorSyncPane, { view: view, ctx: ctx })

  return h('div', { className: 'modal', 'data-pane': pane, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { className: 'modal-backdrop', onClick: function () { ctx.closeModal() } }),
    h('div', { className: 'modal-panel' },
      h('div', { className: 'modal-head' },
        h('h3', null, title),
        h('button', {
          type: 'button', className: 'icon-btn', title: '关闭（Esc）', 'aria-label': '关闭',
          onClick: function () { ctx.closeModal() },
        }, Icon('x', { size: 14 }))),
      h('div', { className: 'modal-body' }, body)))
}

/** 弹窗用的表单输入（受控），统一样式：label + input 一行。 */
function monitorField(label, child, hint) {
  return h('div', { className: 'detail-line', style: { display: 'block', marginBottom: '10px' } },
    h('div', { className: 'dim', style: { marginBottom: '4px' } }, label),
    child,
    hint ? h('div', { className: 'hint', style: { margin: '4px 0 0' } }, hint) : null)
}

/** 密钥 pane：看现有 Key + 添加 Key（网页版同款：标签 / 密钥 / 分组） */
function MonitorKeysPane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var list = Array.isArray(view.credentials) ? view.credentials : []
  var labelPair = React.useState('')
  var secretPair = React.useState('')
  var groupPair = React.useState('')
  var busyPair = React.useState(false)
  var errPair = React.useState('')
  var label = labelPair[0]
  var secret = secretPair[0]
  var group = groupPair[0]
  var busy = busyPair[0]
  var err = errPair[0]
  var p = view.provider
  var offersOf = function (credentialId) {
    var all = (ctx.offers || []).filter(function (o) { return o && o.providerId === id })
    if (!credentialId) return all
    return all.filter(function (o) { return o.credentialId === credentialId })
  }
  // API 端点是整站一份（所有 Key 共用），网页版把这条放在 Key 列表顶上单独保存。
  var basePair = React.useState(p.baseUrl || '')
  var base = basePair[0]
  var baseBusyPair = React.useState(false)
  var baseBusy = baseBusyPair[0]

  function saveBase() {
    if (baseBusy) return
    var next = String(base || '').trim()
    if (next === String(p.baseUrl || '').trim()) { ctx.notify('API 端点没有变化'); return }
    baseBusyPair[1](true)
    writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { baseUrl: next }).then(function (res) {
      baseBusyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('保存 API 端点失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      ctx.notify('API 端点已保存')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      baseBusyPair[1](false)
      errPair[1]('保存 API 端点失败：' + ((error && error.message) || String(error)))
    })
  }

  function add() {
    if (busy) return
    if (!String(secret || '').trim()) { errPair[1]('密钥不能为空'); return }
    errPair[1]('')
    busyPair[1](true)
    writeOp('POST', '/api/credentials', {
      providerId: id,
      label: String(label || '').trim() || undefined,
      secret: String(secret || '').trim(),
      group: String(group || '').trim() || undefined,
    }).then(function (res) {
      busyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('添加失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      secretPair[1]('')
      ctx.notify('Key 已添加')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      busyPair[1](false)
      errPair[1]('添加失败：' + ((error && error.message) || String(error)))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'keys' },
    // 网页版把 API 端点放在 Key 列表顶上：整站一份，所有 Key 共用。
    h('div', { className: 'keyrow', style: { borderBottom: '1px solid var(--border)', paddingBottom: '8px', marginBottom: '2px', gap: '8px' } },
      h('span', { className: 'dim', style: { minWidth: '64px' } }, 'API 端点'),
      h('input', {
        type: 'text', placeholder: 'https://api.example.com/v1', value: base, disabled: baseBusy,
        title: '程序真正请求的地址，整站共用一份；没写 /v1 会自动补',
        style: { flex: 1, minWidth: '220px' },
        onChange: function (event) { basePair[1](event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') saveBase() },
      }),
      h('button', { type: 'button', className: 'ghost tiny', disabled: baseBusy, onClick: saveBase },
        baseBusy ? '保存中…' : '保存')),
    h('p', { className: 'hint', style: { margin: '0 0 6px' } }, '整站填一次即可，所有 Key 共用。'),
    h('h4', null, '已有 Key · ' + list.length + ' 把'),
    list.length === 0
      ? h('p', { className: 'dim' }, '还没有 Key，加一个才能拉模型。')
      : h('div', { className: 'keylist' }, list.map(function (c) {
          return h('div', { key: c.id, className: 'detail-line', style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h('b', null, c.label || '默认'),
            h('span', { className: 'dim' }, '尾号 ' + (c.tail || '----')),
            // 这把 Key 属于哪个分组：点一下就能换（会顺手把倍率填好），和网页版的胶囊同一个意思。
            h('button', {
              type: 'button', className: 'ghost tiny group-chip ' + monitorGroupChipClass(
                (ctx.offers || []).filter(function (o) { return o && o.credentialId === c.id })),
              title: c.group ? '这把 Key 属于这个分组，点这里换' : '还没选分组，点这里选（会顺便把倍率填好）',
              onClick: function () { ctx.openModal(id, 'pick', { credentialId: c.id }) },
            }, c.group ? '分组 · ' + c.group : '选分组'),
            h('span', { className: 'dim' }, offersOf(c.id).length + ' 个模型'),
            h('span', { className: 'grow' }),
            h('button', {
              type: 'button', className: 'ghost tiny', title: '删除这把 Key',
              onClick: function () {
                var run = function () {
                  ctx.run('delkey:' + c.id, 'Key 已删除', function () {
                    return writeOp('DELETE', '/api/credentials/' + encodeURIComponent(c.id))
                  })
                }
                if (typeof ctx.askConfirm !== 'function' || ctx.askConfirm('删除 Key「' + (c.label || '默认') + '」？对应的模型供给会一起消失。', run)) run()
              },
            }, '删除'))
        })),
    h('h4', null, '添加 Key'),
    monitorField('标签', h('input', {
      type: 'text', placeholder: '例如：主账号 / 测试', value: label, disabled: busy,
      onChange: function (event) { labelPair[1](event.target.value) },
    })),
    monitorField('密钥', h('input', {
      type: 'password', placeholder: '站点后台里生成的那串 sk-…', value: secret, disabled: busy,
      onChange: function (event) { secretPair[1](event.target.value) },
      onKeyDown: function (event) { if (event.key === 'Enter') add() },
    })),
    monitorField('分组（可空）', h('input', {
      type: 'text', placeholder: '这串 Key 实际购买的分组', value: group, disabled: busy,
      onChange: function (event) { groupPair[1](event.target.value) },
    })),
    err ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, err) : null,
    h('button', { type: 'button', className: 'primary tiny', disabled: busy, onClick: add },
      busy ? '添加中…' : '添加这把 Key'),
    p.hasAdminToken ? null : h('p', { className: 'hint', style: { marginTop: '8px', lineHeight: 1.7 } },
      '还没有站点登录态：余额、公告、分组识别都用不了。点上面的「账号登录」，之后自动续期。'))
}

/** 分组倍率 pane：站点公布倍率 + 自定义倍率输入 + 全部恢复 */
function MonitorRatesPane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var stats = monitorGroupStatsOf(ctx.offers || [], id)
  // 「重新读取」= 从站点重新识别分组（0.5 把原来的「整理分组」并进来了）：
  // 读回来的分组直接落到这把 Key 上，倍率也会一起填好。
  var reread = h('button', {
    type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '',
    title: '从站点读分组，选你买的那个，倍率自动填到下面所有模型',
    onClick: function () { ctx.openModal(id, 'pick') },
  }, '重新读取')
  return h('div', { className: 'prov-detail', 'data-pane': 'rates' },
    h('div', { className: 'prov-groups' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
        h('div', { className: 'k', style: { margin: 0 } }, '改输入框 = 自定义倍率，站点原始值不受影响'),
        reread),
      stats.length === 0
        ? h('span', { className: 'hint', style: { margin: 0 } }, '还没有读到分组倍率。点「重新读取」从站点读一次，或在下面手动填。')
        : stats.map(function (st) { return monitorGroupRow(st, id, ctx) }),
      h('div', { style: { marginTop: '8px', display: 'flex', gap: '8px' } },
        h('button', {
          type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '',
          title: '把这个站所有自定义倍率改回站点公布的值',
          onClick: function () {
            var run = function () {
              ctx.run('restore:' + id, '已全部恢复为站点值', function () {
                return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/restore-ratio', {})
              })
            }
            if (typeof ctx.askConfirm !== 'function' || ctx.askConfirm('把这个站所有自定义倍率改回站点公布的值？', run)) run()
          },
        }, '全部恢复为站点值'))))
}

/** 用量核对 pane：估算 / 站点账单 / 抽样对账（照网页版 renderUsageCheck 的口径） */

// 站点上报的 prompt_tokens 含缓存命中部分，直接和「按请求体数的全文」比会虚高
// （实测同一批请求缓存占 99% 时会显示 +100%，其实是站点按缓存价少收了）。
// 真正可比的是「上报 − 缓存」，短请求（<800 token）按比例放大的误差毫无意义，一律不判定。
// 用量核对回执只活在前端（daemon 不落盘），按 providerId 缓存在模块作用域：
// 关掉弹窗再打开还能看到上次结果，和网页版 usageCheckResults 一个思路。
var MONITOR_USAGE_CHECKS = {}

// 站点上报的 prompt_tokens 含缓存命中部分，直接和「按请求体数的全文」比会虚高。
var MONITOR_USAGE_MIN_TOKENS = 800

function monitorUsageNet(sample) {
  if (!sample || typeof sample.reported !== 'number') return null
  var cached = typeof sample.reportedCached === 'number' ? sample.reportedCached : 0
  return Math.max(0, sample.reported - cached)
}

function monitorUsagePct(net, local) {
  if (!local || net === null) return ''
  if (local < MONITOR_USAGE_MIN_TOKENS) return '样本太小'
  var diff = (net / local - 1) * 100
  return (diff > 0 ? '+' : '') + diff.toFixed(0) + '%'
}

function monitorUsageTone(net, local) {
  if (!local || net === null || local < MONITOR_USAGE_MIN_TOKENS) return ''
  var ratio = net / local
  return ratio > 2 ? 'danger' : ratio > 1.5 ? 'warn' : ''
}

/** 用量核对 pane：估算 / 站点账单 / 抽样对账（照网页版 renderUsageCheck 的口径） */
function MonitorUsagePane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var pair = React.useState(MONITOR_USAGE_CHECKS[id] || null)
  var check = pair[0]
  var setCheck = pair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]

  function money(value) {
    var n = Number(value)
    if (value === null || value === undefined || !isFinite(n)) return '—'
    return fmtMoney(dispPrice(n))
  }

  function errText(error) {
    return error && typeof error === 'object' && error.message ? error.message : String(error || '未知错误')
  }

  function refresh() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/usage-check', {}).then(function (res) {
      setBusy(false)
      if (!res || res.ok === false) {
        // 失败也把弹窗撑住，否则用户点了就是「什么都没发生」。
        var failed = { error: errText(res && res.error), estimate: {}, raw: null }
        MONITOR_USAGE_CHECKS[id] = failed
        setCheck(failed)
        ctx.notify('没拉到站方数据：' + failed.error)
        return
      }
      var body = (res.summary && res.summary.usageCheck) || null
      MONITOR_USAGE_CHECKS[id] = body || { estimate: {}, raw: null }
      setCheck(MONITOR_USAGE_CHECKS[id])
      ctx.notify('已拉取站方数据')
    }).catch(function (error) {
      setBusy(false)
      var failed = { error: errText(error), estimate: {}, raw: null }
      MONITOR_USAGE_CHECKS[id] = failed
      setCheck(failed)
      ctx.notify('没拉到站方数据：' + failed.error)
    })
  }

  // 网页版是「点按钮 → 先拉数据 → 再开面板」；这里面板先开、进来立刻拉一次，
  // 已有缓存就不重拉（想重新对账点「重新核对」）。
  React.useEffect(function () {
    if (!MONITOR_USAGE_CHECKS[id]) refresh()
  }, [id])

  var est = (check && check.estimate) || {}
  var verify = (check && check.verify) || {}
  var site = verify.site || null
  var samples = Array.isArray(verify.samples) ? verify.samples : []
  var comparable = samples.filter(function (x) { return typeof x.local === 'number' && x.local > 0 })
  var suspicious = samples.filter(function (x) { return x.suspicious })
  var sampleRows = comparable.slice(0, 8)

  var head = check
    ? h('div', { className: 'keyrow', style: { border: 'none', paddingBottom: '4px' } },
        h('span', { className: 'dim' }, '扣费核验'),
        h('span', { className: 'grow' }),
        suspicious.length
          ? h('span', { className: 'badge danger' }, suspicious.length + ' 条上报异常')
          : comparable.length
            ? h('span', { className: 'badge ok' }, '样本正常')
            : h('span', { className: 'badge' }, '还没有样本'))
    : null

  var estimateBlock = check
    ? h('div', { style: { fontSize: '12px', lineHeight: 1.9, padding: '2px 0 4px' } },
        h('div', null,
          '我们记录的网关用量：', h('b', null, money(est.cost)),
          h('span', { className: 'dim' },
            '（' + (est.requests || 0) + ' 次 · 输入 ' + monitorTokens(est.input || 0) + ' / 输出 ' + monitorTokens(est.output || 0) + '）')),
        site
          ? h('div', { className: 'dim' },
              '站点全站账单：', h('b', null, site.actualCost === null || site.actualCost === undefined ? '—' : money(site.actualCost * (typeof rateCny === 'function' ? rateCny() : 1))),
              '（' + (site.requests === null || site.requests === undefined ? '—' : site.requests) + ' 次请求）')
          : null)
    : null

  var compareHint = site
    ? h('p', { className: 'hint', style: { margin: '2px 0 6px', lineHeight: 1.7 } },
        '两个数不是一回事，不该相等：上面只算经过网关的业务请求，且单价用本地存的、token 靠上游上报（上游不返回 usage 时只能记 0）；',
        '下面含探针自检（每个模型每次 5 个请求，真实扣费）和其他未经网关的调用，且每个数字都是站点自己算的。对账请看下面的单价与样本，不要拿两个总额相减。')
    : null

  var sampleTable = sampleRows.length
    ? h('table', { className: 'mini-table', style: { marginTop: '6px' } },
        h('thead', null, h('tr', null,
          h('th', null, '时间'), h('th', null, '模型'),
          h('th', { className: 'num' }, '本地估算'), h('th', { className: 'num' }, '站点上报'),
          h('th', { className: 'num' }, '其中缓存'), h('th', { className: 'num' }, '差值'))),
        h('tbody', null, sampleRows.map(function (x, index) {
          var net = monitorUsageNet(x)
          var cached = typeof x.reportedCached === 'number' ? x.reportedCached : 0
          return h('tr', { key: 'u' + index + (x.at || '') },
            h('td', { className: 'mono', style: { fontSize: '11px' } }, monitorStamp(x.at) || '—'),
            h('td', { className: 'mono', style: { fontSize: '11px' } }, x.modelKey || '—'),
            h('td', { className: 'num' }, x.local === null ? '—' : monitorTokens(x.local)),
            h('td', { className: 'num' }, x.reported === null ? '—' : monitorTokens(x.reported)),
            h('td', { className: 'num dim' }, cached ? monitorTokens(cached) : '—'),
            h('td', { className: 'num ' + monitorUsageTone(net, x.local) }, monitorUsagePct(net, x.local) || '—'))
        })))
    : h('p', { className: 'hint', style: { padding: '2px 0 6px' } },
        '还没有样本：网关转发 20 次成功请求后会开始抽样。')

  var sampleHint = sampleRows.length
    ? h('p', { className: 'hint', style: { margin: '6px 0 0', lineHeight: 1.7 } },
        '本地估算 = 按请求体重新数的 token；站点上报 = 上游返回的 prompt_tokens（含命中缓存的部分）。',
        '「差值」比较的是「上报 − 缓存」与本地估算：缓存命中率高时这会是很大的负数，因为本地按全文数、而站点只对未命中的部分收全价——负数才是正常，明显为正才说明站点多算了输入。少于 800 token 的短请求不判定（启发式误差太大）。')
    : null

  var rawBlock = check && check.raw !== undefined && check.raw !== null
    ? h('details', { style: { marginTop: '8px' } },
        h('summary', { style: { cursor: 'pointer', fontSize: '11px', color: 'var(--faint)' } }, '站点原始返回'),
        h('pre', { className: 'raw-box' }, JSON.stringify(check.raw, null, 2)))
    : null

  return h('div', { className: 'prov-detail', 'data-pane': 'usage' },
    h('p', { className: 'hint', style: { margin: '0 0 6px' } },
      '用管理令牌拉站方用量，和我们的估算对一遍账；这个结果不落盘，只在当前面板里有效。'),
    check && check.error ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, '没拉到站方数据：' + check.error) : null,
    head,
    estimateBlock,
    compareHint,
    check ? [sampleTable, sampleHint, rawBlock] : null,
    h('div', { style: { marginTop: '10px' } },
      h('button', {
        type: 'button', className: 'primary tiny', disabled: busy,
        onClick: refresh,
      }, busy ? '核对中…' : (check ? '重新核对' : '开始核对'))))
}


/** 编辑 pane：名称 / 网站地址 / API 端点 / 备注（网页版 [data-pane=settings] 同款四栏） */
function MonitorSiteForm(props) {
  var view = props.view
  var ctx = props.ctx
  var p = view.provider
  var id = p.id
  var namePair = React.useState(p.name || '')
  var sitePair = React.useState(p.siteUrl || '')
  var basePair = React.useState(p.baseUrl || '')
  var notePair = React.useState(p.note || '')
  var errPair = React.useState('')
  var busyPair = React.useState(false)
  var name = namePair[0]
  var site = sitePair[0]
  var base = basePair[0]
  var note = notePair[0]
  var busy = busyPair[0]

  function save() {
    if (busy) return
    if (!String(name || '').trim()) { errPair[1]('名称不能为空'); return }
    errPair[1]('')
    busyPair[1](true)
    writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), {
      name: String(name || '').trim(),
      siteUrl: String(site || '').trim(),
      baseUrl: String(base || '').trim(),
      note: String(note || '').trim(),
    }).then(function (res) {
      busyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('保存失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      ctx.notify('站点信息已保存')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      busyPair[1](false)
      errPair[1]('保存失败：' + ((error && error.message) || String(error)))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'settings' },
    h('h4', null, '站点信息'),
    monitorField('名称', h('input', { type: 'text', value: name, disabled: busy, onChange: function (e) { namePair[1](e.target.value) } })),
    monitorField('网站地址', h('input', { type: 'text', placeholder: 'https://站点首页', value: site, disabled: busy, onChange: function (e) { sitePair[1](e.target.value) } })),
    monitorField('API 端点', h('input', { type: 'text', placeholder: 'https://站点/v1', value: base, disabled: busy, onChange: function (e) { basePair[1](e.target.value) } })),
    monitorField('备注', h('input', { type: 'text', placeholder: '给自己看的', value: note, disabled: busy, onChange: function (e) { notePair[1](e.target.value) } })),
    // 网页版这句提示挺关键：两个地址经常被填反（后台在 /dashboard，API 在 /v1）。
    h('p', { className: 'hint', style: { margin: '0 0 10px', lineHeight: 1.7 } },
      '网站地址是卡片上「打开站点」跳的页面；API 端点是程序请求的地址。'),
    errPair[0] ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, errPair[0]) : null,
    h('button', { type: 'button', className: 'primary tiny', disabled: busy, onClick: save }, busy ? '保存中…' : '保存'))
}

function monitorSiteCard(view, ctx) {
  var p = view.provider
  var id = p.id
  var name = p.name || p.id
  var modalPane = ctx.modal && ctx.modal.id === id ? ctx.modal.pane : ''
  var expanded = !!ctx.groupOpen[id]
  // 分组倍率统计：从本站供给聚合（数量 / 统一倍率 / 混合 / 站点值 / 自定义 / 胶囊配色）
  // 这是「落价分组」，给分组倍率窗格与按组统计用，不从它推卡片上的分组数。
  var groups = monitorGroupStatsOf(ctx.offers || [], id)
  // 卡片上显示的分组：按 Key 统计（daemon 0.4 起的单一真源），空分组不计数、不显示「默认分组」
  var keyGroups = monitorKeyGroupsOf(view, p)
  var moreGroups = Math.max(0, keyGroups.length - 6)
  var hasToken = !!p.hasAdminToken
  var tokenBroken = p.tokenStatus === 'invalid'
  var openUrl = p.siteUrl || p.baseUrl || ''
  var kindLabel = KIND_LABEL[p.kind] || (p.kind === 'relay' ? '中转' : '')
  var freeCount = Array.isArray(p.freeModels) ? p.freeModels.length : 0
  var busyHere = String(ctx.busy || '').indexOf(id) >= 0
  var limit = ctx.limit

  function iconBtn(key, cls, title, icon, handler, extra) {
    var props = { key: key, type: 'button', className: 'icon-btn ' + cls, title: title, disabled: busyHere, onClick: handler }
    // 图标按钮没有文字，读屏只能靠 aria-label；extra 用来补 aria-* 或改 className。
    Object.keys(extra || {}).forEach(function (k) { props[k] = extra[k] })
    return h('button', props, icon)
  }

  function act(key, icon, label, tip, handler, on) {
    return h('button', {
      key: key, type: 'button', className: on ? 'primary' : '', title: tip || label,
      disabled: busyHere && !on, onClick: handler,
    }, icon, label)
  }

  function actPost(key, icon, label, tip, path, okText) {
    return act(key, icon, label, tip, function () {
      ctx.run(key + ':' + id, okText, function () {
        return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + path, {})
      })
    })
  }

  function confirmThen(text, okText, fn) {
    // 宿主渲染层里 window.confirm 不弹（会被吞掉），改用面板自己的确认条：
    // 先把动作挂起来，用户点「确认」才真的执行。
    if (typeof ctx.askConfirm !== 'function') {
      ctx.run('del:' + id, okText, fn)
      return
    }
    if (!ctx.askConfirm(text, function () { ctx.run('del:' + id, okText, fn) })) return
    ctx.run('del:' + id, okText, fn)
  }

  var balanceTitle = monitorNum(p.quotaRemaining) === null
    ? '还没有余额数据：需要站点后台令牌'
    : '原始币种 ' + String(p.currency || 'USD') + ' ' + Number(p.quotaRemaining).toFixed(3) + '，按汇率折算成人民币'

  // 状态徽章：口径照网页版 balanceBadge——阈值 >0 且余额 ≤0 是红色「低于阈值」（真没钱了），
  // ≤阈值 才是黄色；阈值关掉（0）时一律「正常」。旧版只有 warn 一档，没钱和有余额都显示黄色。
  var statusNode
  if (view.cny === null) statusNode = h('span', { className: 'badge' }, '无数据')
  else if (limit !== null && limit > 0 && view.cny <= 0) statusNode = h('span', { className: 'badge danger' }, '低于阈值')
  else if (limit !== null && limit > 0 && view.cny <= limit) statusNode = h('span', { className: 'badge warn' }, '低于阈值')
  else statusNode = h('span', { className: 'badge ok' }, '正常')

  // 分组统计已在函数开头算好（同一份数据，胶囊与倍率弹窗共用）
  var groupStats = groups


  var dragging = ctx.drag && ctx.drag.id === id
  var over = ctx.drag && ctx.drag.over === id && ctx.drag.id !== id

  return h('div', {
    key: id,
    className: 'card prov-card' + (p.paused ? ' is-paused' : '') + (dragging ? ' dragging' : '') +
      (over ? (ctx.drag.after ? ' drop-after' : ' drop-before') : ''),
    'data-provider': id, 'data-has-token': hasToken ? '1' : '0',
    onDragOver: function (event) {
      if (!ctx.drag || !ctx.drag.id || ctx.drag.id === id) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      // 拖到滚动容器上下沿时自己滚：浏览器原生自动滚动不认页签里的滚动盒
      if (ctx.autoScroll) ctx.autoScroll(event)
      var rect = event.currentTarget.getBoundingClientRect()
      var after = event.clientY > rect.top + rect.height / 2
      if (ctx.drag.over !== id || ctx.drag.after !== after) ctx.hoverDrag(id, after)
    },
    onDrop: function (event) {
      if (!ctx.drag || !ctx.drag.id) return
      event.preventDefault()
      ctx.dropOn(id)
    },
  },
    h('div', { className: 'prov-head' },
      h('div', { className: 'prov-id' },
        monitorLoginDot(p),
        h('b', { title: name }, name),
        openUrl ? h('a', {
          className: 'icon-btn prov-open', href: openUrl, target: '_blank', rel: 'noopener noreferrer', title: '打开站点后台',
          onClick: function (e) { e.stopPropagation() },
        }, Icon('external', { size: 13 })) : null,
        kindLabel ? h('span', {
          className: 'badge ' + (p.kind === 'vendor' ? 'kindchip-vendor' : 'kindchip-relay'),
          title: p.kindSource === 'manual' ? '系别由用户手动设置' : '系别由添加站点/登录时自动探测得出',
        }, kindLabel) : null,
        freeCount > 0 ? h('span', {
          className: 'badge prov-free',
          title: '免费模型：' + (p.freeModels || []).join('、'),
        }, Icon('gift', { size: 11 }), '免费 ' + freeCount) : null,
        p.paused ? h('span', { className: 'badge warn' }, '已暂停') : null),
      h('div', { className: 'prov-head-right' },
        h('span', { className: 'hint', title: p.quotaUpdatedAt || '还没同步过' }, monitorAgo(p.quotaUpdatedAt) || '还没同步过'),
        // 拖动手柄：只认这一颗「名次」，整卡可拖会让选文字、点按钮都变别扭（网页版同款）。
        // 键盘留一条路：聚焦后 ↑/↓ 与相邻站点换位。
        h('button', {
          type: 'button', className: 'prov-pri', draggable: true,
          title: '按住拖动这张卡片调整顺序（聚焦后也可用 ↑ / ↓）',
          style: { border: 'none' },
          onDragStart: function (event) {
            if (event.dataTransfer) {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', id)
            }
            ctx.startDrag(id)
          },
          onDragEnd: function () { ctx.endDrag() },
          onKeyDown: function (event) {
            if (event.key === 'ArrowUp') { event.preventDefault(); ctx.moveProvider(id, -1) }
            else if (event.key === 'ArrowDown') { event.preventDefault(); ctx.moveProvider(id, 1) }
          },
        },
          h('span', { className: 'prov-pri-no' }, view.rank || ''),
          h('span', { className: 'prov-pri-grip' }, Icon('grip', { size: 12 }))),
        iconBtn('edit', 'prov-edit', '编辑站点信息：名称、网站地址、API 端点、备注', Icon('edit', { size: 13 }), function () {
          ctx.openModal(id, 'settings')
        }),
        // 这颗按钮是开关，但图标必须跟着状态换（⏸ → ▶），标题/读屏文案说「点下去会发生什么」，
        // 提示里写清暂停到底停了哪些事（网页版 toast 同款口径）。
        iconBtn('pause', 'prov-pause' + (p.paused ? ' is-off' : ''),
          p.paused ? '恢复监控：重新接请求、跑探针、进比价' : '暂停监控：不接新请求、不探针、不进比价',
          p.paused ? monitorPlayIcon(13) : monitorPauseIcon(13),
          function () {
            ctx.run((p.paused ? 'resume:' : 'pause:') + id,
              p.paused ? '「' + name + '」已恢复：重新接请求、跑探针、进比价'
                : '「' + name + '」已暂停：不进比价、决策、探针和同步，随时可恢复',
              function () {
                return writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { paused: !p.paused })
              })
          },
          // 标签本身跟着状态走（暂停监控 / 恢复监控），按 WAI-ARIA 就不该再加 aria-pressed，否则读屏会念成「恢复监控，未按下」。
          { 'aria-label': (p.paused ? '恢复监控：' : '暂停监控：') + name }),
        iconBtn('del', 'prov-del-icon', '删除站点', Icon('trash', { size: 13 }), function () {
          confirmThen('删除站点「' + name + '」？它的 Key 和模型列表会一起删掉，这个操作不能撤销。', '站点已删除', function () {
            return writeOp('DELETE', '/api/providers/' + encodeURIComponent(id))
          })
        }))),
    h('div', { className: 'prov-tiles' },
      h('div', null, h('div', { className: 'k' }, '余额'), h('b', { title: balanceTitle }, view.cny === null ? '—' : monitorMoney(view.cny))),
      h('div', null, h('div', { className: 'k' }, '已定价'), h('b', null, view.priced, h('span', { className: 'of' }, '/ ' + view.total))),
      h('div', null, h('div', { className: 'k' }, 'Key'), h('b', null, view.credentials.length, h('span', { className: 'of' }, '把')))),
    // 三格一行（网页端同款）：阈值·状态 / 充值汇率 / 自动续期。
    // 手填令牌在 0.5 已下线：登录态统一走「账号登录 / 导入登录态」，由刷新令牌自动续期，
    // 所以第三格只留「自动续期」瓦片：状态徽章 + 续期说明 + 一个动作。
    h('div', { className: 'prov-tiles prov-tiles--3' },
      h('div', null, h('div', { className: 'k' }, '阈值 · 状态'),
        h('b', null,
          limit !== null && limit > 0 ? h('span', { className: 'hint', style: { margin: '0 4px 0 0' } }, monitorMoney(limit) + ' · ') : null,
          statusNode)),
      h('div', null, h('div', { className: 'k' }, '充值汇率'), h('input', {
        className: 'unit-price', type: 'number', step: '0.0001', min: '0',
        placeholder: p.currency === 'CNY' ? '1' : String(ctx.fx || ''),
        defaultValue: monitorNum(p.unitPrice) === null ? '' : String(p.unitPrice),
        title: '1 个站点货币单位值多少人民币，回车或失焦保存',
        onKeyDown: function (e) { if (e.key === 'Enter') e.target.blur() },
        onBlur: function (event) {
          var raw = String(event.target.value || '').trim()
          var next = raw === '' ? null : monitorNum(raw)
          if (raw !== '' && (next === null || next <= 0)) {
            ctx.notify('充值汇率要是正数')
            event.target.value = monitorNum(p.unitPrice) === null ? '' : String(p.unitPrice)
            return
          }
          if (next === monitorNum(p.unitPrice)) return
          ctx.run('unit:' + id, '充值汇率已保存', function () {
            return writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { unitPrice: next })
          })
        },
      })),
      h('div', null, monitorRenewalTile(p, ctx))),
    keyGroups.length ? h('div', { className: 'prov-groups' },
      // 「N 个分组」右边给一个独立的收起/展开小按钮（网页版把「收起/还有 N 个」做成第 7 个胶囊，
      // 用户要的是标题旁的独立按钮，不再挤在胶囊流里）。
      h('span', { className: 'k', style: { display: 'flex', alignItems: 'center', gap: '6px' } },
        keyGroups.length + ' 个分组',
        keyGroups.length > 6 ? h('button', {
          type: 'button', className: 'ghost tiny',
          title: expanded ? '只显示前 6 个分组' : '展开全部 ' + keyGroups.length + ' 个分组',
          onClick: function () { ctx.toggleGroups(id) },
        }, expanded ? '收起' : '展开') : null),
      h('div', { className: 'prov-group-chips' },
        (expanded ? keyGroups : keyGroups.slice(0, 6)).map(function (g) {
          // 与网页版一致：名字单独一层 .chip-name（CSS 只截断这一层，倍率标签永远可见），
          // 底色按「本站这个分组下全部供给」聚合（groupChipOf 同款），标签用 g.tag。
          var chipOffers = (ctx.offers || []).filter(function (o) {
            return o && String(o.group || '') === String(g.name || '') &&
              (o.providerId === p.id || (!o.providerId && (view.groups || []).some(function (r) { return r.label === g.name })))
          })
          var chipClass = monitorGroupChipClass(chipOffers)
          var tag = monitorGroupChipTag(chipOffers, g)
          return h('span', {
            key: 'grp' + g.key,
            className: 'group-chip' + (chipClass ? ' ' + chipClass : ''),
            title: g.name || '未分组',
          },
            h('span', {
              className: 'chip-name group-name',
              title: g.label || g.name || '未分组',
              // CSS 里 .chip-name 已经写了截断（--gn-max:112px），这里再写一遍内联兜底：
              // 宿主注入的主题偶尔会被面板自己的样式盖掉，名字撑满整行比不显示更难看。
              style: { display: 'inline-block', verticalAlign: 'bottom', maxWidth: '112px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            }, g.name || '未分组'),
            tag)
        }),
        expanded && moreGroups > 0 ? h('span', { className: 'group-chip group-more', style: { cursor: 'default' } }, '还有 ' + moreGroups + ' 个') : null)) : null,
    h('div', { className: 'prov-actions' },
      act('login', monitorLoginIcon(14), '账号登录', '用站点后台账号密码登录，自动获取令牌并识别系别', function () { ctx.openModal(id, 'login') }, modalPane === 'login'),
      // 「应用分组」「查余额」「整理分组」在 0.5 都并进上面两个动作（网页端同款口径）：
      // 完整同步会把分组倍率落好、余额读回来，分组倍率窗格里也能「重新读取」。
      // 一键同步 = daemon 0.4 的完整同步六阶段（站点自述/价目表/令牌/模型/落价/余额）。
      // 没有后台令牌的站会跳过令牌阶段，其余照跑——它本来就拿不到那块数据。超时给足 120s：
      // 六阶段里要连站点拉 channels/广场，比只拉模型列表慢一个量级。
      act('sync', Icon('refresh', { size: 14 }), '完整同步', '站点自述、价目表、令牌、模型、落价口径、余额一次跑完（比只拉模型列表全得多）', function () {
        ctx.run('sync:' + id, '已完整同步「' + name + '」', function () {
          return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/full-sync', {}).then(function (res) {
            // 同步回执留着给「同步详情」看：这一次到底读到了什么、哪一阶段没读到。
            if (res && res.ok && res.summary && res.summary.fullSync) monitorSyncReportSet(id, res.summary.fullSync)
            return res
          })
        })
      }),
      act('syncPane', Icon('layers', { size: 14 }), '同步详情', '上一次完整同步读到了什么：站点自述、价目表、令牌、模型、落价、余额', function () { ctx.openModal(id, 'sync') }, modalPane === 'sync'),
      act('keys', Icon('key', { size: 14 }), '密钥', '查看这个站的 Key', function () { ctx.openModal(id, 'keys') }, modalPane === 'keys'),
      // 「分组与价格」：网页版 0.5 把「分组倍率」和「价目表」两块并成了一个面板，
      // 这里跟同一口径——一个入口里先列站点分组，再摊开每条供给的倍率与峰谷价。
      act('groups', Icon('columns', { size: 14 }), '分组与价格', '站点分组 + 每个模型的单价：点分组名就切过去，价格和倍率立刻重算；倍率是「单价 ÷ 基准价」算出来的，不读站点填的', function () { ctx.openModal(id, 'groups') }, modalPane === 'groups'),
      act('usage', Icon('receipt', { size: 14 }), '用量核对', '核对站点侧用量与实际消耗', function () { ctx.openModal(id, 'usage') }, modalPane === 'usage'),
      h('button', {
        key: 'export', type: 'button', disabled: true,
        title: '宿主白名单没开放导出接口，先备份 daemon 的 data 目录',
      }, monitorDownloadIcon(14), '导出配置')))
}

/** 站点卡上的「自动续期」瓦片（照网页版 renewalTile，0.5 口径）：
 *  一条徽章（未登录 / 已过期 / 自动 / 不续期）+ 一句「会不会自动续、怎么续」+ 一个动作。
 *  手填令牌的入口已经下线：没登录态时动作是「账号登录」（登录后自动续期），
 *  有令牌时动作是「立即续期」。 */
function monitorRenewalTile(p, ctx) {
  var hasToken = Boolean(p.hasAdminToken)
  var broken = p.tokenStatus === 'invalid'
  var renewable = p.renewable === 'refresh' || p.renewable === 'login'
  var badge = !hasToken
    ? h('span', { className: 'badge' }, '未登录')
    : broken
      ? h('span', { className: 'badge danger', title: p.tokenStatusMessage || '' }, '已过期')
      : renewable
        ? h('span', { className: 'badge ok' }, '自动')
        : h('span', { className: 'badge' }, '不续期')
  var hint
  if (!hasToken) {
    hint = '用站点后台账号登录一次，之后自动续期'
  } else if (broken) {
    hint = '登录态已失效：用站点后台账号登录，重新读取令牌'
  } else if (p.renewable === 'refresh') {
    hint = '会自动续期：快到期时用刷新令牌换新的，不用你管'
  } else if (p.renewable === 'login') {
    hint = '会自动续期：过期时用账号密码重新登录'
  } else {
    hint = '这个站没法自动续期，过期后重新账号登录一次'
  }
  // 到期只显示短日期（MM-DD）；具体时间与「怎么续的」都放悬浮，瓦片里只留徽章 + 日期 + 一个按钮
  var expires = ''
  var expiresTitle = ''
  if (hasToken && !broken && p.adminTokenExpiresAt) {
    var ms = Date.parse(p.adminTokenExpiresAt) - Date.now()
    if (isFinite(ms)) {
      expires = ms <= 0
        ? '已过期'
        : (function () {
            var d = new Date(p.adminTokenExpiresAt)
            return ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)
          })()
      expiresTitle = '到期 ' + monitorShortAt(p.adminTokenExpiresAt)
    }
  }
  var busyHere = String(ctx.busy || '').indexOf(p.id) >= 0
  var nodes = [
    h('div', { className: 'k', title: hint }, '自动续期'),
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      h('b', null,
        badge,
        expires ? h('span', { className: 'of', style: { marginLeft: '4px' }, title: expiresTitle }, expires) : null),
      broken || !hasToken
        ? h('button', {
            type: 'button', className: 'ghost tiny', disabled: busyHere,
            title: '用站点后台账号登录，自动获取并续期令牌',
            onClick: function () { ctx.openModal(p.id, 'login') },
          }, '账号登录')
        : h('button', {
            type: 'button', className: 'ghost tiny', disabled: busyHere,
            title: '立刻续期一次',
            onClick: function () {
              ctx.run('renew:' + p.id, '令牌已续期', function () {
                return writeOp('POST', '/api/providers/' + encodeURIComponent(p.id) + '/renew', {})
              })
            },
          }, '立即续期')),
    p.tokenRenewError
      ? h('div', { className: 'hint', style: { margin: 0, color: 'var(--warn)' }, title: String(p.tokenRenewError) }, String(p.tokenRenewError).slice(0, 16))
      : null,
  ]
  return nodes
}

/**
 * 站点卡登录窗格：双协议登录（Sub2API / OneAPI·NewAPI），daemon 会顺带识别系别。
 * 409 needConfirm = 系别识别不出、登录会向站点发一次错误协议的失败登录——
 * 先向用户确认再带 confirmUnknown: true 重试（与网页版 #form-login 同流程）。
 */
function MonitorLoginForm(props) {
  var providerId = props.providerId
  var ctx = props.ctx
  var userPair = React.useState('')
  var user = userPair[0]
  var setUser = userPair[1]
  var passPair = React.useState('')
  var pass = passPair[0]
  var setPass = passPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var errPair = React.useState('')
  var err = errPair[0]
  var setErr = errPair[1]
  // 系别识别不出时 daemon 回 409 + needConfirm：先要把「要不要拿错误协议试探一次」问清楚，
  // 再带 confirmUnknown 重发。原来靠 window.confirm，但在面板里它会被宿主吞掉，
  // 用户只看到一行红字、没有可点的按钮——这里改成行内确认条。
  var needPair = React.useState(null)
  var needConfirm = needPair[0]
  var setNeedConfirm = needPair[1]

  function errText(err) {
    return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
  }

  var sessionPair = React.useState('')
  var sessionText = sessionPair[0]
  var setSessionText = sessionPair[1]
  // 导入登录响应这块默认收着：只有「点了登录、站点要人机验证」才亮出来（网页版 409 needSessionImport 同款）。
  // 一上来就摊开一块 textarea，会让正常能用账号密码登录的人以为必须贴 JSON。
  var showPair = React.useState(false)
  var showSession = showPair[0]
  var setShowSession = showPair[1]
  var sessionRef = React.useRef(null)

  function revealSession() {
    setShowSession(true)
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        var node = sessionRef.current
        if (node && typeof node.focus === 'function') node.focus()
      })
    }
  }

  /** 导入登录响应：POST /api/providers/:id/session-import，成功后同样跑一次完整同步。 */
  function submitSession() {
    if (busy) return
    var text = String(sessionText || '').trim()
    if (!text) {
      setErr('先把登录响应贴进来')
      return
    }
    setBusy(true)
    setErr('')
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/session-import', { session: text })
      .then(function (res) {
        setBusy(false)
        if (!(res && res.ok)) {
          setErr('导入失败：' + errText(res && res.error))
          return
        }
        var info = (res.summary && res.summary.sessionImport) || {}
        ctx.notify(info.renewable
          ? '登录响应已导入，刷新令牌已保存：以后会自动续期'
          : '登录响应已导入，但没有 refresh_token：这枚令牌不会自动续期，过期后要再导入一次')
        setSessionText('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      }, function (error) {
        setBusy(false)
        setErr('导入失败：' + errText(error))
      })
  }

  /** 登录 / 导入成功后跑一次完整同步：令牌列表、分组倍率、余额一次拉回（与网页版 runFullSync 同）。 */
  function syncAfterAuth(pid, cx) {
    if (typeof cx.run !== 'function') {
      if (typeof cx.reload === 'function') cx.reload()
      return
    }
    cx.run('fullsync:' + pid, '令牌已就绪，正在完整同步「' + (props.name || pid) + '」', function () {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(pid) + '/full-sync', {})
    })
  }

  function submit() {
    if (busy) return
    if (!user.trim() || !pass) {
      setErr('账号和密码都要填')
      return
    }
    setBusy(true)
    setErr('')
    setNeedConfirm(null)
    function attempt(confirmUnknown) {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/login', {
        user: user.trim(),
        password: pass,
        ...(confirmUnknown ? { confirmUnknown: true } : {}),
      })
    }
    function finish(res) {
      setBusy(false)
      if (res && res.ok) {
        var lr = (res.summary && res.summary.loginResult) || {}
        var label = lr.via === 'sub2api' ? 'Sub2API' : lr.via === 'oneapi' ? 'OneAPI/NewAPI' : String(lr.via || lr.kind || '未知系别')
        ctx.notify('登录成功 · 识别为 ' + label + '，令牌已自动获取并开始续期')
        setPass('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      } else {
        var denied = res && res.error && typeof res.error === 'object' ? res.error : null
        if (res && !res.ok && denied && denied.needSessionImport) {
          setErr('')
          revealSession()
          ctx.notify('这个站要人机验证：请在浏览器里登录后把登录响应贴进来')
          return
        }
        setErr('登录失败：' + errText(res && res.error))
      }
    }
    /** 收到 409 needConfirm：不重发，先把确认条亮出来（带「继续」和「取消」两个按钮）。 */
    function offerConfirm(res) {
      setBusy(false)
      setNeedConfirm({ message: errText(res.error) })
      setErr('')
    }
    attempt(false).then(function (res) {
      var errObj = res && res.error && typeof res.error === 'object' ? res.error : null
      if (res && !res.ok && res.status === 409 && errObj && errObj.needConfirm) {
        offerConfirm(res)
        return
      }
      finish(res)
    }, function (error) {
      setBusy(false)
      setErr('登录失败：' + errText(error))
    })
  }

  /** 确认条上点「继续试探」：带 confirmUnknown 重发同一组凭据。 */
  function confirmProceed() {
    if (busy) return
    setNeedConfirm(null)
    setBusy(true)
    setErr('')
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/login', {
      user: user.trim(),
      password: pass,
      confirmUnknown: true,
    }).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var lr = (res.summary && res.summary.loginResult) || {}
        var label = lr.via === 'sub2api' ? 'Sub2API' : lr.via === 'oneapi' ? 'OneAPI/NewAPI' : String(lr.via || lr.kind || '未知系别')
        ctx.notify('登录成功 · 识别为 ' + label + '，令牌已自动获取并开始续期')
        setPass('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      } else {
        setErr('登录失败：' + errText(res && res.error))
      }
    }, function (error) {
      setBusy(false)
      setErr('登录失败：' + errText(error))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'login' },
    h('div', { className: 'inline-form' },
      h('input', {
        type: 'text',
        placeholder: '站点后台账号（用户名或邮箱）',
        value: user,
        disabled: busy,
        onChange: function (event) { setUser(event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') submit() },
      }),
      h('input', {
        type: 'password',
        placeholder: '站点后台密码',
        value: pass,
        disabled: busy,
        onChange: function (event) { setPass(event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') submit() },
      }),
      h('button', { type: 'button', className: 'primary', disabled: busy, onClick: submit }, busy ? '登录中…' : (needConfirm ? '重新登录' : '登录'))),
    needConfirm
      ? h('div', { className: 'ma-confirm-bar', role: 'alertdialog', 'aria-modal': 'false' },
          h('p', { className: 'ma-confirm-text' }, needConfirm.message),
          h('div', { className: 'ma-confirm-actions' },
            h('button', { type: 'button', className: 'primary', disabled: busy, onClick: confirmProceed },
              busy ? '试探中…' : '继续尝试两种协议'),
            h('button', {
              type: 'button', className: 'ghost', disabled: busy,
              onClick: function () { setNeedConfirm(null); setErr('已取消：没有向站点发送登录试探。') },
            }, '取消')))
      : null,
    err ? h('p', { className: 'hint', style: { color: 'var(--danger)' } }, err) : null,
    h('p', { className: 'hint', style: { margin: '8px 0 0' } },
      '用站点后台的账号密码登录，工具会自动获取并续期令牌（Sub2API / OneAPI / NewAPI 自动识别）。凭据加密存在本机，不上传。'),
    // 人机验证站的备用入口：默认收成一行小字，点了登录被人机验证挡住（或自己点这行）才展开。
    // 验证码在浏览器里自己过，这里只接管令牌与后续续期——与网页版 #form-session-import 同一套口径。
    showSession ? null : h('p', { style: { margin: '10px 0 0' } },
      h('button', {
        type: 'button', className: 'ghost-btn',
        onClick: revealSession,
      }, '站点要人机验证？点这里导入登录响应')),
    showSession ? h('div', {
      className: 'grid',
      style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--border)' },
    },
      h('p', { className: 'hint', style: { margin: '0 0 8px' } },
        '站点开了人机验证（验证码 / Turnstile / 2FA）账号密码连不上？这一步在浏览器里自己过：正常登录站点后台 → F12 → Network → 找登录请求 → 把响应 JSON 整体贴进来。有 refresh_token 就能一直自动续期；本工具不做验证码绕过。'),
      h('label', null, '登录响应（JSON，或直接贴 access token）',
        h('textarea', {
          ref: sessionRef,
          rows: 4,
          style: { fontFamily: 'ui-monospace,monospace', fontSize: '12px' },
          placeholder: '{"data":{"access_token":"...","refresh_token":"...","expires_in":7200}}',
          value: sessionText,
          disabled: busy,
          onChange: function (event) { setSessionText(event.target.value) },
        })),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' } },
        h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: function () { ctx.closeModal() } }, '取消'),
        h('button', { type: 'button', className: 'primary', disabled: busy, onClick: submitSession }, busy ? '导入中…' : '导入登录响应')))
      : null)
}

// ── 主视图 ────────────────────────────────────────────────────

function MonitorView(props) {
  var api = (props && props.api) || {}
  var env = (props && props.state) || null
  var state = pickState(props || {}) || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var offers = Array.isArray(state.offers) ? state.offers : []
  var settings = state.settings || {}
  var fx = monitorFx(settings)

  var queryPair = React.useState('')
  var query = queryPair[0]
  var setQuery = queryPair[1]
  var pagePair = React.useState(1)
  var page = pagePair[0]
  var setPage = pagePair[1]
  var addPair = React.useState(false)
  var showAdd = addPair[0]
  var setShowAdd = addPair[1]
  // 弹窗：{ id, pane }，一次只开一个（网页版同样是单例 #prov-modal）
  var modalPair = React.useState(null)
  var modal = modalPair[0]
  var setModal = modalPair[1]
  // 拖拽排序：{ id, over, after }；zone 记录跨页落点（prev / next）的高亮
  var dragPair = React.useState({ id: '', over: '', after: false })
  var drag = dragPair[0]
  var setDrag = dragPair[1]
  var zonePair = React.useState('')
  var zone = zonePair[0]
  var setZone = zonePair[1]

  // 拖动期间挂 prov-dragging：主题里那条规则是 `.ma-root.prov-dragging .drop-zone`
  // （vendor-theme 把网页端的 `body.prov-dragging` 改写成 `.ma-root`），所以类要挂在面板根上。
  React.useEffect(function () {
    var doc = currentDoc()
    if (!doc) return undefined
    var host = null
    try {
      var anchor = doc.querySelector('.ma-root .sites-section')
      host = anchor ? anchor.closest('.ma-root') : null
    } catch (e) { host = null }
    if (!host) return undefined
    if (drag.id) host.classList.add('prov-dragging')
    else host.classList.remove('prov-dragging')
    // 贴着上下沿就自己滚：挂在 document 上才和网页版一样「拖到哪儿都滚」，
    // 只挂卡片的话两张卡之间的空隙拖过去就停住了。
    function onDocDragOver(event) { monitorAutoScroll(event) }
    if (drag.id) doc.addEventListener('dragover', onDocDragOver, true)
    else doc.removeEventListener('dragover', onDocDragOver, true)
    return function () {
      try {
        host.classList.remove('prov-dragging')
        doc.removeEventListener('dragover', onDocDragOver, true)
      } catch (e) { /* 卸载后节点可能已 detach */ }
    }
  }, [drag.id])
  var groupPair = React.useState({})
  var groupOpen = groupPair[0]
  var setGroupOpen = groupPair[1]
  var busyPair = React.useState('')
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var noticePair = React.useState(null)
  var notice = noticePair[0]
  var setNotice = noticePair[1]
  var formPair = React.useState(function () { return monitorSyncForm(settings) })
  var syncForm = formPair[0]
  var setSyncForm = formPair[1]

  // 监控数据（宿主 GET /api/manage-api/monitor → daemon /api/monitor）
  var daysPair = React.useState(7)
  var days = daysPair[0]
  var setDays = daysPair[1]
  var dataPair = React.useState(null)
  var monitorData = dataPair[0]
  var setMonitorData = dataPair[1]
  var loadingPair = React.useState(true)
  var loading = loadingPair[0]
  var setLoading = loadingPair[1]
  var errorPair = React.useState('')
  var loadError = errorPair[0]
  var setLoadError = errorPair[1]
  var tickPair = React.useState(0)
  var reloadTick = tickPair[0]
  var setReloadTick = tickPair[1]


  React.useEffect(function () {
    setSyncForm(monitorSyncForm(settings))
  }, [settings.monitorIntervalMinutes, settings.balanceWarnUsd, settings.defaultUnitPrice])

  // 拉监控数据：切天数或点完「立即同步 / 全部已读」都会重跑（alive 防止旧请求盖掉新结果）
  React.useEffect(function () {
    var alive = true
    setLoading(true)
    setLoadError('')
    fetchJson('monitor?days=' + days).then(function (res) {
      if (!alive) return
      var body = res && res.body
      if (!res || !res.ok || !body || body.ok === false || !body.data) {
        setLoading(false)
        setLoadError((body && body.error) || (res && res.error) || ('HTTP ' + ((res && res.status) || '?')))
        return
      }
      setMonitorData(body.data)
      setLoading(false)
    }).catch(function (error) {
      if (!alive) return
      setLoading(false)
      setLoadError((error && error.message) || String(error))
    })
    return function () { alive = false }
  }, [days, reloadTick, props.refreshSeq])

  var views = React.useMemo(function () { return monitorBuildViews(state) }, [state])
  var alerts = React.useMemo(function () { return monitorBuildAlerts(state, views) }, [state, views])
  var warnCny = monitorNum(settings.balanceWarnCny)
  var warnUsd = monitorNum(settings.balanceWarnUsd)
  var limit = warnCny !== null ? warnCny : warnUsd !== null ? warnUsd * fx : null

  function reload() {
    try {
      if (api && typeof api.reload === 'function') api.reload()
    } catch (e) {
      /* 刷新失败不影响已经提示的结果 */
    }
  }

  function notify(text) {
    setNotice({ tone: 'warn', text: text })
  }

  /** 统一的写操作包装：跑之前置忙、跑完给结果并刷新快照。 */
  function run(key, okText, fn) {
    if (busy) return
    setBusy(key)
    setNotice(null)
    Promise.resolve().then(fn).then(function (res) {
      setBusy('')
      if (res && res.ok === false) setNotice({ tone: 'warn', text: '失败：' + (res.error || 'HTTP ' + res.status) })
      else setNotice({ tone: 'ok', text: okText || '完成' })
      reload()
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 打开站点弹窗（同一个站再点同一个 pane 视为关闭，和网页版一致）。 */
  function openModal(id, pane, extra) {
    setModal(function (prev) {
      if (prev && prev.id === id && prev.pane === pane) return null
      // extra 只用于「从某把 Key 上的分组胶囊点进来」：应用分组要知道作用在哪把 Key 上。
      return { id: id, pane: pane, credentialId: (extra && extra.credentialId) || '' }
    })
  }

  function closeModal() {
    setModal(null)
  }

  /** 拖拽开始/结束：卡片据此画 dragging 与放置线。 */
  function startDrag(id) {
    setDrag({ id: id, over: '', after: false })
  }

  function endDrag() {
    setDrag({ id: '', over: '', after: false })
  }

  function hoverDrag(id, after) {
    setDrag(function (prev) {
      if (prev.over === id && prev.after === after) return prev
      return { id: prev.id, over: id, after: after }
    })
  }

  /** 跨页落点（网页版 .drop-zone）：拖到列表上沿/下沿的「放到上一页 / 下一页」。 */
  function dropOnZone(dir) {
    var source = drag.id
    var pageNow = safePage
    setZone('')
    endDrag()
    if (!source) return
    var totalPages = Math.max(1, Math.ceil(providers.length / MONITOR_PAGE_SIZE))
    if (dir === 'prev' && pageNow <= 1) { notify('已经是第一页了，没有上一页可以放'); return }
    if (dir === 'next' && pageNow >= totalPages) { notify('已经是最后一页了，没有下一页可以放'); return }
    var order = providers.map(function (p) { return p.id }).filter(function (pid) { return pid !== source })
    var target = dir === 'prev'
      ? Math.max(0, (pageNow - 1) * MONITOR_PAGE_SIZE - 1)
      : Math.min(order.length, pageNow * MONITOR_PAGE_SIZE)
    order.splice(target, 0, source)
    var src = null
    for (var i = 0; i < providers.length; i += 1) if (providers[i].id === source) src = providers[i]
    var name = (src && src.name) || source
    setPage(Math.floor(target / MONITOR_PAGE_SIZE) + 1)
    run('order:' + source, '「' + name + '」已移到第 ' + (target + 1) + ' 位', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: order })
    })
  }

  /** 放下：把源站整条挪到目标站前/后，一次 POST 整份顺序（网页版同 endpoint）。 */
  function dropOn(targetId) {
    var source = drag.id
    var after = drag.after
    endDrag()
    if (!source || source === targetId) return
    var ids = providers.map(function (p) { return p.id })
    var from = ids.indexOf(source)
    if (from < 0 || ids.indexOf(targetId) < 0) return
    ids.splice(from, 1)
    var at = ids.indexOf(targetId)
    ids.splice(after ? at + 1 : at, 0, source)
    var moved = null
    for (var i = 0; i < providers.length; i += 1) if (providers[i].id === source) moved = providers[i]
    var pos = ids.indexOf(source)
    // 落在哪一页就翻到哪一页，否则跨页拖完看起来像「没生效」（网页版 persistOrder 同款）
    setPage(Math.floor(pos / MONITOR_PAGE_SIZE) + 1)
    run('order:' + source, '「' + ((moved && moved.name) || source) + '」已移到第 ' + (pos + 1) + ' 位', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: ids })
    })
  }

  /** 站点排序：在全量站点序列里与相邻位对调，一次 POST 整份顺序。 */
  function moveProvider(id, delta) {
    var ids = providers.map(function (p) { return p.id })
    var index = ids.indexOf(id)
    var target = index + delta
    if (index === -1 || target < 0 || target >= ids.length) return
    var tmp = ids[index]
    ids[index] = ids[target]
    ids[target] = tmp
    run('order:' + id, '站点顺序已保存', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: ids })
    })
  }

  function toggleGroups(id) {
    var next = Object.assign({}, groupOpen)
    next[id] = !groupOpen[id]
    setGroupOpen(next)
  }

  function saveSettings() {
    var payload = {}
    var iv = monitorNum(syncForm.interval)
    var wn = monitorNum(syncForm.warn)
    var pr = monitorNum(syncForm.price)
    if (iv !== null && iv > 0) payload.monitorIntervalMinutes = iv
    if (wn !== null && wn >= 0) payload.balanceWarnUsd = wn
    if (pr !== null && pr > 0) payload.defaultUnitPrice = pr
    if (Object.keys(payload).length === 0) {
      notify('同步设置三项都空着，没东西可保存')
      return
    }
    run('settings', '同步设置已保存', function () { return writeOp('PATCH', '/api/settings', payload) })
  }

  // KPI：站点 / 24 小时变动 / 未读告警（全部来自 monitor 数据）。
  // 总金额与真实花费卡已按用户要求移到概览页（2026-11-02），本页只留采集与运营状态。
  var mkpi = (monitorData && monitorData.kpi) || {}
  var withBalance = monitorNum(mkpi.withBalance)
  var providerCount = monitorNum(mkpi.providerCount)
  var rateChanges = monitorNum(mkpi.rateChanges24h)
  var unreadAlerts = monitorNum(mkpi.unreadAlerts)

  var kpi = h('div', { className: 'stats monitor-kpi' },
    monitorKpiCard('kpi-sites', {
      k: '站点',
      v: (withBalance === null ? 0 : withBalance) + '/' + (providerCount === null ? providers.length : providerCount),
      sub: '有余额数据',
      ic: 'servers', tint: 'tint-muted',
      hint: '已读到余额的站点数 / 站点总数（来自 daemon 的余额快照）',
    }),
    monitorKpiCard('kpi-change', {
      k: '24 小时变动',
      v: rateChanges === null ? 0 : rateChanges,
      sub: '倍率 / 价格',
      ic: 'swap', tint: 'tint-muted',
      hint: '最近 24 小时里检测到的分组倍率或模型价格变动条数',
    }),
    monitorKpiCard('kpi-alert', {
      k: '未读告警',
      v: unreadAlerts === null ? 0 : unreadAlerts,
      sub: '上次同步 ' + (monitorAgo(mkpi.lastRunAt) || '还没同步过'),
      ic: 'alert', tint: (unreadAlerts || 0) > 0 ? 'tint-warn' : 'tint-muted',
      hint: '余额低于阈值、倍率变动、同步失败等未读告警数',
    }))

  /** 「立即同步」：让 daemon 现采一轮（会真的去站点拉余额与账单），成功后重拉监控数据。 */
  function collectNow() {
    if (busy) return
    setBusy('collect')
    setNotice(null)
    writeOp('POST', '/api/monitor/collect', { days: days }).then(function (res) {
      setBusy('')
      if (!res || res.ok === false) {
        setNotice({ tone: 'warn', text: '同步失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误') })
        return
      }
      setNotice({ tone: 'ok', text: '已同步一轮站点余额与账单' })
      setReloadTick(function (n) { return n + 1 })
      reload()
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '同步失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 全部已读：daemon 侧 POST /api/monitor/alerts/read。 */
  function readAlerts() {
    if (busy) return
    setBusy('alerts')
    setNotice(null)
    writeOp('POST', '/api/monitor/alerts/read', {}).then(function (res) {
      setBusy('')
      if (!res || res.ok === false) {
        setNotice({ tone: 'warn', text: '标记已读失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误') })
        return
      }
      setNotice({ tone: 'ok', text: '告警已全部标记为已读' })
      setReloadTick(function (n) { return n + 1 })
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '标记已读失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 监控数据读取失败后的重试（不动 /api/state 快照）。 */
  function retryMonitor() {
    setLoadError('')
    setReloadTick(function (n) { return n + 1 })
  }

  // 站点区：搜索 + 分页（每页 9 张，和网页版一致）
  var matched = React.useMemo(function () {
    var q = String(query || '').trim().toLowerCase()
    if (!q) return views
    return views.filter(function (v) {
      var p = v.provider || {}
      return String(p.name || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.baseUrl || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.siteUrl || '').toLowerCase().indexOf(q) >= 0
    })
  }, [views, query])

  var pageCount = Math.max(1, Math.ceil(matched.length / MONITOR_PAGE_SIZE))
  var safePage = Math.min(Math.max(1, page), pageCount)
  var from = matched.length ? (safePage - 1) * MONITOR_PAGE_SIZE + 1 : 0
  var to = Math.min(safePage * MONITOR_PAGE_SIZE, matched.length)
  var pageRows = matched.slice((safePage - 1) * MONITOR_PAGE_SIZE, safePage * MONITOR_PAGE_SIZE)

  // 面板自己的确认条：这个宿主的渲染层里 window.confirm 不弹（调用直接返回、界面毫无反应），
  // 「删除站点 / 删除 Key / 恢复倍率」这些动作以前点了像没发生。改成问句 + 两个按钮。
  var askPair = React.useState(null)
  var ask = askPair[0]
  var setAsk = askPair[1]
  function askConfirm(text, run) {
    if (!text) return true
    setAsk({ text: String(text), run: run })
    return false
  }
  // 12 秒没人理会就自动收起确认条（不会执行任何动作），避免它一直挡着页面。
  React.useEffect(function () {
    if (!ask) return undefined
    var timer = setTimeout(function () { setAsk(null) }, 12000)
    return function () { clearTimeout(timer) }
  }, [ask])

  var ctx = {
    busy: busy, modal: modal, drag: drag, groupOpen: groupOpen, limit: limit, fx: rateCny(),
    run: run, notify: notify, toggleGroups: toggleGroups,
    openModal: openModal, closeModal: closeModal,
    startDrag: startDrag, endDrag: endDrag, hoverDrag: hoverDrag, dropOn: dropOn,
    autoScroll: monitorAutoScroll, zone: zone, setZone: setZone, dropOnZone: dropOnZone,
    reload: reload, offers: offers, moveProvider: moveProvider,
    // 危险动作的确认：返回 true 表示「不用问，直接干」；false 表示已经把确认条亮出来，
    // 动作先挂在 ask.run 里等用户点「确认」。（window.confirm 在这个宿主里不弹，见 monitorConfirm 注释）
    askConfirm: askConfirm,
  }

  var syncNumber = function (key, placeholder, title) {
    return h('input', {
      key: key, type: 'number', placeholder: placeholder, title: title, value: syncForm[key],
      onChange: function (e) {
        var next = Object.assign({}, syncForm)
        next[key] = e.target.value
        setSyncForm(next)
      },
    })
  }

  var syncPanel = h('div', { className: 'sync-panel' },
    syncNumber('interval', '同步间隔（分钟）', '同步间隔（分钟），0 = 关闭'),
    syncNumber('warn', '告警阈值（$）', '余额告警阈值（美元），0 = 不告警'),
    syncNumber('price', '默认充值汇率', '默认充值汇率（所有站口径一致时只填一次）：充 1 元到账 1 美元填 1；充 ¥100 到账 $120 填 0.83。留空 = 按市场汇率'),
    h('button', { type: 'button', className: 'primary tiny', disabled: busy === 'settings', onClick: saveSettings }, '保存'))

  var documentModal = modal ? monitorViewOf(views, modal.id) : null

  var sitesHead = providers.length ? h('div', { className: 'sites-head' },
    h('div', { className: 'sites-title-block' },
      h('h3', null, '站点余额与分组'),
      h('span', { className: 'hint' }, '分组倍率来自站点公布的可用渠道')),
    h('div', { className: 'sites-bar' },
      h('input', {
        id: 'site-search', type: 'search', placeholder: '搜索站点名或地址', value: query,
        onChange: function (e) { setQuery(e.target.value); setPage(1) },
      }),
      h('span', { className: 'site-pager' },
        h('span', { className: 'hint range' }, '显示 ' + from + '-' + to + '，共 ' + matched.length + ' 个'),
        h('button', { type: 'button', className: 'ghost tiny', disabled: safePage <= 1, onClick: function () { setPage(safePage - 1) } }, '上一页'),
        h('span', { className: 'hint' }, safePage + ' / ' + pageCount),
        h('button', { type: 'button', className: 'ghost tiny', disabled: safePage >= pageCount, onClick: function () { setPage(safePage + 1) } }, '下一页')),
      h('span', { className: 'grow' }),
      syncPanel,
      h('div', { className: 'sites-actions' },
        h('button', {
          type: 'button', disabled: busy === 'collect',
          title: '让 daemon 现采一轮余额与站点账单（要几秒到几十秒）',
          onClick: collectNow,
        }, Icon('refresh', { size: 14 }), '立即同步'),
        h('button', { type: 'button', className: 'primary', onClick: function () { setShowAdd(true) } },
          Icon('plus', { size: 14 }), '新增站点')))) : null

  var siteCards = h('div', { className: 'site-cards' }, pageRows.length
    ? pageRows.map(function (v) { return monitorSiteCard(v, ctx) })
    : h('div', { className: 'empty small' }, h('p', null, '没有匹配的站点。')))

  var addSiteBtn = h('button', { type: 'button', className: 'primary', onClick: function () { setShowAdd(true) } },
    Icon('plus', { size: 14 }), '新增站点')

  // 跨页落点：分页时别的页卡片不在 DOM 里，靠上下两条虚线区接住（网页版 .drop-zone 同款）
  function dropZone(dir, text) {
    var blocked = dir === 'prev' ? safePage <= 1 : safePage >= pageCount
    return h('div', {
      className: 'drop-zone' + (zone === dir ? ' active' : ''),
      'data-drop': dir,
      hidden: blocked,
      onDragOver: function (event) {
        if (!drag.id) return
        event.preventDefault()
        event.stopPropagation()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        if (zone !== dir) setZone(dir)
        monitorAutoScroll(event)
      },
      onDragLeave: function () { if (zone === dir) setZone('') },
      onDrop: function (event) {
        if (!drag.id) return
        event.preventDefault()
        event.stopPropagation()
        dropOnZone(dir)
      },
    }, text)
  }

  var sitesSection = providers.length
    ? h('div', { className: 'sites-section' },
        h('div', { className: 'monitor-sites' },
          sitesHead,
          dropZone('prev', '放到上一页'),
          siteCards,
          dropZone('next', '放到下一页')))
    : h('div', { className: 'sites-section' }, h('div', { className: 'empty' },
        h('h3', null, '第一次用：三步把站点接进来'),
        h('ol', {
          style: { textAlign: 'left', display: 'inline-block', margin: '10px 0 0', paddingLeft: '20px', lineHeight: 1.9 },
        },
        h('li', null, '点下面的「新增站点」，填站点地址（形如 https://api.example.com）和名字。'),
        h('li', null, '进卡片里的「密钥」加一把 Key —— 拉模型、比价、探测都靠它。'),
        h('li', null, '点「完整同步」读模型、落价、识别分组；再点「账号登录」一次，余额和账单之后会自动续。')),
        h('p', { className: 'hint', style: { margin: '10px 0 12px' } },
          '这个插件自带运行时，不需要另外安装 ManageAPI；数据落在 ' + '~/.manage-api。'),
        addSiteBtn))

  var noticeBar = notice ? h('div', { className: 'notice' + (notice.tone === 'warn' ? ' danger' : '') },
    h('span', { className: 'name' }, notice.tone === 'warn' ? '操作失败' : '操作完成'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, notice.text)) : null

  var offlineBar = env && env.ok === false ? h('div', { className: 'notice danger' },
    h('span', { className: 'name' }, '读不到 daemon 状态'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, '宿主路由没有返回快照，先确认 ManageAPI daemon 起起来了。')) : null

  // 首次加载 / 拉失败：整页只给 loading 或重试入口（和网页版一致），站点卡等数据就绪后再出
  if (!monitorData) {
    if (loading) {
      return h('section', { className: 'view wide' },
        h('div', { className: 'empty' },
          h('h3', null, '正在读取监控数据…'),
          h('p', null, '第一次打开会现采一轮，稍等一下。')))
    }
    return h('section', { className: 'view wide' },
      h('div', { className: 'empty' },
        h('h3', null, '监控数据读取失败'),
        h('p', null, loadError || '宿主没有返回监控数据，先确认 ManageAPI daemon 起起来了。'),
        h('button', { type: 'button', className: 'primary', onClick: retryMonitor }, '重试')))
  }

  // 已经有数据、但后台重拉失败：只在顶部提示，不清空页面
  var staleBar = loadError ? h('div', { className: 'notice danger' },
    h('span', { className: 'name' }, '监控数据没有刷新'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, loadError),
    h('button', { type: 'button', className: 'ghost tiny', onClick: retryMonitor }, '重试')) : null

  return h('section', { className: 'view wide' },
    offlineBar,
    staleBar,
    noticeBar,
    kpi,
    // 余额概览 / 实时流量两卡已按用户要求移到概览页（2026-11-02），本页不再渲染
    sitesSection,
    showAdd ? h(MonitorAddProvider, {
      onDone: function () {
        setShowAdd(false)
        setNotice({ tone: 'ok', text: '站点已添加' })
        reload()
      },
      onCancel: function () { setShowAdd(false) },
    }) : null,
    // 两栏等高：倍率变动（窄，流水）+ 上游公告（宽，有站点胶囊）；照网页版的 monitor-cols--feed
    h('div', { className: 'monitor-cols monitor-cols--feed' },
      h(MonitorChangesCard, { changes: Array.isArray(monitorData.changes) ? monitorData.changes : [] }),
      h(MonitorAnnouncementsCard, {
        announcements: Array.isArray(monitorData.announcements) ? monitorData.announcements : [],
        busy: busy,
        onReadAll: function () {
          ctx.run('announce-read', '公告已全部标为已读', function () {
            return writeOp('POST', '/api/monitor/announcements/read', {})
          })
        },
      })),
    h(MonitorRunsCard, { runs: Array.isArray(monitorData.runs) ? monitorData.runs : [] }),
    // 告警压到最下面：它是「要处理的事」，看完上面的事实再动手
    h(MonitorAlertsCard, {
      monitorAlerts: Array.isArray(monitorData.alerts) ? monitorData.alerts : null,
      alerts: alerts,
      unread: unreadAlerts,
      busy: busy,
      onRead: readAlerts,
    }),
    ask
      ? h('div', { className: 'ma-ask-layer' },
          h('div', { className: 'ma-ask-bar', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': '确认操作' },
            h('p', { className: 'ma-ask-text' }, ask.text),
            h('div', { className: 'ma-ask-actions' },
              h('button', {
                type: 'button', className: 'primary',
                onClick: function () {
                  var run = ask.run
                  setAsk(null)
                  if (typeof run === 'function') run()
                },
              }, '确认'),
              h('button', { type: 'button', className: 'ghost', onClick: function () { setAsk(null) } }, '取消'))))
      : null,
    // 站点弹窗：卡片只留摘要，密钥/倍率/编辑/令牌/登录都在这里（照网页版 #prov-modal）
    documentModal ? h(MonitorSiteModal, { view: documentModal, ctx: ctx, pane: modal.pane, credentialId: modal.credentialId, state: state }) : null)
}

/** 按站点 id 从 views 里取出那张卡的数据（弹窗用，找不到返回 null）。 */
function monitorViewOf(views, id) {
  if (!Array.isArray(views) || !id) return null
  for (var i = 0; i < views.length; i += 1) {
    if (views[i] && views[i].provider && views[i].provider.id === id) return views[i]
  }
  return null
}
