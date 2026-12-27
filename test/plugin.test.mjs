import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'

import { normalizeConfig } from '../lib/config.js'
import { buildTelaPayload, validateJobRequest, ValidationError } from '../lib/validate.js'
import { probeTela, resolveRemakeModel, scanModelWeights } from '../lib/tela.js'
import { buildStatus } from '../lib/status.js'
import { JobStore } from '../lib/jobs.js'
import { compilerState, compilePrompt, cleanCompiledPrompt, CompilerError, listCompilerModels } from '../lib/compiler.js'
import { createHandler, ROUTE_PATH } from '../lib/http.js'

const INT4 = 'viggle-remake-edit-int4.safetensors'

async function makeWorkspace() {
  const dir = await mkdtemp(path.join(tmpdir(), 'dtr-test-'))
  const media = path.join(dir, 'media')
  const models = path.join(dir, 'models')
  const out = path.join(dir, 'out')
  await mkdir(media, { recursive: true })
  await mkdir(path.join(models, 'diffusion_models'), { recursive: true })
  await mkdir(out, { recursive: true })
  const source = path.join(media, 'source.mp4')
  const frame12 = path.join(media, 'frame_12.png')
  const frame190 = path.join(media, 'frame_190.png')
  await writeFile(source, Buffer.from('fake-source-video'))
  await writeFile(frame12, Buffer.from('fake-frame-12'))
  await writeFile(frame190, Buffer.from('fake-frame-190'))
  return { dir, media, models, out, source, frame12, frame190 }
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  })
}

async function startFakeTela(options = {}) {
  const state = {
    submissions: [],
    deleted: [],
    pollCount: 0,
    models: options.models ?? [INT4],
    polls: options.polls ?? [
      { status: 'in_progress', progress: 40, elapsed_s: 0.5 },
      { status: 'completed', progress: 100, elapsed_s: 1.2, frames: 226, size: '832x480' },
    ],
    failMessage: options.failMessage ?? null,
    videoBytes: Buffer.from('FAKE_MP4_DATA'),
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const send = (code, payload) => {
      const text = JSON.stringify(payload)
      res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) })
      res.end(text)
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(200, { ok: true, ready: true, version: '0.5.26', gpu: 'Fake GPU', vram_free_mb: 2048, vram_total_mb: 8192, jobs_queued: 0, jobs_in_progress: 0 })
    }
    if (req.method === 'GET' && url.pathname === '/v1/models') {
      return send(200, { object: 'list', data: state.models.map(id => ({ id, family: 'h3', format: 'INT8', bytes: 1024 })) })
    }
    if (req.method === 'POST' && url.pathname === '/v1/videos') {
      state.submissions.push(JSON.parse(await readBody(req)))
      return send(202, { id: 'vid_test', status: 'queued', progress: 1 })
    }
    if (req.method === 'GET' && url.pathname === '/v1/videos/vid_test') {
      const index = Math.min(state.pollCount, state.polls.length - 1)
      const poll = { ...state.polls[index] }
      state.pollCount += 1
      if (state.failMessage && poll.status === 'in_progress') {
        return send(200, { id: 'vid_test', status: 'failed', progress: 10, error: { message: state.failMessage } })
      }
      return send(200, { id: 'vid_test', ...poll })
    }
    if (req.method === 'GET' && url.pathname === '/v1/videos/vid_test/content') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': state.videoBytes.length })
      return res.end(state.videoBytes)
    }
    if (req.method === 'DELETE' && url.pathname === '/v1/videos/vid_test') {
      state.deleted.push('vid_test')
      return send(200, { id: 'vid_test', deleted: true })
    }
    return send(404, { error: { message: 'not found: ' + url.pathname } })
  })
  const port = await listen(server)
  return { url: `http://127.0.0.1:${port}`, state, close: () => new Promise(resolve => server.close(resolve)) }
}

async function waitDone(store, id, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const job = store.get(id)
    if (job && job.done) return job
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('job did not finish in time')
}

