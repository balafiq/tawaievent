// Katalog barang terbina dalam (dimodelkan secara prosedur dengan three.js).
// Semua ukuran dalam meter; hadapan barang menghadap +Z; tapak pada y=0.
import * as THREE from 'three'
import { M, mat, box, cyl, sphere, pyramid, valance, frameRect, beam, textTexture, markRoof, group, mesh } from './parts.js'

export const CATEGORIES = ['Khemah', 'Perabot', 'Pentas & Hiasan', 'Teknikal', 'Kemudahan']

export const FT = 0.3048
const FT10 = 10 * FT
const FT20 = 20 * FT
const FT40 = 40 * FT

// ---------- Khemah ----------

function cornerPoles(g, w, d, H, t = 0.08) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      g.add(box(t, H, t, M.steel(), sx * (w / 2 - t / 2), H / 2, sz * (d / 2 - t / 2)))
      g.add(box(0.22, 0.012, 0.22, M.steel(), sx * (w / 2 - t / 2), 0.006, sz * (d / 2 - t / 2)))
    }
}

/** Khemah piramid (seperti gambar rujukan): 4 tiang, bumbung piramid, langsir berkelok. */
function pyramidTent(w = 6, d = 6, H = 2.6, rise = 2.3) {
  const g = new THREE.Group()
  cornerPoles(g, w, d, H)
  g.add(frameRect(w - 0.08, d - 0.08, H - 0.05))
  const rafters = new THREE.Group()
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) rafters.add(beam([sx * (w / 2 - 0.05), H, sz * (d / 2 - 0.05)], [0, H + rise - 0.2, 0], 0.05, M.steel()))
  g.add(markRoof(rafters))
  const roof = pyramid(w + 0.04, rise, d + 0.04, M.fabricFlat())
  roof.position.y = H
  g.add(markRoof(group(roof, cyl(0.025, 0.035, 0.35, M.steel(), 0, H + rise + 0.1, 0, 8))))
  g.add(valance(w + 0.04, d + 0.04, H + 0.01, 0.32))
  return g
}

function gableRoofGeometry(w, d, rise) {
  const a = [-w / 2, 0, -d / 2], b = [-w / 2, 0, d / 2], c = [0, rise, d / 2], e = [0, rise, -d / 2]
  const f = [w / 2, 0, -d / 2], h = [w / 2, 0, d / 2]
  const tris = [a, b, c, a, c, e, f, e, c, f, c, h, b, h, c, a, e, f]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3))
  geo.computeVertexNormals()
  return geo
}

/**
 * Khemah politent: bumbung A (gable) dengan span 40 kaki (paksi z). Setiap bay 20 kaki panjang (paksi x)
 * dan tiang hanya pada setiap rangka bay: 1 bay = 4 kaki, 2 bay = 6 kaki, 3 bay = 8 kaki, ...
 */
function politent(bays = 1, bay = FT20, span = FT40, H = 2.6, rise = 2.2) {
  const g = new THREE.Group()
  const L = bays * bay
  const t = 0.1
  const poles = []
  for (let i = 0; i <= bays; i++) {
    const x0 = -L / 2 + i * bay
    const x = Math.max(-L / 2 + t / 2, Math.min(L / 2 - t / 2, x0))
    for (const sz of [-1, 1]) {
      const z = sz * (span / 2 - t / 2)
      g.add(box(t, H, t, M.steel(), x, H / 2, z))
      g.add(box(0.24, 0.012, 0.24, M.steel(), x, 0.006, z))
      poles.push([x0, sz * (span / 2)])
    }
    // rangka portal (kasau) pada setiap barisan tiang
    const r = new THREE.Group()
    r.add(beam([x, H - 0.06, -span / 2], [x, H + rise - 0.16, 0], 0.07, M.steel()))
    r.add(beam([x, H - 0.06, span / 2], [x, H + rise - 0.16, 0], 0.07, M.steel()))
    g.add(markRoof(r))
  }
  g.add(frameRect(L - t, span - t, H - 0.05))
  g.add(markRoof(box(L, 0.08, 0.08, M.steel(), 0, H + rise - 0.17, 0)))
  const roof = mesh(gableRoofGeometry(span + 0.06, L + 0.06, rise), M.fabric(), 0, H, 0)
  roof.rotation.y = Math.PI / 2 // rabung sepanjang bay (paksi x)
  g.add(markRoof(roof))
  // langsir hanya pada dua sisi panjang; hujung depan/belakang (segi tiga bumbung) dibiarkan kosong
  const v = valance(L + 0.06, span + 0.06, H + 0.01, 0.3, M.fabric(), { sidesOnly: true })
  v.userData.valance.poles = poles
  v.userData.valance.swagGaps = { x: bays, z: 0 } // swag terus dari tiang ke tiang, tiada di hujung
  g.add(v)
  return g
}

