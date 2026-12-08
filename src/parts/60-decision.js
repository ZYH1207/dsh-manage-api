// ── 智能决策页：移植 web/app.js renderDecision()（2171-2281）──────────
// 与网页版一致：↑↓ 手动排序 / 「恢复自动」走 PUT /api/decisions/:model/order
// （P3.2 起在写代理白名单里），只在「可路由」的候选之间调换，保存后重拉全量快照。
// decisions 只在 daemon 的全量快照里，轻量快照没有；host 开了 /api/manage-api/decisions
// 专门把它摘出来，页面只拉这一个字段，不用为了几 KB 去搬 350KB 的整份 state。

function decisionBlockedLabel(blocked) {
  var labels = {
    quota: '额度不足',
    budget: '单次预算超限',
    'rate-limit': '限流中',
    'model-missing': '模型不可用',
  }
  var label = (blocked && labels[blocked.kind]) || '暂时不可用'
  return label + ' · 冷却中'
}

/** 与网页版 decisionState() 同序同文案：放行标记 → blocked → 状态机。
 *  daemon 0.4 起整条「首字上限」链路已删除：快慢按同模型中位折成体验分乘进质量，
 *  候选里不再有 tooSlow，这一档保留在这里只会永远不触发、误导读者。 */
function decisionStatus(candidate) {
  if (!candidate) return { label: '未探测', cls: '' }
  var passed = candidate.routable && candidate.probeOk === false
  function tag(label, cls) {
    return { label: passed ? label + ' · 已放行' : label, cls: passed ? 'warn' : cls }
  }
  if (candidate.blocked) return tag(decisionBlockedLabel(candidate.blocked), 'warn')
  if (candidate.status === 'stale') return tag('评分过期', 'warn')
  if (candidate.status === 'degraded') return tag('结果可疑', 'warn')
  if (candidate.status === 'unstable') return tag('不稳定', 'danger')
  if (candidate.status === 'inconclusive') return tag('证据不足', '')
  if (candidate.status === 'unknown') return tag('未探测', '')
  return { label: '可用', cls: 'ok' }
}

/** 今日实测命中率（对齐网页端 liveHitHint）：网关逐单记账算出的口径，
 *  说明下面「命中率」列里标「实测」的那些数是按什么算的——探针只用来判断站点支不支持缓存。
 *  没有今日样本时不写 0%，否则用户会以为站点一点缓存都不命中。 */
function decisionLiveHitText(state) {
  var live = (state && state.cacheLive) || {}
  var requests = Number(live.requests) || 0
  if (!requests) {
    return '今天还没有经过网关的请求：命中率先按探针 / 全局先验折算，下一条请求开始就是实测值。'
  }
  var pct = Math.round((Number(live.hitRate) || 0) * 100)
  return '今天的实测命中率：' + pct + '%（' + fmtInt(requests) + ' 单 · 缓存读 ' +
    fmtTokenCount(live.cachedTokens) + ' / 计费输入 ' + fmtTokenCount(live.billedTokens) +
    '）——下面「命中率」列标「实测」的就是这个口径逐单算的，探针值只用来判断站点支不支持缓存。'
}

function decisionPriceText(cny, settings) {
  if (typeof pricingPriceText === 'function') return pricingPriceText(cny, settings)
  return fmtMoney(cny)
}

/** 「为什么排这里」的短标签（照网页端 ORDER_REASON_LABEL）。code 由后端
 *  router.orderReasonBetween 生成，前端只做映射——两边各写一套判定迟早对不上。 */
var DECISION_ORDER_REASON_LABEL = {
  first: '排序键最优',
  key: '排序键',
  sticky: '粘住上次',
  'tie-samples': '打平·证据量',
  'tie-balance': '打平·余额',
  'tie-order': '打平·固定次序',
  gate: '准入',
  manual: '手动顺序',
}

