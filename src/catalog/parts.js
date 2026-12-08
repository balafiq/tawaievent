// Pembantu membina model prosedur three.js (bahan, bentuk asas, langsir berkelok/scallop).
import * as THREE from 'three'

const matCache = new Map()

/** Bahan (material) dikongsi. tint=true → warna boleh ditukar pengguna. */
export function mat(color, opts = {}) {
  const key = JSON.stringify([color, opts])
  if (matCache.has(key)) return matCache.get(key)
  const { tint, roughness = 0.75, metalness = 0, side, flat, opacity, emissive, emissiveIntensity, map } = opts
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: side ?? THREE.FrontSide,
    flatShading: !!flat,
    transparent: opacity !== undefined && opacity < 1,
    opacity: opacity ?? 1,
    emissive: emissive ?? 0x000000,
    emissiveIntensity: emissiveIntensity ?? 1,
    map: map ?? null
  })
  if (tint) m.userData.tint = true
  matCache.set(key, m)
  return m
}

export const M = {
  fabric: () => mat('#ffffff', { tint: true, roughness: 0.9, side: THREE.DoubleSide }),
  fabricFlat: () => mat('#ffffff', { tint: true, roughness: 0.9, side: THREE.DoubleSide, flat: true }),
  steel: () => mat('#c3c8ce', { roughness: 0.35, metalness: 0.75 }),
  darkSteel: () => mat('#4b5563', { roughness: 0.4, metalness: 0.6 }),
  gold: () => mat('#d4a62a', { roughness: 0.3, metalness: 0.85 }),
  wood: () => mat('#8b5a2b', { roughness: 0.7 }),
  black: () => mat('#1f2328', { roughness: 0.6 }),
  white: () => mat('#f7f7f5', { roughness: 0.85 })
}

function setup(mesh) {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = setup(new THREE.Mesh(geo, material))
  m.position.set(x, y, z)
  return m
}

const geoCache = new Map()
function cachedGeo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make())
  return geoCache.get(key)
}

/** Kotak dengan pusat pada (x,y,z). */
export const box = (w, h, d, material, x = 0, y = 0, z = 0) =>
  mesh(cachedGeo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), material, x, y, z)

/** Silinder dengan pusat pada (x,y,z). */
export const cyl = (rt, rb, h, material, x = 0, y = 0, z = 0, seg = 16, open = false) =>
  mesh(cachedGeo(`c${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)), material, x, y, z)

export const sphere = (r, material, x = 0, y = 0, z = 0, seg = 12) =>
  mesh(cachedGeo(`s${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.75))), material, x, y, z)

/** Piramid 4 segi: tapak w×d pada y=0 kumpulan, puncak pada y=h. */
export function pyramid(w, h, d, material) {
  const geo = cachedGeo(`p${w},${h},${d}`, () => {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true)
    g.rotateY(Math.PI / 4)
    g.scale(w, h, d)
    g.translate(0, h / 2, 0)
    return g
  })
  return setup(new THREE.Mesh(geo, material))
}

/** Panel langsir dengan tepi bawah berkelok (scallop). Bahagian atas pada y=0, menghadap +Z. */
export function scallopGeometry(width, height, scallopDepth = 0.09, scallopWidth = 0.42, phase = 0) {
  return cachedGeo(`sc${width},${height},${scallopDepth},${scallopWidth},${phase}`, () => {
    const n = Math.max(1, Math.round(width / scallopWidth))
    const sw = width / n
    // sempadan setiap kelok; phase 0.5 = kelok beranjak separuh (untuk lapisan kedua)
    const xs = [width / 2]
    for (let x = width / 2 - sw * (phase ? phase : 1); x > -width / 2 + 1e-4; x -= sw) xs.push(x)
    xs.push(-width / 2)
    const s = new THREE.Shape()
    s.moveTo(-width / 2, 0)
    s.lineTo(width / 2, 0)
    s.lineTo(width / 2, -height)
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i]
      const x1 = xs[i + 1]
      s.quadraticCurveTo((x0 + x1) / 2, -height - scallopDepth * 2 * Math.min(1, (x0 - x1) / sw), x1, -height)
    }
    s.lineTo(-width / 2, 0)
    return new THREE.ShapeGeometry(s, 6)
  })
}

