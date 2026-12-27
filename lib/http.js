/** Owner-only, same-origin HTTP bridge for the Web UI. */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { compilePrompt, CompilerError } from './compiler.js'
import { JobError } from './jobs.js'
import { buildStatus } from './status.js'
import { TelaError } from './tela.js'
import { ValidationError } from './validate.js'

export const ROUTE_PATH = '/dsh-tela-remake/api'
const MAX_BODY_BYTES = 128 * 1024

class HttpError extends Error {
  constructor(status, code, message, hint = '') {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.hint = hint
  }
}

function isLoopbackHostHeader(host) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
}

function originAllowed(req) {
  const origin = req.headers?.origin
  if (origin === undefined || origin === '') return true
  const host = req.headers?.host
  if (typeof host !== 'string' || host === '') return false
  if (origin === 'null') return isLoopbackHostHeader(host)
  try {
    const parsed = new URL(origin)
    if (parsed.host.toLowerCase() === host.trim().toLowerCase()) return true
    if ((parsed.protocol === 'app:' || parsed.protocol === 'file:') && isLoopbackHostHeader(host.trim())) return true
    return false
  } catch {
    return false
  }
}

function isOwnerPeer(ctx, req, peer) {
  try {
    if (peer !== undefined) return peer?.principal?.kind === 'owner'
    const connection = ctx.connection ?? (typeof ctx.get === 'function' ? ctx.get('connection') : undefined)
    if (!connection || typeof connection.admit !== 'function') return false
    const admission = connection.admit(req)
    if (admission && typeof admission.then === 'function') return false
    if (!admission || typeof admission !== 'object' || 'rejection' in admission) return false
    return admission.peer?.principal?.kind === 'owner'
  } catch {
    return false
  }
}

function sendJson(res, status, body, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(text),
    ...extraHeaders,
  })
  res.end(text)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      chunks.length = 0
      reject(error)
    }
    req.on('data', (chunk) => {
      if (settled) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total > MAX_BODY_BYTES) {
        fail(new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 128 KB.'))
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', (error) => fail(new HttpError(400, 'BAD_REQUEST', `Failed to read request body: ${error?.message ?? String(error)}`)))
    req.on('aborted', () => fail(new HttpError(400, 'BAD_REQUEST', 'Request was aborted while reading the body.')))
  })
}

async function readJsonObject(req) {
  const contentType = String(req.headers?.['content-type'] ?? '')
  if (!/^application\/json\b/i.test(contentType)) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA', 'Content-Type application/json is required.')
  }
  const raw = await readJsonBody(req)
  if (raw.trim() === '') throw new HttpError(400, 'BAD_REQUEST', 'A JSON request body is required.')
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'BAD_REQUEST', 'Request body is not valid JSON.')
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, 'BAD_REQUEST', 'JSON object expected.')
  }
  return payload
}

async function streamJobContent(req, res, job, url) {
  if (job.status !== 'completed' || !job.outputPath) {
    sendJson(res, 409, { ok: false, code: 'JOB_NOT_READY', message: `Job ${job.id} is ${job.status}; the video is not ready yet.` })
    return
  }
  let info
  try {
    info = await stat(job.outputPath)
  } catch {
    sendJson(res, 404, { ok: false, code: 'OUTPUT_MISSING', message: 'The output file was moved or deleted.' })
    return
  }
  if (!info.isFile()) {
    sendJson(res, 404, { ok: false, code: 'OUTPUT_MISSING', message: 'The output is not a regular file.' })
    return
  }
  const total = info.size
  const download = url.searchParams.get('download') === '1'
  const headers = {
    'content-type': 'video/mp4',
    'accept-ranges': 'bytes',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${path.basename(job.outputPath).replace(/[^A-Za-z0-9._-]/g, '_')}"`,
  }
  let start = 0
  let end = total - 1
  let status = 200
  const rangeHeader = typeof req.headers?.range === 'string' ? req.headers.range : ''
  if (rangeHeader !== '') {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
    if (!match || (match[1] === '' && match[2] === '')) {
      res.writeHead(416, { 'content-range': `bytes */${total}` })
      res.end()
      return
    }
    if (match[1] === '') {
      const suffix = Number(match[2])
      start = Math.max(0, total - suffix)
      end = total - 1
    } else {
      start = Number(match[1])
      end = match[2] === '' ? total - 1 : Math.min(total - 1, Number(match[2]))
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      res.writeHead(416, { 'content-range': `bytes */${total}` })
      res.end()
      return
    }
    status = 206
    headers['content-range'] = `bytes ${start}-${end}/${total}`
  }
  headers['content-length'] = String(end - start + 1)
  res.writeHead(status, headers)
  if (String(req.method ?? 'GET').toUpperCase() === 'HEAD') {
    res.end()
    return
  }
  const stream = createReadStream(job.outputPath, { start, end })
  stream.on('error', () => {
    try {
      res.destroy()
    } catch {
      /* response already closed */
    }
  })
  stream.pipe(res)
}

