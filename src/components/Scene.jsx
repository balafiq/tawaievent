// Kanvas 3D / pelan 2D: tanah tapak, barang-barang, seret & lepas, putaran.
import * as THREE from 'three'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, PerspectiveCamera, OrthographicCamera, Sky, Grid, Html, Line } from '@react-three/drei'
import { useStore } from '../store.js'
import { usePrototype, instantiate, applyScallop, getCatalogEntry } from '../catalog/index.js'
import { isMobileNow } from '../useMobile.js'
import { VideoDirector, useVideo, addShotFromView } from '../video.js'

const MOBILE = isMobileNow()

const D2R = Math.PI / 180
export const sceneApi = { camera: null, gl: null, controls: null, scene: null, items: null }

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const raycaster = new THREE.Raycaster()

/** Titik pada tanah (y=0) di bawah koordinat skrin. */
export function groundPoint(clientX, clientY) {
  const { camera, gl } = sceneApi
  if (!camera || !gl) return null
  const r = gl.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const p = new THREE.Vector3()
  return raycaster.ray.intersectPlane(plane, p) ? p : null
}

const snapTo = (v, step) => Math.round(v / step) * step

/** Tambah barang di tengah paparan semasa (untuk klik/butang, bukan seret). */
export function addAtViewCenter(type) {
  const st = useStore.getState()
  let x = 0
  let z = 0
  if (sceneApi.gl) {
    const r = sceneApi.gl.domElement.getBoundingClientRect()
    const p = groundPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (p) {
      x = snapTo(p.x, st.snapStep)
      z = snapTo(p.z, st.snapStep)
    }
  }
  // elak bertindih tepat dengan barang lain di titik yang sama
  while (st.plan.items.some((i) => Math.abs(i.x - x) < 0.01 && Math.abs(i.z - z) < 0.01)) x += 1
  return st.addItem(type, x, z)
}

// ---------- seret (alih / putar) ----------
let drag = null

function beginDrag(e, mode, item) {
  const ev = e.nativeEvent
  const p = groundPoint(ev.clientX, ev.clientY)
  if (!p) return
  drag = {
    mode,
    id: item.id,
    offX: item.x - p.x,
    offZ: item.z - p.z,
    startRot: item.rot,
    startAngle: Math.atan2(p.x - item.x, p.z - item.z),
    cx: item.x,
    cz: item.z,
    sx: ev.clientX,
    sy: ev.clientY,
    moved: false,
    scale: { sx: item.sx, sy: item.sy, sz: item.sz },
    local: toLocal(p, item)
  }
  if (sceneApi.controls) sceneApi.controls.enabled = false
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd, { once: true })
  window.addEventListener('pointercancel', onDragEnd, { once: true })
}

// ---------- kumpulan / pilihan berbilang ----------
/** Saiz prototaip mengikut jenis (diisi bila model dimuatkan) — untuk kotak kumpulan. */
const SIZES = {}

/** Kotak (AABB dunia) yang meliputi jejak semua barang. */
export function itemsBox(items) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const it of items) {
    const sz = SIZES[it.type] || { w: 1, d: 1 }
    const w = sz.w * it.sx
    const d = sz.d * it.sz
    const a = it.rot * D2R
    const c = Math.abs(Math.cos(a))
    const sn = Math.abs(Math.sin(a))
    const ex = (c * w + sn * d) / 2
    const ez = (sn * w + c * d) / 2
    x0 = Math.min(x0, it.x - ex)
    x1 = Math.max(x1, it.x + ex)
    z0 = Math.min(z0, it.z - ez)
    z1 = Math.max(z1, it.z + ez)
  }
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }
}

function beginGroupDrag(e, mode) {
  const ev = e.nativeEvent
  const p = groundPoint(ev.clientX, ev.clientY)
  if (!p) return
  const st = useStore.getState()
  const ids = new Set(st.selectedIds)
  const group = st.plan.items.filter((i) => ids.has(i.id)).map(({ id, type, x, z, rot, sx, sy, sz }) => ({ id, type, x, z, rot, sx, sy, sz }))
  if (!group.length) return
  const box = itemsBox(group)
  drag = {
    mode,
    group,
    cx: box.cx,
    cz: box.cz,
    p0: { x: p.x, z: p.z },
    startAngle: Math.atan2(p.x - box.cx, p.z - box.cz),
    r0: Math.max(0.05, Math.hypot(p.x - box.cx, p.z - box.cz)),
    sx: ev.clientX,
    sy: ev.clientY,
    moved: false
  }
  if (sceneApi.controls) sceneApi.controls.enabled = false
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd, { once: true })
  window.addEventListener('pointercancel', onDragEnd, { once: true })
}

/** Seret pemegang tepi/bucu tapak untuk ubah saiz (tapak sentiasa berpusat pada 0,0). */
function beginVenueDrag(e, axes) {
  const ev = e.nativeEvent
  drag = { mode: 'venue', axes, sx: ev.clientX, sy: ev.clientY, moved: false }
  if (sceneApi.controls) sceneApi.controls.enabled = false
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd, { once: true })
  window.addEventListener('pointercancel', onDragEnd, { once: true })
}

