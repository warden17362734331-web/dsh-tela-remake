const fs = require('node:fs')
let captured = null
global.window = { __ModuleLoader__: { load(mod) { captured = mod } } }
const ReactStub = { createElement: () => null, useState: v => [v, () => {}], useRef: v => ({ current: v }), useCallback: fn => fn, useEffect: () => {} }
const body = { children: [], appendChild(el) { this.children.push(el) }, removeChild() {} }
global.document = { createElement: (tag) => ({ tag, textContent: '', style: {}, remove() { this.removed = true } }), head: { appendChild(el) { this.child = el } } }
require('../client.js')
const mod = captured.factory((name) => { if (name === 'react') return ReactStub; throw new Error('unexpected ' + name) })
const regs = []
const effects = []
const fakeCtx = {
  effect(fn, label) { effects.push(label); fn() },
  locale: { register(ns, dicts) { return () => {} }, bind() { return (key, params) => key + (params ? ' ' + JSON.stringify(params) : '') } },
  slots: {
    inject(name, cb) { return cb() },
    register(options, comp) { regs.push({ name: options.name, key: options.key, id: options.id, label: typeof options.label === 'function' ? options.label() : options.label, locale: options.locale }); return () => {} },
  },
}
mod.apply(fakeCtx)
console.log(JSON.stringify({ effects, regs }, null, 2))
