/** Configuration normalization for dsh-tela-remake (host). */
import os from 'node:os'
import path from 'node:path'

export const DEFAULT_TELA_URL = 'http://127.0.0.1:8765'
export const DEFAULT_KNOTS = '1.0,0.983607,0.96,0.923077,0.857143,0.705882,0.0'
export const DEFAULT_OPTIONS = Object.freeze({
  lora: 'none',
  sampler: 'euler',
  cfg: 1,
  knots: DEFAULT_KNOTS,
  audio: 'forced',
  spark: 'on',
  megapixels: '0.38',
})

/** @param {unknown} value */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** @param {unknown} value @param {string} fallback */
function pickString(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

/** @param {unknown} value @param {number} fallback @param {number} min @param {number} max */
function pickNumber(value, fallback, min, max) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** @param {unknown} value @param {string} fallback */
function pickOption(value, fallback) {
  const text = pickString(value, fallback)
  return /^[A-Za-z0-9_.:/,=+\-]+$/.test(text) ? text : fallback
}

/** @param {unknown} value @param {string[]} fallback */
function pickStringList(value, fallback) {
  if (!Array.isArray(value)) return fallback
  const list = []
  for (const item of value) {
    if (typeof item === 'string' && item.trim() !== '') {
      const abs = path.resolve(item.trim())
      if (!list.includes(abs)) list.push(abs)
    }
  }
  return list.length > 0 ? list : fallback
}

/** Candidate model roots, in priority order. `TELA_MODELS` wins when set. */
export function defaultModelsDirs(env = process.env) {
  const dirs = []
  const add = (value) => {
    if (typeof value === 'string' && value.trim() === '') return
    const abs = path.resolve(String(value).trim())
    if (!dirs.includes(abs)) dirs.push(abs)
  }
  if (typeof env.TELA_MODELS === 'string' && env.TELA_MODELS.trim() !== '') add(env.TELA_MODELS)
  add(path.join(os.homedir(), '.tela', 'models'))
  return dirs
}

/** TELA is a host-local service: only loopback targets are accepted. */
export function isLoopbackHost(hostname) {
  const host = String(hostname || '').toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

/**
 * Normalize the plugin row config. Never stores or echoes API key values:
 * `apiKeyEnv` is only an environment variable *name*.
 * @param {unknown} raw
 * @param {{ pluginDir?: string, env?: NodeJS.ProcessEnv }} [opts]
 */
export function normalizeConfig(raw, opts = {}) {
  const env = opts.env ?? process.env
  const pluginDir = path.resolve(opts.pluginDir ?? process.cwd())
  const r = isRecord(raw) ? raw : {}
  const optionRaw = isRecord(r.options) ? r.options : {}
  const compilerRaw = isRecord(r.promptCompiler) ? r.promptCompiler : {}

  const telaCacheDefault = path.join(os.homedir(), '.cache', 'tela')
  const telaBinDefault = 'tela'

  const telaUrlRaw = pickString(r.telaUrl, pickString(env.TELA_SERVER_URL, DEFAULT_TELA_URL)).replace(/\/+$/, '')
  let telaUrl
  try {
    const parsedTela = new URL(telaUrlRaw)
    if ((parsedTela.protocol !== 'http:' && parsedTela.protocol !== 'https:') || !isLoopbackHost(parsedTela.hostname)) {
      throw new Error('not loopback')
    }
    telaUrl = telaUrlRaw
  } catch {
    throw new Error(`telaUrl must be a local loopback endpoint (http://127.0.0.1:port, http://localhost:port, or http://[::1]:port): ${telaUrlRaw}`)
  }
  const telaCache = pickString(r.telaCache, pickString(env.TELA_CACHE, telaCacheDefault))
  const modeRaw = pickString(compilerRaw.mode, pickString(env.TELA_REMAKE_COMPILER_MODE, 'auto')).toLowerCase()
  const mode = ['auto', 'openai', 'dsh', 'off'].includes(modeRaw) ? modeRaw : 'auto'

  return {
    pluginDir,
    telaUrl,
    model: pickString(r.model, 'auto'),
    modelsDirs: pickStringList(r.modelsDirs, defaultModelsDirs(env)),
    outputDir: path.resolve(pickString(r.outputDir, path.join(pluginDir, 'outputs'))),
    telaApiKeyEnv: pickString(r.telaApiKeyEnv, 'TELA_API_KEY'),
    pollIntervalMs: Math.round(pickNumber(r.pollIntervalMs, 2000, 100, 30000)),
    submitTimeoutMs: Math.round(pickNumber(r.submitTimeoutMs, 60000, 5000, 300000)),
    jobTimeoutMs: Math.round(pickNumber(r.jobTimeoutMs, 3600000, 30000, 21600000)),
    downloadTimeoutMs: Math.round(pickNumber(r.downloadTimeoutMs, 600000, 10000, 1800000)),
    keyframeUntil: pickNumber(r.keyframeUntil, 0.9, 0, 1),
    // Hint-only fields for starting a dedicated TELA instance; the plugin never spawns it.
    telaBin: pickString(r.telaBin, pickString(env.TELA_BIN, telaBinDefault)),
    telaCache,
    spillDir: pickString(r.spillDir, pickString(env.TELA_SPILL_DIR, path.join(telaCache, 'spill'))),
    vramBudget: pickString(r.vramBudget, pickString(env.TELA_REMAKE_VRAM_BUDGET, '10gb')),
    ramBudget: pickString(r.ramBudget, pickString(env.TELA_REMAKE_RAM_BUDGET, '24gb')),
    options: {
      lora: pickOption(optionRaw.lora, DEFAULT_OPTIONS.lora),
      sampler: pickOption(optionRaw.sampler, DEFAULT_OPTIONS.sampler),
      cfg: pickNumber(optionRaw.cfg, DEFAULT_OPTIONS.cfg, 0, 20),
      knots: pickOption(optionRaw.knots, DEFAULT_OPTIONS.knots),
      audio: pickOption(optionRaw.audio, DEFAULT_OPTIONS.audio),
      spark: pickOption(optionRaw.spark, DEFAULT_OPTIONS.spark),
      megapixels: pickOption(optionRaw.megapixels, DEFAULT_OPTIONS.megapixels),
    },
    promptCompiler: {
      mode,
      baseUrl: pickString(compilerRaw.baseUrl, pickString(env.TELA_REMAKE_COMPILER_BASE_URL, '')),
      model: pickString(compilerRaw.model, pickString(env.TELA_REMAKE_COMPILER_MODEL, '')),
      provider: pickString(compilerRaw.provider, pickString(env.TELA_REMAKE_COMPILER_PROVIDER, '')),
      apiKeyEnv: pickString(compilerRaw.apiKeyEnv, pickString(env.TELA_REMAKE_COMPILER_API_KEY_ENV, 'OPENAI_API_KEY')),
      timeoutMs: Math.round(pickNumber(compilerRaw.timeoutMs, 60000, 5000, 300000)),
      maxTokens: Math.round(pickNumber(compilerRaw.maxTokens, 800, 64, 4000)),
      temperature: pickNumber(compilerRaw.temperature, 0.4, 0, 2),
    },
  }
}
