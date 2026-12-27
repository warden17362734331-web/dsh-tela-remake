/** Host half of dsh-tela-remake: owner-only JSON routes plus a TELA job store. */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeConfig } from './lib/config.js'
import { JobStore } from './lib/jobs.js'
import { createHandler, ROUTE_PATH } from './lib/http.js'

export const name = 'dsh-tela-remake'
export const inject = ['webServer', 'connection']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {unknown} rawConfig
 */
export function apply(ctx, rawConfig) {
  const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)))
  const config = normalizeConfig(rawConfig, { pluginDir })
  const store = new JobStore({ config })
  ctx.effect(() => () => { store.dispose() }, 'dsh-tela-remake: job store')
  const handler = createHandler({ ctx, config, store })
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PATH, auth: 'required', handler }),
    'dsh-tela-remake: routes',
  )
}