/** Koordinat titik tanah dalam rangka tempatan barang (paksi lebar u, paksi dalam v). */
function toLocal(p, item) {
  const a = item.rot * D2R
  const dx = p.x - item.x
  const dz = p.z - item.z
  return { u: dx * Math.cos(a) - dz * Math.sin(a), v: dx * Math.sin(a) + dz * Math.cos(a) }
}

export const SCALE_MIN = 0.1
export const SCALE_MAX = 10
const clampScale = (v) => +Math.min(SCALE_MAX, Math.max(SCALE_MIN, v)).toFixed(4)

export const VENUE_MIN = 5
export const VENUE_MAX = 500

function onDragMove(ev) {
  if (!drag) return
  if (!drag.moved) {
    if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return
    drag.moved = true
    useStore.getState().record()
    useStore.getState().setDragging(true)
  }
  const p = groundPoint(ev.clientX, ev.clientY)
  if (!p) return
  const { snap, snapStep, updateItem, setVenue } = useStore.getState()
  if (drag.mode === 'venue') {
    const step = snap && !ev.altKey ? 1 : 0.1
    const size = (v) => +Math.min(VENUE_MAX, Math.max(VENUE_MIN, snapTo(Math.abs(v) * 2, step))).toFixed(1)
    const patch = {}
    if (drag.axes.includes('x')) patch.width = size(p.x)
    if (drag.axes.includes('z')) patch.depth = size(p.z)
    setVenue(patch, { record: false })
  } else if (drag.mode === 'gmove') {
    const g0 = drag.group[0]
    let dx = p.x - drag.p0.x
    let dz = p.z - drag.p0.z
    if (snap && !ev.altKey) {
      dx = snapTo(g0.x + dx, snapStep / 2) - g0.x
      dz = snapTo(g0.z + dz, snapStep / 2) - g0.z
    }
    const update = {}
    for (const g of drag.group) update[g.id] = { x: +(g.x + dx).toFixed(3), z: +(g.z + dz).toFixed(3) }
    useStore.getState().updateMany(update, { record: false })
  } else if (drag.mode === 'grotate') {
    let deg = (Math.atan2(p.x - drag.cx, p.z - drag.cz) - drag.startAngle) / D2R
    if (snap && !ev.altKey) deg = snapTo(deg, 15)
    const a = deg * D2R
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    const update = {}
    for (const g of drag.group) {
      const ux = g.x - drag.cx
      const uz = g.z - drag.cz
      update[g.id] = {
        x: +(drag.cx + ux * cos + uz * sin).toFixed(3),
        z: +(drag.cz - ux * sin + uz * cos).toFixed(3),
        rot: +((((g.rot + deg) % 360) + 360) % 360).toFixed(1)
      }
    }
    useStore.getState().updateMany(update, { record: false })
  } else if (drag.mode === 'gscale') {
    let k = Math.hypot(p.x - drag.cx, p.z - drag.cz) / drag.r0
    if (snap && !ev.altKey) k = Math.max(0.05, snapTo(k, 0.05))
    // had supaya setiap barang kekal antara 10% dan 10× saiz asal
    let kmin = 0
    let kmax = Infinity
    for (const g of drag.group)
      for (const v of [g.sx, g.sy, g.sz]) {
        kmin = Math.max(kmin, SCALE_MIN / v)
        kmax = Math.min(kmax, SCALE_MAX / v)
      }
    k = Math.min(kmax, Math.max(kmin, k))
    const update = {}
    for (const g of drag.group)
      update[g.id] = {
        x: +(drag.cx + (g.x - drag.cx) * k).toFixed(3),
        z: +(drag.cz + (g.z - drag.cz) * k).toFixed(3),
        sx: clampScale(g.sx * k),
        sy: clampScale(g.sy * k),
        sz: clampScale(g.sz * k)
      }
    useStore.getState().updateMany(update, { record: false })
  } else if (drag.mode.startsWith('scale')) {
    // bucu: besar/kecil sama rata · sisi: regang lebar (u) atau dalam (v) sahaja
    const item = { x: drag.cx, z: drag.cz, rot: drag.startRot }
    const l = toLocal(p, item)
    const s0 = drag.scale
    const st = (k) => (snap && !ev.altKey ? Math.max(0.05, snapTo(k, 0.05)) : k)
    if (drag.mode === 'scale') {
      const k0 = Math.hypot(drag.local.u, drag.local.v)
      const k = st((Math.hypot(l.u, l.v) / Math.max(0.05, k0)) * s0.sx) / s0.sx
      updateItem(drag.id, { sx: clampScale(s0.sx * k), sy: clampScale(s0.sy * k), sz: clampScale(s0.sz * k) }, { record: false })
    } else if (drag.mode === 'scale-u') {
      updateItem(drag.id, { sx: clampScale(st((Math.abs(l.u) / Math.max(0.05, Math.abs(drag.local.u))) * s0.sx)) }, { record: false })
    } else {
      updateItem(drag.id, { sz: clampScale(st((Math.abs(l.v) / Math.max(0.05, Math.abs(drag.local.v))) * s0.sz)) }, { record: false })
    }
  } else if (drag.mode === 'move') {
    let x = p.x + drag.offX
    let z = p.z + drag.offZ
    if (snap && !ev.altKey) {
      x = snapTo(x, snapStep / 2)
      z = snapTo(z, snapStep / 2)
    }
    updateItem(drag.id, { x: +x.toFixed(3), z: +z.toFixed(3) }, { record: false })
  } else {
    const a = Math.atan2(p.x - drag.cx, p.z - drag.cz)
    let rot = drag.startRot + (a - drag.startAngle) / D2R
    if (snap && !ev.altKey) rot = snapTo(rot, 15)
    rot = ((rot % 360) + 360) % 360
    updateItem(drag.id, { rot: +rot.toFixed(1) }, { record: false })
  }
}