export const POLITENT_MAX_BAYS = 8
/** Jenis katalog politent untuk n bay (1 bay = 'khemah-politent'). */
export const politentType = (n) => (n === 1 ? 'khemah-politent' : `khemah-politent-${n}bay`)
/** Bilangan bay bagi jenis politent, atau 0 jika bukan politent. */
export const politentBays = (type) => (type === 'khemah-politent' || type === 'khemah-politent-12' ? 1 : +(/^khemah-politent-(\d+)bay$/.exec(type || '')?.[1] || 0))
const politentEntry = (n) => ({
  id: politentType(n),
  name: `Khemah Politent ${20 * n}×40 kaki (${n} bay)`,
  category: 'Khemah',
  nominal: { w: FT20 * n, d: FT40 },
  ...(n > 1 ? { hidden: true } : {}),
  build: () => politent(n)
})

export const SET_MEJA_SEATS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
/** Jenis katalog set meja bulat dengan n kerusi (10 kerusi = 'set-meja-bulat'). */
export const setMejaType = (n) => (n === 10 ? 'set-meja-bulat' : `set-meja-bulat-${n}`)
/** Bilangan kerusi bagi jenis set meja bulat, atau 0 jika bukan set meja. */
export const setMejaSeats = (type) => (type === 'set-meja-bulat' ? 10 : +(/^set-meja-bulat-(\d+)$/.exec(type || '')?.[1] || 0))
const setMejaEntry = (n) => ({
  id: setMejaType(n),
  name: `Set Meja Bulat + ${n} Kerusi`,
  category: 'Perabot',
  ...(n !== 10 ? { hidden: true } : {}),
  build: () => roundTableSet(n)
})

/** Khemah Arabic: bumbung melengkung cekung dengan puncak & langsir berhias emas; tiang dibiarkan kosong. */
function arabicTent(w = 6, d = 6, H = 2.5, rise = 2.9) {
  const g = new THREE.Group()
  cornerPoles(g, w, d, H, 0.09)
  g.add(frameRect(w - 0.09, d - 0.09, H - 0.05))
  const pts = []
  const steps = 16
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push(new THREE.Vector2(Math.SQRT1_2 * Math.pow(1 - t, 2.1) + 0.0001, t))
  }
  const geo = new THREE.LatheGeometry(pts, 4)
  geo.rotateY(Math.PI / 4)
  geo.scale(w + 0.06, rise, d + 0.06)
  const roof = mesh(geo, M.fabricFlat(), 0, H, 0)
  const finial = group(
    cyl(0.04, 0.05, 0.25, M.gold(), 0, H + rise + 0.1, 0, 10),
    sphere(0.09, M.gold(), 0, H + rise + 0.28, 0),
    cyl(0, 0.04, 0.3, M.gold(), 0, H + rise + 0.5, 0, 10)
  )
  g.add(markRoof(group(roof, finial)))
  g.add(valance(w + 0.06, d + 0.06, H + 0.01, 0.42, M.fabric(), { scallopDepth: 0.12, trim: M.gold() }))
  return g
}

// ---------- Perabot ----------

function banquetChair() {
  const g = new THREE.Group()
  const frame = M.gold()
  const cushion = mat('#9b1c31', { tint: true, roughness: 0.8 })
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.add(cyl(0.014, 0.014, 0.45, frame, sx * 0.19, 0.225, sz * 0.19, 8))
  g.add(box(0.42, 0.06, 0.42, cushion, 0, 0.475, 0))
  for (const sx of [-1, 1]) g.add(cyl(0.014, 0.014, 0.5, frame, sx * 0.19, 0.75, -0.2, 8))
  g.add(box(0.36, 0.3, 0.04, cushion, 0, 0.78, -0.2))
  g.add(box(0.42, 0.04, 0.04, frame, 0, 1.0, -0.2))
  return g
}

