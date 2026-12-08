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
function valanceLayer(w, d, y, height, material, { scallopDepth = 0.08, trim = null, phase = 0, sidesOnly = false } = {}) {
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
  g.add(front, back)
  if (!sidesOnly) g.add(side, side2) // sidesOnly: hanya sisi panjang (depan/belakang dalam koordinat model)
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
  const g = valanceLayer(w, d, y, height, material, { scallopDepth: sd, trim: opts.trim, sidesOnly: opts.sidesOnly })
  g.userData.valance = { w, d, y, height, sd, trim: !!opts.trim }
  return g
}

export const SCALLOP_COLORS = ['#ffffff', '#f5e6c8', '#d4a62a', '#c62828', '#7b1e3a', '#e91e63', '#1e3a8a', '#0f766e', '#6b21a8', '#111827']

/**
 * Geometri kain "swag": jalur kain yang diikat di kedua-dua hujung dan melendut di tengah,
 * dengan kedutan mendatar (lipatan) seperti langsir khemah majlis.
 * Asal (0,0,0) = titik ikatan tengah atas; x merentang, y ke bawah negatif, +z ke luar.
 */
export function swagGeometry(span, sagTop, sagBot, folds = 5, bulge = 0.12) {
  return cachedGeo(`swag${span.toFixed(3)},${sagTop.toFixed(3)},${sagBot.toFixed(3)},${folds},${bulge}`, () => {
    const nu = 40
    const nv = folds * 6
    const pos = []
    const idx = []
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      for (let i = 0; i <= nu; i++) {
        const u = i / nu
        const s = Math.sin(Math.PI * u)
        // lendutan seperti rantai: lebih dalam di bahagian bawah kain
        const yTop = -sagTop * Math.pow(s, 0.9)
        const yBot = -sagBot * Math.pow(s, 0.75)
        const y = yTop + (yBot - yTop) * v
        // kain menggelembung ke luar + kedutan mendatar
        const fold = Math.pow(Math.sin(Math.PI * folds * v), 2)
        const z = s * (bulge * (0.25 + 0.75 * Math.sin(Math.PI * v * 0.9)) + 0.045 * fold * (0.4 + 0.6 * s))
        pos.push(-span / 2 + u * span, y - 0.012 * fold * s, z)
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i
        const b = a + nu + 1
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return geo
  })
}

/**
 * Kain penutup tiang: kain yang dikumpul di atas dan mengembang ke bawah hingga ke tanah,
 * berkedut menegak dan membalut sisi luar tiang (bukaan menghadap ke dalam khemah).
 * Asal = titik atas pada paksi tiang; arka berpusat pada +x.
 */
export function legDrapeGeometry(h, r0 = 0.1, r1 = 0.42, folds = 9, arc = Math.PI * 1.45) {
  return cachedGeo(`drape${h.toFixed(3)},${r0},${r1},${folds},${arc.toFixed(3)}`, () => {
    const na = 48
    const nv = 24
    const pos = []
    const idx = []
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      for (let i = 0; i <= na; i++) {
        const a = i / na
        const th = -arc / 2 + a * arc
        const flare = r0 + (r1 - r0) * Math.pow(v, 1.4)
        const r = flare * (1 + (0.05 + 0.12 * v) * Math.sin(folds * 2 * Math.PI * a))
        pos.push(r * Math.cos(th), -v * h, r * Math.sin(th))
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < na; i++) {
        const a = j * (na + 1) + i
        const b = a + na + 1
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return geo
  })
}

/** Letak satu objek pada setiap sisi segi empat w×d (hadapan, belakang, kanan, kiri), menghadap ke luar. */
function aroundRect(w, d, make) {
  const g = new THREE.Group()
  for (const [len, x, z, ry, axis] of [
    [w, 0, d / 2, 0, 'x'],
    [w, 0, -d / 2, Math.PI, 'x'],
    [d, w / 2, 0, Math.PI / 2, 'z'],
    [d, -w / 2, 0, -Math.PI / 2, 'z']
  ]) {
    const side = make(len, axis)
    side.position.set(x, 0, z)
    side.rotation.y = ry
    g.add(side)
  }
  return g
}

/**
 * Bilangan swag pada satu sisi. Asal: diikat di tengah sisi (sekurang-kurangnya 2, satu setiap ~10 kaki).
 * Jika model menetapkan swagGaps (cth. politent), swag terus dari tiang ke tiang.
 */
const swagCount = (p, len, axis) => (p.swagGaps?.[axis] !== undefined ? p.swagGaps[axis] : Math.max(2, Math.round(len / 3.05)))

/** Deretan n swag sepanjang satu sisi, dari ikatan ke ikatan. */
function swagSide(len, n, y, material, { sagTop, sagBot, bulge, inset = 0 }) {
  const g = new THREE.Group()
  if (!n) return g // sisi tanpa swag (cth. hujung politent)
  const span = len / n
  const k = Math.min(1.4, Math.max(0.5, span / 3.05)) // lendutan ikut panjang rentang
  const geo = swagGeometry(span, sagTop * k, sagBot * k, Math.max(3, Math.round(5 * k)), bulge * k)
  for (let i = 0; i < n; i++) {
    const m = setup(new THREE.Mesh(geo, material))
    m.position.set(-len / 2 + span * (i + 0.5), y, -inset)
    g.add(m)
  }
  return g
}

/**
 * Bina semula langsir mengikut pilihan pengguna:
 * layers 0 (tiada) / 1 / 2 swag, warna c1 (lapisan atas, di hadapan) & c2 (lapisan bawah, lebih labuh di belakang).
 * Jalur kain rata di atas ikut warna fabrik khemah (base).
 */
export function customValance(p, { layers = 1, c1 = '#ffffff', c2 = '#d4a62a', legs = false, c3 = null } = {}, base = '#ffffff') {
  const g = new THREE.Group()
  g.userData.valance = p
  const fab = (c) => mat(c, { roughness: 0.88, side: THREE.DoubleSide })
  const bandH = Math.max(0.4, p.height * 1.15)
  if (legs) {
    // kain tutup tiang di setiap bucu, dari bawah jalur rata hingga ke tanah
    const yTop = layers ? p.y - bandH + 0.02 : p.y - 0.02
    const corner = legDrapeGeometry(yTop, 0.1, 0.42)
    const middle = legDrapeGeometry(yTop, 0.1, 0.42, 7, Math.PI * 1.05)
    const poles = p.poles || [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [(sx * p.w) / 2, (sz * p.d) / 2]))
    const eps = 0.05
    for (const [px, pz] of poles) {
      // arah ke luar: pepenjuru di bucu, tegak lurus sisi untuk tiang tengah
      const dx = Math.abs(Math.abs(px) - p.w / 2) < eps ? Math.sign(px) : 0
      const dz = Math.abs(Math.abs(pz) - p.d / 2) < eps ? Math.sign(pz) : 0
      if (!dx && !dz) continue
      const m = setup(new THREE.Mesh(dx && dz ? corner : middle, fab(c3 || (layers === 2 ? c2 : c1))))
      m.position.set(px - dx * 0.05, yTop, pz - dz * 0.05)
      m.rotation.y = -Math.atan2(dz, dx) // arka menghadap ke luar
      g.add(m)
    }
  }
  if (!layers) return g
  // jalur rata di bahagian atas (menutup alang)
  const band = aroundRect(p.w + 0.03, p.d + 0.03, (len, axis) => {
    const s = new THREE.Group()
    if (p.swagGaps?.[axis] === 0) return s // tiada langsir di sisi ini
    s.add(setup(new THREE.Mesh(cachedGeo(`band${len.toFixed(3)},${bandH}`, () => new THREE.PlaneGeometry(len, bandH)), fab(base))))
    s.children[0].position.y = p.y - bandH / 2 + 0.02
    return s
  })
  g.add(band)
  if (p.trim) {
    // jalur emas di bawah jalur rata (khemah arabic)
    const t = M.gold()
    const ty = p.y - bandH + 0.04
    g.add(box(p.w + 0.06, 0.04, 0.02, t, 0, ty, p.d / 2 + 0.02), box(p.w + 0.06, 0.04, 0.02, t, 0, ty, -p.d / 2 - 0.02))
    g.add(box(0.02, 0.04, p.d + 0.06, t, p.w / 2 + 0.02, ty, 0), box(0.02, 0.04, p.d + 0.06, t, -p.w / 2 - 0.02, ty, 0))
  }
  const top = p.y - bandH + 0.03
  g.add(aroundRect(p.w + 0.01, p.d + 0.01, (len, axis) => swagSide(len, swagCount(p, len, axis), top, fab(c1), { sagTop: 0.08, sagBot: 0.6, bulge: 0.11 })))
  if (layers === 2) g.add(aroundRect(p.w - 0.03, p.d - 0.03, (len, axis) => swagSide(len, swagCount(p, len, axis), top - 0.02, fab(c2), { sagTop: 0.22, sagBot: 0.85, bulge: 0.07 })))
  // ikatan kain: di setiap bucu dan di setiap titik pertemuan swag (cth. tengah sisi)
  const knot = (x, z) => {
    const k = new THREE.Group()
    k.add(cyl(0.035, 0.075, 0.12, fab(c1), 0, top - 0.02, 0, 10))
    k.add(cyl(0.075, 0.03, 0.16, fab(c1), 0, top - 0.16, 0, 10))
    k.add(cyl(0.05, 0.05, 0.035, fab(layers === 2 ? c2 : c1), 0, top - 0.085, 0, 10))
    k.position.set(x, 0, z)
    return k
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(knot(sx * (p.w / 2 + 0.02), sz * (p.d / 2 + 0.02)))
  g.add(
    aroundRect(p.w + 0.04, p.d + 0.04, (len, axis) => {
      const side = new THREE.Group()
      const n = swagCount(p, len, axis)
      for (let i = 1; i < n; i++) side.add(knot(-len / 2 + (i * len) / n, 0))
      return side
    })
  )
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
