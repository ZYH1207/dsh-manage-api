// 一次性：找出插件 client bundle 的取用地址，并看服务器返回的是新包还是旧包
const base = 'http://127.0.0.1:52022'
const candidates = [
  '/api/manage-api/client.js',
  '/api/plugins/dsh-manage-api/client.js',
  '/plugins/dsh-manage-api/client.js',
  '/api/dsh/plugins/dsh-manage-api/client.js',
  '/api/client-plugins/dsh-manage-api.js',
  '/client-plugins/dsh-manage-api.js',
  '/api/manage-api/panel.js'
]
for (const p of candidates) {
  try {
    const r = await fetch(base + p)
    const t = await r.text()
    console.log(p, r.status, t.length, t.includes('ma-root') ? 'HIT' : t.slice(0, 60))
  } catch (e) {
    console.log(p, 'err', e.message)
  }
}