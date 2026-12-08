// Rakam video pelan: kamera bergerak sendiri (pusing 360° / turun dari atas / aras tetamu).
// Enjin utama: setiap bingkai di-render satu per satu lalu dikod terus ke MP4 (WebCodecs +
// mp4-muxer) — video sentiasa lancar 30 fps walaupun telefon lambat. Jika pelayar tiada
// WebCodecs, kanvas dirakam masa nyata dengan MediaRecorder. Tiada butang/menu dalam video.
import * as THREE from 'three'
import { create } from 'zustand'
import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import { useFrame } from '@react-three/fiber'
import { useStore, uid } from './store.js'
import { sceneApi } from './components/Scene.jsx'

export const useVideo = create(() => ({ phase: 'idle', mode: 'render', progress: 0, elapsed: 0, total: 0, url: null, blob: null, ext: 'mp4', error: null }))
const FPS = 30

const MIMES = [
  ['video/mp4;codecs=avc1.42E01E', 'mp4'],
  ['video/mp4;codecs=avc1', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm;codecs=vp8', 'webm'],
  ['video/webm', 'webm']
]

const hasWebCodecs = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'

/** Tetapan pengekod H.264 yang disokong untuk saiz ini, atau null. */
async function pickEncoder(width, height, bitrate) {
  if (!hasWebCodecs()) return null
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640033', 'avc1.42e033']) {
    const config = { codec, width, height, bitrate, framerate: FPS, avc: { format: 'avc' } }
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config
    } catch {
      /* cuba seterusnya */
    }
  }
  return null
}

/** Format rakaman masa nyata (MediaRecorder) yang disokong, atau null. */
function recorderSupport() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null
  for (const [mime, ext] of MIMES) if (MediaRecorder.isTypeSupported?.(mime)) return { mime, ext }
  return { mime: '', ext: 'webm' }
}

/** Adakah pelayar ini boleh menghasilkan video langsung? */
export const videoSupport = () => hasWebCodecs() || !!recorderSupport()

export const VIDEO_STYLES = [
  { id: 'orbit', label: 'Pusing 360°', hint: 'Kamera mengelilingi seluruh tapak' },
  { id: 'crane', label: 'Turun dari atas', hint: 'Mula pandangan atas, turun perlahan sambil berpusing' },
  { id: 'low', label: 'Pandangan tetamu', hint: 'Pusing perlahan pada aras rendah, lebih dekat' }
]

export const VIDEO_SHAPES = [
  { id: 'land', label: 'Landskap 16:9', size: { 720: [1280, 720], 1080: [1920, 1080] } },
  { id: 'port', label: 'Potret 9:16', hint: 'Status / Reels / TikTok', size: { 720: [720, 1280], 1080: [1080, 1920] } },
  { id: 'square', label: 'Segi empat 1:1', size: { 720: [720, 720], 1080: [1080, 1080] } }
]

let shot = null // rakaman yang sedang berjalan
const frames = (n = 2) => new Promise((r) => (function f(k) { k ? requestAnimationFrame(() => f(k - 1)) : r() })(n))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)

/** Laluan kamera automatik (pusing / turun / tetamu) di sekeliling sasaran. */
function orbitPose({ style, az0, dist, target }) {
  const pos = new THREE.Vector3()
  return (t) => {
    let az, elev, d
    if (style === 'crane') {
      const e = ease(t)
      az = az0 + e * Math.PI * 0.75
      elev = lerp(1.42, 0.3, e)
      d = dist * lerp(1.1, 0.78, e)
    } else if (style === 'low') {
      az = az0 + t * Math.PI
      elev = 0.16
      d = dist * 0.62
    } else {
      az = az0 + t * Math.PI * 2
      elev = 0.5
      d = dist
    }
    pos.set(target.x + d * Math.cos(elev) * Math.sin(az), target.y + d * Math.sin(elev), target.z + d * Math.cos(elev) * Math.cos(az))
    return { pos, target }
  }
}

export const SHOT_TRANSITION = 2 // saat kamera bergerak antara babak

