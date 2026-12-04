import { readFileSync, writeFileSync } from 'node:fs'

const path = 'lib/client.js'
let s = readFileSync(path, 'utf8')

const oldHead = `              h('thead', null, h('tr', null,
                h('th', null, '模型'), h('th', { className: 'num' }, '输入价'),
                h('th', { className: 'num' }, '输出价'), h('th', null, '状态'))),
              h('tbody', null, g.models.map(function (m) {
                return h('tr', { key: m.model },
                  h('td', null, h('span', { className: 'mono' }, m.model)),
                  h('td', { className: 'num' }, m.inPrice == null ? '—' : dispMoney(m.inPrice, settings)),
                  h('td', { className: 'num' }, m.outPrice == null ? '—' : dispMoney(m.outPrice, settings)),
                  h('td', null, h('span', { className: m.hasOffer ? 'badge ok' : 'badge' }, m.hasOffer ? '已接入' : '未接入')))
              }))))`

const newHead = `              h('thead', null, h('tr', null,
                h('th', null, '模型'), h('th', { className: 'num' }, '输入价'),
                h('th', { className: 'num' }, '输出价'), h('th', { className: 'num' }, '谷价'))),
              h('tbody', null, g.models.map(function (m) {
                var tag = m.ignored
                  ? h('span', { className: 'badge' }, '已忽略')
                  : m.manual ? h('span', { className: 'badge' }, '手填') : null
                var offText = (m.offIn == null && m.offOut == null)
                  ? h('span', { className: 'hint' }, '自动')
                  : (m.offIn == null ? '—' : dispMoney(m.offIn, settings)) + ' / ' + (m.offOut == null ? '—' : dispMoney(m.offOut, settings))
                return h('tr', { key: m.model, className: m.ignored ? 'is-off' : '' },
                  h('td', null, h('span', { className: 'mono' }, m.model), tag),
                  h('td', { className: 'num' }, m.inPrice == null ? '—' : dispMoney(m.inPrice, settings)),
                  h('td', { className: 'num' }, m.outPrice == null ? '—' : dispMoney(m.outPrice, settings)),
                  h('td', { className: 'num' }, offText))
              }))))`

if (!s.includes(oldHead)) throw new Error('面板表头锚点没找到')
s = s.replace(oldHead, newHead)
s = s.replace("'显示该分组全部模型'", "'读取价目表'")
s = s.replace("'只读：看看这几把 Key 所在的分组里还有哪些模型，价格按分组倍率折算。'", "'按 Key 所在分组列出全部模型；面板里只读，改价去网页版价目表。'")
s = s.replace("'下面是这几把 Key 所在分组的全部模型（按分组倍率折算后的成交价），仅作参考。'", "'价格 = 站点原价 × 分组倍率；谷价按官方比例自动算。'")
writeFileSync(path, s, 'utf8')
console.log('panel patched')