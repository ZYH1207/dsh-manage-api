/**
 * 模拟「用户只装了插件」：把发布包该带的东西拷到一个空目录，从那里
 *   1) 解析运行时（必须命中 embedded），
 *   2) 真起一个 daemon（独立数据目录 + 独立端口），
 *   3) 打 /api/health，确认首跑会自己建出 db.json。
 *
 * 这一步是「下载即用」的唯一硬证据：它不依赖本机的 ManageAPI 仓库、不依赖
 * node_modules，也不依赖当前这份仓库的 node_modules。
 *
 *   node tools/_smoke_standalone.mjs [端口]
 */

import { cp, mkdtemp, rm, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.argv[2] || 4399)
/** package.json 的 files 里声明了什么，就拷什么 —— 这里手写一份，是为了在
 *  files 被改坏时这个脚本能立刻发现（拷不到就解析不到运行时）。 */
const SHIP = ['lib', 'runtime', 'locale', 'package.json', 'README.md', 'icon.svg', 'cordis.patch.yml']

function log(...args) {
  console.log('[standalone]', ...args)
}

const work = await mkdtemp(join(tmpdir(), 'dsh-standalone-'))
const dataHome = join(work, 'data')
let child = null

async function stopChild() {
  if (!child) return
  try { child.kill('SIGTERM') } catch { /* 已经退了 */ }
  child = null
  await new Promise((r) => setTimeout(r, 300))
}

try {
  for (const name of SHIP) {
    const from = join(ROOT, name)
    if (!existsSync(from)) throw new Error(`发布包声明的 ${name} 不存在`)
    await cp(from, join(work, name), { recursive: true })
  }
  log(`已把发布内容拷到空目录：${work}`)

  // 1) 运行时解析：必须命中 embedded，版本要能从 runtime.json 读出来
  const runtimeMod = await import(pathToFileURL(join(work, 'lib', 'runtime.js')).href)
  const resolved = runtimeMod.resolveRuntimeDir('')
  const manifest = runtimeMod.runtimeManifest(resolved.dir)
  if (!resolved.dir) throw new Error('解析不到运行时：' + resolved.tried.join(' | '))
  if (resolved.source !== 'embedded') throw new Error(`运行时来源应为 embedded，实际是 ${resolved.source}（${resolved.dir}）`)
  if (!manifest || !manifest.version) throw new Error('runtime/runtime.json 读不到版本')
  log(`运行时解析 ✓  ${resolved.dir}（${resolved.source}，manage-api@${manifest.version}）`)

  // 1b) 内嵌形态 deliberately 不带 web/：面板靠这个标记藏掉指向 4319 的入口
  if (runtimeMod.hasWeb(resolved.dir) !== false) {
    throw new Error('内嵌运行时应没有 web/（hasWeb 应为 false），否则面板会以为网页端可用')
  }
  log('网页端入口 ✓  hasWeb=false（内嵌不带 web/，面板据此隐藏「文档 / 网页版」）')

  // 2) 起 daemon：独立数据目录 + 独立端口，模拟全新机器
  const entry = join(resolved.dir, 'daemon', 'index.js')
  child = spawn(process.execPath, [entry, '--port', String(PORT)], {
    cwd: resolved.dir,
    env: { ...process.env, MANAGE_API_HOME: dataHome },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  child.stdout.on('data', (d) => { out += String(d) })
  child.stderr.on('data', (d) => { out += String(d) })
  let exitInfo = null
  child.on('exit', (code) => { exitInfo = code })

  // 3) 等 health 就绪（冷启动要建库、加载 core，给 20s）
  const deadline = Date.now() + 20_000
  let health = null
  while (Date.now() < deadline) {
    if (exitInfo !== null) throw new Error(`daemon 提前退出（code ${exitInfo}）：${out.trim().slice(-400) || '无输出'}`)
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/health`)
      if (res.ok) { health = await res.json(); break }
    } catch { /* 还没起来 */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  if (!health) throw new Error(`20s 内 /api/health 没有就绪：${out.trim().slice(-400) || '无输出'}`)
  log(`daemon 就绪 ✓  health=${JSON.stringify(health).slice(0, 120)}…`)

  // 首跑必须自己建出数据目录与 db.json（用户不需要手写任何文件）
  const dbPath = join(dataHome, 'db.json')
  if (!existsSync(dbPath)) throw new Error(`daemon 起来了但没建 ${dbPath}`)
  const dbInfo = await stat(dbPath)
  log(`首跑建库 ✓  ${dbPath}（${dbInfo.size} 字节）`)

  const webDir = join(resolved.dir, 'web')
  log(webDir && existsSync(webDir) ? '（附带 web/，网页端也可用）' : '（未带 web/：网页端 404，面板不受影响）')

  // 再确认一次：daemon 的 /api/state 也能回（面板第一个请求就打它）
  const stateRes = await fetch(`http://127.0.0.1:${PORT}/api/state?light=1&panel=1`)
  if (!stateRes.ok) throw new Error(`/api/state 返回 ${stateRes.status}`)
  const state = await stateRes.json()
  log(`/api/state ✓  providers=${(state.providers || []).length} 个（全新库应为 0）`)

  console.log('\n✓ 只装插件也能跑：运行时解析 → daemon 启动 → 首跑建库 → 面板首屏数据 全部通过')
} finally {
  await stopChild()
  // 只删自己建的临时目录（mkdtemp 产物，不含用户数据）
  const entries = await readdir(work).catch(() => [])
  if (entries.length || existsSync(work)) await rm(work, { recursive: true, force: true })
}