/** null / undefined / NaN 一律当「没有这个数」，不能变成 0。 */
function decisionNum(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** 有就用主值，没有退回备选：谷价这一档缺字段时退峰价，别让整行变成「—」。 */
function decisionSlotNum(primary, fallback) {
  var v = decisionNum(primary)
  return v === null ? decisionNum(fallback) : v
}

/**
 * 当前档真正用来排序的那个值（USD，与 core/decision-mode.js#orderKey 同一口径）：
 * 质量档看质量，价格档看名义价，性价比档看有效成本。
 *
 * 口径与时段必须和排序走同一条路，否则「第 1 行」和「排序键那一列」对不上：
 *   ctx.measured  —— 实测口径取 *Measured* 字段（套上这条供给自己的缓存命中率）
 *   ctx.slotAware —— 谷段优先取 *Off 字段，没有谷价的行走峰价
 */
function decisionSortValue(candidate, modeKey, ctx) {
  if (!candidate) return null
  var measured = Boolean(ctx && ctx.measured)
  var off = Boolean(ctx && ctx.slotAware) && Boolean(candidate.hasOffPeak)
  if (modeKey === 'quality') return decisionNum(candidate.quality)
  if (modeKey === 'price') {
    return measured
      ? decisionSlotNum(off ? candidate.priceMeasuredOffUsd : null, candidate.priceMeasuredUsd)
      : decisionSlotNum(off ? candidate.priceOffUsd : null, candidate.priceUsd)
  }
  return measured
    ? decisionSlotNum(off ? candidate.effectiveMeasuredOffUsd : null, candidate.effectiveMeasuredUsd)
    : decisionSlotNum(off ? candidate.effectiveOffUsd : null, candidate.effectiveUsd)
}

/** 价格列要显示的 CNY 值：口径 + 时段与 decisionSortValue 同一条路（一个显示、一个比较）。 */
function decisionShownPrice(candidate, ctx) {
  var measured = Boolean(ctx && ctx.measured)
  var off = Boolean(ctx && ctx.slotAware) && Boolean(candidate.hasOffPeak)
  return measured
    ? decisionSlotNum(off ? candidate.priceMeasuredOff : null, candidate.priceMeasured)
    : decisionSlotNum(off ? candidate.priceOff : null, candidate.price)
}

/** 性价比档要显示的那个数（CNY）：口径 + 时段同上。 */
function decisionShownEffective(candidate, ctx) {
  var measured = Boolean(ctx && ctx.measured)
  var off = Boolean(ctx && ctx.slotAware) && Boolean(candidate.hasOffPeak)
  return measured
    ? decisionSlotNum(off ? candidate.effectiveMeasuredOff : null, candidate.effectiveMeasured)
    : decisionSlotNum(off ? candidate.effectiveOff : null, candidate.effective)
}

/** 某个决策该按峰价还是谷价排：decision.slot 优先，轻量 state 退回此刻的峰谷状态。 */
function decisionSlotOf(decision, peakState) {
  var slot = decision && decision.slot
  if (slot === 'peak' || slot === 'offpeak') return slot
  return peakState === 'offpeak' ? 'offpeak' : 'peak'
}

/** 排序键列（照网页端 sortCell）：主值是当前档的排序键，第二行说明「为什么排在这」——
 *  第一名标「最低/最高」，与上一名只差排序键时给百分比，其余给原因短标签。
 *  单独一列比把理由塞进日志好：用户扫一眼就知道第 3 名输在哪一项。 */
function decisionSortCell(candidate, prev, ctx) {
  var modeKey = ctx.modeKey || 'value'
  var main
  if (modeKey === 'quality') {
    main = candidate.quality === null || candidate.quality === undefined ? '—' : Number(candidate.quality).toFixed(2)
  } else if (modeKey === 'price') {
    // 主数字必须和排序键同一个值：谷段取谷价、实测口径取实测价，
    // 否则名次按谷价/实测价算，数字还写着峰价，看着就像排序坏了
    var shown = decisionShownPrice(candidate, ctx)
    main = shown === null ? '—' : decisionPriceText(shown, ctx.settings)
  } else {
    var shownEffective = decisionShownEffective(candidate, ctx)
    main = shownEffective === null ? '—' : decisionPriceText(shownEffective, ctx.settings)
  }
  var code = candidate.orderReason || null
  var sub = null
  if (!prev) {
    sub = h('div', { className: 'sub', style: { color: 'var(--faint)' } }, modeKey === 'quality' ? '最高' : '最低')
  } else if (code === 'key' || code === 'sticky') {
    var cv = decisionSortValue(candidate, modeKey, ctx)
    var pv = decisionSortValue(prev, modeKey, ctx)
    // 质量档「越大越好」，其余两档「越小越好」，差值方向要跟着翻
    if (cv !== null && pv !== null && Math.min(Math.abs(cv), Math.abs(pv)) > 0) {
      var cheap = modeKey === 'quality' ? -1 : 1
      var pct = ((cv - pv) / Math.min(Math.abs(cv), Math.abs(pv))) * 100 * cheap
      var word = pct >= 0 ? '高出' : '低了'
      sub = h(
        'div',
        {
          className: 'sub',
          style: { color: pct >= 0 ? 'var(--faint)' : 'var(--muted)' },
          title: candidate.orderReasonText || '',
        },
        '比上一条' + word + ' ' + Math.abs(pct).toFixed(1) + '%',
      )
    }
  } else if (code && code !== 'first') {
    sub = h(
      'div',
      { className: 'sub', style: { color: 'var(--muted)' }, title: candidate.orderReasonText || '' },
      DECISION_ORDER_REASON_LABEL[code] || code,
    )
  }
  return h('td', { className: 'num' }, main, sub)
}

/** 命中率列（照网页端 cacheHitCell）：三种出处必须分开写——实测=经过网关的逐单记账加权；
 *  探针=合成短前缀连发两次；先验=没测到时按全局先验折算（不当作 0，否则新站会被系统性排到后面）。 */
function decisionHitCell(candidate) {
  var hitRate = candidate.cacheHitRate
  if (typeof hitRate !== 'number') return h('td', { className: 'num', style: { color: 'var(--faint)' } }, '—')
  var hitTag =
    candidate.cacheHitSource === 'actual'
      ? candidate.cacheHitLowConfidence
        ? '实测·少'
        : '实测'
      : candidate.cacheHitSource === 'probe'
        ? '探针'
        : candidate.cacheHitSource === 'prior'
          ? '先验'
          : ''
  return h(
    'td',
    { className: 'num' },
    Math.round(hitRate * 100) + '%',
    h(
      'div',
      {
        className: 'sub',
        title:
          '命中率出处：实测=经过网关的逐单记账加权（冷启动单已剔除）；探针=固定长前缀连发两次的合成测试；先验=没测到时按全局先验折算，不当作 0',
      },
      hitTag || '—',
    ),
  )
}

/** 真实速度按对话长度分三档（daemon 的 PROMPT_BUCKETS：<60k 短 / 60–180k 中 / ≥180k 长）。
 *  首字不是一个站点常数，而是对话长度的函数：同一家站短对话 5 秒、长对话 9 秒很常见
 *  （实测 50–120k 档 5.3s → 200k 以上 34.9s）。所以「首字」「输出速度」两列只显示当前
 *  选中档的数字，档位由工具栏的分段控件决定——不分档就把两档混在一列里比，等于拿苹果比橘子。 */
var DECISION_BUCKET_LABEL = { short: '短对话', mid: '中等对话', long: '长对话' }
var DECISION_BUCKET_KEYS = ['short', 'mid', 'long']
// 模块级：切到别的页签再回来还停在刚才那一档
var decisionSpeedBucket = 'long'
// 时段口径：每条决策自己带 decision.slot（后端按它算好了谷价那一套），
// 缺省才退回此刻的峰谷状态；网关选站也走同一口径，不另设开关。

/**
 * 本面板自己选的「决策侧重」。
 *
 * 为什么不写 daemon：这个开关在网页端对应 `settings.decisionMode`，是 daemon 的全局
 * 路由偏好——插件一改，网页端和网关的真实选站全跟着变。面板里的三档只该回答
 * 「我想按哪种口径看这张表」，所以它只重排这一页，值为空时跟随 daemon 的档位。
 */
var decisionViewMode = ''

/**
 * 排序口径（保守 vs 实测）：唯一来源是服务端 settings.costBasis，网关选站读的也是它。
 * 这里只是轻量 state（没带 settings）时的首屏回落，切页签保持；
 * state 一到就以服务端值为准，页面不再自己存一份口径。
 */
var decisionPanelBasis = 'conservative'

function decisionBucketName(key) {
  return DECISION_BUCKET_LABEL[key] || ''
}

/** 「短对话 5.3s / 中等对话 16.7s / 长对话 34.9s」——一眼看出这家站越聊越慢的陡度。 */
function decisionBucketSummary(byBucket) {
  if (!byBucket || typeof byBucket !== 'object') return ''
  var parts = []
  for (var i = 0; i < DECISION_BUCKET_KEYS.length; i++) {
    var key = DECISION_BUCKET_KEYS[i]
    var stat = byBucket[key]
    var ttft = Number(stat && stat.ttftMs)
    if (!Number.isFinite(ttft) || ttft <= 0) continue
    parts.push(DECISION_BUCKET_LABEL[key] + ' ' + (ttft / 1000).toFixed(1) + 's')
  }
  return parts.join(' / ')
}

/** 两列速度的取数：当前档实测 → 退回全档实测 → 探针。退回了就要在第二行写明。 */
function decisionSpeedPick(candidate, bucketKey) {
  if (!candidate) return null
  var detail = candidate.experienceDetail || {}
  var key = bucketKey || 'long'
  var stat = (candidate.trafficSpeedByBucket || {})[key]
  var bucketTtft = Number(stat && stat.ttftMs)
  if (Number.isFinite(bucketTtft) && bucketTtft > 0) {
    var bucketTps = Number(stat && stat.tps)
    return {
      source: 'bucket',
      bucket: key,
      ttftMs: bucketTtft,
      tps: Number.isFinite(bucketTps) && bucketTps > 0 ? bucketTps : null,
      samples: Number(stat && stat.samples) || 0,
      relMs: null,
    }
  }
  var realTtft = Number(detail.ttftMs)
  if (detail.tier === 'real' && Number.isFinite(realTtft) && realTtft > 0) {
    var realTps = Number(detail.tps)
    return {
      source: 'real-all',
      bucket: detail.bucket || candidate.trafficTtftBucket || null,
      ttftMs: realTtft,
      tps: Number.isFinite(realTps) && realTps > 0 ? realTps : null,
      samples: Number(candidate.trafficSpeedSamples) || 0,
      relMs: null,
    }
  }
  var probeTtft = Number(candidate.ttftMs)
  if (Number.isFinite(probeTtft) && probeTtft > 0) {
    var probeTps = Number(candidate.tps)
    return {
      source: 'probe',
      bucket: null,
      ttftMs: probeTtft,
      tps: Number.isFinite(probeTps) && probeTps > 0 ? probeTps : null,
      samples: 0,
      relMs: typeof candidate.ttftRelMs === 'number' ? candidate.ttftRelMs : null,
    }
  }
  return null
}

/** 毫秒 → 「9.2 秒」/「820ms」。秒比毫秒好读，但短于 1 秒还是毫秒精确。 */
function decisionDurationText(ms) {
  var n = Number(ms)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return n >= 1000 ? (n / 1000).toFixed(1) + ' 秒' : Math.round(n) + 'ms'
}

/** 同一家站「长对话比短对话慢多少倍」；两档都有样本才算得出来。 */
function decisionSlowdown(byBucket) {
  if (!byBucket || typeof byBucket !== 'object') return null
  var short = Number(byBucket.short && byBucket.short.ttftMs)
  var long = Number(byBucket.long && byBucket.long.ttftMs)
  if (!Number.isFinite(short) || short <= 0) return null
  if (!Number.isFinite(long) || long <= 0) return null
  return long / short
}

function decisionSourceLine(pick) {
  var bucket = pick.bucket ? decisionBucketName(pick.bucket) : ''
  if (pick.source === 'bucket') {
    return pick.samples + ' 次实测请求' + (bucket ? ' · ' + bucket : '')
  }
  if (pick.source === 'real-all') {
    return '实测·未同档' + (bucket ? ' · ' + bucket : '')
  }
  return '探针 · 只有短请求测试'
}

/** 可靠度 = 质量 ÷ 快慢；快慢缺失时就是质量本身。 */
function decisionReliability(candidate) {
  var exp = Number(candidate && candidate.experience)
  if (!Number.isFinite(exp) || exp <= 0) return candidate.quality
  return candidate.quality / exp
}

/** 快慢的拆解说明（悬浮提示）：1.00 = 该模型的通常水平，不是「及格线」，也不封顶。
 *  倍数写在这里是因为用户看不到「首字 5898ms 到底算快算慢」——尺子是同一模型的其他站。 */
function decisionExperienceTitle(candidate) {
  var d = candidate && candidate.experienceDetail
  if (!d || !d.baseline) return ''
  var tier = d.tier === 'real' ? d.baseline.real || {} : d.baseline.probe || d.baseline
  var parts = []
  if (tier.ttft) parts.push('同类站首字一般 ' + Math.round(tier.ttft) + 'ms')
  if (tier.tps) parts.push('同类站出字一般 ' + Number(tier.tps).toFixed(1) + ' tok/s')
  if (d.source === 'none') return '没测到首字与速度，按通常水平 1.00 计（不奖不罚）'
  var scale
  if (d.tier === 'real') {
    var bucket = decisionBucketName(d.bucket || candidate.trafficTtftBucket)
    scale =
      d.bucketMatched === false
        ? '这一档是真实流量，但还没有「同档」样本：先按全部实测算，且不给超额——不同前缀长度之间不可比'
        : '这一档是真实流量（你自己请求的实测值）' + (bucket ? '：' + bucket : '')
  } else {
    scale = '这一档只有探针数据（1k 级短请求），只能证明「不慢」，所以最高 1.00'
  }
  var rows = decisionBucketSummary(candidate.trafficSpeedByBucket)
  var text =
    '快慢 = 首字分 × 速度分的几何平均；1.00 = 该档的通常水平：首字分 ' +
    Number(d.ttftScore).toFixed(2) +
    ' × 速度分 ' +
    Number(d.tpsScore).toFixed(2) +
    (parts.length ? '（' + parts.join(' · ') + '）' : '') +
    '\n' +
    scale
  if (rows) text += '\n各档首字一般：' + rows
  if (d.capped) text += '\n' + (d.tier === 'real' ? '未同档，不给超额，已压回 1.00' : '探针档不给超额，已压回 1.00')
  var confidence = Number(d.confidence)
  if (Number.isFinite(confidence) && confidence < 1 && d.samples) {
    text += '\n实测只有 ' + d.samples + ' 条样本，偏差按 ' + Math.round(confidence * 100) + '% 计入'
  }
  return text
}

function decisionRow(candidate, index, decision, ctx, prev) {
  var badge = decisionStatus(candidate)
  var isChosen = ctx.slotAware
    ? index === 0 && Boolean(candidate.routable)
    : candidate.offerId === decision.chosenOfferId
  var busy = ctx.busy !== '' && ctx.busy !== decision.modelKey
  // 只有第一行把「上移」换成「置顶」——第一行本来也没法再往上挪。
  // 置顶 = 冻结当前排头（写一条手动顺序）；再点一次清空手动顺序 = 回到自动。
  var pinned = Boolean(candidate.routable) && Boolean(decision.manual) && index === 0
  var downButton = h(
    'button',
    {
      key: 'down',
      type: 'button',
      className: 'ghost tiny',
      disabled: busy,
      title: '下移（只在可路由的候选之间调换，手动顺序优先于自动排序）',
      onClick: function () {
        ctx.move(decision, candidate.offerId, 'down')
      },
    },
    '↓',
  )
  var arrows = candidate.routable
    ? index === 0
      ? [
          h(
            'button',
            {
              key: 'pin',
              type: 'button',
              className: 'ghost tiny' + (pinned ? ' pinned' : ''),
              disabled: busy,
              title: pinned ? '取消置顶：清空手动顺序，回到自动排序' : '置顶：固定当前排头，并进入手动顺序',
              onClick: function () {
                ctx.pin(decision, candidate.offerId)
              },
            },
            pinned ? '取消置顶' : '置顶',
          ),
          downButton,
        ]
      : [
          h(
            'button',
            {
              key: 'up',
              type: 'button',
              className: 'ghost tiny',
              disabled: busy,
              title: '上移（只在可路由的候选之间调换，手动顺序优先于自动排序）',
              onClick: function () {
                ctx.move(decision, candidate.offerId, 'up')
              },
            },
            '↑',
          ),
          downButton,
        ]
    : null
  var showUpstream = candidate.upstreamName && candidate.upstreamName !== decision.modelKey
  // 质量列：daemon 0.5 起质量 = 可靠度（可用率 × 完整性）× 快慢（首字分 × 速度分的几何平均，
  // 尺子是同一模型同档供给的典型值时）。只给最终值的话，看到 2.38 会以为算错了，所以拆开写。
  // 用户明确要求：三行纯文本，不用彩色、不折叠、不靠悬浮——所以在窄列里就折两行小字。
  var qualitySub = null
  if (candidate.quality !== null && candidate.quality !== undefined) {
    var expScore = Number(candidate.experience)
    var reliability = decisionReliability(candidate)
    var expDetail = candidate.experienceDetail || {}
    // 快慢后面标一档：实测（有真实流量）/ 实测·未同档 / 探针（只有短请求）
    var tierMark = expDetail.tier === 'real' ? (expDetail.bucketMatched === false ? '实测·未同档' : '实测') : '探针'
    var cappedMark = expDetail.capped ? ' 压回' : ''
    var expText = ''
    if (Number.isFinite(expScore)) {
      expText =
        Math.abs(expScore - 1) > 0.005
          ? '快慢 ' + expScore.toFixed(2) + (expDetail.tier === 'real' ? '' : '（' + tierMark + '）')
          : '通常水平（' + tierMark + cappedMark + '）'
    }
    qualitySub = h(
      'div',
      null,
      h(
        'div',
        {
          className: 'sub',
          title:
            decisionExperienceTitle(candidate) ||
            '质量 = 可靠度 × 快慢。可靠度 = 可用率 × 完整性；快慢 = 首字分 × 速度分的几何平均，1.00 = 该档通常水平（>1 表示比同类站快，不封顶）',
        },
        '可靠度 ' + Number(reliability).toFixed(2) + (expText ? ' × ' + expText : ''),
      ),
      Number.isFinite(Number(candidate.samples))
        ? h('div', { className: 'sub' }, fmtInt(candidate.samples) + ' 样本')
        : null,
    )
  }

  // 首字 / 输出速度：只显示「当前选中档」的数字（档位由工具栏的分段控件决定），
  // 这一档没样本时按 全档实测 → 探针 逐级退回，并把「退回了」明写在第二行。
  var pick = decisionSpeedPick(candidate, ctx.bucketKey)
  var speedSummary = decisionBucketSummary(candidate.trafficSpeedByBucket)
  var ttfsTitle
  if (!pick) {
    ttfsTitle = '既没有真实流量样本，也没有探针结果'
  } else if (pick.source === 'probe') {
    ttfsTitle = '探针是 1k 级短请求，只能证明「这个站不慢」；真实长对话的首字会比它慢很多'
  } else {
    ttfsTitle = '真实流量实测：你自己发出去的请求真正等了多久才等到第一个字'
    if (speedSummary) ttfsTitle += '\n各档首字一般：' + speedSummary
  }
  var ratio = decisionSlowdown(candidate.trafficSpeedByBucket)
  var ttfsCell = h(
    'td',
    { className: 'num' },
    h('div', { title: ttfsTitle, style: pick ? null : { color: 'var(--faint)' } }, pick ? decisionDurationText(pick.ttftMs) : '—'),
    pick ? h('div', { className: 'sub' }, decisionSourceLine(pick)) : null,
    // 「越聊越慢」：长对话 ÷ 短对话。看得出是「本来就慢」还是「短档还行、长档崩了」
    ratio && ctx.bucketKey === 'long'
      ? h(
          'div',
          { className: 'sub', title: '同一家站：长对话的首字 ÷ 短对话的首字。1.5 倍以内算平稳，3 倍以上说明它扛不住长上下文' },
          '比短对话慢 ' + ratio.toFixed(1) + '×',
        )
      : null,
    pick && pick.relMs !== null && pick.relMs > 0
      ? h(
          'div',
          { className: 'sub', title: '同一轮探针里比最快的那条慢多少：已扣掉本机带宽/链路的公共延迟，跨轮可比' },
          '+' + pick.relMs + 'ms',
        )
      : null,
  )
  var tpsCell = h(
    'td',
    { className: 'num' },
    h(
      'div',
      {
        title: pick && pick.tps ? '扣掉首字之后，解码阶段每秒输出的 token 数' : '没有解码速度样本：首字到了但输出 token 太少时算不出来',
        style: pick && pick.tps ? null : { color: 'var(--faint)' },
      },
      pick && pick.tps ? pick.tps.toFixed(1) + ' tok/s' : '—',
    ),
    pick && pick.tps ? h('div', { className: 'sub' }, decisionSourceLine(pick)) : null,
  )
  // 命中率已经有独立一列（网页端同款），价格格里不再重复挂。

  return h(
    'tr',
    { key: candidate.offerId || 'c' + index, className: isChosen ? 'cheapest' : undefined },
    // 置顶/↑↓ 与序号同一格（网页版也是这么排的）：第一行没有「上移」，只有「置顶」
    h(
      'td',
      { className: 'num', style: { whiteSpace: 'nowrap' } },
      arrows,
      h('span', { style: { color: 'var(--faint)' } }, index + 1),
    ),
    h(
      'td',
      null,
      candidate.providerName || '—',
      isChosen ? h('span', { key: 'chosen', className: 'badge ok' }, '当前') : null,
      // 「粘住上次」：上一个请求成功走的就是它，且价格与前一名差在 5% 以内时排序器会让它先上，
      // 免得一次抖动就整体换站、把上游的前缀缓存全部作废。
      candidate.sticky
        ? h(
            'span',
            {
              key: 'sticky',
              className: 'badge',
              title: '上一次这个模型的请求成功走的就是它；价格差在 5% 以内时优先粘住，避免换站把上游前缀缓存打掉',
            },
            '粘住',
          )
        : null,
      // 分组和上游模型名一起放在站点名下面（同网页端）：分组决定倍率，上游名决定「同一模型
      // 挂在哪档套餐」，它们都不是独立维度，单独占一列会把表撑得太宽。
      h(
        'div',
        { className: 'sub' },
        candidate.group
          ? h(
              'span',
              {
                className:
                  'badge ' +
                  (typeof pricingGroupChipClass === 'function'
                    ? pricingGroupChipClass(ctx.offers, candidate.providerId, candidate.group)
                    : ''),
                title: candidate.group,
                key: 'group',
              },
              h('span', { className: 'group-name' }, candidate.group),
            )
          : null,
        showUpstream ? h('span', { className: 'mono', key: 'up' }, candidate.upstreamName) : null,
      ),
    ),
    ttfsCell,
    tpsCell,
    h(
      'td',
      { className: 'num' },
      (function () {
        // 主数字给「当前口径 + 当前时段」的价：保守 = 不看缓存的标价折算；实测 = 套上本站命中率。
        // 谷段再看有没有谷价，另一档写在第二行，免得排名按谷价、数字还写峰价。
        var basisMeasured = Boolean(ctx.measured)
        var shown = decisionShownPrice(candidate, ctx)
        var peakPrice = basisMeasured ? decisionNum(candidate.priceMeasured) : decisionNum(candidate.price)
        var otherPrice = basisMeasured ? decisionNum(candidate.price) : decisionNum(candidate.priceMeasured)
        var useOff =
          Boolean(ctx.slotAware) && Boolean(candidate.hasOffPeak) && shown !== null && peakPrice !== null && shown !== peakPrice
        var main = useOff
          ? [
              h('div', { key: 'off' }, decisionPriceText(shown, ctx.settings)),
              h('div', { key: 'peak', className: 'sub' }, '峰 ' + decisionPriceText(peakPrice, ctx.settings)),
            ]
          : shown === null
            ? '—'
            : decisionPriceText(shown, ctx.settings)
        if (otherPrice === null) return main
        return [
          h('div', { key: 'main' }, main),
          h(
            'div',
            {
              key: 'other',
              className: 'sub',
              title: basisMeasured
                ? '排序口径=实测：已套上这条供给自己的缓存命中率'
                : '保守口径：不含缓存折扣，网关选站用的就是这个数',
            },
            (basisMeasured ? '保守 ' : '实测 ') + decisionPriceText(otherPrice, ctx.settings),
          ),
        ]
      })(),
    ),
    h(
      'td',
      { className: 'num' },
      candidate.quality === null || candidate.quality === undefined ? '—' : Number(candidate.quality).toFixed(2),
      qualitySub,
    ),
    decisionSortCell(candidate, prev, ctx),
    decisionHitCell(candidate),
    h(
      'td',
      null,
      h('span', { className: 'badge ' + badge.cls }, badge.label),
      candidate.statusReason ? h('div', { className: 'sub' }, candidate.statusReason) : null,
    ),
  )
}

/**
 * 谷段口径的排序键：分时段计价的站用谷价（sortValueOff），其余站仍用峰价那一套。
 * 两种口径在这里混排是对的——对不分峰谷的站来说，此刻的成本就是它的峰价。
 */
function decisionSlotCost(candidate) {
  if (candidate && candidate.hasOffPeak && Number.isFinite(candidate.sortValueOff)) return candidate.sortValueOff
  return Number.isFinite(candidate && candidate.sortValue) ? candidate.sortValue : Number.POSITIVE_INFINITY
}

/** 实测口径的排序键：谷段有谷价就用谷段实测键，否则退回实测键，再退回保守键。 */
function decisionMeasuredCost(candidate, slotAware) {
  var c = candidate || {}
  if (slotAware && c.hasOffPeak && Number.isFinite(c.sortValueMeasuredOff)) return c.sortValueMeasuredOff
  if (Number.isFinite(c.sortValueMeasured)) return c.sortValueMeasured
  return decisionSlotCost(c)
}

/** 同一套键排先后：可路由的永远在前（准入优先于偏好），其余按给定键升序，同键比样本量。 */
function decisionSortByKey(list, keyOf) {
  return list.sort(function (a, b) {
    if (Boolean(a.routable) !== Boolean(b.routable)) return a.routable ? -1 : 1
    var ka = keyOf(a)
    var kb = keyOf(b)
    if (ka !== kb) return ka < kb ? -1 : 1
    var sa = Number.isFinite(a.samples) ? a.samples : 0
    var sb = Number.isFinite(b.samples) ? b.samples : 0
    if (sa !== sb) return sb - sa
    return String(a.offerId).localeCompare(String(b.offerId))
  })
}

/**
 * 本页重排（只在没有后端次序、或本页选了别的「决策侧重」时才用）：
 * 排序键与排序键那一列是同一个函数算出来的，名次和数字永远对得上。
 * 质量档是词典序：先质量（大的在前），同质量再比价格——照 core/decision-mode.js#orderKey。
 */
function decisionSortByBasis(list, ctx) {
  var modeKey = ctx.modeKey || 'value'
  if (modeKey !== 'quality') {
    return decisionSortByKey(list, function (candidate) {
      var v = decisionSortValue(candidate, modeKey, ctx)
      return v === null ? Number.POSITIVE_INFINITY : v
    })
  }
  return list.sort(function (a, b) {
    if (Boolean(a.routable) !== Boolean(b.routable)) return a.routable ? -1 : 1
    var qa = decisionNum(a && a.quality)
    var qb = decisionNum(b && b.quality)
    if (qa === null || qb === null) {
      if (qa !== qb) return qa === null ? 1 : -1
    } else if (qa !== qb) {
      return qb - qa
    }
    var pa = decisionSortValue(a, 'price', ctx)
    var pb = decisionSortValue(b, 'price', ctx)
    var va = pa === null ? Number.POSITIVE_INFINITY : pa
    var vb = pb === null ? Number.POSITIVE_INFINITY : pb
    if (va !== vb) return va < vb ? -1 : 1
    var sa = Number.isFinite(a.samples) ? a.samples : 0
    var sb = Number.isFinite(b.samples) ? b.samples : 0
    if (sa !== sb) return sb - sa
    return String(a.offerId).localeCompare(String(b.offerId))
  })
}

/** 这个模型此刻的手动顺序（没有就是 null）：state.manualOrder 是后端给前端看的权威副本。 */
function decisionManualOrder(decision, ctx) {
  var stored = ctx && ctx.manualOrder ? ctx.manualOrder[decision.modelKey] : null
  if (Array.isArray(stored) && stored.length) return stored
  return decision.manual && Array.isArray(decision.candidates)
    ? decision.candidates.map(function (candidate) {
        return candidate.offerId
      })
    : null
}

/**
 * 这个模型此刻该按什么次序摊开。
 *
 * 后端已经按 settings.costBasis + 当前时段排好了（decision.basis 就是它用的口径），
 * 直接照抄它的次序——前端再重排一遍只会引入第二套 tie-break，又把「第 1 行」
 * 和「当前」拉开，这正是之前那个 bug 的形态。
 *
 * 两种情况仍在本页重排：轻量 state 没带 decision.basis；或本页选了别的「决策侧重」
 * （那个开关本来就只改这一页）。
 * 手动顺序压过口径排序（网关也按它选站），不可路由的候选永远排在最后。
 */
function decisionCandidatesForPanel(decision, ctx) {
  var list = Array.isArray(decision.candidates) ? decision.candidates.slice() : []
  var slotAware = Boolean(ctx && ctx.slotAware)
  var measured = Boolean(ctx && ctx.measured)
  var auto
  if (decision.basis && !ctx.modeDiff) auto = list
  else if (ctx.modeDiff) auto = decisionSortByBasis(list.slice(), ctx)
  else if (slotAware || measured) {
    auto = decisionSortByKey(list.slice(), function (candidate) {
      return measured ? decisionMeasuredCost(candidate, slotAware) : decisionSlotCost(candidate)
    })
  } else auto = decisionSortByBasis(list.slice(), ctx)
  var manualIds = decisionManualOrder(decision, ctx)
  if (!manualIds) return auto
  var byId = {}
  auto.forEach(function (candidate) {
    byId[candidate.offerId] = candidate
  })
  var placed = {}
  var head = []
  // 手动顺序里失效的 id（站删了/停用了）直接跳过，不占位
  manualIds.forEach(function (id) {
    var candidate = byId[id]
    if (!candidate || !candidate.routable || placed[id]) return
    head.push(candidate)
    placed[id] = true
  })
  return head.concat(
    auto.filter(function (candidate) {
      return !placed[candidate.offerId]
    }),
  )
}

function decisionPanel(decision, ctx) {
  var panelKey = 'decision:' + decision.modelKey
  var isCollapsed = Boolean(ctx.collapse[panelKey])
  // 时段按这一条决策自己的口径（decision.slot），轻量 state 才退回此刻的峰谷状态：
  // 后端已经按它算好了 sortValueOff / priceOff，这里只负责跟着显示，别再自己猜一遍
  var rowCtx = Object.assign({}, ctx, {
    slotAware: decisionSlotOf(decision, ctx.peakState) === 'offpeak',
  })
  var candidates = decisionCandidatesForPanel(decision, rowCtx)
  var rows = candidates.map(function (candidate, index) {
    return decisionRow(candidate, index, decision, rowCtx, index > 0 ? candidates[index - 1] : null)
  })
  return h(
    'div',
    { className: 'table-wrap', key: decision.modelKey },
    h(
      'div',
      { className: 'group-head' },
      h(
        'button',
        {
          type: 'button',
          className: 'ghost tiny',
          title: isCollapsed ? '展开' : '折叠',
          onClick: function () {
            ctx.toggle(panelKey)
          },
        },
        isCollapsed ? '▸' : '▾',
      ),
      h('span', { className: 'model mono' }, decision.modelKey),
      h('span', { className: 'spread' },
        decision.chosenProviderName ? '当前选 ' + decision.chosenProviderName : '没有可用供给',
        ctx.modeDiff
          ? h('span', { className: 'hint', style: { display: 'inline', margin: '0 0 0 6px', color: 'var(--faint)' } },
            '本页按「' + ctx.modeLabel + '」重排；真实选站仍按「' + ctx.daemonModeLabel + '」')
          : null),
      decision.manual
        ? h(
            'button',
            {
              type: 'button',
              className: 'ghost tiny',
              disabled: ctx.busy !== '',
              title: '清掉手动顺序，回到自动排序',
              onClick: function () {
                ctx.reset(decision, [], '已恢复自动排序')
              },
            },
            '恢复自动',
          )
        : null,
    ),
    isCollapsed
      ? null
      : h(
          'table',
          null,
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h(
                'th',
                {
                  className: 'num',
                  style: { width: '104px' },
                  title: '第一行是「置顶」：固定当前排头并进入手动顺序，再点一次回到自动；其余行用 ↑↓ 上下挪',
                },
                '#',
              ),
              h('th', null, '站点'),
              h(
                'th',
                { className: 'num', title: 'TTFS：从发出请求到看见第一个字。数字是「当前选中档」的实测值' },
                '首字TTFS',
                h('div', { className: 'sub' }, '等第一个字'),
              ),
              h(
                'th',
                { className: 'num', title: 'TPS：第一个字到了之后，每秒输出多少 token' },
                '输出速度TPS',
                h('div', { className: 'sub' }, '每秒出多少字'),
              ),
              h('th', { className: 'num' }, '价格', h('div', { className: 'sub' }, '每百万 token')),
              h('th', { className: 'num' }, '质量', h('div', { className: 'sub' }, '可靠度 × 快慢')),
              h(
                'th',
                { className: 'num', title: '当前「决策侧重」档真正用来排序的那个值，第二行说明它为什么排在这里' },
                '排序键',
                h('div', { className: 'sub' }, ctx.modeLabel || '性价比'),
              ),
              h(
                'th',
                { className: 'num', title: '上游前缀缓存的命中率：实测=网关逐单记账，探针=合成测试，先验=按全局水平折算' },
                '命中率',
                h('div', { className: 'sub' }, '缓存'),
              ),
              h('th', null, '状态'),
            ),
          ),
          h('tbody', null, rows),
        ),
  )
}

