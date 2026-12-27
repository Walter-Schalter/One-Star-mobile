// Bausatz für gestaltete Toon-Körper: Drehkörper, verjüngte Schläuche, Extrusionen.
// Jedes Teil bekommt Vertexfarbe, Leuchtanteil (aGlow) und Knochen-Id (aBone).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]

export interface PartOpts {
  c: number
  /** zweite Farbe: Verlauf von c (unten/Anfang) zu c2 (oben/Ende) */
  c2?: number
  /** Verlauf entlang dieser Achse (Standard y). 'v' = Längsverlauf eines Schlauchs */
  axis?: 'x' | 'y' | 'z' | 'v'
  flip?: boolean
  /** > 1 hält die erste Farbe länger (Verlauf nur an den Spitzen) */
  pow?: number
  glow?: number
  /** Leuchten nimmt mit dem Verlauf zu */
  glow2?: number
  bone?: number
  p?: V3; r?: V3; s?: V3 | number
  /** false: kein Umriss (kleine Gesichtsdetails) */
  line?: boolean
  /** facettiert (Stein) */
  flat?: boolean
}

let detail = 1
/** Unterteilungsgrad für folgende Formen (< 1 spart Dreiecke bei Horden). */
export function setDetail(d: number) { detail = d }
const div = (n: number, min: number) => Math.max(min, Math.round(n * detail))

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const _c = new THREE.Color(), _c2 = new THREE.Color()

/** Macht aus einer Grundform ein fertiges Teil. */
export function part(src: THREE.BufferGeometry, o: PartOpts): THREE.BufferGeometry {
  let g = src.index ? src.toNonIndexed() : src.clone()
  if (!g.attributes.normal) g.computeVertexNormals()
  const n = g.attributes.position.count
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute | undefined
  const col = new Float32Array(n * 3), glow = new Float32Array(n), bone = new Float32Array(n).fill(o.bone ?? 0)
  const axis = o.axis ?? 'y'
  const get = (i: number) => axis === 'x' ? pos.getX(i) : axis === 'z' ? pos.getZ(i) : axis === 'v' ? (uv ? uv.getY(i) : 0) : pos.getY(i)
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < n; i++) { const v = get(i); lo = Math.min(lo, v); hi = Math.max(hi, v) }
  _c.setHex(o.c); _c2.setHex(o.c2 ?? o.c)
  const g0 = o.glow ?? 0, g1 = o.glow2 ?? g0
  for (let i = 0; i < n; i++) {
    let t = hi > lo ? (get(i) - lo) / (hi - lo) : 0
    if (o.flip) t = 1 - t
    if (o.pow) t = Math.pow(t, o.pow)
    col[i * 3] = _c.r + (_c2.r - _c.r) * t
    col[i * 3 + 1] = _c.g + (_c2.g - _c.g) * t
    col[i * 3 + 2] = _c.b + (_c2.b - _c.b) * t
    glow[i] = g0 + (g1 - g0) * t * t
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', g.attributes.position.clone())
  out.setAttribute('normal', g.attributes.normal.clone())
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1))
  out.setAttribute('aBone', new THREE.BufferAttribute(bone, 1))
  out.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(n).fill(o.line === false ? 0 : 1), 1))
  g.dispose(); src.dispose()
  const s = o.s ?? 1
  if (typeof s === 'number') _s.setScalar(s); else _s.set(...s)
  _e.set(...(o.r ?? [0, 0, 0])); _q.setFromEuler(_e); _p.set(...(o.p ?? [0, 0, 0]))
  _m.compose(_p, _q, _s)
  out.applyMatrix4(_m)
  // Gespiegelte Teile: Dreiecksrichtung umdrehen
  if (_m.determinant() < 0) for (const a of Object.values(out.attributes) as THREE.BufferAttribute[]) {
    const arr = a.array, k = a.itemSize
    for (let i = 0; i < a.count; i += 3) for (let j = 0; j < k; j++) {
      const x = arr[(i + 1) * k + j]; arr[(i + 1) * k + j] = arr[(i + 2) * k + j]; arr[(i + 2) * k + j] = x
    }
  }
  if (o.flat) out.computeVertexNormals()
  return out
}

