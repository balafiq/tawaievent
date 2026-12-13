// Katalog barang terbina dalam (dimodelkan secara prosedur dengan three.js).
// Semua ukuran dalam meter; hadapan barang menghadap +Z; tapak pada y=0.
import * as THREE from 'three'
import { M, mat, box, cyl, sphere, pyramid, valance, frameRect, beam, textTexture, markRoof, group, mesh } from './parts.js'

export const CATEGORIES = ['Khemah', 'Perabot', 'Pentas & Hiasan', 'Booth & Pameran', 'Kenderaan', 'Sukan & Permainan', 'Teknikal', 'Kemudahan']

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

// ---------- Kenderaan & booth ----------

/** Lekatan (decal) lut sinar daripada kanvas: draw(ctx, w, h). */
function decal(w, h, draw, pxPerM = 180) {
  const c = document.createElement('canvas')
  c.width = Math.min(2048, Math.round(w * pxPerM))
  c.height = Math.min(1024, Math.round(h * pxPerM))
  draw(c.getContext('2d'), c.width, c.height)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
}

/**
 * Satah decal pada kedua-dua sisi kenderaan (x = ±x). draw(ctx, w, h, X) melukis grafik; X(f) menukar
 * kedudukan mendatar (0 = belakang, 1 = hadapan) kepada piksel. Grafik dicerminkan antara sisi
 * (hadapan sentiasa ke arah kepala kenderaan) tetapi tulisan kekal boleh dibaca.
 */
function sidePlanes(w, h, z, y, x, draw) {
  const g = new THREE.Group()
  for (const sx of [-1, 1]) {
    // sisi -x: hadapan (+z) di kanan tekstur; sisi +x: hadapan di kiri
    const material = decal(w, h, (ctx, cw, ch) => draw(ctx, cw, ch, (f) => (sx < 0 ? f : 1 - f) * cw))
    const m = mesh(new THREE.PlaneGeometry(w, h), material, sx * x, y, z)
    m.rotation.y = sx * Math.PI / 2
    m.castShadow = false
    g.add(m)
  }
  return g
}

function wheel(r, wdt, x, y, z, hub = M.steel()) {
  const g = new THREE.Group()
  const t = cyl(r, r, wdt, mat('#16181b', { roughness: 0.9 }), 0, 0, 0, 24)
  const h = cyl(r * 0.55, r * 0.55, wdt + 0.02, hub, 0, 0, 0, 16)
  g.add(t, h)
  g.rotation.z = Math.PI / 2
  g.position.set(x, y, z)
  return g
}

/** Profil sisi (u = ke hadapan, y) diekstrud selebar W, berpusat pada x = 0. */
function profileBody(pts, W, material, bevel = 0.05) {
  const shape = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 })
  geo.rotateY(-Math.PI / 2)
  geo.translate(W / 2 - bevel, 0, 0)
  geo.computeVertexNormals()
  return mesh(geo, material)
}

/** Cermin condong dari titik a ke b dalam satah (z, y). */
function slantGlass(a, b, wdt, material, out = 0.03) {
  const dz = b[0] - a[0], dy = b[1] - a[1]
  const len = Math.hypot(dz, dy)
  const m = box(wdt, len, 0.02, material)
  const nz = dy / len, ny = -dz / len
  m.position.set(0, (a[1] + b[1]) / 2 + ny * out, (a[0] + b[0]) / 2 + nz * out)
  m.rotation.x = Math.atan2(dz, dy)
  return m
}

const GLASS = () => mat('#1d2733', { roughness: 0.12, metalness: 0.6 })

