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
      useJobs.setState((s) => ({ jobs: { ...s.jobs, [id]: job } }))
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
      <div className="job-prompt">“{job.prompt}”</div>
      {job.error && <div className="error">{job.error}</div>}
      {job.status === 'done' && job.entry && (
        <div className="job-result">
          {thumb && thumb !== 'error' ? <img src={thumb} alt="" /> : <div className="thumb-ph" />}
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
      const job = await api.generate({ prompt, name, category, size })
      useJobs.setState((s) => ({ jobs: { ...s.jobs, [job.id]: job }, current: job.id }))
      poll(job.id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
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
            <label className="field">
              <span>Terangkan barang yang ingin dijana</span>
              <textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="cth: Khemah kanopi 3x3 meter warna merah putih dengan langsir berkelok" />
            </label>
            <div className="chips">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="chip" onClick={() => setPrompt(ex)}>
                  {ex}
                </button>
              ))}
            </div>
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
              Pelayan menjalankan <code>codex exec</code> dalam folder kerja terasing. Codex menulis fail <code>model.json</code> (bentuk 3D asas dalam meter) yang kemudian disahkan dan disimpan ke Koleksi Saya. Biasanya mengambil masa 1–5 minit.
            </p>
            {error && <div className="error">{error}</div>}
            <footer>
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button className="btn primary" disabled={!ready || !prompt.trim() || busy} onClick={submit}>
                {busy ? 'Menghantar…' : 'Jana Model 3D'}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
