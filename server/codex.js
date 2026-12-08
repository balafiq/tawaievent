// Integrasi Codex CLI: menjalankan `codex exec` dalam folder kerja terasing untuk
// menghasilkan model.json (format spec TawaiEvent), kemudian menyimpannya ke koleksi.
import { spawn, execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { SPEC_DOC, sanitizeSpec, extractSpecFromText } from '../shared/spec.js'
import { JOBS_DIR, MODELS_DIR, addEntry, newId, publicEntry } from './library.js'

const CODEX_BIN = process.env.CODEX_BIN || 'codex'
const CODEX_MODEL = process.env.CODEX_MODEL || ''
const CODEX_EXTRA_ARGS = (process.env.CODEX_EXTRA_ARGS || '').split(/\s+/).filter(Boolean)
const CODEX_TIMEOUT_MS = Number(process.env.CODEX_TIMEOUT_MS || 10 * 60 * 1000)
const MOCK = process.env.CODEX_MOCK === '1'
const MAX_CONCURRENT = Number(process.env.CODEX_MAX_JOBS || 2)

const jobs = new Map()

export function codexStatus() {
  return new Promise((resolve) => {
    execFile(CODEX_BIN, ['--version'], { timeout: 15000 }, (err, stdout, stderr) => {
      if (err) {
        resolve({ available: MOCK, mock: MOCK, bin: CODEX_BIN, version: null, error: MOCK ? null : err.code === 'ENOENT' ? 'Codex CLI tidak dijumpai' : String(err.message || err) })
      } else {
        resolve({ available: true, mock: MOCK, bin: CODEX_BIN, version: (stdout || stderr).trim() })
      }
    })
  })
}

function buildPrompt({ prompt, name, category, size, imageNames = [] }) {
  const dims = size && (size.w || size.d || size.h)
    ? `Target overall size (approx): width ${size.w || '?'} m (x), depth ${size.d || '?'} m (z), height ${size.h || '?'} m (y).`
    : 'Choose realistic real-world dimensions.'
  return [
    'You are generating a 3D model for TawaiEvent, an event-layout planning app used by Malaysian event organizers.',
    'Read SCHEMA.md in the current directory. Then create the file `model.json` in the current directory that follows that schema exactly.',
    '',
    imageNames.length
      ? `REFERENCE PHOTO${imageNames.length > 1 ? 'S' : ''} ATTACHED (${imageNames.join(', ')}, also saved in this directory). Recreate the main object shown in the photo as faithfully as the primitive schema allows: same overall form and silhouette, proportions, number and placement of parts (poles, legs, panels, scallops, decorations), and colours (sample them from the photo as #rrggbb). Ignore the background, ground, people and sky.`
      : '',
    prompt ? `Object requested by the user (may be in Malay): """${prompt}"""` : 'The user gave no text description: identify the object from the photo yourself and give it a short Malay display name in "name".',
    name ? `Display name: ${name}` : '',
    category ? `Category: ${category}` : '',
    dims,
    '',
    'Guidelines:',
    '- Make it recognisable from both a 3D view and a top-down plan view, with sensible colours.',
    '- Use enough parts for good detail (repeated elements such as chairs, poles, scallops, lights are fine).',
    '- You may write and run a small Node.js or Python script in this directory to compute repeated parts, then write model.json.',
    '- Validate that model.json is strict JSON. Do not touch files outside this directory.',
    '- When finished, reply with one short line summarising the model.'
  ].filter((l) => l !== '').join('\n')
}

function pushLog(job, text) {
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue
    job.log.push(line.slice(0, 400))
  }
  if (job.log.length > 300) job.log.splice(0, job.log.length - 300)
}

export function getJob(id) {
  const j = jobs.get(id)
  if (!j) return null
  const { proc, ...rest } = j
  return { ...rest, log: j.log.slice(-60) }
}

export function cancelJob(id) {
  const j = jobs.get(id)
  if (!j || j.status !== 'running') return false
  j.cancelled = true
  j.proc?.kill('SIGTERM')
  return true
}

export function startJob(input) {
  const running = [...jobs.values()].filter((j) => j.status === 'running').length
  if (running >= MAX_CONCURRENT) throw new Error(`Terlalu banyak tugasan serentak (maks ${MAX_CONCURRENT}). Sila tunggu.`)
  const id = newId()
  const job = {
    id,
    status: 'running',
    prompt: input.prompt || (input.images?.length ? '(daripada gambar)' : ''),
    images: input.images?.length || 0,
    name: input.name,
    category: input.category,
    startedAt: new Date().toISOString(),
    log: [],
    entry: null,
    error: null
  }
  jobs.set(id, job)
  run(job, input).catch((err) => {
    job.status = 'error'
    job.error = String(err?.message || err)
  })
  // Buang rekod tugasan lama
  for (const [k, j] of jobs) if (j.status !== 'running' && Date.now() - Date.parse(j.startedAt) > 6 * 3600e3) jobs.delete(k)
  return getJob(id)
}