/** Van kaunter bergerak (bumbung tinggi), badan hitam dengan jalur kuning & perak. */
function mobileVan() {
  const L = 5.9, W = 2.05, y0 = 0.42, top = 2.55
  const g = new THREE.Group()
  const body = mat('#15171a', { tint: true, roughness: 0.35, metalness: 0.45 })
  const hoodA = [2.25, 1.3], wsTop = [1.32, 2.28]
  g.add(profileBody([[-L / 2, y0], [L / 2, y0], [L / 2, 0.95], [2.82, 1.16], hoodA, wsTop, [1.08, top], [-L / 2 + 0.05, top], [-L / 2, top - 0.05]], W, body))
  g.add(slantGlass(hoodA, wsTop, W - 0.3, GLASS()))
  // tingkap pintu pemandu/penumpang
  for (const sx of [-1, 1]) g.add(box(0.02, 0.5, 0.55, GLASS(), sx * (W / 2 + 0.005), 1.78, 1.22))
  // grafik sisi: tingkap penumpang, jalur kuning & perak, tulisan
  const sideW = 4.05, sideH = top - y0 - 0.08
  const livery = (ctx, w, h, F) => {
    const X = (z) => F((z + L / 2) / sideW)
    const Y = (y) => h - ((y - y0) / sideH) * h
    ctx.fillStyle = '#1d2733'
    for (const [a, b] of [[-2.65, -1.75], [-1.65, -0.6], [-0.5, 0.75]]) ctx.fillRect(Math.min(X(a), X(b)), Y(2.22), Math.abs(X(b) - X(a)), Y(1.62) - Y(2.22))
    const band = (pts, color) => {
      ctx.fillStyle = color
      ctx.beginPath()
      pts.forEach(([z, y], i) => (i ? ctx.lineTo(X(z), Y(y)) : ctx.moveTo(X(z), Y(y))))
      ctx.closePath()
      ctx.fill()
    }
    band([[-2.95, 0.5], [-2.1, 0.5], [0.2, 1.55], [-0.4, 1.55]], '#f5c400')
    band([[-1.8, 0.5], [-1.45, 0.5], [0.75, 1.5], [0.45, 1.5]], '#c9ced6')
    band([[-0.6, 0.5], [0.3, 0.5], [1.05, 0.95], [1.05, 1.3]], '#f5c400')
    band([[-2.95, 2.25], [-2.3, 2.25], [-1.6, 2.5], [-2.95, 2.5]], '#f5c400')
    band([[0.2, 2.3], [1.05, 2.3], [1.05, 2.45], [0.4, 2.45]], '#f5c400')
    ctx.fillStyle = '#ffffff'
    ctx.font = `italic bold ${Math.round(h * 0.085)}px Arial, sans-serif`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText('KAUNTER BERGERAK', X(-1.35), Y(2.37))
    ctx.font = `italic bold ${Math.round(h * 0.11)}px Arial, sans-serif`
    ctx.fillText('SEDIA MEMBANTU', X(-0.55), Y(1.05))
  }
  g.add(sidePlanes(sideW, sideH, -L / 2 + sideW / 2, y0 + sideH / 2 + 0.02, W / 2 + 0.012, livery))
  // hadapan: gril, lampu, bampar
  g.add(box(1.3, 0.3, 0.05, M.black(), 0, 0.82, L / 2 + 0.03))
  g.add(box(1.32, 0.04, 0.06, M.steel(), 0, 0.98, L / 2 + 0.03))
  for (const sx of [-1, 1]) g.add(box(0.32, 0.14, 0.06, mat('#eef3f8', { emissive: '#cfe2ff', emissiveIntensity: 0.35, roughness: 0.2 }), sx * 0.8, 1.0, L / 2 + 0.0))
  g.add(box(W + 0.02, 0.24, 0.16, mat('#2a2d31', { roughness: 0.7 }), 0, 0.5, L / 2 + 0.02))
  g.add(box(W + 0.02, 0.22, 0.14, mat('#2a2d31', { roughness: 0.7 }), 0, 0.5, -L / 2 - 0.02))
  // belakang: tingkap pintu & lampu
  for (const sx of [-1, 1]) {
    g.add(box(0.72, 0.5, 0.02, GLASS(), sx * 0.45, 1.95, -L / 2 - 0.01))
    g.add(box(0.12, 0.4, 0.04, mat('#b3121b', { emissive: '#7a0a10', emissiveIntensity: 0.4 }), sx * (W / 2 - 0.1), 1.2, -L / 2 - 0.01))
    // cermin sisi
    g.add(box(0.06, 0.24, 0.16, body, sx * (W / 2 + 0.2), 1.75, 1.6))
    g.add(box(0.22, 0.03, 0.03, body, sx * (W / 2 + 0.1), 1.7, 1.6))
  }
  // rak bumbung & lampu bar
  const rack = new THREE.Group()
  for (const sx of [-1, 1]) rack.add(box(0.04, 0.05, 3.6, M.steel(), sx * 0.85, top + 0.1, -0.7))
  for (const z of [-2.4, -1.2, 0, 1.0]) rack.add(box(1.74, 0.04, 0.04, M.steel(), 0, top + 0.1, z))
  rack.add(box(1.6, 0.11, 0.22, mat('#e8edf2', { emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.3 }), 0, top + 0.16, 1.0))
  rack.add(box(0.7, 0.22, 0.8, mat('#d9dde2', { roughness: 0.5 }), 0, top + 0.11, -2.2))
  g.add(rack)
  // roda
  for (const sx of [-1, 1]) for (const z of [1.95, -1.8]) g.add(wheel(0.36, 0.24, sx * (W / 2 - 0.1), 0.36, z))
  return g
}

