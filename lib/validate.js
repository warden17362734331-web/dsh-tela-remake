/** Request validation and TELA payload construction for Remake Edit jobs. */
import { statSync } from 'node:fs'
import path from 'node:path'

export class ValidationError extends Error {
  constructor(message, code = 'VALIDATION_ERROR') {
    super(message)
    this.name = 'ValidationError'
    this.code = code
  }
}

export const VIDEO_EXTENSIONS = Object.freeze(['.mp4', '.mov', '.mkv', '.webm', '.avi'])
export const IMAGE_EXTENSIONS = Object.freeze(['.png', '.jpg', '.jpeg', '.webp', '.bmp'])
const VIDEO_EXT = new Set(VIDEO_EXTENSIONS)
const IMAGE_EXT = new Set(IMAGE_EXTENSIONS)

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Validate and resolve one local media path. Paths are passed to TELA as JSON
 * values (never through a shell); because TELA parses `:` modifiers inside ref
 * strings, a path may only carry the Windows drive colon.
 * @param {unknown} raw
 * @param {string} field
 * @param {Set<string>} allowedExts
 */
export function validateMediaPath(raw, field, allowedExts) {
  if (typeof raw !== 'string') throw new ValidationError(`${field} must be a file path string`)
  const value = raw.trim()
  if (value === '') throw new ValidationError(`${field} is required`)
  if (value.length > 1024) throw new ValidationError(`${field} is too long (max 1024 characters)`)
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) throw new ValidationError(`${field} contains control characters`)
  const hasDrivePrefix = /^[A-Za-z]:[\\/]/.test(value)
  if (value.indexOf(':', hasDrivePrefix ? 2 : 0) !== -1) {
    throw new ValidationError(`${field} must not contain ":" outside a Windows drive prefix (TELA uses ":" for ref modifiers)`)
  }
  const absolute = path.resolve(value)
  let info
  try {
    info = statSync(absolute)
  } catch {
    throw new ValidationError(`${field} was not found: ${absolute}`)
  }
  if (!info.isFile()) throw new ValidationError(`${field} is not a regular file: ${absolute}`)
  if (info.size <= 0) throw new ValidationError(`${field} is an empty file: ${absolute}`)
  const ext = path.extname(absolute).toLowerCase()
  if (!allowedExts.has(ext)) {
    throw new ValidationError(`${field} must have one of these extensions: ${[...allowedExts].join(', ')} (${absolute})`)
  }
  return { path: absolute, bytes: info.size, ext }
}

/** @param {unknown} value @param {string} field */
function optionalNumber(value, field) {
  if (value === undefined || value === null) return null
  if (typeof value === 'string' && value.trim() === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(n)) throw new ValidationError(`${field} must be a number`)
  return n
}

/** @param {unknown} raw */
function validateSize(raw) {
  if (raw === undefined || raw === null) return null
  if (typeof raw === 'string' && raw.trim() === '') return null
  if (typeof raw !== 'string') throw new ValidationError('size must be a string like 1024x576 or 0.38mp')
  const text = raw.trim().toLowerCase()
  let match = /^(\d{2,5})\s*x\s*(\d{2,5})$/.exec(text)
  if (match) {
    const width = Number(match[1])
    const height = Number(match[2])
    if (width % 32 !== 0 || height % 32 !== 0) throw new ValidationError('size width and height must be multiples of 32')
    if (width < 128 || height < 128 || width > 4096 || height > 4096) {
      throw new ValidationError('size width and height must be between 128 and 4096')
    }
    return `${width}x${height}`
  }
  match = /^(\d+(?:\.\d+)?)\s*mp$/.exec(text)
  if (match) {
    const mp = Number(match[1])
    if (!(mp >= 0.05 && mp <= 2.5)) throw new ValidationError('size in mp must be between 0.05mp and 2.5mp')
    return `${mp}mp`
  }
  throw new ValidationError('size must be WxH (multiples of 32) or <number>mp, for example 1024x576 or 0.38mp')
}

