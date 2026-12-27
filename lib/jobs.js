/** In-memory job store: submits to TELA, polls progress, downloads the result. */
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { buildTelaPayload, validateJobRequest, ValidationError } from './validate.js'
import {
  TelaError,
  deleteVideoJob,
  downloadVideoContent,
  getVideoJob,
  probeTela,
  resolveRemakeModel,
  submitVideo,
} from './tela.js'

export class JobError extends Error {
  constructor(code, message, hint = '') {
    super(message)
    this.name = 'JobError'
    this.code = code
    this.hint = hint
  }
}

export const ACTIVE_JOB_STATUSES = Object.freeze(['preparing', 'submitting', 'queued', 'running', 'downloading'])

function clampProgress(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 1
  return Math.max(1, Math.min(99, Math.round(n)))
}

function abortError() {
  return Object.assign(new Error('aborted'), { name: 'AbortError' })
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())
    let timer = null
    const onAbort = () => {
      if (timer !== null) clearTimeout(timer)
      reject(abortError())
    }
    timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export class JobStore {
  constructor(opts = {}) {
    this.config = opts.config
    this.now = typeof opts.now === 'function' ? opts.now : () => Date.now()
    this.idFactory = typeof opts.idFactory === 'function'
      ? opts.idFactory
      : () => `dtr-${randomUUID().replace(/-/g, '').slice(0, 10)}`
    this.maxJobs = 30
    this.jobs = new Map()
    this.controllers = new Map()
    this.disposed = false
  }

  /** Validate and start one job. Throws ValidationError synchronously. */
  create(payload) {
    if (this.disposed) throw new JobError('PLUGIN_DISPOSED', 'The plugin is shutting down and cannot accept new jobs.')
    const validated = validateJobRequest(payload, this.config)
    const id = this.idFactory()
    const now = this.now()
    const job = {
      id,
      status: 'preparing',
      phase: 'preparing',
      progress: 1,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      telaJobId: null,
      elapsedS: null,
      model: null,
      telaFrames: null,
      telaSize: null,
      validated,
      outputPath: null,
      outputBytes: null,
      error: null,
      done: false,
    }
    this.jobs.set(id, job)
    this.trim()
    const controller = new AbortController()
    this.controllers.set(id, controller)
    void this.run(job, controller)
    return job
  }

  get(id) {
    return this.jobs.get(id) || null
  }

  list() {
    return [...this.jobs.values()].sort((a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt)
  }

  trim() {
    if (this.jobs.size <= this.maxJobs) return
    const finished = [...this.jobs.values()]
      .filter(job => job.done)
      .sort((a, b) => a.updatedAt - b.updatedAt)
    while (this.jobs.size > this.maxJobs && finished.length > 0) {
      const oldest = finished.shift()
      this.jobs.delete(oldest.id)
    }
  }

  /** Abort in-flight TELA polls on plugin unload; output files stay on disk. */
  dispose() {
    this.disposed = true
    for (const controller of this.controllers.values()) controller.abort()
    this.controllers.clear()
  }

  /** Public view of one job (safe for the owner-only UI). */
  public(job) {
    const completed = job.status === 'completed'
    const base = `/dsh-tela-remake/api/jobs/${job.id}/content`
    return {
      id: job.id,
      status: job.status,
      phase: job.phase,
      progress: job.progress,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      completedAt: job.completedAt,
      sourceVideo: job.validated.sourceVideo,
      pins: job.validated.pins.map(pin => ({ frame: pin.frame, image: pin.image })),
      prompt: job.validated.prompt,
      size: job.validated.size,
      frames: job.validated.frames,
      seconds: job.validated.seconds,
      seed: job.validated.seed,
      keyframeUntil: job.validated.keyframeUntil,
      model: job.model,
      telaJobId: job.telaJobId,
      elapsedS: job.elapsedS,
      telaFrames: job.telaFrames,
      telaSize: job.telaSize,
      outputPath: job.outputPath,
      outputBytes: job.outputBytes,
      error: job.error,
      contentUrl: completed ? base : null,
      downloadUrl: completed ? `${base}?download=1` : null,
    }
  }

  async run(job, controller) {
    const config = this.config
    const signal = controller.signal
    const update = (patch) => {
      Object.assign(job, patch, { updatedAt: this.now() })
    }
    try {
      update({ status: 'preparing', phase: 'preparing', progress: 1 })
      const probe = await probeTela(config, { signal })
      if (!probe.reachable) {
        throw new JobError(
          'TELA_UNREACHABLE',
          probe.error?.message || `Cannot reach TELA at ${config.telaUrl}.`,
          probe.error?.hint || 'Start TELA, or update the plugin telaUrl configuration.',
        )
      }
      if (!probe.ready) {
        throw new JobError('TELA_NOT_READY', `TELA at ${config.telaUrl} is not ready yet.`, 'Wait for TELA to finish loading weights, then retry.')
      }
      const resolved = resolveRemakeModel(config, probe)
      if (resolved.error) throw new JobError(resolved.error.code, resolved.error.message, resolved.error.hint || '')

      const payload = buildTelaPayload(job.validated, config)
      payload.model = resolved.model
      job.model = resolved.model

      update({ status: 'submitting', phase: 'submitting', progress: 2 })
      const submitted = await submitVideo(config, payload, { signal })
      const telaJobId = submitted && typeof submitted.id === 'string' ? submitted.id : ''
      if (telaJobId === '') throw new JobError('TELA_REJECTED', 'TELA accepted the request but returned no video job id.')

      update({ telaJobId, status: 'queued', phase: 'queued', progress: clampProgress(submitted.progress) })

      const deadline = this.now() + config.jobTimeoutMs
      let info = submitted
      for (;;) {
        if (signal.aborted) throw abortError()
        if (this.now() > deadline) {
          throw new JobError(
            'JOB_TIMEOUT',
            `TELA job ${telaJobId} did not finish within ${Math.round(config.jobTimeoutMs / 1000)} s.`,
            'The render may still be running in TELA. Increase jobTimeoutMs, or check the TELA server queue.',
          )
        }
        info = await getVideoJob(config, telaJobId, { signal })
        const status = String(info?.status || '')
        if (status === 'failed') {
          const err = info?.error
          const message = typeof err === 'string' ? err : err?.message || 'TELA reported that the video job failed.'
          throw new JobError('TELA_FAILED', message)
        }
        if (status === 'completed') break
        update({
          status: status === 'in_progress' ? 'running' : 'queued',
          phase: status === 'in_progress' ? 'rendering' : 'queued',
          progress: clampProgress(info?.progress),
          elapsedS: Number.isFinite(info?.elapsed_s) ? info.elapsed_s : job.elapsedS,
        })
        await sleep(config.pollIntervalMs, signal)
      }

      update({
        status: 'downloading',
        phase: 'downloading',
        progress: 99,
        elapsedS: Number.isFinite(info?.elapsed_s) ? info.elapsed_s : job.elapsedS,
        telaFrames: Number.isFinite(info?.frames) ? info.frames : null,
        telaSize: typeof info?.size === 'string' ? info.size : null,
      })
      await mkdir(config.outputDir, { recursive: true })
      const outputPath = path.join(config.outputDir, `viggle-remake-edit-${job.id}.mp4`)
      const bytes = await downloadVideoContent(config, telaJobId, outputPath, { signal })
      update({
        status: 'completed',
        phase: 'done',
        progress: 100,
        outputPath,
        outputBytes: bytes,
        completedAt: this.now(),
      })
      try {
        await deleteVideoJob(config, telaJobId)
      } catch {
        /* TELA reaps finished jobs on its own; removal here is only best-effort. */
      }
    } catch (error) {
      if (signal.aborted && error?.name === 'AbortError') {
        update({
          status: 'failed',
          phase: 'failed',
          error: { code: 'CANCELLED', message: 'Job was cancelled because the plugin stopped or DSH is shutting down.' },
        })
      } else if (error instanceof JobError) {
        update({ status: 'failed', phase: 'failed', error: { code: error.code, message: error.message, hint: error.hint || '' } })
      } else if (error instanceof ValidationError) {
        update({ status: 'failed', phase: 'failed', error: { code: error.code, message: error.message } })
      } else if (error instanceof TelaError) {
        update({ status: 'failed', phase: 'failed', error: { code: error.code, message: error.message, hint: error.hint || '' } })
      } else {
        update({
          status: 'failed',
          phase: 'failed',
          error: { code: 'JOB_FAILED', message: error?.message ? String(error.message) : String(error) },
        })
      }
    } finally {
      this.controllers.delete(job.id)
      job.done = true
      job.updatedAt = this.now()
      this.trim()
    }
  }
}