/** Fügt Teile zusammen und berechnet geglättete Normalen (aSmooth) für den Umriss. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute
  const n = pos.count, keys = new Array<string>(n), sum = new Map<string, V3>()
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`
    keys[i] = k
    const a = sum.get(k)
    if (a) { a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i) }
    else sum.set(k, [nor.getX(i), nor.getY(i), nor.getZ(i)])
  }
  const sm = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const a = sum.get(keys[i])!, l = Math.hypot(a[0], a[1], a[2])
    if (l < 1e-4) { sm[i * 3] = nor.getX(i); sm[i * 3 + 1] = nor.getY(i); sm[i * 3 + 2] = nor.getZ(i) }
    else { sm[i * 3] = a[0] / l; sm[i * 3 + 1] = a[1] / l; sm[i * 3 + 2] = a[2] / l }
  }
  const line = g.attributes.aLine
  for (let i = 0; i < n * 3; i++) sm[i] *= line.getX((i / 3) | 0)
  g.deleteAttribute('aLine')
  g.setAttribute('aSmooth', new THREE.BufferAttribute(sm, 3))
  g.computeBoundingSphere()
  return g
}

/** Drehkörper um y aus [Radius, Höhe]-Profil (von unten nach oben). */
export function lathe(profile: [number, number][], seg = 14): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), div(seg, 4))
}

/** Eiförmiger Körper mit Halbachsen. */
export function ball(rx: number, ry = rx, rz = rx, seg = 14, rows = 10): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, div(seg, 6), div(rows, 4))
  g.scale(rx, ry, rz)
  g.computeVertexNormals()
  return g
}

/**
 * Schlauch entlang einer weichen Kurve mit eigenem Radius je Stützpunkt (Gliedmaßen, Hörner, Haare).
 * flat < 1 drückt den Querschnitt flach. uv.y läuft von 0 (Anfang) bis 1 (Ende).
 */
export function tube(points: V3[], radii: number[], seg = 8, flat = 1, steps = (points.length - 1) * 4): THREE.BufferGeometry {
  seg = div(seg, 4); steps = div(steps, 2)
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.5)
  const frames = curve.computeFrenetFrames(steps, false)
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const c = new THREE.Vector3()
  const rad = (t: number) => {
    const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f))
    return radii[i] + (radii[i + 1] - radii[i]) * (f - i)
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    curve.getPoint(t, c)
    const r = rad(t), N = frames.normals[i], B = frames.binormals[i]
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, cs = Math.cos(a) * r, sn = Math.sin(a) * r * flat
      pos.push(c.x + N.x * cs + B.x * sn, c.y + N.y * cs + B.y * sn, c.z + N.z * cs + B.z * sn)
      uv.push(j / seg, t)
    }
  }
  const row = seg + 1
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) {
    const a = i * row + j, b = a + row
    idx.push(a, a + 1, b, a + 1, b + 1, b)
  }
  // Enden schließen
  for (const [ring, t, out] of [[0, 0, false], [steps, 1, true]] as [number, number, boolean][]) {
    if (rad(t) < 0.004) continue
    curve.getPoint(t, c)
    const ci = pos.length / 3
    pos.push(c.x, c.y, c.z); uv.push(0, t)
    for (let j = 0; j < seg; j++) {
      const a = ring * row + j
      if (out) idx.push(ci, a, a + 1); else idx.push(ci, a + 1, a)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Abgeschrägte, extrudierte Fläche in der xy-Ebene, Dicke entlang z (zentriert). */
export function slab(pts: [number, number][], depth: number, bevel = 0.02): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6,
  })
  g.translate(0, 0, -depth / 2)
  return g
}

/** Ring (Gürtel, Reifen, Bänder). Liegt flach in der xz-Ebene. */
export function hoop(r: number, thick: number, seg = 18, arc = Math.PI * 2): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, thick, div(6, 4), div(seg, 8), arc)
  g.rotateX(Math.PI / 2)
  return g
}

/** Zackiger Kristall/Dorn: spitzer Kegel mit leicht bauchiger Mitte. */
export function spike(r: number, h: number, seg = 6): THREE.BufferGeometry {
  return lathe([[0, 0], [r, h * 0.08], [r * 0.7, h * 0.45], [0, h]], seg)
}

/** Verbeult Stein deterministisch (gleiche Position = gleiche Verschiebung, keine Risse). */
export function jitter(g: THREE.BufferGeometry, amp: number, freq = 9): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    p.setXYZ(i,
      x + Math.sin(y * freq + z * freq * 1.7) * amp,
      y + Math.sin(z * freq * 1.3 + x * freq) * amp,
      z + Math.sin(x * freq * 1.1 + y * freq * 1.9) * amp)
  }
  g.computeVertexNormals()
  return g
}
