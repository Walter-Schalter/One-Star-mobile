// PBR-Materialien aus Code: je Farbe, Normalen und Rauheit als kachelbare DataTexture, einmal erzeugt.
import * as THREE from 'three'

export type MaterialKind = 'stein' | 'pflaster' | 'holz' | 'bronze' | 'ziegel' | 'moos' | 'marmor'

interface Texel { r: number; g: number; b: number; h: number; rough: number }
export interface TextureSet { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture }

// ---------- Kachelbares Rauschen ----------
const N = 256
function rand(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** fertiges fbm-Feld (N x N), periodisch */
function noiseField(period: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(N * N), r = rand(seed)
  let amp = 1, total = 0
  for (let o = 0; o < octaves; o++) {
    const p = period << o
    const lat = new Float32Array(p * p)
    for (let i = 0; i < lat.length; i++) lat[i] = r()
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * p, y0 = fy | 0, y1 = (y0 + 1) % p
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty)
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * p, x0 = fx | 0, x1 = (x0 + 1) % p
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx)
        const a = lat[y0 * p + x0] + (lat[y0 * p + x1] - lat[y0 * p + x0]) * tx
        const b = lat[y1 * p + x0] + (lat[y1 * p + x1] - lat[y1 * p + x0]) * tx
        out[y * N + x] += (a + (b - a) * ty) * amp
      }
    }
    total += amp; amp *= 0.55
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
let fields: { big: Float32Array; mid: Float32Array; fine: Float32Array; warp: Float32Array } | null = null
function noise() {
  return (fields ??= { big: noiseField(4, 4, 11), mid: noiseField(12, 4, 23), fine: noiseField(48, 2, 37), warp: noiseField(8, 3, 51) })
}
/** Wert bei uv (beliebig, wird gekachelt) */
function s(f: Float32Array, u: number, v: number): number {
  return f[(((v * N) | 0) & (N - 1)) * N + (((u * N) | 0) & (N - 1))]
}

const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function tint(o: Texel, r: number, g: number, b: number, t: number): void { o.r = mix(o.r, r, t); o.g = mix(o.g, g, t); o.b = mix(o.b, b, t) }

// ---------- Erzeugen ----------
function texture(data: Uint8Array<ArrayBuffer>, size: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function build(size: number, strength: number, fn: (u: number, v: number, o: Texel) => void): TextureSet {
  const n = size * size
  const col = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), rou = new Uint8Array(n * 4), height = new Float32Array(n)
  const o: Texel = { r: 0, g: 0, b: 0, h: 0, rough: 1 }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x
    fn(x / size, y / size, o)
    col[i * 4] = clamp(o.r) * 255; col[i * 4 + 1] = clamp(o.g) * 255; col[i * 4 + 2] = clamp(o.b) * 255; col[i * 4 + 3] = 255
    const q = clamp(o.rough) * 255
    rou[i * 4] = q; rou[i * 4 + 1] = q; rou[i * 4 + 2] = q; rou[i * 4 + 3] = 255
    height[i] = o.h
  }
  const k = strength * (size / 512)
  for (let y = 0; y < size; y++) {
    const up = ((y + 1) % size) * size, dn = ((y - 1 + size) % size) * size, row = y * size
    for (let x = 0; x < size; x++) {
      const nx = (height[row + ((x - 1 + size) % size)] - height[row + ((x + 1) % size)]) * k
      const ny = (height[dn + x] - height[up + x]) * k
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1)
      const i = (row + x) * 4
      nor[i] = nx * l + 127.5; nor[i + 1] = ny * l + 127.5; nor[i + 2] = l + 127.5; nor[i + 3] = 255
    }
  }
  return { map: texture(col, size, true), normalMap: texture(nor, size, false), roughnessMap: texture(rou, size, false) }
}

