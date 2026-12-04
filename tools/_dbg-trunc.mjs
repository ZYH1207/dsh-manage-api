import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
const root = process.cwd()
const monA = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
const shellA = await readFile(join(root, 'lib', 'client.js'), 'utf8')
const gwA = await readFile(join(root, 'src/parts/30-gateway.js'), 'utf8')
const checks = {
  shellRule: /\.ma-root \.group-name,\.ma-root \.group-chip \.chip-name,\.ma-root \.gtag\{/.test(shellA),
  gnMax: /--gn-max,150px!important/.test(shellA),
  chipName: /chip-name group-name/.test(monA),
  gwGroupName: /className: 'group-name'/.test(gwA),
}
console.log(checks)
const idx = shellA.indexOf('.ma-root .group-name')
console.log('idx', idx, JSON.stringify(shellA.slice(idx - 40, idx + 160)))
console.log('gw', JSON.stringify(gwA.slice(gwA.indexOf("className: 'vchip "), gwA.indexOf("className: 'vchip ") + 200)))