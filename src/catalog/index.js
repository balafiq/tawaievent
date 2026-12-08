// Pendaftaran katalog: barang terbina + koleksi pengguna (muat naik / jana Codex).
// Menyediakan "prototaip" (objek 3D dinormalkan) yang diklon untuk setiap barang dalam pelan.
import * as THREE from 'three'
import { useEffect, useState } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { BUILTINS, CATEGORIES } from './builtins.js'
import { buildFromSpec } from './spec.js'
import { customValance } from './parts.js'
import { useStore } from '../store.js'

export { BUILTINS, CATEGORIES }
export const builtinMap = new Map(BUILTINS.map((b) => [b.id, b]))
export const libTypeId = (entry) => `lib:${entry.id}`

/** Dapatkan maklumat katalog untuk sesuatu jenis (builtin atau koleksi). */
export function getCatalogEntry(type) {
  if (builtinMap.has(type)) return builtinMap.get(type)
  if (type?.startsWith('lib:')) {
    const id = type.slice(4)
    const e = useStore.getState().library.find((x) => x.id === id)
    if (e) return { id: type, name: e.name, category: e.category, custom: true, entry: e }
  }
  return null
}

export const FORMATS = ['glb', 'gltf', 'obj', 'stl', 'json']
export const formatOf = (name) => (name.split('.').pop() || '').toLowerCase()

const fallbackMat = new THREE.MeshStandardMaterial({ color: '#b8bec6', roughness: 0.7 })

/** Muat objek 3D daripada URL mengikut format. */
export async function loadObject(url, format) {
  switch (format) {
    case 'glb':
    case 'gltf': {
      const gltf = await new GLTFLoader().loadAsync(url)
      return gltf.scene
    }
    case 'obj': {
      const obj = await new OBJLoader().loadAsync(url)
      obj.traverse((o) => {
        if (o.isMesh && (!o.material || (o.material.isMeshPhongMaterial && !o.material.map))) o.material = fallbackMat
      })
      return obj
    }
    case 'stl': {
      const geo = await new STLLoader().loadAsync(url)
      geo.computeVertexNormals()
      const m = new THREE.Mesh(geo, geo.hasColors ? new THREE.MeshStandardMaterial({ vertexColors: true }) : fallbackMat)
      m.rotation.x = -Math.PI / 2 // STL lazimnya paksi Z ke atas
      return new THREE.Group().add(m)
    }
    case 'json': {
      const res = await fetch(url)
      if (!res.ok) throw new Error('Gagal memuat spec')
      return buildFromSpec(await res.json())
    }
    default:
      throw new Error(`Format tidak disokong: ${format}`)
  }
}

/** Muat objek terus daripada fail tempatan (untuk pratonton semasa muat naik). */
export async function loadObjectFromFile(file) {
  const format = formatOf(file.name)
  if (format === 'json') return buildFromSpec(JSON.parse(await file.text()))
  const url = URL.createObjectURL(file)
  try {
    return await loadObject(url, format)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function measure(obj) {
  obj.updateMatrixWorld(true)
  const b = new THREE.Box3().setFromObject(obj)
  const s = b.getSize(new THREE.Vector3())
  return { box: b, w: s.x, h: s.y, d: s.z }
}

/** Normalkan: skala, letak tapak pada y=0 dan pusat jejak pada (0,0). */
export function normalize(obj, scale = 1) {
  const wrap = new THREE.Group()
  wrap.add(obj)
  obj.scale.multiplyScalar(scale)
  const { box } = measure(wrap)
  if (!box.isEmpty()) {
    const c = box.getCenter(new THREE.Vector3())
    obj.position.x -= c.x
    obj.position.z -= c.z
    obj.position.y -= box.min.y
  }
  let hasTint = false
  let hasRoof = false
  let hasValance = false
  wrap.traverse((o) => {
    if (o.userData.valance) hasValance = true
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    if (o.userData.roof) hasRoof = true
    for (const m of [].concat(o.material)) if (m?.userData?.tint) hasTint = true
  })
  const { w, h, d } = measure(wrap)
  return { object: wrap, size: { w: Math.max(w, 0.01), h: Math.max(h, 0.01), d: Math.max(d, 0.01) }, hasTint, hasRoof, hasValance }
}

const protoCache = new Map()

function cacheKey(type) {
  const c = getCatalogEntry(type)
  if (c?.custom) return `${type}|${c.entry.scale}|${c.entry.updatedAt || ''}`
  return type
}

/** Dapatkan prototaip (Promise) bagi sesuatu jenis barang. */
export function loadPrototype(type) {
  const key = cacheKey(type)
  if (protoCache.has(key)) return protoCache.get(key)
  const c = getCatalogEntry(type)
  if (!c) return Promise.reject(new Error(`Barang tidak dijumpai dalam katalog: ${type}`))
  const p = (async () => {
    if (!c.custom) {
      const proto = normalize(c.build())
      // Guna ukuran nominal (cth. khemah 20×20 kaki = jejak tiang) untuk paparan saiz & susun atur.
      if (c.nominal) proto.size = { ...proto.size, ...c.nominal }
      return proto
    }
    const obj = await loadObject(c.entry.url, c.entry.format)
    return normalize(obj, c.entry.scale || 1)
  })()
  p.catch(() => protoCache.delete(key))
  protoCache.set(key, p)
  return p
}

export function usePrototype(type) {
  const library = useStore((s) => s.library)
  const [state, setState] = useState({ proto: null, error: null })
  useEffect(() => {
    let alive = true
    if (!getCatalogEntry(type)) {
      setState({ proto: null, error: library.length || builtinMap.has(type) ? 'Tiada dalam katalog' : null })
      return
    }
    loadPrototype(type).then(
      (proto) => alive && setState({ proto, error: null }),
      (err) => alive && setState({ proto: null, error: err.message })
    )
    return () => {
      alive = false
    }
  }, [type, library])
  return state
}

const tintCache = new Map()
function tinted(material, color) {
  if (!material?.userData?.tint) return material
  const key = material.uuid + color
  let m = tintCache.get(key)
  if (!m) {
    m = material.clone()
    m.color = new THREE.Color(color)
    m.userData.tint = true
    tintCache.set(key, m)
  }
  return m
}

/** Klon prototaip untuk satu barang (geometri dikongsi), dengan warna pilihan. */
export function instantiate(proto, color) {
  const obj = skeletonClone(proto.object)
  if (color && proto.hasTint) {
    obj.traverse((o) => {
      if (!o.isMesh) return
      o.material = Array.isArray(o.material) ? o.material.map((m) => tinted(m, color)) : tinted(o.material, color)
    })
  }
  return obj
}

/** Ganti langsir (scallop) model dengan pilihan pengguna: { layers, c1, c2 }. */
export function applyScallop(obj, scallop, base = '#ffffff') {
  if (!scallop) return obj
  const found = []
  obj.traverse((o) => o.userData.valance && found.push(o))
  for (const old of found) {
    const neu = customValance(old.userData.valance, scallop, base)
    neu.position.copy(old.position)
    neu.quaternion.copy(old.quaternion)
    neu.scale.copy(old.scale)
    old.parent.add(neu)
    old.parent.remove(old)
  }
  return obj
}

/** Warna asal bahan "tint" pertama (untuk paparan pemilih warna). */
export function defaultTint(proto) {
  let c = null
  proto?.object.traverse((o) => {
    if (c || !o.isMesh) return
    for (const m of [].concat(o.material)) if (!c && m?.userData?.tint) c = '#' + m.color.getHexString()
  })
  return c || '#ffffff'
}
