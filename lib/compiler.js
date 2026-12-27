/** Prompt compiler: OpenAI-compatible endpoint or the DSH LLM service, with manual fallback. */
export class CompilerError extends Error {
  constructor(code, message, opts = {}) {
    super(message)
    this.name = 'CompilerError'
    this.code = code
    this.status = Number.isFinite(opts.status) ? opts.status : 502
    this.hint = typeof opts.hint === 'string' ? opts.hint : ''
  }
}

/**
 * Prompt rules distilled from TELA's Viggle Remake Edit guidance: Qwen3-VL
 * runs text-only in Remake, so the prompt describes only the finished scene.
 */
export const COMPILER_SYSTEM_PROMPT = [
  'You compile a short user request into one production prompt for Viggle Remake Edit, a 6-step pinned-keyframe video editing model.',
  '',
  'Output rules:',
  '- Return only the final prompt. No preamble, headings, markdown, code fences, or quotation marks around the whole prompt.',
  '- Write in English, in 2 to 4 concise sentences, at most 90 words.',
  '- Describe only the finished visible result: the final appearance of the changed subjects and objects, including identity, clothing, colors, materials, placement, and natural motion through the shot.',
  '- Never mention anything that is removed, replaced, or hidden, and never mention the editing process itself. Avoid words such as remove, replace, erase, mask, keyframe, frame number, reference image, source video, or prompt.',
  '- Describe what is visible in the final shot, not what changed relative to the source.',
  '- Never mention resolution, aspect ratio, frame rate, frame count, or duration.',
  "- Preserve the source footage's framing, camera movement, performance timing, background geometry, lighting, and audio unless the user asks to change them; when they change, describe the new final state directly.",
  '- Keep the result photorealistic and temporally stable, with consistent identity, natural motion, and steady background details.',
  '- If the request is already a complete scene description, polish it without adding new subjects or actions.',
].join('\n')

function isLoopbackUrl(raw) {
  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
  } catch {
    return false
  }
}

function getLlmService(ctx) {
  if (!ctx || typeof ctx !== 'object') return undefined
  return (typeof ctx.get === 'function' ? ctx.get('llm') : undefined) ?? ctx.llm
}

/**
 * Discover the model routes already configured in DSH so the Web panel can
 * choose a compiler model instead of being pinned to the plugin's default.
 * @param {unknown} ctx Host context.
 */
export async function listCompilerModels(ctx) {
  const llm = getLlmService(ctx)
  if (!llm || typeof llm.listProviders !== 'function') {
    return { models: [], error: 'The DSH LLM service is not available.' }
  }

  const models = []
  const seen = new Set()
  const providers = await llm.listProviders()
  for (const item of Array.isArray(providers) ? providers : []) {
    const provider = typeof item === 'string' ? item : (item?.id || item?.provider || item?.name)
    if (typeof provider !== 'string' || provider.trim() === '') continue
    if (typeof llm.listModels !== 'function') continue
    try {
      const entries = await llm.listModels(provider)
      for (const entry of Array.isArray(entries) ? entries : []) {
        const id = entry?.id
        if (typeof id !== 'string' || id.trim() === '') continue
        const key = `${provider}/${id}`
        if (seen.has(key)) continue
        seen.add(key)
        const name = typeof entry?.name === 'string' && entry.name.trim() !== '' ? entry.name.trim() : id
        models.push({ provider, id, name, label: `${provider} / ${id}` })
      }
    } catch {
      // One provider's catalog failure must not hide the other routes.
    }
  }

  return {
    models,
    error: models.length === 0 ? 'No models are exposed by the configured DSH LLM providers.' : null,
  }
}

function compilerSelection(base, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const pick = (value, fallback) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback)
  const modeRaw = typeof raw.mode === 'string' ? raw.mode.trim().toLowerCase() : ''
  const mode = ['auto', 'openai', 'dsh', 'off'].includes(modeRaw) ? modeRaw : base.mode
  return {
    ...base,
    mode,
    provider: pick(raw.provider, base.provider),
    model: pick(raw.model, base.model),
    baseUrl: pick(raw.baseUrl, base.baseUrl),
    apiKeyEnv: pick(raw.apiKeyEnv, base.apiKeyEnv),
  }
}

function resolveOpenAiEndpoint(baseUrl) {
  let url
  try {
    url = new URL(baseUrl)
  } catch {
    throw new CompilerError('COMPILER_NOT_CONFIGURED', `promptCompiler.baseUrl is not a valid URL: ${baseUrl}`, {
      status: 400,
      hint: 'Set promptCompiler.baseUrl to an OpenAI-compatible endpoint, for example https://api.openai.com/v1.',
    })
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new CompilerError('COMPILER_NOT_CONFIGURED', `promptCompiler.baseUrl must use http or https: ${baseUrl}`, { status: 400 })
  }
  const text = url.toString().replace(/\/+$/, '')
  return /\/chat\/completions$/i.test(text) ? text : `${text}/chat/completions`
}