function plasticChair() {
  const g = new THREE.Group()
  const p = mat('#c62828', { tint: true, roughness: 0.45 })
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.add(cyl(0.018, 0.026, 0.44, p, sx * 0.19, 0.22, sz * 0.18, 8))
  g.add(box(0.44, 0.035, 0.42, p, 0, 0.445, 0))
  const back = box(0.44, 0.38, 0.03, p, 0, 0.67, -0.21)
  back.rotation.x = -0.12
  g.add(back)
  for (const sx of [-1, 1]) g.add(box(0.03, 0.18, 0.36, p, sx * 0.22, 0.56, -0.01))
  return g
}

function vipSofa() {
  const g = new THREE.Group()
  const f = mat('#7b2d26', { tint: true, roughness: 0.85 })
  g.add(box(1.8, 0.36, 0.82, f, 0, 0.24, 0))
  g.add(box(1.8, 0.5, 0.2, f, 0, 0.62, -0.31))
  for (const sx of [-1, 1]) g.add(box(0.18, 0.25, 0.82, f, sx * 0.81, 0.545, 0))
  g.add(box(1.84, 0.05, 0.24, M.gold(), 0, 0.89, -0.31))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.03, 0.02, 0.06, M.gold(), sx * 0.82, 0.03, sz * 0.34, 8))
  return g
}

function roundTable(r = 0.76) {
  const g = new THREE.Group()
  const cloth = mat('#ffffff', { tint: true, roughness: 0.9 })
  g.add(cyl(r + 0.02, r + 0.12, 0.72, cloth, 0, 0.36, 0, 32))
  g.add(cyl(r + 0.02, r + 0.02, 0.03, cloth, 0, 0.735, 0, 32))
  g.add(cyl(0.05, 0.07, 0.18, mat('#e8d9b0', { roughness: 0.3, metalness: 0.4 }), 0, 0.84, 0, 12))
  g.add(sphere(0.1, mat('#e86a92', { roughness: 0.8 }), 0, 0.97, 0, 10))
  return g
}

function roundTableSet(seats = 10) {
  const g = roundTable()
  // lebih 10 kerusi: tolak sedikit ke luar supaya kerusi tidak berlaga
  const chairR = 1.05 + Math.max(0, seats - 10) * 0.09
  for (let i = 0; i < seats; i++) {
    const a = (i / seats) * Math.PI * 2
    const c = banquetChair()
    c.position.set(Math.sin(a) * chairR, 0, Math.cos(a) * chairR)
    c.rotation.y = a + Math.PI
    g.add(c)
  }
  return g
}

function longTable(w = 1.8, d = 0.6) {
  const g = new THREE.Group()
  const cloth = mat('#ffffff', { tint: true, roughness: 0.9 })
  g.add(box(w + 0.04, 0.72, d + 0.04, cloth, 0, 0.36, 0))
  g.add(box(w + 0.06, 0.03, d + 0.06, cloth, 0, 0.735, 0))
  return g
}

function buffetTable() {
  const g = new THREE.Group()
  g.add(box(2.44, 0.72, 0.8, mat('#7b1e3a', { tint: true, roughness: 0.85 }), 0, 0.36, 0))
  g.add(box(2.46, 0.03, 0.82, M.white(), 0, 0.735, 0))
  for (let i = 0; i < 4; i++) {
    const x = -0.9 + i * 0.6
    g.add(box(0.5, 0.1, 0.34, M.steel(), x, 0.8, 0))
    const lid = mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.steel(), x, 0.85, 0)
    lid.scale.set(1.2, 0.5, 0.8)
    g.add(lid)
  }
  return g
}

// ---------- Pentas & Hiasan ----------

function stage(w = 8, d = 4, h = 0.6) {
  const g = new THREE.Group()
  g.add(box(w, 0.04, d, mat('#3b3f46', { roughness: 0.9 }), 0, h - 0.02, 0))
  g.add(box(w + 0.02, h - 0.04, d + 0.02, mat('#5b1220', { tint: true, roughness: 0.95 }), 0, (h - 0.04) / 2, 0))
  const stepMat = mat('#3b3f46', { roughness: 0.9 })
  const n = Math.max(1, Math.round(h / 0.2))
  for (const sx of [-1, 1]) {
    for (let i = 0; i < n - 1; i++) {
      const sh = (h * (n - 1 - i)) / n
      g.add(box(1.2, sh, 0.3, stepMat, sx * (w / 2 - 0.9), sh / 2, d / 2 + 0.15 + i * 0.3))
    }
  }
  return g
}

