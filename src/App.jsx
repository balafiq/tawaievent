import { useEffect, useState } from 'react'
import { useStore } from './store.js'
import { refreshLibrary } from './api.js'
import { useMobile } from './useMobile.js'
import Toolbar from './components/Toolbar.jsx'
import Sidebar from './components/Sidebar.jsx'
import Scene, { itemsBox } from './components/Scene.jsx'
import Inspector from './components/Inspector.jsx'
import UploadDialog from './components/UploadDialog.jsx'
import GenerateDialog from './components/GenerateDialog.jsx'
import VenueDialog from './components/VenueDialog.jsx'
import MapDialog from './components/MapDialog.jsx'
import VideoDialog from './components/VideoDialog.jsx'
import ChatPanel, { useChat } from './components/ChatPanel.jsx'

/** Pintasan bila beberapa barang dipilih: semuanya bergerak/berputar/dipadam bersama. */
function multiKey(e, s, key, mod) {
  const group = s.plan.items.filter((i) => s.selectedIds.includes(i.id))
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    s.removeMany(group.map((i) => i.id))
  } else if (mod && key === 'd') {
    e.preventDefault()
    s.duplicateMany(group.map((i) => i.id))
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    const d = e.shiftKey ? 1 : 0.1
    const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0
    const dz = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0
    const update = {}
    for (const it of group) update[it.id] = { x: +(it.x + dx).toFixed(3), z: +(it.z + dz).toFixed(3) }
    s.updateMany(update)
  } else if (key === 'r' && !mod) {
    const deg = e.shiftKey ? -15 : 15
    const b = itemsBox(group)
    const a = (deg * Math.PI) / 180
    const update = {}
    for (const it of group) {
      const ux = it.x - b.cx
      const uz = it.z - b.cz
      update[it.id] = { x: +(b.cx + ux * Math.cos(a) + uz * Math.sin(a)).toFixed(3), z: +(b.cz - ux * Math.sin(a) + uz * Math.cos(a)).toFixed(3), rot: (((it.rot + deg) % 360) + 360) % 360 }
    }
    s.updateMany(update)
  }
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target
      if (t.closest?.('input, textarea, select, [contenteditable]')) return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const sel = s.plan.items.find((i) => i.id === s.selectedId)
      const key = e.key.toLowerCase()
      if (s.confirmBox) {
        if (e.key === 'Escape') s.answer(false)
        if (e.key === 'Enter') s.answer(true)
      } else if (mod && key === 'z') {
        e.preventDefault()
        e.shiftKey ? s.redo() : s.undo()
      } else if (mod && key === 'y') {
        e.preventDefault()
        s.redo()
      } else if (s.dialog) {
        if (e.key === 'Escape') s.openDialog(null)
      } else if (e.key === 'Escape') {
        s.select(null)
        if (s.multiMode) s.setMultiMode(false)
      } else if (mod && key === 'a') {
        e.preventDefault()
        s.selectMany(s.plan.items.map((i) => i.id))
      } else if (mod && key === 'g') {
        e.preventDefault()
        if (e.shiftKey) {
          s.ungroupSelection()
          s.notify('Kumpulan dileraikan.')
        } else if (s.groupSelection()) s.notify(`🔗 ${s.selectedIds.length} barang dikumpulkan.`)
      } else if (s.selectedIds.length > 1) {
        multiKey(e, s, key, mod)
      } else if (e.key === '/' && !mod) {
        e.preventDefault()
        useChat.setState({ open: true })
      } else if (key === 'b' && !mod) {
        s.toggleRoofs()
      } else if (key === 'n' && !mod) {
        s.toggleLabels()
      } else if (key === 'v' && !mod) {
        s.setView(s.view === '3d' ? '2d' : '3d')
      } else if (!sel) {
        return
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        s.removeItem(sel.id)
      } else if (mod && key === 'd') {
        e.preventDefault()
        s.duplicateItem(sel.id)
      } else if (key === 'r' && !mod) {
        const step = e.shiftKey ? -15 : 15
        s.updateItem(sel.id, { rot: (((sel.rot + step) % 360) + 360) % 360 })
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        const d = e.shiftKey ? 1 : 0.1
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0
        const dz = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0
        s.updateItem(sel.id, { x: +(sel.x + dx).toFixed(3), z: +(sel.z + dz).toFixed(3) })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function Toast() {
  const toast = useStore((s) => s.toast)
  if (!toast) return null
  return <div className={'toast ' + toast.kind}>{toast.text}</div>
}

function ConfirmBox() {
  const box = useStore((s) => s.confirmBox)
  if (!box) return null
  const answer = useStore.getState().answer
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && answer(false)}>
      <div className="modal confirm">
        <p>{box.text}</p>
        <footer>
          <button className="btn" onClick={() => answer(false)}>
            Batal
          </button>
          <button className="btn primary" autoFocus onClick={() => answer(true)}>
            {box.okText}
          </button>
        </footer>
      </div>
    </div>
  )
}