/** Lori bomba: kabin berkembar, badan berpintu gulung, jalur kuning, siren & meriam air. */
function fireTruck() {
  const W = 2.3, Lb = 7.2
  const g = new THREE.Group()
  const red = mat('#c8102e', { tint: true, roughness: 0.35, metalness: 0.35 })
  const white = mat('#f2f2f0', { roughness: 0.5 })
  const fz = Lb / 2
  // casis
  g.add(box(1.1, 0.3, Lb - 0.6, M.black(), 0, 0.62, 0))
  // kabin (berkembar 4 pintu)
  const cabB = 1.55, cabF = fz - 0.05
  g.add(profileBody([[cabB, 0.78], [cabF, 0.78], [cabF, 1.65], [cabF - 0.08, 2.45], [cabF - 0.25, 2.72], [cabB, 2.72]], W, red, 0.06))
  g.add(slantGlass([cabF + 0.005, 1.68], [cabF - 0.075, 2.42], W - 0.25, GLASS(), 0.03))
  for (const sx of [-1, 1]) {
    g.add(box(0.02, 0.55, 0.75, GLASS(), sx * (W / 2 + 0.005), 2.05, cabF - 0.55))
    g.add(box(0.02, 0.5, 0.7, GLASS(), sx * (W / 2 + 0.005), 2.07, cabB + 0.5))
    g.add(box(0.06, 0.32, 0.18, M.black(), sx * (W / 2 + 0.22), 2.0, cabF - 0.2))
    g.add(box(0.25, 0.03, 0.03, M.black(), sx * (W / 2 + 0.1), 1.95, cabF - 0.2))
    g.add(box(0.03, 0.03, 1.6, M.black(), sx * (W / 2 + 0.01), 1.32, (cabB + cabF) / 2))
  }
  // hadapan
  g.add(box(W + 0.04, 0.3, 0.2, white, 0, 0.6, fz + 0.04))
  g.add(box(1.2, 0.45, 0.04, mat('#2b2f34', { roughness: 0.5, metalness: 0.4 }), 0, 1.15, fz + 0.02))
  for (const sx of [-1, 1]) g.add(box(0.36, 0.2, 0.05, mat('#eef3f8', { emissive: '#cfe2ff', emissiveIntensity: 0.35, roughness: 0.2 }), sx * 0.85, 1.05, fz + 0.01))
  // lampu siren
  const bar = new THREE.Group()
  bar.add(box(1.5, 0.06, 0.3, M.black(), 0, 2.78, cabF - 0.45))
  for (const [x, c] of [[-0.5, '#ff2d2d'], [0, '#ffffff'], [0.5, '#ff2d2d']]) bar.add(box(0.46, 0.14, 0.26, mat(c, { emissive: c, emissiveIntensity: 0.6, roughness: 0.2, opacity: 0.9 }), x, 2.88, cabF - 0.45))
  g.add(bar)
  // badan: tangki & petak peralatan
  const bodyB = -fz, bodyF = 1.45, bodyL = bodyF - bodyB, bodyZ = (bodyF + bodyB) / 2
  g.add(box(W, 1.85, bodyL, red, 0, 0.92 + 1.85 / 2, bodyZ))
  const shutter = (ctx, w, h) => {
    ctx.fillStyle = '#e9ebee'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#b8bec6'
    ctx.lineWidth = 2
    for (let y = 6; y < h; y += 9) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#9aa1a9'
    ctx.fillRect(w * 0.3, h - 14, w * 0.4, 8)
  }
  const panels = [[bodyF - 0.6, 0.95], [bodyF - 1.75, 1.15], [bodyF - 2.95, 1.05], [bodyF - 4.05, 0.95]]
  for (const [z, len] of panels) g.add(sidePlanes(len, 1.45, z, 1.78, W / 2 + 0.01, shutter))
  // jalur kuning, tulisan BOMBA
  const stripe = (ctx, w, h, X) => {
    ctx.fillStyle = '#f7c31a'
    ctx.fillRect(0, h * 0.55, w, h * 0.3)
    ctx.beginPath()
    ctx.moveTo(X(0.12), h * 0.55)
    ctx.lineTo(X(0.3), h * 0.05)
    ctx.lineTo(X(0.36), h * 0.05)
    ctx.lineTo(X(0.2), h * 0.55)
    ctx.fill()
    ctx.fillRect(Math.min(X(0.3), X(0.5)), h * 0.05, Math.abs(X(0.5) - X(0.3)), h * 0.16)
  }
  g.add(sidePlanes(Lb - 0.3, 0.5, 0.05, 1.32, W / 2 + 0.02, stripe))
  const word = (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'
    ctx.font = `bold ${Math.round(h * 0.8)}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BOMBA', w / 2, h / 2)
  }
  g.add(sidePlanes(1.2, 0.32, cabB + 0.95, 1.55, W / 2 + 0.03, word))
  // atas: pagar, meriam air, gelendong hos
  const topY = 2.77
  for (const sx of [-1, 1]) {
    g.add(box(0.035, 0.035, bodyL - 0.4, M.steel(), sx * (W / 2 - 0.08), topY + 0.25, bodyZ))
    for (let i = 0; i < 6; i++) g.add(box(0.03, 0.25, 0.03, M.steel(), sx * (W / 2 - 0.08), topY + 0.125, bodyB + 0.3 + i * ((bodyL - 0.6) / 5)))
  }
  const mon = new THREE.Group()
  mon.add(cyl(0.12, 0.16, 0.35, red, 0, 0.18, 0, 12))
  mon.add(cyl(0.07, 0.07, 0.3, red, 0, 0.45, 0, 10))
  const nozzle = cyl(0.045, 0.07, 0.7, red, 0, 0, 0, 10)
  nozzle.rotation.x = Math.PI / 2 - 0.5
  nozzle.position.set(0, 0.7, 0.28)
  mon.add(nozzle)
  mon.position.set(0, topY, bodyF - 0.5)
  g.add(mon)
  g.add(box(0.9, 0.06, 1.4, M.darkSteel(), 0, topY + 0.03, bodyB + 1.5))
  // belakang: tangga & lampu
  for (let i = 0; i < 6; i++) g.add(box(0.5, 0.03, 0.05, M.steel(), 0.55, 1.0 + i * 0.3, bodyB - 0.04))
  for (const sx of [-1, 1]) g.add(box(0.03, 1.75, 0.04, M.steel(), 0.55 + sx * 0.25, 1.85, bodyB - 0.04))
  for (const sx of [-1, 1]) g.add(box(0.16, 0.3, 0.04, mat('#b3121b', { emissive: '#7a0a10', emissiveIntensity: 0.4 }), sx * (W / 2 - 0.12), 1.15, bodyB - 0.02))
  g.add(box(W, 0.12, 0.25, M.darkSteel(), 0, 0.62, bodyB - 0.05))
  // roda: hadapan tunggal, belakang berkembar
  for (const sx of [-1, 1]) {
    g.add(wheel(0.48, 0.3, sx * (W / 2 - 0.14), 0.48, 2.55))
    g.add(wheel(0.48, 0.28, sx * (W / 2 - 0.15), 0.48, -1.6))
    g.add(wheel(0.48, 0.28, sx * (W / 2 - 0.45), 0.48, -1.6))
  }
  return g
}

function foldingChair(seat) {
  const g = new THREE.Group()
  const leg = M.steel()
  for (const sx of [-1, 1]) {
    g.add(beam([sx * 0.2, 0, 0.22], [sx * 0.2, 0.46, -0.12], 0.022, leg))
    g.add(beam([sx * 0.2, 0, -0.2], [sx * 0.2, 0.92, -0.2], 0.022, leg))
  }
  const s = box(0.42, 0.03, 0.4, seat, 0, 0.46, 0.02)
  g.add(s, box(0.42, 0.24, 0.03, seat, 0, 0.78, -0.21))
  return g
}

/** Booth pameran 3×3 m (shell scheme): dinding putih, tiang & fasia berwarna, kaunter, 2 kerusi lipat. */
function exhibitionBooth(w = 3, d = 3, H = 2.5) {
  const g = new THREE.Group()
  const accent = mat('#1d4ed8', { tint: true, roughness: 0.55 })
  const wall = mat('#fbfbfa', { roughness: 0.9 })
  const alu = mat('#d5d9de', { roughness: 0.3, metalness: 0.7 })
  g.add(box(w, 0.06, d, mat('#8d9299', { roughness: 0.95 }), 0, 0.03, 0))
  // dinding belakang & sisi + tiang aluminium
  g.add(box(w, H, 0.03, wall, 0, H / 2 + 0.06, -d / 2 + 0.015))
  for (const sx of [-1, 1]) g.add(box(0.03, H, d, wall, sx * (w / 2 - 0.015), H / 2 + 0.06, 0))
  for (let i = 0; i <= 3; i++) {
    const t = -w / 2 + (i * w) / 3
    g.add(box(0.05, H, 0.05, alu, t, H / 2 + 0.06, -d / 2 + 0.02))
    for (const sx of [-1, 1]) g.add(box(0.05, H, 0.05, alu, sx * (w / 2 - 0.02), H / 2 + 0.06, -d / 2 + (i * d) / 3))
  }
  g.add(frameRect(w - 0.04, d - 0.04, H + 0.06, 0.05, alu))
  // tiang hadapan berwarna & menara putih
  for (const sx of [-1, 1]) {
    g.add(box(0.45, H + 0.15, 0.14, accent, sx * (w / 2 - 0.2), (H + 0.15) / 2 + 0.06, d / 2 - 0.07))
    g.add(box(0.3, H - 0.25, 0.3, wall, sx * (w / 2 + 0.17), (H - 0.25) / 2 + 0.06, d / 2 - 0.25))
  }
  // fasia nama syarikat
  g.add(box(w, 0.32, 0.06, accent, 0, H - 0.1, d / 2 - 0.05))
  const nameTex = textTexture('NAMA SYARIKAT', { bg: '#ffffff', fg: '#1f2937', border: null, font: 'bold 120px Arial, sans-serif', w: 1024, h: 180 })
  const plate = new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.6 })
  g.add(mesh(new THREE.PlaneGeometry(1.5, 0.24), plate, 0, H - 0.1, d / 2 - 0.015))
  // papan tajuk atas
  const head = textTexture('PAMERAN', { bg: '#14307a', fg: '#ffffff', border: '#38bdf8', font: 'bold 150px Arial, sans-serif', w: 1024, h: 220 })
  const headMat = new THREE.MeshStandardMaterial({ map: head, roughness: 0.6 })
  const hb = mesh(new THREE.BoxGeometry(2.4, 0.5, 0.06), [accent, accent, accent, accent, headMat, headMat], 0, H + 0.4, -d / 2 + 0.4)
  g.add(hb)
  for (const sx of [-1, 1]) g.add(box(0.04, 0.3, 0.04, alu, sx * 1.0, H + 0.12, -d / 2 + 0.4))
  // kaunter & kerusi
  g.add(box(1.0, 0.9, 0.5, wall, 0.55, 0.51, 0.55))
  g.add(box(1.04, 0.04, 0.54, mat('#9aa1a9', { roughness: 0.5 }), 0.55, 0.98, 0.55))
  const seat = mat('#d32f2f', { roughness: 0.6 })
  for (const x of [-0.75, -0.2]) {
    const c = foldingChair(seat)
    c.position.set(x, 0.06, -0.55)
    g.add(c)
  }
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

// ---------- Sukan & Permainan ----------

/** Bahan jaring (grid putih lutsinar). Untuk PlaneGeometry: rx/ry = bilangan petak; ShapeGeometry: 1/saiz petak. */
function netMat(rx, ry) {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const ctx = c.getContext('2d')
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3
  ctx.strokeRect(0, 0, 32, 32)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.anisotropy = 4
  return new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 })
}

/** Gol bola sepak: tiang & palang putih, jaring condong ke belakang. Mulut gol menghadap +Z. */
function soccerGoal(w = 5, h = 2, depth = 1.6) {
  const g = new THREE.Group()
  const white = mat('#f7f7f7', { tint: true, roughness: 0.35 })
  const r = 0.05
  for (const sx of [-1, 1]) {
    g.add(cyl(r, r, h, white, sx * (w / 2), h / 2, 0, 12))
    g.add(beam([sx * (w / 2), h, -0.02], [sx * (w / 2), 0.03, -depth], 0.04, M.steel()))
    g.add(box(0.04, 0.04, depth, M.steel(), sx * (w / 2), 0.02, -depth / 2))
  }
  const bar = cyl(r, r, w + 2 * r, white, 0, h, 0, 12)
  bar.rotation.z = Math.PI / 2
  g.add(bar, box(w, 0.04, 0.04, M.steel(), 0, 0.02, -depth))
  const cell = 0.12
  const slope = Math.hypot(h, depth)
  const back = mesh(new THREE.PlaneGeometry(w, slope), netMat(w / cell, slope / cell), 0, h / 2, -depth / 2)
  back.rotation.x = Math.atan2(depth, h)
  back.castShadow = false
  g.add(back)
  const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, h), new THREE.Vector2(depth, 0)])
  for (const sx of [-1, 1]) {
    const side = mesh(new THREE.ShapeGeometry(tri), netMat(1 / cell, 1 / cell), sx * (w / 2), 0, 0)
    side.rotation.y = Math.PI / 2
    side.castShadow = false
    g.add(side)
  }
  return g
}

/** Padang bola sepak mini dengan garisan dan dua gol. Panjang padang mengikut lebar tapak (paksi X). */
function soccerPitch(L = 36, W = 18) {
  const g = new THREE.Group()
  g.rotation.y = Math.PI / 2
  g.add(box(W + 1, 0.01, L + 1, mat('#4f9a3e', { tint: true, roughness: 1 }), 0, 0.005, 0))
  // jalur rumput gelap/cerah
  const stripe = mat('#468c37', { roughness: 1 })
  for (let i = 0; i < 8; i += 2) g.add(box(W, 0.004, L / 8, stripe, 0, 0.012, -L / 2 + (i + 0.5) * (L / 8)))
  const line = mat('#ffffff', { roughness: 0.8 })
  const t = 0.1
  const y = 0.016
  const ln = (w, d, x, z) => g.add(box(w, 0.006, d, line, x, y, z))
  ln(W + t, t, 0, -L / 2)
  ln(W + t, t, 0, L / 2)
  ln(t, L, -W / 2, 0)
  ln(t, L, W / 2, 0)
  ln(W, t, 0, 0)
  const ring = mesh(new THREE.RingGeometry(3 - t / 2, 3 + t / 2, 64), line, 0, y, 0)
  ring.rotation.x = -Math.PI / 2
  const spot = mesh(new THREE.CircleGeometry(0.15, 20), line, 0, y, 0)
  spot.rotation.x = -Math.PI / 2
  g.add(ring, spot)
  const pa = { w: Math.min(W * 0.6, 16), d: Math.min(L * 0.13, 6) }
  const ga = { w: Math.min(W * 0.3, 8), d: Math.min(L * 0.05, 2.2) }
  for (const sz of [-1, 1]) {
    const e = sz * (L / 2)
    ln(pa.w, t, 0, e - sz * pa.d)
    ln(t, pa.d, -pa.w / 2, e - sz * pa.d / 2)
    ln(t, pa.d, pa.w / 2, e - sz * pa.d / 2)
    ln(ga.w, t, 0, e - sz * ga.d)
    ln(t, ga.d, -ga.w / 2, e - sz * ga.d / 2)
    ln(t, ga.d, ga.w / 2, e - sz * ga.d / 2)
    const ps = mesh(new THREE.CircleGeometry(0.12, 16), line, 0, y, e - sz * pa.d * 0.75)
    ps.rotation.x = -Math.PI / 2
    g.add(ps)
    const goal = soccerGoal(Math.min(5, W * 0.25), 2)
    goal.position.z = e
    goal.rotation.y = sz > 0 ? Math.PI : 0 // mulut gol menghadap ke tengah padang
    g.add(goal)
  }
  return group(g)
}

let ballTex = null
function soccerBall(r = 0.11) {
  if (!ballTex) {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fafafa'
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = '#1b1b1b'
    const P = (1 + Math.sqrt(5)) / 2
    const vs = []
    for (const a of [-1, 1]) for (const b of [-P, P]) vs.push([0, a, b], [a, b, 0], [b, 0, a])
    for (const [x, y, z] of vs) {
      const n = Math.hypot(x, y, z)
      const lon = Math.atan2(z, x)
      const lat = Math.asin(y / n)
      const cx = ((lon + Math.PI) / (2 * Math.PI)) * 512
      const cy = ((Math.PI / 2 - lat) / Math.PI) * 256
      const rr = 0.3
      for (const dx of [-512, 0, 512]) {
        ctx.beginPath()
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2
          const px = cx + dx + (Math.cos(a) * rr * 512) / (2 * Math.PI) / Math.max(0.25, Math.cos(lat))
          const py = cy + (Math.sin(a) * rr * 256) / Math.PI
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
        }
        ctx.fill()
      }
    }
    ballTex = new THREE.CanvasTexture(c)
    ballTex.colorSpace = THREE.SRGBColorSpace
  }
  return group(mesh(new THREE.SphereGeometry(r, 28, 20), mat('#ffffff', { roughness: 0.45, map: ballTex }), 0, r, 0))
}

function trafficCone(h = 0.5) {
  const g = new THREE.Group()
  const orange = mat('#ff6d00', { tint: true, roughness: 0.5 })
  const base = 0.03
  const rb = 0.13
  const rt = 0.025
  g.add(box(0.34, base, 0.34, orange, 0, base / 2, 0))
  g.add(cyl(rt, rb, h, orange, 0, base + h / 2, 0, 24))
  const rAt = (y) => rb - ((rb - rt) * (y - base)) / h
  const y0 = base + h * 0.5
  const y1 = y0 + h * 0.16
  g.add(cyl(rAt(y1) + 0.004, rAt(y0) + 0.004, y1 - y0, mat('#ffffff', { roughness: 0.4 }), 0, (y0 + y1) / 2, 0, 24, true))
  return g
}

/** Lorong boling kelapa: lorong tanah, 10 botol (pin) di hujung belakang, kelapa di garisan mula (+Z). */
function coconutBowling(L = 10, W = 1.8) {
  const g = new THREE.Group()
  g.add(box(W, 0.02, L, mat('#c49a6c', { tint: true, roughness: 1 }), 0, 0.01, 0))
  const white = mat('#ffffff', { roughness: 0.8 })
  for (const sx of [-1, 1]) g.add(box(0.06, 0.006, L, white, sx * (W / 2 - 0.03), 0.023, 0))
  g.add(box(W, 0.006, 0.06, white, 0, 0.023, L / 2 - 1.2))
  const bottle = mat('#eef1f3', { roughness: 0.15, metalness: 0.05 })
  const red = mat('#d32f2f', { roughness: 0.5 })
  const cap = mat('#ffffff', { roughness: 0.5 })
  const zApex = -L / 2 + 1.2
  for (let k = 0; k < 4; k++)
    for (let i = 0; i <= k; i++) {
      const x = (i - k / 2) * 0.17
      const z = zApex - k * 0.16
      g.add(cyl(0.045, 0.045, 0.2, bottle, x, 0.12, z, 14))
      g.add(cyl(0.047, 0.047, 0.045, red, x, 0.15, z, 14))
      g.add(cyl(0.016, 0.045, 0.07, bottle, x, 0.255, z, 14))
      g.add(cyl(0.017, 0.017, 0.025, cap, x, 0.3, z, 10))
    }
  const coconut = sphere(0.12, mat('#8c9a2e', { roughness: 0.8 }), 0.2, 0.13, L / 2 - 0.7, 16)
  coconut.scale.set(1, 0.92, 1.12)
  g.add(coconut)
  return g
}

/** Tali bendera segi tiga (bunting) antara dua tiang. */
function bunting(span = 8, H = 3) {
  const g = new THREE.Group()
  for (const sx of [-1, 1]) {
    g.add(cyl(0.03, 0.035, H, M.steel(), sx * (span / 2), H / 2, 0, 10))
    g.add(cyl(0.18, 0.2, 0.04, M.darkSteel(), sx * (span / 2), 0.02, 0, 16))
  }
  const top = H - 0.12
  const sag = Math.min(0.6, span * 0.07)
  const yAt = (x) => top - sag * (1 - ((2 * x) / span) ** 2)
  const pts = []
  for (let i = 0; i <= 24; i++) {
    const x = -span / 2 + (i / 24) * span
    pts.push(new THREE.Vector3(x, yAt(x), 0))
  }
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.008, 5), mat('#f2f2f2', { roughness: 0.8 })))
  const colors = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa']
  const fw = 0.26
  const tri = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-fw / 2, 0), new THREE.Vector2(fw / 2, 0), new THREE.Vector2(0, -0.32)]))
  const n = Math.floor((span - 0.3) / 0.36)
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * 0.36) / 2 + i * 0.36
    const f = mesh(tri, mat(colors[i % colors.length], { roughness: 0.8, side: THREE.DoubleSide }), x, yAt(x), 0)
    f.rotation.z = Math.atan(((8 * sag) / (span * span)) * x) // ikut cerun tali
    f.castShadow = false
    g.add(f)
  }
  return g
}

/** Figura peserta (berjersi, saiz kanak-kanak/remaja ~1.45 m). Warna utama = jersi (& tudung). */
function participant({ hijab = false } = {}) {
  const g = new THREE.Group()
  const skin = mat('#e2b48c', { roughness: 0.7 })
  const jersey = mat(hijab ? '#e0709a' : '#f5c518', { tint: true, roughness: 0.6 })
  const pants = mat(hijab ? '#c75b86' : '#1d1d1f', { roughness: 0.7 })
  const trim = mat(hijab ? '#ffffff' : '#1d1d1f', { roughness: 0.6 })
  const shoe = mat(hijab ? '#f5f5f5' : '#202020', { roughness: 0.5 })
  const eye = mat('#2b1a10', { roughness: 0.4 })
  for (const sx of [-1, 1]) {
    g.add(cyl(0.075, 0.065, 0.6, pants, sx * 0.095, 0.36, 0, 14))
    g.add(box(0.012, 0.56, 0.02, trim, sx * 0.165, 0.36, 0)) // jalur seluar
    g.add(box(0.12, 0.08, 0.24, shoe, sx * 0.095, 0.04, 0.03))
    const arm = cyl(0.055, 0.048, 0.46, jersey, sx * 0.245, 0.89, 0, 12)
    arm.rotation.z = sx * 0.15
    g.add(arm, sphere(0.05, skin, sx * 0.28, 0.64, 0, 10))
  }
  const torso = cyl(0.19, 0.17, 0.5, jersey, 0, 0.9, 0, 18)
  torso.scale.z = 0.72
  g.add(torso, box(0.3, 0.05, 0.01, trim, 0, 0.98, 0.128)) // jalur dada
  g.add(cyl(0.055, 0.055, 0.07, skin, 0, 1.18, 0, 10))
  const head = 0.15
  const hy = 1.33
  g.add(sphere(head, skin, 0, hy, 0, 22))
  for (const sx of [-1, 1]) g.add(sphere(0.02, eye, sx * 0.05, hy + 0.005, head - 0.012, 8))
  if (hijab) {
    const cloth = mat('#e88fb2', { tint: true, roughness: 0.85 })
    // tudung: sfera lebih besar dianjak ke belakang — bahagian depan kepala (muka) kekal terdedah
    g.add(sphere(0.175, cloth, 0, hy + 0.02, -0.045, 24), cyl(0.12, 0.27, 0.24, cloth, 0, hy - 0.2, -0.02, 20))
  } else {
    const black = mat('#141414', { roughness: 0.6 })
    g.add(cyl(head - 0.005, head - 0.005, 0.1, black, 0, hy + 0.12, -0.005, 22)) // songkok
    const hair = sphere(head + 0.008, black, 0, hy + 0.035, -0.02, 18)
    hair.scale.set(1, 0.75, 0.97)
    g.add(hair)
  }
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

  { id: 'booth-pameran', name: 'Booth Pameran 3×3 m', category: 'Booth & Pameran', nominal: { w: 3, d: 3 }, build: () => exhibitionBooth() },

  { id: 'van-bergerak', name: 'Van Kaunter Bergerak', category: 'Kenderaan', build: mobileVan },
  { id: 'lori-bomba', name: 'Lori Bomba', category: 'Kenderaan', build: fireTruck },

  { id: 'padang-bola-sepak', name: 'Padang Bola Sepak Mini 36×18 m', category: 'Sukan & Permainan', build: () => soccerPitch() },
  { id: 'gol-bola-sepak', name: 'Gol Bola Sepak 5×2 m', category: 'Sukan & Permainan', build: () => soccerGoal() },
  { id: 'bola-sepak', name: 'Bola Sepak', category: 'Sukan & Permainan', build: () => soccerBall() },
  { id: 'kon', name: 'Kon Latihan', category: 'Sukan & Permainan', build: () => trafficCone() },
  { id: 'boling-kelapa', name: 'Lorong Boling Kelapa', category: 'Sukan & Permainan', build: () => coconutBowling() },
  { id: 'peserta', name: 'Peserta (Jersi & Songkok)', category: 'Sukan & Permainan', build: () => participant() },
  { id: 'peserta-tudung', name: 'Peserta (Bertudung)', category: 'Sukan & Permainan', build: () => participant({ hijab: true }) },
  { id: 'bunting', name: 'Bendera Bunting 8 m', category: 'Pentas & Hiasan', build: () => bunting() },

  { id: 'speaker', name: 'Speaker + Tripod', category: 'Teknikal', build: speaker },
  { id: 'skrin-led', name: 'Skrin LED 4×2.25 m', category: 'Teknikal', build: () => ledScreen() },
  { id: 'kipas-misting', name: 'Kipas Misting', category: 'Teknikal', build: mistingFan },
  { id: 'genset', name: 'Generator Set', category: 'Teknikal', build: genset },

  { id: 'tandas', name: 'Tandas Mudah Alih', category: 'Kemudahan', build: portableToilet },
  { id: 'tiang-q', name: 'Tiang Q + Tali', category: 'Kemudahan', build: stanchions }
]
