// Format "spec" model 3D TawaiEvent.
// Dikongsi antara pelayan (pengesahan output Codex) dan klien (membina objek three.js).
// Model dibina daripada bentuk asas (primitive) supaya Codex CLI boleh menjananya
// sebagai fail JSON biasa tanpa perlu alat 3D tambahan.

export const SPEC_VERSION = 1

export const SHAPES = ['box', 'cylinder', 'cone', 'sphere', 'torus', 'pyramid', 'plane', 'lathe', 'capsule']

export const MAX_PARTS = 3000

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const vec3 = (v, d, lo, hi) => {
  const a = Array.isArray(v) ? v : []
  return [0, 1, 2].map((i) => clamp(num(a[i], d[i]), lo, hi))
}
const COLOR_RE = /^#[0-9a-f]{6}$/i
const color = (c, d) => {
  if (typeof c !== 'string') return d
  const s = c.trim()
  if (COLOR_RE.test(s)) return s.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase()
  return d
}
const str = (s, d, max = 80) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, max) : d)

// Bilangan nilai "size" yang dijangka bagi setiap bentuk dan nilai lalai.
const SIZE_DEFAULTS = {
  box: [1, 1, 1], // lebar(x), tinggi(y), dalam(z)
  pyramid: [1, 1, 1], // lebar(x), tinggi(y), dalam(z) - piramid 4 sisi, tapak di bawah
  cylinder: [0.5, 0.5, 1], // jejari atas, jejari bawah, tinggi
  cone: [0.5, 1], // jejari tapak, tinggi
  sphere: [0.5], // jejari
  torus: [1, 0.1, 360], // jejari, jejari tiub, lengkok (darjah)
  plane: [1, 1], // lebar(x), dalam(z) - mendatar menghadap ke atas
  capsule: [0.2, 1], // jejari, panjang bahagian lurus
  lathe: [] // guna "points"
}

export function sanitizePart(p) {
  if (!p || typeof p !== 'object') return null
  const shape = typeof p.shape === 'string' ? p.shape.toLowerCase().trim() : ''
  if (!SHAPES.includes(shape)) return null
  const defs = SIZE_DEFAULTS[shape]
  const rawSize = Array.isArray(p.size) ? p.size : []
  const size = defs.map((d, i) => {
    if (shape === 'torus' && i === 2) return clamp(num(rawSize[i], d), 1, 360)
    if (shape === 'cylinder' && i < 2) return clamp(num(rawSize[i], d), 0, 100)
    return clamp(num(rawSize[i], d), 0.001, 200)
  })
  const out = {
    shape,
    size,
    position: vec3(p.position, [0, 0, 0], -200, 200),
    rotation: vec3(p.rotation, [0, 0, 0], -3600, 3600),
    color: color(p.color, '#cccccc')
  }
  if (p.opacity !== undefined) out.opacity = clamp(num(p.opacity, 1), 0.05, 1)
  if (p.metalness !== undefined) out.metalness = clamp(num(p.metalness, 0), 0, 1)
  if (p.roughness !== undefined) out.roughness = clamp(num(p.roughness, 0.8), 0, 1)
  if (p.emissive !== undefined) {
    const e = color(p.emissive, null)
    if (e) out.emissive = e
  }
  if (p.segments !== undefined) out.segments = Math.round(clamp(num(p.segments, 16), 3, 64))
  if (p.flat === true) out.flat = true
  if (p.tint === true) out.tint = true
  if (p.roof === true) out.roof = true
  if (p.scale !== undefined) out.scale = vec3(p.scale, [1, 1, 1], 0.001, 100)
  if (shape === 'lathe') {
    const pts = (Array.isArray(p.points) ? p.points : [])
      .slice(0, 200)
      .filter((q) => Array.isArray(q) && q.length >= 2)
      .map((q) => [clamp(num(q[0], 0), 0, 200), clamp(num(q[1], 0), -200, 200)])
    if (pts.length < 2) return null
    out.points = pts
  }
  return out
}

