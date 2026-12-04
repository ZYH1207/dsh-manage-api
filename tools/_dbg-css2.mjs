import { readFile } from 'node:fs/promises'
const s = await readFile('lib/client.js', 'utf8')
const re = /[^{}\n]*mode-inline[^{}\n]*\{[^}]*\}/g
let m
while ((m = re.exec(s)) !== null) console.log(m[0].slice(0, 300).replace(/\s+/g, ' '))
console.log('--- seg rules ---')
const re2 = /[^{}\n]*\.seg[^{}\n]*\{[^}]*\}/g
let c = 0
while ((m = re2.exec(s)) !== null && c < 12) { console.log(m[0].slice(0, 260).replace(/\s+/g, ' ')); c += 1 }