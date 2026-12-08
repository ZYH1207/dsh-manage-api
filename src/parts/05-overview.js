// ── 概览（1:1 移植网页版 renderOverview：headline → stats → 需要关注 → 站点速览）──
// 说明：网页版还有「运行状态 / 今日用量」两块只在当前插件里出现过，为了和网页版一致已移除；
// 守护进程状态改由顶栏状态 pill 承载，用量详见「用量」页。

// ── 面板忽略名单的公共工具（其余 part 合并进同一作用域后可直接用）──────────────
// daemon ≥0.3.1 才有 settings.panelIgnoredModels（面板自己的忽略名单，不参与路由）；
// 老 daemon 没有这个字段，退回 settings.ignoredModels，保持「点忽略就能藏起来」的旧行为，
// 免得用户升级插件没升级 daemon 时遇到一个点了没反应的按钮。
function panelIgnoreList(settings) {
  var s = settings || {}
  if (Array.isArray(s.panelIgnoredModels)) return s.panelIgnoredModels
  return Array.isArray(s.ignoredModels) ? s.ignoredModels : []
}

/** 写面板忽略名单的补丁体：新 daemon 写 panelIgnoredModels，老 daemon 只能写 ignoredModels。 */
function panelIgnorePayload(settings, list) {
  var s = settings || {}
  if (Array.isArray(s.panelIgnoredModels)) return { panelIgnoredModels: list }
  return { ignoredModels: list }
}

function overviewIssueScore(score, entry) {
  entry.count += 1
  if (score.status === 'unstable') entry.severe = true
  if (score.stale) entry.reasons['评分过期'] = 1
  if (typeof score.availability === 'number' && score.availability < 0.8) entry.reasons['可用率低'] = 1
  if (typeof score.fingerprintRate === 'number' && score.fingerprintRate < 1) entry.reasons['指纹不符'] = 1
  if (typeof score.truncationRate === 'number' && score.truncationRate < 1) entry.reasons['输出截断'] = 1
  if (typeof score.billingRate === 'number' && score.billingRate < 1) entry.reasons['用量虚报'] = 1
  return entry
}

function OverviewHeadline(props) {
  var line = props.headline
  if (!line) return null
  return h(
    'div',
    { className: 'headline' },
    h(
      'div',
      { className: 'line' },
      '同样用 ',
      line.modelKey,
      '，现在选「',
      h('strong', null, line.providerName),
      '」最划算：',
      h('strong', null, dispMoney(line.price) + '/百万 token'),
      '，比最贵的站省 ',
      h('strong', null, line.spreadPct),
      '%',
    ),
  )
}

/** 总金额：所有站点余额折成人民币求和（外币站按当前汇率），与站点页余额图同口径。 */
function overviewBalanceCny(providers, fx) {
  var total = 0
  var counted = 0
  for (var i = 0; i < providers.length; i++) {
    var p = providers[i] || {}
    if (typeof monitorNum !== 'function') break
    var q = monitorNum(p.quotaRemaining)
    if (q === null) continue
    var isUsd = String(p.currency || 'CNY').toUpperCase() === 'USD'
    total += isUsd ? q * fx : q
    counted += 1
  }
  return counted > 0 ? Math.round(total * 100) / 100 : null
}

/** 今天的用量行（与网页版 todayUsage 同口径）：优先 state.usageToday，老 daemon 用 byDay。 */
function overviewTodayUsage(state) {
  if (state && state.usageToday) return state.usageToday
  var byDay = state && state.usage && state.usage.byDay
  if (!byDay) return null
  var d = new Date()
  var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  return byDay[key] || null
}

/** 某个区间的用量汇总（与网页版 tokenUsageOf 同口径）：usageRanges 优先，老 daemon 用 byDay 现加。 */
function overviewUsageOf(state, range) {
  var key = ['today', 'd7', 'd30'].indexOf(range) >= 0 ? range : 'today'
  var precomputed = state && state.usageRanges ? state.usageRanges[key] : null
  if (precomputed) return precomputed
  if (key === 'today') return overviewTodayUsage(state)
  var byDay = state && state.usage && state.usage.byDay
  if (!byDay) return null
  var days = Object.keys(byDay).sort().slice(-(key === 'd7' ? 7 : 30))
  var row = { requests: 0, input: 0, output: 0, cached: 0, cacheCreation: 0 }
  days.forEach(function (day) {
    var value = byDay[day]
    if (!value) return
    row.requests += value.requests || 0
    row.input += value.input || 0
    row.output += value.output || 0
    row.cached += value.cached || 0
    row.cacheCreation += value.cacheCreation || 0
  })
  return row
}

