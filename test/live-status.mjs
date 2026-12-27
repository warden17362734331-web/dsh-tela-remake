import { normalizeConfig } from '../lib/config.js'
import { buildStatus } from '../lib/status.js'
const config = normalizeConfig({}, { pluginDir: process.cwd(), env: process.env })
const status = await buildStatus(config, null, { env: process.env })
console.log(JSON.stringify({
  readyForRemake: status.readyForRemake,
  blocking: status.blocking.map(b => b.code),
  tela: { reachable: status.tela.reachable, ready: status.tela.ready, version: status.tela.version, models: status.tela.models.map(m => m.id) },
  weights: { hasRemake: status.weights.hasRemake, roots: status.weights.roots },
  compiler: status.compiler,
  outputDir: status.config.outputDir,
}, null, 2))

