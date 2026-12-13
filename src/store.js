// Keadaan aplikasi (zustand): pelan majlis, pilihan, sejarah buat asal/semula, koleksi.
import { create } from 'zustand'

const AUTOSAVE_KEY = 'tawaievent.plan.v1'
const RATES_KEY = 'tawaievent.rates.v1'
const HISTORY_LIMIT = 150

export const uid = () => Math.random().toString(36).slice(2, 10)

export const GROUNDS = {
  rumput: 'Rumput',
  simen: 'Simen / Konkrit',
  tar: 'Tar / Parkir',
  jubin: 'Jubin (Dewan)',
  karpet: 'Karpet (Dewan)'
}

export const newPlan = () => ({
  name: 'Pelan Majlis Baharu',
  venue: { width: 40, depth: 30, ground: 'rumput' },
  items: [],
  shots: []
})

function loadJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v ?? fallback
  } catch {
    return fallback
  }
}

export function normalizePlan(p) {
  const base = newPlan()
  if (!p || typeof p !== 'object') return base
  const venue = { ...base.venue, ...(p.venue || {}) }
  venue.width = Math.min(500, Math.max(5, Number(venue.width) || 40))
  venue.depth = Math.min(500, Math.max(5, Number(venue.depth) || 30))
  if (!GROUNDS[venue.ground]) venue.ground = 'rumput'
  const items = (Array.isArray(p.items) ? p.items : [])
    .filter((it) => it && typeof it.type === 'string')
    .map((it) => ({
      id: typeof it.id === 'string' ? it.id : uid(),
      type: it.type,
      x: Number(it.x) || 0,
      z: Number(it.z) || 0,
      rot: Number(it.rot) || 0,
      sx: Number(it.sx) || 1,
      sy: Number(it.sy) || 1,
      sz: Number(it.sz) || 1,
      color: typeof it.color === 'string' ? it.color : null,
      label: typeof it.label === 'string' ? it.label : '',
      scallop: normalizeScallop(it.scallop),
      ...(typeof it.group === 'string' && it.group ? { group: it.group } : {})
    }))
  return { name: typeof p.name === 'string' ? p.name : base.name, venue, items, underlay: normalizeUnderlay(p.underlay), shots: normalizeShots(p.shots) }
}

const HEX = /^#[0-9a-f]{6}$/i
/** Pilihan langsir (scallop) khemah: null = asal; { layers: 0|1|2, c1, c2 }. */
export function normalizeScallop(sc) {
  if (!sc || typeof sc !== 'object') return null
  const layers = [0, 1, 2].includes(Number(sc.layers)) ? Number(sc.layers) : 1
  return {
    layers,
    c1: HEX.test(sc.c1) ? sc.c1.toLowerCase() : '#ffffff',
    c2: HEX.test(sc.c2) ? sc.c2.toLowerCase() : '#d4a62a',
    legs: !!sc.legs,
    c3: HEX.test(sc.c3) ? sc.c3.toLowerCase() : null
  }
}

export const SHOT_MOVES = { diam: 'Diam', zoom: 'Zum masuk', pusing: 'Pusing perlahan', naik: 'Naik ke atas' }
const vec3 = (v) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v.map((n) => +n.toFixed(3)) : null)

/** Babak video: sudut kamera tersimpan (kedudukan + sasaran), tempoh & gerakan. */
export function normalizeShots(list) {
  return (Array.isArray(list) ? list : [])
    .map((b) => {
      const pos = vec3(b?.pos)
      const target = vec3(b?.target)
      if (!pos || !target) return null
      return {
        id: typeof b.id === 'string' ? b.id : uid(),
        name: typeof b.name === 'string' ? b.name.slice(0, 60) : '',
        pos,
        target,
        hold: Math.min(30, Math.max(1, Number(b.hold) || 3)),
        move: SHOT_MOVES[b.move] ? b.move : 'zoom',
        thumb: typeof b.thumb === 'string' && b.thumb.startsWith('data:image/') && b.thumb.length < 60000 ? b.thumb : null
      }
    })
    .filter(Boolean)
    .slice(0, 30)
}

