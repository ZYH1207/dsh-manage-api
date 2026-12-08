// dsh-manage-api — Client 半边（手写 bundle，无构建步骤）。
//
// ## 视觉语言
//
// 直接沿用 ManageAPI 网页版（`web/style.css` 的作用域化副本，见 lib/theme.js）：
// 同样的 token（灰底 + 单一青色强调色、12px 圆角、5 档字阶）、同样的
// .topbar / .card / .table-wrap / .stats / .badge / .notice 结构。
// 所有选择器都挂在 `.ma-root` 下，注入宿主页面不会污染宿主样式。
//
// 为什么不用 iframe：宿主明确禁止，且 iframe 里拿不到主题 token、明暗切换和 locale。
// 所以这里是「把网页版的样式搬过来 + 把 DOM 用 React 重写一遍」。
//
// ## 运行环境
//
// client 跑在沙箱渲染进程：sandbox:true / contextIsolation:true / nodeIntegration:false
// → 没有 process、读不了盘。所有数据都走 host 的 /api/manage-api/* route。
// 每一处 fetch 都必须兜底：任何一环失败只应"少一块内容"，绝不能让整页崩。
window.__ModuleLoader__.load({
  id: 'dsh-manage-api',
  factory: function (require) {
    'use strict'

    var React = require('react')
    var h = React.createElement
    var name = 'dsh-manage-api'
    // slots 是硬依赖：写在 inject 里，宿主会等它就绪再激活本插件。
    var inject = ['slots']

    var API_PREFIX = 'manage-api'

    // ── 样式（由 tools/vendor-theme.mjs 从 ManageAPI/web/style.css 生成） ──
    // >>> theme:begin
    // 由 tools/embed-theme.mjs 从 lib/theme.js 灌入，请勿手改这一段。
    var THEME_CSS = ".ma-root { --bg: #fafafa; --surface: #ffffff; --surface-2: #fbfbfc; --hover: #f4f4f5; --code-bg: #f4f4f5; --divider: #f0f0f2; --border: #e6e6e9; --border-strong: #d4d4d9; --text: #14161a; --muted: #616a76; --faint: #68707c; --accent: #0f766e; --accent-soft: #ecfdf5; --accent-mid: #99f6e4; --success: #0f9d6b; --success-soft: #f1fbf6; --row-cheapest-hover: #f0fbf6; --danger: #b42318; --danger-strong: #e0483f; --danger-soft: #fef3f2; --warn: #92400e; --warn-strong: #e0a216; --warn-soft: #fffaeb; --info: #3b5bdb; --info-soft: #eef1fd; --info-border: #d9e0fb; --radius: 12px; --shadow: 0 1px 2px rgba(16, 24, 40, 0.04); --topbar-bg: rgba(255, 255, 255, 0.86); --warn-border: #f2e2be; --danger-border: #f2d7d4; --alert-desc: #5a636e; --fs-1: 12px; --fs-2: 12px; --fs-3: 13px; --fs-4: 15px; --fs-5: 22px; --quota-track: #eff0f2; --quota-fill: #0f9d6b; --quota-warn: #e0a216; --quota-empty: #c9ced6; --bar-zero: #e4e6e9; }\n.ma-root[data-ma-theme='dark'] { --bg: #0b0d10; --surface: #111418; --surface-2: #14181d; --hover: #191e24; --code-bg: #171b21; --divider: #1b2027; --border: #232a32; --border-strong: #333c46; --text: #e8edf3; --muted: #98a4b3; --faint: #76828f; --accent: #34d399; --accent-soft: rgba(52, 211, 153, 0.10); --accent-mid: rgba(52, 211, 153, 0.40); --success: #34d399; --success-soft: rgba(52, 211, 153, 0.07); --row-cheapest-hover: rgba(52, 211, 153, 0.08); --danger: #f87171; --danger-strong: #ef4444; --danger-soft: rgba(248, 113, 113, 0.10); --warn: #fbbf24; --warn-strong: #f59e0b; --warn-soft: rgba(251, 191, 36, 0.10); --info: #93a7f8; --info-soft: rgba(147, 167, 248, 0.14); --info-border: rgba(147, 167, 248, 0.30); --shadow: 0 1px 2px rgba(0, 0, 0, 0.40); --topbar-bg: rgba(11, 13, 16, 0.86); --warn-border: rgba(251, 191, 36, 0.28); --danger-border: rgba(248, 113, 113, 0.42); --alert-desc: rgba(255, 255, 255, 0.76); --quota-track: #222a33; --quota-fill: #34d399; --quota-warn: #fbbf24; --quota-empty: #3a4450; --bar-zero: #232a32; color-scheme: dark; }\n.ma-root, .ma-root * { box-sizing: border-box; }\n.ma-root { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, \"Microsoft YaHei\", sans-serif; font-size: 13px; line-height: 1.62; font-variant-numeric: tabular-nums; -webkit-font-smoothing: antialiased; }\n.ma-root h1, .ma-root h2, .ma-root h3 { margin: 0; font-weight: 500; }\n.ma-root button { font: inherit; cursor: pointer; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); padding: 5px 11px; border-radius: 8px; transition: background 0.15s, border-color 0.15s, color 0.15s; }\n.ma-root button:hover { background: var(--hover); }\n.ma-root button:active { background: var(--code-bg); }\n.ma-root button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }\n.ma-root button.primary:hover { background: #0d655d; border-color: #0d655d; }\n.ma-root[data-ma-theme='dark'] button.primary { color: #06231b; }\n.ma-root[data-ma-theme='dark'] button.primary:hover { background: #6ee7b7; border-color: #6ee7b7; }\n.ma-root button.ghost { border-color: transparent; color: var(--muted); padding: 4px 8px; }\n.ma-root button.ghost:hover { background: var(--hover); color: var(--text); }\n.ma-root button.ghost.pinned { color: var(--accent); background: var(--accent-soft); border-color: var(--accent-mid); }\n.ma-root button.ghost.pinned:hover { background: var(--accent-soft); color: var(--accent); }\n.ma-root button.danger { color: var(--danger); border-color: var(--danger-border); }\n.ma-root button.danger:hover { background: var(--danger-soft); border-color: var(--danger); }\n.ma-root button:disabled { opacity: 0.5; cursor: default; }\n.ma-root button.is-busy { opacity: 0.6; pointer-events: none; position: relative; }\n.ma-root button.is-busy::after { content: ''; display: inline-block; width: 10px; height: 10px; margin-left: 6px; vertical-align: -1px; border-radius: 50%; border: 2px solid currentColor; border-top-color: transparent; animation: ma-busy-spin 0.7s linear infinite; }\n@keyframes ma-busy-spin { to { transform: rotate(360deg); } }\n.ma-root input, .ma-root select { font: inherit; color: inherit; background: var(--surface); border: 1px solid var(--border-strong); border-radius: 8px; padding: 5px 9px; width: 100%; transition: border-color 0.15s, box-shadow 0.15s; }\n.ma-root input:focus, .ma-root select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }\n.ma-root .shell { display: flex; height: 100vh; overflow: hidden; }\n.ma-root .sidebar { width: 216px; flex-shrink: 0; background: var(--bg); border-right: 1px solid var(--border); display: flex; flex-direction: column; padding: 14px 0 12px; }\n.ma-root .brand { display: flex; align-items: center; gap: 9px; padding: 0 16px 18px; }\n.ma-root .logo { width: 26px; height: 26px; display: grid; place-items: center; border-radius: 7px; background: linear-gradient(140deg, var(--accent), #115e59); color: #fff; flex-shrink: 0; box-shadow: none; }\n.ma-root .logo svg { width: 16px; height: 16px; }\n.ma-root .brand-text { display: flex; flex-direction: column; line-height: 1.25; }\n.ma-root .brand h1 { font-size: 13px; font-weight: 600; letter-spacing: 0.2px; }\n.ma-root .brand .sub { color: var(--faint); font-size: 12px; }\n.ma-root .nav { display: flex; flex-direction: column; gap: 2px; padding: 0 10px; flex: 1; overflow-y: auto; }\n.ma-root .nav button { display: flex; align-items: center; gap: 10px; border: 1px solid transparent; background: none; text-align: left; padding: 7px 9px; border-radius: 8px; color: var(--muted); font-size: 13px; position: relative; transition: background 0.12s, color 0.12s, border-color 0.12s; }\n.ma-root .nav button svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; opacity: 0.7; }\n.ma-root .nav-text { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }\n.ma-root .nav-title { font-size: 13px; }\n.ma-root .nav-desc { font-size: 12px; color: var(--faint); margin-top: 1px; white-space: nowrap; }\n.ma-root .nav button:hover { background: var(--hover); color: var(--text); }\n.ma-root .nav button:hover svg { opacity: 1; }\n.ma-root .nav button.active { background: var(--surface); border-color: var(--border); color: var(--text); font-weight: 500; box-shadow: var(--shadow); }\n.ma-root .nav button.active svg { opacity: 1; color: var(--accent); }\n.ma-root .nav button.active .nav-desc { color: var(--accent); opacity: 0.7; }\n.ma-root .sidebar-foot { margin-top: auto; padding: 10px 10px 4px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }\n.ma-root .side-link { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; border: none; background: none; border-radius: 9px; color: var(--muted); font-size: 13px; text-align: left; cursor: pointer; transition: background 0.12s, color 0.12s; }\n.ma-root .side-link:hover { background: var(--hover); color: var(--text); }\n.ma-root .side-link svg { width: 17px; height: 17px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.ma-root .side-link span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.ma-root .sidebar { transition: width 0.18s ease; }\n.ma-root .sidebar.collapsed { width: 64px; }\n.ma-root .sidebar.collapsed .brand { justify-content: center; padding: 0 0 18px; }\n.ma-root .sidebar.collapsed .brand-text { display: none; }\n.ma-root .sidebar.collapsed .nav { padding: 0 8px; }\n.ma-root .sidebar.collapsed .nav-text { display: none; }\n.ma-root .sidebar.collapsed .nav button { justify-content: center; padding: 9px 0; }\n.ma-root .sidebar.collapsed .nav button.active::before { left: -8px; }\n.ma-root .sidebar.collapsed .sidebar-foot { padding: 10px 8px 4px; }\n.ma-root .sidebar.collapsed .side-link { justify-content: center; padding: 9px 0; }\n.ma-root .sidebar.collapsed .side-link span { display: none; }\n.ma-root .sidebar.collapsed #sidebar-toggle svg { transform: rotate(180deg); }\n.ma-root .modal { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; }\n.ma-root .modal[hidden] { display: none; }\n.ma-root .modal-backdrop { position: absolute; inset: 0; background: rgba(15, 26, 23, 0.32); backdrop-filter: blur(2px); }\n.ma-root .modal-panel { position: relative; width: min(700px, calc(100vw - 40px)); max-height: min(740px, calc(100vh - 60px)); background: var(--surface); border-radius: 14px; box-shadow: 0 20px 50px rgba(15, 26, 23, 0.18); display: flex; flex-direction: column; overflow: hidden; }\n.ma-root .modal-head { display: flex; align-items: center; justify-content: space-between; padding: 15px 20px; border-bottom: 1px solid var(--border); flex-shrink: 0; }\n.ma-root .modal-head h3 { font-size: 15px; font-weight: 600; }\n.ma-root .diagnose-text { width: 100%; resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55; color: var(--text); background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; }\n.ma-root .modal-body { padding: 18px 22px 26px; overflow-y: auto; font-size: 13px; line-height: 1.95; color: var(--muted); }\n.ma-root .modal-body p { margin: 0; }\n.ma-root .modal-body h4 { margin: 20px 0 6px; font-size: 13px; color: var(--text); font-weight: 600; }\n.ma-root .modal-body h5 { margin: 14px 0 4px; font-size: 13px; color: var(--accent); font-weight: 600; }\n.ma-root .modal-body h5 + p { margin-top: 0; }\n.ma-root .modal-body b { color: var(--text); font-weight: 500; }\n.ma-root .modal-body code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: var(--code-bg); padding: 1px 5px; border-radius: 4px; color: var(--text); }\n.ma-root .contact-intro { display: flex; align-items: center; gap: 14px; padding-bottom: 18px; margin-bottom: 18px; border-bottom: 1px solid var(--border); }\n.ma-root .contact-logo { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(135deg, var(--accent), #14b8a6); color: #fff; flex-shrink: 0; box-shadow: 0 3px 10px rgba(15, 110, 86, 0.2); }\n.ma-root .contact-logo svg { width: 22px; height: 22px; }\n.ma-root .contact-name { font-size: 15px; font-weight: 600; color: var(--text); }\n.ma-root .contact-tagline { font-size: 12px; color: var(--faint); margin-top: 2px; }\n.ma-root .contact-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }\n.ma-root .contact-card { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; cursor: pointer; background: var(--surface); transition: border-color 0.15s, background 0.15s, transform 0.1s; }\n.ma-root .contact-card:hover { border-color: var(--accent-mid); background: var(--accent-soft); }\n.ma-root .contact-card:active { transform: scale(0.985); }\n.ma-root .contact-icon { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: var(--hover); color: var(--muted); flex-shrink: 0; transition: background 0.15s, color 0.15s; }\n.ma-root .contact-card:hover .contact-icon { background: #fff; color: var(--accent); }\n.ma-root .contact-icon svg { width: 17px; height: 17px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.ma-root .contact-text { display: flex; flex-direction: column; min-width: 0; }\n.ma-root .contact-text b { font-size: 13px; font-weight: 500; color: var(--text); }\n.ma-root .contact-text span { font-size: 12px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.ma-root .contact-note { margin-top: 18px !important; font-size: 12px !important; color: var(--faint) !important; }\n.ma-root .contact-empty { font-size: 12px; color: var(--faint); line-height: 1.9; }\n.ma-root .contact-empty code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: var(--code-bg); padding: 1px 5px; border-radius: 4px; }\n@media (max-width: 560px) {\n  .ma-root .contact-grid { grid-template-columns: 1fr; }\n}\n.ma-root .doc { max-width: 800px; font-size: 13px; line-height: 1.95; color: var(--muted); }\n.ma-root .doc-lead { font-size: 13px; color: var(--text); margin: 0 0 22px; }\n.ma-root .doc-h3 { font-size: 15px; font-weight: 600; color: var(--text); margin: 34px 0 10px; padding-top: 20px; border-top: 1px solid var(--border); }\n.ma-root .doc-h3:first-of-type { border-top: none; padding-top: 0; margin-top: 24px; }\n.ma-root .doc-h4 { font-size: 13px; font-weight: 600; color: var(--accent); margin: 20px 0 6px; }\n.ma-root .doc p { margin: 0 0 10px; }\n.ma-root .doc b { color: var(--text); font-weight: 500; }\n.ma-root .doc code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: var(--code-bg); padding: 1px 5px; border-radius: 4px; color: var(--text); }\n.ma-root .doc-steps { margin: 0 0 10px; padding-left: 22px; }\n.ma-root .doc-steps li { margin-bottom: 6px; }\n.ma-root .doc-note { margin: 12px 0; padding: 8px 12px; border-left: 2px solid var(--accent); background: var(--accent-soft); border-radius: 0 6px 6px 0; color: var(--muted); }\n.ma-root .doc-note a { color: var(--accent); }\n.ma-root .help-panel { width: min(920px, calc(100vw - 40px)); height: min(760px, calc(100vh - 60px)); }\n.ma-root .help-body { display: flex; flex: 1; min-height: 0; }\n.ma-root .help-toc { width: 186px; flex-shrink: 0; border-right: 1px solid var(--border); overflow-y: auto; padding: 12px 8px 20px; background: var(--surface-2); }\n.ma-root .toc-item { display: block; width: 100%; text-align: left; padding: 5px 10px; border: none; background: none; font-size: 12px; color: var(--muted); border-radius: 6px; cursor: pointer; transition: background 0.12s, color 0.12s; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.ma-root .toc-item.lvl1 { font-weight: 500; color: var(--text); margin-top: 6px; }\n.ma-root .toc-item.lvl2 { padding-left: 20px; font-size: 12px; color: var(--faint); }\n.ma-root .toc-item:hover { background: var(--hover); }\n.ma-root .toc-item.active { background: var(--accent-soft); color: var(--accent); }\n.ma-root .help-content { flex: 1; overflow-y: auto; padding: 18px 26px 34px; }\n.ma-root .help-content .doc { max-width: none; }\n.ma-root .ghost-btn { font-size: 12px; color: var(--faint); text-decoration: none; padding: 4px 8px; border-radius: 6px; }\n.ma-root .ghost-btn:hover { background: var(--hover); color: var(--muted); }\n.ma-root main { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow: hidden; }\n.ma-root .topbar { height: 52px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 0 28px; background: var(--topbar-bg); backdrop-filter: blur(10px); border-bottom: 1px solid var(--border); z-index: 10; }\n.ma-root .topbar-left { display: flex; align-items: baseline; gap: 12px; min-width: 0; }\n.ma-root .topbar-left h2 { font-size: 15px; font-weight: 600; letter-spacing: 0.2px; }\n.ma-root .topbar-sub { font-size: 12px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.ma-root .topbar-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }\n.ma-root .topbar-actions { display: contents; }\n.ma-root .topbar-more-btn { display: none; }\n.ma-root .notify-wrap { position: relative; }\n.ma-root .notify-btn { position: relative; width: 32px; height: 32px; display: grid; place-items: center; padding: 0; border: 1px solid var(--border); background: var(--surface); border-radius: 8px; color: var(--muted); }\n.ma-root .notify-btn:hover { background: var(--hover); color: var(--text); }\n.ma-root .notify-btn .notify-label { display: none; font-size: 13px; }\n.ma-root .notify-btn svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.ma-root .notify-dot { position: absolute; top: 4px; right: 4px; width: 7px; height: 7px; border-radius: 50%; background: var(--danger-strong); border: 1.5px solid var(--surface); }\n.ma-root .notify-panel { position: absolute; top: 40px; right: 0; width: 330px; max-height: 440px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 12px 32px rgba(15, 26, 23, 0.12); overflow: hidden; display: flex; flex-direction: column; z-index: 60; }\n.ma-root .notify-panel[hidden] { display: none; }\n.ma-root .notify-head { display: flex; align-items: center; justify-content: space-between; padding: 9px 14px; border-bottom: 1px solid var(--border); font-size: 12px; color: var(--muted); }\n.ma-root .notify-list { overflow-y: auto; }\n.ma-root .notify-empty { padding: 30px 14px; text-align: center; color: var(--faint); font-size: 12px; }\n.ma-root .notify-item { display: flex; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--divider); }\n.ma-root .notify-item:last-child { border-bottom: none; }\n.ma-root .notify-bar { width: 3px; border-radius: 2px; flex-shrink: 0; background: var(--faint); }\n.ma-root .notify-item.danger .notify-bar { background: var(--danger-strong); }\n.ma-root .notify-item.warn .notify-bar { background: var(--warn-strong); }\n.ma-root .notify-item.info .notify-bar { background: var(--accent-mid); }\n.ma-root .notify-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }\n.ma-root .notify-text b { font-size: 13px; font-weight: 500; color: var(--text); }\n.ma-root .notify-text span { font-size: 12px; color: var(--muted); line-height: 1.5; }\n.ma-root .notify-item.read { opacity: 0.88; }\n.ma-root .notify-item.read .notify-bar { opacity: 0.45; }\n.ma-root .content { flex: 1; overflow-y: auto; padding: 22px 28px 80px; scrollbar-gutter: stable; }\n.ma-root .content > .view { max-width: 1120px; }\n.ma-root .content > .view.wide { max-width: 1680px; }\n@media (max-width: 1100px) {\n  .ma-root .topbar { padding: 0 16px; gap: 10px; }\n  .ma-root .topbar-right { gap: 4px; }\n  .ma-root .topbar-right .top-btn > span[data-i18n] { display: none; }\n  .ma-root .topbar-right .top-btn { padding: 0 8px; }\n  .ma-root #topbar-badges { display: none !important; }\n}\n@media (max-width: 820px) {\n  .ma-root .topbar { position: relative; }\n  .ma-root .topbar-more-btn { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); border-radius: 9px; cursor: pointer; font-size: 12px; }\n  .ma-root .topbar-more-btn svg { width: 16px; height: 16px; fill: currentColor; stroke: none; }\n  .ma-root .topbar-actions { display: none; position: absolute; top: calc(100% + 6px); right: 12px; flex-direction: column; align-items: stretch; gap: 2px; min-width: 210px; padding: 8px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 12px 32px rgba(15, 26, 23, 0.16); z-index: 70; }\n  .ma-root .topbar.is-more-open .topbar-actions { display: flex; }\n  .ma-root .topbar-actions .top-btn { justify-content: flex-start; width: 100%; height: 34px; }\n  .ma-root .topbar-actions .top-btn > span[data-i18n] { display: inline; }\n  .ma-root .topbar-actions .notify-wrap { width: 100%; }\n  .ma-root .topbar-actions .notify-btn { width: 100%; height: 34px; justify-items: start; padding-left: 9px; border: none; background: none; border-radius: 9px; }\n  .ma-root .topbar-actions .notify-btn:hover { background: var(--hover); }\n  .ma-root .topbar-actions .notify-btn { display: flex; align-items: center; gap: 8px; }\n  .ma-root .topbar-actions .notify-btn .notify-label { display: inline; }\n  .ma-root .topbar-actions .notify-btn .notify-dot { position: static; margin-left: auto; }\n  .ma-root .topbar-actions .cur-switch { width: 100%; }\n  .ma-root .topbar-actions .cur-switch button { flex: 1; }\n  .ma-root .topbar-actions .lang-wrap { width: 100%; }\n  .ma-root .topbar-actions .lang-btn { width: 100%; justify-content: flex-start; }\n  .ma-root .topbar-actions #topbar-badges { display: flex !important; padding: 4px 2px; }\n}\n@media (max-width: 820px) {\n  .ma-root .shell { flex-direction: column; height: auto; overflow: visible; }\n  .ma-root .sidebar { width: 100%; height: auto; border-right: none; border-bottom: 1px solid var(--border); padding: 12px 0 0; }\n  .ma-root .brand { padding-bottom: 10px; }\n  .ma-root .nav { flex-direction: row; overflow-x: auto; padding: 0 12px; gap: 2px; flex: none; }\n  .ma-root .nav button { white-space: nowrap; border-radius: 8px 8px 0 0; }\n  .ma-root .nav button.active::before { display: none; }\n  .ma-root .nav button.active { border-radius: 8px; }\n  .ma-root .sidebar-foot { border-top: none; padding: 10px 16px 12px; flex-direction: row; gap: 8px; }\n  .ma-root .sidebar-foot .side-link { width: auto; }\n  .ma-root main { overflow: visible; }\n  .ma-root .topbar { padding: 0 16px; }\n  .ma-root .content { overflow: visible; padding: 18px 16px 60px; }\n}\n.ma-root .headline { padding: 0 0 18px; margin-bottom: 20px; border-bottom: 1px solid var(--border); }\n.ma-root .headline .kicker { font-size: 12px; color: var(--faint); letter-spacing: 1.2px; margin-bottom: 6px; }\n.ma-root .headline .line { font-size: 15px; line-height: 1.7; font-weight: 400; color: var(--muted); }\n.ma-root .headline .line strong { color: var(--text); font-weight: 600; }\n.ma-root .headline .line strong:last-of-type { color: var(--accent); }\n.ma-root .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 22px; }\n.ma-root .stat { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 16px 14px; }\n.ma-root .stat .k { color: var(--faint); font-size: 12px; letter-spacing: 0.4px; }\n.ma-root .stat .v { font-size: 22px; font-weight: 600; letter-spacing: -0.3px; margin-top: 3px; }\n.ma-root .stat .v small { font-size: 12px; color: var(--muted); font-weight: 500; margin-left: 3px; }\n.ma-root .stat .seg.seg-tiny { margin-top: 7px; }\n.ma-root .stat .seg.seg-tiny button { padding: 2px 7px; font-size: 12px; min-width: 0; flex: none; white-space: nowrap; }\n.ma-root .stat .sub { font-size: 12px; color: var(--faint); margin-top: 4px; line-height: 1.3; white-space: normal; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }\n.ma-root .page-title { font-size: 15px; font-weight: 500; }\n.ma-root .page-sub { color: var(--faint); font-size: 12px; margin: 2px 0 18px; }\n.ma-root .notice-list { display: flex; flex-direction: column; gap: 0; margin-bottom: 10px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }\n.ma-root .notice { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--divider); padding: 11px 14px; font-size: 13px; }\n.ma-root .notice:last-child { border-bottom: none; }\n.ma-root .notice .name { font-weight: 500; }\n.ma-root .notice .name::before { content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 8px; vertical-align: 1px; background: var(--warn-strong); }\n.ma-root .notice.danger .name::before { background: var(--danger-strong); }\n.ma-root .notice.calm .name::before { background: var(--success); }\n.ma-root .notice .desc { color: var(--muted); }\n.ma-root .notice .grow { flex: 1; }\n.ma-root .notice-more { border: none; border-radius: 0; border-top: 1px solid var(--divider); background: none; width: 100%; text-align: left; padding: 10px 14px; color: var(--accent); font-size: 12px; }\n.ma-root .notice-more:hover { background: var(--hover); }\n.ma-root .alert-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px; }\n.ma-root .alert { display: flex; align-items: center; gap: 12px; background: var(--warn-soft); border: 1px solid var(--warn-border); border-radius: 10px; padding: 10px 14px; font-size: 13px; }\n.ma-root .alert.danger { background: var(--danger-soft); border-color: var(--danger-border); }\n.ma-root .alert .name { font-weight: 500; }\n.ma-root .alert .desc { color: var(--alert-desc); }\n.ma-root .alert .grow { flex: 1; }\n.ma-root .alert.calm { background: var(--success-soft); border-color: var(--border); }\n.ma-root .note-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 14px; font-size: 12px; line-height: 1.7; color: var(--muted); margin-bottom: 14px; }\n.ma-root .note-card b { color: var(--text); font-weight: 600; }\n.ma-root .note-card code { background: var(--code-bg); padding: 1px 5px; border-radius: 4px; font-size: 12px; }\n.ma-root .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 8px; vertical-align: 1px; background: var(--quota-empty); }\n.ma-root .dot.green { background: var(--success); }\n.ma-root .dot.yellow { background: var(--warn-strong); }\n.ma-root .dot.red { background: var(--danger-strong); }\n.ma-root .score-wrap { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }\n.ma-root .score-bar { width: 54px; height: 4px; background: var(--quota-track); border-radius: 2px; overflow: hidden; flex-shrink: 0; }\n.ma-root .score-bar i { display: block; height: 100%; border-radius: 2px; }\n.ma-root .score-bar i.good { background: var(--success); }\n.ma-root .score-bar i.mid { background: var(--warn-strong); }\n.ma-root .score-bar i.bad { background: var(--danger-strong); }\n.ma-root .bars { display: flex; align-items: flex-end; gap: 3px; height: 132px; padding: 8px 4px 22px; border-bottom: 1px solid var(--border); position: relative; }\n.ma-root .bar-item { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; position: relative; }\n.ma-root .bar { width: 100%; max-width: 26px; margin: 0 auto; background: var(--accent-mid); border-radius: 3px 3px 0 0; min-height: 2px; transition: background 0.15s; }\n.ma-root .bar-item:hover .bar { background: var(--accent); }\n.ma-root .bar-item.zero .bar { background: var(--bar-zero); }\n.ma-root .bar-label { position: absolute; bottom: -18px; left: 0; right: 0; text-align: center; font-size: 12px; color: var(--faint); white-space: nowrap; overflow: hidden; }\n.ma-root .seg { display: inline-flex; gap: 2px; background: var(--hover); padding: 2px; border-radius: 8px; }\n.ma-root .seg button { border: none; background: none; padding: 4px 12px; border-radius: 6px; font-size: 12px; color: var(--muted); }\n.ma-root .seg button:hover { background: var(--hover); }\n.ma-root .seg button.active { background: var(--surface); color: var(--text); font-weight: 500; box-shadow: var(--shadow); }\n.ma-root .field-inline { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); white-space: nowrap; }\n.ma-root .field-inline select, .ma-root .field-inline input { width: auto; padding: 4px 8px; font-size: 12px; }\n.ma-root .group-input { width: 96px; padding: 3px 7px; font-size: 12px; }\n.ma-root button.tiny { padding: 2px 6px; font-size: 12px; line-height: 1.2; vertical-align: middle; }\n.ma-root button.sm { padding: 4px 9px; font-size: 12px; }\n.ma-root .prov-card { padding: 14px 16px; container-type: inline-size; }\n@container (max-width: 400px) {\n  .ma-root .prov-head .hint { display: none; }\n}\n@container (max-width: 460px) {\n  .ma-root .prov-head-right { gap: 3px; }\n  .ma-root .prov-head-right .icon-btn { width: 19px; height: 19px; border-radius: 5px; }\n  .ma-root .prov-head-right .icon-btn svg { width: 12px; height: 12px; }\n}\n.ma-root .prov-head .hint { white-space: nowrap; }\n.ma-root .prov-head { display: flex; align-items: center; gap: 10px; }\n.ma-root .prov-id { display: flex; align-items: center; gap: 8px; min-width: 0; }\n.ma-root .prov-tiles--3 { grid-template-columns: 1.25fr 0.85fr 0.9fr !important; }\n.ma-root .prov-tiles--3 > div { gap: 2px; }\n.ma-root .prov-tiles--3 b { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.ma-root .prov-tiles input.unit-price { width: 100%; padding: 2px 6px; font-size: 13px; font-weight: 600; }\n.ma-root .spend-muted { color: var(--faint); font-weight: 500; font-size: 15px; }\n.ma-root .spend-actual { color: var(--accent); font-weight: 600; font-size: 22px; line-height: 1.25; }\n.ma-root .spend-range { display: inline-flex; gap: 2px; }\n.ma-root .spend-range button { white-space: nowrap; }\n.ma-root .spend-range-row { display: block; margin-top: 6px; }\n.ma-root .spend-range button { border: none; background: none; cursor: pointer; padding: 1px 5px; font-size: 10px; color: var(--faint); border-radius: 4px; line-height: 1.4; }\n.ma-root .spend-range button:hover { color: var(--text); background: var(--hover); }\n.ma-root .spend-range button.is-on { color: var(--accent); background: var(--accent-soft); font-weight: 600; }\n.ma-root .prov-id .login-dot { width: 7px; height: 7px; margin-right: 0; flex: none; }\n@keyframes ma-login-dot-breathe { 0%, 100% { transform: scale(1); opacity: 0.7; } 50% { transform: scale(1.3); opacity: 1; } }\n.ma-root .prov-id .login-dot { animation: ma-login-dot-breathe 2.6s ease-in-out infinite; }\n@media (prefers-reduced-motion: reduce) {\n  .ma-root .prov-id .login-dot { animation: none; }\n}\n.ma-root .prov-id b { font-size: 15px; font-weight: 600; max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .prov-head-right { margin-left: auto; display: flex; align-items: center; gap: 6px; }\n.ma-root .prov-head-right .hint { margin: 0; font-size: 12px; }\n.ma-root .icon-btn { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 1px solid transparent; border-radius: 7px; background: none; color: var(--faint); cursor: pointer; }\n.ma-root .icon-btn:hover { background: var(--hover); color: var(--text); }\n.ma-root .icon-btn svg { width: 15px; height: 15px; }\n.ma-root a.icon-btn:hover { text-decoration: none; }\n.ma-root .prov-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 12px; }\n.ma-root .prov-tiles > div { display: flex; flex-direction: column; gap: 3px; padding: 8px 10px 9px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; min-width: 0; }\n.ma-root .prov-tiles .k { font-size: 12px; color: var(--faint); display: flex; align-items: center; gap: 6px; }\n.ma-root .prov-tiles b { font-size: 15px; font-weight: 600; letter-spacing: -0.2px; display: flex; align-items: center; gap: 6px; }\n.ma-root .prov-tiles b .of { font-size: 12px; font-weight: 400; color: var(--faint); }\n.ma-root .prov-tiles .badge { font-size: 12px; }\n.ma-root .prov-tiles--2 { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); margin-top: 8px; }\n.ma-root .prov-tiles--2 > div { flex-direction: column; align-items: flex-start; gap: 3px; padding: 8px 10px 9px; position: relative; }\n.ma-root .prov-tiles--2 .k { flex: none; }\n.ma-root .prov-tiles--2 > div > .ghost, .ma-root .prov-tiles--2 > div > button.tiny { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); }\n.ma-root .prov-tiles--2 b { flex-wrap: wrap; row-gap: 4px; }\n.ma-root .prov-tiles--2 b > span { white-space: nowrap; }\n.ma-root .prov-groups { display: flex; flex-direction: column; align-items: stretch; gap: 6px; margin-top: 10px; }\n.ma-root .prov-groups .k { font-size: 12px; color: var(--faint); flex: none; }\n.ma-root .prov-group-chips { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }\n.ma-root .prov-group-chips .group-chip { font-size: 12px; padding: 1.5px 7px; line-height: 1.5; background: var(--accent-soft); border: 1px solid transparent; border-radius: 6px; color: var(--accent); font-weight: 500; --gn-max: 112px; max-width: 176px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }\n.ma-root .prov-group-chips .group-chip:hover { border-color: var(--accent); }\n.ma-root .group-name, .ma-root .group-chip .chip-name, .ma-root .gtag { display: inline-block; vertical-align: bottom; max-width: var(--gn-max, 150px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .group-chip > *:not(.chip-name) { flex: none; }\n.ma-root { --vendor-free: #7c4de0; --vendor-free-soft: hsl(258 70% 95%); --vendor-free-border: hsl(258 55% 87%); }\n.ma-root[data-ma-theme='dark'] { --vendor-free: #b39df5; --vendor-free-soft: hsl(258 32% 19%); --vendor-free-border: hsl(258 30% 31%); }\n.ma-root .vchip-free { --g-bg: var(--vendor-free-soft); --g-fg: var(--vendor-free); --g-ring: var(--vendor-free-border); }\n.ma-root .vchip-cn { --g-bg: hsl(226 70% 93%); --g-fg: hsl(226 70% 40%); --g-ring: hsl(226 60% 84%); }\n.ma-root .vchip-openai { --g-bg: hsl(166 55% 92%); --g-fg: hsl(166 65% 26%); --g-ring: hsl(166 45% 82%); }\n.ma-root .vchip-anthropic { --g-bg: hsl(18 70% 94%); --g-fg: hsl(18 65% 33%); --g-ring: hsl(18 55% 86%); }\n.ma-root .vchip-google { --g-bg: hsl(43 85% 91%); --g-fg: hsl(43 80% 27%); --g-ring: hsl(43 75% 80%); }\n.ma-root[data-ma-theme='dark'] .vchip-cn { --g-bg: hsl(226 35% 18%); --g-fg: hsl(226 75% 76%); --g-ring: hsl(226 35% 30%); }\n.ma-root[data-ma-theme='dark'] .vchip-openai { --g-bg: hsl(166 30% 14%); --g-fg: hsl(166 55% 62%); --g-ring: hsl(166 30% 25%); }\n.ma-root[data-ma-theme='dark'] .vchip-anthropic { --g-bg: hsl(18 32% 16%); --g-fg: hsl(18 55% 72%); --g-ring: hsl(18 30% 27%); }\n.ma-root[data-ma-theme='dark'] .vchip-google { --g-bg: hsl(43 40% 14%); --g-fg: hsl(43 75% 70%); --g-ring: hsl(43 35% 25%); }\n.ma-root .series-1 { --series: hsl(226 55% 52%); }\n.ma-root .series-2 { --series: hsl(18 60% 52%); }\n.ma-root .series-3 { --series: hsl(166 45% 38%); }\n.ma-root .series-4 { --series: hsl(268 42% 56%); }\n.ma-root .series-5 { --series: hsl(340 48% 55%); }\n.ma-root .series-6 { --series: hsl(43 65% 45%); }\n.ma-root .series-7 { --series: hsl(200 50% 45%); }\n.ma-root .series-8 { --series: hsl(100 30% 42%); }\n.ma-root[data-ma-theme='dark'] .series-1 { --series: hsl(226 70% 68%); }\n.ma-root[data-ma-theme='dark'] .series-2 { --series: hsl(18 70% 66%); }\n.ma-root[data-ma-theme='dark'] .series-3 { --series: hsl(166 55% 58%); }\n.ma-root[data-ma-theme='dark'] .series-4 { --series: hsl(268 60% 72%); }\n.ma-root[data-ma-theme='dark'] .series-5 { --series: hsl(340 60% 68%); }\n.ma-root[data-ma-theme='dark'] .series-6 { --series: hsl(43 75% 62%); }\n.ma-root[data-ma-theme='dark'] .series-7 { --series: hsl(200 60% 62%); }\n.ma-root[data-ma-theme='dark'] .series-8 { --series: hsl(100 40% 58%); }\n.ma-root .monitor-chip.is-on { border-color: var(--text); background: var(--hover); font-weight: 600; }\n.ma-root .monitor-chip .dot { background: var(--series, var(--faint)); }\n.ma-root .group-chip[class*='vchip-'] { background: var(--g-bg); color: var(--g-fg); border-color: var(--g-ring); }\n.ma-root .badge[class*='vchip-'] { background: var(--g-bg); color: var(--g-fg); }\n.ma-root .badge.kindchip-vendor { background: var(--vendor-free-soft); color: var(--vendor-free); }\n.ma-root .badge.kindchip-relay { background: hsl(215 18% 93%); color: hsl(215 15% 38%); }\n.ma-root[data-ma-theme='dark'] .badge.kindchip-relay { background: hsl(215 15% 17%); color: hsl(215 20% 68%); }\n.ma-root .gtag { font-size: 12px; padding: 1px 7px; border-radius: 6px; background: var(--divider); color: var(--muted); border: 1px solid transparent; --gn-max: 160px; }\n.ma-root .gtag[class*='vchip-'] { background: var(--g-bg); color: var(--g-fg); border-color: var(--g-ring); }\n.ma-root button.group-more { cursor: pointer; background: transparent; color: var(--muted); border: 1px dashed var(--border-strong); }\n.ma-root button.group-more:hover { color: var(--text); border-color: var(--border-strong); background: var(--hover); }\n.ma-root button.group-more { cursor: pointer; background: transparent; color: var(--muted); border: 1px dashed var(--border-strong); }\n.ma-root button.group-more:hover { color: var(--text); border-color: var(--border-strong); background: var(--hover); }\n.ma-root .ratio-tone { font-weight: 600; }\n.ma-root .ratio-tone.warn { color: var(--warn); }\n.ma-root .ratio-tone.bad { color: var(--danger); }\n.ma-root .chip-note { font-size: 10px; opacity: 0.75; font-weight: 400; }\n.ma-root .sync-row { display: flex; align-items: flex-end; gap: 8px; }\n.ma-root .sync-row .field { margin: 0; }\n.ma-root .sync-row .field > span { font-size: 12px; }\n.ma-root .sync-row input[type='number'] { width: 92px; }\n.ma-root .sync-row button { flex: none; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }\n.ma-root .prov-order { display: inline-flex; gap: 2px; }\n.ma-root .prov-foot button svg, .ma-root .prov-order svg { width: 13px; height: 13px; }\n.ma-root .prov-del-icon { color: var(--danger, #c0392b); }\n.ma-root .prov-del-icon:hover { background: var(--danger-soft, #fdecec); color: var(--danger, #c0392b); }\n.ma-root .prov-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 12px; }\n.ma-root .prov-actions button, .ma-root .prov-actions a { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 10px; font-size: 12px; width: 100%; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); cursor: pointer; text-decoration: none; }\n.ma-root .prov-actions button:hover, .ma-root .prov-actions a:hover { background: var(--hover); }\n.ma-root .prov-actions button svg, .ma-root .prov-actions a svg { width: 14px; height: 14px; flex: none; opacity: .7; }\n.ma-root .prov-foot { display: flex; align-items: center; gap: 6px; margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--border); }\n.ma-root .prov-detail { margin-top: 10px; padding-top: 4px; }\n.ma-root .modal-body .prov-detail { margin-top: 0; padding-top: 0; }\n.ma-root .modal-body .prov-detail .keylist { margin-top: 0 !important; border-top: none !important; padding-top: 0 !important; }\n.ma-root .modal-body .prov-detail .prov-groups { margin-top: 0 !important; }\n.ma-root .modal-body .prov-detail [data-pane] > *:first-child { margin-top: 0 !important; padding-top: 0 !important; border-top: none !important; }\n.ma-root .sub { font-size: 12px; color: var(--faint); margin-top: 2px; font-weight: 400; white-space: nowrap; }\n.ma-root .table-wrap td:last-child { white-space: nowrap; }\n.ma-root .table-wrap td:last-child button { white-space: nowrap; }\n.ma-root .table-wrap td.mono { white-space: nowrap; }\n.ma-root .table-wrap td.mono .badge { margin-left: 6px; vertical-align: 1px; }\n.ma-root .detail-row td { background: var(--surface-2); }\n.ma-root .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; padding: 14px 18px; }\n.ma-root .detail-title { font-size: 12px; font-weight: 500; color: var(--muted); margin-bottom: 6px; letter-spacing: 0.3px; }\n.ma-root .detail-line { font-size: 12px; line-height: 1.95; }\n.ma-root .detail-line .dim { color: var(--faint); }\n.ma-root .detail-line.danger { color: var(--danger); }\n.ma-root .detail-line.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; word-break: break-all; }\n@media (max-width: 820px) {\n  .ma-root .detail-grid { grid-template-columns: 1fr; gap: 14px; }\n}\n.ma-root .toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }\n.ma-root .toolbar .search { width: 260px; padding: 6px 10px; font-size: 13px; border-radius: 8px; }\n.ma-root .toolbar .search::-webkit-search-cancel-button { cursor: pointer; }\n.ma-root .help-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); margin-bottom: 16px; overflow: hidden; }\n.ma-root .help-card > summary { padding: 10px 16px; cursor: pointer; font-size: 13px; color: var(--muted); list-style: none; user-select: none; }\n.ma-root .help-card > summary::-webkit-details-marker { display: none; }\n.ma-root .help-card > summary::before { content: '▸ '; color: var(--faint); }\n.ma-root .help-card[open] > summary::before { content: '▾ '; }\n.ma-root .help-card > summary:hover { background: var(--hover); color: var(--text); }\n.ma-root .help-card[open] > summary { border-bottom: 1px solid var(--border); }\n.ma-root .help-body { padding: 12px 18px 16px; }\n.ma-root .help-body p { font-size: 13px; line-height: 1.9; color: var(--muted); margin: 0 0 8px; }\n.ma-root .help-body p:last-child { margin-bottom: 0; }\n.ma-root .help-body b { color: var(--text); font-weight: 500; }\n.ma-root .help-body code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: var(--code-bg); padding: 1px 5px; border-radius: 4px; color: var(--text); }\n.ma-root .help-card .form-card { border: none; box-shadow: none; margin: 0; padding: 4px 16px 16px; }\n.ma-root .mini-table { width: 100%; border-collapse: collapse; font-size: 12px; }\n.ma-root .mini-table th { text-align: left; font-weight: 500; color: var(--faint); font-size: 10px; padding: 4px 6px; border-bottom: 1px solid var(--divider); white-space: nowrap; }\n.ma-root .mini-table td { padding: 4px 6px; border-bottom: 1px solid var(--divider); }\n.ma-root .mini-table tr:last-child td { border-bottom: none; }\n.ma-root .mini-table td.warn { color: var(--warn-strong); }\n.ma-root .mini-table td.danger { color: var(--danger-strong); font-weight: 600; }\n.ma-root .raw-box { max-height: 240px; overflow: auto; background: var(--hover); border: 1px solid var(--border); padding: 10px 12px; border-radius: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.65; margin: 6px 0 0; white-space: pre-wrap; word-break: break-all; }\n.ma-root .card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 18px; margin-bottom: 14px; }\n.ma-root .card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }\n.ma-root .card-head h3 { font-size: 15px; font-weight: 500; }\n.ma-root .card-head .meta { color: var(--faint); font-size: 12px; margin-top: 2px; word-break: break-all; }\n.ma-root .card-actions { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }\n.ma-root .badges { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }\n.ma-root .badge { font-size: 12px; padding: 1px 7px; border-radius: 999px; background: var(--divider); color: var(--muted); white-space: nowrap; display: inline-block; line-height: 1.6; }\n.ma-root button > svg { width: 14px; height: 14px; flex: none; }\n.ma-root button.with-icon { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }\n.ma-root .refresh-btn svg { width: 14px; height: 14px; }\n.ma-root .autorefresh-btn { gap: 6px; }\n.ma-root .autorefresh-btn .dot { width: 6px; height: 6px; border-radius: 999px; }\n.ma-root .autorefresh-btn.is-off { color: var(--faint); }\n.ma-root .badge.ok { background: var(--accent-soft); color: var(--accent); }\n.ma-root .ig-list { display: flex; flex-direction: column; max-height: 46vh; overflow-y: auto; }\n.ma-root .ig-group { display: flex; flex-direction: column; }\n.ma-root .ig-row { display: flex; align-items: center; gap: 10px; padding: 7px 4px; border-bottom: 1px solid var(--divider); cursor: pointer; font-size: 13px; }\n.ma-root .ig-row:last-child { border-bottom: none; }\n.ma-root .ig-row:hover { background: var(--hover); }\n.ma-root .ig-row input[type='checkbox'] { margin: 0; flex: none; width: 16px; height: 16px; padding: 0; border-radius: 4px; }\n.ma-root .ig-row .mono { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .ig-row .hint { flex: none; margin: 0; }\n.ma-root .ig-group-head { background: var(--hover); border-radius: 6px; margin-top: 6px; padding: 6px 6px; font-weight: 600; }\n.ma-root .ig-caret { display: inline-grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: none; background: none; color: var(--muted); cursor: pointer; border-radius: 4px; }\n.ma-root .ig-caret:hover { background: var(--divider); color: var(--text); }\n.ma-root .ig-caret svg { width: 12px; height: 12px; transition: transform 0.15s; }\n.ma-root .ig-caret.is-collapsed svg { transform: rotate(-90deg); }\n.ma-root .ig-children[hidden] { display: none; }\n.ma-root .ig-group:first-child .ig-group-head { margin-top: 0; }\n.ma-root .ig-vendor { flex: 1 1 auto; min-width: 0; }\n.ma-root .ig-child { padding-left: 26px; }\n.ma-root .ig-child .mono { color: var(--muted); }\n.ma-root .badge.info { background: var(--info-soft); color: var(--info); }\n.ma-root .badge.prov-free { display: inline-flex; align-items: center; gap: 4px; background: var(--vendor-free-soft); color: var(--vendor-free); }\n.ma-root .badge.prov-free svg { width: 11px; height: 11px; }\n.ma-root .badge.warn { background: var(--warn-soft); color: var(--warn); }\n.ma-root .badge.danger { background: var(--danger-soft); color: var(--danger); }\n.ma-root button.badge { border: 0; font: inherit; font-size: 12px; line-height: inherit; cursor: pointer; }\n.ma-root button.badge:hover { filter: brightness(0.96); }\n.ma-root .pl-model { max-width: 300px; }\n.ma-root .pl-model .pl-name { display: inline-block; max-width: 132px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }\n.ma-root .pl-model .badge { margin-left: 5px; vertical-align: 1px; }\n.ma-root .keylist { margin-top: 12px; border-top: 1px dashed var(--border); padding-top: 10px; }\n.ma-root .keyrow { display: flex; align-items: center; gap: 10px; padding: 6px 0; font-size: 13px; }\n.ma-root .keyrow .tail { font-family: ui-monospace, \"Cascadia Code\", Consolas, monospace; color: var(--muted); }\n.ma-root .keyrow .grow { flex: 1; }\n.ma-root .keyrow input { width: 96px; padding: 3px 8px; }\n.ma-root .inline-form { display: flex; gap: 8px; align-items: center; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--border); flex-wrap: wrap; }\n.ma-root .inline-form input[name=\"label\"] { width: 110px; }\n.ma-root .inline-form input[name=\"secret\"] { flex: 1; min-width: 200px; font-family: ui-monospace, Consolas, monospace; }\n.ma-root .form-card h3 { margin-bottom: 12px; font-size: 15px; }\n.ma-root .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }\n.ma-root .grid label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }\n.ma-root .form-actions { display: flex; justify-content: flex-end; margin-top: 12px; }\n.ma-root .table-wrap { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: auto; max-height: min(76vh, 820px); margin-bottom: 16px; }\n.ma-root table { width: 100%; border-collapse: collapse; font-size: 13px; }\n.ma-root thead th { position: sticky; top: 0; z-index: 2; text-align: left; font-weight: 500; color: var(--faint); font-size: 12px; letter-spacing: 0.4px; padding: 9px 14px; background: var(--surface); border-bottom: 1px solid var(--border); white-space: nowrap; }\n.ma-root tbody td { padding: 11px 14px; border-bottom: 1px solid var(--divider); vertical-align: middle; }\n.ma-root tbody tr:last-child td { border-bottom: none; }\n.ma-root tbody tr:hover { background: var(--surface-2); }\n.ma-root tbody tr.cheapest { background: var(--success-soft); }\n.ma-root tbody tr.cheapest:hover { background: var(--row-cheapest-hover); }\n.ma-root td.num, .ma-root th.num { text-align: right; font-variant-numeric: tabular-nums; }\n.ma-root td input { width: 74px; padding: 3px 7px; font-size: 12px; }\n.ma-root td input.ratio { width: 64px; }\n.ma-root .mono { font-family: ui-monospace, \"Cascadia Code\", Consolas, monospace; font-size: 12px; }\n.ma-root .group-head { display: flex; align-items: center; gap: 10px; padding: 12px 16px; background: var(--surface-2); border-bottom: 1px solid var(--border); }\n.ma-root .group-head .model { font-weight: 500; }\n.ma-root .group-head .spread { font-size: 12px; color: var(--warn); background: var(--warn-soft); padding: 2px 8px; border-radius: 999px; }\n.ma-root .group-head .spread-note { font-size: 12px; color: var(--faint); white-space: nowrap; }\n.ma-root .group-head .count { font-size: 12px; color: var(--faint); margin-left: auto; }\n.ma-root .dec-rank { text-align: left; white-space: nowrap; }\n.ma-root .dec-handle { display: inline-flex; align-items: center; gap: 4px; margin-right: 6px; }\n.ma-root .dec-grip { display: inline-flex; padding: 1px; border-radius: 4px; color: var(--faint); cursor: grab; }\n.ma-root .dec-grip svg { width: 13px; height: 13px; }\n.ma-root .dec-grip:hover { color: var(--accent); background: var(--hover); }\n.ma-root .dec-grip:active { cursor: grabbing; }\n.ma-root .dec-rank-no { min-width: 10px; color: var(--faint); font-variant-numeric: tabular-nums; }\n.ma-root .dec-row.dragging { opacity: .45; }\n.ma-root .dec-row.drop-before > td { border-top: 2px solid var(--accent); }\n.ma-root .dec-row.drop-after > td { border-bottom: 2px solid var(--accent); }\n.ma-root.decision-dragging { user-select: none; }\n.ma-root.decision-dragging .dec-row { cursor: grabbing; }\n.ma-root .price-cell { display: flex; align-items: center; gap: 4px; justify-content: flex-end; }\n.ma-root .price-cell select { width: 62px; padding: 3px 4px; font-size: 11px; }\n.ma-root .empty { text-align: center; padding: 48px 20px; color: var(--faint); background: var(--surface); border: 1px dashed var(--border-strong); border-radius: var(--radius); }\n.ma-root .empty h3 { color: var(--muted); margin-bottom: 6px; font-size: 13px; }\n.ma-root .empty p { margin: 0 0 14px; font-size: 13px; }\n.ma-root .toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); background: var(--text); color: var(--surface); padding: 9px 18px; border-radius: 999px; font-size: 13px; z-index: 300; max-width: 80vw; box-shadow: 0 6px 20px rgba(15, 26, 23, 0.18); }\n.ma-root .toast.error { background: var(--danger); }\n.ma-root .hint { color: var(--faint); font-size: 12px; margin: 8px 0 0; }\n.ma-root .linkbtn { display: block; width: 100%; background: none; border: 0; padding: 0; margin: 10px 0 0; color: var(--accent); font-size: 12px; text-align: center; }\n.ma-root .linkbtn:hover { background: none; text-decoration: underline; }\n.ma-root #session-import-block { margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--border); }\n.ma-root #session-import-block .import-lead { margin: 0 0 8px; color: var(--text); font-size: 13px; }\n.ma-root #session-import-block .import-lead.captcha { color: var(--warn); }\n.ma-root #session-import-block[hidden], .ma-root #show-session-import[hidden] { display: none; }\n.ma-root .stat { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }\n.ma-root .stat-main { min-width: 0; }\n.ma-root .stat-icon { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; margin-top: 2px; }\n.ma-root .stat-icon svg { width: 17px; height: 17px; }\n.ma-root .tint-accent { background: var(--accent-soft); color: var(--accent); }\n.ma-root .tint-warn { background: var(--warn-soft); color: var(--warn-strong); }\n.ma-root .tint-muted { background: var(--hover); color: var(--muted); }\n.ma-root .section-title { font-size: 13px; font-weight: 600; letter-spacing: 0.2px; color: var(--text); margin: 24px 0 10px; display: flex; align-items: center; gap: 8px; }\n.ma-root .section-title .s-icon { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; background: var(--hover); color: var(--muted); }\n.ma-root .section-title .s-icon svg { width: 13px; height: 13px; }\n.ma-root .section-title .link { margin-left: auto; font-size: 12px; font-weight: 400; color: var(--accent); text-decoration: none; cursor: pointer; }\n.ma-root .section-title .link:hover { text-decoration: underline; }\n.ma-root .group-pick { display: flex; flex-direction: column; gap: 6px; margin: 12px 0 2px; max-height: 44vh; overflow: auto; }\n.ma-root .group-pick label { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface-2); cursor: pointer; transition: border-color 0.12s, background 0.12s; }\n.ma-root .group-pick label:hover { background: var(--hover); }\n.ma-root .group-pick label.on { border-color: var(--accent); background: var(--accent-soft); }\n.ma-root .group-pick input[type='radio'] { accent-color: var(--accent); margin: 0; flex: none; width: auto; height: auto; padding: 0; border: none; background: none; border-radius: 0; }\n.ma-root .group-pick .gname { flex: 1; font-size: 13px; color: var(--text); word-break: break-all; line-height: 1.5; }\n.ma-root .group-pick .grate { font-family: ui-monospace, \"Cascadia Code\", Consolas, monospace; font-size: 12px; color: var(--accent); flex: none; }\n.ma-root .group-pick .gcount { font-size: 12px; color: var(--faint); flex: none; min-width: 58px; text-align: right; }\n.ma-root .group-pick-foot { display: flex; align-items: center; gap: 10px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--divider); }\n.ma-root .group-pick-foot .grow { flex: 1; }\n.ma-root button.group-chip { color: var(--muted); --gn-max: 210px; }\n.ma-root button.group-chip:hover { color: var(--accent); }\n.ma-root .cur-switch { display: inline-flex; align-items: center; gap: 2px; height: 30px; padding: 2px; background: var(--hover); border: 1px solid var(--border); border-radius: 999px; }\n.ma-root .cur-switch button { height: 24px; padding: 0 10px; border: none; background: none; border-radius: 999px; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; flex: none; transition: background 0.14s, color 0.14s, box-shadow 0.14s; }\n.ma-root .cur-switch button:hover { color: var(--text); }\n.ma-root .cur-switch button.is-on { background: var(--surface); color: var(--accent); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, .08); }\n.ma-root[data-ma-theme='dark'] .cur-switch button.is-on { box-shadow: 0 1px 2px rgba(0, 0, 0, .5); }\n.ma-root .pricing-table { min-width: 1000px; }\n.ma-root .pricing-table th, .ma-root .pricing-table td { padding-left: 8px; padding-right: 8px; }\n.ma-root .pricing-table td input[type='number'] { width: 64px; padding: 4px 6px; }\n.ma-root .pricing-table td input.group-input { width: 84px; }\n.ma-root .pricing-table .seg-mini button { padding: 0 6px; }\n.ma-root .pricing-table .sub { font-size: 12px; }\n.ma-root .pricing-table .unit-cell { display: inline-flex; flex-direction: column; gap: 4px; align-items: flex-start; }\n.ma-root .pricing-table .unit-badge { font-variant-numeric: tabular-nums; }\n.ma-root .pricing-table td.mono { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .pricing-table td .group-chip-cell { max-width: 200px; display: inline-flex; align-items: center; gap: 4px; --gn-max: 180px; }\n.ma-root .pricing-table th:nth-last-child(-n+2), .ma-root .pricing-table td:nth-last-child(-n+2) { position: sticky; right: 0; z-index: 1; background: var(--surface); box-shadow: -6px 0 6px -6px rgba(0, 0, 0, .25); }\n.ma-root[data-ma-theme='dark'] .pricing-table th:nth-last-child(-n+2), .ma-root[data-ma-theme='dark'] .pricing-table td:nth-last-child(-n+2) { box-shadow: -6px 0 6px -6px rgba(0, 0, 0, .6); }\n.ma-root .pricing-table th:first-child, .ma-root .pricing-table td:first-child { position: sticky; left: 0; z-index: 1; background: var(--surface); box-shadow: 6px 0 6px -6px rgba(0, 0, 0, .25); }\n.ma-root[data-ma-theme='dark'] .pricing-table th:first-child, .ma-root[data-ma-theme='dark'] .pricing-table td:first-child { box-shadow: 6px 0 6px -6px rgba(0, 0, 0, .6); }\n.ma-root .pricing-table thead th:first-child, .ma-root .pricing-table thead th:nth-last-child(-n+2) { z-index: 3; }\n.ma-root .pricing-table tbody tr.cheapest td:first-child, .ma-root .pricing-table tbody tr.cheapest td:nth-last-child(-n+2) { background-color: var(--surface); background-image: linear-gradient(var(--success-soft), var(--success-soft)); }\n.ma-root .pricing-table tbody tr:hover td:first-child, .ma-root .pricing-table tbody tr:hover td:nth-last-child(-n+2) { background: var(--surface-2); }\n.ma-root .seg-mini { display: inline-flex; padding: 2px; gap: 2px; background: var(--hover); border: 1px solid var(--border); border-radius: 7px; }\n.ma-root .seg-mini button { height: 22px; padding: 0 8px; border: none; background: none; border-radius: 5px; font-size: 12px; color: var(--muted); cursor: pointer; white-space: nowrap; flex: none; }\n.ma-root .seg-mini button:hover { color: var(--text); }\n.ma-root .seg-mini button.is-on { background: var(--surface); color: var(--accent); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.06); }\n.ma-root .sub-cell { color: var(--faint); font-size: 12px; }\n.ma-root .preset-grid { grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); }\n.ma-root .preset-card { display: flex; flex-direction: column; justify-content: space-between; gap: 12px; min-height: 118px; padding: 14px 16px; background: var(--surface); border: 1px dashed var(--border-strong); border-radius: var(--radius); }\n.ma-root .preset-main { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }\n.ma-root .preset-text { min-width: 0; }\n.ma-root .preset-text h3 { margin: 0 0 3px; font-size: 13px; font-weight: 600; }\n.ma-root .preset-text .meta { font-size: 12px; color: var(--muted); line-height: 1.55; }\n.ma-root .preset-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }\n@media (min-width: 1100px) {\n  .ma-root .preset-card { flex-direction: row; align-items: center; min-height: 0; padding: 12px 16px; }\n  .ma-root .preset-main { align-items: center; }\n  .ma-root .preset-actions { flex: none; }\n}\n.ma-root .top-btn { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 9px; border: none; background: none; border-radius: 9px; color: var(--muted); font-size: 13px; cursor: pointer; transition: background 0.12s, color 0.12s; }\n.ma-root .top-btn:hover { background: var(--hover); color: var(--text); }\n.ma-root .top-btn svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }\n.ma-root .lang-wrap { position: relative; }\n.ma-root .lang-btn { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 9px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); border-radius: 9px; cursor: pointer; font-size: 12px; font-weight: 600; letter-spacing: 0.4px; transition: background 0.12s, color 0.12s, border-color 0.12s; }\n.ma-root .lang-btn:hover { background: var(--hover); color: var(--text); }\n.ma-root .lang-chev { width: 13px; height: 13px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: transform 0.15s; }\n.ma-root .lang-wrap.open .lang-chev { transform: rotate(180deg); }\n.ma-root .lang-menu { position: absolute; right: 0; top: calc(100% + 6px); min-width: 152px; padding: 5px; background: var(--surface); border: 1px solid var(--border); border-radius: 11px; box-shadow: 0 10px 28px rgba(15, 26, 23, 0.14); z-index: 60; }\n.ma-root .lang-menu[hidden] { display: none; }\n.ma-root .lang-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 10px; border: none; background: none; border-radius: 8px; color: var(--text); font-size: 13px; text-align: left; cursor: pointer; transition: background 0.12s, color 0.12s; }\n.ma-root .lang-item:hover { background: var(--hover); }\n.ma-root .lang-item.active { color: var(--accent); }\n.ma-root .lang-code { width: 20px; flex: none; font-size: 12px; font-weight: 600; letter-spacing: 0.5px; color: var(--faint); }\n.ma-root .lang-item.active .lang-code { color: var(--accent); }\n.ma-root .lang-name { flex: 1; }\n.ma-root .lang-check { width: 15px; height: 15px; flex: none; stroke: currentColor; fill: none; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; visibility: hidden; }\n.ma-root .lang-item.active .lang-check { visibility: visible; }\n.ma-root .doc[data-lang-block] { display: none; }\n.ma-root[data-lang='zh'] .doc[data-lang-block='zh'] { display: block; }\n.ma-root[data-lang='en'] .doc[data-lang-block='en'] { display: block; }\n.ma-root .switch-row { margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border); }\n.ma-root .switch { display: flex; align-items: flex-start; gap: 11px; cursor: pointer; }\n.ma-root .switch input { position: absolute; opacity: 0; width: 0; height: 0; }\n.ma-root .switch-track { position: relative; flex: none; width: 36px; height: 20px; margin-top: 1px; background: var(--border-strong); border-radius: 999px; transition: background 0.16s; }\n.ma-root .switch-knob { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25); transition: transform 0.16s; }\n.ma-root .switch input:checked + .switch-track { background: var(--accent); }\n.ma-root .switch input:checked + .switch-track .switch-knob { transform: translateX(16px); }\n.ma-root .switch input:focus-visible + .switch-track { outline: 2px solid var(--accent-mid); outline-offset: 2px; }\n.ma-root .switch-text { display: flex; flex-direction: column; gap: 3px; line-height: 1.55; }\n.ma-root .switch-text b { font-size: 13px; font-weight: 500; color: var(--text); }\n.ma-root .switch-text span { font-size: 12px; color: var(--muted); }\n.ma-root .dec-controls { display: inline-flex; align-items: center; gap: 12px; flex-wrap: wrap; }\n.ma-root .mode-inline { display: inline-flex; align-items: center; gap: 9px; white-space: nowrap; }\n.ma-root .mode-inline-label { font-size: 12px; font-weight: 500; color: var(--muted); letter-spacing: 0.01em; }\n.ma-root .mode-sep { width: 1px; height: 18px; flex: none; background: var(--border); }\n.ma-root .toolbar-right { margin-left: auto; display: inline-flex; align-items: center; gap: 12px; }\n.ma-root .mode-inline .seg { display: inline-grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); padding: 3px; gap: 2px; border-radius: 10px; background: var(--hover); border: 1px solid color-mix(in srgb, var(--border) 90%, transparent); box-shadow: inset 0 1px 1.5px rgba(16, 24, 40, 0.035); }\n.ma-root .mode-inline .seg button { width: 100%; padding: 5px 10px; border-radius: 7px; font-size: 12.5px; color: var(--muted); background: none; transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease; }\n.ma-root .mode-inline .seg button:hover { color: var(--text); background: color-mix(in srgb, var(--text) 7%, transparent); }\n.ma-root .mode-inline .seg button.active, .ma-root .mode-inline .seg button.active:hover { background: var(--accent-soft); color: var(--accent); font-weight: 600; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent); }\n.ma-root .mode-inline[data-group='mode'] .seg button { min-width: 58px; }\n.ma-root .mode-inline[data-group='speed'] .seg button { min-width: 64px; }\n.ma-root .mode-inline .seg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }\n.ma-root .seg-count { margin-left: 6px; font-family: ui-monospace, \"Cascadia Code\", Consolas, monospace; font-size: 12px; color: var(--faint); padding: 1px 5px; border-radius: 5px; background: var(--hover); }\n.ma-root .seg button.active .seg-count { color: var(--accent); }\n.ma-root .quota { display: flex; align-items: center; gap: 8px; }\n.ma-root .quota-track { flex: 1; min-width: 56px; height: 6px; background: var(--quota-track); border-radius: 999px; overflow: hidden; }\n.ma-root .quota-fill { height: 100%; border-radius: 999px; background: var(--quota-fill); transition: width 0.2s; }\n.ma-root .quota-fill.warn { background: var(--quota-warn); }\n.ma-root .quota-fill.empty { background: var(--quota-empty); }\n.ma-root .quota-text { font-size: 12px; color: var(--muted); white-space: nowrap; }\n.ma-root .monitor-kpi { margin-bottom: 16px; }\n.ma-root .monitor-kpi .stat { padding: 12px 14px; }\n.ma-root .monitor-kpi .stat .v { font-size: 22px; }\n.ma-root .monitor-kpi .stat .sub { margin-top: 4px; font-size: 12px; color: var(--faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .monitor-kpi .stat .k .k-em { color: var(--accent); font-weight: 600; background: var(--accent-soft); border-radius: 4px; padding: 0 4px; margin: 0 -1px; }\n.ma-root .monitor-kpi .stat .k[data-hint] { cursor: help; text-decoration: underline dotted var(--faint); text-underline-offset: 3px; }\n.ma-root .hover-hint { position: fixed; display: none; z-index: 90; max-width: 300px; padding: 9px 11px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border-strong); box-shadow: 0 6px 18px rgba(0, 0, 0, .12); font-size: 12px; line-height: 1.65; color: var(--muted); pointer-events: none; }\n.ma-root .hover-hint.is-on { display: block; }\n.ma-root .hover-hint-line + .hover-hint-line { margin-top: 5px; }\n.ma-root[data-ma-theme='dark'] .hover-hint { box-shadow: 0 6px 18px rgba(0, 0, 0, .5); }\n.ma-root .monitor-kpi .stat .sub--wrap { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.5; }\n.ma-root .monitor-cols { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 14px; margin-bottom: 14px; align-items: start; }\n.ma-root .monitor-cols--feed { grid-auto-rows: 420px; align-items: stretch; }\n.ma-root .monitor-cols--overview { align-items: stretch; }\n.ma-root .monitor-flow-card { align-self: stretch; display: flex; flex-direction: column; contain: size; overflow: hidden; }\n.ma-root .monitor-flow-card .card-head { flex: none; }\n.ma-root .monitor-flow-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; margin-right: -4px; }\n@media (max-width: 1080px) {\n  .ma-root .monitor-cols { grid-template-columns: minmax(0, 1fr); }\n  .ma-root .monitor-flow-card { contain: none; overflow: visible; }\n  .ma-root .monitor-flow-list { overflow-y: visible; }\n}\n.ma-root .monitor-chart-card .card-head { align-items: center; }\n.ma-root .chart-wrap { margin-top: 10px; position: relative; }\n.ma-root .chart-tip { position: absolute; top: 12px; left: 0; display: none; pointer-events: none; z-index: 5; min-width: 160px; max-width: 260px; padding: 8px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border-strong); box-shadow: 0 6px 18px rgba(0, 0, 0, .12); font-size: 12px; line-height: 1.65; }\n.ma-root .chart-tip.is-on { display: block; }\n.ma-root .chart-tip-head { color: var(--muted); margin-bottom: 3px; }\n.ma-root .chart-tip-row { display: flex; justify-content: space-between; gap: 14px; }\n.ma-root .chart-tip-row b { font-weight: 600; font-variant-numeric: tabular-nums; }\n.ma-root .chart-tip-row span { font-variant-numeric: tabular-nums; }\n.ma-root .chart-tip-sep { height: 1px; background: var(--divider); margin: 5px 0; }\n.ma-root .chart-tip-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; vertical-align: 1px; }\n.ma-root[data-ma-theme='dark'] .chart-tip { box-shadow: 0 6px 18px rgba(0, 0, 0, .5); }\n.ma-root .chart { width: 100%; height: auto; max-height: 320px; display: block; }\n.ma-root .chart .grid-line { stroke: var(--divider); stroke-width: 1; }\n.ma-root .chart .axis-label { fill: var(--faint); font-size: 12px; }\n.ma-root .chart [data-chart-day] { outline: none; }\n.ma-root .chart [data-chart-day]:focus-visible { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 1; }\n.ma-root .chart .line { fill: none; stroke: var(--chart-accent, var(--accent)); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }\n.ma-root .chart .dots circle { fill: var(--surface); stroke: var(--chart-accent, var(--accent)); stroke-width: 1.6; }\n.ma-root .chart .spend-bar { fill: var(--warn-strong); opacity: 0.35; }\n.ma-root .chart .spend-seg { fill: var(--series, var(--accent)); }\n.ma-root[data-ma-theme='dark'] .chart .spend-seg { fill: var(--series-dark, var(--series, var(--accent))); }\n.ma-root[data-ma-theme='dark'] .monitor-chip .dot { background: var(--series-dark, var(--series, var(--faint))); }\n.ma-root[data-ma-theme='dark'] .chart .line { stroke: var(--chart-accent-dark, var(--chart-accent, var(--accent))); }\n.ma-root[data-ma-theme='dark'] .chart .dots circle { stroke: var(--chart-accent-dark, var(--chart-accent, var(--accent))); }\n.ma-root .chart-legend { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 6px; font-size: 12px; color: var(--muted); }\n.ma-root .chart-legend i { display: inline-block; vertical-align: 1px; margin-right: 6px; }\n.ma-root .legend-line { width: 16px; height: 2px; background: var(--accent); }\n.ma-root .legend-bar { width: 10px; height: 10px; border-radius: 2px; background: var(--warn-strong); opacity: 0.45; }\n.ma-root .monitor-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }\n.ma-root .monitor-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; font-size: 12px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 999px; color: var(--text); cursor: pointer; }\n.ma-root .monitor-chip:hover { border-color: var(--border-strong); background: var(--hover); }\n.ma-root .monitor-chip .dot { margin-right: 0; }\n.ma-root .monitor-chip-value { color: var(--muted); }\n.ma-root .monitor-flow-row { padding: 9px 0; border-bottom: 1px dashed var(--divider); }\n.ma-root .monitor-flow-row:last-child { border-bottom: none; padding-bottom: 2px; }\n.ma-root .monitor-flow-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\n.ma-root .monitor-flow-key { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .monitor-flow-meta { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 3px; font-size: 12px; color: var(--faint); }\n.ma-root .monitor-sites-head { align-items: flex-start; gap: 12px; flex-wrap: wrap; }\n.ma-root .monitor-sites-title { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; min-width: 0; }\n.ma-root .monitor-sites-title .hint { margin: 0; }\n.ma-root .monitor-sync-controls { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: 0 0 auto; margin-left: auto; }\n.ma-root .sync-panel { display: flex; align-items: center; gap: 8px; height: 30px; padding: 2px 4px; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; }\n.ma-root .sync-panel input[type='number'] { width: 100px; height: 24px; padding: 0 9px; border-radius: 7px; font-size: 12px; }\n.ma-root .sync-panel input[type='number']::placeholder { color: var(--faint); }\n.ma-root .sync-panel button.primary { height: 24px; padding: 0 12px; border-radius: 7px; }\n.ma-root .sync-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-end; }\n.ma-root .sync-actions button { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }\n.ma-root .sync-actions button svg { width: 14px; height: 14px; opacity: .8; }\n.ma-root .monitor-sync-controls .field { margin: 0; }\n.ma-root .monitor-sync-controls .field > span { font-size: 12px; }\n.ma-root .monitor-sync-controls input[type='number'] { width: 74px; }\n.ma-root .monitor-sync-controls button { display: inline-flex; align-items: center; gap: 6px; }\n.ma-root .monitor-sync-controls button svg { width: 14px; height: 14px; opacity: .75; }\n.ma-root .sites-head { display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px; }\n.ma-root .sites-title-block { display: flex; align-items: baseline; gap: 10px; min-width: 0; }\n.ma-root .sites-title-block h3 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.1px; white-space: nowrap; }\n.ma-root .sites-title-block .hint { margin: 0; font-size: 12px; color: var(--faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .sites-bar { display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; min-width: 0; }\n.ma-root .sites-bar .grow { flex: 1 1 auto; min-width: 8px; }\n.ma-root .sites-bar > .sync-panel { flex: none; }\n.ma-root .sites-bar > input[type='search'] { flex: 0 1 220px; min-width: 108px; height: 30px; }\n.ma-root .sites-bar .site-pager { display: inline-flex; align-items: center; gap: 8px; flex: none; white-space: nowrap; }\n.ma-root .sites-actions { flex: none; display: flex; align-items: center; gap: 8px; white-space: nowrap; }\n.ma-root .sites-actions button { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; height: 30px; }\n.ma-root .sites-actions button svg { width: 14px; height: 14px; opacity: .8; }\n@media (max-width: 1180px) {\n  .ma-root .sites-bar > input[type='search'] { flex-basis: 170px; }\n}\n@media (max-width: 1100px) {\n  .ma-root .sites-bar > .sync-panel input[type='number'] { width: 92px; }\n}\n@media (max-width: 1040px) {\n  .ma-root .sites-bar .site-pager .range { display: none; }\n  .ma-root .sites-title-block .hint { display: none; }\n  .ma-root .sites-bar { gap: 8px; }\n  .ma-root .sites-bar > .sync-panel { padding: 4px 6px; gap: 6px; }\n  .ma-root .sites-bar > .sync-panel input[type='number'] { width: 62px; }\n  .ma-root .sites-bar .site-pager { gap: 6px; }\n}\n.ma-root .drop-zone { display: none; position: absolute; left: 0; right: 0; z-index: 6; align-items: center; justify-content: center; height: 34px; border: 1px dashed var(--border-strong, var(--border)); border-radius: 10px; background: var(--surface); font-size: 12px; color: var(--muted); transition: background .12s ease, color .12s ease; pointer-events: auto; }\n.ma-root .sites-section { position: relative; }\n.ma-root.prov-dragging .drop-zone { display: flex; }\n.ma-root .drop-zone[data-drop='prev'] { top: 40px; }\n.ma-root .drop-zone[data-drop='next'] { bottom: 0; }\n.ma-root .drop-zone[hidden] { display: none !important; }\n.ma-root .drop-zone.active { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }\n.ma-root .prov-card.is-paused { opacity: .66; }\n.ma-root .prov-card.is-paused .prov-actions { opacity: .8; }\n.ma-root .prov-card.is-paused:hover { opacity: 1; }\n.ma-root .prov-open { width: 18px; height: 18px; margin-left: 2px; }\n.ma-root .prov-open svg { width: 12px; height: 12px; }\n.ma-root .prov-pause { color: var(--muted); }\n.ma-root .prov-card.is-paused .prov-pause { color: var(--warn-strong); }\n.ma-root .prov-pri { display: inline-flex; align-items: center; gap: 2px; padding: 2px 4px 2px 5px; border-radius: 6px; background: var(--hover); cursor: grab; }\n.ma-root .prov-pri:active { cursor: grabbing; }\n.ma-root .prov-pri-no { min-width: 12px; display: inline-grid; place-items: center; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--muted); }\n.ma-root .prov-pri-grip { display: inline-flex; color: var(--faint); }\n.ma-root .prov-pri-grip svg { width: 12px; height: 12px; }\n.ma-root .prov-card.dragging { opacity: .45; }\n.ma-root .prov-card.drop-before { box-shadow: 0 -2px 0 0 var(--accent); }\n.ma-root .prov-card.drop-after { box-shadow: 0 2px 0 0 var(--accent); }\n.ma-root .monitor-sites { display: block; margin-top: 0; }\n.ma-root .site-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; margin-top: 8px; }\n.ma-root .site-pager { display: inline-flex; align-items: center; gap: 8px; }\n.ma-root .site-pager .hint { margin: 0; }\n.ma-root .site-toolbar { display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap; padding-bottom: 0; }\n.ma-root .site-toolbar input[type='search'] { width: 220px; }\n.ma-root .site-toolbar .hint { margin: 0; }\n.ma-root .monitor-sites-head { padding: 0 2px 6px; }\n.ma-root .monitor-sites { margin-top: 4px; }\n.ma-root .monitor-site { border: 1px solid var(--border); border-radius: 12px; padding: 13px 15px 14px; background: var(--surface); display: flex; flex-direction: column; }\n.ma-root .monitor-site .prov-head { margin-bottom: 0; }\n.ma-root .monitor-site .prov-tiles { margin-top: 11px; }\n.ma-root .monitor-site-groups { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 10px; }\n.ma-root .monitor-site-groups .group-chip { font-size: 12px; padding: 1px 6px; max-width: 100%; --gn-max: 100%; background: var(--surface); border-color: var(--border); }\n.ma-root .monitor-site .prov-actions { margin-top: auto; padding-top: 12px; }\n.ma-root .monitor-site .link-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 11px; font-size: 12px; border: 1px solid var(--border); border-radius: 8px; color: var(--muted); text-decoration: none; }\n.ma-root .monitor-site .link-btn:hover { background: var(--hover); color: var(--text); }\n.ma-root .monitor-site .link-btn svg { width: 14px; height: 14px; opacity: .75; }\n.ma-root .monitor-head-actions { display: flex; align-items: center; gap: 8px; }\n.ma-root .monitor-head-actions .hint { margin: 0; }\n.ma-root .monitor-feed-card { display: flex; flex-direction: column; min-height: 0; height: 100%; overflow: hidden; }\n.ma-root .monitor-feed-card .card-head { flex: none; }\n.ma-root .monitor-feed-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; margin-right: -4px; }\n.ma-root .monitor-feed-row { display: flex; gap: 8px; padding: 10px 0; border-bottom: 1px dashed var(--divider); }\n.ma-root .monitor-feed-row:last-child { border-bottom: none; }\n.ma-root .monitor-feed-row .dot { margin-top: 5px; flex: none; }\n.ma-root .monitor-feed-row.read { opacity: 0.6; }\n.ma-root .monitor-feed-body { min-width: 0; flex: 1; }\n.ma-root .monitor-feed-title { font-size: 13px; line-height: 1.5; }\n.ma-root .monitor-feed-detail { margin-top: 2px; font-size: 12px; color: var(--muted); line-height: 1.55; word-break: break-word; white-space: pre-line; }\n.ma-root .monitor-feed-meta { margin-top: 3px; font-size: 12px; color: var(--faint); }\n.ma-root .monitor-feed-group { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0 5px; font-size: 12px; font-weight: 600; color: var(--muted); background: var(--surface); border-bottom: 1px solid var(--divider); }\n.ma-root .monitor-feed-group .hint { margin: 0; }\n.ma-root .monitor-notice-tabs { flex: none; display: flex; gap: 6px; padding-bottom: 8px; overflow-x: auto; scrollbar-width: thin; }\n.ma-root .monitor-notice-tab { flex: none; padding: 3px 10px; font-size: 12px; line-height: 1.6; color: var(--muted); background: var(--surface); border: 1px solid var(--border); border-radius: 999px; cursor: pointer; white-space: nowrap; }\n.ma-root .monitor-notice-tab:hover { border-color: var(--border-strong); color: var(--text); }\n.ma-root .monitor-notice-tab[aria-pressed=\"true\"] { color: var(--accent); background: var(--accent-soft); border-color: transparent; font-weight: 600; }\n.ma-root .monitor-settings { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-top: 12px; }\n.ma-root .monitor-settings .field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }\n.ma-root .monitor-settings .field input { width: 150px; }\n.ma-root .monitor-toolbar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: flex-end; gap: 10px 16px; margin: 0 0 14px auto; width: fit-content; padding: 8px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; }\n.ma-root .monitor-toolbar .monitor-settings { margin-top: 0; flex-direction: row; align-items: flex-end; gap: 10px 14px; flex-wrap: wrap; }\n.ma-root .monitor-toolbar .monitor-settings .field { font-size: 12px; gap: 3px; }\n.ma-root .monitor-toolbar .monitor-settings .field input { width: 92px; }\n.ma-root .monitor-toolbar-hint { flex: 1 1 240px; min-width: 200px; font-size: 12px; line-height: 1.6; color: var(--faint); }\n.ma-root .empty.small { padding: 18px 0; }\n.ma-root .empty.small h3 { font-size: 13px; }\n.ma-root .runs-card { padding: 16px 18px 14px; }\n.ma-root .runs-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 12px; }\n.ma-root .runs-head h3 { margin: 0; font-size: 15px; font-weight: 600; }\n.ma-root .runs-sub { margin: 5px 0 0; font-size: 12px; line-height: 1.5; color: var(--muted); }\n.ma-root .runs-table { border: 1px solid var(--divider); border-radius: 10px; overflow: hidden; }\n.ma-root .runs-row { display: grid; grid-template-columns: 116px 168px 78px minmax(0, 1fr); gap: 10px; align-items: center; padding: 11px 16px; border-bottom: 1px solid var(--divider); font-size: 13px; }\n.ma-root .runs-row:last-child { border-bottom: none; }\n.ma-root .runs-row--head { padding: 9px 16px; font-size: 12px; color: var(--faint); background: var(--surface-2); }\n.ma-root .runs-time { color: var(--muted); font-variant-numeric: tabular-nums; }\n.ma-root .runs-site { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .runs-ms { color: var(--muted); font-variant-numeric: tabular-nums; }\n.ma-root .runs-result { display: flex; align-items: center; gap: 8px; min-width: 0; }\n.ma-root .runs-badge { padding: 2px 9px; border-radius: 6px; font-size: 12px; flex: none; }\n.ma-root .runs-error { min-width: 0; font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .runs-foot { margin: 11px 0 0; font-size: 12px; line-height: 1.6; color: var(--muted); }\n.ma-root[data-ma-theme='dark'] .runs-row--head { background: rgba(255, 255, 255, 0.03); }\n@media (max-width: 760px) {\n  .ma-root .runs-row { grid-template-columns: 92px minmax(0, 1fr) 62px; row-gap: 6px; }\n  .ma-root .runs-result { grid-column: 1 / -1; }\n  .ma-root .runs-row--head span:nth-child(4) { display: none; }\n}\n.ma-root .q-val { font-variant-numeric: tabular-nums; line-height: 1.5; }\n.ma-root .q-meta + .q-meta { margin-top: 1px; }\n.ma-root .q-meta { font-size: 12px; line-height: 1.5; color: var(--muted); white-space: nowrap; }\n.ma-root .q-samples { color: var(--faint); }\n.ma-root .board-card { margin: 16px 0 4px; padding: 14px 16px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); }\n.ma-root .board-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }\n.ma-root .board-tabs { display: flex; gap: 4px; flex-wrap: wrap; }\n.ma-root .board-tab { display: inline-flex; align-items: center; gap: 2px; padding: 5px 11px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--muted); font-size: var(--fs-3); font-family: inherit; cursor: pointer; transition: background .12s, color .12s, border-color .12s; }\n.ma-root .board-tab:hover { background: var(--hover); color: var(--text); }\n.ma-root .board-tab.is-active { background: var(--accent-soft); border-color: var(--accent-mid); color: var(--accent); font-weight: 600; }\n.ma-root .board-window { margin-left: auto; flex-shrink: 0; }\n.ma-root .board-note { margin: 9px 0 4px; font-size: var(--fs-2); color: var(--muted); line-height: 1.5; }\n.ma-root .board-list { display: flex; flex-direction: column; }\n.ma-root .board-row { display: grid; grid-template-columns: 24px minmax(60px, 1fr) 92px auto minmax(0, 1.7fr); align-items: center; gap: 10px; padding: 7px 6px; border-radius: 8px; cursor: pointer; }\n.ma-root .board-row:hover { background: var(--hover); }\n.ma-root .board-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }\n.ma-root .board-rank { text-align: center; font-size: var(--fs-2); font-weight: 700; color: var(--faint); font-variant-numeric: tabular-nums; }\n.ma-root .board-rank--1 { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; margin: 0 auto; border-radius: 6px; background: var(--accent); color: var(--bg); }\n.ma-root .board-rank--2 { color: var(--accent); font-weight: 800; }\n.ma-root .board-rank--3 { color: color-mix(in srgb, var(--accent) 62%, var(--faint)); font-weight: 800; }\n.ma-root .board-name { font-size: var(--fs-3); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .board-bar { height: 6px; border-radius: 3px; background: var(--quota-track); overflow: hidden; }\n.ma-root .board-bar i { display: block; height: 100%; border-radius: 3px; background: var(--accent); }\n.ma-root .board-main { font-size: var(--fs-3); font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; white-space: nowrap; }\n.ma-root .board-sub { font-size: var(--fs-2); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.ma-root .board-empty { margin: 10px 0; font-size: var(--fs-2); color: var(--faint); }\n.ma-root .board-foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 6px; }\n.ma-root .board-foot:not(:empty) { margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--divider); }\n.ma-root .board-excluded { margin: 0; font-size: var(--fs-2); color: var(--faint); line-height: 1.5; }\n.ma-root .board-foot .link-btn { padding: 0; border: none; background: none; cursor: pointer; font-size: var(--fs-2); color: var(--accent); font-family: inherit; }\n.ma-root .board-foot .link-btn:hover { text-decoration: underline; }\n@media (max-width: 760px) {\n  .ma-root .board-row { grid-template-columns: 22px minmax(0, 1fr) auto; row-gap: 2px; }\n  .ma-root .board-bar { display: none; }\n  .ma-root .board-sub { grid-column: 2 / -1; white-space: normal; }\n}\n.ma-root .toolbar .with-icon[aria-pressed='true'] { border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }\n.ma-root .toolbar--decision { flex-wrap: wrap; row-gap: 10px; gap: 14px; }\n.ma-root .toolbar .grow { flex: 1 1 auto; }\n.ma-root .toolbar { flex-wrap: wrap; row-gap: 10px; }\n.ma-root .toolbar-sep { width: 1px; height: 26px; flex: none; background: var(--border); margin: 0 2px; }\n.ma-root .phase-pill { display: inline-flex; align-items: center; gap: 7px; padding: 4px 11px 4px 9px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface-2, var(--hover)); font-size: 12px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }\n.ma-root .phase-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--success, #0f9d6b); box-shadow: 0 0 0 3px color-mix(in srgb, var(--success, #0f9d6b) 16%, transparent); }\n.ma-root .phase-pill.is-off .phase-dot { background: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent); }\n@media (max-width: 760px) {\n  .ma-root .toolbar-sep { display: none; }\n  .ma-root .dec-controls { gap: 10px; }\n  .ma-root .mode-sep { display: none; }\n}\n.ma-root .dec-head { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); margin-bottom: 14px; overflow: hidden; }\n.ma-root .dec-head-main { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; padding: 12px 14px; }\n.ma-root .dec-head-main .dec-controls { min-width: 0; }\n.ma-root .dec-head-right { display: inline-flex; align-items: center; gap: 10px; }\n.ma-root .dec-head-right .search { width: 190px; padding: 5px 10px; font-size: 13px; border-radius: 8px; }\n.ma-root .dec-search { position: relative; display: inline-flex; align-items: center; }\n.ma-root .dec-search .search { width: 210px; padding-right: 42px; }\n.ma-root .dec-search .dec-count { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); pointer-events: none; }\n.ma-root .dec-count { font-size: 12px; color: var(--faint); white-space: nowrap; font-variant-numeric: tabular-nums; }\n.ma-root .dec-head-foot { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 9px 14px; border-top: 1px solid var(--border); background: color-mix(in srgb, var(--hover) 55%, transparent); }\n.ma-root .dec-switch { align-items: center; gap: 9px; }\n.ma-root .dec-switch .switch-track { margin-top: 0; }\n.ma-root .dec-switch .switch-text b { font-weight: 500; }\n.ma-root .dec-notes-toggle { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border: 0; border-radius: 7px; background: transparent; color: var(--muted); font: inherit; font-size: 12px; cursor: pointer; user-select: none; }\n.ma-root .dec-notes-toggle:hover { background: var(--hover); color: var(--text); }\n.ma-root .dec-notes-toggle[aria-expanded='true'] { color: var(--text); }\n.ma-root .dec-notes-caret { width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 5px solid currentColor; transition: transform 0.15s; }\n.ma-root .dec-notes-toggle[aria-expanded='true'] .dec-notes-caret { transform: rotate(180deg); }\n.ma-root .dec-notes-body { padding: 10px 14px 12px; border-top: 1px solid var(--border); background: color-mix(in srgb, var(--hover) 30%, transparent); }\n.ma-root .dec-notes-body[hidden] { display: none; }\n.ma-root .dec-notes-body .hint { margin: 6px 0 0; max-width: 900px; }\n.ma-root .dec-notes-body > .hint:first-child { margin-top: 0; }\n@media (max-width: 1200px) {\n  .ma-root .dec-head-right { flex: 1 1 auto; }\n  .ma-root .dec-search { flex: 1 1 180px; min-width: 140px; max-width: 300px; }\n  .ma-root .dec-head-right .search { width: 100%; }\n}\n.ma-root .pending-basis { margin: 8px 0 2px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--warn) 32%, var(--border)); border-radius: 10px; background: color-mix(in srgb, var(--warn) 6%, transparent); }\n.ma-root .pending-head { font-size: 12.5px; font-weight: 600; color: var(--text); }\n.ma-root .pending-sub { margin-left: 6px; font-weight: 400; color: var(--muted); font-size: 11.5px; }\n.ma-root .pending-list { margin: 6px 0 8px; padding-left: 16px; font-size: 12px; line-height: 1.7; color: var(--muted); }\n.ma-root .pending-need { margin-left: 6px; color: var(--warn); }\n.ma-root .pending-actions { display: flex; gap: 8px; flex-wrap: wrap; }\n.ma-root .top-btn.ignore-btn { gap: 6px; }\n.ma-root .top-btn.ignore-btn .ignore-icon { display: inline-flex; align-items: center; }\n.ma-root .top-btn.ignore-btn .ignore-count { min-width: 16px; padding: 0 5px; border-radius: 999px; background: var(--surface-2); color: var(--muted); font-size: 12px; line-height: 16px; text-align: center; font-variant-numeric: tabular-nums; }\n.ma-root .top-btn.ignore-btn.is-on .ignore-count { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); }\n.ma-root .prov-detail table tr.is-off td { opacity: .55; }\n.ma-root .prov-detail table tr.is-off .mono { text-decoration: line-through; }\n.ma-root .prov-detail table tr.is-editing td { background: var(--surface-2, #f7f7f8); }\n.ma-root .prov-detail table .num-input { width: 76px; padding: 3px 6px; font-size: 12px; text-align: right; }\n.ma-root .prov-detail table .num-input + .num-input { margin-left: 4px; }\n.ma-root .prov-detail table td .badge { margin-left: 6px; }\n.ma-root .gp-list { display: flex; flex-direction: column; gap: 3px; margin: 2px 0 10px; }\n.ma-root .gp-head { display: flex; align-items: center; gap: 8px; padding: 2px 0 6px; }\n.ma-root .gp-title { font-size: 12px; color: var(--muted); }\n.ma-root .gp-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 10px; cursor: pointer; text-align: left; font: inherit; color: inherit; border: 1px solid transparent; border-radius: 8px; background: var(--surface-2, #f7f7f8); }\n.ma-root .gp-row:hover { border-color: var(--border, #e5e7eb); }\n.ma-root .gp-row.is-open { border-color: var(--accent, #2563eb); background: var(--surface, #fff); }\n.ma-root .gp-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--faint, #c3c8d0); }\n.ma-root .gp-row.is-open .gp-dot { background: var(--accent, #2563eb); }\n.ma-root .gp-name { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }\n.ma-root .gp-kv { flex: none; font-size: 12px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }\n.ma-root .gp-kv em { font-style: normal; color: var(--faint, #9aa1ad); margin-right: 4px; }\n.ma-root .gp-preview { display: flex; align-items: center; gap: 8px; padding: 4px 0 8px; font-size: 12px; }\n.ma-root .gp-prices { margin-top: 2px; }\n.ma-root .gp-block-head { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 10px; padding: 8px 0 6px; border-top: 1px dashed var(--border, #e5e7eb); }\n.ma-root .gp-block-name { font-size: 13px; font-weight: 600; }"
    var THEME_STYLE_ID = 'dsh-manage-api-theme'
    // <<< theme:end

    // 本插件自己补的少量规则：把网页版的整页壳适配成「嵌在宿主里的一块面板」
    var EXTRA_CSS = [
      '.ma-root{font-size:var(--fs-3);line-height:1.55;color:var(--text);background:var(--bg)}',
      /* 面板必须自成层叠上下文。原来 .ma-head 的 z-index:30 会逃出面板，去和宿主弹窗比大小：
         打开别的插件（如移动设备）的设置弹窗（z-index 20）时，我们的顶栏带着不透明底色
         盖在弹窗上半部分上，看起来像"两个界面打架"。isolation 之后所有 z-index 只在面板内部生效。 */
      '.ma-root{isolation:isolate}',
      '.ma-root.ma-main{box-sizing:border-box;height:100%;overflow-y:auto;overflow-x:hidden;border-radius:0}',
      '.ma-root.ma-section{height:auto;overflow:visible}',
      '.ma-root .ma-page{width:100%;max-width:1120px;margin:0 auto;padding:0 0 8px}',
      '.ma-root.ma-main .ma-page{padding:0 0 20px}',
      // 开关行：文字列不能被压成「每行一个字」。.switch-text 是 flex 项，
      // 中文的 min-content 只有 1 个字符宽，一旦祖先给了很小的宽度就会竖向堆字，
      // 所以给它一个下限宽度兜底（容器更窄时宁可溢出，也不要竖排）。
      '.ma-root .switch{width:100%;align-items:flex-start}',
      '.ma-root .switch-text{flex:1 1 auto;min-width:12em;overflow-wrap:break-word}',
      '.ma-root .switch-text b,.ma-root .switch-text>span{display:block;white-space:normal;word-break:normal}',
      '.ma-root.ma-section .ma-page{max-width:none}',
      '.ma-root .ma-head{position:sticky;top:0;z-index:10;background:var(--bg);border-bottom:1px solid var(--divider)}',
      '.ma-root.ma-section .ma-head{position:static;border-bottom:0}',
      '.ma-root .topbar{position:static;backdrop-filter:none;background:transparent;border-bottom:0;padding:14px 20px 10px}',
      /* 顶栏对齐网页端后右侧有 7 个控件（文档/通知/刷新/自动刷新/币种/徽标×2/状态点），
         窄屏必须允许换行，否则标题会被压成一行省略号。
         主题里 .topbar 写死 height:52px，换行后的第二行会溢出这个盒子、压在页签条上，
         所以这里同时把高度放开。 */
      '.ma-root .topbar{flex-wrap:wrap;row-gap:8px;height:auto;min-height:44px}',
      '.ma-root .topbar-left{min-width:0}',
      '.ma-root .topbar-right{flex-wrap:wrap;row-gap:8px}',
      '.ma-root .topbar-right .badge{white-space:nowrap}',
      '.ma-root.ma-section .topbar{padding:0 0 10px}',
      /* 页签条：9 个分区在 860px 左右就会溢出。以前直接 scrollbar-width:none 把滚动条藏了，
         溢出后右侧分区静默消失（800px 时看不见「基准价」）。现在：细滚动条 + 仅在还能往右滚时
         出现的右侧渐隐，窄窗整体换成下拉，谁都丢不掉。 */
      '.ma-root .ma-tabs-wrap{position:relative;min-width:0}',
      '.ma-root .ma-tabs{display:flex;gap:2px;padding:0 20px 8px;overflow-x:auto;border:0;scrollbar-width:thin;scrollbar-color:var(--border) transparent;overscroll-behavior-x:contain}',
      '.ma-root .ma-tabs::-webkit-scrollbar{height:4px}',
      '.ma-root .ma-tabs::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px}',
      '.ma-root .ma-tabs::-webkit-scrollbar-track{background:transparent}',
      '.ma-root .ma-tabs-wrap[data-more="1"]::after{content:"";position:absolute;top:0;right:0;bottom:8px;width:36px;pointer-events:none;background:linear-gradient(90deg,transparent,var(--surface))}',
      '.ma-root.ma-section .ma-tabs{padding:0 0 8px}',
      '.ma-root .ma-tabs button{display:flex;flex:1 1 0;align-items:center;justify-content:flex-start;gap:8px;padding:7px 12px;border:0;border-radius:8px;background:transparent;color:var(--muted);cursor:pointer;text-align:left;white-space:nowrap}',
      '.ma-root .ma-tabs button:hover{background:var(--hover);color:var(--text)}',
      '.ma-root .ma-tabs button.active{background:var(--accent-soft);color:var(--accent)}',
      '.ma-root .ma-tabs button.active .nav-desc{color:var(--accent);opacity:.72}',
      '.ma-root .ma-tabs svg{flex-shrink:0}',
      '.ma-root .ma-tabs .nav-text{display:flex;flex-direction:column;line-height:1.3;min-width:0}',
      '.ma-root .ma-tabs .nav-title{font-size:13px}',
      '.ma-root .ma-tabs .nav-desc{font-size:11px;color:var(--faint);margin-top:1px}',
      '.ma-root .ma-body{padding:16px 20px 8px;min-width:0}',
      '.ma-root.ma-section .ma-body{padding:14px 0 0}',
      /* 设置页分区：三块（状态 / 偏好 / 入口），不再嵌整个工作台。 */
      '.ma-root .ma-settings{display:flex;flex-direction:column;gap:14px;max-width:640px}',
      '.ma-root .ma-settings-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '.ma-root .ma-settings-head h3{margin:0 0 3px;font-size:var(--fs-4);font-weight:600}',
      '.ma-root .ma-settings-head .hint{margin:0}',
      '.ma-root .ma-settings-rows{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
      '.ma-root .ma-settings-row{display:flex;align-items:baseline;gap:10px;font-size:var(--fs-2);min-width:0}',
      '.ma-root .ma-settings-row .k{flex:none;width:5.5em;color:var(--faint)}',
      '.ma-root .ma-settings-row .v{flex:1 1 auto;min-width:0;color:var(--text);overflow-wrap:break-word}',
      '.ma-root .ma-settings-row .v.mono{font-variant-numeric:tabular-nums}',
      '.ma-root .ma-settings-card .switch-row:first-of-type{margin-top:2px}',
      '.ma-root .ma-settings-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}',
      /* <a> 不在主题的 button 规则里，不补样式就是个蓝字带下划线的裸链接。 */
      '.ma-root .ma-settings-actions a{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--text);font-size:var(--fs-2);text-decoration:none;white-space:nowrap}',
      '.ma-root .ma-settings-actions a:hover{background:var(--hover)}',
      '.ma-root .ma-settings-note{color:var(--faint);font-size:var(--fs-1);margin:0}',
      '.ma-root .ma-scroll{overflow:visible;max-height:none}',
      /* 主题里 `.stat .sub{white-space:nowrap}` 比 `.sub--wrap` 更具体，带「余额截至 …」的副标会被
         截成「余额…」；按 .ma-root .stat .sub.sub--wrap 提权，让副标真能换到第二行。
         真机（DSH Desktop）里两者的注入顺序和我们预期相反，单靠特异性还是会输，所以上 !important。 */
      '.ma-root .stat .sub.sub--wrap{white-space:normal!important;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical;line-height:1.45;overflow:hidden}',
      '.ma-root .table-wrap{max-width:100%}',
      /* 最近请求的「站点 / 分组」格：两段之间要有空隙，不然「秋/国模-0055 p哥」会粘成一个词。 */
      '.ma-root .gw-pick{display:inline-flex;align-items:center;gap:4px;max-width:100%}',
      '.ma-root .gw-pick-site{color:var(--text);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}',
      '.ma-root .gw-pick-sep{color:var(--faint)}',
      /* 告警标题后面的「×N」：同站点同原因合成一条时标次数（主题里没有这个类）。 */
      '.ma-root .monitor-feed-count{margin-left:6px;padding:0 5px;border-radius:999px;background:var(--surface-2);border:1px solid var(--border);color:var(--faint);font-size:var(--fs-1);font-variant-numeric:tabular-nums;vertical-align:1px}',
      /* 同步记录的结果列不换行：失败原因已经在 JS 里掐到 58 字，别让它把行高撑成两倍。 */
      '.ma-root .run-result{white-space:nowrap}',
      '.ma-root .run-result .run-reason{display:inline-block;max-width:520px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom}',
      /* 已暂停站点的这颗按钮变成「恢复」：底色要点出来，不然 13px 的 ▶ 混在四个图标里还是找不到。 */
      '.ma-root .prov-card .icon-btn.prov-pause.is-off{color:var(--warn-strong)!important;background:var(--warn-soft);border-color:var(--warn-border)}',
      '.ma-root .prov-card .icon-btn.prov-pause.is-off:hover{background:var(--warn-soft);filter:brightness(.97)}',
      /* 卡片右上这几颗按钮：19px 见方太小容易点错，26px 又太占地方——347px 宽的卡上，
         右边整簇要 135px，站点名被挤到 0～7px（用户原话「挤的站点名字一点都看不到了」）。
         折中：22px 命中区 + 2px 间距，右边压到 ~110px，省下来的宽度全给名字。 */
      '.ma-root .prov-card .prov-head{gap:6px}',
      '.ma-root .prov-card .prov-head-right{gap:2px}',
      '.ma-root .prov-card .prov-head-right .icon-btn{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px}',
      '.ma-root .prov-card .prov-head-right .prov-del-icon{margin-left:2px}',
      '.ma-root .prov-card .prov-head-right .prov-pri{min-height:22px;padding:1px 3px 1px 4px}',
      /* 名字按内容占位、不抢剩余空间：外链按钮必须紧贴名字右侧（网页版 .prov-id b 也是自然宽度）。
         别再给 min-width 下限——2026-11-30 用户指「秋」这种短名字后面空出一大截，按钮像飘到中间。
         徽标是 flex:none 不会让位，真窄到放不下时只裁名字（theme 里有 ellipsis），这跟网页版一致。 */
      '.ma-root .prov-card .prov-id{flex:1 1 auto;min-width:0;overflow:hidden;gap:5px}',
      '.ma-root .prov-card .prov-id b{flex:0 1 auto;max-width:320px}',
      /* 徽标也收一点（类型 / 免费 N / 已暂停），347px 的卡上才不至于把最后一枚挤到裁切线上。 */
      '.ma-root .prov-card .prov-id>.badge{flex:none;font-size:10px;line-height:1;padding:2px 5px;gap:3px}',
      '.ma-root .prov-card .prov-id>.login-dot,.ma-root .prov-card .prov-id>.prov-open{flex:none}',
      /* 暂停站的状态灯：灰、无呼吸。主题只给了 red/green/yellow 三色，灰档由面板补，
         因为「暂停」是面板语义（daemon 的登录态字段照旧，但没有采集/选站意义）。 */
      '.ma-root .dot.grey{background:var(--faint)}',
      '.ma-root .prov-id .login-dot.grey{animation:none;opacity:.6}',
      /* 暂停中的卡片整体降一点对比，让「这张不参与」一眼可辨（主题只加了 is-paused 类，没有可见差异）。 */
      '.ma-root .prov-card.is-paused{border-style:dashed}',
      '.ma-root .prov-card.is-paused .prov-tiles{opacity:.72}',
      /* 危险动作的确认条：宿主渲染层里 window.confirm 不弹，只能自己画一层。 */
      '.ma-root .ma-ask-layer{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,23,42,.34)}',
      '.ma-root .ma-ask-bar{width:min(460px,100%);background:var(--surface);border:1px solid var(--border);border-radius:12px;box-shadow:0 18px 48px rgba(15,23,42,.2);padding:18px 20px}',
      '.ma-root .ma-ask-text{margin:0 0 14px;color:var(--text);font-size:var(--fs-2);line-height:1.6}',
      '.ma-root .ma-ask-actions{display:flex;gap:8px;justify-content:flex-end}',
      /* 登录「系别识别不出」的行内确认条：比整层遮罩轻，不打断输入。 */
      '.ma-root .ma-confirm-bar{margin:12px 0 0;padding:10px 12px;border:1px solid var(--warn-border);background:var(--warn-soft);border-radius:9px}',
      '.ma-root .ma-confirm-text{margin:0 0 8px;color:var(--text);font-size:var(--fs-2);line-height:1.55}',
      '.ma-root .ma-confirm-actions{display:flex;gap:8px}',
      /* 表格横向溢出时主题把最后两列吸附在右边缘，会盖住「首字」列；溢出时至少让人看得见滚动条。 */
      '.ma-root .table-wrap{scrollbar-width:thin;scrollbar-color:var(--border) transparent}',
      '.ma-root .table-wrap::-webkit-scrollbar{height:8px}',
      '.ma-root .table-wrap::-webkit-scrollbar-thumb{background:var(--border);border-radius:4px}',
      /* 比价表 12 列，收紧两侧可省略的列宽，让它在 ~1060px 的容器里排得下（主题 min-width 仍是 1000px）。 */
      '.ma-root .pricing-table td.mono{max-width:158px}',
      '.ma-root .pricing-table td .group-chip-cell{max-width:146px}',
      '.ma-root .pricing-table td input[type=number]{width:56px}',
      '.ma-root .pricing-table .unit-cell select{width:64px!important}',
      '.ma-root .pricing-table .seg-mini button{padding:0 5px}',
      /* 令牌格的「更换 / 填写」按钮在 3 格布局里被挤成半个字（真实 GUI 里只剩「更」）：
         把第 3 格放宽一点，并允许格内 badge + 按钮换行，宁可行高一点也别截字。 */
      '.ma-root .prov-tiles--3{grid-template-columns:1.18fr 0.8fr 1fr!important}',
      '.ma-root .prov-tiles--3 b{flex-wrap:wrap;row-gap:2px}',
      '.ma-root .prov-tiles--3 b > span,.ma-root .prov-tiles--3 b > button{white-space:nowrap}',
      '.ma-root .prov-tiles .ghost.tiny{padding:1px 6px;font-size:11px}',
      '.ma-root .ma-modal{position:fixed;inset:0;background:rgba(16,24,40,.34);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px}',
      '.ma-root .ma-modal-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:0 18px 48px rgba(16,24,40,.2);width:min(560px,94vw);max-height:86vh;overflow-y:auto;padding:20px}',
      '.ma-root .ma-modal-card h3{font-size:var(--fs-4);font-weight:600;margin:0 0 4px}',
      '.ma-root .ma-modal-card .meta{color:var(--faint);font-size:var(--fs-2);margin-bottom:6px}',
      '.ma-root .ma-skeleton{display:flex;flex-direction:column;gap:12px;padding:4px 0}',
      '.ma-root .ma-skeleton .sk-card{border:1px solid var(--border);border-radius:var(--radius);padding:16px;background:var(--surface)}',
      '.ma-root .ma-skeleton .sk-row{height:14px;border-radius:6px;background:linear-gradient(90deg,var(--hover) 25%,var(--border) 37%,var(--hover) 63%);background-size:400% 100%;animation:ma-sk 1.4s ease infinite}',
      '.ma-root .ma-skeleton .sk-row.w40{width:40%}',
      '.ma-root .ma-skeleton .sk-row.w60{width:60%}',
      '.ma-root .ma-skeleton .sk-row.w80{width:80%}',
      '.ma-root .ma-skeleton .sk-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}',
      '@keyframes ma-sk{0%{background-position:100% 50%}100%{background-position:0 50%}}',
      '@media (prefers-reduced-motion:reduce){.ma-root .ma-skeleton .sk-row{animation:none}}',
      '.ma-root .ma-modal-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}',
      '.ma-root .field{margin-top:12px}',
      '.ma-root .field label{display:block;font-size:var(--fs-2);color:var(--muted);margin-bottom:4px}',
      '.ma-root .field input,.ma-root .field select{width:100%}',
      '.ma-root .ma-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.ma-root .ma-spacer{flex:1}',
      /* 模型接入（原名「自动 DSH」）：一行一个开关。规则要点：
         ① 行自己就是 flex（theme 的 .switch-row 只是「上间距 + 虚线」，不再复用）；
         ② 模型名曾用 flex:1 1 240px —— 那是给旧的横向 .ig-row 写的，搬到 .switch-text
            （纵向 flex）后 flex-basis 变成了「高 240px」，每行撑到 280px，卡片下面一大片空白。
            这里改成 flex:none + 允许换行断词，长模型名照样完整显示。 */
      '.ma-root .auto-dsh-row{display:flex;align-items:flex-start;gap:8px 10px;flex-wrap:wrap;padding:9px 6px;margin-top:0;border-top:0;border-radius:8px}',
      '.ma-root .auto-dsh-row + .auto-dsh-row{border-top:1px solid var(--divider)}',
      '.ma-root .auto-dsh-list{max-height:none;overflow:visible}',
      '.ma-root .auto-dsh-row.is-current{background:var(--accent-soft)}',
      '.ma-root .auto-dsh-row .switch{flex:1 1 auto;min-width:0}',
      '.ma-root .auto-dsh-name{flex:none;display:block;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.55;white-space:normal;word-break:break-word;overflow-wrap:anywhere;color:var(--text)}',
      '.ma-root .auto-dsh-row .hint{flex:none;margin:0;font-size:11px;line-height:1.55}',
      '.ma-root .auto-dsh-card .msg-line{margin:12px 0 0;font-size:12px;line-height:1.6;padding:8px 10px;border-radius:8px;border:1px solid transparent;word-break:break-word}',
      '.ma-root .auto-dsh-card .msg-line.is-err{background:var(--danger-soft,#fdecec);border-color:var(--danger-border,#f3c9c9);color:var(--danger-strong,#c0392b)}',
      '.ma-root .auto-dsh-card .msg-line.is-ok{background:var(--success-soft,#e8f6ef);border-color:var(--border);color:var(--success,#1a7f5a)}',
      '.ma-root .ma-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:var(--fs-2)}',
      /* 显示币种开关（与网页版顶栏同款）：分段按钮，选中项用强调色底 */
      '.ma-root .cur-switch{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2)}',
      '.ma-root .cur-switch button{appearance:none;border:0;background:transparent;color:var(--muted);font-size:11px;line-height:1;padding:5px 8px;border-radius:6px;cursor:pointer;font-family:inherit}',
      '.ma-root .cur-switch button:hover{background:var(--hover);color:var(--text)}',
      '.ma-root .cur-switch button[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent);font-weight:500}',
      '.ma-root .cur-msg{font-size:11px;color:var(--danger);margin-left:6px}',
      '.ma-root .ma-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px 18px;margin-top:2px}',
      '.ma-root .ma-kv .k{color:var(--faint);font-size:var(--fs-1);letter-spacing:.4px}',
      '.ma-root .ma-kv .v{font-size:var(--fs-3)}',
      '.ma-root .headline{margin-bottom:16px}',
  // 概览榜单（2026-11-30）：四榜切换 + Top5 + 展开
  '.ma-root .board-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
  '.ma-root .board-head .hint{margin:0}',
  '.ma-root .board-note{font-size:12px;color:var(--muted);line-height:1.6;margin:2px 0 10px}',
  '.ma-root .board-rows{margin-top:2px}',
  '.ma-root .board-row{display:grid;grid-template-columns:26px minmax(88px,1.1fr) minmax(70px,2fr) minmax(118px,1.5fr);gap:10px;align-items:center;padding:7px 0;border-bottom:1px dashed var(--divider)}',
  '.ma-root .board-row:last-child{border-bottom:none}',
  '.ma-root .board-rank{font-variant-numeric:tabular-nums;color:var(--faint);font-size:12px;text-align:center}',
  '.ma-root .board-rank.r1{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin:0 auto;border-radius:6px;background:var(--accent);color:var(--bg);font-weight:700}',
  '.ma-root .board-rank.r2{color:var(--accent);font-weight:800}',
  '.ma-root .board-rank.r3{color:color-mix(in srgb,var(--accent) 62%,var(--faint));font-weight:800}',
  '.ma-root .board-name{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.ma-root .board-bar{height:6px;background:var(--quota-track);border-radius:999px;overflow:hidden}',
  '.ma-root .board-bar i{display:block;height:100%;background:var(--accent-mid);border-radius:999px}',
  '.ma-root .board-val{text-align:right;min-width:0}',
  '.ma-root .board-main{font-size:13px;font-variant-numeric:tabular-nums}',
  '.ma-root .board-sub{font-size:11px;color:var(--faint);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.ma-root .board-foot{margin-top:9px;font-size:12px;color:var(--faint);line-height:1.6}',
  '.ma-root .board-more{border:none;background:none;color:var(--accent);font-size:12px;padding:2px 0;cursor:pointer}',
  /* 同步后的「待补价」卡：判不了的峰谷口径集中在这里，别再散成行内小按钮 */
  '.ma-root .pending-basis{margin:8px 0 2px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--warn,#b45309) 32%,var(--border));border-radius:10px;background:color-mix(in srgb,var(--warn,#b45309) 6%,transparent)}',
  '.ma-root .pending-head{font-size:12.5px;font-weight:600}',
  '.ma-root .pending-sub{margin-left:6px;font-weight:400;color:var(--faint);font-size:11.5px}',
  '.ma-root .pending-list{margin:6px 0 8px;padding-left:16px;font-size:12px;line-height:1.7;color:var(--muted)}',
  '.ma-root .pending-need{margin-left:6px;color:var(--warn,#b45309)}',
  '.ma-root .pending-actions{font-size:11.5px;color:var(--faint);line-height:1.6}',
  /* 时段胶囊：顶栏右端只用「圆点 + 时刻 + 峰段/谷段」，长解释放 title 与下方说明 */
  '.ma-root .phase-pill{display:inline-flex;align-items:center;gap:7px;padding:4px 11px 4px 9px;border:1px solid var(--border);border-radius:999px;background:var(--surface-2,var(--hover));font-size:12px;color:var(--muted,#6b7280);white-space:nowrap;font-variant-numeric:tabular-nums}',
  '.ma-root .phase-dot{width:6px;height:6px;border-radius:50%;background:var(--success,#0f9d6b);box-shadow:0 0 0 3px color-mix(in srgb,var(--success,#0f9d6b) 16%,transparent)}',
  '.ma-root .phase-pill.is-off .phase-dot{background:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}',
  '.ma-root .toolbar .toolbar-sep{width:1px;height:26px;background:var(--border);margin:0 2px}',
  '.ma-root .grow{flex:1 1 auto}',
  '@media (max-width:760px){.ma-root .board-row{grid-template-columns:22px minmax(0,1fr) minmax(96px,1fr);gap:8px}.ma-root .board-bar{display:none}}',
      /* 站点配色：颜色由内联 --series / --series-dark 决定（按 providerId 散列），
         深色主题只换变量、不重渲染；旧的 .series-N 类仍保留作兜底。 */
      '.ma-root .chart .spend-seg{fill:var(--series,var(--accent))}',
      ".ma-root[data-ma-theme='dark'] .chart .spend-seg{fill:var(--series-dark,var(--series,var(--accent)))}",
      ".ma-root[data-ma-theme='dark'] .chart .line{stroke:var(--chart-accent-dark,var(--chart-accent,var(--accent)))}",
      ".ma-root[data-ma-theme='dark'] .chart .dots circle{stroke:var(--chart-accent-dark,var(--chart-accent,var(--accent)))}",
      '.ma-root .monitor-chip .dot{background:var(--series,var(--faint))}',
      ".ma-root[data-ma-theme='dark'] .monitor-chip .dot{background:var(--series-dark,var(--series,var(--faint)))}",
      /* 分组名截断是全局口径（网页端 style.css 也是全局规则）：凡是显示分组名都套 .group-name，
         容器只负责给 --gn-max（站点卡胶囊 112px / 比价 180px / 决策 210px / 其余 150px）。
         宿主主题里那条同名规则在 860px 的窄面板里会被更具体的选择器盖掉——名字撑满整行、
         胶囊被撑成两行高，所以这里再兜一层（!important 是因为主题注入顺序不归我们管）。 */
      '.ma-root .group-name,.ma-root .group-chip .chip-name,.ma-root .gtag{display:inline-block;vertical-align:bottom;max-width:var(--gn-max,150px)!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}',
      '.ma-root .group-chip>*:not(.chip-name){flex:none}',
    ].join('\n')

    function injectStyle(doc, id, css) {
      if (!doc || typeof doc.createElement !== 'function' || !css) return function noop() {}
      try {
        if (doc.getElementById && doc.getElementById(id)) return function noop() {}
        var el = doc.createElement('style')
        el.id = id
        el.textContent = css
        var head = doc.head || doc.documentElement
        if (head && typeof head.appendChild === 'function') head.appendChild(el)
        return function dispose() {
          try {
            if (el.remove) el.remove()
          } catch (err) {
            /* 忽略：宿主可能已经重建 DOM */
          }
        }
      } catch (err) {
        return function noop() {}
      }
    }

    function injectTheme(doc) {
      var disposeTheme = injectStyle(doc, THEME_STYLE_ID, THEME_CSS)
      var disposeExtra = injectStyle(doc, 'dsh-manage-api-extra', EXTRA_CSS)
      return function dispose() {
        disposeTheme()
        disposeExtra()
      }
    }

    // ── 平台小工具 ────────────────────────────────────────────────
    function currentDoc() {
      try {
        return typeof document !== 'undefined' ? document : null
      } catch (err) {
        return null
      }
    }

    function apiUrl(path) {
      var base = ''
      try {
        base = (currentDoc() && currentDoc().baseURI) || ''
      } catch (err) {
        base = ''
      }
      if (!base) base = 'http://127.0.0.1/'
      return new URL('api/' + API_PREFIX + '/' + path, base).toString()
    }

    /**
     * 统一取数：先把响应读成文本再尝试 JSON，避免「宿主路由返回了非 JSON 响应」这种哑谜。
     *
     * 额外能力（前端评审 L2/P0-2 的最小修复）：
     * - `init.timeoutMs`：单次请求超时（默认 20s），超时主动 abort，不再永久挂起；
     * - `init.signal`：可被上层取消（竞态作废在途请求）；
     * - 失败一律折成 `{ok:false, status, error}`，绝不抛异常（调用方不需要 try/catch）。
     */
    function fetchJson(path, init) {
      var url = apiUrl(path)
      var options = Object.assign({}, init || {})
      var timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 20000
      var outer = options.signal
      delete options.timeoutMs
      options.headers = Object.assign({ accept: 'application/json' }, options.headers || {})
      options.credentials = 'same-origin'
      // 面板的数据都是实时快照，任何一层（Chromium HTTP 缓存、桌面壳转发）都不该复用它
      if (!options.cache) options.cache = 'no-store'

      var controller = null
      var timer = null
      var timedOut = false
      if (typeof AbortController === 'function') {
        controller = new AbortController()
        options.signal = controller.signal
        if (outer && typeof outer.addEventListener === 'function') {
          if (outer.aborted) {
            try {
              controller.abort()
            } catch (err) {}
          } else {
            outer.addEventListener(
              'abort',
              function () {
                try {
                  controller.abort()
                } catch (err) {}
              },
              { once: true },
            )
          }
        }
        if (timeoutMs > 0 && typeof setTimeout === 'function') {
          timer = setTimeout(function () {
            timedOut = true
            try {
              controller.abort()
            } catch (err) {}
          }, timeoutMs)
        }
      }

      var clear = function () {
        if (timer !== null) {
          clearTimeout(timer)
          timer = null
        }
      }

      return fetch(url, options)
        .then(
          function (res) {
            return res.text().then(function (text) {
              var body = null
              try {
                body = text ? JSON.parse(text) : null
              } catch (err) {
                body = null
              }
              if (!res.ok || body === null) {
                var snippet = String(text || '').trim().slice(0, 120)
                return {
                  ok: false,
                  status: res.status,
                  body: body,
                  text: snippet,
                  error: body && body.error ? body.error : '宿主路由返回了非 JSON 响应（HTTP ' + res.status + '）：' + snippet,
                }
              }
              return { ok: true, status: res.status, body: body, text: '' }
            })
          },
          function (err) {
            var message = err && err.message ? err.message : String(err)
            var aborted = (err && err.name === 'AbortError') || /abort/i.test(message)
            return {
              ok: false,
              status: 0,
              body: null,
              text: '',
              error: timedOut ? '请求超时（' + Math.round(timeoutMs / 1000) + 's 未响应）' : aborted ? '请求已取消' : '请求宿主失败：' + message,
              aborted: aborted && !timedOut,
            }
          },
        )
        .then(function (result) {
          clear()
          return result
        })
    }

    /** 写操作统一入口：客户端永远不直连 4319，只走宿主的白名单写通道。 */
    function writeOp(method, path, payload) {
      return fetchJson('write', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // payload 显式传 null 时不能折叠成 {}：daemon 的「清空配额」就是靠 body 为 null 判定，
        // 折成 {} 会让它走 normalizeQuota({}) 然后报「配额需要包含一个不小于 0 的上限」。
        body: JSON.stringify({ method: method, path: path, payload: payload === undefined ? {} : payload }),
      }).then(function (res) {
        if (!res.ok) return { ok: false, error: res.error, status: res.status }
        if (res.body && res.body.ok === false) return { ok: false, error: res.body.error || '写操作失败', status: res.status }
        return { ok: true, summary: (res.body && res.body.summary) || {}, body: res.body }
      })
    }

    // ── 数值格式（与网页版口径一致：¥、亿/万、正负号价差）────────────
    function fmtMoney(value, digits) {
      if (value === null || value === undefined || !isFinite(value)) return '—'
      var d = digits === undefined ? (Math.abs(value) >= 1 ? 2 : 3) : digits
      return '¥' + Number(value).toFixed(d)
    }

    // ── 显示币种（对齐母仓 web/app.js:37-80）──────────────────────────
    //
    // 母仓的口径分三层，缺一层就会出现"同一笔钱两个页面两个数"：
    //   1. 后端算出来的一律是人民币；`settings.displayCurrency` 只影响渲染，不参与比较；
    //   2. 余额这类「站点原生币种」的数值（p.currency 说 USD 就是 USD）要先折成人民币，再按显示币种出；
    //   3. 汇率真源是 `settings.fx.rates.CNY`，`fxUsdCny` 只是兼容镜像。
    //
    // 这里用模块级 DISPLAY_SETTINGS 兜底（由 useApi 每次拿到 state 时刷新），
    // 这样图表、卡片这类拿不到 props 的深层调用点不必逐层传参；显式传 settings 时以传入为准。
    var DISPLAY_SETTINGS = null

    function setDisplaySettings(settings) {
      DISPLAY_SETTINGS = settings && typeof settings === 'object' ? settings : null
    }

    function displaySettings(explicit) {
      if (explicit && typeof explicit === 'object') return explicit
      return DISPLAY_SETTINGS || {}
    }

    /** 是否按美元显示（与母仓 showUsd() 同义：只有显式 'USD' 才算）。 */
    function showUsd(settings) {
      return displaySettings(settings).displayCurrency === 'USD'
    }

    /** 1 USD = ? CNY。真源 fx.rates.CNY，回退 fxUsdCny，最后回退 7.2（与母仓 rateCny() 同序）。 */
    function rateCny(settings) {
      var s = displaySettings(settings)
      var fromFx = Number(s.fx && s.fx.rates ? s.fx.rates.CNY : NaN)
      if (isFinite(fromFx) && fromFx > 0) return fromFx
      var legacy = Number(s.fxUsdCny)
      return isFinite(legacy) && legacy > 0 ? legacy : 7.2
    }

    /** 人民币金额 → 显示币种数值（不做符号）。 */
    function dispPrice(cny, settings) {
      if (cny === null || cny === undefined) return null
      var n = Number(cny)
      if (!isFinite(n)) return null
      return showUsd(settings) ? n / rateCny(settings) : n
    }

    /**
     * 站点原生币种金额 → 显示币种数值：先折成人民币口径，再按显示币种出。
     * 母仓 dispAmount()：`currency === 'CNY' ? n : n * rateCny()`；这里额外把 RMB 也算人民币。
     */
    function dispAmount(value, currency, settings) {
      if (value === null || value === undefined) return null
      var n = Number(value)
      if (!isFinite(n)) return null
      var cur = String(currency || 'CNY').toUpperCase()
      var cny = cur === 'CNY' || cur === 'RMB' ? n : n * rateCny(settings)
      return dispPrice(cny, settings)
    }

    /** 金额数字（不带符号），与母仓 money() 同档位；负零归一成 0.000。 */
    function fmtAmount(value) {
      if (value === null || value === undefined) return '—'
      var n = Number(value)
      if (!isFinite(n)) return '—'
      var abs = Math.abs(n)
      var text = abs >= 100 ? n.toFixed(0) : abs >= 1 ? n.toFixed(2) : n.toFixed(3)
      return text === '-0.000' || text === '-0' ? text.slice(1) : text
    }

    /** 带符号的金额（人民币值 → 显示币种）。 */
    function dispMoney(cny, settings) {
      var v = dispPrice(cny, settings)
      return v === null ? '—' : priceSym(settings) + fmtAmount(v)
    }

    /** 带符号的金额（站点原生币种 → 显示币种）。 */
    function dispMoneyOf(value, currency, settings) {
      var v = dispAmount(value, currency, settings)
      return v === null ? '—' : priceSym(settings) + fmtAmount(v)
    }

    function priceSym(settings) {
      return showUsd(settings) ? '$' : '¥'
    }

    function fmtCompact(value) {
      if (value === null || value === undefined || !isFinite(value)) return '—'
      var n = Number(value)
      if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + '亿'
      if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(1) + '万'
      return String(Math.round(n))
    }

    function fmtInt(value) {
      if (value === null || value === undefined || !isFinite(value)) return '—'
      return String(Math.round(Number(value)))
    }

    /**
     * token 计数 → B / M / K 缩写（与网页版 `formatTokens()` 同口径）。
     *
     * 用量页与接入页以前各写了一份一模一样的实现（`usageFormatTokens` /
     * `gatewayTokens`），改一处忘一处就会出现「同一次请求两个页面两种写法」。
     * 口径固定为：满 1e9 两位 B、满 1e6 两位 M、满 1e3 一位 K，其余原样。
     */
    function fmtTokenCount(value) {
      var n = Number(value) || 0
      if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
      if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M'
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
      return String(n)
    }

    function fmtRate(value) {
      if (value === null || value === undefined || !isFinite(value)) return '—'
      return Math.round(Number(value) * 100) + '%'
    }

    function fmtPct(value) {
      if (value === null || value === undefined || !isFinite(value)) return ''
      var n = Number(value)
      return (n > 0 ? '+' : '') + n.toFixed(1) + '%'
    }

    function fmtMs(value) {
      if (!value && value !== 0) return '—'
      var n = Number(value)
      if (!isFinite(n) || n <= 0) return '—'
      return n >= 1000 ? (n / 1000).toFixed(1) + 's' : Math.round(n) + 'ms'
    }

    function fmtTime(ts) {
      if (!ts) return '—'
      try {
        return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
      } catch (err) {
        return '—'
      }
    }

    // ── 明暗主题：跟随宿主（html[data-theme] / prefers-color-scheme）────
    function detectTheme() {
      try {
        var doc = currentDoc()
        var root = doc && doc.documentElement
        var attr = ''
        if (root && root.getAttribute) {
          attr = String(root.getAttribute('data-theme') || root.getAttribute('data-color-scheme') || '').toLowerCase()
        }
        if (!attr && doc && doc.body && doc.body.classList) {
          var cls = doc.body.classList
          if (cls.contains('dark') || cls.contains('theme-dark')) attr = 'dark'
          else if (cls.contains('light') || cls.contains('theme-light')) attr = 'light'
        }
        if (attr.indexOf('dark') >= 0) return 'dark'
        if (attr.indexOf('light') >= 0) return 'light'
        var win = typeof window !== 'undefined' ? window : null
        if (win && typeof win.matchMedia === 'function') {
          var mq = win.matchMedia('(prefers-color-scheme: dark)')
          if (mq && mq.matches) return 'dark'
        }
      } catch (err) {
        /* 忽略：主题探测失败就按浅色渲染 */
      }
      return 'light'
    }

    function useTheme() {
      var pair = React.useState(detectTheme())
      var theme = pair[0]
      var setTheme = pair[1]
      React.useEffect(function () {
        var win = typeof window !== 'undefined' ? window : null
        if (!win || typeof win.matchMedia !== 'function') return undefined
        var mq = win.matchMedia('(prefers-color-scheme: dark)')
        if (!mq || typeof mq.addEventListener !== 'function') return undefined
        function onChange() {
          setTheme(detectTheme())
        }
        mq.addEventListener('change', onChange)
        return function () {
          mq.removeEventListener('change', onChange)
        }
      }, [])
      return theme
    }

    // ── 图标（只抄网页版用到的那十几个形状，内联 SVG，不引依赖）──────
    var ICONS = {
      refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
      servers: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
      layers: '<path d="M12 3l9 5-9 5-9-5 9-5Z"/><path d="M3 13l9 5 9-5"/>',
      columns: '<rect x="3" y="5" width="5.5" height="14" rx="1.5"/><rect x="10" y="5" width="4" height="14" rx="1.5"/><rect x="16.5" y="5" width="4.5" height="14" rx="1.5"/>',
      trend: '<path d="M4 16l5-5 3 3 6-7"/><path d="M18 7h3v3"/>',
      table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
      alert: '<path d="M12 4l9 16H3L12 4Z"/><path d="M12 10v4M12 17h.01"/>',
      chart: '<path d="M4 19V5M4 19h16"/><path d="M8 15l3-4 3 2 4-6"/>',
      wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1"/>',
      receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
      swap: '<path d="M7 20V4M7 4L4 7M17 4v16M17 20l3-3"/>',
      key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15 12v2"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
      external: '<path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
      play: '<path d="M8 5.5v13l11-6.5z"/>',
      gift: '<rect x="3" y="8" width="18" height="13" rx="1.5"/><path d="M3 12h18M12 8v13"/>',
      eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>',
      'eye-off': '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><path d="M4 4l16 16"/>',
      dot: '<circle cx="12" cy="12" r="3"/>',
      book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5V5.5"/><path d="M8 7h8"/>',
      bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
      edit: '<path d="M4 20h4L19 8.5a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5 4 20Z"/><path d="M13.5 6.5l4 4"/>',
      grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
      x: '<path d="M6 6l12 12M18 6L6 18"/>',
    }

    function Icon(iconName, props) {
      var p = props || {}
      var size = p.size || 15
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: p.className,
        'aria-hidden': 'true',
        dangerouslySetInnerHTML: { __html: ICONS[iconName] || '' },
      })
    }

    // ── 数据层 ───────────────────────────────────────────────────
    var TABS = [
      { id: 'overview', title: '概览', desc: '状态与排名' },
      { id: 'gateway', title: '接入', desc: '模型接入 · 请求观测', selfRoot: true },
      { id: 'monitor', title: '站点', desc: '余额与分组', selfRoot: true },
      { id: 'free', title: '免费', desc: '额度与积分', selfRoot: true },
      { id: 'pricing', title: '比价', desc: '同一模型对比', wide: true, selfRoot: true },
      { id: 'decision', title: '智能决策', desc: '选站与手动调整', wide: true, selfRoot: true },
      { id: 'probes', title: '探针', desc: '检测是否偷工', wide: true, selfRoot: true },
      { id: 'usage', title: '用量', desc: '消耗统计', selfRoot: true },
      { id: 'benchmark', title: '基准价', desc: '官方价参照', wide: true, selfRoot: true },
    ]

    // 上次停留的分区：刷新页面、关掉再打开设置页都回到原处。
    // 存进去的 id 必须仍在 TABS 白名单里——分区改名/删除后旧值直接作废，
    // 否则面板会推进一个不存在的分区，只剩空态。
    var TAB_STORE_KEY = 'dsh-manage-api:tab:v1'

    function storageGet(key) {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return ''
        return localStorage.getItem(key) || ''
      } catch (err) {
        return ''
      }
    }

    /** 隐私模式 / 配额写满时 localStorage 会抛：记忆失败不影响功能，静默跳过。 */
    function storageSet(key, value) {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return
        localStorage.setItem(key, value)
      } catch (err) {
        /* 忽略 */
      }
    }

    function isKnownTab(id) {
      for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) return true
      return false
    }

    function initialTabOf(props) {
      var saved = storageGet(TAB_STORE_KEY)
      if (saved && isKnownTab(saved)) return saved
      return (props && props.initialTab) || 'overview'
    }

    // 偏好开关（自动刷新、通知铃铛）存 localStorage。工作台和设置页是两棵独立的 React 树，
    // 在设置页关掉开关后工作台不会重挂，所以两边都监听同一个事件，谁写谁广播。
    var AUTO_STORE_KEY = 'dsh-manage-api:auto:v1'
    var NOTIFY_STORE_KEY = 'dsh-manage-api:notify:v1'
    var PREFS_EVENT = 'dsh-manage-api:prefs'

    function readPref(key, fallback) {
      var raw = storageGet(key)
      if (raw === '1') return true
      if (raw === '0') return false
      return fallback
    }

    function broadcastPrefs() {
      try {
        if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent(PREFS_EVENT))
        }
      } catch (err) {
        /* 广播失败就只影响另一棵树当场同步，功能不受影响 */
      }
    }

    function writePref(key, on) {
      storageSet(key, on ? '1' : '0')
      broadcastPrefs()
    }

    /**
     * 返回 [值, 写入函数]。写入函数同时改本树 state、落盘、广播给另一棵树；
     * 只落盘不改 state 的话，点了开关要等下一次重挂才看到变化。
     */
    function usePref(key, fallback) {
      var pair = React.useState(function () {
        return readPref(key, fallback)
      })
      React.useEffect(
        function () {
          if (typeof window === 'undefined') return undefined
          function sync() {
            pair[1](readPref(key, fallback))
          }
          window.addEventListener(PREFS_EVENT, sync)
          return function () {
            window.removeEventListener(PREFS_EVENT, sync)
          }
        },
        [key],
      )
      return [
        pair[0],
        function (next) {
          pair[1](next)
          writePref(key, next)
        },
      ]
    }

    function pickState(props) {
      var env = props && props.state
      if (!env) return {}
      return env.state || {}
    }

    /**
     * 数据层（前端评审 L2 / P0-2）：
     * - `epoch` 序号作废在途响应：快速切 tab / 轮询重叠时，旧响应不会覆盖新数据；
     * - 失败不抛异常、不清旧数据：保留上一次成功快照，页面顶部显示错误条 + 重试；
     * - `loading` 只在「首次还没有任何答复」时为 true，骨架屏据此判断，避免把加载中当空态。
     */
    function useApi(pollMs) {
      var healthPair = React.useState(null)
      var health = healthPair[0]
      var setHealth = healthPair[1]
      var dataPair = React.useState(null)
      var data = dataPair[0]
      var setData = dataPair[1]
      var busyPair = React.useState(false)
      var busy = busyPair[0]
      var setBusy = busyPair[1]
      var errorPair = React.useState(null)
      var error = errorPair[0]
      var setError = errorPair[1]
      var epochRef = React.useRef(0)
      var answeredRef = React.useRef(false)
      var lastGoodRef = React.useRef({ health: null, state: null })

      var reload = React.useCallback(function (opts) {
        var withState = !opts || opts.withState !== false
        var epoch = epochRef.current + 1
        epochRef.current = epoch
        setBusy(true)
        var jobs = [fetchJson('health', { timeoutMs: 15000 })]
        if (withState) jobs.push(fetchJson('state', { timeoutMs: 30000 }))
        return Promise.all(jobs)
          .then(function (results) {
            if (epoch !== epochRef.current) return
            var failure = null
            var healthRes = results[0]
            if (healthRes && healthRes.ok) {
              setHealth(healthRes.body)
              lastGoodRef.current.health = healthRes.body
            } else if (healthRes) {
              failure = healthRes.error || '读取 /health 失败'
              setHealth({ ok: false, error: failure })
            }
            if (withState) {
              var stateRes = results[1]
              if (stateRes && stateRes.ok) {
                setData(stateRes.body)
                // 显示币种/汇率随每次 state 刷新一次：图表、卡片的深层格式化调用点都靠它兜底
                setDisplaySettings(stateRes.body && stateRes.body.state ? stateRes.body.state.settings : null)
                lastGoodRef.current.state = stateRes.body
              } else if (stateRes) {
                failure = failure || stateRes.error || '读取 /state 失败'
                var keep = lastGoodRef.current.state
                setData({ ok: false, error: failure, state: keep && keep.state ? keep.state : null })
              }
            }
            answeredRef.current = true
            setError(failure)
          })
          .catch(function (err) {
            if (epoch !== epochRef.current) return
            setError('刷新失败：' + (err && err.message ? err.message : String(err)))
          })
          .then(function () {
            if (epoch === epochRef.current) setBusy(false)
          })
      }, [])

      React.useEffect(function () {
        var alive = true
        reload()
        var period = pollMs === undefined ? 15000 : pollMs
        if (!period) {
          return function () {
            alive = false
          }
        }
        // 面板被切到后台（换标签页、窗口最小化）时别继续每 15 秒拉一次 state：
        // 数据没人看，白耗 daemon 与渲染进程。回到可见立刻补一次，不让人等下一个周期。
        function visible() {
          var doc = currentDoc()
          return !doc || doc.visibilityState !== 'hidden'
        }
        var timer = setInterval(function () {
          if (!alive || !visible()) return
          reload()
        }, period)
        var onVisible = function () {
          if (alive && visible()) reload()
        }
        var doc = currentDoc()
        if (doc) doc.addEventListener('visibilitychange', onVisible)
        return function () {
          alive = false
          clearInterval(timer)
          if (doc) doc.removeEventListener('visibilitychange', onVisible)
          epochRef.current = epochRef.current + 1
        }
      }, [pollMs])

      var restart = React.useCallback(function (action) {
        setBusy(true)
        return writeOp('POST', '/api/manage-api/daemon/' + action, {})
          .catch(function (err) {
            return { ok: false, error: err && err.message ? err.message : String(err) }
          })
          .then(function (result) {
            setBusy(false)
            if (result && result.ok === false) {
              setError('重启 daemon 失败：' + (result.error || '未知错误'))
              return result
            }
            return reload().then(function () {
              return result
            })
          })
      }, [])

      var loading = !answeredRef.current && data === null
      return { health: health, state: data, busy: busy, error: error, loading: loading, reload: reload, restart: restart }
    }

    // ── 通用外观件（与网页版同名 class）────────────────────────────
    function SectionTitle(props) {
      return h(
        'h3',
        { className: 'section-title' },
        props.icon ? h('span', { className: 's-icon' }, Icon(props.icon, { size: 14 })) : null,
        props.children,
        props.extra || null,
      )
    }

    function Badge(props) {
      var cls = 'badge' + (props.tone ? ' ' + props.tone : '')
      return h('span', { className: cls, title: props.title }, props.children)
    }

    function StatCard(props) {
      return h(
        'div',
        { className: 'stat' + (props.tone ? ' ' + props.tone : '') },
        h('div', { className: 'k' }, props.k),
        h('div', { className: 'v' }, props.v, props.unit ? h('small', null, props.unit) : null),
      )
    }

    function Empty(props) {
      return h(
        'div',
        { className: 'empty' },
        h('h3', null, props.title),
        props.desc ? h('p', null, props.desc) : null,
        props.action || null,
      )
    }

    /** 首屏骨架：只在「还没有任何答复」时出现，避免把加载中渲染成空态（前端评审 D3/L2）。 */
    function Skeleton(props) {
      var cards = (props && props.cards) || 1
      var rows = (props && props.rows) || 3
      var block = function (key) {
        var lines = []
        for (var i = 0; i < rows; i += 1) {
          lines.push(
            h('div', {
              key: 'r' + i,
              className: 'sk-row ' + (i === 0 ? 'w60' : i === 1 ? 'w80' : 'w40'),
            }),
          )
        }
        return h('div', { key: 'c' + key, className: 'sk-card' }, lines)
      }
      var list = []
      for (var i = 0; i < cards; i += 1) list.push(block(i))
      return h(
        'div',
        { className: 'ma-skeleton', 'aria-busy': 'true', 'aria-live': 'polite' },
        h('div', { className: 'sk-stats' }, block('s0'), block('s1'), block('s2'), block('s3')),
        list,
      )
    }

    function Table(props) {
      return h(
        'div',
        { className: 'table-wrap' + (props.scroll ? ' ma-scroll' : '') },
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              (props.heads || []).map(function (head, i) {
                var cell = typeof head === 'string' ? { label: head } : head
                return h('th', { key: 'h' + i, className: cell.num ? 'num' : undefined }, cell.label)
              }),
            ),
          ),
          h(
            'tbody',
            null,
            (props.rows || []).map(function (row, ri) {
              return h(
                'tr',
                { key: 'r' + ri },
                (row.cells || []).map(function (cell, ci) {
                  var isWrap = cell && typeof cell === 'object' && !React.isValidElement(cell)
                  return h(
                    'td',
                    {
                      key: 'c' + ci,
                      className: isWrap ? (cell.num ? 'num' : cell.cls) : undefined,
                    },
                    isWrap ? cell.node : cell,
                  )
                }),
              )
            }),
          ),
        ),
      )
    }

    // 视图片段尚未就绪时的占位（正常情况下不会出现）
    function MissingView(props) {
      return h('div', { className: 'empty' }, h('h3', null, '这个页面还没装好'), h('p', null, '缺少视图片段：' + props.id))
    }

    function statusPill(health) {
      var mode = health && health.daemon ? health.daemon.mode : 'down'
      var map = {
        owned: ['ok', '托管中', 'green'],
        attached: ['info', '已连接', 'green'],
        starting: ['warn', '启动中', 'yellow'],
        down: ['', '未运行', 'red'],
        failed: ['danger', '启动失败', 'red'],
      }
      var item = map[mode] || ['', mode, 'gray']
      return h(Badge, { tone: item[0] }, h('span', { className: 'dot ' + item[2] }), item[1])
    }

    // 站点类型 → 中文短名。站点页与分组卡片共用；part 合并进同一作用域后可直接引用。
    var KIND_LABEL = { 'new-api': 'NewAPI', 'one-api': 'OneAPI', sub2api: 'Sub2API', vendor: '厂商直连', unknown: '' }

    // ── 会话成本 chip（挂在 assistant 消息下方）────────────────────
    // >>> parts:begin
    // ── part: 05-overview.js ──
// ── 概览（1:1 移植网页版 renderOverview：headline → stats → 需要关注 → 站点速览）──
// 说明：网页版还有「运行状态 / 今日用量」两块只在当前插件里出现过，为了和网页版一致已移除；
// 守护进程状态改由顶栏状态 pill 承载，用量详见「用量」页。

// ── 面板忽略名单的公共工具（其余 part 合并进同一作用域后可直接用）──────────────
// daemon ≥0.3.1 才有 settings.panelIgnoredModels（面板自己的忽略名单，不参与路由）；
// 老 daemon 没有这个字段，退回 settings.ignoredModels，保持「点忽略就能藏起来」的旧行为，
// 免得用户升级插件没升级 daemon 时遇到一个点了没反应的按钮。
function panelIgnoreList(settings) {
  var s = settings || {}
  if (Array.isArray(s.panelIgnoredModels)) return s.panelIgnoredModels
  return Array.isArray(s.ignoredModels) ? s.ignoredModels : []
}

/** 写面板忽略名单的补丁体：新 daemon 写 panelIgnoredModels，老 daemon 只能写 ignoredModels。 */
function panelIgnorePayload(settings, list) {
  var s = settings || {}
  if (Array.isArray(s.panelIgnoredModels)) return { panelIgnoredModels: list }
  return { ignoredModels: list }
}

function overviewIssueScore(score, entry) {
  entry.count += 1
  if (score.status === 'unstable') entry.severe = true
  if (score.stale) entry.reasons['评分过期'] = 1
  if (typeof score.availability === 'number' && score.availability < 0.8) entry.reasons['可用率低'] = 1
  if (typeof score.fingerprintRate === 'number' && score.fingerprintRate < 1) entry.reasons['指纹不符'] = 1
  if (typeof score.truncationRate === 'number' && score.truncationRate < 1) entry.reasons['输出截断'] = 1
  if (typeof score.billingRate === 'number' && score.billingRate < 1) entry.reasons['用量虚报'] = 1
  return entry
}

function OverviewHeadline(props) {
  var line = props.headline
  if (!line) return null
  return h(
    'div',
    { className: 'headline' },
    h(
      'div',
      { className: 'line' },
      '同样用 ',
      line.modelKey,
      '，现在选「',
      h('strong', null, line.providerName),
      '」最划算：',
      h('strong', null, dispMoney(line.price) + '/百万 token'),
      '，比最贵的站省 ',
      h('strong', null, line.spreadPct),
      '%',
    ),
  )
}

/** 总金额：所有站点余额折成人民币求和（外币站按当前汇率），与站点页余额图同口径。 */
function overviewBalanceCny(providers, fx) {
  var total = 0
  var counted = 0
  for (var i = 0; i < providers.length; i++) {
    var p = providers[i] || {}
    if (typeof monitorNum !== 'function') break
    var q = monitorNum(p.quotaRemaining)
    if (q === null) continue
    var isUsd = String(p.currency || 'CNY').toUpperCase() === 'USD'
    total += isUsd ? q * fx : q
    counted += 1
  }
  return counted > 0 ? Math.round(total * 100) / 100 : null
}

/** 今天的用量行（与网页版 todayUsage 同口径）：优先 state.usageToday，老 daemon 用 byDay。 */
function overviewTodayUsage(state) {
  if (state && state.usageToday) return state.usageToday
  var byDay = state && state.usage && state.usage.byDay
  if (!byDay) return null
  var d = new Date()
  var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  return byDay[key] || null
}

/** 某个区间的用量汇总（与网页版 tokenUsageOf 同口径）：usageRanges 优先，老 daemon 用 byDay 现加。 */
function overviewUsageOf(state, range) {
  var key = ['today', 'd7', 'd30'].indexOf(range) >= 0 ? range : 'today'
  var precomputed = state && state.usageRanges ? state.usageRanges[key] : null
  if (precomputed) return precomputed
  if (key === 'today') return overviewTodayUsage(state)
  var byDay = state && state.usage && state.usage.byDay
  if (!byDay) return null
  var days = Object.keys(byDay).sort().slice(-(key === 'd7' ? 7 : 30))
  var row = { requests: 0, input: 0, output: 0, cached: 0, cacheCreation: 0 }
  days.forEach(function (day) {
    var value = byDay[day]
    if (!value) return
    row.requests += value.requests || 0
    row.input += value.input || 0
    row.output += value.output || 0
    row.cached += value.cached || 0
    row.cacheCreation += value.cacheCreation || 0
  })
  return row
}

/** Token 用量卡（对齐网页版 overviewCardItems 的第 4 张）：区间切换放在卡片里。 */
function OverviewTokenCard(props) {
  var rangePair = React.useState('today')
  var range = rangePair[0]
  var setRange = rangePair[1]
  var row = overviewUsageOf(props.state, range)
  var tokens = row ? (row.input || 0) + (row.output || 0) + (row.cached || 0) : 0
  var value = row && row.requests ? fmtTokenCount(tokens) : '—'
  var sub = row && row.requests
    ? '输入 ' + fmtTokenCount(row.input || 0) + ' / 输出 ' + fmtTokenCount(row.output || 0) + ' / 缓存 ' +
      fmtTokenCount((row.cached || 0) + (row.cacheCreation || 0))
    : range === 'today'
      ? '今天还没有请求'
      : range === 'd7' ? '近7天还没有请求' : '近30天还没有请求'
  var seg = h('span', { className: 'spend-range' }, [
    ['today', '今天'],
    ['d7', '近7天'],
    ['d30', '近30天'],
  ].map(function (pair) {
    return h('button', {
      key: 'token-' + pair[0], type: 'button', className: pair[0] === range ? 'is-on' : '',
      onClick: function () { setRange(pair[0]) },
    }, pair[1])
  }))
  return monitorKpiCard('ov-token', {
    k: 'Token 用量',
    v: [h('span', { key: 'amount' }, value), h('span', { key: 'range-row', className: 'spend-range-row' }, seg)],
    sub: sub,
    wrap: true,
    ic: 'box',
    tint: 'tint-accent',
    hint: '输入 / 输出 / 缓存都是净值，三者相加才是总 token；缓存写入也计入缓存。数据来自网关流量与插件直连用量。',
  })
}

/** 平均响应卡（对齐网页版第 5 张）：只报今天的均值。 */
function OverviewLatencyCard(props) {
  var today = overviewTodayUsage(props.state)
  var value = today ? fmtMs(today.avgLatencyMs) : '—'
  var sub = today && today.requests ? '今天 ' + today.requests + ' 次请求的均值' : '今天还没有请求'
  return monitorKpiCard('ov-latency', {
    k: '平均响应',
    v: value,
    sub: sub,
    ic: 'clock',
    tint: 'tint-muted',
    hint: '今天所有请求的平均总耗时（含首字与输出）。',
  })
}

/**
 * 真实花费卡（自站点页移入概览）：只认站点账单口径（siteSpend），
 * 时间段按钮只改本地状态、不重新拉数据。数据由 OverviewView 统一拉取后传入。
 */
function OverviewSpendCard(props) {
  var settings = props.settings || {}
  var data = props.data || null
  var rangePair = React.useState('today')
  var range = rangePair[0]
  var setRange = rangePair[1]
  // 「全部续期」：登录态失效的站依次续一次，再重拉一遍数据（state + monitor）。
  var renewPair = React.useState(false)
  var renewing = renewPair[0]
  var setRenewing = renewPair[1]
  var notePair = React.useState('')
  var renewNote = notePair[0]
  var setRenewNote = notePair[1]
  var providers = props.providers || []
  function renewAll() {
    if (renewing) return
    setRenewing(true)
    setRenewNote('')
    monitorRenewAllExpired(providers).then(function (res) {
      setRenewing(false)
      if (!res || res.ok + res.fail === 0) {
        setRenewNote('没有需要续期的站点')
        return
      }
      setRenewNote(res.fail > 0
        ? '续期 ' + res.ok + ' 个，' + res.fail + ' 个失败：' + res.error
        : '已续期 ' + res.ok + ' 个站点')
      if (res.ok > 0 && typeof props.onReload === 'function') props.onReload()
    })
  }
  if (data === null) {
    return monitorKpiCard('ov-spend', {
      k: [h('span', { key: 'k-em', className: 'k-em' }, '真实花费'), ' · 今天'],
      v: h('b', { key: 'amount', className: 'spend-actual spend-muted' }, '读取中…'),
      sub: '正在读站点账单',
      ic: 'receipt',
      tint: 'tint-warn',
      hint: '站点账单接口读到的真实扣费 | 按「默认充值汇率」换算成人民币 | 读不到账单时先去站点页重新账号登录',
    })
  }
  return monitorKpiCard('ov-spend', monitorSpendKpi(data, settings, range, setRange, {
    providers: providers,
    renewing: renewing,
    renewNote: renewNote,
    onRenewAll: renewAll,
  }))
}

function OverviewStats(props) {
  var s = props.summary || {}
  var providers = Array.isArray(props.providers) ? props.providers : []
  var settings = props.settings || {}
  var fx = typeof monitorFx === 'function' ? monitorFx(settings) : 7.2

  // 总金额的口径与网页端一致：用 /api/monitor 的 balanceSeries 末点 total（后端按
  // 近 7 天采集记录算好的），而不是前端把所有 provider.quotaRemaining 相加。
  //
  // 为什么不能用前端求和：有些站很久没采到余额（令牌失效等），quotaRemaining 是
  // 十几天前的旧值；把它加进"总金额"等于把未知当已知。本地实测过：前端求和 ¥175.34，
  // 后端口径 ¥172.24，差的 ¥3.10 全来自 5 个停在 10-22 的站。
  var monitor = props.spendData || {}
  var series = Array.isArray(monitor.balanceSeries) ? monitor.balanceSeries : []
  var lastPoint = null
  for (var si = series.length - 1; si >= 0; si -= 1) {
    if (series[si] && typeof series[si].total === 'number') {
      lastPoint = series[si]
      break
    }
  }
  // 卡片副行口径（对齐网页端 overviewCardItems）：
  // 「站点 17 / 在售 11」「16 条里 4 条没定价」「2 个模型 / 共 3 个」——
  // 只报一个总数，卡片的数字和下面的站点速览、比价表对不上时就像数据丢了。
  // 这些都是 daemon 0.4 在 summary 里算好的口径（providerTotal 才是全部站点数，
  // providerCount 只数「有在售付费供给」的站）；老 daemon 没有这些字段时退回原样。
  var sitesValue = s.providerTotal === undefined ? providers.length : s.providerTotal
  var sitesSub = s.providerCount === undefined ? '' : '在售 ' + s.providerCount

  var totalCny = lastPoint ? lastPoint.total : overviewBalanceCny(providers, fx)
  var withBalance = (monitor.kpi && Number(monitor.kpi.withBalance)) || (lastPoint ? Object.keys(lastPoint.perProvider || {}).length : 0)
  var providerCount = (monitor.kpi && Number(monitor.kpi.providerCount)) || providers.length
  var coverage = withBalance > 0 && providerCount > 0 ? withBalance + '/' + providerCount + ' 个站，' : ''

  // 主数字按显示币种，副标题给另一个币种的等值（对齐母仓 app.js:3278-3284）：
  // 以前主数字写死 ¥、副标题写死 $，切到美元后主副两行就自相矛盾。
  var usdShown = showUsd(settings)
  var balanceMain = totalCny === null ? '—' : dispMoney(totalCny, settings)
  // 副标题必须带「余额截至哪天」：这些余额是逐站采集的快照，站点 Key 一过期就停在旧值，
  // 只写覆盖数（9/16 个站）挡不住「这钱现在到底还在不在」的疑问。
  // 不加括号串：卡片高度固定，两行放不下「（9/16 个站，按汇率折算 · 余额截至 …）」
  var balanceAt = typeof monitorBalanceFetchedAt === 'function' ? monitorBalanceFetchedAt(monitor) : ''
  var balanceAtText = typeof monitorShortAt === 'function' ? monitorShortAt(balanceAt) : ''
  var coverageText = coverage.replace(/，$/, '').replace(' 个站', ' 站')
  // 副标只有一行的高度（真机上 .stat .sub 的 nowrap 压过 .sub--wrap），所以字要省着写：
  // 「余额截至 11-02 10:59」缩成「快照 11-02」——完整口径在 hint 里。
  var subParts = [coverageText, balanceAtText ? '快照 ' + String(balanceAtText).slice(0, 5) : ''].filter(function (part) {
    return !!part
  })
  var balanceSub = totalCny === null
    ? '还没有余额数据'
    : (usdShown ? '≈ ¥' + fmtAmount(totalCny) : '≈ $' + fmtAmount(totalCny / fx)) + ' · ' + subParts.join(' · ')
  // 顺序固定（用户 2026-11-02 指定）：站点 → 总金额 → 真实花费 → 模型供给 → 可横向比较
  return h(
    'div',
    { className: 'stats' },
    monitorKpiCard('ov-sites', {
      k: '站点',
      // 主数字用全部站点数（providerTotal），副行标「在售 N」——summary.providerCount
      // 是「有付费供给的站」（比价汇总口径），两个数并排放才解释得通。
      v: sitesValue,
      sub: sitesSub,
      ic: 'servers',
      tint: 'tint-muted',
      hint: '站点总数（含只有免费模型的站）',
    }),
    monitorKpiCard('ov-balance', {
      k: '总金额',
      v: balanceMain,
      sub: balanceSub,
      // 副标题现在带「9/16 个站 · 余额截至 11-02 06:02」，单行会被截断成「余额…」
      wrap: true,
      ic: 'wallet',
      tint: 'tint-accent',
      hint: '近 7 天采集到余额的站点合计（外币站按当前汇率折算）；没有采集记录的站不计入，副标题标了覆盖数和余额快照时间——采集失败时这个数字会停在旧值',
    }),
    h(OverviewSpendCard, { settings: settings, data: props.spendData, providers: providers, onReload: props.onReload }),
    h(OverviewTokenCard, { state: props.state }),
    h(OverviewLatencyCard, { state: props.state }),
  )
}

function OverviewIssues(props) {
  var issues = props.issues || []
  var openPair = React.useState(false)
  var open = openPair[0]
  var setOpen = openPair[1]
  var PREVIEW = 4
  var hidden = open ? 0 : Math.max(0, issues.length - PREVIEW)
  var list = open ? issues : issues.slice(0, PREVIEW)

  var head =
    issues.length === 0
      ? h('h3', { className: 'section-title' }, h('span', { className: 's-icon' }, Icon('alert', { size: 14 })), '需要关注')
      : h(
          'h3',
          { className: 'section-title' },
          h('span', { className: 's-icon' }, Icon('alert', { size: 14 })),
          '需要关注（' + issues.length + ' 项）',
        )

  var rows =
    issues.length === 0
      ? [
          h(
            'div',
            { key: 'calm', className: 'notice calm' },
            h('span', { className: 'name' }, '一切正常'),
            h('span', { className: 'grow' }),
            h('span', { className: 'desc' }, '所有探测过的供给都在正常范围'),
          ),
        ]
      : list.map(function (issue, i) {
          return h(
            'div',
            { key: 'iss' + i, className: 'notice' + (issue.severe ? ' danger' : '') },
            h('span', { className: 'name' }, issue.name),
            h('span', { className: 'desc' }, issue.count + ' ' + (issue.unit || '个模型')),
            h('span', { className: 'grow' }),
            h('span', { className: 'desc' }, issue.reasonText),
          )
        })

  if (hidden > 0 || (open && issues.length > PREVIEW)) {
    rows.push(
      h(
        'button',
        {
          key: 'more',
          type: 'button',
          className: 'notice-more',
          onClick: function () {
            setOpen(!open)
          },
        },
        hidden > 0 ? '还有 ' + hidden + ' 个站点，展开全部' : '收起',
      ),
    )
  }

  return h('div', null, head, h('div', { className: 'notice-list' }, rows))
}

// ── 概览榜单（2026-11-30，与网页版 overviewBoardsHtml 同口径，数据来自 state.leaderboards）──
var OVERVIEW_BOARD_PREVIEW = 5
var OVERVIEW_BOARD_REASONS = {
  probes: '探测样本不足',
  quality: '质量不够高',
  availability: '可用性不够高',
  share: '调用占比已很高',
  noQuota: '没有余额数据',
  unpriced: '用量模型没有可计价供给',
  noSpend: '本窗口没有消耗',
}

function OverviewBoards(props) {
  var data = props && props.data
  // 老 daemon 只给 boards（没有 window 概念）：当单一窗口渲染，重启后自动升级
  var windows = data && Array.isArray(data.windows) && data.windows.length > 0
    ? data.windows
    : data && Array.isArray(data.boards) && data.boards.length > 0
      ? [{ id: 'days30', label: '近 30 天', boards: data.boards }]
      : []
  var baseBoard = 'calls'
  var pickPair = React.useState(baseBoard)
  var current = pickPair[0]
  var setCurrent = pickPair[1]
  var winPair = React.useState((data && data.defaultWindow) || 'month')
  var currentWindow = winPair[0]
  var setWindow = winPair[1]
  var openPair = React.useState(false)
  var open = openPair[0]
  var setOpen = openPair[1]
  if (windows.length === 0) return null

  var win = windows[0]
  for (var w = 0; w < windows.length; w += 1) {
    if (windows[w].id === currentWindow) { win = windows[w]; break }
  }
  var boards = Array.isArray(win.boards) ? win.boards : []
  if (boards.length === 0) return null

  var board = boards[0]
  for (var i = 0; i < boards.length; i += 1) {
    if (boards[i].id === current) { board = boards[i]; break }
  }
  var rows = board.rows || []
  var settings = (props && props.settings) || {}

  function barWidth(row) {
    if (board.kind === 'count') {
      var max = 0
      rows.forEach(function (r) { if ((Number(r.requests) || 0) > max) max = Number(r.requests) || 0 })
      return max > 0 ? Math.max(3, (row.requests / max) * 100) : 3
    }
    if (board.kind === 'price') return Math.max(3, 100 - Math.min(100, Number(row.premiumPct) || 0))
    if (board.kind === 'days') {
      var maxDays = 1
      rows.forEach(function (r) { if ((Number(r.daysLeft) || 0) > maxDays) maxDays = Number(r.daysLeft) || 0 })
      return Math.max(3, ((Number(row.daysLeft) || 0) / maxDays) * 100)
    }
    return Math.max(3, Math.min(100, Number(row.score) || 0))
  }

  function subText(row) {
    var parts = []
    if (board.kind === 'count') {
      if (row.share !== null && row.share !== undefined) parts.push('占 ' + Math.round(row.share * 100) + '%')
      if (row.errorRate) parts.push('错误 ' + Math.round(row.errorRate * 100) + '%')
      if (row.avgTtftMs) parts.push('首字 ' + Math.round(row.avgTtftMs) + 'ms')
    } else if (board.kind === 'price') {
      if (row.priceCny !== null && row.priceCny !== undefined) parts.push('实付 ' + dispMoney(row.priceCny, settings))
      var premium = Number(row.premiumPct) || 0
      parts.push(premium <= 0.05 ? '同模型最省' : '比最省贵 ' + premium.toFixed(1) + '%')
      if (row.modelKey) parts.push(row.modelKey)
    } else if (board.id === 'stability') {
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      if (row.successRate !== null && row.successRate !== undefined) parts.push('成功率 ' + Math.round(row.successRate * 100) + '%')
      parts.push((row.requests || 0) + ' 次')
    } else if (board.id === 'runway') {
      parts.push('余额 ' + dispMoney(row.quotaCny, settings))
      parts.push('日均 ¥' + (Number(row.spendPerDay) || 0).toFixed(3))
      parts.push('已用 ' + dispMoney(row.spendCny, settings))
    } else if (board.id === 'quality') {
      if (row.probeQuality !== null && row.probeQuality !== undefined) parts.push('探针 ' + row.probeQuality)
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      if (row.errorRate) parts.push('错误 ' + Math.round(row.errorRate * 100) + '%')
    } else {
      if (row.quality !== null && row.quality !== undefined) parts.push('质量 ' + row.quality)
      if (row.availability !== null && row.availability !== undefined) parts.push('可用 ' + Math.round(row.availability * 100) + '%')
      parts.push('占 ' + Math.round((row.share || 0) * 100) + '% 调用')
    }
    return parts.join(' · ')
  }

  function mainText(row) {
    if (board.kind === 'count') return fmtCompact(row.requests) + ' 次'
    if (board.kind === 'price') {
      var eff = row.effectiveCny === null || row.effectiveCny === undefined ? row.priceCny : row.effectiveCny
      if (eff === null || eff === undefined) return '—/M'
      // 小于 1 元时多留两位，避免 ¥0.0246 和 ¥0.0249 显示成同一个数
      return (Number(eff) < 1 ? priceSym(settings) + Number(eff).toFixed(4) : dispMoney(eff, settings)) + '/M'
    }
    if (board.kind === 'days') {
      var d = Number(row.daysLeft)
      if (!isFinite(d)) return '—'
      return d >= 365 ? (d / 365).toFixed(1) + ' 年' : Math.round(d) + ' 天'
    }
    return (row.score === null || row.score === undefined ? '—' : row.score) + ' 分'
  }

  var chips = boards.map(function (item) {
    return h(
      'button',
      {
        key: item.id,
        type: 'button',
        className: 'monitor-notice-tab',
        'aria-pressed': item.id === board.id ? 'true' : 'false',
        onClick: function () { setCurrent(item.id); setOpen(false) },
      },
      item.title,
      h('span', { className: 'seg-count' }, (item.rows || []).length),
    )
  })

  var shown = open ? rows : rows.slice(0, OVERVIEW_BOARD_PREVIEW)
  var list = shown.map(function (row) {
    var rankClass = 'board-rank' + (row.rank === 1 ? ' r1' : row.rank === 2 ? ' r2' : row.rank === 3 ? ' r3' : '')
    return h(
      'div',
      { className: 'board-row', key: row.providerId + '-' + row.rank },
      h('div', { className: rankClass }, row.rank),
      h('div', { className: 'board-name', title: row.providerName }, row.providerName),
      h('div', { className: 'board-bar' }, h('i', { style: { width: barWidth(row) + '%' } })),
      h(
        'div',
        { className: 'board-val' },
        h('div', { className: 'board-main' }, mainText(row)),
        h('div', { className: 'board-sub', title: subText(row) }, subText(row)),
      ),
    )
  })

  var foot = null
  var excluded = board.excluded || []
  if (excluded.length > 0) {
    var names = excluded.map(function (entry) {
      if (typeof entry === 'string') return entry
      var reasons = (entry.reasons || []).map(function (code) { return OVERVIEW_BOARD_REASONS[code] || code })
      return entry.providerName + (reasons.length ? '（' + reasons.join('、') + '）' : '')
    })
    foot = h('div', { className: 'board-foot' }, '未上榜：' + names.join('、'))
  }

  return h(
    'div',
    null,
    h(
      'h3',
      { className: 'section-title' },
      h('span', { className: 's-icon' }, Icon('chart', { size: 14 })),
      '站点排行榜',
    ),
    h(
      'div',
      { className: 'card' },
      h(
        'div',
        { className: 'board-head' },
        windows.length > 1
        ? h(
            'div',
            { className: 'seg' },
            windows.map(function (w) {
              return h(
                'button',
                {
                  key: w.id,
                  type: 'button',
                  className: w.id === win.id ? 'active' : '',
                  onClick: function () { setWindow(w.id); setOpen(false) },
                },
                w.label,
              )
            }),
          )
        : h('span', { className: 'hint' }, '近 ' + (win.days || 30) + ' 天'),
    ),
    h('div', { className: 'seg', style: { margin: '8px 0 9px', flexWrap: 'wrap' } }, chips),
    h('div', { className: 'board-note' }, board.note || ''),
    h('div', { className: 'board-rows' }, list),
    rows.length === 0 ? h('div', { className: 'hint', style: { padding: '8px 0' } }, '暂时没有满足条件的站点') : null,
    rows.length > OVERVIEW_BOARD_PREVIEW
      ? h(
          'button',
          { type: 'button', className: 'board-more', onClick: function () { setOpen(!open) } },
          open ? '收起' : '展开全部 ' + rows.length + ' 个',
        )
      : null,
    foot,
    ),
  )
}

function OverviewView(props) {
  var state = pickState(props)
  var providers = state.providers || []
  var offers = state.offers || []
  var scores = state.scores || {}
  var creds = state.credentials || []
  var ranking = state.siteRanking || []
  var routing = state.routing || []

  // 余额概览 / 真实花费的数据源：概览页自己拉一次 GET /api/monitor（与站点页同接口）。
  // 「刷新」后 state.settings 是新对象 → effect 依赖变化 → 自动重拉；
  // 顶栏「全站刷新」再叠一个 refreshSeq：settings 没变的站点（只改了别处）也能强制重拉。
  var daysPair = React.useState(7)
  var chartDays = daysPair[0]
  var setChartDays = daysPair[1]
  var chartSitePair = React.useState('ALL')
  var chartSite = chartSitePair[0]
  var setChartSite = chartSitePair[1]
  var monitorPair = React.useState(null)
  var monitorData = monitorPair[0]
  var setMonitorData = monitorPair[1]
  React.useEffect(
    function () {
      var alive = true
      fetchJson('monitor?days=' + chartDays).then(function (res) {
        if (!alive) return
        var body = res && res.body
        if (res && res.ok && body && body.data) setMonitorData(body.data)
        else setMonitorData({})
      })
      return function () { alive = false }
    },
    [chartDays, state.settings, props.refreshSeq],
  )

  // 探针判定有问题的供给——按站点聚合，避免同一个站刷屏
  var issueMap = {}
  Object.keys(scores).forEach(function (offerId) {
    var score = scores[offerId] || {}
    if (['degraded', 'unstable', 'stale'].indexOf(score.status) < 0) return
    var offer = null
    for (var i = 0; i < offers.length; i += 1) {
      if (offers[i].id === offerId) {
        offer = offers[i]
        break
      }
    }
    if (!offer) return
    var provider = null
    for (var j = 0; j < providers.length; j += 1) {
      if (providers[j].id === offer.providerId) {
        provider = providers[j]
        break
      }
    }
    if (!provider) return
    var entry = issueMap[provider.id] || { name: provider.name, count: 0, reasons: {}, severe: false }
    overviewIssueScore(score, entry)
    issueMap[provider.id] = entry
  })
  var issues = []
  Object.keys(issueMap).forEach(function (id) {
    var entry = issueMap[id]
    entry.reasonText = Object.keys(entry.reasons).join(' · ')
    issues.push(entry)
  })

  // 采集失败（Key 过期 / 超时 / 403）也必须进「需要关注」：
  // 余额和真实花费都靠这一轮采集，它一坏，概览上的钱数就停在旧值，用户只会觉得「数字不对」。
  var failedRuns = typeof monitorFailedRuns === 'function' ? monitorFailedRuns(monitorData) : []
  if (failedRuns.length > 0) {
    var reasonBuckets = {}
    failedRuns.forEach(function (run) {
      var reason = String(run.error || '采集失败').split('：')[0].slice(0, 28)
      reasonBuckets[reason] = (reasonBuckets[reason] || 0) + 1
    })
    issues.unshift({
      name: '余额/账单采集失败',
      count: failedRuns.length,
      unit: '个站',
      reasonText: Object.keys(reasonBuckets).map(function (reason) {
        return reason + ' ×' + reasonBuckets[reason]
      }).join(' · '),
      severe: true,
    })
  }

  // 加载中 ≠ 没有站点：首答之前只给骨架，避免「从添加一个中转站开始」误导用户。
  var loading = (props && props.loading) || (props && props.api && props.api.loading)
  if (loading && providers.length === 0) {
    return h('div', null, h(Skeleton, { cards: 2, rows: 4 }))
  }

  if (providers.length === 0) {
    return h(
      'div',
      null,
      h(Empty, {
        title: '从添加一个中转站开始',
        desc: '填上地址和一个 Key，同步模型列表，就能看到跨站比价。',
        action: h(
          'button',
          {
            type: 'button',
            className: 'primary',
            onClick: function () {
              if (props.onGoTab) props.onGoTab('monitor')
            },
          },
          Icon('plus', { size: 14 }),
          '新增站点',
        ),
      }),
    )
  }

  var rankingMap = {}
  ranking.forEach(function (row) {
    rankingMap[row.providerId] = row
  })

  var ordered = providers.slice().sort(function (a, b) {
    var ra = rankingMap[a.id] ? rankingMap[a.id].score : -1
    var rb = rankingMap[b.id] ? rankingMap[b.id].score : -1
    return (rb === null || rb === undefined ? -1 : rb) - (ra === null || ra === undefined ? -1 : ra)
  })

  var siteRows = ordered.map(function (provider) {
    var mine = offers.filter(function (offer) {
      return offer.providerId === provider.id
    })
    var healthy = mine.filter(function (offer) {
      return scores[offer.id] && scores[offer.id].routable
    }).length
    var hasQuota = typeof provider.quotaRemaining === 'number'
    var rank = rankingMap[provider.id]
    var issue = issueMap[provider.id]
    var dotClass = issue ? (issue.severe ? 'red' : 'yellow') : rank ? 'green' : 'gray'

    var scoreCell = rank
      ? h(
          'div',
          null,
          h(
            'div',
            { className: 'score-wrap' },
            h('b', null, rank.score),
            h(
              'div',
              { className: 'score-bar' },
              h('i', {
                className: rank.score >= 80 ? 'good' : rank.score >= 60 ? 'mid' : 'bad',
                style: { width: Math.min(rank.score, 100) + '%' },
              }),
            ),
          ),
          h(
            'div',
            { className: 'sub' },
            '可用 ' +
              Math.round((rank.uptime || 0) * 100) +
              '%' +
              (rank.avgQuality === null || rank.avgQuality === undefined ? '' : ' · 质量 ' + Number(rank.avgQuality).toFixed(2)) +
              (rank.avgTtft ? ' · ' + rank.avgTtft + 'ms' : '') +
              (rank.probes ? ' · ' + rank.probes + ' 次' : ''),
          ),
        )
      : h('span', { style: { color: 'var(--faint)' } }, '未探测')

    return {
      cells: [
        h('span', null, h('span', { className: 'dot ' + dotClass }), provider.name),
        { num: true, node: scoreCell },
        { num: true, node: mine.length },
        { num: true, node: healthy ? h(Badge, { tone: 'ok' }, healthy) : h(Badge, null, 0) },
        {
          num: true,
          // 余额是「站点原生币种」：先折人民币、再按显示币种出（与网页版 dispAmount 同口径）。
          // 以前是 sym + fmtMoney()，符号按站点币种拼、数字不折算，于是出现 $¥6.93 这种
          // 「既多一个符号、又和站点页的 ¥46.20 对不上」的单元格。
          node: hasQuota
            ? h('span', null, dispMoneyOf(provider.quotaRemaining, provider.currency))
            : h('span', { style: { color: 'var(--faint)' } }, '未录入'),
        },
        {
          num: true,
          node: creds.filter(function (cred) {
            return cred.providerId === provider.id
          }).length,
        },
      ],
    }
  })

  var summary = state.summary || {}

  return h(
    'div',
    null,
    h(OverviewStats, {
      summary: summary,
      providerCount: providers.length,
      offerCount: offers.length,
      providers: providers,
      settings: state.settings || {},
      spendData: monitorData,
      state: state,
      onReload: props.onReload,
    }),
    h('div', { className: 'monitor-cols monitor-cols--overview' },
      h(MonitorChartCard, {
        data: monitorData || {},
        days: chartDays,
        onDays: function (next) { setChartDays(next) },
        selected: chartSite,
        onSelect: function (next) { setChartSite(next) },
        settings: state.settings || {},
      }),
      h(MonitorFlowCard, { routing: routing })),
    h(OverviewBoards, { data: state.leaderboards, settings: state.settings || {} }),
    h(OverviewIssues, { issues: issues }),
    h(
      'h3',
      { className: 'section-title' },
      h('span', { className: 's-icon' }, Icon('table', { size: 14 })),
      '站点速览',
      h(
        'a',
        {
          className: 'link',
          onClick: function () {
            if (props.onGoTab) props.onGoTab('monitor')
          },
        },
        '全部站点 →',
      ),
    ),
    h(Table, {
      heads: ['站点', { label: '长期评分', num: true }, { label: '模型', num: true }, { label: '健康供给', num: true }, { label: '余额', num: true }, { label: 'Key', num: true }],
      rows: siteRows,
    }),
  )
}

// 兼容旧名字（scripts/check.mjs 里仍按 OverviewTab 冒烟）

function OverviewTab(props) {
  return OverviewView(props)
}

    // ── part: 10-monitor.js ──
// ── 站点（移植网页版 renderMonitor：KPI → 余额概览 → 实时流量 → 站点卡网格 →
//    最近倍率变动 / 上游公告 → 同步记录 → 告警动态）──
// 数据源是宿主新通道 GET /api/manage-api/monitor?days=N（转 daemon 的 /api/monitor 产物：余额曲线 /
// 站点账单花费 / 告警 / 公告 / 同步记录）。站点卡网格仍读 /api/state 快照（那是每张卡自己的用量口径，
// 网页版也是分开的）。class 名与文案尽量和网页版 1:1。

var MONITOR_PAGE_SIZE = 9
var MONITOR_CHART_WINDOWS = [7, 14, 30]
var MONITOR_FX_FALLBACK = 7.2

// 网页版 SPEND_RANGES：真实花费卡的三个时间段（今天 / 本周 / 本月）
var MONITOR_SPEND_RANGES = [
  { key: 'today', label: '今天' },
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
]

// 网页版 SERIES_COLORS：站点胶囊与堆叠柱的兜底色（和 theme.js 里的 .series-N 一一对应）。
// 实际取色走 monitorSeriesVarsOf：按 providerId 散列，站点增删/余额排序变化都不会换色。
var MONITOR_SERIES_COLORS = [
  'hsl(226 55% 52%)', 'hsl(18 60% 52%)', 'hsl(166 45% 38%)', 'hsl(268 42% 56%)',
  'hsl(340 48% 55%)', 'hsl(43 65% 45%)', 'hsl(200 50% 45%)', 'hsl(100 30% 42%)',
]

/** 站点配色：FNV-1a 散列只决定「从哪个槽开始找」，同一张图的站点共用一张色相表。
 *  直接拿哈希当色相会把不同站凑成 120°/122°/123° 这种肉眼分不清的组合；
 *  分槽之后最多 18 个站两两至少差 20°。 */
var MONITOR_SERIES_SLOTS = 18

function monitorSeriesSlot(providerId) {
  var text = String(providerId === null || providerId === undefined ? '' : providerId)
  var hash = 2166136261
  for (var i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % MONITOR_SERIES_SLOTS
}

/** 给一组 providerId 分槽：按 id 排序依次落座，槽被占了就往后顺延，对同一组站点结果稳定 */
function monitorSeriesHueMap(providerIds) {
  var ids = []
  ;(providerIds || []).forEach(function (id) {
    if (id !== null && id !== undefined && id !== '' && ids.indexOf(id) < 0) ids.push(id)
  })
  ids.sort()
  var used = {}
  var map = {}
  ids.forEach(function (id) {
    var slot = monitorSeriesSlot(id)
    var guard = 0
    while (used[slot] && guard < MONITOR_SERIES_SLOTS) {
      slot = (slot + 1) % MONITOR_SERIES_SLOTS
      guard += 1
    }
    used[slot] = true
    map[id] = Math.round((slot * 360) / MONITOR_SERIES_SLOTS)
  })
  return map
}

function monitorSeriesColor(providerId, dark, hueMap) {
  var hue = hueMap && hueMap[providerId] !== undefined
    ? hueMap[providerId]
    : Math.round((monitorSeriesSlot(providerId) * 360) / MONITOR_SERIES_SLOTS)
  return dark ? 'hsl(' + hue + ' 62% 66%)' : 'hsl(' + hue + ' 52% 45%)'
}

/** 明暗两套色挂在元素上，切主题只换 CSS 变量，不重渲染。 */
function monitorSeriesVarsOf(providerId, hueMap) {
  return '--series:' + monitorSeriesColor(providerId, false, hueMap) +
    ';--series-dark:' + monitorSeriesColor(providerId, true, hueMap)
}

// ── 数值 / 时间 ───────────────────────────────────────────────

/** null / '' / 非数字一律当「没有数据」，不能变成 0。 */
function monitorNum(value) {
  if (value === null || value === undefined || value === '') return null
  var n = typeof value === 'number' ? value : Number(value)
  return isFinite(n) ? n : null
}

function monitorTs(ts) {
  if (typeof ts === 'number') return isFinite(ts) ? ts : 0
  var t = Date.parse(String(ts || ''))
  return isFinite(t) ? t : 0
}

function monitorAgo(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var m = Math.max(0, Math.floor((Date.now() - t) / 60000))
  if (m < 1) return '刚刚'
  if (m < 60) return m + ' 分钟前'
  var hr = Math.floor(m / 60)
  if (hr < 24) return hr + ' 小时前'
  var d = Math.floor(hr / 24)
  return d < 30 ? d + ' 天前' : Math.floor(d / 30) + ' 个月前'
}

function monitorStamp(ts) {
  var t = monitorTs(ts)
  if (!t) return '—'
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

function monitorMs(value) {
  var n = monitorNum(value)
  if (n === null || n <= 0) return '—'
  if (n < 1000) return Math.round(n) + 'ms'
  var s = n / 1000
  return (s < 10 ? s.toFixed(1) : String(Math.round(s))) + 's'
}

/** 0..1 → 百分比 */
function monitorPct(value) {
  var n = monitorNum(value)
  return n === null ? '—' : (n * 100).toFixed(1) + '%'
}

/** 人民币金额 → 显示币种（符号 + 数字）。与 monitorPriceText 等价，
    保留这个名字是因为站点卡的余额/阈值都走它。 */
function monitorMoney(value) {
  var n = monitorNum(value)
  if (n === null) return '—'
  var v = dispPrice(n)
  return v === null ? '—' : priceSym() + fmtAmount(v)
}

function monitorTokens(value) {
  var n = monitorNum(value)
  return n === null ? '—' : n >= 10000 ? fmtCompact(n) : fmtInt(n)
}

/** 美元 → 人民币：settings.fxUsdCny，其次 settings.fx.USD，最后 7.2 */
/** 1 USD = ? CNY。统一走基座的 rateCny()：真源 settings.fx.rates.CNY，回退 fxUsdCny，
    最后 7.2。以前这里只读 fxUsdCny / fx.USD，和比价页读的不是同一个键。 */
function monitorFx(settings) {
  return typeof rateCny === 'function' ? rateCny(settings) : MONITOR_FX_FALLBACK
}

/** 站点余额折成人民币；没有余额数据返回 null（不能拿 0 冒充）。 */
function monitorCnyOf(provider, fx) {
  var p = provider || {}
  var q = monitorNum(p.quotaRemaining)
  if (q === null) return null
  var cur = String(p.currency || 'USD').toUpperCase()
  return cur === 'CNY' || cur === 'RMB' ? q : q * (fx || MONITOR_FX_FALLBACK)
}

/** 网页版 money()：不带符号——>=100 取整、>=1 两位、其余三位，没有数据给「—」。
 *  口径统一走基座的 fmtAmount()（与比价页 pricingMoney 同一份实现）。 */
function monitorMoneyShort(value) {
  return fmtAmount(monitorNum(value))
}

/** 人民币金额按「显示币种」出符号与数字（母仓 priceText/priceSym 同口径）。
    以前这里写死 '¥'，顶栏切到美元时整页仍是 ¥，和比价页对不上。 */
function monitorPriceText(cny, settings) {
  var v = dispPrice(cny, settings)
  return v === null ? '—' : priceSym(settings) + fmtAmount(v)
}

function monitorTimeOnly(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getHours()) + ':' + p(d.getMinutes())
}

/**
 * 「11-02 06:02」：余额快照/账单的时间戳必须带日期。
 * 只有 HH:mm 的话，三天前采到的旧值看起来和刚刚采到的没区别——用户就是这么被误导的。
 */
function monitorShortAt(ts) {
  var t = monitorTs(ts)
  if (!t) return ''
  var d = new Date(t)
  var p = function (v) { return v < 10 ? '0' + v : String(v) }
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
}

/** 余额快照最晚一次采集时刻：/api/monitor 里每站只有一条 balanceByProvider.at。 */
function monitorBalanceFetchedAt(data) {
  var rows = Array.isArray(data && data.balanceByProvider) ? data.balanceByProvider : []
  var latest = ''
  for (var i = 0; i < rows.length; i += 1) {
    var at = String((rows[i] && rows[i].at) || '')
    if (at > latest) latest = at
  }
  return latest
}

/** 最近一轮采集失败的站点（Key 过期 / 超时 / 403）：概览的「需要关注」要把它说清楚。 */
function monitorFailedRuns(data) {
  var runs = Array.isArray(data && data.runs) ? data.runs : []
  var out = []
  for (var i = 0; i < runs.length; i += 1) {
    var run = runs[i]
    if (!run || run.ok !== false) continue
    out.push({
      name: String(run.providerName || run.providerId || '未知站点'),
      error: String(run.error || '采集失败'),
      at: String(run.at || ''),
    })
  }
  return out
}

/** 网页版 siteUnitPriceForTotal()：站点账单金额按「1 单位值多少人民币」换算，默认 1。 */
function monitorUnitPrice(settings) {
  var n = monitorNum((settings || {}).defaultUnitPrice)
  return n !== null && n > 0 ? n : 1
}

/** 网页版 latestSiteFetchedAt()：所有站点里最晚一次读到账单的时间（字符串比较即可）。 */
function monitorLatestSiteFetchedAt(data) {
  var by = (data && data.siteSpend && data.siteSpend.byProvider) || {}
  var latest = ''
  Object.keys(by).forEach(function (pid) {
    var at = String((by[pid] && by[pid].todayFetchedAt) || '')
    if (at > latest) latest = at
  })
  return latest
}

/** SVG 要当字符串塞进 DOM，站点名里的 & / < 得先转义。 */
function monitorEsc(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ── 数据整形 ──────────────────────────────────────────────────

function monitorDayKeys(usage) {
  var keys = Object.keys((usage && usage.byDay) || {})
  if (keys.length === 0 && usage && Array.isArray(usage.days)) keys = usage.days.slice()
  return keys.sort()
}

/** 取最后 N 天的逐日序列；整段没数据时返回空数组，由调用方兜底。 */
function monitorDaySeries(usage, days) {
  var byDay = (usage && usage.byDay) || {}
  var keys = monitorDayKeys(usage)
  if (keys.length === 0) return []
  return keys.slice(Math.max(0, keys.length - days)).map(function (day) {
    var s = byDay[day] || {}
    return {
      day: String(day), requests: monitorNum(s.requests) || 0, ttft: monitorNum(s.avgTtftMs) || 0,
      input: monitorNum(s.input) || 0, output: monitorNum(s.output) || 0, cached: monitorNum(s.cached) || 0,
    }
  })
}

/** 站点卡上的分组：以 **Key** 为单一真源（daemon 0.4 起的约定）。
 *
 *  为什么不能再从供给行反推：换过分组的 Key，旧行还挂在旧分组上（`syncOffers` 的去重键
 *  是「分组 + 上游模型名」，换组后老行不会被覆盖），于是卡片把「默认分组」和真分组
 *  并列显示、还把未指定算成一个分组；快手还出现过同一把 Key 下「默认分组 + 真分组」两个胶囊。
 *
 *  三个真源里挑一个当准：provider.siteGroups（站点公布的，常常二三十个，用户只买了其中几个）
 *  → 不用；offer.group（落价快照，可能滞后）→ 只用来附带倍率；credential.group → 用它。
 *
 *  倍率按「行 → Key 分组倍率 → 站点公布」三层回落，与网页版 groupChipTag 同序：
 *  行上一致就显示行上的；不一致显示「混合」；整档 0 价显示 ×0（不要写「免费/未落价」）；
 *  行上查不到再退到这把 Key 在站点侧配的倍率，最后退到站点公布的分组倍率。
 */
function monitorKeyGroupsOf(view, provider) {
  var keys = Array.isArray(view.credentials) ? view.credentials : []
  var byName = {}
  keys.forEach(function (key) {
    var name = String((key && key.group) || '').trim()
    if (!name) return
    if (!byName[name]) byName[name] = { name: name, keyRates: [], keyCount: 0 }
    byName[name].keyCount += 1
    var rate = monitorNum(key && key.tokenRate)
    if (rate !== null) byName[name].keyRates.push(rate)
  })
  var norm = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase() }
  var rows = Array.isArray(view.groups) ? view.groups : []
  var published = Array.isArray(provider && provider.siteGroups) ? provider.siteGroups : []
  return Object.keys(byName).map(function (name) {
    var acc = byName[name]
    // ① 行上的倍率：同名分组的所有在售行
    var hitRows = rows.filter(function (row) { return norm(row.label) === norm(name) })
    var rates = hitRows.map(function (row) { return monitorNum(row.ratio) }).filter(function (v) { return v !== null })
    var mixed = false
    for (var i = 1; i < rates.length; i++) if (Math.abs(rates[i] - rates[0]) > 0.0001) mixed = true
    var ratio = null
    var source = ''
    if (rates.length) {
      ratio = rates[0]
      source = 'rows'
    } else if (acc.keyRates.length) {
      // ② 站点给这把 Key 配的倍率（令牌列表里带的分组倍率）
      ratio = acc.keyRates[0]
      source = 'key'
    } else {
      // ③ 站点公布的分组倍率（还没落到价格）
      var pub = published.filter(function (g) { return g && norm(g.name || g.group) === norm(name) })
      var pubRate = pub.map(function (g) { return monitorNum(g.rate != null ? g.rate : g.ratio) }).filter(function (v) { return v !== null })
      if (pubRate.length) {
        ratio = pubRate[0]
        source = 'site'
      }
    }
    return {
      key: name,
      name: name,
      label: name,
      ratio: ratio,
      mixed: mixed,
      free: ratio === 0,
      source: source,
      keyCount: acc.keyCount,
      offerCount: hitRows.length,
    }
  }).sort(function (a, b) {
    if (a.ratio === null && b.ratio === null) return a.name.localeCompare(b.name)
    if (a.ratio === null) return 1
    if (b.ratio === null) return -1
    return a.ratio - b.ratio
  })
}

/** 每个站点一份「落价分组」表：行上的 offer.group，倍率优先取行上的 ratio，没有回落站点原价。
 *  注意：这**不是**站点卡上那个「N 个分组」——那个按 Key 统计（见 monitorKeyGroupsOf）。
 *  两者不一致说明有行的分组还停在改 Key 之前，去站点页工具栏点「整理分组」即可对齐。 */
function monitorBuildViews(state) {
  var fx = monitorFx(state.settings)
  var credBy = {}
  var offerBy = {}
  ;(Array.isArray(state.credentials) ? state.credentials : []).forEach(function (c) {
    if (c && c.providerId) (credBy[c.providerId] = credBy[c.providerId] || []).push(c)
  })
  ;(Array.isArray(state.offers) ? state.offers : []).forEach(function (o) {
    if (o && o.providerId) (offerBy[o.providerId] = offerBy[o.providerId] || []).push(o)
  })
  var providers = Array.isArray(state.providers) ? state.providers : []
  return providers.map(function (p, index) {
    var offs = offerBy[p.id] || []
    var priced = 0
    var groups = []
    var seen = {}
    offs.forEach(function (o) {
      if (monitorNum(o.inPrice) !== null || monitorNum(o.outPrice) !== null) priced += 1
      var label = String(o.group || '').trim() || '默认分组'
      if (seen[label]) return
      seen[label] = true
      var ratio = monitorNum(o.ratio)
      groups.push({ key: label, label: label, ratio: ratio === null ? monitorNum(o.siteRatio) : ratio })
    })
    groups.sort(function (a, b) { return (a.ratio || 0) - (b.ratio || 0) })
    return { provider: p, rank: index + 1, credentials: credBy[p.id] || [], priced: priced, total: offs.length, groups: groups, cny: monitorCnyOf(p, fx) }
  })
}

/** 告警由快照派生：令牌失效 / 余额低于阈值 / 已暂停 / 最近路由失败。 */
function monitorBuildAlerts(state, views) {
  var settings = state.settings || {}
  var fx = monitorFx(settings)
  var warnCny = monitorNum(settings.balanceWarnCny)
  var warnUsd = monitorNum(settings.balanceWarnUsd)
  var limit = warnCny !== null ? warnCny : warnUsd !== null ? warnUsd * fx : null
  var items = []
  views.forEach(function (view) {
    var p = view.provider
    var name = p.name || p.id
    if (p.tokenStatus === 'invalid') {
      items.push({
        key: 'tok:' + p.id, level: 'red', title: name + ' 的令牌已失效',
        detail: p.tokenStatusMessage || '站点返回鉴权失败，重新填一次后台令牌就会恢复采集。',
        meta: name + ' · ' + (monitorAgo(p.tokenStatusAt || p.updatedAt) || '刚刚'),
        at: monitorTs(p.tokenStatusAt || p.updatedAt),
      })
    }
    if (limit !== null && view.cny !== null && view.cny < limit) {
      items.push({
        key: 'bal:' + p.id, level: 'yellow', title: name + ' 余额低于阈值',
        detail: '剩余 ' + monitorMoney(view.cny) + '，阈值 ' + monitorMoney(limit) + '。',
        meta: name + ' · ' + (monitorAgo(p.quotaUpdatedAt) || '还没同步过'), at: monitorTs(p.quotaUpdatedAt),
      })
    }
    if (p.paused) {
      items.push({
        key: 'pause:' + p.id, level: 'yellow', title: name + ' 已暂停',
        detail: '暂停后不接新请求、不跑探针，也不进比价和决策。',
        meta: name + ' · 手动暂停', at: monitorTs(p.updatedAt),
      })
    }
  })
  ;(Array.isArray(state.routing) ? state.routing : []).slice(0, 12).forEach(function (r, i) {
    // ok-cut = 流已经交付给客户端、只是客户端自己先关了连接（0.5 新口径），不是失败。
    if (!r || r.outcome === 'ok' || r.outcome === 'ok-cut') return
    var fails = Array.isArray(r.failures) ? r.failures : []
    items.push({
      key: 'route:' + (r.id || i), level: 'red', title: '路由失败：' + (r.model || '未知模型'),
      detail: fails.length ? String(fails[0].error || fails[0].reason || '') || '所有候选站点都没打通。' : '所有候选站点都没打通，看一眼探针和令牌。',
      meta: (r.chosenProviderName || '未选中站点') + ' · ' + (monitorAgo(r.ts) || '刚刚'), at: monitorTs(r.ts),
    })
  })
  return items.sort(function (a, b) { return b.at - a.at })
}

/** 同步设置面板的初始值（settings 变化后也用它回填）。 */
function monitorSyncForm(settings) {
  var s = settings || {}
  var fill = function (v, fallback) { var n = monitorNum(v); return n === null ? fallback : String(n) }
  return {
    interval: fill(s.monitorIntervalMinutes, '30'),
    warn: fill(s.balanceWarnUsd, '1.5'),
    price: fill(s.defaultUnitPrice, ''),
  }
}

// ── 网页版独有图标（ICONS 表里没有的，就地内联）─────────────────

function monitorSvg(size, paths) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  }, paths.map(function (d, i) { return h('path', { key: 'p' + i, d: d }) }))
}

function monitorPauseIcon(size) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', stroke: 'none', 'aria-hidden': 'true',
  }, h('rect', { x: 7, y: 5, width: 3.5, height: 14, rx: 1 }), h('rect', { x: 13.5, y: 5, width: 3.5, height: 14, rx: 1 }))
}

/** 已暂停的站点这颗按钮要做的是「恢复」，图标必须是 ▶ 而不是 ⏸——否则按钮永远在说反话。 */
function monitorPlayIcon(size) {
  return h('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', stroke: 'none', 'aria-hidden': 'true',
  }, h('path', { d: 'M8.5 4.8v14.4L19 12z' }))
}

function monitorLoginIcon(size) { return monitorSvg(size, ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'M15 8l4 4-4 4', 'M19 12H9']) }
function monitorDownloadIcon(size) { return monitorSvg(size, ['M12 4v10', 'M8 10l4 4 4-4', 'M5 19h14']) }

// ── KPI ──────────────────────────────────────────────────────

/**
 * 一张 KPI 卡。item 里的 k / v 是 React 节点（真实花费卡要塞时间段按钮），
 * hint 走 title，wrap 对应网页版的 sub--wrap。
 */
function monitorKpiCard(key, item) {
  var it = item || {}
  return h('div', { key: key, className: 'stat' },
    h('div', { className: 'stat-main' },
      h('div', { className: 'k', title: it.hint || '' }, it.k || ''),
      h('div', { className: 'v' }, it.v === undefined || it.v === null ? '—' : it.v),
      h('div', { className: 'sub' + (it.wrap ? ' sub--wrap' : '') }, it.sub || '')),
    h('div', { className: 'stat-icon ' + (it.tint || 'tint-muted') }, Icon(it.ic || 'info', { size: 18 })))
}

/**
 * 网页版 spendStat(range)：真实花费只认站点自己的账单（siteSpend），不是估算口径。
 * 时间段按钮只改上层状态，不重新拉数据。
 */
function monitorSpendKpi(data, settings, range, onRange, opts) {
  var siteSpend = (data && data.siteSpend) || {}
  var site = siteSpend[range] || null
  var siteCount = site ? monitorNum(site.providers) : null
  var hasSite = siteCount !== null && siteCount > 0
  // 「今天」的账单是按天采集的。采集没跑通时后端照样返回 actual: 0，
  // 直接画成 ¥0.000 等于告诉用户「今天一分没花」——必须先确认数据到底拉没拉到。
  var fetchedAt = range === 'today' ? monitorLatestSiteFetchedAt(data) : ''
  var billKnown = range !== 'today' || !!fetchedAt || (monitorNum(site && site.requests) || 0) > 0
  var failedCount = range === 'today' ? monitorFailedRuns(data).length : 0
  var actualCny = hasSite && billKnown ? (monitorNum(site.actual) || 0) * monitorUnitPrice(settings) : null

  // 「未采集」到底为什么没采到，直接说清楚，别让人去猜（0.5 网页版三分支）：
  // 登录态失效的站最多 → 先给「全部续期」；一个登录态都没有 → 指去站点页登录；
  // 其余多半是站点没开账单接口。
  var providers = (opts && opts.providers) || []
  var expiredCount = 0
  var tokenCount = 0
  providers.forEach(function (p) {
    if (!p || !p.hasAdminToken) return
    tokenCount += 1
    if (!p.paused && p.tokenStatus === 'invalid') expiredCount += 1
  })
  var reason = ''
  if (!hasSite) {
    if (expiredCount > 0) reason = expiredCount + ' 个站点登录态已失效，续上才读得到账单'
    else if (tokenCount === 0) reason = '还没有站点登录态：先到站点页「账号登录」'
    else reason = '有站点没开账单接口，读不到就显示未采集'
  } else if (billKnown) reason = siteCount + ' 个站点账单'
  else reason = '账单未采集'

  var label = '今天'
  MONITOR_SPEND_RANGES.forEach(function (item) { if (item.key === range) label = item.label })

  var seg = h('span', { className: 'spend-range' }, MONITOR_SPEND_RANGES.map(function (item) {
    return h('button', {
      key: 'spend-' + item.key, type: 'button', className: item.key === range ? 'is-on' : '',
      onClick: function () { if (typeof onRange === 'function') onRange(item.key) },
    }, item.label)
  }))

  var asOf = ''
  if (range === 'today') {
    // 带日期：账单可能是昨天甚至上周采到的，「截至 21:20」看不出这一点
    var timeText = monitorShortAt(fetchedAt)
    if (timeText) asOf = '截至 ' + timeText
  }
  var truncated = range === 'today' && !!siteSpend.anyTruncated
  var sub = [
    reason,
    asOf,
    truncated ? '有明细未拉全' : '',
    // 副标在真机只有一行的高度（主题的 .stat .sub{white-space:nowrap} 压过我们的换行覆盖），
    // 所以这里一律用最短说法：「10 个站采集失败」→「10 站采集失败」。
    !billKnown && failedCount > 0 ? failedCount + ' 站采集失败' : '',
  ].filter(function (part) { return !!part }).join(' · ')

  var renewAll = null
  if (opts && typeof opts.onRenewAll === 'function' && expiredCount > 0 && actualCny === null) {
    renewAll = h('button', {
      key: 'renew-all', type: 'button', className: 'ghost tiny',
      disabled: !!opts.renewing,
      title: '把登录态失效的站点依次续期一次（刷新令牌优先），再重新采集账单',
      onClick: function () { opts.onRenewAll() },
    }, opts.renewing ? '续期中…' : '全部续期')
  }
  var note = opts && opts.renewNote
    ? h('div', { key: 'renew-note', className: 'hint', style: { margin: '2px 0 0' } }, opts.renewNote)
    : null

  return {
    k: [h('span', { key: 'k-em', className: 'k-em' }, '真实花费'), ' · ' + label],
    v: [
      actualCny !== null
        ? h('b', { key: 'amount', className: 'spend-actual' }, monitorPriceText(actualCny))
        : h('b', { key: 'amount', className: 'spend-actual spend-muted' }, '未采集'),
      renewAll,
      h('span', { key: 'range-row', className: 'spend-range-row' }, seg),
      note,
    ].filter(function (node) { return !!node }),
    sub: sub,
    wrap: true,
    ic: 'receipt',
    tint: 'tint-warn',
    hint: '站点账单接口读到的真实扣费 | 按「默认充值汇率」换算成人民币 | 只有「今天」会标未拉全的明细 | 采集失败多数是站点登录态过期，点「全部续期」或去站点页重新账号登录',
  }
}

/** 依次续期一批登录态失效的站点（0.5 的「全部续期」）：
 *  一次只续一个（daemon 写入是串行的），失败的站继续试下一个，最后回一份汇总。
 *  返回 Promise<{ok, fail, error}>。 */
function monitorRenewAllExpired(providers) {
  var list = (providers || []).filter(function (p) {
    return p && !p.paused && p.hasAdminToken && p.tokenStatus === 'invalid'
  })
  var ok = 0
  var fail = 0
  var lastError = ''
  var chain = Promise.resolve()
  list.forEach(function (p) {
    chain = chain.then(function () {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(p.id) + '/renew', {}).then(function (res) {
        if (res && res.ok) ok += 1
        else {
          fail += 1
          var body = (res && res.body) || {}
          lastError = errText(body.error) || '续期失败'
        }
      })
    })
  })
  return chain.then(function () { return { ok: ok, fail: fail, error: lastError } })
}

// ── 余额概览（网页版 monitorChartSvg + chartCard 的移植）─────────

/** 图表几何：和网页版 760×240 / 54 边距保持一致。 */
var MONITOR_CHART_W = 760
var MONITOR_CHART_H = 240
// 左边距 54 → 64：刻度改成按间隔定小数位后是「¥174.12」这种宽度，54 会把首位数字切掉。
var MONITOR_CHART_PAD_L = 64
var MONITOR_CHART_PAD_R = 54
var MONITOR_CHART_PAD_T = 14
var MONITOR_CHART_PAD_B = 26

/** 第 i 天的横坐标；只有一天时居中。 */
function monitorChartX(i, n) {
  var innerW = MONITOR_CHART_W - MONITOR_CHART_PAD_L - MONITOR_CHART_PAD_R
  return MONITOR_CHART_PAD_L + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW)
}

/** 折线的一段（至少两个点才画得出来）。 */
function monitorChartPath(points) {
  if (!points || points.length < 2) return ''
  return '<path class="line" d="' + points.map(function (p, idx) {
    return (idx === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)
  }).join(' ') + '"/>'
}

/**
 * 轴刻度文字：小数位跟着刻度间隔走。
 *
 * 以前一律走 fmtAmount()，而它 ≥100 就四舍五入到整数——余额在 ¥172.7～¥174.1 之间
 * 徘徊时，四个刻度全印成「¥174 / ¥174 / ¥173 / ¥173」，看着像刻度画错了。
 * 现在按 step（相邻刻度差）定小数位，刻度之间一定能看出区别。
 */
function monitorAxisText(value, step, settings) {
  var v = monitorNum(value)
  if (v === null) return '—'
  var s = Math.abs(monitorNum(step) || 0)
  var digits = s >= 10 ? 0 : s >= 1 ? 1 : s >= 0.1 ? 2 : 3
  return priceSym(settings) + v.toFixed(digits)
}

/**
 * 纵轴取「好看的数」：步长只从 1／2／2.5／5 × 10^k 里挑，上下界都落在步长的整数倍上。
 *
 * 以前是直接拿 min..max 四等分，刻度就成了「¥174.12 / ¥173.66 / ¥173.19 / ¥172.72」
 * ——每格差 0.46，读不出意义；用户问「左边的数轴是怎么设计的」时答不上来。
 * 现在余额在 ¥172.72～¥173.94 之间波动时，刻度会是 ¥172.50 / ¥173.00 / ¥173.50 / ¥174.00。
 *
 * floorZero 用于花费轴：花费从 0 起（柱高才有可比性），余额轴不钉 0——余额钉 0 会把
 * 1 元的波动压成一条直线，看不出趋势。
 */
function monitorNiceAxis(min, max, intervals, floorZero) {
  var lo = monitorNum(min)
  var hi = monitorNum(max)
  if (lo === null || hi === null) { lo = 0; hi = 1 }
  if (floorZero) lo = Math.min(0, lo)
  var count = Math.max(1, Math.round(monitorNum(intervals) || 3))
  var span = hi - lo
  if (!(span > 0)) {
    var base = Math.abs(hi) || Math.abs(lo) || 1
    span = base * 0.02
    hi = (lo + hi) / 2 + span / 2
    lo = hi - span
  }
  // 数据贴着绘图区上下边缘不好看，上下各留 8% 余量再取整
  var pad = span * 0.08
  // 步长取整后可能只剩两三条线（花费数据很小、一格就盖住整个区间时），
  // 那就把目标格数翻倍重算，最多试三次——否则右轴只剩「0」和「最大值」两个刻度。
  var step = 0
  var ticks = []
  var decimals = 0
  var round = function (v) { return Number(v.toFixed(decimals)) }
  for (var attempt = 0; attempt < 3; attempt += 1) {
    var count0 = count * Math.pow(2, attempt)
    var raw = span * 1.16 / count0
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10))
    var norm = raw / mag
    var mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
    step = mult * mag
    decimals = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3
    var start0 = round(Math.floor((lo - pad) / step) * step)
    if (floorZero) start0 = Math.max(0, start0)
    ticks = []
    for (var v0 = start0; v0 <= hi + pad + step * 0.001 && ticks.length < 12; v0 += step) ticks.push(round(v0))
    if (ticks.length >= count + 1) break
  }
  if (ticks.length < 2) ticks.push(round(ticks[0] + step))
  // 步长恰好卡在边界上时可能多出一格，裁回「区间数 + 2」
  if (ticks.length > count * 4 + 2) ticks = ticks.slice(0, count * 4 + 2)
  return { min: ticks[0], max: ticks[ticks.length - 1], step: step, ticks: ticks }
}

/**
 * 余额折线 + 各站花费堆叠柱。网页版 monitorChartSvg() 的 1:1 移植，只是返回字符串
 * （挂到 dangerouslySetInnerHTML 上）——170 行 SVG 用 h() 重写一遍可读性反而更差。
 *
 * options: { selected, providerIds, colorOf, seriesClassOf, fx, settings }
 */
function monitorChartSvg(balanceSeries, spendSeries, options) {
  var bal = Array.isArray(balanceSeries) ? balanceSeries : []
  var spend = Array.isArray(spendSeries) ? spendSeries : []
  var opt = options || {}
  var selected = opt.selected || 'ALL'
  var providerIds = Array.isArray(opt.providerIds) ? opt.providerIds : []
  var fx = monitorNum(opt.fx) || MONITOR_FX_FALLBACK
  var settings = opt.settings || {}
  var colorOf = typeof opt.colorOf === 'function'
    ? opt.colorOf
    : function () { return MONITOR_SERIES_COLORS[0] }
  var seriesVarsOf = typeof opt.seriesVarsOf === 'function'
    ? opt.seriesVarsOf
    : function () { return '' }
  var isAll = selected === 'ALL'
  var accent = isAll ? 'var(--accent)' : colorOf(selected)
  // 深色主题下同一站用亮一档的色（切主题只换 CSS 变量，不重新渲染）
  var accentDark = isAll ? 'var(--accent)' : colorOf(selected, true)
  var W = MONITOR_CHART_W
  var H = MONITOR_CHART_H
  var padL = MONITOR_CHART_PAD_L
  var padR = MONITOR_CHART_PAD_R
  var padT = MONITOR_CHART_PAD_T
  var padB = MONITOR_CHART_PAD_B
  var innerW = W - padL - padR
  var innerH = H - padT - padB
  var n = Math.max(bal.length, spend.length)
  if (n === 0) return ''
  var i

  // 余额序列：全部站点用 total（已折人民币），单站用 perProvider × 汇率
  var balVals = []
  for (i = 0; i < n; i += 1) {
    var brow = bal[i] || {}
    if (isAll) {
      balVals.push(typeof brow.total === 'number' ? brow.total : null)
    } else {
      var per = (brow.perProvider || {})[selected]
      balVals.push(typeof per === 'number' ? per * fx : null)
    }
  }
  var known = balVals.filter(function (v) { return v !== null })

  var hasSpend = false
  for (i = 0; i < n && !hasSpend; i += 1) {
    var srow = spend[i] || {}
    var by = srow.byProvider || {}
    if (isAll) {
      for (var k = 0; k < providerIds.length; k += 1) {
        if ((monitorNum(by[providerIds[k]]) || 0) > 0) { hasSpend = true; break }
      }
    } else if ((monitorNum(by[selected]) || 0) > 0) {
      hasSpend = true
    }
  }
  // 余额和花费全空时不画图，交给调用方出 .empty
  if (known.length === 0 && !hasSpend) return ''

  // 左轴：余额。不从 0 起——余额钉 0 会把 1 元的波动压成直线；但刻度落在整步长上，
  // 相邻刻度差固定，读得出「这几天掉了多少」。
  var balAxis = monitorNiceAxis(
    known.length ? Math.min.apply(null, known) : 0,
    known.length ? Math.max.apply(null, known) : 1,
    3
  )
  var min = balAxis.min
  var max = balAxis.max

  var spendVals = []
  for (i = 0; i < n; i += 1) {
    var spRow = spend[i] || {}
    if (isAll) {
      var sum = 0
      providerIds.forEach(function (pid) { sum += monitorNum((spRow.byProvider || {})[pid]) || 0 })
      spendVals.push(sum)
    } else {
      spendVals.push(monitorNum((spRow.byProvider || {})[selected]) || 0)
    }
  }
  // 右轴：花费。柱高要「占比」可比，所以从 0 起；上限同样落在整步长上
  var spendAxis = monitorNiceAxis(0, Math.max.apply(null, [0].concat(spendVals)), 3, true)
  var spendMax = spendAxis.max

  var x = function (idx) { return monitorChartX(idx, n) }
  var yBal = function (v) { return padT + innerH * (1 - (v - min) / (max - min || 1)) }
  var slot = innerW / Math.max(n, 1)
  var barW = Math.max(3, Math.min(24, slot * 0.5))
  var parts = []

  // 网格只跟左轴走（余额）；右轴刻度单独摆在右边缘。
  // 两条轴量纲完全不同——共用同一批刻度线时，人会把「花费涨了 50%」和余额折线的斜率混在一起读。
  balAxis.ticks.forEach(function (tick) {
    var y = padT + innerH * (1 - (tick - min) / (max - min || 1))
    parts.push('<line class="grid-line" x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '"/>')
    parts.push('<text class="axis-label" x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' +
      monitorEsc(monitorAxisText(tick, balAxis.step, settings)) + '</text>')
  })
  spendAxis.ticks.forEach(function (tick) {
    var y = padT + innerH * (1 - (tick - spendAxis.min) / (spendMax - spendAxis.min || 1))
    parts.push('<text class="axis-label" x="' + (W - padR + 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="start">' +
      monitorEsc(monitorAxisText(tick, spendAxis.step, settings)) + '</text>')
  })

  // 柱：全部站点时按站堆叠，选中单站时只有一根淡色柱
  for (i = 0; i < n; i += 1) {
    // 首/末日的柱子要夹在绘图区内：以前直接从 x(i)-barW/2 起画，第一根会把左边的
    // 纵轴标签盖掉一半（「¥173.66」只剩「¥173.6」）。
    var left = Math.min(Math.max(padL, x(i) - barW / 2), W - padR - barW).toFixed(1)
    if (isAll) {
      var stackRow = spend[i] || {}
      var cum = 0
      providerIds.forEach(function (pid) {
        var v = monitorNum((stackRow.byProvider || {})[pid]) || 0
        if (v <= 0) return
        var hgt = Math.max(0.8, (v / spendMax) * innerH)
        var top = padT + innerH - ((cum + v) / spendMax) * innerH
        parts.push('<rect class="spend-seg" style="' + monitorEsc(seriesVarsOf(pid)) + '" x="' + left + '" y="' + top.toFixed(1) + '" width="' + barW.toFixed(1) +
          '" height="' + hgt.toFixed(1) + '" opacity="0.85"/>')
        cum += v
      })
    } else if (spendVals[i] > 0) {
      var h2 = Math.max(1, (spendVals[i] / spendMax) * innerH)
      parts.push('<rect x="' + left + '" y="' + (padT + innerH - h2).toFixed(1) + '" width="' + barW.toFixed(1) +
        '" height="' + h2.toFixed(1) + '" fill="' + monitorEsc(accent) + '" opacity="0.3"/>')
    }
  }

  // 折线：中间断档（那天没采到余额）要断开，不能连成一条假线
  var seg = []
  balVals.forEach(function (v, idx) {
    if (v === null) {
      if (seg.length) { parts.push(monitorChartPath(seg)); seg = [] }
      return
    }
    seg.push([x(idx), yBal(v)])
  })
  if (seg.length) parts.push(monitorChartPath(seg))

  var dots = []
  balVals.forEach(function (v, idx) {
    if (v === null) return
    dots.push('<circle cx="' + x(idx).toFixed(1) + '" cy="' + yBal(v).toFixed(1) + '" r="2.6"/>')
  })
  if (dots.length) parts.push('<g class="dots">' + dots.join('') + '</g>')

  // 日标签：太密就抽稀，最后一天永远显示
  var labelStep = Math.max(1, Math.ceil(n / 7))
  for (i = 0; i < n; i += 1) {
    var keep = (i > 0 && i % labelStep === 0) || (i === n - 1 && n > 1)
    if (!keep) continue
    var dayRow = bal[i] || spend[i] || {}
    var day = String(dayRow.day || '')
    if (!day) continue
    parts.push('<text class="axis-label" x="' + x(i).toFixed(1) + '" y="' + (H - 8) +
      '" text-anchor="' + (i === n - 1 ? 'end' : 'middle') + '">' + monitorEsc(day.slice(5)) + '</text>')
  }

  // 每列一块透明命中区，hover 靠 data-chart-day 定位
  for (i = 0; i < n; i += 1) {
    parts.push('<rect x="' + (x(i) - slot / 2).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) +
      '" height="' + innerH + '" fill="transparent" pointer-events="all" data-chart-day="' + i + '"/>')
  }

  // 读屏软件读不出折线走势，把「第一天 → 最后一天」直接写进 aria-label
  var ariaText = selected === 'ALL' ? '余额合计与花费趋势' : '该站余额与花费趋势'
  if (known.length) {
    ariaText += '：' + monitorAxisText(known[0], balAxis.step, settings) + ' → ' +
      monitorAxisText(known[known.length - 1], balAxis.step, settings)
  }
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + monitorEsc(ariaText) + '"' +
    ' style="--chart-accent:' + monitorEsc(accent) + ';--chart-accent-dark:' + monitorEsc(accentDark) + '">' + parts.join('') + '</svg>'
}

/** 「余额概览」卡片：7/14/30 天、站点胶囊、hover 明细。 */
function MonitorChartCard(props) {
  var data = props.data || {}
  var days = props.days || 7
  var balanceSeries = Array.isArray(data.balanceSeries) ? data.balanceSeries : []
  var spendSeries = Array.isArray(data.spendSeries) ? data.spendSeries : []
  var rows = Array.isArray(data.balanceByProvider) ? data.balanceByProvider : []
  var fx = monitorFx(props.settings)
  var hoverPair = React.useState(-1)
  var hover = hoverPair[0]
  var setHover = hoverPair[1]

  // 有余额或有花费的站点才进图例与胶囊（否则一排 0 线只会误导）
  var chartProviders = []
  var nameOf = {}
  rows.forEach(function (row) {
    if (!row || row.providerId === undefined || row.providerId === null) return
    nameOf[row.providerId] = row.name || String(row.providerId)
    if (row.balance !== null && row.balance !== undefined) { chartProviders.push(row.providerId); return }
    var spent = spendSeries.some(function (d) {
      return (monitorNum(((d && d.byProvider) || {})[row.providerId]) || 0) > 0
    })
    if (spent) chartProviders.push(row.providerId)
  })

  // 配色跟着站点走（providerId 分槽），不再按余额排序里的位置分配：
  // 否则某站余额一浮动、或新站补上余额，后面所有站整体换色，两次刷新同一站两个颜色。
  var hueMap = monitorSeriesHueMap(chartProviders)
  var colorOf = function (pid, dark) { return monitorSeriesColor(pid, dark, hueMap) }
  var seriesVarsOf = function (pid) { return monitorSeriesVarsOf(pid, hueMap) }

  var selected = props.selected || 'ALL'
  if (selected !== 'ALL' && chartProviders.indexOf(selected) < 0) selected = 'ALL'

  var n = Math.max(balanceSeries.length, spendSeries.length)
  var svg = monitorChartSvg(balanceSeries, spendSeries, {
    selected: selected, providerIds: chartProviders, colorOf: colorOf, seriesVarsOf: seriesVarsOf, fx: fx,
    settings: props.settings || {},
  })

  var balAt = function (idx) {
    var row = balanceSeries[idx] || {}
    if (selected === 'ALL') return typeof row.total === 'number' ? row.total : null
    var v = (row.perProvider || {})[selected]
    return typeof v === 'number' ? v * fx : null
  }
  var spendAt = function (idx, pid) {
    return monitorNum((((spendSeries[idx] || {}).byProvider) || {})[pid]) || 0
  }
  var spendSum = function (idx) {
    if (selected !== 'ALL') return spendAt(idx, selected)
    var sum = 0
    chartProviders.forEach(function (pid) { sum += spendAt(idx, pid) })
    return sum
  }
  var dayAt = function (idx) {
    var row = balanceSeries[idx] || spendSeries[idx] || {}
    return String(row.day || '')
  }

  // 折线画得再准，也得让人一眼知道「这几天掉了多少」——把首尾差写进副标题，
  // 不然得去数纵轴格子（而纵轴现在只是「好看的数」，格距不一定是整数元）。
  var deltaText = (function () {
    var settings = props.settings || {}
    var first = null
    var last = null
    for (var i = 0; i < n; i += 1) {
      var v = balAt(i)
      if (v === null) continue
      if (first === null) first = v
      last = v
    }
    if (first === null || last === null || n < 2) return ''
    var diff = last - first
    var pct = first ? (diff / Math.abs(first)) * 100 : 0
    var sign = diff > 0 ? '+' : diff < 0 ? '-' : ''
    // 首尾都用两位小数：fmtAmount 过了百就取整，会写成「¥174 → ¥173（-¥1.22）」自相矛盾
    var two = function (value) {
      var d = dispPrice(value, settings)
      return d === null ? '—' : priceSym(settings) + Number(d).toFixed(2)
    }
    var pctText = (pct > 0 ? '+' : pct < 0 ? '-' : '') + Math.abs(pct).toFixed(2) + '%'
    return days + ' 天 ' + two(first) + ' → ' + two(last) + '（' + sign + two(Math.abs(diff)) + '，' + pctText + '）'
  })()

  var tipRows = null
  if (hover >= 0 && hover < n) {
    var balValue = balAt(hover)
    tipRows = [
      h('div', { key: 'head', className: 'chart-tip-head' },
        dayAt(hover) + (selected === 'ALL' ? '' : ' · ' + (nameOf[selected] || selected))),
    ]
    if (selected === 'ALL') {
      // 先「这一天花了多少」，再拆各站，最后余额（余额放最上面会被那排小数误读成各站余额）
      tipRows.push(h('div', { key: 'sum', className: 'chart-tip-row' },
        h('span', null, '花费合计（站点账单）'), h('b', null, monitorPriceText(spendSum(hover)))))
      var ranked = chartProviders.map(function (pid) {
        return { id: pid, value: spendAt(hover, pid) }
      }).filter(function (row) { return row.value > 0 }).sort(function (a, b) { return b.value - a.value })
      ranked.forEach(function (row) {
        tipRows.push(h('div', { key: 'site-' + row.id, className: 'chart-tip-row' },
          h('span', null, h('i', { className: 'chart-tip-dot', style: { background: colorOf(row.id) } }),
            nameOf[row.id] || String(row.id)),
          h('b', null, monitorPriceText(row.value))))
      })
      tipRows.push(h('div', { key: 'sep', className: 'chart-tip-sep' }))
      tipRows.push(h('div', { key: 'bal', className: 'chart-tip-row' },
        h('span', null, '余额合计'),
        h('b', null, balValue === null ? '—' : monitorPriceText(balValue))))
    } else {
      tipRows.push(h('div', { key: 'bal', className: 'chart-tip-row' },
        h('span', null, '余额'), h('b', null, balValue === null ? '—' : monitorPriceText(balValue))))
      tipRows.push(h('div', { key: 'spend', className: 'chart-tip-row' },
        h('span', null, '花费'), h('b', null, monitorPriceText(spendSum(hover)))))
    }
  }

  var tip = h('div', {
    className: 'chart-tip' + (tipRows ? ' is-on' : ''),
    role: 'tooltip',
    style: tipRows ? { left: (monitorChartX(hover, n) / MONITOR_CHART_W) * 100 + '%' } : undefined,
  }, tipRows)

  var seg = h('span', { className: 'seg' }, MONITOR_CHART_WINDOWS.map(function (w) {
    return h('button', {
      key: 'days-' + w, type: 'button', className: days === w ? 'active' : '',
      onClick: function () { setHover(-1); if (typeof props.onDays === 'function') props.onDays(w) },
    }, w + ' 天')
  }))

  var chips = h('div', { className: 'monitor-chips' },
    h('button', {
      key: 'chip-all', type: 'button', className: 'monitor-chip' + (selected === 'ALL' ? ' is-on' : ''),
      onClick: function () { setHover(-1); if (typeof props.onSelect === 'function') props.onSelect('ALL') },
    }, h('span', { className: 'dot' }), '全部站点'),
    chartProviders.map(function (pid) {
      return h('button', {
        key: 'chip-' + pid, type: 'button',
        className: 'monitor-chip' + (selected === pid ? ' is-on' : ''),
        style: { '--series': monitorSeriesColor(pid, false, hueMap), '--series-dark': monitorSeriesColor(pid, true, hueMap) },
        onClick: function () { setHover(-1); if (typeof props.onSelect === 'function') props.onSelect(pid) },
      }, h('span', { className: 'dot' }), nameOf[pid] || String(pid))
    }))

  var body = svg
    ? h('div', {
        className: 'chart-wrap',
        onMouseMove: function (e) {
          var target = e && e.target
          var raw = target && target.getAttribute ? target.getAttribute('data-chart-day') : null
          if (raw === null || raw === undefined || raw === '') return
          var idx = Number(raw)
          if (isFinite(idx) && idx >= 0 && idx < n && idx !== hover) setHover(idx)
        },
        onMouseLeave: function () { setHover(-1) },
      },
      h('div', { dangerouslySetInnerHTML: { __html: svg } }),
      tip)
    : h('div', { className: 'empty small' }, h('p', null, '还没有同步到余额。点右上角「立即同步」跑一轮。'))

  return h('div', { className: 'card monitor-chart-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '余额概览'), h('div', { className: 'meta' }, deltaText || '余额合计与各站花费，按天')),
      seg),
    body,
    h('div', { className: 'chart-legend' },
      h('span', null, h('i', { className: 'legend-line' }),
        selected === 'ALL' ? '余额合计（¥，其他币种按汇率折算）' : '该站余额（¥）'),
      h('span', null, h('i', { className: 'legend-bar' }),
        selected === 'ALL' ? '各站花费（堆叠）' : '该站每日花费')),
    chips)
}

// ── 实时流量（最近路由决策）────────────────────────────────────

function MonitorFlowCard(props) {
  var list = (props.routing || []).slice(0, 14)
  var body = list.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有路由记录。经 ManageAPI 网关转发的请求会实时出现在这里。'))
    : h('div', { className: 'monitor-flow-list' }, list.map(function (r, i) {
        // 0.5 把「断流」拆成两种：ok-cut = 内容已经交付、只是客户端先关了连接（算成功）；
        // client-aborted = 客户端中途取消；其余才是真断流/失败。
        var outcome = r.outcome
        var ok = outcome === 'ok'
        var cleanCut = outcome === 'ok-cut'
        var aborted = outcome === 'client-aborted'
        var badge = ok
          ? h('span', { className: 'badge ok' }, '成功')
          : cleanCut
            ? h('span', { className: 'badge ok', title: '流已经完整交付，是客户端自己先关掉了连接' }, '已交付 · 客户端先关')
            : aborted
              ? h('span', { className: 'badge', title: '客户端中途取消，不算站点的问题' }, '取消')
              : h('span', { className: 'badge danger' }, '断流 · 失败')
        return h('div', { key: r.id || 'route' + i, className: 'monitor-flow-row' },
          h('div', { className: 'monitor-flow-top' },
            h('span', { className: 'monitor-flow-key', title: r.model || '' }, r.model || '未知模型'),
            badge),
          h('div', { className: 'monitor-flow-meta' },
            h('span', null, r.chosenProviderName || '未选中站点'),
            h('span', null, monitorMs(monitorNum(r.ttftMs) !== null ? r.ttftMs : r.latencyMs)),
            monitorNum(r.attempts) > 1 ? h('span', null, r.attempts + ' 次尝试') : null,
            h('span', null, monitorAgo(r.ts) || '刚刚')))
      }))

  return h('div', { className: 'card monitor-flow-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '实时流量'), h('div', { className: 'meta' }, '最近 ' + list.length + ' 条路由决策')),
      h('span', { className: 'hint', style: { margin: 0 } }, '模型 → 实际选中的站点')),
    body)
}

// ── 告警动态 / 倍率变动 / 同步记录 ─────────────────────────────────

/** 告警正文同理：daemon 把站点的原始报错整段塞进 detail，JSON/HTML 要掐掉，否则一条告警占半屏。 */
function monitorShortDetail(detail) {
  var text = String(detail || '').replace(/\s+/g, ' ').trim()
  var cut = text.indexOf('{"')
  if (cut > 0) text = text.slice(0, cut).trim()
  text = text.replace(/[：:，,；;\s]+$/, '')
  if (text.length > 110) text = text.slice(0, 108) + '…'
  return text
}

/**
 * 同站点同标题告警合成一条：一轮同步失败就会写 N 条一模一样的「采集失败」，
 * 300 条未读里 290 条是这么堆出来的，铺开会把真正要处理的那条挤没。
 */
function monitorGroupAlerts(rows) {
  var out = []
  var index = {}
  rows.forEach(function (a) {
    var key = String(a.providerId || a.providerName || '') + '|' + String(a.title || '')
    var hit = index[key]
    if (!hit) {
      hit = { row: a, count: 1 }
      index[key] = hit
      out.push(hit)
      return
    }
    hit.count += 1
  })
  return out
}

function MonitorAlertsCard(props) {
  // 优先用 daemon 的告警流水（有已读状态）；拿不到时退回由快照派生的本地提醒
  var fromDaemon = Array.isArray(props.monitorAlerts)
  var rows = fromDaemon && props.monitorAlerts.length ? props.monitorAlerts : (props.alerts || []).slice(0, 40)
  var unread = monitorNum(props.unread)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' },
      h('p', null, fromDaemon
        ? '还没有告警。余额低于阈值、倍率变化、同步失败都会记在这里。'
        : '没有需要处理的告警，余额、令牌和路由都正常。'))
    : h('div', { className: 'monitor-feed-scroll' }, monitorGroupAlerts(rows.slice(0, 40)).map(function (item) {
        var a = item.row
        var level = a.level === 'danger' ? 'red' : 'yellow'
        var meta = [a.providerName, monitorAgo(a.at) || '刚刚'].filter(function (part) { return !!part }).join(' · ')
        return h('div', { key: a.id || a.key, className: 'monitor-feed-row' + (a.readAt ? ' read' : '') },
          h('span', { className: 'dot ' + level }),
          h('div', { className: 'monitor-feed-body' },
            h('div', { className: 'monitor-feed-title' },
              a.title,
              item.count > 1 ? h('span', { className: 'monitor-feed-count', title: '同站点同原因的告警合成了这一条' }, '×' + item.count) : null),
            a.detail ? h('div', { className: 'monitor-feed-detail', title: a.detail }, monitorShortDetail(a.detail)) : null,
            h('div', { className: 'monitor-feed-meta' }, meta)))
      }))

  var readDisabled = props.busy === 'alerts' || (unread !== null && unread <= 0)
  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '告警动态'),
        h('div', { className: 'meta' }, unread === null
          ? '由当前快照派生：令牌 / 余额 / 暂停 / 路由失败'
          : '余额低于阈值、倍率变化、同步失败都会记在这里')),
      h('div', { className: 'monitor-head-actions' },
        h('span', { className: 'hint', style: { margin: 0 } },
          unread === null ? rows.length + ' 条' : unread + ' 条未读'),
        h('button', {
          type: 'button', className: 'ghost tiny', disabled: readDisabled,
          title: readDisabled ? '没有未读告警' : '把 daemon 里所有未读告警标成已读',
          onClick: function () { if (!readDisabled && typeof props.onRead === 'function') props.onRead() },
        }, '全部已读'))),
    body)
}

/** 倍率涨跌：from/to 是分组倍率（不是钱），用 ×0.200 这种写法才不会被当成金额。 */
function monitorRatioPoint(value) {
  var n = monitorNum(value)
  return n === null ? '—' : '×' + n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}

function MonitorChangesCard(props) {
  var all = Array.isArray(props.changes) ? props.changes : []
  var rows = all.slice(0, 12)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' },
      h('p', null, '还没有变动。第一次同步只记基线，之后才开始比较。'))
    : h('div', { className: 'monitor-feed-scroll' }, rows.map(function (row, i) {
        var pct = monitorNum(row.pct)
        // 涨 = 变贵 = danger，跌 = 变便宜 = ok（照网页版 changesCard 的语义）
        var dir = pct === null ? 'flat' : pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'
        var tone = dir === 'up' ? 'danger' : dir === 'down' ? 'ok' : ''
        var label = pct === null ? '—' : (pct > 0 ? '+' : '') + Math.round(pct) + '%'
        var when = monitorAgo(row.at)
        return h('div', { key: row.id || (row.providerId || 'chg') + i, className: 'monitor-flow-row' },
          h('div', { className: 'monitor-flow-top' },
            h('span', { className: 'monitor-flow-key', title: row.key || '' }, row.key || '—'),
            h('span', { className: 'badge ' + tone }, label)),
          h('div', { className: 'monitor-flow-meta' },
            h('span', null, row.providerName || ''),
            h('span', null, monitorRatioPoint(row.from) + ' → ' + monitorRatioPoint(row.to)),
            when ? h('span', null, when) : null))
      }))

  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '最近倍率变动'),
        h('div', { className: 'meta' }, '分组倍率涨跌，只记和上次同步的差')),
      h('span', { className: 'hint', style: { margin: 0 } }, all.length + ' 条')),
    body)
}

/** 失败原因压成一行：站点的报错里常带整段 JSON 或 Cloudflare 的 HTML，原样铺出去会把表格撑爆。 */
function monitorRunReason(error) {
  var text = String(error || '').replace(/\s+/g, ' ').trim()
  var cut = text.indexOf('{"')
  if (cut > 0) text = text.slice(0, cut).trim()
  text = text.replace(/[：:，,；;\s]+$/, '')
  if (text.length > 60) text = text.slice(0, 58) + '…'
  return text
}

/** 同步记录：每次采集的真值与失败原因都在这儿，跟告警分开——那是「事」，这是「跑」的记录。 */
function MonitorRunsCard(props) {
  var all = Array.isArray(props.runs) ? props.runs : []
  var rows = all.slice(0, 12)
  var body = rows.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有同步记录。点「立即同步」或等下一轮定时采集。'))
    : h('div', { className: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null,
        h('th', null, '时间'), h('th', null, '站点'), h('th', { className: 'num' }, '耗时'), h('th', null, '结果'))),
      h('tbody', null, rows.map(function (run, i) {
        return h('tr', { key: run.providerId + '-' + (run.at || i) },
          h('td', { className: 'mono' }, monitorStamp(run.at)),
          h('td', null, run.providerName || run.providerId || '—'),
          h('td', { className: 'num' }, monitorMs(run.ms)),
          h('td', { className: 'run-result' },
            h('span', { className: 'badge ' + (run.ok ? 'ok' : 'danger') }, run.ok ? '成功' : '失败'),
            run.ok ? null : h('span', { className: 'hint run-reason', title: run.error || '' }, monitorRunReason(run.error))))
      }))))

  return h('div', { className: 'card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '同步记录'),
        h('div', { className: 'meta' }, '只读站点公开 / 后台数据，不打真实对话请求')),
      h('span', { className: 'hint', style: { margin: 0 } }, '最近 ' + all.length + ' 次')),
    body,
    h('p', { className: 'hint' }, '余额要走站点后台接口，得先在站点卡上填「令牌」；令牌过期时这里会整排失败。'))
}

/** 公告正文压成纯文本：剥图片/链接/标题/粗体/行内码/列表/引用（与网页版 plainNotice 同口径）。 */
function monitorPlainNotice(text) {
  return String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '· ')
    .replace(/^\s*>\s?/gm, '')
    .trim()
}

// ── 上游公告（按站点分组 + 全部已读；数据来自 /api/monitor 的 announcements）──

function MonitorAnnouncementsCard(props) {
  var rows = Array.isArray(props.announcements) ? props.announcements : []
  var groups = []
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i]
    var key = row.providerId || 'p'
    var group = null
    for (var g = 0; g < groups.length; g++) if (groups[g].id === key) group = groups[g]
    if (!group) {
      group = { id: key, name: row.providerName || key, rows: [], unread: 0 }
      groups.push(group)
    }
    group.rows.push(row)
    if (!row.readAt) group.unread += 1
  }
  var unread = groups.reduce(function (sum, g) { return sum + g.unread }, 0)
  var body = groups.length === 0
    ? h('div', { className: 'empty small' }, h('p', null, '还没有读到公告。多数站点是公共接口，加了站点就会自动拉。'))
    : h('div', { className: 'monitor-feed-scroll' },
        groups.map(function (group) {
          return h('div', { key: group.id },
            h('div', { className: 'monitor-feed-group' },
              h('span', null, group.name),
              h('span', { className: 'hint' }, group.rows.length + ' 条' + (group.unread ? ' · ' + group.unread + ' 条未读' : ''))),
            group.rows.map(function (row, idx) {
              var content = monitorPlainNotice(row.content)
              return h('div', { key: row.sourceKey || row.publishedAt || 'a' + idx, className: 'monitor-feed-row' + (row.readAt ? ' read' : '') },
                h('div', { className: 'monitor-feed-body' },
                  h('div', { className: 'monitor-feed-title' }, row.title || '（无标题）'),
                  content ? h('div', { className: 'monitor-feed-detail' }, content) : null,
                  h('div', { className: 'monitor-feed-meta' }, monitorAgo(row.publishedAt) || '')))
            }))
        }))
  return h('div', { className: 'card monitor-feed-card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '上游公告'), h('div', { className: 'meta' }, '站点发的变化与维护通知')),
      h('span', { className: 'hint', style: { margin: 0 } }, unread + ' 条未读'),
      unread > 0
        ? h('button', { type: 'button', className: 'ghost tiny', disabled: props.busy, onClick: props.onReadAll }, '全部已读')
        : null),
    body)
}

// ── 路由明细表已移除（2026-11-04 用户要求：站点排名与最近路由明细都删掉，
//    站点页只保留倍率变动、同步记录、上游公告、告警动态）──────────

// ── 新增站点（POST /api/providers，再 POST /api/credentials）─────

function MonitorAddProvider(props) {
  var formPair = React.useState({ name: '', baseUrl: '', siteUrl: '', secret: '', kind: 'unknown' })
  var form = formPair[0]
  var setForm = formPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var errPair = React.useState('')
  var err = errPair[0]
  var setErr = errPair[1]
  var inputStyle = { minWidth: '150px', flex: '1 1 180px' }

  /** 每个输入框共用一份样板 onChange，省掉五份重复的 setState。 */
  function input(key, placeholder, extra) {
    var p = {
      key: key, style: inputStyle, placeholder: placeholder, value: form[key],
      onChange: function (e) { var next = Object.assign({}, form); next[key] = e.target.value; setForm(next) },
    }
    Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k] })
    return h('input', p)
  }

  function submit() {
    if (busy) return
    if (!String(form.name).trim()) { setErr('站点名称不能为空'); return }
    if (!String(form.baseUrl).trim() && !String(form.siteUrl).trim()) { setErr('网站地址和 API 端点至少要填一个'); return }
    setErr('')
    setBusy(true)
    writeOp('POST', '/api/providers', {
      name: String(form.name).trim(), baseUrl: String(form.baseUrl).trim(),
      siteUrl: String(form.siteUrl).trim(), kind: form.kind || 'unknown',
    }).then(function (res) {
      if (!res.ok) throw new Error(res.error || 'HTTP ' + res.status)
      var created = res.summary && res.summary.provider
      var secret = String(form.secret).trim()
      if (!created || !created.id || !secret) return null
      return writeOp('POST', '/api/credentials', { providerId: created.id, label: '默认', secret: secret })
        .then(function (rk) {
          if (!rk.ok) throw new Error('站点建好了，但 Key 没存上：' + (rk.error || 'HTTP ' + rk.status))
          return null
        })
    }).then(function () {
      setBusy(false)
      setForm({ name: '', baseUrl: '', siteUrl: '', secret: '', kind: 'unknown' })
      if (props.onDone) props.onDone()
    }).catch(function (error) {
      setBusy(false)
      setErr((error && error.message) || String(error))
    })
  }

  return h('div', { className: 'card' },
    h('div', { className: 'card-head' },
      h('div', null, h('h3', null, '新增站点'), h('div', { className: 'meta' }, '填地址和一个 Key，保存后自动探测系别并拉模型列表')),
      h('button', { type: 'button', className: 'ghost tiny', onClick: props.onCancel }, '关闭')),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' } },
      input('name', '站点名称，例如「凌风」'),
      input('baseUrl', 'API 端点，例如 https://api.example.com/v1'),
      input('siteUrl', '网站地址（可选，卡片上的「打开站点」）'),
      h('select', {
        key: 'kind', style: { minWidth: '120px', flex: '0 0 auto' }, value: form.kind,
        title: '站点系别，留空由 daemon 自动探测',
        onChange: function (e) { var next = Object.assign({}, form); next.kind = e.target.value; setForm(next) },
      },
        h('option', { value: 'unknown' }, '自动识别'),
        h('option', { value: 'new-api' }, 'NewAPI'),
        h('option', { value: 'one-api' }, 'OneAPI'),
        h('option', { value: 'sub2api' }, 'Sub2API'),
        h('option', { value: 'vendor' }, '厂商直连')),
      input('secret', 'API Key（可选，填了立刻能同步）', { type: 'password' }),
      h('button', { key: 'save', type: 'button', className: 'primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存站点')),
    err ? h('p', { className: 'hint', style: { color: 'var(--danger)' } }, err) : null,
    h('p', { className: 'hint' }, '只有站点名是必填；Key 可以之后再补，但没 Key 就同步不了模型。'))
}

/**
 * 分组倍率行：站点值 / 自定义 徽章 + 倍率输入框 + 恢复按钮。
 * 输入框失焦即 POST group-ratio（group 为空串 = 未指定分组）；恢复走 restore-ratio。
 */
function monitorGroupRow(st, providerId, ctx) {
  var inputKey = providerId + ':gr:' + st.name + ':' + (st.uniform === '' ? '' : st.uniform)
  function commit(event) {
    var raw = String(event.target.value == null ? '' : event.target.value).trim()
    var ratio = raw === '' ? null : Number(raw)
    if (ratio !== null && !isFinite(ratio)) return
    var current = st.uniform === '' ? null : Number(st.uniform)
    if (ratio === current) return
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/group-ratio', { group: st.name, ratio: ratio }).then(function (res) {
      if (res && res.ok) {
        var gr = (res.summary && res.summary.groupRatioResult) || {}
        var isSite = gr.siteRatio !== null && gr.siteRatio !== undefined && Number(gr.siteRatio) === ratio
        ctx.notify(isSite
          ? '「' + (st.name || '未指定分组') + '」' + (gr.updated || 0) + ' 个模型已更新，和站点值一致'
          : '「' + (st.name || '未指定分组') + '」' + (gr.updated || 0) + ' 个模型已改为自定义倍率' + (gr.siteRatio !== null && gr.siteRatio !== undefined ? '（站点值 ×' + gr.siteRatio + '，可随时恢复）' : ''))
        if (typeof ctx.reload === 'function') ctx.reload()
      } else {
        var err = res && res.error
        ctx.notify('失败：' + (err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')))
      }
    })
  }
  return h('div', { key: 'gr:' + st.name, className: 'keyrow', 'data-group-ratio': st.name },
    h('span', { title: st.name || '默认分组' }, st.name || h('span', { style: { color: 'var(--faint)' } }, '未指定分组')),
    h('span', { className: 'dim' }, st.count + ' 个模型'),
    h('span', { className: 'grow' }),
    st.mixed ? h('span', { style: { color: 'var(--warn)', fontSize: '11px' } }, '混合') : null,
    st.custom ? h('span', { className: 'badge warn' }, '自定义') : st.siteRatio !== '' ? h('span', { className: 'badge' }, '站点值') : null,
    st.siteRatio !== '' ? h('span', { className: 'dim' }, '站点 ×' + st.siteRatio) : null,
    h('input', {
      key: inputKey, type: 'number', step: '0.01', min: 0, placeholder: '倍率',
      defaultValue: st.uniform, style: { width: '86px' },
      title: '改这里就是自定义倍率，不影响站点原始值',
      onBlur: commit,
    }),
    st.custom
      ? h('button', {
          type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '', title: '恢复成站点公布的倍率',
          onClick: function () {
            ctx.run('restore:' + providerId + ':' + st.name, '「' + (st.name || '未指定分组') + '」已恢复站点倍率', function () {
              return writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/restore-ratio', { group: st.name })
            })
          },
        }, '恢复')
      : null)
}

/** 站点卡「应用分组」窗格：GET groups（读代理透传）列分组 → POST apply-group 落价。
 *  顶部补「成本口径」chip（billingUnitCny / billingUnitSource）与实测按钮：
 *  页面数字和人民币不是一回事，实测值决定审价和账单对不对得上。 */
function MonitorGroupPickPane(props) {
  var providerId = props.providerId
  var name = props.name
  var ctx = props.ctx
  var provider = props.provider || {}
  var dataPair = React.useState(null)
  var data = dataPair[0]
  var setData = dataPair[1]
  var loadErrPair = React.useState('')
  var loadErr = loadErrPair[0]
  var setLoadErr = loadErrPair[1]
  var selectedPair = React.useState(null)
  var selected = selectedPair[0]
  var setSelected = selectedPair[1]
  var credPair = React.useState(props.credentialId || '')
  var credId = credPair[0]
  var setCredId = credPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var tickPair = React.useState(0)
  var tick = tickPair[0]
  var setTick = tickPair[1]

  React.useEffect(
    function () {
      var alive = true
      setLoadErr('')
      setData(null)
      fetchJson('providers/' + encodeURIComponent(providerId) + '/groups').then(function (res) {
        if (!alive) return
        var body = (res && res.body) || null
        if (res && res.ok && body && Array.isArray(body.groups)) {
          setData(body)
          setCredId(body.credentialId || '')
        } else {
          var err = res && res.error
          setLoadErr(err && typeof err === 'object' && err.message ? err.message : String(err || '读取分组失败'))
        }
      })
      return function () { alive = false }
    },
    [providerId, tick],
  )

  function errText(err) {
    return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
  }

  function apply() {
    if (busy || !selected) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/apply-group', {
      group: selected,
      credentialId: credId || undefined,
    }).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var r = (res.summary && res.summary.groupResult) || {}
        var parts = ['「' + (r.group || selected || '未指定分组') + '」已应用']
        if (r.rate !== null && r.rate !== undefined) parts.push('倍率 ×' + r.rate)
        if (r.updated !== null && r.updated !== undefined) parts.push(r.updated + ' 个模型已更新')
        ctx.notify(parts.join('，'))
        if (typeof ctx.reload === 'function') ctx.reload()
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('应用失败：' + errText(res && res.error))
      }
    })
  }

  function redetect() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/detect-groups', {}).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        ctx.notify('分组已重新识别')
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('识别失败：' + errText(res && res.error))
      }
    })
  }

  /**
   * 实测成本口径：发一次最小请求（几十 token，约 ¥0.00002），用余额差反推
   * 「价目表上 1 个数字实际花多少元」。不靠页面符号 —— 站点印的 $ / ¥ 经常只是标签。
   * 写代理把回执瘦身成白名单字段，unit 读不到；写完重拉 state，chip 自然会变。
   */
  function probeUnit() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/probe-unit').then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var body = (res && res.body) || {}
        var unit = res.unit !== undefined ? res.unit : body.unit
        ctx.notify(unit ? '成本口径实测完成：×' + unit : '成本口径实测完成')
        if (typeof ctx.reload === 'function') ctx.reload()
        setTick(function (t) { return t + 1 })
      } else {
        ctx.notify('实测失败：' + errText(res && res.error))
      }
    })
  }

  /** 成本口径 chip：有值标来源（实测 / 手填），没有就说「未实测」。 */
  function unitChip() {
    var raw = Number(provider.billingUnitCny)
    var value = isFinite(raw) && raw > 0 ? raw : null
    var source = provider.billingUnitSource || null
    var why = provider.billingUnitEvidence && provider.billingUnitEvidence.reason
    var text = value === null
      ? '未实测'
      : '×' + value + (source === 'probe' ? '（实测）' : source === 'manual' ? '（手填）' : '')
    var title = value === null
      ? '还没实测过：页面数字暂按 1:1 当人民币'
      : source === 'probe'
        ? '实测：发一次最小请求，余额差 ÷ 页面数字 = ' + value + (why ? '。' + why : '')
        : '你手填的成本口径：页面数字 × ' + value + ' = 元'
    return h('span', { className: 'hint', style: { margin: 0 }, title: title }, '成本口径 ', h('b', null, text))
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'pick' },
    loadErr ? h('p', { className: 'hint', style: { color: 'var(--danger)', margin: '0 0 6px' } }, loadErr) : null,
    !loadErr && !data ? h('p', { className: 'hint', style: { margin: 0 } }, '读取分组中…（首次会去站点拉分组，慢几秒）') : null,
    h('div', { className: 'keyrow' },
      unitChip(),
      h('span', { className: 'grow' }),
      h('button', {
        type: 'button', className: 'ghost tiny', disabled: busy,
        title: '发一次最小请求（约 ¥0.00002），用余额差算出「页面数字 1 元还是 1 美元」。不看页面符号，站点自己印的 $/¥ 常常是假的。',
        onClick: probeUnit,
      }, busy ? '实测中…' : Number(provider.billingUnitCny) > 0 ? '重测成本口径' : '实测成本口径')),
    data
      ? [
          h('p', { className: 'hint', style: { margin: '0 0 6px' } },
            h('b', null, name),
            ' 共 ' + data.groups.length + ' 个分组，数据来自 ' + (data.source === 'channels' ? '「可用渠道」' : '「模型广场」') + '。',
            data.keyCount > 1 ? '选的分组只作用于选中的那把 Key。' : '',
            ' 选你实际买的那个，倍率会立刻落到这把 Key 对应的模型上。'),
          data.groups.length === 0 || !data.hasGroupInfo
            ? h('p', { className: 'hint', style: { color: 'var(--warn)', margin: '4px 0' } }, '这个站读不到分组倍率，只能填绝对价。')
            : null,
          data.keyCount > 1
            ? h('div', { className: 'keyrow' },
                h('span', null, '作用于哪把 Key'),
                h('span', { className: 'grow' }),
                h('select', { value: credId, onChange: function (event) { setCredId(event.target.value) }, style: { width: '150px' } },
                  (data.credentials || []).map(function (c) {
                    return h('option', { key: c.id, value: c.id }, (c.label || '默认') + (c.group ? '（' + c.group + '）' : ''))
                  })))
            : null,
          h(
            'div',
            { className: 'group-pick' },
            data.groups.map(function (g) {
              return h('label', {
                key: g.name,
                style: {
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 8px',
                  borderRadius: '8px', cursor: 'pointer',
                  background: selected === g.name ? 'var(--accent-soft)' : 'transparent',
                },
                onClick: function () { setSelected(g.name) },
              },
                h('input', { type: 'radio', name: 'pick-group-' + providerId, checked: selected === g.name, onChange: function () { setSelected(g.name) } }),
                h('span', null, h('span', { className: 'group-name', title: g.name || '未指定分组' }, g.name || '未指定分组')),
                g.isCurrent ? h('span', { className: 'badge ok' }, '当前') : null,
                h('span', { className: 'grow' }),
                h('span', { className: 'hint', style: { margin: 0 } }, (g.rate === null || g.rate === undefined ? '÷' : '×' + Number(g.rate).toFixed(2)) + ' · ' + g.modelCount + ' 个模型'))
            })),
          h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' } },
            h('span', { className: 'hint', style: { margin: 0 } }, '选中的分组会记在这把 Key 上，下次不用再选'),
            h('span', { className: 'grow' }),
            h('button', { type: 'button', className: 'ghost tiny', onClick: function () { ctx.closeModal() } }, '取消'),
            h('button', { type: 'button', className: 'primary', disabled: busy || !selected, onClick: apply }, busy ? '应用中…' : '应用倍率')),
        ]
      : null,
    h('div', { style: { marginTop: '8px' } },
      h('button', {
        type: 'button', className: 'ghost tiny', disabled: busy,
        title: '从站点的「可用渠道 / 模型广场」重新读一遍分组与倍率',
        onClick: redetect,
      }, '重新识别分组')))
}

// ── 站点卡（1:1 照 providersHtml）───────────────────────────────

/**
 * 站点登录态呼吸灯（照网页版 loginLightDot 0.5 口径）：
 * 绿 = 有登录态且能自动续期（刷新令牌或账号密码）；红 = 没登录 / 登录态已失效；
 * 黄 = 有令牌但没法自动续期（只能等它过期后再登录一次）。
 * 颜色语义和网页版完全一致，别在这里另发明一档。
 */
function monitorLoginDot(p) {
  var cls = ''
  var title = ''
  // 暂停的站不参与选站、也不采集账单，此刻的登录态没有意义：灰灯常亮，不参与呼吸动画，
  // 否则灰灯一闪一闪，看起来像在报告某种实时状态。
  if (p.paused) {
    return h('span', { className: 'dot login-dot grey', title: '站点已暂停：不参与选站，也不采集账单' })
  }
  var renewable = p.renewable === 'refresh' || p.renewable === 'login'
  if (!p.hasAdminToken) {
    cls = 'red'
    title = '未登录：余额、公告、分组识别、用量核对都不可用'
  } else if (p.tokenStatus === 'invalid') {
    cls = 'red'
    title = '登录态已失效：余额、公告、分组识别暂时不可用，请重新账号登录'
  } else if (renewable) {
    cls = 'green'
    title = '登录态有效：过期会自动续期'
  } else {
    cls = 'yellow'
    title = '登录态可用，但不会自动续期'
  }
  return h('span', { className: 'dot login-dot ' + cls, title: title })
}

/** 国产厂商前缀（与网页版 free-relay.js CN_PREFIXES 同表） */
var MONITOR_CN_PREFIXES = {
  deepseek: 1, glm: 1, chatglm: 1, qwen: 1, kimi: 1, moonshot: 1, doubao: 1,
  hunyuan: 1, ernie: 1, minimax: 1, abab: 1, spark: 1, yi: 1, k3: 1,
}
var MONITOR_OVERSEAS_CHIP = {
  gpt: 'vchip-openai', o1: 'vchip-openai', o3: 'vchip-openai', o4: 'vchip-openai',
  codex: 'vchip-openai', claude: 'vchip-anthropic', gemini: 'vchip-google',
}

/** 模型名 → 厂商胶囊色：国产统一蓝、海外主流各一色、认不出就中性（不猜） */
function monitorVendorChip(modelName) {
  var first = String(modelName || '').toLowerCase().split(/[-_./:]/)[0]
  if (!first) return ''
  if (MONITOR_CN_PREFIXES[first]) return 'vchip-cn'
  if (MONITOR_OVERSEAS_CHIP[first]) return MONITOR_OVERSEAS_CHIP[first]
  if (first.indexOf('0') < 0 && first.indexOf('1') < 0 && first.indexOf('2') < 0 && first.indexOf('3') < 0 &&
    first.indexOf('4') < 0 && first.indexOf('5') < 0 && first.indexOf('6') < 0 && first.indexOf('7') < 0 &&
    first.indexOf('8') < 0 && first.indexOf('9') < 0) return ''
  var stem = (first.match(/^[a-z]+/) || [''])[0]
  if (!stem) return ''
  if (MONITOR_CN_PREFIXES[stem]) return 'vchip-cn'
  return MONITOR_OVERSEAS_CHIP[stem] || ''
}

/**
 * 站点 × 分组 → 胶囊色（1:1 照网页版 groupChipClass）：
 * 整组免费=免费紫；剩下全是国产=蓝；恰好一家海外厂=该厂色；混厂商=中性灰。
 * 「免费」是展示层近似（倍率 0 或手填双零价），权威判定在 daemon。
 */
function monitorGroupChipClass(offers) {
  if (!Array.isArray(offers) || offers.length === 0) return ''
  var isFree = function (o) {
    return o.pricingMode === 'manual'
      ? Number(o.inPrice) === 0 && Number(o.outPrice) === 0
      : Number(o.ratio) === 0
  }
  var allFree = true
  for (var i = 0; i < offers.length; i += 1) {
    if (!isFree(offers[i])) { allFree = false; break }
  }
  if (allFree) return 'vchip-free'
  var chips = {}
  var count = 0
  for (var j = 0; j < offers.length; j += 1) {
    var cls = monitorVendorChip(offers[j].modelKey || offers[j].upstreamName)
    if (cls && !chips[cls]) { chips[cls] = 1; count += 1 }
  }
  if (count === 0) return ''
  var keys = Object.keys(chips)
  if (keys.length === 1) return keys[0]
  // 全是国产（多家国产模型混在一组）仍算国产蓝，与网页版 groupChipClass 一致；
  // 混了海外厂才回落中性灰。这条差异会让同一分组在插件与网页里两个颜色。
  var allCn = true
  for (var k = 0; k < keys.length; k += 1) {
    if (keys[k] !== 'vchip-cn') { allCn = false; break }
  }
  if (allCn) return 'vchip-cn'
  return ''
}

/** 倍率数字的颜色档位（与网页版 ratioToneClass 同口径：只有加价才上色） */
function monitorRatioTone(rate) {
  var n = Number(rate)
  if (!isFinite(n)) return ''
  if (n > 2) return 'bad'
  if (n > 1.2) return 'warn'
  return ''
}

/**
 * 胶囊右侧的倍率标签（1:1 照网页版 groupChipTag）：
 * 同一分组的多条供给倍率不一致就写「混合」；没有倍率时按价格形态分「免费 / 手填价 / 未落价」；
 * 有倍率就写 ×N 并按加价幅度上色。标签永远不参与截断（CSS 只截 .chip-name 那一层）。
 */
function monitorGroupChipTag(groupOffers, group) {
  var rows = Array.isArray(groupOffers) ? groupOffers : []
  if (rows.length > 0) {
    var seen = {}
    var keys = []
    for (var i = 0; i < rows.length; i += 1) {
      var raw = rows[i] && rows[i].ratio
      var k = (raw === null || raw === undefined) ? '' : String(raw)
      if (!seen[k]) { seen[k] = 1; keys.push(k) }
    }
    if (keys.length > 1) return h('span', { className: 'chip-note' }, '混合')
    var only = keys[0] || ''
    if (only === '') {
      var allFree = true
      var hasPrice = false
      for (var j = 0; j < rows.length; j += 1) {
        var o = rows[j] || {}
        if (Number(o.inPrice) !== 0 || Number(o.outPrice) !== 0) allFree = false
        if (o.inPrice !== null && o.inPrice !== undefined) hasPrice = true
      }
      if (allFree) return h('span', { className: 'ratio-tone', title: '免费' }, '×0')
      if (hasPrice) return h('span', { className: 'chip-note' }, '手填价')
      return h('span', { className: 'chip-note', title: '这个分组下的供给还没落价' }, '未落价')
    }
    return h('span', { className: 'ratio-tone ' + monitorRatioTone(only) }, '×' + only)
  }
  // 供给还没拉回来时退回站点公布/Key 自带的倍率，总比什么都不显示强
  var rate = group && group.ratio
  if (rate !== null && rate !== undefined && isFinite(Number(rate))) {
    return h('span', { className: 'ratio-tone ' + monitorRatioTone(rate), title: '站点给这个分组公布的倍率' }, '×' + rate)
  }
  return null
}

/** 分组倍率统计：从本站供给聚合（数量 / 统一倍率 / 混合 / 站点值 / 自定义 / 胶囊色） */
function monitorGroupStatsOf(offers, providerId) {
  var list = Array.isArray(offers) ? offers : []
  var byKey = {}
  var order = []
  for (var oi = 0; oi < list.length; oi++) {
    var of = list[oi]
    if (!of || of.providerId !== providerId) continue
    var gname = of.group || ''
    var gst = byKey[gname]
    if (!gst) { gst = byKey[gname] = { name: gname, count: 0, ratios: {}, siteRatios: {}, custom: false, offers: [] }; order.push(gname) }
    gst.count += 1
    gst.offers.push(of)
    if (of.ratio !== null && of.ratio !== undefined) gst.ratios[String(of.ratio)] = true
    if (of.siteRatio !== null && of.siteRatio !== undefined) gst.siteRatios[String(of.siteRatio)] = true
    if (of.ratioSource === 'custom') gst.custom = true
  }
  var out = []
  for (var i = 0; i < order.length; i++) {
    var stt = byKey[order[i]]
    var ratioKeys = Object.keys(stt.ratios)
    var siteKeys = Object.keys(stt.siteRatios)
    // 胶囊要显示「组名 + ×倍率」，所以这里顺手给出 label 与数值倍率：
    // 卡片原先读的是 monitorBuildViews 的 groups（只有 key/label/ratio），拿不到配色与「混合」，
    // 结果胶囊成了「未分组」；统一改读这里。
    var ratioValue = ratioKeys.length === 1
      ? monitorNum(ratioKeys[0])
      : monitorNum(siteKeys.length === 1 ? siteKeys[0] : '')
    out.push({
      key: stt.name || '未分组',
      name: stt.name || '未分组',
      label: stt.name || '未分组',
      ratio: ratioValue,
      count: stt.count,
      uniform: ratioKeys.length === 1 ? ratioKeys[0] : '',
      mixed: ratioKeys.length > 1,
      siteRatio: siteKeys.length === 1 ? siteKeys[0] : '',
      custom: stt.custom,
      chipClass: monitorGroupChipClass(stt.offers),
    })
  }
  return out
}

// ── 拖拽辅助（照网页版：边缘 72px、每次滚 18px）─────────────────────
/** 找最近的可滚动祖先：面板里列表在 .content 里滚，设置页那种不滚的返回 null。 */
function monitorScrollerOf(node) {
  var el = node && node.parentElement
  var doc = currentDoc()
  while (el) {
    var style = null
    try { style = window.getComputedStyle(el) } catch (e) { style = null }
    var oy = style ? style.overflowY : ''
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el
    if (!el.parentElement && doc && doc.scrollingElement) return doc.scrollingElement
    el = el.parentElement
  }
  return doc && doc.scrollingElement ? doc.scrollingElement : null
}

/** 拖动到滚动容器上下沿时自己滚——不滚的话第二页的卡片永远拖不到第一页。 */
function monitorAutoScroll(event) {
  var scroller = monitorScrollerOf(event && event.currentTarget)
  if (!scroller) return
  var box = scroller.getBoundingClientRect()
  var edge = 72
  if (event.clientY < box.top + edge) scroller.scrollTop -= 18
  else if (event.clientY > box.bottom - edge) scroller.scrollTop += 18
}

// ── 站点弹窗（照网页版 #prov-modal：卡片只留摘要，细活都进这个弹窗）────
var MONITOR_MODAL_TITLES = {
  keys: '密钥', groups: '分组与价格', rates: '分组倍率', prices: '价目表', usage: '用量核对',
  settings: '编辑', login: '账号登录', pick: '应用分组', sync: '同步详情',
}

/** 上一次「完整同步」的回执（网页端 syncReports 同款，只在内存里活到下次同步/刷新页面）。
 *  同步是六阶段长跑，用户想知道「到底读到了什么、哪一阶段没读到」，只给一句 toast 不够。 */
var MONITOR_SYNC_REPORTS = {}

function monitorSyncReportSet(providerId, report) {
  if (!providerId || !report) return
  MONITOR_SYNC_REPORTS[String(providerId)] = report
}

function monitorSyncReportOf(providerId) {
  return MONITOR_SYNC_REPORTS[String(providerId)] || null
}

/** 同步详情窗格（照网页版 renderSyncReport）：有回执就逐阶段列，没有回执就退回
 *  站点自述那几项（至少告诉用户上次同步是什么时候、站点叫什么）。 */
function MonitorSyncPane(props) {
  var view = props.view
  var p = view.provider
  var report = monitorSyncReportOf(p.id)
  var rows = []
  function row(label, value, tone) {
    rows.push(h('div', { key: 'r' + rows.length, className: 'keyrow', style: { border: 'none', padding: '2px 0', gap: '8px' } },
      h('span', { style: { color: 'var(--muted)', fontSize: '12px', minWidth: '88px' } }, label),
      h('span', { style: tone ? { color: tone } : null }, value)))
  }
  if (report) {
    var identity = report.identity
    if (identity) {
      row('站点', (identity.siteName || '未命名') + (identity.version ? ' · v' + String(identity.version) : '') + (identity.kind ? ' · ' + identity.kind : ''))
    }
    if (report.pricing) {
      row('价目表', (report.pricing.source || '—') + ' · ' + report.pricing.groups + ' 个分组 · ' + report.pricing.models + ' 条模型倍率')
    }
    if (report.keys) {
      row('令牌', report.keys.existing + ' 把已存在 · 对上 ' + report.keys.matched + ' 把' +
        (report.keys.imported ? ' · 新导入 ' + report.keys.imported + ' 把' : ''))
      if (report.keys.importedKeys && report.keys.importedKeys.length) {
        row('新导入', report.keys.importedKeys.map(function (k) {
          return 'sk-••••' + (k.tail || '????') + (k.name ? '（' + k.name + '）' : '')
        }).join('、'))
      }
    }
    if (report.models) {
      row('模型', '拉到 ' + report.models.fetched + ' 个 · 新增 ' + report.models.added +
        (report.models.pruned ? ' · 下架 ' + report.models.pruned : ''))
    }
    if (report.changes) {
      row('价格', report.changes.offersPriced + ' 条已按分组落价' +
        (report.changes.offersUnpriced ? ' · ' + report.changes.offersUnpriced + ' 条缺基准价，需要手填' : '') +
        ' · 认出 ' + report.changes.groups + ' 个分组')
    }
    if (report.peak && report.peak.checked) {
      var op = report.peak.offpeak || []
      var peakLabel = op.length
        ? '按谷价挂 ' + op.length + ' 条：' + op.slice(0, 3).map(function (x) {
            return (x.group || x.model) + ' ×' + x.factor
          }).join('、') + (op.length > 3 ? ' 等 ' + op.length + ' 条' : '')
        : '没有站点按谷价挂'
      var undCount = (report.peak.undetermined || []).length
      row('峰谷', peakLabel + ' · 按峰价 ' + report.peak.peak + ' 条 · 单档价 ' + Math.max(0, (report.peak.none || 0) - undCount) + ' 条 · 判断不了 ' + undCount + ' 条')
      rows.push(h('p', { key: 'peaktip', className: 'hint' },
        '按站点原价和基准价的两档价比对识别：命中谷价 → 按谷价挂，真实倍率 = 站点倍率 × 2；命中峰价 → 直接乘倍率。官方只有一档价的模型本来就不分峰谷，单档就是对的；只有「官方有两档、站点标价对不上任何一档」才算判断不了。'))
      // 判不了的做成一张卡：面板没有跨页跳转，就写清「缺什么、去哪一页补」。
      var und = report.peak.undetermined || []
      if (und.length) {
        rows.push(h('div', { key: 'pending', className: 'pending-basis' },
          h('div', { className: 'pending-head' }, '待补价 ' + und.length + ' 条 ',
            h('span', { className: 'pending-sub' }, '官方这个模型有两档价，但站点标价对不上任何一档')),
          h('ul', { className: 'pending-list' }, und.slice(0, 5).map(function (x, i) {
            var need = x.needs === 'site-base' ? '站点没给原价' : '站点标价和官方两档都对不上'
            return h('li', { key: 'u' + i, className: 'mono' },
              (x.group || x.model) + ' · ' + x.model, h('span', { className: 'pending-need' }, need))
          }), und.length > 5 ? h('li', { key: 'more' }, '等 ' + und.length + ' 条') : null),
          h('div', { className: 'pending-actions' },
            h('button', {
              type: 'button', className: 'ghost tiny',
              title: '打开这个站的价目表：看倍率、填单价',
              onClick: function () { ctx.openModal(p.id, 'groups') },
            }, '打开价目表'),
            h('span', { className: 'hint', style: { marginLeft: '8px' } },
              '基准价缺谷价的去「基准价」页补上，补完下次同步自动重判。'))))
      }
      // 价格体检：站点价已经写进去了，这里只报「和基准价差多少」
      var diffs = report.priceDiffs || []
      if (diffs.length) {
        rows.push(h('div', { key: 'pricediff', className: 'pending-basis' },
          h('div', { className: 'pending-head' }, '与基准价不一致 ' + diffs.length + ' 条 ',
            h('span', { className: 'pending-sub' }, '站点价已按价目表写入，这里只提示差额')),
          h('ul', { className: 'pending-list' }, diffs.slice(0, 6).map(function (x, i) {
            var sign = x.diffPct > 0 ? '+' : ''
            return h('li', { key: 'd' + i },
              h('b', null, x.model), ' 站内 ¥' + x.siteIn + '/' + x.siteOut +
              ' · 基准 ¥' + x.benchIn + '/' + x.benchOut + (x.offPeakRef ? '（谷价档）' : ''),
              h('span', { className: 'pending-need' }, sign + x.diffPct + '%'))
          }), diffs.length > 6 ? h('li', { key: 'more' }, '等 ' + diffs.length + ' 条') : null),
          h('div', { className: 'pending-actions' },
            h('button', {
              type: 'button', className: 'ghost tiny',
              onClick: function () { ctx.openModal(p.id, 'groups') },
            }, '打开价目表核对'))))
      }
    }
    if (report.balance) {
      row('余额', report.balance.ok
        ? report.balance.remaining + ' ' + (report.balance.currency || '') + (report.balance.via ? '（' + report.balance.via + '）' : '')
        : '读不到：' + (report.balance.reason || ''), report.balance.ok ? null : 'var(--muted)')
    }
    if (report.notes && report.notes.length) row('提示', report.notes.join('；'))
    if (report.errors && report.errors.length) row('没读到的', report.errors.join('；'), 'var(--warn)')
    if (typeof report.elapsedMs === 'number') row('用时', (report.elapsedMs / 1000).toFixed(1) + ' 秒')
  } else {
    if (p.siteName || p.siteVersion) {
      row('站点', (p.siteName || '未命名') + (p.siteVersion ? ' · v' + String(p.siteVersion) : ''))
    }
    if (p.kind) row('系别', p.kind)
    row('上次同步', p.quotaUpdatedAt ? monitorAgo(p.quotaUpdatedAt) : '还没同步过')
    rows.push(h('p', { key: 'tip', className: 'hint' },
      '还没有调用过「完整同步」：点卡片上的「完整同步」跑一次，这里会逐阶段写清读到了什么、哪一阶段没读到。'))
  }
  return h('div', { className: 'keylist' }, rows)
}

/** 价目表 pane（照网页版 renderPriceList）：本站每条供给的倍率 / 输入 / 输出 / 折算后的峰谷价。
 *  为什么要有：判不了峰谷的供给原来只在同步回执里提一句「去填倍率或单价」，
 *  但站点卡上并没有一处能同时看到倍率和落价；这里把两边摊开，改完立刻重算。
 *  判不了的行标「待补」，面板没有跨页跳转，所以只给「去基准价页补谷价」的指引。 */
function MonitorPricesPane(props) {
  var view = props.view
  var ctx = props.ctx
  var state = props.state || {}
  var settings = state.settings || {}
  var p = view.provider
  var mine = (ctx.offers || []).filter(function (o) { return o && o.providerId === p.id })
  var rowOf = {}
  ;(Array.isArray(state.ranked) ? state.ranked : []).forEach(function (g) {
    ;(g.rows || []).forEach(function (r) { if (r && r.offerId) rowOf[r.offerId] = r })
  })

  // 这页自己的保存状态：MonitorView 的 ctx 只有 busy/notify，没有 setBusy/setMsg，
  // 比价页的 pricingSaveOffer 在这里会直接抛 TypeError。
  var savingPair = React.useState('')
  var saving = savingPair[0]
  var setSaving = savingPair[1]
  function saveOffer(offerId, body, okText) {
    if (saving) return
    setSaving(offerId)
    writeOp('PATCH', '/api/offers/' + encodeURIComponent(offerId), body).then(function (res) {
      setSaving('')
      if (res && res.ok) {
        if (typeof ctx.notify === 'function') ctx.notify(okText || '已保存')
        if (typeof ctx.reload === 'function') ctx.reload()
        return
      }
      var err = res && res.error
      var text = err && typeof err === 'object' ? err.message || String(err) : String(err || '未知错误')
      if (typeof ctx.notify === 'function') ctx.notify('保存失败：' + text)
    })
  }

  // 「这几把 Key 所在分组还有哪些模型」——点一下才拉，接口要走令牌、有延迟
  var groupsPair = React.useState(null)
  var groupsState = groupsPair[0]
  var setGroupsState = groupsPair[1]
  var loadGroups = function () {
    setGroupsState({ loading: true })
    // 路径不带前导 /api：fetchJson 会拼成 api/manage-api/<path>，
    // 写成 /api/... 会变成 api/manage-api/api/...（404）。
    fetchJson('providers/' + encodeURIComponent(p.id) + '/price-list')
      .then(function (data) {
        if (data && Array.isArray(data.groups)) setGroupsState({ data: data })
        else setGroupsState({ error: '网关没有返回分组模型清单' })
      })
      .catch(function (err) { setGroupsState({ error: (err && err.message) || String(err) }) })
  }
  function groupSection() {
    if (!groupsState) {
      return h('div', { className: 'row-actions', style: { marginTop: '10px' } },
        h('button', { className: 'ghost tiny', type: 'button', onClick: loadGroups }, '读取价目表'),
        h('span', { className: 'hint' }, '按 Key 所在分组列出全部模型；面板里只读，改价去网页版价目表。'))
    }
    if (groupsState.loading) return h('p', { className: 'hint' }, '读取中…')
    if (groupsState.error) {
      return h('p', { className: 'hint' }, '读不到站点价目表：' + groupsState.error + '。已接入的模型仍可在这里改价。')
    }
    var list = (groupsState.data.groups || []).filter(function (g) { return (g.models || []).length })
    if (!list.length) return h('p', { className: 'hint' }, '站点没有返回这些分组的模型清单。')
    return h('div', { style: { marginTop: '12px' } },
      h('div', { className: 'hint', style: { margin: '0 0 6px' } }, '价格 = 站点原价 × 分组倍率；谷价按官方比例自动算。'),
      list.map(function (g) {
        return h('div', { key: g.group },
          h('div', { className: 'group-title', style: { marginTop: '10px' } },
            g.group,
            h('span', { className: 'hint' }, ' ' + (g.rate == null ? '倍率未知' : '×' + g.rate) + ' · ' + g.models.length + ' 个模型')),
          h('div', { className: 'table-wrap' },
            h('table', null,
              h('thead', null, h('tr', null,
                h('th', null, '模型'), h('th', { className: 'num' }, '输入价'),
                h('th', { className: 'num' }, '输出价'), h('th', { className: 'num' }, '谷价'))),
              h('tbody', null, g.models.map(function (m) {
                var tag = m.ignored
                  ? h('span', { className: 'badge' }, '已忽略')
                  : m.manual ? h('span', { className: 'badge' }, '手填') : null
                var offText = !m.offPeak ? h('span', { className: 'hint' }, '—') : (m.offIn == null && m.offOut == null)
                  ? h('span', { className: 'hint' }, '自动')
                  : (m.offIn == null ? '—' : dispMoney(m.offIn, settings)) + ' / ' + (m.offOut == null ? '—' : dispMoney(m.offOut, settings))
                return h('tr', { key: m.model, className: m.ignored ? 'is-off' : '' },
                  h('td', null, h('span', { className: 'mono' }, m.model), tag),
                  h('td', { className: 'num' }, m.inPrice == null ? '—' : dispMoney(m.inPrice, settings)),
                  h('td', { className: 'num' }, m.outPrice == null ? '—' : dispMoney(m.outPrice, settings)),
                  h('td', { className: 'num' }, offText))
              }))))
        )
      }))
  }

  if (!mine.length) {
    return h('div', null,
      h('p', { className: 'hint' }, '这个站还没有同步到模型。点「完整同步」读一次站点价目表。'),
      groupSection())
  }

  function numInput(offer, field, label) {
    return h('input', {
      key: field,
      type: 'number',
      step: '0.001',
      placeholder: field === 'ratio' ? (offer.siteRatio == null ? '倍率' : String(offer.siteRatio)) : '—',
      defaultValue: offer[field] == null ? '' : offer[field],
      style: { width: '78px' },
      disabled: saving !== '',
      title: field === 'ratio'
        ? '站点公布的倍率（乘在基准价上）；手填单价优先于倍率'
        : label,
      onBlur: function (event) {
        var raw = String(event.target.value == null ? '' : event.target.value).trim()
        var next = raw === '' ? null : Number(raw)
        if (next !== null && !isFinite(next)) return
        var current = offer[field] == null ? null : Number(offer[field])
        if (next === current) return
        saveOffer(offer.id, { [field]: next }, label + '已保存')
      },
    })
  }

  var body = mine.map(function (offer) {
    var row = rowOf[offer.id]
    var factor = row && Number(row.peakFactor) || 1
    // 和比价页「标价折算」同口径：期望口径，不是 25/75 老权重
    var peakCost = row ? pricingExpectedPeak(row) : null
    var offCost = row ? pricingExpectedOff(row) : null
    var peakText = row && peakCost !== null
      ? row.hasOffPeak && offCost !== null
        ? '峰 ' + dispMoney(peakCost, settings)
        : '单档 ' + dispMoney(peakCost, settings)
      : '还没定价'
    var basisText = !row ? '' : row.hasOffPeak ? '峰谷价' : '单档价'
    // 谷价不是输入框：有峰谷的模型按官方比例（多数站 ÷2）自动算
    var offCell = row && row.hasOffPeak && offCost !== null
      ? h('span', { className: 'tail', title: '按基准价的谷/峰比自动算，不用手填' }, '自动 ' + dispMoney(offCost, settings))
      : '—'
    return h('tr', { key: offer.id },
      h('td', null, h('div', { className: 'mono' }, offer.upstreamName || offer.modelKey),
        offer.group ? h('div', { className: 'sub' }, offer.group) : null),
      h('td', { className: 'num' }, numInput(offer, 'ratio', '倍率')),
      h('td', { className: 'num' }, numInput(offer, 'inPrice', '每百万 token。有峰谷的模型填峰价，没峰谷的填唯一价')),
      h('td', { className: 'num' }, numInput(offer, 'outPrice', '每百万 token。有峰谷的模型填峰价，没峰谷的填唯一价')),
      h('td', { className: 'num' }, offCell),
      h('td', null,
        h('div', null, peakText),
        h('div', { className: 'sub' }, basisText + (row && row.peakBasisSource === 'manual' ? ' · 已手动指定' : ''))))
  })

  return h('div', { className: 'keylist', style: { borderTop: '1px solid var(--border)', paddingTop: '8px' } },
    h('div', { className: 'hint', style: { margin: '0 0 8px' } },
      '有峰谷的模型：输入价、输出价填峰价，谷价按官方比例自动算（多数站就是除以 2）；没峰谷的模型填一次价，按单档算。折算综合价按你的真实 token 结构加权，和比价页「标价折算」同一口径。'),
    h('div', { className: 'table-wrap' },
      h('table', null,
        h('thead', null, h('tr', null,
          h('th', null, '上游模型'), h('th', { className: 'num' }, '倍率'),
          h('th', { className: 'num' }, '输入价'), h('th', { className: 'num' }, '输出价'),
          h('th', { className: 'num' }, '谷价'),
          h('th', null, '折算综合价 /M'))),
        h('tbody', null, body))),
    groupSection())
}

function MonitorSiteModal(props) {
  var view = props.view
  var ctx = props.ctx
  var pane = props.pane
  var p = view.provider
  var title = (p.name || p.id) + ' · ' + (MONITOR_MODAL_TITLES[pane] || '详情')

  // Esc 关闭：弹窗是「浮在整页之上」的一层，键盘用户必须能一键退出。
  React.useEffect(function () {
    var doc = currentDoc()
    if (!doc) return
    function onKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        ctx.closeModal()
      }
    }
    doc.addEventListener('keydown', onKey)
    return function () { doc.removeEventListener('keydown', onKey) }
  }, [])

  var body = null
  if (pane === 'keys') body = h(MonitorKeysPane, { view: view, ctx: ctx })
  // 分组与价格 = 网页版 renderSiteGroupList + renderPriceList：先列站点分组（应用/倍率），
  // 再摊开每条供给的价目表。两块原来各占一个按钮，网页版 0.5 已合并。
  else if (pane === 'groups') body = h('div', null,
    h(MonitorGroupPickPane, { providerId: p.id, name: p.name || p.id, ctx: ctx, credentialId: props.credentialId || '', provider: p }),
    h(MonitorRatesPane, { view: view, ctx: ctx }),
    h(MonitorPricesPane, { view: view, ctx: ctx, state: props.state }))
  else if (pane === 'rates') body = h(MonitorRatesPane, { view: view, ctx: ctx })
  else if (pane === 'prices') body = h(MonitorPricesPane, { view: view, ctx: ctx, state: props.state })
  else if (pane === 'usage') body = h(MonitorUsagePane, { view: view, ctx: ctx })
  else if (pane === 'settings') body = h(MonitorSiteForm, { view: view, ctx: ctx })
  else if (pane === 'login') body = h(MonitorLoginForm, { providerId: p.id, name: p.name || p.id, ctx: ctx })
  else if (pane === 'pick') body = h(MonitorGroupPickPane, { providerId: p.id, name: p.name || p.id, ctx: ctx, credentialId: props.credentialId || '', provider: p })
  else if (pane === 'sync') body = h(MonitorSyncPane, { view: view, ctx: ctx })

  return h('div', { className: 'modal', 'data-pane': pane, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { className: 'modal-backdrop', onClick: function () { ctx.closeModal() } }),
    h('div', { className: 'modal-panel' },
      h('div', { className: 'modal-head' },
        h('h3', null, title),
        h('button', {
          type: 'button', className: 'icon-btn', title: '关闭（Esc）', 'aria-label': '关闭',
          onClick: function () { ctx.closeModal() },
        }, Icon('x', { size: 14 }))),
      h('div', { className: 'modal-body' }, body)))
}

/** 弹窗用的表单输入（受控），统一样式：label + input 一行。 */
function monitorField(label, child, hint) {
  return h('div', { className: 'detail-line', style: { display: 'block', marginBottom: '10px' } },
    h('div', { className: 'dim', style: { marginBottom: '4px' } }, label),
    child,
    hint ? h('div', { className: 'hint', style: { margin: '4px 0 0' } }, hint) : null)
}

/** 密钥 pane：看现有 Key + 添加 Key（网页版同款：标签 / 密钥 / 分组） */
function MonitorKeysPane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var list = Array.isArray(view.credentials) ? view.credentials : []
  var labelPair = React.useState('')
  var secretPair = React.useState('')
  var groupPair = React.useState('')
  var busyPair = React.useState(false)
  var errPair = React.useState('')
  var label = labelPair[0]
  var secret = secretPair[0]
  var group = groupPair[0]
  var busy = busyPair[0]
  var err = errPair[0]
  var p = view.provider
  var offersOf = function (credentialId) {
    var all = (ctx.offers || []).filter(function (o) { return o && o.providerId === id })
    if (!credentialId) return all
    return all.filter(function (o) { return o.credentialId === credentialId })
  }
  // API 端点是整站一份（所有 Key 共用），网页版把这条放在 Key 列表顶上单独保存。
  var basePair = React.useState(p.baseUrl || '')
  var base = basePair[0]
  var baseBusyPair = React.useState(false)
  var baseBusy = baseBusyPair[0]

  function saveBase() {
    if (baseBusy) return
    var next = String(base || '').trim()
    if (next === String(p.baseUrl || '').trim()) { ctx.notify('API 端点没有变化'); return }
    baseBusyPair[1](true)
    writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { baseUrl: next }).then(function (res) {
      baseBusyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('保存 API 端点失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      ctx.notify('API 端点已保存')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      baseBusyPair[1](false)
      errPair[1]('保存 API 端点失败：' + ((error && error.message) || String(error)))
    })
  }

  function add() {
    if (busy) return
    if (!String(secret || '').trim()) { errPair[1]('密钥不能为空'); return }
    errPair[1]('')
    busyPair[1](true)
    writeOp('POST', '/api/credentials', {
      providerId: id,
      label: String(label || '').trim() || undefined,
      secret: String(secret || '').trim(),
      group: String(group || '').trim() || undefined,
    }).then(function (res) {
      busyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('添加失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      secretPair[1]('')
      ctx.notify('Key 已添加')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      busyPair[1](false)
      errPair[1]('添加失败：' + ((error && error.message) || String(error)))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'keys' },
    // 网页版把 API 端点放在 Key 列表顶上：整站一份，所有 Key 共用。
    h('div', { className: 'keyrow', style: { borderBottom: '1px solid var(--border)', paddingBottom: '8px', marginBottom: '2px', gap: '8px' } },
      h('span', { className: 'dim', style: { minWidth: '64px' } }, 'API 端点'),
      h('input', {
        type: 'text', placeholder: 'https://api.example.com/v1', value: base, disabled: baseBusy,
        title: '程序真正请求的地址，整站共用一份；没写 /v1 会自动补',
        style: { flex: 1, minWidth: '220px' },
        onChange: function (event) { basePair[1](event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') saveBase() },
      }),
      h('button', { type: 'button', className: 'ghost tiny', disabled: baseBusy, onClick: saveBase },
        baseBusy ? '保存中…' : '保存')),
    h('p', { className: 'hint', style: { margin: '0 0 6px' } }, '整站填一次即可，所有 Key 共用。'),
    h('h4', null, '已有 Key · ' + list.length + ' 把'),
    list.length === 0
      ? h('p', { className: 'dim' }, '还没有 Key，加一个才能拉模型。')
      : h('div', { className: 'keylist' }, list.map(function (c) {
          return h('div', { key: c.id, className: 'detail-line', style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h('b', null, c.label || '默认'),
            h('span', { className: 'dim' }, '尾号 ' + (c.tail || '----')),
            // 这把 Key 属于哪个分组：点一下就能换（会顺手把倍率填好），和网页版的胶囊同一个意思。
            h('button', {
              type: 'button', className: 'ghost tiny group-chip ' + monitorGroupChipClass(
                (ctx.offers || []).filter(function (o) { return o && o.credentialId === c.id })),
              title: c.group ? '这把 Key 属于这个分组，点这里换' : '还没选分组，点这里选（会顺便把倍率填好）',
              onClick: function () { ctx.openModal(id, 'pick', { credentialId: c.id }) },
            }, c.group ? '分组 · ' + c.group : '选分组'),
            h('span', { className: 'dim' }, offersOf(c.id).length + ' 个模型'),
            h('span', { className: 'grow' }),
            h('button', {
              type: 'button', className: 'ghost tiny', title: '删除这把 Key',
              onClick: function () {
                var run = function () {
                  ctx.run('delkey:' + c.id, 'Key 已删除', function () {
                    return writeOp('DELETE', '/api/credentials/' + encodeURIComponent(c.id))
                  })
                }
                if (typeof ctx.askConfirm !== 'function' || ctx.askConfirm('删除 Key「' + (c.label || '默认') + '」？对应的模型供给会一起消失。', run)) run()
              },
            }, '删除'))
        })),
    h('h4', null, '添加 Key'),
    monitorField('标签', h('input', {
      type: 'text', placeholder: '例如：主账号 / 测试', value: label, disabled: busy,
      onChange: function (event) { labelPair[1](event.target.value) },
    })),
    monitorField('密钥', h('input', {
      type: 'password', placeholder: '站点后台里生成的那串 sk-…', value: secret, disabled: busy,
      onChange: function (event) { secretPair[1](event.target.value) },
      onKeyDown: function (event) { if (event.key === 'Enter') add() },
    })),
    monitorField('分组（可空）', h('input', {
      type: 'text', placeholder: '这串 Key 实际购买的分组', value: group, disabled: busy,
      onChange: function (event) { groupPair[1](event.target.value) },
    })),
    err ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, err) : null,
    h('button', { type: 'button', className: 'primary tiny', disabled: busy, onClick: add },
      busy ? '添加中…' : '添加这把 Key'),
    p.hasAdminToken ? null : h('p', { className: 'hint', style: { marginTop: '8px', lineHeight: 1.7 } },
      '还没有站点登录态：余额、公告、分组识别都用不了。点上面的「账号登录」，之后自动续期。'))
}

/** 分组倍率 pane：站点公布倍率 + 自定义倍率输入 + 全部恢复 */
function MonitorRatesPane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var stats = monitorGroupStatsOf(ctx.offers || [], id)
  // 「重新读取」= 从站点重新识别分组（0.5 把原来的「整理分组」并进来了）：
  // 读回来的分组直接落到这把 Key 上，倍率也会一起填好。
  var reread = h('button', {
    type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '',
    title: '从站点读分组，选你买的那个，倍率自动填到下面所有模型',
    onClick: function () { ctx.openModal(id, 'pick') },
  }, '重新读取')
  return h('div', { className: 'prov-detail', 'data-pane': 'rates' },
    h('div', { className: 'prov-groups' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
        h('div', { className: 'k', style: { margin: 0 } }, '改输入框 = 自定义倍率，站点原始值不受影响'),
        reread),
      stats.length === 0
        ? h('span', { className: 'hint', style: { margin: 0 } }, '还没有读到分组倍率。点「重新读取」从站点读一次，或在下面手动填。')
        : stats.map(function (st) { return monitorGroupRow(st, id, ctx) }),
      h('div', { style: { marginTop: '8px', display: 'flex', gap: '8px' } },
        h('button', {
          type: 'button', className: 'ghost tiny', disabled: ctx.busy !== '',
          title: '把这个站所有自定义倍率改回站点公布的值',
          onClick: function () {
            var run = function () {
              ctx.run('restore:' + id, '已全部恢复为站点值', function () {
                return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/restore-ratio', {})
              })
            }
            if (typeof ctx.askConfirm !== 'function' || ctx.askConfirm('把这个站所有自定义倍率改回站点公布的值？', run)) run()
          },
        }, '全部恢复为站点值'))))
}

/** 用量核对 pane：估算 / 站点账单 / 抽样对账（照网页版 renderUsageCheck 的口径） */

// 站点上报的 prompt_tokens 含缓存命中部分，直接和「按请求体数的全文」比会虚高
// （实测同一批请求缓存占 99% 时会显示 +100%，其实是站点按缓存价少收了）。
// 真正可比的是「上报 − 缓存」，短请求（<800 token）按比例放大的误差毫无意义，一律不判定。
// 用量核对回执只活在前端（daemon 不落盘），按 providerId 缓存在模块作用域：
// 关掉弹窗再打开还能看到上次结果，和网页版 usageCheckResults 一个思路。
var MONITOR_USAGE_CHECKS = {}

// 站点上报的 prompt_tokens 含缓存命中部分，直接和「按请求体数的全文」比会虚高。
var MONITOR_USAGE_MIN_TOKENS = 800

function monitorUsageNet(sample) {
  if (!sample || typeof sample.reported !== 'number') return null
  var cached = typeof sample.reportedCached === 'number' ? sample.reportedCached : 0
  return Math.max(0, sample.reported - cached)
}

function monitorUsagePct(net, local) {
  if (!local || net === null) return ''
  if (local < MONITOR_USAGE_MIN_TOKENS) return '样本太小'
  var diff = (net / local - 1) * 100
  return (diff > 0 ? '+' : '') + diff.toFixed(0) + '%'
}

function monitorUsageTone(net, local) {
  if (!local || net === null || local < MONITOR_USAGE_MIN_TOKENS) return ''
  var ratio = net / local
  return ratio > 2 ? 'danger' : ratio > 1.5 ? 'warn' : ''
}

/** 用量核对 pane：估算 / 站点账单 / 抽样对账（照网页版 renderUsageCheck 的口径） */
function MonitorUsagePane(props) {
  var view = props.view
  var ctx = props.ctx
  var id = view.provider.id
  var pair = React.useState(MONITOR_USAGE_CHECKS[id] || null)
  var check = pair[0]
  var setCheck = pair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]

  function money(value) {
    var n = Number(value)
    if (value === null || value === undefined || !isFinite(n)) return '—'
    return fmtMoney(dispPrice(n))
  }

  function errText(error) {
    return error && typeof error === 'object' && error.message ? error.message : String(error || '未知错误')
  }

  function refresh() {
    if (busy) return
    setBusy(true)
    writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/usage-check', {}).then(function (res) {
      setBusy(false)
      if (!res || res.ok === false) {
        // 失败也把弹窗撑住，否则用户点了就是「什么都没发生」。
        var failed = { error: errText(res && res.error), estimate: {}, raw: null }
        MONITOR_USAGE_CHECKS[id] = failed
        setCheck(failed)
        ctx.notify('没拉到站方数据：' + failed.error)
        return
      }
      var body = (res.summary && res.summary.usageCheck) || null
      MONITOR_USAGE_CHECKS[id] = body || { estimate: {}, raw: null }
      setCheck(MONITOR_USAGE_CHECKS[id])
      ctx.notify('已拉取站方数据')
    }).catch(function (error) {
      setBusy(false)
      var failed = { error: errText(error), estimate: {}, raw: null }
      MONITOR_USAGE_CHECKS[id] = failed
      setCheck(failed)
      ctx.notify('没拉到站方数据：' + failed.error)
    })
  }

  // 网页版是「点按钮 → 先拉数据 → 再开面板」；这里面板先开、进来立刻拉一次，
  // 已有缓存就不重拉（想重新对账点「重新核对」）。
  React.useEffect(function () {
    if (!MONITOR_USAGE_CHECKS[id]) refresh()
  }, [id])

  var est = (check && check.estimate) || {}
  var verify = (check && check.verify) || {}
  var site = verify.site || null
  var samples = Array.isArray(verify.samples) ? verify.samples : []
  var comparable = samples.filter(function (x) { return typeof x.local === 'number' && x.local > 0 })
  var suspicious = samples.filter(function (x) { return x.suspicious })
  var sampleRows = comparable.slice(0, 8)

  var head = check
    ? h('div', { className: 'keyrow', style: { border: 'none', paddingBottom: '4px' } },
        h('span', { className: 'dim' }, '扣费核验'),
        h('span', { className: 'grow' }),
        suspicious.length
          ? h('span', { className: 'badge danger' }, suspicious.length + ' 条上报异常')
          : comparable.length
            ? h('span', { className: 'badge ok' }, '样本正常')
            : h('span', { className: 'badge' }, '还没有样本'))
    : null

  var estimateBlock = check
    ? h('div', { style: { fontSize: '12px', lineHeight: 1.9, padding: '2px 0 4px' } },
        h('div', null,
          '我们记录的网关用量：', h('b', null, money(est.cost)),
          h('span', { className: 'dim' },
            '（' + (est.requests || 0) + ' 次 · 输入 ' + monitorTokens(est.input || 0) + ' / 输出 ' + monitorTokens(est.output || 0) + '）')),
        site
          ? h('div', { className: 'dim' },
              '站点全站账单：', h('b', null, site.actualCost === null || site.actualCost === undefined ? '—' : money(site.actualCost * (typeof rateCny === 'function' ? rateCny() : 1))),
              '（' + (site.requests === null || site.requests === undefined ? '—' : site.requests) + ' 次请求）')
          : null)
    : null

  var compareHint = site
    ? h('p', { className: 'hint', style: { margin: '2px 0 6px', lineHeight: 1.7 } },
        '两个数不是一回事，不该相等：上面只算经过网关的业务请求，且单价用本地存的、token 靠上游上报（上游不返回 usage 时只能记 0）；',
        '下面含探针自检（每个模型每次 5 个请求，真实扣费）和其他未经网关的调用，且每个数字都是站点自己算的。对账请看下面的单价与样本，不要拿两个总额相减。')
    : null

  var sampleTable = sampleRows.length
    ? h('table', { className: 'mini-table', style: { marginTop: '6px' } },
        h('thead', null, h('tr', null,
          h('th', null, '时间'), h('th', null, '模型'),
          h('th', { className: 'num' }, '本地估算'), h('th', { className: 'num' }, '站点上报'),
          h('th', { className: 'num' }, '其中缓存'), h('th', { className: 'num' }, '差值'))),
        h('tbody', null, sampleRows.map(function (x, index) {
          var net = monitorUsageNet(x)
          var cached = typeof x.reportedCached === 'number' ? x.reportedCached : 0
          return h('tr', { key: 'u' + index + (x.at || '') },
            h('td', { className: 'mono', style: { fontSize: '11px' } }, monitorStamp(x.at) || '—'),
            h('td', { className: 'mono', style: { fontSize: '11px' } }, x.modelKey || '—'),
            h('td', { className: 'num' }, x.local === null ? '—' : monitorTokens(x.local)),
            h('td', { className: 'num' }, x.reported === null ? '—' : monitorTokens(x.reported)),
            h('td', { className: 'num dim' }, cached ? monitorTokens(cached) : '—'),
            h('td', { className: 'num ' + monitorUsageTone(net, x.local) }, monitorUsagePct(net, x.local) || '—'))
        })))
    : h('p', { className: 'hint', style: { padding: '2px 0 6px' } },
        '还没有样本：网关转发 20 次成功请求后会开始抽样。')

  var sampleHint = sampleRows.length
    ? h('p', { className: 'hint', style: { margin: '6px 0 0', lineHeight: 1.7 } },
        '本地估算 = 按请求体重新数的 token；站点上报 = 上游返回的 prompt_tokens（含命中缓存的部分）。',
        '「差值」比较的是「上报 − 缓存」与本地估算：缓存命中率高时这会是很大的负数，因为本地按全文数、而站点只对未命中的部分收全价——负数才是正常，明显为正才说明站点多算了输入。少于 800 token 的短请求不判定（启发式误差太大）。')
    : null

  var rawBlock = check && check.raw !== undefined && check.raw !== null
    ? h('details', { style: { marginTop: '8px' } },
        h('summary', { style: { cursor: 'pointer', fontSize: '11px', color: 'var(--faint)' } }, '站点原始返回'),
        h('pre', { className: 'raw-box' }, JSON.stringify(check.raw, null, 2)))
    : null

  return h('div', { className: 'prov-detail', 'data-pane': 'usage' },
    h('p', { className: 'hint', style: { margin: '0 0 6px' } },
      '用管理令牌拉站方用量，和我们的估算对一遍账；这个结果不落盘，只在当前面板里有效。'),
    check && check.error ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, '没拉到站方数据：' + check.error) : null,
    head,
    estimateBlock,
    compareHint,
    check ? [sampleTable, sampleHint, rawBlock] : null,
    h('div', { style: { marginTop: '10px' } },
      h('button', {
        type: 'button', className: 'primary tiny', disabled: busy,
        onClick: refresh,
      }, busy ? '核对中…' : (check ? '重新核对' : '开始核对'))))
}


/** 编辑 pane：名称 / 网站地址 / API 端点 / 备注（网页版 [data-pane=settings] 同款四栏） */
function MonitorSiteForm(props) {
  var view = props.view
  var ctx = props.ctx
  var p = view.provider
  var id = p.id
  var namePair = React.useState(p.name || '')
  var sitePair = React.useState(p.siteUrl || '')
  var basePair = React.useState(p.baseUrl || '')
  var notePair = React.useState(p.note || '')
  var errPair = React.useState('')
  var busyPair = React.useState(false)
  var name = namePair[0]
  var site = sitePair[0]
  var base = basePair[0]
  var note = notePair[0]
  var busy = busyPair[0]

  function save() {
    if (busy) return
    if (!String(name || '').trim()) { errPair[1]('名称不能为空'); return }
    errPair[1]('')
    busyPair[1](true)
    writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), {
      name: String(name || '').trim(),
      siteUrl: String(site || '').trim(),
      baseUrl: String(base || '').trim(),
      note: String(note || '').trim(),
    }).then(function (res) {
      busyPair[1](false)
      if (!res || res.ok === false) {
        errPair[1]('保存失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误'))
        return
      }
      ctx.notify('站点信息已保存')
      if (typeof ctx.reload === 'function') ctx.reload()
    }).catch(function (error) {
      busyPair[1](false)
      errPair[1]('保存失败：' + ((error && error.message) || String(error)))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'settings' },
    h('h4', null, '站点信息'),
    monitorField('名称', h('input', { type: 'text', value: name, disabled: busy, onChange: function (e) { namePair[1](e.target.value) } })),
    monitorField('网站地址', h('input', { type: 'text', placeholder: 'https://站点首页', value: site, disabled: busy, onChange: function (e) { sitePair[1](e.target.value) } })),
    monitorField('API 端点', h('input', { type: 'text', placeholder: 'https://站点/v1', value: base, disabled: busy, onChange: function (e) { basePair[1](e.target.value) } })),
    monitorField('备注', h('input', { type: 'text', placeholder: '给自己看的', value: note, disabled: busy, onChange: function (e) { notePair[1](e.target.value) } })),
    // 网页版这句提示挺关键：两个地址经常被填反（后台在 /dashboard，API 在 /v1）。
    h('p', { className: 'hint', style: { margin: '0 0 10px', lineHeight: 1.7 } },
      '网站地址是卡片上「打开站点」跳的页面；API 端点是程序请求的地址。'),
    errPair[0] ? h('p', { className: 'hint', style: { color: 'var(--warn, #b45309)' } }, errPair[0]) : null,
    h('button', { type: 'button', className: 'primary tiny', disabled: busy, onClick: save }, busy ? '保存中…' : '保存'))
}

function monitorSiteCard(view, ctx) {
  var p = view.provider
  var id = p.id
  var name = p.name || p.id
  var modalPane = ctx.modal && ctx.modal.id === id ? ctx.modal.pane : ''
  var expanded = !!ctx.groupOpen[id]
  // 分组倍率统计：从本站供给聚合（数量 / 统一倍率 / 混合 / 站点值 / 自定义 / 胶囊配色）
  // 这是「落价分组」，给分组倍率窗格与按组统计用，不从它推卡片上的分组数。
  var groups = monitorGroupStatsOf(ctx.offers || [], id)
  // 卡片上显示的分组：按 Key 统计（daemon 0.4 起的单一真源），空分组不计数、不显示「默认分组」
  var keyGroups = monitorKeyGroupsOf(view, p)
  var moreGroups = Math.max(0, keyGroups.length - 6)
  var hasToken = !!p.hasAdminToken
  var tokenBroken = p.tokenStatus === 'invalid'
  var openUrl = p.siteUrl || p.baseUrl || ''
  var kindLabel = KIND_LABEL[p.kind] || (p.kind === 'relay' ? '中转' : '')
  var freeCount = Array.isArray(p.freeModels) ? p.freeModels.length : 0
  var busyHere = String(ctx.busy || '').indexOf(id) >= 0
  var limit = ctx.limit

  function iconBtn(key, cls, title, icon, handler, extra) {
    var props = { key: key, type: 'button', className: 'icon-btn ' + cls, title: title, disabled: busyHere, onClick: handler }
    // 图标按钮没有文字，读屏只能靠 aria-label；extra 用来补 aria-* 或改 className。
    Object.keys(extra || {}).forEach(function (k) { props[k] = extra[k] })
    return h('button', props, icon)
  }

  function act(key, icon, label, tip, handler, on) {
    return h('button', {
      key: key, type: 'button', className: on ? 'primary' : '', title: tip || label,
      disabled: busyHere && !on, onClick: handler,
    }, icon, label)
  }

  function actPost(key, icon, label, tip, path, okText) {
    return act(key, icon, label, tip, function () {
      ctx.run(key + ':' + id, okText, function () {
        return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + path, {})
      })
    })
  }

  function confirmThen(text, okText, fn) {
    // 宿主渲染层里 window.confirm 不弹（会被吞掉），改用面板自己的确认条：
    // 先把动作挂起来，用户点「确认」才真的执行。
    if (typeof ctx.askConfirm !== 'function') {
      ctx.run('del:' + id, okText, fn)
      return
    }
    if (!ctx.askConfirm(text, function () { ctx.run('del:' + id, okText, fn) })) return
    ctx.run('del:' + id, okText, fn)
  }

  var balanceTitle = monitorNum(p.quotaRemaining) === null
    ? '还没有余额数据：需要站点后台令牌'
    : '原始币种 ' + String(p.currency || 'USD') + ' ' + Number(p.quotaRemaining).toFixed(3) + '，按汇率折算成人民币'

  // 状态徽章：口径照网页版 balanceBadge——阈值 >0 且余额 ≤0 是红色「低于阈值」（真没钱了），
  // ≤阈值 才是黄色；阈值关掉（0）时一律「正常」。旧版只有 warn 一档，没钱和有余额都显示黄色。
  var statusNode
  if (view.cny === null) statusNode = h('span', { className: 'badge' }, '无数据')
  else if (limit !== null && limit > 0 && view.cny <= 0) statusNode = h('span', { className: 'badge danger' }, '低于阈值')
  else if (limit !== null && limit > 0 && view.cny <= limit) statusNode = h('span', { className: 'badge warn' }, '低于阈值')
  else statusNode = h('span', { className: 'badge ok' }, '正常')

  // 分组统计已在函数开头算好（同一份数据，胶囊与倍率弹窗共用）
  var groupStats = groups


  var dragging = ctx.drag && ctx.drag.id === id
  var over = ctx.drag && ctx.drag.over === id && ctx.drag.id !== id

  return h('div', {
    key: id,
    className: 'card prov-card' + (p.paused ? ' is-paused' : '') + (dragging ? ' dragging' : '') +
      (over ? (ctx.drag.after ? ' drop-after' : ' drop-before') : ''),
    'data-provider': id, 'data-has-token': hasToken ? '1' : '0',
    onDragOver: function (event) {
      if (!ctx.drag || !ctx.drag.id || ctx.drag.id === id) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      // 拖到滚动容器上下沿时自己滚：浏览器原生自动滚动不认页签里的滚动盒
      if (ctx.autoScroll) ctx.autoScroll(event)
      var rect = event.currentTarget.getBoundingClientRect()
      var after = event.clientY > rect.top + rect.height / 2
      if (ctx.drag.over !== id || ctx.drag.after !== after) ctx.hoverDrag(id, after)
    },
    onDrop: function (event) {
      if (!ctx.drag || !ctx.drag.id) return
      event.preventDefault()
      ctx.dropOn(id)
    },
  },
    h('div', { className: 'prov-head' },
      h('div', { className: 'prov-id' },
        monitorLoginDot(p),
        h('b', { title: name }, name),
        openUrl ? h('a', {
          className: 'icon-btn prov-open', href: openUrl, target: '_blank', rel: 'noopener noreferrer', title: '打开站点后台',
          onClick: function (e) { e.stopPropagation() },
        }, Icon('external', { size: 13 })) : null,
        kindLabel ? h('span', {
          className: 'badge ' + (p.kind === 'vendor' ? 'kindchip-vendor' : 'kindchip-relay'),
          title: p.kindSource === 'manual' ? '系别由用户手动设置' : '系别由添加站点/登录时自动探测得出',
        }, kindLabel) : null,
        freeCount > 0 ? h('span', {
          className: 'badge prov-free',
          title: '免费模型：' + (p.freeModels || []).join('、'),
        }, Icon('gift', { size: 11 }), '免费 ' + freeCount) : null,
        p.paused ? h('span', { className: 'badge warn' }, '已暂停') : null),
      h('div', { className: 'prov-head-right' },
        h('span', { className: 'hint', title: p.quotaUpdatedAt || '还没同步过' }, monitorAgo(p.quotaUpdatedAt) || '还没同步过'),
        // 拖动手柄：只认这一颗「名次」，整卡可拖会让选文字、点按钮都变别扭（网页版同款）。
        // 键盘留一条路：聚焦后 ↑/↓ 与相邻站点换位。
        h('button', {
          type: 'button', className: 'prov-pri', draggable: true,
          title: '按住拖动这张卡片调整顺序（聚焦后也可用 ↑ / ↓）',
          style: { border: 'none' },
          onDragStart: function (event) {
            if (event.dataTransfer) {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', id)
            }
            ctx.startDrag(id)
          },
          onDragEnd: function () { ctx.endDrag() },
          onKeyDown: function (event) {
            if (event.key === 'ArrowUp') { event.preventDefault(); ctx.moveProvider(id, -1) }
            else if (event.key === 'ArrowDown') { event.preventDefault(); ctx.moveProvider(id, 1) }
          },
        },
          h('span', { className: 'prov-pri-no' }, view.rank || ''),
          h('span', { className: 'prov-pri-grip' }, Icon('grip', { size: 12 }))),
        iconBtn('edit', 'prov-edit', '编辑站点信息：名称、网站地址、API 端点、备注', Icon('edit', { size: 13 }), function () {
          ctx.openModal(id, 'settings')
        }),
        // 这颗按钮是开关，但图标必须跟着状态换（⏸ → ▶），标题/读屏文案说「点下去会发生什么」，
        // 提示里写清暂停到底停了哪些事（网页版 toast 同款口径）。
        iconBtn('pause', 'prov-pause' + (p.paused ? ' is-off' : ''),
          p.paused ? '恢复监控：重新接请求、跑探针、进比价' : '暂停监控：不接新请求、不探针、不进比价',
          p.paused ? monitorPlayIcon(13) : monitorPauseIcon(13),
          function () {
            ctx.run((p.paused ? 'resume:' : 'pause:') + id,
              p.paused ? '「' + name + '」已恢复：重新接请求、跑探针、进比价'
                : '「' + name + '」已暂停：不进比价、决策、探针和同步，随时可恢复',
              function () {
                return writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { paused: !p.paused })
              })
          },
          // 标签本身跟着状态走（暂停监控 / 恢复监控），按 WAI-ARIA 就不该再加 aria-pressed，否则读屏会念成「恢复监控，未按下」。
          { 'aria-label': (p.paused ? '恢复监控：' : '暂停监控：') + name }),
        iconBtn('del', 'prov-del-icon', '删除站点', Icon('trash', { size: 13 }), function () {
          confirmThen('删除站点「' + name + '」？它的 Key 和模型列表会一起删掉，这个操作不能撤销。', '站点已删除', function () {
            return writeOp('DELETE', '/api/providers/' + encodeURIComponent(id))
          })
        }))),
    h('div', { className: 'prov-tiles' },
      h('div', null, h('div', { className: 'k' }, '余额'), h('b', { title: balanceTitle }, view.cny === null ? '—' : monitorMoney(view.cny))),
      h('div', null, h('div', { className: 'k' }, '已定价'), h('b', null, view.priced, h('span', { className: 'of' }, '/ ' + view.total))),
      h('div', null, h('div', { className: 'k' }, 'Key'), h('b', null, view.credentials.length, h('span', { className: 'of' }, '把')))),
    // 三格一行（网页端同款）：阈值·状态 / 充值汇率 / 自动续期。
    // 手填令牌在 0.5 已下线：登录态统一走「账号登录 / 导入登录态」，由刷新令牌自动续期，
    // 所以第三格只留「自动续期」瓦片：状态徽章 + 续期说明 + 一个动作。
    h('div', { className: 'prov-tiles prov-tiles--3' },
      h('div', null, h('div', { className: 'k' }, '阈值 · 状态'),
        h('b', null,
          limit !== null && limit > 0 ? h('span', { className: 'hint', style: { margin: '0 4px 0 0' } }, monitorMoney(limit) + ' · ') : null,
          statusNode)),
      h('div', null, h('div', { className: 'k' }, '充值汇率'), h('input', {
        className: 'unit-price', type: 'number', step: '0.0001', min: '0',
        placeholder: p.currency === 'CNY' ? '1' : String(ctx.fx || ''),
        defaultValue: monitorNum(p.unitPrice) === null ? '' : String(p.unitPrice),
        title: '1 个站点货币单位值多少人民币，回车或失焦保存',
        onKeyDown: function (e) { if (e.key === 'Enter') e.target.blur() },
        onBlur: function (event) {
          var raw = String(event.target.value || '').trim()
          var next = raw === '' ? null : monitorNum(raw)
          if (raw !== '' && (next === null || next <= 0)) {
            ctx.notify('充值汇率要是正数')
            event.target.value = monitorNum(p.unitPrice) === null ? '' : String(p.unitPrice)
            return
          }
          if (next === monitorNum(p.unitPrice)) return
          ctx.run('unit:' + id, '充值汇率已保存', function () {
            return writeOp('PATCH', '/api/providers/' + encodeURIComponent(id), { unitPrice: next })
          })
        },
      })),
      h('div', null, monitorRenewalTile(p, ctx))),
    keyGroups.length ? h('div', { className: 'prov-groups' },
      // 「N 个分组」右边给一个独立的收起/展开小按钮（网页版把「收起/还有 N 个」做成第 7 个胶囊，
      // 用户要的是标题旁的独立按钮，不再挤在胶囊流里）。
      h('span', { className: 'k', style: { display: 'flex', alignItems: 'center', gap: '6px' } },
        keyGroups.length + ' 个分组',
        keyGroups.length > 6 ? h('button', {
          type: 'button', className: 'ghost tiny',
          title: expanded ? '只显示前 6 个分组' : '展开全部 ' + keyGroups.length + ' 个分组',
          onClick: function () { ctx.toggleGroups(id) },
        }, expanded ? '收起' : '展开') : null),
      h('div', { className: 'prov-group-chips' },
        (expanded ? keyGroups : keyGroups.slice(0, 6)).map(function (g) {
          // 与网页版一致：名字单独一层 .chip-name（CSS 只截断这一层，倍率标签永远可见），
          // 底色按「本站这个分组下全部供给」聚合（groupChipOf 同款），标签用 g.tag。
          var chipOffers = (ctx.offers || []).filter(function (o) {
            return o && String(o.group || '') === String(g.name || '') &&
              (o.providerId === p.id || (!o.providerId && (view.groups || []).some(function (r) { return r.label === g.name })))
          })
          var chipClass = monitorGroupChipClass(chipOffers)
          var tag = monitorGroupChipTag(chipOffers, g)
          return h('span', {
            key: 'grp' + g.key,
            className: 'group-chip' + (chipClass ? ' ' + chipClass : ''),
            title: g.name || '未分组',
          },
            h('span', {
              className: 'chip-name group-name',
              title: g.label || g.name || '未分组',
              // CSS 里 .chip-name 已经写了截断（--gn-max:112px），这里再写一遍内联兜底：
              // 宿主注入的主题偶尔会被面板自己的样式盖掉，名字撑满整行比不显示更难看。
              style: { display: 'inline-block', verticalAlign: 'bottom', maxWidth: '112px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            }, g.name || '未分组'),
            tag)
        }),
        expanded && moreGroups > 0 ? h('span', { className: 'group-chip group-more', style: { cursor: 'default' } }, '还有 ' + moreGroups + ' 个') : null)) : null,
    h('div', { className: 'prov-actions' },
      act('login', monitorLoginIcon(14), '账号登录', '用站点后台账号密码登录，自动获取令牌并识别系别', function () { ctx.openModal(id, 'login') }, modalPane === 'login'),
      // 「应用分组」「查余额」「整理分组」在 0.5 都并进上面两个动作（网页端同款口径）：
      // 完整同步会把分组倍率落好、余额读回来，分组倍率窗格里也能「重新读取」。
      // 一键同步 = daemon 0.4 的完整同步六阶段（站点自述/价目表/令牌/模型/落价/余额）。
      // 没有后台令牌的站会跳过令牌阶段，其余照跑——它本来就拿不到那块数据。超时给足 120s：
      // 六阶段里要连站点拉 channels/广场，比只拉模型列表慢一个量级。
      act('sync', Icon('refresh', { size: 14 }), '完整同步', '站点自述、价目表、令牌、模型、落价口径、余额一次跑完（比只拉模型列表全得多）', function () {
        ctx.run('sync:' + id, '已完整同步「' + name + '」', function () {
          return writeOp('POST', '/api/providers/' + encodeURIComponent(id) + '/full-sync', {}).then(function (res) {
            // 同步回执留着给「同步详情」看：这一次到底读到了什么、哪一阶段没读到。
            if (res && res.ok && res.summary && res.summary.fullSync) monitorSyncReportSet(id, res.summary.fullSync)
            return res
          })
        })
      }),
      act('syncPane', Icon('layers', { size: 14 }), '同步详情', '上一次完整同步读到了什么：站点自述、价目表、令牌、模型、落价、余额', function () { ctx.openModal(id, 'sync') }, modalPane === 'sync'),
      act('keys', Icon('key', { size: 14 }), '密钥', '查看这个站的 Key', function () { ctx.openModal(id, 'keys') }, modalPane === 'keys'),
      // 「分组与价格」：网页版 0.5 把「分组倍率」和「价目表」两块并成了一个面板，
      // 这里跟同一口径——一个入口里先列站点分组，再摊开每条供给的倍率与峰谷价。
      act('groups', Icon('columns', { size: 14 }), '分组与价格', '站点分组 + 每个模型的单价：点分组名就切过去，价格和倍率立刻重算；倍率是「单价 ÷ 基准价」算出来的，不读站点填的', function () { ctx.openModal(id, 'groups') }, modalPane === 'groups'),
      act('usage', Icon('receipt', { size: 14 }), '用量核对', '核对站点侧用量与实际消耗', function () { ctx.openModal(id, 'usage') }, modalPane === 'usage'),
      h('button', {
        key: 'export', type: 'button', disabled: true,
        title: '宿主白名单没开放导出接口，先备份 daemon 的 data 目录',
      }, monitorDownloadIcon(14), '导出配置')))
}

/** 站点卡上的「自动续期」瓦片（照网页版 renewalTile，0.5 口径）：
 *  一条徽章（未登录 / 已过期 / 自动 / 不续期）+ 一句「会不会自动续、怎么续」+ 一个动作。
 *  手填令牌的入口已经下线：没登录态时动作是「账号登录」（登录后自动续期），
 *  有令牌时动作是「立即续期」。 */
function monitorRenewalTile(p, ctx) {
  var hasToken = Boolean(p.hasAdminToken)
  var broken = p.tokenStatus === 'invalid'
  var renewable = p.renewable === 'refresh' || p.renewable === 'login'
  var badge = !hasToken
    ? h('span', { className: 'badge' }, '未登录')
    : broken
      ? h('span', { className: 'badge danger', title: p.tokenStatusMessage || '' }, '已过期')
      : renewable
        ? h('span', { className: 'badge ok' }, '自动')
        : h('span', { className: 'badge' }, '不续期')
  var hint
  if (!hasToken) {
    hint = '用站点后台账号登录一次，之后自动续期'
  } else if (broken) {
    hint = '登录态已失效：用站点后台账号登录，重新读取令牌'
  } else if (p.renewable === 'refresh') {
    hint = '会自动续期：快到期时用刷新令牌换新的，不用你管'
  } else if (p.renewable === 'login') {
    hint = '会自动续期：过期时用账号密码重新登录'
  } else {
    hint = '这个站没法自动续期，过期后重新账号登录一次'
  }
  // 到期只显示短日期（MM-DD）；具体时间与「怎么续的」都放悬浮，瓦片里只留徽章 + 日期 + 一个按钮
  var expires = ''
  var expiresTitle = ''
  if (hasToken && !broken && p.adminTokenExpiresAt) {
    var ms = Date.parse(p.adminTokenExpiresAt) - Date.now()
    if (isFinite(ms)) {
      expires = ms <= 0
        ? '已过期'
        : (function () {
            var d = new Date(p.adminTokenExpiresAt)
            return ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)
          })()
      expiresTitle = '到期 ' + monitorShortAt(p.adminTokenExpiresAt)
    }
  }
  var busyHere = String(ctx.busy || '').indexOf(p.id) >= 0
  var nodes = [
    h('div', { className: 'k', title: hint }, '自动续期'),
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      h('b', null,
        badge,
        expires ? h('span', { className: 'of', style: { marginLeft: '4px' }, title: expiresTitle }, expires) : null),
      broken || !hasToken
        ? h('button', {
            type: 'button', className: 'ghost tiny', disabled: busyHere,
            title: '用站点后台账号登录，自动获取并续期令牌',
            onClick: function () { ctx.openModal(p.id, 'login') },
          }, '账号登录')
        : h('button', {
            type: 'button', className: 'ghost tiny', disabled: busyHere,
            title: '立刻续期一次',
            onClick: function () {
              ctx.run('renew:' + p.id, '令牌已续期', function () {
                return writeOp('POST', '/api/providers/' + encodeURIComponent(p.id) + '/renew', {})
              })
            },
          }, '立即续期')),
    p.tokenRenewError
      ? h('div', { className: 'hint', style: { margin: 0, color: 'var(--warn)' }, title: String(p.tokenRenewError) }, String(p.tokenRenewError).slice(0, 16))
      : null,
  ]
  return nodes
}

/**
 * 站点卡登录窗格：双协议登录（Sub2API / OneAPI·NewAPI），daemon 会顺带识别系别。
 * 409 needConfirm = 系别识别不出、登录会向站点发一次错误协议的失败登录——
 * 先向用户确认再带 confirmUnknown: true 重试（与网页版 #form-login 同流程）。
 */
function MonitorLoginForm(props) {
  var providerId = props.providerId
  var ctx = props.ctx
  var userPair = React.useState('')
  var user = userPair[0]
  var setUser = userPair[1]
  var passPair = React.useState('')
  var pass = passPair[0]
  var setPass = passPair[1]
  var busyPair = React.useState(false)
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var errPair = React.useState('')
  var err = errPair[0]
  var setErr = errPair[1]
  // 系别识别不出时 daemon 回 409 + needConfirm：先要把「要不要拿错误协议试探一次」问清楚，
  // 再带 confirmUnknown 重发。原来靠 window.confirm，但在面板里它会被宿主吞掉，
  // 用户只看到一行红字、没有可点的按钮——这里改成行内确认条。
  var needPair = React.useState(null)
  var needConfirm = needPair[0]
  var setNeedConfirm = needPair[1]

  function errText(err) {
    return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
  }

  var sessionPair = React.useState('')
  var sessionText = sessionPair[0]
  var setSessionText = sessionPair[1]
  // 导入登录响应这块默认收着：只有「点了登录、站点要人机验证」才亮出来（网页版 409 needSessionImport 同款）。
  // 一上来就摊开一块 textarea，会让正常能用账号密码登录的人以为必须贴 JSON。
  var showPair = React.useState(false)
  var showSession = showPair[0]
  var setShowSession = showPair[1]
  var sessionRef = React.useRef(null)

  function revealSession() {
    setShowSession(true)
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        var node = sessionRef.current
        if (node && typeof node.focus === 'function') node.focus()
      })
    }
  }

  /** 导入登录响应：POST /api/providers/:id/session-import，成功后同样跑一次完整同步。 */
  function submitSession() {
    if (busy) return
    var text = String(sessionText || '').trim()
    if (!text) {
      setErr('先把登录响应贴进来')
      return
    }
    setBusy(true)
    setErr('')
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/session-import', { session: text })
      .then(function (res) {
        setBusy(false)
        if (!(res && res.ok)) {
          setErr('导入失败：' + errText(res && res.error))
          return
        }
        var info = (res.summary && res.summary.sessionImport) || {}
        ctx.notify(info.renewable
          ? '登录响应已导入，刷新令牌已保存：以后会自动续期'
          : '登录响应已导入，但没有 refresh_token：这枚令牌不会自动续期，过期后要再导入一次')
        setSessionText('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      }, function (error) {
        setBusy(false)
        setErr('导入失败：' + errText(error))
      })
  }

  /** 登录 / 导入成功后跑一次完整同步：令牌列表、分组倍率、余额一次拉回（与网页版 runFullSync 同）。 */
  function syncAfterAuth(pid, cx) {
    if (typeof cx.run !== 'function') {
      if (typeof cx.reload === 'function') cx.reload()
      return
    }
    cx.run('fullsync:' + pid, '令牌已就绪，正在完整同步「' + (props.name || pid) + '」', function () {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(pid) + '/full-sync', {})
    })
  }

  function submit() {
    if (busy) return
    if (!user.trim() || !pass) {
      setErr('账号和密码都要填')
      return
    }
    setBusy(true)
    setErr('')
    setNeedConfirm(null)
    function attempt(confirmUnknown) {
      return writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/login', {
        user: user.trim(),
        password: pass,
        ...(confirmUnknown ? { confirmUnknown: true } : {}),
      })
    }
    function finish(res) {
      setBusy(false)
      if (res && res.ok) {
        var lr = (res.summary && res.summary.loginResult) || {}
        var label = lr.via === 'sub2api' ? 'Sub2API' : lr.via === 'oneapi' ? 'OneAPI/NewAPI' : String(lr.via || lr.kind || '未知系别')
        ctx.notify('登录成功 · 识别为 ' + label + '，令牌已自动获取并开始续期')
        setPass('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      } else {
        var denied = res && res.error && typeof res.error === 'object' ? res.error : null
        if (res && !res.ok && denied && denied.needSessionImport) {
          setErr('')
          revealSession()
          ctx.notify('这个站要人机验证：请在浏览器里登录后把登录响应贴进来')
          return
        }
        setErr('登录失败：' + errText(res && res.error))
      }
    }
    /** 收到 409 needConfirm：不重发，先把确认条亮出来（带「继续」和「取消」两个按钮）。 */
    function offerConfirm(res) {
      setBusy(false)
      setNeedConfirm({ message: errText(res.error) })
      setErr('')
    }
    attempt(false).then(function (res) {
      var errObj = res && res.error && typeof res.error === 'object' ? res.error : null
      if (res && !res.ok && res.status === 409 && errObj && errObj.needConfirm) {
        offerConfirm(res)
        return
      }
      finish(res)
    }, function (error) {
      setBusy(false)
      setErr('登录失败：' + errText(error))
    })
  }

  /** 确认条上点「继续试探」：带 confirmUnknown 重发同一组凭据。 */
  function confirmProceed() {
    if (busy) return
    setNeedConfirm(null)
    setBusy(true)
    setErr('')
    writeOp('POST', '/api/providers/' + encodeURIComponent(providerId) + '/login', {
      user: user.trim(),
      password: pass,
      confirmUnknown: true,
    }).then(function (res) {
      setBusy(false)
      if (res && res.ok) {
        var lr = (res.summary && res.summary.loginResult) || {}
        var label = lr.via === 'sub2api' ? 'Sub2API' : lr.via === 'oneapi' ? 'OneAPI/NewAPI' : String(lr.via || lr.kind || '未知系别')
        ctx.notify('登录成功 · 识别为 ' + label + '，令牌已自动获取并开始续期')
        setPass('')
        ctx.closeModal()
        syncAfterAuth(providerId, ctx)
      } else {
        setErr('登录失败：' + errText(res && res.error))
      }
    }, function (error) {
      setBusy(false)
      setErr('登录失败：' + errText(error))
    })
  }

  return h('div', { className: 'prov-detail', 'data-pane': 'login' },
    h('div', { className: 'inline-form' },
      h('input', {
        type: 'text',
        placeholder: '站点后台账号（用户名或邮箱）',
        value: user,
        disabled: busy,
        onChange: function (event) { setUser(event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') submit() },
      }),
      h('input', {
        type: 'password',
        placeholder: '站点后台密码',
        value: pass,
        disabled: busy,
        onChange: function (event) { setPass(event.target.value) },
        onKeyDown: function (event) { if (event.key === 'Enter') submit() },
      }),
      h('button', { type: 'button', className: 'primary', disabled: busy, onClick: submit }, busy ? '登录中…' : (needConfirm ? '重新登录' : '登录'))),
    needConfirm
      ? h('div', { className: 'ma-confirm-bar', role: 'alertdialog', 'aria-modal': 'false' },
          h('p', { className: 'ma-confirm-text' }, needConfirm.message),
          h('div', { className: 'ma-confirm-actions' },
            h('button', { type: 'button', className: 'primary', disabled: busy, onClick: confirmProceed },
              busy ? '试探中…' : '继续尝试两种协议'),
            h('button', {
              type: 'button', className: 'ghost', disabled: busy,
              onClick: function () { setNeedConfirm(null); setErr('已取消：没有向站点发送登录试探。') },
            }, '取消')))
      : null,
    err ? h('p', { className: 'hint', style: { color: 'var(--danger)' } }, err) : null,
    h('p', { className: 'hint', style: { margin: '8px 0 0' } },
      '用站点后台的账号密码登录，工具会自动获取并续期令牌（Sub2API / OneAPI / NewAPI 自动识别）。凭据加密存在本机，不上传。'),
    // 人机验证站的备用入口：默认收成一行小字，点了登录被人机验证挡住（或自己点这行）才展开。
    // 验证码在浏览器里自己过，这里只接管令牌与后续续期——与网页版 #form-session-import 同一套口径。
    showSession ? null : h('p', { style: { margin: '10px 0 0' } },
      h('button', {
        type: 'button', className: 'ghost-btn',
        onClick: revealSession,
      }, '站点要人机验证？点这里导入登录响应')),
    showSession ? h('div', {
      className: 'grid',
      style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px dashed var(--border)' },
    },
      h('p', { className: 'hint', style: { margin: '0 0 8px' } },
        '站点开了人机验证（验证码 / Turnstile / 2FA）账号密码连不上？这一步在浏览器里自己过：正常登录站点后台 → F12 → Network → 找登录请求 → 把响应 JSON 整体贴进来。有 refresh_token 就能一直自动续期；本工具不做验证码绕过。'),
      h('label', null, '登录响应（JSON，或直接贴 access token）',
        h('textarea', {
          ref: sessionRef,
          rows: 4,
          style: { fontFamily: 'ui-monospace,monospace', fontSize: '12px' },
          placeholder: '{"data":{"access_token":"...","refresh_token":"...","expires_in":7200}}',
          value: sessionText,
          disabled: busy,
          onChange: function (event) { setSessionText(event.target.value) },
        })),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' } },
        h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: function () { ctx.closeModal() } }, '取消'),
        h('button', { type: 'button', className: 'primary', disabled: busy, onClick: submitSession }, busy ? '导入中…' : '导入登录响应')))
      : null)
}

// ── 主视图 ────────────────────────────────────────────────────

function MonitorView(props) {
  var api = (props && props.api) || {}
  var env = (props && props.state) || null
  var state = pickState(props || {}) || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var offers = Array.isArray(state.offers) ? state.offers : []
  var settings = state.settings || {}
  var fx = monitorFx(settings)

  var queryPair = React.useState('')
  var query = queryPair[0]
  var setQuery = queryPair[1]
  var pagePair = React.useState(1)
  var page = pagePair[0]
  var setPage = pagePair[1]
  var addPair = React.useState(false)
  var showAdd = addPair[0]
  var setShowAdd = addPair[1]
  // 弹窗：{ id, pane }，一次只开一个（网页版同样是单例 #prov-modal）
  var modalPair = React.useState(null)
  var modal = modalPair[0]
  var setModal = modalPair[1]
  // 拖拽排序：{ id, over, after }；zone 记录跨页落点（prev / next）的高亮
  var dragPair = React.useState({ id: '', over: '', after: false })
  var drag = dragPair[0]
  var setDrag = dragPair[1]
  var zonePair = React.useState('')
  var zone = zonePair[0]
  var setZone = zonePair[1]

  // 拖动期间挂 prov-dragging：主题里那条规则是 `.ma-root.prov-dragging .drop-zone`
  // （vendor-theme 把网页端的 `body.prov-dragging` 改写成 `.ma-root`），所以类要挂在面板根上。
  React.useEffect(function () {
    var doc = currentDoc()
    if (!doc) return undefined
    var host = null
    try {
      var anchor = doc.querySelector('.ma-root .sites-section')
      host = anchor ? anchor.closest('.ma-root') : null
    } catch (e) { host = null }
    if (!host) return undefined
    if (drag.id) host.classList.add('prov-dragging')
    else host.classList.remove('prov-dragging')
    // 贴着上下沿就自己滚：挂在 document 上才和网页版一样「拖到哪儿都滚」，
    // 只挂卡片的话两张卡之间的空隙拖过去就停住了。
    function onDocDragOver(event) { monitorAutoScroll(event) }
    if (drag.id) doc.addEventListener('dragover', onDocDragOver, true)
    else doc.removeEventListener('dragover', onDocDragOver, true)
    return function () {
      try {
        host.classList.remove('prov-dragging')
        doc.removeEventListener('dragover', onDocDragOver, true)
      } catch (e) { /* 卸载后节点可能已 detach */ }
    }
  }, [drag.id])
  var groupPair = React.useState({})
  var groupOpen = groupPair[0]
  var setGroupOpen = groupPair[1]
  var busyPair = React.useState('')
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var noticePair = React.useState(null)
  var notice = noticePair[0]
  var setNotice = noticePair[1]
  var formPair = React.useState(function () { return monitorSyncForm(settings) })
  var syncForm = formPair[0]
  var setSyncForm = formPair[1]

  // 监控数据（宿主 GET /api/manage-api/monitor → daemon /api/monitor）
  var daysPair = React.useState(7)
  var days = daysPair[0]
  var setDays = daysPair[1]
  var dataPair = React.useState(null)
  var monitorData = dataPair[0]
  var setMonitorData = dataPair[1]
  var loadingPair = React.useState(true)
  var loading = loadingPair[0]
  var setLoading = loadingPair[1]
  var errorPair = React.useState('')
  var loadError = errorPair[0]
  var setLoadError = errorPair[1]
  var tickPair = React.useState(0)
  var reloadTick = tickPair[0]
  var setReloadTick = tickPair[1]


  React.useEffect(function () {
    setSyncForm(monitorSyncForm(settings))
  }, [settings.monitorIntervalMinutes, settings.balanceWarnUsd, settings.defaultUnitPrice])

  // 拉监控数据：切天数或点完「立即同步 / 全部已读」都会重跑（alive 防止旧请求盖掉新结果）
  React.useEffect(function () {
    var alive = true
    setLoading(true)
    setLoadError('')
    fetchJson('monitor?days=' + days).then(function (res) {
      if (!alive) return
      var body = res && res.body
      if (!res || !res.ok || !body || body.ok === false || !body.data) {
        setLoading(false)
        setLoadError((body && body.error) || (res && res.error) || ('HTTP ' + ((res && res.status) || '?')))
        return
      }
      setMonitorData(body.data)
      setLoading(false)
    }).catch(function (error) {
      if (!alive) return
      setLoading(false)
      setLoadError((error && error.message) || String(error))
    })
    return function () { alive = false }
  }, [days, reloadTick, props.refreshSeq])

  var views = React.useMemo(function () { return monitorBuildViews(state) }, [state])
  var alerts = React.useMemo(function () { return monitorBuildAlerts(state, views) }, [state, views])
  var warnCny = monitorNum(settings.balanceWarnCny)
  var warnUsd = monitorNum(settings.balanceWarnUsd)
  var limit = warnCny !== null ? warnCny : warnUsd !== null ? warnUsd * fx : null

  function reload() {
    try {
      if (api && typeof api.reload === 'function') api.reload()
    } catch (e) {
      /* 刷新失败不影响已经提示的结果 */
    }
  }

  function notify(text) {
    setNotice({ tone: 'warn', text: text })
  }

  /** 统一的写操作包装：跑之前置忙、跑完给结果并刷新快照。 */
  function run(key, okText, fn) {
    if (busy) return
    setBusy(key)
    setNotice(null)
    Promise.resolve().then(fn).then(function (res) {
      setBusy('')
      if (res && res.ok === false) setNotice({ tone: 'warn', text: '失败：' + (res.error || 'HTTP ' + res.status) })
      else setNotice({ tone: 'ok', text: okText || '完成' })
      reload()
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 打开站点弹窗（同一个站再点同一个 pane 视为关闭，和网页版一致）。 */
  function openModal(id, pane, extra) {
    setModal(function (prev) {
      if (prev && prev.id === id && prev.pane === pane) return null
      // extra 只用于「从某把 Key 上的分组胶囊点进来」：应用分组要知道作用在哪把 Key 上。
      return { id: id, pane: pane, credentialId: (extra && extra.credentialId) || '' }
    })
  }

  function closeModal() {
    setModal(null)
  }

  /** 拖拽开始/结束：卡片据此画 dragging 与放置线。 */
  function startDrag(id) {
    setDrag({ id: id, over: '', after: false })
  }

  function endDrag() {
    setDrag({ id: '', over: '', after: false })
  }

  function hoverDrag(id, after) {
    setDrag(function (prev) {
      if (prev.over === id && prev.after === after) return prev
      return { id: prev.id, over: id, after: after }
    })
  }

  /** 跨页落点（网页版 .drop-zone）：拖到列表上沿/下沿的「放到上一页 / 下一页」。 */
  function dropOnZone(dir) {
    var source = drag.id
    var pageNow = safePage
    setZone('')
    endDrag()
    if (!source) return
    var totalPages = Math.max(1, Math.ceil(providers.length / MONITOR_PAGE_SIZE))
    if (dir === 'prev' && pageNow <= 1) { notify('已经是第一页了，没有上一页可以放'); return }
    if (dir === 'next' && pageNow >= totalPages) { notify('已经是最后一页了，没有下一页可以放'); return }
    var order = providers.map(function (p) { return p.id }).filter(function (pid) { return pid !== source })
    var target = dir === 'prev'
      ? Math.max(0, (pageNow - 1) * MONITOR_PAGE_SIZE - 1)
      : Math.min(order.length, pageNow * MONITOR_PAGE_SIZE)
    order.splice(target, 0, source)
    var src = null
    for (var i = 0; i < providers.length; i += 1) if (providers[i].id === source) src = providers[i]
    var name = (src && src.name) || source
    setPage(Math.floor(target / MONITOR_PAGE_SIZE) + 1)
    run('order:' + source, '「' + name + '」已移到第 ' + (target + 1) + ' 位', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: order })
    })
  }

  /** 放下：把源站整条挪到目标站前/后，一次 POST 整份顺序（网页版同 endpoint）。 */
  function dropOn(targetId) {
    var source = drag.id
    var after = drag.after
    endDrag()
    if (!source || source === targetId) return
    var ids = providers.map(function (p) { return p.id })
    var from = ids.indexOf(source)
    if (from < 0 || ids.indexOf(targetId) < 0) return
    ids.splice(from, 1)
    var at = ids.indexOf(targetId)
    ids.splice(after ? at + 1 : at, 0, source)
    var moved = null
    for (var i = 0; i < providers.length; i += 1) if (providers[i].id === source) moved = providers[i]
    var pos = ids.indexOf(source)
    // 落在哪一页就翻到哪一页，否则跨页拖完看起来像「没生效」（网页版 persistOrder 同款）
    setPage(Math.floor(pos / MONITOR_PAGE_SIZE) + 1)
    run('order:' + source, '「' + ((moved && moved.name) || source) + '」已移到第 ' + (pos + 1) + ' 位', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: ids })
    })
  }

  /** 站点排序：在全量站点序列里与相邻位对调，一次 POST 整份顺序。 */
  function moveProvider(id, delta) {
    var ids = providers.map(function (p) { return p.id })
    var index = ids.indexOf(id)
    var target = index + delta
    if (index === -1 || target < 0 || target >= ids.length) return
    var tmp = ids[index]
    ids[index] = ids[target]
    ids[target] = tmp
    run('order:' + id, '站点顺序已保存', function () {
      return writeOp('POST', '/api/providers/reorder', { ids: ids })
    })
  }

  function toggleGroups(id) {
    var next = Object.assign({}, groupOpen)
    next[id] = !groupOpen[id]
    setGroupOpen(next)
  }

  function saveSettings() {
    var payload = {}
    var iv = monitorNum(syncForm.interval)
    var wn = monitorNum(syncForm.warn)
    var pr = monitorNum(syncForm.price)
    if (iv !== null && iv > 0) payload.monitorIntervalMinutes = iv
    if (wn !== null && wn >= 0) payload.balanceWarnUsd = wn
    if (pr !== null && pr > 0) payload.defaultUnitPrice = pr
    if (Object.keys(payload).length === 0) {
      notify('同步设置三项都空着，没东西可保存')
      return
    }
    run('settings', '同步设置已保存', function () { return writeOp('PATCH', '/api/settings', payload) })
  }

  // KPI：站点 / 24 小时变动 / 未读告警（全部来自 monitor 数据）。
  // 总金额与真实花费卡已按用户要求移到概览页（2026-11-02），本页只留采集与运营状态。
  var mkpi = (monitorData && monitorData.kpi) || {}
  var withBalance = monitorNum(mkpi.withBalance)
  var providerCount = monitorNum(mkpi.providerCount)
  var rateChanges = monitorNum(mkpi.rateChanges24h)
  var unreadAlerts = monitorNum(mkpi.unreadAlerts)

  var kpi = h('div', { className: 'stats monitor-kpi' },
    monitorKpiCard('kpi-sites', {
      k: '站点',
      v: (withBalance === null ? 0 : withBalance) + '/' + (providerCount === null ? providers.length : providerCount),
      sub: '有余额数据',
      ic: 'servers', tint: 'tint-muted',
      hint: '已读到余额的站点数 / 站点总数（来自 daemon 的余额快照）',
    }),
    monitorKpiCard('kpi-change', {
      k: '24 小时变动',
      v: rateChanges === null ? 0 : rateChanges,
      sub: '倍率 / 价格',
      ic: 'swap', tint: 'tint-muted',
      hint: '最近 24 小时里检测到的分组倍率或模型价格变动条数',
    }),
    monitorKpiCard('kpi-alert', {
      k: '未读告警',
      v: unreadAlerts === null ? 0 : unreadAlerts,
      sub: '上次同步 ' + (monitorAgo(mkpi.lastRunAt) || '还没同步过'),
      ic: 'alert', tint: (unreadAlerts || 0) > 0 ? 'tint-warn' : 'tint-muted',
      hint: '余额低于阈值、倍率变动、同步失败等未读告警数',
    }))

  /** 「立即同步」：让 daemon 现采一轮（会真的去站点拉余额与账单），成功后重拉监控数据。 */
  function collectNow() {
    if (busy) return
    setBusy('collect')
    setNotice(null)
    writeOp('POST', '/api/monitor/collect', { days: days }).then(function (res) {
      setBusy('')
      if (!res || res.ok === false) {
        setNotice({ tone: 'warn', text: '同步失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误') })
        return
      }
      setNotice({ tone: 'ok', text: '已同步一轮站点余额与账单' })
      setReloadTick(function (n) { return n + 1 })
      reload()
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '同步失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 全部已读：daemon 侧 POST /api/monitor/alerts/read。 */
  function readAlerts() {
    if (busy) return
    setBusy('alerts')
    setNotice(null)
    writeOp('POST', '/api/monitor/alerts/read', {}).then(function (res) {
      setBusy('')
      if (!res || res.ok === false) {
        setNotice({ tone: 'warn', text: '标记已读失败：' + ((res && (res.error || ('HTTP ' + res.status))) || '未知错误') })
        return
      }
      setNotice({ tone: 'ok', text: '告警已全部标记为已读' })
      setReloadTick(function (n) { return n + 1 })
    }).catch(function (error) {
      setBusy('')
      setNotice({ tone: 'warn', text: '标记已读失败：' + ((error && error.message) || String(error)) })
    })
  }

  /** 监控数据读取失败后的重试（不动 /api/state 快照）。 */
  function retryMonitor() {
    setLoadError('')
    setReloadTick(function (n) { return n + 1 })
  }

  // 站点区：搜索 + 分页（每页 9 张，和网页版一致）
  var matched = React.useMemo(function () {
    var q = String(query || '').trim().toLowerCase()
    if (!q) return views
    return views.filter(function (v) {
      var p = v.provider || {}
      return String(p.name || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.baseUrl || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.siteUrl || '').toLowerCase().indexOf(q) >= 0
    })
  }, [views, query])

  var pageCount = Math.max(1, Math.ceil(matched.length / MONITOR_PAGE_SIZE))
  var safePage = Math.min(Math.max(1, page), pageCount)
  var from = matched.length ? (safePage - 1) * MONITOR_PAGE_SIZE + 1 : 0
  var to = Math.min(safePage * MONITOR_PAGE_SIZE, matched.length)
  var pageRows = matched.slice((safePage - 1) * MONITOR_PAGE_SIZE, safePage * MONITOR_PAGE_SIZE)

  // 面板自己的确认条：这个宿主的渲染层里 window.confirm 不弹（调用直接返回、界面毫无反应），
  // 「删除站点 / 删除 Key / 恢复倍率」这些动作以前点了像没发生。改成问句 + 两个按钮。
  var askPair = React.useState(null)
  var ask = askPair[0]
  var setAsk = askPair[1]
  function askConfirm(text, run) {
    if (!text) return true
    setAsk({ text: String(text), run: run })
    return false
  }
  // 12 秒没人理会就自动收起确认条（不会执行任何动作），避免它一直挡着页面。
  React.useEffect(function () {
    if (!ask) return undefined
    var timer = setTimeout(function () { setAsk(null) }, 12000)
    return function () { clearTimeout(timer) }
  }, [ask])

  var ctx = {
    busy: busy, modal: modal, drag: drag, groupOpen: groupOpen, limit: limit, fx: rateCny(),
    run: run, notify: notify, toggleGroups: toggleGroups,
    openModal: openModal, closeModal: closeModal,
    startDrag: startDrag, endDrag: endDrag, hoverDrag: hoverDrag, dropOn: dropOn,
    autoScroll: monitorAutoScroll, zone: zone, setZone: setZone, dropOnZone: dropOnZone,
    reload: reload, offers: offers, moveProvider: moveProvider,
    // 危险动作的确认：返回 true 表示「不用问，直接干」；false 表示已经把确认条亮出来，
    // 动作先挂在 ask.run 里等用户点「确认」。（window.confirm 在这个宿主里不弹，见 monitorConfirm 注释）
    askConfirm: askConfirm,
  }

  var syncNumber = function (key, placeholder, title) {
    return h('input', {
      key: key, type: 'number', placeholder: placeholder, title: title, value: syncForm[key],
      onChange: function (e) {
        var next = Object.assign({}, syncForm)
        next[key] = e.target.value
        setSyncForm(next)
      },
    })
  }

  var syncPanel = h('div', { className: 'sync-panel' },
    syncNumber('interval', '同步间隔（分钟）', '同步间隔（分钟），0 = 关闭'),
    syncNumber('warn', '告警阈值（$）', '余额告警阈值（美元），0 = 不告警'),
    syncNumber('price', '默认充值汇率', '默认充值汇率（所有站口径一致时只填一次）：充 1 元到账 1 美元填 1；充 ¥100 到账 $120 填 0.83。留空 = 按市场汇率'),
    h('button', { type: 'button', className: 'primary tiny', disabled: busy === 'settings', onClick: saveSettings }, '保存'))

  var documentModal = modal ? monitorViewOf(views, modal.id) : null

  var sitesHead = providers.length ? h('div', { className: 'sites-head' },
    h('div', { className: 'sites-title-block' },
      h('h3', null, '站点余额与分组'),
      h('span', { className: 'hint' }, '分组倍率来自站点公布的可用渠道')),
    h('div', { className: 'sites-bar' },
      h('input', {
        id: 'site-search', type: 'search', placeholder: '搜索站点名或地址', value: query,
        onChange: function (e) { setQuery(e.target.value); setPage(1) },
      }),
      h('span', { className: 'site-pager' },
        h('span', { className: 'hint range' }, '显示 ' + from + '-' + to + '，共 ' + matched.length + ' 个'),
        h('button', { type: 'button', className: 'ghost tiny', disabled: safePage <= 1, onClick: function () { setPage(safePage - 1) } }, '上一页'),
        h('span', { className: 'hint' }, safePage + ' / ' + pageCount),
        h('button', { type: 'button', className: 'ghost tiny', disabled: safePage >= pageCount, onClick: function () { setPage(safePage + 1) } }, '下一页')),
      h('span', { className: 'grow' }),
      syncPanel,
      h('div', { className: 'sites-actions' },
        h('button', {
          type: 'button', disabled: busy === 'collect',
          title: '让 daemon 现采一轮余额与站点账单（要几秒到几十秒）',
          onClick: collectNow,
        }, Icon('refresh', { size: 14 }), '立即同步'),
        h('button', { type: 'button', className: 'primary', onClick: function () { setShowAdd(true) } },
          Icon('plus', { size: 14 }), '新增站点')))) : null

  var siteCards = h('div', { className: 'site-cards' }, pageRows.length
    ? pageRows.map(function (v) { return monitorSiteCard(v, ctx) })
    : h('div', { className: 'empty small' }, h('p', null, '没有匹配的站点。')))

  var addSiteBtn = h('button', { type: 'button', className: 'primary', onClick: function () { setShowAdd(true) } },
    Icon('plus', { size: 14 }), '新增站点')

  // 跨页落点：分页时别的页卡片不在 DOM 里，靠上下两条虚线区接住（网页版 .drop-zone 同款）
  function dropZone(dir, text) {
    var blocked = dir === 'prev' ? safePage <= 1 : safePage >= pageCount
    return h('div', {
      className: 'drop-zone' + (zone === dir ? ' active' : ''),
      'data-drop': dir,
      hidden: blocked,
      onDragOver: function (event) {
        if (!drag.id) return
        event.preventDefault()
        event.stopPropagation()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        if (zone !== dir) setZone(dir)
        monitorAutoScroll(event)
      },
      onDragLeave: function () { if (zone === dir) setZone('') },
      onDrop: function (event) {
        if (!drag.id) return
        event.preventDefault()
        event.stopPropagation()
        dropOnZone(dir)
      },
    }, text)
  }

  var sitesSection = providers.length
    ? h('div', { className: 'sites-section' },
        h('div', { className: 'monitor-sites' },
          sitesHead,
          dropZone('prev', '放到上一页'),
          siteCards,
          dropZone('next', '放到下一页')))
    : h('div', { className: 'sites-section' }, h('div', { className: 'empty' },
        h('h3', null, '第一次用：三步把站点接进来'),
        h('ol', {
          style: { textAlign: 'left', display: 'inline-block', margin: '10px 0 0', paddingLeft: '20px', lineHeight: 1.9 },
        },
        h('li', null, '点下面的「新增站点」，填站点地址（形如 https://api.example.com）和名字。'),
        h('li', null, '进卡片里的「密钥」加一把 Key —— 拉模型、比价、探测都靠它。'),
        h('li', null, '点「完整同步」读模型、落价、识别分组；再点「账号登录」一次，余额和账单之后会自动续。')),
        h('p', { className: 'hint', style: { margin: '10px 0 12px' } },
          '这个插件自带运行时，不需要另外安装 ManageAPI；数据落在 ' + '~/.manage-api。'),
        addSiteBtn))

  var noticeBar = notice ? h('div', { className: 'notice' + (notice.tone === 'warn' ? ' danger' : '') },
    h('span', { className: 'name' }, notice.tone === 'warn' ? '操作失败' : '操作完成'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, notice.text)) : null

  var offlineBar = env && env.ok === false ? h('div', { className: 'notice danger' },
    h('span', { className: 'name' }, '读不到 daemon 状态'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, '宿主路由没有返回快照，先确认 ManageAPI daemon 起起来了。')) : null

  // 首次加载 / 拉失败：整页只给 loading 或重试入口（和网页版一致），站点卡等数据就绪后再出
  if (!monitorData) {
    if (loading) {
      return h('section', { className: 'view wide' },
        h('div', { className: 'empty' },
          h('h3', null, '正在读取监控数据…'),
          h('p', null, '第一次打开会现采一轮，稍等一下。')))
    }
    return h('section', { className: 'view wide' },
      h('div', { className: 'empty' },
        h('h3', null, '监控数据读取失败'),
        h('p', null, loadError || '宿主没有返回监控数据，先确认 ManageAPI daemon 起起来了。'),
        h('button', { type: 'button', className: 'primary', onClick: retryMonitor }, '重试')))
  }

  // 已经有数据、但后台重拉失败：只在顶部提示，不清空页面
  var staleBar = loadError ? h('div', { className: 'notice danger' },
    h('span', { className: 'name' }, '监控数据没有刷新'),
    h('span', { className: 'grow' }),
    h('span', { className: 'desc' }, loadError),
    h('button', { type: 'button', className: 'ghost tiny', onClick: retryMonitor }, '重试')) : null

  return h('section', { className: 'view wide' },
    offlineBar,
    staleBar,
    noticeBar,
    kpi,
    // 余额概览 / 实时流量两卡已按用户要求移到概览页（2026-11-02），本页不再渲染
    sitesSection,
    showAdd ? h(MonitorAddProvider, {
      onDone: function () {
        setShowAdd(false)
        setNotice({ tone: 'ok', text: '站点已添加' })
        reload()
      },
      onCancel: function () { setShowAdd(false) },
    }) : null,
    // 两栏等高：倍率变动（窄，流水）+ 上游公告（宽，有站点胶囊）；照网页版的 monitor-cols--feed
    h('div', { className: 'monitor-cols monitor-cols--feed' },
      h(MonitorChangesCard, { changes: Array.isArray(monitorData.changes) ? monitorData.changes : [] }),
      h(MonitorAnnouncementsCard, {
        announcements: Array.isArray(monitorData.announcements) ? monitorData.announcements : [],
        busy: busy,
        onReadAll: function () {
          ctx.run('announce-read', '公告已全部标为已读', function () {
            return writeOp('POST', '/api/monitor/announcements/read', {})
          })
        },
      })),
    h(MonitorRunsCard, { runs: Array.isArray(monitorData.runs) ? monitorData.runs : [] }),
    // 告警压到最下面：它是「要处理的事」，看完上面的事实再动手
    h(MonitorAlertsCard, {
      monitorAlerts: Array.isArray(monitorData.alerts) ? monitorData.alerts : null,
      alerts: alerts,
      unread: unreadAlerts,
      busy: busy,
      onRead: readAlerts,
    }),
    ask
      ? h('div', { className: 'ma-ask-layer' },
          h('div', { className: 'ma-ask-bar', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': '确认操作' },
            h('p', { className: 'ma-ask-text' }, ask.text),
            h('div', { className: 'ma-ask-actions' },
              h('button', {
                type: 'button', className: 'primary',
                onClick: function () {
                  var run = ask.run
                  setAsk(null)
                  if (typeof run === 'function') run()
                },
              }, '确认'),
              h('button', { type: 'button', className: 'ghost', onClick: function () { setAsk(null) } }, '取消'))))
      : null,
    // 站点弹窗：卡片只留摘要，密钥/倍率/编辑/令牌/登录都在这里（照网页版 #prov-modal）
    documentModal ? h(MonitorSiteModal, { view: documentModal, ctx: ctx, pane: modal.pane, credentialId: modal.credentialId, state: state }) : null)
}

/** 按站点 id 从 views 里取出那张卡的数据（弹窗用，找不到返回 null）。 */
function monitorViewOf(views, id) {
  if (!Array.isArray(views) || !id) return null
  for (var i = 0; i < views.length; i += 1) {
    if (views[i] && views[i].provider && views[i].provider.id === id) return views[i]
  }
  return null
}

    // ── part: 20-free.js ──
    /**
     * 免费池视图。移植自网页版 renderFree()（web/app.js:1730-1748）与它的两个
     * 纯渲染模块 web/free-relay.js / web/free-platform.js。
     *
     * 两栏（中转站免费模型 / 平台积分）各自空态兜底；分段控件永远显示——
     * 它就是这一页的导航，藏起来会让人以为「没有免费模型就没有平台栏」。
     *
     * 写操作（2026-11-02 独立化第四批起全部接通）：配额上限直接在表格里改；
     * 平台的添加（内置预设 / 手动）、连接（含授权轮询）、签到、刷新、诊断、删除、
     * 账号删除都在白名单里；「账号」按钮在卡片内展开账号列表。
     */

    var FREE_UNIT = { request: '次', token: 'token', credit: '积分' }
    var FREE_DAY = 86400000
    var FREE_WIN = { day: FREE_DAY, month: 30 * FREE_DAY }
    var FREE_MIN = 0.8

    function freeEnv(props) {
      var p = props || {}
      var api = p.api || {}
      return { api: api, state: pickState({ state: p.state || api.state || null }), reload: p.onReload || api.reload || function () {} }
    }

    function freePad(n) { return String(n).length < 2 ? '0' + n : String(n) }

    /** 大数字压缩，避免配额列把表格撑变形（与 free-relay.js 同口径）。 */
    function freeQty(value) {
      var n = Number(value)
      if (!isFinite(n)) return '—'
      return n >= 1e6 ? Math.round(n / 1e5) / 10 + 'M' : n >= 1e3 ? Math.round(n / 100) / 10 + 'k' : String(Math.round(n))
    }

    /** 千分位：token 额度动辄七位数，8000000 没法一眼读。 */
    function freeInt(value) {
      if (!isFinite(Number(value))) return '—'
      return String(Math.round(Number(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }

    function freeReset(iso) {
      var d = new Date(iso)
      if (!isFinite(d.getTime())) return ''
      return freePad(d.getMonth() + 1) + '-' + freePad(d.getDate()) + ' ' + freePad(d.getHours()) + ':' + freePad(d.getMinutes())
    }

    /** 只认能算出上限的配额；「不限量」返回 null，与「额度为 0」是两件事。 */
    function freeReadQuota(raw) {
      if (!raw || typeof raw !== 'object') return null
      var limit = Number(raw.limit)
      if (!isFinite(limit)) return null
      var used = Number(raw.used)
      return {
        unit: FREE_UNIT[raw.unit] ? raw.unit : 'request',
        limit: limit,
        used: isFinite(used) ? used : 0,
        window: raw.window === 'month' ? 'month' : 'day',
        resetAt: raw.resetAt || null,
      }
    }

    /** 还能撑几天：剩余量 ÷ 近期消耗速率（窗口刚开始半天不足以估速率）。 */
    function freeDaysLeft(q, now) {
      if (!q) return null
      var win = FREE_WIN[q.window] || FREE_DAY
      var reset = q.resetAt ? new Date(q.resetAt).getTime() : NaN
      if (!isFinite(reset)) return null
      var elapsed = (win - (reset - now)) / FREE_DAY
      if (!(elapsed >= 0.5)) return null
      var perDay = q.used / Math.min(elapsed, win / FREE_DAY)
      return perDay > 0 ? Math.max(0, (q.limit - q.used) / perDay) : null
    }

    /** 闸门兜底：服务端（core/rank-free.js）已给出 offer.gate，这里只在老快照没带时按同一套阈值重算。 */
    function freeJudge(offer, score) {
      var q = freeReadQuota(offer && offer.freeQuota)
      function out(label, why) { return { quota: q, gate: { label: label, why: why } } }
      if (q && q.used > q.limit) return out('超出配额', '用量已经超过这个窗口的上限，等重置后再用')
      if (q && q.limit - q.used <= 0) return out('额度用尽', '这个窗口的免费额度已经用完')
      if (!score || !score.samples) return out('未探测', '还没有探测记录，免费站不能靠猜')
      if (score.stale === true) return out('评分过期', '上次探测太久远，先重新探测再放行')
      if (score.blocked) return out('冷却中', score.blockedLabel || '额度不足 / 限流中，稍后再试')
      if (score.availability === null || score.availability === undefined) return out('证据不足', '探针多次失败（额度/限流），还没有可靠性证据')
      if (typeof score.availability === 'number' && score.availability < FREE_MIN) return out('不稳定', '可用率 ' + Math.round(score.availability * 100) + '% · 低于门槛 80%')
      if (Array.isArray(score.integrityFaults) && score.integrityFaults.length) return out('结果可疑', String(score.integrityFaults.join('、')))
      if (typeof score.fingerprintRate === 'number' && score.fingerprintRate < FREE_MIN) return out('指纹不符', '指纹 ' + Math.round(score.fingerprintRate * 100) + '% · 低于门槛 80%')
      // truncationRate 是「未截断比例」：判据是 < 0.8
      if (typeof score.truncationRate === 'number' && score.truncationRate < FREE_MIN) return out('输出截断', '未截断 ' + Math.round(score.truncationRate * 100) + '% · 低于门槛 80%')
      return { quota: q, gate: null }
    }

    /** 首字母色块：颜色由名字哈希决定，同一个平台每次渲染颜色都一样。 */
    function freeAvatar(label) {
      var text = (String(label || '?').trim() || '?')
      var hash = 0
      for (var i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 360
      var style = { width: '34px', height: '34px', borderRadius: '9px', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: 600, color: '#fff', background: 'hsl(' + hash + ' 46% 45%)' }
      return h('span', { style: style }, text.charAt(0).toUpperCase())
    }

    /** 「现在能用多少」：本周期剩余优先；只读得到剩余量时直接用剩余量。 */
    function freeRemaining(account) {
      var q = account && account.quota
      if (!q) return 0
      var cycle = Number(q.cycleRemaining)
      if (isFinite(cycle)) {
        if (q.remainingIncludesOneTime && isFinite(Number(q.remaining))) return Math.max(0, Number(q.remaining))
        return Math.max(0, cycle)
      }
      if (isFinite(Number(q.remaining))) return Math.max(0, Number(q.remaining))
      return isFinite(Number(q.limit)) ? Math.max(0, Number(q.limit) - (Number(q.used) || 0)) : 0
    }

    /** 同一租户的多张卡不能重复计入总额（WorkBuddy 国际版/国内版读回同一份余额）。 */
    function freeDedupe(accounts) {
      var seen = {}
      var out = []
      ;(accounts || []).forEach(function (a) {
        var key = a && a.quota && a.quota.tenantKey
        if (key) {
          if (seen[key]) return
          seen[key] = true
        }
        out.push(a)
      })
      return out
    }

    /** 一张卡下所有账号的额度汇总；不同单位不能相加，只按第一份额度的单位算。 */
    function freeAggregate(accounts) {
      var rows = (accounts || []).map(function (a) { return a && a.quota }).filter(function (q) {
        return q && (Number(q.limit) > 0 || isFinite(Number(q.remaining)))
      })
      if (!rows.length) return null
      var unit = rows[0].unit || 'credit'
      var same = rows.filter(function (q) { return (q.unit || 'credit') === unit })
      var now = Date.now()
      var resets = same.map(function (q) { return q.resetAt }).filter(function (at) { return at && new Date(at).getTime() > now }).sort()
      function sum(pick) {
        return same.reduce(function (t, q) { var n = Number(pick(q)); return t + (isFinite(n) ? n : 0) }, 0)
      }
      function nums(pick) { return same.map(pick).filter(function (n) { return isFinite(n) }) }
      var cycles = nums(function (q) { return Number(q.cycleRemaining) })
      var sizes = nums(function (q) { return Number(q.cycleSize) })
      var bonuses = nums(function (q) { return Number(q.bonusTokens) }).filter(function (n) { return n > 0 })
      return {
        unit: unit,
        window: same[0].window === 'month' ? 'month' : 'day',
        hasLimit: same.some(function (q) { return Number(q.limit) > 0 }),
        limit: sum(function (q) { return q.limit }),
        used: sum(function (q) { return q.used }),
        remaining: same.reduce(function (t, q) { return t + freeRemaining({ quota: q }) }, 0),
        capacity: sum(function (q) { return q.remaining }),
        cycleRemaining: cycles.length ? cycles.reduce(function (a, b) { return a + b }) : null,
        cycleSize: sizes.length ? sizes.reduce(function (a, b) { return a + b }) : null,
        bonusTokens: bonuses.length ? bonuses.reduce(function (a, b) { return a + b }) : null,
        resetAt: resets[0] || null,
      }
    }

    /** 有 resetAt 就用它；没有就按窗口推下一个重置点。 */
    function freeResetAt(q) {
      if (q && q.resetAt) return q.resetAt
      if (!q || !q.window) return null
      var now = new Date()
      if (q.window === 'month') return new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString()
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()
    }

    function freeRelative(iso) {
      if (!iso) return '—'
      var diff = new Date(iso).getTime() - Date.now()
      if (!isFinite(diff)) return '—'
      if (diff <= 0) return '即将重置'
      return diff / 3600000 < 1 ? Math.max(1, Math.round(diff / 60000)) + ' 分钟后' : Math.round(diff / 3600000) + ' 小时后'
    }

    function freeDayKey(value) {
      var d = value instanceof Date ? value : new Date(value === undefined ? Date.now() : value)
      if (isNaN(d.getTime())) return ''
      return d.getFullYear() + '-' + freePad(d.getMonth() + 1) + '-' + freePad(d.getDate())
    }

    function freeStat(k, v, unit) {
      return h('div', { className: 'stat' }, h('div', { className: 'k' }, k), h('div', { className: 'v' }, v, unit ? h('small', null, unit) : null))
    }

    function freeStatIcon(k, v, unit, iconName, tint) {
      return h(
        'div',
        { className: 'stat' },
        h('div', { className: 'stat-main' }, h('div', { className: 'k' }, k), h('div', { className: 'v' }, v, unit ? h('small', null, unit) : null)),
        h('div', { className: 'stat-icon ' + (tint || 'tint-muted') }, Icon(iconName, { size: 15 })),
      )
    }


    /** 两栏共用的边界说明（.note-card 原文整段照抄）。 */
    function FreeNote() {
      return h(
        'div',
        { className: 'note-card' },
        h('b', null, '免费池独立于付费比价'),
        h('span', { className: 'desc', style: { display: 'block', marginTop: '2px' } },
          '这里的供给不参与「最便宜」判断和自动选站。只有你在客户端写 ',
          h('code', null, 'free/'),
          ' 前缀，或把地址换成 ',
          h('code', null, '/free/v1'),
          ' 时才会用到。'),
      )
    }

    // ── 中转站侧（free-relay.js）──────────────────────────────────
    /**
     * 一条供给是不是「实际价为 0」：与 daemon 的 isFreeOffer 同口径，只做渲染层兜底。
     * 注意不要用「价格为空」当免费——空不等于 0，倍率 null 也不能当 0。
     */
    function freeOfferIsZero(offer, benchmarks) {
      if (!offer) return false
      if (offer.priceUnit === 'per_call') return Number(offer.inPrice) === 0
      var raw = offer.ratio
      var hasRatio = raw !== null && raw !== undefined && raw !== ''
      var ratio = hasRatio ? Number(raw) : NaN
      var key = offer.benchmarkKey || offer.modelKey || offer.upstreamName
      var base = key && benchmarks ? benchmarks[key] : null
      // 倍率为 0：pricing.js 的 resolveOfferPrice 不认 0 倍率，这里单独识别
      if (Number.isFinite(ratio) && ratio === 0 && base) return true
      // 倍率计价：倍率 > 0 时只有基准价为 0 才是免费
      if (offer.pricingMode === 'ratio' && Number.isFinite(ratio) && ratio > 0 && base) {
        return Number(base.in) === 0 && Number(base.out) === 0
      }
      var hasIn = offer.inPrice !== null && offer.inPrice !== undefined && offer.inPrice !== ''
      var hasOut = offer.outPrice !== null && offer.outPrice !== undefined && offer.outPrice !== ''
      return hasIn && hasOut && Number(offer.inPrice) === 0 && Number(offer.outPrice) === 0
    }

    /**
     * 免池的供给列表：优先 state.freePool.relay（daemon 排好序并带 gate / daysLeft）。
     * 0.6.0 下 relay 偶尔是空数组、而 state.offers 里仍有实际价为 0 的供给（例如刚同步完
     * 还没跑 rankFreePool），这时从快照现筛一份兜底，避免免池页误报「还没有免费模型」。
     */
    function freeRelayRows(state) {
      var snapshot = state || {}
      var pool = snapshot.freePool || {}
      var relay = Array.isArray(pool.relay) ? pool.relay : []
      if (relay.length) return relay
      var offers = Array.isArray(snapshot.offers) ? snapshot.offers : []
      var benchmarks = snapshot.benchmarks || {}
      return offers.filter(function (offer) { return freeOfferIsZero(offer, benchmarks) })
    }

    function FreeRelayPane(props) {
      var relay = Array.isArray(props.relay) ? props.relay : []
      var providers = Array.isArray(props.providers) ? props.providers : []
      var crossPane = props.crossPane || 'remaining'
      var notify = props.notify || function () {}
      var reload = props.reload || function () {}

      /**
       * 配额上限提交。三种意图必须分清，否则「0」和「不限」会被当成同一件事：
       *   清空 → null      取消配额（不限量，随便用）
       *   0    → {limit:0} 停用（这个周期一次也不给这条模型）
       *   >0   → {limit:n} 每天/每月最多 n
       * 失焦和回车都提交；写失败就把输入框改回原值——界面上不能留一个其实没生效的数字。
       */
      function commitQuota(offer, event) {
        var input = event && event.target
        var current = offer.freeQuota || {}
        var currentLimit = current.limit === undefined || current.limit === null ? null : Number(current.limit)
        var revert = function () { if (input) input.value = currentLimit === null ? '' : String(currentLimit) }
        var raw = String((input && input.value == null ? '' : input && input.value) || '').trim()
        var limit = raw === '' ? null : Number(raw)
        if (limit !== null && (!isFinite(limit) || limit < 0 || Math.round(limit) !== limit)) {
          notify({ kind: 'err', text: '配额上限要填不小于 0 的整数（0 = 停用，清空 = 不限量）' })
          revert()
          return
        }
        if (limit === currentLimit) {
          revert()
          return
        }
        var quota =
          limit === null
            ? null
            : { unit: current.unit || 'request', limit: limit, used: current.used || 0, window: current.window || 'day' }
        var fail = function (err) {
          revert()
          notify({ kind: 'err', text: '失败：' + (err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')) })
        }
        // 取消配额必须把 payload 发成 null（不是 {quota:null}）：daemon 的
        // `ctx.body?.quota ?? ctx.body ?? null` 遇到 {quota:null} 会把整个 body 当作配额，
        // 于是 normalizeQuota 失败、报「配额需要包含一个不小于 0 的上限」——清空永远保存不了。
        var payload = quota === null ? null : { quota: quota }
        writeOp('POST', '/api/offers/' + encodeURIComponent(offer.id) + '/free-quota', payload).then(function (res) {
          if (res && res.ok) {
            notify({
              kind: 'ok',
              text:
                limit === null
                  ? '已取消这个模型的配额（不限量）'
                  : limit === 0
                    ? '已停用：这个模型的配额上限是 0'
                    : '配额上限改为 ' + limit + ' ' + (FREE_UNIT[current.unit] || '次'),
            })
            reload()
          } else {
            fail(res && res.error)
          }
        }, fail)
      }

      /**
       * 配额输入框。三件事缺一件就会出现「改不回 0」：
       *   1. 聚焦全选——否则光标停在「1」后面敲 0 会变成「10」；
       *   2. 回车直接提交——不用非得点到别处；
       *   3. 0 是合法值（停用），清空才是「不限量」，标题里写清楚。
       */
      function quotaInputProps(offer, currentLimit) {
        return {
          // 用 text 而不是 number：`<input type=number>` 不支持 select()/selectionStart，
          // 光标只能停在「1」后面，直接敲 0 就变成「10」——这是「改不回 0」的真正原因。
          type: 'text', inputMode: 'numeric', autoComplete: 'off', spellCheck: false,
          defaultValue: currentLimit === null ? '' : String(currentLimit),
          key: offer.id + ':q:' + (currentLimit === null ? 'none' : currentLimit),
          style: { width: '64px' },
          title: '改上限：0 = 停用这条模型，清空 = 不限量；回车保存',
          onFocus: function (event) { event.target.select() },
          onKeyDown: function (event) {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.target.blur()
            } else if (event.key === 'Escape') {
              event.target.value = currentLimit === null ? '' : String(currentLimit)
              event.target.blur()
            }
          },
          onBlur: function (event) { commitQuota(offer, event) },
        }
      }

      var model = React.useMemo(
        function () {
          var names = {}
          providers.forEach(function (p) { names[p.id] = p.name })
          var now = Date.now()
          var rows = relay.map(function (offer) {
            var score = offer.score || null
            var judged = freeJudge(offer, score)
            // 服务端已经算过闸门与剩余天数，以它为准；本地 judge 只作兜底
            var gate = Object.prototype.hasOwnProperty.call(offer, 'gate') ? offer.gate : judged.gate
            var daysLeft = Object.prototype.hasOwnProperty.call(offer, 'daysLeft')
              ? offer.daysLeft
              : gate ? null : freeDaysLeft(judged.quota, now)
            // 上限 0 是「用户主动停用」，不是「额度用完了」：服务端只给 exhausted，这里要说人话
            if (judged.quota && judged.quota.limit <= 0) {
              gate = { code: 'disabled', label: '已停用', why: '配额上限是 0：这条模型不参与路由，把上限填大或清空即可恢复' }
            }
            return { offer: offer, score: score, quota: judged.quota, gate: gate, daysLeft: daysLeft }
          })
          function ttft(row) { return row.score && typeof row.score.ttftMs === 'number' ? row.score.ttftMs : Infinity }
          function byTtft(a, b) { return ttft(a) - ttft(b) }
          function byDaysLeft(a, b) {
            if (a.daysLeft === null && b.daysLeft === null) return byTtft(a, b)
            if (a.daysLeft === null) return 1
            if (b.daysLeft === null) return -1
            return a.daysLeft !== b.daysLeft ? b.daysLeft - a.daysLeft : byTtft(a, b)
          }
          var usable = rows.filter(function (r) { return !r.gate })
          var blocked = rows.filter(function (r) { return r.gate })
          // relay 偏好下不重排：用户选了「中转站优先」，同栏内就按导入顺序来
          var ordered = crossPane === 'relay' ? usable.concat(blocked) : usable.sort(byDaysLeft).concat(blocked)
          function avgOf(pick) {
            var values = rows.map(pick).filter(function (v) { return typeof v === 'number' })
            return values.length ? values.reduce(function (s, v) { return s + v }, 0) / values.length : null
          }
          return {
            names: names,
            ordered: ordered,
            usableCount: usable.length,
            total: rows.length,
            avgFp: avgOf(function (r) { return r.score && r.score.fingerprintRate }),
            avgTtft: avgOf(function (r) { return r.score && r.score.ttftMs }),
            longest: usable.reduce(function (best, r) {
              return r.daysLeft !== null && (best === null || r.daysLeft > best) ? r.daysLeft : best
            }, null),
          }
        },
        [relay, providers, crossPane],
      )

      if (!relay.length) {
        return h(
          'div',
          { className: 'empty' },
          h('h3', null, '还没有免费模型'),
          h('p', null, '免费池只收「实际价为 0」的模型。分组名叫「免费」但价格没填的，不算——空不等于 0。'),
          h('p', { className: 'hint', style: { margin: '0 0 14px' } },
            '去「比价」页把它的输入/输出价填 0，或直接点「标为免费」；也可以先「导入倍率」，实际价算下来是 0 的会自动进来。'),
          h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'center' } },
            h('button', { type: 'button', className: 'primary', onClick: function () { if (props.onGoTab) props.onGoTab('pricing') } }, '去比价页标免费'),
            h('button', { type: 'button', className: 'ghost', onClick: function () { if (props.onGoTab) props.onGoTab('monitor') } }, '去站点导入倍率')),
        )
      }

      // 只剩半天时整数会显示成「0 天」，保留一位小数才看得出「快没了」
      var longestText =
        model.longest === null ? '—' : model.longest >= 10 ? String(Math.round(model.longest)) : String(Math.round(model.longest * 10) / 10)

      var rows = model.ordered.map(function (row) {
        var offer = row.offer || {}
        var score = row.score || {}
        var fp = typeof score.fingerprintRate === 'number' ? Math.round(score.fingerprintRate * 100) + '%' : '—'
        var ttft = typeof score.ttftMs === 'number' ? Math.round(score.ttftMs) + 'ms' : '—'
        var group = offer.group
          ? h('span', { className: 'gtag vchip-free group-name', title: offer.group }, offer.group)
          : h('span', { style: { color: 'var(--faint)' } }, '默认')
        var status = row.gate
          ? h(Badge, { tone: 'warn', title: row.gate.why || row.gate.label }, row.gate.label)
          : h(Badge, { tone: 'ok' }, '可用')
        var quotaNode
        if (!row.quota) {
          quotaNode = h('div', { className: 'quota' },
            h('span', { className: 'quota-text', title: '没有配额：不限量，随便用' }, '不限'),
            h('input', quotaInputProps(offer, null)))
        } else {
          var q = row.quota
          var unitLabel = FREE_UNIT[q.unit] || '次'
          var windowLabel = q.window === 'month' ? '每月' : '每天'
          var quotaTitle = windowLabel + '重置' + (q.resetAt ? ' · ' + freeReset(q.resetAt) : '')
          if (q.limit <= 0) {
            // 0 不是「用完了」，是「这条模型停用」——别再画一根满格灰条，那看着像坏了。
            // 状态列那颗「已停用」徽标负责喊话，这里只留中性的设置值，免得一行两个同款徽标。
            quotaNode = h('div', { className: 'quota' },
              h('span', { className: 'quota-text', style: { color: 'var(--faint)' }, title: quotaTitle + ' · 上限 0 = 停用，填更大数字或清空即可恢复' }, '停用中'),
              h('input', quotaInputProps(offer, q.limit)))
          } else {
            var ratio = Math.min(1, q.used / q.limit)
            // 快用完是黄，用满是灰：进度条承担「还能不能继续用」的判断
            var fillCls = ratio >= 1 ? ' empty' : ratio >= 0.8 ? ' warn' : ''
            quotaNode = h('div', { className: 'quota' },
              h('div', { className: 'quota-track' },
                h('div', { className: 'quota-fill' + fillCls, style: { width: Math.round(ratio * 100) + '%' } })),
              h('span', { className: 'quota-text', title: quotaTitle },
                freeQty(q.used) + '/' + freeQty(q.limit) + ' ' + unitLabel),
              h('input', quotaInputProps(offer, q.limit)))
          }
        }
        return {
          cells: [
            { cls: 'mono', node: offer.upstreamName || '—' },
            model.names[offer.providerId] || '—',
            group,
            quotaNode,
            { cls: 'mono', node: fp },
            { cls: 'mono', node: ttft },
            status,
          ],
        }
      })

      return h('div', null,
        h('div', { className: 'stats' },
          freeStat('可用供给', model.usableCount + '/' + model.total, '条'),
          freeStat('平均指纹', model.avgFp === null ? '—' : Math.round(model.avgFp * 100), model.avgFp === null ? '' : '%'),
          freeStat('平均首字', model.avgTtft === null ? '—' : Math.round(model.avgTtft), model.avgTtft === null ? '' : 'ms'),
          freeStat('预计撑最久', longestText, model.longest === null ? '' : '天')),
        h(Table, { heads: ['模型', '站点', '分组', '配额', '指纹', '首字', '状态'], rows: rows, scroll: true }),
        h('p', { className: 'hint', style: { marginTop: '10px' } },
          '免费模型是探针最有价值的场景：没人会白送，最常见的偷工方式是拿小模型冒充大模型。指纹不到 100% 的那几行值得点开看看。'))
    }

    // ── 平台侧（free-platform.js）────────────────────────────────
    /** 手动建一个平台：字段与网页版一致，但「保存」要 POST /api/free/platforms（未开放）。 */
    /** 手动平台表单：Electron 没有 prompt，字段用受控组件（label 必填，额度可空）。 */
    function FreeManualForm(props) {
      var busy = Boolean(props.busy)
      var onCancel = props.onCancel || function () {}
      var onSave = props.onSave || function () {}
      var labelPair = React.useState('')
      var label = labelPair[0]
      var setLabel = labelPair[1]
      var limitPair = React.useState('')
      var limit = limitPair[0]
      var setLimit = limitPair[1]
      var unitPair = React.useState('credit')
      var unit = unitPair[0]
      var setUnit = unitPair[1]
      var windowPair = React.useState('day')
      var win = windowPair[0]
      var setWin = windowPair[1]

      function submit() {
        if (busy) return
        if (!label.trim()) { return }
        var limitNum = String(limit).trim() === '' ? null : Number(limit)
        onSave({ label: label.trim(), limit: limitNum, unit: unit, window: win })
        setLabel('')
        setLimit('')
      }

      return h('div', { className: 'form-card' },
        h('h3', { style: { margin: '0 0 4px' } }, '添加一个平台'),
        h('p', { className: 'hint', style: { margin: '0 0 14px' } },
          '只记额度也能用：能算「还能撑几天」、到期前提醒你。自动读取模型目录要等连接器。'),
        h('div', { className: 'inline-form', style: { flexWrap: 'wrap', gap: '12px' } },
          h('label', { className: 'field-inline' }, '名称',
            h('input', { type: 'text', placeholder: 'Trae', value: label, autoFocus: true, disabled: busy, style: { width: '130px' }, onChange: function (event) { setLabel(event.target.value) } })),
          h('label', { className: 'field-inline' }, '额度上限',
            h('input', { type: 'number', min: 0, step: 1, placeholder: '100', value: limit, disabled: busy, style: { width: '90px' }, onChange: function (event) { setLimit(event.target.value) } })),
          h('label', { className: 'field-inline' }, '单位',
            h('select', { value: unit, disabled: busy, style: { width: '88px' }, onChange: function (event) { setUnit(event.target.value) } },
              h('option', { value: 'credit' }, '积分'),
              h('option', { value: 'request' }, '次'),
              h('option', { value: 'token' }, 'token'))),
          h('label', { className: 'field-inline' }, '窗口',
            h('select', { value: win, disabled: busy, style: { width: '88px' }, onChange: function (event) { setWin(event.target.value) } },
              h('option', { value: 'day' }, '每天'),
              h('option', { value: 'month' }, '每月')))),
        h('div', { className: 'form-actions' },
          h('button', { type: 'button', className: 'primary', disabled: busy || !label.trim(), onClick: submit }, busy ? '保存中…' : '保存'),
          h('button', { type: 'button', className: 'ghost', onClick: onCancel }, '取消')))
    }

    var FREE_HELP = [
      '· 额度上限 —— 平台给的总量，写数字就行（20、100、500000）',
      '· 单位 —— 平台按「次」给就选次，按积分就选积分，按 token 就选 token；拿不准选积分',
      '· 窗口 —— 每天重置选「每天」，每月重置选「每月」',
      '· 平台名 —— 随便起，只用于你自己识别',
      '· 连接 —— 想让程序自动读额度就用「连接」（WorkBuddy / CodeBuddy 支持）；其余平台先手动记，用完了自己更新',
    ].join('\n')

    function FreePlatformPane(props) {
      var list = Array.isArray(props.platforms) ? props.platforms : []
      var allAccounts = Array.isArray(props.accounts) ? props.accounts : []
      var presets = Array.isArray(props.presets) ? props.presets : []
      var formOpen = Boolean(props.formOpen)
      var onToggleForm = props.onToggleForm || function () {}
      var notify = props.notify || function () {}
      var reload = props.reload || function () {}

      var busyPair = React.useState(false)
      var busy = busyPair[0]
      var setBusy = busyPair[1]
      // 连接等待状态：ref 供轮询循环读最新值，state 供渲染
      var pendingRef = React.useRef(null)
      var pendingPair = React.useState(null)
      var pending = pendingPair[0]
      var setPendingState = pendingPair[1]
      function setPending(next) { pendingRef.current = next; setPendingState(next) }
      var cancelRef = React.useRef(false)
      var accountsForPair = React.useState(null)
      var accountsFor = accountsForPair[0]
      var setAccountsFor = accountsForPair[1]

      function errText(err) {
        return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
      }

      function finishConnect(message, isError, ok) {
        setPending(null)
        cancelRef.current = false
        if (ok) {
          notify({ kind: 'ok', text: '已连接' })
          if (message) setTimeout(function () { notify({ kind: 'ok', text: message }) }, 1200)
          reload()
        } else if (message) {
          notify({ kind: isError ? 'err' : 'ok', text: message })
        }
      }

      /** 轮询授权结果：服务端说 ready 之前一直等，最长 5 分钟（与网页版 waitForConnect 同流程）。 */
      function waitForConnect(platformId, authState, accountId) {
        var deadline = Date.now() + 5 * 60 * 1000
        var ticks = 0
        function loop() {
          if (!pendingRef.current || cancelRef.current) return
          if (Date.now() > deadline) { finishConnect('授权超时，重新点一次「连接」', true); return }
          writeOp('POST', '/api/free/platforms/' + encodeURIComponent(platformId) + '/connect/poll', { state: authState, accountId: accountId }).then(function (res) {
            if (!pendingRef.current || cancelRef.current) return
            if (!res || !res.ok) { finishConnect(errText(res && res.error), true); return }
            var poll = (res.summary && res.summary.connectPoll) || {}
            if (poll.ready) { finishConnect(poll.warning || '', false, true); return }
            setPending(Object.assign({}, pendingRef.current, { elapsedMs: Date.now() - pendingRef.current.startedAt, reason: poll.reason || '' }))
            ticks += 1
            setTimeout(loop, ticks % 4 === 0 ? 1500 : 1500)
          })
        }
        setTimeout(loop, 1500)
      }

      /** 连接：POST connect 拿授权地址（local 平台没有 authUrl 是正常的），打开后轮询。 */
      function connectPlatform(platformId) {
        if (busy) return
        setBusy(true)
        writeOp('POST', '/api/free/platforms/' + encodeURIComponent(platformId) + '/connect', {}).then(function (res) {
          setBusy(false)
          if (!res || !res.ok) { notify({ kind: 'err', text: errText(res && res.error) }); return }
          var connect = (res.summary && res.summary.connect) || null
          if (!connect || (!connect.authUrl && !connect.local)) { notify({ kind: 'err', text: '平台没有返回授权地址' }); return }
          setPending({ platformId: platformId, authUrl: connect.authUrl || '', local: Boolean(connect.local), startedAt: Date.now(), elapsedMs: 0, reason: '' })
          if (connect.authUrl) {
            try { window.open(connect.authUrl, '_blank', 'noopener,noreferrer') } catch (err) {}
            notify({ kind: 'ok', text: '已打开授权页，完成后会自动回来' })
          } else {
            notify({ kind: 'ok', text: '正在读本机客户端里的登录态…' })
          }
          waitForConnect(platformId, connect.state, connect.accountId)
        })
      }

      function reopenAuth() {
        var p = pendingRef.current
        if (p && p.authUrl) {
          try { window.open(p.authUrl, '_blank', 'noopener,noreferrer') } catch (err) {}
        }
      }

      function cancelConnect() {
        cancelRef.current = true
        setPending(null)
        notify({ kind: 'ok', text: '已取消等待' })
      }

      /** 刷新：有连接器的平台去平台拉一次余额；返回体带 refreshResult（多账号可能部分失败）。 */
      function refreshPlatform(platformId) {
        if (busy) return
        setBusy(true)
        writeOp('POST', '/api/free/platforms/' + encodeURIComponent(platformId) + '/refresh', {}).then(function (res) {
          setBusy(false)
          if (res && res.ok) {
            var failed = (((res.summary || {}).refreshResult || {}).results || []).filter(function (row) { return !row.ok })
            if (failed.length) notify({ kind: 'err', text: '有 ' + failed.length + ' 个账号没刷到：' + errText(failed[0].error) })
            else notify({ kind: 'ok', text: '已刷新' })
            reload()
          } else {
            notify({ kind: 'err', text: errText(res && res.error) })
          }
        })
      }

      /** 诊断：把连接器诊断 JSON 复制到剪贴板（发给开发者定位），失败就截断放进提示。 */
      function diagnosePlatform(platformId) {
        if (busy) return
        setBusy(true)
        writeOp('POST', '/api/free/platforms/' + encodeURIComponent(platformId) + '/diagnose', {}).then(function (res) {
          setBusy(false)
          if (res && res.ok) {
            var text = JSON.stringify((res.summary || {}).diagnose, null, 2)
            var done = false
            try {
              if (navigator && navigator.clipboard) {
                navigator.clipboard.writeText(text)
                done = true
              }
            } catch (err) {}
            notify(done ? { kind: 'ok', text: '诊断信息已复制，发给开发者就能定位' } : { kind: 'ok', text: '诊断信息：' + text.slice(0, 220) })
          } else {
            notify({ kind: 'err', text: errText(res && res.error) })
          }
        })
      }

      /** 签到：用平台的活跃账号（没有就第一个账号）。 */
      function checkin(platform) {
        if (busy) return
        var accountId = platform.activeAccountId || (Array.isArray(platform.accounts) && platform.accounts[0] && platform.accounts[0].id) || null
        var mine = allAccounts.filter(function (a) { return a.platformId === platform.id })
        if (!accountId && mine.length) accountId = mine[0].id
        if (!accountId) { notify({ kind: 'err', text: '这个平台还没有账号' }); return }
        setBusy(true)
        writeOp('POST', '/api/free/accounts/' + encodeURIComponent(accountId) + '/checkin', {}).then(function (res) {
          setBusy(false)
          var r = res && res.ok ? ((res.summary || {}).checkinResult || {}) : null
          if (r && r.alreadyToday) notify({ kind: 'ok', text: '今天已经签过了' })
          else if (r && r.ok) notify({ kind: 'ok', text: r.reward ? '签到成功，+' + r.reward : '签到成功' })
          else notify({ kind: 'err', text: (r && r.message) || errText(res && res.error) })
          reload()
        })
      }

      function deletePlatform(platformId, pname) {
        if (busy) return
        if (!window.confirm('删除「' + pname + '」？它的账号和额度流水会一起删掉。')) return
        setBusy(true)
        writeOp('DELETE', '/api/free/platforms/' + encodeURIComponent(platformId), {}).then(function (res) {
          setBusy(false)
          if (res && res.ok) { notify({ kind: 'ok', text: '已删除' }); reload() }
          else notify({ kind: 'err', text: errText(res && res.error) })
        })
      }

      function deleteAccount(accountId) {
        if (busy) return
        writeOp('DELETE', '/api/free/accounts/' + encodeURIComponent(accountId), {}).then(function (res) {
          if (res && res.ok) { notify({ kind: 'ok', text: '账号已删除' }); reload() }
          else notify({ kind: 'err', text: errText(res && res.error) })
        })
      }

      function addPreset(preset, withConnect) {
        if (busy) return
        setBusy(true)
        writeOp('POST', '/api/free/platforms', { connectorId: preset.connectorId, label: preset.label, presetId: preset.id }).then(function (res) {
          setBusy(false)
          if (!res || !res.ok) { notify({ kind: 'err', text: errText(res && res.error) }); return }
          notify({ kind: 'ok', text: '已添加「' + preset.label + '」' })
          reload()
          var platformId = (res.summary || {}).platformResult && res.summary.platformResult.id
          if (withConnect && preset.connectorId !== 'manual' && platformId) connectPlatform(platformId)
        })
      }

      /** 手动平台保存：先建平台，manual + 填了上限就再挂一个「主账号」把额度记上。 */
      function saveManual(fields, onDone) {
        if (busy) return
        setBusy(true)
        writeOp('POST', '/api/free/platforms', { connectorId: 'manual', label: fields.label }).then(function (res) {
          if (!res || !res.ok) { setBusy(false); notify({ kind: 'err', text: errText(res && res.error) }); return }
          var platformId = (res.summary || {}).platformResult && res.summary.platformResult.id
          var finish = function (text) { setBusy(false); onDone(text) }
          if (platformId && fields.limit !== null && isFinite(fields.limit)) {
            writeOp('POST', '/api/free/accounts', {
              platformId: platformId,
              label: '主账号',
              quota: { unit: fields.unit, limit: fields.limit, used: 0, window: fields.window },
            }).then(function (res2) {
              if (res2 && !res2.ok) notify({ kind: 'err', text: '平台已添加，但账号没建出来：' + errText(res2 && res2.error) })
              finish('已添加「' + fields.label + '」')
            })
          } else {
            finish('已添加「' + fields.label + '」')
          }
        })
      }

      // 内置平台里「还没添加」的那些，作为卡片直接摆出来——用户不用先知道自己要加什么
      var addedPresets = {}
      var addedConnectors = {}
      list.forEach(function (p) {
        if (p.presetId) addedPresets[p.presetId] = true
        if (p.connectorId && p.connectorId !== 'manual') addedConnectors[p.connectorId] = true
      })
      var available = presets.filter(function (p) {
        if (addedPresets[p.id]) return false
        return !(p.connectorId !== 'manual' && addedConnectors[p.connectorId])
      })

      var presetBlock = available.length
        ? h('div', null,
            h('h3', { className: 'section-title', style: { marginTop: '20px' } }, '内置平台'),
            h('div', { className: 'grid preset-grid' }, available.map(function (p) {
              return h('div', { className: 'preset-card', key: p.id },
                h('div', { className: 'preset-main' }, freeAvatar(p.label),
                  h('div', { className: 'preset-text' }, h('h3', null, p.label), h('div', { className: 'meta' }, p.note || ''))),
                h('div', { className: 'preset-actions' },
                  h('button', { type: 'button', className: 'ghost tiny', disabled: busy, onClick: function () { addPreset(p, false) } }, '添加'),
                  p.connectorId !== 'manual' ? h('button', { type: 'button', className: 'tiny', disabled: busy, onClick: function () { addPreset(p, true) } }, '添加并连接') : null))
            })))
        : null

      var helpBlock = h('div', { className: 'alert calm', style: { marginTop: '18px', alignItems: 'flex-start' } },
        h('span', { className: 'grow', style: { lineHeight: 1.75 } },
          h('b', null, '参数怎么填'),
          h('span', { className: 'desc', style: { display: 'block', marginTop: '2px', whiteSpace: 'pre-line' } }, FREE_HELP)))

      if (!list.length) {
        return h('div', null, presetBlock, helpBlock,
          formOpen
            ? h(FreeManualForm, { busy: busy, onCancel: onToggleForm, onSave: saveManual })
            : h('div', { style: { marginTop: '14px' } },
                h('button', { type: 'button', onClick: onToggleForm },
                  '手动添加一个不在列表里的平台')))
      }

      function isConnected(p) { return Boolean(p && p.connected) }
      var connected = list.filter(isConnected)

      // 汇总只看「现在能用多少」，并按单位分开算：积分和 token 相加是无意义的数字
      var totals = {}
      freeDedupe(allAccounts).forEach(function (a) {
        var unit = (a && a.quota && a.quota.unit) || 'credit'
        var value = freeRemaining(a)
        if (!isFinite(value)) return
        totals[unit] = (totals[unit] || 0) + value
      })
      var units = Object.keys(totals)
      var totalLabel = units.length === 0
        ? '0'
        : units.length === 1
          ? freeInt(totals[units[0]])
          : units.map(function (u) { return freeInt(totals[u]) + ' ' + (FREE_UNIT[u] || '积分') }).join(' · ')

      var today = freeDayKey()
      var checkable = allAccounts.filter(function (a) {
        var owner = null
        list.forEach(function (p) { if (p.id === a.platformId) owner = p })
        return owner ? owner.canCheckin !== false : false
      })
      var checkedToday = checkable.filter(function (a) { return a.lastCheckinAt && freeDayKey(a.lastCheckinAt) === today }).length

      var cards = list.map(function (platform) {
        var isOn = isConnected(platform)
        var mine = allAccounts.filter(function (a) { return a.platformId === platform.id })
        var quota = freeAggregate(freeDedupe(mine))
        var name = platform.label || platform.connectorId || '—'
        var unitLabel = FREE_UNIT[(quota && quota.unit) || 'credit'] || '积分'
        var dot = h('span', { title: isOn ? '已连接' : '未连接', style: { display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', marginLeft: '7px', verticalAlign: 'middle', background: isOn ? 'var(--accent)' : 'var(--faint)' } })
        // 自动连接走的是平台未公开的接口，标出来免得用户以为是官方支持
        var beta = platform.connectorId && platform.connectorId !== 'manual'
          ? h('span', { className: 'badge', style: { marginLeft: '7px' }, title: '自动连接使用平台未公开接口，可能随平台升级失效' }, '实验性')
          : null
        var isPending = Boolean(pending) && pending.platformId === platform.id
        var meta = isOn
          ? mine.length + ' 个账号'
          : isPending
            ? pending.local ? '正在读本机客户端里的登录态…' : '等待授权… 已 ' + Math.round((pending.elapsedMs || 0) / 1000) + ' 秒'
            : '尚未连接'

        var body
        if (isOn) {
          var when = (quota && quota.window) === 'month' ? '本月' : '今日'
          var hasLimit = Boolean(quota && quota.hasLimit)
          var pct = hasLimit ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0
          var fillClass = pct >= 100 ? ' empty' : pct >= 80 ? ' warn' : ''
          var quotaText = !quota ? '—' : hasLimit
            ? when + '已用 ' + freeInt(quota.used) + '/' + freeInt(quota.limit) + ' ' + unitLabel
            : '剩余 ' + freeInt(quota.remaining) + ' ' + unitLabel
          var resetText = freeRelative(freeResetAt(quota))
          var cycle = Number(quota && quota.cycleRemaining)
          var capacity = Number(quota && quota.capacity)
          var hasCycle = isFinite(cycle)
          var cycleLine = !hasCycle ? null : cycle <= 0
            ? h('div', { className: 'hint', style: { color: 'var(--danger)' } }, '本周期已用满，' + resetText + '重置')
            : h('div', { className: 'hint' }, isFinite(capacity) && capacity > 0
                ? '本周期还剩 ' + freeInt(cycle) + '/' + freeInt(capacity) + ' ' + unitLabel
                : '本周期还剩 ' + freeInt(cycle) + ' ' + unitLabel)
          var capacityLine = hasCycle && isFinite(capacity) && capacity > 0 && capacity !== cycle
            ? h('div', { className: 'hint' }, '套餐容量 ' + freeInt(capacity) + ' ' + unitLabel)
            : null
          var bonus = Number(quota && quota.bonusTokens)
          var bonusLine = isFinite(bonus) && bonus > 0
            ? h('div', { className: 'hint' }, '另有赠量 ' + freeInt(bonus) + ' ' + unitLabel + '（按次消耗，不计入本周期）')
            : null
          body = h('div', null,
            h('div', { className: 'quota', style: { marginTop: '12px' } },
              hasLimit ? h('div', { className: 'quota-track' },
                h('div', { className: 'quota-fill' + fillClass, style: { width: pct + '%' } })) : null,
              h('span', { className: 'quota-text' }, quotaText)),
            cycleLine, capacityLine, bonusLine,
            hasCycle ? null : h('div', { className: 'hint' }, '下次重置：' + resetText))
        } else if (isPending) {
          body = h('div', null,
            h('div', { className: 'hint' }, pending.local
              ? 'ZCode 额度就在本机客户端里，正在读取…读到就会自动出现在卡片上。'
              : '已打开授权页。在浏览器里登录，如果弹出「打开 WorkBuddy」，先点取消、留在网页上，直到页面显示授权成功。'),
            pending.reason ? h('div', { className: 'hint', style: { color: 'var(--faint)' } }, '最近状态：' + pending.reason) : null)
        } else {
          body = h('div', { className: 'hint' }, '连接后自动读取模型目录、剩余积分与重置时间。')
        }

        var del = h('button', { type: 'button', className: 'ghost danger', disabled: busy, title: '删除平台（账号与额度流水一起删）', onClick: function () { deletePlatform(platform.id, name) } }, '删除')
        var accountsToggle = h('button', { type: 'button', className: accountsFor === platform.id ? 'primary' : 'ghost', disabled: busy, title: '查看这个平台的账号与额度', onClick: function () { setAccountsFor(accountsFor === platform.id ? null : platform.id) } }, '账号')
        var actions = isOn
          ? [platform.canCheckin !== false ? h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: function () { checkin(platform) } }, '签到') : null,
             accountsToggle,
             h('button', { type: 'button', className: 'ghost', disabled: busy, title: '有连接器的平台去平台拉一次余额', onClick: function () { refreshPlatform(platform.id) } }, '刷新'),
             h('button', { type: 'button', className: 'ghost', disabled: busy, title: '诊断信息复制到剪贴板，发给开发者定位', onClick: function () { diagnosePlatform(platform.id) } }, '诊断'),
             del]
          : isPending
            ? [h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: reopenAuth }, '重新打开授权页'),
               h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: cancelConnect }, '取消'),
               del]
            : [h('span', { className: 'badge' }, '尚未连接'),
               h('button', { type: 'button', className: 'ghost', disabled: busy, onClick: function () { connectPlatform(platform.id) } }, '连接'),
               del]

        return h('div', { className: 'card', key: platform.id || platform.connectorId },
          h('div', { className: 'card-head' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 } },
              freeAvatar(name),
              h('div', { style: { minWidth: 0 } },
                h('h3', { style: { display: 'flex', alignItems: 'center' } }, name, dot, beta),
                h('div', { className: 'meta' }, meta)))),
          body,
          accountsFor === platform.id
            ? h('div', { className: 'prov-detail', style: { marginTop: '10px' } },
                mine.length === 0
                  ? h('div', { className: 'hint' }, '这个平台还没有账号。')
                  : mine.map(function (a) {
                      var aq = a && a.quota
                      return h('div', { key: a.id, className: 'keyrow' },
                        h('span', null, (a && a.label) || '账号'),
                        h('span', { className: 'dim' }, aq
                          ? aq.hasLimit
                            ? freeInt(aq.used) + '/' + freeInt(aq.limit) + ' ' + (FREE_UNIT[aq.unit] || '积分')
                            : '剩余 ' + freeInt(freeRemaining(a))
                          : '—'),
                        h('span', { className: 'grow' }),
                        h('button', {
                          type: 'button', className: 'ghost danger tiny', disabled: busy,
                          title: '删除这个账号？它的额度流水会一起删掉。',
                          onClick: function () { if (window.confirm('删除这个账号？它的额度流水会一起删掉。')) deleteAccount(a.id) },
                        }, '删除'))
                    }))
            : null,
          h('div', { className: 'card-actions', style: { marginTop: '12px' } }, actions))
      })

      return h('div', null,
        h('div', { className: 'stats' },
          freeStatIcon('已连接平台', connected.length, '个', 'servers', 'tint-muted'),
          freeStatIcon('账号', allAccounts.length, '个', 'layers', 'tint-accent'),
          freeStatIcon('剩余额度', totalLabel, '', 'wallet', 'tint-muted'),
          freeStatIcon('今日已签', checkedToday + '/' + checkable.length, '', 'receipt', 'tint-warn')),
        h('div', { className: 'note-card', style: { marginBottom: '10px' } },
          h('b', null, '平台积分仅用于展示余额'),
          h('span', { className: 'desc', style: { display: 'block', marginTop: '2px' } },
            '各平台对第三方调用检测严格（反代/客户端识别），为避免账号风控，「把平台额度接入网关代发对话」已暂停开发。这里的积分只能看、不能通过网关消耗；要在客户端用，请去对应平台自己的入口。')),
        h('div', { className: 'toolbar', style: { margin: '0 0 10px' } },
          h('span', { className: 'hint', style: { margin: 0 } }, '额度是平台给的总量，用完自己更新；想自动读就点「连接」。'),
          h('span', { className: 'grow' }),
          h('button', { type: 'button', className: 'ghost tiny', disabled: busy, onClick: onToggleForm }, '手动添加')),
        h('div', { className: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' } }, cards),
        formOpen ? h(FreeManualForm, { busy: busy, onCancel: onToggleForm, onSave: saveManual }) : null,
        presetBlock,
        helpBlock)
    }

    // ── 整页 ──────────────────────────────────────────────────────

    // 接入免费模型开关：写 settings.dshFreeModels，「接入」页的模型列表按它过滤
    // （daemon 侧 applyDshSettings 落库；裸名只路由付费池，所以免费模型以 free/ 前缀接入）。
    function FreeDshSwitch(props) {
      var env = props || {}
      var settings = (env.state && env.state.settings) || {}
      var on = settings.dshFreeModels === true
      var busyPair = React.useState(false)
      var busy = busyPair[0]
      var setBusy = busyPair[1]
      var errPair = React.useState('')
      var err = errPair[0]
      var setErr = errPair[1]

      function toggle(next) {
        if (busy) return
        setBusy(true)
        setErr('')
        writeOp('PATCH', '/api/settings', { dshFreeModels: next }).then(function (r) {
          setBusy(false)
          if (r && r.ok) {
            if (typeof env.reload === 'function') env.reload()
          } else {
            setErr('保存失败：' + String((r && r.error) || '未知错误'))
          }
        })
      }

      return h(
        'div',
        { className: 'card free-dsh-card' },
        h(
          'label',
          { className: 'switch', title: on ? '点击关闭：接入页不再列出免费池模型' : '点击打开：免费池模型以 free/ 前缀出现在接入页' },
          h('input', {
            type: 'checkbox',
            checked: on,
            disabled: busy,
            onChange: function () {
              toggle(!on)
            },
          }),
          h('span', { className: 'switch-track' }, h('span', { className: 'switch-knob' })),
          h(
            'span',
            { className: 'switch-text' },
            h('b', null, '接入免费模型'),
            h(
              'span',
              null,
              '开：免费池模型以 free/模型名 出现在「接入」页的模型列表，写进 DSH 后调用强制走免费通道；关：接入页只列付费模型。免费池与付费池在 daemon 侧分开路由。',
            ),
          ),
        ),
        err ? h('p', { className: 'msg-line is-err', role: 'alert' }, err) : null,
      )
    }

    function FreeView(props) {
      var env = freeEnv(props)
      var pool = env.state.freePool || {}
      var relay = freeRelayRows(env.state)
      var platforms = Array.isArray(pool.platforms) ? pool.platforms : []
      var accounts = Array.isArray(pool.accounts) ? pool.accounts : []
      var presets = (env.state.catalog && Array.isArray(env.state.catalog.platforms) && env.state.catalog.platforms) || []
      var panePair = React.useState('relay')
      var pane = panePair[0]
      var setPane = panePair[1]
      var formPair = React.useState(false)
      var formOpen = formPair[0]
      var setFormOpen = formPair[1]
      var msgPair = React.useState(null)
      var msg = msgPair[0]
      var setMsg = msgPair[1]

      function segButton(id, label, count) {
        return h('button', { type: 'button', className: pane === id ? 'active' : undefined, onClick: function () { setPane(id) } },
          label, h('span', { className: 'seg-count' }, count))
      }

      return h('section', { className: 'view' },
        FreeNote(),
        h(FreeDshSwitch, { state: env.state, api: env.api, reload: env.reload }),
        msg
          ? h('p', { className: 'msg-line ' + (msg.kind === 'err' ? 'is-err' : 'is-ok'), role: msg.kind === 'err' ? 'alert' : 'status' }, msg.text)
          : null,
        h('div', { className: 'seg' }, segButton('relay', '中转站免费模型', relay.length), segButton('platform', '平台积分', platforms.length)),
        h('div', { style: { marginTop: '16px' } },
          pane === 'relay'
            ? h(FreeRelayPane, { relay: relay, providers: env.state.providers || [], crossPane: pool.crossPane || 'remaining', notify: setMsg, reload: env.reload })
            : h(FreePlatformPane, {
                platforms: platforms,
                accounts: accounts,
                presets: presets,
                formOpen: formOpen,
                onToggleForm: function () { setFormOpen(!formOpen) },
                pending: null,
              })))
    }

    // ── part: 30-gateway.js ──
    /**
     * 接入视图（原「网关」页，2026-11-02 改版：网关挪到第 2 个页签并更名「接入」）。
     *
     * 页面职责收敛为两块：
     *   1. 「模型接入」卡（自概览页挪入）——把 ManageAPI 的模型写进 DSH 的 provider 分组；
     *      原「网关入口」卡撤掉，接入地址（一行 + 复制）与「网关未启用」告警收编进本卡。
     *      0.6.0 起接入地址补到三种方言（OpenAI / Anthropic / Gemini），均共用同一把 Key。
     *   2. 「最近请求」路由决策表——逐请求观测，原样保留。
     *
     * ## 为什么这里没有 Key
     *
     * 网页版把网关 Key 当成「客户端接入凭证」展示（脱敏 + 复制）。对 DSH 用户来说这条路径
     * 没有意义：模型已经在 DSH 的 provider 列表里（「模型接入」卡片负责写进去），用户不需要
     * 拿 Key 去填别的客户端。而 `state.gateway.keys[].key` 是**明文密钥**，留在 state 里被
     * 前端接触只会增加泄漏面——所以这里连脱敏串都不渲染，整块 Key 相关 UI（Key 表、把 Key
     * 数 badge、路由日志里的 Key 列、复制到剪贴板的按钮）全部移除。
     *
     * daemon 侧的 `/v1` 与 Key 校验**保持不变**：DSH 的 manage-api provider 仍走
     * `http://127.0.0.1:<port>/v1` + `MANAGE_API_API_KEY`，停掉它会把这个 provider 一起打死。
     * 页面只是不再展示、不再引导用户复制它们。
     *
     * 网关开关：PATCH /api/gateway（2026-11-02 独立化进写白名单），收在「模型接入」卡里——
     * 未启用时告警条带「打开网关」，运行中在地址行给「关闭网关」（带确认）。Key 依旧不展示。
     */

    var GATEWAY_CN = ['deepseek', 'glm', 'chatglm', 'qwen', 'kimi', 'moonshot', 'doubao', 'hunyuan', 'ernie', 'minimax', 'abab', 'spark', 'yi', 'k3']
    var GATEWAY_OVERSEAS = { gpt: 'vchip-openai', o1: 'vchip-openai', o3: 'vchip-openai', o4: 'vchip-openai', codex: 'vchip-openai', claude: 'vchip-anthropic', gemini: 'vchip-google' }

    function gatewayEnv(props) {
      var p = props || {}
      var api = p.api || {}
      return { api: api, state: pickState({ state: p.state || api.state || null }), reload: p.onReload || api.reload || function () {} }
    }

    /** 与网页版 formatTokens 同口径：B / M / K。实现只有一份（基座 fmtTokenCount），
     *  用量页的 usageFormatTokens 也走它。 */
    function gatewayTokens(value) {
      return fmtTokenCount(value)
    }

    /** 复制到剪贴板：与页面里其它复制按钮同一套（navigator.clipboard），不可用时静默。 */
    function gatewayCopy(text) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(String(text || ''))
        }
      } catch (err) {
        /* 非安全上下文或缺权限：不打断操作 */
      }
      return null
    }

    /**
     * 「网关入口」的一行：方言 / 地址 / 复制。
     * OpenAI 用 /v1 baseUrl（Responses 也在同一入口的 /v1/responses），
     * Anthropic / Gemini 客户端会自己拼 /v1/messages、/v1beta，所以填根地址。
     */
    function gatewayEntryRow(label, url, title, btnLabel) {
      return h(
        'div',
        { className: 'keyrow' },
        h('span', { style: { width: '78px', color: 'var(--muted)' } }, label),
        h('span', { className: 'mono grow', title: url }, url),
        h('button', { type: 'button', className: 'ghost tiny', title: title || '复制入口地址', onClick: function () { gatewayCopy(url) } }, btnLabel || '复制'),
      )
    }

    function gatewayDateTime(iso) {
      var d = new Date(iso)
      if (!isFinite(d.getTime())) return '—'
      function pad(n) { return String(n).length < 2 ? '0' + n : String(n) }
      return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
    }

    /** 模型前缀 → 厂商胶囊 class（与 free-relay.js 的 vendorChipClass 同一套判定）。 */
    function gatewayVendorChip(modelName) {
      var first = String(modelName || '').toLowerCase().split(/[-_./:]/)[0]
      if (!first) return ''
      if (GATEWAY_CN.indexOf(first) >= 0) return 'vchip-cn'
      if (GATEWAY_OVERSEAS[first]) return GATEWAY_OVERSEAS[first]
      if (!/[0-9]/.test(first)) return ''
      var stem = first.match(/^[a-z]+/)
      if (!stem) return ''
      return GATEWAY_CN.indexOf(stem[0]) >= 0 ? 'vchip-cn' : GATEWAY_OVERSEAS[stem[0]] || ''
    }

    /**
     * 「站点 × 分组」→ 胶囊色：同一分组在所有页面必须同色，所以看该分组的全部供给的聚合
     * （免费紫 / 国产蓝 / 单一家海外厂 / 混合中性），判定复用 monitorGroupChipClass。
     * 早先这里取「第一条供给」的厂商色，与站点卡、比价页的聚合口径不一致 —— 同一分组两个颜色。
     */
    function gatewayGroupChip(offers, providerId, group) {
      var list = []
      for (var i = 0; i < (offers || []).length; i++) {
        var offer = offers[i]
        if (!offer || offer.providerId !== providerId) continue
        if (String(offer.group || '') !== String(group || '')) continue
        list.push(offer)
      }
      var chipClass = typeof monitorGroupChipClass === 'function' ? monitorGroupChipClass(list) : ''
      return h('span', { className: 'vchip ' + (chipClass || ''), title: group || '' },
        h('span', { className: 'group-name' }, group || '默认'))
    }

    /**
     * 「模型接入」卡片（自概览页挪入）：把 ManageAPI 的模型接进 DSH 自己的 provider 列表
     * + 设为默认模型。
     *
     * 数据来源两处：
     *   - 可选模型 = `state.modelIndex` 去掉 `state.settings.panelIgnoredModels`（面板自己的忽略名单，
     *     与路由端 `ignoredModels` 各走各的：面板里忽略不影响网关/网页版）
     *   - DSH 侧现状 = `GET /api/manage-api/dsh-model`（由 host 半边读 configEditor + agentDefaultModel）
     *
     * 选择即保存（单选 + 持久化）：选中后 POST 同一个端点，host 侧幂等追加到
     * provider 分组的 `models` 列表并调用 `agentDefaultModel.saveSelection()`。
     */
    function autoDshModelRows(state) {
      var raw = state || {}
      var snapshot = raw && raw.state && typeof raw.state === 'object' ? raw.state : raw
      var index = Array.isArray(snapshot.modelIndex) ? snapshot.modelIndex : []
      var settings = snapshot.settings || {}
      var ignored = panelIgnoreList(settings)
      var ignoredSet = {}
      for (var i = 0; i < ignored.length; i++) ignoredSet[ignored[i]] = true
      // 裸名只能在付费池路由（daemon 侧 resolvePool 只认 free/ 前缀强制免费），所以付费榜单
      // （state.ranked）里的名字才能裸名接入；不在榜单里的名字是免费池独有，裸名接进去也调不通，
      // 只能以 free/ 前缀接入（settings.dshFreeModels 开着才列出）。
      var ranked = Array.isArray(snapshot.ranked) ? snapshot.ranked : []
      var hasRanked = ranked.length > 0
      var paidSet = {}
      for (var r = 0; r < ranked.length; r++) {
        var key = ranked[r] && ranked[r].modelKey
        if (key) paidSet[String(key)] = true
      }
      var includeFree = settings.dshFreeModels === true
      var seen = {}
      var rows = []
      var freeRows = []
      for (var j = 0; j < index.length; j++) {
        var item = index[j]
        if (!item) continue
        var name = typeof item === 'string' ? item : item.name
        if (!name || ignoredSet[name] || seen[name]) continue
        seen[name] = true
        var sites = typeof item === 'object' && item.sites != null ? Number(item.sites) || 0 : 0
        if (hasRanked && !paidSet[name]) {
          if (includeFree) freeRows.push({ name: 'free/' + name, sites: sites, free: true })
          continue
        }
        rows.push({ name: name, sites: sites })
      }
      if (includeFree) {
        // 免费池补充段：freePool.relay（免费页同源）里 modelIndex 没有的模型也补进来。
        // 走 freeRelayRows（20-free.js）：relay 是空数组但 offers 里还有实际价 0 的供给时，
        // 它会从快照现筛一份，否则这批免费模型永远不进「模型接入」。
        var relay = typeof freeRelayRows === 'function'
          ? freeRelayRows(snapshot)
          : snapshot.freePool && Array.isArray(snapshot.freePool.relay) ? snapshot.freePool.relay : []
        var extra = {}
        for (var q = 0; q < relay.length; q++) {
          var src = relay[q] && relay[q].offer ? relay[q].offer : relay[q]
          var fname = (src && (src.modelKey || src.upstreamName)) || ''
          if (!fname || ignoredSet[fname] || seen[fname]) continue
          extra[fname] = (extra[fname] || 0) + 1
        }
        for (var fname2 in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, fname2)) {
            seen[fname2] = true
            freeRows.push({ name: 'free/' + fname2, sites: extra[fname2], free: true })
          }
        }
      }
      rows.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)) })
      freeRows.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)) })
      return rows.concat(freeRows)
    }

    /**
     * 客户端 ctx 的引用（由 lib/client.js 的 apply() 赋值）。
     *
     * 需要在面板里手动催一下「会话输入框下方的模型选择器」刷新时用得到：
     * 那个选择器的数据来自宿主 `buildModelCatalog()`，客户端把它按 Host generation
     * 缓存起来，只有 `llm/adapters-updated` / `settings/document-updated` 这类远端事件
     * 才会重拉。而我们往 DSH 写模型走的是宿主 configEditor，事件不保证送到客户端，
     * 于是会出现「配置已经写进去了、选择器里还是看不到」。
     */
    var MANAGE_CLIENT_CTX = null

    /**
     * 主动刷新模型选择器的数据源。
     *
     * 选择器插件把 `ModelCatalogDirectory` 挂在客户端服务 `ctx.modelDirectories.catalog` 上，
     * 它的 `refresh()` 会 invalidate + 重新 `remote.session.modelCatalog()`。
     * 服务或方法不存在（用户把那个内置 UI 插件关了）时静默返回 false。
     */
    function nudgeModelCatalog() {
      var ctx = MANAGE_CLIENT_CTX
      if (!ctx || typeof ctx.get !== 'function') return false
      try {
        var dirs = ctx.get('modelDirectories', false)
        var catalog = dirs && dirs.catalog
        if (catalog && typeof catalog.refresh === 'function') {
          catalog.refresh()
          return true
        }
      } catch (err) {
        /* 选择器插件没启用：静默 */
      }
      return false
    }

    function AutoDshCard(props) {
      var api = (props && props.api) || {}
      var baseUrl = (props && props.baseUrl) || ''
      var rootUrl = (props && props.rootUrl) || ''
      var gateway = (props && props.gateway) || {}
      var models = autoDshModelRows(props && props.state)
      var busyState = React.useState('')
      var busy = busyState[0]
      var setBusy = busyState[1]
      var msgState = React.useState(null)
      var msg = msgState[0]
      var setMsg = msgState[1]
      var infoState = React.useState(null)
      var info = infoState[0]
      var setInfo = infoState[1]
      var gwBusyState = React.useState(false)
      var gwBusy = gwBusyState[0]
      var setGwBusy = gwBusyState[1]

      /** 网关开关（PATCH /api/gateway，2026-11-02 进写白名单）：开/关后拉新快照刷新告警。 */
      function gatewayToggle(next, okText) {
        if (gwBusy) return
        setGwBusy(true)
        setMsg(null)
        writeOp('PATCH', '/api/gateway', { enabled: next }).then(function (res) {
          setGwBusy(false)
          if (res && res.ok) {
            setMsg({ kind: 'ok', text: okText })
            if (typeof api.reload === 'function') api.reload()
          } else {
            var err = res && res.error
            var text = err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
            setMsg({ kind: 'err', text: '网关开关失败：' + text })
          }
        })
      }

      React.useEffect(function () {
        fetchJson('dsh-model').then(function (r) {
          if (r && r.ok && r.body && r.body.dsh) setInfo(r.body.dsh)
          else setMsg({ kind: 'err', text: '读不到 DSH 现状：' + String((r && r.body && r.body.error) || (r && r.error) || '未知错误') })
        })
      }, [])

      function save(model, want) {
        if (!model || busy) return
        setBusy(model)
        setMsg(null)
        fetchJson('dsh-model', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: model, enabled: want }),
        }).then(function (r) {
          setBusy('')
          var body = (r && r.body) || {}
          if (r && r.ok && body.ok) {
            // 写完立刻催一次客户端模型目录：选择器按 Host generation 缓存，
            // 不主动 refresh 的话要等页面刷新才看得到新模型。
            var nudged = nudgeModelCatalog()
            var group = (body.state && body.state.displayName) || (info && info.displayName) || 'DSH ManageAPI'
            var text = want
              ? '已打开 ' + model + '：写进模型选择器分组「' + group + '」，并设为 DSH 默认模型'
              : '已关闭 ' + model + (body.removed === false ? '（本来就不在分组里）' : '：已从分组「' + group + '」移除')
            setMsg({ kind: 'ok', text: text + (nudged ? '，选择器已刷新。' : '；选择器没自动刷新就刷新一次页面。') })
            if (body.state) setInfo(body.state)
            if (typeof api.reload === 'function') api.reload()
          } else {
            setMsg({ kind: 'err', text: '操作失败：' + String(body.error || (r && r.error) || (r && r.text) || '未知错误') })
          }
        })
      }

      var registered = {}
      if (info && Array.isArray(info.models)) {
        for (var k = 0; k < info.models.length; k++) {
          var entry = info.models[k]
          // 宿主 `/dsh-model` 下发的 models 是 id 字符串数组；兼容老版本的对象形态 `{ id, name }`。
          var entryId = typeof entry === 'string' ? entry : entry && entry.id
          if (entryId) registered[entryId] = true
        }
      }
      var current = (info && info.selection && info.selection.provider === (info && info.provider) && info.selection.model) || ''
      var configurable = !info || info.configurable !== false
      var groupName = (info && info.displayName) || 'DSH ManageAPI'

      var body
      if (!models.length) {
        body = h(
          'div',
          { className: 'empty' },
          '没有可选的模型',
          h('span', { className: 'hint' }, '所有模型都在忽略名单里。到「比价」页 →「忽略模型」取消几个再回来。'),
        )
      } else {
        var rows = []
        for (var m = 0; m < models.length; m++) {
          var item = models[m]
          var on = Boolean(registered[item.name])
          var isDefault = on && current === item.name
          rows.push(
            h(
              'div',
              { key: item.name, className: 'switch-row auto-dsh-row' + (isDefault ? ' is-current' : '') },
              h(
                'label',
                {
                  className: 'switch',
                  title: on ? '点击关闭：从 DSH 的「' + groupName + '」分组里移除' : '点击打开：写进 DSH 的「' + groupName + '」分组',
                },
                h('input', {
                  type: 'checkbox',
                  checked: on,
                  disabled: busy != '' || !configurable,
                  onChange: function (name, next) {
                    return function () {
                      save(name, next)
                    }
                  }(item.name, !on),
                }),
                h('span', { className: 'switch-track' }, h('span', { className: 'switch-knob' })),
                h(
                  'span',
                  { className: 'switch-text' },
                  h('b', { className: 'auto-dsh-name' }, item.name,
                    item.free
                      ? h('span', { className: 'vchip vchip-free', style: { marginLeft: '6px' } }, '免费')
                      : null),
                  h(
                    'span',
                    null,
                    (item.free
                      ? '免费池' + (item.sites ? ' · ' + item.sites + ' 条供给' : '')
                      : item.sites
                        ? item.sites + ' 个站'
                        : '已不在榜单') +
                      ' · ' +
                      (isDefault ? 'DSH 当前默认模型' : on ? '已进 DSH' : '未进 DSH'),
                  ),
                ),
              ),
              isDefault ? h(Badge, { tone: 'ok' }, '默认') : null,
              on && !isDefault
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'ghost tiny',
                      disabled: busy != '',
                      onClick: function (name) {
                        return function () {
                          save(name, true)
                        }
                      }(item.name),
                    },
                    '设为默认',
                  )
                : null,
              busy === item.name ? h('span', { className: 'hint' }, '保存中…') : null,
            ),
          )
        }
        body = h(
          'div',
          { className: 'ig-list auto-dsh-list', role: 'group', 'aria-label': '选择要接进 DSH 的 ManageAPI 模型' },
          h(
            'div',
            { className: 'hint' },
            '每个模型一个开关：打开＝写进模型选择器的分组「' +
              groupName +
              '」并可用，关闭＝从该组移出。多选互不影响；默认模型是最后打开的那个，也可以点「设为默认」换。',
          ),
          rows,
        )
      }

      return h(
        'div',
        { className: 'card auto-dsh-card' },
        h(
          'div',
          { className: 'card-head' },
          h(
            'div',
            null,
            h('h3', null, '模型接入'),
            h(
              'p',
              { className: 'desc' },
              '把 ManageAPI 的模型接进 DSH：在模型选择器的独立分组「' + groupName + '」里多选，默认模型随时可换，不用改配置文件。',
            ),
          ),
          h('div', { className: 'card-actions' },
            h(Badge, null, models.length + ' 个未忽略模型'),
            gateway && gateway.enabled === false
              ? null
              : h('button', {
                  type: 'button',
                  className: 'ghost tiny',
                  disabled: gwBusy,
                  title: '关闭后本机所有走网关的调用（包括 DSH 的模型请求）都会失败',
                  onClick: function () {
                    if (window.confirm('关闭网关后，本机走网关的调用会全部失败（包括 DSH 的模型请求）。确定关闭？')) {
                      gatewayToggle(false, '网关已关闭')
                    }
                  },
                }, '关闭网关')),
        ),
        // 接入地址：原「网关入口」卡收编成一行。DSH 的 ManageAPI provider 就指向它；
        // 要在别的客户端接入请到 ManageAPI 网页版（那里能看到 Key）。
        baseUrl
          ? h(
              'div',
              null,
              gatewayEntryRow('OpenAI', baseUrl, 'OpenAI 与 Responses 共用这个入口，Responses 走 /v1/responses', '复制地址'),
              gatewayEntryRow('Anthropic', rootUrl, 'Anthropic 客户端会自动拼 /v1/messages'),
              gatewayEntryRow('Gemini', rootUrl, 'Gemini 客户端会自动拼 /v1beta'),
              h(
                'p',
                { className: 'hint' },
                'Anthropic 客户端会自动拼 /v1/messages，Gemini 客户端会自动拼 /v1beta；三种方言共用同一个 Key。',
              ),
            )
          : null,
        gateway && gateway.enabled === false
          ? h(
              'div',
              { className: 'alert danger', style: { marginBottom: '10px' } },
              h('span', { className: 'name' }, '网关未启用'),
              h('span', { className: 'grow' }),
              h('span', { className: 'desc' }, 'DSH 的模型调用会失败。'),
              h('button', {
                type: 'button',
                className: 'ghost tiny',
                disabled: gwBusy,
                onClick: function () { gatewayToggle(true, '网关已开启，模型请求恢复') },
              }, gwBusy ? '处理中…' : '打开网关'),
            )
          : null,
        body,
        info && info.selection && info.selection.provider && info.selection.model
          ? h('p', { className: 'hint' }, 'DSH 当前默认模型：' + info.selection.provider + ' / ' + info.selection.model)
          : h('p', { className: 'hint' }, 'DSH 当前还没有设置默认模型。'),
        msg
          ? h(
              'p',
              { className: 'msg-line ' + (msg.kind === 'err' ? 'is-err' : 'is-ok'), role: msg.kind === 'err' ? 'alert' : 'status' },
              msg.text,
            )
          : null,
        configurable ? null : h('p', { className: 'hint' }, '当前 DSH 版本不允许插件修改配置（configEditor 不可用），请在 profile 的 cordis.patch.yml 里手动添加模型。'),
      )
    }

    function GatewayView(props) {
      var env = gatewayEnv(props)
      var state = env.state || {}
      var gateway = state.gateway || {}
      var api = env.api || {}
      var reload = env.reload

      var health = (api && api.health) || (props && props.health) || {}
      var daemonPort = (health.daemon && health.daemon.port) || (api && api.port) || 4319
      var baseUrl = 'http://127.0.0.1:' + daemonPort + '/v1'
      var rootUrl = 'http://127.0.0.1:' + daemonPort

      var routing = Array.isArray(state.routing) ? state.routing : []
      var offers = Array.isArray(state.offers) ? state.offers : []
      var okCount = 0
      // ok-cut 也算成功：流已经完整交付，只是客户端自己先关了连接（0.5 口径）
      for (var i = 0; i < routing.length; i++) {
        var oc = routing[i] && routing[i].outcome
        if (oc === 'ok' || oc === 'ok-cut') okCount++
      }

      // 最近请求：去掉 Key 列，只留「哪个模型 → 选中哪个站点 / 分组」以及 token、耗时、结果。
      // token 口径：daemon 存的是 OpenAI 字段（prompt_tokens / completion_tokens / total_tokens），
      // 不是 Anthropic 的 input / output——原来只读 input + output，于是整列都是「—」。
      var tokenTotal = function (usage) {
        if (!usage) return 0
        var total = Number(usage.total_tokens)
        if (total > 0) return total
        var prompt = Number(usage.prompt_tokens) || Number(usage.input) || 0
        var completion = Number(usage.completion_tokens) || Number(usage.output) || 0
        return prompt + completion
      }
      var tokenTitle = function (usage) {
        if (!usage) return ''
        var prompt = Number(usage.prompt_tokens) || Number(usage.input) || 0
        var completion = Number(usage.completion_tokens) || Number(usage.output) || 0
        var cached = Number(usage.prompt_cache_hit_tokens) || Number(usage.cached_tokens) || 0
        var text = 'prompt ' + gatewayTokens(prompt) + ' / completion ' + gatewayTokens(completion)
        if (cached > 0) text += '（prompt 里 ' + gatewayTokens(cached) + ' 命中缓存）'
        return text
      }

      /**
       * 结果格：失败要说清是「谁」失败、为什么失败、试了哪几家。
       * 2026-11 之前这里只有一个「失败」按钮，用户只能去 daemon 控制台捞日志。
       */
      function gatewayOutcomeCell(row) {
        var fails = Array.isArray(row.failures) ? row.failures : []
        var lines = fails.map(function (f) {
          var who = f.providerName || '站点'
          var why = String(f.error || '未知原因')
          if (f.gatewayBlocked) return who + '：网关拦下 · ' + why
          if (f.httpStatus) return who + '：HTTP ' + f.httpStatus + ' · ' + why.replace(/^HTTP \d+ /, '')
          return who + '：' + why
        })
        var title = lines.length
          ? lines.join('\n')
          : row.note
            ? String(row.note)
            : '这条日志是旧版本记的，没有失败原因'
        var outcome = row.outcome
        var ok = outcome === 'ok'
        // 0.5 把断流拆开了：ok-cut = 流已交付、客户端先关（算成功）；client-aborted = 客户端取消
        if (ok) return h(Badge, { tone: 'ok' }, '成功')
        if (outcome === 'ok-cut') {
          return h(Badge, { tone: 'ok', title: '流已经完整交付，是客户端自己先关掉了连接' }, '已交付 · 客户端先关')
        }
        if (outcome === 'client-aborted') {
          return h(Badge, { title: '客户端中途取消，不算站点的问题' }, '取消')
        }
        var badge = h(Badge, { tone: 'danger' }, '失败')
        var reason = null
        if (row.failKind === 'request-scoped' && row.note) {
          reason = h('div', { className: 'hint', style: { margin: '2px 0 0', color: 'var(--warn)' } }, '请求本身被拦下：' + String(row.note).slice(0, 80))
        } else if (fails.length) {
          var blocked = fails.filter(function (f) { return f.gatewayBlocked }).length
          reason = h('div', { className: 'hint', style: { margin: '2px 0 0' } },
            String(fails[0].providerName || '站点') + '：' + String(fails[0].error || '').slice(0, 60) +
            (fails.length > 1 ? ' · 共试了 ' + fails.length + ' 家' : '') +
            (blocked ? '（其中 ' + blocked + ' 家是网关自己拦下的，不是站点故障）' : ''))
        }
        return h('div', { title: title }, badge, reason)
      }

      var logHeads = [
        '时间',
        '请求模型',
        '站点 / 分组',
        { label: 'token', num: true },
        { label: '尝试', num: true },
        { label: '首字', num: true },
        { label: '耗时', num: true },
        '结果',
      ]

      var logRows = []
      // daemon 的 /api/state 已经把 routing 按时间倒序（server.js: slice(-40).reverse()）。
      // 以前这里又 reverse 了一次，于是「最近请求」把最老的排在最上面，新请求反而落到表格
      // 底部（滚动区外），看着就像「数据不是最新的、点刷新没反应」。这里显式按时间倒序，
      // 不依赖上游给的顺序。
      var recent = routing
        .slice()
        .sort(function (a, b) {
          var ta = a && a.ts ? new Date(a.ts).getTime() : 0
          var tb = b && b.ts ? new Date(b.ts).getTime() : 0
          if (!isFinite(ta)) ta = 0
          if (!isFinite(tb)) tb = 0
          return tb - ta
        })
        .slice(0, 200)
      for (var r = 0; r < recent.length; r++) {
        var row = recent[r]
        if (!row) continue
        var usage = row.usage || {}
        var tokens = tokenTotal(usage)
        // 「站点 / 分组」两段都要：只看分组不知道是哪家站的，只看站点又不知道走的哪个分组。
        var selected = row.chosenOfferId
          ? h('span', { className: 'gw-pick' },
              h('span', { className: 'gw-pick-site', title: row.chosenProviderId || '' }, row.chosenProviderName || '站点'),
              h('span', { className: 'gw-pick-sep' }, '/'),
              gatewayGroupChip(offers, row.chosenProviderId, row.chosenGroup))
          : h('span', { className: 'vchip vchip-free' }, row.pool === 'free' ? '免费通道' : '未选中')
        logRows.push({
          cells: [
            { cls: 'mono dim', node: gatewayDateTime(row.ts) },
            h('span', { className: 'mono' }, row.model || '—'),
            selected,
            { num: true, node: tokens ? h('span', { title: tokenTitle(usage) }, gatewayTokens(tokens)) : '—' },
            { num: true, node: String(row.attempts == null ? 1 : row.attempts) },
            { num: true, node: row.ttftMs == null ? '—' : Math.round(row.ttftMs) + 'ms' },
            { num: true, node: row.latencyMs == null ? '—' : (row.latencyMs / 1000).toFixed(1) + 's' },
            gatewayOutcomeCell(row),
          ],
        })
      }

      var logTable = logRows.length
        ? h(Table, { heads: logHeads, rows: logRows, scroll: true })
        : h('div', { className: 'empty' }, '还没有请求经过网关', h('span', { className: 'hint' }, '通过 DSH 或别的客户端调用 ManageAPI 后，这里会按请求列出选站过程。'))

      // 原来这里是「h3 最近请求」塞进表格容器 + 一行 .group-head「路由决策 37 / 40 成功」，
      // 读起来像残留的分区标签；改成页面里其它卡一样的 card + card-head。
      // 「最新」给到秒：这一行是判断「刷新有没有生效」最直接的锚点，
      // 只到分钟的话同一分钟内连点两次刷新看起来毫无变化。
      var gatewayClock = function (iso) {
        var d = new Date(iso)
        if (!isFinite(d.getTime())) return '—'
        var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n) }
        return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
      }
      var newestText = recent.length ? ' · 最新 ' + gatewayClock(recent[0].ts) : ''
      var logBlock = h('div', { className: 'card' },
        h('div', { className: 'card-head' },
          h('div', null,
            h('h3', null, '最近请求'),
            h('div', { className: 'meta' }, '按时间倒序 · 最近 ' + recent.length + ' 条' + newestText + ' · 成功 ' + okCount + ' / ' + routing.length)),
          h('span', { className: 'hint', style: { margin: 0 } }, '站点 / 分组 = 这次请求实际选中的供给')),
        h('div', { className: 'table-wrap' }, logTable),
      )

      return h('section', { className: 'view' },
        h('div', { className: 'view-head' },
          h('div', null,
            h('h2', null, '接入'),
            h('p', { className: 'desc' }, '把 ManageAPI 的模型接进 DSH，并观测每个请求实际走到了哪个站点。'),
          ),
          h('div', { className: 'view-actions' }, h('button', { className: 'ghost', onClick: reload }, '刷新')),
        ),
        h(AutoDshCard, { state: props.state, api: api, baseUrl: baseUrl, rootUrl: rootUrl, gateway: gateway }),
        logBlock,
      )
    }

    // ── part: 40-benchmark.js ──
    /**
     * 基准价视图。移植自网页版 renderBenchmark()（web/app.js:2778-2917）与它
     * 依赖的汇率小件（fxState / fxNoteHtml / rateCny）。
     *
     * 这是宽页：默认只展开「与本地供给相关」和「手动改过」的基准价，其余收进
     * 折叠行；搜索时强制看全部（搜索意图就是找，别再分层）。
     *
     * 写操作（2026-11-02 独立化第四批起全部接通）：单条编辑走 PUT /api/benchmarks
     * （整条 entry 回写）、删除走 DELETE、三种导入（从站 / 广场 / 内置参考价）
     * 各自的 POST 都在白名单里；「汇率」走 PATCH /api/settings（显示币种在顶栏统一开关）。
     */

    var BENCH_IMPORT_HINT = '从站点导入官方价：优先用「令牌」读该站的「可用渠道」（数据最全，不要求开广场），读不到再回落「模型广场」。只补空缺、不覆盖你已有的条目。'

    function benchmarkEnv(props) {
      var p = props || {}
      var api = p.api || {}
      return { api: api, state: pickState({ state: p.state || api.state || null }), reload: p.onReload || api.reload || function () {} }
    }

    function benchmarkAgo(iso) {
      if (!iso) return '还没采过'
      var ms = Date.now() - new Date(iso).getTime()
      if (!isFinite(ms)) return '—'
      if (ms < 60 * 1000) return '刚刚'
      var minutes = Math.floor(ms / 60000)
      if (minutes < 60) return minutes + ' 分钟前'
      var hours = Math.floor(minutes / 60)
      if (hours < 24) return hours + ' 小时前'
      return Math.floor(hours / 24) + ' 天前'
    }

    /** 汇率：设置里存的是 settings.fx.rates.CNY，老快照可能只有 fxUsdCny。 */
    function benchmarkRate(state) {
      var settings = state.settings || {}
      var fromFx = Number(settings.fx && settings.fx.rates && settings.fx.rates.CNY)
      if (isFinite(fromFx) && fromFx > 0) return fromFx
      var legacy = Number(settings.fxUsdCny)
      return isFinite(legacy) && legacy > 0 ? legacy : 7.2
    }

    function benchmarkFx(state) {
      var raw = state.settings && state.settings.fx
      return {
        manual: Boolean(raw && raw.manual),
        source: (raw && raw.source) || 'default',
        updatedAt: (raw && raw.updatedAt) || null,
      }
    }

    function BenchmarkView(props) {
      var env = benchmarkEnv(props)
      var state = env.state
      var reload = env.reload
      var benchmarks = state.benchmarks || {}
      var providers = Array.isArray(state.providers) ? state.providers : []
      var offers = Array.isArray(state.offers) ? state.offers : []
      var settings = state.settings || {}
      var reference = state.reference || {}

      var filterPair = React.useState('')
      var filter = filterPair[0]
      var setFilter = filterPair[1]
      var showAllPair = React.useState(false)
      var showAll = showAllPair[0]
      var setShowAll = showAllPair[1]
      var msgPair = React.useState('')
      var message = msgPair[0]
      var setMessage = msgPair[1]
      var fxBusyPair = React.useState(false)
      var fxBusy = fxBusyPair[0]
      var setFxBusy = fxBusyPair[1]

      var filterText = String(filter || '').trim().toLowerCase()

      var entries = React.useMemo(
        function () {
          return Object.keys(benchmarks)
            .filter(function (key) {
              if (!filterText) return true
              var entry = benchmarks[key] || {}
              return key.toLowerCase().indexOf(filterText) >= 0 || String(entry.display || '').toLowerCase().indexOf(filterText) >= 0
            })
            .sort(function (a, b) { return a.localeCompare(b) })
            .map(function (key) { return [key, benchmarks[key] || {}] })
        },
        [benchmarks, filterText],
      )

      // 与本地供给相关的判定：基准 key 被任何一条供给引用（benchmarkKey / modelKey / upstreamName 任一命中）
      var usedKeys = React.useMemo(
        function () {
          var set = {}
          offers.forEach(function (o) {
            ;[o.benchmarkKey, o.modelKey, o.upstreamName].forEach(function (k) {
              if (k) set[String(k).toLowerCase()] = true
            })
          })
          return set
        },
        [offers],
      )

      function isRelevant(pair) {
        return Boolean(usedKeys[pair[0].toLowerCase()]) || String(pair[1].source || '') === 'manual'
      }

      // 搜索时强制看全部（搜索意图就是找，别再分层）
      var layering = !filterText && !showAll
      var matching = layering ? entries.filter(isRelevant) : entries
      // 相关条目为空时不分层：新用户还没有供给，全部折叠会让页面空白，看起来像「导入失败」
      if (layering && matching.length === 0 && entries.length > 0) matching = entries
      var relevantCount = entries.filter(isRelevant).length
      var restCount = entries.length - (layering ? matching.length : relevantCount)

      // 来源值的展示友好化（来源是低频诊断信息，降为模型列的小字）
      function sourceLabel(source) {
        var s = String(source || 'manual')
        if (s === 'manual') return ''
        if (s === 'seed') return '内置'
        if (s.indexOf('reference:') === 0) return '参考价 · ' + s.slice('reference:'.length)
        if (s.indexOf('imported:') === 0) {
          var pid = s.slice('imported:'.length)
          var hit = null
          providers.forEach(function (p) { if (p.id === pid) hit = p })
          return '从站导入 · ' + (hit ? hit.name : pid)
        }
        return s
      }

      function patchSettings(payload, okText) {
        return writeOp('PATCH', '/api/settings', payload).then(function (res) {
          if (!res || res.ok === false) {
            setMessage('失败：' + ((res && res.error) || '写操作被拒绝'))
            return
          }
          setMessage(okText)
          reload()
        })
      }

      var benchBusyPair = React.useState(false)
      var benchBusy = benchBusyPair[0]
      var setBenchBusy = benchBusyPair[1]
      var importProviderPair = React.useState(providers[0] ? providers[0].id : '')
      var importProvider = importProviderPair[0]
      var setImportProvider = importProviderPair[1]
      var importModePair = React.useState('official')
      var importMode = importModePair[0]
      var setImportMode = importModePair[1]

      // 新增基准价表单（网页版同款）：币种必选，保存走 PUT /api/benchmarks
      var benchAddPair = React.useState(false)
      var benchAddOpen = benchAddPair[0]
      var setBenchAddOpen = benchAddPair[1]
      var addKeyPair = React.useState('')
      var addKey = addKeyPair[0]
      var setAddKey = addKeyPair[1]
      var addInPair = React.useState('')
      var addIn = addInPair[0]
      var setAddIn = addInPair[1]
      var addOutPair = React.useState('')
      var addOut = addOutPair[0]
      var setAddOut = addOutPair[1]
      var addCurrencyPair = React.useState('')
      var addCurrency = addCurrencyPair[0]
      var setAddCurrency = addCurrencyPair[1]

      function saveNewBenchmark() {
        var key = String(addKey || '').trim()
        if (!key) { setMessage('先填模型名'); return }
        if (addCurrency !== 'USD' && addCurrency !== 'CNY') { setMessage('新增基准价必须选币种（USD 或 CNY）'); return }
        var hasIn = String(addIn || '').trim() !== ''
        var hasOut = String(addOut || '').trim() !== ''
        if (!hasIn && !hasOut) { setMessage('至少填一个价格'); return }
        if (benchBusy) return
        setBenchBusy(true)
        writeOp('PUT', '/api/benchmarks', {
          modelKey: key,
          in: hasIn ? Number(addIn) : null,
          out: hasOut ? Number(addOut) : null,
          currency: addCurrency,
        }).then(function (res) {
          setBenchBusy(false)
          if (!res || res.ok === false) { setMessage('新增失败：' + benchErr(res && res.error)); return }
          setBenchAddOpen(false)
          setAddKey(''); setAddIn(''); setAddOut(''); setAddCurrency('')
          setMessage('已新增基准价「' + key + '」')
          reload()
        })
      }

      /** 导入按钮：按模式分流（官方价 / 该站已填价覆盖）。 */
      function runBenchImportNow() {
        if (benchBusy) return
        if (importMode === 'offers') runBenchImport('plaza')
        else runBenchImport('import')
      }

      /**
       * 哪些基准 key 被「声明了报价币种的站点」引用，以及那些站点声明的是什么币。
       * 币种真源是站点卡片上的「报价币种」；基准价页只负责显示，不再让人二次选。
       */
      var benchDeclared = React.useMemo(
        function () {
          var providerById = {}
          providers.forEach(function (p) { providerById[p.id] = p })
          var map = {}
          function note(key, providerId) {
            if (!key) return
            var p = providerById[providerId]
            if (!p || !p.priceCurrency) return
            var k = String(key).toLowerCase()
            if (!map[k]) map[k] = { set: {}, names: [] }
            if (!map[k].set[p.priceCurrency]) {
              map[k].set[p.priceCurrency] = true
              map[k].names.push(p.name)
            }
          }
          offers.forEach(function (o) {
            if (o.delistedAt) return
            note(o.benchmarkKey || o.modelKey || o.upstreamName, o.providerId)
          })
          return map
        },
        [offers, providers],
      )

      /**
       * 引用：每条供给只按「它实际用的那一把 key」算一次，并按站点去重
       * （benchmarkKey || modelKey || upstreamName —— 与 daemon 查基准价的口径一致）。
       * 以前三个 key 各 +1，同一条供给会被算成三次，所以对不上网页版。
       */
      var benchUsage = React.useMemo(
        function () {
          var map = {}
          offers.forEach(function (o) {
            var used = String(o.benchmarkKey || o.modelKey || o.upstreamName || '')
            if (!used) return
            var key = used.toLowerCase()
            if (!map[key]) map[key] = {}
            map[key][String(o.providerId)] = true
          })
          return map
        },
        [offers],
      )
      var benchRefCount = React.useMemo(
        function () {
          var map = {}
          Object.keys(benchUsage).forEach(function (key) { map[key] = Object.keys(benchUsage[key]).length })
          return map
        },
        [benchUsage],
      )
      var providerNameOf = (function () {
        var map = {}
        providers.forEach(function (p) { map[p.id] = p.name })
        return function (id) { return map[id] || id }
      })()

      /** 引用格：被几个站引着（站点名放 title），没人用就灰字「未引用」。 */
      function benchUsageCell(key) {
        var ids = benchUsage[String(key).toLowerCase()]
        var count = ids ? Object.keys(ids).length : 0
        if (!count) {
          return h('span', { style: { color: 'var(--faint)' }, title: '没有任何供给引用这条基准价' }, '未引用')
        }
        var names = Object.keys(ids).map(providerNameOf).join('、')
        return h('span', { title: names }, String(count))
      }

      /** 币种格：只有「手填 + 没有任何站点引用」才需要人定，其余跟随站点声明。 */
      function benchCurrencyCell(key, entry) {
        var declared = benchDeclared[String(key).toLowerCase()] || null
        var typed = entry.currency === 'CNY' ? 'CNY' : 'USD'
        var refs = benchRefCount[String(key).toLowerCase()] || 0
        var manual = String(entry.source || 'manual') === 'manual'
        if (!declared && refs === 0 && manual) {
          return h('select', {
            value: typed, disabled: benchBusy, title: '手填条目，没有站点可依，币种由你定',
            style: { width: '70px' }, onChange: benchCommit(key, 'currency', false),
          },
            h('option', { value: 'USD' }, 'USD'),
            h('option', { value: 'CNY' }, 'CNY'))
        }
        var keys = declared ? Object.keys(declared.set) : []
        var conflict = keys.length >= 1 && keys.indexOf(typed) < 0
        var names = declared ? declared.names.join('、') : ''
        var title = conflict
          ? '这条存的币种是 ' + typed + '，但引用它的站点（' + names + '）声明的是 ' + keys.join(' / ') + '。先点「校准为原价」按站点声明写回，别在这里手改。'
          : keys.length === 1
            ? '跟站点声明一致：' + names + ' 的报价币种就是它。要改去站点卡片改「报价币种」。'
            : refs === 0
              ? '没有供给引用它，币种沿用导入时的站点声明（' + typed + '），不影响任何价格'
              : '引用它的站点（' + (names || '—') + '）还没声明报价币种，这里沿用导入时的 ' + typed + '；去站点卡片声明后会自动对齐'
        var style = {}
        if (refs === 0) style.color = 'var(--faint)'
        if (conflict) { style.color = 'var(--warn)'; style.textDecoration = 'underline dotted' }
        return h('span', { className: 'mono', style: style, title: title }, typed)
      }

      /** 按站点声明把基准价重算成站点原价，并让倍率行的币种对齐基准价。 */
      function runBenchRebuild() {
        if (benchBusy) return
        setBenchBusy(true)
        writeOp('POST', '/api/benchmarks/rebuild', {}).then(function (res) {
          if (!res || !res.ok) {
            setBenchBusy(false)
            setMessage('校准失败：' + benchErr(res && res.error))
            return
          }
          var preview = res.summary || {}
          var changes = (preview.benchRebuild && preview.benchRebuild.changes) || []
          var total = ((preview.benchRebuild || {}).changedCount) || changes.length
          if (!changes.length) {
            setBenchBusy(false)
            setMessage('基准价都已经按站点原价，不需要校准')
            return
          }
          var lines = changes.slice(0, 6).map(function (c) {
            return '· ' + c.modelKey + '：' + c.fromIn + ' → ' + c.toIn + (c.currencyChanged ? '（币种 ' + c.from + ' → ' + c.to + '）' : '')
          })
          setBenchBusy(false)
          var ok = window.confirm('要按站点原价重算 ' + total + ' 条基准价：\n' + lines.join('\n') + (total > 6 ? '\n…共 ' + total + ' 条' : '') + '\n\n这会让「倍率」行按站点原价 × 倍率算钱，确认执行？')
          if (!ok) return
          setBenchBusy(true)
          writeOp('POST', '/api/benchmarks/rebuild', { apply: true }).then(function (r2) {
            setBenchBusy(false)
            var applied = ((r2 && r2.summary) || {}).benchRebuild || {}
            if (r2 && r2.ok) {
              setMessage('已校准 ' + (applied.changedCount || 0) + ' 条基准价，对齐 ' + (applied.offersRelabeled || 0) + ' 条倍率供给的币种')
              reload()
            } else {
              setMessage('校准失败：' + benchErr(r2 && r2.error))
            }
          })
        })
      }

      function benchErr(err) {
        return err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
      }

      /** 单字段编辑：PUT /api/benchmarks 回写整条 entry（与网页版同契约）。 */
      function benchCommit(key, field, numeric) {
        return function (event) {
          var raw = String(event.target.value == null ? '' : event.target.value).trim()
          var value = raw === '' ? null : numeric ? Number(raw) : raw
          if (numeric && value !== null && !isFinite(value)) return
          var current = benchmarks[key] ? benchmarks[key][field] : null
          var currentNorm = current === null || current === undefined ? null : numeric ? Number(current) : String(current)
          if (value === currentNorm) return
          setBenchBusy(true)
          var entry = Object.assign({}, benchmarks[key] || {}, { modelKey: key })
          entry[field] = value
          writeOp('PUT', '/api/benchmarks', entry).then(function (res) {
            setBenchBusy(false)
            if (res && res.ok) {
              setMessage('基准价「' + key + '」已保存')
              reload()
            } else {
              setMessage('保存失败：' + benchErr(res && res.error))
            }
          })
        }
      }

      function benchDelete(key) {
        if (benchBusy) return
        if (!window.confirm('删除基准价「' + key + '」？')) return
        setBenchBusy(true)
        writeOp('DELETE', '/api/benchmarks/' + encodeURIComponent(key), {}).then(function (res) {
          setBenchBusy(false)
          if (res && res.ok) {
            setMessage('基准价「' + key + '」已删除')
            reload()
          } else {
            setMessage('删除失败：' + benchErr(res && res.error))
          }
        })
      }

      /** 三种导入：从站（channels→广场回落）/ 广场（以站点已填价为准）/ 内置参考价。 */
      function runBenchImport(kind) {
        if (benchBusy) return
        if (kind !== 'seed' && !importProvider) {
          setMessage('先在上面选一个站点')
          return
        }
        if (kind === 'plaza' && !window.confirm('用该站现在填的价格覆盖同名基准价？已有条目会被替换，包括别的站导入的。')) return
        setBenchBusy(true)
        var path = kind === 'seed' ? '/api/benchmarks/seed' : kind === 'import' ? '/api/benchmarks/import' : '/api/benchmarks/import-plaza'
        var payload = kind === 'seed' ? {} : { providerId: importProvider }
        writeOp('POST', path, payload).then(function (res) {
          setBenchBusy(false)
          var summary = (res && res.summary) || {}
          if (res && res.ok) {
            if (kind === 'seed') {
              var added = ((summary.seedResult || {}).added || []).length
              setMessage(added ? '已载入 ' + added + ' 条参考价，请核对后再用' : '没有可匹配的新模型（可能都已存在或不在内置列表里）')
            } else if (kind === 'import') {
              setMessage('导入 ' + (((summary.importResult || {}).imported) || 0) + ' 条基准价')
            } else {
              var r = summary.plazaBenchResult || {}
              var via = r.source === 'channels' ? '可用渠道' : '模型广场'
              setMessage(r.added > 0
                ? '从' + via + '导入 ' + r.added + ' 条官方价' + (r.skipped ? '（跳过 ' + r.skipped + ' 条：已存在或无官方价）' : '')
                : '没有新增（都已有基准价，或' + via + '没给官方价）')
            }
            reload()
          } else {
            setMessage('导入失败：' + benchErr(res && res.error))
          }
        })
      }

      // ── 导入卡 ──────────────────────────────────────────────────
      var providerOptions = providers.map(function (p) {
        return h('option', { key: p.id, value: p.id }, p.name)
      })
      var importCard = h('div', { className: 'card' },
        h('div', { className: 'inline-form', style: { borderTop: 'none', marginTop: 0, paddingTop: 0 } },
          h('select', {
            value: importProvider,
            onChange: function (event) { setImportProvider(event.target.value) },
            style: { maxWidth: '210px' },
          },
            providerOptions.length ? providerOptions : h('option', { value: '' }, '还没有站点')),
          h('select', {
            value: importMode,
            title: '官方价＝读该站的可用渠道/模型广场；已填价＝抄这个站现在填的价格',
            style: { maxWidth: '186px' },
            onChange: function (event) { setImportMode(event.target.value === 'offers' ? 'offers' : 'official') },
          },
            h('option', { value: 'official' }, '官方价（只补空缺）'),
            h('option', { value: 'offers' }, '该站已填价（覆盖）')),
          h('button', {
            type: 'button',
            disabled: benchBusy || providers.length === 0,
            title: importMode === 'offers'
              ? '用这个站现在填的价格整体覆盖同名基准价（会先让你确认）'
              : BENCH_IMPORT_HINT,
            onClick: runBenchImportNow,
          }, '导入'),
          h('span', { style: { flex: 1 } }),
          h('button', {
            type: 'button', className: 'ghost tiny', disabled: benchBusy,
            title: '把「广场/渠道/从站导入」这三种来源的条目按站点原价重算：历史数据里存的是乘过倍率之后的折后价，会让倍率供给被打两次折',
            onClick: runBenchRebuild,
          }, '校准为原价'),
          h('button', {
            type: 'button', className: 'ghost tiny', disabled: benchBusy,
            title: '没有任何站点能读到价目表时的兜底：工具内置的一份官方价',
            onClick: function () { runBenchImport('seed') },
          }, '内置参考价兜底'),
          h('button', {
            type: 'button', className: 'ghost tiny', disabled: benchBusy,
            title: '某个模型没有任何站点提供价目表时，手动补一条参照价',
            onClick: function () { setBenchAddOpen(!benchAddOpen) },
          }, (benchAddOpen ? '−' : '＋') + ' 新增基准价')),
        benchAddOpen
          ? h('div', { className: 'inline-form', style: { marginTop: '8px' } },
              h('input', {
                type: 'text', placeholder: '模型名（如 deepseek-v4-pro）', style: { maxWidth: '260px' },
                value: addKey, onChange: function (event) { setAddKey(event.target.value) },
              }),
              h('input', {
                type: 'number', step: '0.001', placeholder: '输入价', style: { width: '110px' },
                value: addIn, onChange: function (event) { setAddIn(event.target.value) },
              }),
              h('input', {
                type: 'number', step: '0.001', placeholder: '输出价', style: { width: '110px' },
                value: addOut, onChange: function (event) { setAddOut(event.target.value) },
              }),
              h('select', {
                value: addCurrency, title: '这条基准价的数字用什么币种写，必选',
                onChange: function (event) { setAddCurrency(event.target.value) },
              },
                h('option', { value: '' }, '选币种'),
                h('option', { value: 'CNY' }, 'CNY ¥'),
                h('option', { value: 'USD' }, 'USD $')),
              h('button', { type: 'button', className: 'ghost tiny', disabled: benchBusy, onClick: saveNewBenchmark }, '保存'),
              h('span', { className: 'hint', style: { margin: 0 } }, '币种必选：没有站点可继承时按你选的算，选错差一个汇率（约 6.7 倍）'))
          : null,
        h('p', { className: 'hint', style: { margin: '10px 0 0' } },
          h('b', null, '导入'),
          '：「官方价」只补空缺、不动你已有的条目；「已填价」用这个站现在填的价格整体覆盖同名条目。',
          h('br'),
          h('b', null, '校准为原价'),
          '：只改「广场 / 渠道 / 从站导入」这三种来源，手填与参考价不动。',
          h('br'),
          h('b', null, '内置参考价兜底'),
          '：工具内置的官方价（截至 ' + (reference.asOf || '—') + '），价格常变，务必核对。'))

      // ── 工具条 ──────────────────────────────────────────────────
      var rate = benchmarkRate(state)
      var fx = benchmarkFx(state)
      var fxNote = fx.manual
        ? '手动汇率'
        : !fx.updatedAt
          ? '还没拉取过自动汇率'
          : '自动 · ' + benchmarkAgo(fx.updatedAt) + '更新'

      var toolbar = h('div', { className: 'toolbar', style: { margin: '18px 0 10px' } },
        h('input', {
          className: 'search',
          type: 'search',
          placeholder: '搜索模型名…',
          value: filter,
          onChange: function (event) { setFilter(event.target.value) },
        }),
        h('span', { className: 'hint', style: { margin: 0 } },
          layering ? matching.length + ' 条与本地供给相关 · 共 ' + entries.length + ' 条' : '共 ' + entries.length + ' 条'),
        h('span', { style: { flex: 1 } }),
        h('label', { className: 'field-inline', title: '只影响人民币标价/展示的折算' },
          h('span', null, '汇率 USD→CNY'),
          h('input', {
            type: 'number',
            step: '0.0001',
            min: 1,
            key: 'fx-' + rate,
            defaultValue: String(rate),
            style: { width: '96px' },
            onBlur: function (event) {
              var value = Number(event.target.value)
              // 清空或非正数不提交：Number('') 是 0，直接 PATCH 会把 0 存进设置
              if (!(value > 0) || value === rate) return
              patchSettings({ fxUsdCny: value }, '汇率已更新（手动）')
            },
          })),
        h('span', { className: 'hint' }, fxNote),
        h(
          'button',
          {
            type: 'button',
            className: 'ghost tiny',
            disabled: fxBusy,
            title: '从公开汇率源拉一次 USD→CNY（手动模式下 daemon 会提示先恢复自动）',
            onClick: function () {
              setFxBusy(true)
              // 不走 writeOp：fx/refresh 的失败响应带 hint（比如「手动汇率先恢复自动」），要透出来
              fetchJson('write', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ method: 'POST', path: '/api/fx/refresh', payload: {} }),
              }).then(function (res) {
                setFxBusy(false)
                var body = (res && res.body) || {}
                if (res && res.ok && body.ok) {
                  setMessage('汇率已更新，下一轮比价按新汇率折算')
                  reload()
                } else {
                  setMessage((body && body.hint) || '汇率没更新')
                }
              })
            },
          },
          fxBusy ? '拉取中…' : '刷新汇率',
        ),
        fx.manual
          ? h(
              'button',
              {
                type: 'button',
                className: 'ghost tiny',
                title: '清掉手动汇率，恢复自动拉取（下一轮刷新生效）',
                onClick: function () {
                  patchSettings({ fxAuto: true }, '已恢复自动汇率，下一轮会去拉取')
                },
              },
              '恢复自动',
            )
          : null)

      // ── 表格（原文结构：key 列下挂「显示名 · 来源」小字）─────────
      var bodyRows = matching.map(function (pair) {
        var key = pair[0]
        var entry = pair[1]
        var extras = []
        var display = String(entry.display || '')
        if (display && display !== key) extras.push(display)
        var src = sourceLabel(entry.source)
        if (src) extras.push(src)
        return h('tr', { key: key },
          h('td', { className: 'mono' },
            key,
            extras.length ? h('div', { className: 'sub', style: { color: 'var(--faint)' } }, extras.join(' · ')) : null),
          h('td', { className: 'num' },
            h('input', {
              type: 'number', step: '0.001', placeholder: '—',
              key: key + ':in:' + (entry.in === null || entry.in === undefined ? '' : entry.in),
              defaultValue: entry.in === null || entry.in === undefined ? '' : String(entry.in),
              disabled: benchBusy, title: '空闲时段之外的输入单价，失焦保存',
              onBlur: benchCommit(key, 'in', true),
            })),
          h('td', { className: 'num' },
            h('input', {
              type: 'number', step: '0.001', placeholder: '—',
              key: key + ':out:' + (entry.out === null || entry.out === undefined ? '' : entry.out),
              defaultValue: entry.out === null || entry.out === undefined ? '' : String(entry.out),
              disabled: benchBusy, title: '空闲时段之外的输出单价，失焦保存',
              onBlur: benchCommit(key, 'out', true),
            }),
            entry.out === null || entry.out === undefined
              ? h('div', { className: 'sub', style: { color: 'var(--warn)' }, title: '缺输出价，折算成本会偏低' }, '缺输出价')
              : null),
          h('td', { className: 'num', style: { whiteSpace: 'nowrap' } },
            h('input', {
              type: 'number', step: '0.001', placeholder: '入',
              key: key + ':opi:' + (entry.offPeakIn === null || entry.offPeakIn === undefined ? '' : entry.offPeakIn),
              defaultValue: entry.offPeakIn === null || entry.offPeakIn === undefined ? '' : String(entry.offPeakIn),
              disabled: benchBusy, style: { width: '62px' }, title: '空闲时段输入价（如 DeepSeek 半价时段），没有就留空',
              onBlur: benchCommit(key, 'offPeakIn', true),
            }),
            h('input', {
              type: 'number', step: '0.001', placeholder: '出',
              key: key + ':opo:' + (entry.offPeakOut === null || entry.offPeakOut === undefined ? '' : entry.offPeakOut),
              defaultValue: entry.offPeakOut === null || entry.offPeakOut === undefined ? '' : String(entry.offPeakOut),
              disabled: benchBusy, style: { width: '62px' }, title: '空闲时段输出价',
              onBlur: benchCommit(key, 'offPeakOut', true),
            })),
          h('td', null, benchCurrencyCell(key, entry)),
          h('td', { className: 'num' }, benchUsageCell(key)),
          h('td', { className: 'num' },
            h('button', { type: 'button', className: 'ghost tiny', disabled: benchBusy, title: '删除这条基准价', onClick: function () { benchDelete(key) } }, '×')))
      })

      if (!bodyRows.length) {
        bodyRows = [h('tr', null,
          h('td', { colSpan: 7, style: { color: 'var(--faint)', textAlign: 'center', padding: '24px' } }, '还没有基准价'))]
      }

      var footerRow = null
      if (layering && restCount > 0) {
        footerRow = h('tr', null,
          h('td', { colSpan: 7, style: { textAlign: 'center', padding: '10px', borderTop: '1px dashed var(--border)' } },
            h('button', { type: 'button', className: 'ghost tiny', onClick: function () { setShowAll(true) } },
              '显示其余 ' + restCount + ' 条（未匹配本地供给）')))
      } else if (showAll && !filterText && relevantCount < entries.length) {
        footerRow = h('tr', null,
          h('td', { colSpan: 7, style: { textAlign: 'center', padding: '10px', borderTop: '1px dashed var(--border)' } },
            h('button', { type: 'button', className: 'ghost tiny', onClick: function () { setShowAll(false) } },
              '收起，只看与本地供给相关的 ' + relevantCount + ' 条')))
      }

      var table = h('div', { className: 'table-wrap' },
        h('table', null,
          h('thead', null,
            h('tr', null,
              h('th', null, '模型 ', h('span', { style: { color: 'var(--faint)', fontWeight: 400 } }, '（小字为显示名 / 来源）')),
              h('th', { className: 'num' }, '输入价'),
              h('th', { className: 'num' }, '输出价'),
              h('th', { className: 'num' }, '空闲价（入 / 出）'),
              h('th', null, '币种'),
              h('th', { className: 'num' }, '引用'),
              h('th'))),
          h('tbody', null, bodyRows, footerRow)))

      return h('section', { className: 'view wide' },
        h('p', { className: 'hint' }, '基准价是「倍率」的换算参照：倍率供给的价格 = 基准价 × 倍率。币种跟站点卡片上的「报价币种」走——导入前先把它设好，没设就不让导入。'),
        importCard,
        toolbar,
        message ? h('p', { className: 'hint' }, message) : null,
        table)
    }

    // ── part: 50-pricing.js ──
// ── 比价页：移植 web/app.js renderPricing()（1749-1914）───────────────
// 9 列宽表（与网页端 0.5 同一套列）：站点（左吸附）｜上游模型名｜缓存｜分组｜
// 输入价｜输出价｜倍率｜综合成本（右吸附）｜价差（右吸附）。
// 「币种/单位」「首字」两列在 0.5 已从网页端撤掉：币种由顶栏全局开关决定（行内再标一次
// 只会互相矛盾），首字属于决策页的事（那里按对话长度分档）。
// 价格写入走 PATCH /api/offers/:id（P3.2 起在写代理白名单里）：改价失焦即存，
// 切「倍率/价格」模式即时生效（daemon 侧切手填价时会自动种入当前算出的价格），
// 「标为免费」按 web 版同款五字段写入（manual + 0 价 + CNY）。

/** 供给价格写的统一入口：成功后拉一次新快照，失败把原因放进页首消息行。 */
function pricingSaveOffer(ctx, offerId, body, okText) {
  if (ctx.busy) return
  ctx.setBusy(offerId)
  ctx.setMsg(null)
  writeOp('PATCH', '/api/offers/' + encodeURIComponent(offerId), body).then(function (res) {
    ctx.setBusy('')
    if (res && res.ok) {
      ctx.setMsg({ kind: 'ok', text: okText || '已保存' })
      if (typeof ctx.reload === 'function') ctx.reload()
    } else {
      var err = res && res.error
      var text = err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
      ctx.setMsg({ kind: 'err', text: '保存失败：' + text })
    }
  })
}

/** 数字输入框的失焦提交：空串=清空（null），非法数字回滚原值。 */
function pricingCommitNumber(ctx, offerId, field, okText) {
  return function (event) {
    var raw = String(event.target.value == null ? '' : event.target.value).trim()
    var next = raw === '' ? null : Number(raw)
    if (next !== null && !isFinite(next)) return // number 输入框本身拦住大部分；兜底不提交
    var label = field === 'ratio' ? '倍率' : field === 'inPrice' ? '输入价' : '输出价'
    pricingSaveOffer(ctx, offerId, { [field]: next }, okText || (next === null ? label + '已清空' : label + '已保存'))
  }
}

/** 复制供给（POST /api/offers/:id/duplicate）：按新分组克隆一条，价格记得补填。 */
function pricingDuplicate(ctx, offerId, group) {
  if (ctx.busy) return
  ctx.setBusy(offerId)
  writeOp('POST', '/api/offers/' + encodeURIComponent(offerId) + '/duplicate', { group: group }).then(function (res) {
    ctx.setBusy('')
    if (res && res.ok) {
      ctx.setMsg({ kind: 'ok', text: '已创建分组「' + group + '」，记得填它的价格' })
      ctx.setDupFor(null)
      if (typeof ctx.reload === 'function') ctx.reload()
    } else {
      var err = res && res.error
      var text = err && typeof err === 'object' && err.message ? err.message : String(err || '未知错误')
      ctx.setMsg({ kind: 'err', text: '复制失败：' + text })
    }
  })
}

/** ＋ 按钮点开后的行内输入（Electron 没有 window.prompt，用行内编辑代替网页版的弹窗输入）。 */
function PricingDupInline(props) {
  var ctx = props.ctx
  var offerId = props.offerId
  var pair = React.useState('')
  var value = pair[0]
  var setValue = pair[1]
  var busy = ctx.busy !== ''
  return h('span', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
    h('input', {
      type: 'text', placeholder: '新分组名', autoFocus: true, value: value, disabled: busy,
      style: { width: '110px' },
      onChange: function (event) { setValue(event.target.value) },
      onKeyDown: function (event) { if (event.key === 'Enter' && value.trim()) pricingDuplicate(ctx, offerId, value.trim()) },
    }),
    h('button', { type: 'button', className: 'ghost tiny', disabled: busy || !value.trim(), onClick: function () { pricingDuplicate(ctx, offerId, value.trim()) } }, '建'),
    h('button', { type: 'button', className: 'ghost tiny', title: '取消', onClick: function () { ctx.setDupFor(null) } }, '×'))
}

function pricingFx(settings) {
  var s = settings || {}
  var fromFx = Number(s.fx && s.fx.rates ? s.fx.rates.CNY : null)
  if (isFinite(fromFx) && fromFx > 0) return fromFx
  var legacy = Number(s.fxUsdCny)
  return isFinite(legacy) && legacy > 0 ? legacy : 7.2
}

function pricingShowUsd(settings) {
  return Boolean(settings && settings.displayCurrency === 'USD')
}

function pricingSym(settings) {
  return pricingShowUsd(settings) ? '$' : '¥'
}

/** 与网页版 money() 同口径：≥100 取整、≥1 两位、其余三位。
 *  以前这里自己算一遍（且用 n 而不是 |n| 判档），与站点页的 monitorMoneyShort 各写一份，
 *  负数金额（价差）在两边会显示成不同位数；现在统一走基座 fmtAmount()。 */
function pricingMoney(value) {
  return fmtAmount(value)
}

function pricingPriceText(cny, settings) {
  if (cny === null || cny === undefined || !isFinite(cny)) return '—'
  var v = pricingShowUsd(settings) ? Number(cny) / pricingFx(settings) : Number(cny)
  return pricingSym(settings) + pricingMoney(v)
}

/** 「站点 × 分组」→ 胶囊色。网页版还叠了厂商色，插件没有 vendorChipClass，
 *  只保留能自证的「整组免费」判定，其余走中性 badge。 */
function pricingGroupFreeMap(offers) {
  var map = {}
  ;(offers || []).forEach(function (offer) {
    var key = String(offer.providerId) + '\u0000' + String(offer.group || '')
    var free =
      offer.pricingMode === 'manual'
        ? Number(offer.inPrice) === 0 && Number(offer.outPrice) === 0
        : Number(offer.ratio) === 0
    if (map[key] === undefined) map[key] = free
    else map[key] = map[key] && free
  })
  return map
}

/**
 * 「站点 × 分组」→ 胶囊色。1:1 照网页版 groupChipOf：同一分组在所有页面必须同色，
 * 所以只看该站该分组下全部供给的聚合（免费紫 / 国产蓝 / 单一家海外厂 / 混合中性）。
 * 早先这里只看 freeMap，非免费分组永远无色 —— 那正是「分组徽章颜色没做全局」的根因。
 * 参数沿用老签名（第一个参数给 offers 列表），调用方传 ctx.offers 即可。
 */
function pricingGroupChipClass(offers, providerId, group) {
  var list = (Array.isArray(offers) ? offers : []).filter(function (o) {
    return String(o.providerId) === String(providerId) && String(o.group || '') === String(group || '')
  })
  if (typeof monitorGroupChipClass === 'function') return monitorGroupChipClass(list)
  return ''
}

function pricingNumberValue(value) {
  return value === null || value === undefined ? '' : value
}

function pricingUnitBadge(row) {
  var label = row.perCall ? '/次' : row.priceUnit === 'per_1k' ? '/1k' : '/M'
  return h(
    'span',
    {
      className: 'badge unit-badge',
      title: '计费单位：由站点声明的计费形式识别而来；手动修改请到「站点」页的模型行',
    },
    label,
  )
}

/** 综合成本列：按次行显示 /次，按 token 行显示 /百万 token，并带另一档价的副行。 */
function pricingExpectedPeak(row) {
  // 综合成本一律用「期望口径」（按真实 token 结构折算，不是 25/75），
  // 和榜单、决策页同一套数，否则同一行里入/出价与加权对不上。
  var v = row.blendedCnyPerMtokExpected
  return v === undefined || v === null ? row.blendedCnyPerMtok : v
}

function pricingExpectedOff(row) {
  var v = row.offPeakBlendedCnyPerMtokExpected
  return v === undefined || v === null ? row.offPeakBlendedCnyPerMtok : v
}

function pricingCostCell(row, settings, peakState, slotAware) {
  // 按次行不参与比价口径，与网页版一致显示「—」（价格仍可在上面「输入价」列看到）
  if (row.perCall) return '—'
  var offPeak = pricingExpectedOff(row)
  var showOff = row.hasOffPeak && offPeak !== null && offPeak !== undefined
  // 主数字 = 此刻真实单价：峰段显示峰价（谷价退副行当参考），
  // 谷段且这行挂谷价时主数字换成谷价、峰价退副行——排序和数字永远同口径。
  var useOff = Boolean(slotAware) && showOff
  var main = useOff ? offPeak : pricingExpectedPeak(row)
  var other = useOff ? pricingExpectedPeak(row) : offPeak
  var tag = peakState === 'peak' ? '现在峰段' : peakState === 'offpeak' ? '现在谷段' : ''
  var sub =
    showOff && other !== null && other !== undefined
      ? h(
          'div',
          { className: 'sub' },
          (useOff ? '峰 ' : '谷 ') + pricingPriceText(other, settings) + (!useOff && tag ? ' · ' + tag : ''),
        )
      : null
  return h('div', null, pricingPriceText(main, settings), sub)
}

/** 实测成本列：这条供给自己的命中率 + 真实输入占比折算缓存，摊开和「标价折算」并排看。 */
function pricingMeasuredCell(row, settings, slotAware) {
  if (row.perCall) return '—'
  var v =
    slotAware && row.measuredOffPeakCnyPerMtok !== null && row.measuredOffPeakCnyPerMtok !== undefined
      ? row.measuredOffPeakCnyPerMtok
      : row.measuredCnyPerMtok
  if (v === null || v === undefined) return '—'
  var sub =
    typeof row.cacheHitRate === 'number'
      ? h(
          'div',
          {
            className: 'sub',
            title:
              row.cacheHitSource === 'prior'
                ? '这条供给还没有缓存样本，按全局先验收敛值折算——不是实测，别当准数'
                : row.cacheHitSource === 'probe'
                  ? '命中率来自探针样本，样本还不多'
                  : '命中率来自这条供给的逐单记账',
          },
          Math.round(row.cacheHitRate * 100) +
            '% ' +
            (row.cacheHitSource === 'prior' ? '先验' : row.cacheHitSource === 'probe' ? '探针' : '实测'),
        )
      : null
  return h('div', null, pricingPriceText(v, settings), sub)
}

/** 与网页版 cacheHitTitle() 同口径：原始命中率 / 有效样本 / 剔除冷启动 / 收缩说明。 */
function pricingCacheHitTitle(row) {
  var parts = []
  if (typeof row.cacheHitRaw === 'number') parts.push('原始命中率 ' + Math.round(row.cacheHitRaw * 100) + '%')
  if (row.cacheHitWarmSamples) parts.push(row.cacheHitWarmSamples + ' 单有效样本')
  if (row.cacheHitColdSamples) parts.push('剔除冷启动 ' + row.cacheHitColdSamples + ' 单')
  if (row.cacheHitLowConfidence) parts.push('样本偏少，已向全局水平收缩，别当精确值')
  if (row.cacheHitSource === 'actual' && !parts.length) parts.push('按逐单记账加权算出的实际命中率')
  return parts.join(' · ')
}

function pricingBadges(row, score, settings) {
  var out = []
  if (score && score.probeTrusted === false) out.push(h(Badge, { key: 'trust', tone: 'warn' }, '可疑'))
  return out
}

function pricingRowElement(row, ctx) {
  var settings = ctx.settings
  var score = ctx.scores[row.offerId]
  var mode = row.pricingMode === 'ratio' ? 'ratio' : 'manual'
  var busy = ctx.busy
  var lock = busy !== '' && busy !== row.offerId // 别的行在保存：整表只读，避免并发写错乱
  var cacheText =
    row.cacheHitRate === null || row.cacheHitRate === undefined ? '—' : Math.round(row.cacheHitRate * 100) + '%'
  var cacheCell = h('span', { title: pricingCacheHitTitle(row) }, cacheText)
  var groupCell = row.group
    ? h(
        'span',
        {
          className: 'badge ' + pricingGroupChipClass(ctx.offers, row.providerId, row.group),
          title: '这个分组来自该行所属的 Key；同一个模型要挂到另一档套餐，就在站点页给那个分组加一把 Key',
        },
        h('span', { className: 'group-name', title: row.group }, row.group),
      )
    : h('span', { style: { color: 'var(--faint)' }, title: '该行的 Key 没有分组' }, '默认')

  // 开了时段价排序时，「最便宜 / 价差」按同一口径重算（不可信的不参评「最便宜」）
  var slot = ctx.slot
  var isCheapest = row.isCheapest
  var deltaPct = row.deltaPct
  if (slot && slot.basisOf) {
    var basis = slot.basisOf(row)
    isCheapest =
      row.trusted !== false && basis !== null && slot.minBasis !== null && Math.abs(basis - slot.minBasis) < 1e-9
    // 价差照常算：不可信的供给也要有数字，否则那行看起来像「没有价格」。
    // 可信度是另一件事，行内已经用「可疑」徽章标出来，别拿空白代替数据。
    deltaPct =
      basis === null || slot.minBasis === null || !(slot.minBasis > 0)
        ? null
        : Math.round((basis / slot.minBasis - 1) * 100)
  }
  // 倍率列：优先用后端算好的实际折扣 ratioIn（单价 ÷ 基准价），
  // 没有才退回站点账面值 ratio——别让这一列变成一片「—」。
  var shownRatio = Number.isFinite(row.ratioIn) && row.ratioIn > 0 ? row.ratioIn : row.ratio
  var shownRatioText = shownRatio === null || shownRatio === undefined ? '—' : String(Math.round(Number(shownRatio) * 1e4) / 1e4)

  return h(
    'tr',
    { key: row.offerId, className: isCheapest ? 'cheapest' : undefined },
    h('td', null, ctx.nameMap[row.providerId] || '未知站'),
    h('td', { className: 'mono' }, row.upstreamName, pricingBadges(row, score, settings)),
    h('td', { className: 'num sub-cell' }, cacheCell),
    h(
      'td',
      null,
      h(
        'span',
        { className: 'group-chip-cell' },
        groupCell,
        ctx.dupFor === row.offerId
          ? h(PricingDupInline, { ctx: ctx, offerId: row.offerId })
          : h(
              'button',
              {
                type: 'button',
                className: 'ghost tiny',
                disabled: ctx.busy !== '' && ctx.busy !== row.offerId,
                title: '按新分组复制这条供给（适合「同模型多价位」的号池玩法）',
                onClick: function () { ctx.setDupFor(row.offerId) },
              },
              '＋',
            ),
      ),
    ),
    // 已定价的供给在本页只读：价格由 core/pricing.js 算好（倍率行 = 基准价 × 倍率，
    // 手填行 = 站点申报单价），要改去「站点」页。与网页版一致。
    h('td', { className: 'num', title: '价格由「站点」页的配置算出，比价页只读' }, row.perCall ? '—' : pricingPriceText(ctx.slot && ctx.slot.aware && row.hasOffPeak && row.offPeakInCnyPerMtok != null ? row.offPeakInCnyPerMtok : row.inCnyPerMtok, settings)),
    h('td', { className: 'num', title: row.perCall ? '按次计费不区分输入/输出' : '价格由「站点」页的配置算出，比价页只读' }, row.perCall ? '—' : pricingPriceText(ctx.slot && ctx.slot.aware && row.hasOffPeak && row.offPeakOutCnyPerMtok != null ? row.offPeakOutCnyPerMtok : row.outCnyPerMtok, settings)),
    h(
      'td',
      { className: 'num', title: '倍率 = 单价 ÷ 基准价（后端算好的实际折扣），比价页只读；要改请到「站点」页' },
      h('div', null, shownRatioText),
      // 峰谷口径：同步时按「站点原价 vs 基准价两档」自动识别，这里只展示。
      // 标价是谷价的站（INAI 1/4）会显示「×2 · 按谷价挂」，等效倍率已按峰价算过。
      Number(row.peakFactor) > 1
        ? h(
            'div',
            {
              className: 'sub',
              title: '站点把谷价当基准价挂出来，同步时按基准价的峰/谷折算：真实倍率 = ' + shownRatioText + ' × ' + String(row.peakFactor),
            },
            '×' + String(row.peakFactor) + ' · 按谷价挂',
          )
        : null,
      // 判不了的只做标记：修正入口统一放到「同步后的待补价卡」里，行内不再挂按钮。
      row.peakBasisDeclared === 'auto' &&
      (row.peakBasisEvidence === 'unknown' || row.peakBasisEvidence === 'custom-base')
        ? h(
            'div',
            {
              className: 'sub',
              title: '这条供给的峰谷口径判断不了：同步结果里会提示补基准价或站点倍率，补完自动重判',
            },
            '口径：待补',
          )
        : null,
    ),
    h('td', { className: 'num' }, pricingCostCell(row, settings, ctx.peakState, slot && slot.aware)),
    h('td', { className: 'num' }, pricingMeasuredCell(row, settings, slot && slot.aware)),
    h(
      'td',
      { className: 'num' },
      isCheapest
        ? h(Badge, { tone: 'ok' }, '最便宜')
        : deltaPct === null || deltaPct === undefined
          ? '—'
          : (deltaPct > 0 ? '+' : '') + deltaPct + '%',
      // 不可信的供给不参与「最便宜」，价差也仅供参考：明写一行，别让人以为它只是贵
      row.trusted === false
        ? h(
            'div',
            { className: 'sub', title: '这条供给被判为不可信（探针可用率不达标），价差仅供参考，不影响它自己的标价' },
            '不可信',
          )
        : null,
    ),
  )
}

function pricingGroupPanel(group, ctx) {
  var panelKey = 'pricing:' + group.modelKey
  var isCollapsed = Boolean(ctx.collapse[panelKey])
  // 排序口径：一律按此刻真实单价。峰段=峰价；谷段时挂谷价的站按谷价，
  // 不可信的供给永远排后面（别让「便宜但可用性 11%」的站顶到第一行）。
  var peakState = ctx.peakState
  var aware = peakState === 'offpeak'
  var basisOf = function (row) {
    return peakState === 'offpeak' && row.hasOffPeak && pricingExpectedOff(row) !== null
      ? pricingExpectedOff(row)
      : pricingExpectedPeak(row)
  }
  var ordered = (group.rows || []).slice().sort(function (a, b) {
    var rank = (a.trusted === false ? 1 : 0) - (b.trusted === false ? 1 : 0)
    if (rank) return rank
    var x = basisOf(a)
    var y = basisOf(b)
    return (x === null ? Infinity : x) - (y === null ? Infinity : y)
  })
  var minBasis = ordered.reduce(function (min, row) {
    if (row.trusted === false) return min
    var v = basisOf(row)
    return v !== null && (min === null || v < min) ? v : min
  }, null)
  var rowCtx = Object.assign({}, ctx, {
    slot: { aware: aware, basisOf: basisOf, minBasis: minBasis },
  })
  var rows = ordered.map(function (row) {
    return pricingRowElement(row, rowCtx)
  })
  return h(
    'div',
    { className: 'table-wrap', key: group.modelKey },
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
      h('span', { className: 'model mono' }, group.modelKey),
      group.spreadPct === null || group.spreadPct === undefined
        ? null
        : h('span', { className: 'spread' }, '价差 ' + group.spreadPct + '%'),
      h(
        'span',
        { className: 'count' },
        (group.providerCount || 0) + ' 个站 · ' + (group.rows || []).length + ' 条供给',
      ),
    ),
    isCollapsed
      ? null
      : h(
          'table',
          { className: 'pricing-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', null, '站点'),
              h('th', null, '上游模型名'),
              h('th', { className: 'num' }, '缓存'),
              h('th', null, '分组'),
              h('th', { className: 'num' }, '输入价'),
              h('th', { className: 'num' }, '输出价'),
              h('th', { className: 'num' }, '倍率'),
              h(
                'th',
                { className: 'num' },
                '综合成本',
                h('div', { className: 'sub' }, '标价折算 ' + pricingSym(ctx.settings) + '/M'),
              ),
              h(
                'th',
                { className: 'num' },
                '实测成本',
                h('div', { className: 'sub' }, pricingSym(ctx.settings) + '/M · 含缓存'),
              ),
              h('th', { className: 'num' }, '价差'),
            ),
          ),
          h('tbody', null, rows),
        ),
  )
}

/** 还没定价的供给：新用户进来不能是空白，否则没有入口填价。 */
function pricingUnpricedBlock(unpriced, ctx) {
  if (!unpriced.length) return null
  return h(
    'div',
    { key: 'unpriced' },
    h('h3', { className: 'section-title' }, '还没定价的供给（' + unpriced.length + '）'),
    h(
      'p',
      { className: 'hint' },
      '填「倍率」最省事：实际价 = 基准价 × 倍率。不知道倍率就直接填输入/输出单价。站上真的白送就点「标为免费」。',
    ),
    h(
      'div',
      { className: 'table-wrap' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', null, '站点'),
            h('th', null, '上游模型名'),
            h('th', { className: 'num' }, '基准价'),
            h('th', { className: 'num' }, '输入价'),
            h('th', { className: 'num' }, '输出价'),
            h('th', { className: 'num' }, '倍率'),
            h('th', null, '单位 / 币种'),
            h('th', null, ''),
          ),
        ),
        h(
          'tbody',
          null,
          unpriced.map(function (offer) {
            var bench = ctx.benchmarks[offer.modelKey] || ctx.benchmarks[offer.upstreamName]
            var hasBench = bench && (bench.in !== null || bench.out !== null)
            var benchText = hasBench
              ? (bench.currency === 'CNY' ? '¥' : '$') +
                (bench.in === null || bench.in === undefined ? '—' : bench.in) +
                '/' +
                (bench.out === null || bench.out === undefined ? '—' : bench.out)
              : h('span', { style: { color: 'var(--faint)' } }, '无基准')
            var lock = ctx.busy !== '' && ctx.busy !== offer.id
            return h(
              'tr',
              { key: offer.id },
              h('td', null, ctx.nameMap[offer.providerId] || '未知站'),
              h(
                'td',
                { className: 'mono' },
                offer.upstreamName,
                offer.group
                  ? h(
                      'span',
                      { className: 'badge ' + pricingGroupChipClass(ctx.offers, offer.providerId, offer.group) },
                      h('span', { className: 'group-name', title: offer.group }, offer.group),
                    )
                  : null,
              ),
              h('td', { className: 'num', style: { color: 'var(--faint)' } }, benchText),
              h(
                'td',
                { className: 'num' },
                h('input', {
                  key: offer.id + ':in:' + offer.priceUnit + ':' + (offer.inPrice == null ? '' : offer.inPrice),
                  type: 'number',
                  step: '0.001',
                  placeholder: '—',
                  defaultValue: pricingNumberValue(offer.inPrice),
                  disabled: lock,
                  title: offer.priceUnit === 'per_call' ? '按次计费：这里填每次请求的价格' : '输入单价，失焦保存',
                  onBlur: pricingCommitNumber(ctx, offer.id, 'inPrice'),
                }),
              ),
              h(
                'td',
                { className: 'num' },
                h('input', {
                  key: offer.id + ':out:' + offer.priceUnit + ':' + (offer.outPrice == null ? '' : offer.outPrice),
                  type: 'number',
                  step: '0.001',
                  placeholder: '—',
                  defaultValue: offer.priceUnit === 'per_call' ? '' : pricingNumberValue(offer.outPrice),
                  disabled: lock || offer.priceUnit === 'per_call',
                  title: offer.priceUnit === 'per_call' ? '按次计费不区分输入/输出' : '输出单价，失焦保存',
                  onBlur: pricingCommitNumber(ctx, offer.id, 'outPrice'),
                }),
              ),
              h(
                'td',
                { className: 'num' },
                h('input', {
                  key: offer.id + ':ratio:' + (offer.ratio == null ? '' : offer.ratio),
                  type: 'number',
                  step: '0.01',
                  placeholder: '倍率',
                  className: 'ratio',
                  defaultValue: pricingNumberValue(offer.ratio),
                  disabled: lock,
                  title: '实际价 = 基准价 × 倍率（填了倍率还要切「倍率」模式才生效）',
                  onBlur: pricingCommitNumber(ctx, offer.id, 'ratio'),
                }),
              ),
              h(
                'td',
                null,
                h(
                  'div',
                  { className: 'unit-cell' },
                  h(
                    'select',
                    {
                      value: offer.priceUnit === 'per_1k' ? 'per_1k' : 'per_mtok',
                      disabled: lock,
                      title: '计价单位：每百万 token 或每千 token',
                      style: { width: '64px' },
                      onChange: function (event) {
                        pricingSaveOffer(ctx, offer.id, { priceUnit: event.target.value }, '计价单位已切换')
                      },
                    },
                    h('option', { value: 'per_mtok' }, '/M'),
                    h('option', { value: 'per_1k' }, '/1k'),
                  ),
                  h(
                    'select',
                    { value: offer.currency === 'CNY' ? 'CNY' : 'USD', disabled: lock, title: '单价币种', style: { width: '64px' }, onChange: function (event) { pricingSaveOffer(ctx, offer.id, { currency: event.target.value }, '币种已切换') } },
                    h('option', { value: 'USD' }, 'USD'),
                    h('option', { value: 'CNY' }, 'CNY'),
                  ),
                ),
              ),
              h(
                'td',
                null,
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ghost tiny',
                    disabled: lock,
                    title: '写成 0 价（手填 + 输入/输出 0），免费池判定按实际价算',
                    onClick: function () {
                      pricingSaveOffer(
                        ctx,
                        offer.id,
                        { pricingMode: 'manual', ratio: null, inPrice: 0, outPrice: 0 },
                        '已标为免费，去「免费」页看看',
                      )
                    },
                  },
                  '标为免费',
                ),
              ),
            )
          }),
        ),
      ),
    ),
  )
}

// ── 忽略模型：厂牌分组与已知模型（对齐网页版 knownModels/groupModels） ─────
var PRICING_VENDOR_LABEL = {
  gpt: 'OpenAI', o1: 'OpenAI', o3: 'OpenAI', o4: 'OpenAI', codex: 'OpenAI',
  claude: 'Anthropic', gemini: 'Gemini', grok: 'Grok', llama: 'Llama', mistral: 'Mistral',
  deepseek: 'DeepSeek', glm: '智谱 GLM', chatglm: '智谱 GLM', qwen: '通义千问',
  kimi: 'Moonshot', moonshot: 'Moonshot', doubao: '豆包', hunyuan: '腾讯混元',
  ernie: '文心一言', minimax: 'MiniMax', abab: 'MiniMax', spark: '讯飞星火', yi: '零一万物',
}

function pricingVendorOf(name) {
  var prefix = String(name || '').toLowerCase().split(/[-_./:]/)[0]
  return prefix || '其它'
}

function pricingVendorLabel(prefix) {
  return PRICING_VENDOR_LABEL[prefix] || prefix
}

/** 出现过的模型名 + 覆盖站点数（含已被忽略的） */
function pricingKnownModels(state) {
  var counts = new Map()
  var index = Array.isArray(state.modelIndex) ? state.modelIndex : []
  index.forEach(function (row) {
    if (row && row.name) counts.set(String(row.name), Number(row.sites) || 0)
  })
  var unpriced = Array.isArray(state.unpriced) ? state.unpriced : []
  unpriced.forEach(function (offer) {
    var key = String((offer && (offer.modelKey || offer.upstreamName)) || '').trim()
    if (key && !counts.has(key)) counts.set(key, 1)
  })
  var ignored = panelIgnoreList(state.settings)
  ignored.forEach(function (key) {
    var name = String(key || '').trim()
    if (name && !counts.has(name)) counts.set(name, 0)
  })
  return Array.from(counts.entries()).sort(function (a, b) {
    return String(a[0]).localeCompare(String(b[0]))
  })
}

/** 按厂牌分组；组内按名字，组间按模型数降序 */
function pricingGroupModels(rows, ignoredNames) {
  var ignored = new Set(ignoredNames || [])
  var groups = new Map()
  rows.forEach(function (pair) {
    var key = pricingVendorOf(pair[0])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(pair)
  })
  return Array.from(groups.entries())
    .map(function (entry) {
      var items = entry[1]
      return {
        key: entry[0],
        label: pricingVendorLabel(entry[0]),
        items: items,
        ignoredCount: items.filter(function (pair) {
          return ignored.has(pair[0])
        }).length,
      }
    })
    .sort(function (a, b) {
      return b.items.length - a.items.length || String(a.label).localeCompare(String(b.label))
    })
}

function PricesView(props) {
  var api = props.api || {}
  var state = pickState({ state: api.state }) || {}
  var settings = state.settings || {}
  var ranked = Array.isArray(state.ranked) ? state.ranked : []
  var offers = Array.isArray(state.offers) ? state.offers : []
  var providers = Array.isArray(state.providers) ? state.providers : []
  var scores = state.scores || {}
  var benchmarks = state.benchmarks || {}
  var unpriced = Array.isArray(state.unpriced) ? state.unpriced : []

  var searchPair = React.useState('')
  var search = searchPair[0]
  var setSearch = searchPair[1]
  var ignoredOpenPair = React.useState(false)
  var ignoredOpen = ignoredOpenPair[0]
  var setIgnoredOpen = ignoredOpenPair[1]
  var collapsePair = React.useState({})
  var collapse = collapsePair[0]
  var setCollapse = collapsePair[1]

  var nameMap = React.useMemo(
    function () {
      var map = {}
      providers.forEach(function (provider) {
        map[provider.id] = provider.name || provider.id
      })
      return map
    },
    [providers],
  )

  var freeMap = React.useMemo(
    function () {
      return pricingGroupFreeMap(offers)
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

  var busyPair = React.useState('')
  var busy = busyPair[0]
  var setBusy = busyPair[1]
  var msgPair = React.useState(null)
  var msg = msgPair[0]
  var setMsg = msgPair[1]
  var dupPair = React.useState(null)
  var dupFor = dupPair[0]
  var setDupFor = dupPair[1]
  // 比价页排序口径：一律按此刻真实单价（峰段=峰价；谷段时挂谷价的站按谷价）。
  // 不再提供开关——按峰价排、按谷价付本身自相矛盾。

  /**
   * 「口径」按钮：自动 → 不分峰谷 → 标价=峰价 → 标价=谷价 循环。
   * 只写 offer.peakBasis（告诉 daemon「这条标价是峰价还是谷价」），价格本身仍来自站点配置；
   * 改完立刻重算，因为 resolveOfferPrice 每次现算。
   */
  var visibleGroups = React.useMemo(
    function () {
      var text = String(search || '').trim().toLowerCase()
      if (!text) return ranked
      return ranked.filter(function (group) {
        return String(group.modelKey || '').toLowerCase().indexOf(text) >= 0
      })
    },
    [ranked, search],
  )

  var ctx = React.useMemo(
    function () {
      return { settings: settings, scores: scores, nameMap: nameMap, freeMap: freeMap, offers: offers, collapse: collapse, toggle: toggle, benchmarks: benchmarks, busy: busy, setBusy: setBusy, setMsg: setMsg, reload: props.onReload, dupFor: dupFor, setDupFor: setDupFor, peakState: (state.peak && state.peak.state) || null, peakClock: (state.peak && state.peak.clock) || '', peakNote: (state.peak && state.peak.note) || '' }
    },
    [settings, scores, nameMap, freeMap, offers, collapse, toggle, benchmarks, busy, dupFor, state.peak],
  )

  var panels = React.useMemo(
    function () {
      return visibleGroups.map(function (group) {
        return pricingGroupPanel(group, ctx)
      })
    },
    [visibleGroups, ctx],
  )

  var unpricedBlock = React.useMemo(
    function () {
      return pricingUnpricedBlock(unpriced, ctx)
    },
    [unpriced, ctx],
  )

  var ignoredCount = panelIgnoreList(settings).length

  var toolbar = h(
    'div',
    { className: 'toolbar' },
    h('input', {
      className: 'search',
      type: 'search',
      placeholder: '搜索模型名…',
      value: search,
      onChange: function (event) {
        setSearch(event.target.value)
      },
    }),
    h('span', { className: 'hint', style: { margin: 0 } }, visibleGroups.length + ' / ' + ranked.length + ' 个模型'),
    h('span', { className: 'grow' }),
    // 「忽略模型」入口在顶栏（与网页版一致），这里不再放按钮。
    state.peak
      ? h(
          'span',
          {
            className: 'phase-pill ' + (state.peak.state === 'offpeak' ? 'is-off' : 'is-peak'),
            title: state.peak.note + '（谷段时挂谷价的站按谷价算）',
          },
          h('span', { className: 'phase-dot' }),
          '当前 ' + (state.peak.clock || '') + ' 处于' + (state.peak.state === 'peak' ? '峰段' : '谷段'),
        )
      : null,
  )

  var hints = h(
    'div',
    null,
    h(
      'p',
      { className: 'hint' },
      '已定价的供给是只读的：输入/输出价 = 站点广场单价（手填价的行显示手填值），倍率是「单价 ÷ 基准价」算出来的、不在这里改，币种跟随右上角开关。要改价或换分组去「站点」页的「分组与价格」，还没定价的在下面的表格里填。',
    ),
    state.peak
      ? h(
          'p',
          { className: 'hint' },
          '峰谷：' + state.peak.note + '（当前 ' + (state.peak.clock || '') + ' 处于' + (state.peak.state === 'peak' ? '峰段' : '谷段') + '）。一律按此刻真实单价排序：峰段显示峰价（谷价作副行参考）；谷段时挂谷价的站按谷价参与比较、峰价退到副行，没挂谷价的站仍是峰价。基准价里填了谷价的模型才会出现两行价。',
        )
      : null,
    ignoredCount
      ? h(
          'p',
          { className: 'hint' },
          '已忽略 ' + ignoredCount + ' 个模型：它们不出现在本面板的比价、决策与自动 DSH 里。',
          h('button', {
            type: 'button',
            className: 'ghost tiny',
            style: { marginLeft: '8px' },
            onClick: function () { setIgnoredOpen(true) },
          }, '管理'),
        )
      : null,
  )

  if (!ranked.length) {
    return h(
      'section',
      { className: 'view wide' },
      h(
        'div',
        { className: 'empty', style: { marginBottom: '18px' } },
        h('h3', null, unpriced.length ? '模型已同步，但还没定价' : '还没有模型'),
        h(
          'p',
          null,
          unpriced.length
            ? '在下面的表格里给每个模型填一个倍率（或直接填单价），就能开始比价。'
            : '先去「站点」同步模型列表。',
        ),
        unpriced.length
          ? h(
              'button',
              { className: 'primary', type: 'button', onClick: function () { if (props.onGoTab) props.onGoTab('benchmark') } },
              '先去载入基准价',
            )
          : h(
              'button',
              { className: 'primary', type: 'button', onClick: function () { if (props.onGoTab) props.onGoTab('monitor') } },
              '去站点页',
            ),
      ),
      unpricedBlock,
    )
  }

  return h(
    'section',
    { className: 'view wide' },
    toolbar,
    msg
      ? h(
          'p',
          { className: 'msg-line ' + (msg.kind === 'err' ? 'is-err' : 'is-ok'), role: msg.kind === 'err' ? 'alert' : 'status' },
          msg.text,
        )
      : null,
    hints,
    panels,
    unpricedBlock,
    ignoredOpen
      ? h(IgnoredModelsModal, {
          state: state,
          api: api,
          onClose: function () {
            setIgnoredOpen(false)
          },
        })
      : null,
  )
}

// ── 忽略模型弹窗（对齐网页版 openIgnoredModels） ──────────────────────
function IgnoredModelsModal(props) {
  var raw = props.state || {}
  var state = raw && raw.state && typeof raw.state === 'object' ? raw.state : raw
  var api = props.api || {}
  var settings = state.settings || {}
  var ignored = panelIgnoreList(settings).filter(Boolean).map(String)

  var known = React.useMemo(
    function () {
      return pricingKnownModels(state)
    },
    [state],
  )

  var searchPair = React.useState('')
  var search = searchPair[0]
  var setSearch = searchPair[1]
  var foldedPair = React.useState({})
  var folded = foldedPair[0]
  var setFolded = foldedPair[1]
  var initialChecked = {}
  ignored.forEach(function (name) {
    initialChecked[name] = true
  })
  var checkedPair = React.useState(initialChecked)
  var checked = checkedPair[0]
  var setChecked = checkedPair[1]
  var savingPair = React.useState(false)
  var saving = savingPair[0]
  var setSaving = savingPair[1]
  var errorPair = React.useState('')
  var error = errorPair[0]
  var setError = errorPair[1]

  var groups = React.useMemo(
    function () {
      var query = String(search || '').trim().toLowerCase()
      var rows = query
        ? known.filter(function (pair) {
            return String(pair[0]).toLowerCase().indexOf(query) >= 0
          })
        : known
      return pricingGroupModels(rows, ignored)
    },
    [known, search, ignored.join('\u0000')],
  )

  var totalShown = groups.reduce(function (sum, group) {
    return sum + group.items.length
  }, 0)
  var checkedNames = Object.keys(checked).filter(function (name) {
    return !!checked[name]
  })

  function toggleOne(name) {
    var next = Object.assign({}, checked)
    next[name] = !checked[name]
    setChecked(next)
  }

  function toggleGroup(group) {
    var all = group.items.every(function (pair) {
      return !!checked[pair[0]]
    })
    var next = Object.assign({}, checked)
    group.items.forEach(function (pair) {
      next[pair[0]] = !all
    })
    setChecked(next)
  }

  function toggleFold(key) {
    var next = Object.assign({}, folded)
    if (next[key]) delete next[key]
    else next[key] = true
    setFolded(next)
  }

  function save() {
    setSaving(true)
    setError('')
    writeOp('PATCH', '/api/settings', panelIgnorePayload(settings, checkedNames.slice())).then(function (res) {
      setSaving(false)
      if (!res || !res.ok) {
        setError((res && res.error) || '保存失败')
        return
      }
      if (typeof api.reload === 'function') api.reload()
      if (typeof props.onClose === 'function') props.onClose()
    })
  }

  var groupNodes = groups.map(function (group) {
    var allChecked = group.items.every(function (pair) {
      return !!checked[pair[0]]
    })
    var isFolded = !!folded[group.key]
    return h(
      'div',
      { className: 'ig-group', key: group.key },
      h(
        'div',
        { className: 'ig-row ig-group-head' },
        h(
          'button',
          {
            type: 'button',
            className: 'ig-caret' + (isFolded ? ' is-collapsed' : ''),
            title: isFolded ? '展开' : '折叠',
            onClick: function () {
              toggleFold(group.key)
            },
          },
          isFolded ? '▸' : '▾',
        ),
        h('input', {
          type: 'checkbox',
          checked: allChecked,
          title: '整组勾选',
          onChange: function () {
            toggleGroup(group)
          },
        }),
        h('span', { className: 'ig-vendor' }, group.label),
        h(
          'span',
          { className: 'hint' },
          group.items.length + ' 个模型 · 已忽略 ' + group.ignoredCount,
        ),
      ),
      isFolded
        ? null
        : h(
            'div',
            { className: 'ig-children' },
            group.items.map(function (pair) {
              return h(
                'label',
                { className: 'ig-row ig-child', key: pair[0] },
                h('input', {
                  type: 'checkbox',
                  checked: !!checked[pair[0]],
                  onChange: function () {
                    toggleOne(pair[0])
                  },
                }),
                h('span', { className: 'mono' }, pair[0]),
                h(
                  'span',
                  { className: 'hint' },
                  pair[1] > 0 ? pair[1] + ' 个站' : '已不在榜单里',
                ),
              )
            }),
          ),
    )
  })

  return h(
    'div',
    { className: 'modal' },
    h('div', {
      className: 'modal-backdrop',
      onClick: function () {
        if (typeof props.onClose === 'function') props.onClose()
      },
    }),
    h(
      'div',
      { className: 'modal-panel', style: { width: 'min(760px, calc(100vw - 40px))' } },
      h(
        'div',
        { className: 'modal-head' },
        h('h3', null, '忽略模型（本面板）'),
        h(
          'button',
          {
            type: 'button',
            className: 'ghost',
            onClick: function () {
              if (typeof props.onClose === 'function') props.onClose()
            },
          },
          '关闭',
        ),
      ),
      h(
        'div',
        { className: 'modal-body' },
        h(
          'p',
          { className: 'hint' },
          '勾上的模型在本面板里不再显示（比价、决策、自动 DSH 用同一份名单）；点厂牌可整组勾选，随时取消。',
        ),
        h(
          'p',
          { className: 'hint' },
          '这份名单只属于 DSH 面板：网关仍按网页版的忽略名单路由，网页端显示也不受影响。',
        ),
        h(
          'div',
          { className: 'toolbar' },
          h('input', {
            className: 'search',
            type: 'search',
            placeholder: '搜索模型名…',
            value: search,
            onChange: function (event) {
              setSearch(event.target.value)
            },
          }),
          h(
            'span',
            { className: 'hint', style: { margin: 0 } },
            totalShown + ' / ' + known.length + ' 个模型',
          ),
          h('span', { className: 'grow' }),
          h('span', { className: 'hint', style: { margin: 0 } }, '已忽略 ' + checkedNames.length + ' 个'),
        ),
        groups.length
          ? h('div', { className: 'ig-list' }, groupNodes)
          : h('p', { className: 'hint' }, '没有匹配的模型。'),
        error ? h('p', { className: 'alert danger' }, error) : null,
        h(
          'div',
          { className: 'toolbar', style: { marginTop: '12px' } },
          h('span', { className: 'grow' }),
          h(
            'button',
            {
              type: 'button',
              className: 'ghost',
              onClick: function () {
                if (typeof props.onClose === 'function') props.onClose()
              },
            },
            '取消',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'primary',
              disabled: !!saving,
              title: '保存忽略名单（PATCH /api/settings）',
              onClick: save,
            },
            saving ? '保存中…' : '保存',
          ),
        ),
      ),
    ),
  )
}

    // ── part: 60-decision.js ──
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

    // ── part: 70-probes.js ──
// ── 探针页：移植 web/app.js renderProbes()（2364-2481）────────────────
// 主动探测（POST /api/probes/run 在白名单里，真实可用）＋ 三个设置项
// （PATCH /api/settings 也在白名单里）。展开行照网页版两栏 detail-grid。

var PROBES_STATUS = {
  healthy: { label: '健康', cls: 'ok' },
  degraded: { label: '结果可疑', cls: 'warn' },
  unstable: { label: '不稳定', cls: 'danger' },
  inconclusive: { label: '证据不足', cls: '' },
  stale: { label: '评分过期', cls: 'warn' },
  unknown: { label: '未探测', cls: '' },
}

var PROBES_CONFIDENCE = {
  high: '置信度高',
  medium: '置信度中',
  low: '置信度低（样本少）',
}

var PROBES_INTERVALS = [
  [0, '关闭'],
  [30, '30 分钟'],
  [60, '1 小时'],
  [180, '3 小时'],
  [360, '6 小时'],
]

function probesStatus(status) {
  return PROBES_STATUS[status || 'unknown'] || PROBES_STATUS.unknown
}

function probesBlockedLabel(blocked) {
  if (typeof decisionBlockedLabel === 'function') return decisionBlockedLabel(blocked)
  var labels = { quota: '额度不足', budget: '单次预算超限', 'rate-limit': '限流中', 'model-missing': '模型不可用' }
  return ((blocked && labels[blocked.kind]) || '暂时不可用') + ' · 冷却中'
}

function probesChip(offers, providerId, group) {
  if (typeof pricingGroupChipClass === 'function') return pricingGroupChipClass(offers, providerId, group)
  return ''
}

function probesPct(value) {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  return Math.round(Number(value) * 100) + '%'
}

function probesFixed(value) {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  return Number(value).toFixed(2)
}

function probesRelTime(iso) {
  if (!iso) return '—'
  var stamp = new Date(iso).getTime()
  if (!isFinite(stamp)) return '—'
  var diff = Date.now() - stamp
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前'
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前'
  return Math.floor(diff / 86400000) + ' 天前'
}

function probesConfidence(level) {
  return PROBES_CONFIDENCE[level] || PROBES_CONFIDENCE.low
}

/** 完整性公式：只有测过的项参与、权重按剩余总和归一（与网页 integrityFormula 同口径）。 */
function probesIntegrityFormula(score) {
  var parts = [
    { label: '指纹', rate: score.fingerprintRate, weight: 0.5 },
    { label: '未截断', rate: score.truncationRate, weight: 0.3 },
    { label: '计费正常', rate: score.billingRate, weight: 0.2 },
  ].filter(function (part) { return part.rate !== null && part.rate !== undefined })
  if (!parts.length) return '= 还没有完整性证据'
  var total = parts.reduce(function (sum, part) { return sum + part.weight }, 0)
  var text = parts.map(function (part) {
    return part.label + ' ' + probesPct(part.rate) + '×' + (part.weight / total).toFixed(2)
  }).join(' + ')
  return '= ' + text + (parts.length < 3 ? '（没测到的项不参与）' : '')
}

/** 展开行：把「质量怎么算的」和「为什么判它可疑」摊开给人看。 */
/** 中位（跳过非有限值）：体验分的尺子要和 daemon 的 experienceBaselines 同口径 */
function probesMedian(values) {
  var list = (values || []).filter(function (v) { return Number.isFinite(v) && v > 0 }).sort(function (a, b) { return a - b })
  if (list.length === 0) return null
  var mid = Math.floor(list.length / 2)
  return list.length % 2 === 1 ? list[mid] : (list[mid - 1] + list[mid]) / 2
}

/**
 * 探针页的体验分：daemon 的体验分只在「智能决策」的候选行里算（尺子是同一模型
 * 全部在售供给的中位，单个站拿不到别人），探针页只有 scores，所以这里按模型本地
 * 重算同一口径——用 score.ttftMs / score.tps（探针档）与 score.trafficTtftMs /
 * score.trafficTps（真实档）。两档各用各的尺子，探针档封顶 1.00，与 core/experience.js 一致。
 */
function probesExperience(score, siblings) {
  if (!score) return null
  var realTtft = Number(score.trafficTtftMs)
  var realTps = Number(score.trafficTps)
  var hasReal = (Number.isFinite(realTtft) && realTtft > 0) || (Number.isFinite(realTps) && realTps > 0)
  var tier = hasReal ? 'real' : 'probe'
  var ttft = hasReal ? realTtft : Number(score.ttftMs)
  var tps = hasReal ? realTps : Number(score.tps)
  var list = (siblings || []).filter(Boolean)
  var realTtfts = []
  var realSpeeds = []
  var probeTtfts = []
  var probeSpeeds = []
  for (var i = 0; i < list.length; i++) {
    var row = list[i]
    var rTtft = Number(row.trafficTtftMs)
    var rTps = Number(row.trafficTps)
    var anyReal = (Number.isFinite(rTtft) && rTtft > 0) || (Number.isFinite(rTps) && rTps > 0)
    if (anyReal) {
      if (Number.isFinite(rTtft) && rTtft > 0) realTtfts.push(rTtft)
      if (Number.isFinite(rTps) && rTps > 0) realSpeeds.push(rTps)
      continue
    }
    var pTtft = Number(row.ttftMs)
    var pTps = Number(row.tps)
    if (Number.isFinite(pTtft) && pTtft > 0) probeTtfts.push(pTtft)
    if (Number.isFinite(pTps) && pTps > 0) probeSpeeds.push(pTps)
  }
  var baseTtft = hasReal ? probesMedian(realTtfts) : probesMedian(probeTtfts)
  var baseTps = hasReal ? probesMedian(realSpeeds) : probesMedian(probeSpeeds)
  var PRIOR = 1
  var ttftScore = Number.isFinite(ttft) && ttft > 0 && baseTtft ? baseTtft / ttft : PRIOR
  var tpsScore = Number.isFinite(tps) && tps > 0 && baseTps ? tps / baseTps : PRIOR
  var raw = Math.pow(ttftScore, 0.6) * Math.pow(tpsScore, 0.4)
  var capped = tier === 'probe' && raw > PRIOR
  var value = capped ? PRIOR : raw
  var measured = (Number.isFinite(ttft) && ttft > 0) || (Number.isFinite(tps) && tps > 0)
  return {
    score: value,
    ttftScore: ttftScore,
    tpsScore: tpsScore,
    tier: tier,
    capped: capped,
    source: measured ? tier : 'none',
    ttft: Number.isFinite(ttft) && ttft > 0 ? ttft : null,
    tps: Number.isFinite(tps) && tps > 0 ? tps : null,
    baseTtft: baseTtft,
    baseTps: baseTps,
  }
}

/** 体验分那一行：1.00 = 同模型中位水平（不是及格线，也不封顶/探针档封顶） */
function probesExperienceLine(exp) {
  if (!exp) return null
  if (exp.source === 'none') {
    return h('div', { className: 'detail-line' },
      '体验分 ',
      h('b', null, '1.00'),
      h('span', { className: 'dim' }, ' = 没测到首字与速度，按中位水平计（不奖不罚）'))
  }
  var scale = exp.tier === 'real'
    ? '这一档按真实流量的长前缀折算'
    : '这一档只有探针（1k 级短请求），只能证明「不慢」，最高 1.00'
  var parts = []
  if (exp.baseTtft) parts.push('同模型首字中位 ' + Math.round(exp.baseTtft) + 'ms')
  if (exp.baseTps) parts.push('同模型速度中位 ' + exp.baseTps.toFixed(1) + ' tok/s')
  return h('div', { className: 'detail-line' },
    '体验分 ',
    h('b', null, exp.score.toFixed(2)),
    h('span', { className: 'dim' },
      ' = 首字分 ' + exp.ttftScore.toFixed(2) + ' × 速度分 ' + exp.tpsScore.toFixed(2) +
      (parts.length ? '（' + parts.join(' · ') + '）' : '') + '；' + scale +
      (exp.capped ? '，已压回 1.00' : '')),
  )
}

function probesDetail(score) {
  if (!score || !score.samples) {
    return h('div', { className: 'detail-grid' }, h('div', { className: 'detail-line dim' }, '还没探测过，点右侧「探测」跑一次。'))
  }
  var probe = score.lastProbe || {}
  var reasons = []
  if (probe.fingerprintOk === false) reasons.push('指纹不符：要求精确输出固定内容，返回的不是——模型可能被掉包')
  if (probe.truncated === true) reasons.push('输出被截断：要求数到 120 没数完，上游压低了 max_tokens')
  if (probe.billedInputInflated === true) {
    reasons.push('计费异常：扣掉缓存命中后，上报的输入 token 仍远超实际请求规模')
  } else if (probe.billingInflated === true && probe.fixedOverheadTokens > 0) {
    reasons.push('固定开销约 ' + Math.round(probe.fixedOverheadTokens) + ' token：上报值含缓存部分，这段按缓存价计费，不算多收钱')
  }
  if (probe.cacheSuspect === true) reasons.push('缓存数据可疑：命中量超过 prompt，或几乎全命中——可能被用来掩盖计费')
  if (score.availability !== null && score.availability !== undefined && score.availability < 0.8) {
    reasons.push('可用率过低（' + probesPct(score.availability) + '）')
  }
  if (score.stale) reasons.push('评分已过期：超过有效期没重新探测')

  var evidenceLine =
    '（探针 ' +
    (score.samples || 0) +
    ' + 真实调用 ' +
    (score.trafficSamples || 0) +
    '）· 最近一次 ' +
    probesRelTime(score.evidenceAt) +
    ' · 置信度 ' +
    probesConfidence(score.confidence)

  return h(
    'div',
    { className: 'detail-grid' },
    h(
      'div',
      null,
      h('div', { className: 'detail-title' }, '质量怎么算出来的'),
      h(
        'div',
        { className: 'detail-line' },
        '可用率 ',
        h('b', null, probesPct(score.availability)),
        h('span', { className: 'dim' }, '= 探针 ' + (score.samples || 0) + ' 次 + 真实流量 ' + (score.trafficSamples || 0) + ' 次的成功率'),
      ),
      h(
        'div',
        { className: 'detail-line' },
        '完整性 ',
        h('b', null, probesFixed(score.integrity)),
        h('span', { className: 'dim' }, probesIntegrityFormula(score)),
      ),
      h(
        'div',
        { className: 'detail-line dim' },
        '通过率按 (通过+1)/(样本+1) 平滑：样本少时一次异常只轻微降权，判「结果可疑」另有更严的原始证据规则',
      ),
      score.realQualitySamples
        ? h(
            'div',
            { className: 'detail-line' },
            '真实响应抽样 ',
            h('b', null, score.realQualitySamples),
            ' 次',
            h(
              'span',
              { className: 'dim' },
              '异常 ' + (score.realBadRate === null || score.realBadRate === undefined ? '样本不足，暂不判定' : probesPct(score.realBadRate) + '（空回答 / 计费虚报）'),
            ),
          )
        : null,
      h(
        'div',
        { className: 'detail-line' },
        '可靠度 ',
        h('b', null, probesFixed(score.quality)),
        h('span', { className: 'dim' }, '= 可用率 × 完整性，低于 0.8 就不参与路由'),
      ),
      probesExperienceLine(score.experience),
      h(
        'div',
        { className: 'detail-line dim' },
        '决策页显示的是「质量 = 可靠度 × 体验分」：体验分按同模型在售供给的中位折算首字与速度（1.00 = 中位水平，探针档封顶 1.00）。排队用的是「有效成本 = 混合价 ÷ 质量」，所以快一倍等于有效成本减半。',
      ),
      h(
        'div',
        { className: 'detail-line' },
        '证据 ',
        h('b', null, (score.samples || 0) + (score.trafficSamples || 0)),
        ' 个样本',
        h('span', { className: 'dim' }, evidenceLine),
      ),
    ),
    h(
      'div',
      null,
      h('div', { className: 'detail-title' }, '最近一次探测的证据'),
      reasons.length
        ? reasons.map(function (reason, index) {
            return h('div', { key: 'r' + index, className: 'detail-line danger' }, '· ' + reason)
          })
        : h('div', { className: 'detail-line dim' }, '各项正常'),
      probe.fingerprintRaw ? h('div', { className: 'detail-line mono dim' }, '实际返回：' + probe.fingerprintRaw) : null,
      probe.truncationDetail ? h('div', { className: 'detail-line mono dim' }, probe.truncationDetail) : null,
      probe.cacheDetail ? h('div', { className: 'detail-line mono dim' }, '缓存：' + probe.cacheDetail) : null,
      probe.identityClaim
        ? h(
            'div',
            { className: 'detail-line dim' },
            '模型自述：',
            h('b', null, probe.identityClaim),
            '（仅供参考——模型经常认错自己，不能当作掉包证据）',
          )
        : null,
      probe.error ? h('div', { className: 'detail-line danger' }, '错误：' + probe.error) : null,
    ),
  )
}

function probesOfferRows(provider, offers, ctx) {
  var rows = []
  offers.forEach(function (offer) {
    var score = ctx.scores[offer.id]
    // 体验分的尺子 = 同一模型下全部在售供给（与决策页 experienceScores 同口径）
    if (score) {
      var modelKey = offer.modelKey || offer.upstreamName
      score.experience = probesExperience(score, ctx.experienceSiblings ? ctx.experienceSiblings[modelKey] : null)
    }
    var status = probesStatus(score && score.status)
    // 详情行始终渲染：没样本时 probesDetail 会提示「还没探测过」，
    // 以前 hasDetail=false 连行都不给点，那句提示永远看不到。
    var hasDetail = true
    var isOpen = Boolean(ctx.expanded[offer.id])
    var busy = ctx.busyOffer === offer.id
    var statusCell = score && score.blocked
      ? h('span', { className: 'badge warn' }, probesBlockedLabel(score.blocked))
      : [
          h('span', { key: 'badge', className: 'badge ' + status.cls }, status.label),
          score && score.confidence !== 'high'
            ? h('div', { key: 'samples', className: 'sub' }, (score.samples || 0) + (score.trafficSamples || 0) + ' 样本')
            : null,
        ]

    rows.push(
      h(
        'tr',
        {
          key: offer.id,
          style: hasDetail ? { cursor: 'pointer' } : undefined,
          onClick: hasDetail
            ? function () {
                ctx.toggleDetail(offer.id)
              }
            : undefined,
        },
        h(
          'td',
          { className: 'mono' },
          offer.upstreamName,
          offer.group
            ? h('span', { className: 'badge ' + probesChip(ctx.offers, offer.providerId, offer.group) },
                h('span', { className: 'group-name', title: offer.group }, offer.group))
            : null,
          hasDetail ? h('span', { style: { color: 'var(--faint)', fontSize: '10px' } }, ' ▾') : null,
        ),
        h('td', null, statusCell),
        h('td', { className: 'num' }, probesPct(score && score.availability)),
        h('td', { className: 'num' }, probesPct(score && score.fingerprintRate)),
        h('td', { className: 'num' }, probesPct(score && score.truncationRate)),
        h('td', { className: 'num' }, probesPct(score && score.billingRate)),
        h('td', { className: 'num' }, score && score.ttftMs ? score.ttftMs + 'ms' : '—'),
        h(
          'td',
          { style: { color: 'var(--faint)' }, title: '探针：' + probesRelTime(score && score.lastProbeAt) },
          probesRelTime(score && score.evidenceAt),
        ),
        h(
          'td',
          { className: 'num' },
          h(
            'button',
            {
              type: 'button',
              className: 'ghost',
              disabled: ctx.probingAll || busy,
              title: 'POST /api/probes/run（limit: 1）：给这个供给发 5 个请求',
              onClick: function (event) {
                event.stopPropagation()
                ctx.runProbe(offer.id)
              },
            },
            busy ? '探测中…' : '探测',
          ),
        ),
      ),
    )

    if (hasDetail) {
      rows.push(
        h(
          'tr',
          { key: offer.id + ':detail', className: 'detail-row', hidden: !isOpen },
          h('td', { colSpan: 9 }, probesDetail(score)),
        ),
      )
    }
  })
  return rows
}

function ProbesView(props) {
  var api = props.api || {}
  var state = pickState({ state: api.state }) || {}
  var settings = state.settings || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var offers = Array.isArray(state.offers) ? state.offers : []
  var scores = state.scores || {}

  var collapsePair = React.useState({})
  var collapse = collapsePair[0]
  var setCollapse = collapsePair[1]
  var expandedPair = React.useState({})
  var expanded = expandedPair[0]
  var setExpanded = expandedPair[1]
  var busyPair = React.useState('')
  var busyOffer = busyPair[0]
  var setBusyOffer = busyPair[1]
  var allPair = React.useState(false)
  var probingAll = allPair[0]
  var setProbingAll = allPair[1]
  var noticePair = React.useState(null)
  var notice = noticePair[0]
  var setNotice = noticePair[1]
  var draftPair = React.useState({})
  var draft = draftPair[0]
  var setDraft = draftPair[1]
  var savingPair = React.useState(false)
  var savingSettings = savingPair[0]
  var setSavingSettings = savingPair[1]
  // 数值输入的编辑缓冲：打字时只改这里，失焦 / 回车才落库（网页版是 change 事件，等于失焦才写）
  var editsPair = React.useState({})
  var edits = editsPair[0]
  var setEdits = editsPair[1]

  var providersWithOffers = React.useMemo(
    function () {
      return providers.filter(function (provider) {
        return offers.some(function (offer) {
          return offer.providerId === provider.id
        })
      })
    },
    [providers, offers],
  )

  var freeMap = React.useMemo(
    function () {
      return typeof pricingGroupFreeMap === 'function' ? pricingGroupFreeMap(offers) : {}
    },
    [offers],
  )

  // 体验分要横向比，尺子是「同一模型下全部在售供给」：先在视图层按模型分桶，
  // 探针页自己算分时直接用这一桶（daemon 只在决策候选里算，探针页拿不到）。
  var experienceSiblings = React.useMemo(
    function () {
      var byModel = {}
      offers.forEach(function (offer) {
        if (offer.delistedAt) return
        var modelKey = offer.modelKey || offer.upstreamName
        if (!modelKey) return
        var score = scores[offer.id]
        if (!score) return
        if (!byModel[modelKey]) byModel[modelKey] = []
        byModel[modelKey].push(score)
      })
      return byModel
    },
    [offers, scores],
  )

  var toggle = React.useCallback(function (key) {
    setCollapse(function (prev) {
      var next = Object.assign({}, prev)
      if (next[key]) delete next[key]
      else next[key] = true
      return next
    })
  }, [])

  var toggleDetail = React.useCallback(function (offerId) {
    setExpanded(function (prev) {
      var next = Object.assign({}, prev)
      if (next[offerId]) delete next[offerId]
      else next[offerId] = true
      return next
    })
  }, [])

  function reloadNow() {
    if (!api.reload) return Promise.resolve()
    return Promise.resolve(api.reload()).catch(function () {})
  }

  function dropDraft(patch) {
    setDraft(function (prev) {
      var next = Object.assign({}, prev || {})
      Object.keys(patch).forEach(function (key) {
        delete next[key]
      })
      return next
    })
  }

  function saveSetting(patch, okText) {
    setDraft(function (prev) {
      return Object.assign({}, prev || {}, patch)
    })
    setSavingSettings(true)
    setNotice(null)
    writeOp('PATCH', '/api/settings', patch).then(function (res) {
      setSavingSettings(false)
      if (!res || !res.ok) {
        dropDraft(patch)
        setNotice({ tone: 'danger', text: (res && (res.error || res.message)) || '保存设置失败' })
        return
      }
      setNotice({ tone: 'ok', text: okText })
      reloadNow().then(function () {
        dropDraft(patch)
      })
    })
  }

  function runProbe(offerId) {
    setBusyOffer(offerId)
    setNotice(null)
    writeOp('POST', '/api/probes/run', { offerId: offerId, limit: 1 }).then(function (res) {
      setBusyOffer('')
      if (!res || !res.ok) {
        setNotice({ tone: 'danger', text: (res && (res.error || res.message)) || '探测失败' })
        return
      }
      var summary = res.summary || {}
      var text =
        summary.probed === undefined
          ? '探测完成，评分已更新'
          : '探测完成：看了 ' + summary.probed + ' 个供给' + (summary.failed ? '，' + summary.failed + ' 个失败' : '')
      setNotice({ tone: 'ok', text: text })
      reloadNow()
    })
  }

  function runAll() {
    setProbingAll(true)
    setNotice(null)
    // 一次 20 个：0.5 起后端按「最久没探的」轮转，不会再永远只打同一批（以前硬写 5）。
    writeOp('POST', '/api/probes/run', { limit: 20 }).then(function (res) {
      setProbingAll(false)
      if (!res || !res.ok) {
        setNotice({ tone: 'danger', text: (res && (res.error || res.message)) || '探测失败' })
        return
      }
      var summary = res.summary || {}
      var rows = Array.isArray(summary.probeResults) ? summary.probeResults : []
      var text
      if (rows.length === 0) {
        text = '探测完成，评分已更新'
      } else {
        var okCount = rows.filter(function (r) { return r && r.ok }).length
        var cooling = rows.filter(function (r) { return r && r.skipped === 'cooling' }).length
        text = '探测 ' + (rows.length - cooling) + ' 个，成功 ' + okCount
        if (cooling) text += '，' + cooling + ' 个在冷却中跳过'
      }
      setNotice({ tone: 'ok', text: text })
      reloadNow()
    })
  }

  var interval = draft.probeIntervalMinutes === undefined ? Number(settings.probeIntervalMinutes) || 0 : Number(draft.probeIntervalMinutes)
  var savedMaxAge = draft.scoreMaxAgeHours === undefined ? Number(settings.scoreMaxAgeHours) || 6 : Number(draft.scoreMaxAgeHours)
  var maxAgeText = edits.age === undefined ? String(savedMaxAge) : edits.age

  function clearEdit(key) {
    setEdits(function (prev) {
      var next = Object.assign({}, prev || {})
      delete next[key]
      return next
    })
  }

  function commitMaxAge(event) {
    var hours = Number(edits.age === undefined ? event.target.value : edits.age)
    clearEdit('age')
    if (!isFinite(hours) || hours < 1 || hours > 72) return
    if (hours === savedMaxAge) return
    saveSetting({ scoreMaxAgeHours: hours }, '评分有效期改为 ' + hours + ' 小时')
  }

  function editsOnChange(key) {
    return function (event) {
      var value = event.target.value
      setEdits(function (prev) {
        var next = Object.assign({}, prev || {})
        next[key] = value
        return next
      })
    }
  }

  function commitOnEnter(commit) {
    return function (event) {
      if (event.key === 'Enter') {
        commit(event)
        event.target.blur()
      }
    }
  }

  var ctx = React.useMemo(
    function () {
      return {
        scores: scores,
        expanded: expanded,
        busyOffer: busyOffer,
        probingAll: probingAll,
        experienceSiblings: experienceSiblings,
        freeMap: freeMap,
        offers: offers,
        toggleDetail: toggleDetail,
        runProbe: runProbe,
      }
    },
    [scores, expanded, busyOffer, probingAll, experienceSiblings, freeMap, offers, toggleDetail],
  )

  var panels = React.useMemo(
    function () {
      return providersWithOffers.map(function (provider) {
        var panelKey = 'probe:' + provider.id
        var isCollapsed = Boolean(collapse[panelKey])
        var own = offers.filter(function (offer) {
          return offer.providerId === provider.id
        })
        return h(
          'div',
          { className: 'table-wrap', key: provider.id },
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
                  toggle(panelKey)
                },
              },
              isCollapsed ? '▸' : '▾',
            ),
            h('span', { className: 'model' }, provider.name),
            h('span', { className: 'count' }, own.length + ' 个模型'),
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
                    h('th', null, '模型'),
                    h('th', null, '状态'),
                    h('th', { className: 'num' }, '可用率'),
                    h('th', { className: 'num' }, '指纹'),
                    h('th', { className: 'num' }, '截断'),
                    h('th', { className: 'num' }, '计费'),
                    h('th', { className: 'num' }, 'TTFT'),
                    h('th', { title: '最近一次有效证据（探针或真实调用）' }, '最近证据'),
                    h('th', null, ''),
                  ),
                ),
                h('tbody', null, probesOfferRows(provider, own, ctx)),
              ),
        )
      })
    },
    [providersWithOffers, offers, collapse, toggle, ctx],
  )

  if (!providersWithOffers.length) {
    return h(
      'section',
      { className: 'view wide' },
      h(
        'div',
        { className: 'empty' },
        h('h3', null, '还没有可探测的模型'),
        h('p', null, '先在「站点」里同步模型列表，并加一个 Key。'),
      ),
    )
  }

  return h(
    'section',
    { className: 'view wide' },
    h(
      'div',
      { className: 'card' },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' } },
        h(
          'div',
          { style: { flex: 1, minWidth: '240px' } },
          h('div', { style: { fontWeight: 500 } }, '主动探测'),
          h(
            'div',
            { className: 'hint', style: { margin: '4px 0 0' } },
            '每个模型发 3~5 个请求：指纹 + 计费、截断，必要时再问身份自述、连发两次缓存。结果进入评分，路由据此排除可疑的站。',
          ),
        ),
        h(
          'button',
          {
            className: 'primary',
            type: 'button',
            disabled: probingAll || Boolean(busyOffer),
            title: 'POST /api/probes/run（limit: 20，按最久没探的轮转）',
            onClick: runAll,
          },
          Icon('play', { size: 14 }),
          probingAll ? '探测中…' : '探测全部（最多 20 个）',
        ),
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: '20px',
            flexWrap: 'wrap',
            marginTop: '14px',
            paddingTop: '12px',
            borderTop: '1px dashed var(--border)',
          },
        },
        h(
          'label',
          { className: 'field-inline' },
          '自动探测',
          h(
            'select',
            {
              value: String(interval),
              disabled: savingSettings,
              onChange: function (event) {
                var minutes = Number(event.target.value)
                saveSetting(
                  { probeIntervalMinutes: minutes },
                  minutes ? '自动探测已开启：每 ' + (minutes >= 60 ? minutes / 60 + ' 小时' : minutes + ' 分钟') : '自动探测已关闭',
                )
              },
            },
            PROBES_INTERVALS.map(function (pair) {
              return h('option', { key: 'iv' + pair[0], value: String(pair[0]) }, pair[1])
            }),
          ),
        ),
        h(
          'label',
          { className: 'field-inline' },
          '评分有效期',
          h('input', {
            type: 'number',
            min: '1',
            max: '72',
            value: maxAgeText,
            disabled: savingSettings,
            style: { width: '68px' },
            title: '1 ~ 72 小时；回车或移开焦点才保存',
            onChange: editsOnChange('age'),
            onBlur: commitMaxAge,
            onKeyDown: commitOnEnter(commitMaxAge),
          }),
          '小时',
        ),
      ),
      h(
        'div',
        { className: 'hint', style: { marginTop: '8px' } },
        '有效期决定「允许错过几轮探测」：最近一次有效证据（探针或真实调用）超过它就判过期。探测间隔不能超过有效期的一半，否则供给会在两轮探测之间整段过期。首字与速度不设上限：快慢按同模型中位折成体验分乘进质量，探针档封顶 1.00。',
      ),
    ),
    notice
      ? h(
          'div',
          { className: 'alert' + (notice.tone === 'danger' ? ' danger' : ''), style: { marginTop: '12px' } },
          h('div', { className: 'grow' }, h('div', { className: 'name' }, notice.text)),
        )
      : null,
    h(
      'p',
      { className: 'hint' },
      '指纹 100% 表示每次都精确返回了要求的内容，低于这个值说明上游可能把请求转给了别的模型。截断一栏是「没被截断」的比例，计费一栏是「用量正常」的比例。',
    ),
    panels,
  )
}

    // ── part: 80-usage.js ──
// ── 用量页：移植 web/app.js renderUsage()（2628-2749）─────────────────
// 三档区间（今天 / 近 7 天 / 近 30 天）走 0.6.0 的 state.usageRanges（口径 all：
// 网关 + 插件直连），老 daemon 没有这个字段时今天回落 usageToday、近 7/30 天
// 从 state.usage.byDay 现加。不依赖 GET /api/usage：宿主没有代理这条路由。

var USAGE_RANGES = [
  { key: 'today', label: '今天', title: '今天（含网关流量与插件直连），读 state.usageRanges.today' },
  { key: 'd7', label: '近 7 天', title: '近 7 天（含网关流量与插件直连），读 state.usageRanges.d7' },
  { key: 'd30', label: '近 30 天', title: '近 30 天（含网关流量与插件直连），读 state.usageRanges.d30' },
]

/** 本地日期键（YYYY-MM-DD），与 daemon 的 localDayKey 同口径。 */
function usageDayKey(date) {
  var d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date)
  if (!isFinite(d.getTime())) return ''
  var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n) }
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** 把 byDay 里最近 days 个日期键加起来：老 daemon 没有 usageRanges 时的兜底。 */
function usageSumDays(usage, days) {
  var byDay = (usage && usage.byDay) || {}
  var keys = Object.keys(byDay).sort().slice(-days)
  var row = { requests: 0, errors: 0, input: 0, output: 0, cached: 0, cacheCreation: 0 }
  keys.forEach(function (day) {
    var value = byDay[day] || {}
    row.requests += value.requests || 0
    row.errors += value.errors || 0
    row.input += value.input || 0
    row.output += value.output || 0
    row.cached += value.cached || 0
    row.cacheCreation += value.cacheCreation || 0
  })
  return row
}

/** 当前区间的一行汇总：新 daemon 读 usageRanges，老 daemon 用 byDay 现加。 */
function usageRangeRow(state, range) {
  var key = range === 'today' || range === 'd7' ? range : 'd30'
  var ranges = state.usageRanges || null
  if (ranges && ranges[key]) return ranges[key]
  if (key === 'today') {
    if (state.usageToday) return state.usageToday
    var byDay = (state.usage && state.usage.byDay) || {}
    return byDay[usageDayKey()] || null
  }
  return usageSumDays(state.usage, key === 'd7' ? 7 : 30)
}

/** token 计数 → B / M / K。与接入页 gatewayTokens 同一份实现（基座 fmtTokenCount）。 */
function usageFormatTokens(value) {
  return fmtTokenCount(value)
}

function usageTokenTotal(row) {
  if (!row) return 0
  return (Number(row.input) || 0) + (Number(row.output) || 0)
}

/** byKey / byModel / byProvider 都是 map → 按 token 总量降序的条目数组。 */
function usageSortedEntries(map) {
  var entries = []
  Object.keys(map || {}).forEach(function (key) {
    entries.push([key, map[key] || {}])
  })
  entries.sort(function (a, b) {
    return usageTokenTotal(b[1]) - usageTokenTotal(a[1])
  })
  return entries
}

function usageEmptyRow(cols) {
  return h(
    'tr',
    null,
    h('td', { colSpan: cols, style: { textAlign: 'center', color: 'var(--faint)', padding: '20px' } }, '无数据'),
  )
}

function usageTable(heads, rows, emptyCols) {
  return h(
    'div',
    { className: 'table-wrap' },
    h(
      'table',
      null,
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          heads.map(function (head, index) {
            return h('th', { key: 'h' + index, className: head.num ? 'num' : undefined, title: head.title }, head.label)
          }),
        ),
      ),
      h('tbody', null, rows.length ? rows : usageEmptyRow(emptyCols || heads.length)),
    ),
  )
}

function UsageBars(props) {
  var entries = props.entries || []
  var maxTokens = props.maxTokens
  var showLabels = props.showLabels
  return h(
    'div',
    { className: 'card', style: { padding: '14px 16px 10px' } },
    h(
      'div',
      { className: 'bars' },
      entries.map(function (entry, index) {
        var day = entry[0]
        var row = entry[1]
        var total = usageTokenTotal(row)
        var height = total ? Math.max(Math.round((total / maxTokens) * 100), 3) : 1
        var label = showLabels || index % 5 === 0 || index === entries.length - 1 ? String(day).slice(5) : ''
        return h(
          'div',
          {
            key: day,
            className: 'bar-item' + (total ? '' : ' zero'),
            title: day + ' · ' + total + ' token · ' + (row.requests || 0) + ' 次请求',
          },
          h('div', { className: 'bar', style: { height: height + '%' } }),
          h('span', { className: 'bar-label' }, label),
        )
      }),
    ),
    h('div', { className: 'hint', style: { marginTop: '8px' } }, '柱高按 token 总量，悬停看当天明细。'),
  )
}

function UsageView(props) {
  var api = props.api || {}
  var state = pickState({ state: api.state }) || {}
  var usage = state.usage || {}
  var totals = usage.totals || {}
  var providers = Array.isArray(state.providers) ? state.providers : []
  var gatewayKeys = state.gateway && Array.isArray(state.gateway.keys) ? state.gateway.keys : []

  var rangePair = React.useState('d30')
  var range = rangePair[0]
  var setRange = rangePair[1]
  var rangeRow = usageRangeRow(state, range) || {}

  var dayEntries = React.useMemo(
    function () {
      return Object.keys(usage.byDay || {})
        .sort(function (a, b) {
          return String(a).localeCompare(String(b))
        })
        .map(function (day) {
          return [day, usage.byDay[day] || {}]
        })
    },
    [usage],
  )

  var maxTokens = React.useMemo(
    function () {
      var max = 1
      dayEntries.forEach(function (entry) {
        var total = usageTokenTotal(entry[1])
        if (total > max) max = total
      })
      return max
    },
    [dayEntries],
  )

  var providerNames = React.useMemo(
    function () {
      var map = {}
      providers.forEach(function (provider) {
        map[provider.id] = provider.name || provider.id
      })
      return map
    },
    [providers],
  )

  var keyNames = React.useMemo(
    function () {
      var map = {}
      gatewayKeys.forEach(function (key) {
        map[key.id] = key.name || key.id
      })
      return map
    },
    [gatewayKeys],
  )

  var keyRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byKey).map(function (entry) {
        var keyId = entry[0]
        var row = entry[1]
        var name = keyNames[keyId] || (keyId === '-' ? '（未认证）' : keyId)
        return h(
          'tr',
          { key: 'k' + keyId },
          h('td', null, name),
          h('td', { className: 'num' }, row.requests || 0),
          h('td', { className: 'num' }, usageFormatTokens(row.input)),
          h('td', { className: 'num' }, usageFormatTokens(row.output)),
          h('td', { className: 'num' }, row.avgTtftMs ? row.avgTtftMs + 'ms' : '—'),
        )
      })
    },
    [usage, keyNames],
  )

  var modelRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byModel)
        .slice(0, 15)
        .map(function (entry) {
          var model = entry[0]
          var row = entry[1]
          return h(
            'tr',
            { key: 'm' + model },
            h('td', { className: 'mono' }, model),
            h('td', { className: 'num' }, row.requests || 0),
            h('td', { className: 'num' }, usageFormatTokens(row.input)),
            h('td', { className: 'num' }, usageFormatTokens(row.output)),
            h('td', { className: 'num' }, row.avgTtftMs ? row.avgTtftMs + 'ms' : '—'),
          )
        })
    },
    [usage],
  )

  var providerRows = React.useMemo(
    function () {
      return usageSortedEntries(usage.byProvider).map(function (entry) {
        var providerId = entry[0]
        var row = entry[1]
        var name = providerNames[providerId] || (providerId === '-' ? '（未成功）' : providerId)
        return h(
          'tr',
          { key: 'p' + providerId },
          h('td', null, name),
          h('td', { className: 'num' }, row.requests || 0),
          h('td', { className: 'num' }, usageFormatTokens(row.input)),
          h('td', { className: 'num' }, usageFormatTokens(row.output)),
          h('td', { className: 'num' }, row.avgLatencyMs ? row.avgLatencyMs + 'ms' : '—'),
        )
      })
    },
    [usage, providerNames],
  )

  if (!totals.requests) {
    return h(
      'section',
      { className: 'view' },
      h(
        'div',
        { className: 'empty' },
        h('h3', null, '暂无用量数据'),
        h('p', null, '在客户端里把 Base URL 指向网关、填上 Key 之后，这里会开始记录。'),
        h(
          'button',
          {
            className: 'primary',
            type: 'button',
            onClick: function () {
              if (props.onGoTab) props.onGoTab('gateway')
            },
          },
          '去配置网关',
        ),
      ),
    )
  }

  var segLabel = range === 'today' ? '今天' : range === 'd7' ? '近 7 天' : '近 30 天'
  var seg = h(
    'div',
    { className: 'seg' },
    USAGE_RANGES.map(function (item) {
      return h(
        'button',
        {
          key: item.key,
          type: 'button',
          className: item.key === range ? 'active' : '',
          title: item.title,
          onClick: function () {
            setRange(item.key)
          },
        },
        item.label,
      )
    }),
  )

  return h(
    'section',
    { className: 'view' },
    seg,
    h(
      'p',
      { className: 'hint', style: { marginTop: '10px' } },
      segLabel + ' · ' + (rangeRow.requests || 0) + ' 次请求 · ' + usageFormatTokens(usageTokenTotal(rangeRow)) + ' token',
    ),
    h(
      'div',
      { className: 'stats', style: { marginTop: '16px' } },
      h('div', { className: 'stat' }, h('div', { className: 'k' }, '请求数'), h('div', { className: 'v' }, rangeRow.requests || 0)),
      h(
        'div',
        { className: 'stat' },
        h('div', { className: 'k' }, '输入 token'),
        h('div', { className: 'v' }, usageFormatTokens(rangeRow.input)),
      ),
      h(
        'div',
        { className: 'stat' },
        h('div', { className: 'k' }, '输出 token'),
        h('div', { className: 'v' }, usageFormatTokens(rangeRow.output)),
      ),
      h('div', { className: 'stat' }, h('div', { className: 'k' }, '错误'), h('div', { className: 'v' }, rangeRow.errors || 0)),
    ),
    h('h3', { className: 'section-title' }, '按天 · 近 30 天'),
    h(UsageBars, { entries: dayEntries, maxTokens: maxTokens, showLabels: dayEntries.length <= 10 }),
    // 明细表是快照自带的 30 天切面：/api/state 只下发 byKey / byModel / byProvider 这一份
    // 30 天聚合，区间切换改不了它们；固定标 30 天，别让上面的「今天」被误读成表格也是今天。
    h('p', { className: 'hint', style: { marginTop: '18px' } }, '下面三张明细表固定为近 30 天口径。'),
    h('h3', { className: 'section-title' }, '按 Key · 近 30 天'),
    usageTable(
      [
        { label: 'Key' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均首字', num: true },
      ],
      keyRows,
      5,
    ),
    h('h3', { className: 'section-title' }, '按模型 · 近 30 天'),
    usageTable(
      [
        { label: '模型' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均首字', num: true },
      ],
      modelRows,
      5,
    ),
    h('h3', { className: 'section-title' }, '按站点 · 近 30 天'),
    usageTable(
      [
        { label: '站点' },
        { label: '请求', num: true },
        { label: '输入', num: true },
        { label: '输出', num: true },
        { label: '平均耗时', num: true },
      ],
      providerRows,
      5,
    ),
  )
}
    // <<< parts:end

    var chipCache = { at: 0, key: '', data: null }
    var chipPending = null

    function fetchChip(sessionId) {
      var now = Date.now()
      if (chipCache.key === sessionId && now - chipCache.at < 15000) return Promise.resolve(chipCache.data)
      if (chipPending) return chipPending
      chipPending = fetchJson('stream-stats?session=' + encodeURIComponent(sessionId)).then(
        function (res) {
          var data = res.ok && res.body ? res.body : null
          chipCache = { at: Date.now(), key: sessionId, data: data }
          chipPending = null
          return data
        },
        function () {
          chipPending = null
          return null
        },
      )
      return chipPending
    }

    function CostChip(props) {
      var sessionId = props && props.sessionId
      var pair = React.useState(chipCache.data)
      var data = pair[0]
      var setData = pair[1]
      React.useEffect(
        function () {
          if (!sessionId) return undefined
          var alive = true
          fetchChip(sessionId).then(function (next) {
            if (alive) setData(next)
          })
          return function () {
            alive = false
          }
        },
        [sessionId],
      )
      if (!sessionId || !data) return null
      var stats = data.stats || data.totals || null
      if (!stats || !stats.calls) return null
      return h(
        'span',
        {
          className: 'chip',
          title:
            '本会话经 ManageAPI 路由累计 ' +
            fmtInt(stats.tokens) +
            ' token / ' +
            stats.calls +
            ' 次调用' +
            (stats.model ? '，最近模型 ' + stats.model : ''),
          style: { display: 'inline-flex', alignItems: 'center', gap: '4px' },
        },
        Icon('swap', { size: 12 }),
        fmtCompact(stats.tokens) + ' tok / ' + stats.calls + ' 次',
      )
    }

    // ── 壳 ───────────────────────────────────────────────────────
    function ManageIcon(props) {
      var size = (props && props.size) || 18
      var active = !!(props && props.active)
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: active ? 1.9 : 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        dangerouslySetInnerHTML: {
          __html:
            '<rect x="3" y="4" width="18" height="16" rx="3"/>' +
            '<path d="M3 9h18"/>' +
            '<path d="M9 9v11"/>' +
            '<path d="M13 13h4"/><path d="M13 16.5h3"/>',
        },
      })
    }

    // ── 顶栏通知（规则与网页端 buildNotifications 一致）────────────────
    //
    // 三类：低余额 / 站点异常（按站聚合）/ 最近路由事件。已读状态只存本地，
    // 和网页端一样按 id 记忆——通知是"派生视图"，没有服务端状态可写。
    var NOTIFY_READ_KEY = 'dsh-manage-api:notify-read:v1'

    function loadNotifyRead() {
      try {
        var win = typeof window !== 'undefined' ? window : null
        var raw = win && win.localStorage ? win.localStorage.getItem(NOTIFY_READ_KEY) : ''
        var list = raw ? JSON.parse(raw) : []
        return Array.isArray(list) ? list : []
      } catch (err) {
        return []
      }
    }

    function saveNotifyRead(ids) {
      var next = (ids || []).slice(-300)
      try {
        var win = typeof window !== 'undefined' ? window : null
        if (win && win.localStorage) win.localStorage.setItem(NOTIFY_READ_KEY, JSON.stringify(next))
      } catch (err) {
        /* 存不进去就只留内存，不影响使用 */
      }
      return next
    }

    /**
     * @param {any} snap state 快照
     * @returns {Array<{id: string, level: 'danger'|'warn'|'info', title: string, desc: string}>}
     */
    function buildNotifications(snap) {
      var state = snap || {}
      var settings = state.settings || {}
      var list = []
      var fx = Number(settings.fx && settings.fx.rates ? settings.fx.rates.CNY : 0) || 7.2

      // 1) 余额偏低：阈值与监控告警同一份（balanceWarnUsd，0 = 关闭），人民币站先折美元比
      var rawWarn = settings.balanceWarnUsd !== undefined ? Number(settings.balanceWarnUsd) : Number(settings.balanceWarnCny)
      var warnUsd = isFinite(rawWarn) && rawWarn >= 0 ? rawWarn : 10
      if (warnUsd > 0) {
        ;(state.providers || []).forEach(function (provider) {
          if (!provider || typeof provider.quotaRemaining !== 'number') return
          var cur = String(provider.currency || 'CNY').toUpperCase()
          var limit = cur === 'CNY' ? warnUsd * fx : warnUsd
          if (provider.quotaRemaining > limit) return
          list.push({
            id: 'quota:' + provider.id + ':' + provider.quotaRemaining,
            level: provider.quotaRemaining <= 0 ? 'danger' : 'warn',
            title: provider.name + ' 余额偏低',
            desc: '剩余 ' + provider.quotaRemaining + ' ' + cur + '，该充值了',
          })
        })
      }

      // 2) 站点异常：degraded / unstable / stale 按站聚合，避免同一站刷屏
      var scores = state.scores || {}
      var offers = state.offers || []
      var byProvider = {}
      Object.keys(scores).forEach(function (offerId) {
        var score = scores[offerId] || {}
        if (['degraded', 'unstable', 'stale'].indexOf(score.status) < 0) return
        var offer = null
        for (var i = 0; i < offers.length; i += 1) {
          if (offers[i] && offers[i].id === offerId) {
            offer = offers[i]
            break
          }
        }
        if (!offer) return
        var entry = byProvider[offer.providerId] || { count: 0, severe: false, reasons: [] }
        entry.count += 1
        if (score.status === 'unstable') entry.severe = true
        var reason = score.status === 'degraded' ? '结果可疑' : score.status === 'stale' ? '评分过期' : ''
        if (reason && entry.reasons.indexOf(reason) < 0) entry.reasons.push(reason)
        byProvider[offer.providerId] = entry
      })
      Object.keys(byProvider).forEach(function (providerId) {
        var entry = byProvider[providerId]
        var provider = null
        ;(state.providers || []).forEach(function (item) {
          if (item && item.id === providerId) provider = item
        })
        list.push({
          id: 'health:' + providerId + ':' + entry.reasons.join(','),
          level: entry.severe ? 'danger' : 'warn',
          title: (provider ? provider.name : '站点') + (entry.severe ? ' 不稳定' : ' 需要关注'),
          // unstable 没有具体原因，不能拼出「1 个模型 ·」这种尾巴
          desc: entry.count + ' 个模型' + (entry.reasons.length ? ' · ' + entry.reasons.join(' · ') : ''),
        })
      })

      // 3) 最近路由事件：全部失败 / 自动切换
      ;(state.routing || []).slice(0, 12).forEach(function (row) {
        if (!row) return
        if (row.outcome === 'failed') {
          list.push({
            id: 'fail:' + row.id,
            level: 'danger',
            title: '请求全部失败',
            desc: row.model + '：所有候选站都不可用',
          })
        } else if (row.attempts > 1) {
          list.push({
            id: 'switch:' + row.id,
            level: 'info',
            title: '自动切换了站点',
            desc: row.model + '：首选失败，第 ' + row.attempts + ' 次成功（' + (row.chosenProviderName || '—') + '）',
          })
        }
      })

      var order = { danger: 0, warn: 1, info: 2 }
      return list.sort(function (a, b) {
        return (order[a.level] === undefined ? 3 : order[a.level]) - (order[b.level] === undefined ? 3 : order[b.level])
      })
    }

    function ManageShell(props) {
      var theme = useTheme()
      var autoPair = usePref(AUTO_STORE_KEY, true)
      var auto = autoPair[0]
      var setAuto = autoPair[1]
      var notifyPair = usePref(NOTIFY_STORE_KEY, true)
      var notifyOn = notifyPair[0]
      var api = useApi(auto ? 15000 : 0)
      var pair = React.useState(initialTabOf(props))
      var tab = pair[0]
      var setTab = pair[1]
      // 顶栏「刷新」= 全站刷新（0.5 网页版口径）：除了 health+state，还要让页面自己
      // 再拉一次 /api/monitor（站点页、概览页各自缓存了一份），否则点了刷新只换数字、
      // 账单和监控还停在 60 秒前的旧值。这里用一个自增序号广播给各视图。
      var refreshPair = React.useState(0)
      var refreshSeq = refreshPair[0]
      var setRefreshSeq = refreshPair[1]
      // 「忽略模型」入口在顶栏（对齐网页版 #ignore-btn）：比价页不再单放一颗按钮。
      var ignoreOpenPair = React.useState(false)
      var ignoreOpen = ignoreOpenPair[0]
      var setIgnoreOpen = ignoreOpenPair[1]

      React.useEffect(function () {
        return injectTheme(currentDoc())
      }, [])

      React.useEffect(
        function () {
          storageSet(TAB_STORE_KEY, tab)
        },
        [tab],
      )

      // 页签条能否向右滚：只有能滚时才点亮右侧渐隐，否则最后一页签总被蒙一层。
      var tabsRef = React.useRef(null)
      function syncTabOverflow() {
        var el = tabsRef.current
        var wrap = el && el.parentNode
        if (!el || !wrap || !wrap.dataset) return
        var more = el.scrollWidth - el.clientWidth - el.scrollLeft > 4
        wrap.dataset.more = more ? '1' : '0'
      }

      React.useEffect(function () {
        syncTabOverflow()
        var el = tabsRef.current
        if (!el) return
        var onChange = function () {
          syncTabOverflow()
        }
        el.addEventListener('scroll', onChange, { passive: true })
        var observer = null
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(onChange)
          observer.observe(el)
        } else if (typeof window !== 'undefined') {
          window.addEventListener('resize', onChange)
        }
        return function () {
          el.removeEventListener('scroll', onChange)
          if (observer) observer.disconnect()
          else if (typeof window !== 'undefined') window.removeEventListener('resize', onChange)
        }
      }, [])

      // 切分区时把选中的页签滚进可视区（键盘切换后尤其需要），顺带重算渐隐。
      React.useEffect(
        function () {
          var el = tabsRef.current
          if (!el) return
          var active = el.querySelector('[role="tab"][aria-selected="true"]')
          if (active && typeof active.scrollIntoView === 'function') {
            active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }
          syncTabOverflow()
        },
        [tab],
      )

      var health = api.health || {}
      var daemon = health.daemon || {}
      var snap = api.state && api.state.state
      var activeTab =
        TABS.filter(function (item) {
          return item.id === tab
        })[0] || TABS[0]

      // ── 显示币种开关（与网页版顶栏 #cur-switch 同款）────────────────
      //
      // 设置键就是 settings.displayCurrency（PATCH /api/settings），只影响渲染，
      // 不参与任何比较。以前插件没有顶栏入口，唯一开关藏在「基准价」页右下角，
      // 于是概览/站点页的金额永远按人民币或站点币种出。
      var stateCurrency = snap && snap.settings && snap.settings.displayCurrency === 'USD' ? 'USD' : 'CNY'
      var curPair = React.useState(null)
      var curOverride = curPair[0]
      var setCurOverride = curPair[1]
      var curMsgPair = React.useState('')
      var curMsg = curMsgPair[0]
      var setCurMsg = curMsgPair[1]
      var cur = curOverride || stateCurrency

      // 拿到新 state 后交回控制权：写入成功时 state 会跟着变成新值，无需继续 override
      React.useEffect(
        function () {
          setCurOverride(null)
        },
        [stateCurrency],
      )

      function pickCurrency(next) {
        if (!next || next === cur) return
        setCurOverride(next)
        setCurMsg('')
        writeOp('PATCH', '/api/settings', { displayCurrency: next }).then(function (result) {
          if (result && result.ok !== false) {
            if (typeof api.reload === 'function') api.reload()
            return
          }
          setCurOverride(null)
          setCurMsg('切换失败：' + ((result && result.error) || '未知错误'))
        })
      }

      // ── 顶栏通知与徽标（与网页端同一套规则与文案）────────────────────
      var notifications = buildNotifications(snap)
      var readPair = React.useState(loadNotifyRead)
      var readIds = readPair[0]
      var setReadIds = readPair[1]
      var unreadCount = 0
      notifications.forEach(function (item) {
        if (readIds.indexOf(item.id) < 0) unreadCount += 1
      })
      var notifyPair = React.useState(false)
      var notifyOpen = notifyPair[0]
      var setNotifyOpen = notifyPair[1]

      React.useEffect(
        function () {
          if (!notifyOpen) return undefined
          function onDocClick(event) {
            var target = event && event.target
            var inside = target && typeof target.closest === 'function' ? target.closest('.notify-wrap') : null
            if (!inside) setNotifyOpen(false)
          }
          var doc = currentDoc()
          if (doc) doc.addEventListener('click', onDocClick)
          return function () {
            if (doc) doc.removeEventListener('click', onDocClick)
          }
        },
        [notifyOpen],
      )

      function markAllRead() {
        var merged = readIds.slice()
        notifications.forEach(function (item) {
          if (merged.indexOf(item.id) < 0) merged.push(item.id)
        })
        setReadIds(saveNotifyRead(merged))
        setNotifyOpen(false)
      }

      // 顶栏「忽略模型」角标：只显示数量，名单本体在弹窗里管（网页版 #ignore-count 同款）。
      var ignoredCountTop = snap && snap.settings ? panelIgnoreList(snap.settings).length : 0
      var gatewayOn = Boolean(snap && snap.gateway && snap.gateway.enabled)
      var daemonPort = (health.daemon && health.daemon.port) || 4319

      // 运行时（内嵌的 ManageAPI core + daemon）版本：让用户一眼看到面板跑在哪一版运行时上。
      // 缺运行时是「装了插件却什么都没有」的唯一原因，所以这里单独出一个红色徽章，而不是
      // 只让下面的数据区报「读不到」。
      var runtime = health.runtime || null
      var runtimeSourceLabel =
        runtime && runtime.source === 'embedded' ? '内嵌'
          : runtime && runtime.source === 'dependency' ? '依赖'
            : runtime && runtime.source === 'config' ? '自定义'
              : runtime && runtime.source === 'repo' ? '同仓' : ''
      // 内嵌运行时不带 web/：`http://127.0.0.1:<port>/` 与 `/#help` 都是 404，
      // 所以「文档」「网页版」这类指向 daemon 静态页的入口一律按这个标记隐藏。
      var runtimeWeb = Boolean(runtime && runtime.web)
      var runtimeBadge = runtime && runtime.dir
        ? h('span', {
            className: 'badge',
            title: '运行时目录：' + runtime.dir +
              (runtimeSourceLabel ? '\n来源：' + runtimeSourceLabel : '') +
              (runtime.version ? '\n运行时版本：' + runtime.version : '') +
              (runtimeWeb
                ? ''
                : '\n没有网页端：内嵌运行时不打包 web/，http://127.0.0.1:' + daemonPort +
                  '/ 只有 API；要网页端就另装一份 ManageAPI，并在插件配置里用 runtimeDir 指过去') +
              (runtime.tried && runtime.tried.length ? '\n候选路径：\n' + runtime.tried.join('\n') : ''),
          }, '运行时 ' + (runtime.version || '版本未知'))
        : h('span', {
            className: 'badge danger',
            title: '插件包里没有 runtime/，也没有可解析的 manage-api 依赖：面板读不到数据。' +
              '装包含 runtime/ 的完整包，或在插件配置里用 runtimeDir 指向一份 ManageAPI 仓库。' +
              (runtime && runtime.tried && runtime.tried.length ? '\n候选路径：\n' + runtime.tried.join('\n') : ''),
          }, '缺运行时')

      /** 「文档」= 打开 daemon 自带的帮助页（和网页端同一个 #help，不另写一份）。 */
      function openHelp() {
        try {
          var win = typeof window !== 'undefined' ? window : null
          if (win && typeof win.open === 'function') win.open('http://127.0.0.1:' + daemonPort + '/#help', '_blank')
        } catch (err) {
          /* 被沙箱拒绝就当没点，不弹错误 */
        }
      }

      var viewProps = {
        api: api,
        health: health,
        state: api.state,
        busy: api.busy,
        loading: api.loading,
        error: api.error,
        restart: api.restart,
        onReload: api.reload,
        refreshSeq: refreshSeq,
        onGoTab: setTab,
      }

      // 片段缺失时降级到概览，避免整个面板白屏（视图片段在 src/parts/ 下）
      var viewMap = {
        monitor: typeof MonitorView === 'function' ? MonitorView : null,
        free: typeof FreeView === 'function' ? FreeView : null,
        pricing: typeof PricesView === 'function' ? PricesView : null,
        decision: typeof DecisionView === 'function' ? DecisionView : null,
        probes: typeof ProbesView === 'function' ? ProbesView : null,
        gateway: typeof GatewayView === 'function' ? GatewayView : null,
        usage: typeof UsageView === 'function' ? UsageView : null,
        benchmark: typeof BenchmarkView === 'function' ? BenchmarkView : null,
        overview: typeof OverviewView === 'function' ? OverviewView : null,
      }
      var body
      if (viewMap[tab] && activeTab.selfRoot) body = h(viewMap[tab], viewProps)
      else if (viewMap[tab]) body = h(viewMap[tab], viewProps)
      else body = h(MissingView, { id: tab })

      if (!activeTab.selfRoot) {
        body = h('section', { className: 'view' + (activeTab.wide ? ' wide' : '') }, body)
      }

      var sub = activeTab.desc
      if (snap && snap.summary && tab === 'overview') {
        // 站点数用全量（与站点页一致）；供给数保持比价汇总口径（付费已定价供给）
        var siteCount = Array.isArray(snap.providers) ? snap.providers.length : snap.summary.providerCount
        sub = siteCount + ' 个站点 · ' + snap.summary.offerCount + ' 条模型供给 · ' + (snap.probeTotal || 0) + ' 次探测'
      } else if (snap && snap.providers && tab === 'monitor') {
        sub = snap.providers.length + ' 个站点'
      }

      var errorLine =
        api.state && api.state.ok === false
          ? h(
              'div',
              { className: 'alert danger', style: { marginBottom: '12px' } },
              h('span', { className: 'name' }, '读不到数据'),
              h('span', { className: 'grow' }),
              h('span', { className: 'desc' }, api.state.error || api.error || '未知错误'),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ghost',
                  onClick: function () {
                    if (typeof api.reload === 'function') api.reload()
                  },
                },
                '重试',
              ),
            )
          : null

      return h(
        'div',
        {
          // 设置页那棵树已经换成独立的 SettingsPanel，工作台只剩主面板一种形态。
          className: 'ma-root ma-main',
          'data-ma-theme': theme,
        },
        h(
          'div',
          { className: 'ma-page' },
          h(
            'div',
            { className: 'ma-head' },
          h(
            'header',
            { className: 'topbar' },
            h('div', { className: 'topbar-left' }, h('h2', null, activeTab.title), h('span', { className: 'topbar-sub' }, sub)),
            h(
              'div',
              { className: 'topbar-right' },
              // 帮助页由 daemon 的 web/ 提供；内嵌运行时不带 web/，这里就不给入口（点了只会 404）。
              runtimeWeb
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'top-btn',
                      title: '打开 ManageAPI 的帮助页（daemon 自带）',
                      onClick: openHelp,
                    },
                    Icon('book', { size: 14 }),
                    h('span', null, '文档'),
                  )
                : null,
              h(
                'div',
                // 设置页可以关掉通知铃铛：留着 DOM 只是不显示，省得为一次显隐判断把整棵 topbar 结构挪走
                { className: 'notify-wrap', style: notifyOn ? undefined : { display: 'none' } },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'notify-btn',
                    'aria-label': '通知',
                    title: unreadCount ? unreadCount + ' 条未读' : '通知',
                    onClick: function (event) {
                      if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                      setNotifyOpen(!notifyOpen)
                    },
                  },
                  Icon('bell', { size: 15 }),
                  unreadCount ? h('span', { className: 'notify-dot' }) : null,
                ),
                notifyOpen
                  ? h(
                      'div',
                      { className: 'notify-panel' },
                      h(
                        'div',
                        { className: 'notify-head' },
                        h('span', null, '通知'),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'ghost tiny',
                            disabled: !unreadCount,
                            onClick: markAllRead,
                          },
                          '全部已读',
                        ),
                      ),
                      h(
                        'div',
                        { className: 'notify-list' },
                        notifications.length
                          ? notifications.map(function (item) {
                              return h(
                                'div',
                                {
                                  key: item.id,
                                  className:
                                    'notify-item ' +
                                    item.level +
                                    (readIds.indexOf(item.id) >= 0 ? ' read' : ''),
                                },
                                h('span', { className: 'notify-bar' }),
                                h(
                                  'span',
                                  { className: 'notify-text' },
                                  h('b', null, item.title),
                                  h('span', null, item.desc),
                                ),
                              )
                            })
                          : h('div', { className: 'notify-empty' }, '暂时没有通知'),
                      ),
                    )
                  : null,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'top-btn refresh-btn' + (api.busy ? ' is-busy' : ''),
                  title: api.busy ? '正在刷新…' : '全站刷新：站点状态、余额账单、监控数据一起重拉',
                  'aria-busy': api.busy ? 'true' : undefined,
                  // 点下去要有回应：在途时置灰，避免「点了没反应」的错觉
                  disabled: Boolean(api.busy),
                  style: api.busy ? { opacity: 0.6, cursor: 'progress' } : undefined,
                  onClick: function () {
                    if (api.busy) return
                    setRefreshSeq(function (n) { return n + 1 })
                    api.reload()
                  },
                },
                Icon('refresh', { size: 14 }),
                h('span', null, '刷新'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className:
                    'top-btn autorefresh-btn' + (auto ? ' is-on' : ''),
                  title: '每 15 秒自动刷新一次',
                  'aria-pressed': auto ? 'true' : 'false',
                  onClick: function () {
                    setAuto(!auto)
                  },
                },
                h('span', { className: 'dot ' + (auto ? 'green' : '') }),
                h('span', null, '自动刷新'),
              ),
              h(
                'div',
                { className: 'cur-switch', role: 'group', 'aria-label': '显示币种' },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-pressed': cur === 'CNY' ? 'true' : 'false',
                    title: '按人民币显示（只影响展示，比较口径不变）',
                    onClick: function () {
                      pickCurrency('CNY')
                    },
                  },
                  '¥ CNY',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-pressed': cur === 'USD' ? 'true' : 'false',
                    title: '按美元显示（只影响展示，比较口径不变）',
                    onClick: function () {
                      pickCurrency('USD')
                    },
                  },
                  '$ USD',
                ),
              ),
              curMsg ? h('span', { className: 'cur-msg', role: 'alert' }, curMsg) : null,
              runtimeBadge,
              h(
                'button',
                {
                  type: 'button',
                  className: 'with-icon' + (ignoredCountTop ? ' is-on' : ''),
                  title: '忽略模型：只影响本面板显示（网关与网页版按它们自己的忽略名单走）',
                  onClick: function () { setIgnoreOpen(true) },
                },
                Icon('eye-off', { size: 14 }),
                '忽略模型' + (ignoredCountTop ? ' ' + ignoredCountTop : ''),
              ),
              h(
                'span',
                { className: 'badge' + (gatewayOn ? ' ok' : ''), title: '网关开关：关掉后 /v1 不再接受调用' },
                '网关' + (gatewayOn ? '运行中' : '已关闭'),
              ),
              h('span', {
                className: 'dot ' + (health.probe && health.probe.ok ? 'green' : 'yellow'),
                title:
                  '守护进程：' +
                  (daemon.mode === 'owned' ? '托管中' : daemon.mode === 'attached' ? '已连接' : daemon.mode === 'starting' ? '启动中' : '未运行'),
              }),
            ),
          ),
          h(
            'div',
            { className: 'ma-tabs-wrap' },
            h(
              'nav',
              {
                className: 'ma-tabs',
                ref: tabsRef,
                role: 'tablist',
                'aria-label': 'ManageAPI 分区',
                /* roving tabindex：Tab 键只落在当前分区上，页签之间用 ←/→/Home/End 走 */
                onKeyDown: function (event) {
                  var current = -1
                  for (var i = 0; i < TABS.length; i++) if (TABS[i].id === tab) current = i
                  var next = -1
                  if (event.key === 'Home') next = 0
                  else if (event.key === 'End') next = TABS.length - 1
                  else if (event.key === 'ArrowLeft') next = current <= 0 ? TABS.length - 1 : current - 1
                  else if (event.key === 'ArrowRight') next = current >= TABS.length - 1 ? 0 : current + 1
                  if (next < 0) return
                  event.preventDefault()
                  setTab(TABS[next].id)
                  var nodes = event.currentTarget.querySelectorAll('[role="tab"]')
                  var node = nodes && nodes[next]
                  if (node && typeof node.focus === 'function') node.focus()
                },
              },
              TABS.map(function (item) {
                var selected = tab === item.id
                return h(
                  'button',
                  {
                    key: item.id,
                    id: 'ma-tab-' + item.id,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': selected ? 'true' : 'false',
                    'aria-controls': 'ma-panel',
                    tabIndex: selected ? 0 : -1,
                    className: selected ? 'active' : '',
                    onClick: function () {
                      setTab(item.id)
                    },
                  },
                  h(
                    'span',
                    { className: 'nav-text' },
                    h('span', { className: 'nav-title' }, item.title),
                    h('span', { className: 'nav-desc' }, item.desc),
                  ),
                )
              }),
            ),
          ),
          ),
          h(
            'div',
            { className: 'content', role: 'tabpanel', id: 'ma-panel', 'aria-labelledby': 'ma-tab-' + tab, tabIndex: -1 },
            errorLine,
            body,
          ),
          // 忽略模型弹窗挂在顶栏按钮上（网页版同款）：任何页签都能打开，不用先切到比价页。
          ignoreOpen
            ? h(IgnoredModelsModal, {
                state: api.state,
                api: api,
                onClose: function () { setIgnoreOpen(false) },
              })
            : null,
        ),
      )
    }

    function MainPanel() {
      return h(ManageShell, { initialTab: 'overview' })
    }

    /**
     * 设置页分区：只回答三件事——现在什么状态、两个开关、去哪看细节。
     * 以前这里直接嵌整个 9 分区工作台（variant 'section'），设置页里又长出顶栏、页签条、
     * 15 秒轮询和一层滚动条；想看详情的人点一下就能进主面板，没必要在设置页再铺一遍。
     */
    function SettingsPanel() {
      var theme = useTheme()
      // 设置页没人盯着看，30 秒拉一次够用；关掉自动刷新的工作台不受这里影响。
      var api = useApi(30000)
      var autoPair = usePref(AUTO_STORE_KEY, true)
      var auto = autoPair[0]
      var setAuto = autoPair[1]
      var notifyPair = usePref(NOTIFY_STORE_KEY, true)
      var notifyOn = notifyPair[0]
      var setNotifyOn = notifyPair[1]
      var curPair = React.useState('')
      var curMsg = curPair[0]
      var setCurMsg = curPair[1]

      var health = api.health || {}
      var snap = (api.state && api.state.state) || {}
      var daemon = health.daemon || {}
      var probeOk = Boolean(health.probe && health.probe.ok)
      var providers = Array.isArray(snap.providers) ? snap.providers : []
      var offers = Array.isArray(snap.offers) ? snap.offers : []
      var modelCount = snap.modelIndex ? Object.keys(snap.modelIndex).length : 0
      var gatewayOn = Boolean(snap.gateway && snap.gateway.enabled)
      var daily = (health.budget && health.budget.daily) || {}
      var cur = (snap.settings && snap.settings.displayCurrency) === 'USD' ? 'USD' : 'CNY'
      var version = (health.plugin && health.plugin.version) || ''
      var port = daemon.port || 4319
      var dataDir = health.dataDir || ''
      // 同样按 health.runtime.web 决定要不要给网页版入口（判据同顶栏，见 runtimeWeb 那段注释）。
      var settingsRuntimeWeb = Boolean(health.runtime && health.runtime.web)
      var daemonText =
        daemon.mode === 'owned'
          ? '本机托管'
          : daemon.mode === 'attached'
            ? '已连接现有实例'
            : daemon.mode === 'starting'
              ? '启动中'
              : daemon.mode === 'failed'
                ? '启动失败'
                : '未运行'
      var layoutSvc =
        MANAGE_CLIENT_CTX && typeof MANAGE_CLIENT_CTX.get === 'function'
          ? MANAGE_CLIENT_CTX.get('layout', false)
          : null
      var canOpen = Boolean(layoutSvc && typeof layoutSvc.selectPanel === 'function')

      /** 切到工作台主面板。layout 服务没暴露时按钮置灰，而不是静默跳到网页版。 */
      function openWorkspace() {
        if (!canOpen) return
        try {
          layoutSvc.selectPanel('manage-api')
        } catch (err) {
          setCurMsg('打开工作台失败：' + ((err && err.message) || '宿主未注册主面板'))
        }
      }

      function pickCurrency(next) {
        if (!next || next === cur) return
        setCurMsg('')
        writeOp('PATCH', '/api/settings', { displayCurrency: next }).then(function (result) {
          if (result && result.ok !== false) {
            if (typeof api.reload === 'function') api.reload()
            return
          }
          setCurMsg('切换失败：' + ((result && result.error) || '未知错误'))
        })
      }

      function row(k, v, mono) {
        return h(
          'div',
          { className: 'ma-settings-row' },
          h('span', { className: 'k' }, k),
          h('span', { className: 'v' + (mono ? ' mono' : '') }, v),
        )
      }

      function prefSwitch(title, desc, on, toggle) {
        return h(
          'label',
          { className: 'switch switch-row' },
          h('input', {
            type: 'checkbox',
            checked: on,
            onChange: function () {
              toggle(!on)
            },
          }),
          h('span', { className: 'switch-track' }, h('span', { className: 'switch-knob' })),
          h('span', { className: 'switch-text' }, h('b', null, title), h('span', null, desc)),
        )
      }

      return h(
        'div',
        {
          className: 'ma-root ma-section',
          'data-ma-theme': theme,
        },
        h(
          'div',
          { className: 'ma-page' },
          h(
            'div',
            { className: 'ma-body' },
            h(
              'div',
              { className: 'ma-settings' },
              h(
                'div',
                { className: 'ma-settings-head' },
                h(
                  'div',
                  null,
                  h('h3', null, 'ManageAPI'),
                  h('p', { className: 'hint' }, '站点余额、模型比价与路由决策的工作台入口。'),
                ),
                version ? h('span', { className: 'badge' }, 'v' + version) : null,
              ),
              // 状态摘要
              h(
                'div',
                { className: 'card ma-settings-card' },
                h(
                  'div',
                  { className: 'card-head' },
                  h('h4', null, '状态'),
                  api.state && api.state.ok === false
                    ? h('span', { className: 'badge warn' }, '数据未更新')
                    : null,
                ),
                h(
                  'div',
                  { className: 'ma-settings-rows' },
                  row(
                    '守护进程',
                    h(
                      'span',
                      null,
                      h('span', { className: 'dot ' + (probeOk ? 'green' : 'yellow') }),
                      ' ' + daemonText + ' · 端口 ' + port,
                    ),
                  ),
                  row(
                    '数据',
                    providers.length + ' 个站点 · ' + offers.length + ' 条供给 · ' + modelCount + ' 个模型',
                  ),
                  row(
                    '今日',
                    fmtCompact(daily.tokens || 0) + ' token · ' + fmtCompact(daily.requests || 0) + ' 次调用',
                  ),
                  row('网关', gatewayOn ? '运行中（/v1 可调用）' : '已关闭（/v1 拒绝调用）'),
                  dataDir ? row('数据目录', dataDir) : null,
                  api.error ? row('错误', api.error) : null,
                ),
              ),
              // 偏好
              h(
                'div',
                { className: 'card ma-settings-card' },
                h('div', { className: 'card-head' }, h('h4', null, '偏好')),
                prefSwitch(
                  '自动刷新',
                  '每 15 秒拉一次健康状态与数据快照；关掉后只能用顶栏「刷新」手动更新。',
                  auto,
                  setAuto,
                ),
                prefSwitch(
                  '通知提醒',
                  '顶栏铃铛与未读徽标；关掉后不再显示，站点掉线之类的提醒也就不再打扰。',
                  notifyOn,
                  setNotifyOn,
                ),
                h(
                  'div',
                  { className: 'switch-row' },
                  h(
                    'div',
                    { className: 'ma-settings-row' },
                    h('span', { className: 'k' }, '显示币种'),
                    h(
                      'div',
                      { className: 'cur-switch', role: 'group', 'aria-label': '显示币种' },
                      h(
                        'button',
                        {
                          type: 'button',
                          'aria-pressed': cur === 'CNY' ? 'true' : 'false',
                          onClick: function () {
                            pickCurrency('CNY')
                          },
                        },
                        '¥ CNY',
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          'aria-pressed': cur === 'USD' ? 'true' : 'false',
                          onClick: function () {
                            pickCurrency('USD')
                          },
                        },
                        '$ USD',
                      ),
                    ),
                  ),
                  h('p', { className: 'ma-settings-note' }, '只影响展示，比价口径不变。'),
                  curMsg ? h('p', { className: 'ma-settings-note', role: 'alert' }, curMsg) : null,
                ),
              ),
              // 入口
              h(
                'div',
                { className: 'ma-settings-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'primary',
                    disabled: !canOpen,
                    title: canOpen
                      ? '切到 ManageAPI 工作台'
                      : settingsRuntimeWeb
                        ? '宿主未暴露 layout 服务，用右边网页版'
                        : '宿主未暴露 layout 服务；内嵌运行时不带网页端，所以只能在这里用面板',
                    onClick: openWorkspace,
                  },
                  '打开工作台',
                ),
                settingsRuntimeWeb
                  ? h(
                      'a',
                      {
                        className: 'btn',
                        href: 'http://127.0.0.1:' + port + '/',
                        target: '_blank',
                        rel: 'noreferrer',
                      },
                      '网页版',
                    )
                  : h(
                      'span',
                      {
                        className: 'ma-settings-note',
                        title:
                          '内嵌运行时不带网页端（web/），http://127.0.0.1:' + port + '/ 只有 API。' +
                          '要网页端就另装一份 ManageAPI，并在插件配置里用 runtimeDir 指过去。',
                      },
                      '未随包提供网页端',
                    ),
                h('span', { className: 'ma-settings-note' }, '站点增删、比价、探针与决策都在工作台里。'),
              ),
            ),
          ),
        ),
      )
    }

    // ── 注册 ─────────────────────────────────────────────────────
    function apply(ctx) {
      var disposers = []
      disposers.push(injectTheme(currentDoc()))

      // 记住客户端 ctx：模型选择器刷新（nudgeModelCatalog）要在面板里拿 ctx.modelDirectories。
      MANAGE_CLIENT_CTX = ctx

      var slots = ctx && typeof ctx.get === 'function' ? ctx.get('slots', false) : null
      if (!slots) {
        try {
          if (ctx && ctx.logger && typeof ctx.logger.warn === 'function') ctx.logger.warn('dsh-manage-api: slots 服务不可用，客户端面板未注册')
        } catch (err) {
          /* 忽略 */
        }
        return function () {}
      }

      function register(slotName, definition, component) {
        if (typeof slots.inject === 'function') {
          var injected = slots.inject(slotName, function () {
            return slots.register(Object.assign({ name: slotName }, definition), component)
          })
          if (typeof injected === 'function') disposers.push(injected)
        } else if (typeof slots.register === 'function') {
          var dispose = slots.register(Object.assign({ name: slotName }, definition), component)
          if (typeof dispose === 'function') disposers.push(dispose)
        }
      }

      register('main', { key: 'manage-api' }, MainPanel)
      register(
        'sidebar.panellist',
        {
          id: 'manage-api',
          order: 40,
          label: function () {
            return 'ManageAPI'
          },
        },
        ManageIcon,
      )
      register(
        'settings.section',
        {
          id: 'manage-api',
          order: 60,
          label: function () {
            return 'ManageAPI'
          },
        },
        SettingsPanel,
      )
      register('conversation.chat.assistant-actions', { id: 'manage-api-cost', order: 30 }, CostChip)

      return function dispose() {
        while (disposers.length) {
          var fn = disposers.pop()
          try {
            fn()
          } catch (err) {
            /* 忽略：宿主可能已经卸载 */
          }
        }
      }
    }

    return {
      name: name,
      apply: apply,
      inject: inject,
      __internals: {
        OverviewTab: OverviewTab,
        OverviewView: typeof OverviewView === 'function' ? OverviewView : null,
        AutoDshCard: typeof AutoDshCard === 'function' ? AutoDshCard : null,
        autoDshModelRows: typeof autoDshModelRows === 'function' ? autoDshModelRows : null,
        panelIgnoreList: typeof panelIgnoreList === 'function' ? panelIgnoreList : null,
        panelIgnorePayload: typeof panelIgnorePayload === 'function' ? panelIgnorePayload : null,
        MonitorView: typeof MonitorView === 'function' ? MonitorView : null,
        // 站点卡与它的数据整形：冒烟脚本（tools/_smoke_card.mjs）要用真实快照渲染一张卡，
        // 才能核对阈值瓦片的币种符号、续期瓦片的长短、分组胶囊的倍率标签。
        monitorSiteCard: typeof monitorSiteCard === 'function' ? monitorSiteCard : null,
        monitorBuildViews: typeof monitorBuildViews === 'function' ? monitorBuildViews : null,
        FreeView: typeof FreeView === 'function' ? FreeView : null,
        PricesView: typeof PricesView === 'function' ? PricesView : null,
        IgnoredModelsModal: typeof IgnoredModelsModal === 'function' ? IgnoredModelsModal : null,
        DecisionView: typeof DecisionView === 'function' ? DecisionView : null,
        // 命中率说明默认收在「排序规则与口径说明」里，渲染时拿不到；检查脚本直接调它核对文案。
        decisionLiveHitText: typeof decisionLiveHitText === 'function' ? decisionLiveHitText : null,
        ProbesView: typeof ProbesView === 'function' ? ProbesView : null,
        GatewayView: typeof GatewayView === 'function' ? GatewayView : null,
        UsageView: typeof UsageView === 'function' ? UsageView : null,
        BenchmarkView: typeof BenchmarkView === 'function' ? BenchmarkView : null,
        TABS: TABS,
        ManageIcon: ManageIcon,
        MainPanel: MainPanel,
        SettingsPanel: SettingsPanel,
        CostChip: CostChip,
        writeOp: writeOp,
        fmtMoney: fmtMoney,
        fmtAmount: fmtAmount,
        fmtCompact: fmtCompact,
        fmtTokenCount: fmtTokenCount,
        fmtRate: fmtRate,
        THEME_CSS: THEME_CSS,
      },
    }
  },
})
