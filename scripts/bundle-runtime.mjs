/**
 * 把 ManageAPI 的运行时（core/ + daemon/）打进插件包。
 *
 * ## 为什么要内嵌
 *
 * 插件在用户机器上要跑一个 daemon（网关 + 数据）。不内嵌的话，用户必须自己
 * 装一份 ManageAPI 并保证路径能被找到（见 lib/runtime.js 的四条候选路径），
 * 否则面板只能出「未运行」空壳。ManageAPI 本身零依赖、纯 ESM，拷过来就能跑，
 * 所以最省事的落地方式是把它随插件发出去。
 *
 * ## 语义
 *
 *   node scripts/bundle-runtime.mjs [源目录]
 *
 * - 源目录：参数 > 环境变量 MANAGE_API_SOURCE > `../ManageAPI`（同仓开发默认）。
 * - 只拷 `core/` 与 `daemon/`：`web/` 是网页端，插件面板自己渲染，不必要；
 *   daemon 缺 web/ 时 `/` 会 404，API 不受影响。
 * - 顺带写 `runtime/runtime.json`（版本 + 来源 + 时间），供面板显示「运行时 x.y.z」
 *   和做版本闸。
 * - 源目录不合法但已有 `runtime/` 可用时，保留旧产物并退出 0：
 *   `npm pack` / `prepack` 在没有兄弟仓的机器上（比如 CI 只 checkout 插件）
 *   不应该因为拷不到源码就失败。
 */

import { readFile, writeFile, mkdir, rm, cp, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TARGET = join(ROOT, 'runtime')
const PARTS = ['core', 'daemon']
/** 不该进包的运行期产物。 */
const SKIP = new Set(['node_modules', '.git', '.test', '__tests__'])

function log(...args) {
  console.log('[bundle-runtime]', ...args)
}

/** 这个目录是不是一个完整运行时（判定口径与 lib/runtime.js 一致）。 */
function isRuntimeDir(dir) {
  try {
    return existsSync(join(dir, 'daemon', 'index.js')) && existsSync(join(dir, 'core', 'store.js'))
  } catch {
    return false
  }
}

/**
 * 递归拷目录，跳过 SKIP 里的东西和测试文件。
 * @param {string} from
 * @param {string} to
 */
async function copyDir(from, to) {
  await mkdir(to, { recursive: true })
  const entries = await readdir(from, { withFileTypes: true })
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue
    if (/\.test\.js$/.test(entry.name)) continue
    const src = join(from, entry.name)
    const dst = join(to, entry.name)
    if (entry.isDirectory()) await copyDir(src, dst)
    else if (entry.isFile()) await cp(src, dst)
  }
}

/** 源目录的版本号（读不到就写 'unknown'）。 */
async function versionOf(dir) {
  try {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    return typeof pkg.version === 'string' ? pkg.version : 'unknown'
  } catch {
    return 'unknown'
  }
}

const source = resolve(String(process.argv[2] || process.env.MANAGE_API_SOURCE || join(ROOT, '..', 'ManageAPI')))

if (!isRuntimeDir(source)) {
  if (isRuntimeDir(TARGET)) {
    log(`源目录不可用（${source}），保留已有的 runtime/`)
    process.exit(0)
  }
  console.error(`[bundle-runtime] 找不到可用的 ManageAPI 运行时：${source}`)
  console.error('  需要同时存在 daemon/index.js 与 core/store.js。')
  console.error('  用法：node scripts/bundle-runtime.mjs <ManageAPI 仓库根>')
  console.error('  或设环境变量 MANAGE_API_SOURCE=<仓库根>')
  process.exit(1)
}

await rm(TARGET, { recursive: true, force: true })
for (const part of PARTS) await copyDir(join(source, part), join(TARGET, part))

const version = await versionOf(source)
const manifest = {
  name: 'manage-api',
  version,
  bundledAt: new Date().toISOString(),
  source: relative(ROOT, source).replace(/\\/g, '/'),
}
await writeFile(join(TARGET, 'runtime.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')

// 拷完之后自检一次：真跑不起来的话，宁可在打包阶段就报错。
if (!isRuntimeDir(TARGET)) {
  console.error('[bundle-runtime] 拷完了但 runtime/ 仍不完整，检查源目录结构')
  process.exit(1)
}

let bytes = 0
let files = 0
async function weigh(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) await weigh(full)
    else if (entry.isFile()) {
      const info = await stat(full)
      bytes += info.size
      files += 1
    }
  }
}
await weigh(TARGET)

log(`已打包 ${manifest.name}@${version} → runtime/（${files} 个文件，${Math.round(bytes / 1024)} KB）`)