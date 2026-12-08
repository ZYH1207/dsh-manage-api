// ── 用量页：移植 web/app.js renderUsage()（2628-2749）─────────────────
// 三档区间（今天 / 近 7 天 / 近 30 天）走 0.6.0 的 state.usageRanges（口径 all：
// 网关 + 插件直连），老 daemon 没有这个字段时今天回落 usageToday、近 7/30 天
// 从 state.usage.byDay 现加。不依赖 GET /api/usage：宿主没有代理这条路由。

var USAGE_RANGES = [
  { key: 'today', label: '今天', title: '今天（含网关流量与插件直连），读 state.usageRanges.today' },
  { key: 'd7', label: '近 7 天', title: '近 7 天（含网关流量与插件直连），读 state.usageRanges.d7' },
  { key: 'd30', label: '近 30 天', title: '近 30 天（含网关流量与插件直连），读 state.usageRanges.d30' },
]

/** 本地日期键（YYYY-MM-DD），与 daemon 的 localDayKey 同口径。 */
function usageDayKey(date) {
  var d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date)
  if (!isFinite(d.getTime())) return ''
  var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n) }
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** 把 byDay 里最近 days 个日期键加起来：老 daemon 没有 usageRanges 时的兜底。 */
function usageSumDays(usage, days) {
  var byDay = (usage && usage.byDay) || {}
  var keys = Object.keys(byDay).sort().slice(-days)
  var row = { requests: 0, errors: 0, input: 0, output: 0, cached: 0, cacheCreation: 0 }
  keys.forEach(function (day) {
    var value = byDay[day] || {}
    row.requests += value.requests || 0
    row.errors += value.errors || 0
    row.input += value.input || 0
    row.output += value.output || 0
    row.cached += value.cached || 0
    row.cacheCreation += value.cacheCreation || 0
  })
  return row
}

/** 当前区间的一行汇总：新 daemon 读 usageRanges，老 daemon 用 byDay 现加。 */
function usageRangeRow(state, range) {
  var key = range === 'today' || range === 'd7' ? range : 'd30'
  var ranges = state.usageRanges || null
  if (ranges && ranges[key]) return ranges[key]
  if (key === 'today') {
    if (state.usageToday) return state.usageToday
    var byDay = (state.usage && state.usage.byDay) || {}
    return byDay[usageDayKey()] || null
  }
  return usageSumDays(state.usage, key === 'd7' ? 7 : 30)
}

/** token 计数 → B / M / K。与接入页 gatewayTokens 同一份实现（基座 fmtTokenCount）。 */
function usageFormatTokens(value) {
  return fmtTokenCount(value)
}

function usageTokenTotal(row) {
  if (!row) return 0
  return (Number(row.input) || 0) + (Number(row.output) || 0)
}

/** byKey / byModel / byProvider 都是 map → 按 token 总量降序的条目数组。 */
function usageSortedEntries(map) {
  var entries = []
  Object.keys(map || {}).forEach(function (key) {
    entries.push([key, map[key] || {}])
  })
  entries.sort(function (a, b) {
    return usageTokenTotal(b[1]) - usageTokenTotal(a[1])
  })
  return entries
}

function usageEmptyRow(cols) {
  return h(
    'tr',
    null,
    h('td', { colSpan: cols, style: { textAlign: 'center', color: 'var(--faint)', padding: '20px' } }, '无数据'),
  )
}

function usageTable(heads, rows, emptyCols) {
  return h(
    'div',
    { className: 'table-wrap' },
    h(
      'table',
      null,
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          heads.map(function (head, index) {
            return h('th', { key: 'h' + index, className: head.num ? 'num' : undefined, title: head.title }, head.label)
          }),
        ),
      ),
      h('tbody', null, rows.length ? rows : usageEmptyRow(emptyCols || heads.length)),
    ),
  )
}

function UsageBars(props) {
  var entries = props.entries || []
  var maxTokens = props.maxTokens
  var showLabels = props.showLabels
  return h(
    'div',
    { className: 'card', style: { padding: '14px 16px 10px' } },
    h(
      'div',
      { className: 'bars' },
      entries.map(function (entry, index) {
        var day = entry[0]
        var row = entry[1]
        var total = usageTokenTotal(row)
        var height = total ? Math.max(Math.round((total / maxTokens) * 100), 3) : 1
        var label = showLabels || index % 5 === 0 || index === entries.length - 1 ? String(day).slice(5) : ''
        return h(
          'div',
          {
            key: day,
            className: 'bar-item' + (total ? '' : ' zero'),
            title: day + ' · ' + total + ' token · ' + (row.requests || 0) + ' 次请求',
          },
          h('div', { className: 'bar', style: { height: height + '%' } }),
          h('span', { className: 'bar-label' }, label),
        )
      }),
    ),
    h('div', { className: 'hint', style: { marginTop: '8px' } }, '柱高按 token 总量，悬停看当天明细。'),
  )
}

