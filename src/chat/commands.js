// Penghurai & pelaksana arahan teks (Bahasa Melayu) untuk chatbox.
// Contoh: "letak 10 kerusi bawah khemah arabic", "susun 100 kerusi depan pentas dalam 5 baris",
//         "padam semua kerusi", "putar pentas 180", "saiz tapak 60x40", "warna khemah arabic merah".
// Berjalan sepenuhnya dalam pelayar (tiada AI / pelayan diperlukan), jadi pantas dan berfungsi luar talian.
import { addShotFromView } from '../video.js'
import { useStore } from '../store.js'
import { BUILTINS, getCatalogEntry, loadPrototype, libTypeId } from '../catalog/index.js'
import { setMejaSeats, setMejaType } from '../catalog/builtins.js'

const D2R = Math.PI / 180
const FT = 0.3048
const MAX_ADD = 500

// ---------------------------------------------------------------- kosa kata

// "khemah politent 3 bay" → jenis politent 3 bay (dikenal pasti sebelum nombor dibaca sebagai bilangan)
const POLITENT_BAY_ALIASES = Array.from({ length: 8 }, (_, i) => i + 1).map((n) => [
  n === 1 ? 'khemah-politent' : `khemah-politent-${n}bay`,
  ['khemah politent', 'khemah polytent', 'khemah poli', 'politent', 'polytent'].flatMap((w) => [`${w} ${n} bay`, `${w} ${n} bays`])
])

const ALIASES = [
  ...POLITENT_BAY_ALIASES,
  ['khemah-arabic', ['khemah arabic', 'khemah arab', 'khemah arabian', 'arabic', 'arabian', 'arab']],
  ['khemah-piramid', ['khemah piramid', 'khemah pyramid', 'khemah piramit', 'piramid', 'pyramid', 'piramit']],
  ['khemah-politent', ['khemah politent', 'khemah polytent', 'khemah poli', 'politent', 'polytent', 'poli tent']],
  ['khemah-piramid-3', ['kanopi', 'canopy', 'khemah kecil', 'khemah 10x10']],
  ['*khemah', ['khemah', 'tent', 'tenda']],
  ['set-meja-bulat', ['set meja bulat', 'set meja makan', 'set meja', 'meja bulat dan kerusi', 'meja bulat berserta kerusi', 'meja bulat dengan kerusi']],
  ['meja-bulat', ['meja bulat', 'round table', 'meja makan', 'meja vip']],
  ['meja-buffet', ['meja buffet', 'meja bufet', 'meja katering', 'meja hidang', 'meja hidangan', 'buffet', 'bufet', 'katering', 'catering']],
  ['meja-panjang', ['meja panjang', 'meja banquet', 'meja segi empat', 'meja lipat', 'meja pendaftaran', 'long table']],
  ['*meja', ['meja', 'table', 'tables']],
  ['kerusi-plastik', ['kerusi plastik', 'plastic chair']],
  ['sofa-vip', ['sofa vip', 'sofa', 'kerusi vip', 'kerusi raja']],
  ['kerusi-banquet', ['kerusi banquet', 'kerusi bankuet']],
  ['*kerusi', ['kerusi', 'chair', 'chairs', 'tempat duduk']],
  ['pentas', ['pentas', 'stage']],
  ['pelamin', ['pelamin']],
  ['pintu-gerbang', ['pintu gerbang', 'gerbang', 'pintu masuk', 'arch']],
  ['backdrop', ['backdrop', 'latar belakang', 'latar']],
  ['karpet-merah', ['karpet merah', 'karpet', 'red carpet', 'carpet']],
  ['pasu-pokok', ['pasu pokok', 'pasu bunga', 'pokok hiasan', 'pasu', 'pokok', 'tumbuhan']],
  ['rostrum', ['rostrum', 'podium']],
  ['speaker', ['pembesar suara', 'sound system', 'speaker', 'spiker', 'pa system']],
  ['skrin-led', ['skrin led', 'skrin', 'led screen', 'screen', 'led']],
  ['kipas-misting', ['kipas misting', 'kipas', 'misting fan', 'misting']],
  ['genset', ['generator set', 'generator', 'genset', 'janakuasa']],
  ['booth-pameran', ['booth pameran', 'both pameran', 'booth exhibition', 'booth', 'booths', 'gerai pameran', 'petak pameran', 'reruai pameran', 'reruai', 'gerai', 'pameran']],
  ['van-bergerak', ['van kaunter bergerak', 'van bergerak', 'kaunter bergerak', 'kaunter mudah alih', 'van kaunter', 'mobile van', 'van']],
  ['lori-bomba', ['lori bomba', 'trak bomba', 'jentera bomba', 'kereta bomba', 'fire truck', 'fire engine', 'bomba']],
  ['padang-bola-sepak', ['padang bola sepak', 'padang bola', 'padang futsal', 'gelanggang bola', 'padang mini', 'football field', 'padang']],
  ['gol-bola-sepak', ['gol bola sepak', 'tiang gol', 'pintu gol', 'goal post', 'jaring gol', 'gawang', 'gol']],
  ['bola-sepak', ['bola sepak', 'football', 'bola']],
  ['kon', ['kon latihan', 'kon oren', 'kon trafik', 'traffic cone', 'cone', 'kon']],
  ['boling-kelapa', ['lorong boling kelapa', 'boling kelapa', 'bowling kelapa', 'boling botol', 'boling']],
  ['peserta-tudung', ['peserta bertudung', 'pemain bertudung', 'peserta perempuan', 'pemain perempuan', 'budak perempuan', 'murid perempuan', 'perempuan']],
  ['peserta', ['peserta lelaki', 'pemain lelaki', 'budak lelaki', 'murid lelaki', 'peserta', 'pemain', 'murid', 'atlet']],
  ['bunting', ['bendera bunting', 'bendera segi tiga', 'bendera kecil', 'tali bendera', 'bunting', 'bendera']],
  ['tandas', ['tandas mudah alih', 'tandas', 'toilet']],
  ['tiang-q', ['tiang q', 'tiang barisan', 'stanchion', 'tiang']]
]

const NUM_WORDS = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, lapan: 8, sembilan: 9 }
const SE_WORDS = { sepuluh: 10, sebelas: 11, seratus: 100, seribu: 1000 }
const CLASSIFIERS = ['buah', 'unit', 'biji', 'set', 'helai', 'keping', 'batang', 'pcs', 'nos', 'bijik']
const ORDINALS = { pertama: 1, kedua: 2, ketiga: 3, keempat: 4, kelima: 5, keenam: 6, ketujuh: 7, kelapan: 8, kesembilan: 9, kesepuluh: 10 }

const PREPS = [
  ['di bawah', 'under'], ['bawah', 'under'], ['di dalam', 'under'], ['dalam', 'under'], ['under', 'under'], ['inside', 'under'],
  ['di hadapan', 'front'], ['hadapan', 'front'], ['di depan', 'front'], ['depan', 'front'], ['in front of', 'front'], ['front', 'front'],
  ['di belakang', 'back'], ['belakang', 'back'], ['behind', 'back'],
  ['kiri dan kanan', 'beside'], ['kiri kanan', 'beside'], ['di sebelah', 'beside'], ['sebelah', 'beside'], ['di tepi', 'beside'], ['tepi', 'beside'], ['sisi', 'beside'], ['beside', 'beside'],
  ['di kiri', 'left'], ['kiri', 'left'], ['left', 'left'],
  ['di kanan', 'right'], ['kanan', 'right'], ['right', 'right'],
  ['sekeliling', 'around'], ['keliling', 'around'], ['mengelilingi', 'around'], ['around', 'around'],
  ['di tengah', 'center'], ['tengah', 'center'], ['pusat', 'center'], ['center', 'center'], ['middle', 'center']
]

const COLORS = {
  merah: '#c62828', putih: '#ffffff', biru: '#1e5bb8', 'biru muda': '#7cb7e8', 'biru gelap': '#1e3a8a', hijau: '#2e7d32', 'hijau sage': '#9caf88',
  kuning: '#f2c230', emas: '#d4a62a', gold: '#d4a62a', hitam: '#111827', ungu: '#6d28d9', krim: '#f5e6c8', cream: '#f5e6c8',
  maroon: '#7b1e3a', 'merah jambu': '#f48fb1', pink: '#f48fb1', jingga: '#f57c00', oren: '#f57c00', perak: '#c3c8ce', silver: '#c3c8ce',
  coklat: '#6d3b1e', kelabu: '#6b7280', 'hijau tosca': '#0f766e', tosca: '#14b8a6', red: '#c62828', white: '#ffffff', blue: '#1e5bb8', black: '#111827'
}

const SEATING = new Set(['kerusi-banquet', 'kerusi-plastik', 'sofa-vip'])
const FOCAL_ORDER = ['pentas', 'pelamin', 'skrin-led', 'rostrum', 'backdrop']
const FLOOR = new Set(['karpet-merah', 'padang-bola-sepak'])

const isTent = (type) => type?.startsWith('khemah') || (getCatalogEntry(type)?.category || '') === 'Khemah'
const nameOf = (type) => getCatalogEntry(type)?.name || type
/** Nama barang untuk mesej: "Khemah Piramid 20×20 kaki "Askar"" jika bernama. */
const itemName = (it) => (it.label?.trim() ? `${nameOf(it.type)} "${it.label.trim()}"` : nameOf(it.type))

function spacing(type) {
  if (SEATING.has(type)) return { gu: 0.12, gv: 0.5, margin: 0.3, gapTarget: 1.5 }
  if (setMejaSeats(type)) return { gu: 0.6, gv: 0.6, margin: 0.05, gapTarget: 1.2 }
  if (type === 'meja-bulat') return { gu: 1.1, gv: 1.1, margin: 0.4, gapTarget: 1.2 }
  if (type === 'meja-panjang' || type === 'meja-buffet') return { gu: 0.6, gv: 1.2, margin: 0.4, gapTarget: 1.2 }
  if (isTent(type)) return { gu: 1, gv: 1, margin: 0, gapTarget: 1 }
  if (type === 'booth-pameran') return { gu: 0, gv: 2.5, margin: 0.3, gapTarget: 1.5 }
  if (type === 'peserta' || type === 'peserta-tudung') return { gu: 0.5, gv: 0.7, margin: 0.3, gapTarget: 0.8 }
  if (type === 'kon' || type === 'bola-sepak') return { gu: 1.5, gv: 1.5, margin: 0.3, gapTarget: 1 }
  if (type === 'boling-kelapa') return { gu: 1, gv: 2, margin: 0.5, gapTarget: 1 }
  if (type === 'van-bergerak' || type === 'lori-bomba') return { gu: 1.2, gv: 2, margin: 0.5, gapTarget: 2 }
  if (FLOOR.has(type)) return { gu: 0.5, gv: 0, margin: 0, gapTarget: 0 }
  return { gu: 0.5, gv: 0.5, margin: 0.3, gapTarget: 0.5 }
}

