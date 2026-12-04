import { readFileSync } from 'node:fs'
const source = readFileSync('lib/client.js', 'utf8')
let bundle = null
const fakeWindow = { __ModuleLoader__: { load: (entry) => (bundle = entry) } }
const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props: Object.assign({}, props, { children }) }),
  isValidElement: (n) => Boolean(n) && typeof n === 'object' && 'type' in n && 'props' in n,
  useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  useEffect: () => {}, useMemo: (fn) => fn(), useCallback: (fn) => fn, useRef: (v) => ({ current: v }), Fragment: 'Fragment',
}
const fakeDocument = { baseURI: 'http://x/', getElementById: () => null, createElement: () => ({ id: '', textContent: '', appendChild() {}, remove() {} }), head: { appendChild() {} }, documentElement: {} }
new Function('window', 'document', 'fetch', 'console', source)(fakeWindow, fakeDocument, async () => ({ ok: true, status: 200, text: async () => '{}' }), { log() {}, warn() {}, error() {} })
const mod = bundle.factory((n) => (n === 'react' ? fakeReact : {}))
console.log(Object.keys(mod.__internals || {}).join('\n'))