/**
 * Describe whether prompt compilation is available, without exposing API keys.
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 * @param {unknown} ctx Host context (optional `llm` service).
 * @param {NodeJS.ProcessEnv} [env]
 */
export function compilerState(config, ctx, env = process.env) {
  const pc = config.promptCompiler
  const llm = getLlmService(ctx)
  if (pc.mode === 'off') {
    return { available: false, mode: 'off', reason: 'disabled', message: 'Prompt compiler is disabled (promptCompiler.mode=off). Edit the prompt manually.' }
  }
  const wantDsh = pc.mode === 'dsh' || (pc.mode === 'auto' && pc.provider !== '' && pc.model !== '')
  const wantOpenAi = pc.mode === 'openai' || (pc.mode === 'auto' && !wantDsh && pc.baseUrl !== '' && pc.model !== '')
  if (wantDsh) {
    if (pc.provider === '' || pc.model === '') {
      return { available: false, mode: 'dsh', reason: 'not_configured', message: 'Set promptCompiler.provider and promptCompiler.model to compile with a DSH model.' }
    }
    if (!llm || typeof llm.stream !== 'function') {
      return { available: false, mode: 'dsh', reason: 'llm_unavailable', message: 'The DSH LLM service is not available in this profile.' }
    }
    return { available: true, mode: 'dsh', provider: pc.provider, model: pc.model }
  }
  if (wantOpenAi) {
    if (pc.baseUrl === '' || pc.model === '') {
      return { available: false, mode: 'openai', reason: 'not_configured', message: 'Set promptCompiler.baseUrl and promptCompiler.model to compile with an OpenAI-compatible endpoint.' }
    }
    let endpoint
    try {
      endpoint = resolveOpenAiEndpoint(pc.baseUrl)
    } catch (error) {
      return { available: false, mode: 'openai', reason: 'invalid_base_url', message: error.message }
    }
    const key = pc.apiKeyEnv ? env[pc.apiKeyEnv] : ''
    if ((typeof key !== 'string' || key.trim() === '') && !isLoopbackUrl(pc.baseUrl)) {
      return {
        available: false,
        mode: 'openai',
        reason: 'missing_api_key',
        message: `Environment variable ${pc.apiKeyEnv} is not set.`,
        hint: `Set ${pc.apiKeyEnv}, or point baseUrl at a loopback OpenAI-compatible server that needs no key.`,
      }
    }
    return { available: true, mode: 'openai', model: pc.model, baseUrl: pc.baseUrl, endpoint }
  }
  return {
    available: false,
    mode: pc.mode,
    reason: 'not_configured',
    message: 'Prompt compiler is not configured. Configure promptCompiler in the plugin config, or type the prompt manually.',
  }
}

export function buildCompilerMessages(request, meta = {}) {
  const details = []
  if (Number.isFinite(meta.frames) && meta.frames > 0) {
    details.push(`- Target duration: ${meta.frames} frames at 24 fps (${(meta.frames / 24).toFixed(1)} seconds).`)
  } else if (Number.isFinite(meta.seconds) && meta.seconds > 0) {
    details.push(`- Target duration: about ${Number(meta.seconds).toFixed(1)} seconds at 24 fps.`)
  }
  if (Number.isFinite(meta.pins) && meta.pins > 0) {
    details.push(`- ${meta.pins} edited reference frame${meta.pins === 1 ? '' : 's'} are pinned to moments in the source clip.`)
  }
  const context = details.length > 0 ? `\nEditing context:\n${details.join('\n')}\n` : ''
  const user = `User request:\n${request}\n${context}\nReturn only the final prompt.`
  return { system: COMPILER_SYSTEM_PROMPT, user }
}