/** Imej peta/pelan tapak sebenar sebagai lapisan bawah (skala dalam meter). */
export function normalizeUnderlay(u) {
  if (!u || typeof u !== 'object' || typeof u.src !== 'string' || !u.src.startsWith('data:image/')) return null
  const w = Number(u.w)
  const d = Number(u.d)
  if (!(w > 0 && d > 0)) return null
  return {
    src: u.src,
    w,
    d,
    x: Number(u.x) || 0,
    z: Number(u.z) || 0,
    rot: Number(u.rot) || 0,
    opacity: Math.min(1, Math.max(0.1, Number(u.opacity) || 1)),
    visible: u.visible !== false,
    name: typeof u.name === 'string' ? u.name.slice(0, 120) : ''
  }
}

const snapshot = (s) => s.plan

/**
 * Pilihan: selectedIds = semua barang dipilih; selectedId = barang tunggal (hanya bila tepat satu dipilih).
 * Setiap kemas kini yang menetapkan selectedId sahaja turut menyelaraskan selectedIds, dan barang yang
 * sudah tiada dibuang daripada pilihan.
 */
function syncSelection(next, prev) {
  const v = { ...next }
  if ('selectedId' in v && !('selectedIds' in v)) v.selectedIds = v.selectedId ? [v.selectedId] : []
  if ('selectedIds' in v && !('selectedId' in v)) v.selectedId = v.selectedIds.length === 1 ? v.selectedIds[0] : null
  if (v.plan) {
    const ids = v.selectedIds ?? prev.selectedIds
    const alive = new Set(v.plan.items.map((i) => i.id))
    const kept = ids.filter((id) => alive.has(id))
    if (kept.length !== ids.length) {
      v.selectedIds = kept
      v.selectedId = kept.length === 1 ? kept[0] : null
    }
  }
  return v
}

/** Ahli kumpulan bagi barang (atau barang itu sahaja jika tiada kumpulan). */
export function groupMembers(items, id) {
  const it = items.find((i) => i.id === id)
  if (!it) return []
  return it.group ? items.filter((i) => i.group === it.group).map((i) => i.id) : [id]
}