/**
 * @param {{ ctx: unknown, config: ReturnType<import('./config.js').normalizeConfig>, store: import('./jobs.js').JobStore }} deps
 */
export function createHandler({ ctx, config, store }) {
  return async function handler(req, res, peer) {
    try {
      if (!isOwnerPeer(ctx, req, peer)) {
        sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'Local DSH owner access is required.' })
        return
      }
      if (!originAllowed(req)) {
        sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'Cross-origin request rejected.' })
        return
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const relative = url.pathname.startsWith(ROUTE_PATH) ? url.pathname.slice(ROUTE_PATH.length) : ''
      const method = String(req.method ?? 'GET').toUpperCase()

      if (relative === '' || relative === '/' || relative === '/status') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'GET only.' }, { allow: 'GET, HEAD' })
          return
        }
        const status = await buildStatus(config, ctx)
        sendJson(res, 200, status)
        return
      }

      if (relative === '/compile') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'POST only.' }, { allow: 'POST' })
          return
        }
        const body = await readJsonObject(req)
        const result = await compilePrompt(config, ctx, { request: body.request, meta: body.meta, compiler: body.compiler })
        sendJson(res, 200, { ok: true, ...result })
        return
      }

      if (relative === '/jobs') {
        if (method === 'GET') {
          sendJson(res, 200, { ok: true, jobs: store.list().map(job => store.public(job)) })
          return
        }
        if (method === 'POST') {
          const body = await readJsonObject(req)
          const job = store.create(body)
          sendJson(res, 202, { ok: true, job: store.public(job) })
          return
        }
        sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'GET or POST only.' }, { allow: 'GET, POST' })
        return
      }

      const jobMatch = /^\/jobs\/([A-Za-z0-9_-]+)(\/content)?$/.exec(relative)
      if (jobMatch) {
        const job = store.get(jobMatch[1])
        if (!job) {
          sendJson(res, 404, { ok: false, code: 'JOB_NOT_FOUND', message: `Job ${jobMatch[1]} was not found.` })
          return
        }
        if (!jobMatch[2]) {
          if (method !== 'GET') {
            sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'GET only.' }, { allow: 'GET' })
            return
          }
          sendJson(res, 200, { ok: true, job: store.public(job) })
          return
        }
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'GET only.' }, { allow: 'GET, HEAD' })
          return
        }
        await streamJobContent(req, res, job, url)
        return
      }

      sendJson(res, 404, { ok: false, code: 'NOT_FOUND', message: 'Unknown route.' })
    } catch (error) {
      if (res.headersSent || res.writableEnded) {
        try {
          res.destroy()
        } catch {
          /* response already closed */
        }
        return
      }
      if (error instanceof HttpError) {
        sendJson(res, error.status, { ok: false, code: error.code, message: error.message, hint: error.hint })
        return
      }
      if (error instanceof ValidationError) {
        sendJson(res, 400, { ok: false, code: error.code, message: error.message })
        return
      }
      if (error instanceof CompilerError) {
        sendJson(res, error.status || 502, { ok: false, code: error.code, message: error.message, hint: error.hint })
        return
      }
      if (error instanceof JobError) {
        sendJson(res, 409, { ok: false, code: error.code, message: error.message, hint: error.hint })
        return
      }
      if (error instanceof TelaError) {
        sendJson(res, 502, { ok: false, code: error.code, message: error.message, hint: error.hint })
        return
      }
      sendJson(res, 500, { ok: false, code: 'INTERNAL', message: error?.message ? String(error.message) : String(error) })
    }
  }
}
