const fs = require('node:fs')
const src = fs.readFileSync('client.js', 'utf8')
function obj(name, next) {
  const start = src.indexOf('const ' + name + ' = {')
  const from = src.indexOf('{', start)
  const to = src.indexOf(next, from)
  const text = src.slice(from, to).trim()
  return new Function('return (' + text + ')')()
}
const zh = obj('zh', 'const en = {')
const en = obj('en', 'const CSS = [')
const zk = Object.keys(zh).sort()
const ek = Object.keys(en).sort()
console.log('zh keys', zk.length, 'en keys', ek.length)
console.log('missing in en', zk.filter(k => !ek.includes(k)))
console.log('missing in zh', ek.filter(k => !zk.includes(k)))
console.log('sample zh panel:', zh.panel, '| en panel:', en.panel)

// Load the client factory with a stubbed React to confirm the module shape.
let captured = null
global.window = { __ModuleLoader__: { load(mod) { captured = mod } } }
const ReactStub = {
  createElement() { return null },
  useState(v) { return [typeof v === 'function' ? v() : v, () => {}] },
  useRef(v) { return { current: v } },
  useCallback(fn) { return fn },
  useEffect() {},
}
let moduleResult = null
global.document = { createElement: () => ({ set textContent(v) {}, remove() {}, id: '', style: {} }), head: { appendChild() {} } }
require('../client.js')
moduleResult = captured.factory((name) => name === 'react' ? ReactStub : (() => { throw new Error('unexpected require ' + name) }))
console.log('client id:', captured.id, 'inject:', moduleResult.inject)