export const useStore = create((rawSet, get) => {
  const set = (p, replace) => rawSet((s) => syncSelection(typeof p === 'function' ? p(s) : p, s), replace)
  return {
  plan: normalizePlan(loadJSON(AUTOSAVE_KEY, null)),
  selectedId: null,
  selectedIds: [],
  multiMode: false,
  view: '3d', // '3d' | '2d'
  showRoofs: true,
  showLabels: true,
  snap: true,
  snapStep: 0.5,
  dragging: false,
  past: [],
  future: [],
  library: [],
  libraryState: 'idle', // idle | loading | ready | offline
  rates: loadJSON(RATES_KEY, {}),
  dialog: null, // 'upload' | 'generate' | null
  cameraNonce: 0,
  confirmBox: null, // { text, okText, resolve }
  toast: null,

  // ---------- sejarah ----------
  record() {
    const { past } = get()
    set({ past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(get())], future: [] })
  },
  undo() {
    const { past, future, plan } = get()
    if (!past.length) return
    const prev = past[past.length - 1]
    // Babak video bukan sebahagian susun atur — kekal walaupun buat asal.
    set({ plan: { ...prev, shots: plan.shots }, past: past.slice(0, -1), future: [plan, ...future], selectedId: prev.items.some((i) => i.id === get().selectedId) ? get().selectedId : null })
  },
  redo() {
    const { past, future, plan } = get()
    if (!future.length) return
    set({ plan: { ...future[0], shots: plan.shots }, future: future.slice(1), past: [...past, plan] })
  },

  // ---------- pelan ----------
  setPlan(plan, { record = true } = {}) {
    if (record) get().record()
    set({ plan: normalizePlan(plan), selectedId: null })
  },
  resetPlan() {
    get().record()
    set({ plan: newPlan(), selectedId: null })
  },
  setShots(shots) {
    set((s) => ({ plan: { ...s.plan, shots: normalizeShots(typeof shots === 'function' ? shots(s.plan.shots) : shots) } }))
  },
  setPlanName(name) {
    set((s) => ({ plan: { ...s.plan, name } }))
  },
  setVenue(patch, { record = true } = {}) {
    if (record) get().record()
    set((s) => ({ plan: { ...s.plan, venue: { ...s.plan.venue, ...patch } } }))
  },
  setUnderlay(u, { record = true } = {}) {
    if (record) get().record()
    set((s) => ({ plan: { ...s.plan, underlay: u ? normalizeUnderlay({ ...(s.plan.underlay || {}), ...u }) : null } }))
  },
  addItem(type, x, z, extra = {}) {
    get().record()
    const item = { id: uid(), type, x, z, rot: 0, sx: 1, sy: 1, sz: 1, color: null, label: '', ...extra }
    set((s) => ({ plan: { ...s.plan, items: [...s.plan.items, item] }, selectedId: item.id }))
    return item
  },
  updateItem(id, patch, { record = true } = {}) {
    if (record) get().record()
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) } }))
  },
  /** Tambah/padam/kemas kini banyak barang sekali gus — satu langkah buat asal (untuk arahan chat). */
  applyBatch({ add = [], remove = [], update = {} }, { select } = {}) {
    get().record()
    const rm = new Set(remove)
    const added = add.map((a) => ({ id: uid(), rot: 0, sx: 1, sy: 1, sz: 1, color: null, label: '', ...a }))
    set((s) => ({
      plan: {
        ...s.plan,
        items: [...s.plan.items.filter((it) => !rm.has(it.id)).map((it) => (update[it.id] ? { ...it, ...update[it.id] } : it)), ...added]
      },
      selectedId: select !== undefined ? select : rm.has(s.selectedId) ? null : s.selectedId
    }))
    return added
  },
  removeItem(id) {
    if (!id) return
    get().record()
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.filter((it) => it.id !== id) }, selectedId: s.selectedId === id ? null : s.selectedId }))
  },
  duplicateItem(id, offset = 1) {
    const it = get().plan.items.find((i) => i.id === id)
    if (!it) return
    get().record()
    const copy = { ...it, id: uid(), x: it.x + offset, z: it.z + offset }
    set((s) => ({ plan: { ...s.plan, items: [...s.plan.items, copy] }, selectedId: copy.id }))
  },
  /** Gandakan barang dalam grid (baris × lajur) — berguna untuk menyusun kerusi/meja. */
  arrayItem(id, rows, cols, dx, dz, { h = 'right', v = 'front' } = {}) {
    const it = get().plan.items.find((i) => i.id === id)
    if (!it) return
    rows = Math.max(1, Math.min(100, Math.round(rows)))
    cols = Math.max(1, Math.min(100, Math.round(cols)))
    get().record()
    const a = (it.rot * Math.PI) / 180
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    // arah susunan dalam paksi tempatan barang: lajur ke kanan (+x) / kiri (-x) / tengah,
    // baris ke depan (+z) / belakang (-z) / tengah. "Tengah" = susunan berpusat pada barang asal.
    const offX = (c) => (h === 'left' ? -c : h === 'center' ? c - (cols - 1) / 2 : c) * dx
    const offZ = (r) => (v === 'back' ? -r : v === 'center' ? r - (rows - 1) / 2 : r) * dz
    const at = (r, c) => {
      const lx = offX(c)
      const lz = offZ(r)
      return { x: it.x + lx * cos + lz * sin, z: it.z - lx * sin + lz * cos }
    }
    const copies = []
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) if (r || c) copies.push({ ...it, id: uid(), ...at(r, c) })
    const first = at(0, 0) // barang asal mengambil petak pertama (berubah hanya jika "tengah")
    set((s) => ({
      plan: { ...s.plan, items: [...s.plan.items.map((i) => (i.id === id ? { ...i, ...first } : i)), ...copies] },
    }))
  },
  clearItems() {
    get().record()
    set((s) => ({ plan: { ...s.plan, items: [] }, selectedId: null }))
  },

  /** Kemas kini banyak barang tanpa langkah sejarah berasingan (untuk seret kumpulan). */
  updateMany(update, { record = true } = {}) {
    if (record) get().record()
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.map((it) => (update[it.id] ? { ...it, ...update[it.id] } : it)) } }))
  },
  removeMany(ids) {
    if (!ids?.length) return
    get().record()
    const rm = new Set(ids)
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.filter((it) => !rm.has(it.id)) }, selectedIds: [] }))
  },
  /** Salin barang dipilih (kumpulan disalin sebagai kumpulan baharu) dan pilih salinannya. */
  duplicateMany(ids, offset = 1) {
    const src = get().plan.items.filter((i) => ids.includes(i.id))
    if (!src.length) return
    get().record()
    const gmap = {}
    const copies = src.map((it) => ({ ...it, id: uid(), x: it.x + offset, z: it.z + offset, ...(it.group ? { group: (gmap[it.group] ||= 'g' + uid()) } : {}) }))
    set((s) => ({ plan: { ...s.plan, items: [...s.plan.items, ...copies] }, selectedIds: copies.map((c) => c.id) }))
  },
  /** Jadikan barang dipilih satu kumpulan kekal (klik mana-mana ahli = pilih semua). */
  groupSelection() {
    const ids = get().selectedIds
    if (ids.length < 2) return null
    get().record()
    const g = 'g' + uid()
    const set1 = new Set(ids)
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.map((it) => (set1.has(it.id) ? { ...it, group: g } : it)) } }))
    return g
  },
  ungroupSelection() {
    const ids = new Set(get().selectedIds)
    if (!get().plan.items.some((i) => ids.has(i.id) && i.group)) return
    get().record()
    set((s) => ({ plan: { ...s.plan, items: s.plan.items.map((it) => (ids.has(it.id) && it.group ? (({ group, ...rest }) => rest)(it) : it)) } }))
  },

  // ---------- UI ----------
  /** Pilih barang. add = tambah/buang daripada pilihan (Shift/Ctrl); single = abaikan kumpulan (Alt). */
  select(id, { add = false, single = false } = {}) {
    if (!id) return set({ selectedIds: [] })
    const items = get().plan.items
    const members = single ? [id] : groupMembers(items, id)
    if (!add) return set({ selectedIds: members })
    const cur = get().selectedIds
    const allIn = members.every((m) => cur.includes(m))
    set({ selectedIds: allIn ? cur.filter((x) => !members.includes(x)) : [...cur, ...members.filter((m) => !cur.includes(m))] })
  },
  /** Pilih senarai barang (kotak pilih / "pilih semua"); kumpulan dikembangkan. */
  selectMany(ids, { add = false } = {}) {
    const items = get().plan.items
    const out = new Set(add ? get().selectedIds : [])
    for (const id of ids) for (const m of groupMembers(items, id)) out.add(m)
    set({ selectedIds: [...out] })
  },
  setMultiMode(on) {
    set({ multiMode: on })
  },
  setView(view) {
    set({ view })
  },
  resetCamera() {
    set((s) => ({ cameraNonce: s.cameraNonce + 1 }))
  },
  toggleLabels() {
    set((s) => ({ showLabels: !s.showLabels }))
  },
  toggleRoofs() {
    set((s) => ({ showRoofs: !s.showRoofs }))
  },
  toggleSnap() {
    set((s) => ({ snap: !s.snap }))
  },
  setDragging(dragging) {
    set({ dragging })
  },
  /** Dialog pengesahan dalam app (window.confirm tidak berfungsi dalam sesetengah pelayar/bingkai). */
  ask(text, okText = 'Ya') {
    return new Promise((resolve) => set({ confirmBox: { text, okText, resolve } }))
  },
  answer(ok) {
    get().confirmBox?.resolve(ok)
    set({ confirmBox: null })
  },
  openDialog(dialog) {
    set({ dialog })
  },
  notify(text, kind = 'info') {
    const toast = { text, kind, id: uid() }
    set({ toast })
    setTimeout(() => get().toast?.id === toast.id && set({ toast: null }), 3500)
  },
  setRate(type, value) {
    const rates = { ...get().rates, [type]: value }
    localStorage.setItem(RATES_KEY, JSON.stringify(rates))
    set({ rates })
  },

  // ---------- koleksi ----------
  setLibrary(library, libraryState = 'ready') {
    set({ library, libraryState })
  }
}
})

// Simpan automatik ke localStorage
let saveTimer
let warnedQuota = false
useStore.subscribe((s, prev) => {
  if (s.plan === prev.plan) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(s.plan))
    } catch {
      if (!warnedQuota) useStore.getState().notify('Pelan terlalu besar untuk simpan automatik dalam pelayar — guna butang Simpan.', 'error')
      warnedQuota = true
    }
  }, 300)
})
