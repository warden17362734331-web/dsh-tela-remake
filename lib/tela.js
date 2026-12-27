/** TELA HTTP client, Remake model resolution, weights scan and server hints. */
import { createWriteStream } from 'node:fs'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

export class TelaError extends Error {
  constructor(code, message, opts = {}) {
    super(message)
    this.name = 'TelaError'
    this.code = code
    this.hint = typeof opts.hint === 'string' ? opts.hint : ''
    this.status = Number.isFinite(opts.status) ? opts.status : 0
    if (opts.cause !== undefined) this.cause = opts.cause
  }
}

export const REMAKE_EDIT_MODEL_RE = /viggle[-_]remake[-_]edit/i
export const REMAKE_EDIT_FILENAME_RE = /^viggle[_-]remake[_-]edit.*\.safetensors$/i
export const REMAKE_EDIT_FILENAMES = Object.freeze([
  'viggle-remake-edit-int4.safetensors',
  'viggle_remake_edit_pruned_int8_convrot.safetensors',
])
export const REMAKE_EDIT_EXPECTED = Object.freeze([
  {
    name: 'viggle-remake-edit-int4.safetensors',
    size: '11.78 GB',
    quant: 'dit=w4a8',
    url: 'https://huggingface.co/sfumato-ai/Viggle-Remake-INT4/blob/main/dit/viggle-remake-edit-int4.safetensors',
  },
  {
    name: 'viggle_remake_edit_pruned_int8_convrot.safetensors',
    size: '21.0 GB',
    quant: 'dit=int8',
    url: 'https://huggingface.co/Viggle/Viggle-Remake/blob/main/int8/viggle_remake_edit_pruned_int8_convrot.safetensors',
  },
])

function apiKeyFor(config, env = process.env) {
  const name = config.telaApiKeyEnv
  return name && typeof env[name] === 'string' ? env[name].trim() : ''
}

function isLoopbackTelaHost(hostname) {
  const host = String(hostname || '').toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

/**
 * Direct loopback HTTP(S), deliberately bypassing Node/global proxy settings.
 * A local TELA port must never be sent through an HTTP proxy or VPN.
 */
function localRequest(url, opts = {}) {
  const target = new URL(String(url))
  if ((target.protocol !== 'http:' && target.protocol !== 'https:') || !isLoopbackTelaHost(target.hostname)) {
    return Promise.reject(new TelaError('CONFIG_INVALID', `TELA must be a local loopback endpoint: ${url}`))
  }
  const { method = 'GET', headers = {}, body, signal } = opts
  const transport = target.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    let settled = false
    const req = transport.request(target, { method, headers, agent: false }, response => {
      settled = true
      resolve(response)
    })
    const onAbort = () => {
      req.destroy(Object.assign(new Error('aborted'), { name: 'AbortError' }))
    }
    if (signal) {
      if (signal.aborted) onAbort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }
    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort)
    }
    req.on('close', cleanup)
    req.on('error', error => {
      cleanup()
      if (!settled) reject(error)
    })
    if (body !== undefined) req.write(body)
    req.end()
  })
}

function readText(response) {
  return new Promise((resolve, reject) => {
    const chunks = []
    response.on('data', chunk => chunks.push(chunk))
    response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    response.on('error', reject)
  })
}

