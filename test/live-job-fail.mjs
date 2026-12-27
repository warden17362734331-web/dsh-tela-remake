import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { normalizeConfig } from '../lib/config.js'
import { JobStore } from '../lib/jobs.js'
const dir = await mkdtemp(path.join(tmpdir(), 'dtr-live-'))
const src = path.join(dir, 's.mp4'); const img = path.join(dir, 'f.png')
await writeFile(src, 'x'); await writeFile(img, 'y')
const config = normalizeConfig({ outputDir: path.join(dir, 'out') }, { pluginDir: process.cwd(), env: process.env })
const store = new JobStore({ config })
const job = store.create({ sourceVideo: src, pins: [{ frame: 0, image: img }], prompt: 'A clear sky over the ridge.' })
while (!job.done) await new Promise(r => setTimeout(r, 100))
console.log(JSON.stringify({ status: job.status, code: job.error?.code, message: job.error?.message, hint: job.error?.hint }, null, 2))
store.dispose(); await rm(dir, { recursive: true, force: true })