/** Token 用量卡（对齐网页版 overviewCardItems 的第 4 张）：区间切换放在卡片里。 */
function OverviewTokenCard(props) {
  var rangePair = React.useState('today')
  var range = rangePair[0]
  var setRange = rangePair[1]
  var row = overviewUsageOf(props.state, range)
  var tokens = row ? (row.input || 0) + (row.output || 0) + (row.cached || 0) : 0
  var value = row && row.requests ? fmtTokenCount(tokens) : '—'
  var sub = row && row.requests
    ? '输入 ' + fmtTokenCount(row.input || 0) + ' / 输出 ' + fmtTokenCount(row.output || 0) + ' / 缓存 ' +
      fmtTokenCount((row.cached || 0) + (row.cacheCreation || 0))
    : range === 'today'
      ? '今天还没有请求'
      : range === 'd7' ? '近7天还没有请求' : '近30天还没有请求'
  var seg = h('span', { className: 'spend-range' }, [
    ['today', '今天'],
    ['d7', '近7天'],
    ['d30', '近30天'],
  ].map(function (pair) {
    return h('button', {
      key: 'token-' + pair[0], type: 'button', className: pair[0] === range ? 'is-on' : '',
      onClick: function () { setRange(pair[0]) },
    }, pair[1])
  }))
  return monitorKpiCard('ov-token', {
    k: 'Token 用量',
    v: [h('span', { key: 'amount' }, value), h('span', { key: 'range-row', className: 'spend-range-row' }, seg)],
    sub: sub,
    wrap: true,
    ic: 'box',
    tint: 'tint-accent',
    hint: '输入 / 输出 / 缓存都是净值，三者相加才是总 token；缓存写入也计入缓存。数据来自网关流量与插件直连用量。',
  })
}

/** 平均响应卡（对齐网页版第 5 张）：只报今天的均值。 */
function OverviewLatencyCard(props) {
  var today = overviewTodayUsage(props.state)
  var value = today ? fmtMs(today.avgLatencyMs) : '—'
  var sub = today && today.requests ? '今天 ' + today.requests + ' 次请求的均值' : '今天还没有请求'
  return monitorKpiCard('ov-latency', {
    k: '平均响应',
    v: value,
    sub: sub,
    ic: 'clock',
    tint: 'tint-muted',
    hint: '今天所有请求的平均总耗时（含首字与输出）。',
  })
}

/**
 * 真实花费卡（自站点页移入概览）：只认站点账单口径（siteSpend），
 * 时间段按钮只改本地状态、不重新拉数据。数据由 OverviewView 统一拉取后传入。
 */
function OverviewSpendCard(props) {
  var settings = props.settings || {}
  var data = props.data || null
  var rangePair = React.useState('today')
  var range = rangePair[0]
  var setRange = rangePair[1]
  // 「全部续期」：登录态失效的站依次续一次，再重拉一遍数据（state + monitor）。
  var renewPair = React.useState(false)
  var renewing = renewPair[0]
  var setRenewing = renewPair[1]
  var notePair = React.useState('')
  var renewNote = notePair[0]
  var setRenewNote = notePair[1]
  var providers = props.providers || []
  function renewAll() {
    if (renewing) return
    setRenewing(true)
    setRenewNote('')
    monitorRenewAllExpired(providers).then(function (res) {
      setRenewing(false)
      if (!res || res.ok + res.fail === 0) {
        setRenewNote('没有需要续期的站点')
        return
      }
      setRenewNote(res.fail > 0
        ? '续期 ' + res.ok + ' 个，' + res.fail + ' 个失败：' + res.error
        : '已续期 ' + res.ok + ' 个站点')
      if (res.ok > 0 && typeof props.onReload === 'function') props.onReload()
    })
  }
  if (data === null) {
    return monitorKpiCard('ov-spend', {
      k: [h('span', { key: 'k-em', className: 'k-em' }, '真实花费'), ' · 今天'],
      v: h('b', { key: 'amount', className: 'spend-actual spend-muted' }, '读取中…'),
      sub: '正在读站点账单',
      ic: 'receipt',
      tint: 'tint-warn',
      hint: '站点账单接口读到的真实扣费 | 按「默认充值汇率」换算成人民币 | 读不到账单时先去站点页重新账号登录',
    })
  }
  return monitorKpiCard('ov-spend', monitorSpendKpi(data, settings, range, setRange, {
    providers: providers,
    renewing: renewing,
    renewNote: renewNote,
    onRenewAll: renewAll,
  }))
}

