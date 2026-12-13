// Bar atas: nama pelan, paparan 2D/3D, buat asal/semula, simpan/buka, eksport.
import { useRef } from 'react'
import { useStore } from '../store.js'
import { sceneApi } from './Scene.jsx'
import { useJobs } from './GenerateDialog.jsx'

function download(href, filename) {
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  a.click()
}

const safeName = (s) => (s || 'pelan').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'pelan'

export default function Toolbar() {
  const plan = useStore((s) => s.plan)
  const venue = plan.venue
  const view = useStore((s) => s.view)
  const showRoofs = useStore((s) => s.showRoofs)
  const showLabels = useStore((s) => s.showLabels)
  const snap = useStore((s) => s.snap)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const st = useStore.getState()
  const fileRef = useRef()
  const running = useJobs((s) => Object.values(s.jobs).filter((j) => j.status === 'running').length)

  const savePlan = () => {
    const blob = new Blob([JSON.stringify({ app: 'tawaievent', version: 1, savedAt: new Date().toISOString(), ...plan }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    download(url, `${safeName(plan.name)}.tawai.json`)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const openPlan = async (file) => {
    try {
      const data = JSON.parse(await file.text())
      st.setPlan(data)
      st.resetCamera()
      st.notify(`Pelan "${data.name || file.name}" dibuka`)
    } catch {
      st.notify('Fail pelan tidak sah', 'error')
    }
  }
  const screenshot = () => {
    st.select(null)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!sceneApi.gl) return
        download(sceneApi.gl.domElement.toDataURL('image/png'), `${safeName(plan.name)} - ${view.toUpperCase()}.png`)
      })
    )
  }
  const exportGlb = async () => {
    st.select(null)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    try {
      const glb = await new GLTFExporter().parseAsync(sceneApi.items, { binary: true, onlyVisible: true })
      const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }))
      download(url, `${safeName(plan.name)}.glb`)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      st.notify('Gagal eksport GLB: ' + e.message, 'error')
    }
  }

  return (
    <header className="toolbar">
      <div className="brand">
        <img src="favicon.svg" alt="" />
        <span>
          Tawai<b>Event</b>
        </span>
      </div>
      <input className="plan-name" value={plan.name} onChange={(e) => st.setPlanName(e.target.value)} title="Nama pelan" />

      <div className="seg">
        <button className={view === '2d' ? 'on' : ''} onClick={() => st.setView('2d')} title="Pelan atas (2D)">
          Pelan 2D
        </button>
        <button className={view === '3d' ? 'on' : ''} onClick={() => st.setView('3d')} title="Paparan 3D">
          3D
        </button>
      </div>

      <button className="venue-btn" onClick={() => st.openDialog('venue')} title="Tetapkan saiz tapak">
        📐 Tapak {+venue.width.toFixed(1)}×{+venue.depth.toFixed(1)} m
      </button>

      <div className="tb-group">
        <button className="icon" disabled={!canUndo} onClick={st.undo} title="Buat asal (Ctrl+Z)">↶</button>
        <button className="icon" disabled={!canRedo} onClick={st.redo} title="Buat semula (Ctrl+Y)">↷</button>
        <button className={'toggle' + (showRoofs ? ' on' : '')} onClick={st.toggleRoofs} title="Tunjuk/sembunyi bumbung khemah (B)">
          {showRoofs ? '⛺ Bumbung' : '⬚ Bumbung'}
        </button>
        <button className={'toggle' + (showLabels ? ' on' : '')} onClick={st.toggleLabels} title="Tunjuk/sembunyi nama barang (N)">
          🏷 Nama
        </button>
        <button className={'toggle' + (snap ? ' on' : '')} onClick={st.toggleSnap} title="Snap ke grid 0.5 m & putaran 15°">
          ⌗ Snap
        </button>
        <button className="icon" onClick={st.resetCamera} title="Pusatkan paparan">⌖</button>
      </div>

      <div className="spacer" />
      {running > 0 && (
        <button className="job-pill" onClick={() => st.openDialog('generate')}>
          <span className="spinner" /> Codex sedang menjana ({running})
        </button>
      )}

      <div className="tb-group">
        <button
          onClick={async () => {
            if (plan.items.length && !(await st.ask('Mula pelan baharu? Pelan semasa boleh dipulihkan dengan Buat Asal.', 'Mula baharu'))) return
            st.resetPlan()
            st.resetCamera()
            st.openDialog('venue-new')
          }}
        >
          Baharu
        </button>
        <button onClick={() => fileRef.current.click()}>Buka</button>
        <button onClick={savePlan}>Simpan</button>
        <button onClick={screenshot}>🖼 PNG</button>
        <button onClick={() => st.openDialog('video')} title="Rakam video pusingan 3D pelan">🎥 Video</button>
        <button onClick={exportGlb} title="Eksport keseluruhan susun atur sebagai model 3D">⬇ GLB</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files[0]
          e.target.value = ''
          if (f) openPlan(f)
        }}
      />
    </header>
  )
}
