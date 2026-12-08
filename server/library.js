// Penyimpanan koleksi model 3D pengguna (fail + library.json) dalam folder data/.
import fs from 'node:fs/promises'
import fssync from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'))
export const MODELS_DIR = path.join(DATA_DIR, 'models')
export const JOBS_DIR = path.join(DATA_DIR, 'jobs')
const LIB_FILE = path.join(DATA_DIR, 'library.json')

for (const d of [DATA_DIR, MODELS_DIR, JOBS_DIR]) fssync.mkdirSync(d, { recursive: true })

export const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12)

let cache = null
let writing = Promise.resolve()

export async function readLibrary() {
  if (cache) return cache
  try {
    const raw = JSON.parse(await fs.readFile(LIB_FILE, 'utf8'))
    cache = Array.isArray(raw.items) ? raw.items : []
  } catch {
    cache = []
  }
  return cache
}

async function persist() {
  const items = cache
  writing = writing.then(async () => {
    const tmp = LIB_FILE + '.tmp'
    await fs.writeFile(tmp, JSON.stringify({ version: 1, items }, null, 2))
    await fs.rename(tmp, LIB_FILE)
  })
  return writing
}

export async function addEntry(entry) {
  const items = await readLibrary()
  items.unshift(entry)
  await persist()
  return entry
}

export async function updateEntry(id, patch) {
  const items = await readLibrary()
  const e = items.find((x) => x.id === id)
  if (!e) return null
  Object.assign(e, patch, { updatedAt: new Date().toISOString() })
  await persist()
  return e
}

export async function removeEntry(id) {
  const items = await readLibrary()
  const idx = items.findIndex((x) => x.id === id)
  if (idx < 0) return false
  const [e] = items.splice(idx, 1)
  await persist()
  if (e.file) await fs.rm(path.join(MODELS_DIR, path.basename(e.file)), { force: true })
  if (e.refImage) await fs.rm(path.join(MODELS_DIR, path.basename(e.refImage)), { force: true })
  return true
}

export function publicEntry(e) {
  return {
    ...e,
    url: `/files/${encodeURIComponent(path.basename(e.file))}`,
    refUrl: e.refImage ? `/files/${encodeURIComponent(path.basename(e.refImage))}` : undefined
  }
}