/**
 * 「决策侧重」分段控件（照网页版 mode-inline 的形状）：三档离散选项。
 *
 * 和网页端唯一的不同在这里：网页端这个开关写 `settings.decisionMode`（daemon 的全局
 * 路由偏好，改了连网关选站一起变）；插件面板只让它在**本页**重排，点了立刻生效、
 * 不发请求、不影响网页端。想改真实选站口径，去网页端改一次，面板默认就跟随它。
 *
 * 只改排序口径、不改准入——能不能参选由下面的「放行可疑供给」独立控制，
 * 一个开关只改一件事，否则「我把侧重调到价格，可疑站就全回来了」这种锅说不清。
 */
function DecisionModeSwitch(props) {
  var modes = Array.isArray(props.modes) ? props.modes : []
  var current = props.current || ''
  var saving = props.saving
  if (!modes.length) return null
  var active = null
  for (var i = 0; i < modes.length; i++) {
    if (modes[i].key === current) { active = modes[i]; break }
  }
  return h('div', { className: 'mode-inline', style: props.inline ? null : { marginBottom: '10px' }, title: active && active.desc ? active.desc : '' },
    h('span', { className: 'mode-inline-label' }, '决策侧重'),
    h('div', { className: 'seg' },
      modes.map(function (mode) {
        return h('button', {
          key: mode.key,
          type: 'button',
          className: mode.key === current ? 'active' : '',
          title: mode.desc || mode.hint || '',
          disabled: saving,
          onClick: function () { if (!saving) props.onPick(mode.key) },
        }, mode.label)
      })))
}

