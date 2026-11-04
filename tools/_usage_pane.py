import io

path = 'src/parts/10-monitor.js'
src = io.open(path, encoding='utf-8').read()

start = src.index('function MonitorUsagePane(props) {')
end_marker = '\n}\n\n/** 编辑 pane'
end = src.index(end_marker, start) + 2  # include closing "\n}"

new = '''// 用量核对回执只活在前端（daemon 不落盘），按 providerId 缓存在模块作用域：
// 关掉弹窗再打开还能看到上次结果，和网页版 usageCheckResults 一个思路。
var MONITOR_USAGE_CHECKS = {}

// 站点上报的 prompt_tokens 含缓存命中部分，直接和「按请求体数的全文」比会虚高
// （实测同一批请求缓存占 99% 时会显示 +100%，其实是站点按缓存价少收了）。
// 真正可比的是「上报 − 缓存」，短请求（<800 token）按比例放大的误差毫无意义，一律不判定。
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
  var name = view.provider.name || id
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

  var rawBlock = check && check.raw !== undefined
    ? h('details', { style: { marginTop: '8px' } },
        h('summary', { style: { cursor: 'pointer', fontSize: '11px', color: 'var(--faint)' } }, '站点原始返回'),
        h('pre', { className: 'raw-box' }, JSON.stringify(check.raw === null ? null : check.raw, null, 2)))
    : null

  return h('div', { className: 'prov-detail', 'data-pane': 'usage' },
    h('h4', null, '用量核对 · ' + name),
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
'''

src = src[:start] + new + src[end:]
io.open(path, 'w', encoding='utf-8', newline='\n').write(src)
print('patched', len(new))
