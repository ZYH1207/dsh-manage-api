import http from "node:http"
const j = (p) => new Promise((res, rej) => {
  http.get({ host: "127.0.0.1", port: 52022, path: p }, (r) => {
    let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => { try { res(JSON.parse(b)) } catch (e) { rej(new Error("bad json " + r.statusCode)) } })
  }).on("error", rej)
})
const shell = await j("/api/manage-api/state?full=1")
const st = shell.state || shell
const d = (st.decisions || [])[0]
console.log("decisionModes:", JSON.stringify(st.decisionModes || null))
console.log("decisionMode:", st.decisionMode, "settings.decisionMode:", st.settings && st.settings.decisionMode)
const c = (d && d.candidates && d.candidates[0]) || null
console.log("candidate keys:", c ? Object.keys(c).sort().join(",") : "none")
if (c) console.log("orderReason:", c.orderReason, "| orderReasonText:", c.orderReasonText, "| quality:", c.quality, "| price:", c.price, "| priceUsd:", c.priceUsd, "| effective:", c.effective, "| effectiveUsd:", c.effectiveUsd, "| group:", c.group, "| upstream:", c.upstreamName)