/** Satu lapisan langsir berkelok sekeliling segi empat w×d, digantung dari ketinggian y. */
function valanceLayer(w, d, y, height, material, { scallopDepth = 0.08, trim = null, phase = 0 } = {}) {
  const g = new THREE.Group()
  const front = setup(new THREE.Mesh(scallopGeometry(w, height, scallopDepth, 0.42, phase), material))
  front.position.set(0, y, d / 2)
  const back = front.clone()
  back.position.set(0, y, -d / 2)
  back.rotation.y = Math.PI
  const side = setup(new THREE.Mesh(scallopGeometry(d, height, scallopDepth, 0.42, phase), material))
  side.position.set(w / 2, y, 0)
  side.rotation.y = Math.PI / 2
  const side2 = side.clone()
  side2.position.set(-w / 2, y, 0)
  side2.rotation.y = -Math.PI / 2
  g.add(front, back, side, side2)
  if (trim) {
    // jalur hiasan (contohnya emas) di bahagian atas langsir
    g.add(box(w + 0.02, 0.05, 0.02, trim, 0, y - 0.04, d / 2 + 0.005))
    g.add(box(w + 0.02, 0.05, 0.02, trim, 0, y - 0.04, -d / 2 - 0.005))
    g.add(box(0.02, 0.05, d + 0.02, trim, w / 2 + 0.005, y - 0.04, 0))
    g.add(box(0.02, 0.05, d + 0.02, trim, -w / 2 - 0.005, y - 0.04, 0))
  }
  return g
}

/**
 * Langsir sekeliling (valance / scallop) untuk segi empat w×d, digantung dari ketinggian y.
 * Parameternya disimpan dalam userData.valance supaya pengguna boleh menukar bilangan lapisan & warna.
 */
export function valance(w, d, y, height = 0.3, material = M.fabric(), opts = {}) {
  const sd = opts.scallopDepth ?? 0.08
  const g = valanceLayer(w, d, y, height, material, { scallopDepth: sd, trim: opts.trim })
  g.userData.valance = { w, d, y, height, sd, trim: !!opts.trim }
  return g
}

export const SCALLOP_COLORS = ['#ffffff', '#f5e6c8', '#d4a62a', '#c62828', '#7b1e3a', '#e91e63', '#1e3a8a', '#0f766e', '#6b21a8', '#111827']

/** Bina semula langsir mengikut pilihan pengguna: layers 0 (tiada) / 1 / 2, warna c1 (luar/atas) & c2 (dalam/bawah). */
export function customValance(p, { layers = 1, c1 = '#ffffff', c2 = '#d4a62a' } = {}) {
  const g = new THREE.Group()
  g.userData.valance = p
  if (!layers) return g
  const fab = (c) => mat(c, { roughness: 0.9, side: THREE.DoubleSide })
  const trim = p.trim ? M.gold() : null
  if (layers === 1) {
    g.add(valanceLayer(p.w, p.d, p.y, p.height, fab(c1), { scallopDepth: p.sd, trim }))
    return g
  }
  // 2 lapis: lapisan luar lebih pendek di hadapan, lapisan dalam lebih labuh dengan kelok berselang
  g.add(valanceLayer(p.w + 0.04, p.d + 0.04, p.y, p.height * 0.72, fab(c1), { scallopDepth: p.sd, trim }))
  g.add(valanceLayer(p.w, p.d, p.y, p.height * 1.3, fab(c2), { scallopDepth: p.sd * 1.15, phase: 0.5 }))
  return g
}

/** Rangka segi empat (alang) pada ketinggian y. */
export function frameRect(w, d, y, t = 0.07, material = M.steel()) {
  const g = new THREE.Group()
  g.add(box(w, t, t, material, 0, y, d / 2), box(w, t, t, material, 0, y, -d / 2))
  g.add(box(t, t, d, material, w / 2, y, 0), box(t, t, d, material, -w / 2, y, 0))
  return g
}

/** Batang (beam) dari titik a ke titik b. */
export function beam(a, b, t, material) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const len = va.distanceTo(vb)
  const m = box(t, len, t, material)
  m.position.copy(va).add(vb).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize())
  return m
}

/** Tekstur teks (untuk papan tanda). */
export function textTexture(text, { bg = '#7a1f2b', fg = '#f6d77a', w = 1024, h = 256, font = 'bold 120px Georgia, serif', border = '#f6d77a' } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = 12
    ctx.strokeRect(14, 14, w - 28, h - 28)
  }
  ctx.fillStyle = fg
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2 + 6, w - 80)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Tandakan semua mesh dalam objek sebagai bumbung (boleh disembunyikan dalam pelan 2D). */
export function markRoof(obj) {
  obj.traverse((o) => {
    if (o.isMesh) o.userData.roof = true
  })
  return obj
}

export function group(...children) {
  const g = new THREE.Group()
  for (const c of children) if (c) g.add(c)
  return g
}
