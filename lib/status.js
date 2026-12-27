/** Dependency status snapshot consumed by the Web UI. */
import { compilerState, listCompilerModels } from './compiler.js'
import { probeTela, resolveRemakeModel, scanModelWeights, buildHints, REMAKE_EDIT_FILENAMES } from './tela.js'

export async function buildStatus(config, ctx, opts = {}) {
  const signal = opts.signal
  const env = opts.env ?? process.env
  const [probe, weights, compilerCatalog] = await Promise.all([
    probeTela(config, { signal }),
    Promise.resolve(scanModelWeights(config)),
    listCompilerModels(ctx),
  ])
  const compiler = {
    ...compilerState(config, ctx, env),
    catalog: Array.isArray(compilerCatalog.models) ? compilerCatalog.models : [],
    ...(compilerCatalog.error ? { catalogError: compilerCatalog.error } : {}),
  }
  const blocking = []
  let resolvedModel = null

  if (!probe.reachable) {
    blocking.push({
      code: 'TELA_UNREACHABLE',
      message: probe.error?.message || `Cannot reach TELA at ${config.telaUrl}.`,
      hint: probe.error?.hint || 'Start TELA, or set the plugin config telaUrl to the TELA instance that serves the Remake Edit checkpoint.',
    })
  } else if (!probe.ready) {
    blocking.push({
      code: 'TELA_NOT_READY',
      message: `TELA at ${config.telaUrl} is reachable but not ready yet.`,
      hint: 'Wait for TELA to finish loading weights, then refresh status.',
    })
  } else {
    const resolved = resolveRemakeModel(config, probe)
    if (resolved.error) blocking.push({ code: resolved.error.code, message: resolved.error.message, hint: resolved.error.hint || '' })
    else resolvedModel = resolved.model
  }

  const serverHasRemake = Array.isArray(probe.remakeModels) && probe.remakeModels.length > 0
  if (!weights.hasRemake && !serverHasRemake) {
    blocking.push({
      code: 'REMAKE_WEIGHTS_MISSING',
      message: `No Viggle Remake Edit checkpoint was found under ${config.modelsDirs.join(', ')}. Expected one of: ${REMAKE_EDIT_FILENAMES.join(', ')}.`,
      hint: 'Download one of the checkpoints listed in the dependency panel, then start (or restart) TELA with it. The plugin never downloads multi-GB weights automatically.',
    })
  }

  return {
    ok: true,
    readyForRemake: blocking.length === 0,
    resolvedModel,
    blocking,
    tela: probe,
    weights,
    compiler,
    hints: buildHints(config),
    config: publicConfig(config),
  }
}

/** Safe public configuration: env var names only, never secret values. */
export function publicConfig(config) {
  return {
    telaUrl: config.telaUrl,
    model: config.model,
    outputDir: config.outputDir,
    modelsDirs: config.modelsDirs,
    keyframeUntil: config.keyframeUntil,
    pollIntervalMs: config.pollIntervalMs,
    jobTimeoutMs: config.jobTimeoutMs,
    options: { ...config.options },
    promptCompiler: {
      mode: config.promptCompiler.mode,
      baseUrl: config.promptCompiler.baseUrl,
      model: config.promptCompiler.model,
      provider: config.promptCompiler.provider,
      apiKeyEnv: config.promptCompiler.apiKeyEnv,
    },
  }
}