/** Bar tindakan terapung untuk barang dipilih (telefon). */
function SelectionBar({ onMore }) {
  const sel = useStore((s) => s.plan.items.find((i) => i.id === s.selectedId))
  const multi = useStore((s) => s.selectedIds)
  if (multi.length > 1) {
    const s = useStore.getState()
    const isGroup = (() => {
      const g = s.plan.items.filter((i) => multi.includes(i.id))
      return !!g[0]?.group && g.every((i) => i.group === g[0].group)
    })()
    return (
      <div className="sel-bar">
        {isGroup ? <button onClick={() => s.ungroupSelection()}>✂ Leraikan</button> : <button onClick={() => s.groupSelection()}>🔗 Kumpul</button>}
        <button onClick={() => s.duplicateMany(multi)}>⧉ Salin</button>
        <button className="danger" onClick={() => s.removeMany(multi)}>
          🗑 Padam
        </button>
        <button onClick={onMore}>⚙ Lagi</button>
      </div>
    )
  }
  if (!sel) return null
  const s = useStore.getState()
  const rot = (d) => s.updateItem(sel.id, { rot: (((sel.rot + d) % 360) + 360) % 360 })
  return (
    <div className="sel-bar">
      <button onClick={() => rot(-15)} aria-label="Putar kiri 15 darjah">⟲ 15°</button>
      <button onClick={() => rot(90)} aria-label="Putar 90 darjah">⟳ 90°</button>
      <button onClick={() => s.duplicateItem(sel.id)}>⧉ Salin</button>
      <button className="danger" onClick={() => s.removeItem(sel.id)}>
        🗑 Padam
      </button>
      <button onClick={onMore}>⚙ Lagi</button>
    </div>
  )
}

function DesktopStage() {
  const open = useChat((s) => s.open)
  return (
    <div className="stage">
      <Scene />
      {open ? (
        <div className="chat-float">
          <ChatPanel onClose={() => useChat.setState({ open: false })} />
        </div>
      ) : (
        <button className="chat-fab" onClick={() => useChat.setState({ open: true })} title="Buka chat arahan (/)">
          💬 Arahan
        </button>
      )}
    </div>
  )
}

function MobileLayout() {
  const [tab, setTab] = useState('katalog') // 'katalog' | 'sifat' | 'arahan' | null (tertutup)
  const toggle = (t) => setTab((cur) => (cur === t ? null : t))
  return (
    <div className="m-main">
      <div className="m-stage">
        <Scene />
        <SelectionBar onMore={() => setTab('sifat')} />
      </div>
      <div className={'m-sheet' + (tab ? ' open' : '')}>
        <div className="m-tabs">
          <button className={tab === 'katalog' ? 'on' : ''} onClick={() => toggle('katalog')}>
            ＋ Barang
          </button>
          <button className={tab === 'sifat' ? 'on' : ''} onClick={() => toggle('sifat')}>
            ⚙ Sifat
          </button>
          <button className={tab === 'arahan' ? 'on' : ''} onClick={() => toggle('arahan')}>
            💬 Arahan
          </button>
          <button className="m-collapse" onClick={() => setTab(null)} aria-label="Tutup panel">
            {tab ? '▾' : '▴'}
          </button>
        </div>
        {tab && <div className="m-body">{tab === 'katalog' ? <Sidebar /> : tab === 'arahan' ? <ChatPanel compact /> : <Inspector />}</div>}
      </div>
    </div>
  )
}

export default function App() {
  const dialog = useStore((s) => s.dialog)
  const mobile = useMobile()
  useShortcuts()
  useEffect(() => {
    refreshLibrary()
  }, [])
  return (
    <div className={'app' + (mobile ? ' mobile' : '')}>
      <Toolbar />
      {mobile ? (
        <MobileLayout />
      ) : (
        <div className="main">
          <Sidebar />
          <DesktopStage />
          <Inspector />
        </div>
      )}
      {dialog === 'upload' && <UploadDialog />}
      {dialog === 'generate' && <GenerateDialog />}
      {(dialog === 'venue' || dialog === 'venue-new') && <VenueDialog />}
      {dialog === 'map' && <MapDialog />}
      {dialog === 'video' && <VideoDialog />}
      <ConfirmBox />
      <Toast />
    </div>
  )
}
