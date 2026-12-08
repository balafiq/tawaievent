// Dialog tetapkan saiz tapak: lebar × dalam (meter atau kaki), pratetap & jenis permukaan.
import { useMemo, useState } from 'react'
import { useStore, GROUNDS } from '../store.js'
import { VENUE_MIN, VENUE_MAX } from './Scene.jsx'

const FT = 0.3048

export const VENUE_PRESETS = [
  { name: 'Halaman rumah', w: 15, d: 10, ground: 'rumput' },
  { name: 'Dewan orang ramai', w: 30, d: 18, ground: 'jubin' },
  { name: 'Dewan besar / ballroom', w: 45, d: 30, ground: 'karpet' },
  { name: 'Tapak parkir', w: 50, d: 30, ground: 'tar' },
  { name: 'Padang sekolah', w: 80, d: 50, ground: 'rumput' },
  { name: 'Padang bola sepak', w: 100, d: 64, ground: 'rumput' }
]

const round = (v, unit) => +(unit === 'ft' ? v / FT : v).toFixed(unit === 'ft' ? 0 : 1)

export default function VenueDialog() {
  const venue = useStore((s) => s.plan.venue)
  const items = useStore((s) => s.plan.items)
  const isNew = useStore((s) => s.dialog === 'venue-new')
  const close = () => useStore.getState().openDialog(null)
  const [unit, setUnit] = useState('m')
  const [w, setW] = useState(String(venue.width))
  const [d, setD] = useState(String(venue.depth))
  const [ground, setGround] = useState(venue.ground)

  const toM = (v) => (unit === 'ft' ? v * FT : v)
  const wm = toM(parseFloat(w))
  const dm = toM(parseFloat(d))
  const valid = [wm, dm].every((v) => Number.isFinite(v) && v >= VENUE_MIN && v <= VENUE_MAX)
  const outside = useMemo(() => (valid ? items.filter((i) => Math.abs(i.x) > wm / 2 || Math.abs(i.z) > dm / 2).length : 0), [items, wm, dm, valid])

  const switchUnit = (u) => {
    if (u === unit) return
    const conv = (s) => {
      const v = parseFloat(s)
      if (!Number.isFinite(v)) return s
      return String(u === 'ft' ? Math.round(v / FT) : +(v * FT).toFixed(1))
    }
    setW(conv(w))
    setD(conv(d))
    setUnit(u)
  }
  const preset = (p) => {
    setW(String(round(p.w, unit)))
    setD(String(round(p.d, unit)))
    setGround(p.ground)
  }
  const save = () => {
    if (!valid) return
    useStore.getState().setVenue({ width: +wm.toFixed(2), depth: +dm.toFixed(2), ground })
    useStore.getState().resetCamera()
    useStore.getState().notify(`Saiz tapak: ${+wm.toFixed(1)} × ${+dm.toFixed(1)} m`)
    close()
  }
  const lo = round(VENUE_MIN, unit)
  const hi = round(VENUE_MAX, unit)
  const aspect = valid ? wm / dm : 1

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <header>
          <h2>{isNew ? 'Pelan baharu: saiz tapak' : 'Saiz Tapak'}</h2>
          <button type="button" className="x" onClick={close} aria-label="Tutup">
            ×
          </button>
        </header>
        <p className="muted">Tetapkan ukuran kawasan majlis. Anda juga boleh seret bulatan di tepi dan bucu tapak terus dalam pelan.</p>

        <div className="seg unit-seg">
          <button type="button" className={unit === 'm' ? 'on' : ''} onClick={() => switchUnit('m')}>
            Meter
          </button>
          <button type="button" className={unit === 'ft' ? 'on' : ''} onClick={() => switchUnit('ft')}>
            Kaki
          </button>
        </div>

        <div className="venue-edit">
          <div className="row2">
            <label className="field">
              <span>Lebar (kiri–kanan)</span>
              <div className="input-suffix">
                <input type="number" inputMode="decimal" min={lo} max={hi} step="any" value={w} onChange={(e) => setW(e.target.value)} autoFocus />
                <em>{unit === 'ft' ? 'kaki' : 'm'}</em>
              </div>
            </label>
            <label className="field">
              <span>Dalam (depan–belakang)</span>
              <div className="input-suffix">
                <input type="number" inputMode="decimal" min={lo} max={hi} step="any" value={d} onChange={(e) => setD(e.target.value)} />
                <em>{unit === 'ft' ? 'kaki' : 'm'}</em>
              </div>
            </label>
          </div>
          <div className="venue-preview" aria-hidden="true">
            <div style={aspect >= 1 ? { width: '100%', aspectRatio: aspect } : { height: '100%', aspectRatio: aspect }}>
              <span>{valid ? `${+wm.toFixed(1)} × ${+dm.toFixed(1)} m` : '—'}</span>
            </div>
          </div>
        </div>

        <button type="button" className="btn block map-btn" onClick={() => useStore.getState().openDialog('map')}>
          🗺 Guna tapak sebenar daripada Google Maps…
        </button>

        <h4 className="sub">Pratetap</h4>
        <div className="chips">
          {VENUE_PRESETS.map((p) => (
            <button type="button" key={p.name} className="chip" onClick={() => preset(p)}>
              {p.name} · {p.w}×{p.d} m
            </button>
          ))}
        </div>

        <label className="field">
          <span>Permukaan</span>
          <select value={ground} onChange={(e) => setGround(e.target.value)}>
            {Object.entries(GROUNDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>

        {valid ? (
          <div className="dims">
            Keluasan: <b>{Math.round(wm * dm).toLocaleString('ms-MY')} m²</b> ({Math.round((wm * dm) / (FT * FT)).toLocaleString('ms-MY')} kaki persegi)
            {outside > 0 && <div className="warn">⚠ {outside} barang akan berada di luar sempadan tapak baharu.</div>}
          </div>
        ) : (
          <div className="error">
            Saiz mesti antara {lo} dan {hi} {unit === 'ft' ? 'kaki' : 'meter'}.
          </div>
        )}

        <footer>
          <button type="button" className="btn" onClick={close}>
            {isNew ? 'Kekalkan' : 'Batal'}
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            Tetapkan saiz
          </button>
        </footer>
      </form>
    </div>
  )
}