/** Kedudukan kamera dalam babak b pada u ∈ [0,1] mengikut gerakannya. */
function shotPose(b, u, out) {
  const P = new THREE.Vector3(...b.pos)
  const T = new THREE.Vector3(...b.target)
  const k = ease(u)
  if (b.move === 'zoom') P.lerp(T, 0.2 * k)
  else if (b.move === 'pusing') P.sub(T).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(22) * k).add(T)
  else if (b.move === 'naik') P.y += P.distanceTo(T) * 0.35 * k
  out.pos.copy(P)
  out.target.copy(T)
  return out
}

/** Garis masa video babak: setiap babak (tempoh + gerakan), disambung peralihan kamera yang lancar. */
export function shotsTimeline(shots, trans = SHOT_TRANSITION) {
  if (!shots?.length) return null
  const segs = []
  let t = 0
  shots.forEach((b, i) => {
    segs.push({ kind: 'hold', b, start: t, len: b.hold })
    t += b.hold
    if (i < shots.length - 1) {
      segs.push({ kind: 'move', a: b, b: shots[i + 1], start: t, len: trans })
      t += trans
    }
  })
  const total = t
  const out = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  const A = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  const B = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  const pose = (u) => {
    const now = u * total
    const seg = segs.find((g) => now <= g.start + g.len) ?? segs[segs.length - 1]
    const v = Math.min(1, Math.max(0, (now - seg.start) / seg.len))
    if (seg.kind === 'hold') return shotPose(seg.b, v, out)
    shotPose(seg.a, 1, A)
    shotPose(seg.b, 0, B)
    const k = ease(v)
    out.pos.lerpVectors(A.pos, B.pos, k)
    out.target.lerpVectors(A.target, B.target, k)
    // lengkung sedikit ke atas supaya kamera tidak "menembusi" khemah semasa beralih
    out.pos.y += Math.sin(Math.PI * k) * Math.min(6, A.pos.distanceTo(B.pos) * 0.15)
    return out
  }
  return { total, pose }
}

/** Ambil sudut kamera semasa sebagai babak baharu (dengan gambar kecil). */
export function captureShot() {
  const { camera, controls, gl } = sceneApi
  if (!camera?.isPerspectiveCamera) throw new Error('Tukar ke paparan 3D dahulu untuk menambah babak.')
  let thumb = null
  try {
    const src = gl.domElement
    const c = document.createElement('canvas')
    c.width = 192
    c.height = Math.round((192 * src.height) / src.width) || 108
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height)
    thumb = c.toDataURL('image/jpeg', 0.7)
  } catch {
    /* tiada gambar kecil */
  }
  const target = controls?.target ?? new THREE.Vector3()
  return { pos: camera.position.toArray(), target: target.toArray(), hold: 3, move: 'zoom', thumb }
}

/** Tambah sudut kamera semasa sebagai babak baharu. Dipanggil dari butang "＋ Babak" & arahan chat. */
export function addShotFromView() {
  const st = useStore.getState()
  try {
    const b = { id: uid(), ...captureShot() }
    st.setShots((list) => [...list, b])
    const n = useStore.getState().plan.shots.length
    st.notify(n === 1 ? 'Babak 1 disimpan ✓ Alih kamera ke sudut lain & tekan ＋ Babak lagi.' : `Babak ${n} disimpan ✓`)
    return n
  } catch (e) {
    st.notify(e.message, 'error')
    return 0
  }
}

/** Alih kamera ke babak (untuk semak / ubah). */
export function goToShot(b) {
  const { camera, controls } = sceneApi
  if (!camera?.isPerspectiveCamera) return useStore.getState().setView('3d')
  camera.position.set(...b.pos)
  if (controls) {
    controls.target.set(...b.target)
    controls.update()
  } else camera.lookAt(...b.target)
}

