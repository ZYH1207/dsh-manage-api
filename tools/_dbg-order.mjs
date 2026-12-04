import { readFileSync } from 'node:fs'
const s = readFileSync('lib/runtime.js', 'utf8')
const a = s.indexOf("join(here, '..', 'runtime')")
const b = s.indexOf("resolve('manage-api/package.json')")
const m = s.indexOf('export function runtimeManifest')
console.log({ embedded: a, dep: b, manifest: m })
console.log(s.slice(a - 120, a + 60))