/**
 * 「按对话长度看」分段控件：只影响这一页的显示，不改变谁被选中——选站用的是每次
 * 请求自己的实际大小（daemon 按请求的 promptTokens 分档取尺子）。这里给的是
 * 「你想用哪种长度的眼睛看这家站」：首字随对话变长而变慢是常态，不分档就得拿最短的
 * 请求和最长的一起比，谁快谁慢全凭运气。
 */
function DecisionBucketSwitch(props) {
  var current = props.current || 'long'
  return h(
    'div',
    {
      className: 'mode-inline',
      style: props.inline ? null : { marginBottom: '10px' },
      title: '首字随对话变长而变慢：同一家站短对话 5 秒、长对话 9 秒很常见。选一个长度，首字和输出速度两列都只按这一档显示，横向才有可比性',
    },
    h('span', { className: 'mode-inline-label' }, '按对话长度看'),
    h(
      'div',
      { className: 'seg' },
      DECISION_BUCKET_KEYS.map(function (key) {
        return h(
          'button',
          {
            key: key,
            type: 'button',
            className: key === current ? 'active' : '',
            onClick: function () {
              if (key !== current) props.onPick(key)
            },
          },
          DECISION_BUCKET_LABEL[key],
        )
      }),
    ),
  )
}

function DecisionUntrustedSwitch(props) {
  var settings = props.settings
  var saving = props.saving
  var checked = props.checked
  return h(
    'div',
    { className: 'switch-row', style: { marginBottom: '12px' } },
    h(
      'label',
      { className: 'switch', title: saving ? '正在保存…' : '写入 PATCH /api/settings 的 allowUntrusted' },
      h('input', {
        type: 'checkbox',
        checked: checked,
        disabled: saving,
        onChange: function (event) {
          props.onChange(event.target.checked)
        },
      }),
      h('span', { className: 'switch-track' }, h('span', { className: 'switch-knob' })),
      h(
        'span',
        { className: 'switch-text' },
        h('b', null, '放行可疑供给'),
        h('span', null, '探针判定可疑（指纹不符 / 输出截断 / 用量虚报 / 评分过期）的站，也按当前排序键正常参与选站'),
      ),
    ),
    checked
      ? h(
          'div',
          { className: 'alert', style: { marginTop: '10px', background: 'var(--warn-soft)', borderColor: 'var(--warn-border)' } },
          h(
            'div',
            null,
            h('div', { className: 'name' }, '已放行：可疑的站会正常参与选站'),
            h(
              'div',
              { className: 'desc' },
              '它们按当前「决策侧重」排序——质量档下会先比质量；价格档下它们可能排到最前面。快慢由质量里的首字分与速度分折算，不受这个开关影响。如果你更在意输出是否可信，把这个开关关掉。',
            ),
          ),
        )
      : null,
  )
}

