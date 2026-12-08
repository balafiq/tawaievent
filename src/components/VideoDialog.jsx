// Dialog rakam video pelan:
//  • Kamera automatik — pilih gaya (pusing 360°, turun dari atas, pandangan tetamu) & tempoh.
//  • Babak — simpan beberapa sudut kamera sendiri; video bergerak dari babak ke babak.
// Kemudian rakam → tonton, simpan atau kongsi.
import { useMemo, useState } from 'react'
import { create } from 'zustand'
import { useStore, SHOT_MOVES } from '../store.js'
import { isMobileNow } from '../useMobile.js'
import {
  useVideo,
  videoSupport,
  startRecording,
  stopRecording,
  previewShots,
  captureShot,
  addShotFromView,
  goToShot,
  shotsTimeline,
  SHOT_TRANSITION,
  VIDEO_STYLES,
  VIDEO_SHAPES
} from '../video.js'

const safeName = (s) => (s || 'pelan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'pelan'

// Tetapan kekal walaupun dialog ditutup (cth. semasa pengguna mengalih kamera untuk babak).
const usePrefs = create(() => ({
  tab: 'auto', // 'auto' | 'babak'
  style: 'orbit',
  seconds: 15,
  shape: isMobileNow() ? 'port' : 'land',
  quality: isMobileNow() ? 720 : 1080
}))
const setPref = (patch) => usePrefs.setState(patch)

function RecordingBar() {
  const { mode, progress, elapsed, total } = useVideo()
  const timed = mode === 'live' || mode === 'preview'
  const pct = timed ? elapsed / Math.max(1, total) : progress
  const label = mode === 'preview' ? `Pratonton ${elapsed}/${total}s` : mode === 'live' ? `Merakam ${elapsed}/${total}s` : `Merender video ${Math.round(progress * 100)}%`
  return (
    <div className="rec-bar" role="status">
      <span className={'rec-dot' + (mode === 'preview' ? ' play' : '')} /> {label}
      <div className="rec-progress">
        <div style={{ width: `${pct * 100}%` }} />
      </div>
      {mode === 'preview' ? (
        <button onClick={() => stopRecording()}>Henti</button>
      ) : (
        <>
          {mode === 'live' && <button onClick={() => stopRecording()}>Henti</button>}
          <button onClick={() => stopRecording({ cancel: true })}>Batal</button>
        </>
      )}
    </div>
  )
}

function ShotList() {
  const shots = useStore((s) => s.plan.shots)
  const view = useStore((s) => s.view)
  const st = useStore.getState()
  const close = () => st.openDialog(null)
  const update = (id, patch) => st.setShots((l) => l.map((b) => (b.id === id ? { ...b, ...patch } : b)))
  const move = (i, d) =>
    st.setShots((l) => {
      const c = [...l]
      ;[c[i], c[i + d]] = [c[i + d], c[i]]
      return c
    })
  const total = shotsTimeline(shots)?.total ?? 0

  return (
    <>
      <ol className="howto">
        <li>Tutup dialog ini, kemudian pusing/zum kamera ke sudut pertama (cth. pintu gerbang).</li>
        <li>
          Tekan <b>＋ Babak</b> di atas paparan 3D. Ulang untuk setiap sudut (khemah, pelamin, pentas…).
        </li>
        <li>Buka semula 🎥 Video → susun babak, pilih tempoh & gerakan → Rakam.</li>
      </ol>
      {shots.length === 0 ? (
        <div className="shot-empty">Belum ada babak.</div>
      ) : (
        <div className="shot-list">
          {shots.map((b, i) => (
            <div key={b.id} className="shot">
              <button
                className="shot-thumb"
                title="Lihat sudut ini"
                onClick={() => {
                  goToShot(b)
                  close()
                }}
              >
                {b.thumb ? <img src={b.thumb} alt="" /> : <span>🎬</span>}
                <i>{i + 1}</i>
              </button>
              <div className="shot-body">
                <input value={b.name} placeholder={`Babak ${i + 1}`} maxLength={60} onChange={(e) => update(b.id, { name: e.target.value })} />
                <div className="shot-opts">
                  <select value={b.hold} onChange={(e) => update(b.id, { hold: +e.target.value })} aria-label="Tempoh">
                    {[2, 3, 4, 5, 6, 8, 10, 15].map((s) => (
                      <option key={s} value={s}>
                        {s} s
                      </option>
                    ))}
                  </select>
                  <select value={b.move} onChange={(e) => update(b.id, { move: e.target.value })} aria-label="Gerakan">
                    {Object.entries(SHOT_MOVES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="shot-tools">
                <button disabled={i === 0} onClick={() => move(i, -1)} aria-label="Naik">
                  ↑
                </button>
                <button disabled={i === shots.length - 1} onClick={() => move(i, 1)} aria-label="Turun">
                  ↓
                </button>
                <button
                  title="Ganti dengan sudut kamera sekarang"
                  disabled={view !== '3d'}
                  onClick={() => {
                    try {
                      const { pos, target, thumb } = captureShot()
                      update(b.id, { pos, target, thumb })
                    } catch (e) {
                      st.notify(e.message, 'error')
                    }
                  }}
                >
                  ↻
                </button>
                <button className="danger" onClick={() => st.setShots((l) => l.filter((x) => x.id !== b.id))} aria-label="Padam babak">
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="shot-foot">
        <button className="btn" onClick={addShotFromView}>
          ＋ Tambah sudut sekarang
        </button>
        {shots.length > 0 && (
          <span className="muted">
            {shots.length} babak · {Math.round(total)} saat{shots.length > 1 ? ` (termasuk peralihan ${SHOT_TRANSITION}s)` : ''}
          </span>
        )}
      </div>
    </>
  )
}

export default function VideoDialog() {
  const phase = useVideo((s) => s.phase)
  const { url, blob, ext } = useVideo()
  const planName = useStore((s) => s.plan.name)
  const itemCount = useStore((s) => s.plan.items.length)
  const shotCount = useStore((s) => s.plan.shots.length)
  const support = useMemo(videoSupport, [])
  const { tab, style, seconds, shape, quality } = usePrefs()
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
      await startRecording({ style: tab === 'babak' ? 'babak' : style, seconds, quality, shape })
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

            <div className="seg video-tabs">
              <button type="button" className={tab === 'auto' ? 'on' : ''} onClick={() => setPref({ tab: 'auto' })}>
                Kamera automatik
              </button>
              <button type="button" className={tab === 'babak' ? 'on' : ''} onClick={() => setPref({ tab: 'babak' })}>
                🎬 Babak{shotCount ? ` (${shotCount})` : ''}
              </button>
            </div>

            {tab === 'auto' ? (
              <>
                <h4 className="sub">Gaya kamera</h4>
                <div className="opt-list">
                  {VIDEO_STYLES.map((s) => (
                    <button key={s.id} className={'opt' + (style === s.id ? ' on' : '')} onClick={() => setPref({ style: s.id })}>
                      <b>{s.label}</b>
                      <span>{s.hint}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <ShotList />
            )}

            <div className="row2">
              {tab === 'auto' && (
                <label className="field">
                  <span>Tempoh</span>
                  <select value={seconds} onChange={(e) => setPref({ seconds: +e.target.value })}>
                    {[8, 15, 20, 30].map((s) => (
                      <option key={s} value={s}>
                        {s} saat
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                <span>Kualiti</span>
                <select value={quality} onChange={(e) => setPref({ quality: +e.target.value })}>
                  <option value={720}>HD 720p (lebih ringan)</option>
                  <option value={1080}>Full HD 1080p</option>
                </select>
              </label>
            </div>
            <label className="field">
              <span>Bentuk video</span>
              <div className="seg">
                {VIDEO_SHAPES.map((s) => (
                  <button key={s.id} type="button" className={shape === s.id ? 'on' : ''} onClick={() => setPref({ shape: s.id })} title={s.hint}>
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
              {tab === 'babak' && (
                <button
                  className="btn"
                  disabled={!shotCount}
                  onClick={() => {
                    setError(null)
                    previewShots()
                  }}
                >
                  ▶ Pratonton
                </button>
              )}
              <button className="btn primary" disabled={!support || (tab === 'babak' && !shotCount)} onClick={start}>
                ⏺ {tab === 'babak' ? 'Rakam babak' : 'Mula rakam'}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
