// Dialog "Jana 3D dengan Codex": hantar penerangan ke Codex CLI (melalui pelayan),
// pantau kemajuan, kemudian tambah model yang dijana ke pelan.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { useStore } from '../store.js'
import { CATEGORIES, libTypeId } from '../catalog/index.js'
import { useThumbs, requestThumb } from '../catalog/thumbnails.js'
import { api, refreshLibrary } from '../api.js'
import { addAtViewCenter } from './Scene.jsx'

// Tugasan berjalan disimpan di luar dialog supaya pemantauan diteruskan walaupun dialog ditutup.
export const useJobs = create(() => ({ jobs: {}, current: null }))

const timers = {}
function poll(id) {
  clearTimeout(timers[id])
  timers[id] = setTimeout(async () => {
    try {
      const job = await api.job(id)
      useJobs.setState((s) => ({ jobs: { ...s.jobs, [id]: { ...job, refPreview: s.jobs[id]?.refPreview } } }))
      if (job.status === 'running') return poll(id)
      if (job.status === 'done') {
        await refreshLibrary()
        useStore.getState().notify(`Codex siap menjana "${job.entry?.name}"`)
      } else useStore.getState().notify('Penjanaan Codex gagal: ' + job.error, 'error')
    } catch (e) {
      useJobs.setState((s) => ({ jobs: { ...s.jobs, [id]: { ...s.jobs[id], status: 'error', error: e.message } } }))
    }
  }, 1500)
}

const EXAMPLES = [
  'Khemah kanopi 3x3 meter warna merah putih berjalur dengan bendera kecil di puncak',
  'Pelamin moden tema hijau sage dengan gerbang bulat, bunga putih dan dua kerusi raja',
  'Booth pameran 3x3 m dengan kaunter, dinding belakang biru dan papan tanda',
  'Gerai makanan kayu gaya kampung dengan bumbung atap nipah',
  'Lampu tiang taman hiasan setinggi 2.5 meter dengan lampu bulat'
]

/** Kecilkan gambar (maks 1600 px, JPEG) sebelum dihantar ke Codex. */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k)
      c.height = Math.round(img.naturalHeight * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      c.toBlob((b) => (b ? resolve({ blob: b, url: URL.createObjectURL(b), name: file.name }) : reject(new Error('Gagal memproses gambar'))), 'image/jpeg', 0.88)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`"${file.name}" bukan gambar yang boleh dibaca`))
    }
    img.src = url
  })
}

function JobView({ job }) {
  const logRef = useRef()
  const type = job.entry ? libTypeId(job.entry) : null
  const thumb = useThumbs((s) => (type ? s[type] : null))
  const library = useStore((s) => s.library)
  useEffect(() => {
    if (type && library.some((e) => e.id === job.entry.id)) requestThumb(type)
  }, [type, library, job.entry])
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [job.log])
  const elapsed = Math.round(((job.finishedAt ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(job.startedAt)) / 1000)
  return (
    <div className="job">
      <div className={'job-status ' + job.status}>
        {job.status === 'running' && <span className="spinner" />}
        {job.status === 'running' ? `Codex sedang menjana… (${elapsed}s)` : job.status === 'done' ? `Siap dalam ${elapsed}s` : 'Gagal'}
        {job.status === 'running' && (
          <button className="link" onClick={() => api.cancelJob(job.id)}>
            batal
          </button>
        )}
      </div>
      {job.refPreview && job.status !== 'done' && <img className="job-ref" src={job.refPreview} alt="gambar rujukan" />}
      {job.prompt && job.prompt !== '(daripada gambar)' && <div className="job-prompt">“{job.prompt}”</div>}
      {job.error && <div className="error">{job.error}</div>}
      {job.status === 'done' && job.entry && (
        <div className="job-result">
          {(job.refPreview || job.entry?.refUrl) && (
            <figure>
              <img src={job.refPreview || job.entry.refUrl} alt="gambar rujukan" />
              <figcaption>Gambar</figcaption>
            </figure>
          )}
          <figure>
            {thumb && thumb !== 'error' ? <img src={thumb} alt="" /> : <div className="thumb-ph" />}
            <figcaption>Model 3D</figcaption>
          </figure>
          <div>
            <b>{job.entry.name}</b>
            <small>{job.entry.parts} bahagian · disimpan dalam Koleksi Saya</small>
            <button
              className="btn primary"
              onClick={() => {
                addAtViewCenter(type)
                useStore.getState().openDialog(null)
              }}
            >
              + Tambah ke pelan
            </button>
          </div>
        </div>
      )}
      <pre className="log" ref={logRef}>
        {job.log?.join('\n') || '…'}
      </pre>
    </div>
  )
}

