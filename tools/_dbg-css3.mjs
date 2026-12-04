import { readFile } from 'node:fs/promises'
const s = await readFile('lib/client.js', 'utf8')
const re = /[^{}\n]*(search|toolbar-right|toolbar)[^{}\n]*\{[^}]*\}/g
let m
while ((m = re.exec(s)) !== null) console.log(m[0].slice(0, 240).replace(/\s+/g, ' '))