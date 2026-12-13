// Panel kanan: sifat barang dipilih, tetapan tapak, senarai barang & anggaran kos.
import { useEffect, useMemo, useState } from 'react'
import { useStore, GROUNDS } from '../store.js'
import { itemsBox } from './Scene.jsx'
import { getCatalogEntry, usePrototype, defaultTint } from '../catalog/index.js'
import { SCALLOP_COLORS } from '../catalog/parts.js'
import { politentBays, politentType, POLITENT_MAX_BAYS, SET_MEJA_SEATS, setMejaSeats, setMejaType } from '../catalog/builtins.js'
import { useThumbs } from '../catalog/thumbnails.js'

function NumberField({ label, value, onCommit, step = 0.1, min, max, suffix }) {
  const [v, setV] = useState(String(value))
  useEffect(() => setV(String(+Number(value).toFixed(3))), [value])
  const commit = () => {
    let n = parseFloat(v)
    if (!Number.isFinite(n)) return setV(String(value))
    if (min !== undefined) n = Math.max(min, n)
    if (max !== undefined) n = Math.min(max, n)
    if (n !== value) onCommit(n)
    else setV(String(+Number(value).toFixed(3)))
  }
  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input type="number" step={step} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
        {suffix && <em>{suffix}</em>}
      </div>
    </label>
  )
}

/** Langsir berkelok (scallop) khemah: tiada / 1 lapis / 2 lapis + warna setiap lapisan. */
function ScallopPanel({ item, proto }) {
  const sameType = useStore((s) => s.plan.items.filter((i) => i.type === item.type).length)
  const st = useStore.getState()
  const cur = item.scallop || { layers: 1, c1: item.color || defaultTint(proto), c2: '#d4a62a' }
  const set = (patch, opts) => st.updateItem(item.id, { scallop: { ...cur, ...patch } }, opts)
  const colorPick = (label, k, fallback) => (
    <div className="field">
      <span>{label}</span>
      <div className="color-row">
        <input type="color" value={cur[k] || fallback} onPointerDown={() => st.record()} onChange={(e) => set({ [k]: e.target.value }, { record: false })} />
        {SCALLOP_COLORS.map((c) => (
          <button key={c} className={'swatch' + ((cur[k] || fallback) === c ? ' on' : '')} style={{ background: c }} title={c} onClick={() => set({ [k]: c })} />
        ))}
      </div>
    </div>
  )
  return (
    <>
      <h4>Langsir (scallop)</h4>
      <div className="seg scallop-seg">
        {[
          [0, 'Tiada'],
          [1, '1 lapis'],
          [2, '2 lapis']
        ].map(([n, label]) => (
          <button key={n} type="button" className={cur.layers === n ? 'on' : ''} onClick={() => set({ layers: n })}>
            {label}
          </button>
        ))}
      </div>
      {cur.layers > 0 && colorPick(cur.layers === 2 ? 'Warna lapisan atas (luar)' : 'Warna langsir', 'c1')}
      {cur.layers === 2 && colorPick('Warna lapisan bawah (dalam)', 'c2')}
      <label className="check legs-check">
        <input type="checkbox" checked={!!cur.legs} onChange={(e) => set({ legs: e.target.checked, c3: cur.c3 || (cur.layers === 2 ? cur.c2 : cur.c1) })} /> Kain tutup tiang (kaki)
      </label>
      {cur.legs && colorPick('Warna kain tiang', 'c3', cur.layers === 2 ? cur.c2 : cur.c1)}
      <div className="scallop-actions">
        {sameType > 1 && (
          <button
            className="link"
            onClick={() => {
              const update = {}
              for (const it of st.plan.items) if (it.type === item.type) update[it.id] = { scallop: { ...cur } }
              st.applyBatch({ update })
              st.notify(`Langsir yang sama digunakan pada ${sameType} khemah`)
            }}
          >
            Guna pada semua {sameType} khemah jenis ini
          </button>
        )}
        {item.scallop && (
          <button className="link" onClick={() => st.updateItem(item.id, { scallop: null })}>
            asal
          </button>
        )}
      </div>
    </>
  )
}

