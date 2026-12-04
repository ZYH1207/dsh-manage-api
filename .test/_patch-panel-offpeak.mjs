import { readFileSync, writeFileSync } from 'node:fs'

const p = 'lib/client.js'
let s = readFileSync(p, 'utf8')
const old = `                var offText = (m.offIn == null && m.offOut == null)`
if (!s.includes(old)) throw new Error('anchor not found')
s = s.replace(
  old,
  `                var offText = !m.offPeak ? h('span', { className: 'hint' }, '—') : (m.offIn == null && m.offOut == null)`,
)
writeFileSync(p, s, 'utf8')
console.log('panel patched')