/** Steinoberfläche für einzelne Quader (hell, Farbton kommt aus den Vertexfarben). */
function stone(): TextureSet {
  const f = noise()
  return build(256, 3.5, (u, v, o) => {
    const big = s(f.big, u, v), mid = s(f.mid, u, v), fine = s(f.fine, u, v)
    const g = 0.82 + (big - 0.5) * 0.4 + (mid - 0.5) * 0.2 + (fine - 0.5) * 0.14
    o.r = g; o.g = g * 0.985; o.b = g * 0.965
    const pit = smooth(0.66, 0.78, s(f.fine, u * 0.5 + 0.3, v * 0.5))
    tint(o, 0.42, 0.38, 0.36, pit * 0.6)
    // Flechten
    const lichen = smooth(0.6, 0.72, s(f.mid, u + 0.37, v + 0.61)) * smooth(0.5, 0.65, big)
    tint(o, 0.62, 0.68, 0.45, lichen * 0.7)
    const crack = 1 - smooth(0, 0.012, Math.abs(s(f.warp, u, v + (mid - 0.5) * 0.1) - 0.5))
    const cm = crack * smooth(0.55, 0.65, s(f.big, u + 0.5, v))
    tint(o, 0.3, 0.27, 0.27, cm * 0.8)
    o.h = mid * 1.6 + fine * 0.6 - pit * 0.6 - cm * 0.8
    o.rough = 0.88 - (mid - 0.5) * 0.3
  })
}

/** Große verlegte Platten mit Fugen und Moos. Eine Kachel = 8 m. */
function paving(): TextureSet {
  const f = noise(), r = rand(7)
  // Reihen unterschiedlicher Höhe, darin Platten unterschiedlicher Breite (in Kachelanteilen)
  const rows: { y0: number; y1: number; off: number; cuts: number[]; tone: number[]; warm: number[]; tilt: number[] }[] = []
  const hs = [1.45, 1.15, 1.7, 1.1, 1.4, 1.2]
  let y = 0
  for (const h of hs) {
    const cuts = [0]
    while (cuts[cuts.length - 1] < 1) cuts.push(cuts[cuts.length - 1] + 0.17 + r() * 0.15)
    cuts[cuts.length - 1] = 1
    if (1 - cuts[cuts.length - 2] < 0.1) cuts.splice(cuts.length - 2, 1)
    const nums = () => cuts.map(() => r() - 0.5)
    rows.push({ y0: y, y1: (y += h / 8), off: r(), cuts, tone: nums(), warm: nums(), tilt: nums() })
  }
  return build(768, 4, (u, v, o) => {
    const wu = (s(f.warp, u * 2, v * 2) - 0.5) * 0.012, wv = (s(f.warp, u * 2 + 0.3, v * 2 + 0.7) - 0.5) * 0.012
    const pv = ((v + wv) % 1 + 1) % 1
    let ri = 0
    while (ri < rows.length - 1 && pv >= rows[ri].y1) ri++
    const row = rows[ri]
    const pu = ((u + wu + row.off) % 1 + 1) % 1
    let ci = 0
    while (ci < row.cuts.length - 2 && pu >= row.cuts[ci + 1]) ci++
    const x0 = row.cuts[ci], x1 = row.cuts[ci + 1]
    const ex = Math.min(pu - x0, x1 - pu), ey = Math.min(pv - row.y0, row.y1 - pv)
    const chip = (s(f.mid, u * 2, v * 2) - 0.5) * 0.006
    const edge = Math.min(ex, ey) + chip // Abstand zur Fuge in Kacheln (1 = 8 m)
    const big = s(f.big, u, v), mid = s(f.mid, u, v), fine = s(f.fine, u, v), grain = s(f.fine, u * 3, v * 3)
    const tone = row.tone[ci], warm = row.warm[ci]
    const g = 0.62 + tone * 0.1 + (s(f.mid, u * 2 + tone, v * 2) - 0.5) * 0.2 + (fine - 0.5) * 0.1 + (grain - 0.5) * 0.09
    o.r = g * (1.02 + warm * 0.1); o.g = g * 0.95; o.b = g * (0.9 - warm * 0.1)
    // abgetretene helle Kante, dann dunkle Fuge
    tint(o, 0.78, 0.73, 0.64, (1 - smooth(0.004, 0.01, edge)) * 0.25)
    const joint = 1 - smooth(0.0022, 0.005, edge)
    tint(o, 0.36, 0.3, 0.27, joint)
    const moss = smooth(0.5, 0.64, big + (mid - 0.5) * 0.4) * (1 - smooth(0.004, 0.02 + (fine - 0.5) * 0.03, edge))
    tint(o, 0.31 + grain * 0.2, 0.39 + grain * 0.18, 0.19, moss * 0.9)
    const stain = smooth(0.55, 0.75, s(f.big, u + 0.41, v + 0.13))
    tint(o, 0.4, 0.33, 0.31, stain * 0.22)
    const crack = (1 - smooth(0, 0.01, Math.abs(s(f.warp, u + 0.2, v + (mid - 0.5) * 0.08) - 0.5))) * smooth(0.56, 0.66, s(f.big, u + 0.7, v + 0.5))
    tint(o, 0.3, 0.25, 0.24, crack * 0.75)
    const bevel = smooth(0.002, 0.012, edge)
    o.h = bevel * 3.2 + (mid - 0.5) * 1.2 + (grain - 0.5) * 0.35 + ((pu - x0) / (x1 - x0) - 0.5) * row.tilt[ci] * 1.2 + moss * fine * 1.6 - crack * 1.2
    o.rough = mix(0.78 + (mid - 0.5) * 0.35 - stain * 0.15, 0.98, Math.max(joint, moss))
  })
}