function onDragEnd() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
  if (sceneApi.controls) sceneApi.controls.enabled = true
  if (drag?.moved) useStore.getState().setDragging(false)
  drag = null
}

// ---------- tekstur tanah ----------
const GROUND_STYLE = {
  rumput: { base: '#5d9b3a', vary: 26, outer: '#4f8a33' },
  simen: { base: '#b9b6ae', vary: 14, outer: '#8fa078' },
  tar: { base: '#45484d', vary: 10, outer: '#8fa078' },
  jubin: { base: '#e7e1d6', vary: 6, outer: '#b9b6ae', tiles: 0.6 },
  karpet: { base: '#7c2433', vary: 8, outer: '#b9b6ae' }
}

function makeGroundTexture(kind) {
  const st = GROUND_STYLE[kind] || GROUND_STYLE.rumput
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.fillStyle = st.base
  ctx.fillRect(0, 0, 256, 256)
  const base = new THREE.Color(st.base)
  for (let i = 0; i < 9000; i++) {
    const d = (Math.random() - 0.5) * st.vary
    const col = base.clone().offsetHSL(0, 0, d / 255)
    ctx.fillStyle = '#' + col.getHexString()
    ctx.fillRect(Math.random() * 256, Math.random() * 256, kind === 'rumput' ? 1 : 2, kind === 'rumput' ? 3 : 2)
  }
  if (st.tiles) {
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'
    ctx.lineWidth = 2
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, 256); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(256, i * 64); ctx.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function Underlay() {
  const u = useStore((s) => s.plan.underlay)
  const tex = useMemo(() => {
    if (!u?.src) return null
    const t = new THREE.TextureLoader().load(u.src, () => invalidateFrame())
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [u?.src])
  useEffect(() => () => tex?.dispose(), [tex])
  if (!u || !tex || !u.visible) return null
  return (
    <mesh rotation-x={-Math.PI / 2} rotation-z={(u.rot * Math.PI) / 180} position={[u.x, 0.004, u.z]} receiveShadow>
      <planeGeometry args={[u.w, u.d]} />
      <meshStandardMaterial map={tex} transparent={u.opacity < 1} opacity={u.opacity} roughness={1} />
    </mesh>
  )
}
const invalidateFrame = () => sceneApi.invalidate?.()

function Ground() {
  const venue = useStore((s) => s.plan.venue)
  const view = useStore((s) => s.view)
  const hasMap = useStore((s) => !!s.plan.underlay?.visible)
  const recording = useVideo((s) => s.phase === 'recording')
  const { width: W, depth: D, ground } = venue
  const tex = useMemo(() => makeGroundTexture(ground), [ground])
  const tileSize = ground === 'jubin' ? 2.4 : 4
  tex.repeat.set(W / tileSize, D / tileSize)
  const outer = (GROUND_STYLE[ground] || GROUND_STYLE.rumput).outer
  const border = useMemo(
    () => [[-W / 2, 0.02, -D / 2], [W / 2, 0.02, -D / 2], [W / 2, 0.02, D / 2], [-W / 2, 0.02, D / 2], [-W / 2, 0.02, -D / 2]],
    [W, D]
  )
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[W * 4 + 200, D * 4 + 200]} />
        <meshStandardMaterial color={outer} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      <Underlay />
      <Grid
        args={[W, D]}
        position={[0, 0.01, 0]}
        cellSize={1}
        sectionSize={5}
        cellThickness={hasMap ? 0 : 0.6}
        sectionThickness={hasMap ? 0.7 : 1.1}
        cellColor={view === '2d' ? '#ffffff' : '#e8f0e0'}
        sectionColor={view === '2d' ? '#ffffff' : '#f4f7f0'}
        fadeDistance={view === '2d' ? 10000 : Math.max(W, D) * 2.2}
        fadeStrength={view === '2d' ? 0 : 1}
        followCamera={false}
        infiniteGrid={false}
      />
      <Line points={border} color="#0f766e" lineWidth={3} />
      {!recording && (
        <>
          <VenueHandles W={W} D={D} />
          <Html position={[0, 0.05, D / 2 + 1.2]} center zIndexRange={[20, 0]} className="venue-label">
            ▲ HADAPAN · {W} m
          </Html>
          <Html position={[W / 2 + 1.4, 0.05, 0]} center zIndexRange={[20, 0]} className="venue-label">
            {D} m
          </Html>
        </>
      )}
    </group>
  )
}