function OverviewStats(props) {
  var s = props.summary || {}
  var providers = Array.isArray(props.providers) ? props.providers : []
  var settings = props.settings || {}
  var fx = typeof monitorFx === 'function' ? monitorFx(settings) : 7.2

  // 总金额的口径与网页端一致：用 /api/monitor 的 balanceSeries 末点 total（后端按
  // 近 7 天采集记录算好的），而不是前端把所有 provider.quotaRemaining 相加。
  //
  // 为什么不能用前端求和：有些站很久没采到余额（令牌失效等），quotaRemaining 是
  // 十几天前的旧值；把它加进"总金额"等于把未知当已知。本地实测过：前端求和 ¥175.34，
  // 后端口径 ¥172.24，差的 ¥3.10 全来自 5 个停在 10-22 的站。
  var monitor = props.spendData || {}
  var series = Array.isArray(monitor.balanceSeries) ? monitor.balanceSeries : []
  var lastPoint = null
  for (var si = series.length - 1; si >= 0; si -= 1) {
    if (series[si] && typeof series[si].total === 'number') {
      lastPoint = series[si]
      break
    }
  }
  // 卡片副行口径（对齐网页端 overviewCardItems）：
  // 「站点 17 / 在售 11」「16 条里 4 条没定价」「2 个模型 / 共 3 个」——
  // 只报一个总数，卡片的数字和下面的站点速览、比价表对不上时就像数据丢了。
  // 这些都是 daemon 0.4 在 summary 里算好的口径（providerTotal 才是全部站点数，
  // providerCount 只数「有在售付费供给」的站）；老 daemon 没有这些字段时退回原样。
  var sitesValue = s.providerTotal === undefined ? providers.length : s.providerTotal
  var sitesSub = s.providerCount === undefined ? '' : '在售 ' + s.providerCount

  var totalCny = lastPoint ? lastPoint.total : overviewBalanceCny(providers, fx)
  var withBalance = (monitor.kpi && Number(monitor.kpi.withBalance)) || (lastPoint ? Object.keys(lastPoint.perProvider || {}).length : 0)
  var providerCount = (monitor.kpi && Number(monitor.kpi.providerCount)) || providers.length
  var coverage = withBalance > 0 && providerCount > 0 ? withBalance + '/' + providerCount + ' 个站，' : ''

  // 主数字按显示币种，副标题给另一个币种的等值（对齐母仓 app.js:3278-3284）：
  // 以前主数字写死 ¥、副标题写死 $，切到美元后主副两行就自相矛盾。
  var usdShown = showUsd(settings)
  var balanceMain = totalCny === null ? '—' : dispMoney(totalCny, settings)
  // 副标题必须带「余额截至哪天」：这些余额是逐站采集的快照，站点 Key 一过期就停在旧值，
  // 只写覆盖数（9/16 个站）挡不住「这钱现在到底还在不在」的疑问。
  // 不加括号串：卡片高度固定，两行放不下「（9/16 个站，按汇率折算 · 余额截至 …）」
  var balanceAt = typeof monitorBalanceFetchedAt === 'function' ? monitorBalanceFetchedAt(monitor) : ''
  var balanceAtText = typeof monitorShortAt === 'function' ? monitorShortAt(balanceAt) : ''
  var coverageText = coverage.replace(/，$/, '').replace(' 个站', ' 站')
  // 副标只有一行的高度（真机上 .stat .sub 的 nowrap 压过 .sub--wrap），所以字要省着写：
  // 「余额截至 11-02 10:59」缩成「快照 11-02」——完整口径在 hint 里。
  var subParts = [coverageText, balanceAtText ? '快照 ' + String(balanceAtText).slice(0, 5) : ''].filter(function (part) {
    return !!part
  })
  var balanceSub = totalCny === null
    ? '还没有余额数据'
    : (usdShown ? '≈ ¥' + fmtAmount(totalCny) : '≈ $' + fmtAmount(totalCny / fx)) + ' · ' + subParts.join(' · ')
  // 顺序固定（用户 2026-11-02 指定）：站点 → 总金额 → 真实花费 → 模型供给 → 可横向比较
  return h(
    'div',
    { className: 'stats' },
    monitorKpiCard('ov-sites', {
      k: '站点',
      // 主数字用全部站点数（providerTotal），副行标「在售 N」——summary.providerCount
      // 是「有付费供给的站」（比价汇总口径），两个数并排放才解释得通。
      v: sitesValue,
      sub: sitesSub,
      ic: 'servers',
      tint: 'tint-muted',
      hint: '站点总数（含只有免费模型的站）',
    }),
    monitorKpiCard('ov-balance', {
      k: '总金额',
      v: balanceMain,
      sub: balanceSub,
      // 副标题现在带「9/16 个站 · 余额截至 11-02 06:02」，单行会被截断成「余额…」
      wrap: true,
      ic: 'wallet',
      tint: 'tint-accent',
      hint: '近 7 天采集到余额的站点合计（外币站按当前汇率折算）；没有采集记录的站不计入，副标题标了覆盖数和余额快照时间——采集失败时这个数字会停在旧值',
    }),
    h(OverviewSpendCard, { settings: settings, data: props.spendData, providers: providers, onReload: props.onReload }),
    h(OverviewTokenCard, { state: props.state }),
    h(OverviewLatencyCard, { state: props.state }),
  )
}