// ---------------------------------------------------------------- penghuraian teks

function normalize(text) {
  return ` ${text
    .toLowerCase()
    .replace(/[“”"'’`]/g, '')
    .replace(/(\d)\s*(?:x|×|\*|by)\s*(\d)/g, '$1 x $2')
    .replace(/\b([a-z]+)-\1\b/g, '$1')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/[,!?;:()]/g, ' ')
    .replace(/\bke-?\s*(\d+)\b/g, 'ke#$1')
    .replace(/\s+/g, ' ')
    .trim()} `
}

/** Tukar perkataan nombor Melayu kepada digit ("dua puluh lima" → "25", "sebuah" → "1"). */
function wordsToDigits(s) {
  const toks = s.trim().split(' ')
  const out = []
  let i = 0
  while (i < toks.length) {
    let t = toks[i]
    if (/^se(buah|biji|unit|set|helai|keping|batang|orang)$/.test(t)) {
      out.push('1', t.slice(2))
      i++
      continue
    }
    if (!(t in NUM_WORDS) && !(t in SE_WORDS)) {
      out.push(t)
      i++
      continue
    }
    let total = 0
    let cur = 0
    let used = 0
    while (i < toks.length) {
      t = toks[i]
      if (t in NUM_WORDS) cur += NUM_WORDS[t]
      else if (t === 'sepuluh') cur += 10
      else if (t === 'sebelas') cur += 11
      else if (t === 'belas' && used) cur += 10
      else if (t === 'puluh' && used) cur *= 10
      else if (t === 'seratus') total += 100
      else if (t === 'ratus' && used) (total += cur * 100), (cur = 0)
      else if (t === 'seribu') total += 1000
      else if (t === 'ribu' && used) (total = (total + cur) * 1000), (cur = 0)
      else break
      used++
      i++
    }
    out.push(String(total + cur))
  }
  return ` ${out.join(' ')} `
}

function libraryAliases() {
  return useStore
    .getState()
    .library.map((e) => [libTypeId(e), [e.name.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()]])
    .filter(([, [n]]) => n.length >= 3)
}

/** Nama ringkas jenis: "Khemah Piramid 20×20 kaki" → "Khemah Piramid", "Set Meja Bulat + 6 Kerusi" → "Set Meja Bulat". */
const shortName = (type) => nameOf(type).split(/\s+(?:\d|\+|\(|×)/)[0]
const genericWord = (type) => (isTent(type) ? 'khemah' : setMejaSeats(type) || type.startsWith('meja') ? 'meja' : type.startsWith('kerusi') ? 'kerusi' : null)
const normText = (t) => wordsToDigits(normalize(t)).trim()

/** Nama yang diberi pengguna ("Bomba", "Askar") boleh dirujuk: "khemah bomba", "askar". */
function labelAliases() {
  const taken = new Set(ALIASES.flatMap(([, n]) => n))
  const out = []
  for (const it of useStore.getState().plan.items) {
    const l = it.label?.trim()
    if (!l) continue
    const n = normText(l)
    if (n.length < 2 || /^\d+$/.test(n)) continue
    const names = []
    // "Khemah 1" tidak dijadikan nama rujukan (bertembung dengan "letak khemah 2" = 2 buah khemah)
    if (!taken.has(n) && !/^[a-z]+(?: [a-z]+)? \d+$/.test(n)) names.push(n)
    for (const g of new Set([genericWord(it.type), shortName(it.type).toLowerCase()].filter(Boolean))) if (!n.startsWith(g + ' ')) names.push(`${g} ${n}`)
    if (names.length) out.push([`@${it.id}`, names])
  }
  return out
}

/** Cari semua sebutan barang dalam teks (padanan terpanjang dahulu, tidak bertindih). */
function findEntities(s) {
  const all = [...labelAliases(), ...libraryAliases(), ...ALIASES].flatMap(([type, names]) => names.map((n) => ({ type, n })))
  all.sort((a, b) => b.n.length - a.n.length)
  const taken = []
  const found = []
  for (const { type, n } of all) {
    let from = 0
    for (;;) {
      const idx = s.indexOf(` ${n} `, from)
      if (idx < 0) break
      const start = idx + 1
      const end = start + n.length
      from = end
      if (taken.some(([a, b]) => start < b && end > a)) continue
      taken.push([start, end])
      found.push({ type, start, end, text: n })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}

function findPrep(s, after = 0) {
  let best = null
  for (const [w, rel] of PREPS) {
    const idx = s.indexOf(` ${w} `, after)
    if (idx >= 0 && (!best || idx < best.idx || (idx === best.idx && w.length > best.w.length))) best = { idx: idx + 1, end: idx + 1 + w.length, rel, w }
  }
  return best
}

/** Bilangan sebelum/selepas barang: "10 kerusi", "kerusi 10 buah", "sebanyak 10 kerusi". */
function countFor(s, ent) {
  const before = s.slice(0, ent.start).trim().split(' ')
  let j = before.length - 1
  while (j >= 0 && (CLASSIFIERS.includes(before[j]) || before[j] === 'sebanyak' || before[j] === 'lagi')) j--
  if (j >= 0 && /^\d+$/.test(before[j]) && before[j - 1] !== 'x' && before[j + 1] !== 'x') return +before[j]
  const after = s.slice(ent.end).trim().split(' ')
  if (/^\d+$/.test(after[0]) && (CLASSIFIERS.includes(after[1]) || after[1] === undefined || ['di', 'bawah', 'dalam', 'depan', 'belakang', 'sebelah', 'untuk', 'menghadap', 'tepi', 'kiri', 'kanan', 'sekeliling'].includes(after[1])))
    return +after[0]
  return null
}

/** Rujukan selepas sebutan sasaran: "ke-2", "kedua", "yang dipilih", "ini", "semua", "setiap". */
function refFor(s, ent) {
  const before = s.slice(Math.max(0, ent.start - 12), ent.start)
  if (/\b(semua|setiap|tiap|seluruh|kesemua)\s*$/.test(before)) return { all: true }
  const after = s.slice(ent.end, ent.end + 24)
  let m = after.match(/^\s*(?:yang\s+)?ke#(\d+)/)
  if (m) return { nth: +m[1] }
  m = after.match(/^\s*(?:yang\s+)?(pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kelapan|kesembilan|kesepuluh)\b/)
  if (m) return { nth: ORDINALS[m[1]] }
  if (/^\s*(?:yang\s+)?(terakhir|last)\b/.test(after)) return { last: true }
  if (/^\s*(yang dipilih|dipilih|ini|tu|itu|selected)\b/.test(after)) return { selected: true }
  return {}
}

// Sebutan umum ("khemah", "kerusi", "meja"): jenis lalai bila menambah, padanan luas bila merujuk.
const GENERIC_DEFAULT = { '*khemah': 'khemah-piramid', '*kerusi': 'kerusi-banquet', '*meja': 'meja-bulat' }
const itemById = (t) => useStore.getState().plan.items.find((i) => i.id === t.slice(1))
const concrete = (t) => (t.startsWith('@') ? itemById(t)?.type || t : GENERIC_DEFAULT[t] || t)
const labelOf = (t) => {
  if (t.startsWith('@')) {
    const it = itemById(t)
    return it ? `${nameOf(it.type)} "${it.label.trim()}"` : 'barang itu'
  }
  return ({ '*khemah': 'khemah', '*kerusi': 'kerusi', '*meja': 'meja' })[t] || nameOf(t)
}

/** Padanan barang dengan entiti; "@<id>" = barang tertentu yang dirujuk melalui namanya. */
function matchesItem(item, entType) {
  return entType.startsWith('@') ? item.id === entType.slice(1) : matchesType(item.type, entType)
}

function matchesType(itemType, entType) {
  if (entType === '*khemah') return isTent(itemType)
  if (entType === '*kerusi') return itemType === 'kerusi-banquet' || itemType === 'kerusi-plastik'
  if (entType === '*meja') return itemType.startsWith('meja') || setMejaSeats(itemType) > 0
  if (entType === 'khemah-politent') return /^khemah-politent/.test(itemType)
  if (entType === 'set-meja-bulat') return setMejaSeats(itemType) > 0
  if (entType === 'khemah-arabic') return itemType === 'khemah-arabic' || itemType === 'khemah-arabic-5'
  return itemType === entType
}

function resolveTargets(entType, ref) {
  const { plan, selectedId } = useStore.getState()
  const list = plan.items.filter((i) => matchesItem(i, entType))
  if (!list.length) return { list: [], note: null }
  if (ref.all) return { list }
  if (ref.nth) return list[ref.nth - 1] ? { list: [list[ref.nth - 1]] } : { list: [], note: `Hanya ada ${list.length} ${nameOf(list[0].type)} dalam pelan.` }
  if (ref.last) return { list: [list[list.length - 1]] }
  const sel = list.find((i) => i.id === selectedId)
  if (sel) return { list: [sel] }
  const note = list.length > 1 ? `Ada ${list.length} ${nameOf(list[0].type)} — saya guna yang pertama. Tulis "ke-2", "semua", atau pilih barang dahulu.` : null
  return { list: [list[0]], note }
}

// ---------------------------------------------------------------- geometri

const rad = (d) => d * D2R
const norm360 = (d) => +(((d % 360) + 360) % 360).toFixed(1)
const angleTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz) / D2R

async function sizeOf(type) {
  const p = await loadPrototype(type)
  return p.size
}

function footprint(item, size) {
  return { w: size.w * item.sx, d: size.d * item.sz }
}

function aabb(x, z, w, d, rot) {
  const a = rad(rot)
  const c = Math.abs(Math.cos(a))
  const s = Math.abs(Math.sin(a))
  const ex = (c * w + s * d) / 2
  const ez = (s * w + c * d) / 2
  return { x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez }
}

const overlaps = (a, b, tol = 0.02) => a.x0 < b.x1 - tol && a.x1 > b.x0 + tol && a.z0 < b.z1 - tol && a.z1 > b.z0 + tol

async function obstaclesOf(items, { exclude = () => false } = {}) {
  const out = []
  for (const it of items) {
    if (exclude(it)) continue
    const size = await sizeOf(it.type).catch(() => null)
    if (!size) continue
    const f = footprint(it, size)
    out.push(aabb(it.x, it.z, f.w, f.d, it.rot))
  }
  return out
}

/** Kedudukan dunia bagi titik (u ke kanan, v ke hadapan) dalam rangka berputar. */
function toWorld(cx, cz, rotDeg, u, v) {
  const a = rad(rotDeg)
  return { x: cx + u * Math.cos(a) + v * Math.sin(a), z: cz - u * Math.sin(a) + v * Math.cos(a) }
}

function gridDims(n, maxCols, rowsWanted) {
  let rows = rowsWanted ? Math.max(1, rowsWanted) : Math.max(1, Math.ceil(n / Math.max(1, maxCols)))
  let cols = Math.max(1, Math.min(maxCols, Math.ceil(n / rows)))
  rows = Math.ceil(n / cols)
  return { cols, rows }
}

/** Sel grid berpusat, baris 0 di hadapan (+v); baris terakhir yang tidak penuh dipusatkan. */
function gridCells(n, cols, rows, pu, pv) {
  const cells = []
  for (let r = 0; r < rows && cells.length < n; r++) {
    const k = Math.min(cols, n - cells.length)
    for (let c = 0; c < k; c++) cells.push({ u: (c - (k - 1) / 2) * pu, v: ((rows - 1) / 2 - r) * pv })
  }
  return cells
}

const r3 = (v) => +v.toFixed(3)

// ---------------------------------------------------------------- susun atur

function focalPoint(items, near) {
  for (const t of FOCAL_ORDER) {
    const cands = items.filter((i) => i.type === t)
    if (cands.length) {
      cands.sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z))
      return cands[0]
    }
  }
  return null
}

/** Letak n barang di bawah/dalam sasaran (khemah). */
async function layoutUnder(type, n, target, opts, all) {
  const isz = await sizeOf(type)
  const tsz = footprint(target, await sizeOf(target.type))
  const sp = spacing(type)
  // arah hadapan: ke arah pentas/pelamin jika ada (dibundarkan ke 90° relatif khemah), jika tidak hadapan khemah
  let k = 0
  const focal = SEATING.has(type) || type.startsWith('meja') ? focalPoint(all, target) : null
  if (focal) k = Math.round((angleTo(target.x, target.z, focal.x, focal.z) - target.rot) / 90)
  const rot = norm360(target.rot + k * 90)
  const across = k % 2 === 0 ? tsz.w : tsz.d
  const along = k % 2 === 0 ? tsz.d : tsz.w
  const pu = isz.w + sp.gu
  const pv = isz.d + sp.gv
  const maxCols = Math.max(0, Math.floor((across - 2 * sp.margin + sp.gu) / pu))
  const maxRows = Math.max(0, Math.floor((along - 2 * sp.margin + sp.gv) / pv))
  const capacity = maxCols * maxRows
  if (!capacity) return { placed: [], capacity: 0, rot, focal }

  const obstacles = await obstaclesOf(all, { exclude: (i) => i.id === target.id || isTent(i.type) || FLOOR.has(i.type) })
  const free = (p) => !obstacles.some((o) => overlaps(aabb(p.x, p.z, isz.w, isz.d, rot), o))

  let { cols, rows } = gridDims(Math.min(n, capacity), maxCols, opts.rows && Math.min(opts.rows, maxRows))
  rows = Math.min(rows, maxRows)
  let pts = gridCells(Math.min(n, cols * rows), cols, rows, pu, pv).map((c) => toWorld(target.x, target.z, rot, c.u, c.v))
  if (!pts.every(free)) {
    // ruang sudah sebahagiannya diisi: guna sel kosong dalam grid penuh, dari hadapan & tengah dahulu
    const cells = []
    for (let r = 0; r < maxRows; r++)
      for (let c = 0; c < maxCols; c++) cells.push({ r, c, u: (c - (maxCols - 1) / 2) * pu, v: ((maxRows - 1) / 2 - r) * pv })
    cells.sort((a, b) => a.r - b.r || Math.abs(a.c - (maxCols - 1) / 2) - Math.abs(b.c - (maxCols - 1) / 2))
    pts = cells.map((c) => toWorld(target.x, target.z, rot, c.u, c.v)).filter(free).slice(0, n)
  }
  return { placed: pts.map((p) => ({ type, x: r3(p.x), z: r3(p.z), rot })), capacity, rot, focal }
}

/** Letak n barang di hadapan/belakang/kiri/kanan/sebelah/sekeliling sasaran. */
async function layoutRelative(type, n, target, rel, opts, venue) {
  const isz = await sizeOf(type)
  const tsz = footprint(target, await sizeOf(target.type))
  const sp = spacing(type)
  const seat = SEATING.has(type)

  if (rel === 'around') {
    const r = Math.max(tsz.w, tsz.d) / 2 + 0.1 + isz.d / 2
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 360 + target.rot
      const x = target.x + Math.sin(rad(a)) * r
      const z = target.z + Math.cos(rad(a)) * r
      return { type, x: r3(x), z: r3(z), rot: norm360(a + 180) }
    })
  }
  if (rel === 'beside') {
    const left = Math.ceil(n / 2)
    return [...(await layoutRelative(type, left, target, 'left', opts, venue)), ...(n - left ? await layoutRelative(type, n - left, target, 'right', opts, venue) : [])]
  }

  // arah dari sasaran (rangka tempatan sasaran): depan +z, belakang -z, kanan +x, kiri -x
  const dirLocal = { front: [0, 1], back: [0, -1], right: [1, 0], left: [-1, 0] }[rel]
  const ta = rad(target.rot)
  const d = { x: dirLocal[0] * Math.cos(ta) + dirLocal[1] * Math.sin(ta), z: -dirLocal[0] * Math.sin(ta) + dirLocal[1] * Math.cos(ta) }
  const dirAngle = Math.atan2(d.x, d.z) / D2R
  // tempat duduk menghadap sasaran; barang lain ikut arah sasaran
  const rot = seat ? norm360(dirAngle + 180) : norm360(target.rot)
  const pu = isz.w + sp.gu
  const pv = isz.d + sp.gv
  const targetExtent = Math.abs(dirLocal[0]) * (tsz.w / 2) + Math.abs(dirLocal[1]) * (tsz.d / 2)
  const sideLen = Math.abs(dirLocal[0]) ? tsz.d : tsz.w
  let maxCols
  if (seat || type.startsWith('meja') || setMejaSeats(type) > 0) maxCols = Math.max(1, Math.floor((Math.min(venue.width - 2, Math.max(sideLen * 1.3, 6)) + sp.gu) / pu))
  else maxCols = n
  const { cols, rows } = gridDims(n, maxCols, opts.rows)
  const blockU = cols * pu - sp.gu
  const blockV = rows * pv - sp.gv
  // takat blok pada arah d (paksi u/v blok ialah rangka berputar "rot")
  const ra = rad(rot)
  const uAx = { x: Math.cos(ra), z: -Math.sin(ra) }
  const vAx = { x: Math.sin(ra), z: Math.cos(ra) }
  const blockExtent = Math.abs(d.x * uAx.x + d.z * uAx.z) * (blockU / 2) + Math.abs(d.x * vAx.x + d.z * vAx.z) * (blockV / 2)
  const gap = FLOOR.has(type) ? 0 : sp.gapTarget
  const dist = targetExtent + gap + blockExtent
  const cx = target.x + d.x * dist
  const cz = target.z + d.z * dist
  return gridCells(n, cols, rows, pu, pv).map((c) => {
    const p = toWorld(cx, cz, rot, c.u, c.v)
    return { type, x: r3(p.x), z: r3(p.z), rot }
  })
}

/** Letak berdasarkan kedudukan tapak (depan/belakang/kiri/kanan/tengah). */
async function layoutVenue(type, n, rel, opts, venue, all) {
  const isz = await sizeOf(type)
  const sp = spacing(type)
  const seat = SEATING.has(type)
  const focal = focalPoint(all, { x: 0, z: 0 })
  const edgeRot = { front: 0, back: 0, left: 90, right: 270, center: 0 }[rel] ?? 0
  let rot = edgeRot
  const normal = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0], center: [0, 0] }[rel] || [0, 0]
  const tent = isTent(type)
  const pu = isz.w + sp.gu
  const pv = isz.d + sp.gv
  const maxCols = seat || type.startsWith('meja') || setMejaSeats(type) > 0 ? Math.max(1, Math.floor((Math.min(venue.width, venue.depth) * 0.8 + sp.gu) / pu)) : n
  const { cols, rows } = gridDims(n, maxCols, opts.rows)
  const blockU = cols * pu - sp.gu
  const blockV = rows * pv - sp.gv
  const margin = tent ? 0.5 : 1
  const ra = rad(rot)
  const ext = Math.abs(normal[0] * Math.cos(ra) + normal[1] * -Math.sin(ra)) * (blockU / 2) + Math.abs(normal[0] * Math.sin(ra) + normal[1] * Math.cos(ra)) * (blockV / 2)
  const cx = normal[0] ? normal[0] * (venue.width / 2 - margin - ext) : 0
  const cz = normal[1] ? normal[1] * (venue.depth / 2 - margin - ext) : 0
  if (seat && focal) rot = norm360(Math.round(angleTo(cx, cz, focal.x, focal.z) / 90) * 90)
  return gridCells(n, cols, rows, pu, pv).map((c) => {
    const p = toWorld(cx, cz, rot, c.u, c.v)
    return { type, x: r3(p.x), z: r3(p.z), rot }
  })
}

/** Cari ruang kosong untuk satu blok barang (carian lingkaran dari tengah tapak). */
async function layoutFree(type, n, opts, venue, all, extraObstacles = []) {
  const isz = await sizeOf(type)
  const sp = spacing(type)
  const seat = SEATING.has(type)
  const tent = isTent(type)
  const gapU = tent ? (opts.joined ? 0 : 1) : sp.gu
  const pu = isz.w + gapU
  const pv = isz.d + sp.gv
  const maxCols = tent ? n : seat ? 10 : type === 'booth-pameran' ? Math.min(n, 8) : Math.max(1, Math.ceil(Math.sqrt(n)))
  const { cols, rows } = gridDims(n, maxCols, opts.rows)
  const bw = cols * pu - gapU
  const bd = rows * pv - sp.gv
  // tempat duduk menghadap pentas/pelamin (dibundarkan ke 90°) jika ada
  const focal = focalPoint(all, { x: 0, z: 0 })
  const rot = seat && focal ? norm360(Math.round(angleTo(0, 0, focal.x, focal.z) / 90) * 90) : 0
  const obstacles = [...(await obstaclesOf(all, { exclude: (i) => FLOOR.has(i.type) })), ...extraObstacles]
  const pad = 0.5
  let spot = null
  const maxR = Math.max(venue.width, venue.depth)
  for (let r = 0; r <= maxR && !spot; r += 1) {
    const ring = r === 0 ? [[0, 0]] : []
    for (let i = -r; i <= r; i++) ring.push([i, -r], [i, r], [-r, i], [r, i])
    ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    for (const [x, z] of ring) {
      const box = aabb(x, z, bw + pad * 2, bd + pad * 2, rot)
      if (box.x0 < -venue.width / 2 || box.x1 > venue.width / 2 || box.z0 < -venue.depth / 2 || box.z1 > venue.depth / 2) continue
      if (obstacles.some((o) => overlaps(box, o))) continue
      spot = { x, z }
      break
    }
  }
  const warn = spot ? null : 'Tiada ruang kosong yang cukup — barang diletak di tengah tapak (mungkin bertindih). Besarkan tapak, cth. "saiz tapak 60 x 40".'
  spot = spot || { x: 0, z: 0 }
  const placed = gridCells(n, cols, rows, pu, pv).map((c) => {
    const p = toWorld(spot.x, spot.z, rot, c.u, c.v)
    return { type, x: r3(p.x), z: r3(p.z), rot }
  })
  return { placed, warn, box: aabb(spot.x, spot.z, bw, bd, 0) }
}

// ---------------------------------------------------------------- pelaksanaan

// "set meja dengan 6 kerusi", "meja bulat 8 kerusi", "set meja memiliki 6 kerusi yang mengelilingi meja tersebut"
// → bilangan kerusi bagi setiap set meja bulat; frasa kerusi dibuang supaya tidak dibaca sebagai barang berasingan.
const SEAT_FILL = '(?:yang|tu|ini|itu|tersebut|dengan|berserta|beserta|bersama|serta|ada|ade|mempunyai|memiliki|punya|dan|setiap|tiap|satu|sebuah|masing|untuk|bagi|jadi|jadikan|kepada|ke|\\+|ke#\\d+|pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kelapan|kesembilan|kesepuluh|terakhir|dipilih)'
const SEAT_RE = new RegExp(
  `\\b(meja(?: bulat| makan)?)((?: ${SEAT_FILL})*) (\\d+) (?:buah |unit |biji |bijik )?(?:kerusi|chairs?|tempat duduk)\\b` +
    `(?: (?:yang )?(?:mengelilingi|kelilingi|keliling|sekeliling|di sekeliling|disekeliling|around|di keliling)(?: (?:setiap |tiap |satu |sebuah |se)?meja(?: bulat| makan)?(?: (?:tersebut|itu|tu|ini|tadi))?)?)?` +
    `(?: (?:untuk |bagi |pada )?(?:setiap|tiap|satu|sebuah|se) ?(?:set )?meja(?: bulat| makan)?)?`
)
// "set 6 kerusi dengan meja", "set 6 kerusi mengelilingi meja"
const SEAT_RE2 = /\bset (\d+) (?:buah |unit |biji )?kerusi(?: (?:yang )?(?:mengelilingi|kelilingi|keliling|sekeliling|di sekeliling|dengan|berserta|bersama|dan|serta|\+))? (?:sebuah |satu |1 )?meja(?: bulat| makan)?(?: (?:tersebut|itu|tu|ini))?\b/
function extractSeats(s) {
  s = s.replace(/ sat meja /g, ' set meja ')
  const m2 = SEAT_RE2.exec(s)
  if (m2) return { s: ` ${s.slice(0, m2.index)} set meja bulat ${s.slice(m2.index + m2[0].length)} `.replace(/\s+/g, ' '), seats: +m2[1] }
  const m = SEAT_RE.exec(s)
  if (!m) return { s, seats: null }
  const before = s.slice(0, m.index).replace(/\bset $/, '')
  // kekalkan rujukan ("ke-2", "kedua", "yang dipilih") supaya "tukar set meja ke-2 jadi 8 kerusi" masih tahu sasarannya
  const ref = (m[2].match(/\b(ke#\d+|pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kelapan|kesembilan|kesepuluh|terakhir|dipilih)\b/) || [''])[0]
  return { s: ` ${before} set meja bulat ${ref} ${s.slice(m.index + m[0].length)} `.replace(/\s+/g, ' '), seats: +m[3] }
}

function parse(raw) {
  const s0 = normalize(raw)
  const s1 = wordsToDigits(s0)
  const { s, seats } = extractSeats(s1)
  const ents = findEntities(s)
  const has = (re) => re.test(s)
  // "set meja …" = hanya set meja; "meja bulat …" = semua meja bulat (dengan atau tanpa kerusi)
  const setWord = /\b(set|sat) (meja|\d+ (buah |unit |biji )?kerusi)\b/.test(s1)
  return { s, ents, has, seats, setWord }
}

function help() {
  return {
    ok: true,
    text: [
      'Contoh arahan yang saya faham:',
      '• letak 10 kerusi bawah khemah arabic',
      '• letak 4 set meja bulat dalam khemah politent',
      '• susun 100 kerusi depan pentas dalam 5 baris',
      '• letak meja bulat untuk 200 orang',
      '• letak 5 set meja dengan 6 kerusi · tukar set meja jadi 8 kerusi',
      '• letak 3 khemah piramid bersambung',
      '• letak pentas di belakang · pintu gerbang di depan',
      '• letak 2 speaker sebelah pentas · 8 kerusi sekeliling meja bulat',
      '• alih pentas ke kiri · alih khemah arabic 2 meter ke kanan',
      '• putar khemah politent 90 · warna khemah arabic merah',
      '• langsir khemah arabic 2 lapis putih emas · buang langsir khemah piramid',
      '• balut kaki khemah arabic ungu · buang kain tiang khemah arabic',
      '• letak khemah politent 3 bay · khemah politent 2 bay (bay = 20 kaki, sentiasa 40 kaki lebar)',
      '• letak 6 booth pameran sebaris · letak lori bomba di belakang · letak van bergerak sebelah pintu gerbang',
      '• khemah 1 untuk bomba, khemah 2 untuk askar · namakan pentas Pentas Utama',
      '• nomborkan semua khemah · letak 10 kerusi bawah khemah askar · buang nama khemah 1',
      '• besarkan pentas 20% · kecilkan khemah 2 separuh · besarkan semua booth 1.5 kali',
      '• jadikan pentas 10 x 5 m · saiz asal pentas',
      '• pilih semua booth · kumpulkan semua booth · kumpulkan khemah bomba dan lori bomba · leraikan kumpulan',
      '• padam semua kerusi · padam kerusi bawah khemah arabic',
      '• saiz tapak 60 x 40 (atau 200 x 120 kaki)',
      '• berapa kerusi · tunjuk 2D · sembunyi bumbung · buat asal'
    ].join('\n')
  }
}

function countSummary(filterType) {
  const items = useStore.getState().plan.items
  const m = new Map()
  for (const it of items) if (!filterType || matchesItem(it, filterType)) m.set(it.type, (m.get(it.type) || 0) + 1)
  if (filterType === '*kerusi') {
    // kerusi dalam set meja bulat turut dikira
    const inSets = items.reduce((n, it) => n + setMejaSeats(it.type), 0)
    if (inSets) m.set('__set', inSets)
  }
  if (!m.size) return filterType ? `Tiada ${labelOf(filterType)} dalam pelan.` : 'Pelan masih kosong.'
  const total = [...m.values()].reduce((a, b) => a + b, 0)
  return [...m].map(([t, n]) => `• ${t === '__set' ? 'Kerusi dalam set meja bulat' : nameOf(t)}: ${n}`).join('\n') + (m.size > 1 ? `\nJumlah: ${total}` : '')
}

async function doAdd(p, entIdx = 0) {
  const st = useStore.getState()
  const { s, ents } = p
  const prep = findPrep(s, ents[entIdx]?.end ?? 0)
  const objEnt = ents.find((e, i) => i >= entIdx && (!prep || e.start < prep.idx)) || ents[entIdx]
  if (!objEnt) return { ok: false, text: 'Barang apa yang hendak diletak? Contoh: "letak 10 kerusi bawah khemah arabic".' }
  let type = concrete(objEnt.type)
  const seatNote = []
  if (p.seats != null && (setMejaSeats(type) || type === 'meja-bulat')) {
    const k = p.seats < 2 ? 0 : Math.min(12, p.seats)
    if (k !== p.seats) seatNote.push(k ? `Set meja bulat boleh ada 2 hingga 12 kerusi — saya guna ${k}.` : 'Meja bulat sahaja, tanpa kerusi.')
    type = k ? setMejaType(k) : 'meja-bulat'
  }
  const targetEnt = prep ? ents.find((e) => e.start >= prep.end) : null

  let n = countFor(s, objEnt)
  const guests = s.match(/(?:untuk|bagi|muat)\s+(\d+)\s*(?:orang|tetamu|pax|jemputan|org)/)
  if (!n && guests) {
    const g = +guests[1]
    if (type === 'meja-bulat') n = Math.ceil(g / 10)
    else if (setMejaSeats(type)) n = Math.ceil(g / setMejaSeats(type))
    else if (type === 'meja-panjang') n = Math.ceil(g / 6)
    else n = g
  }
  n = Math.max(1, Math.min(MAX_ADD, n || 1))
  const rowsM = s.match(/(\d+)\s*baris/)
  const opts = { rows: rowsM ? +rowsM[1] : s.includes(' sebaris ') ? 1 : null, joined: /\b(bersambung|sambung|rapat|bercantum)\b/.test(s) }
  const colorM = Object.keys(COLORS).sort((a, b) => b.length - a.length).find((c) => s.includes(` warna ${c} `) || s.includes(` ${c} `) && /\bwarna\b/.test(s))
  const color = colorM ? COLORS[colorM] : null

  await sizeOf(type)
  const venue = st.plan.venue
  let all = [...st.plan.items]
  const add = []
  const notes = [...seatNote]
  let hideRoof = false
  let placedCount = 0
  let desc = ''

  if (prep && targetEnt && prep.rel !== 'center') {
    let { list: targets, note } = resolveTargets(targetEnt.type, refFor(s, targetEnt))
    if (note) notes.push(note)
    if (!targets.length) {
      // tiada sasaran dalam pelan: cipta satu dahulu di ruang kosong
      const ttype = concrete(targetEnt.type)
      const fr = await layoutFree(ttype, 1, {}, venue, all)
      const t = { id: `__new${add.length}`, sx: 1, sy: 1, sz: 1, ...fr.placed[0] }
      add.push(fr.placed[0])
      all.push(t)
      targets = [t]
      notes.push(`Tiada ${nameOf(ttype)} dalam pelan, jadi saya tambah satu dahulu.`)
    }
    if (prep.rel === 'under' && isTent(type)) return { ok: false, text: 'Khemah tidak boleh diletak di bawah barang lain. Cuba "letak khemah … sebelah …".' }
    for (const target of targets) {
      if (prep.rel === 'under') {
        const r = await layoutUnder(type, n, target, opts, all)
        if (!r.capacity) notes.push(`${nameOf(type)} tidak muat di bawah ${nameOf(target.type)}.`)
        else if (r.placed.length < n) notes.push(`Hanya ${r.placed.length} daripada ${n} muat di bawah ${nameOf(target.type)} (ruang kosong ${r.placed.length}, kapasiti penuh ${r.capacity}).`)
        if (r.focal && r.placed.length) notes.push(`Menghadap ${nameOf(r.focal.type)}.`)
        add.push(...r.placed)
        all.push(...r.placed.map((x, i) => ({ id: `__u${i}`, sx: 1, sy: 1, sz: 1, ...x })))
        placedCount += r.placed.length
        if (r.placed.length) hideRoof = true
      } else {
        const placed = await layoutRelative(type, n, target, prep.rel, opts, venue)
        add.push(...placed)
        all.push(...placed.map((x, i) => ({ id: `__r${i}`, sx: 1, sy: 1, sz: 1, ...x })))
        placedCount += placed.length
      }
    }
    const where = { under: 'di bawah', front: 'di hadapan', back: 'di belakang', left: 'di kiri', right: 'di kanan', beside: 'di sebelah', around: 'di sekeliling' }[prep.rel]
    desc = `${where} ${targets.length > 1 ? `setiap ${nameOf(targets[0].type)} (${targets.length})` : itemName(targets[0])}`
  } else if (prep && ['front', 'back', 'left', 'right', 'center'].includes(prep.rel)) {
    const placed = await layoutVenue(type, n, prep.rel, opts, venue, all)
    add.push(...placed)
    placedCount = placed.length
    desc = { front: 'di bahagian hadapan tapak', back: 'di bahagian belakang tapak', left: 'di sebelah kiri tapak', right: 'di sebelah kanan tapak', center: 'di tengah tapak' }[prep.rel]
  } else {
    const r = await layoutFree(type, n, opts, venue, all)
    if (r.warn) notes.push(r.warn)
    add.push(...r.placed)
    placedCount = r.placed.length
    desc = 'di ruang kosong'
  }

  if (!placedCount) return { ok: false, text: notes.join(' ') || 'Tiada barang diletak.' }
  if (color) for (const a of add) if (a.type === type) a.color = color
  const added = st.applyBatch({ add }, { select: null })
  if (hideRoof && st.showRoofs) {
    st.toggleRoofs()
    notes.push('Bumbung khemah disembunyikan supaya nampak di bawahnya (tekan "Bumbung" untuk tunjuk semula).')
  }
  return {
    ok: true,
    text: `✓ ${placedCount} ${nameOf(type)} diletak ${desc}.${notes.length ? '\n' + notes.join('\n') : ''}`,
    changed: added.length
  }
}

async function doRemove(p) {
  const st = useStore.getState()
  const { s, ents } = p
  const items = st.plan.items
  if (!ents.length) {
    if (/\b(semua|kosongkan|semuanya|all|clear)\b/.test(s)) {
      if (!items.length) return { ok: true, text: 'Pelan memang sudah kosong.' }
      st.applyBatch({ remove: items.map((i) => i.id) }, { select: null })
      return { ok: true, text: `✓ ${items.length} barang dipadam. Tekan "Buat asal" jika tersilap.` }
    }
    if (st.selectedIds.length > 1) {
      const n = st.selectedIds.length
      st.removeMany(st.selectedIds)
      return { ok: true, text: `✓ ${n} barang yang dipilih dipadam.` }
    }
    if (st.selectedId) {
      st.removeItem(st.selectedId)
      return { ok: true, text: '✓ Barang yang dipilih dipadam.' }
    }
    return { ok: false, text: 'Barang apa yang hendak dipadam? Contoh: "padam semua kerusi".' }
  }
  const obj = ents[0]
  const prep = findPrep(s, obj.end)
  const targetEnt = prep ? ents.find((e) => e.start >= prep.end) : null
  let pool = items.filter((i) => matchesItem(i, obj.type))
  if (prep?.rel === 'under' && targetEnt) {
    const { list: targets } = resolveTargets(targetEnt.type, refFor(s, targetEnt))
    const boxes = []
    for (const t of targets) {
      const f = footprint(t, await sizeOf(t.type))
      boxes.push({ t, box: aabb(t.x, t.z, f.w, f.d, t.rot) })
    }
    pool = pool.filter((i) => boxes.some(({ t, box }) => t.id !== i.id && i.x >= box.x0 && i.x <= box.x1 && i.z >= box.z0 && i.z <= box.z1))
  } else {
    const ref = refFor(s, obj)
    const n = countFor(s, obj)
    if (ref.nth) pool = pool[ref.nth - 1] ? [pool[ref.nth - 1]] : []
    else if (ref.selected || (!/\bsemua\b/.test(s) && !n && pool.some((i) => i.id === st.selectedId) && !/\bsemua\b/.test(s))) pool = pool.filter((i) => i.id === st.selectedId)
    else if (n) pool = pool.slice(-n)
  }
  if (!pool.length) return { ok: false, text: `Tiada ${labelOf(obj.type)} yang sepadan untuk dipadam.` }
  st.applyBatch({ remove: pool.map((i) => i.id) })
  return { ok: true, text: `✓ ${pool.length} ${labelOf(obj.type)} dipadam.` }
}

function pickItems(s, ent) {
  const st = useStore.getState()
  const ref = refFor(s, ent)
  const list = st.plan.items.filter((i) => matchesItem(i, ent.type))
  if (ref.all || /\bsemua\b/.test(s)) return list
  if (ref.nth) return list[ref.nth - 1] ? [list[ref.nth - 1]] : []
  if (ref.last) return list.slice(-1)
  const sel = list.find((i) => i.id === st.selectedId)
  if (sel) return [sel]
  return list.length ? [list[list.length - 1]] : []
}

function doRotate(p) {
  const st = useStore.getState()
  const { s, ents } = p
  let targets = ents[0] ? pickItems(s, ents[0]) : st.plan.items.filter((i) => i.id === st.selectedId)
  if (!targets.length) return { ok: false, text: 'Tiada barang untuk diputar. Sebut nama barang atau pilih satu dahulu.' }
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*(?:darjah|deg|°)?/)
  let deg = m ? +m[1] : 90
  if (/\bkiri\b/.test(s) && deg > 0) deg = -deg
  const update = {}
  for (const t of targets) update[t.id] = { rot: norm360(t.rot + deg) }
  st.applyBatch({ update })
  return { ok: true, text: `✓ ${targets.length > 1 ? targets.length + ' ' + nameOf(targets[0].type) : itemName(targets[0])} diputar ${deg}°.` }
}

async function doMove(p) {
  const st = useStore.getState()
  const { s, ents } = p
  const objEnt = ents[0]
  const item = objEnt ? pickItems(s, objEnt)[0] : st.plan.items.find((i) => i.id === st.selectedId)
  if (!item) return { ok: false, text: 'Barang mana yang hendak dialih? Contoh: "alih pentas ke belakang".' }
  const dist = s.match(/(\d+(?:\.\d+)?)\s*(m|meter|kaki|ft)\b/)
  const prep = findPrep(s, objEnt ? objEnt.end : 0)
  if (dist && prep && ['front', 'back', 'left', 'right'].includes(prep.rel)) {
    const v = +dist[1] * (/kaki|ft/.test(dist[2]) ? FT : 1)
    const [dx, dz] = { front: [0, v], back: [0, -v], left: [-v, 0], right: [v, 0] }[prep.rel]
    st.applyBatch({ update: { [item.id]: { x: r3(item.x + dx), z: r3(item.z + dz) } } })
    return { ok: true, text: `✓ ${itemName(item)} dialih ${dist[1]} ${dist[2]} ke ${{ front: 'hadapan', back: 'belakang', left: 'kiri', right: 'kanan' }[prep.rel]}.` }
  }
  if (!prep) return { ok: false, text: 'Ke mana? Contoh: "alih pentas ke belakang" atau "alih khemah 2 meter ke kiri".' }
  const targetEnt = ents.find((e) => e.start >= prep.end)
  const others = st.plan.items.filter((i) => i.id !== item.id)
  let pos
  if (targetEnt) {
    const { list } = resolveTargets(targetEnt.type, refFor(s, targetEnt))
    const t = list.find((x) => x.id !== item.id)
    if (!t) return { ok: false, text: `Tiada ${nameOf(targetEnt.type)} dalam pelan.` }
    pos = prep.rel === 'under' ? (await layoutUnder(item.type, 1, t, {}, others)).placed[0] : (await layoutRelative(item.type, 1, t, prep.rel === 'beside' ? 'right' : prep.rel, {}, st.plan.venue))[0]
  } else pos = (await layoutVenue(item.type, 1, prep.rel, {}, st.plan.venue, others))[0]
  if (!pos) return { ok: false, text: 'Tidak dapat mencari kedudukan yang sesuai.' }
  st.applyBatch({ update: { [item.id]: { x: pos.x, z: pos.z, rot: pos.rot } } }, { select: item.id })
  const where = targetEnt
    ? `${{ under: 'ke bawah', front: 'ke hadapan', back: 'ke belakang', left: 'ke kiri', right: 'ke kanan', beside: 'ke sebelah', around: 'ke sebelah', center: 'ke tengah' }[prep.rel]} ${labelOf(targetEnt.type)}`
    : { front: 'ke bahagian hadapan tapak', back: 'ke bahagian belakang tapak', left: 'ke kiri tapak', right: 'ke kanan tapak', center: 'ke tengah tapak' }[prep.rel] || 'ke kedudukan baharu'
  return { ok: true, text: `✓ ${itemName(item)} dialih ${where}.` }
}

function doColor(p) {
  const st = useStore.getState()
  const { s, ents } = p
  const key = Object.keys(COLORS).sort((a, b) => b.length - a.length).find((c) => s.includes(` ${c} `))
  if (!key) return { ok: false, text: `Warna apa? Contoh: merah, putih, biru, hijau, emas, maroon, krim, hitam.` }
  const targets = ents[0] ? (/\bsemua\b/.test(s) ? useStore.getState().plan.items.filter((i) => matchesItem(i, ents[0].type)) : pickItems(s, ents[0])) : st.plan.items.filter((i) => i.id === st.selectedId)
  if (!targets.length) return { ok: false, text: 'Barang mana yang hendak ditukar warna?' }
  const update = {}
  for (const t of targets) update[t.id] = { color: COLORS[key] }
  st.applyBatch({ update })
  return { ok: true, text: `✓ Warna ${targets.length > 1 ? targets.length + ' ' + nameOf(targets[0].type) : itemName(targets[0])} ditukar kepada ${key}.` }
}

/** Langsir (scallop) khemah: "langsir khemah arabic 2 lapis merah emas", "buang langsir khemah piramid". */
function doScallop(p) {
  const st = useStore.getState()
  const { s, ents } = p
  const legMode = /\b(kaki|tiang)\b/.test(s)
  let layers = null
  if (legMode) layers = null
  else if (/\b(2|dua)\s*(lapis|lapisan|layer)\b/.test(s)) layers = 2
  else if (/\b(1|satu)\s*(lapis|lapisan|layer)\b/.test(s)) layers = 1
  else if (/\b(buang|tiada|tanpa|padam|hapus|tak payah|takde)\b/.test(s)) layers = 0
  // warna mengikut susunan disebut: pertama = lapisan atas/luar, kedua = lapisan bawah/dalam
  const found = []
  let rest = s
  for (const c of Object.keys(COLORS).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`\\b${c}\\b`)
    const m = rest.match(re)
    if (m) {
      found.push([m.index, COLORS[c], c])
      rest = rest.slice(0, m.index) + ' '.repeat(c.length) + rest.slice(m.index + c.length)
    }
  }
  found.sort((a, b) => a[0] - b[0])
  let targets
  // "tiang" juga nama barang (tiang Q) — untuk langsir hanya ambil entiti khemah
  const ent = ents.find((e) => e.type.includes('khemah') || isTent(concrete(e.type)))
  if (ent) targets = st.plan.items.filter((i) => matchesItem(i, ent.type))
  else if (st.selectedId) targets = st.plan.items.filter((i) => i.id === st.selectedId)
  else targets = st.plan.items.filter((i) => isTent(i.type))
  targets = targets.filter((i) => isTent(i.type))
  if (!targets.length) return { ok: false, text: 'Tiada khemah dalam pelan untuk ditukar langsirnya.' }
  if (legMode) {
    const off = /\b(buang|tiada|tanpa|padam|hapus|tak payah|takde|tanggal|bogel|kosong)\b/.test(s)
    const upd = {}
    for (const t of targets) {
      const cur = t.scallop || { layers: 1, c1: t.color || '#ffffff', c2: '#d4a62a' }
      upd[t.id] = { scallop: { ...cur, legs: !off, ...(found[0] ? { c3: found[0][1] } : {}) } }
    }
    st.applyBatch({ update: upd })
    return { ok: true, text: off ? `✓ Kain tiang ${targets.length} khemah dibuang.` : `✓ Tiang ${targets.length} khemah dibalut kain${found[0] ? ' ' + found[0][2] : ''}.` }
  }
  if (layers === null && !found.length) return { ok: false, text: 'Contoh: "langsir khemah arabic 2 lapis merah emas", "langsir khemah piramid 1 lapis putih", "buang langsir khemah politent".' }
  const update = {}
  for (const t of targets) {
    const cur = t.scallop || { layers: 1, c1: t.color || '#ffffff', c2: '#d4a62a' }
    const next = { ...cur }
    if (layers !== null) next.layers = layers
    else if (found.length > 1) next.layers = 2
    if (found[0]) next.c1 = found[0][1]
    if (found[1]) next.c2 = found[1][1]
    update[t.id] = { scallop: next }
  }
  st.applyBatch({ update })
  const sample = update[targets[0].id].scallop
  const desc = sample.layers === 0 ? 'dibuang' : sample.layers === 2 ? `2 lapis${found.length ? ` (${found.map((f) => f[2]).slice(0, 2).join(' + ')})` : ''}` : `1 lapis${found[0] ? ` ${found[0][2]}` : ''}`
  return { ok: true, text: `✓ Langsir ${targets.length} ${targets.length > 1 ? 'khemah' : nameOf(targets[0].type)} ${desc}.` }
}

/** Tukar bilangan bay politent sedia ada: "tukar khemah politent jadi 3 bay". */
function doBays(p) {
  const st = useStore.getState()
  const n = +/\b(\d+) bays?\b/.exec(p.s)[1]
  if (n < 1 || n > 8) return { ok: false, text: 'Bilangan bay mesti antara 1 dan 8.' }
  const sel = st.plan.items.find((i) => i.id === st.selectedId && /^khemah-politent/.test(i.type))
  const targets = sel ? [sel] : st.plan.items.filter((i) => /^khemah-politent/.test(i.type))
  if (!targets.length) return { ok: false, text: 'Tiada khemah politent dalam pelan. Cuba "letak khemah politent ' + n + ' bay".' }
  const type = n === 1 ? 'khemah-politent' : `khemah-politent-${n}bay`
  const update = {}
  for (const t of targets) update[t.id] = { type }
  st.applyBatch({ update })
  return { ok: true, text: `✓ ${targets.length} khemah politent kini ${n} bay (${20 * n}×40 kaki, ${2 * (n + 1)} batang tiang).` }
}

// ---------------------------------------------------------------- nama barang

const ORD_WORDS = 'pertama|kedua|ketiga|keempat|kelima|keenam|ketujuh|kelapan|kesembilan|kesepuluh|terakhir'
const NAME_VERB = /^\s*(?:tolong\s+)?(?:namakan|namakannya|labelkan|label|beri nama|bagi nama|letak nama|tukar nama|tulis nama|nama|tamakan)\s+/i
const NAME_KEY = '(?:untuk|sebagai|kepada|jadi|dengan nama|bernama|=|:)'

/** Huruf besar di awal setiap perkataan jika pengguna menaip semuanya huruf kecil ("bomba dan penyelamat" → "Bomba dan Penyelamat"). */
function prettyName(t) {
  t = t.trim().replace(/^["'“”‘’]+|["'“”‘’.]+$/g, '').replace(/\s+/g, ' ').slice(0, 40)
  if (t !== t.toLowerCase()) return t
  return t.replace(/\S+/g, (w, i) => (i && /^(dan|untuk|di|&|ke|of|and)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)))
}

/** Cari barang daripada teks sebutan ("khemah", "khemah arabic", "askar") + rujukan nombor. */
function resolveNamed(entText, refTxt) {
  const st = useStore.getState()
  const ents = findEntities(` ${normText(entText)} `)
  if (!ents.length) return { err: `Saya tidak kenal "${entText.trim()}".` }
  const ent = ents[0]
  const list = st.plan.items.filter((i) => matchesItem(i, ent.type))
  if (!list.length) return { err: `Tiada ${labelOf(ent.type)} dalam pelan.` }
  if (refTxt) {
    const r = refTxt.toLowerCase()
    const n = /^\d+$/.test(r) ? +r : r === 'terakhir' ? list.length : ORDINALS[r]
    if (!list[n - 1]) return { err: `Hanya ada ${list.length} ${labelOf(ent.type)} dalam pelan — tiada yang ke-${n}.` }
    return { list: [list[n - 1]], ent }
  }
  const sel = list.find((i) => i.id === st.selectedId)
  if (sel) return { list: [sel], ent }
  if (list.length === 1) return { list, ent }
  return { err: `Ada ${list.length} ${labelOf(ent.type)}. Sebut yang mana, cth. "${labelOf(ent.type)} 2 untuk askar" (ikut susunan ia diletak), atau pilih satu dahulu.`, ent }
}

const NAME_SEG_SPLIT = new RegExp(`[,;\\n]+|\\s+dan\\s+(?=[\\p{L} ]+?\\s(?:ke-?\\s*)?(?:\\d+|${ORD_WORDS})\\s+${NAME_KEY}\\s)`, 'iu')

/** "khemah 1 untuk bomba, khemah 2 untuk askar", "namakan pentas Pentas Utama", "buang nama khemah 1". */
function doName(raw) {
  const st = useStore.getState()
  const clearAll = /\b(buang|padam|hapus|kosongkan)\s+semua\s+(nama|label)\b/i.test(raw)
  if (clearAll) {
    const update = {}
    for (const i of st.plan.items) if (i.label) update[i.id] = { label: '' }
    if (!Object.keys(update).length) return { ok: false, text: 'Tiada barang yang bernama.' }
    st.applyBatch({ update })
    return { ok: true, text: `✓ Nama ${Object.keys(update).length} barang dibuang.` }
  }
  const clear = /\b(buang|padam|hapus|kosongkan)\s+(nama|label)\b/i.test(raw)
  const update = {}
  const done = []
  const errs = []
  for (let seg of raw.split(NAME_SEG_SPLIT)) {
    seg = seg.trim()
    if (!seg) continue
    if (clear) {
      const t = seg.replace(/^.*?\b(?:nama|label)\s+/i, '')
      const m = t.match(new RegExp(`^(.+?)(?:\\s+(?:yang\\s+)?(?:ke-?\\s*)?(\\d+|${ORD_WORDS}))?\\s*$`, 'i'))
      const r = m ? resolveNamed(m[1], m[2]) : null
      if (!r || r.err) {
        if (st.selectedId && !m?.[2]) {
          update[st.selectedId] = { label: '' }
          done.push('barang dipilih')
        } else errs.push(r?.err || `Tidak faham "${seg}".`)
        continue
      }
      for (const it of r.list) (update[it.id] = { label: '' }), done.push(`${nameOf(it.type)}${it.label ? ` "${it.label}"` : ''}`)
      continue
    }
    const t = seg.replace(NAME_VERB, '')
    const hadVerb = t !== seg
    let m = t.match(new RegExp(`^(.+?)(?:\\s+(?:yang\\s+)?(?:ke-?\\s*)?(\\d+|${ORD_WORDS}))?\\s*${NAME_KEY}\\s+(.+)$`, 'iu'))
    if (!m && hadVerb) m = t.match(new RegExp(`^(.+?)\\s+(?:yang\\s+)?(?:ke-?\\s*)?(\\d+|${ORD_WORDS})\\s+(.+)$`, 'iu'))
    let r = m ? resolveNamed(m[1], m[2]) : null
    let name = m?.[3]
    if ((!r || r.err) && hadVerb && !m?.[2]) {
      // "namakan pentas Pentas Utama" (satu sahaja dalam pelan) atau "namakan Khemah VIP" (barang dipilih)
      const words = t.split(/\s+/)
      for (let k = Math.min(3, words.length - 1); k >= 1 && (!r || r.err); k--) {
        const rr = resolveNamed(words.slice(0, k).join(' '))
        if (!rr.err) (r = rr), (name = words.slice(k).join(' '))
      }
      if ((!r || r.err) && st.selectedId) {
        r = { list: st.plan.items.filter((i) => i.id === st.selectedId) }
        name = t
      }
    }
    if (!r || r.err || !name?.trim()) {
      errs.push(r?.err || `Tidak faham "${seg}". Cuba: "khemah 1 untuk bomba".`)
      continue
    }
    const label = prettyName(name)
    for (const it of r.list) (update[it.id] = { label }), done.push(`${nameOf(it.type)} → "${label}"`)
  }
  if (!done.length) return { ok: false, text: errs.join('\n') || 'Barang mana yang hendak dinamakan? Cuba: "khemah 1 untuk bomba, khemah 2 untuk askar".' }
  st.applyBatch({ update })
  if (!st.showLabels && !clear) st.toggleLabels()
  return {
    ok: true,
    text: (clear ? `✓ Nama dibuang: ${done.join(', ')}.` : `✓ Dinamakan:\n${done.map((d) => '• ' + d).join('\n')}`) + (errs.length ? '\n' + errs.join('\n') : '')
  }
}

/** "nomborkan semua khemah" → Khemah 1, Khemah 2, … (ikut susunan ia diletak). */
function doNumber(p) {
  const st = useStore.getState()
  const ent = p.ents[0]
  if (!ent) return { ok: false, text: 'Barang apa yang hendak dinomborkan? Cth. "nomborkan semua khemah".' }
  const list = st.plan.items.filter((i) => matchesItem(i, ent.type))
  if (!list.length) return { ok: false, text: `Tiada ${labelOf(ent.type)} dalam pelan.` }
  const t0 = concrete(ent.type)
  const base = ent.type.startsWith('*') ? labelOf(ent.type) : genericWord(t0) || shortName(t0).split(' ')[0]
  const word = base[0].toUpperCase() + base.slice(1)
  const update = {}
  list.forEach((it, i) => (update[it.id] = { label: `${word} ${i + 1}` }))
  st.applyBatch({ update })
  if (!st.showLabels) st.toggleLabels()
  return { ok: true, text: `✓ ${list.length} ${labelOf(ent.type)} dinomborkan: ${word} 1 hingga ${word} ${list.length}. Tukar nama dengan "${base.toLowerCase()} 1 untuk …".` }
}

// ---------------------------------------------------------------- besar / kecil

const SCALE_VERB = /\b(besarkan|kecilkan|perbesar|perbesarkan|perkecil|perkecilkan|gandakan|skala|saiz asal|ubah saiz|tukar saiz|kembalikan saiz|resize)\b/
const clampScale = (v) => +Math.min(10, Math.max(0.1, v)).toFixed(4)

/** "besarkan pentas 20%", "kecilkan khemah 2 separuh", "besarkan semua booth 1.5 kali", "jadikan pentas 10 x 5 m", "saiz asal pentas". */
async function doScale(p) {
  const st = useStore.getState()
  const { s, ents } = p
  const ent = ents[0]
  let targets
  if (ent) {
    // "khemah 2" (bukan "2%", "2 kali", "2 m") = khemah yang ke-2
    const nth = s.slice(ent.end).match(/^\s*(\d+)\b(?!\s*(?:%|peratus|kali|x\b|m\b|meter|kaki|ft))/)
    const list = st.plan.items.filter((i) => matchesItem(i, ent.type))
    targets = nth && !/\bsemua\b/.test(s) ? (list[+nth[1] - 1] ? [list[+nth[1] - 1]] : []) : pickItems(s, ent)
  } else targets = st.plan.items.filter((i) => i.id === st.selectedId)
  if (!targets.length) return { ok: false, text: 'Barang mana yang hendak diubah saiz? Cth. "besarkan pentas 20%", atau pilih barang dahulu.' }

  const update = {}
  let desc
  const dims = s.match(/(\d+(?:\.\d+)?) x (\d+(?:\.\d+)?)\s*(m|meter|kaki|ft)?\b/)
  if (/\b(saiz asal|kembalikan saiz|asal)\b/.test(s) && !/\d/.test(s.replace(/ke#\d+/g, ''))) {
    for (const t of targets) update[t.id] = { sx: 1, sy: 1, sz: 1 }
    desc = 'dikembalikan ke saiz asal'
  } else if (dims) {
    const f = /kaki|ft/.test(dims[3] || '') ? FT : 1
    const w = +dims[1] * f
    const d = +dims[2] * f
    for (const t of targets) {
      const size = await sizeOf(t.type)
      update[t.id] = { sx: clampScale(w / size.w), sz: clampScale(d / size.d) }
    }
    desc = `dijadikan ${+w.toFixed(2)} × ${+d.toFixed(2)} m`
  } else {
    const grow = /\b(besarkan|perbesar|perbesarkan|gandakan|besar)\b/.test(s)
    const shrink = /\b(kecilkan|perkecil|perkecilkan|kecil)\b/.test(s)
    const pct = s.match(/(\d+(?:\.\d+)?)\s*(?:%|peratus|percent)/)
    const times = s.match(/(\d+(?:\.\d+)?)\s*(?:kali|x)\b(?!\s*\d)/)
    const absolute = pct && /\b(jadi|jadikan|kepada|ke|pada|saiz|skala)\s+\d/.test(s)
    let k = null
    let abs = null
    if (absolute) abs = +pct[1] / 100
    else if (pct) k = shrink ? 1 - +pct[1] / 100 : 1 + +pct[1] / 100
    else if (times) k = shrink ? 1 / +times[1] : +times[1]
    else if (/\b(separuh|setengah|half)\b/.test(s)) k = 0.5
    else if (/\bgandakan\b/.test(s)) k = 2
    else k = shrink && !grow ? 0.8 : 1.25
    if (k !== null && k <= 0) return { ok: false, text: 'Tidak boleh mengecilkan sebanyak itu.' }
    for (const t of targets) update[t.id] = abs !== null ? { sx: clampScale(abs), sy: clampScale(abs), sz: clampScale(abs) } : { sx: clampScale(t.sx * k), sy: clampScale(t.sy * k), sz: clampScale(t.sz * k) }
    const first = update[targets[0].id]
    desc = abs !== null ? `dijadikan ${Math.round(abs * 100)}% saiz asal` : `${k >= 1 ? 'dibesarkan' : 'dikecilkan'} ${Math.round(Math.abs(k - 1) * 100)}%${targets.length === 1 && Math.abs(first.sx - first.sz) < 1e-3 ? ` (kini ${Math.round(first.sx * 100)}% saiz asal)` : ''}`
  }
  st.applyBatch({ update })
  return { ok: true, text: `✓ ${targets.length > 1 ? targets.length + ' ' + nameOf(targets[0].type) : itemName(targets[0])} ${desc}.` }
}

// ---------------------------------------------------------------- pilih / kumpulan

/** "pilih semua booth", "kumpulkan semua booth", "kumpulkan khemah bomba dan lori bomba", "leraikan kumpulan". */
function doGroup(p) {
  const st = useStore.getState()
  const { s, ents } = p
  if (/\b(leraikan|lerai|pecahkan|nyahkumpul|ungroup|buang kumpulan)\b/.test(s)) {
    if (st.selectedIds.length < 2 && ents.length) st.selectMany(ents.flatMap((e) => st.plan.items.filter((i) => matchesItem(i, e.type)).map((i) => i.id)))
    const n = useStore.getState().selectedIds.length
    if (!n) return { ok: false, text: 'Pilih kumpulan dahulu, atau sebut barangnya: "leraikan kumpulan booth".' }
    useStore.getState().ungroupSelection()
    return { ok: true, text: `✓ Kumpulan dileraikan (${n} barang kini berasingan).` }
  }
  let ids = []
  for (const e of ents) {
    const list = st.plan.items.filter((i) => matchesItem(i, e.type))
    const ref = refFor(s, e)
    ids.push(...(ref.nth ? (list[ref.nth - 1] ? [list[ref.nth - 1].id] : []) : list.map((i) => i.id)))
  }
  if (!ents.length) ids = st.selectedIds
  if (!ids.length) return { ok: false, text: 'Barang apa? Cth. "kumpulkan semua booth" atau "pilih semua kerusi".' }
  st.selectMany(ids)
  const n = useStore.getState().selectedIds.length
  if (/\b(kumpul|kumpulkan|satukan|grupkan|group)\b/.test(s)) {
    if (n < 2) return { ok: false, text: 'Perlu sekurang-kurangnya 2 barang untuk dikumpulkan.' }
    useStore.getState().groupSelection()
    return { ok: true, text: `🔗 ${n} barang dikumpulkan. Seret mana-mana satu untuk alih semuanya, atau guna bucu kotak untuk besar/kecil.` }
  }
  return { ok: true, text: `☑ ${n} barang dipilih. Seret untuk alih bersama, atau tekan "🔗 Kumpul" untuk jadikan kumpulan.` }
}

function doSeats(p) {
  const st = useStore.getState()
  const k = p.seats < 2 ? 0 : Math.min(12, p.seats)
  const isSet = (i) => setMejaSeats(i.type) > 0 || i.type === 'meja-bulat'
  const sel = st.plan.items.find((i) => i.id === st.selectedId && isSet(i))
  const ref = p.ents.find((e) => e.type === 'set-meja-bulat')
  const r = ref ? refFor(p.s, ref) : {}
  let targets = sel && !r.all ? [sel] : st.plan.items.filter((i) => (p.setWord ? setMejaSeats(i.type) > 0 : isSet(i)))
  if (!sel && r.nth) targets = targets[r.nth - 1] ? [targets[r.nth - 1]] : []
  if (!targets.length) return { ok: false, text: `Tiada ${p.setWord ? 'set ' : ''}meja bulat dalam pelan. Cuba "letak 5 set meja bulat dengan ${k} kerusi".` }
  const update = {}
  for (const t of targets) update[t.id] = { type: k ? setMejaType(k) : 'meja-bulat' }
  st.applyBatch({ update })
  if (!k) return { ok: true, text: `✓ Kerusi dibuang daripada ${targets.length} meja bulat (meja sahaja).` }
  return { ok: true, text: `✓ ${targets.length} meja bulat kini dikelilingi ${k} kerusi setiap satu (${targets.length * k} kerusi).${p.seats > 12 ? ' (Maksimum 12 kerusi.)' : ''}` }
}

/** Jalankan satu arahan. Mengembalikan { ok, text }. */
export async function runCommand(raw) {
  const text = (raw || '').trim()
  if (!text) return { ok: false, text: '' }
  const st = useStore.getState()
  const p = parse(text)
  const { s, ents, has } = p

  // saiz tapak
  const dims = s.match(/(\d+(?:\.\d+)?) x (\d+(?:\.\d+)?)\s*(m|meter|kaki|ft)?\b/)
  if (dims && (has(/\btapak\b|\bvenue\b|\bkawasan\b|\bsaiz\b/) && !ents.length)) {
    const f = /kaki|ft/.test(dims[3] || '') ? FT : 1
    const w = +dims[1] * f
    const d = +dims[2] * f
    if (w < 5 || d < 5 || w > 500 || d > 500) return { ok: false, text: 'Saiz tapak mesti antara 5 dan 500 meter.' }
    st.setVenue({ width: +w.toFixed(2), depth: +d.toFixed(2) })
    st.resetCamera()
    return { ok: true, text: `✓ Saiz tapak ditetapkan ${+w.toFixed(1)} × ${+d.toFixed(1)} m.` }
  }
  if (has(/\b(babak|scene)\b/) && !has(/\b(rakam|video)\b/) && !ents.length) {
    if (has(/\b(padam|buang|kosongkan|hapus)\b/)) {
      st.setShots([])
      return { ok: true, text: '✓ Semua babak video dipadam.' }
    }
    const n = addShotFromView()
    return n ? { ok: true, text: `🎬 Babak ${n} disimpan daripada sudut kamera sekarang.` } : { ok: false, text: 'Tukar ke paparan 3D dahulu untuk menambah babak.' }
  }
  if (has(/\b(video|rakam|rakaman)\b/) && !ents.length) {
    st.openDialog('video')
    return { ok: true, text: '🎥 Pilih gaya kamera & tempoh, kemudian tekan “Mula rakam”.' }
  }
  if (has(/\b(peta|google map|google maps|satelit|map)\b/) && !ents.length) {
    if (has(/\b(buang|padam|hapus|tutup)\b/)) {
      if (!st.plan.underlay) return { ok: false, text: 'Tiada peta tapak dalam pelan.' }
      st.setUnderlay(null)
      return { ok: true, text: '✓ Peta tapak dibuang.' }
    }
    if (st.plan.underlay && has(/\b(sembunyi|hide)\b/)) {
      st.setUnderlay({ visible: false })
      return { ok: true, text: '✓ Peta tapak disembunyikan.' }
    }
    if (st.plan.underlay && has(/\b(tunjuk|papar|show)\b/)) {
      st.setUnderlay({ visible: true })
      return { ok: true, text: '✓ Peta tapak ditunjukkan.' }
    }
    st.openDialog('map')
    return { ok: true, text: 'Dialog "Guna Tapak Sebenar" dibuka — muat naik screenshot Google Maps dan tanda dua titik untuk skala.' }
  }
  if (has(/\b(buat asal|undo|batalkan|undur)\b/)) {
    if (!st.past.length) return { ok: false, text: 'Tiada apa untuk dibuat asal.' }
    st.undo()
    return { ok: true, text: '✓ Dibuat asal.' }
  }
  if (has(/\b(buat semula|redo|ulang semula)\b/)) {
    st.redo()
    return { ok: true, text: '✓ Dibuat semula.' }
  }
  if (has(/\b(tolong|bantuan|help|contoh arahan|apa boleh|macam mana|cara)\b/) && !ents.length) return help()
  if (has(/\b(2d|pelan atas|pandangan atas)\b/) && !ents.length) {
    st.setView('2d')
    return { ok: true, text: '✓ Paparan pelan 2D.' }
  }
  if (has(/\b3d\b/) && !ents.length) {
    st.setView('3d')
    return { ok: true, text: '✓ Paparan 3D.' }
  }
  if (has(/\bbumbung\b/)) {
    const show = has(/\b(tunjuk|papar|buka|show)\b/)
    if (show !== st.showRoofs) st.toggleRoofs()
    return { ok: true, text: show ? '✓ Bumbung khemah ditunjukkan.' : '✓ Bumbung khemah disembunyikan.' }
  }
  if (has(/\b(kumpulkan|kumpul|satukan|grupkan|group|leraikan|lerai|nyahkumpul|ungroup)\b/) || (has(/\bpilih\b/) && ents.length && !has(/\b(letak|tambah|susun)\b/))) return doGroup(p)
  if (has(/\b(nomborkan|nombor|number|bernombor)\b/) && !has(/\b(letak|tambah|susun|masukkan|pasang)\b/) && ents.length) return doNumber(p)
  if (NAME_VERB.test(text) || /\b(buang|padam|hapus|kosongkan)\s+(semua\s+)?(nama|label)\b/i.test(text)) return doName(text)
  if (
    new RegExp(`\\s(?:ke-?\\s*)?(?:\\d+|${ORD_WORDS})\\s+(?:untuk|sebagai)\\s+(?!\\d+\\s*(?:orang|tetamu|pax|org))\\S`, 'i').test(text) &&
    !has(/\b(letak|tambah|susun|masukkan|pasang|alih|pindah|putar|warna|tukar)\b/)
  )
    return doName(text)
  if (has(/\b(berapa|kira|jumlah|senarai|ada apa)\b/)) return { ok: true, text: countSummary(ents[0]?.type) }
  if (has(/\b(scallop|langsir|lapis|lapisan|layer)\b/) || (has(/\b(balut|tutup|kain|bungkus)\b/) && has(/\b(kaki|tiang)\b/))) return doScallop(p)
  if ((has(SCALE_VERB) || (has(/\b(saiz|jadikan|ubah|tukar)\b/) && has(/\d x \d|\d+\s*(?:%|peratus)/) && ents.length)) && !has(/\b(letak|tambah|susun|masukkan|pasang)\b/)) return doScale(p)
  if (has(/\b(padam|buang|hapus|delete|remove|keluarkan|kosongkan)\b/)) return doRemove(p)
  if (has(/\b(putar|pusing|rotate|pusingkan|putarkan)\b/)) return doRotate(p)
  if (has(/\b(warna|cat|colour|color)\b/) && !has(/\b(letak|tambah|masukkan|susun|pasang)\b/)) return doColor(p)
  if (has(/\b(alih|pindah|pindahkan|alihkan|gerak|gerakkan|move)\b/)) return doMove(p)
  if (p.seats != null && has(/\b(tukar|jadikan|jadi|ubah|tukarkan|tetapkan|kepada|kurangkan|tambah kerusi)\b/) && !has(/\b(letak|masukkan|susun|pasang)\b/)) return doSeats(p)
  if (has(/\b\d+ bays?\b/) && has(/\b(tukar|jadikan|jadi|ubah|tukarkan|set|tetapkan|kepada)\b/)) return doBays(p)
  if (ents.length) return doAdd(p)
  return {
    ok: false,
    text: 'Maaf, saya tidak faham arahan itu. Taip "bantuan" untuk contoh arahan.'
  }
}

export const EXAMPLES = [
  'letak 10 kerusi bawah khemah arabic',
  'letak 4 set meja bulat dalam khemah politent',
  'susun 60 kerusi depan pentas dalam 4 baris',
  'letak pentas di belakang',
  'letak 3 khemah piramid bersambung',
  'letak 2 speaker sebelah pentas',
  'padam semua kerusi',
  'bantuan'
]

export { BUILTINS }
