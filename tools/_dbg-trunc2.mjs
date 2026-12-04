import { readFile } from 'node:fs/promises'
const s = await readFile('lib/client.js', 'utf8')
for (const p of ['--gn-max,150px', '!important', '宿主主题里那条同名规则']) {
  const i = s.indexOf(p)
  console.log(p, '->', i, i >= 0 ? JSON.stringify(s.slice(Math.max(0, i - 120), i + 80)) : '')
}