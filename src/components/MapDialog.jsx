// Guna tapak sebenar: muat naik screenshot Google Maps (satelit) atau pelan tapak, kemudian
// tetapkan skala dengan menanda dua titik yang jaraknya diketahui. Imej menjadi lapisan lantai berskala.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store.js'

const FT = 0.3048
const MAX_PX = 2048

/** Kecilkan imej (maks 2048 px) dan tukar ke JPEG data URL supaya pelan kekal ringan. */
function loadAndShrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, MAX_PX / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.round(img.naturalWidth * k)
      const h = Math.round(img.naturalHeight * k)
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d').drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      resolve({ src: c.toDataURL('image/jpeg', 0.85), w, h })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Fail bukan imej yang boleh dibaca (guna PNG atau JPG).'))
    }
    img.src = url
  })
}

export default function MapDialog() {
  const close = () => useStore.getState().openDialog(null)
  const existing = useStore((s) => s.plan.underlay)
  const [img, setImg] = useState(null) // { src, w, h, name }
  const [pts, setPts] = useState([])
  const [dist, setDist] = useState('')
  const [unit, setUnit] = useState('m')
  const [fitVenue, setFitVenue] = useState(true)
  const [error, setError] = useState(null)
  const boxRef = useRef()

  useEffect(() => {
    // kalibrasi semula imej sedia ada
    if (existing?.src && !img) {
      const i = new Image()
      i.onload = () => setImg({ src: existing.src, w: i.naturalWidth, h: i.naturalHeight, name: existing.name })
      i.src = existing.src
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pick = async (file) => {
    if (!file) return
    setError(null)
    try {
      const r = await loadAndShrink(file)
      setImg({ ...r, name: file.name })
      setPts([])
    } catch (e) {
      setError(e.message)
    }
  }

  const onTap = (e) => {
    const r = boxRef.current.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * img.w
    const y = ((e.clientY - r.top) / r.height) * img.h
    setPts((p) => (p.length >= 2 ? [{ x, y }] : [...p, { x, y }]))
  }

  const px = pts.length === 2 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0
  const meters = (parseFloat(dist) || 0) * (unit === 'ft' ? FT : 1)
  const mpp = px > 3 && meters > 0 ? meters / px : 0
  const realW = img ? img.w * mpp : 0
  const realD = img ? img.h * mpp : 0
  const valid = mpp > 0 && realW >= 2 && realW <= 2000 && realD <= 2000

  const save = () => {
    if (!valid) return
    const st = useStore.getState()
    st.record()
    st.setUnderlay({ src: img.src, w: +realW.toFixed(2), d: +realD.toFixed(2), x: 0, z: 0, rot: existing?.rot || 0, opacity: existing?.opacity || 1, visible: true, name: img.name || '' }, { record: false })
    if (fitVenue) st.setVenue({ width: +Math.min(500, Math.max(5, realW)).toFixed(1), depth: +Math.min(500, Math.max(5, realD)).toFixed(1) }, { record: false })
    st.setView('2d')
    st.resetCamera()
    st.notify(`Peta tapak diletak: ${realW.toFixed(1)} × ${realD.toFixed(1)} m`)
    close()
  }

  const pct = (p) => ({ left: `${(p.x / img.w) * 100}%`, top: `${(p.y / img.h) * 100}%` })

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal wide">
        <header>
          <h2>🗺 Guna Tapak Sebenar</h2>
          <button className="x" onClick={close} aria-label="Tutup">
            ×
          </button>
        </header>

        {!img ? (
          <>
            <ol className="steps">
              <li>
                Buka <b>Google Maps</b>, tukar ke paparan <b>Satelit</b>, dan zum ke lokasi majlis.
              </li>
              <li>
                Tekan lama (telefon) atau klik kanan (komputer) satu titik → <b>Ukur jarak</b>, kemudian tanda titik kedua — contohnya sepanjang tepi padang atau bangunan. Ingat jaraknya.
              </li>
              <li>
                Ambil <b>screenshot</b>, kemudian muat naik di bawah. Pelan tapak daripada arkitek/pengurus dewan (PNG/JPG) juga boleh.
              </li>
            </ol>
            <label className="dropzone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), pick(e.dataTransfer.files[0]))}>
              <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0])} />
              <span className="dz-icon">🗺</span>
              <span>Pilih screenshot peta / pelan tapak</span>
            </label>
          </>
        ) : (
          <>
            <p className="muted">
              {pts.length < 2 ? (
                <>
                  <b>Ketik dua titik</b> pada imej yang jaraknya anda tahu (cth. dua hujung garisan "Ukur jarak", atau hujung bar skala peta). Titik {pts.length + 1} daripada 2.
                </>
              ) : (
                <>Masukkan jarak sebenar antara dua titik itu. Ketik lagi untuk tanda semula.</>
              )}
            </p>
            <div className="calib" ref={boxRef} onClick={onTap} style={{ aspectRatio: `${img.w} / ${img.h}` }}>
              <img src={img.src} alt="peta tapak" draggable={false} />
              {pts.length === 2 && (
                <svg viewBox={`0 0 ${img.w} ${img.h}`} preserveAspectRatio="none">
                  <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} stroke="#f59e0b" strokeWidth={Math.max(2, img.w / 300)} strokeDasharray={`${img.w / 80} ${img.w / 160}`} />
                </svg>
              )}
              {pts.map((p, i) => (
                <span key={i} className="calib-pt" style={pct(p)}>
                  {i === 0 ? 'A' : 'B'}
                </span>
              ))}
            </div>
            <div className="calib-row">
              <label className="field">
                <span>Jarak A → B</span>
                <div className="input-suffix">
                  <input type="number" inputMode="decimal" min={0} step="any" placeholder="cth: 45" value={dist} onChange={(e) => setDist(e.target.value)} disabled={pts.length < 2} />
                  <em>{unit === 'ft' ? 'kaki' : 'm'}</em>
                </div>
              </label>
              <div className="seg unit-seg">
                <button className={unit === 'm' ? 'on' : ''} onClick={() => setUnit('m')}>
                  Meter
                </button>
                <button className={unit === 'ft' ? 'on' : ''} onClick={() => setUnit('ft')}>
                  Kaki
                </button>
              </div>
              <button className="btn" onClick={() => (setImg(null), setPts([]))}>
                Tukar imej
              </button>
            </div>
            {valid && (
              <div className="dims">
                Skala: 1 piksel = {(mpp * 100).toFixed(1)} cm · Liputan imej: <b>{realW.toFixed(1)} × {realD.toFixed(1)} m</b> ({Math.round(realW / FT)} × {Math.round(realD / FT)} kaki)
                {(realW > 500 || realD > 500) && <div className="warn">⚠ Imej lebih besar daripada had tapak 500 m — tapak akan dihadkan.</div>}
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={fitVenue} onChange={(e) => setFitVenue(e.target.checked)} /> Jadikan saiz tapak sama dengan liputan imej
            </label>
          </>
        )}

        {error && <div className="error">{error}</div>}
        <p className="fine">Imej disimpan dalam pelan anda sahaja. Kekalkan tanda "Google" pada screenshot dan gunakannya untuk perancangan, mengikut terma Google Maps.</p>
        <footer>
          {existing && (
            <button
              className="btn danger"
              onClick={() => {
                useStore.getState().setUnderlay(null)
                close()
              }}
            >
              Buang peta
            </button>
          )}
          <button className="btn" onClick={close}>
            Batal
          </button>
          <button className="btn primary" disabled={!valid} onClick={save}>
            Guna peta ini
          </button>
        </footer>
      </div>
    </div>
  )
}