function ItemProps({ item }) {
  const entry = getCatalogEntry(item.type)
  const { proto } = usePrototype(item.type)
  const thumb = useThumbs((s) => s[item.type])
  const { updateItem, removeItem, duplicateItem, arrayItem } = useStore.getState()
  const [lock, setLock] = useState(true)
  const base = proto?.size || { w: 1, d: 1, h: 1 }
  const [arr, setArr] = useState({ rows: 3, cols: 5, gx: 0.15, gz: 0.6, h: 'right', v: 'front' })

  const setDim = (axis, meters) => {
    const key = { w: 'sx', d: 'sz', h: 'sy' }[axis]
    const s = Math.max(0.01, meters / base[axis])
    if (lock) {
      const k = s / item[key]
      updateItem(item.id, { sx: +(item.sx * k).toFixed(4), sy: +(item.sy * k).toFixed(4), sz: +(item.sz * k).toFixed(4) })
    } else updateItem(item.id, { [key]: +s.toFixed(4) })
  }
  const w = base.w * item.sx
  const d = base.d * item.sz
  const total = arr.rows * arr.cols

  return (
    <div className="props">
      <div className="props-head">
        {thumb && thumb !== 'error' ? <img src={thumb} alt="" /> : <div className="thumb-ph" />}
        <div>
          <b>{entry?.name || item.type}</b>
          <small>{entry?.category || 'Tidak diketahui'}</small>
        </div>
      </div>
      <label className="field name-field">
        <span>🏷 Nama barang (tertera pada pelan)</span>
        <input
          type="text"
          maxLength={40}
          placeholder="cth: Khemah Bomba, Khemah Askar, Meja VIP 1"
          value={item.label}
          onFocus={() => useStore.getState().record()}
          onChange={(e) => updateItem(item.id, { label: e.target.value }, { record: false })}
        />
      </label>
      {politentBays(item.type) > 0 && (
        <div className="field">
          <span>Bilangan bay</span>
          <div className="seg bay-seg">
            {Array.from({ length: POLITENT_MAX_BAYS }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={politentBays(item.type) === n ? 'on' : ''} onClick={() => updateItem(item.id, { type: politentType(n) })}>
                {n}
              </button>
            ))}
          </div>
          <small className="muted">
            {politentBays(item.type)} bay = {20 * politentBays(item.type)}×40 kaki · {2 * (politentBays(item.type) + 1)} batang tiang
          </small>
        </div>
      )}
      {(setMejaSeats(item.type) > 0 || item.type === 'meja-bulat') && <SeatPanel item={item} />}


      <h4>Kedudukan</h4>
      <div className="row2">
        <NumberField label="X (kiri/kanan)" suffix="m" value={item.x} onCommit={(x) => updateItem(item.id, { x })} />
        <NumberField label="Z (depan/belakang)" suffix="m" value={item.z} onCommit={(z) => updateItem(item.id, { z })} />
      </div>
      <label className="field">
        <span>Putaran: {Math.round(item.rot)}°</span>
        <div className="rot">
          <button className="btn sm" onClick={() => updateItem(item.id, { rot: (item.rot + 270) % 360 })}>⟲ 90°</button>
          <input type="range" min={0} max={359} step={1} value={item.rot} onChange={(e) => updateItem(item.id, { rot: +e.target.value }, { record: false })} onPointerDown={() => useStore.getState().record()} />
          <button className="btn sm" onClick={() => updateItem(item.id, { rot: (item.rot + 90) % 360 })}>⟳ 90°</button>
        </div>
      </label>

      <h4>
        Saiz sebenar
        <label className="check">
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> kunci nisbah
        </label>
      </h4>
      <div className="row3">
        <NumberField label="Lebar" suffix="m" min={0.05} value={+w.toFixed(3)} onCommit={(v) => setDim('w', v)} />
        <NumberField label="Dalam" suffix="m" min={0.05} value={+d.toFixed(3)} onCommit={(v) => setDim('d', v)} />
        <NumberField label="Tinggi" suffix="m" min={0.05} value={+(base.h * item.sy).toFixed(3)} onCommit={(v) => setDim('h', v)} />
      </div>
      <ScaleBar item={item} />

      {proto?.hasTint && (
        <>
          <h4>Warna fabrik / utama</h4>
          <div className="color-row">
            <input type="color" value={item.color || defaultTint(proto)} onChange={(e) => updateItem(item.id, { color: e.target.value }, { record: false })} onPointerDown={() => useStore.getState().record()} />
            {['#ffffff', '#f5e6c8', '#c62828', '#7b1e3a', '#1e3a8a', '#0f766e', '#d4a62a', '#111827'].map((c) => (
              <button key={c} className="swatch" style={{ background: c }} title={c} onClick={() => updateItem(item.id, { color: c })} />
            ))}
            {item.color && (
              <button className="link" onClick={() => updateItem(item.id, { color: null })}>
                asal
              </button>
            )}
          </div>
        </>
      )}

      {proto?.hasValance && <ScallopPanel item={item} proto={proto} />}

      <div className="actions">
        <button className="btn" onClick={() => duplicateItem(item.id, Math.max(0.5, Math.ceil(w)))}>⧉ Salin</button>
        <button className="btn danger" onClick={() => removeItem(item.id)}>🗑 Padam</button>
      </div>

      <details className="array-tool">
        <summary>Susun berulang (grid)</summary>
        <p className="muted">Gandakan barang ini dalam baris × lajur — sesuai untuk kerusi, meja atau khemah bersambung.</p>
        <div className="row2">
          <NumberField label="Baris" step={1} min={1} max={100} value={arr.rows} onCommit={(rows) => setArr({ ...arr, rows })} />
          <NumberField label="Lajur" step={1} min={1} max={100} value={arr.cols} onCommit={(cols) => setArr({ ...arr, cols })} />
          <NumberField label="Jarak antara lajur" suffix="m" step={0.05} min={0} value={arr.gx} onCommit={(gx) => setArr({ ...arr, gx })} />
          <NumberField label="Jarak antara baris" suffix="m" step={0.05} min={0} value={arr.gz} onCommit={(gz) => setArr({ ...arr, gz })} />
        </div>
        {arr.cols > 1 && (
          <>
            <label className="array-dir-label">Lajur berulang ke arah</label>
            <div className="seg array-dir">
              {[['left', '⬅ Kiri'], ['center', '↔ Tengah'], ['right', 'Kanan ➡']].map(([k, t]) => (
                <button key={k} className={arr.h === k ? 'on' : ''} onClick={() => setArr({ ...arr, h: k })}>{t}</button>
              ))}
            </div>
          </>
        )}
        {arr.rows > 1 && (
          <>
            <label className="array-dir-label">Baris berulang ke arah</label>
            <div className="seg array-dir">
              {[['back', '⬆ Belakang'], ['center', '↕ Tengah'], ['front', 'Depan ⬇']].map(([k, t]) => (
                <button key={k} className={arr.v === k ? 'on' : ''} onClick={() => setArr({ ...arr, v: k })}>{t}</button>
              ))}
            </div>
          </>
        )}
        {total > 1 && Math.round(item.rot) % 360 !== 0 && (
          <p className="muted">Arah ikut barang yang telah diputar {Math.round(item.rot)}° — kanan/kiri barang, bukan skrin.</p>
        )}
        {total > 1 && <ArrayPreview rows={arr.rows} cols={arr.cols} h={arr.h} v={arr.v} />}
        <button
          className="btn primary block"
          disabled={total < 2}
          onClick={() => {
            arrayItem(item.id, arr.rows, arr.cols, w + arr.gx, d + arr.gz, { h: arr.h, v: arr.v })
            useStore.getState().notify(`${total - 1} salinan ditambah`)
          }}
        >
          Jana susunan ({total} unit)
        </button>
      </details>
      <p className="keys">Pintasan: <kbd>R</kbd> putar 15° · <kbd>Del</kbd> padam · <kbd>Ctrl</kbd>+<kbd>D</kbd> salin · anak panah alih · <kbd>Alt</kbd> semasa seret = tanpa snap</p>
    </div>
  )
}