export function sanitizeSpec(raw) {
  let spec = raw
  if (typeof spec === 'string') spec = JSON.parse(spec)
  if (Array.isArray(spec)) spec = { parts: spec }
  if (!spec || typeof spec !== 'object') throw new Error('Spec mestilah objek JSON')
  const partsIn = Array.isArray(spec.parts) ? spec.parts : []
  if (!partsIn.length) throw new Error('Spec tidak mempunyai "parts"')
  const parts = []
  for (const p of partsIn.slice(0, MAX_PARTS)) {
    const s = sanitizePart(p)
    if (s) parts.push(s)
  }
  if (!parts.length) throw new Error('Tiada bahagian (part) yang sah dalam spec')
  return {
    version: SPEC_VERSION,
    name: str(spec.name, 'Model Codex'),
    category: str(spec.category, 'Jana AI', 40),
    description: str(spec.description, '', 300),
    parts
  }
}

// Cuba keluarkan JSON spec daripada teks bebas (contohnya output terakhir Codex).
export function extractSpecFromText(text) {
  if (!text) return null
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1])
  const candidates = [...blocks.reverse()]
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  for (const c of candidates) {
    try {
      return sanitizeSpec(JSON.parse(c))
    } catch {
      /* cuba calon seterusnya */
    }
  }
  return null
}

// Dokumentasi format yang diberikan kepada Codex CLI (dalam Bahasa Inggeris untuk ketepatan model).
export const SPEC_DOC = `# TawaiEvent 3D model spec (model.json)

A model is a JSON object built from simple primitive parts. Units are METERS.
Coordinate system: Y is up, the ground is y = 0, the model's footprint must be
centred on x = 0, z = 0 and the model must sit on the ground (lowest point y = 0).
The "front" of the model faces +Z.

\`\`\`json
{
  "name": "Short display name",
  "category": "Khemah | Perabot | Pentas & Hiasan | Teknikal | Kemudahan | Jana AI",
  "description": "One sentence",
  "parts": [
    {
      "shape": "box",
      "size": [1.2, 0.05, 0.6],
      "position": [0, 0.75, 0],
      "rotation": [0, 0, 0],
      "color": "#ffffff",
      "opacity": 1,
      "metalness": 0,
      "roughness": 0.8
    }
  ]
}
\`\`\`

## Part fields
- shape (required): one of ${SHAPES.join(', ')}
- size: depends on shape (all meters)
  - box: [width_x, height_y, depth_z]
  - pyramid: [width_x, height_y, depth_z] four-sided pyramid, base at the bottom, apex at the top
  - cylinder: [radius_top, radius_bottom, height]  (a radius may be 0)
  - cone: [radius, height]
  - sphere: [radius]
  - torus: [radius, tube_radius, arc_degrees]  (arc 180 = half ring, lies in the XY plane)
  - plane: [width_x, depth_z]  (horizontal, facing up)
  - capsule: [radius, straight_length]
  - lathe: no size; give "points": [[radius, y], ...] revolved around the Y axis
- position: [x, y, z] CENTRE of the part (for lathe: the axis origin)
- rotation: [x, y, z] in DEGREES (Euler XYZ)
- color: "#rrggbb"
- optional: opacity (0.05-1), metalness (0-1), roughness (0-1), emissive ("#rrggbb"),
  segments (3-64, radial segments for round shapes; use 4 for a square tent roof cone),
  flat (true = flat shading), scale ([x,y,z] extra scale),
  tint (true = this part takes the user's chosen colour, e.g. main fabric),
  roof (true = this part is a roof/canopy that the app may hide in plan view)

## Rules
- Maximum ${MAX_PARTS} parts. Typical good models use 10-400 parts.
- Use realistic real-world dimensions and proportions for event equipment in Malaysia.
- Mark tent roofs/canopies with "roof": true and main fabric with "tint": true.
- Output must be strict JSON (no comments, no trailing commas).
`