test('config defaults are safe and contain no secret values', () => {
  const pluginDir = path.resolve('plugins', 'dsh-tela-remake')
  const config = normalizeConfig({}, { pluginDir, env: {} })
  assert.equal(config.telaUrl, 'http://127.0.0.1:8765')
  assert.equal(config.model, 'auto')
  assert.equal(config.outputDir, path.join(pluginDir, 'outputs'))
  assert.equal(config.keyframeUntil, 0.9)
  assert.equal(config.options.knots, '1.0,0.983607,0.96,0.923077,0.857143,0.705882,0.0')
  assert.equal(config.options.sampler, 'euler')
  assert.equal(config.options.audio, 'forced')
  assert.equal(config.promptCompiler.mode, 'auto')
  assert.equal(config.promptCompiler.apiKeyEnv, 'OPENAI_API_KEY')
  assert.equal(Object.hasOwn(config.promptCompiler, 'apiKey'), false)
  assert.match(config.telaUrl, /^http:\/\/127\.0\.0\.1:8765$/)
})

test('config accepts explicit endpoint, model and compiler settings', () => {
  const config = normalizeConfig({
    telaUrl: 'http://127.0.0.1:8766/',
    model: 'viggle-remake-edit-int4.safetensors',
    outputDir: 'D:\\out',
    modelsDirs: ['D:\\models'],
    promptCompiler: { mode: 'openai', baseUrl: 'http://127.0.0.1:9000/v1', model: 'm', apiKeyEnv: 'KEY_X', temperature: 0.2 },
  }, { pluginDir: 'D:\\p', env: { KEY_X: 'secret-should-not-leak' } })
  assert.equal(config.telaUrl, 'http://127.0.0.1:8766')
  assert.equal(config.model, 'viggle-remake-edit-int4.safetensors')
  assert.deepEqual(config.modelsDirs, ['D:\\models'])
  assert.equal(config.promptCompiler.model, 'm')
  assert.equal(JSON.stringify(config).includes('secret-should-not-leak'), false)
})