function pelamin() {
  const g = new THREE.Group()
  const fabric = mat('#e9d8a6', { tint: true, roughness: 0.8, side: THREE.DoubleSide })
  g.add(box(4, 0.45, 2.6, mat('#7a1f2b', { roughness: 0.9 }), 0, 0.225, 0))
  g.add(box(4.04, 0.04, 2.64, M.gold(), 0, 0.45, 0))
  g.add(box(4, 3.2, 0.12, fabric, 0, 0.45 + 1.6, -1.24))
  const arch = mesh(new THREE.TorusGeometry(1.4, 0.08, 10, 40, Math.PI), M.gold(), 0, 2.2, -1.15)
  g.add(arch)
  for (const sx of [-1, 1]) {
    g.add(cyl(0.12, 0.12, 2.6, M.white(), sx * 1.55, 0.45 + 1.3, -1.0, 16))
    g.add(sphere(0.2, M.gold(), sx * 1.55, 3.2, -1.0))
  }
  const sofa = vipSofa()
  sofa.position.set(0, 0.45, -0.4)
  g.add(sofa)
  const flowerColors = ['#f8bbd0', '#ffffff', '#e91e63']
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI
    g.add(sphere(0.1, mat(flowerColors[i % 3]), Math.cos(a) * 1.4, 2.2 + Math.sin(a) * 1.4, -1.05, 8))
  }
  return g
}

function gate(w = 3.6, H = 2.6) {
  const g = new THREE.Group()
  const pillar = mat('#ffffff', { tint: true, roughness: 0.7 })
  for (const sx of [-1, 1]) {
    g.add(box(0.5, 0.2, 0.5, M.gold(), sx * w / 2, 0.1, 0))
    g.add(box(0.36, H, 0.36, pillar, sx * w / 2, H / 2, 0))
  }
  const r = w / 2
  g.add(mesh(new THREE.TorusGeometry(r, 0.16, 12, 48, Math.PI), pillar, 0, H, 0))
  const colors = ['#f48fb1', '#ffffff', '#c2185b', '#fff59d']
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI
    for (const sz of [-1, 1]) g.add(sphere(0.11, mat(colors[(i + (sz > 0 ? 0 : 2)) % 4]), Math.cos(a) * r, H + Math.sin(a) * r, sz * 0.13, 8))
  }
  for (let i = 0; i < 8; i++)
    for (const sx of [-1, 1]) g.add(sphere(0.1, mat(colors[i % 4]), sx * (w / 2), 0.4 + i * 0.3, 0.2, 8))
  const tex = textTexture('SELAMAT DATANG')
  const side = mat('#7a1f2b')
  const sign = mesh(new THREE.BoxGeometry(2.6, 0.55, 0.05), [side, side, side, side, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })], 0, H + 0.55, 0)
  g.add(sign)
  return g
}

function backdrop(w = 6, h = 3) {
  const g = new THREE.Group()
  g.add(box(w, h, 0.05, mat('#14365c', { tint: true, roughness: 0.9 }), 0, h / 2 + 0.1, 0))
  for (const sx of [-1, 1]) {
    g.add(box(0.08, h + 0.1, 0.08, M.steel(), sx * (w / 2 + 0.04), (h + 0.1) / 2, -0.05))
    g.add(box(0.1, 0.02, 0.8, M.steel(), sx * (w / 2 + 0.04), 0.01, -0.05))
  }
  g.add(box(w + 0.16, 0.08, 0.08, M.steel(), 0, h + 0.14, -0.05))
  return g
}

function redCarpet(w = 1.2, d = 8) {
  return group(box(w, 0.012, d, mat('#b71c1c', { tint: true, roughness: 1 }), 0, 0.006, 0))
}

function plantPot() {
  const g = new THREE.Group()
  g.add(cyl(0.26, 0.2, 0.5, mat('#b87333', { roughness: 0.5, metalness: 0.3 }), 0, 0.25, 0, 20))
  const leaf = mat('#2e7d32', { roughness: 0.9 })
  g.add(sphere(0.38, leaf, 0, 0.9, 0, 12), sphere(0.28, leaf, 0.18, 1.2, 0.05, 10), sphere(0.25, leaf, -0.15, 1.25, -0.08, 10))
  return g
}

