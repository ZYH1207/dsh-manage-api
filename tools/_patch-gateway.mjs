import fs from 'node:fs'

const p = 'src/parts/30-gateway.js'
let s = fs.readFileSync(p, 'utf8')
function rep(a, b) {
  if (!s.includes(a)) throw new Error('miss: ' + a.slice(0, 70))
  s = s.split(a).join(b)
}

rep(
  "for (var i = 0; i < routing.length; i++) if (routing[i] && routing[i].outcome === 'ok') okCount++",
  '// ok-cut 也算成功：流已经完整交付，只是客户端自己先关了连接（0.5 口径）\n' +
    '      for (var i = 0; i < routing.length; i++) {\n' +
    '        var oc = routing[i] && routing[i].outcome\n' +
    "        if (oc === 'ok' || oc === 'ok-cut') okCount++\n" +
    '      }',
)

rep('function gatewayOutcomeCell(row, ok) {', 'function gatewayOutcomeCell(row) {')

rep(
  "var badge = h(Badge, { tone: ok ? 'ok' : 'danger' }, ok ? '成功' : '失败')\n        if (ok) return badge",
  'var outcome = row.outcome\n' +
    "        var ok = outcome === 'ok'\n" +
    "        // 0.5 把断流拆开了：ok-cut = 流已交付、客户端先关（算成功）；client-aborted = 客户端取消\n" +
    "        if (ok) return h(Badge, { tone: 'ok' }, '成功')\n" +
    "        if (outcome === 'ok-cut') {\n" +
    "          return h(Badge, { tone: 'ok', title: '流已经完整交付，是客户端自己先关掉了连接' }, '已交付 · 客户端先关')\n" +
    '        }\n' +
    "        if (outcome === 'client-aborted') {\n" +
    "          return h(Badge, { tone: 'muted', title: '客户端中途取消，不算站点的问题' }, '取消')\n" +
    '        }\n' +
    "        var badge = h(Badge, { tone: 'danger' }, '失败')",
)

fs.writeFileSync(p, s)
console.log('gateway patched')
