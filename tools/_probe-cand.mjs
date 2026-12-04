const port = process.argv[2] || '58980'
const res = await fetch('http://127.0.0.1:' + port + '/api/manage-api/decisions')
const body = await res.json()
const list = (body.decisions || (body.body && body.body.decisions) || [])
const dec = list[0]
if (!dec) { console.log('no decisions'); process.exit(0) }
console.log('model:', dec.modelKey, 'manual:', dec.manual, 'chosen:', dec.chosenProviderName)
const cands = dec.candidates || []
console.log('candidates:', cands.length)
for (const c of cands.slice(0, 6)) {
  console.log(c.providerName, '| priceUsd=', c.priceUsd, 'eff=', c.effectiveUsd, 'q=', c.quality, 'routable=', c.routable, 'samples=', c.samples)
}
console.log('order keys mode value:', cands.map((c) => c.effectiveUsd))
console.log('order keys mode quality:', cands.map((c) => c.quality))