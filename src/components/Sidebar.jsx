// Panel kiri: katalog barang (seret ke pelan), koleksi saya, muat naik & jana Codex.
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store.js'
import { BUILTINS, CATEGORIES, libTypeId } from '../catalog/index.js'
import { useThumbs, requestThumb } from '../catalog/thumbnails.js'
import { api, refreshLibrary } from '../api.js'
import { addAtViewCenter } from './Scene.jsx'

function Thumb({ type, name }) {
  const url = useThumbs((s) => s[type])
  useEffect(() => {
    requestThumb(type)
  }, [type])
  if (url && url !== 'error') return <img src={url} alt={name} draggable={false} />
  return <div className={'thumb-ph' + (url === 'error' ? ' err' : '')}>{url === 'error' ? '!' : ''}</div>
}

function Card({ type, name, badge, onDelete }) {
  return (
    <div
      className="card"
      draggable
      title={`${name}\nSeret ke pelan, atau klik untuk tambah di tengah paparan`}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-tawai-type', type)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => addAtViewCenter(type)}
    >
      <Thumb type={type} name={name} />
      <span className="card-name">{name}</span>
      {badge && <span className={'badge ' + badge.toLowerCase()}>{badge}</span>}
      {onDelete && (
        <button
          className="card-del"
          title="Padam daripada koleksi"
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
        >
          ×
        </button>
      )}
    </div>
  )
}

export default function Sidebar() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState({})
  const library = useStore((s) => s.library)
  const libraryState = useStore((s) => s.libraryState)
  const openDialog = useStore((s) => s.openDialog)
  const notify = useStore((s) => s.notify)

  const match = (name, cat) => !q || `${name} ${cat}`.toLowerCase().includes(q.toLowerCase())

  const groups = useMemo(() => {
    const g = CATEGORIES.map((c) => ({ cat: c, items: BUILTINS.filter((b) => !b.hidden && b.category === c && match(b.name, c)).map((b) => ({ type: b.id, name: b.name })) }))
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const mine = library.filter((e) => match(e.name, e.category))

  const remove = async (e) => {
    const used = useStore.getState().plan.items.filter((i) => i.type === libTypeId(e)).length
    if (!(await useStore.getState().ask(`Padam "${e.name}" daripada koleksi?${used ? ` ${used} barang dalam pelan ini menggunakannya.` : ''}`, 'Padam'))) return
    try {
      await api.deleteItem(e.id)
      await refreshLibrary()
      notify(`"${e.name}" dipadam`)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <aside className="sidebar">
      <div className="side-actions">
        <button className="btn primary" onClick={() => openDialog('generate')}>
          ✨ Jana 3D dengan Codex
        </button>
        <button className="btn" onClick={() => openDialog('upload')}>
          ⬆ Muat Naik Model 3D
        </button>
      </div>
      <input className="search" placeholder="Cari barang… (cth: khemah, kerusi)" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="hint">{matchMedia('(pointer: coarse)').matches ? 'Ketik barang untuk letak di tengah paparan, kemudian seret dengan jari.' : 'Seret barang ke pelan, atau klik untuk letak di tengah.'}</p>
      <div className="catalog">
        <section>
          <h3 onClick={() => setOpen((o) => ({ ...o, mine: !o.mine }))}>
            <span>{open.mine ? '▸' : '▾'} Koleksi Saya</span>
            <small>{library.length}</small>
          </h3>
          {!open.mine && (
            <div className="grid">
              {libraryState === 'offline' && <p className="muted">Pelayan tidak dapat dihubungi — koleksi & Codex tidak tersedia.</p>}
              {libraryState !== 'offline' && !mine.length && <p className="muted">Belum ada. Muat naik fail GLB/GLTF/OBJ/STL atau jana dengan Codex.</p>}
              {mine.map((e) => (
                <Card key={e.id} type={libTypeId(e)} name={e.name} badge={e.source === 'upload' ? 'Muat naik' : e.source === 'mock' ? 'Demo' : 'AI'} onDelete={() => remove(e)} />
              ))}
            </div>
          )}
        </section>
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <section key={g.cat}>
                <h3 onClick={() => setOpen((o) => ({ ...o, [g.cat]: !o[g.cat] }))}>
                  <span>{open[g.cat] ? '▸' : '▾'} {g.cat}</span>
                  <small>{g.items.length}</small>
                </h3>
                {!open[g.cat] && (
                  <div className="grid">
                    {g.items.map((it) => (
                      <Card key={it.type} {...it} />
                    ))}
                  </div>
                )}
              </section>
            )
        )}
      </div>
    </aside>
  )
}
