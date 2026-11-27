/**
 * ManageAPI 运行时定位（host 半边）。
 *
 * ## 为什么需要「定位」而不是写死路径
 *
 * 插件有三种落地形态，路径各不相同：
 *
 *   1. **内嵌运行时**（默认，也是 npm 正式包里的形态）：打包时把仓库的
 *      `core/` + `daemon/` 拷进插件自己的 `runtime/`（scripts/bundle-runtime.mjs），
 *      用户只装插件就能跑，不需要另装 ManageAPI。
 *   2. **npm 依赖**：用户自己装了 `manage-api@^0.5.0`，由
 *      `createRequire(import.meta.url).resolve('manage-api/package.json')` 找到包根。
 *      内嵌优先于它：内嵌版本和面板是同一次发布出来的，版本口径最稳。
 *   3. **同仓开发**：`dsh-plugin/` 与仓库根同级，直接指向仓库根即可。
 *
 * 另外允许配置项 `runtimeDir` 覆盖全部（开发期最常用，也方便用户指向别的副本）。
 * 注意 `runtimeDir` 仍然排第一：显式配置永远压过默认推断。
 *
 * ## 判定条件
 *
 * 只认「同时存在 `daemon/index.js` 与 `core/store.js`」的目录：
 * 光有 daemon/ 可能是别的项目，光有 core/ 跑不起来。
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const requireFromHere = createRequire(import.meta.url)

/**
 * 这个目录是不是一个完整的 ManageAPI 运行时？
 * @param {unknown} dir
 * @returns {boolean}
 */
export function isRuntimeDir(dir) {
  if (!dir || typeof dir !== 'string') return false
  try {
    return existsSync(join(dir, 'daemon', 'index.js')) && existsSync(join(dir, 'core', 'store.js'))
  } catch {
    return false
  }
}

/**
 * 按优先级定位运行时目录。
 * @param {string|undefined} configured 配置项 runtimeDir
 * @returns {{ dir: string|null, source: string|null, tried: string[] }}
 */
export function resolveRuntimeDir(configured) {
  /** @type {Array<[string, string]>} */
  const candidates = []
  const tried = []

  if (configured) candidates.push([String(configured), 'config'])

  // 内嵌优先：它和面板同一次发布，版本口径最一致。
  candidates.push([join(here, '..', 'runtime'), 'embedded'])

  try {
    const pkgPath = requireFromHere.resolve('manage-api/package.json')
    candidates.push([dirname(pkgPath), 'dependency'])
  } catch {
    tried.push('dependency: manage-api 不可解析')
  }

  candidates.push([join(here, '..', '..'), 'repo'])

  for (const [dir, source] of candidates) {
    if (isRuntimeDir(dir)) return { dir, source, tried }
    tried.push(`${source}: ${dir}`)
  }
  return { dir: null, source: null, tried }
}

/**
 * 运行时里有没有网页端（`web/`）。
 *
 * 内嵌形态**故意**不打 `web/`：面板自己渲染页面，网页端（`http://127.0.0.1:4319/`）
 * 只在用户另装一份 ManageAPI 时才有。没有网页端时 daemon 的 `/` 与 `/#help` 都是 404，
 * 所以面板据此把那些链接藏起来，而不是让人点进 404。
 * @param {string|null} runtimeDir
 * @returns {boolean}
 */
export function hasWeb(runtimeDir) {
  if (!runtimeDir) return false
  try {
    return existsSync(join(runtimeDir, 'web', 'index.html'))
  } catch {
    return false
  }
}

/**
 * 运行时自带的清单（`runtime.json`），内嵌形态用来显示「运行时 x.y.z」。
 * 读不到（比如用户指向的是一份裸仓库）就返回 null，不当作错误。
 * @param {string|null} runtimeDir
 * @returns {{ name?: string, version?: string, bundledAt?: string, source?: string }|null}
 */
export function runtimeManifest(runtimeDir) {
  if (!runtimeDir) return null
  try {
    const text = readFileSync(join(runtimeDir, 'runtime.json'), 'utf8')
    const data = JSON.parse(text)
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

/**
 * 运行时目录里的 daemon 入口。
 * @param {string} runtimeDir
 */
export function daemonEntry(runtimeDir) {
  return join(runtimeDir, 'daemon', 'index.js')
}

export { here as pluginLibDir }
