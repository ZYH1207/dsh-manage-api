#!/usr/bin/env node
/**
 * dsh-plugin 本地自检（不装进 profile 也能跑）。
 *
 * 覆盖四件事：
 *   1. 所有 lib/*.js 语法可解析（node --check）
 *   2. host 半边能 import，并在假 ctx 上完整走通 apply / dispose
 *   3. client 半边能在假 window.__ModuleLoader__ 环境里加载，导出 apply/inject/name，
 *      且在假 slots 上完成 settings.section 注册
 *   4. package.json 的 dsh / exports / files 自洽（文件真实存在）
 *
 * 用法：node scripts/check.mjs
 */

import { execFileSync } from 'node:child_process'
import { readFile, readdir, access } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const failures = []
const checks = []
// 客户端 bundle 在 [3/4] 里加载一次；后面的小节（格式口径等）要拿它的 __internals
let clientInternals = null

function ok(label, detail) {
  checks.push({ label, detail })
  console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ''}`)
}

function fail(label, error) {
  failures.push(`${label}: ${error}`)
  console.log(`  ✗ ${label} — ${error}`)
}

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

// ── 1) 语法检查 ─────────────────────────────────────────────────────
console.log('\n[1/4] 语法检查')
const libDir = join(root, 'lib')
const libFiles = (await readdir(libDir)).filter((f) => f.endsWith('.js'))
for (const file of libFiles) {
  try {
    execFileSync(process.execPath, ['--check', join(libDir, file)], { stdio: 'pipe' })
    ok(`node --check lib/${file}`)
  } catch (err) {
    fail(`node --check lib/${file}`, String(err.stderr || err.message).slice(0, 400))
  }
}

// ── 2) host 半边 ────────────────────────────────────────────────────
console.log('\n[2/4] host 半边加载')
try {
  const mod = await import(pathToFileURL(join(root, 'lib', 'index.js')).href)
  if (typeof mod.apply === 'function') ok('导出 apply(ctx, config)')
  else fail('导出 apply(ctx, config)', 'apply 不是函数')

  const registered = { effects: [], ons: [], services: new Map(), tools: [], guards: [], contexts: [], commands: [], routes: [], injects: [] }
  const fakeTools = {
    register(definition) {
      registered.tools.push(definition)
      return () => {}
    },
    guard(fn) {
      registered.guards.push(fn)
      return () => {}
    },
  }
  const fakeCommands = {
    register(definition) {
      registered.commands.push(definition)
      return () => {}
    },
  }
  const fakeSystemPrompt = {
    context(context) {
      registered.contexts.push(context)
      return () => {}
    },
  }
  const fakeWebServer = {
    register(route) {
      registered.routes.push(route)
      return () => {}
    },
  }
  const fakeCtx = {
    // 真 Cordis 的 ctx.inject(deps, cb) 在依赖就绪后执行 cb；
    // 这里同步执行，就能覆盖「webServer 就绪后才注册路由」的路径。
    inject(deps, cb) {
      registered.injects.push(deps.join(','))
      const d = cb(fakeCtx)
      if (typeof d === 'function') registered.effects.push({ label: 'inject:' + deps.join(','), dispose: d })
      return () => {}
    },
    effect(fn, label) {
      registered.effects.push({ label, dispose: fn() })
      return () => {}
    },
    on(event, handler) {
      registered.ons.push({ event, handler })
      return () => {}
    },
    get(name) {
      if (name === 'webServer') return fakeWebServer
      if (name === 'tools') return fakeTools
      if (name === 'systemPrompt') return fakeSystemPrompt
      if (name === 'commands') return fakeCommands
      return undefined
    },
    // 真 Cordis 里 set 只能写已 provide 的服务，直接 set 会抛
    // `cannot set property "x" without provide`；这里照实模拟，防止回归。
    set(name) {
      throw new Error(`cannot set property "${name}" without provide`)
    },
    provide(name, value) {
      if (registered.services.has(name)) throw new Error(`service "${name}" 重复 provide`)
      registered.services.set(name, value)
      return () => {}
    },
    logger() {
      return { info() {}, warn() {}, error() {} }
    },
  }
  const dispose = mod.apply(fakeCtx, { autoStart: false, proxyEnabled: false })
  ok('apply() 不抛异常', `${registered.effects.length} 个 effect，${registered.ons.length} 个事件监听`)
  if (registered.ons.some((o) => o.event === 'llm/stream')) ok('注册了 llm/stream tee')
  else fail('注册了 llm/stream tee', '没找到 llm/stream 监听')
  if (registered.services.has("manageApi")) ok("通过 ctx.provide 暴露 manageApi")
  else fail('暴露 ctx.set(manageApi)', '没有 set')

  const toolNames = registered.tools.map((t) => t.name)
  const expectedTools = ['manageapi_status', 'manageapi_models', 'manageapi_usage']
  if (expectedTools.every((n) => toolNames.includes(n))) ok('注册 3 个工具', toolNames.join(', '))
  else fail('注册 3 个工具', JSON.stringify(toolNames))
  if (registered.tools.every((t) => t.parameters && typeof t.parameters === 'object' && t.output && typeof t.output.render === 'function')) {
    ok('每个工具都有 parameters 与 output.render')
  } else fail('工具 schema 完整', '有工具缺 parameters/output.render')
  if (registered.guards.length === 1) ok('注册了预算 guard')
  else fail('注册了预算 guard', String(registered.guards.length))
  if (registered.commands.length === 1 && registered.commands[0].name === 'manage' && typeof registered.commands[0].handler === 'function') {
    ok('注册了 /manage 命令', registered.commands[0].description?.slice(0, 20) || '')
  } else fail('注册了 /manage 命令', JSON.stringify(registered.commands.map((c) => c.name)))
  if (registered.contexts.length === 1 && registered.contexts[0].name === 'manage-api') {
    ok('注册了 systemPrompt.context', `order=${registered.contexts[0].order}`)
  } else fail('注册了 systemPrompt.context', JSON.stringify(registered.contexts.map((c) => c.name)))

  for (const entry of registered.effects) {
    const fn = entry.dispose
    if (typeof fn === 'function') await fn()
    else if (fn && typeof fn.then === 'function') await fn
  }
  ok('所有 effect 的清理函数可调用')
  if (typeof dispose === 'function') {
    dispose()
    ok('apply 返回值可调用')
  }

  // ── [1b] 同源代理路由：proxyEnabled=true 时必须注册 /api/manage-api ──
  //
  // 回归防护：这里曾经是 ctx.get('webServer') 一次性探，服务未就绪就永久跳过注册，
  // 表现是「设置页面板一直报 401 / 非 JSON」。现在必须走 ctx.inject。
  {
    const routes = []
    const injects = []
    const fakeWebServer = {
      register(route) {
        routes.push(route)
        return () => {}
      },
    }
    const routeCtx = {
      inject(deps, cb) {
        injects.push(deps.join(','))
        const d = cb(routeCtx)
        if (typeof d === 'function') d()
        return () => {}
      },
      effect(fn) {
        const d = fn()
        if (typeof d === 'function') d()
        return () => {}
      },
      on() {
        return () => {}
      },
      get(n) {
        if (n === 'webServer') return fakeWebServer
        if (n === 'tools') return fakeTools
        if (n === 'systemPrompt') return fakeSystemPrompt
        if (n === 'commands') return fakeCommands
        return undefined
      },
      set(n) {
        throw new Error('cannot set property "' + n + '" without provide')
      },
      provide() {
        return () => {}
      },
      logger() {
        return { info() {}, warn() {}, error() {} }
      },
    }
    mod.apply(routeCtx, { autoStart: false, proxyEnabled: true, promptContext: false, ingestExternalUsage: false })
    if (injects.includes('webServer')) ok('通过 ctx.inject 等 webServer 就绪')
    else fail('通过 ctx.inject 等 webServer 就绪', JSON.stringify(injects))
    const route = routes.find((r) => r && r.path === '/api/manage-api')
    if (route && route.kind === 'prefix' && typeof route.handler === 'function') {
      ok('注册同源代理前缀 /api/manage-api')
    } else {
      fail('注册同源代理前缀 /api/manage-api', JSON.stringify(routes.map((r) => r && r.path)))
    }
  }
} catch (err) {
  fail('host 半边加载', String(err && err.stack ? err.stack : err).slice(0, 800))
}

// ── 2b) budget / ingest 纯逻辑 ──────────────────────────────────────
console.log('\n[2b] budget / ingest 纯逻辑')
try {
  const { createBudget } = await import(pathToFileURL(join(root, 'lib', 'budget.js')).href)
  const streamStats = new Map([['s1', { tokens: 400, calls: 2, lastAt: Date.now(), model: 'm' }]])
  const budget = createBudget({ config: { budget: { sessionTokens: 1000, dailyTokens: 5000 } }, streamStats, log: () => {} })
  if (budget.denyReason('s1') === undefined) ok('未超预算时不拒绝')
  else fail('未超预算时不拒绝', String(budget.denyReason('s1')))
  streamStats.set('s1', { tokens: 1200, calls: 3, lastAt: Date.now(), model: 'm' })
  if (typeof budget.denyReason('s1') === 'string') ok('会话超预算后拒绝', budget.denyReason('s1').slice(0, 24))
  else fail('会话超预算后拒绝', '仍是 undefined')
  const dailyBudget = createBudget({ config: { budget: { sessionTokens: 0, dailyTokens: 5000 } }, streamStats: new Map(), log: () => {} })
  dailyBudget.absorbUsage({ input: 4000, output: 2000 })
  if (typeof dailyBudget.denyReason() === 'string') ok('日预算超限后拒绝', dailyBudget.denyReason().slice(0, 24))
  else fail('日预算超限后拒绝', '仍是 undefined')
  const unlimited = createBudget({ config: { budget: { sessionTokens: 0, dailyTokens: 0 } }, streamStats, log: () => {} })
  if (unlimited.denyReason('s1') === undefined) ok('0 = 不设限')
  else fail('0 = 不设限', '仍拒绝')

  const { createIngest } = await import(pathToFileURL(join(root, 'lib', 'ingest.js')).href)
  const ingest = createIngest({ port: 1, enabled: true, getMode: () => 'down', log: () => {} })
  ingest.record({ provider: 'chatcode', model: 'm', usage: { inputTokens: 10, outputTokens: 5 } })
  ingest.record({ provider: 'manage-api', model: 'm', usage: { inputTokens: 10, outputTokens: 5 } })
  const snap = ingest.snapshot()
  if (snap && typeof snap === 'object') ok('ingest.snapshot() 可用', JSON.stringify(snap).slice(0, 120))
  else fail('ingest.snapshot() 可用', String(snap))
} catch (err) {
  fail('budget / ingest 纯逻辑', String(err && err.stack ? err.stack : err).slice(0, 800))
}

// ── 2c) 写白名单（面板的「加站点 / 加 Key」全走它，越权必须被拒）────────
console.log('\n[2c] 写白名单 / 响应瘦身')
try {
  const { resolveWrite, summarizeWrite } = await import(pathToFileURL(join(root, 'lib', 'write-proxy.js')).href)
  const allowed = [
    ['POST', '/api/providers'],
    ['PATCH', '/api/providers/p-ab12'],
    ['DELETE', '/api/providers/p-ab12'],
    ['POST', '/api/providers/p-ab12/sync'],
    ['POST', '/api/providers/p-ab12/detect-kind'],
    // 0.6.0：分组窗格的「实测成本口径」按钮
    ['POST', '/api/providers/p-ab12/probe-unit'],
    ['POST', '/api/credentials'],
    ['DELETE', '/api/credentials/c-1'],
    ['POST', '/api/probes/run'],
    ['POST', '/api/monitor/collect'],
    ['POST', '/api/monitor/alerts/read'],
    ['PATCH', '/api/offers/o-1'],
    ['PUT', '/api/decisions/deepseek-v4.1-flash/order'],
    ['POST', '/api/fx/refresh'],
    // 0.4 第四批：完整同步 / 整理分组 / 令牌续期 / 基准价维护 / 成本预览
    ['POST', '/api/providers/p-1/full-sync'],
    ['POST', '/api/groups/repair'],
    ['POST', '/api/providers/p-1/renew'],
    ['POST', '/api/providers/p-1/session-import'],
    ['POST', '/api/benchmarks/import'],
    ['POST', '/api/benchmarks/import-plaza'],
    ['POST', '/api/benchmarks/seed'],
    ['POST', '/api/benchmarks/rebuild'],
    ['PUT', '/api/benchmarks'],
    ['DELETE', '/api/benchmarks/deepseek-v4.1-flash'],
    ['POST', '/api/cost/preview'],
  ]
  const rejected = [
    ['POST', '/api/free/platforms'],
    ['POST', '/api/gateway/keys'],
    ['DELETE', '/api/gateway/keys/k-1'],
    ['POST', '/api/benchmarks/nope'],
    ['PUT', '/api/offers/o-1'],
    ['POST', '/api/monitor/prune'],
    ['POST', '/api/providers/../secrets'],
    ['GET', '/api/providers'],
    ['POST', '/api/providers?full=1'],
    ['POST', 'https://evil.example/api/providers'],
  ]
  const badAllowed = allowed.filter(([m, p]) => !resolveWrite(m, p))
  if (!badAllowed.length) ok('白名单放行面板必需的写操作')
  else fail('白名单放行面板必需的写操作', JSON.stringify(badAllowed))
  const badRejected = rejected.filter(([m, p]) => resolveWrite(m, p))
  if (!badRejected.length) ok('白名单拒绝越权/带 query/非 /api 路径')
  else fail('白名单拒绝越权路径', JSON.stringify(badRejected))

  const slim = summarizeWrite(
    {
      settings: { huge: 'x'.repeat(50) },
      providers: [{ id: 'p-1', name: '新站', kind: 'newapi', baseUrl: 'https://a.example' }],
      offers: new Array(19).fill({}),
      sync: { fetched: 11, added: 3, removed: [], pruned: 0 },
    },
    { name: '新站' },
  )
  if (slim.sync && slim.providers === 1 && slim.provider && slim.provider.id === 'p-1' && slim.settings === undefined) {
    ok('写响应只剩小字段（不带 state / settings）', JSON.stringify(slim).slice(0, 90))
  } else {
    fail('写响应只剩小字段', JSON.stringify(slim).slice(0, 200))
  }

  // daemon 的 usage-check 回执是 { raw, estimate, verify }，面板按 summary.usageCheck 读；
  // 宿主只回 summary，不在这里打包的话三个键全被瘦身丢掉，用量核对窗格永远是空的。
  const checkSlim = summarizeWrite(
    { raw: { site: { total_requests: 1 } }, estimate: { requests: 1 }, verify: { samples: [], site: null } },
    {},
  )
  const checkOk = Boolean(checkSlim.usageCheck && checkSlim.usageCheck.estimate && checkSlim.usageCheck.verify && checkSlim.usageCheck.raw)
  if (checkOk) ok('用量核对回执打包成 summary.usageCheck（raw / estimate / verify 不丢）')
  else fail('用量核对回执打包', JSON.stringify(checkSlim).slice(0, 200))
} catch (err) {
  fail('写白名单纯逻辑', String(err && err.stack ? err.stack : err).slice(0, 800))
}

console.log('\n[2d] state 脱敏（网关 Key / 站点 adminToken 不下发到渲染进程）')
try {
  const { sanitizeState } = await import(pathToFileURL(join(root, 'lib', 'routes.js')).href)
  const out = sanitizeState({
    gateway: { enabled: true, keys: [{ id: 'g1', name: 'dsh', key: 'sk-mapi-abcdef1234', enabled: true }] },
    providers: [{ id: 'p1', name: '秋', adminToken: { iv: 'x', tag: 'y', data: 'z' }, adminTokenTail: '1234' }],
  })
  const keyGone = out.gateway.keys[0].key === undefined && out.gateway.keys[0].name === 'dsh' && out.gateway.enabled === true
  const tokenGone = out.providers[0].adminToken === undefined && out.providers[0].adminTokenTail === '1234'
  if (keyGone && tokenGone) ok('state 脱敏：网关 Key 与 adminToken 被剔除，展示字段保留')
  else fail('state 脱敏', JSON.stringify(out))
} catch (err) {
  fail('state 脱敏', String(err && err.stack ? err.stack : err).slice(0, 800))
}

console.log('\n[2d2] 面板 payload 瘦身（routing[].candidates 不下发）')
try {
  const { trimPanelState } = await import(pathToFileURL(join(root, 'lib', 'routes.js')).href)
  const big = { rank: 1, offerId: 'o1', providerName: '秋', effective: 0.36, quality: 0.98 }
  const rows = [
    { id: 'g1', model: 'm', outcome: 'ok', attempts: 1, usage: { prompt: 10 }, candidates: [big, big, big] },
    { id: 'g2', model: 'm', outcome: 'failed', attempts: 2, usage: { prompt: 5 }, candidates: [big] },
    { id: 'g3', model: 'm', outcome: 'ok', attempts: 1, usage: { prompt: 7 }, candidates: [] },
  ]
  const trimmed = trimPanelState({ routing: rows, scores: { o1: { routable: true } }, providers: [{ id: 'p1' }] })
  const noCandidates = trimmed.state.routing.every((row) => row.candidates === undefined)
  // 路由表格要的是这些字段，一个都不能丢
  const keptFields = trimmed.state.routing.every((row) => row.id && row.outcome !== undefined && row.attempts !== undefined && row.usage)
  const othersKept = trimmed.state.scores.o1.routable === true && trimmed.state.providers[0].id === 'p1'
  if (trimmed.stripped === 3 && noCandidates && keptFields && othersKept) {
    ok('路由事件摘掉 candidates（空数组也摘），id/outcome/attempts/usage 与其兄弟字段保留')
  } else {
    fail('面板 payload 瘦身', JSON.stringify({ stripped: trimmed.stripped, routing: trimmed.state.routing }).slice(0, 400))
  }
  // 老 daemon 的 routing 行没有 candidates 时不该报错，也不该凭空造字段
  const plain = trimPanelState({ routing: [{ id: 'g1', outcome: 'ok' }] })
  if (plain.stripped === 0 && plain.state.routing[0].id === 'g1') ok('没有 candidates 的事件原样返回')
  else fail('面板 payload 瘦身（无 candidates）', JSON.stringify(plain).slice(0, 300))
  // state 结构异常（没 routing / 不是对象）时直通，不能抛
  const pass = trimPanelState(null)
  const pass2 = trimPanelState({ providers: [] })
  if (pass.stripped === 0 && pass.state === null && pass2.stripped === 0) ok('异常 state 直通（不抛异常）')
  else fail('面板 payload 瘦身（异常 state）', JSON.stringify({ pass, pass2 }).slice(0, 300))
} catch (err) {
  fail('面板 payload 瘦身', String(err && err.stack ? err.stack : err).slice(0, 800))
}

console.log('\n[2e] 自动 DSH：新建独占 provider 分组 + 追加幂等 + 设默认模型（假 configEditor）')
try {
  const { createDshModel, DSH_PROVIDER } = await import(pathToFileURL(join(root, 'lib', 'dsh-models.js')).href)
  // 用户手写的网关路由（llm-pi-ai 的 manage-api）：插件不应该动它。
  const gatewayRoute = { baseURL: 'http://127.0.0.1:4319/v1', api: 'openai-completions', models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek' }] }
  const config = { providers: { 'manage-api': gatewayRoute } }
  const rows = () => [{ entry: { id: 'include:llm-pi-ai' }, inherited: { providers: config.providers }, override: {} }]
  const saved = []
  const ctx = {
    get(name) {
      if (name === 'configEditor') {
        return {
          configuration: () => rows(),
          edit: async (_entry, fn) => {
            const next = fn({ providers: {} }, { providers: config.providers })
            // 真实 YAML 层是「providers 按 key 深合并」：覆盖块里只出现自己那一个 provider，
            // 兄弟 provider（chatcode / 用户手写的 manage-api 等）不受影响。假编辑器照此模拟。
            config.providers = { ...config.providers, ...next.providers }
          },
        }
      }
      if (name === 'agentDefaultModel') {
        return {
          currentSelection: () => saved[saved.length - 1] || { provider: 'chatcode', model: 'x' },
          saveSelection: async (next) => saved.push(next),
        }
      }
      return false
    },
  }
  const dsh = createDshModel({ ctx, baseUrl: () => 'http://127.0.0.1:4319/v1' })
  const before = dsh.snapshot()
  const r1 = await dsh.configure('glm-5.3-flash')
  const r2 = await dsh.configure('glm-5.3-flash')
  const own = config.providers[DSH_PROVIDER] || {}
  const ids = Array.isArray(own.models) ? own.models.map((m) => m.id) : []
  const okAppend = r1.ok && r1.added === true && r1.created === true && ids.includes('glm-5.3-flash')
  const okIdem = r2.ok && r2.added === false && r2.created === false && ids.filter((x) => x === 'glm-5.3-flash').length === 1
  const okSel = saved.length === 2 && saved[1].provider === DSH_PROVIDER && saved[1].model === 'glm-5.3-flash'
  const okBad = (await dsh.configure('bad model!')).ok === false
  const okSnap = before.ok && before.entryId === 'include:llm-pi-ai' && before.exists === false && before.models.length === 0
  // 回归：只写 models 会把 provider 块的 api/baseURL 顶掉，llm-pi-ai 随后报
  // `model "x" needs an api; the installed catalog does not describe it`。新建分组必须带完整路由字段。
  const okRoute =
    own.api === 'openai-completions' &&
    own.baseURL === 'http://127.0.0.1:4319/v1' &&
    own.apiKeyEnv === 'MANAGE_API_API_KEY' &&
    own.displayName === 'DSH ManageAPI'
  const okIsolated = config.providers['manage-api'].models.length === 1 && config.providers['manage-api'].models[0].id === 'deepseek-v4.1-flash'
  if (okAppend && okIdem && okSel && okBad && okSnap && okRoute && okIsolated) {
    ok('自动 DSH：新建 dsh-manage-api 分组 + 追加幂等 + 设默认模型 + 不动手写路由')
  } else {
    fail('自动 DSH 写入链路', JSON.stringify({ okAppend, okIdem, okSel, okBad, okSnap, okRoute, okIsolated, ids, own, saved }))
  }

  // 已有的 provider 块只缺字段时用兜底值补齐（api / baseURL / apiKeyEnv / displayName）
  const bare = { providers: { [DSH_PROVIDER]: {} } }
  const bareRows = [{ entry: { id: 'include:llm-pi-ai' }, inherited: { providers: bare.providers }, override: {} }]
  const bareCtx = {
    get(name) {
      if (name === 'configEditor') {
        return {
          configuration: () => bareRows,
          edit: async (_entry, fn) => {
            bare.providers = { ...bare.providers, ...fn({ providers: {} }, { providers: bare.providers }).providers }
          },
        }
      }
      if (name === 'agentDefaultModel') return { currentSelection: () => null, saveSelection: async () => {} }
      return false
    },
  }
  const bareDsh = createDshModel({ ctx: bareCtx, baseUrl: () => 'http://127.0.0.1:4319/v1' })
  await bareDsh.configure('glm-5.3')
  const filled = bare.providers[DSH_PROVIDER]
  const okFill =
    filled.api === 'openai-completions' &&
    filled.baseURL === 'http://127.0.0.1:4319/v1' &&
    filled.apiKeyEnv === 'MANAGE_API_API_KEY' &&
    filled.displayName === 'DSH ManageAPI'
  if (okFill) ok('自动 DSH：已有分组缺字段时补兜底路由字段', 'api/baseURL/apiKeyEnv/displayName')
  else fail('自动 DSH 兜底路由字段', JSON.stringify(filled))
} catch (err) {
  fail('自动 DSH 写入链路', String(err && err.stack ? err.stack : err).slice(0, 800))
}

console.log('\n[2e2] 自动 DSH：多选开关（开/关互不影响 + 默认模型回落 + 拒绝关掉最后一个默认模型）')
try {
  const { createDshModel, DSH_PROVIDER } = await import(pathToFileURL(join(root, 'lib', 'dsh-models.js')).href)
  const config = { providers: {} }
  const rows = () => [{ entry: { id: 'include:llm-pi-ai' }, inherited: { providers: config.providers }, override: {} }]
  const saved = []
  const ctx = {
    get(name) {
      if (name === 'configEditor') {
        return {
          configuration: () => rows(),
          edit: async (_entry, fn) => {
            const next = fn({ providers: {} }, { providers: config.providers })
            config.providers = { ...config.providers, ...next.providers }
          },
        }
      }
      if (name === 'agentDefaultModel') {
        return {
          currentSelection: () => saved[saved.length - 1] || null,
          saveSelection: async (next) => saved.push(next),
        }
      }
      return false
    },
  }
  const dsh = createDshModel({ ctx, baseUrl: () => 'http://127.0.0.1:4319/v1' })
  const a = await dsh.configure('model-a', { enabled: true })
  const b = await dsh.configure('model-b', { enabled: true })
  const ids2 = () => (((config.providers[DSH_PROVIDER] || {}).models) || []).map((m) => m.id)
  const okBoth = a.ok && b.ok && ids2().length === 2 && ids2().includes('model-a') && ids2().includes('model-b')
  const okDefaultB = Boolean(saved[saved.length - 1] && saved[saved.length - 1].model === 'model-b')
  const offA = await dsh.configure('model-a', { enabled: false })
  const okOffA = offA.ok && offA.removed === true && !ids2().includes('model-a') && ids2().includes('model-b')
  const okDefaultStays = Boolean(saved[saved.length - 1] && saved[saved.length - 1].model === 'model-b')
  const offB = await dsh.configure('model-b', { enabled: false })
  const okRefuseLast = offB.ok === false && ids2().includes('model-b')
  const offGhost = await dsh.configure('model-zzz', { enabled: false })
  const okIdempotentOff = offGhost.ok === true && offGhost.removed === false
  if (okBoth && okDefaultB && okOffA && okDefaultStays && okRefuseLast && okIdempotentOff) {
    ok('自动 DSH 多选开关：开两个 + 关一个 + 默认不动 + 拒绝关最后一个 + 关不存在的幂等')
  } else {
    fail('自动 DSH 多选开关', JSON.stringify({ okBoth, okDefaultB, okOffA, okDefaultStays, okRefuseLast, okIdempotentOff, ids: ids2(), saved, offB }))
  }
} catch (err) {
  fail('自动 DSH 多选开关', String(err && err.stack ? err.stack : err).slice(0, 800))
}

console.log('\n[2f] 本地来源防护（DSH 里的写请求不带 Origin，不能一刀切拒）')
try {
  const { checkLocalOrigin, wantsJson } = await import(pathToFileURL(join(root, 'lib', 'http.js')).href)
  const reqOf = (headers, method = 'POST', address = '127.0.0.1') => ({ socket: { remoteAddress: address }, method, headers })
  const cases = [
    ['无 Origin/Referer 的写请求放行（交给 JSON 强制）', checkLocalOrigin(reqOf({})).ok === true],
    ['非回环地址一律拒', checkLocalOrigin(reqOf({}, 'POST', '10.0.0.5')).ok === false],
    ['sec-fetch-site=cross-site 拒', checkLocalOrigin(reqOf({ 'sec-fetch-site': 'cross-site' })).ok === false],
    ['sec-fetch-site=same-site 拒', checkLocalOrigin(reqOf({ 'sec-fetch-site': 'same-site' })).ok === false],
    ['非回环 Origin 拒', checkLocalOrigin(reqOf({ origin: 'https://evil.example' })).ok === false],
    ['回环 Origin 放行', checkLocalOrigin(reqOf({ origin: 'http://127.0.0.1:64725' })).ok === true],
    ['写操作必须 JSON', wantsJson(reqOf({ 'content-type': 'text/plain' })) === false && wantsJson(reqOf({ 'content-type': 'application/json' })) === true],
  ]
  for (const [label, pass] of cases) {
    if (pass) ok(label)
    else fail(label)
  }
} catch (err) {
  fail('本地来源防护', String(err && err.stack ? err.stack : err).slice(0, 800))
}

// ── 3) client 半边 ──────────────────────────────────────────────────
console.log('\n[3/4] client 半边加载（假 __ModuleLoader__ 环境）')
try {
  const source = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  let bundle = null
  const fakeWindow = {
    __ModuleLoader__: {
      load(entry) {
        bundle = entry
      },
    },
  }
  const fakeReact = {
    // 返回轻量节点树，便于断言「渲染出了什么文本」（换行/空态）
    createElement: (type, props, ...children) => ({ type, props: Object.assign({}, props, { children }) }),
    isValidElement: (node) => Boolean(node) && typeof node === 'object' && 'type' in node && 'props' in node,
    useState: (v) => [v, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: (v) => ({ current: v }),
    Fragment: 'Fragment',
  }
  const fakeRequire = (specifier) => {
    if (specifier === 'react') return fakeReact
    throw new Error(`client 只应 require('react')，实际要求：${specifier}`)
  }
  // 客户端是传统脚本（非 ESM）：用 Function 模拟宿主执行方式
  // document 要给到足够真实的壳：注入 <style> 需要 createElement / head.appendChild / getElementById
  const fakeDoc = {
    baseURI: 'http://127.0.0.1:57096/',
    head: { appendChild() {} },
    documentElement: { appendChild() {} },
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', remove() {} }),
    body: null,
  }
  const run = new Function('window', 'document', 'fetch', 'console', source)
  run(fakeWindow, fakeDoc, async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true, config: { mainPanel: true } }),
    text: async () => JSON.stringify({ ok: true, config: { mainPanel: true } }),
  }), console)

  if (!bundle) fail('client bundle 调用 __ModuleLoader__.load', '没有调用')
  else {
    ok('client bundle 调用 __ModuleLoader__.load', `id=${bundle.id}`)
    if (bundle.id !== 'dsh-manage-api') fail('bundle id', `期望 dsh-manage-api，实际 ${bundle.id}`)
    const clientModule = bundle.factory(fakeRequire)
    if (typeof clientModule.apply === 'function') ok('导出 apply(ctx)')
    else fail('导出 apply(ctx)', 'apply 不是函数')
    if (Array.isArray(clientModule.inject) && clientModule.inject.includes('slots')) ok('inject 含 slots')
    else fail('inject 含 slots', JSON.stringify(clientModule.inject))

    const slotCalls = []
    const fakeSlots = {
      inject(ownerKey, cb) {
        slotCalls.push(ownerKey)
        cb()
      },
      register(definition, component) {
        slotCalls.push({ definition, component })
        return () => {}
      },
    }
    const fakeClientCtx = { get: (name) => (name === 'slots' ? fakeSlots : undefined) }
    const dispose = clientModule.apply(fakeClientCtx)
    const section = slotCalls.find((c) => c && c.definition && c.definition.name === 'settings.section')
    if (section) ok('注册 settings.section', `id=${section.definition.id}, order=${section.definition.order}`)
    else fail('注册 settings.section', JSON.stringify(slotCalls.map((c) => (c && c.definition ? c.definition.name : c))))
    const chip = slotCalls.find((c) => c && c.definition && c.definition.name === 'conversation.chat.assistant-actions')
    if (chip) ok('注册 conversation.chat.assistant-actions', `id=${chip.definition.id}, order=${chip.definition.order}`)
    else fail('注册 conversation.chat.assistant-actions', JSON.stringify(slotCalls.map((c) => (c && c.definition ? c.definition.name : c))))
    const mainReg = slotCalls.find((c) => c && c.definition && c.definition.name === 'main')
    if (mainReg && mainReg.definition.key === 'manage-api') ok('注册 main 主面板', `key=${mainReg.definition.key}`)
    else fail('注册 main 主面板', JSON.stringify(slotCalls.map((c) => (c && c.definition ? c.definition.name : c))))
    const panellist = slotCalls.find((c) => c && c.definition && c.definition.name === 'sidebar.panellist')
    if (panellist && panellist.definition.id === 'manage-api') ok('注册 sidebar.panellist 图标', `id=${panellist.definition.id}, order=${panellist.definition.order}`)
    else fail('注册 sidebar.panellist 图标', JSON.stringify(slotCalls.map((c) => (c && c.definition ? c.definition.name : c))))
    if (typeof dispose === 'function') { dispose(); ok('client dispose 可调用') }

    // ── 渲染冒烟：直接用假数据调用每个子页组件，确认不抛错 ──────────
    const internals = clientModule.__internals || {}
    clientInternals = internals
    const fixtureState = {
      ok: true,
      source: 'daemon',
      state: {
        providers: [{ id: 'p1', name: '秋' }, { id: 'p2', name: '北辰' }],
        offers: [
          { id: 'o1', providerId: 'p1', upstreamName: '秋-官转', modelKey: 'deepseek-v4.1-flash', group: 'default', inPrice: 0.2, outPrice: 0.2, currency: 'CNY', priceUnit: 'per_mtok', ratio: 1, pricingMode: 'manual' },
          { id: 'o2', providerId: 'p2', upstreamName: '北辰-官转', modelKey: 'deepseek-v4.1-flash', group: 'default', inPrice: 0.9, outPrice: 0.9, currency: 'CNY', priceUnit: 'per_mtok', ratio: 1, pricingMode: 'manual' },
        ],
        ranked: [{ modelKey: 'deepseek-v4.1-flash', spreadPct: 63, providerCount: 2, rows: [
          { offerId: 'o1', providerId: 'p1', group: 'default', isCheapest: true, blendedCnyPerMtok: 0.36, ttftMs: 900, avgLatencyMs: 2200, cacheHitRate: 0.7 },
          { offerId: 'o2', providerId: 'p2', group: 'default', blendedCnyPerMtok: 0.97, ttftMs: 1200, avgLatencyMs: 2600, cacheHitRate: 0.5 }] },
          { modelKey: 'glm-5.3-flash', spreadPct: 12, providerCount: 1, rows: [] }],
        summary: { offerCount: 17, pricedCount: 17, modelCount: 7, comparableCount: 2, providerCount: 10, avgSpreadPct: 63, maxSpreadPct: 63 },
        headline: { modelKey: 'deepseek-v4.1-flash', providerName: '秋', price: 0.36, spreadPct: 63, text: '同样用 deepseek-v4.1-flash，现在选「秋」最划算' },
        siteRanking: [{ providerId: 'p1', providerName: '秋', score: 92, uptime: 0.98, avgQuality: 88, avgTtft: 900, modelCount: 7, probes: 210, weightedSamples: 40, lastAt: Date.now() }],
        scores: { o1: { offerId: 'o1', samples: 30, availability: 0.98, quality: 88, integrity: 96, cacheHitRate: 0.7, ttftMs: 900, latencyMs: 2200, confidence: 0.8, stale: false, evidenceAgeMs: 600000, lastError: '' } },
        routing: [{ id: 'r1', ts: Date.now(), model: 'deepseek-v4.1-flash', chosenProviderName: '秋', attempts: 2, outcome: 'ok', latencyMs: 2400, ttftMs: 900, failures: [{ providerName: 'wawazz', error: '连接失败：fetch failed', ms: 10480 }], candidates: [] }],
        usage: { totals: { requests: 2094, errors: 50, input: 448000000, output: 1081000, cached: 746000000, cacheCreation: 0, avgLatencyMs: 2400, avgTtftMs: 900 }, byProvider: [{ providerId: 'p1', requests: 100, input: 1000, output: 200 }], byDay: [] },
        probeTotal: 5000,
        // 智能决策页只认 state.decisions（daemon 的 ?full=1 才带），插件侧不重算候选
        decisions: [{
          modelKey: 'deepseek-v4.1-flash',
          candidates: [
            { offerId: 'o1', providerId: 'p1', providerName: '秋', group: 'default', routable: true, price: 0.36, effective: 0.36, quality: 0.98, ttftMs: 900, status: 'ok', confidence: 'high', samples: 30 },
            { offerId: 'o2', providerId: 'p2', providerName: '北辰', group: 'default', routable: true, price: 0.97, effective: 0.97, quality: 0.95, ttftMs: 1200, status: 'ok', confidence: 'high', samples: 30 },
          ],
        }],
        modelIndex: [{ name: 'deepseek-v4.1-flash', sites: 2 }, { name: 'glm-5.3-flash', sites: 3 }, { name: 'gpt-4o-mini', sites: 0 }],
        settings: {
          currency: 'CNY',
          fx: { usdCny: 7.1 },
          // 路由端的忽略名单（网关/探针用）
          ignoredModels: ['gpt-4o-mini'],
          // 面板自己的忽略名单（比价/决策/自动 DSH 用），两份各走各的
          panelIgnoredModels: ['gpt-4o-mini'],
        },
      },
    }
    const fixtureHealth = {
      ok: true,
      checkedAt: new Date().toISOString(),
      daemon: { mode: 'owned', pid: 1234, port: 4319, runtimeSource: 'config', lastError: '' },
      probe: { ok: true },
      budget: { configured: false, over: false, session: { tokens: 0, calls: 0, over: false }, daily: { tokens: 448669872, requests: 2094, errors: 50 }, limits: { sessionTokens: 0, dailyTokens: 0 } },
      ingest: { pushed: 1, skipped: 0, failed: 0, lastError: '', enabled: true },
      tools: { names: ['manageapi_status', 'manageapi_models', 'manageapi_usage'], failed: [] },
      commands: { name: 'manage', registered: true },
      prompt: { at: Date.now(), text: 'ManageAPI：17 个供给 / 7 个模型' },
    }
    const cases = [
      ['OverviewTab', () => internals.OverviewTab({ health: fixtureHealth, state: fixtureState, busy: false, restart() {}, onReload() {} })],
      ['OverviewTab(daemon down+budget over)', () => internals.OverviewTab({
        health: Object.assign({}, fixtureHealth, {
          daemon: { mode: 'failed', pid: null, port: 4319, lastError: 'spawn ENOENT' },
          budget: Object.assign({}, fixtureHealth.budget, { over: true, reason: '超预算' }),
          ingest: Object.assign({}, fixtureHealth.ingest, { failed: 3 }),
        }),
        state: { ok: false, error: 'boom' }, busy: true, restart() {}, onReload() {},
      })],
      ['CostChip(有数据)', () => internals.CostChip({ sessionId: 'session-x' })],
      ['ManageIcon(size/active)', () => internals.ManageIcon({ size: 18, active: true })],
      // 0.14.0 删掉的 7 个旧 Tab（SitesTab/KeysTab/SiteWizard/PricesTab/DecisionsTab/ProbesTab/UsageTab）
      // 不得再出现在 __internals 里——它们是 787 行没人引用的死代码，旧 KeysTab 还在渲染 ••••tail。
      ['旧 Tab 组件不再导出（死代码已清理）', () => {
        const legacy = ['SitesTab', 'KeysTab', 'SiteWizard', 'PricesTab', 'DecisionsTab', 'ProbesTab', 'UsageTab']
        const left = legacy.filter((name) => name in internals)
        if (left.length) throw new Error('__internals 仍导出：' + left.join(','))
      }],
      ['MainPanel（中央主面板）', () => internals.MainPanel({})],
      ['SettingsPanel（设置页分区）', () => internals.SettingsPanel({})],
      // 设置页分区不再嵌整个工作台：以前 PanelSection 直接渲染 ManageShell(section)，
      // 设置页里长出第二套顶栏 + 9 个页签 + 独立轮询，滚动条里再套滚动条。
      ['设置页分区不含页签条/顶栏（已瘦身）', () => {
        const tree = internals.SettingsPanel({})
        const seen = []
        const walk = (n) => {
          if (!n || typeof n !== 'object') return
          if (Array.isArray(n)) { n.forEach(walk); return }
          if (typeof n.type === 'function') { walk(n.type(n.props)); return }
          seen.push(n)
          if (n.props && n.props.children !== undefined) walk(n.props.children)
        }
        walk(tree)
        const bad = seen.filter((n) => n.props && (n.props.className === 'ma-tabs' || n.props.className === 'topbar'))
        if (bad.length) throw new Error('设置页仍渲染了 ' + bad.map((n) => n.props.className).join('/'))
        const pointed = seen.some((n) => n.props && n.props.href && String(n.props.href).startsWith('http://127.0.0.1:'))
        if (!pointed) {
          // 内嵌运行时不带 web/：拿不到 runtime.web（或明确是 false）时，链接会让位给一行说明 —— 0.29.1
          const texts = []
          const grab = (node) => {
            if (node === null || node === undefined) return
            if (typeof node === 'string' || typeof node === 'number') { texts.push(String(node)); return }
            if (Array.isArray(node)) { node.forEach(grab); return }
            if (typeof node === 'object' && node.props) grab(node.props.children)
          }
          seen.forEach((n) => grab(n.props && n.props.children))
          if (!texts.join(' ').includes('未随包提供网页端')) {
            throw new Error('缺少网页版入口链接，也没给「未随包提供网页端」说明')
          }
        }
      }],
      ...['MonitorView', 'FreeView', 'PricesView', 'DecisionView', 'ProbesView', 'GatewayView', 'UsageView', 'BenchmarkView'].map((name) => [
        name + '（真实信封）',
        () => {
          const fn = internals[name]
          if (!fn) throw new Error('缺少视图片段 ' + name)
          fn({
            api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
            health: fixtureHealth,
            state: fixtureState,
            onGoTab() {},
            onReload() {},
          })
        },
      ]),
      ['各子页空数据', () => {
        const empty = { ok: false, state: null }
        internals.OverviewTab({ health: null, state: empty, busy: false, restart() {}, onReload() {} })
        for (const key of ['MonitorView', 'FreeView', 'PricesView', 'DecisionView', 'ProbesView', 'GatewayView', 'UsageView', 'BenchmarkView']) {
          const fn = internals[key]
          if (typeof fn !== 'function') throw new Error('缺少视图片段 ' + key)
          fn({
            api: { health: null, state: empty, busy: false, reload() {}, restart() {} },
            health: null,
            state: empty,
            onGoTab() {},
            onReload() {},
          })
        }
      }],
    ]
    for (const [label, runCase] of cases) {
      try {
        runCase()
        ok(`渲染冒烟：${label}`)
      } catch (err) {
        fail(`渲染冒烟：${label}`, String(err && err.message ? err.message : err))
      }
    }

    // ── 左栏 tab 顺序（9 个；2026-11-02 接入页挪到第 2 位，与网页版顺序分叉）──
    try {
      const ids = (internals.TABS || []).map((t) => t.id)
      const want = ['overview', 'gateway', 'monitor', 'free', 'pricing', 'decision', 'probes', 'usage', 'benchmark']
      if (ids.join(',') === want.join(',')) ok('左栏 9 个 tab 顺序（接入页第 2）', ids.join(' '))
      else fail('左栏 tab 顺序', ids.join(','))
    } catch (err) {
      fail('左栏 tab 顺序', String(err && err.message ? err.message : err))
    }

    // ── 顶栏 tab 不带图标（用户要求：删掉标签页图标）──────────────
    try {
      const tree = internals.MainPanel()
      const all = []
      const walkAll = (n) => {
        if (!n || typeof n !== 'object') return
        if (Array.isArray(n)) { n.forEach(walkAll); return }
        if (typeof n.type === 'function') { walkAll(n.type(n.props)); return }
        all.push(n)
        if (n.props && n.props.children !== undefined) walkAll(n.props.children)
      }
      walkAll(tree)
      const nav = all.find((n) => n.props && n.props.className === 'ma-tabs')
      let svgCount = 0
      if (nav) {
        const walkSvg = (n) => {
          if (!n || typeof n !== 'object') return
          if (Array.isArray(n)) { n.forEach(walkSvg); return }
          if (typeof n.type === 'function') { walkSvg(n.type(n.props)); return }
          if (n.type === 'svg') svgCount += 1
          if (n.props && n.props.children !== undefined) walkSvg(n.props.children)
        }
        walkSvg(nav)
      }
      if (nav && svgCount === 0) ok('左栏 tab 不带图标', '0 个 svg')
      else fail('左栏 tab 不带图标', `svg=${svgCount} navFound=${Boolean(nav)}`)
    } catch (err) {
      fail('左栏 tab 不带图标', String(err && err.message ? err.message : err))
    }

    // ── 决策/探针子页必须能解出宿主信封里的快照 ────────────────────
    // 曾经这两个子页直接读 props.state（信封）而不是 envelope.state（快照），
    // 结果永远是「还没有路由记录 / 还没有探针数据」，即使 daemon 里有 40 条 routing。
    const textOf = (node) => {
      const out = []
      const walk = (n) => {
        if (n === null || n === undefined || n === false) return
        if (typeof n === 'string' || typeof n === 'number') { out.push(String(n)); return }
        if (Array.isArray(n)) { for (const item of n) walk(item); return }
        if (typeof n === 'object' && typeof n.type === 'function') { walk(n.type(n.props)); return }
        if (typeof n === 'object' && n.props && n.props.children !== undefined) walk(n.props.children)
      }
      walk(node)
      return out.join(' ')
    }
    // 信封解包回归：视图拿到的 props.state 是 {ok, state} 信封而不是裸 state，
    // 解错就会整页掉进空态。旧 Tab（DecisionsTab/ProbesTab）已随 0.14.0 删除，
    // 这里改成对现存视图断言「渲染出了 fixture 里的真实内容」。
    const viewPropsOf = () => ({
      api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
      health: fixtureHealth,
      state: fixtureState,
      onGoTab() {},
      onReload() {},
    })
    // 今日实测命中率：决策页得自己讲清楚「命中率」列里标「实测」的那些数从哪来
    // （网关逐单记账），否则用户只能猜它和探针值是不是一回事。没有今日样本时
    // 不能写 0%，要说明「先按先验折算」。
    const liveFixture = {
      ...fixtureState,
      state: { ...fixtureState.state, cacheLive: { requests: 12, cachedTokens: 3400000, billedTokens: 3700000, hitRate: 0.919 } },
    }
    const liveText = internals.decisionLiveHitText(liveFixture.state)
    if (liveText.includes('今天的实测命中率：92%') && liveText.includes('12 单')) {
      ok('决策页写出今日实测命中率（与「实测」列同口径）')
    } else {
      fail('决策页实测命中率', liveText.slice(0, 220))
    }
    const idleFixture = { ...fixtureState, state: { ...fixtureState.state, cacheLive: { requests: 0, hitRate: null } } }
    const idleText = internals.decisionLiveHitText(idleFixture.state)
    if (idleText.includes('今天还没有经过网关的请求') && !idleText.includes('实测命中率：0%')) {
      ok('没有今日样本时说明「先按先验折算」，不写 0%')
    } else {
      fail('今日无样本时的命中率文案', idleText.slice(0, 220))
    }

    const envelopeCases = [
      ['比价子页解出信封里的 offers', () => internals.PricesView(viewPropsOf()), 'deepseek-v4.1-flash'],
      ['决策子页解出信封里的模型名', () => internals.DecisionView(viewPropsOf()), 'deepseek-v4.1-flash'],
      ['探针子页解出信封里的站点名', () => internals.ProbesView(viewPropsOf()), '秋'],
    ]
    for (const [label, render, mustHave] of envelopeCases) {
      try {
        const text = textOf(render())
        if (text.includes(mustHave)) ok(label, `含「${mustHave}」`)
        else fail(label, text.slice(0, 140))
      } catch (err) {
        fail(label, String(err && err.message ? err.message : err))
      }
    }
    for (const [label, render, mustHave, mustNot] of envelopeCases) {
      try {
        const text = textOf(render())
        if (text.includes(mustHave) && !text.includes(mustNot)) ok(label, `含「${mustHave}」且非空态`)
        else fail(label, text.slice(0, 140))
      } catch (err) {
        fail(label, String(err && err.message ? err.message : err))
      }
    }

    // ── 忽略模型：入口在顶栏（与网页版 #ignore-btn 一致），比价页只留「已忽略 N 个 · 管理」──
    try {
      const prices = textOf(internals.PricesView({
        api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
        health: fixtureHealth,
        state: fixtureState,
      }))
      if (prices.includes('已忽略') && prices.includes('管理')) ok('比价页只留「已忽略 N 个 · 管理」，不再单独放按钮')
      else fail('比价页忽略模型提示', prices.slice(0, 160))
    } catch (err) {
      fail('比价页忽略模型提示', String(err && err.message ? err.message : err))
    }
    try {
      const modal = internals.IgnoredModelsModal({ state: fixtureState, api: { reload() {} }, onClose() {} })
      const text = textOf(modal)
      const hasTitle = text.includes('忽略模型')
      const hasVendor = text.includes('DeepSeek') && text.includes('智谱 GLM')
      const hasCount = text.includes('已忽略 1 个')
      const hasSite = text.includes('2 个站') || text.includes('3 个站')
      const hasSave = text.includes('保存')
      if (hasTitle && hasVendor && hasCount && hasSite && hasSave) ok('忽略模型弹窗按厂牌分组并标出已忽略', 'DeepSeek/智谱 GLM/已忽略 1 个')
      else fail('忽略模型弹窗渲染', text.slice(0, 160))
    } catch (err) {
      fail('忽略模型弹窗渲染', String(err && err.message ? err.message : err))
    }

    // ── 接入页不再展示 Key（用户要求：DSH 里 API Key 展示已无必要）──────
    try {
      const gw = textOf(internals.GatewayView({
        api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
        health: fixtureHealth,
        state: fixtureState,
      }))
      const leaks = ['API Keys', 'sk-mapi', '复制完整 Key', '把 Key', '轮换']
      const hit = leaks.filter((s) => gw.includes(s))
      if (!hit.length && gw.includes('复制地址')) ok('接入页不再展示 Key', '接入地址收编 / 无 Key 文案')
      else fail('接入页不再展示 Key', 'leaks=' + hit.join(',') + ' | ' + gw.slice(0, 120))
    } catch (err) {
      fail('接入页不再展示 Key', String(err && err.message ? err.message : err))
    }

    // ── 「接入」页（原网关页，第 2 个页签）：模型接入卡自概览挪入、入口卡收编、死开关删除 ─────────────
    try {
      const overview = textOf(internals.OverviewView({
        api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
        health: fixtureHealth,
        state: fixtureState,
      }))
      if (!overview.includes('模型接入')) ok('概览页不再有「模型接入」卡片（已挪到接入页）')
      else fail('概览页不再有「模型接入」卡片（已挪到接入页）', overview.slice(0, 140))
    } catch (err) {
      fail('概览页不再有「模型接入」卡片', String(err && err.message ? err.message : err))
    }
    try {
      const gwFixture = { ...fixtureState, state: { ...fixtureState.state, gateway: { enabled: true } } }
      const gw = textOf(internals.GatewayView({
        api: { health: fixtureHealth, state: gwFixture, reload() {} },
        health: fixtureHealth,
        state: gwFixture,
      }))
      if (gw.includes('模型接入')) ok('接入页有「模型接入」卡片')
      else fail('接入页有「模型接入」卡片', gw.slice(0, 140))
      if (gw.includes('最近请求')) ok('接入页有「最近请求」路由表')
      else fail('接入页有「最近请求」路由表', gw.slice(0, 140))
      if (gw.includes('http://127.0.0.1:4319/v1')) ok('接入地址收编进模型接入卡')
      else fail('接入地址收编进模型接入卡', gw.slice(0, 140))
      const hasToggle = gw.includes('打开网关') || gw.includes('关闭网关')
      if (hasToggle && !gw.includes('网页版（4319）打开网关')) ok('网关开关是真按钮（开/关按状态渲染，不再引导去网页版）')
      else fail('网关开关是真按钮（开/关按状态渲染，不再引导去网页版）', gw.slice(0, 160))

      // KPI 卡重组（用户 2026-11-02 指定）：概览 5 卡定序，最大价差删除；站点页移出两卡
      const ov = textOf(internals.OverviewView({
        api: { health: fixtureHealth, state: fixtureState, busy: false, reload() {}, restart() {} },
        health: fixtureHealth,
        state: fixtureState,
      }))
      const order = ['站点', '总金额', '真实花费', 'Token 用量', '平均响应']
      const pos = order.map((t) => ov.indexOf(t))
      const ordered = pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1]))
      if (ordered) ok('概览 KPI 顺序与网页端一致：站点→总金额→真实花费→Token 用量→平均响应', pos.join(','))
      else fail('概览 KPI 顺序', JSON.stringify({ pos, order }))
      if (!ov.includes('最大价差')) ok('概览已删「最大价差」卡（headline 已含同数）')
      else fail('概览已删「最大价差」卡', ov.slice(0, 160))

      const mv = textOf(internals.MonitorView({
        api: { health: fixtureHealth, state: fixtureState, reload() {} },
        health: fixtureHealth,
        state: fixtureState,
      }))
      if (!mv.includes('总余额') && !mv.includes('真实花费') && !mv.includes('余额概览') && !mv.includes('实时流量')) ok('站点页已移出「总余额 / 真实花费 / 余额概览 / 实时流量」')
      else fail('站点页已移出「总余额 / 真实花费 / 余额概览 / 实时流量」', mv.slice(0, 160))

      // 两张运营卡（余额概览 / 实时流量）在概览页、位于「需要关注」上方
      const chartPos = ov.indexOf('余额概览')
      const flowPos = ov.indexOf('实时流量')
      const issuesPos = ov.indexOf('需要关注')
      if (chartPos >= 0 && flowPos >= 0 && issuesPos >= 0 && chartPos < issuesPos && flowPos < issuesPos) {
        ok('概览页有「余额概览 / 实时流量」，且排在需要关注之前', `chart@${chartPos} flow@${flowPos} issues@${issuesPos}`)
      } else {
        fail('概览页有「余额概览 / 实时流量」，且排在需要关注之前', JSON.stringify({ chartPos, flowPos, issuesPos }))
      }

      // 站点数口径：概览卡片的主数字必须是全量站点数（providerTotal，daemon 0.4 才下发），
      // 不能拿比价汇总的 summary.providerCount 当站点数——那个只算有付费供给的站，
      // 和下面的站点速览对不上。它现在只允许出现在副行「在售 N」里。
      const srcAll = await readFile(join(root, 'lib', 'client.js'), 'utf8')
      const sitesFixed =
        !srcAll.includes("snap.summary.providerCount + ' 个站点'") &&
        srcAll.includes('s.providerTotal === undefined ? providers.length : s.providerTotal') &&
        srcAll.includes("'在售 ' + s.providerCount")
      if (sitesFixed) ok('概览站点数用全量 providerTotal，副行才写「在售 N」')
      else fail('概览站点数用全量 providerTotal', '横幅或卡片仍在用 summary.providerCount 当站点数')
      // 卡片副行必须写清「里外口径」：只报一个数（站点 2 / 供给 17）时，
      // 用户没法判断被忽略名单、暂停站点、没定价的供给各自藏了多少。
      // 与网页端 0.5 对齐后 5 张卡是：站点 / 总金额 / 真实花费 / Token 用量 / 平均响应。
      // 副行口径只剩「在售 N」；供给数与可比较数不再占卡片位。
      const ovSubOk = ov.includes('在售 10') && ov.includes('Token 用量') && ov.includes('平均响应')
      if (ovSubOk) ok('概览卡片副行写清口径（在售 N），后两卡换成 Token 用量 / 平均响应')
      else fail('概览卡片副行写清口径', ov.slice(0, 240))

      if (gw.indexOf('模型接入') >= 0 && gw.indexOf('模型接入') < gw.indexOf('最近请求')) ok('接入页顺序：模型接入在最近请求之前')
      else fail('接入页顺序：模型接入在最近请求之前', gw.slice(0, 160))
    } catch (err) {
      fail('接入页渲染', String(err && err.message ? err.message : err))
    }
    // ── 免费池独有模型的接入口径：裸名路由不到免费池，只有开关开着才以 free/ 前缀出现 ─────────────
    try {
      const rowsOff = internals.autoDshModelRows({ ok: true, state: {
        modelIndex: [{ name: 'paid-a', sites: 2 }, { name: 'free-only', sites: 1 }],
        ranked: [{ modelKey: 'paid-a' }],
        settings: {},
      } })
      const namesOff = rowsOff.map((r) => r.name).join(',')
      if (namesOff === 'paid-a') ok('免费开关关：免费池独有模型不进接入列表', namesOff)
      else fail('免费开关关的接入列表', namesOff)

      const rowsOn = internals.autoDshModelRows({ ok: true, state: {
        modelIndex: [{ name: 'paid-a', sites: 2 }, { name: 'free-only', sites: 1 }],
        ranked: [{ modelKey: 'paid-a' }],
        freePool: { relay: [{ offer: { modelKey: 'free-relay-only' } }, { offer: { upstreamName: 'free-only' } }] },
        settings: { dshFreeModels: true },
      } })
      const namesOn = rowsOn.map((r) => r.name).join(',')
      if (namesOn === 'paid-a,free/free-only,free/free-relay-only') ok('免费开关开：免费模型以 free/ 前缀列出且去重', namesOn)
      else fail('免费开关开的接入列表', namesOn)

      const rowsLegacy = internals.autoDshModelRows({ ok: true, state: {
        modelIndex: [{ name: 'any-model', sites: 1 }],
        settings: {},
      } })
      if (rowsLegacy.map((r) => r.name).join(',') === 'any-model') ok('ranked 缺失时退回裸名列表（老数据兼容）')
      else fail('ranked 缺失时的兼容行为', JSON.stringify(rowsLegacy))
    } catch (err) {
      fail('免费模型接入口径', String(err && err.message ? err.message : err))
    }
    // ── 两份忽略名单各走各的：面板只看 panelIgnoredModels，路由端名单不影响面板 ──────
    try {
      const rows = internals.autoDshModelRows({
        ok: true,
        state: {
          modelIndex: [
            { name: 'route-ignored', sites: 1 },
            { name: 'panel-ignored', sites: 1 },
            { name: 'both-ok', sites: 1 },
          ],
          ranked: [{ modelKey: 'route-ignored' }, { modelKey: 'panel-ignored' }, { modelKey: 'both-ok' }],
          settings: { ignoredModels: ['route-ignored'], panelIgnoredModels: ['panel-ignored'] },
        },
      })
      const names = rows.map((r) => r.name).sort().join(',')
      if (names === 'both-ok,route-ignored') ok('自动 DSH 只按面板名单过滤（路由端忽略的模型仍可接入）', names)
      else fail('自动 DSH 的面板忽略口径', names)

      const src = await readFile(join(root, 'lib/client.js'), 'utf8')
      const writesPanel = src.includes('panelIgnorePayload(settings, checkedNames.slice())')
      const readsPanel = (src.match(/panelIgnoreList\(/g) || []).length >= 4
      if (writesPanel && readsPanel) ok('忽略模型读写都走面板名单（不动路由端名单）', 'reads≥4 / writes panelIgnorePayload')
      else fail('忽略模型的读写口径', `writes=${writesPanel} reads=${readsPanel}`)

      // 老 daemon 没有 panelIgnoredModels → 退回路由名单，避免「点了忽略没反应」
      const legacy = { ignoredModels: ['a'] }
      const modern = { ignoredModels: ['a'], panelIgnoredModels: ['b'] }
      const legacyRead = internals.panelIgnoreList(legacy).join(',')
      const modernRead = internals.panelIgnoreList(modern).join(',')
      const legacyWrite = JSON.stringify(internals.panelIgnorePayload(legacy, ['x']))
      const modernWrite = JSON.stringify(internals.panelIgnorePayload(modern, ['x']))
      if (legacyRead === 'a' && modernRead === 'b' && legacyWrite === '{"ignoredModels":["x"]}' && modernWrite === '{"panelIgnoredModels":["x"]}')
        ok('老 daemon 兼容：无 panelIgnoredModels 时退回路由名单', `${legacyRead}/${modernRead}`)
      else fail('老 daemon 兼容', `${legacyRead}|${modernRead}|${legacyWrite}|${modernWrite}`)
    } catch (err) {
      fail('两份忽略名单分离', String(err && err.message ? err.message : err))
    }
    try {
      const free = textOf(internals.FreeView({ state: fixtureState, api: { health: fixtureHealth, reload() {} } }))
      if (free.includes('接入免费模型')) ok('免费页有「接入免费模型」开关')
      else fail('免费页有「接入免费模型」开关', free.slice(0, 140))
    } catch (err) {
      fail('免费页渲染', String(err && err.message ? err.message : err))
    }
    try {
      const card = textOf(internals.AutoDshCard({ state: fixtureState, api: { reload() {} } }))
      const showsAllowed = card.includes('deepseek-v4.1-flash') && card.includes('glm-5.3-flash')
      const showsIgnored = card.includes('gpt-4o-mini')
      if (showsAllowed && !showsIgnored) ok('自动 DSH 只列未忽略模型', '2 个可选 / 忽略的 1 个被排除')
      else fail('自动 DSH 模型过滤', `allowed=${showsAllowed} ignored=${showsIgnored} | ` + card.slice(0, 160))
    } catch (err) {
      fail('自动 DSH 模型过滤', String(err && err.message ? err.message : err))
    }
    // 长模型名不能被省略号吃掉：名字用 auto-dsh-name（可换行断词），不能复用带 ellipsis 的 .mono
    try {
      const card = internals.AutoDshCard({ state: fixtureState, api: { reload() {} } })
      const names = []
      const walk = (node) => {
        if (!node) return
        if (Array.isArray(node)) {
          node.forEach(walk)
          return
        }
        if (typeof node !== 'object') return
        if (node.props && typeof node.props.className === 'string' && node.props.className.includes('auto-dsh-name')) {
          const kids = node.props.children
          names.push(Array.isArray(kids) ? kids.join('') : String(kids == null ? '' : kids))
        }
        if (node.props) walk(node.props.children)
      }
      walk(card)
      const longOk = names.some((name) => name === 'deepseek-v4.1-flash')
      const cssSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
      const noEllipsis = /'\.ma-root \.auto-dsh-name\{[^']*white-space:normal/.test(cssSource)
      if (longOk && noEllipsis && names.every((name) => name.trim().length > 0)) ok('自动 DSH 长模型名完整显示', 'auto-dsh-name 可换行，不用 .mono 省略号')
      else fail('自动 DSH 长模型名显示', JSON.stringify({ names, noEllipsis }))
    } catch (err) {
      fail('自动 DSH 长模型名显示', String(err && err.message ? err.message : err))
    }
    // 接入失败要能看见原因：错误进 msg-line.is-err，成功进 msg-line.is-ok
    try {
      const src = await readFile(join(root, 'lib', 'client.js'), 'utf8')
      const hasErr = /msg-line ' \+ \(msg\.kind === 'err' \? 'is-err' : 'is-ok'\)/.test(src)
      const errBg = /\.auto-dsh-card \.msg-line\.is-err\{/.test(src)
      if (hasErr && errBg) ok('自动 DSH 失败原因可见', 'msg-line.is-err + role=alert')
      else fail('自动 DSH 失败提示', '缺少 is-err 渲染或样式')
    } catch (err) {
      fail('自动 DSH 失败提示', String(err && err.message ? err.message : err))
    }
  }
} catch (err) {
  fail('client 半边加载', String(err && err.stack ? err.stack : err).slice(0, 800))
}

// ── 4) package.json 自洽 ────────────────────────────────────────────
console.log('\n[3b/4] client 与 host 的 API 前缀一致性')
try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const routesSource = await readFile(join(root, 'lib', 'routes.js'), 'utf8')
  const hostPrefix = (routesSource.match(/const PREFIX = '([^']+)'/) || [])[1] || ''
  const clientPrefix = (clientSource.match(/var API_PREFIX = '([^']+)'/) || [])[1] || ''
  if (hostPrefix && clientPrefix && hostPrefix === '/api/' + clientPrefix) {
    ok('client API 前缀与 host 路由一致', hostPrefix + " <- API_PREFIX='" + clientPrefix + "'")
  } else {
    fail('client API 前缀与 host 路由一致', 'host=' + hostPrefix + ' client=' + clientPrefix)
  }
} catch (err) {
  fail('client API 前缀一致性检查', String(err && err.message ? err.message : err))
}

// ── 第一批解锁的写通道钉死（2026-11-02 独立化）──────────────────
try {
  const src = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const hasPricingWrite = src.includes("writeOp('PATCH', '/api/offers/'") && src.includes('function pricingSaveOffer')
  if (hasPricingWrite) ok('比价页改价已接入写通道（PATCH /api/offers/:id）')
  else fail('比价页改价已接入写通道', '缺 pricingSaveOffer 或 offers PATCH')

  const hasDecisionOrder = src.includes("writeOp('PUT', '/api/decisions/'") && src.includes('function saveOrder')
  if (hasDecisionOrder) ok('决策页手动排序已接入写通道（PUT order）')
  else fail('决策页手动排序已接入写通道', '缺 saveOrder 或 decisions PUT')

  const hasFxRefresh = src.includes("path: '/api/fx/refresh'") && src.includes('fxAuto: true')
  if (hasFxRefresh) ok('汇率刷新与恢复自动已接入（POST /api/fx/refresh + fxAuto）')
  else fail('汇率刷新与恢复自动已接入', '缺 fx/refresh 调用')

  const hasLogin = src.includes('function MonitorLoginForm') && src.includes('confirmUnknown: true') && src.includes('needConfirm')
  if (hasLogin) ok('站点卡登录表单已移植（双协议 + needConfirm 确认）')
  else fail('站点卡登录表单已移植', '缺 MonitorLoginForm 或 needConfirm 流程')

  const staleTexts = ['PRICING_READONLY_TITLE', 'DECISION_ORDER_TITLE', '不支持跨页跳转', '改价请到 daemon 网页版', '还没移植登录表单']
  const stale = staleTexts.filter((t) => src.includes(t))
  if (!stale.length) ok('过期只读文案已清理', staleTexts.join(' / '))
  else fail('过期只读文案已清理', '仍残留：' + stale.join(' / '))

  // 第三批：站点落价工具集
  const batch3 = [
    ['apply-group', "writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/apply-group'"],
    ['group-ratio', "writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/group-ratio'"],
    ['restore-ratio', "'/restore-ratio'"],
    ['detect-groups', "'/detect-groups'"],
    ['duplicate', "'/duplicate'"],
    ['free-quota', "'/free-quota'"],
    ['reorder', "writeOp('POST', '/api/providers/reorder'"],
  ]
  const missing = batch3.filter((pair) => !src.includes(pair[1]))
  if (!missing.length) ok('站点落价工具集已接通（应用分组/改倍率/恢复/识别/复制/配额/排序）')
  else fail('站点落价工具集已接通', '缺：' + missing.map((m) => m[0]).join(' / '))
  const hasPickPane = src.includes('function MonitorGroupPickPane') && src.includes("fetchJson('providers/'")
  if (hasPickPane) ok('应用分组窗格（GET groups 读代理 + POST apply-group）')
  else fail('应用分组窗格', '缺 MonitorGroupPickPane 或 groups 读取')

  // 第四批：基准价与免费平台
  const batch4 = [
    ['基准价编辑', "writeOp('PUT', '/api/benchmarks'"],
    ['基准价删除', "writeOp('DELETE', '/api/benchmarks/'"],
    ['从站导入', "runBenchImport('import')"],
    ['内置参考价', "runBenchImport('seed')"],
    ['广场导入', "runBenchImport('plaza')"],
    ['免费平台连接', "'/connect'"],
    ['免费平台签到', "'/checkin'"],
    ['免费平台刷新', "'/refresh'"],
    ['免费平台诊断', "'/diagnose'"],
    ['免费平台删除', "writeOp('DELETE', '/api/free/platforms/'"],
    ['免费账号管理', "writeOp('DELETE', '/api/free/accounts/'"],
    ['手动建平台', 'function FreeManualForm'],
  ]
  const missing4 = batch4.filter((pair) => !src.includes(pair[1]))
  if (!missing4.length) ok('基准价与免费平台写通道已接通（编辑/删除/三导入/连接/签到/刷新/诊断/删除/账号）')
  else fail('基准价与免费平台写通道已接通', '缺：' + missing4.map((m) => m[0]).join(' / '))
  const stale4 = src.includes('BENCH_LOCKED') || src.includes('FREE_LOCKED') || src.includes('freeManualForm')
  if (!stale4) ok('基准价与免费页的过期锁定文案已清理')
  else fail('基准价与免费页的过期锁定文案已清理', '仍残留 BENCH_LOCKED / FREE_LOCKED / freeManualForm')
} catch (err) {
  fail('第一批写通道断言', String(err && err.message ? err.message : err))
}



console.log('\n[4/4] package.json 自洽')
try {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  if (pkg.name === 'dsh-manage-api') ok('name = dsh-manage-api')
  else fail('name', pkg.name)
  if (pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch) ok('dsh.bundle.patch 存在')
  else fail('dsh.bundle.patch', '缺失')
  if (pkg.dsh && pkg.dsh.client && pkg.dsh.client.platform === 'web') ok('dsh.client.platform = web')
  else fail('dsh.client.platform', JSON.stringify(pkg.dsh && pkg.dsh.client))
  if (pkg.exports && pkg.exports['.'] && pkg.exports['./client']) ok('exports 暴露 . 与 ./client')
  else fail('exports', '缺少 . 或 ./client')

  const targets = [pkg.main, pkg.exports['.'], pkg.exports['./client'], pkg.dsh.bundle.patch, 'locale/zh.json', 'locale/en.json', 'icon.svg']
  for (const target of targets) {
    if (!target) continue
    const path = target.startsWith('./') ? target.slice(2) : target
    if (await exists(join(root, path))) ok(`文件存在：${path}`)
    else fail(`文件存在：${path}`, '缺失')
  }
} catch (err) {
  fail('package.json 自检', String(err && err.message ? err.message : err))
}

// ── 3c) 前端数据层的四条不变量（评审 P0-2 / D3 的回归护栏）───────────
console.log('\n[3c/4] 前端数据层不变量')
try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  if (/timeoutMs/.test(clientSource) && /clearTimeout\(/.test(clientSource) && /请求超时/.test(clientSource)) {
    ok('fetchJson 带超时兜底', 'AbortSignal 不可用时 setTimeout({timeoutMs}) 拉闸')
  } else {
    fail('fetchJson 带超时兜底', '未见 timeoutMs/clearTimeout/超时文案')
  }

  if (/非 JSON 响应/.test(clientSource) && /JSON\.parse\(text\)/.test(clientSource)) {
    ok('fetchJson 区分「非 JSON 文本」与「JSON 解析失败」', '不把 HTML 错误页吞成 ok:true')
  } else {
    fail('fetchJson 区分非 JSON 文本', '缺少专门文案')
  }

  if (/epochRef/.test(clientSource) && /answeredRef/.test(clientSource) && /setError\(/.test(clientSource)) {
    ok('useApi 有竞态守卫与错误状态', 'epoch 比对 + answered/error 进返回值')
  } else {
    fail('useApi 竞态守卫/错误状态', '未见 epochRef/isCurrent/setError')
  }

  if (/epoch === epochRef\.current\) setBusy\(false\)/.test(clientSource)) {
    ok('Promise 回调不再直接收尾 busy', '收尾前比对 epoch，过期响应直接丢弃')
  } else {
    fail('Promise 回调收尾', '仍存在无 guard 的 setBusy(false)')
  }

  // 面板切到后台时不该继续 15 秒拉一次 state（一次约 190KB）
  if (
    /function visible\(\) \{[\s\S]{0,160}visibilityState !== 'hidden'/.test(clientSource) &&
    /if \(!alive \|\| !visible\(\)\) return/.test(clientSource) &&
    /addEventListener\('visibilitychange', onVisible\)/.test(clientSource)
  ) {
    ok('后台不再轮询 — 隐藏时跳过定时刷新，回到可见立刻补一次')
  } else {
    fail('后台不再轮询', '定时器没检查 document.visibilityState')
  }
} catch (err) {
  fail('前端数据层不变量', String(err && err.message ? err.message : err))
}

console.log('\n[3d/4] 显示币种口径（对齐母仓 web/app.js）')
try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const overviewSource = await readFile(join(root, 'src', 'parts', '05-overview.js'), 'utf8')
  const monitorSource = await readFile(join(root, 'src', 'parts', '10-monitor.js'), 'utf8')
  // 断言只看代码：注释里提到旧写法（如 "sym + fmtMoney"）不算违规
  const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '')
  const overviewCode = stripComments(overviewSource)
  const monitorCode = stripComments(monitorSource)

  const hasCore = ['showUsd', 'rateCny', 'dispPrice', 'dispAmount', 'dispMoneyOf', 'priceSym'].every((name) =>
    new RegExp(`function ${name}\\(`).test(clientSource),
  )
  if (hasCore) {
    ok('显示币种四件套齐全', 'showUsd / rateCny / dispPrice / dispAmount / dispMoneyOf / priceSym')
  } else {
    fail('显示币种四件套', '缺函数定义（会有页面绕过折算）')
  }

  if (/function rateCny\(settings\)[\s\S]{0,400}fx\.rates\.CNY/.test(clientSource)) {
    ok('汇率真源优先 settings.fx.rates.CNY', '与母仓 rateCny() 同序，fxUsdCny 仅作镜像回退')
  } else {
    fail('汇率真源', '未优先读 fx.rates.CNY')
  }

  if (/dispMoneyOf\(provider\.quotaRemaining, provider\.currency\)/.test(overviewCode) && !/sym \+ fmtMoney\(/.test(overviewCode)) {
    ok('概览速览表余额走 dispMoneyOf', '站点原生币种先折人民币再按显示币种出，不再 sym + fmtMoney')
  } else {
    fail('概览速览表余额', '仍是 sym + fmtMoney（会出现 ¥¥ / $¥，且不折算）')
  }

  if (!/'¥' \+ monitorMoneyShort/.test(monitorCode) && /function monitorPriceText\(cny, settings\)/.test(monitorCode)) {
    ok('站点页金额跟随显示币种', 'monitorPriceText 不再硬编码 ¥，图表轴标签同源')
  } else {
    fail('站点页金额', 'monitorPriceText 仍写死 ¥ 或签名未带 settings')
  }

  if (/cur-switch/.test(clientSource) && /displayCurrency: next/.test(clientSource) && /aria-pressed/.test(clientSource)) {
    ok('顶栏有币种开关', 'cur-switch + aria-pressed + PATCH /api/settings {displayCurrency}')
  } else {
    fail('顶栏币种开关', '未见 cur-switch / 写设置调用')
  }

  if (/balanceSeries/.test(overviewCode) && /lastPoint \? lastPoint\.total/.test(overviewCode) && /overviewBalanceCny\(providers, fx\)/.test(overviewCode)) {
    ok('总金额用 balanceSeries 末点（与网页端同源）', '前端求和仅作无监控数据时的兜底')
  } else {
    fail('总金额口径', '仍是前端求和，会把长期未采集的旧余额算进总额')
  }

  if (/setDisplaySettings\(/.test(clientSource) && /stateRes\.body\.state\.settings/.test(clientSource)) {
    ok('每次 state 刷新同步显示币种', '深层格式化调用点靠 DISPLAY_SETTINGS 兜底')
  } else {
    fail('显示币种同步', 'useApi 未把 settings 交给格式化层')
  }
} catch (err) {
  fail('显示币种口径', String(err && err.message ? err.message : err))
}

console.log('\n[3e/4] 顶栏对齐网页端')

try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')

  const controls = ['文档', 'notify-btn', 'notify-panel', 'cur-switch', '忽略模型', '网关']
  if (controls.every((label) => clientSource.includes(label))) {
    ok('顶栏控件齐全', '文档 / 通知 / 刷新 / 自动刷新 / 币种 / 忽略模型 / 网关状态')
  } else {
    fail('顶栏控件', '缺少与网页端对齐的控件')
  }
  // 顶栏不再报「N 条供给可路由」：这数只在探针页有用，常驻顶栏是噪音（用户 2026-12-09 要求）。
  if (!clientSource.includes('条供给可路由')) ok('顶栏已删「供给可路由」角标')
  else fail('顶栏「供给可路由」角标', '仍在渲染')

  if (/function buildNotifications\(/.test(clientSource) && /quota:/.test(clientSource) && /health:/.test(clientSource) && /fail:/.test(clientSource)) {
    ok('通知规则与网页端一致', '低余额 / 站点异常（按站聚合）/ 路由事件三类')
  } else {
    fail('通知规则', '缺少 buildNotifications 或三类规则')
  }

  if (/dsh-manage-api:notify-read:v1/.test(clientSource) && /localStorage/.test(clientSource)) {
    ok('通知已读有本地持久化', 'localStorage 按 id 记忆，最多保留 300 条')
  } else {
    fail('通知已读持久化', '未找到 localStorage key')
  }

  if (/\.ma-root\{isolation:isolate\}/.test(clientSource) && /z-index:10/.test(clientSource)) {
    ok('面板自成层叠上下文', 'isolation:isolate + .ma-head 降到 z-index:10，不再盖住宿主弹窗')
  } else {
    fail('层叠上下文', '缺 isolation:isolate 或 .ma-head z-index 仍偏高（会盖住别的插件弹窗）')
  }

  // 定义本身也算一次匹配，所以按"调用点数量"判断：只允许那 1 处 function 声明
  if ((clientSource.match(/statusPill\(/g) || []).length <= 1) {
    ok('顶栏不再渲染状态 pill', '守护进程状态改为带 title 的圆点，位置与网页端一致')
  } else {
    fail('顶栏状态', '仍在渲染 statusPill（与网页端多一个控件）')
  }
} catch (err) {
  fail('顶栏对齐', String(err && err.message ? err.message : err))
}

console.log('\n[3f/4] 页签可发现性')

try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')

  // 9 个分区在 860px 左右溢出，旧样式把滚动条藏了 → 右侧分区静默消失。
  // 只看 .ma-tabs 那条规则本身（注释里还会提到 scrollbar-width:none，别被它骗了）。
  const tabsRule = (clientSource.match(/\.ma-root \.ma-tabs\{[^}]*\}/) || [''])[0]
  if (/scrollbar-width:thin/.test(tabsRule) && !/scrollbar-width:none/.test(tabsRule)) {
    ok('页签条不再隐藏滚动条', 'scrollbar-width:thin + 细滚动条，溢出了能看见还能滚')
  } else {
    fail('页签滚动条', '仍用 scrollbar-width:none 藏滚动条，溢出后右侧分区看不见')
  }

  if (/role: 'tablist'/.test(clientSource) && /role: 'tab'/.test(clientSource) && /aria-selected/.test(clientSource) && /aria-controls/.test(clientSource)) {
    ok('页签有 tablist/tab 语义', 'role + aria-selected + aria-controls 指到同一个 tabpanel')
  } else {
    fail('页签 ARIA', '页签缺 role="tablist"/role="tab"/aria-selected')
  }

  if (/tabIndex: selected \? 0 : -1/.test(clientSource)) {
    ok('roving tabindex', 'Tab 键只落在当前分区，其余页签 tabIndex=-1')
  } else {
    fail('roving tabindex', '所有页签都进 Tab 序列，键盘要按 9 次才过得去')
  }

  if (/event\.key === 'ArrowLeft'/.test(clientSource) && /event\.key === 'ArrowRight'/.test(clientSource) && /event\.key === 'Home'/.test(clientSource) && /event\.key === 'End'/.test(clientSource)) {
    ok('页签支持 ←/→/Home/End', '键盘可切换分区，焦点跟着选中走')
  } else {
    fail('页签键盘', '缺方向键 / Home / End')
  }

  if (/dsh-manage-api:tab:v1/.test(clientSource) && /function isKnownTab\(/.test(clientSource) && /if \(saved && isKnownTab\(saved\)\)/.test(clientSource)) {
    ok('记住上次停留的分区', 'localStorage dsh-manage-api:tab:v1，读回时按 TABS 白名单校验')
  } else {
    fail('记住分区', '未持久化，或读回时没做白名单校验（分区改名会推进空态）')
  }

  // 窄窗下拉已被移除（用户要求）：任何宽度都保留页签条，靠横向滚动 + 渐隐提示发现右侧分区
  if (/ma-tabs-select/.test(clientSource)) {
    fail('窄窗下拉已移除', '仍存在 ma-tabs-select 下拉，窄窗会把分区收进 select')
  } else {
    ok('所有宽度都用页签条', '不再在窄窗换成下拉；溢出时靠横向滚动 + 右侧渐隐')
  }

  if (/ma-tabs-wrap\[data-more="1"\]::after/.test(clientSource) && /scrollWidth - el\.clientWidth/.test(clientSource)) {
    ok('右侧渐隐只在能滚时出现', 'data-more 由 scrollWidth/clientWidth 实测决定，不遮最后一页签')
  } else {
    fail('右侧渐隐', '缺 data-more 判定，渐隐会常驻遮住最后一页签')
  }
} catch (err) {
  fail('页签可发现性', String(err && err.message ? err.message : err))
}

// ── 3g) 偏好开关 + 设置页瘦身 ────────────────────────────────────────
console.log('\n[3g/4] 偏好开关与设置页瘦身')

try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')

  if (/dsh-manage-api:auto:v1/.test(clientSource) && /usePref\(AUTO_STORE_KEY/.test(clientSource)) {
    ok('自动刷新开关会被记住', 'localStorage dsh-manage-api:auto:v1，重挂后仍是上次的选择')
  } else {
    fail('自动刷新开关', '刷新/重挂后回到默认开启，用户关掉也白关')
  }

  if (/dsh-manage-api:notify:v1/.test(clientSource) && /usePref\(NOTIFY_STORE_KEY/.test(clientSource)) {
    ok('通知开关会被记住', 'localStorage dsh-manage-api:notify:v1')
  } else {
    fail('通知开关', '关掉通知后重开面板又冒出来')
  }

  // 工作台与设置页是两棵独立的 React 树：只落盘不广播的话，另一棵树要重挂才看到新值。
  if (/var PREFS_EVENT = 'dsh-manage-api:prefs'/.test(clientSource) && /dispatchEvent\(new CustomEvent\(PREFS_EVENT\)\)/.test(clientSource) && /addEventListener\(PREFS_EVENT, sync\)/.test(clientSource)) {
    ok('两棵树通过事件同步', '写偏好时广播 dsh-manage-api:prefs，另一棵树当场跟着变')
  } else {
    fail('偏好同步', '只写 localStorage 不广播，另一棵树要重挂才生效')
  }

  // 设置页里的「打开工作台」走宿主 layout 服务，而不是伪造一个 ctx.layout。
  if (/MANAGE_CLIENT_CTX\.get\('layout', false\)/.test(clientSource) && /layoutSvc\.selectPanel\('manage-api'\)/.test(clientSource)) {
    ok('设置页可跳到工作台', "ctx.get('layout').selectPanel('manage-api')")
  } else {
    fail('跳到工作台', '缺 layout.selectPanel，设置页只能给个死按钮')
  }

  // 瘦身判据：SettingsPanel 不再渲染 ManageShell（那会把 9 个页签整棵树搬进设置页）。
  const panelStart = clientSource.indexOf('function SettingsPanel()')
  const panelEnd = panelStart < 0 ? -1 : clientSource.indexOf('// ── 注册', panelStart)
  const panelBody = panelStart < 0 || panelEnd < 0 ? '' : clientSource.slice(panelStart, panelEnd)
  if (panelBody && !/ManageShell/.test(panelBody) && !/variant: 'section'/.test(panelBody)) {
    ok('设置页不再嵌整个工作台', 'SettingsPanel 自成一块，无 ma-tabs / topbar / 独立 15 秒轮询')
  } else {
    fail('设置页瘦身', 'SettingsPanel 仍渲染 ManageShell(section)')
  }
} catch (err) {
  fail('偏好开关与设置页瘦身', String(err && err.message ? err.message : err))
}

// ── 3h) 金额 / 计数格式只有一份实现 ──────────────────────────────────
console.log('\n[3h/4] 金额与计数格式统一（站点页 / 比价页 / 用量页 / 接入页同一份实现）')
try {
  const internals = clientInternals || {}
  if (!internals.fmtAmount || !internals.fmtTokenCount) throw new Error('__internals 未导出 fmtAmount / fmtTokenCount')
  // 站点页 monitorMoneyShort 与比价页 pricingMoney 都是网页版 money() 口径
  const moneyCases = [
    [0.36, '0.360'],
    [12.5, '12.50'],
    [1234.4, '1234'],
    [-0.0004, '0.000'],
    [null, '—'],
  ]
  const moneyOk = moneyCases.every(([input, want]) => internals.fmtAmount(input) === want)
  if (moneyOk) ok('fmtAmount 与网页版 money() 同口径 — ≥100 取整 / ≥1 两位 / 其余三位，-0.000 归一')
  else fail('fmtAmount 口径', moneyCases.map(([i, w]) => `${i}→${internals.fmtAmount(i)}(期望 ${w})`).join(' '))

  const tokenCases = [
    [520000000, '520.00M'],
    [2000000000, '2.00B'],
    [1500, '1.5K'],
    [999, '999'],
    [null, '0'],
  ]
  const tokenOk = tokenCases.every(([input, want]) => internals.fmtTokenCount(input) === want)
  if (tokenOk) ok('fmtTokenCount 与网页版 formatTokens() 同口径 — B / M / K')
  else fail('fmtTokenCount 口径', tokenCases.map(([i, w]) => `${i}→${internals.fmtTokenCount(i)}(期望 ${w})`).join(' '))

  // 四个页面级格式化函数只做转调，不许再各写一遍取整规则（以前改一处漏一处）
  const parts = {
    '站点页 monitorMoneyShort': ['src/parts/10-monitor.js', 'monitorMoneyShort', 'fmtAmount'],
    '比价页 pricingMoney': ['src/parts/50-pricing.js', 'pricingMoney', 'fmtAmount'],
    '用量页 usageFormatTokens': ['src/parts/80-usage.js', 'usageFormatTokens', 'fmtTokenCount'],
    '接入页 gatewayTokens': ['src/parts/30-gateway.js', 'gatewayTokens', 'fmtTokenCount'],
  }
  const bad = []
  for (const [label, [file, name, base]] of Object.entries(parts)) {
    const src = await readFile(join(root, file), 'utf8')
    const start = src.indexOf(`function ${name}(`)
    if (start < 0) {
      bad.push(`${label}: 找不到函数`)
      continue
    }
    // 函数体边界：向下找与声明行同缩进的单独一个 `}`（这些函数有的在模块作用域、有的嵌套在函数里）
    const lineStart = src.lastIndexOf('\n', start) + 1
    const indent = src.slice(lineStart, start)
    const end = src.indexOf(`\n${indent}}`, start)
    const body = end < 0 ? src.slice(start) : src.slice(start, end)
    if (!body.includes(`${base}(`)) bad.push(`${label}: 没有转调 ${base}`)
    if (/toFixed\(/.test(body)) bad.push(`${label}: 仍在自己算取整`)
  }
  if (!bad.length) ok('页面级格式函数只剩转调 — 取整规则只在基座实现一次')
  else fail('格式函数转调', bad.join('；'))
} catch (err) {
  fail('金额与计数格式统一', String(err && err.message ? err.message : err))
}

console.log('\n[3i/4] 比价表横向排布（12 列要排得下，溢出时看得见滚动条）')
try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  // 主题给 .pricing-table 定了 min-width:1000px，12 列的自然宽度一旦超过容器，右吸附列就会盖住「首字」列。
  const narrowRules = [
    '.ma-root .pricing-table td.mono{max-width:158px}',
    '.ma-root .pricing-table td .group-chip-cell{max-width:146px}',
    '.ma-root .pricing-table td input[type=number]{width:56px}',
    '.ma-root .pricing-table .unit-cell select{width:64px!important}',
  ]
  const missing = narrowRules.filter((rule) => !clientSource.includes(rule))
  if (!missing.length) ok('比价表收紧了模型名 / 分组 / 输入框 / 币种下拉的宽度 — 12 列能在面板宽度内排下')
  else fail('比价表列宽收紧', '缺少规则：' + missing.join('、'))

  if (/\.ma-root \.table-wrap\{scrollbar-width:thin/.test(clientSource) && /\.ma-root \.table-wrap::-webkit-scrollbar\{height:8px\}/.test(clientSource)) {
    ok('表格横向溢出时滚动条可见 — 以前用 --hide-scrollbars 的观感等于「列被吃掉」')
  } else {
    fail('表格滚动条可见', '没找到 .table-wrap 的 thin scrollbar / 8px 滚动条规则')
  }

  // 币种下拉不能被压到显示不下 USD / CNY
  const selRule = (clientSource.match(/\.pricing-table \.unit-cell select\{width:(\d+)px/) || [])[1]
  if (Number(selRule) >= 60) ok(`币种下拉宽 ${selRule}px — 容得下 USD / CNY 三个字母`)
  else fail('币种下拉宽度', `当前 ${selRule || '?'}px，会把 USD 截成 US`)
} catch (err) {
  fail('比价表横向排布', String(err && err.message ? err.message : err))
}

console.log('\n[3j/4] 数据陈旧与采集失败要照实说（别把「没采到」画成「花了 0」）')
try {
  const clientSource = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const monitorSource = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const overviewSource = await readFile(join(root, 'src/parts/05-overview.js'), 'utf8')

  // 刻度原来借 fmtAmount，≥100 一律取整 → 173~174 四条刻度印成一样的数。
  if (/function monitorAxisText\(/.test(monitorSource) && /monitorAxisText\(tick, balAxis\.step, settings\)/.test(monitorSource)) {
    ok('纵轴刻度按刻度间隔定小数位 — 以前借 fmtAmount，¥173.66 与 ¥173.19 都被取整成同一个数')
  } else {
    fail('纵轴刻度精度', 'monitorAxisText 不存在或刻度没用它')
  }

  // 纵轴取「好看的数」：以前直接拿 min..max 四等分，刻度是 ¥174.12 / ¥173.66 这种读不出意义的数。
  const niceAxisOk =
    /function monitorNiceAxis\(min, max, intervals, floorZero\)/.test(monitorSource) &&
    /var balAxis = monitorNiceAxis\(/.test(monitorSource) &&
    /var spendAxis = monitorNiceAxis\(0, Math\.max\.apply\(null, \[0\]\.concat\(spendVals\)\), 3, true\)/.test(monitorSource) &&
    /balAxis\.ticks\.forEach\(/.test(monitorSource) &&
    /spendAxis\.ticks\.forEach\(/.test(monitorSource) &&
    !/monitorAxisText\(dispPrice\(max - \(max - min\) \* ratio, settings\)/.test(monitorSource)
  if (niceAxisOk) {
    ok('纵轴刻度落在整步长上 — 余额波动时印 ¥172.50 / ¥173.00 / ¥173.50 / ¥174.00，不再是 ¥174.12 / ¥173.66')
  } else {
    fail('纵轴取整', 'monitorNiceAxis 不存在，或 svg 里还在按 min..max 四等分')
  }

  // 花费轴从 0 起（柱高可比），余额轴不钉 0（钉 0 会把 1 元波动压成直线）。
  if (/if \(floorZero\) start0 = Math\.max\(0, start0\)/.test(monitorSource) || /if \(floorZero\) lo = Math\.min\(0, lo\)/.test(monitorSource)) {
    ok('花费轴钉 0、余额轴不钉 0 — 柱高可比，余额仍看得出小波动')
  } else {
    fail('双轴零点策略', 'monitorNiceAxis 里没找到 floorZero 处理')
  }

  // 副标题写首尾差：折线再准，用户也不该靠数格子猜「掉了多少」。
  if (/var deltaText = \(function \(\) \{/.test(monitorSource) && /deltaText \|\| '余额合计与各站花费，按天'/.test(monitorSource)) {
    ok('余额概览副标题带首尾差 — 「7 天 ¥173.94 → ¥172.72（-¥1.22，-0.70%）」')
  } else {
    fail('副标题首尾差', '卡片卡头没接 deltaText')
  }

  // 折线走势读屏读不出来，aria-label 里补「第一天 → 最后一天」。
  if (/ariaText = selected === 'ALL' \? '余额合计与花费趋势'/.test(monitorSource) && /monitorEsc\(ariaText\)/.test(monitorSource)) {
    ok('图表 aria-label 带余额首尾值 — 读屏用户也能知道这几天是涨是跌')
  } else {
    fail('图表 aria-label', '没找到带首尾值的 aria-label')
  }

  // 首日柱子从 x(0)-barW/2 起画会盖住左轴标签。
  if (/Math\.min\(Math\.max\(padL, x\(i\) - barW \/ 2\)/.test(monitorSource)) {
    ok('柱子横向夹在绘图区内 — 首末两根不再盖住纵轴标签')
  } else {
    fail('柱子夹取', '没找到 Math.min(Math.max(padL, x(i) - barW / 2) …)')
  }

  // 账单没拉到时必须说「未采集 / 读不到账单」，不能把 actual=0 当今天花了 0。
  if (/billKnown/.test(monitorSource) && /'未采集'|未采集/.test(monitorSource) && /账单未采集/.test(monitorSource)) {
    ok('真实花费区分「未采集」与「真的是 0」 — 站点 Key 过期时不再显示 ¥0.000')
  } else {
    fail('真实花费可辨识', 'monitorSpendKpi 里没找到 billKnown / 未采集 / 采集失败提示')
  }

  if (/function monitorBalanceFetchedAt\(/.test(monitorSource) && /余额截至 /.test(overviewSource)) {
    ok('总金额副标带「余额截至 …」 — 采集失败时用户能看出这个数是旧的')
  } else {
    fail('总金额副标时间', '缺 monitorBalanceFetchedAt 或「余额截至」文案')
  }

  if (/function monitorFailedRuns\(/.test(monitorSource) && /余额\/账单采集失败/.test(overviewSource)) {
    ok('「需要关注」列出采集失败的站点数 — 采集整轮失败时首页第一条就是这个')
  } else {
    fail('采集失败进需要关注', '缺 monitorFailedRuns 或对应条目')
  }

  // 主题的 .stat .sub{white-space:nowrap} 比 .sub--wrap 更具体，副标会被截断。
  if (/\.ma-root \.stat \.sub\.sub--wrap\{white-space:normal/.test(clientSource)) {
    ok('副标能换行（提权覆盖 .stat .sub 的 nowrap）')
  } else {
    fail('副标换行', '缺 .ma-root .stat .sub.sub--wrap 覆盖规则')
  }
} catch (err) {
  fail('数据陈旧与采集失败', String(err && err.message ? err.message : err))
}

console.log('\n[2d3] 决策数据只拉一个字段（不再为了几 KB 搬整份 state）')
try {
  const routesSrc = await readFile(join(root, 'lib/routes.js'), 'utf8')
  const routeOk =
    /if \(sub === 'decisions' && method === 'GET'\)/.test(routesSrc) &&
    /forwardToDaemon\(\{ port: config\.port \}, '\/api\/state\?panel=1'\)/.test(routesSrc) &&
    /Array\.isArray\(state\.decisions\)/.test(routesSrc) &&
    /decisions: pick\(result\.body\)/.test(routesSrc) &&
    /decisions: pick\(db\)/.test(routesSrc)
  if (routeOk) ok('host 新增 GET /api/manage-api/decisions — 取 daemon 全量、只把 decisions 发回来（daemon 挂了直读 db.json）')
  else fail('decisions 路由', 'lib/routes.js 里没找到 decisions 路由或它的两处兜底')

  const partsSrc = await readFile(join(root, 'src/parts/60-decision.js'), 'utf8')
  // 首选 /decisions；老宿主（插件升级了但宿主没重载）没有这条路由，必须有回退，
  // 否则决策页会直接报「未知路由」——0.16.3 首发就踩过这个。
  const primary = /fetchJson\('decisions'\)/.test(partsSrc)
  const fallback = /fetchJson\('state\?full=1'\)/.test(partsSrc) && /return takeFull\(\)/.test(partsSrc)
  if (primary && fallback) {
    ok('决策页首选 /decisions，老宿主 404 时回退 state?full=1')
  } else if (primary) {
    fail('决策页取数', '没有回退：宿主未重载插件时决策页会直接报「未知路由」')
  } else {
    fail('决策页取数', '没改成 fetchJson(\'decisions\')')
  }

  // 除决策页那一处兼容回退外，任何页面都不该再为了某个字段去搬整份 state
  const offenders = []
  for (const name of ['05-overview.js', '10-monitor.js', '20-free.js', '30-gateway.js', '40-benchmark.js', '50-pricing.js', '60-decision.js', '70-probes.js', '80-usage.js']) {
    const src = await readFile(join(root, 'src/parts', name), 'utf8')
    const hits = (src.match(/full=1/g) || []).length
    const budget = name === '60-decision.js' ? 1 : 0
    if (hits > budget) offenders.push(`${name}×${hits}`)
  }
  if (!offenders.length) ok('整份快照只剩决策页那一处兼容回退')
  else fail('仍有页面拉整份 state', offenders.join('、'))
} catch (err) {
  fail('决策数据只拉一个字段', String(err && err.message ? err.message : err))
}

console.log('\n[3k/4] 站点卡与网页端对齐（弹窗 / 呼吸灯 / 拖动 / 分组配色 / 令牌）')
try {
  const monitorSrc = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')

  // 呼吸灯：四档状态灯照抄网页版 loginLightDot（顺序也一致：未登录 → 已失效 → 能自续 → 其余）
  // 另加一档「暂停」：灰灯、不起呼吸——暂停站不采集也不参与选站，此刻的登录态没有意义。
  const dotBody = monitorSrc.slice(
    monitorSrc.indexOf('function monitorLoginDot('),
    monitorSrc.indexOf('function monitorLoginDot(') + 1100
  )
  const clientSrcDot = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const dotOk =
    !!dotBody &&
    /!p\.hasAdminToken/.test(dotBody) &&
    /cls = 'red'/.test(dotBody) &&
    /p\.tokenStatus === 'invalid'/.test(dotBody) &&
    /p\.renewable === 'refresh' \|\| p\.renewable === 'login'/.test(dotBody) &&
    /cls = 'green'/.test(dotBody) &&
    /cls = 'yellow'/.test(dotBody) &&
    /未登录：余额、公告、分组识别、用量核对都不可用/.test(dotBody) &&
    /登录态已失效：余额、公告、分组识别暂时不可用，请重新账号登录/.test(dotBody) &&
    // 暂停 必须判在最前：灰灯优先于任何登录态分支。
    /if \(p\.paused\)/.test(dotBody) &&
    dotBody.indexOf('p.paused') < dotBody.indexOf('!p.hasAdminToken') &&
    /dot login-dot grey/.test(dotBody) &&
    /\.dot\.grey\{background:var\(--faint\)\}/.test(clientSrcDot) &&
    /login-dot\.grey\{animation:none/.test(clientSrcDot) &&
    // 未登录 必须判在 invalid 之前：没有令牌的站 tokenStatus 可能还留着上一次的 invalid，
    // 先判 invalid 就会把「从没登录过」说成「已失效」。
    dotBody.indexOf('!p.hasAdminToken') < dotBody.indexOf("tokenStatus === 'invalid'") &&
    /dot login-dot /.test(dotBody)
  if (dotOk) {
    ok('站点卡头部是四档呼吸灯（另加暂停灰灯，优先且不呼吸）— 判序和文案都同网页端')
  } else {
    fail('呼吸灯', '缺 monitorLoginDot / login-dot class，四档判据、暂停灰灯或文案与网页端 loginLightDot 不一致')
  }

  // 排序：手柄拖动取代 ↑↓，落库走整份 ids
  const dragOk =
    /className: 'prov-pri'/.test(monitorSrc) &&
    /ctx\.startDrag\(id\)/.test(monitorSrc) &&
    /ctx\.dropOn\(id\)/.test(monitorSrc) &&
    /'\/api\/providers\/reorder'/.test(monitorSrc) &&
    /drop-before/.test(monitorSrc) && /drop-after/.test(monitorSrc)
  if (dragOk) ok('拖动排序：按住手柄拖卡片，放下时 POST /api/providers/reorder（↑↓ 只留作键盘替代）')
  else fail('拖动排序', '缺 prov-pri / startDrag / dropOn / reorder 或放置线 class')

  // 跨页与手感：网页端靠 .drop-zone + body.prov-dragging + 靠边自动滚动，分页时别的页卡片不在 DOM 里
  const zoneOk =
    /'放到上一页'/.test(monitorSrc) && /'放到下一页'/.test(monitorSrc) &&
    /className: 'drop-zone' \+ \(zone === dir \? ' active' : ''\)/.test(monitorSrc) &&
    /function monitorScrollerOf\(/.test(monitorSrc) &&
    /var edge = 72/.test(monitorSrc) && /scrollTop \+= 18/.test(monitorSrc) &&
    /function dropOnZone\(dir\)/.test(monitorSrc) &&
    /\? Math\.max\(0, \(pageNow - 1\) \* MONITOR_PAGE_SIZE - 1\)/.test(monitorSrc) &&
    /: Math\.min\(order\.length, pageNow \* MONITOR_PAGE_SIZE\)/.test(monitorSrc)
  if (zoneOk) ok('跨页落点「放到上一页 / 下一页」+ 靠边自动滚动（边缘 72px、每次 18px）')
  else fail('跨页拖拽', '缺 drop-zone 文案 / active 高亮 / monitorScrollerOf / 边缘滚动 / dropOnZone 落点公式')

  // vendor-theme 把网页端的 body.prov-dragging 改写成 .ma-root.prov-dragging，
  // 类挂错节点落点就永远 display:none —— 踩过。
  const hostOk =
    /host\.classList\.add\('prov-dragging'\)/.test(monitorSrc) &&
    /anchor\.closest\('\.ma-root'\)/.test(monitorSrc) &&
    /doc\.addEventListener\('dragover', onDocDragOver, true\)/.test(monitorSrc)
  if (hostOk) ok('拖动状态挂在面板根（.ma-root.prov-dragging），dragover 挂 document 才「拖到哪儿都滚」')
  else fail('拖动状态宿主', '没挂到 .ma-root 或缺 document 级 dragover')

  // 落位后要翻到落位所在页并说清楚落到第几位（网页版 persistOrder 同款），否则跨页拖像没生效
  const persistOk =
    /setPage\(Math\.floor\(pos \/ MONITOR_PAGE_SIZE\) \+ 1\)/.test(monitorSrc) &&
    /已移到第 ' \+ \(pos \+ 1\) \+ ' 位/.test(monitorSrc) &&
    /setPage\(Math\.floor\(target \/ MONITOR_PAGE_SIZE\) \+ 1\)/.test(monitorSrc)
  if (persistOk) ok('落位后自动翻到那一页并提示「已移到第 N 位」')
  else fail('落位提示', '缺 setPage(落位页) 或「已移到第 N 位」文案')

  // 弹窗：单例、Esc 可关、语义化
  const modalOk =
    /function MonitorSiteModal\(/.test(monitorSrc) &&
    /role: 'dialog'/.test(monitorSrc) &&
    /'aria-modal': 'true'/.test(monitorSrc) &&
    /event\.key === 'Escape'/.test(monitorSrc) &&
    /className: 'modal-backdrop'/.test(monitorSrc)
  if (modalOk) ok('站点详情改成网页端同款弹窗（role=dialog + aria-modal + Esc / 点遮罩关闭）')
  else fail('站点弹窗', '缺 MonitorSiteModal / dialog 语义 / Esc / 遮罩')

  // 卡片里不该再留着内联窗格（四个窗格搬进弹窗后只剩 openModal）
  if (!/ctx\.togglePane\(/.test(monitorSrc) && !/var panePair = React\.useState\(\{\}\)/.test(monitorSrc)) {
    ok('四个内联窗格已整体搬走 — 卡片里不再展开 Key / 倍率 / 登录 / 分组表单')
  } else {
    fail('内联窗格残留', '还有 ctx.togglePane 或 panePair 状态')
  }

  // 手填令牌在 0.5 下线（网页版同口径）：卡片上不再有「填写 / 更换」入口，
  // 登录态统一走「账号登录 / 导入登录态」，由刷新令牌自动续期。
  if (!/openModal\(id, 'token'\)/.test(monitorSrc) && !/function MonitorTokenForm\(/.test(monitorSrc)) {
    ok('手填令牌入口已下线 — 登录态统一走「账号登录」，不再让人手贴 Authorization')
  } else {
    fail('令牌按钮', '还留着手填令牌入口（openModal(id, \'token\') 或 MonitorTokenForm）')
  }

  // 编辑入口 + 站点信息四栏
  const formOk =
    /openModal\(id, 'settings'\)/.test(monitorSrc) &&
    /function MonitorSiteForm\(/.test(monitorSrc) &&
    /name: String\(name \|\| ''\)\.trim\(\)/.test(monitorSrc) &&
    /baseUrl: String\(base \|\| ''\)\.trim\(\)/.test(monitorSrc)
  if (formOk) ok('编辑按钮打开「站点信息」（名称 / 网站地址 / API 端点 / 备注）')
  else fail('站点编辑', '缺 prov-edit 入口或 MonitorSiteForm 的四个字段')

  // 分组胶囊配色照网页版 vendorChipClass
  const chipOk =
    /function monitorVendorChip\(/.test(monitorSrc) &&
    /function monitorGroupChipClass\(/.test(monitorSrc) &&
    /vchip-/.test(monitorSrc) &&
    /chipClass: monitorGroupChipClass\(stt\.offers\)/.test(monitorSrc)
  if (chipOk) ok('分组胶囊按模型系列上色（vchip-cn / vchip-openai …），倍率沿用 ratio-tone')
  else fail('分组配色', '缺 monitorVendorChip / monitorGroupChipClass / chipClass 接线')

  // Key 面板要能新增（网页版 [data-pane=keys] 的添加表单）
  if (/writeOp\('POST', '\/api\/credentials'/.test(monitorSrc) && /MonitorKeysPane/.test(monitorSrc)) {
    ok('密钥弹窗能新增 Key（POST /api/credentials，标签 / 密钥 / 分组）')
  } else {
    fail('新增 Key', '缺 MonitorKeysPane 或 POST /api/credentials')
  }

  // 登录成功后就地回显「识别为 X」（原来这一步挂在保存令牌后，令牌入口下线后挪到登录流程）
  if (/KIND_LABEL/.test(monitorSrc) && /识别为 ' \+ label/.test(monitorSrc)) {
    ok('账号登录成功后回显识别到的系别 — 省掉「登录完还得再点一次识别」')
  } else {
    fail('登录后识别', '缺 KIND_LABEL 回显')
  }

  // 分组胶囊的数据源：卡片一度还读 monitorBuildViews 的 groups（只有 key/label/ratio），
  // 渲染 g.name 就成了「未分组」——真实 GUI 里抓到的。必须改读聚合结果，并带上 label / 数值倍率。
  const chipSourceOk =
    /var groups = monitorGroupStatsOf\(ctx\.offers \|\| \[\], id\)/.test(monitorSrc) &&
    !/var groups = view\.groups \|\| \[\]/.test(monitorSrc) &&
    /label: stt\.name \|\| '未分组'/.test(monitorSrc) &&
    /ratio: ratioValue/.test(monitorSrc)
  if (chipSourceOk) ok('分组胶囊读聚合结果（组名 + 数值倍率 + 配色），不会退化成「未分组」')
  else fail('分组胶囊数据源', '仍读 view.groups，或聚合结果缺 label / ratio')

  // 令牌不再是单独一格（用户：令牌组件没存在的必要）：0.5 起手填令牌入口下线，
  // 卡片上只剩 monitorRenewalTile（自动续期徽章 + 到期 + 立即续期/账号登录），tokenNode 不再存在。
  // 网页端 0.5 起续期瓦片并进第三格 tiles（.prov-tiles--3），不再单独占一行 .prov-renew。
  // 拖动手柄仍然要带名次（1/2/3…）。
  const bundleSrc = await readFile(join(root, 'lib/client.js'), 'utf8')
  const tokenTileOk =
    /className: 'prov-tiles prov-tiles--3'[\s\S]{0,1600}?monitorRenewalTile\(p, ctx\)/.test(monitorSrc) &&
    !/tokenNode/.test(monitorSrc) &&
    !/className: 'prov-renew'/.test(monitorSrc) &&
    /rank: index \+ 1/.test(monitorSrc) &&
    !/className: 'prov-tiles prov-tiles--2'/.test(monitorSrc)
  if (tokenTileOk) ok('续期瓦片并进第三格 tiles（未登录/已过期/自动/不续期 + 到期 + 立即续期），手柄带名次')
  else fail('续期行', 'tiles 不是三格、续期瓦片没并进第三格、还残留 tokenNode/.prov-renew，或手柄缺名次')

} catch (err) {
  fail('站点卡与网页端对齐', String(err && err.message ? err.message : err))
}

console.log('\n[3l/4] 弹窗口径与网页端一致（密钥 / 用量核对）')
try {
  const monitorSrc2 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const proxySrc = await readFile(join(root, 'lib/write-proxy.js'), 'utf8')
  const keysAt = monitorSrc2.indexOf("'data-pane': 'keys'")
  const keysSeg = keysAt < 0 ? '' : monitorSrc2.slice(keysAt, keysAt + 3600)

  // 网页版把 API 端点放在密钥面板顶上（整站一份，所有 Key 共用）
  const baseFormOk =
    /'API 端点'/.test(keysSeg) && /function saveBase\(/.test(monitorSrc2) &&
    /整站填一次即可，所有 Key 共用。/.test(keysSeg) &&
    /\{ baseUrl: next \}/.test(monitorSrc2)
  if (baseFormOk) ok('密钥面板顶部有 API 端点输入框，整站共用一份（和网页端 [data-pane=keys] 一样）')
  else fail('API 端点表单', '缺 API 端点输入 / saveBase / 共用提示 / PATCH baseUrl')

  // Key 行：分组胶囊 + N 个模型 + 删除（点胶囊直接切到「应用分组」并预选这把 Key）
  const keyRowOk =
    /ctx\.openModal\(id, 'pick', \{ credentialId: c\.id \}\)/.test(keysSeg) &&
    /offersOf\(c\.id\)\.length \+ ' 个模型'/.test(keysSeg) &&
    /'分组 · ' \+ c\.group : '选分组'/.test(keysSeg)
  if (keyRowOk) ok('Key 行带分组胶囊（点开就切到应用分组、预选这把 Key）+ 模型数 + 删除')
  else fail('Key 行', '缺分组胶囊 / 模型数 / 预选 credentialId')

  // 用量核对：口径照抄网页版 renderUsageCheck —— 上报要减掉缓存再比，短请求不判定
  const usageStart = monitorSrc2.indexOf('/** 用量核对 pane：估算 / 站点账单 / 抽样对账')
  const usageSeg = usageStart < 0 ? '' : monitorSrc2.slice(usageStart, usageStart + 7000)
  const usageOk =
    /var MONITOR_USAGE_MIN_TOKENS = 800/.test(monitorSrc2) &&
    /Math\.max\(0, sample\.reported - cached\)/.test(monitorSrc2) &&
    /'扣费核验'/.test(usageSeg) && /站点全站账单/.test(usageSeg) &&
    /summary\.usageCheck/.test(usageSeg) &&
    /'重新核对'/.test(monitorSrc2) && /'站点原始返回'/.test(usageSeg)
  if (usageOk) ok('用量核对面板摊开「扣费核验 / 网关用量 / 站点账单 / 样本差值 / 原始返回」，口径与网页端一致')
  else fail('用量核对面板', '缺口径常量、扣费核验、站点账单、summary.usageCheck、重新核对或原始返回')

  // 卡片按钮改成开弹窗（之前的实现是点完只 POST，用户看不到结果）
  const usageBtnOk =
    /act\('usage', Icon\('receipt', \{ size: 14 \}\)/.test(monitorSrc2) &&
    /ctx\.openModal\(id, 'usage'\)/.test(monitorSrc2) &&
    !/actPost\('usage'/.test(monitorSrc2)
  if (usageBtnOk) ok('站点卡「用量核对」开弹窗看对账结果，不再点完就沉默')
  else fail('用量核对按钮', '按钮仍是 actPost，或没开弹窗')

  // 回执要靠 summary 传回来：宿主 runWrite 只回 summary，不回 body
  const smallKeysOk = /'usageCheck'/.test(proxySrc) && /'kind'/.test(proxySrc)
  if (smallKeysOk) ok('write 回执带 usageCheck 与 kind（宿主只回 summary，加了才会传到面板）')
  else fail('write 回执', 'SMALL_KEYS 缺 usageCheck / kind')
} catch (err) {
  fail('弹窗口径与网页端一致', String(err && err.message ? err.message : err))
}

console.log('\n[3m/4] 站点页版式：倍率变动 / 同步记录置顶，排名与路由明细下线，告警沉底')
try {
  const monSrc = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')

  const changesOk =
    /function MonitorChangesCard\(props\)/.test(monSrc) &&
    /function monitorRatioPoint\(value\)/.test(monSrc) &&
    /changes: Array.isArray\(monitorData\.changes\) \? monitorData\.changes : \[\]/.test(monSrc) &&
    /第一次同步只记基线，之后才开始比较。/.test(monSrc)
  if (changesOk) ok('站点页有「最近倍率变动」卡 — 读 /api/monitor 的 changes，倍率用 ×0.2 口径而不是金额')
  else fail('最近倍率变动卡', '缺 MonitorChangesCard / monitorRatioPoint / changes 传参 / 空态文案')

  const runsOk =
    /function MonitorRunsCard\(props\)/.test(monSrc) &&
    /runs: Array.isArray\(monitorData\.runs\) \? monitorData\.runs : \[\]/.test(monSrc) &&
    /同步记录/.test(monSrc) && /run\.ok \? '成功' : '失败'/.test(monSrc) && /run\.error/.test(monSrc)
  if (runsOk) ok('站点页有「同步记录」卡 — 时间 / 站点 / 耗时 / 结果，失败行直接给原因')
  else fail('同步记录卡', '缺 MonitorRunsCard / runs 传参 / 成功失败 / error 渲染')

  const removedOk =
    !/MonitorRankingCard/.test(monSrc) && !/MonitorRoutingTable/.test(monSrc) &&
    !/'站点排名'/.test(monSrc) && !/'最近路由明细'/.test(monSrc)
  if (removedOk) ok('站点排名与最近路由明细已下线（组件与标题都不在了）')
  else fail('旧组件未删净', '还有 MonitorRankingCard / MonitorRoutingTable / 站点排名 / 最近路由明细')

  // 顺序：倍率变动 + 公告同排 → 同步记录 → 告警压最底
  const atChanges = monSrc.lastIndexOf('h(MonitorChangesCard')
  const atRuns = monSrc.lastIndexOf('h(MonitorRunsCard')
  const atAlerts = monSrc.lastIndexOf('h(MonitorAlertsCard')
  const orderOk = atChanges > 0 && atRuns > atChanges && atAlerts > atRuns
  if (orderOk) ok('版式顺序：倍率变动与上游公告同排 → 同步记录 → 告警动态沉底')
  else fail('版式顺序', `顺序不对 changes=${atChanges} runs=${atRuns} alerts=${atAlerts}`)

  // 一轮同步失败会写 N 条一模一样的告警，300 条未读里大半是这个；同站点同标题合成一条
  const dedupeOk =
    /function monitorGroupAlerts\(rows\)/.test(monSrc) &&
    /monitorGroupAlerts\(rows\.slice\(0, 40\)\)/.test(monSrc) &&
    /'×' \+ item\.count/.test(monSrc)
  if (dedupeOk) ok('告警按「站点 + 标题」合并，重复次数标 ×N — 不然一轮失败刷满整屏')
  else fail('告警合并', '缺 monitorGroupAlerts / 调用点 / ×N 标记')

  // 站点原始报错里带整段 JSON 或 Cloudflare HTML，原样铺出去会撑爆表格和告警卡
  const truncOk =
    /function monitorRunReason\(error\)/.test(monSrc) && /function monitorShortDetail\(detail\)/.test(monSrc) &&
    /text\.length > 60/.test(monSrc) && /text\.length > 110/.test(monSrc) &&
    /title: a\.detail/.test(monSrc)
  if (truncOk) ok('报错正文掐掉 JSON / HTML 尾巴并截断（完整原文留在 title 里）')
  else fail('报错截断', '缺 monitorRunReason / monitorShortDetail / 截断长度 / title 兜底')

  const clientSrc = await readFile(join(root, 'lib/client.js'), 'utf8')
  const cssOk =
    /\.monitor-feed-count\{/.test(clientSrc) && /\.run-result\{white-space:nowrap\}/.test(clientSrc) &&
    /\.run-reason\{display:inline-block/.test(clientSrc)
  if (cssOk) ok('合并计数与结果列有配套样式（主题里没有这两个类）')
  else fail('配套样式', 'EXTRA_CSS 缺 monitor-feed-count / run-result / run-reason')
} catch (err) {
  fail('站点页版式', String(err && err.message ? err.message : err))
}

console.log('\n[3n/4] 站点卡的暂停 / 恢复按钮')
try {
  const monSrc = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const clientSrc = await readFile(join(root, 'lib/client.js'), 'utf8')

  // 开关按钮的图标必须跟着状态换：原来两种状态都画 ⏸，暂停中的站点上那颗「暂停」其实是恢复。
  const iconOk =
    /function monitorPlayIcon\(size\)/.test(monSrc) &&
    /p\.paused \? monitorPlayIcon\(13\) : monitorPauseIcon\(13\)/.test(monSrc)
  if (iconOk) ok('暂停 / 恢复图标跟着状态换（⏸ 暂停中，▶ 恢复）')
  else fail('暂停按钮图标', '缺 monitorPlayIcon 或没有按 p.paused 选图标')

  // 图标按钮没有文字，读屏只能靠 aria-label；标签跟着状态走就不要 aria-pressed（否则会念成「恢复监控，未按下」）。
  const ariaOk =
    /'aria-label': \(p\.paused \? '恢复监控：' : '暂停监控：'\) \+ name/.test(monSrc) &&
    !/['"]aria-pressed['"]\s*:/.test(monSrc) && /Object\.keys\(extra \|\| \{\}\)\.forEach/.test(monSrc)
  if (ariaOk) ok('图标按钮带 aria-label（含站点名，随状态切换），且不再画蛇添足加 aria-pressed')
  else fail('暂停按钮可访问性', '缺 aria-label / 混入 aria-pressed / iconBtn 不支持 extra')

  // 点下去会发生什么、暂停到底停了哪些事，得写在提示里（网页版 toast 同款口径）。
  const noticeOk =
    /'」已暂停：不进比价、决策、探针和同步，随时可恢复'/.test(monSrc) &&
    /'」已恢复：重新接请求、跑探针、进比价'/.test(monSrc) &&
    /暂停监控：不接新请求、不探针、不进比价/.test(monSrc)
  if (noticeOk) ok('提示说清暂停停掉了哪些事（比价 / 决策 / 探针 / 同步）')
  else fail('暂停提示文案', '缺「暂停停掉什么」或「恢复后重新接什么」')

  // 19px 见方、紧挨删除键 → 点错代价是全站停采或直接删站。放到 22px（26px 会挤掉站点名，
  // 见下面 [3q/4] 那条），删除再让开一点。
  const hitOk =
    /\.prov-card \.prov-head-right \.icon-btn\{width:22px;height:22px/.test(clientSrc) &&
    /\.prov-card \.prov-head-right \.prov-del-icon\{margin-left:2px\}/.test(clientSrc) &&
    /\.prov-card \.icon-btn\.prov-pause\.is-off\{color:var\(--warn-strong\)/.test(clientSrc)
  if (hitOk) ok('卡片右上按钮 22px 命中区 + 删除键让开一格 + 恢复态有警示底色')
  else fail('按钮命中区', '缺 22px 命中区 / 删除让位 / 恢复态配色')
} catch (err) {
  fail('暂停按钮', String(err && err.message ? err.message : err))
}

console.log('\n[3o/4] 接入页「最近请求」表')
try {
  const gwSrc = await readFile(join(root, 'src/parts/30-gateway.js'), 'utf8')
  const clientSrc = await readFile(join(root, 'lib/client.js'), 'utf8')

  // daemon 的 usage 是 OpenAI 字段（prompt_tokens / completion_tokens / total_tokens），
  // 原来只读 Anthropic 的 input / output，于是 token 整列都是「—」。
  const tokenOk =
    /usage\.total_tokens/.test(gwSrc) && /usage\.prompt_tokens/.test(gwSrc) &&
    /usage\.completion_tokens/.test(gwSrc) && /gatewayTokens\(prompt\)/.test(gwSrc) &&
    !/\(Number\(usage\.input\) \|\| 0\) \+ \(Number\(usage\.output\) \|\| 0\)/.test(gwSrc)
  if (tokenOk) ok('token 按 OpenAI 字段求和（total_tokens 优先，回退 prompt + completion），hover 给 prompt/completion/缓存命中')
  else fail('token 口径', '还在读 usage.input / usage.output，或没读 total_tokens')

  // 「选中站点」只画了分组胶囊，看不出是哪家站的；现在站点名和分组两段都给。
  const pickOk =
    /'站点 \/ 分组'/.test(gwSrc) && /className: 'gw-pick'/.test(gwSrc) &&
    /className: 'gw-pick-site'/.test(gwSrc) && /className: 'gw-pick-sep'/.test(gwSrc) &&
    gwSrc.indexOf('gw-pick-site') < gwSrc.indexOf('gatewayGroupChip(offers, row.chosenProviderId')
  if (pickOk) ok('「站点 / 分组」两段都渲染（站点名 → 分组胶囊），列名同步改掉')
  else fail('站点 / 分组', '只有分组胶囊，或缺站点名 / 分隔符 / 列名')

  // 原来 h3 塞在 table-wrap 里 + 一行 .group-head「路由决策 37 / 40 成功」，像残留的分区标签。
  const headOk =
    /h\('div', \{ className: 'card' \}/.test(gwSrc) &&
    /h\('div', \{ className: 'card-head' \}/.test(gwSrc) &&
    /最近请求/.test(gwSrc) && /成功 ' \+ okCount \+ ' \/ ' \+ routing\.length/.test(gwSrc)
  const strayOk = !/className: 'group-head' \}, '路由决策'/.test(gwSrc) &&
    !/className: 'section-title' \}, '最近请求'/.test(gwSrc)
  if (headOk && strayOk) ok('「最近请求」用正经卡片头（标题 + 条数/成功率），不再有孤零零的 .group-head 分区标签')
  else fail('最近请求标头', '缺 card / card-head / meta，或 group-head 没拆掉')

  const cssOk = /\.gw-pick\{display:inline-flex/.test(clientSrc) &&
    /\.gw-pick-site\{color:var\(--text\)/.test(clientSrc) && /\.gw-pick-sep\{color:var\(--faint\)\}/.test(clientSrc)
  if (cssOk) ok('站点 / 分组两段有配套间距与省略样式')
  else fail('站点 / 分组样式', 'EXTRA_CSS 缺 gw-pick / gw-pick-site / gw-pick-sep')

  // 失败行只说「失败」等于把排查推给控制台：要写清是哪家站、什么原因、试了几家，
  // 以及「失败是网关自己拦的」和「站点真的挂了」的区别（老 daemon 没有 failures 也要能渲染）
  const outcomeOk =
    /function gatewayOutcomeCell\(row\)/.test(gwSrc) &&
    /row\.failures/.test(gwSrc) && /gatewayBlocked/.test(gwSrc) && /request-scoped/.test(gwSrc) &&
    /这条日志是旧版本记的/.test(gwSrc) &&
    /outcome === 'ok-cut'/.test(gwSrc) && /已交付 · 客户端先关/.test(gwSrc) &&
    /outcome === 'client-aborted'/.test(gwSrc) && /'取消'/.test(gwSrc)
  if (outcomeOk) ok('失败行写清失败原因（站点 + 原因 + 试了几家 + 是否网关拦下），断流四态 + 老日志兜底')
  else fail('失败行原因', 'gatewayOutcomeCell 缺 failures / gatewayBlocked / request-scoped / 老日志兜底')

  // daemon 的 /api/state 已经按时间倒序（server.js: `(db.routing || []).slice(-40).reverse()`）。
  // 客户端以前又 reverse 了一次，于是「最近请求」把最老的排在最上面、新请求沉到底部
  // （滚动区外），表现就是「数据不是最新的、点刷新没反应」。现在显式按 ts 倒序，不依赖上游顺序。
  const orderOk =
    !/routing\.slice\(\)\.reverse\(\)/.test(gwSrc) &&
    /var recent = routing/.test(gwSrc) &&
    /\.sort\(function \(a, b\) \{/.test(gwSrc) &&
    /newestText/.test(gwSrc) && /gatewayClock\(recent\[0\]\.ts\)/.test(gwSrc)
  if (orderOk) ok('「最近请求」不再二次 reverse：显式按时间倒序，表头给出「最新 HH:MM:SS」')
  else fail('最近请求排序', '还在 routing.slice().reverse()，或没有按 ts 排序 / 最新时间锚点')
} catch (err) {
  fail('最近请求表', String(err && err.message ? err.message : err))
}

console.log('\n[3p/4] 免费页的配额输入')
try {
  const freeSrc = await readFile(join(root, 'src/parts/20-free.js'), 'utf8')

  // 根因：<input type=number> 不支持 select()/selectionStart，光标停在「1」后面敲 0 变成「10」，
  // 于是「从 1 改回 0」根本敲不出来。改成 text + 聚焦全选。
  const inputOk =
    /type: 'text', inputMode: 'numeric'/.test(freeSrc) &&
    !/type: 'number', min: 0, defaultValue/.test(freeSrc) &&
    /onFocus: function \(event\) \{ event\.target\.select\(\) \}/.test(freeSrc)
  if (inputOk) ok('配额输入框用 text + 聚焦全选：光标不会把「1」养成「10」')
  else fail('配额输入框', '还是 type=number（select 无效），或没有 onFocus 全选')

  // 只有 blur 提交时，敲完不点别处就等于没改；回车 / Esc 补上。
  const keysOk =
    /event\.key === 'Enter'/.test(freeSrc) && /event\.key === 'Escape'/.test(freeSrc) &&
    /event\.target\.blur\(\)/.test(freeSrc)
  if (keysOk) ok('回车提交、Esc 还原：不用非得点到别处才生效')
  else fail('配额快捷键', '缺 Enter 提交或 Escape 还原')

  // 0 是合法上限（停用），清空才是「不限量」；非法值 / 写失败都要把输入框改回原值。
  const guardOk =
    /Math\.round\(limit\) !== limit/.test(freeSrc) && /var revert = function/.test(freeSrc) &&
    /fail\(res && res\.error\)/.test(freeSrc) && /}, fail\)/.test(freeSrc)
  if (guardOk) ok('只收「不小于 0 的整数」；非法值或写失败会把输入框改回原值')
  else fail('配额校验', '缺整数校验 / revert / 失败回调')

  // limit<=0 原来画成「0/0 次 + 满格灰条」，看着像坏了；现在明说「已停用」。
  const offOk =
    /if \(q\.limit <= 0\)/.test(freeSrc) && /'停用中'/.test(freeSrc) &&
    !/var ratio = q\.limit > 0 \? Math\.min\(1, q\.used \/ q\.limit\) : 1/.test(freeSrc)
  if (offOk) ok('上限 0 渲染成「停用中」的中性设置值，不再假装是「用完了」的满格灰条')
  else fail('上限 0 的渲染', '还在画 0/0 满格灰条，或没有「已停用」')

  // 服务端只会给 exhausted；主动停用要说人话，别和「额度用完了」混一起。
  const gateOk = /code: 'disabled', label: '已停用'/.test(freeSrc) &&
    /judged\.quota\.limit <= 0/.test(freeSrc)
  if (gateOk) ok('状态列把「上限 0」说成「已停用」，不沿用服务端的「额度用尽」')
  else fail('停用状态文案', 'limit 0 仍显示额度用尽')

  // 「不限」和「已停用」是两件事：读配额时 limit 不能被当成 falsy 抹掉。
  const readOk = /if \(!raw \|\| typeof raw !== 'object'\) return null/.test(freeSrc) &&
    /var limit = Number\(raw\.limit\)/.test(freeSrc) && /if \(!isFinite\(limit\)\) return null/.test(freeSrc)
  if (readOk) ok('「不限量」(null) 与「上限 0」(停用) 分成两种状态，不靠 falsy 判断')
  else fail('配额读取', 'limit 0 可能被当成「没有配额」')
} catch (err) {
  fail('免费页配额输入', String(err && err.message ? err.message : err))
}

console.log('\n[3q/4] 站点卡表头：按钮收紧、名字优先')
try {
  const clientSrc2 = await readFile(join(root, 'lib/client.js'), 'utf8')

  // 26px 命中区在 347px 宽的卡上要吃掉 135px，站点名被挤成 0～7px（用户：一点都看不到了）。
  // 折中成 22px + 2px 间距，右边整簇降到 ~107px。
  const btnOk =
    /\.prov-head-right \.icon-btn\{width:22px;height:22px/.test(clientSrc2) &&
    /\.prov-head-right\{gap:2px\}/.test(clientSrc2) &&
    !/\.prov-head-right \.icon-btn\{width:26px/.test(clientSrc2)
  if (btnOk) ok('卡片右上三颗按钮收成 22px + 2px 间距，把宽度让给站点名')
  else fail('卡片右上按钮', '还是 26px 宽命中区，或没有 2px 间距')

  // 名字按内容占位（flex:0 1 auto）而不是抢满整行：这样「打开站点」外链紧贴名字右侧，
  // 不会飘到卡片中间（用户：按钮为什么没贴着站点名）。也不给 min-width 下限——
  // 2026-11-30 用户又指「秋」这类短名字后面会空出 4.2em 的死区，图标像停在半空。
  // 徽标 flex:none 不参与让位，真放不下时只裁名字（theme 里有 ellipsis），与网页版一致。
  const nameOk =
    /\.prov-id\{flex:1 1 auto;min-width:0;overflow:hidden/.test(clientSrc2) &&
    /\.prov-id b\{flex:0 1 auto;max-width:320px\}/.test(clientSrc2) &&
    !/\.prov-id b\{flex:0 1 auto;min-width/.test(clientSrc2)
  if (nameOk) ok('站点名按内容占位：外链紧贴名字，短名字不再留 4.2em 死区')
  else fail('站点名优先级', '名字抢满整行（外链飘走），或还留着 min-width 让短名字后面空一块')

  // 徽标不许抢空间，并且缩一点，347px 的卡上才放得下「类型 + 免费 N + 已暂停」三枚。
  const badgeOk =
    /\.prov-id>\.badge\{flex:none;font-size:10px/.test(clientSrc2) &&
    /\.prov-id>\.login-dot,\.ma-root \.prov-card \.prov-id>\.prov-open\{flex:none\}/.test(clientSrc2)
  if (badgeOk) ok('徽标 / 呼吸灯 / 外链都不参与抢宽度，徽标字号收到 10px')
  else fail('徽标布局', '徽标还会跟名字抢宽度，或没缩小字号')
} catch (err) {
  fail('站点卡表头', String(err && err.message ? err.message : err))
}

console.log('\n[3r/4] 清空配额要真的能清空')
try {
  const freeSrc2 = await readFile(join(root, 'src/parts/20-free.js'), 'utf8')
  const daemonSrc = await readFile(join(root, 'lib/daemon.js'), 'utf8')
  const clientSrc3 = await readFile(join(root, 'lib/client.js'), 'utf8')

  // daemon 的清空判定是 `ctx.body?.quota ?? ctx.body ?? null`：只有整个 body 是 null 才会走 clearing。
  // 发 {quota:null} 会被当成「配额 = 这个对象」，normalize 失败 → 报「配额需要包含一个不小于 0 的上限」。
  const payloadOk = /var payload = quota === null \? null : \{ quota: quota \}/.test(freeSrc2)
  if (payloadOk) ok('清空配额时 payload 发 null（不是 {quota:null}），才会命中 daemon 的 clearing 分支')
  else fail('清空配额 payload', '取消配额时仍然发 {quota:null}')

  // 但两处默认值折叠会把 null 变回 {}：`payload || {}` / `payload ?? {}`。
  const clientOk = /payload: payload === undefined \? \{\} : payload/.test(clientSrc3) &&
    !/payload: payload \|\| \{\}/.test(clientSrc3)
  if (clientOk) ok('客户端 writeOp 不再把显式 null 折成 {}')
  else fail('writeOp payload', '仍是 payload || {}，null 会被折成 {}')

  const daemonOk = /JSON\.stringify\(payload === undefined \? \{\} : payload\)/.test(daemonSrc) &&
    !/JSON\.stringify\(payload \?\? \{\}\)/.test(daemonSrc)
  if (daemonOk) ok('宿主转发的 body 也不再折叠 null（发成字面量 null）')
  else fail('daemonSend body', '仍是 payload ?? {}，null 会被折成 {}')
} catch (err) {
  fail('清空配额', String(err && err.message ? err.message : err))
}

console.log('\n[3s/4] 登录「系别识别不出」的确认流程')
try {
  const monSrc2 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const daemonSrc2 = await readFile(join(root, 'lib/daemon.js'), 'utf8')

  // 宿主面板里 window.confirm 会被吞掉：用户只看到一行红字、没有按钮，流程直接断在 409。
  const noNativeConfirm = !/window\.confirm\s*\?/.test(monSrc2) && !/window\.confirm\(/.test(monSrc2)
  if (noNativeConfirm) ok('不再用 window.confirm 做确认（宿主面板里它不弹，用户会卡在没有按钮的死路上）')
  else fail('原生确认框', '仍在用 window.confirm')

  // 409 needConfirm → 行内确认条（继续 / 取消），点「继续」才带 confirmUnknown 重发。
  const barOk =
    /var needPair = React\.useState\(null\)/.test(monSrc2) &&
    /role: 'alertdialog'/.test(monSrc2) &&
    /function confirmProceed\(\)/.test(monSrc2) &&
    /confirmUnknown: true,/.test(monSrc2) &&
    /setNeedConfirm\(\{ message: errText\(res\.error\) \}\)/.test(monSrc2)
  if (barOk) ok('409 needConfirm 亮出行内确认条（继续尝试两种协议 / 取消），点继续才重发 confirmUnknown')
  else fail('确认条', '缺 needConfirm 状态、alertdialog、confirmProceed 或 confirmUnknown 重发')

  // 取消要留下痕迹，别让人以为点了没反应。
  const cancelOk = /已取消：没有向站点发送登录试探。/.test(monSrc2)
  if (cancelOk) ok('点「取消」会写明「没有向站点发送登录试探」')
  else fail('取消提示', '取消后没有任何反馈文案')

  // 宿主 daemonSend 只透传 body.error 字符串会丢掉 needConfirm 这个标志位，面板永远收不到信号。
  const passOk =
    /Object\.assign\(\{\}, body, \{ message: message \}\)/.test(daemonSrc2) &&
    /needConfirm/.test(daemonSrc2)
  if (passOk) ok('宿主把 daemon 的错误体原样透传（needConfirm 等附加字段不再被摘掉）')
  else fail('needConfirm 透传', 'daemonSend 仍只返回 body.error 字符串')
} catch (err) {
  fail('登录确认流程', String(err && err.message ? err.message : err))
}

console.log('\n[3t/4] 面板自己的确认条（window.confirm 在这个宿主里不弹）')
try {
  const monSrc3 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const clientSrc4 = await readFile(join(root, 'lib/client.js'), 'utf8')

  const askOk =
    /function askConfirm\(text, run\)/.test(monSrc3) &&
    /askConfirm: askConfirm,/.test(monSrc3) &&
    /typeof ctx\.askConfirm !== 'function'/.test(monSrc3) &&
    /ctx\.askConfirm\('删除 Key/.test(monSrc3) &&
    /ctx\.askConfirm\('把这个站所有自定义倍率/.test(monSrc3)
  if (askOk) ok('删除站点 / 删除 Key / 恢复倍率都改走 ctx.askConfirm（不再依赖原生 confirm）')
  else fail('确认动作接入', '还有危险动作没接 askConfirm')

  const layerOk =
    /className: 'ma-ask-layer'/.test(monSrc3) && /className: 'ma-ask-bar'/.test(monSrc3) &&
    /'aria-label': '确认操作'/.test(monSrc3) && /}, '确认'\)/.test(monSrc3) && /}, '取消'\)/.test(monSrc3)
  if (layerOk) ok('确认条有遮罩层 + 确认/取消两个按钮 + alertdialog 语义')
  else fail('确认条渲染', '缺遮罩层或按钮')

  // 12 秒没人点就自动收起，别让确认条一直挡着页面
  const timeoutOk = /setTimeout\(function \(\) \{ setAsk\(null\) \}, 12000\)/.test(monSrc3)
  if (timeoutOk) ok('确认条 12 秒没人理会会自动收起（且不执行任何动作）')
  else fail('确认条超时', '没有自动收起逻辑')

  const cssOk2 = /\.ma-ask-layer\{position:fixed/.test(clientSrc4) &&
    /\.ma-ask-bar\{width:min\(460px/.test(clientSrc4) &&
    /\.ma-confirm-bar\{margin:12px 0 0/.test(clientSrc4)
  if (cssOk2) ok('确认条与登录行内提示都有配套样式')
  else fail('确认条样式', 'EXTRA_CSS 缺 ma-ask-layer / ma-ask-bar / ma-confirm-bar')
} catch (err) {
  fail('确认条', String(err && err.message ? err.message : err))
}

// ── 四页与网页版对齐（2026-11-26）────────────────────────────────────
try {
  const monSrc5 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const pricingSrc5 = await readFile(join(root, 'src/parts/50-pricing.js'), 'utf8')
  const benchSrc5 = await readFile(join(root, 'src/parts/40-benchmark.js'), 'utf8')
  const probeSrc5 = await readFile(join(root, 'src/parts/70-probes.js'), 'utf8')

  const sessionOk =
    /session-import/.test(monSrc5) &&
    /导入登录响应/.test(monSrc5) &&
    /syncAfterAuth/.test(monSrc5) &&
    /立即续期/.test(monSrc5) &&
    /chip-name/.test(monSrc5)
  if (sessionOk) ok('站点页：登录响应导入、令牌续期、分组名单独截断都在')
  else fail('站点页对齐', '缺 session-import / 导入登录响应 / 立即续期 / chip-name')

  const pricingOk =
    /pricingCacheHitTitle/.test(pricingSrc5) &&
    !/· 按次行 \/次/.test(pricingSrc5) &&
    !/type: 'number',\s*\n\s*step: '0.001',\s*\n\s*placeholder: '—',\s*\n\s*defaultValue: pricingNumberValue\(row\.inPrice\)/.test(pricingSrc5) &&
    /row.currency === 'CNY' \? 'CNY' : 'USD',\s*\n\s*\s*\}\s*,?\s*\n?/.test(pricingSrc5) === false
  if (pricingOk) ok('比价页：缓存命中率带明细、综合成本副行去掉「按次行 /次」、已定价行不再可编辑')
  else fail('比价页对齐', '仍留着 /次 副行或可编辑输入框')

  const benchOk =
    /benchUsageCell/.test(benchSrc5) &&
    /colSpan: 7/.test(benchSrc5) &&
    /缺输出价/.test(benchSrc5) &&
    /新增基准价/.test(benchSrc5) &&
    /该站已填价（覆盖）/.test(benchSrc5) &&
    !/label', null, '显示币种'/.test(benchSrc5)
  if (benchOk) ok('基准价页：有「引用」列、缺输出价提示、模式导入与新增入口，去掉重复的显示币种开关')
  else fail('基准价页对齐', '缺引用列/缺输出价/新增入口/显示币种未删')

  const probeOk =
    /probesIntegrityFormula/.test(probeSrc5) &&
    /计费异常：扣掉缓存命中后/.test(probeSrc5) &&
    /缓存数据可疑/.test(probeSrc5) &&
    !/×0\.5 \+ 未截断/.test(probeSrc5)
  if (probeOk) ok('探针页：完整性按有证据项归一、计费与缓存判据与网页一致')
  else fail('探针页对齐', '完整性仍写死权重或缺计费/缓存判据')
} catch (err) {
  fail('四页对齐', String(err && err.message ? err.message : err))
}

// ── 三页骨架按网页版 0.5 重排（2026-11-27）──────────────────────────
try {
  const monSrc7 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const pricingSrc7 = await readFile(join(root, 'src/parts/50-pricing.js'), 'utf8')
  const decSrc7 = await readFile(join(root, 'src/parts/60-decision.js'), 'utf8')

  const decOk =
    /DECISION_ORDER_REASON_LABEL/.test(decSrc7) &&
    /function decisionSortValue\(/.test(decSrc7) &&
    /function decisionSortCell\(/.test(decSrc7) &&
    /function decisionHitCell\(/.test(decSrc7) &&
    /'首字TTFS'/.test(decSrc7) && /'输出速度TPS'/.test(decSrc7) &&
    /'排序键'/.test(decSrc7) && /'命中率'/.test(decSrc7) &&
    /className: 'toolbar'/.test(decSrc7) && /inline: true/.test(decSrc7) &&
    !/'有效成本'/.test(decSrc7) && !/'分组'/.test(decSrc7)
  if (decOk) ok('决策页九列：# / 站点 / 首字TTFS / 输出速度TPS / 价格 / 质量 / 排序键 / 命中率 / 状态，工具条并成一行')
  else fail('决策页九列', '列没按网页端排，或缺排序键/命中率列、分组或有效成本列还占着位置、工具条没合并')

  const pricingOk7 =
    /h\('th', null, '上游模型名'\)/.test(pricingSrc7) &&
    !/'币种 \/ 单位'/.test(pricingSrc7) &&
    !/h\('th', null, '首字'\)/.test(pricingSrc7) &&
    /'综合成本'/.test(pricingSrc7)
  if (pricingOk7) ok('比价页九列：站点 / 上游模型名 / 缓存 / 分组 / 输入价 / 输出价 / 倍率 / 综合成本 / 价差')
  else fail('比价页九列', '币种/单位或首字列还在，或综合成本列丢了')

  const monOk7 =
    /'prov-tiles prov-tiles--3'/.test(monSrc7) &&
    !/'prov-renew'/.test(monSrc7) &&
    /MonitorSyncPane/.test(monSrc7) &&
    /'同步详情'/.test(monSrc7)
  if (monOk7) ok('站点页三格 tiles（阈值·状态｜充值汇率｜自动续期）+ 同步详情回执窗格')
  else fail('站点页三格', '续期瓦片没并进第三格，或同步详情窗格没接上')
} catch (err) {
  fail('三页骨架对齐', String(err && err.message ? err.message : err))
}

// ── 站点卡瓦片细节按网页端 0.5 收口（2026-11-27 反馈：阈值双 ¥ / 续期说明太长 / 分组没倍率 / 名字不截断）
try {
  const monA = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const shellA = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const gwA = await readFile(join(root, 'src/parts/30-gateway.js'), 'utf8')

  const currencyOk = /monitorMoney\(limit\) \+ ' · '/.test(monA) && !/'¥' \+ monitorMoney/.test(monA)
  if (currencyOk) ok('阈值瓦片只出现一次币种符号（monitorMoney 已经含 priceSym）')
  else fail('阈值瓦片币种', '阈值前面又手写了一个 ¥，瓦片里会显示 ¥¥10.00')

  const renewOk =
    /className: 'k', title: hint/.test(monA) &&
    /className: 'of'/.test(monA) &&
    !/className: 'hint'[\s\S]{0,90}?title: hint/.test(monA) &&
    /String\(p\.tokenRenewError\)\.slice\(0, 16\)/.test(monA)
  if (renewOk) ok('自动续期瓦片只留徽章 + 到期日 + 一个按钮，续期说明只进 k 的 title')
  else fail('自动续期瓦片', '续期说明又渲染成一整句话，瓦片会被撑成两行')

  const tagOk =
    /function monitorGroupChipTag/.test(monA) &&
    /monitorGroupChipTag\(chipOffers, g\)/.test(monA) &&
    !/g\.tag \|\| null/.test(monA)
  if (tagOk) ok('分组胶囊带倍率标签（混合 / ×N / 免费 / 手填价 / 未落价）')
  else fail('分组胶囊倍率', '倍率标签还在等 g.tag，是一段永远不渲染的死代码')

  const truncOk =
    /\.ma-root \.group-name,\.ma-root \.group-chip \.chip-name,\.ma-root \.gtag\{/.test(shellA) &&
    /--gn-max,150px\)!important/.test(shellA) &&
    /chip-name group-name/.test(monA) &&
    /className: 'group-name'/.test(gwA)
  if (truncOk) ok('分组名全局截断（统一 .group-name，容器只给 --gn-max）')
  else fail('分组名截断', '全局 .group-name 规则没进壳的 EXTRA_CSS，或网关页还直接吐裸文字')
} catch (err) {
  fail('站点卡瓦片细节', String(err && err.message ? err.message : err))
}

// ── 站点/登录/决策侧重/分组配色按网页版重排（2026-11-26）──────────────
try {
  const monSrc6 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const pricingSrc6 = await readFile(join(root, 'src/parts/50-pricing.js'), 'utf8')
  const decSrc6 = await readFile(join(root, 'src/parts/60-decision.js'), 'utf8')
  const probeSrc6 = await readFile(join(root, 'src/parts/70-probes.js'), 'utf8')
  const gwSrc6 = await readFile(join(root, 'src/parts/30-gateway.js'), 'utf8')
  const clientSrc6 = await readFile(join(root, 'lib', 'client.js'), 'utf8')

  const nameOk =
    /flex:0 1 auto;max-width:320px/.test(clientSrc6) &&
    !/flex:0 1 auto;min-width:4\.2em/.test(clientSrc6) &&
    /className: 'prov-tiles prov-tiles--3'/.test(monSrc6) &&
    !/className: 'prov-tiles prov-tiles--2'/.test(monSrc6) &&
    !/className: 'prov-renew'/.test(monSrc6)
  if (nameOk) ok('站点名按内容占位（外链紧贴名字），续期瓦片并进三格 tiles')
  else fail('站点名与令牌行', '名字仍撑满整行，或续期瓦片还没并进 .prov-tiles--3 / 仍留着 .prov-renew')

  const loginOk =
    /点这里导入登录响应/.test(monSrc6) &&
    /needSessionImport/.test(monSrc6) &&
    /showSession/.test(monSrc6)
  if (loginOk) ok('登录页只在站点要人机验证时才展开「导入登录响应」')
  else fail('登录页重排', '导入区还是常驻，或没读 needSessionImport')

  const toggleOk = /toggleGroups/.test(monSrc6) && /ghost tiny/.test(monSrc6)
  if (toggleOk) ok('「N 个分组」右侧有独立的收起/展开按钮')
  else fail('分组收缩按钮', '仍是第 7 个胶囊兼任开关')

  const modeOk =
    !/h\('th', null, '模式'\)/.test(pricingSrc6) &&
    !/seg-mini/.test(pricingSrc6) &&
    /pricingGroupChipClass\(ctx\.offers/.test(pricingSrc6)
  if (modeOk) ok('比价页删掉模式列，分组徽章走全局配色函数')
  else fail('比价页模式列', '模式列/seg-mini 还在，或分组配色仍只看免费池')

  const chipOk =
    /pricingGroupChipClass/.test(decSrc6) &&
    /pricingGroupChipClass/.test(probeSrc6) &&
    /monitorGroupChipClass/.test(gwSrc6) &&
    /keys\.length === 1/.test(monSrc6)
  if (chipOk) ok('决策/探针/网关页分组徽章与站点卡同一套配色（全 cn 也上色）')
  else fail('分组配色全局化', '有页面还在自算颜色')

  const expOk = /probesExperienceLine/.test(probeSrc6) && /体验分/.test(probeSrc6)
  if (expOk) ok('探针详情写明体验分怎么算（首字 × 速度，按同模型中位）')
  else fail('探针详情体验分', '详情里没有体验分行')

  const decModeOk = /DecisionModeSwitch/.test(decSrc6) && /决策侧重/.test(decSrc6) && /decisionMode/.test(decSrc6)
  if (decModeOk) ok('决策页有「决策侧重」三档开关，档位表读 decisionModes')
  else fail('决策侧重', '缺开关或没读 decisionModes')

  // 面板里的档位必须只重排本页：写 settings.decisionMode 会把网页端和网关一起改掉
  const decModeLocalOk =
    /decisionViewMode/.test(decSrc6) &&
    /function decisionCandidatesForPanel/.test(decSrc6) &&
    !/'\/api\/settings', \{ decisionMode/.test(decSrc6) &&
    /只影响这张表/.test(decSrc6)
  if (decModeLocalOk) ok('决策侧重只重排本页（不写 settings.decisionMode，点了立刻生效）')
  else fail('决策侧重面板内生效', '又在写 settings.decisionMode，或没本地重排')

  // 0.6.0：排序口径是服务端设置 settings.costBasis——页面怎么排，网关就按同一口径选站；
  // 时段读 decision.slot（后端已经按它算好谷价那一套），不要前端自己猜。
  const decBasisOk =
    /settings\.costBasis/.test(decSrc6) &&
    /PATCH', '\/api\/settings', \{ costBasis/.test(decSrc6) &&
    /decision\.slot/.test(decSrc6)
  if (decBasisOk) ok('决策页排序口径读 settings.costBasis 并写回，时段读 decision.slot')
  else fail('决策页排序口径', '没读 settings.costBasis / 没写回 / 没读 decision.slot')

  const priceSrc5 = await readFile(join(root, 'src/parts/50-pricing.js'), 'utf8')
  const measuredOk =
    /pricingMeasuredCell/.test(priceSrc5) && /measuredCnyPerMtok/.test(priceSrc5) && /ratioIn/.test(priceSrc5)
  if (measuredOk) ok('比价页有实测成本列，倍率优先用后端算出的 ratioIn')
  else fail('比价页实测成本', '缺实测成本列或没读 ratioIn')

  const usageSrc8 = await readFile(join(root, 'src/parts/80-usage.js'), 'utf8')
  const rangesOk = /usageRanges/.test(usageSrc8) && /近 7 天/.test(usageSrc8) && /近 30 天/.test(usageSrc8)
  if (rangesOk) ok('用量页三档区间读 state.usageRanges（今天 / 近 7 天 / 近 30 天）')
  else fail('用量页三档', '没读 usageRanges 或缺档位')

  const gwSrc3 = await readFile(join(root, 'src/parts/30-gateway.js'), 'utf8')
  const dialectOk = /Anthropic/.test(gwSrc3) && /Gemini/.test(gwSrc3) && /v1\/messages/.test(gwSrc3)
  if (dialectOk) ok('接入页有 Anthropic / Gemini 入口与 /v1/messages 说明')
  else fail('接入页方言入口', '缺 Anthropic / Gemini 入口')

  // 站点卡价目表窗格：路径不能带 /api（fetchJson 会拼 api/manage-api/<path>），
  // 且宿主必须注册 price-list 透传，否则点「读取价目表」必然 404。
  const monSrc10 = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const routesSrc = await readFile(join(root, 'lib/routes.js'), 'utf8')
  const priceListOk =
    /fetchJson\('providers\/' \+ encodeURIComponent\(p\.id\) \+ '\/price-list'\)/.test(monSrc10) &&
    !/fetchJson\('\/api\/providers\//.test(monSrc10) &&
    /providers\\\/\[\\w-\]\+\\\/price-list/.test(routesSrc)
  if (priceListOk) ok('价目表窗格走宿主透传的 price-list，路径不带 /api 前缀')
  else fail('价目表透传', '前端路径带 /api，或 lib/routes.js 没有 price-list 路由')

  // 监控页的 ctx 没有 setBusy/setMsg：改价必须用本窗格自己的保存函数，
  // 直接调比价页的 pricingSaveOffer 会抛 TypeError。
  const monitorSaveOk = /function saveOffer\(/.test(monSrc10) && !/pricingSaveOffer\(ctx/.test(monSrc10)
  if (monitorSaveOk) ok('监控页改价走自己的 saveOffer（不借用比价页的 ctx 契约）')
  else fail('监控页改价', '仍在用 pricingSaveOffer(ctx)，监控 ctx 没有 setBusy/setMsg')

  // 站点卡动作与网页端对齐：网页版 0.5 已把「分组倍率」「价目表」并成「分组与价格」。
  const siteActionsOk =
    /act\('groups'/.test(monSrc10) &&
    /'分组与价格'/.test(monSrc10) &&
    !/act\('rates'/.test(monSrc10) &&
    !/act\('prices'/.test(monSrc10) &&
    /pane === 'groups'/.test(monSrc10)
  if (siteActionsOk) ok('站点卡只留「分组与价格」一个入口（分组倍率 + 价目表已合并）')
  else fail('站点卡分组与价格入口', '仍有独立的 rates / prices 按钮，或缺 groups 窗格')

  // 决策页说明默认收起：一屏半的解释常驻会把表格推下首屏（网页版 dec-notes-toggle 同款）。
  const decSrc = await readFile(join(root, 'src/parts/60-decision.js'), 'utf8')
  const notesOk = /dec-notes-toggle/.test(decSrc) && /排序规则与口径说明/.test(decSrc) && /notesOpen/.test(decSrc)
  if (notesOk) ok('决策页「排序规则与口径说明」可折叠（默认收起）')
  else fail('决策页说明折叠', '缺少 dec-notes-toggle 或默认展开')

  // 运行时版本：runtimeDir 指向开发仓库（没有 runtime.json）时退回 package.json，
  // 否则顶栏显示「运行时 版本未知」。
  const idxSrc = await readFile(join(root, 'lib/index.js'), 'utf8')
  const runtimeVersionOk = /runtimeManifest\(runtime\.dir\)/.test(idxSrc) && /package\.json/.test(idxSrc)
  if (runtimeVersionOk) ok('运行时版本缺清单时退回 package.json（不再显示「版本未知」）')
  else fail('运行时版本回退', '只读 runtime.json，开发仓库会显示版本未知')
} catch (err) {
  fail('网页版重排对齐', String(err && err.message ? err.message : err))
}

// ── 内嵌运行时：只装插件也应该能用（2026-11-27）──────────────────────
try {
  const pkgB = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const runtimeB = await readFile(join(root, 'lib', 'runtime.js'), 'utf8')
  const routesB = await readFile(join(root, 'lib', 'routes.js'), 'utf8')
  const shellB = await readFile(join(root, 'lib', 'client.js'), 'utf8')
  const monB = await readFile(join(root, 'src/parts/10-monitor.js'), 'utf8')
  const bundleScript = await readFile(join(root, 'scripts', 'bundle-runtime.mjs'), 'utf8')

  const shipOk =
    Array.isArray(pkgB.files) && pkgB.files.includes('runtime') &&
    pkgB.scripts && pkgB.scripts.prepack === 'node scripts/bundle-runtime.mjs' &&
    !(pkgB.peerDependencies && pkgB.peerDependencies['manage-api'])
  if (shipOk) ok('发布包带 runtime/（prepack 自动打包，不再要求用户另装 manage-api）')
  else fail('运行时打包', 'files 里没有 runtime，或 prepack 没接上，或还留着 optional peer 依赖')

  // 内嵌必须排在 dependency 之前：内嵌版本和面板同一次发布，版本口径最稳
  // 注意别用 docstring 里的示例文本做锚点（注释里也提到过这两条路径）
  const embeddedIdx = runtimeB.indexOf("candidates.push([join(here, '..', 'runtime'), 'embedded'])")
  const depIdx = runtimeB.indexOf("const pkgPath = requireFromHere.resolve('manage-api/package.json')")
  const orderOk = embeddedIdx > 0 && depIdx > 0 && embeddedIdx < depIdx && /export function runtimeManifest/.test(runtimeB)
  if (orderOk) ok('运行时解析：内嵌优先于 npm 依赖，并带 runtime.json 清单')
  else fail('运行时解析顺序', '内嵌候选没排在依赖之前，或缺 runtimeManifest')

  const reportOk =
    /runtimeInfo/.test(routesB) && /runtime: typeof runtimeInfo === 'function'/.test(routesB) &&
    /runtimeBadge/.test(shellB) && /缺运行时/.test(shellB)
  if (reportOk) ok('面板顶栏显示「运行时 x.y.z」，缺运行时给红色徽章与候选路径')
  else fail('运行时可见性', 'health 没报 runtime，或面板没有运行时徽章')

  // 首次使用：页面必须给出「加站点 → 加 Key → 完整同步」三步，而不是一句空提示
  const firstRunOk =
    /第一次用：三步把站点接进来/.test(monB) &&
    /点下面的「新增站点」/.test(monB) &&
    /进卡片里的「密钥」加一把 Key/.test(monB) &&
    /点「完整同步」读模型/.test(monB) &&
    /插件自带运行时/.test(monB)
  if (firstRunOk) ok('首次使用空态给出三步引导（新增站点 / 密钥 / 完整同步）')
  else fail('首次使用引导', '空态还是一句话，用户不知道下一步做什么')

  const copiesOk =
    /PARTS = \['core', 'daemon'\]/.test(bundleScript) &&
    /runtime\.json/.test(bundleScript) &&
    /保留已有的 runtime\//.test(bundleScript)
  if (copiesOk) ok('打包脚本只拷 core/ + daemon/，并写 runtime.json（拷不到源就保留旧产物）')
  else fail('打包脚本', '没限制拷贝范围，或缺少 runtime.json / 兜底逻辑')

  // 内嵌运行时不带 web/：`http://127.0.0.1:<port>/` 与 `/#help` 都是 404，
  // 面板必须按 health.runtime.web 把「文档 / 网页版」入口藏起来，而不是让人点进 404。
  const indexB = await readFile(join(root, 'lib', 'index.js'), 'utf8')
  const webOk =
    /export function hasWeb/.test(runtimeB) &&
    /join\(runtimeDir, 'web', 'index\.html'\)/.test(runtimeB) &&
    /web: hasWeb\(runtime\.dir\)/.test(indexB) &&
    /var runtimeWeb = Boolean\(runtime && runtime\.web\)/.test(shellB) &&
    /runtimeWeb\s*[\r\n]+\s*\? h\(/.test(shellB) &&
    /settingsRuntimeWeb/.test(shellB) &&
    /未随包提供网页端/.test(shellB)
  if (webOk) ok('内嵌运行时不带 web/ 时藏掉「文档 / 网页版」入口（health.runtime.web 驱动）')
  else fail('网页端入口', 'hasWeb 没接进 health，或面板仍无条件给 4319 网页链接')
} catch (err) {
  fail('内嵌运行时', String(err && err.message ? err.message : err))
}

// ── 结果 ────────────────────────────────────────────────────────────console.log('')
if (failures.length) {
  console.error(`✗ ${failures.length} 项失败：`)
  for (const item of failures) console.error('  - ' + item)
  process.exit(1)
}
console.log(`✓ 全部通过（${checks.length} 项）`)