function rostrum() {
  const g = new THREE.Group()
  const wood = mat('#6d3b1e', { tint: true, roughness: 0.6 })
  g.add(box(0.7, 1.05, 0.5, wood, 0, 0.525, 0))
  const top = box(0.76, 0.04, 0.56, wood, 0, 1.1, 0.02)
  top.rotation.x = 0.25
  g.add(top)
  g.add(cyl(0.12, 0.12, 0.02, M.gold(), 0, 0.7, 0.26, 24).rotateX(Math.PI / 2))
  g.add(cyl(0.006, 0.006, 0.35, M.black(), 0.15, 1.28, 0.05, 6))
  return g
}

// ---------- Teknikal ----------

function speaker() {
  const g = new THREE.Group()
  g.add(cyl(0.02, 0.02, 1.6, M.black(), 0, 0.8, 0, 8))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    g.add(beam([0, 0.55, 0], [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], 0.025, M.black()))
  }
  g.add(box(0.36, 0.56, 0.32, mat('#22252a', { roughness: 0.5 }), 0, 1.85, 0))
  g.add(box(0.32, 0.5, 0.01, mat('#3d434b', { roughness: 0.95 }), 0, 1.85, 0.165))
  return g
}

function ledScreen(w = 4, h = 2.25) {
  const g = new THREE.Group()
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 288
  const ctx = c.getContext('2d')
  const grd = ctx.createLinearGradient(0, 0, 512, 288)
  grd.addColorStop(0, '#0b3d91')
  grd.addColorStop(1, '#6a1b9a')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, 512, 288)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('SKRIN LED', 256, 160)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const base = 0.9
  const screen = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.4 })
  const frame = M.black()
  g.add(mesh(new THREE.BoxGeometry(w, h, 0.12), [frame, frame, frame, frame, screen, frame], 0, base + h / 2, 0))
  for (const sx of [-1, 1]) {
    g.add(box(0.25, base + h + 0.2, 0.25, M.steel(), sx * (w / 2 + 0.15), (base + h + 0.2) / 2, -0.05))
    g.add(box(0.6, 0.03, 1.0, M.steel(), sx * (w / 2 + 0.15), 0.015, -0.05))
  }
  g.add(box(w + 0.55, 0.25, 0.25, M.steel(), 0, base + h + 0.2, -0.05))
  return g
}

function mistingFan() {
  const g = new THREE.Group()
  g.add(cyl(0.3, 0.32, 0.06, M.darkSteel(), 0, 0.03, 0, 20))
  g.add(cyl(0.03, 0.03, 1.5, M.steel(), 0, 0.78, 0, 8))
  const head = new THREE.Group()
  head.add(cyl(0.4, 0.4, 0.18, mat('#cfd8dc', { roughness: 0.4, metalness: 0.3 }), 0, 0, 0, 24, true))
  head.add(cyl(0.12, 0.12, 0.2, M.darkSteel(), 0, -0.05, 0, 12))
  head.rotation.x = Math.PI / 2
  head.position.set(0, 1.65, 0)
  g.add(head)
  g.add(cyl(0.12, 0.12, 0.4, mat('#1976d2', { roughness: 0.5 }), 0.2, 0.25, -0.15, 12))
  return g
}

function genset() {
  const g = new THREE.Group()
  g.add(box(2.6, 1.25, 1.1, mat('#f2c230', { tint: true, roughness: 0.6, metalness: 0.2 }), 0, 0.73, 0))
  g.add(box(2.7, 0.1, 1.15, M.darkSteel(), 0, 0.05, 0))
  g.add(cyl(0.06, 0.06, 0.35, M.darkSteel(), 0.9, 1.5, 0.2, 10))
  for (let i = 0; i < 6; i++) g.add(box(0.02, 0.6, 0.01, M.darkSteel(), -1.0 + i * 0.12, 0.8, 0.555))
  return g
}

// ---------- Kemudahan ----------

function portableToilet() {
  const g = new THREE.Group()
  g.add(box(1.15, 2.2, 1.15, mat('#1565c0', { tint: true, roughness: 0.5 }), 0, 1.1, 0))
  g.add(box(1.25, 0.12, 1.25, M.white(), 0, 2.26, 0))
  g.add(box(0.8, 1.9, 0.02, mat('#0d47a1', { roughness: 0.5 }), 0, 1.0, 0.58))
  g.add(box(0.08, 0.15, 0.03, M.steel(), 0.3, 1.0, 0.6))
  return g
}

