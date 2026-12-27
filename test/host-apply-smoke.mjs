const mod = await import(new URL('../index.js', import.meta.url).href)
const routes = []
const disposers = []
const effects = []
const fakeCtx = {
  effect(fn, label) { effects.push(label); const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
  webServer: { register(route) { routes.push(route); return () => {} } },
  connection: {},
  get() { return undefined },
}
mod.apply(fakeCtx, {})
console.log(JSON.stringify({ name: mod.name, inject: mod.inject, effects, routes: routes.map(r => ({ kind: r.kind, path: r.path, auth: r.auth, handler: typeof r.handler })) }, null, 2))
disposers.forEach(fn => fn())
