// Penjana gambar kecil (thumbnail) katalog menggunakan satu renderer WebGL luar skrin.
import * as THREE from 'three'
import { create } from 'zustand'
import { loadPrototype } from './index.js'

const SIZE = 192
export const useThumbs = create(() => ({}))

let renderer, scene, camera
const queue = []
const pending = new Set()
let running = false

function init() {
  if (renderer) return
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(SIZE, SIZE)
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a9aa8', 2.2))
  const sun = new THREE.DirectionalLight('#ffffff', 2.2)
  sun.position.set(5, 10, 7)
  scene.add(sun)
  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 2000)
}

/** Render objek 3D menjadi dataURL PNG. */
export function renderThumbnail(object) {
  init()
  const holder = new THREE.Group()
  holder.add(object.clone())
  scene.add(holder)
  holder.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(holder)
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  const r = Math.max(sphere.radius, 0.05)
  const dist = r / Math.sin((camera.fov * Math.PI) / 360) * 1.02
  const dir = new THREE.Vector3(1, 0.75, 1.25).normalize()
  camera.position.copy(sphere.center).addScaledVector(dir, dist)
  camera.near = dist / 100
  camera.far = dist * 10
  camera.updateProjectionMatrix()
  camera.lookAt(sphere.center)
  renderer.render(scene, camera)
  const url = renderer.domElement.toDataURL('image/png')
  scene.remove(holder)
  return url
}

async function pump() {
  if (running) return
  running = true
  while (queue.length) {
    const type = queue.shift()
    try {
      const proto = await loadPrototype(type)
      const url = renderThumbnail(proto.object)
      useThumbs.setState({ [type]: url })
    } catch {
      useThumbs.setState({ [type]: 'error' })
    }
    pending.delete(type)
    await new Promise((r) => setTimeout(r, 0))
  }
  running = false
}

export function requestThumb(type) {
  if (useThumbs.getState()[type] || pending.has(type)) return
  pending.add(type)
  queue.push(type)
  pump()
}

export function invalidateThumb(type) {
  useThumbs.setState({ [type]: undefined })
}
