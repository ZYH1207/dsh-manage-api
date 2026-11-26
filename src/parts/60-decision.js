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

function decisionRow(candidate, index, decision, ctx) {
  var badge = decisionStatus(candidate)
  var isChosen = candidate.offerId === decision.chosenOfferId
  var busy = ctx.busy !== '' && ctx.busy !== decision.modelKey
  var arrows = candidate.routable
    ? [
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
        h(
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
        ),
      ]
    : null
  var showUpstream = candidate.upstreamName && candidate.upstreamName !== decision.modelKey
  // 质量列：daemon 0.4 起质量 = 可靠度（可用率 × 完整性）× 体验分（首字分^0.6 × 速度分^0.4，
  // 尺子是同模型在售供给的中位）。只给最终值的话，看到 2.38 会以为算错了，所以拆开写。
  // 用户明确要求：三行纯文本，不用彩色、不折叠、不靠悬浮——所以在窄列里就折两行小字。
  var qualitySub = null
  if (candidate.quality !== null && candidate.quality !== undefined) {
    var expScore = Number(candidate.experience)
    var reliability =
      Number.isFinite(expScore) && expScore > 0 ? candidate.quality / expScore : candidate.quality
    var expDetail = candidate.experienceDetail || {}
    var expText = Number.isFinite(expScore)
      ? Math.abs(expScore - 1) > 0.005
        ? '体验 ' + expScore.toFixed(2) + (expDetail.tier === 'real' ? '' : '（探针）')
        : '体验中位'
      : ''
    qualitySub = h(
      'div',
      null,
      h(
        'div',
        {
          className: 'sub',
          title: '质量 = 可靠度 × 体验分。可靠度 = 可用率 × 完整性；体验分 = 首字分^0.6 × 速度分^0.4，尺子是同模型中位，1.00 就是中位水平（>1 表示比中位快，不封顶）',
        },
        '可靠度 ' + reliability.toFixed(2) + (expText ? ' × ' + expText : ''),
      ),
      Number.isFinite(Number(candidate.samples))
        ? h('div', { className: 'sub' }, fmtInt(candidate.samples) + ' 样本')
        : null,
    )
  }
  // 缓存命中率：不出新列（不动表头布局），挂在价格格下面。
  // 三种出处必须分开写：实测=经过网关的逐单记账加权；探针=合成短前缀连发两次；
  // 先验=没测到时按全局中位折算（不当作 0，否则新站会被系统性排到后面）。
  var priceSub = null
  var hitRate = candidate.cacheHitRate
  if (typeof hitRate === 'number') {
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
    priceSub = h(
      'div',
      {
        className: 'sub',
        title:
          '命中率出处：实测=经过网关的逐单记账加权（冷启动单已剔除）；探针=固定长前缀连发两次的合成测试；先验=没测到时按全局中位折算，不当作 0',
      },
      '命中 ' + Math.round(hitRate * 100) + '%' + (hitTag ? ' · ' + hitTag : ''),
    )
  }

  return h(
    'tr',
    { key: candidate.offerId || 'c' + index, className: isChosen ? 'cheapest' : undefined },
    h('td', { style: { whiteSpace: 'nowrap' } }, arrows),
    h('td', { className: 'num', style: { color: 'var(--faint)' } }, index + 1),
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
      showUpstream ? h('div', { className: 'sub mono' }, candidate.upstreamName) : null,
    ),
    h(
      'td',
      null,
      candidate.group
        ? h(
            'span',
            {
              className: 'badge ' + (typeof pricingGroupChipClass === 'function' ? pricingGroupChipClass(ctx.offers, candidate.providerId, candidate.group) : ''),
            },
            candidate.group,
          )
        : h('span', { style: { color: 'var(--faint)' } }, '默认'),
    ),
    h('td', { className: 'num' }, candidate.price === null || candidate.price === undefined ? '—' : decisionPriceText(candidate.price, ctx.settings), priceSub),
    h(
      'td',
      { className: 'num' },
      candidate.quality === null || candidate.quality === undefined ? '—' : Number(candidate.quality).toFixed(2),
      qualitySub,
    ),
    h(
      'td',
      { className: 'num' },
      candidate.effective === null || candidate.effective === undefined ? '—' : decisionPriceText(candidate.effective, ctx.settings),
    ),
    h('td', { className: 'num' }, candidate.ttftMs === null || candidate.ttftMs === undefined ? '—' : candidate.ttftMs + 'ms'),
    h(
      'td',
      null,
      h('span', { className: 'badge ' + badge.cls }, badge.label),
      candidate.statusReason ? h('div', { className: 'sub' }, candidate.statusReason) : null,
    ),
  )
}

