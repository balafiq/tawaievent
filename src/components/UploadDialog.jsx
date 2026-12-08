// Dialog muat naik model 3D (GLB/GLTF/OBJ/STL/JSON spec) ke koleksi untuk kegunaan akan datang.
import { useState } from 'react'
import { useStore } from '../store.js'
import { CATEGORIES, FORMATS, formatOf, loadObjectFromFile, measure, libTypeId } from '../catalog/index.js'
import { renderThumbnail } from '../catalog/thumbnails.js'
import { api, refreshLibrary } from '../api.js'
import { addAtViewCenter } from './Scene.jsx'

const UNITS = [
  { id: 'm', label: 'Meter', f: 1 },
  { id: 'cm', label: 'Sentimeter', f: 0.01 },
  { id: 'mm', label: 'Milimeter', f: 0.001 },
  { id: 'in', label: 'Inci', f: 0.0254 },
  { id: 'ft', label: 'Kaki', f: 0.3048 },
  { id: 'fit', label: 'Ikut lebar sebenar…', f: null }
]

function guessUnit(dims) {
  const m = Math.max(dims.w, dims.h, dims.d)
  if (m > 300) return 'mm'
  if (m > 40) return 'cm'
  return 'm'
}

export default function UploadDialog() {
  const close = () => useStore.getState().openDialog(null)
  const notify = useStore((s) => s.notify)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [dims, setDims] = useState(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Koleksi Saya')
  const [unit, setUnit] = useState('m')
  const [fitWidth, setFitWidth] = useState(3)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)
  const [addNow, setAddNow] = useState(true)

  const pick = async (f) => {
    if (!f) return
    setError(null)
    setPreview(null)
    setDims(null)
    const fmt = formatOf(f.name)
    if (!FORMATS.includes(fmt)) return setError(`Format .${fmt} tidak disokong. Guna: ${FORMATS.join(', ')}`)
    setFile(f)
    setName(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
    try {
      const obj = await loadObjectFromFile(f)
      const m = measure(obj)
      setDims({ w: m.w, h: m.h, d: m.d })
      setUnit(fmt === 'json' ? 'm' : guessUnit(m))
      setFitWidth(+Math.min(20, Math.max(0.3, m.w > 40 ? m.w / 100 : m.w)).toFixed(2))
      setPreview(renderThumbnail(obj))
    } catch (e) {
      setError('Fail tidak dapat dibaca: ' + e.message + (fmt === 'gltf' ? ' (fail .gltf mesti mempunyai tekstur/bin terbenam — guna .glb jika boleh)' : ''))
    }
  }

  const scale = (() => {
    const u = UNITS.find((x) => x.id === unit)
    if (u.f) return u.f
    return dims?.w ? fitWidth / dims.w : 1
  })()

  const submit = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const item = await api.upload(file, { name, category, scale }, setProgress)
      await refreshLibrary()
      notify(`"${item.name}" disimpan ke Koleksi Saya`)
      if (addNow) addAtViewCenter(libTypeId(item))
      close()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !busy && close()}>
      <div className="modal">
        <header>
          <h2>Muat Naik Model 3D</h2>
          <button className="x" onClick={close} disabled={busy}>
            ×
          </button>
        </header>
        <p className="muted">Model disimpan dalam Koleksi Saya di pelayan dan boleh digunakan semula dalam semua pelan akan datang. Format: <b>GLB</b> (disyorkan), GLTF (terbenam), OBJ, STL, atau JSON spec TawaiEvent.</p>
        <label
          className={'dropzone' + (file ? ' has' : '')}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files[0])
          }}
        >
          <input type="file" accept={FORMATS.map((f) => '.' + f).join(',')} hidden onChange={(e) => pick(e.target.files[0])} />
          {preview ? <img src={preview} alt="pratonton" /> : <span className="dz-icon">⬆</span>}
          <span>{file ? file.name : 'Seret fail ke sini atau klik untuk pilih'}</span>
        </label>
        {dims && (
          <div className="dims">
            Saiz dalam fail: {dims.w.toFixed(2)} × {dims.d.toFixed(2)} × {dims.h.toFixed(2)} unit
            <br />
            Saiz sebenar: <b>{(dims.w * scale).toFixed(2)} m</b> lebar × <b>{(dims.d * scale).toFixed(2)} m</b> dalam × <b>{(dims.h * scale).toFixed(2)} m</b> tinggi
          </div>
        )}
        <div className="row2">
          <label className="field">
            <span>Nama</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Khemah Kanopi Merah" />
          </label>
          <label className="field">
            <span>Kategori</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {['Koleksi Saya', ...CATEGORIES].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Unit dalam fail</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value)}>
              {UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
          {unit === 'fit' && (
            <label className="field">
              <span>Lebar sebenar (m)</span>
              <input type="number" min={0.05} step={0.1} value={fitWidth} onChange={(e) => setFitWidth(Math.max(0.05, +e.target.value || 0.05))} />
            </label>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={addNow} onChange={(e) => setAddNow(e.target.checked)} /> Tambah terus ke pelan selepas muat naik
        </label>
        {error && <div className="error">{error}</div>}
        {busy && (
          <div className="progress">
            <div style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        <footer>
          <button className="btn" onClick={close} disabled={busy}>
            Batal
          </button>
          <button className="btn primary" disabled={!file || !dims || busy} onClick={submit}>
            {busy ? 'Memuat naik…' : 'Simpan ke Koleksi'}
          </button>
        </footer>
      </div>
    </div>
  )
}