function wood(): TextureSet {
  const f = noise()
  return build(256, 3, (u, v, o) => {
    const w = s(f.warp, u * 0.5, v * 2)
    const ring = Math.abs(((v * 9 + w * 5) % 1) - 0.5) * 2
    const streak = s(f.mid, u * 0.25, v * 5), fine = s(f.fine, u * 0.5, v * 4)
    const g = 0.72 + ring * 0.16 + (streak - 0.5) * 0.4 + (fine - 0.5) * 0.2
    o.r = g; o.g = g * 0.93; o.b = g * 0.88
    const split = smooth(0.7, 0.78, s(f.mid, u * 0.2 + 0.5, v * 8))
    tint(o, 0.25, 0.18, 0.16, split * 0.8)
    o.h = ring * 0.6 + fine * 0.5 - split
    o.rough = 0.62 + (1 - ring) * 0.2
  })
}

function bronze(): TextureSet {
  const f = noise()
  return build(256, 2, (u, v, o) => {
    const big = s(f.big, u * 2, v * 2), mid = s(f.mid, u * 2, v * 2), fine = s(f.fine, u, v)
    const g = 0.82 + (mid - 0.5) * 0.3 + (fine - 0.5) * 0.14
    o.r = g; o.g = g * 0.86; o.b = g * 0.6
    const patina = smooth(0.5, 0.66, big + (mid - 0.5) * 0.6)
    tint(o, 0.36, 0.6, 0.52, patina * 0.85)
    o.h = patina * 0.8 + fine * 0.3
    o.rough = mix(0.32 + fine * 0.15, 0.8, patina)
  })
}

/** Dachziegel: u entlang des Firsts, v die Schräge hinab. Eine Kachel = 1 m. */
function roof(): TextureSet {
  const f = noise()
  return build(256, 6, (u, v, o) => {
    const row = Math.floor(v * 4), fy = v * 4 - row
    const x = u * 4 + (row & 1) * 0.5, col = Math.floor(x) % 4, fx = x - Math.floor(x)
    const round = Math.sin(fx * Math.PI)
    const lip = smooth(0.8, 1, fy + (1 - round) * 0.12)
    const id = ((col * 7 + row * 13) % 9) / 9 - 0.5
    const mid = s(f.mid, u, v), fine = s(f.fine, u, v)
    const g = 0.74 + id * 0.3 + (mid - 0.5) * 0.3 + (fine - 0.5) * 0.14 + round * 0.14 - smooth(0, 0.3, 0.3 - fy) * 0.35
    o.r = g * 0.97; o.g = g; o.b = g * 1.04
    const moss = smooth(0.58, 0.7, s(f.big, u, v)) * smooth(0.4, 0.7, mid)
    tint(o, 0.55, 0.66, 0.34, moss * 0.75)
    tint(o, 0.3, 0.3, 0.34, (1 - smooth(0.02, 0.1, Math.min(fx, 1 - fx))) * 0.7)
    o.h = round * 2 + fy * 1.4 - lip * 1.8 + fine * 0.3
    o.rough = 0.52 + moss * 0.4 + (mid - 0.5) * 0.3
  })
}

