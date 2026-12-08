import { useEffect } from 'react'
import { useStore } from './store.js'
import { refreshLibrary } from './api.js'
import Toolbar from './components/Toolbar.jsx'
import Sidebar from './components/Sidebar.jsx'
import Scene from './components/Scene.jsx'
import Inspector from './components/Inspector.jsx'
import UploadDialog from './components/UploadDialog.jsx'
import GenerateDialog from './components/GenerateDialog.jsx'

function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target
      if (t.closest?.('input, textarea, select, [contenteditable]')) return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const sel = s.plan.items.find((i) => i.id === s.selectedId)
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        e.shiftKey ? s.redo() : s.undo()
      } else if (mod && key === 'y') {
        e.preventDefault()
        s.redo()
      } else if (s.dialog) {
        if (e.key === 'Escape') s.openDialog(null)
      } else if (e.key === 'Escape') {
        s.select(null)
      } else if (key === 'b' && !mod) {
        s.toggleRoofs()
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

export default function App() {
  const dialog = useStore((s) => s.dialog)
  useShortcuts()
  useEffect(() => {
    refreshLibrary()
  }, [])
  return (
    <div className="app">
      <Toolbar />
      <div className="main">
        <Sidebar />
        <Scene />
        <Inspector />
      </div>
      {dialog === 'upload' && <UploadDialog />}
      {dialog === 'generate' && <GenerateDialog />}
      <Toast />
    </div>
  )
}