function UsageView(props) {
  var api = props.api || {}
  var state = pickState({ state: api.state }) || {}
  var usage = state.usage || {}
  var totals = usage.totals || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var gatewayKeys = state.gateway && Array.isArray(state.gateway.keys) ? state.gateway.keys : []

  var rangePair = React.useState('d30')
  var range = rangePair[0]
  var setRange = rangePair[1]
  var rangeRow = usageRangeRow(state, range) || {}

  var dayEntries = React.useMemo(
    function () {
      return Object.keys(usage.byDay || {})
        .sort(function (a, b) {
          return String(a).localeCompare(String(b))
        })
        .map(function (day) {
          return [day, usage.byDay[day] || {}]
        })
    },
    [usage],
  )

  var maxTokens = React.useMemo(
    function () {
      var max = 1
      dayEntries.forEach(function (entry) {
        var total = usageTokenTotal(entry[1])
        if (total > max) max = total
      })
      return max
    },
    [dayEntries],
  )

  var providerNames = React.useMemo(
    function () {
      var map = {}
      providers.forEach(function (provider) {
        map[provider.id] = provider.name || provider.id
      })
      return map
    },
    [providers],
  )

  var keyNames = React.useMemo(
    function () {
      var map = {}
      gatewayKeys.forEach(function (key) {
        map[key.id] = key.name || key.id
      })
      return map
    },
    [gatewayKeys],
  )

  var keyRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byKey).map(function (entry) {
        var keyId = entry[0]
        var row = entry[1]
        var name = keyNames[keyId] || (keyId === '-' ? '（未认证）' : keyId)
        return h(
          'tr',
          { key: 'k' + keyId },
          h('td', null, name),
          h('td', { className: 'num' }, row.requests || 0),
          h('td', { className: 'num' }, usageFormatTokens(row.input)),
          h('td', { className: 'num' }, usageFormatTokens(row.output)),
          h('td', { className: 'num' }, row.avgTtftMs ? row.avgTtftMs + 'ms' : '—'),
        )
      })
    },
    [usage, keyNames],
  )

  var modelRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byModel)
        .slice(0, 15)
        .map(function (entry) {
          var model = entry[0]
          var row = entry[1]
          return h(
            'tr',
            { key: 'm' + model },
            h('td', { className: 'mono' }, model),
            h('td', { className: 'num' }, row.requests || 0),
            h('td', { className: 'num' }, usageFormatTokens(row.input)),
            h('td', { className: 'num' }, usageFormatTokens(row.output)),
            h('td', { className: 'num' }, row.avgTtftMs ? row.avgTtftMs + 'ms' : '—'),
          )
        })
    },
    [usage],
  )

  var providerRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byProvider).map(function (entry) {
        var providerId = entry[0]
        var row = entry[1]
        var name = providerNames[providerId] || (providerId === '-' ? '（未成功）' : providerId)
        return h(
          'tr',
          { key: 'p' + providerId },
          h('td', null, name),
          h('td', { className: 'num' }, row.requests || 0),
          h('td', { className: 'num' }, usageFormatTokens(row.input)),
          h('td', { className: 'num' }, usageFormatTokens(row.output)),
          h('td', { className: 'num' }, row.avgLatencyMs ? row.avgLatencyMs + 'ms' : '—'),
        )
      })
    },
    [usage, providerNames],
  )

  if (!totals.requests) {
    return h(
      'section',
      { className: 'view' },
      h(
        'div',
        { className: 'empty' },
        h('h3', null, '暂无用量数据'),
        h('p', null, '在客户端里把 Base URL 指向网关、填上 Key 之后，这里会开始记录。'),
        h(
          'button',
          {
            className: 'primary',
            type: 'button',
            onClick: function () {
              if (props.onGoTab) props.onGoTab('gateway')
            },
          },
          '去配置网关',
        ),
      ),
    )
  }

  var segLabel = range === 'today' ? '今天' : range === 'd7' ? '近 7 天' : '近 30 天'
  var seg = h(
    'div',
    { className: 'seg' },
    USAGE_RANGES.map(function (item) {
      return h(
        'button',
        {
          key: item.key,
          type: 'button',
          className: item.key === range ? 'active' : '',
          title: item.title,
          onClick: function () {
            setRange(item.key)
          },
        },
        item.label,
      )
    }),
  )

  return h(
    'section',
    { className: 'view' },
    seg,
    h(
      'p',
      { className: 'hint', style: { marginTop: '10px' } },
      segLabel + ' · ' + (rangeRow.requests || 0) + ' 次请求 · ' + usageFormatTokens(usageTokenTotal(rangeRow)) + ' token',
    ),
    h(
      'div',
      { className: 'stats', style: { marginTop: '16px' } },
      h('div', { className: 'stat' }, h('div', { className: 'k' }, '请求数'), h('div', { className: 'v' }, rangeRow.requests || 0)),
      h(
        'div',
        { className: 'stat' },
        h('div', { className: 'k' }, '输入 token'),
        h('div', { className: 'v' }, usageFormatTokens(rangeRow.input)),
      ),
      h(
        'div',
        { className: 'stat' },
        h('div', { className: 'k' }, '输出 token'),
        h('div', { className: 'v' }, usageFormatTokens(rangeRow.output)),
      ),
      h('div', { className: 'stat' }, h('div', { className: 'k' }, '错误'), h('div', { className: 'v' }, rangeRow.errors || 0)),
    ),
    h('h3', { className: 'section-title' }, '按天 · 近 30 天'),
    h(UsageBars, { entries: dayEntries, maxTokens: maxTokens, showLabels: dayEntries.length <= 10 }),
    // 明细表是快照自带的 30 天切面：/api/state 只下发 byKey / byModel / byProvider 这一份
    // 30 天聚合，区间切换改不了它们；固定标 30 天，别让上面的「今天」被误读成表格也是今天。
    h('p', { className: 'hint', style: { marginTop: '18px' } }, '下面三张明细表固定为近 30 天口径。'),
    h('h3', { className: 'section-title' }, '按 Key · 近 30 天'),
    usageTable(
      [
        { label: 'Key' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均首字', num: true },
      ],
      keyRows,
      5,
    ),
    h('h3', { className: 'section-title' }, '按模型 · 近 30 天'),
    usageTable(
      [
        { label: '模型' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均首字', num: true },
      ],
      modelRows,
      5,
    ),
    h('h3', { className: 'section-title' }, '按站点 · 近 30 天'),
    usageTable(
      [
        { label: '站点' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均耗时', num: true },
      ],
      providerRows,
      5,
    ),
  )
}