/** Lakaran kecil susunan: petak oren = barang asal. */
function ArrayPreview({ rows, cols, h, v }) {
  const R = Math.min(rows, 6)
  const C = Math.min(cols, 10)
  // kedudukan barang asal dalam grid (selepas dipotong untuk paparan)
  const oc = h === 'left' ? C - 1 : h === 'center' ? Math.floor((C - 1) / 2) : 0
  const or = v === 'back' ? R - 1 : v === 'center' ? Math.floor((R - 1) / 2) : 0
  return (
    <div className="array-preview" style={{ gridTemplateColumns: `repeat(${C}, 1fr)` }} title="Oren = barang asal">
      {Array.from({ length: R * C }, (_, i) => (
        <span key={i} className={Math.floor(i / C) === or && i % C === oc ? 'orig' : ''} />
      ))}
    </div>
  )
}

function UnderlayPanel() {
  const u = useStore((s) => s.plan.underlay)
  const st = useStore.getState()
  if (!u)
    return (
      <button className="btn block venue-more map-btn" onClick={() => st.openDialog('map')}>
        🗺 Guna tapak sebenar (Google Maps)…
      </button>
    )
  return (
    <div className="underlay-box">
      <h4>
        Peta tapak
        <label className="check">
          <input type="checkbox" checked={u.visible} onChange={(e) => st.setUnderlay({ visible: e.target.checked })} /> tunjuk
        </label>
      </h4>
      <p className="muted">
        {u.w.toFixed(1)} × {u.d.toFixed(1)} m{u.name ? ` · ${u.name}` : ''}
      </p>
      <label className="field">
        <span>Kelegapan: {Math.round(u.opacity * 100)}%</span>
        <input type="range" min={0.1} max={1} step={0.05} value={u.opacity} onPointerDown={() => st.record()} onChange={(e) => st.setUnderlay({ opacity: +e.target.value }, { record: false })} />
      </label>
      <label className="field">
        <span>Putar peta: {Math.round(u.rot)}°</span>
        <input type="range" min={-180} max={180} step={1} value={u.rot} onPointerDown={() => st.record()} onChange={(e) => st.setUnderlay({ rot: +e.target.value }, { record: false })} />
      </label>
      <div className="row2">
        <NumberField label="Anjak X" suffix="m" step={0.5} value={u.x} onCommit={(x) => st.setUnderlay({ x })} />
        <NumberField label="Anjak Z" suffix="m" step={0.5} value={u.z} onCommit={(z) => st.setUnderlay({ z })} />
      </div>
      <div className="actions">
        <button className="btn" onClick={() => st.openDialog('map')}>
          Skala semula
        </button>
        <button className="btn danger" onClick={() => st.setUnderlay(null)}>
          Buang peta
        </button>
      </div>
    </div>
  )
}

