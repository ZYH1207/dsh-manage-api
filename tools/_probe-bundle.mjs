import http from "node:http"
const cands = [
  "/plugin/dsh-manage-api/client.js",
  "/api/plugins/dsh-manage-api/client.js",
  "/plugins/dsh-manage-api/client.js",
  "/api/plugin/dsh-manage-api/client.js",
  "/client-plugins/dsh-manage-api/client.js",
  "/api/client-plugins/dsh-manage-api/client.js",
  "/__dsh/plugins/dsh-manage-api/client.js",
]
const get = (p) => new Promise((res) => {
  const req = http.get({ host: "127.0.0.1", port: 52022, path: p }, (r) => {
    let b = ""; r.on("data", (c) => { if (b.length < 3000000) b += c }); r.on("end", () => res({ code: r.statusCode, len: b.length, marker: b.includes("按对话长度看") ? "NEW" : b.includes("DecisionView") || b.includes("manage-api") ? "OLD?" : "-" }))
  })
  req.on("error", (e) => res({ err: String(e) }))
  req.setTimeout(8000, () => { req.destroy(); res({ err: "timeout" }) })
})
for (const p of cands) console.log(p, JSON.stringify(await get(p)))