function DecisionView(props) {
  var api = props.api || {}
  var state = pickState({ state: api.state }) || {}
  var settings = state.settings || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var offers = Array.isArray(state.offers) ? state.offers : []
  var embedded = Array.isArray(state.decisions) ? state.decisions : null
  var at = api.state && api.state.at

  var searchPair = React.useState('')
  var search = searchPair[0]
  var setSearch = searchPair[1]
  // 排序规则说明默认收起（对齐网页版 dec-notes-toggle）：一屏半的说明常驻会把表格推到首屏之外
  var notesPair = React.useState(false)
  var notesOpen = notesPair[0]
  var setNotesOpen = notesPair[1]
  var collapsePair = React.useState({})
  var collapse = collapsePair[0]
  var setCollapse = collapsePair[1]
  var fetchedPair = React.useState(null)
  var fetched = fetchedPair[0]
  var setFetched = fetchedPair[1]
  var loadingPair = React.useState(false)
  var loading = loadingPair[0]
  var setLoading = loadingPair[1]
  var loadErrorPair = React.useState('')
  var loadError = loadErrorPair[0]
  var setLoadError = loadErrorPair[1]
  var savingPair = React.useState(false)
  var saving = savingPair[0]
  var setSaving = savingPair[1]
  var saveErrorPair = React.useState('')
  var saveError = saveErrorPair[0]
  var setSaveError = saveErrorPair[1]
  var pendingPair = React.useState(null)
  var pending = pendingPair[0]
  var setPending = pendingPair[1]
  var loadDecisions = React.useCallback(
    function (force) {
      if (embedded) return
      var now = Date.now()
      if (!force) {
        if (stamp && stampRef.current === stamp && lastFetchRef.current) return
        if (lastFetchRef.current && now - lastFetchRef.current < 60000) return
      }
      setLoading(true)
      setLoadError('')
      // 老宿主（还没重载插件）没有 /decisions 路由，会回 404「未知路由」：
      // 这时退回旧路子自己拉全量快照，别让决策页直接空掉。
      var takeFull = function () {
        return fetchJson('state?full=1').then(function (res) {
          if (!res || !res.ok) {
            return { list: [], error: (res && res.error) || '读取全量快照失败' }
          }
          var body = res.body || {}
          var inner = body.state || body
          return { list: inner && Array.isArray(inner.decisions) ? inner.decisions : [], error: '' }
        })
      }
      fetchJson('decisions')
        .then(function (res) {
          if (res && res.ok) return { list: (res.body && Array.isArray(res.body.decisions) && res.body.decisions) || [], error: '' }
          return takeFull()
        })
        .then(function (out) {
          if (!mountedRef.current) return
          setLoading(false)
          if (out.error) {
            setLoadError(out.error)
            return
          }
          lastFetchRef.current = Date.now()
          stampRef.current = stamp
          setFetched(out.list || [])
        })
    },
    [embedded, stamp],
  )

  React.useEffect(
    function () {
      if (embedded) return
      if (!providers.length) return
      loadDecisions(false)
    },
    [embedded, providers.length, loadDecisions],
  )

  var decisions = embedded || fetched || []
  var freeMap = React.useMemo(
    function () {
      return typeof pricingGroupFreeMap === 'function' ? pricingGroupFreeMap(offers) : {}
    },
    [offers],
  )
  var toggle = React.useCallback(function (key) {
    setCollapse(function (prev) {
      var next = Object.assign({}, prev)
      if (next[key]) delete next[key]
      else next[key] = true
      return next
    })
  }, [])

  var visible = React.useMemo(
    function () {
      var text = String(search || '').trim().toLowerCase()
      if (!text) return decisions
      return decisions.filter(function (decision) {
        return String(decision.modelKey || '').toLowerCase().indexOf(text) >= 0
      })
    },
    [decisions, search],
  )

  var busyPair = React.useState('')
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var msgPair = React.useState(null)
  var msg = msgPair[0]
  var setMsg = msgPair[1]

  // 决策侧重：档位表由 daemon 下发（state.decisionModes），默认档取 state.decisionMode；
  // 前端不另抄一份标签，否则改档位要改两处、迟早对不上。
  // 本面板点选了档位就只用它重排这一页——不写 daemon，网页端与网关的选站口径不受影响。
  var modes = Array.isArray(state.decisionModes)
    ? state.decisionModes
    : Array.isArray(api.state && api.state.decisionModes) ? api.state.decisionModes : []
  var daemonMode = String(state.decisionMode || (settings && settings.decisionMode) || 'value')
  var modePair = React.useState(decisionViewMode)
  var localMode = modePair[0]
  var setLocalMode = modePair[1]
  var decisionMode = localMode || daemonMode

  // 「按对话长度看」：只是换个角度看，不改排序、不改准入（模块级初值让切页签后保持）
  var bucketPair = React.useState(decisionSpeedBucket)
  var peakState = (state.peak && state.peak.state) || null
  var peakClock = (state.peak && state.peak.clock) || ''
  // 时段口径：每条决策自己带 decision.slot（后端按它算好了谷价那一套），
  // 缺省才退回此刻的峰谷状态。谷段 = 挂谷价的站按谷价参与比较。
  var slotAware = visible.some(function (decision) {
    return decisionSlotOf(decision, peakState) === 'offpeak'
  })
  // 排序口径的唯一来源是服务端 settings.costBasis——网关选站读的就是它，
  // 页面只是跟着显示，不再自己存一份。轻量 state 没带 settings 时才退回模块级缓存。
  var serverBasisRaw = String(settings.costBasis || '').toLowerCase()
  var serverBasis = serverBasisRaw === 'measured' || serverBasisRaw === 'conservative' ? serverBasisRaw : ''
  var basisPair = React.useState('')
  // 本地先行值：PATCH 在路上的几百毫秒里先按新口径重排，state 一回来就以服务端为准
  var basisPending = basisPair[0]
  var setBasisPending = basisPair[1]
  var basisSavingPair = React.useState(false)
  var basisSaving = basisSavingPair[0]
  var setBasisSaving = basisSavingPair[1]
  var basis = basisPending || serverBasis || decisionPanelBasis
  var measured = basis === 'measured'
  var bucketKey = bucketPair[0]
  var setBucketKey = bucketPair[1]

  /** 点档位立刻生效（本地状态，不等网络），点了再点回去等于跟随 daemon。 */
  function pickDecisionMode(key) {
    var next = String(key || '')
    if (!next) return
    var meta = modes.filter(function (m) { return m.key === next })[0] || {}
    decisionViewMode = next
    setLocalMode(next)
    setMsg({
      kind: 'ok',
      text: '本页已按「' + (meta.label || next) + '」重排（只影响这张表；网页端与网关的选站口径不变）',
    })
  }

  /**
   * 排序口径：保守（不含缓存折扣）↔ 实测（按每条供给自己的命中率折算）。
   *
   * 它是服务端设置 settings.costBasis：网关选站读同一个值，所以切完「表格第 1 行」
   * 和「当前」永远是同一家——不能再出现「第 1 行最便宜，当前却在第 7 行」。
   * 先本地重排（点下去立刻生效），PATCH 成功再重拉 state 校准。
   */
  function toggleBasis() {
    if (basisSaving) return
    var next = measured ? 'conservative' : 'measured'
    setBasisPending(next)
    setBasisSaving(true)
    setMsg(null)
    writeOp('PATCH', '/api/settings', { costBasis: next }).then(function (res) {
      setBasisSaving(false)
      if (!res || !res.ok) {
        setBasisPending('')
        var err = res && res.error
        var text = err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
        setMsg({ kind: 'err', text: '切换排序口径失败：' + text })
        return
      }
      decisionPanelBasis = next
      setMsg({
        kind: 'ok',
        text:
          next === 'measured'
            ? '已切到实测口径：表格和网关都按「你实际大概会付多少」排'
            : '已切回保守口径：表格和网关都按名义单价排（不赌缓存命中）',
      })
      if (api.reload) {
        Promise.resolve(api.reload()).then(
          function () {
            setBasisPending('')
          },
          function () {
            setBasisPending('')
          },
        )
      } else {
        setBasisPending('')
      }
    })
  }

  var mountedRef = React.useRef(true)
  var lastFetchRef = React.useRef(0)
  var stampRef = React.useRef('')
  var stamp = String(at === undefined || at === null ? '' : at)

  React.useEffect(function () {
    mountedRef.current = true
    return function () {
      mountedRef.current = false
    }
  }, [])


  function saveOrder(decision, order, okText) {
    if (busy) return
    setBusy(decision.modelKey)
    setMsg(null)
    writeOp('PUT', '/api/decisions/' + encodeURIComponent(decision.modelKey) + '/order', { order: order }).then(
      function (res) {
        setBusy('')
        if (res && res.ok) {
          setMsg({ kind: 'ok', text: okText || '排序已保存' })
          loadDecisions(true)
        } else {
          var err = res && res.error
          var text = err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
          setMsg({ kind: 'err', text: '排序保存失败：' + text })
        }
      },
    )
  }

  /** 与网页版 move-up/move-down 同逻辑：只在「可路由」的候选之间调换。 */
  function moveCandidate(decision, offerId, direction) {
    var ids = (decision.candidates || [])
      .filter(function (c) {
        return c.routable
      })
      .map(function (c) {
        return c.offerId
      })
    var index = ids.indexOf(offerId)
    var target = direction === 'up' ? index - 1 : index + 1
    if (index === -1 || target < 0 || target >= ids.length) return
    var tmp = ids[index]
    ids[index] = ids[target]
    ids[target] = tmp
    saveOrder(decision, ids)
  }

  /** 置顶：冻结当前排头（把可路由候选的现有顺序整体写成手动顺序），再点一次清空手动顺序。
   *  和网页版同语义：不挑站、不换站，只是让「谁先上」别在一次抖动里被重排。 */
  function pinTop(decision, offerId) {
    var ids = (decision.candidates || [])
      .filter(function (c) {
        return c.routable
      })
      .map(function (c) {
        return c.offerId
      })
    if (!ids.length) return
    var isPinned = Boolean(decision.manual) && ids[0] === offerId
    saveOrder(
      decision,
      isPinned ? [] : ids,
      isPinned ? '已取消置顶，回到自动排序' : '已固定排头顺序，进入手动模式',
    )
  }

  // 排序键列要显示「当前这一档」的名字（和网页端一样：表头副标题就是档位名），
  // 否则用户切到「价格」后看到一列数字却不知是名义价还是有效成本。
  var modeMeta = modes.filter(function (m) { return m.key === decisionMode })[0] || { label: '性价比' }
  // daemon 自己的档位名：本页重排后要能说清「真实选站按哪一档」
  var daemonModeMeta = modes.filter(function (m) { return m.key === daemonMode })[0] || { label: '性价比' }

  var ctx = React.useMemo(
    function () {
      return {
        settings: settings, collapse: collapse, toggle: toggle, freeMap: freeMap, offers: offers, busy: busy,
        move: moveCandidate, reset: saveOrder, pin: pinTop, bucketKey: bucketKey,
        modeKey: decisionMode, modeLabel: modeMeta.label,
        slotAware: slotAware, peakClock: peakClock, peakState: peakState,
        basis: basis, measured: measured,
        // 手动顺序的权威副本（置顶/↑↓ 落库的那份）：页面必须认它，否则「点了置顶却不在最上面，
        // 但网关确实在调它」。后端也在同一份数据上选站。
        manualOrder: (state && state.manualOrder) || {},
        modeDiff: decisionMode !== daemonMode, daemonModeKey: daemonMode, daemonModeLabel: daemonModeMeta.label,
      }
    },
    [settings, collapse, toggle, freeMap, offers, busy, bucketKey, decisionMode, modeMeta.label, daemonMode, daemonModeMeta.label, slotAware, peakClock, peakState, basis, measured, state],
  )

  var panels = React.useMemo(
    function () {
      return visible.map(function (decision) {
        return decisionPanel(decision, ctx)
      })
    },
    [visible, ctx],
  )

  var allowUntrusted = pending === null ? Boolean(settings.allowUntrusted) : Boolean(pending)

  function saveAllowUntrusted(next) {
    setPending(next)
    setSaving(true)
    setSaveError('')
    writeOp('PATCH', '/api/settings', { allowUntrusted: next }).then(function (res) {
      setSaving(false)
      if (!res || !res.ok) {
        setPending(null)
        setSaveError((res && (res.error || res.message)) || '保存失败')
        return
      }
      if (api.reload) {
        Promise.resolve(api.reload()).then(
          function () {
            setPending(null)
          },
          function () {
            setPending(null)
          },
        )
      } else {
        setPending(null)
      }
    })
  }

  if (!providers.length) {
    return h(
      'section',
      { className: 'view wide' },
      h(
        'div',
        { className: 'empty' },
        h('h3', null, '还没有站点'),
        h('p', null, '先添加站点并同步模型，这里会显示路由怎么选。'),
        h(
          'button',
          {
            className: 'primary',
            type: 'button',
            onClick: function () {
              if (props.onGoTab) props.onGoTab('monitor')
            },
          },
          Icon('plus', { size: 14 }),
          '新增站点',
        ),
      ),
    )
  }

  if (!decisions.length) {
    return h(
      'section',
      { className: 'view wide' },
      loading
        ? h('p', { className: 'hint' }, '正在读取决策数据（GET /api/manage-api/decisions）…')
        : loadError
          ? h(
              'div',
              { className: 'alert' },
              h(
                'div',
                { className: 'grow' },
                h('div', { className: 'name' }, '读不到决策数据'),
                h('div', { className: 'desc' }, loadError),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ghost tiny',
                  onClick: function () {
                    loadDecisions(true)
                  },
                },
                Icon('refresh', { size: 14 }),
                '重试',
              ),
            )
          : h(
              'div',
              { className: 'empty' },
              h('h3', null, '还没有可决策的模型'),
              h('p', null, '先在比价页给模型填上价格。'),
            ),
    )
  }

  return h(
    'section',
    { className: 'view wide' },
    // 工具条一行两段：左「决策侧重」（只改排序口径）+「按对话长度看」（只改这一页的显示口径），
// 右侧搜索与匹配计数。网页版 0.5 同款排布——两个 seg 都不该各占一整行，那会把表推下一屏；
    // 也不再给「刷新决策」按钮（顶栏的刷新就是全站刷新，决策跟着 state 一起回来）。
    h(
      'div',
      { className: 'toolbar' },
      h(DecisionModeSwitch, {
        modes: modes,
        current: decisionMode,
        saving: false,
        onPick: pickDecisionMode,
        inline: true,
      }),
      h(DecisionBucketSwitch, {
        current: bucketKey,
        onPick: function (key) {
          decisionSpeedBucket = key
          setBucketKey(key)
        },
        inline: true,
      }),
      h(
        'div',
        { className: 'toolbar-right' },
        h('input', {
          id: 'decision-search',
          className: 'search',
          type: 'search',
          placeholder: '搜索模型名…',
          value: search,
          onChange: function (event) {
            setSearch(event.target.value)
          },
        }),
        h('span', { className: 'hint', style: { margin: 0 } }, visible.length + ' / ' + decisions.length + ' 个模型'),
        h(
          'button',
          {
            type: 'button',
            className: 'with-icon',
            'aria-pressed': measured,
            disabled: basisSaving,
            // 它现在是服务端设置（settings.costBasis），网关选站读同一个值
            title: '切换排序口径：表格怎么排，网关就按同一口径选站——第 1 行永远是它下一次会调的那条',
            onClick: toggleBasis,
          },
          Icon('swap', { size: 14 }),
          '排序口径：' + (measured ? '实测' : '保守'),
        ),
        state.peak
          ? h(
              'span',
              {
                className: 'phase-pill ' + (peakState === 'offpeak' ? 'is-off' : 'is-peak'),
                title:
                  '峰段：工作日 09-12、14-18；其余时段与周末按谷价' +
                  (peakState === 'offpeak' ? '\n谷段：分时段计价的站按谷价参与比较和选站' : ''),
              },
              h('span', { className: 'phase-dot' }),
              '当前 ' + peakClock + ' 处于' + (peakState === 'peak' ? '峰段' : '谷段'),
            )
          : null,
      ),
    ),
    loadError
      ? h(
          'div',
          { className: 'alert' },
          h('div', { className: 'grow' }, h('div', { className: 'name' }, '决策没刷新成功'), h('div', { className: 'desc' }, loadError)),
        )
      : null,
    msg
      ? h(
          'p',
          { className: 'msg-line ' + (msg.kind === 'err' ? 'is-err' : 'is-ok'), role: msg.kind === 'err' ? 'alert' : 'status' },
          msg.text,
        )
      : null,
    saveError
      ? h(
          'div',
          { className: 'alert danger' },
          h('div', { className: 'grow' }, h('div', { className: 'name' }, '保存失败'), h('div', { className: 'desc' }, saveError)),
        )
      : null,
    h('div', { className: 'dec-head-foot' },
      h(DecisionUntrustedSwitch, {
        settings: settings,
        loading: loading,
        saving: saving,
        checked: allowUntrusted,
        onChange: saveAllowUntrusted,
      }),
      h('button', {
        type: 'button',
        className: 'dec-notes-toggle',
        'aria-expanded': notesOpen ? 'true' : 'false',
        onClick: function () { setNotesOpen(!notesOpen) },
      }, '排序规则与口径说明')),
    notesOpen
      ? h('div', { className: 'dec-notes-body' },
          h('p', { className: 'hint' }, decisionLiveHitText(state)),
          measured
            ? h(
                'p',
                { className: 'hint' },
                '实测口径：按每条供给自己的缓存命中率折算，主数字是「你实际大概会付多少」。表格和网关都按这个口径选站——第 1 行就是它下一次会调的那条。',
              )
            : null,
          slotAware
            ? h(
                'p',
                { className: 'hint' },
                '谷段：排序键用谷价（分时段计价的站半价），价格列显示谷价、副行写峰价。网关选站也走同一口径，所以表格第 1 行就是它下一次会调的那条。',
              )
            : null,
          h(
            'p',
            { className: 'hint' },
            '按上方「决策侧重」排序（' + modeMeta.label + (modeMeta.desc ? '：' + modeMeta.desc : '') +
              '），想改「可用」那几条的先后就拖动行首的 ⠿ 把手，或者点「置顶」把它挪到第一位——这两件事都会写成手动顺序，网关下一次选站就按它来。不可信的站不会因为你拖它而排到前面，排序偏好也改不了准入。',
          ),
          h(
            'p',
            { className: 'hint' },
            '注意：',
            h('b', null, '同一个模型在不同站的状态是各自独立的'),
            '（A 站健康、B 站掉包很正常），所以这里按「站 × 模型」逐条评估，状态下方会写明具体原因。',
          ),
        )
      : null,
    panels,
  )
}