function VenuePanel() {
  const venue = useStore((s) => s.plan.venue)
  const items = useStore((s) => s.plan.items)
  const setVenue = useStore((s) => s.setVenue)
  const seats = items.reduce((n, it) => n + (it.type.startsWith('kerusi') ? 1 : setMejaSeats(it.type) ? setMejaSeats(it.type) : it.type === 'sofa-vip' ? 2 : 0), 0)
  return (
    <div className="props">
      <h4>Tapak majlis</h4>
      <div className="row2">
        <NumberField label="Lebar tapak" suffix="m" step={1} min={5} max={500} value={venue.width} onCommit={(width) => setVenue({ width })} />
        <NumberField label="Dalam tapak" suffix="m" step={1} min={5} max={500} value={venue.depth} onCommit={(depth) => setVenue({ depth })} />
      </div>
      <button className="btn block venue-more" onClick={() => useStore.getState().openDialog('venue')}>
        📐 Pratetap saiz & unit kaki…
      </button>
      <UnderlayPanel />
      <label className="field">
        <span>Permukaan</span>
        <select value={venue.ground} onChange={(e) => setVenue({ ground: e.target.value })}>
          {Object.entries(GROUNDS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div className="stats">
        <div>
          <b>{Math.round(venue.width * venue.depth).toLocaleString('ms-MY')}</b>
          <span>m² keluasan</span>
        </div>
        <div>
          <b>{items.length}</b>
          <span>barang</span>
        </div>
        <div>
          <b>{seats}</b>
          <span>tempat duduk</span>
        </div>
      </div>
      <p className="muted">Pilih barang dalam pelan untuk ubah kedudukan, saiz, warna dan susunan.</p>
    </div>
  )
}

function Summary() {
  const items = useStore((s) => s.plan.items)
  const rates = useStore((s) => s.rates)
  const setRate = useStore((s) => s.setRate)
  const planName = useStore((s) => s.plan.name)
  const rows = useMemo(() => {
    const m = new Map()
    for (const it of items) m.set(it.type, (m.get(it.type) || 0) + 1)
    return [...m.entries()].map(([type, qty]) => ({ type, qty, name: getCatalogEntry(type)?.name || type })).sort((a, b) => a.name.localeCompare(b.name))
  }, [items])
  const total = rows.reduce((s, r) => s + r.qty * (Number(rates[r.type]) || 0), 0)
  const fmt = (n) => 'RM ' + n.toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const exportCsv = () => {
    const lines = [['Barang', 'Kuantiti', 'Harga seunit (RM)', 'Jumlah (RM)']]
    for (const r of rows) {
      const rate = Number(rates[r.type]) || 0
      lines.push([r.name, r.qty, rate.toFixed(2), (rate * r.qty).toFixed(2)])
    }
    lines.push(['JUMLAH', rows.reduce((s, r) => s + r.qty, 0), '', total.toFixed(2)])
    const csv = lines.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
    a.download = `${planName || 'pelan'} - senarai barang.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!rows.length) return <p className="muted pad">Belum ada barang dalam pelan.</p>
  return (
    <div className="props">
      <table className="summary">
        <thead>
          <tr>
            <th>Barang</th>
            <th>Qty</th>
            <th>RM/unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.type}>
              <td>{r.name}</td>
              <td className="num">{r.qty}</td>
              <td>
                <input type="number" min={0} step={1} placeholder="0" value={rates[r.type] ?? ''} onChange={(e) => setRate(r.type, e.target.value)} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Jumlah</td>
            <td className="num">{items.length}</td>
            <td className="num">{fmt(total)}</td>
          </tr>
        </tfoot>
      </table>
      <button className="btn block" onClick={exportCsv}>
        ⬇ Eksport CSV (sebut harga)
      </button>
    </div>
  )
}

const LOOSE_CHAIR = new Set(['kerusi-banquet', 'kerusi-plastik'])

/** Bilangan kerusi mengelilingi meja bulat: 0 = meja sahaja, 2–12 = set meja bulat. */
function SeatPanel({ item }) {
  const n = setMejaSeats(item.type)
  // kerusi berasingan yang sudah diletak rapat di sekeliling meja ini (cth. daripada "6 kerusi sekeliling meja bulat")
  const loose = useStore(
    (s) =>
      s.plan.items
        .filter((i) => LOOSE_CHAIR.has(i.type) && Math.hypot(i.x - item.x, i.z - item.z) < 1.6 * Math.max(item.sx, item.sz))
        .map((i) => i.id)
        .join(','),
  )
  const looseIds = loose ? loose.split(',') : []
  const setSeats = (k) => useStore.getState().updateItem(item.id, { type: k ? setMejaType(k) : 'meja-bulat' })
  const merge = () => {
    const k = Math.max(2, Math.min(12, looseIds.length + n))
    useStore.getState().applyBatch({ remove: looseIds, update: { [item.id]: { type: setMejaType(k) } } })
  }
  return (
    <div className="field">
      <span>Kerusi mengelilingi meja</span>
      <div className="seg bay-seg seat-seg">
        {[0, ...SET_MEJA_SEATS].map((k) => (
          <button key={k} type="button" className={n === k ? 'on' : ''} title={k ? `${k} kerusi` : 'Meja sahaja'} onClick={() => setSeats(k)}>
            {k || 'Tiada'}
          </button>
        ))}
      </div>
      <small className="muted">
        {n ? `${n} kerusi · meja 5 kaki muat 8–10 orang dengan selesa (maks. 12)` : 'Meja sahaja — pilih bilangan kerusi untuk letak kerusi sekeliling meja'}
      </small>
      {looseIds.length > 0 && (
        <div className="seat-loose">
          <small>
            Ada {looseIds.length} kerusi berasingan di sekeliling meja ini.
          </small>
          <button type="button" className="btn small" onClick={merge}>
            Gabung jadi set {Math.max(2, Math.min(12, looseIds.length + n))} kerusi
          </button>
        </div>
      )}
    </div>
  )
}

const SCALE_PRESETS = [50, 75, 100, 125, 150, 200]
const clampS = (v) => +Math.min(10, Math.max(0.1, v)).toFixed(4)

/** Besar/kecil pantas: −/+ 10%, peratus pratetap, saiz asal, dan guna pada semua barang sejenis. */
function ScaleBar({ item }) {
  const sameType = useStore((s) => s.plan.items.filter((i) => i.type === item.type).length)
  const uniform = Math.abs(item.sx - item.sy) < 1e-3 && Math.abs(item.sx - item.sz) < 1e-3
  const pct = Math.round(item.sx * 100)
  const st = useStore.getState()
  const mul = (k) => st.updateItem(item.id, { sx: clampS(item.sx * k), sy: clampS(item.sy * k), sz: clampS(item.sz * k) })
  const setPct = (p) => st.updateItem(item.id, { sx: p / 100, sy: p / 100, sz: p / 100 })
  const applyAll = () => {
    const update = {}
    for (const it of st.plan.items) if (it.type === item.type) update[it.id] = { sx: item.sx, sy: item.sy, sz: item.sz }
    st.applyBatch({ update })
  }
  return (
    <div className="scale-bar">
      <div className="scale-row">
        <button type="button" className="btn scale-btn" title="Kecilkan 10%" onClick={() => mul(1 / 1.1)}>
          −
        </button>
        <div className="scale-val">
          <b>{uniform ? `${pct}%` : 'Diregang'}</b>
          <small>{uniform ? 'daripada saiz asal' : `lebar ${Math.round(item.sx * 100)}% · dalam ${Math.round(item.sz * 100)}% · tinggi ${Math.round(item.sy * 100)}%`}</small>
        </div>
        <button type="button" className="btn scale-btn" title="Besarkan 10%" onClick={() => mul(1.1)}>
          +
        </button>
      </div>
      <div className="seg scale-seg">
        {SCALE_PRESETS.map((p) => (
          <button key={p} type="button" className={uniform && pct === p ? 'on' : ''} onClick={() => setPct(p)}>
            {p === 100 ? 'Asal' : `${p}%`}
          </button>
        ))}
      </div>
      <small className="muted">Atau seret pemegang pada pelan: bucu = besar/kecil sama rata, bulatan di sisi = regang lebar/panjang.</small>
      {sameType > 1 && (
        <button className="link" onClick={applyAll}>
          Guna saiz ini pada semua {sameType} barang jenis ini
        </button>
      )}
    </div>
  )
}

/** Panel bila beberapa barang dipilih: kumpulkan/leraikan, alih, putar, besar/kecil, warna, salin, padam. */
function MultiPanel({ ids }) {
  const items = useStore((s) => s.plan.items)
  const group = items.filter((i) => ids.includes(i.id))
  const st = useStore.getState()
  const gid = group[0]?.group
  const isGroup = !!gid && group.every((i) => i.group === gid)
  const anyGroup = group.some((i) => i.group)
  const b = itemsBox(group)
  const transform = (fn) => {
    const update = {}
    for (const it of group) update[it.id] = fn(it)
    st.updateMany(update)
  }
  const rotate = (deg) => {
    const a = (deg * Math.PI) / 180
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    transform((it) => {
      const ux = it.x - b.cx
      const uz = it.z - b.cz
      return { x: +(b.cx + ux * cos + uz * sin).toFixed(3), z: +(b.cz - ux * sin + uz * cos).toFixed(3), rot: +((((it.rot + deg) % 360) + 360) % 360).toFixed(1) }
    })
  }
  const scale = (k) => {
    for (const it of group) for (const v of [it.sx, it.sy, it.sz]) k = Math.min(10 / v, Math.max(0.1 / v, k))
    transform((it) => ({ x: +(b.cx + (it.x - b.cx) * k).toFixed(3), z: +(b.cz + (it.z - b.cz) * k).toFixed(3), sx: +(it.sx * k).toFixed(4), sy: +(it.sy * k).toFixed(4), sz: +(it.sz * k).toFixed(4) }))
  }
  const move = (dx, dz) => transform((it) => ({ x: +(it.x + dx).toFixed(3), z: +(it.z + dz).toFixed(3) }))
  const counts = {}
  for (const it of group) counts[it.type] = (counts[it.type] || 0) + 1
  return (
    <div className="props">
      <div className="props-head">
        <div className="thumb-ph multi-ico">{isGroup ? '🔗' : '☑'}</div>
        <div>
          <b>{isGroup ? 'Kumpulan' : 'Pilihan'} · {group.length} barang</b>
          <small>
            {b.w.toFixed(1)} × {b.d.toFixed(1)} m · {Object.entries(counts).map(([t, n]) => `${n} ${getCatalogEntry(t)?.name.split(/\s+(?:\d|\+|\()/)[0] || t}`).join(', ')}
          </small>
        </div>
      </div>
      {isGroup ? (
        <button className="btn block" onClick={() => st.ungroupSelection()}>
          ✂ Leraikan kumpulan
        </button>
      ) : (
        <button className="btn block group-btn" onClick={() => st.groupSelection()}>
          🔗 Kumpulkan {group.length} barang ini (Ctrl+G)
        </button>
      )}
      <small className="muted">
        {isGroup
          ? 'Klik mana-mana ahli untuk pilih seluruh kumpulan. Alt + klik untuk pilih satu barang sahaja.'
          : 'Kumpulkan supaya lain kali satu klik memilih semuanya.'}
        {!isGroup && anyGroup ? ' Ada barang yang sudah dalam kumpulan lain.' : ''}
      </small>

      <h4>Alih bersama</h4>
      <div className="multi-actions">
        <button className="btn" onClick={() => move(-1, 0)}>← 1 m</button>
        <button className="btn" onClick={() => move(1, 0)}>1 m →</button>
        <button className="btn" onClick={() => move(0, -1)}>↑ belakang 1 m</button>
        <button className="btn" onClick={() => move(0, 1)}>↓ depan 1 m</button>
      </div>
      <small className="muted">Atau seret mana-mana barang yang dipilih — semuanya ikut bergerak.</small>

      <h4>Putar bersama</h4>
      <div className="multi-actions">
        <button className="btn" onClick={() => rotate(-90)}>⟲ 90°</button>
        <button className="btn" onClick={() => rotate(90)}>⟳ 90°</button>
        <button className="btn" onClick={() => rotate(-15)}>⟲ 15°</button>
        <button className="btn" onClick={() => rotate(15)}>⟳ 15°</button>
      </div>

      <h4>Besar / kecil bersama</h4>
      <div className="scale-row">
        <button type="button" className="btn scale-btn" title="Kecilkan 10%" onClick={() => scale(1 / 1.1)}>
          −
        </button>
        <div className="scale-val">
          <b>{b.w.toFixed(1)} × {b.d.toFixed(1)} m</b>
          <small>jarak & saiz semua barang ikut berubah</small>
        </div>
        <button type="button" className="btn scale-btn" title="Besarkan 10%" onClick={() => scale(1.1)}>
          +
        </button>
      </div>
      <div className="seg scale-seg">
        {[50, 75, 125, 150, 200].map((p) => (
          <button key={p} type="button" onClick={() => scale(p / 100)}>
            ×{p / 100}
          </button>
        ))}
      </div>
      <small className="muted">Atau seret segi empat oren di bucu kotak kumpulan; bulatan oren di hadapan untuk putar.</small>

      <h4>Warna semua</h4>
      <div className="color-row">
        {['#ffffff', '#f5e6c8', '#c62828', '#7b1e3a', '#1e3a8a', '#0f766e', '#d4a62a', '#111827'].map((c) => (
          <button key={c} className="swatch" style={{ background: c }} title={c} onClick={() => transform(() => ({ color: c }))} />
        ))}
        <button className="link" onClick={() => transform(() => ({ color: null }))}>
          asal
        </button>
      </div>

      <h4>Barang dalam {isGroup ? 'kumpulan' : 'pilihan'}</h4>
      <div className="multi-list">
        {group.map((it) => (
          <button key={it.id} onClick={() => st.select(it.id, { single: true })} title="Pilih barang ini sahaja">
            <span>{it.label?.trim() || getCatalogEntry(it.type)?.name || it.type}</span>
            <small>{it.label?.trim() ? getCatalogEntry(it.type)?.name.split(/\s+(?:\d|\+|\()/)[0] : ''}</small>
          </button>
        ))}
      </div>

      <div className="row2 actions">
        <button className="btn" onClick={() => st.duplicateMany(group.map((i) => i.id))}>
          ⧉ Salin semua
        </button>
        <button className="btn danger" onClick={() => st.removeMany(group.map((i) => i.id))}>
          🗑 Padam semua
        </button>
      </div>
      <button className="link" onClick={() => st.select(null)}>
        Batal pilih (Esc)
      </button>
    </div>
  )
}

export default function Inspector() {
  const selected = useStore((s) => s.plan.items.find((i) => i.id === s.selectedId))
  const multi = useStore((s) => s.selectedIds)
  const [tab, setTab] = useState('props')
  return (
    <aside className="inspector">
      <div className="tabs">
        <button className={tab === 'props' ? 'on' : ''} onClick={() => setTab('props')}>
          {multi.length > 1 ? `${multi.length} dipilih` : selected ? 'Barang dipilih' : 'Tapak'}
        </button>
        <button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>
          Senarai & Kos
        </button>
      </div>
      <div className="inspector-body">
        {tab === 'list' ? <Summary /> : multi.length > 1 ? <MultiPanel ids={multi} /> : selected ? <ItemProps key={selected.id} item={selected} /> : <VenuePanel />}
      </div>
    </aside>
  )
}