function moss(): TextureSet {
  const f = noise()
  return build(256, 4, (u, v, o) => {
    const big = s(f.big, u, v), mid = s(f.mid, u * 2, v * 2), fine = s(f.fine, u, v)
    const green = smooth(0.42, 0.6, big + (mid - 0.5) * 0.5)
    const g = 0.75 + (fine - 0.5) * 0.7 + (mid - 0.5) * 0.3
    o.r = 0.42 * g; o.g = 0.32 * g; o.b = 0.25 * g
    tint(o, 0.36 * g, 0.5 * g, 0.2 * g, green)
    o.h = fine * 1.4 + mid + green * 0.8
    o.rough = 0.97
  })
}

/** Polierte Steinplatten (Sternwarte): 4 x 4 Platten je Kachel, feine Adern und Fugen. */
function marble(): TextureSet {
  const f = noise()
  return build(512, 2.5, (u, v, o) => {
    const x = u * 4, y = v * 4, cx = x | 0, cy = y | 0, fx = x - cx, fy = y - cy
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy)
    const big = s(f.big, u, v), mid = s(f.mid, u * 2, v * 2), fine = s(f.fine, u * 2, v * 2)
    const tone = (((cx * 5 + cy * 11) % 7) / 7 - 0.5) * 0.14 + ((cx + cy) & 1) * 0.05
    const g = 0.66 + tone + (big - 0.5) * 0.22 + (mid - 0.5) * 0.1 + (fine - 0.5) * 0.07
    o.r = g * 0.98; o.g = g * 0.98; o.b = g * 1.03
    const vein = (1 - smooth(0.004, 0.03, Math.abs(s(f.warp, u + (mid - 0.5) * 0.18 + cx * 0.21, v + cy * 0.37) - 0.5))) * smooth(0.45, 0.62, s(f.big, u + 0.3, v + 0.8))
    tint(o, 0.92, 0.9, 1, vein * 0.55)
    const joint = 1 - smooth(0.006, 0.014, edge)
    tint(o, 0.36, 0.33, 0.46, joint * 0.65)
    o.h = smooth(0.004, 0.03, edge) * 1.3 + (mid - 0.5) * 0.25
    o.rough = mix(0.55 + (mid - 0.5) * 0.3 + (fine - 0.5) * 0.15, 0.95, joint)
  })
}

const GENERATORS: Record<MaterialKind, () => TextureSet> = { stein: stone, pflaster: paving, holz: wood, bronze, ziegel: roof, moos: moss, marmor: marble }
/** Meter je Kachel */
export const TILE_METERS: Record<MaterialKind, number> = { stein: 2.2, pflaster: 8, holz: 1.6, bronze: 1.2, ziegel: 1, moos: 2, marmor: 8 }
const cache = new Map<MaterialKind, TextureSet>()

export function textureSet(kind: MaterialKind): TextureSet {
  let t = cache.get(kind)
  if (!t) cache.set(kind, (t = GENERATORS[kind]()))
  return t
}

/** Neues Material mit den (geteilten) Texturen der Art. Farbton über color/vertexColors. */
export function createMaterial(kind: MaterialKind, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const t = textureSet(kind)
  return new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap,
    roughness: 1, metalness: kind === 'bronze' ? 0.55 : 0, vertexColors: true, ...params,
  })
}

let wear: THREE.DataTexture | null = null
/** Gebrauchsspuren für den Shader: r = Risse, g = Flecken, b = Moos-Maske, a = Körnung. */
export function wearTexture(): THREE.DataTexture {
  if (wear) return wear
  const f = noise(), n = 512, d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4
    const mid = s(f.mid, u * 2, v * 2), fine = s(f.fine, u * 2, v * 2)
    const line = Math.abs(s(f.warp, u + (mid - 0.5) * 0.22, v + (s(f.mid, u * 2 + 0.4, v * 2) - 0.5) * 0.22) - 0.5)
    const crack = (1 - smooth(0.002, 0.011, line)) * smooth(0.5, 0.62, s(f.big, u * 2 + 0.3, v * 2))
    d[i] = crack * 255
    d[i + 1] = smooth(0.55, 0.78, s(f.big, u * 2, v * 2 + 0.6) + (mid - 0.5) * 0.35) * 255
    d[i + 2] = clamp(s(f.big, u * 3, v * 3) * 0.6 + mid * 0.4 + (fine - 0.5) * 0.35) * 255
    d[i + 3] = fine * 255
  }
  return (wear = texture(d, n, false))
}