function OverviewIssues(props) {
  var issues = props.issues || []
  var openPair = React.useState(false)
  var open = openPair[0]
  var setOpen = openPair[1]
  var PREVIEW = 4
  var hidden = open ? 0 : Math.max(0, issues.length - PREVIEW)
  var list = open ? issues : issues.slice(0, PREVIEW)

  var head =
    issues.length === 0
      ? h('h3', { className: 'section-title' }, h('span', { className: 's-icon' }, Icon('alert', { size: 14 })), '需要关注')
      : h(
          'h3',
          { className: 'section-title' },
          h('span', { className: 's-icon' }, Icon('alert', { size: 14 })),
          '需要关注（' + issues.length + ' 项）',
        )

  var rows =
    issues.length === 0
      ? [
          h(
            'div',
            { key: 'calm', className: 'notice calm' },
            h('span', { className: 'name' }, '一切正常'),
            h('span', { className: 'grow' }),
            h('span', { className: 'desc' }, '所有探测过的供给都在正常范围'),
          ),
        ]
      : list.map(function (issue, i) {
          return h(
            'div',
            { key: 'iss' + i, className: 'notice' + (issue.severe ? ' danger' : '') },
            h('span', { className: 'name' }, issue.name),
            h('span', { className: 'desc' }, issue.count + ' ' + (issue.unit || '个模型')),
            h('span', { className: 'grow' }),
            h('span', { className: 'desc' }, issue.reasonText),
          )
        })

  if (hidden > 0 || (open && issues.length > PREVIEW)) {
    rows.push(
      h(
        'button',
        {
          key: 'more',
          type: 'button',
          className: 'notice-more',
          onClick: function () {
            setOpen(!open)
          },
        },
        hidden > 0 ? '还有 ' + hidden + ' 个站点，展开全部' : '收起',
      ),
    )
  }

  return h('div', null, head, h('div', { className: 'notice-list' }, rows))
}

// ── 概览榜单（2026-11-30，与网页版 overviewBoardsHtml 同口径，数据来自 state.leaderboards）──
var OVERVIEW_BOARD_PREVIEW = 5
var OVERVIEW_BOARD_REASONS = {
  probes: '探测样本不足',
  quality: '质量不够高',
  availability: '可用性不够高',
  share: '调用占比已很高',
  noQuota: '没有余额数据',
  unpriced: '用量模型没有可计价供给',
  noSpend: '本窗口没有消耗',
}