test('request validation resolves paths, sorts pins and enforces limits', async () => {
  const ws = await makeWorkspace()
  try {
    const config = normalizeConfig({ modelsDirs: [ws.models], outputDir: ws.out }, { pluginDir: ws.dir, env: {} })
    const validated = validateJobRequest({
      sourceVideo: ws.source,
      pins: [{ frame: '190', image: ws.frame190 }, { frame: 12, image: ws.frame12 }],
      prompt: '  A clear blue sky above the ridge.  ',
      frames: 226,
      size: '1024x576',
      seed: 42,
    }, config)
    assert.equal(validated.sourceVideo, ws.source)
    assert.deepEqual(validated.pins.map(pin => pin.frame), [12, 190])
    assert.equal(validated.pins[0].image, ws.frame12)
    assert.equal(validated.prompt, 'A clear blue sky above the ridge.')
    assert.equal(validated.size, '1024x576')
    assert.equal(validated.keyframeUntil, 0.9)

    const bad = [
      { sourceVideo: ws.source, pins: [{ frame: 0, image: ws.frame12 }], prompt: '' },
      { sourceVideo: path.join(ws.media, 'missing.mp4'), pins: [{ frame: 0, image: ws.frame12 }], prompt: 'x' },
      { sourceVideo: ws.frame12, pins: [{ frame: 0, image: ws.frame12 }], prompt: 'x' },
      { sourceVideo: ws.source, pins: [], prompt: 'x' },
      { sourceVideo: ws.source, pins: [{ frame: 0, image: ws.frame12 }, { frame: 0, image: ws.frame190 }], prompt: 'x' },
      { sourceVideo: ws.source, pins: [{ frame: 12, image: ws.frame12 }], prompt: 'x', frames: 10 },
      { sourceVideo: ws.source, pins: [{ frame: 12, image: ws.frame12 }], prompt: 'x', frames: 100, seconds: 4 },
      { sourceVideo: ws.source, pins: [{ frame: 12, image: ws.frame12 }], prompt: 'x', size: '1000x500' },
      { sourceVideo: ws.source, pins: [{ frame: -1, image: ws.frame12 }], prompt: 'x' },
      { sourceVideo: ws.source, pins: [{ frame: 0, image: ws.frame12 }, { frame: 1, image: ws.frame190 }, { frame: 2, image: ws.frame12 }, { frame: 3, image: ws.frame190 }, { frame: 4, image: ws.frame12 }], prompt: 'x' },
    ]
    for (const payload of bad) {
      assert.throws(() => validateJobRequest(payload, config), ValidationError)
    }
    const colon = validateJobRequest({
      sourceVideo: ws.source,
      pins: [{ frame: 0, image: ws.frame12 }],
      prompt: 'x',
    }, config)
    assert.ok(colon.sourceVideo.endsWith('source.mp4'))
  } finally {
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('config rejects non-loopback TELA endpoints', () => {
  assert.throws(
    () => normalizeConfig({ telaUrl: 'http://192.168.1.20:8766' }, { pluginDir: 'D:\\p', env: {} }),
    /local loopback endpoint/,
  )
  assert.throws(
    () => normalizeConfig({ telaUrl: 'http://vpn.example:8766' }, { pluginDir: 'D:\\p', env: {} }),
    /local loopback endpoint/,
  )
})

test('compiler catalog lists DSH models and compile accepts a selected model', async () => {
  const seen = []
  const ctx = {
    llm: {
      listProviders: () => [{ id: 'alpha' }, { id: 'beta' }],
      async listModels(provider) {
        if (provider === 'alpha') return [{ id: 'a-model', name: 'Alpha Model', provider }]
        if (provider === 'beta') return [{ id: 'b-model', name: 'Beta Model', provider }]
        return []
      },
      async *stream(options) {
        seen.push(options)
        yield { type: 'text-delta', text: 'A calm finished shot with consistent lighting.' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  const config = normalizeConfig({
    promptCompiler: { mode: 'dsh', provider: 'alpha', model: 'a-model' },
  }, { pluginDir: 'D:\\p', env: {} })

  const catalog = await listCompilerModels(ctx)
  assert.deepEqual(catalog.models.map(item => `${item.provider}/${item.id}`), ['alpha/a-model', 'beta/b-model'])
  assert.equal(catalog.models[1].name, 'Beta Model')

  const result = await compilePrompt(config, ctx, {
    request: 'Keep the camera steady and make the sky clearer.',
    compiler: { mode: 'dsh', provider: 'beta', model: 'b-model' },
  })
  assert.equal(result.prompt, 'A calm finished shot with consistent lighting.')
  assert.equal(result.compiler.provider, 'beta')
  assert.equal(result.compiler.model, 'b-model')
  assert.equal(seen[0].provider, 'beta')
  assert.equal(seen[0].model, 'b-model')
})

test('colon outside a Windows drive prefix is rejected', async () => {
  const ws = await makeWorkspace()
  try {
    const config = normalizeConfig({ modelsDirs: [ws.models] }, { pluginDir: ws.dir, env: {} })
    assert.throws(() => validateJobRequest({
      sourceVideo: ws.source,
      pins: [{ frame: 0, image: `${ws.frame12}:w0` }],
      prompt: 'x',
    }, config), /must not contain ":"/)
  } finally {
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('payload uses Remake Edit fields, official knots and edit options', async () => {
  const ws = await makeWorkspace()
  try {
    const config = normalizeConfig({ modelsDirs: [ws.models], outputDir: ws.out }, { pluginDir: ws.dir, env: {} })
    const validated = validateJobRequest({
      sourceVideo: ws.source,
      pins: [{ frame: 12, image: ws.frame12 }, { frame: 190, image: ws.frame190 }],
      prompt: 'A clean sky above the ridge.',
      frames: 226,
      seed: 42,
    }, config)
    const payload = buildTelaPayload(validated, config)
    assert.equal(payload.remake, true)
    assert.equal(payload.pins, '12,190')
    assert.equal(payload.keyframe_until, 0.9)
    assert.deepEqual(payload.refs, [ws.source, ws.frame12, ws.frame190])
    assert.equal(payload.frames, 226)
    assert.equal(payload.seed, 42)
    assert.equal(payload.size, undefined)
    assert.ok(payload.options.includes('knots=1.0,0.983607,0.96,0.923077,0.857143,0.705882,0.0'))
    assert.ok(payload.options.includes('sampler=euler'))
    assert.ok(payload.options.includes('cfg=1'))
    assert.ok(payload.options.includes('lora=none'))
    assert.ok(payload.options.includes('audio=forced'))
    assert.ok(payload.options.includes('spark=on'))
    assert.ok(payload.options.includes('megapixels=0.38'))

    const sized = validateJobRequest({
      sourceVideo: ws.source,
      pins: [{ frame: 12, image: ws.frame12 }],
      prompt: 'A clean sky above the ridge.',
      size: '0.5mp',
      seconds: 3,
    }, config)
    const sizedPayload = buildTelaPayload(sized, config)
    assert.equal(sizedPayload.size, '0.5mp')
    assert.equal(sizedPayload.seconds, 3)
    assert.equal(sizedPayload.options.some(item => item.startsWith('megapixels=')), false)
  } finally {
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('job store submits, polls, downloads and cleans up on a fake TELA server', async () => {
  const ws = await makeWorkspace()
  await writeFile(path.join(ws.models, 'diffusion_models', INT4), Buffer.from('fake-weights'))
  const tela = await startFakeTela()
  const store = new JobStore({
    config: normalizeConfig({
      telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out, pollIntervalMs: 100,
    }, { pluginDir: ws.dir, env: {} }),
  })
  try {
    const job = store.create({
      sourceVideo: ws.source,
      pins: [{ frame: 190, image: ws.frame190 }, { frame: 12, image: ws.frame12 }],
      prompt: 'A quiet ridge under clear sky.',
      frames: 226,
      seed: 7,
    })
    const done = await waitDone(store, job.id)
    assert.equal(done.status, 'completed', JSON.stringify(done.error))
    assert.equal(done.progress, 100)
    assert.equal(done.telaJobId, 'vid_test')
    assert.equal(done.model, INT4)
    const publicJob = store.public(done)
    assert.match(publicJob.contentUrl, /\/dsh-tela-remake\/api\/jobs\/.+\/content$/)
    assert.ok(publicJob.outputPath.endsWith('.mp4'))
    const statResult = await stat(publicJob.outputPath)
    assert.ok(statResult.size > 0)
    const { readFile } = await import('node:fs/promises')
    assert.equal((await readFile(publicJob.outputPath)).toString(), 'FAKE_MP4_DATA')

    assert.equal(tela.state.submissions.length, 1)
    const sent = tela.state.submissions[0]
    assert.equal(sent.model, INT4)
    assert.equal(sent.remake, true)
    assert.equal(sent.pins, '12,190')
    assert.equal(sent.keyframe_until, 0.9)
    assert.equal(sent.frames, 226)
    assert.equal(sent.seed, 7)
    assert.deepEqual(sent.refs, [ws.source, ws.frame12, ws.frame190])
    assert.deepEqual(tela.state.deleted, ['vid_test'])
  } finally {
    store.dispose()
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('job fails clearly when the TELA server has no Remake Edit checkpoint', async () => {
  const ws = await makeWorkspace()
  const tela = await startFakeTela({ models: ['minimax_h3_fl2va_pruned_int8_convrot.safetensors'] })
  const store = new JobStore({
    config: normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out, pollIntervalMs: 100 }, { pluginDir: ws.dir, env: {} }),
  })
  try {
    const job = store.create({
      sourceVideo: ws.source,
      pins: [{ frame: 0, image: ws.frame12 }],
      prompt: 'A quiet ridge under clear sky.',
    })
    const done = await waitDone(store, job.id)
    assert.equal(done.status, 'failed')
    assert.equal(done.error.code, 'REMAKE_MODEL_MISSING')
    assert.match(done.error.message, /minimax_h3_fl2va/)
    assert.equal(tela.state.submissions.length, 0)
  } finally {
    store.dispose()
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('job fails with a clear TELA error when a render is rejected or fails', async () => {
  const ws = await makeWorkspace()
  await writeFile(path.join(ws.models, 'diffusion_models', INT4), Buffer.from('fake-weights'))
  const tela = await startFakeTela({ failMessage: 'remake requires a guide video' })
  const store = new JobStore({
    config: normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out, pollIntervalMs: 100 }, { pluginDir: ws.dir, env: {} }),
  })
  try {
    const job = store.create({
      sourceVideo: ws.source,
      pins: [{ frame: 0, image: ws.frame12 }],
      prompt: 'A quiet ridge under clear sky.',
    })
    const done = await waitDone(store, job.id)
    assert.equal(done.status, 'failed')
    assert.equal(done.error.code, 'TELA_FAILED')
    assert.match(done.error.message, /remake requires a guide video/)
  } finally {
    store.dispose()
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('job fails quickly when TELA is unreachable', async () => {
  const ws = await makeWorkspace()
  const store = new JobStore({
    config: normalizeConfig({ telaUrl: 'http://127.0.0.1:1', modelsDirs: [ws.models], outputDir: ws.out, pollIntervalMs: 100, submitTimeoutMs: 5000 }, { pluginDir: ws.dir, env: {} }),
  })
  try {
    const job = store.create({
      sourceVideo: ws.source,
      pins: [{ frame: 0, image: ws.frame12 }],
      prompt: 'A quiet ridge under clear sky.',
    })
    const done = await waitDone(store, job.id)
    assert.equal(done.status, 'failed')
    assert.equal(done.error.code, 'TELA_UNREACHABLE')
    assert.match(done.error.message, /Cannot reach TELA/)
  } finally {
    store.dispose()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('model resolution and weights scan report readiness accurately', async () => {
  const ws = await makeWorkspace()
  await writeFile(path.join(ws.models, 'diffusion_models', INT4), Buffer.from('fake-weights'))
  const tela = await startFakeTela()
  try {
    const config = normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out }, { pluginDir: ws.dir, env: {} })
    const probe = await probeTela(config)
    assert.equal(probe.reachable, true)
    assert.equal(probe.ready, true)
    assert.equal(probe.remakeModels.length, 1)
    assert.equal(resolveRemakeModel(config, probe).model, INT4)

    const weights = scanModelWeights(config)
    assert.equal(weights.hasRemake, true)
    assert.equal(weights.remakeFiles[0].name, INT4)

    const status = await buildStatus(config, null, { env: {} })
    assert.equal(status.readyForRemake, true)
    assert.deepEqual(status.blocking, [])
    assert.equal(status.compiler.available, false)
    assert.ok(status.hints.startTela.includes('--allow-local-paths'))
    assert.ok(status.hints.downloadWeights.includes('Viggle-Remake-INT4'))

    const unwanted = normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], model: 'nope.safetensors' }, { pluginDir: ws.dir, env: {} })
    const unwantedProbe = await probeTela(unwanted)
    assert.equal(resolveRemakeModel(unwanted, unwantedProbe).error.code, 'REMAKE_MODEL_MISSING')
  } finally {
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('status blocks when neither server nor disk provides Remake Edit weights', async () => {
  const ws = await makeWorkspace()
  const tela = await startFakeTela({ models: ['minimax_h3_fl2va_pruned_int8_convrot.safetensors'] })
  try {
    const config = normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out }, { pluginDir: ws.dir, env: {} })
    const status = await buildStatus(config, null, { env: {} })
    assert.equal(status.readyForRemake, false)
    const codes = status.blocking.map(item => item.code)
    assert.ok(codes.includes('REMAKE_MODEL_MISSING'))
    assert.ok(codes.includes('REMAKE_WEIGHTS_MISSING'))
  } finally {
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})

test('OpenAI-compatible prompt compiler sends rules and cleans output', async () => {
  let captured = null
  const server = createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      captured = { headers: req.headers, body: JSON.parse(await readBody(req)) }
      const text = JSON.stringify({ choices: [{ message: { content: '```text\nPrompt: A clear blue sky over a quiet ridge, with steady handheld framing and natural daylight.\n```' } }] })
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) })
      return res.end(text)
    }
    res.writeHead(404)
    res.end()
  })
  const port = await listen(server)
  try {
    const config = normalizeConfig({
      promptCompiler: { mode: 'openai', baseUrl: `http://127.0.0.1:${port}/v1`, model: 'fake-model', apiKeyEnv: 'TEST_COMPILER_KEY' },
    }, { pluginDir: 'D:\\p', env: {} })
    const result = await compilePrompt(config, null, {
      request: 'Remove the turbines and keep the camera still.',
      meta: { frames: 226, pins: 2 },
    }, { env: { TEST_COMPILER_KEY: 'test-key' } })
    assert.equal(result.prompt, 'A clear blue sky over a quiet ridge, with steady handheld framing and natural daylight.')
    assert.equal(result.compiler.mode, 'openai')
    assert.equal(captured.headers.authorization, 'Bearer test-key')
    assert.equal(captured.body.model, 'fake-model')
    assert.equal(captured.body.messages[0].role, 'system')
    assert.match(captured.body.messages[0].content, /Return only the final prompt/)
    assert.match(captured.body.messages[0].content, /Never mention anything that is removed/)
    assert.match(captured.body.messages[1].content, /Remove the turbines/)
    assert.equal(JSON.stringify(result).includes('test-key'), false)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('compiler reports unconfigured state and manual fallback stays possible', async () => {
  const config = normalizeConfig({ promptCompiler: { mode: 'off' } }, { pluginDir: 'D:\\p', env: {} })
  const state = compilerState(config, null, {})
  assert.equal(state.available, false)
  await assert.rejects(
    compilePrompt(config, null, { request: 'x' }, { env: {} }),
    error => error instanceof CompilerError && error.code === 'COMPILER_NOT_CONFIGURED',
  )
  const missingKey = normalizeConfig({ promptCompiler: { mode: 'openai', baseUrl: 'https://example.invalid/v1', model: 'm', apiKeyEnv: 'NO_SUCH_KEY_XYZ' } }, { pluginDir: 'D:\\p', env: {} })
  const missingState = compilerState(missingKey, null, {})
  assert.equal(missingState.available, false)
  assert.equal(missingState.reason, 'missing_api_key')
})

test('DSH LLM provider mode streams text-delta chunks', async () => {
  let seen = null
  const fakeCtx = {
    get(name) {
      if (name !== 'llm') return undefined
      return {
        async *stream(options) {
          seen = options
          yield { type: 'text-delta', index: 0, text: 'A clean dusk sky ' }
          yield { type: 'text-delta', index: 0, text: 'above the empty ridge, steady camera.' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  const config = normalizeConfig({
    promptCompiler: { mode: 'dsh', provider: 'my-provider', model: 'my-model', maxTokens: 300, temperature: 0.1 },
  }, { pluginDir: 'D:\\p', env: {} })
  const state = compilerState(config, fakeCtx, {})
  assert.equal(state.available, true)
  const result = await compilePrompt(config, fakeCtx, { request: 'Clear the turbines.', meta: { seconds: 9.4 } }, { env: {} })
  assert.equal(result.prompt, 'A clean dusk sky above the empty ridge, steady camera.')
  assert.equal(result.compiler.mode, 'dsh')
  assert.equal(seen.provider, 'my-provider')
  assert.equal(seen.model, 'my-model')
  assert.equal(seen.maxTokens, 300)
  assert.ok(Array.isArray(seen.messages[0].content))
})

test('compiler error finish reasons surface as CompilerError', async () => {
  const fakeCtx = {
    get() {
      return {
        async *stream() {
          yield { type: 'finish', reason: { kind: 'error', failure: { code: 'AUTH', message: 'bad key' } } }
        },
      }
    },
  }
  const config = normalizeConfig({ promptCompiler: { mode: 'dsh', provider: 'p', model: 'm' } }, { pluginDir: 'D:\\p', env: {} })
  await assert.rejects(
    compilePrompt(config, fakeCtx, { request: 'x' }, { env: {} }),
    error => error instanceof CompilerError && error.code === 'COMPILER_FAILED' && /bad key/.test(error.message),
  )
})

test('cleanCompiledPrompt strips fences, labels and outer quotes', () => {
  assert.equal(cleanCompiledPrompt('```\nPrompt: "A clear sky."\n```'), 'A clear sky.')
  assert.equal(cleanCompiledPrompt('  A   clear\nsky.  '), 'A clear sky.')
})

test('HTTP handler requires an owner peer and creates a job for the owner', async () => {
  const ws = await makeWorkspace()
  await writeFile(path.join(ws.models, 'diffusion_models', INT4), Buffer.from('fake-weights'))
  const tela = await startFakeTela()
  const config = normalizeConfig({ telaUrl: tela.url, modelsDirs: [ws.models], outputDir: ws.out, pollIntervalMs: 100 }, { pluginDir: ws.dir, env: {} })
  const store = new JobStore({ config })
  const ctx = { get: () => undefined }
  const handler = createHandler({ ctx, config, store })

  function mockRes() {
    return {
      writableEnded: false,
      headersSent: false,
      statusCode: 0,
      headers: {},
      chunks: [],
      writeHead(code, headers) {
        this.statusCode = code
        this.headers = headers
        this.headersSent = true
      },
      end(data) {
        if (data) this.chunks.push(Buffer.from(data))
        this.writableEnded = true
      },
      destroy() {},
      text() {
        return Buffer.concat(this.chunks).toString('utf8')
      },
    }
  }
  function mockReq(method, url, body) {
    const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    stream.method = method
    stream.url = url
    stream.headers = body === undefined ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(JSON.stringify(body))) }
    return stream
  }

  try {
    const forbiddenRes = mockRes()
    await handler(mockReq('GET', ROUTE_PATH + '/status'), forbiddenRes, { principal: { kind: 'guest' } })
    assert.equal(forbiddenRes.statusCode, 403)
    assert.equal(JSON.parse(forbiddenRes.text()).code, 'FORBIDDEN')

    const createdRes = mockRes()
    await handler(mockReq('POST', ROUTE_PATH + '/jobs', {
      sourceVideo: ws.source,
      pins: [{ frame: 12, image: ws.frame12 }],
      prompt: 'A quiet ridge under clear sky.',
    }), createdRes, { principal: { kind: 'owner' } })
    assert.equal(createdRes.statusCode, 202)
    const created = JSON.parse(createdRes.text())
    assert.equal(created.ok, true)
    assert.equal(created.job.status, 'preparing')
    const done = await waitDone(store, created.job.id)
    assert.equal(done.status, 'completed', JSON.stringify(done.error))

    const badRes = mockRes()
    await handler(mockReq('POST', ROUTE_PATH + '/jobs', {
      sourceVideo: ws.source,
      pins: [{ frame: 12, image: ws.frame12 }],
      prompt: '',
    }), badRes, { principal: { kind: 'owner' } })
    assert.equal(badRes.statusCode, 400)
    assert.equal(JSON.parse(badRes.text()).code, 'VALIDATION_ERROR')
  } finally {
    store.dispose()
    await tela.close()
    await rm(ws.dir, { recursive: true, force: true })
  }
})