/** Join a configured TELA base URL and an absolute route path. */
export function telaEndpoint(rawBase, pathname) {
  let url
  try {
    url = new URL(String(rawBase))
  } catch {
    throw new TelaError('CONFIG_INVALID', `telaUrl is not a valid URL: ${rawBase}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TelaError('CONFIG_INVALID', `telaUrl must use http or https: ${rawBase}`)
  }
  if (!isLoopbackTelaHost(url.hostname)) {
    throw new TelaError('CONFIG_INVALID', `telaUrl must be a local loopback endpoint: ${rawBase}`)
  }
  return url.toString().replace(/\/+$/, '') + pathname
}

function extractTelaError(data, text) {
  if (data && typeof data === 'object') {
    const error = data.error
    if (typeof error === 'string' && error.trim() !== '') return error.trim()
    if (error && typeof error === 'object') {
      const message = error.message || error.code || error.type
      if (typeof message === 'string' && message.trim() !== '') return message.trim()
      return JSON.stringify(error).slice(0, 600)
    }
    if (typeof data.message === 'string' && data.message.trim() !== '') return data.message.trim()
  }
  return typeof text === 'string' ? text.trim().slice(0, 600) : ''
}

/** JSON request against the TELA server with timeout and optional external abort. */
export async function telaRequestJson(config, pathname, opts = {}) {
  const method = opts.method ?? 'GET'
  const timeoutMs = opts.timeoutMs ?? 15000
  const signal = opts.signal
  const url = telaEndpoint(config.telaUrl, pathname)
  const headers = { accept: 'application/json' }
  const key = apiKeyFor(config)
  if (key) headers.authorization = `Bearer ${key}`
  const init = { method, headers }
  if (opts.body !== undefined) {
    headers['content-type'] = 'application/json'
    init.body = JSON.stringify(opts.body)
  }
  const timeout = AbortSignal.timeout(Math.max(1000, timeoutMs))
  const combinedSignal = signal ? AbortSignal.any([timeout, signal]) : timeout
  let response
  try {
    response = await localRequest(url, { method, headers, body: init.body, signal: combinedSignal })
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    const timedOut = error?.name === 'TimeoutError' || timeout.aborted
    throw new TelaError(
      timedOut ? 'TELA_TIMEOUT' : 'TELA_UNREACHABLE',
      timedOut
        ? `TELA request ${method} ${pathname} timed out after ${timeoutMs} ms`
        : `Cannot reach TELA at ${url}: ${error?.message ?? String(error)}`,
      { hint: 'Start TELA, or point the plugin config telaUrl at the TELA instance that serves the Remake Edit checkpoint.', cause: error },
    )
  }
  const status = response.statusCode || 0
  const text = await readText(response)
  let data = null
  if (text !== '') {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (status < 200 || status >= 300) {
    const message = extractTelaError(data, text) || `HTTP ${status}`
    const auth = status === 401 || status === 403
    throw new TelaError(
      auth ? 'TELA_AUTH' : 'TELA_HTTP_ERROR',
      `TELA ${method} ${pathname} failed (HTTP ${status}): ${message}`,
      {
        status,
        hint: auth
          ? `TELA requires its API key. Set the environment variable named by telaApiKeyEnv (${config.telaApiKeyEnv}).`
          : '',
      },
    )
  }
  if (data === null) throw new TelaError('TELA_BAD_RESPONSE', `TELA ${method} ${pathname} returned a non-JSON response`)
  return data
}

/** Probe /health and /v1/models without throwing for connection failures. */
export async function probeTela(config, opts = {}) {
  const signal = opts.signal
  const result = {
    url: config.telaUrl,
    reachable: false,
    ready: false,
    error: null,
    modelsError: null,
    version: null,
    gpu: null,
    vramFreeMb: null,
    vramTotalMb: null,
    jobsQueued: 0,
    jobsInProgress: 0,
    models: [],
    remakeModels: [],
  }
  let health
  try {
    health = await telaRequestJson(config, '/health', { timeoutMs: 4000, signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    result.error = { code: error?.code || 'TELA_UNREACHABLE', message: error?.message || String(error), hint: error?.hint || '' }
    return result
  }
  result.reachable = true
  result.ready = health?.ready === true || (health?.ready === undefined && health?.ok === true)
  result.version = typeof health?.version === 'string' ? health.version : null
  result.gpu = typeof health?.gpu === 'string' ? health.gpu : null
  result.vramFreeMb = Number.isFinite(health?.vram_free_mb) ? health.vram_free_mb : null
  result.vramTotalMb = Number.isFinite(health?.vram_total_mb) ? health.vram_total_mb : null
  result.jobsQueued = Number.isFinite(health?.jobs_queued) ? health.jobs_queued : 0
  result.jobsInProgress = Number.isFinite(health?.jobs_in_progress) ? health.jobs_in_progress : 0

  try {
    const list = await telaRequestJson(config, '/v1/models', { timeoutMs: 10000, signal })
    const entries = Array.isArray(list?.data) ? list.data : Array.isArray(list) ? list : []
    result.models = entries
      .filter(entry => entry && typeof entry.id === 'string')
      .map(entry => ({
        id: entry.id,
        family: typeof entry.family === 'string' ? entry.family : null,
        format: typeof entry.format === 'string' ? entry.format : null,
        bytes: Number.isFinite(entry.bytes) ? entry.bytes : null,
        capabilities: entry.capabilities && typeof entry.capabilities === 'object' ? entry.capabilities : null,
      }))
    result.remakeModels = result.models.filter(model => REMAKE_EDIT_MODEL_RE.test(model.id))
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    result.modelsError = error?.message || String(error)
  }
  return result
}

/**
 * Resolve which checkpoint id to send with `/v1/videos`. Explicit
 * `config.model` wins; `auto` picks a server-listed Remake Edit checkpoint.
 */
export function resolveRemakeModel(config, probe) {
  const models = Array.isArray(probe?.models) ? probe.models : []
  if (probe?.modelsError && models.length === 0) {
    return {
      error: {
        code: 'TELA_MODELS_UNAVAILABLE',
        message: `Could not list TELA models at ${config.telaUrl}: ${probe.modelsError}`,
        hint: 'Check that TELA is version 0.5.26+ (GET /v1/models) and that the server finished starting.',
      },
    }
  }
  const wanted = typeof config.model === 'string' ? config.model.trim() : ''
  const stripExt = id => String(id).toLowerCase().replace(/\.safetensors$/, '')
  if (wanted !== '' && wanted.toLowerCase() !== 'auto') {
    const hit = models.find(model => model.id.toLowerCase() === wanted.toLowerCase() || stripExt(model.id) === stripExt(wanted))
    if (hit) return { model: hit.id }
    return {
      error: {
        code: 'REMAKE_MODEL_MISSING',
        message: `TELA at ${config.telaUrl} does not list the configured Remake Edit checkpoint "${wanted}". Server models: ${models.map(m => m.id).join(', ') || '(none)'}`,
        hint: 'Install that checkpoint in the TELA models root, restart/start TELA with it, or set config.model to "auto".',
      },
    }
  }
  const candidates = models.filter(model => REMAKE_EDIT_MODEL_RE.test(model.id))
  if (candidates.length === 0) {
    return {
      error: {
        code: 'REMAKE_MODEL_MISSING',
        message: `TELA at ${config.telaUrl} does not expose a Viggle Remake Edit checkpoint. Server models: ${models.map(m => m.id).join(', ') || '(none)'}`,
        hint: 'Download viggle-remake-edit-int4.safetensors or viggle_remake_edit_pruned_int8_convrot.safetensors, start a TELA server instance with it (a separate port is fine), and point this plugin telaUrl at that instance.',
      },
    }
  }
  // Prefer the low-VRAM INT4 checkpoint when a root holds both variants.
  const preferred = candidates.find(model => /int4/i.test(model.id)) || candidates[0]
  return { model: preferred.id }
}

/** Submit a video job and return TELA's job record. */
export function submitVideo(config, payload, opts = {}) {
  return telaRequestJson(config, '/v1/videos', {
    method: 'POST',
    body: payload,
    timeoutMs: config.submitTimeoutMs,
    signal: opts.signal,
  })
}

/** Poll one video job. */
export function getVideoJob(config, id, opts = {}) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) {
    return Promise.reject(new TelaError('BAD_JOB_ID', `Invalid TELA job id: ${String(id)}`))
  }
  return telaRequestJson(config, `/v1/videos/${encodeURIComponent(id)}`, { timeoutMs: 30000, signal: opts.signal })
}

/** Best-effort removal of a finished TELA job. */
export function deleteVideoJob(config, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) return Promise.resolve()
  return telaRequestJson(config, `/v1/videos/${encodeURIComponent(id)}`, { method: 'DELETE', timeoutMs: 15000 })
}

/** Stream the completed MP4 to `destPath` through a `.part` file. */
export async function downloadVideoContent(config, id, destPath, opts = {}) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) {
    throw new TelaError('BAD_JOB_ID', `Invalid TELA job id: ${String(id)}`)
  }
  const signal = opts.signal
  const url = telaEndpoint(config.telaUrl, `/v1/videos/${encodeURIComponent(id)}/content`)
  const headers = {}
  const key = apiKeyFor(config)
  if (key) headers.authorization = `Bearer ${key}`
  const timeout = AbortSignal.timeout(config.downloadTimeoutMs)
  let response
  try {
    response = await localRequest(url, { method: 'GET', headers, signal: signal ? AbortSignal.any([timeout, signal]) : timeout })
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    const timedOut = error?.name === 'TimeoutError' || timeout.aborted
    throw new TelaError(timedOut ? 'DOWNLOAD_FAILED' : 'TELA_UNREACHABLE', timedOut
      ? `Downloading the result from TELA timed out after ${config.downloadTimeoutMs} ms`
      : `Cannot download the result from TELA at ${url}: ${error?.message ?? String(error)}`)
  }
  const status = response.statusCode || 0
  if (status < 200 || status >= 300) {
    const text = await readText(response).catch(() => '')
    throw new TelaError('DOWNLOAD_FAILED', `Could not download TELA video (HTTP ${status}): ${extractTelaError(null, text) || 'empty response'}`)
  }
  await mkdir(path.dirname(destPath), { recursive: true })
  const partPath = `${destPath}.part`
  try {
    await pipeline(response, createWriteStream(partPath))
  } catch (error) {
    await rm(partPath, { force: true }).catch(() => {})
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    throw new TelaError('DOWNLOAD_FAILED', `Failed to save the TELA video: ${error?.message ?? String(error)}`)
  }
  const info = await stat(partPath).catch(() => null)
  if (!info || info.size <= 0) {
    await rm(partPath, { force: true }).catch(() => {})
    throw new TelaError('DOWNLOAD_FAILED', 'The downloaded TELA video is empty')
  }
  await rename(partPath, destPath)
  return info.size
}

function readDirSafe(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

function fileBytes(file) {
  try {
    return statSync(file).size
  } catch {
    return 0
  }
}

/** Scan configured TELA model roots for Remake Edit and shared H3 components. */
export function scanModelWeights(config) {
  const roots = Array.isArray(config.modelsDirs) ? [...config.modelsDirs] : []
  const remakeFiles = []
  const seen = new Set()
  const shared = { textEncoders: [], videoVaes: [], audioVaes: [] }

  for (const root of roots) {
    const diffusionDirs = [path.join(root, 'diffusion_models'), path.join(root, 'dit'), root]
    for (const dir of diffusionDirs) {
      for (const entry of readDirSafe(dir)) {
        if (!entry.isFile() || !REMAKE_EDIT_FILENAME_RE.test(entry.name)) continue
        const full = path.join(dir, entry.name)
        if (seen.has(full)) continue
        seen.add(full)
        remakeFiles.push({ name: entry.name, path: full, bytes: fileBytes(full), root })
      }
    }
    for (const entry of readDirSafe(path.join(root, 'text_encoders'))) {
      if (entry.isFile() && /^qwen3vl_32b_minimax_h3_.*\.safetensors$/i.test(entry.name)) {
        shared.textEncoders.push(path.join(root, 'text_encoders', entry.name))
      }
    }
    for (const entry of readDirSafe(path.join(root, 'vae'))) {
      if (!entry.isFile()) continue
      if (/^minimax_h3_video_vae_.*\.safetensors$/i.test(entry.name)) shared.videoVaes.push(path.join(root, 'vae', entry.name))
      if (/^minimax_h3_audio_vae_.*\.safetensors$/i.test(entry.name)) shared.audioVaes.push(path.join(root, 'vae', entry.name))
    }
  }

  return {
    roots: roots.map(root => ({ path: root, exists: existsSync(root) })),
    remakeFiles,
    hasRemake: remakeFiles.length > 0,
    shared,
    expected: REMAKE_EDIT_EXPECTED,
  }
}

/** Suggested manual commands shown in the UI; the plugin never runs or downloads them. */
export function buildHints(config) {
  const root = (config.modelsDirs[0] || path.join(os.homedir(), '.tela', 'models')).replace(/[\\/]+$/, '')
  const downloadDir = path.join(root, '_viggle_edit_dl')
  const diffusionDir = path.join(root, 'diffusion_models')
  const downloadWeights = [
    `New-Item -ItemType Directory -Force "${diffusionDir}" | Out-Null`,
    `huggingface-cli download sfumato-ai/Viggle-Remake-INT4 dit/viggle-remake-edit-int4.safetensors --local-dir "${downloadDir}"`,
    `Move-Item -Force "${path.join(downloadDir, 'dit', 'viggle-remake-edit-int4.safetensors')}" "${path.join(diffusionDir, 'viggle-remake-edit-int4.safetensors')}"`,
    `# INT8 alternative: huggingface-cli download Viggle/Viggle-Remake int8/viggle_remake_edit_pruned_int8_convrot.safetensors --local-dir "${downloadDir}"`,
  ].join('\n')

  let suggestedPort = 8766
  try {
    const current = new URL(config.telaUrl)
    const port = current.port ? Number(current.port) : 80
    suggestedPort = port === 8765 ? 8766 : port
  } catch {
    suggestedPort = 8766
  }
  const exe = /[\s&]/.test(config.telaBin) ? `& "${config.telaBin}"` : config.telaBin
  const startTela = [
    `$env:TELA_MODELS="${root}"`,
    `$env:TELA_CACHE="${config.telaCache}"`,
    `${exe} serve --checkpoint viggle-remake-edit-int4.safetensors --quant dit=w4a8 --vram-budget ${config.vramBudget} --ram-budget ${config.ramBudget} --spill-dir "${config.spillDir}" --listen 127.0.0.1:${suggestedPort} --allow-local-paths`,
  ].join('\n')

  return { downloadWeights, startTela, suggestedTelaUrl: `http://127.0.0.1:${suggestedPort}` }
}