function stanchions() {
  const g = new THREE.Group()
  for (const x of [-1, 1]) {
    g.add(cyl(0.16, 0.18, 0.04, M.gold(), x, 0.02, 0, 16))
    g.add(cyl(0.025, 0.025, 0.95, M.gold(), x, 0.5, 0, 10))
    g.add(sphere(0.045, M.gold(), x, 0.99, 0))
  }
  const rope = mesh(new THREE.TorusGeometry(1, 0.025, 8, 24, Math.PI), mat('#8e1b2b', { tint: true }), 0, 0.92, 0)
  rope.rotation.z = Math.PI
  rope.scale.set(1, 0.25, 1)
  g.add(rope)
  return g
}

// ---------- Senarai katalog ----------

export const BUILTINS = [
  // Saiz standard sewaan khemah di Malaysia (kaki → meter). "nominal" = jejak tiang (tanpa langsir).
  { id: 'khemah-piramid', name: 'Khemah Piramid 20×20 kaki', category: 'Khemah', nominal: { w: FT20, d: FT20 }, build: () => pyramidTent(FT20, FT20) },
  { id: 'khemah-arabic', name: 'Khemah Arabic 20×20 kaki', category: 'Khemah', nominal: { w: FT20, d: FT20 }, build: () => arabicTent(FT20, FT20) },
  ...Array.from({ length: POLITENT_MAX_BAYS }, (_, i) => politentEntry(i + 1)),
  { id: 'khemah-piramid-3', name: 'Kanopi Piramid 10×10 kaki', category: 'Khemah', nominal: { w: FT10, d: FT10 }, build: () => pyramidTent(FT10, FT10, 2.4, 1.2) },
  // Jenis lama (disorok daripada katalog) supaya pelan yang disimpan sebelum ini masih boleh dibuka.
  { id: 'khemah-politent-12', name: 'Khemah Politent 20×40 kaki (1 bay)', category: 'Khemah', hidden: true, nominal: { w: FT20, d: FT40 }, build: () => politent(1) },
  { id: 'khemah-arabic-5', name: 'Khemah Arabic 5×5 m', category: 'Khemah', hidden: true, build: () => arabicTent(5, 5, 2.5, 2.5) },

  { id: 'kerusi-banquet', name: 'Kerusi Banquet', category: 'Perabot', build: banquetChair },
  { id: 'kerusi-plastik', name: 'Kerusi Plastik', category: 'Perabot', build: plasticChair },
  { id: 'sofa-vip', name: 'Sofa VIP', category: 'Perabot', build: vipSofa },
  { id: 'meja-bulat', name: 'Meja Bulat 5 kaki', category: 'Perabot', build: () => roundTable() },
  setMejaEntry(10),
  ...SET_MEJA_SEATS.filter((n) => n !== 10).map(setMejaEntry),
  { id: 'meja-panjang', name: 'Meja Panjang 6 kaki', category: 'Perabot', build: () => longTable() },
  { id: 'meja-buffet', name: 'Meja Buffet / Katering', category: 'Perabot', build: buffetTable },

  { id: 'pentas', name: 'Pentas 8×4 m', category: 'Pentas & Hiasan', build: () => stage() },
  { id: 'pelamin', name: 'Pelamin', category: 'Pentas & Hiasan', build: pelamin },
  { id: 'pintu-gerbang', name: 'Pintu Gerbang', category: 'Pentas & Hiasan', build: () => gate() },
  { id: 'backdrop', name: 'Backdrop 6×3 m', category: 'Pentas & Hiasan', build: () => backdrop() },
  { id: 'karpet-merah', name: 'Karpet Merah 1.2×8 m', category: 'Pentas & Hiasan', build: () => redCarpet() },
  { id: 'pasu-pokok', name: 'Pasu Pokok Hiasan', category: 'Pentas & Hiasan', build: plantPot },
  { id: 'rostrum', name: 'Rostrum', category: 'Pentas & Hiasan', build: rostrum },

  { id: 'speaker', name: 'Speaker + Tripod', category: 'Teknikal', build: speaker },
  { id: 'skrin-led', name: 'Skrin LED 4×2.25 m', category: 'Teknikal', build: () => ledScreen() },
  { id: 'kipas-misting', name: 'Kipas Misting', category: 'Teknikal', build: mistingFan },
  { id: 'genset', name: 'Generator Set', category: 'Teknikal', build: genset },

  { id: 'tandas', name: 'Tandas Mudah Alih', category: 'Kemudahan', build: portableToilet },
  { id: 'tiang-q', name: 'Tiang Q + Tali', category: 'Kemudahan', build: stanchions }
]