async function run(job, input) {
  const dir = path.join(JOBS_DIR, job.id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'SCHEMA.md'), SPEC_DOC)
  // gambar rujukan → fail dalam folder kerja, dihantar ke Codex dengan --image
  const imageNames = []
  for (const [i, img] of (input.images || []).entries()) {
    const n = `rujukan-${i + 1}.${img.ext}`
    await fs.writeFile(path.join(dir, n), img.buffer)
    imageNames.push(n)
  }
  const prompt = buildPrompt({ ...input, imageNames })
  await fs.writeFile(path.join(dir, 'TASK.md'), prompt)

  let spec
  if (MOCK) {
    pushLog(job, '[mod demo] CODEX_MOCK=1 — tiada panggilan sebenar ke Codex CLI.')
    if (imageNames.length) pushLog(job, `[mod demo] ${imageNames.length} gambar rujukan diterima tetapi tidak dianalisis dalam mod demo.`)
    await new Promise((r) => setTimeout(r, 1500))
    spec = sanitizeSpec(mockSpec(input))
  } else {
    const lastMsgFile = path.join(dir, 'last-message.txt')
    const args = ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--output-last-message', lastMsgFile]
    if (CODEX_MODEL) args.push('--model', CODEX_MODEL)
    for (const n of imageNames) args.push('--image', path.join(dir, n))
    // "--" wajib: --image menerima banyak nilai dan akan "menelan" prompt jika tiada pemisah
    args.push(...CODEX_EXTRA_ARGS, '--', prompt)
    pushLog(job, `$ ${CODEX_BIN} exec --sandbox workspace-write${imageNames.length ? ` --image ${imageNames.join(' ')}` : ''} … (folder: data/jobs/${job.id})`)

    const code = await new Promise((resolve, reject) => {
      const proc = spawn(CODEX_BIN, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
      job.proc = proc
      const timer = setTimeout(() => {
        pushLog(job, `Tamat masa (${Math.round(CODEX_TIMEOUT_MS / 1000)}s) — menghentikan Codex.`)
        proc.kill('SIGTERM')
      }, CODEX_TIMEOUT_MS)
      proc.stdout.on('data', (d) => pushLog(job, d))
      proc.stderr.on('data', (d) => pushLog(job, d))
      proc.on('error', (err) => {
        clearTimeout(timer)
        reject(err.code === 'ENOENT' ? new Error(`Codex CLI ("${CODEX_BIN}") tidak dijumpai. Pasang dengan: npm i -g @openai/codex`) : err)
      })
      proc.on('close', (c) => {
        clearTimeout(timer)
        job.proc = null
        resolve(c)
      })
    })
    if (job.cancelled) throw new Error('Dibatalkan oleh pengguna')

    try {
      spec = sanitizeSpec(await fs.readFile(path.join(dir, 'model.json'), 'utf8'))
    } catch (err) {
      pushLog(job, `model.json tidak sah/tiada (${err.message}); cuba baca mesej terakhir Codex…`)
      const last = await fs.readFile(lastMsgFile, 'utf8').catch(() => '')
      spec = extractSpecFromText(last) || extractSpecFromText(job.log.join('\n'))
      if (!spec) throw new Error(`Codex tamat (kod ${code}) tanpa menghasilkan model.json yang sah`)
    }
  }

  const id = newId()
  const file = `${id}.json`
  if (input.name) spec.name = String(input.name).slice(0, 80)
  if (input.category) spec.category = String(input.category).slice(0, 40)
  await fs.writeFile(path.join(MODELS_DIR, file), JSON.stringify(spec))
  let refImage
  if (input.images?.length) {
    refImage = `${id}-rujukan.${input.images[0].ext}`
    await fs.writeFile(path.join(MODELS_DIR, refImage), input.images[0].buffer)
  }
  const entry = await addEntry({
    refImage,
    id,
    name: spec.name,
    category: spec.category,
    kind: 'spec',
    format: 'json',
    file,
    scale: 1,
    source: MOCK ? 'mock' : 'codex',
    prompt: job.prompt,
    parts: spec.parts.length,
    createdAt: new Date().toISOString()
  })
  job.entry = publicEntry(entry)
  job.status = 'done'
  job.finishedAt = new Date().toISOString()
  pushLog(job, `Siap: ${spec.parts.length} bahagian. Disimpan ke koleksi sebagai "${spec.name}".`)
  if (!process.env.CODEX_KEEP_JOBS) await fs.rm(dir, { recursive: true, force: true })
}

// Model contoh ringkas untuk mod demo (CODEX_MOCK=1) — bukan output AI.
function mockSpec({ prompt = '', name, size = {} }) {
  const w = Number(size.w) || 3
  const d = Number(size.d) || 3
  const h = Number(size.h) || 2.5
  const red = /merah|red/i.test(prompt)
  const fabric = red ? '#c62828' : /biru|blue/i.test(prompt) ? '#1e5bb8' : '#ffffff'
  const parts = []
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    parts.push({ shape: 'box', size: [0.06, h, 0.06], position: [(sx * w) / 2, h / 2, (sz * d) / 2], color: '#b0b6bd', metalness: 0.7, roughness: 0.35 })
  }
  parts.push({ shape: 'pyramid', size: [w, h * 0.35, d], position: [0, h + (h * 0.35) / 2, 0], color: fabric, tint: true, roof: true, flat: true })
  parts.push({ shape: 'box', size: [w, 0.25, 0.02], position: [0, h - 0.125, d / 2], color: fabric, tint: true })
  parts.push({ shape: 'box', size: [w, 0.25, 0.02], position: [0, h - 0.125, -d / 2], color: fabric, tint: true })
  parts.push({ shape: 'box', size: [0.02, 0.25, d], position: [w / 2, h - 0.125, 0], color: fabric, tint: true })
  parts.push({ shape: 'box', size: [0.02, 0.25, d], position: [-w / 2, h - 0.125, 0], color: fabric, tint: true })
  return { name: name || `Demo: ${prompt.slice(0, 30) || 'Kanopi'}`, category: 'Jana AI', parts }
}