/** Trim code fences, a leading "Prompt:" label and outer quotes from model output. */
export function cleanCompiledPrompt(text) {
  let value = String(text ?? '').trim()
  value = value.replace(/^```(?:text|markdown|prompt)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim()
  value = value.replace(/^(?:final\s+prompt|compiled\s+prompt|prompt)\s*:\s*/i, '').trim()
  if (value.length >= 2) {
    const first = value[0]
    const last = value[value.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) value = value.slice(1, -1).trim()
  }
  return value.replace(/\s+/g, ' ').trim().slice(0, 4000)
}

function textFromOpenAiContent(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map(part => {
      if (typeof part === 'string') return part
      if (part && typeof part.text === 'string') return part.text
      return ''
    }).join('')
  }
  return ''
}

async function compileWithOpenAi(pc, system, user, opts = {}) {
  const signal = opts.signal
  const env = opts.env ?? process.env
  const endpoint = resolveOpenAiEndpoint(pc.baseUrl)
  const timeout = AbortSignal.timeout(pc.timeoutMs)
  const headers = { 'content-type': 'application/json', accept: 'application/json' }
  const apiKey = pc.apiKeyEnv ? (env[pc.apiKeyEnv] ?? '') : ''
  if (typeof apiKey === 'string' && apiKey.trim() !== '') headers.authorization = `Bearer ${apiKey.trim()}`
  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: pc.model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: pc.temperature,
        max_tokens: pc.maxTokens,
        stream: false,
      }),
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    const timedOut = error?.name === 'TimeoutError' || timeout.aborted
    throw new CompilerError(
      'COMPILER_FAILED',
      timedOut
        ? `Prompt compiler request timed out after ${pc.timeoutMs} ms`
        : `Prompt compiler request failed: ${error?.message ?? String(error)}`,
      { hint: `Check that ${pc.baseUrl} is reachable.` },
    )
  }
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!response.ok) {
    const err = data && typeof data === 'object' ? data.error : null
    const message = (err && typeof err === 'object' ? err.message : err) || (data && data.message) || text.slice(0, 400) || `HTTP ${response.status}`
    const auth = response.status === 401 || response.status === 403
    throw new CompilerError(auth ? 'COMPILER_AUTH' : 'COMPILER_FAILED', `Prompt compiler returned HTTP ${response.status}: ${message}`, {
      hint: auth ? `Check the API key in ${pc.apiKeyEnv}.` : '',
    })
  }
  const content = data?.choices?.[0]?.message?.content
  const out = textFromOpenAiContent(content)
  if (out.trim() === '') throw new CompilerError('COMPILER_FAILED', 'Prompt compiler returned no text.')
  return out
}

async function compileWithDsh(ctx, pc, system, user, opts = {}) {
  const signal = opts.signal
  const llm = getLlmService(ctx)
  if (!llm || typeof llm.stream !== 'function') {
    throw new CompilerError('COMPILER_NOT_CONFIGURED', 'The DSH LLM service is not available.', { status: 503 })
  }
  let text = ''
  let finish = null
  try {
    const options = {
      provider: pc.provider,
      model: pc.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
      temperature: pc.temperature,
      maxTokens: pc.maxTokens,
    }
    if (signal) options.signal = signal
    for await (const chunk of llm.stream(options)) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'finish') finish = chunk.reason || null
    }
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    throw new CompilerError('COMPILER_FAILED', `DSH model call failed: ${error?.message ?? String(error)}`, {
      hint: 'Check promptCompiler.provider and promptCompiler.model against the DSH model providers.',
    })
  }
  if (finish && (finish.kind === 'error' || finish.kind === 'aborted')) {
    const failure = finish.failure || {}
    throw new CompilerError('COMPILER_FAILED', `DSH model call failed: ${failure.message || failure.code || finish.kind}`, {
      hint: 'Check the provider/model credentials in DSH, or type the prompt manually.',
    })
  }
  if (text.trim() === '') throw new CompilerError('COMPILER_FAILED', 'The DSH model returned no text.')
  return text
}

/**
 * Compile a short request into one Remake Edit prompt.
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 * @param {unknown} ctx Host context.
 * @param {{ request?: unknown, meta?: unknown }} input
 * @param {{ signal?: AbortSignal, env?: NodeJS.ProcessEnv }} [opts]
 */
export async function compilePrompt(config, ctx, input, opts = {}) {
  const env = opts.env ?? process.env
  const pc = compilerSelection(config.promptCompiler, input?.compiler)
  const effectiveConfig = pc === config.promptCompiler ? config : { ...config, promptCompiler: pc }
  const state = compilerState(effectiveConfig, ctx, env)
  if (!state.available) {
    throw new CompilerError('COMPILER_NOT_CONFIGURED', state.message, {
      status: 503,
      hint: state.hint || 'Edit the prompt manually, or configure promptCompiler in the plugin config.',
    })
  }
  const request = typeof input?.request === 'string' ? input.request.trim() : ''
  if (request === '') throw new CompilerError('BAD_REQUEST', 'request is required', { status: 400 })
  if (request.length > 3000) throw new CompilerError('BAD_REQUEST', 'request is too long (max 3000 characters)', { status: 400 })
  const meta = input?.meta && typeof input.meta === 'object' && !Array.isArray(input.meta) ? input.meta : {}
  const normalizedMeta = {
    frames: Number.isFinite(Number(meta.frames)) ? Number(meta.frames) : null,
    seconds: Number.isFinite(Number(meta.seconds)) ? Number(meta.seconds) : null,
    pins: Number.isFinite(Number(meta.pins)) ? Number(meta.pins) : null,
  }
  const { system, user } = buildCompilerMessages(request, normalizedMeta)
  let raw
  if (state.mode === 'dsh') raw = await compileWithDsh(ctx, pc, system, user, opts)
  else raw = await compileWithOpenAi(pc, system, user, { ...opts, env })
  const prompt = cleanCompiledPrompt(raw)
  if (prompt === '') throw new CompilerError('COMPILER_FAILED', 'Prompt compiler returned an empty prompt.')
  return {
    prompt,
    compiler: {
      mode: state.mode,
      model: pc.model,
      ...(state.provider ? { provider: state.provider } : {}),
      ...(state.baseUrl ? { baseUrl: state.baseUrl } : {}),
    },
  }
}