function decisionPanel(decision, ctx) {
  var panelKey = 'decision:' + decision.modelKey
  var isCollapsed = Boolean(ctx.collapse[panelKey])
  var candidates = Array.isArray(decision.candidates) ? decision.candidates : []
  var rows = candidates.map(function (candidate, index) {
    return decisionRow(candidate, index, decision, ctx)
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
      h('span', { className: 'spread' }, decision.chosenProviderName ? '当前选 ' + decision.chosenProviderName : '没有可用供给'),
      decision.manual
        ? h(
            'button',
            {
              type: 'button',
              className: 'ghost tiny',
              disabled: ctx.busy !== '',
              title: '清掉手动顺序，恢复「有效成本 = 价格 ÷ 质量」自动排序',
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
              h('th', { style: { width: '66px' } }),
              h('th', { className: 'num' }, '#'),
              h('th', null, '站点'),
              h('th', null, '分组'),
              h('th', { className: 'num' }, '价格'),
              h('th', { className: 'num' }, '质量'),
              h('th', { className: 'num' }, '有效成本'),
              h('th', { className: 'num' }, '首字'),
              h('th', null, '状态'),
            ),
          ),
          h('tbody', null, rows),
        ),
  )
}

/**
 * 「决策侧重」分段控件（照网页版 mode-inline）：三档离散选项，点一下写入
 * PATCH /api/settings { decisionMode }，再重取决策。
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
  return h('div', { className: 'mode-inline', style: { marginBottom: '10px' }, title: active && active.desc ? active.desc : '' },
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
        h('span', null, '探针判定可疑（指纹不符 / 输出截断 / 用量虚报 / 评分过期）的站，也按有效成本正常参与选站'),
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
              '它们仍然按「价格 ÷ 质量」排序——质量差一半，成本就翻倍，只有便宜到足够多才会被选中。快慢由质量里的体验分折算，不受这个开关影响。如果你更在意输出是否可信，把这个开关关掉。',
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

  // 决策侧重：档位表由 daemon 下发（state.decisionModes），当前档 state.decisionMode；
  // 前端不另抄一份标签，否则改档位要改两处、迟早对不上。
  var modes = Array.isArray(state.decisionModes)
    ? state.decisionModes
    : Array.isArray(api.state && api.state.decisionModes) ? api.state.decisionModes : []
  var decisionMode = String(state.decisionMode || (settings && settings.decisionMode) || 'value')
  var modeSavingPair = React.useState(false)
  var modeSaving = modeSavingPair[0]
  var setModeSaving = modeSavingPair[1]

  function pickDecisionMode(key) {
    var next = String(key || '')
    if (!next || next === decisionMode || modeSaving) return
    setModeSaving(true)
    setMsg({ kind: 'ok', text: '正在切换排序口径…' })
    writeOp('PATCH', '/api/settings', { decisionMode: next })
      .then(function (res) {
        setModeSaving(false)
        if (!(res && res.ok)) {
          setMsg({ kind: 'err', text: '切换失败：' + ((res && res.error && res.error.message) || res.error || '未知错误') })
          return
        }
        setMsg({ kind: 'ok', text: '已切到「' + (modes.filter(function (m) { return m.key === next })[0] || {}).label + '」：下面的顺序已经按新口径重排' })
        loadDecisions(true)
      }, function (error) {
        setModeSaving(false)
        setMsg({ kind: 'err', text: '切换失败：' + (error && error.message ? error.message : String(error)) })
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

  var ctx = React.useMemo(
    function () {
      return { settings: settings, collapse: collapse, toggle: toggle, freeMap: freeMap, offers: offers, busy: busy, move: moveCandidate, reset: saveOrder }
    },
    [settings, collapse, toggle, freeMap, offers, busy],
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
    h(
      'div',
      { className: 'toolbar' },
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
      h('span', { className: 'grow' }),
      h(
        'button',
        {
          type: 'button',
          className: 'with-icon',
          disabled: loading,
          title: '决策候选由 host 从 daemon 全量快照里摘出来，只有几 KB；点了才重新取',
          onClick: function () {
            loadDecisions(true)
          },
        },
        Icon('refresh', { size: 14 }),
        loading ? '读取中…' : '刷新决策',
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
    h(DecisionModeSwitch, {
      modes: modes,
      current: decisionMode,
      saving: modeSaving || loading,
      onPick: pickDecisionMode,
    }),
    h(DecisionUntrustedSwitch, {
      settings: settings,
      loading: loading,
      saving: saving,
      checked: allowUntrusted,
      onChange: saveAllowUntrusted,
    }),
    saveError
      ? h(
          'div',
          { className: 'alert danger' },
          h('div', { className: 'grow' }, h('div', { className: 'name' }, '保存失败'), h('div', { className: 'desc' }, saveError)),
        )
      : null,
    h('p', { className: 'hint' }, decisionLiveHitText(state)),
    h('p', { className: 'hint' }, '默认按「有效成本 = 混合价 ÷ 质量」排序：混合价按输入/输出占比加权，输入价再按实测缓存命中率打折（命中越多越便宜，折扣系数默认 0.9）；质量 = 可靠度 × 体验分。用 ↑↓ 手动调整「可用」那几条的先后——不可信的站不会因为你拖它而排到前面。'),
    h(
      'p',
      { className: 'hint' },
      '注意：',
      h('b', null, '同一个模型在不同站的状态是各自独立的'),
      '（A 站健康、B 站掉包很正常），所以这里按「站 × 模型」逐条评估，状态下方会写明具体原因。',
    ),
    panels,
  )
}