/**
 * Validate a UI job request into a normalized, absolute-path object.
 * @param {unknown} payload
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function validateJobRequest(payload, config) {
  if (!isRecord(payload)) throw new ValidationError('JSON object expected')

  const source = validateMediaPath(payload.sourceVideo, 'sourceVideo', VIDEO_EXT)

  if (!Array.isArray(payload.pins) || payload.pins.length < 1 || payload.pins.length > 4) {
    throw new ValidationError('pins must list 1 to 4 edited reference frames (frame + image path)')
  }
  const seenFrames = new Set()
  const pins = payload.pins.map((pin, index) => {
    if (!isRecord(pin)) throw new ValidationError(`pins[${index}] must be an object with frame and image`)
    const frameValue = pin.frame
    const frame = typeof frameValue === 'number'
      ? frameValue
      : typeof frameValue === 'string' && frameValue.trim() !== ''
        ? Number(frameValue.trim())
        : Number.NaN
    if (!Number.isInteger(frame) || frame < 0 || frame > 100000) {
      throw new ValidationError(`pins[${index}].frame must be an integer frame index >= 0`)
    }
    if (seenFrames.has(frame)) throw new ValidationError(`pins[${index}].frame duplicates frame ${frame}`)
    seenFrames.add(frame)
    const image = validateMediaPath(pin.image, `pins[${index}].image`, IMAGE_EXT)
    return { frame, image: image.path, imageBytes: image.bytes }
  })
  pins.sort((a, b) => a.frame - b.frame)

  if (typeof payload.prompt !== 'string') throw new ValidationError('prompt must be a string')
  const prompt = payload.prompt.trim()
  if (prompt === '') throw new ValidationError('prompt is required; compile a prompt or write one manually')
  if (prompt.length > 4000) throw new ValidationError('prompt is too long (max 4000 characters)')
  if (prompt.includes('\u0000')) throw new ValidationError('prompt contains a NUL character')

  const frames = optionalNumber(payload.frames, 'frames')
  const seconds = optionalNumber(payload.seconds, 'seconds')
  if (frames !== null) {
    if (!Number.isInteger(frames) || frames < 5) throw new ValidationError('frames must be an integer >= 5 (TELA uses 17k+5 frame counts at 24 fps)')
    if (frames > 2000) throw new ValidationError('frames must be <= 2000')
  }
  if (seconds !== null) {
    if (seconds < 0.2 || seconds > 60) throw new ValidationError('seconds must be between 0.2 and 60')
  }
  if (frames !== null && seconds !== null) throw new ValidationError('frames and seconds are mutually exclusive; set only one')
  if (frames !== null) {
    for (const pin of pins) {
      if (pin.frame >= frames) throw new ValidationError(`pins frame ${pin.frame} must be less than frames ${frames}`)
    }
  }

  const size = validateSize(payload.size)

  let seed = null
  if (payload.seed !== undefined && payload.seed !== null && !(typeof payload.seed === 'string' && payload.seed.trim() === '')) {
    const n = typeof payload.seed === 'number' ? payload.seed : Number(String(payload.seed).trim())
    if (!Number.isInteger(n) || n < 0 || n > 2147483647) throw new ValidationError('seed must be an integer between 0 and 2147483647')
    seed = n
  }

  let keyframeUntil = config.keyframeUntil
  if (payload.keyframeUntil !== undefined && payload.keyframeUntil !== null && !(typeof payload.keyframeUntil === 'string' && payload.keyframeUntil.trim() === '')) {
    const n = typeof payload.keyframeUntil === 'number' ? payload.keyframeUntil : Number(String(payload.keyframeUntil).trim())
    if (!Number.isFinite(n) || n < 0 || n > 1) throw new ValidationError('keyframeUntil must be a number between 0 and 1')
    keyframeUntil = n
  }

  return {
    sourceVideo: source.path,
    sourceBytes: source.bytes,
    pins,
    prompt,
    size,
    frames,
    seconds,
    seed,
    keyframeUntil,
  }
}

/**
 * Translate validated fields into the TELA `/v1/videos` JSON payload.
 * The explicit options mirror TELA's `viggle-remake` preset with the official
 * edit knots (the preset itself cannot be passed per request over HTTP).
 * @param {ReturnType<typeof validateJobRequest>} validated
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function buildTelaPayload(validated, config) {
  const opts = config.options
  const options = [
    `lora=${opts.lora}`,
    `sampler=${opts.sampler}`,
    `cfg=${opts.cfg}`,
    `knots=${opts.knots}`,
    `audio=${opts.audio}`,
    `spark=${opts.spark}`,
  ]
  if (!validated.size && opts.megapixels) options.push(`megapixels=${opts.megapixels}`)

  const payload = {
    prompt: validated.prompt,
    refs: [validated.sourceVideo, ...validated.pins.map(pin => pin.image)],
    remake: true,
    pins: validated.pins.map(pin => String(pin.frame)).join(','),
    keyframe_until: validated.keyframeUntil,
    options,
  }
  if (validated.size !== null) payload.size = validated.size
  if (validated.frames !== null) payload.frames = validated.frames
  else if (validated.seconds !== null) payload.seconds = validated.seconds
  if (validated.seed !== null) payload.seed = validated.seed
  return payload
}