/** Main laluan babak terus dalam paparan (tanpa rakam). */
export async function previewShots() {
  if (shot) return
  const st = useStore.getState()
  const tl = shotsTimeline(st.plan.shots)
  if (!tl) return
  st.select(null)
  if (st.view !== '3d') {
    st.setView('3d')
    await frames(4)
  }
  const { camera, controls } = sceneApi
  const saved = { pos: camera.position.clone(), target: controls?.target?.clone() }
  if (controls) controls.enabled = false
  shot = { pose: tl.pose, dur: tl.total * 1000, t: null, t0: performance.now(), cancelled: false, ended: false, lastSec: -1 }
  shot.onEnd = () => {
    shot = null
    camera.position.copy(saved.pos)
    if (controls) {
      controls.target.copy(saved.target)
      controls.enabled = true
      controls.update()
    }
    useVideo.setState({ phase: 'idle' })
  }
  useVideo.setState({ phase: 'recording', mode: 'preview', elapsed: 0, total: Math.round(tl.total), progress: 0 })
}

export async function startRecording({ style = 'orbit', seconds = 15, quality = 720, shape = 'land' }) {
  if (shot) return
  const st = useStore.getState()
  const timeline = style === 'babak' ? shotsTimeline(st.plan.shots) : null
  if (style === 'babak') {
    if (!timeline) throw new Error('Tiada babak lagi. Tambah sekurang-kurangnya satu babak dahulu.')
    seconds = timeline.total
  }
  const prevView = st.view
  st.select(null)
  if (prevView !== '3d') {
    st.setView('3d')
    await frames(4)
  }
  const { gl, camera, controls, get } = sceneApi
  if (!gl || !camera) throw new Error('Paparan 3D belum sedia')
  const [w, h] = (VIDEO_SHAPES.find((s) => s.id === shape) ?? VIDEO_SHAPES[0]).size[quality] ?? [1280, 720]
  const bitrate = quality >= 1080 ? 12_000_000 : 6_000_000
  const encoderConfig = await pickEncoder(w, h, bitrate)
  const recSupport = encoderConfig ? null : recorderSupport()
  if (!encoderConfig && !recSupport) {
    if (prevView !== '3d') st.setView(prevView)
    throw new Error('Pelayar ini tidak menyokong rakaman video. Guna rakam skrin telefon sebagai ganti.')
  }

  const size = get().size
  const saved = { pos: camera.position.clone(), target: controls?.target?.clone() ?? new THREE.Vector3(), dpr: gl.getPixelRatio(), prevView }

  // Saiz video tetap (bukan saiz skrin); paparan di skrin ditunjuk berbingkai (object-fit).
  if (controls) controls.enabled = false
  gl.setPixelRatio(1)
  gl.setSize(w, h, false)
  gl.domElement.classList.add('recording')
  camera.aspect = w / h
  camera.updateProjectionMatrix()

  // Fokus pada kawasan yang ada barang (jika ada), bukan seluruh tapak kosong.
  const { width: W, depth: D } = st.plan.venue
  const box = sceneApi.items && st.plan.items.length ? new THREE.Box3().setFromObject(sceneApi.items) : null
  let R = Math.hypot(W, D) / 2 + 1.5
  const target = new THREE.Vector3(0, 0.8, 0)
  if (box && !box.isEmpty()) {
    const c = box.getCenter(new THREE.Vector3())
    const sz = box.getSize(new THREE.Vector3())
    R = Math.min(R, Math.max(6, Math.hypot(sz.x, sz.z) / 2 + 2.5))
    target.set(c.x, Math.min(sz.y * 0.3, 2), c.z)
  }
  const vfov = THREE.MathUtils.degToRad(camera.fov)
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect)
  const dist = (R / Math.sin(Math.min(vfov, hfov) / 2)) * 0.82
  const az0 = Math.atan2(saved.pos.x - saved.target.x, saved.pos.z - saved.target.z)
  const pose = timeline ? timeline.pose : orbitPose({ style, az0, dist, target })
  shot = { pose, dur: seconds * 1000, t: null, t0: 0, cancelled: false, ended: false, lastSec: -1 }

  const restore = () => {
    shot = null
    gl.domElement.classList.remove('recording')
    gl.setPixelRatio(saved.dpr)
    gl.setSize(size.width, size.height, false)
    camera.aspect = size.width / size.height
    camera.updateProjectionMatrix()
    camera.position.copy(saved.pos)
    if (controls) {
      controls.target.copy(saved.target)
      controls.enabled = true
      controls.update()
    }
    get().setFrameloop('always')
    if (saved.prevView !== '3d') useStore.getState().setView(saved.prevView)
  }
  const finish = (blob, ext) => {
    const old = useVideo.getState().url
    if (old) URL.revokeObjectURL(old)
    useVideo.setState({ phase: 'done', blob, url: URL.createObjectURL(blob), ext })
  }

  useVideo.setState({ phase: 'recording', mode: encoderConfig ? 'render' : 'live', progress: 0, elapsed: 0, total: Math.round(seconds), error: null })
  await frames(3) // tunggu pemegang & label tapak hilang dari kanvas

  if (encoderConfig) {
    // --- Render bingkai demi bingkai → H.264 → MP4 ---
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: FPS }, fastStart: 'in-memory' })
    let encodeError = null
    const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (encodeError = e) })
    encoder.configure(encoderConfig)
    const state = get()
    state.setFrameloop('never')
    const total = Math.round(seconds * FPS)
    try {
      for (let i = 0; i < total && !shot.cancelled && !encodeError; i++) {
        shot.t = i / (total - 1)
        state.advance(performance.now())
        const frame = new VideoFrame(gl.domElement, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
        encoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 })
        frame.close()
        while (encoder.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 4))
        if (i % 2 === 0) {
          useVideo.setState({ progress: i / total })
          await new Promise((r) => setTimeout(r, 0)) // beri peluang UI dikemas kini
        }
      }
      if (encodeError) throw encodeError
      const cancelled = shot.cancelled
      await encoder.flush()
      encoder.close()
      restore()
      if (cancelled) return useVideo.setState({ phase: 'idle' })
      muxer.finalize()
      finish(new Blob([muxer.target.buffer], { type: 'video/mp4' }), 'mp4')
    } catch (e) {
      try {
        encoder.close()
      } catch {
        /* sudah ditutup */
      }
      if (shot) restore()
      useVideo.setState({ phase: 'idle' })
      throw new Error('Gagal menjana video: ' + (e?.message || e))
    }
    return
  }

  // --- Sandaran: rakam kanvas masa nyata dengan MediaRecorder ---
  const stream = gl.domElement.captureStream(FPS)
  const rec = new MediaRecorder(stream, { ...(recSupport.mime ? { mimeType: recSupport.mime } : {}), videoBitsPerSecond: bitrate })
  const chunks = []
  rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data)
  rec.onstop = () => {
    const cancelled = shot?.cancelled
    stream.getTracks().forEach((t) => t.stop())
    restore()
    if (cancelled) return useVideo.setState({ phase: 'idle' })
    finish(new Blob(chunks, { type: (recSupport.mime || 'video/webm').split(';')[0] }), recSupport.ext)
  }
  shot.onEnd = () => rec.state !== 'inactive' && rec.stop()
  rec.start(500)
  shot.t0 = performance.now()
}

export function stopRecording({ cancel = false } = {}) {
  if (!shot) return
  shot.cancelled = cancel
  shot.onEnd?.()
}

/** Diletak dalam <Canvas>: menggerakkan kamera setiap bingkai semasa rakaman. */
export function VideoDirector() {
  useFrame(({ camera }) => {
    const s = shot
    if (!s || (s.t == null && !s.t0)) return
    const t = s.t ?? Math.min(1, (performance.now() - s.t0) / s.dur)
    const { pos, target } = s.pose(t)
    camera.position.copy(pos)
    camera.lookAt(target)
    sceneApi.controls?.target?.copy(target)
    const sec = Math.floor(t * s.dur / 1000)
    if (sec !== s.lastSec) {
      s.lastSec = sec
      useVideo.setState({ elapsed: sec })
    }
    if (s.t == null && t >= 1 && !s.ended) {
      s.ended = true
      frames(2).then(s.onEnd)
    }
  })
  return null
}