function VenueHandles({ W, D }) {
  const r = Math.min(2, Math.max(0.35, Math.max(W, D) / 70))
  const handles = [
    [W / 2, 0, 'x', 'ew-resize'],
    [-W / 2, 0, 'x', 'ew-resize'],
    [0, D / 2, 'z', 'ns-resize'],
    [0, -D / 2, 'z', 'ns-resize'],
    [W / 2, D / 2, 'xz', 'nwse-resize'],
    [-W / 2, -D / 2, 'xz', 'nwse-resize'],
    [W / 2, -D / 2, 'xz', 'nesw-resize'],
    [-W / 2, D / 2, 'xz', 'nesw-resize']
  ]
  return handles.map(([x, z, axes, cursor]) => (
    <group
      key={`${axes}${Math.sign(x)}${Math.sign(z)}`}
      position={[x, 0.06, z]}
      rotation-x={-Math.PI / 2}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        useStore.getState().select(null)
        beginVenueDrag(e, axes)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = cursor
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh>
        <circleGeometry args={[r * 1.3, 24]} />
        <meshBasicMaterial color="#0f766e" />
      </mesh>
      <mesh position-z={0.01}>
        <circleGeometry args={[axes === 'xz' ? r * 0.45 : r * 0.8, 24]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  ))
}

// ---------- barang ----------
// pemegang sentiasa kelihatan di atas barang (depthTest off) dan didahulukan semasa klik
const handleMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true })
const handleEdge = new THREE.MeshBasicMaterial({ color: '#f59e0b', depthTest: false, transparent: true })
const isHandleHit = (e) => e.intersections?.some((h) => h.object.userData.handle)
/** Pemegang ubah saiz: 4 bucu (sama rata) + 4 sisi (regang satu paksi). */
function ScaleHandles({ w, d, item }) {
  const view = useStore((s) => s.view)
  const r = Math.min(0.32, Math.max(0.14, Math.max(w, d) * 0.06)) * (view === '2d' ? 1.2 : 1)
  const x = w / 2 + 0.08
  const z = d / 2 + 0.08
  const start = (mode) => (e) => {
    if (e.button !== 0) return
    e.stopPropagation()
    beginDrag(e, mode, useStore.getState().plan.items.find((i) => i.id === item.id))
  }
  const cursor = (c) => ({ onPointerOver: () => (document.body.style.cursor = c), onPointerOut: () => (document.body.style.cursor = '') })
  const corners = [[-x, -z], [x, -z], [x, z], [-x, z]]
  const sides = [[x, 0, 'scale-u'], [-x, 0, 'scale-u'], [0, z, 'scale-v'], [0, -z, 'scale-v']]
  return (
    <group>
      {corners.map(([cx, cz], i) => (
        <group key={'c' + i} position={[cx, 0.06, cz]}>
          <mesh material={handleEdge} renderOrder={998} userData={{ handle: 'scale' }} onPointerDown={start('scale')} {...cursor('nwse-resize')}>
            <boxGeometry args={[r * 1.35, 0.06, r * 1.35]} />
          </mesh>
          <mesh material={handleMat} renderOrder={999} position-y={0.02} raycast={noRaycast}>
            <boxGeometry args={[r, 0.07, r]} />
          </mesh>
        </group>
      ))}
      {sides.map(([cx, cz, mode], i) => (
        <mesh key={'s' + i} position={[cx, 0.06, cz]} material={handleEdge} renderOrder={998} userData={{ handle: mode }} onPointerDown={start(mode)} {...cursor(mode === 'scale-u' ? 'ew-resize' : 'ns-resize')}>
          <cylinderGeometry args={[r * 0.6, r * 0.6, 0.07, 16]} />
        </mesh>
      ))}
    </group>
  )
}

