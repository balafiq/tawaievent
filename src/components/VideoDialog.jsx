// Dialog rakam video pelan: pilih gaya kamera, tempoh, bentuk & kualiti → rakam → tonton, simpan atau kongsi.
import { useMemo, useState } from 'react'
import { useStore } from '../store.js'
import { isMobileNow } from '../useMobile.js'
import { useVideo, videoSupport, startRecording, stopRecording, VIDEO_STYLES, VIDEO_SHAPES } from '../video.js'

const safeName = (s) => (s || 'pelan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'pelan'

function RecordingBar() {
  const { mode, progress, elapsed, total } = useVideo()
  const live = mode === 'live'
  const pct = live ? elapsed / total : progress
  return (
    <div className="rec-bar" role="status">
      <span className="rec-dot" /> {live ? `Merakam ${elapsed}/${total}s` : `Merender video ${Math.round(progress * 100)}%`}
      <div className="rec-progress">
        <div style={{ width: `${pct * 100}%` }} />
      </div>
      {live && <button onClick={() => stopRecording()}>Henti</button>}
      <button onClick={() => stopRecording({ cancel: true })}>Batal</button>
    </div>
  )
}

export default function VideoDialog() {
  const phase = useVideo((s) => s.phase)
  const { url, blob, ext } = useVideo()
  const planName = useStore((s) => s.plan.name)
  const itemCount = useStore((s) => s.plan.items.length)
  const support = useMemo(videoSupport, [])
  const [style, setStyle] = useState('orbit')
  const [seconds, setSeconds] = useState(15)
  const [shape, setShape] = useState(isMobileNow() ? 'port' : 'land')
  const [quality, setQuality] = useState(isMobileNow() ? 720 : 1080)
  const [error, setError] = useState(null)
  const close = () => {
    useStore.getState().openDialog(null)
    if (phase === 'done') useVideo.setState({ phase: 'idle' })
  }

  if (phase === 'recording') return <RecordingBar />

  const fileName = `${safeName(planName)} - video.${ext}`
  const file = blob && new File([blob], fileName, { type: blob.type })
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

  const start = async () => {
    setError(null)
    try {
      await startRecording({ style, seconds, quality, shape })
    } catch (e) {
      setError(e.message)
    }
  }
  const save = () => {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
  }
  const share = async () => {
    try {
      await navigator.share({ files: [file], title: planName })
    } catch (e) {
      if (e.name !== 'AbortError') setError('Gagal kongsi: ' + e.message)
    }
  }

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal video-modal" role="dialog" aria-label="Rakam video pelan">
        <header>
          <h2>🎥 Rakam Video Pelan</h2>
          <button type="button" className="x" onClick={close} aria-label="Tutup">
            ×
          </button>
        </header>

        {phase === 'done' && url ? (
          <>
            <video className="video-preview" src={url} controls autoPlay muted playsInline loop />
            <p className="muted">
              {fileName} · {(blob.size / 1048576).toFixed(1)} MB
              {ext === 'webm' && ' · Format WebM: jika WhatsApp/telefon tak dapat buka, rakam guna Safari atau Chrome terkini (MP4).'}
            </p>
            {error && <div className="error">{error}</div>}
            <footer>
              <button className="btn" onClick={() => useVideo.setState({ phase: 'idle' })}>
                Rakam lagi
              </button>
              {canShare && (
                <button className="btn" onClick={share}>
                  📤 Kongsi
                </button>
              )}
              <button className="btn primary" onClick={save}>
                ⬇ Simpan video
              </button>
            </footer>
          </>
        ) : (
          <>
            {!support && <div className="error">Pelayar ini tidak menyokong rakaman video. Guna rakam skrin telefon sebagai ganti.</div>}
            {!itemCount && <p className="muted">Pelan masih kosong — tambah barang dahulu supaya video lebih menarik.</p>}

            <h4 className="sub">Gaya kamera</h4>
            <div className="opt-list">
              {VIDEO_STYLES.map((s) => (
                <button key={s.id} className={'opt' + (style === s.id ? ' on' : '')} onClick={() => setStyle(s.id)}>
                  <b>{s.label}</b>
                  <span>{s.hint}</span>
                </button>
              ))}
            </div>

            <div className="row2">
              <label className="field">
                <span>Tempoh</span>
                <select value={seconds} onChange={(e) => setSeconds(+e.target.value)}>
                  {[8, 15, 20, 30].map((s) => (
                    <option key={s} value={s}>
                      {s} saat
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Kualiti</span>
                <select value={quality} onChange={(e) => setQuality(+e.target.value)}>
                  <option value={720}>HD 720p (lebih ringan)</option>
                  <option value={1080}>Full HD 1080p</option>
                </select>
              </label>
            </div>
            <label className="field">
              <span>Bentuk video</span>
              <div className="seg">
                {VIDEO_SHAPES.map((s) => (
                  <button key={s.id} type="button" className={shape === s.id ? 'on' : ''} onClick={() => setShape(s.id)} title={s.hint}>
                    {s.label}
                  </button>
                ))}
              </div>
            </label>
            <p className="muted">
              Video di-render terus daripada paparan 3D (tanpa butang & menu), 30 bingkai sesaat. Ikut tetapan semasa — contohnya tekan “Bumbung” dahulu untuk sembunyikan bumbung khemah. Jangan tukar tab atau kunci skrin semasa video dijana.
            </p>
            {error && <div className="error">{error}</div>}
            <footer>
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button className="btn primary" disabled={!support} onClick={start}>
                ⏺ Mula rakam
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
