// Pelayan API TawaiEvent: koleksi model 3D (muat naik) + penjanaan model melalui Codex CLI.
import express from 'express'
import multer from 'multer'
import fs from 'node:fs/promises'
import fssync from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { sanitizeSpec } from '../shared/spec.js'
import { MODELS_DIR, readLibrary, addEntry, updateEntry, removeEntry, newId, publicEntry } from './library.js'
import { codexStatus, startJob, getJob, cancelJob } from './codex.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '127.0.0.1'
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 80)
const FORMATS = ['glb', 'gltf', 'obj', 'stl', 'json']

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '2mb' }))

const upload = multer({
  storage: multer.diskStorage({
    destination: MODELS_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace('.', '')
      cb(null, `${newId()}.${ext}`)
    }
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '')
    if (FORMATS.includes(ext)) cb(null, true)
    else cb(new Error(`Format tidak disokong (.${ext}). Guna: ${FORMATS.join(', ')}`))
  }
})

const clean = (s, d, max = 80) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, max) : d)

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.get('/api/library', async (_req, res) => {
  res.json({ items: (await readLibrary()).map(publicEntry) })
})

app.post('/api/library/upload', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message })
    if (!req.file) return res.status(400).json({ error: 'Tiada fail dimuat naik' })
    const filePath = req.file.path
    try {
      const format = path.extname(req.file.filename).slice(1)
      let kind = 'file'
      let name = clean(req.body.name, path.basename(req.file.originalname, path.extname(req.file.originalname)))
      if (format === 'json') {
        // Fail spec JSON (contohnya dijana Codex di luar app) — sahkan dan tulis semula versi bersih.
        const spec = sanitizeSpec(await fs.readFile(filePath, 'utf8'))
        await fs.writeFile(filePath, JSON.stringify(spec))
        kind = 'spec'
        if (!req.body.name) name = spec.name
      }
      const scale = Number(req.body.scale)
      const entry = await addEntry({
        id: newId(),
        name,
        category: clean(req.body.category, 'Koleksi Saya', 40),
        kind,
        format,
        file: req.file.filename,
        originalName: req.file.originalname.slice(0, 120),
        size: req.file.size,
        scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
        source: 'upload',
        createdAt: new Date().toISOString()
      })
      res.json({ item: publicEntry(entry) })
    } catch (e) {
      await fs.rm(filePath, { force: true })
      res.status(400).json({ error: e.message })
    }
  })
})

app.patch('/api/library/:id', async (req, res) => {
  const patch = {}
  if (req.body.name !== undefined) patch.name = clean(req.body.name, 'Tanpa nama')
  if (req.body.category !== undefined) patch.category = clean(req.body.category, 'Koleksi Saya', 40)
  if (req.body.scale !== undefined) {
    const s = Number(req.body.scale)
    if (!(s > 0)) return res.status(400).json({ error: 'Skala tidak sah' })
    patch.scale = s
  }
  const e = await updateEntry(req.params.id, patch)
  if (!e) return res.status(404).json({ error: 'Tidak dijumpai' })
  res.json({ item: publicEntry(e) })
})

app.delete('/api/library/:id', async (req, res) => {
  const ok = await removeEntry(req.params.id)
  if (!ok) return res.status(404).json({ error: 'Tidak dijumpai' })
  res.json({ ok: true })
})

app.get('/api/codex/status', async (_req, res) => res.json(await codexStatus()))

// Gambar rujukan untuk Codex (multipart "images"), disimpan dalam memori dahulu.
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const refUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => (IMAGE_TYPES[file.mimetype] ? cb(null, true) : cb(new Error('Gambar mesti JPG, PNG atau WEBP')))
})

app.post('/api/codex/generate', (req, res, next) => (req.is('multipart/form-data') ? refUpload.array('images', 3)(req, res, (err) => (err ? res.status(400).json({ error: err.message }) : next())) : next()), (req, res) => {
  const body = req.body || {}
  const images = (req.files || []).map((f) => ({ buffer: f.buffer, ext: IMAGE_TYPES[f.mimetype] }))
  const prompt = clean(body.prompt, '', 2000)
  if (!prompt && !images.length) return res.status(400).json({ error: 'Sila tulis penerangan model atau masukkan gambar' })
  let rawSize = body.size
  if (typeof rawSize === 'string') {
    try {
      rawSize = JSON.parse(rawSize)
    } catch {
      rawSize = {}
    }
  }
  const size = {}
  for (const k of ['w', 'd', 'h']) {
    const v = Number(rawSize?.[k])
    if (v > 0 && v < 200) size[k] = v
  }
  try {
    const job = startJob({ prompt, images, name: clean(body.name, ''), category: clean(body.category, 'Jana AI', 40), size })
    res.json({ job })
  } catch (e) {
    res.status(429).json({ error: e.message })
  }
})

app.get('/api/codex/jobs/:id', (req, res) => {
  const job = getJob(req.params.id)
  if (!job) return res.status(404).json({ error: 'Tugasan tidak dijumpai' })
  res.json({ job })
})

app.post('/api/codex/jobs/:id/cancel', (req, res) => {
  res.json({ ok: cancelJob(req.params.id) })
})

app.use('/files', express.static(MODELS_DIR, { maxAge: '1h', fallthrough: false }))

// Mod produksi: hidangkan aplikasi web yang telah dibina (npm run build).
const DIST = path.join(ROOT, 'dist')
if (fssync.existsSync(DIST)) {
  app.use(express.static(DIST))
  app.get(/^\/(?!api|files).*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')))
}

app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Ralat pelayan' })
})

app.listen(PORT, HOST, () => {
  console.log(`TawaiEvent API: http://${HOST}:${PORT}`)
  codexStatus().then((s) =>
    console.log(s.available ? `Codex CLI: ${s.mock ? 'MOD DEMO (CODEX_MOCK=1)' : s.version}` : `Codex CLI: tidak tersedia (${s.error}). Penjanaan AI dimatikan.`)
  )
})