function OverviewBoards(props) {
  var data = props && props.data
  // 老 daemon 只给 boards（没有 window 概念）：当单一窗口渲染，重启后自动升级
  var windows = data && Array.isArray(data.windows) && data.windows.length > 0
    ? data.windows
    : data && Array.isArray(data.boards) && data.boards.length > 0
      ? [{ id: 'days30', label: '近 30 天', boards: data.boards }]
      : []
  var baseBoard = 'calls'
  var pickPair = React.useState(baseBoard)
  var current = pickPair[0]
  var setCurrent = pickPair[1]
  var winPair = React.useState((data && data.defaultWindow) || 'month')
  var currentWindow = winPair[0]
  var setWindow = winPair[1]
  var openPair = React.useState(false)
  var open = openPair[0]
  var setOpen = openPair[1]
  if (windows.length === 0) return null

  var win = windows[0]
  for (var w = 0; w < windows.length; w += 1) {
    if (windows[w].id === currentWindow) { win = windows[w]; break }
  }
  var boards = Array.isArray(win.boards) ? win.boards : []
  if (boards.length === 0) return null

  var board = boards[0]
  for (var i = 0; i < boards.length; i += 1) {
    if (boards[i].id === current) { board = boards[i]; break }
  }
  var rows = board.rows || []
  var settings = (props && props.settings) || {}

  function barWidth(row) {
    if (board.kind === 'count') {
      var max = 0
      rows.forEach(function (r) { if ((Number(r.requests) || 0) > max) max = Number(r.requests) || 0 })
      return max > 0 ? Math.max(3, (row.requests / max) * 100) : 3
    }
    if (board.kind === 'price') return Math.max(3, 100 - Math.min(100, Number(row.premiumPct) || 0))
    if (board.kind === 'days') {
      var maxDays = 1
      rows.forEach(function (r) { if ((Number(r.daysLeft) || 0) > maxDays) maxDays = Number(r.daysLeft) || 0 })
      return Math.max(3, ((Number(row.daysLeft) || 0) / maxDays) * 100)
    }
    return Math.max(3, Math.min(100, Number(row.score) || 0))
  }

  function subText(row) {
    var parts = []
    if (board.kind === 'count') {
      if (row.share !== null && row.share !== undefined) parts.push('占 ' + Math.round(row.share * 100) + '%')
      if (row.errorRate) parts.push('错误 ' + Math.round(row.errorRate * 100) + '%')
      if (row.avgTtftMs) parts.push('首字 ' + Math.round(row.avgTtftMs) + 'ms')
    } else if (board.kind === 'price') {
      if (row.priceCny !== null && row.priceCny !== undefined) parts.push('实付 ' + dispMoney(row.priceCny, settings))
      var premium = Number(row.premiumPct) || 0
      parts.push(premium <= 0.05 ? '同模型最省' : '比最省贵 ' + premium.toFixed(1) + '%')
      if (row.modelKey) parts.push(row.modelKey)
    } else if (board.id === 'stability') {
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      if (row.successRate !== null && row.successRate !== undefined) parts.push('成功率 ' + Math.round(row.successRate * 100) + '%')
      parts.push((row.requests || 0) + ' 次')
    } else if (board.id === 'runway') {
      parts.push('余额 ' + dispMoney(row.quotaCny, settings))
      parts.push('日均 ¥' + (Number(row.spendPerDay) || 0).toFixed(3))
      parts.push('已用 ' + dispMoney(row.spendCny, settings))
    } else if (board.id === 'quality') {
      if (row.probeQuality !== null && row.probeQuality !== undefined) parts.push('探针 ' + row.probeQuality)
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      if (row.errorRate) parts.push('错误 ' + Math.round(row.errorRate * 100) + '%')
    } else {
      if (row.quality !== null && row.quality !== undefined) parts.push('质量 ' + row.quality)
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      parts.push('占 ' + Math.round((row.share || 0) * 100) + '% 调用')
    }
    return parts.join(' · ')
  }

  function mainText(row) {
    if (board.kind === 'count') return fmtCompact(row.requests) + ' 次'
    if (board.kind === 'price') {
      var eff = row.effectiveCny === null || row.effectiveCny === undefined ? row.priceCny : row.effectiveCny
      if (eff === null || eff === undefined) return '—/M'
      // 小于 1 元时多留两位，避免 ¥0.0246 和 ¥0.0249 显示成同一个数
      return (Number(eff) < 1 ? priceSym(settings) + Number(eff).toFixed(4) : dispMoney(eff, settings)) + '/M'
    }
    if (board.kind === 'days') {
      var d = Number(row.daysLeft)
      if (!isFinite(d)) return '—'
      return d >= 365 ? (d / 365).toFixed(1) + ' 年' : Math.round(d) + ' 天'
    }
    return (row.score === null || row.score === undefined ? '—' : row.score) + ' 分'
  }

  var chips = boards.map(function (item) {
    return h(
      'button',
      {
        key: item.id,
        type: 'button',
        className: 'monitor-notice-tab',
        'aria-pressed': item.id === board.id ? 'true' : 'false',
        onClick: function () { setCurrent(item.id); setOpen(false) },
      },
      item.title,
      h('span', { className: 'seg-count' }, (item.rows || []).length),
    )
  })

  var shown = open ? rows : rows.slice(0, OVERVIEW_BOARD_PREVIEW)
  var list = shown.map(function (row) {
    var rankClass = 'board-rank' + (row.rank === 1 ? ' r1' : row.rank === 2 ? ' r2' : row.rank === 3 ? ' r3' : '')
    return h(
      'div',
      { className: 'board-row', key: row.providerId + '-' + row.rank },
      h('div', { className: rankClass }, row.rank),
      h('div', { className: 'board-name', title: row.providerName }, row.providerName),
      h('div', { className: 'board-bar' }, h('i', { style: { width: barWidth(row) + '%' } })),
      h(
        'div',
        { className: 'board-val' },
        h('div', { className: 'board-main' }, mainText(row)),
        h('div', { className: 'board-sub', title: subText(row) }, subText(row)),
      ),
    )
  })

  var foot = null
  var excluded = board.excluded || []
  if (excluded.length > 0) {
    var names = excluded.map(function (entry) {
      if (typeof entry === 'string') return entry
      var reasons = (entry.reasons || []).map(function (code) { return OVERVIEW_BOARD_REASONS[code] || code })
      return entry.providerName + (reasons.length ? '（' + reasons.join('、') + '）' : '')
    })
    foot = h('div', { className: 'board-foot' }, '未上榜：' + names.join('、'))
  }

  return h(
    'div',
    null,
    h(
      'h3',
      { className: 'section-title' },
      h('span', { className: 's-icon' }, Icon('chart', { size: 14 })),
      '站点排行榜',
    ),
    h(
      'div',
      { className: 'card' },
      h(
        'div',
        { className: 'board-head' },
        windows.length > 1
        ? h(
            'div',
            { className: 'seg' },
            windows.map(function (w) {
              return h(
                'button',
                {
                  key: w.id,
                  type: 'button',
                  className: w.id === win.id ? 'active' : '',
                  onClick: function () { setWindow(w.id); setOpen(false) },
                },
                w.label,
              )
            }),
          )
        : h('span', { className: 'hint' }, '近 ' + (win.days || 30) + ' 天'),
    ),
    h('div', { className: 'seg', style: { margin: '8px 0 9px', flexWrap: 'wrap' } }, chips),
    h('div', { className: 'board-note' }, board.note || ''),
    h('div', { className: 'board-rows' }, list),
    rows.length === 0 ? h('div', { className: 'hint', style: { padding: '8px 0' } }, '暂时没有满足条件的站点') : null,
    rows.length > OVERVIEW_BOARD_PREVIEW
      ? h(
          'button',
          { type: 'button', className: 'board-more', onClick: function () { setOpen(!open) } },
          open ? '收起' : '展开全部 ' + rows.length + ' 个',
        )
      : null,
    foot,
    ),
  )
}