function Selection({ w, d, h, item }) {
  const name = getCatalogEntry(item.type)?.name || item.type
  const pts = useMemo(() => {
    const x = w / 2 + 0.08
    const z = d / 2 + 0.08
    return [[-x, 0.03, -z], [x, 0.03, -z], [x, 0.03, z], [-x, 0.03, z], [-x, 0.03, -z]]
  }, [w, d])
  const ringR = Math.max(w, d) / 2 + 0.45
  const startRotate = (e) => {
    if (e.button !== 0) return
    e.stopPropagation()
    beginDrag(e, 'rotate', useStore.getState().plan.items.find((i) => i.id === item.id))
  }
  return (
    <group>
      <Line points={pts} color="#f59e0b" lineWidth={2.5} dashed dashSize={0.3} gapSize={0.15} />
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.04}
        onPointerDown={startRotate}
        onPointerOver={() => (document.body.style.cursor = 'grab')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <ringGeometry args={[ringR - 0.06, ringR + 0.06, 64]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.05, ringR]} onPointerDown={startRotate}>
        <sphereGeometry args={[0.18, 16, 12]} />
        <meshBasicMaterial color="#f59e0b" />
      </mesh>
      <ScaleHandles w={w} d={d} item={item} />
      <Html position={[0, h + 0.4, 0]} center zIndexRange={[30, 0]} className="item-label" style={{ pointerEvents: 'none' }}>
        <b>{item.label?.trim() ? `${item.label.trim()} · ${name}` : name}</b>
        <span>
          {w.toFixed(2)} × {d.toFixed(2)} m ({Math.round(w / 0.3048)}×{Math.round(d / 0.3048)} kaki) · {Math.round(item.rot)}°
        </span>
      </Html>
    </group>
  )
}

const noRaycast = () => {}