export default function GenerateDialog() {
  const close = () => useStore.getState().openDialog(null)
  const [status, setStatus] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Jana AI')
  const [size, setSize] = useState({ w: '', d: '', h: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [images, setImages] = useState([]) // [{ blob, url, name }]
  const current = useJobs((s) => (s.current ? s.jobs[s.current] : null))
  const [, tick] = useState(0)

  useEffect(() => {
    api.codexStatus().then(setStatus, (e) => setStatus({ available: false, error: e.message, offline: true }))
  }, [])
  useEffect(() => {
    if (current?.status !== 'running') return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [current?.status])

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const job = await api.generate({ prompt, name, category, size }, images.map((i) => i.blob))
      if (images[0]) job.refPreview = images[0].url
      useJobs.setState((s) => ({ jobs: { ...s.jobs, [job.id]: job }, current: job.id }))
      setImages([])
      poll(job.id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const addImages = async (files) => {
    setError(null)
    const list = [...(files || [])].filter((f) => f.type.startsWith('image/')).slice(0, 3 - images.length)
    try {
      const done = await Promise.all(list.map(shrinkImage))
      setImages((cur) => [...cur, ...done].slice(0, 3))
    } catch (e) {
      setError(e.message)
    }
  }

  const ready = status?.available
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal wide">
        <header>
          <h2>✨ Jana Model 3D dengan Codex CLI</h2>
          <button className="x" onClick={close}>
            ×
          </button>
        </header>

        <div className={'codex-status ' + (ready ? 'ok' : 'bad')}>
          {!status && 'Menyemak Codex CLI…'}
          {status && ready && (status.mock ? '● Mod demo (CODEX_MOCK=1) — model contoh, bukan AI sebenar' : `● Codex CLI sedia: ${status.version}`)}
          {status && !ready && (
            <div>
              <b>● Codex CLI tidak tersedia</b> {status.offline ? '(pelayan TawaiEvent tidak dapat dihubungi)' : `(${status.error})`}
              <ol>
                <li>
                  Pasang: <code>npm i -g @openai/codex</code>
                </li>
                <li>
                  Log masuk: <code>codex login</code> (atau tetapkan <code>OPENAI_API_KEY</code>)
                </li>
                <li>
                  Mulakan semula pelayan: <code>npm run dev</code>
                </li>
              </ol>
            </div>
          )}
        </div>

        {current ? (
          <>
            <JobView job={current} />
            <footer>
              <button className="btn" onClick={() => useJobs.setState({ current: null })}>
                Jana model lain
              </button>
              <button className="btn primary" onClick={close}>
                {current.status === 'running' ? 'Sembunyi (teruskan di latar)' : 'Tutup'}
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="field">
              <span>Gambar rujukan (pilihan) — Codex akan meniru bentuk & warna barang dalam gambar</span>
              <div className="ref-row">
                {images.map((im, i) => (
                  <div key={im.url} className="ref-thumb">
                    <img src={im.url} alt={im.name} />
                    <button aria-label="Buang gambar" onClick={() => setImages(images.filter((_, j) => j !== i))}>
                      ×
                    </button>
                  </div>
                ))}
                {images.length < 3 && (
                  <label className="ref-add" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), addImages(e.dataTransfer.files))}>
                    <input type="file" accept="image/*" multiple hidden onChange={(e) => (addImages(e.target.files), (e.target.value = ''))} />
                    <span>📷</span>
                    {images.length ? 'Tambah sudut lain' : 'Ambil / pilih gambar'}
                  </label>
                )}
              </div>
            </div>
            <label className="field">
              <span>{images.length ? 'Penerangan tambahan (pilihan)' : 'Terangkan barang yang ingin dijana'}</span>
              <textarea
                rows={images.length ? 2 : 4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={images.length ? 'cth: khemah piramid 20x20 kaki, warna putih, tiang aluminium' : 'cth: Khemah kanopi 3x3 meter warna merah putih dengan langsir berkelok'}
              />
            </label>
            {!images.length && <div className="chips">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => setPrompt(ex)}>
                  {ex}
                </button>
              ))}
            </div>}
            <div className="row2">
              <label className="field">
                <span>Nama (pilihan)</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Auto" />
              </label>
              <label className="field">
                <span>Kategori</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {['Jana AI', ...CATEGORIES].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="row3">
              {[
                ['w', 'Lebar (m)'],
                ['d', 'Dalam (m)'],
                ['h', 'Tinggi (m)']
              ].map(([k, l]) => (
                <label key={k} className="field">
                  <span>{l}</span>
                  <input type="number" min={0} step={0.1} placeholder="auto" value={size[k]} onChange={(e) => setSize({ ...size, [k]: e.target.value })} />
                </label>
              ))}
            </div>
            <p className="muted">
              Pelayan menjalankan <code>codex exec</code> dalam folder kerja terasing. Codex menulis fail <code>model.json</code> (bentuk 3D asas dalam meter) yang kemudian disahkan dan disimpan ke Koleksi Saya. Dengan gambar, Codex melihat gambar itu dan membina semula barang tersebut daripada bentuk asas. Biasanya mengambil masa 1–5 minit.
            </p>
            {error && <div className="error">{error}</div>}
            <footer>
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button className="btn primary" disabled={!ready || (!prompt.trim() && !images.length) || busy} onClick={submit}>
                {busy ? 'Menghantar…' : 'Jana Model 3D'}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
