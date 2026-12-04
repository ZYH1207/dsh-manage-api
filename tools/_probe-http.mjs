import http from "node:http"
const paths = ["/api/manage-api/health"]
const get = (p) => new Promise((res) => {
  http.get({ host: "127.0.0.1", port: 52022, path: p }, (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => res({ code: r.statusCode, len: b.length, head: b.slice(0, 200) })) }).on("error", (e) => res({ err: String(e) }))
})
for (const p of paths) console.log(p, JSON.stringify(await get(p)).slice(0, 400))