// ---------- tanda nama barang (sprite: ikut sekali dalam PNG & video) ----------
const TAG_FRAC = 0.032 // tinggi tanda ≈ 3.2% tinggi paparan, tetap tanpa mengira zum
const tagTmp = new THREE.Vector3()
function NameTag({ text, y, maxW }) {
  const sprite = useMemo(() => {
    const fs = 64
    const c = document.createElement('canvas')
    let ctx = c.getContext('2d')
    const font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`
    ctx.font = font
    // nama panjang dipecah kepada 2 baris yang seimbang supaya tanda tidak terlalu lebar
    let lines = [text]
    const words = text.split(' ')
    if (text.length > 13 && words.length > 1) {
      let best = null
      for (let k = 1; k < words.length; k++) {
        const l = [words.slice(0, k).join(' '), words.slice(k).join(' ')]
        const wmax = Math.max(...l.map((t) => ctx.measureText(t).width))
        if (!best || wmax < best.w) best = { l, w: wmax }
      }
      lines = best.l
    }
    const tw = Math.ceil(Math.max(...lines.map((t) => ctx.measureText(t).width)))
    const lh = fs * 1.08
    c.width = Math.min(2048, tw + 60)
    c.height = Math.round(lh * lines.length + 30)
    ctx = c.getContext('2d')
    const r = Math.min(c.height / 2, 48)
    ctx.fillStyle = 'rgba(15,23,42,0.86)'
    ctx.beginPath()
    ctx.moveTo(r, 0)
    ctx.arcTo(c.width, 0, c.width, c.height, r)
    ctx.arcTo(c.width, c.height, 0, c.height, r)
    ctx.arcTo(0, c.height, 0, 0, r)
    ctx.arcTo(0, 0, c.width, 0, r)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#f59e0b'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.font = font
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((t, i) => ctx.fillText(t, c.width / 2, 15 + lh * (i + 0.5) + 3, c.width - 40))
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }))
    sp.center.set(0.5, 0)
    sp.renderOrder = 999
    sp.raycast = noRaycast
    sp.userData.aspect = c.width / c.height
    sp.userData.lines = lines.length
    return sp
  }, [text])
  useEffect(() => () => (sprite.material.map.dispose(), sprite.material.dispose()), [sprite])
  useFrame(({ camera }) => {
    sprite.getWorldPosition(tagTmp)
    const vis = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom : 2 * tagTmp.distanceTo(camera.position) * Math.tan((camera.fov * D2R) / 2)
    const n = sprite.userData.lines
    let h = vis * TAG_FRAC * (n > 1 ? 1.75 : 1)
    if (camera.isOrthographicCamera) {
      // pelan 2D: tanda tidak melebihi lebar barang (elak bertindih dengan jiran), tetapi kekal boleh dibaca
      h = vis * 0.024 * (n > 1 ? 1.75 : 1)
      if (h * sprite.userData.aspect > maxW) h = Math.max(maxW / sprite.userData.aspect, vis * 0.015 * n)
    }
    sprite.scale.set(h * sprite.userData.aspect, h, 1)
  })
  return <primitive object={sprite} position-y={y} />
}

/** Garis putus-putus biru di sekeliling barang yang dipilih bersama barang lain. */
function PickedOutline({ w, d }) {
  const pts = useMemo(() => {
    const x = w / 2 + 0.06
    const z = d / 2 + 0.06
    return [[-x, 0.04, -z], [x, 0.04, -z], [x, 0.04, z], [-x, 0.04, z], [-x, 0.04, -z]]
  }, [w, d])
  return <Line points={pts} color="#2563eb" lineWidth={2} dashed dashSize={0.25} gapSize={0.12} depthTest={false} renderOrder={997} />
}

const Item = memo(function Item({ item, selected, picked }) {
  const { proto, error } = usePrototype(item.type)
  if (proto) SIZES[item.type] = proto.size
  const showRoofs = useStore((s) => s.showRoofs)
  const showLabels = useStore((s) => s.showLabels)
  const obj = useMemo(() => (proto ? applyScallop(instantiate(proto, item.color), item.scallop, item.color || '#ffffff') : null), [proto, item.color, item.scallop])

  useEffect(() => {
    if (!obj) return
    obj.traverse((o) => {
      if (o.isMesh && o.userData.roof) {
        o.visible = showRoofs
        o.raycast = showRoofs ? THREE.Mesh.prototype.raycast : noRaycast
      }
    })
  }, [obj, showRoofs])

  const onDown = (e) => {
    if (e.button !== 0) return
    if (isHandleHit(e)) return // biar pemegang ubah saiz menerima klik ini
    e.stopPropagation()
    const st = useStore.getState()
    const ne = e.nativeEvent
    // Shift/Ctrl/⌘ atau mod "Pilih banyak": tambah/buang daripada pilihan. Alt: abaikan kumpulan.
    if (ne.shiftKey || ne.ctrlKey || ne.metaKey || st.multiMode) {
      st.select(item.id, { add: true, single: ne.altKey })
      return
    }
    const ids = st.selectedIds
    if (ne.altKey || !(ids.length > 1 && ids.includes(item.id))) st.select(item.id, { single: ne.altKey })
    if (useStore.getState().selectedIds.length > 1) beginGroupDrag(e, 'gmove')
    else beginDrag(e, 'move', useStore.getState().plan.items.find((i) => i.id === item.id))
  }
  const size = proto?.size || { w: 1, h: 1, d: 1 }
  return (
    <group position={[item.x, 0, item.z]} rotation-y={item.rot * D2R}>
      <group
        scale={[item.sx, item.sy, item.sz]}
        onPointerDown={onDown}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'move'
        }}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        {obj ? (
          <primitive object={obj} />
        ) : (
          <mesh position-y={0.5}>
            <boxGeometry />
            <meshStandardMaterial color={error ? '#e53935' : '#9aa5b1'} wireframe={!error} />
          </mesh>
        )}
      </group>
      {showLabels && item.label?.trim() && !selected && <NameTag text={item.label.trim()} y={size.h * item.sy + 0.25} maxW={Math.max(size.w * item.sx, size.d * item.sz) * 0.96} />}
      {picked && <PickedOutline w={size.w * item.sx} d={size.d * item.sz} />}
      {selected && <Selection w={size.w * item.sx} d={size.d * item.sz} h={size.h * item.sy} item={item} />}
    </group>
  )
})

/** Kotak kumpulan: alih (seret mana-mana ahli), putar (bulatan oren), besar/kecil (bucu). */
function GroupSelection() {
  const items = useStore((s) => s.plan.items)
  const ids = useStore((s) => s.selectedIds)
  const view = useStore((s) => s.view)
  const group = useMemo(() => (ids.length > 1 ? items.filter((i) => ids.includes(i.id)) : []), [items, ids])
  if (group.length < 2) return null
  const b = itemsBox(group)
  const pad = 0.3
  const X0 = b.x0 - pad, X1 = b.x1 + pad, Z0 = b.z0 - pad, Z1 = b.z1 + pad
  const pts = [[X0, 0.05, Z0], [X1, 0.05, Z0], [X1, 0.05, Z1], [X0, 0.05, Z1], [X0, 0.05, Z0]]
  const r = Math.min(0.45, Math.max(0.2, Math.max(b.w, b.d) * 0.035)) * (view === '2d' ? 1.2 : 1)
  const start = (mode) => (e) => {
    if (e.button !== 0) return
    e.stopPropagation()
    beginGroupDrag(e, mode)
  }
  const cursor = (c) => ({ onPointerOver: () => (document.body.style.cursor = c), onPointerOut: () => (document.body.style.cursor = '') })
  const gid = group[0].group
  const isGroup = !!gid && group.every((i) => i.group === gid)
  const rotZ = Z1 + Math.max(0.8, r * 3)
  return (
    <group>
      <Line points={pts} color={isGroup ? '#7c3aed' : '#2563eb'} lineWidth={2.5} dashed dashSize={0.4} gapSize={0.2} depthTest={false} renderOrder={997} />
      <Line points={[[b.cx, 0.05, Z1], [b.cx, 0.05, rotZ]]} color="#f59e0b" lineWidth={2} depthTest={false} renderOrder={997} />
      <mesh position={[b.cx, 0.08, rotZ]} material={handleEdge} renderOrder={998} userData={{ handle: 'grotate' }} onPointerDown={start('grotate')} {...cursor('grab')}>
        <sphereGeometry args={[r * 0.9, 16, 12]} />
      </mesh>
      {[[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]].map(([x, z], i) => (
        <group key={i} position={[x, 0.08, z]}>
          <mesh material={handleEdge} renderOrder={998} userData={{ handle: 'gscale' }} onPointerDown={start('gscale')} {...cursor('nwse-resize')}>
            <boxGeometry args={[r * 1.35, 0.06, r * 1.35]} />
          </mesh>
          <mesh material={handleMat} renderOrder={999} position-y={0.02} raycast={noRaycast}>
            <boxGeometry args={[r, 0.07, r]} />
          </mesh>
        </group>
      ))}
      <Html position={[b.cx, 0.05, Z0 - 0.4]} center zIndexRange={[30, 0]} className="item-label group-label" style={{ pointerEvents: 'none' }}>
        <b>{isGroup ? '🔗 Kumpulan' : '☑ Dipilih'} · {group.length} barang</b>
        <span>
          {b.w.toFixed(1)} × {b.d.toFixed(1)} m · seret untuk alih
        </span>
      </Html>
    </group>
  )
}

function Items() {
  const items = useStore((s) => s.plan.items)
  const selectedId = useStore((s) => s.selectedId)
  const selectedIds = useStore((s) => s.selectedIds)
  const ref = useRef()
  useEffect(() => {
    sceneApi.items = ref.current
  })
  return (
    <group ref={ref}>
      {items.map((it) => (
        <Item key={it.id} item={it} selected={it.id === selectedId} picked={selectedIds.length > 1 && selectedIds.includes(it.id)} />
      ))}
    </group>
  )
}

// ---------- kamera & cahaya ----------
function Bridge() {
  const { camera, gl, controls, scene, get } = useThree()
  useEffect(() => {
    Object.assign(sceneApi, { camera, gl, controls, scene, get })
  })
  return null
}

function CameraRig() {
  const view = useStore((s) => s.view)
  const nonce = useStore((s) => s.cameraNonce)
  const venue = useStore((s) => s.plan.venue)
  const size = useThree((s) => s.size)
  const key = `${view}-${nonce}`
  // Saiz tapak dibekukan untuk setiap kunci kamera: kamera hanya dipadankan semula bila
  // paparan ditukar / dipusatkan, bukan semasa tapak diubah saiz (elak zum berubah ketika seret).
  const fit = useRef(null)
  if (fit.current?.key !== key) fit.current = { key, W: venue.width, D: venue.depth }
  const { W, D } = fit.current
  if (view === '2d') {
    const zoom = Math.min(size.width / (W + 8), size.height / (D + 8))
    return (
      <>
        <OrthographicCamera key={key} makeDefault position={[0, 300, 0.001]} zoom={zoom} near={0.1} far={1000} />
        <OrbitControls
          key={'c' + key}
          makeDefault
          enableRotate={false}
          screenSpacePanning
          mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
          touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }}
          minZoom={1}
          maxZoom={400}
        />
      </>
    )
  }
  const r = Math.max(W, D)
  return (
    <>
      <PerspectiveCamera key={key} makeDefault position={[r * 0.55, r * 0.55, r * 0.85 + 6]} fov={45} near={0.1} far={5000} />
      <OrbitControls key={'c' + key} makeDefault target={[0, 0, 0]} maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={r * 5 + 50} enableDamping dampingFactor={0.12} />
    </>
  )
}

function Lights() {
  const { width: W, depth: D } = useStore((s) => s.plan.venue)
  const view = useStore((s) => s.view)
  const ext = Math.max(W, D) / 2 + 15
  // Dalam pelan 2D matahari hampir tegak supaya bayang pendek dan pelan jelas.
  const sun = view === '2d' ? [ext * 0.15, ext * 2, ext * 0.25] : [ext * 0.6, ext * 1.4, ext * 0.8]
  return (
    <>
      <hemisphereLight args={['#ffffff', '#7d8f6a', 1.3]} />
      <directionalLight
        castShadow
        position={sun}
        intensity={2.4}
        shadow-mapSize={MOBILE ? [2048, 2048] : [4096, 4096]}
        shadow-camera-left={-ext}
        shadow-camera-right={ext}
        shadow-camera-top={ext}
        shadow-camera-bottom={-ext}
        shadow-camera-near={1}
        shadow-camera-far={ext * 5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
    </>
  )
}

/** Adakah titik skrin mengena mana-mana barang (atau pemegang)? */
function hitsItem(clientX, clientY) {
  const { camera, gl, items } = sceneApi
  if (!camera || !gl || !items) return false
  const r = gl.domElement.getBoundingClientRect()
  raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera)
  return raycaster.intersectObject(items, true).some((h) => h.object.visible)
}

/** Kotak pilih: Shift + seret di kawasan kosong untuk memilih banyak barang sekali gus. */
function useMarquee(wrap) {
  const [rect, setRect] = useState(null)
  const onPointerDownCapture = (e) => {
    if (e.button !== 0 || !(e.shiftKey || (useStore.getState().multiMode && e.pointerType === 'mouse'))) return
    if (e.target.tagName !== 'CANVAS' || hitsItem(e.clientX, e.clientY)) return
    e.stopPropagation()
    e.preventDefault()
    const box = wrap.current.getBoundingClientRect()
    const x0 = e.clientX - box.left
    const y0 = e.clientY - box.top
    let cur = { x0, y0, x1: x0, y1: y0 }
    setRect(cur)
    const move = (ev) => {
      cur = { x0, y0, x1: ev.clientX - box.left, y1: ev.clientY - box.top }
      setRect(cur)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setRect(null)
      const L = Math.min(cur.x0, cur.x1), R = Math.max(cur.x0, cur.x1), T = Math.min(cur.y0, cur.y1), B = Math.max(cur.y0, cur.y1)
      if (R - L < 5 && B - T < 5) return
      const { camera, gl } = sceneApi
      const cr = gl.domElement.getBoundingClientRect()
      const v = new THREE.Vector3()
      const ids = useStore
        .getState()
        .plan.items.filter((it) => {
          v.set(it.x, 0, it.z).project(camera)
          const sx = cr.left - box.left + ((v.x + 1) / 2) * cr.width
          const sy = cr.top - box.top + ((1 - v.y) / 2) * cr.height
          return sx >= L && sx <= R && sy >= T && sy <= B
        })
        .map((it) => it.id)
      useStore.getState().selectMany(ids, { add: true })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const el = rect ? (
    <div
      className="marquee"
      style={{ left: Math.min(rect.x0, rect.x1), top: Math.min(rect.y0, rect.y1), width: Math.abs(rect.x1 - rect.x0), height: Math.abs(rect.y1 - rect.y0) }}
    />
  ) : null
  return { onPointerDownCapture, el }
}

export default function Scene() {
  const view = useStore((s) => s.view)
  const recording = useVideo((s) => s.phase === 'recording')
  const shotCount = useStore((s) => s.plan.shots.length)
  const multiMode = useStore((s) => s.multiMode)
  const nSel = useStore((s) => s.selectedIds.length)
  const selIsGroup = useStore((s) => {
    const g = s.plan.items.filter((i) => s.selectedIds.includes(i.id))
    return g.length > 1 && !!g[0].group && g.every((i) => i.group === g[0].group)
  })
  const wrap = useRef()
  const marquee = useMarquee(wrap)

  const onDragOver = (e) => {
    if (e.dataTransfer.types.includes('application/x-tawai-type')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  const onDrop = (e) => {
    const type = e.dataTransfer.getData('application/x-tawai-type')
    if (!type) return
    e.preventDefault()
    const p = groundPoint(e.clientX, e.clientY)
    if (!p) return
    const { snap, snapStep, addItem } = useStore.getState()
    const x = snap ? snapTo(p.x, snapStep) : p.x
    const z = snap ? snapTo(p.z, snapStep) : p.z
    addItem(type, +x.toFixed(3), +z.toFixed(3))
  }

  return (
    <div className="scene" ref={wrap} onDragOver={onDragOver} onDrop={onDrop} onContextMenu={(e) => e.preventDefault()} onPointerDownCapture={marquee.onPointerDownCapture}>
      {marquee.el}
      <Canvas
        shadows
        dpr={MOBILE ? [1, 1.5] : [1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        onPointerMissed={(e) => e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !useStore.getState().multiMode && useStore.getState().select(null)}
      >
        <Bridge />
        <CameraRig />
        <Lights />
        {view === '3d' ? <Sky sunPosition={[80, 60, 50]} turbidity={4} rayleigh={0.8} mieCoefficient={0.004} /> : <color attach="background" args={['#dfe7e2']} />}
        <Ground />
        <Items />
        <GroupSelection />
        <VideoDirector />
      </Canvas>
      {!recording && (multiMode || nSel > 1) && (
        <div className="multi-chip">
          <span>{selIsGroup ? `🔗 Kumpulan · ${nSel}` : nSel > 1 ? `${nSel} dipilih` : 'Ketik barang untuk pilih'}</span>
          {nSel > 1 &&
            (selIsGroup ? (
              <button onClick={() => useStore.getState().ungroupSelection()}>✂ Leraikan</button>
            ) : (
              <button className="primary" onClick={() => useStore.getState().groupSelection() && useStore.getState().notify(`🔗 ${nSel} barang dikumpulkan.`)}>
                🔗 Kumpul
              </button>
            ))}
          <button
            onClick={() => {
              const st = useStore.getState()
              st.setMultiMode(false)
              if (!multiMode) st.select(null)
            }}
          >
            {multiMode ? 'Selesai' : '✕'}
          </button>
        </div>
      )}
      {!recording && (
        <div className="stage-fabs">
          <button
            className={'stage-fab' + (multiMode ? ' on' : '')}
            onClick={() => useStore.getState().setMultiMode(!multiMode)}
            title="Pilih banyak barang: ketik satu demi satu (atau Shift + klik / Shift + seret kotak)"
          >
            ☑ Pilih banyak
          </button>
          {view === '3d' && (
            <button className="stage-fab" onClick={addShotFromView} title="Simpan sudut kamera ini sebagai babak video">
              ＋ Babak{shotCount ? ` (${shotCount})` : ''}
            </button>
          )}
          <button className="stage-fab" onClick={() => useStore.getState().openDialog('video')} title="Rakam video 3D pelan">
            🎥 Video
          </button>
        </div>
      )}
    </div>
  )
}