function OverviewView(props) {
  var state = pickState(props)
  var providers = state.providers || []
  var offers = state.offers || []
  var scores = state.scores || {}
  var creds = state.credentials || []
  var ranking = state.siteRanking || []
  var routing = state.routing || []

  // 余额概览 / 真实花费的数据源：概览页自己拉一次 GET /api/monitor（与站点页同接口）。
  // 「刷新」后 state.settings 是新对象 → effect 依赖变化 → 自动重拉；
  // 顶栏「全站刷新」再叠一个 refreshSeq：settings 没变的站点（只改了别处）也能强制重拉。
  var daysPair = React.useState(7)
  var chartDays = daysPair[0]
  var setChartDays = daysPair[1]
  var chartSitePair = React.useState('ALL')
  var chartSite = chartSitePair[0]
  var setChartSite = chartSitePair[1]
  var monitorPair = React.useState(null)
  var monitorData = monitorPair[0]
  var setMonitorData = monitorPair[1]
  React.useEffect(
    function () {
      var alive = true
      fetchJson('monitor?days=' + chartDays).then(function (res) {
        if (!alive) return
        var body = res && res.body
        if (res && res.ok && body && body.data) setMonitorData(body.data)
        else setMonitorData({})
      })
      return function () { alive = false }
    },
    [chartDays, state.settings, props.refreshSeq],
  )

  // 探针判定有问题的供给——按站点聚合，避免同一个站刷屏
  var issueMap = {}
  Object.keys(scores).forEach(function (offerId) {
    var score = scores[offerId] || {}
    if (['degraded', 'unstable', 'stale'].indexOf(score.status) < 0) return
    var offer = null
    for (var i = 0; i < offers.length; i += 1) {
      if (offers[i].id === offerId) {
        offer = offers[i]
        break
      }
    }
    if (!offer) return
    var provider = null
    for (var j = 0; j < providers.length; j += 1) {
      if (providers[j].id === offer.providerId) {
        provider = providers[j]
        break
      }
    }
    if (!provider) return
    var entry = issueMap[provider.id] || { name: provider.name, count: 0, reasons: {}, severe: false }
    overviewIssueScore(score, entry)
    issueMap[provider.id] = entry
  })
  var issues = []
  Object.keys(issueMap).forEach(function (id) {
    var entry = issueMap[id]
    entry.reasonText = Object.keys(entry.reasons).join(' · ')
    issues.push(entry)
  })

  // 采集失败（Key 过期 / 超时 / 403）也必须进「需要关注」：
  // 余额和真实花费都靠这一轮采集，它一坏，概览上的钱数就停在旧值，用户只会觉得「数字不对」。
  var failedRuns = typeof monitorFailedRuns === 'function' ? monitorFailedRuns(monitorData) : []
  if (failedRuns.length > 0) {
    var reasonBuckets = {}
    failedRuns.forEach(function (run) {
      var reason = String(run.error || '采集失败').split('：')[0].slice(0, 28)
      reasonBuckets[reason] = (reasonBuckets[reason] || 0) + 1
    })
    issues.unshift({
      name: '余额/账单采集失败',
      count: failedRuns.length,
      unit: '个站',
      reasonText: Object.keys(reasonBuckets).map(function (reason) {
        return reason + ' ×' + reasonBuckets[reason]
      }).join(' · '),
      severe: true,
    })
  }

  // 加载中 ≠ 没有站点：首答之前只给骨架，避免「从添加一个中转站开始」误导用户。
  var loading = (props && props.loading) || (props && props.api && props.api.loading)
  if (loading && providers.length === 0) {
    return h('div', null, h(Skeleton, { cards: 2, rows: 4 }))
  }

  if (providers.length === 0) {
    return h(
      'div',
      null,
      h(Empty, {
        title: '从添加一个中转站开始',
        desc: '填上地址和一个 Key，同步模型列表，就能看到跨站比价。',
        action: h(
          'button',
          {
            type: 'button',
            className: 'primary',
            onClick: function () {
              if (props.onGoTab) props.onGoTab('monitor')
            },
          },
          Icon('plus', { size: 14 }),
          '新增站点',
        ),
      }),
    )
  }

  var rankingMap = {}
  ranking.forEach(function (row) {
    rankingMap[row.providerId] = row
  })

  var ordered = providers.slice().sort(function (a, b) {
    var ra = rankingMap[a.id] ? rankingMap[a.id].score : -1
    var rb = rankingMap[b.id] ? rankingMap[b.id].score : -1
    return (rb === null || rb === undefined ? -1 : rb) - (ra === null || ra === undefined ? -1 : ra)
  })

  var siteRows = ordered.map(function (provider) {
    var mine = offers.filter(function (offer) {
      return offer.providerId === provider.id
    })
    var healthy = mine.filter(function (offer) {
      return scores[offer.id] && scores[offer.id].routable
    }).length
    var hasQuota = typeof provider.quotaRemaining === 'number'
    var rank = rankingMap[provider.id]
    var issue = issueMap[provider.id]
    var dotClass = issue ? (issue.severe ? 'red' : 'yellow') : rank ? 'green' : 'gray'

    var scoreCell = rank
      ? h(
          'div',
          null,
          h(
            'div',
            { className: 'score-wrap' },
            h('b', null, rank.score),
            h(
              'div',
              { className: 'score-bar' },
              h('i', {
                className: rank.score >= 80 ? 'good' : rank.score >= 60 ? 'mid' : 'bad',
                style: { width: Math.min(rank.score, 100) + '%' },
              }),
            ),
          ),
          h(
            'div',
            { className: 'sub' },
            '可用 ' +
              Math.round((rank.uptime || 0) * 100) +
              '%' +
              (rank.avgQuality === null || rank.avgQuality === undefined ? '' : ' · 质量 ' + Number(rank.avgQuality).toFixed(2)) +
              (rank.avgTtft ? ' · ' + rank.avgTtft + 'ms' : '') +
              (rank.probes ? ' · ' + rank.probes + ' 次' : ''),
          ),
        )
      : h('span', { style: { color: 'var(--faint)' } }, '未探测')

    return {
      cells: [
        h('span', null, h('span', { className: 'dot ' + dotClass }), provider.name),
        { num: true, node: scoreCell },
        { num: true, node: mine.length },
        { num: true, node: healthy ? h(Badge, { tone: 'ok' }, healthy) : h(Badge, null, 0) },
        {
          num: true,
          // 余额是「站点原生币种」：先折人民币、再按显示币种出（与网页版 dispAmount 同口径）。
          // 以前是 sym + fmtMoney()，符号按站点币种拼、数字不折算，于是出现 $¥6.93 这种
          // 「既多一个符号、又和站点页的 ¥46.20 对不上」的单元格。
          node: hasQuota
            ? h('span', null, dispMoneyOf(provider.quotaRemaining, provider.currency))
            : h('span', { style: { color: 'var(--faint)' } }, '未录入'),
        },
        {
          num: true,
          node: creds.filter(function (cred) {
            return cred.providerId === provider.id
          }).length,
        },
      ],
    }
  })

  var summary = state.summary || {}

  return h(
    'div',
    null,
    h(OverviewStats, {
      summary: summary,
      providerCount: providers.length,
      offerCount: offers.length,
      providers: providers,
      settings: state.settings || {},
      spendData: monitorData,
      state: state,
      onReload: props.onReload,
    }),
    h('div', { className: 'monitor-cols monitor-cols--overview' },
      h(MonitorChartCard, {
        data: monitorData || {},
        days: chartDays,
        onDays: function (next) { setChartDays(next) },
        selected: chartSite,
        onSelect: function (next) { setChartSite(next) },
        settings: state.settings || {},
      }),
      h(MonitorFlowCard, { routing: routing })),
    h(OverviewBoards, { data: state.leaderboards, settings: state.settings || {} }),
    h(OverviewIssues, { issues: issues }),
    h(
      'h3',
      { className: 'section-title' },
      h('span', { className: 's-icon' }, Icon('table', { size: 14 })),
      '站点速览',
      h(
        'a',
        {
          className: 'link',
          onClick: function () {
            if (props.onGoTab) props.onGoTab('monitor')
          },
        },
        '全部站点 →',
      ),
    ),
    h(Table, {
      heads: ['站点', { label: '长期评分', num: true }, { label: '模型', num: true }, { label: '健康供给', num: true }, { label: '余额', num: true }, { label: 'Key', num: true }],
      rows: siteRows,
    }),
  )
}

// 兼容旧名字（scripts/check.mjs 里仍按 OverviewTab 冒烟）

function OverviewTab(props) {
  return OverviewView(props)
}
