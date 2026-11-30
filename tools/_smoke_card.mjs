// 用真实快照渲染「站点卡」，核对 0.5 的四项细节：
//   1) 阈值瓦片只有一个币种符号；2) 续期瓦片没有整句说明（说明只在 title 里）；
//   3) 分组胶囊带倍率/混合/免费标签；4) 分组名带 .group-name 与内联截断兜底。
// 用法：node tools/_smoke_card.mjs [guiPort]
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { get } from 'node:http'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const port = process.argv[2] || process.env.DSH_GUI_PORT || '52022'

function fetchJson(path) {
  return new Promise((resolve, reject) => {
    const req = get({ host: '127.0.0.1', port: Number(port), path, timeout: 8000 }, (res) => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (c) => (text += c))
      res.on('end', () => {
        try {
          resolve(JSON.parse(text))
        } catch (err) {
          reject(new Error('不是 JSON：' + text.slice(0, 120)))
        }
      })
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', reject)
  })
}

const env = await fetchJson('/api/manage-api/state?full=1')
const state = env.state || env

const source = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
let bundle = null
const fakeWindow = { __ModuleLoader__: { load: (entry) => (bundle = entry) } }
const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props: Object.assign({}, props, { children }) }),
  isValidElement: (n) => Boolean(n) && typeof n === 'object' && 'type' in n && 'props' in n,
  useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useRef: (v) => ({ current: v }),
  Fragment: 'Fragment',
}
const fakeDocument = {
  baseURI: 'http://127.0.0.1:' + port + '/',
  getElementById: () => null,
  createElement: () => ({ id: '', textContent: '', appendChild() {}, remove() {} }),
  head: { appendChild() {} },
  documentElement: {},
}
new Function('window', 'document', 'fetch', 'console', source)(
  fakeWindow, fakeDocument, async () => ({ ok: true, status: 200, text: async () => '{}' }), { log() {}, warn() {}, error() {} },
)
const mod = bundle.factory((n) => (n === 'react' ? fakeReact : {}))
const internals = mod.__internals || {}
const buildViews = internals.monitorBuildViews
const siteCard = internals.monitorSiteCard
if (typeof buildViews !== 'function' || typeof siteCard !== 'function') {
  console.error('✗ 站点卡片段缺失（monitorBuildViews / monitorSiteCard 没导出到 __internals）')
  process.exit(1)
}

const noop = () => {}
const ctx = {
  offers: state.offers || [],
  busy: '',
  fx: 7.2,
  settings: state.settings || {},
  notify: noop,
  openModal: noop,
  closeModal: noop,
  run: noop,
  askConfirm: noop,
  toggleGroups: noop,
  moveProvider: noop,
  expandedGroups: {},
  groupOpen: {},
  modalPane: null,
  askOk: noop,
}

const flatten = (node, out = { text: [], chips: [], names: [], dots: [] }) => {
  const walk = (n) => {
    if (n === null || n === undefined || n === false || n === true) return
    if (typeof n === 'string' || typeof n === 'number') return void out.text.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    if (typeof n === 'object' && typeof n.type === 'function') return walk(n.type(n.props))
    if (typeof n === 'object' && n.props) {
      const cls = String(n.props.className || '')
      if (cls.includes('group-chip')) out.chips.push(n)
      if (cls.includes('group-name')) out.names.push(n)
      if (cls.includes('login-dot')) out.dots.push(cls)
      if (n.props.children !== undefined) walk(n.props.children)
    }
  }
  walk(node)
  return out
}

const views = buildViews(state)
console.log('站点数：' + views.length)
let bad = 0
for (const view of views.slice(0, 3)) {
  const tree = siteCard(view, ctx)
  const flat = flatten(tree)
  const text = flat.text.join(' ').replace(/\s+/g, ' ').trim()
  const threshold = /([¥$])\s*\1/.test(text)
  if (threshold) bad += 1
  const chipText = flat.chips.map((c) => {
    const t = flatten(c)
    return t.text.join('').replace(/\s+/g, ' ').trim()
  })
  const nameOk = flat.names.every((n) => /ellipsis/.test(String((n.props.style || {}).textOverflow || '')))
  const tagOk = chipText.some((t) => /×\d/.test(t) || /混合|免费|手填价|未落价/.test(t))
  console.log('\n— ' + (view.provider.name || view.provider.id) + '（名次 ' + view.rank + '）')
  console.log('  阈值双符号：' + (threshold ? '✗ 有' : '✓ 没有'))
  console.log('  续期说明可见长句：' + (/(会自动续期|没法自动续期|登录态)/.test(text) ? '✗ 有' : '✓ 没有'))
  console.log('  分组胶囊：' + (chipText.length ? chipText.join(' | ') : '（没有分组）') + ' → 倍率标签 ' + (tagOk ? '✓' : '✗'))
  console.log('  分组名截断：' + (flat.names.length === 0 ? '（没有分组名）' : nameOk ? '✓' : '✗'))
  const dotCls = flat.dots[0] || ''
  const dotOk = /login-dot (red|green|yellow)/.test(dotCls) && !/grey/.test(dotCls)
  if (!dotOk) bad += 1
  console.log('  状态灯：' + (dotCls || '（缺）') + ' → 三色档 ' + (dotOk ? '✓' : '✗'))
  console.log('  文本：' + text.slice(0, 420))
}

// 暂停站：灰灯且不起呼吸（用户 2026-11-30：暂停站状态灯变灰）
const pausedView = Object.assign({}, views[0], {
  provider: Object.assign({}, views[0].provider, { paused: true }),
})
const pausedFlat = flatten(siteCard(pausedView, ctx))
const pausedDot = pausedFlat.dots[0] || ''
const greyOk =
  /login-dot grey/.test(pausedDot) && /login-dot\.grey\{animation:none/.test(source)
if (!greyOk) bad += 1
console.log('\n— 暂停站（' + (pausedView.provider.name || pausedView.provider.id) + '）')
console.log('  状态灯：' + (pausedDot || '（缺）') + ' → 灰灯且不呼吸 ' + (greyOk ? '✓' : '✗'))

process.exit(bad > 0 ? 1 : 0)