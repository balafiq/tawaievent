// Bina objek three.js daripada spec JSON (output Codex CLI).
import * as THREE from 'three'
import { sanitizeSpec } from '../../shared/spec.js'

const D2R = Math.PI / 180

function geometryFor(p) {
  const s = p.size
  const seg = p.segments
  switch (p.shape) {
    case 'box':
      return new THREE.BoxGeometry(s[0], s[1], s[2])
    case 'pyramid': {
      const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1)
      g.rotateY(Math.PI / 4)
      g.scale(s[0], s[1], s[2])
      return g
    }
    case 'cylinder':
      return new THREE.CylinderGeometry(s[0], s[1], s[2], seg ?? 24)
    case 'cone':
      return new THREE.ConeGeometry(s[0], s[1], seg ?? 24)
    case 'sphere':
      return new THREE.SphereGeometry(s[0], seg ?? 20, Math.max(6, Math.round((seg ?? 20) * 0.7)))
    case 'torus':
      return new THREE.TorusGeometry(s[0], s[1], 10, seg ?? 32, s[2] * D2R)
    case 'plane': {
      const g = new THREE.PlaneGeometry(s[0], s[1])
      g.rotateX(-Math.PI / 2)
      return g
    }
    case 'capsule':
      return new THREE.CapsuleGeometry(s[0], s[1], 6, seg ?? 16)
    case 'lathe':
      return new THREE.LatheGeometry(p.points.map(([r, y]) => new THREE.Vector2(r, y)), seg ?? 24)
    default:
      return null
  }
}

export function buildFromSpec(rawSpec) {
  const spec = rawSpec?.version ? rawSpec : sanitizeSpec(rawSpec)
  const root = new THREE.Group()
  root.name = spec.name
  const mats = new Map()
  for (const p of spec.parts) {
    const geo = geometryFor(p)
    if (!geo) continue
    const thin = p.shape === 'plane' || p.shape === 'lathe' || (p.shape === 'cylinder' && (p.size[0] === 0 || p.size[1] === 0))
    const key = [p.color, p.opacity ?? 1, p.metalness ?? 0, p.roughness ?? 0.75, p.emissive ?? '', !!p.flat, !!p.tint, thin].join('|')
    let m = mats.get(key)
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: p.roughness ?? 0.75,
        metalness: p.metalness ?? 0,
        transparent: (p.opacity ?? 1) < 1,
        opacity: p.opacity ?? 1,
        emissive: p.emissive ?? '#000000',
        flatShading: !!p.flat,
        side: thin || p.roof ? THREE.DoubleSide : THREE.FrontSide
      })
      if (p.tint) m.userData.tint = true
      mats.set(key, m)
    }
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(...p.position)
    mesh.rotation.set(p.rotation[0] * D2R, p.rotation[1] * D2R, p.rotation[2] * D2R)
    if (p.scale) mesh.scale.set(...p.scale)
    mesh.castShadow = true
    mesh.receiveShadow = true
    if (p.roof) mesh.userData.roof = true
    root.add(mesh)
  }
  return root
}
