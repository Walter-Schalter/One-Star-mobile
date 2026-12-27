// Umgebung: baut aus dem Raster den Raum (Mauern, Säulen, Deko, Turmkante, Himmel, Licht) und hält Zerstörung, Wind und Brandspuren.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CELL, DECO, FLOOR, PILLAR, VOID, WALL, type Grid } from '../sim/grid'
import type { Element } from '../sim/types'
import type { Quality } from './quality'
import type { Grade } from './pipeline'
import { createMaterial, textureSet, wearTexture, TILE_METERS, type MaterialKind } from './materials'
import { buildLandscape, type LandStyle } from './landscape'

export type ThemeId = 'abendgarten' | 'sternwarte' | 'nacht'

interface Theme {
  sun: number; sunIntensity: number; sunDir: [number, number, number]
  hemiSky: number; hemiGround: number; hemiIntensity: number
  fill: number; fillIntensity: number
  skyTop: number; skyHorizon: number; skyLow: number
  cloudLit: number; cloudShade: number; abyss: number
  fog: number; fogNear: number; fogFar: number
  /** Boden: Farbton, Rauheit, Moos/Patina, Einlagen */
  floor: number; floorRough: number; moss: number; inlay: number
  /** Aufhelllicht vom Boden und Lichtbahnen */
  bounce: number; shafts: number
  stars: number
  /** Bodengliederung: Wege, Beete, Stege, Mosaike */
  path: number; bed: number; plank: number; mosaicA: number; mosaicB: number
  land: LandStyle
  grade: Grade
}

const THEMES: Record<ThemeId, Theme> = {
  abendgarten: {
    sun: 0xffb060, sunIntensity: 5.0, sunDir: [-0.74, 0.47, 0.36],
    hemiSky: 0x8ea0ff, hemiGround: 0x8a6468, hemiIntensity: 1.05,
    fill: 0x8a8cff, fillIntensity: 0.5,
    skyTop: 0x5a52a8, skyHorizon: 0xf0947c, skyLow: 0xb46c9e,
    cloudLit: 0xffb8a8, cloudShade: 0x8a6aae, abyss: 0x6a4a88,
    fog: 0xb884b0, fogNear: 34, fogFar: 120,
    floor: 0xcfc8bc, floorRough: 1, moss: 0x5c7032, inlay: 0xd8a870,
    path: 0xe4d8c0, bed: 0x6c8434, plank: 0xa86444, mosaicA: 0x8c6450, mosaicB: 0x506468,
    bounce: 0xc87850, shafts: 0xffb070, stars: 0,
    land: { low: 0x59703a, mid: 0x8a8448, high: 0x8a6458, peak: 0xf0c8b8, water: 0xf0a088, sun: 0xffc890, shade: 0x54508c, haze: 0x8a5e96, lights: 0 },
    grade: { exposure: 1.0, shadows: 0x787c94, highlights: 0x8a8278, saturation: 1.06, contrast: 1.06, vignette: 0.24, bloom: 0.75, threshold: 1.05, ao: 0.8 },
  },
  sternwarte: {
    sun: 0xffd2a0, sunIntensity: 2.6, sunDir: [-0.5, 0.72, 0.45],
    hemiSky: 0x8c96f0, hemiGround: 0x54406e, hemiIntensity: 1.55,
    fill: 0x50c0e8, fillIntensity: 0.55,
    skyTop: 0x141238, skyHorizon: 0x6a4ea8, skyLow: 0x2c2464,
    cloudLit: 0xa89ae8, cloudShade: 0x3a3274, abyss: 0x241c54,
    fog: 0x4a3a80, fogNear: 36, fogFar: 120,
    floor: 0x9aa0cc, floorRough: 0.5, moss: 0x3a5a78, inlay: 0xe0b060,
    path: 0xc4bce8, bed: 0x2c5878, plank: 0x6a4468, mosaicA: 0x38307c, mosaicB: 0x7c5ca0,
    bounce: 0x6a50c0, shafts: 0x9a88ff, stars: 0.8,
    land: { low: 0x2c3c70, mid: 0x46508c, high: 0x5a4a80, peak: 0xc8c0f0, water: 0x8ab0f0, sun: 0xc8b0e8, shade: 0x343078, haze: 0x2e2464, lights: 0.5 },
    grade: { exposure: 1.05, shadows: 0x7a7c92, highlights: 0x84807c, saturation: 1.04, contrast: 1.06, vignette: 0.24, bloom: 0.8, threshold: 1.05, ao: 0.7 },
  },
  nacht: {
    sun: 0xbcc8f0, sunIntensity: 2.3, sunDir: [-0.45, 0.76, 0.46],
    hemiSky: 0x7880c0, hemiGround: 0x48344e, hemiIntensity: 1.5,
    fill: 0xff9a58, fillIntensity: 0.45,
    skyTop: 0x060818, skyHorizon: 0x26285c, skyLow: 0x10142e,
    cloudLit: 0x5464b0, cloudShade: 0x1a1e48, abyss: 0x0e1230,
    fog: 0x1e2450, fogNear: 36, fogFar: 110,
    floor: 0xc4c0d4, floorRough: 0.75, moss: 0x2c5c58, inlay: 0xc8a870,
    path: 0xd0c8d8, bed: 0x2c6458, plank: 0x8a5a58, mosaicA: 0x503878, mosaicB: 0x2c587c,
    bounce: 0x30508a, shafts: 0x6080ff, stars: 1,
    land: { low: 0x182448, mid: 0x223058, high: 0x2c2c50, peak: 0x8a9ad0, water: 0x5a78c0, sun: 0x8098e0, shade: 0x1c2050, haze: 0x0e1230, lights: 1.2 },
    grade: { exposure: 1.08, shadows: 0x767c96, highlights: 0x86827c, saturation: 0.9, contrast: 1.09, vignette: 0.28, bloom: 0.95, threshold: 1.0, ao: 0.65 },
  },
}

const SHADOW_SIZE: Record<Quality, number> = { niedrig: 1024, mittel: 1536, hoch: 2048 }
const LIGHTS: Record<Quality, number> = { niedrig: 0, mittel: 3, hoch: 6 }
const DEBRIS: Record<Quality, number> = { niedrig: 140, mittel: 280, hoch: 440 }
const DETAIL: Record<Quality, number> = { niedrig: 0.35, mittel: 0.7, hoch: 1 }
const PUSHES = 8
const SHADOW_HALF = 23

// Richtungen 0..3: +x, +z, -x, -z (Drehung um y = -d * 90°)
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1]

// ---------------------------------------------------------------- Zufall und Hilfen
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const _sphere = new THREE.Sphere(), _frustum = new THREE.Frustum()

function mat(x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz))
}

/** Sammelt Teile zu einer Geometrie mit Vertexfarben und Wind-Gewicht. */
class Builder {
  private parts: THREE.BufferGeometry[] = []
  add(g: THREE.BufferGeometry, color: number, m?: THREE.Matrix4, sway: number | ((x: number, y: number, z: number) => number) = 0): this {
    const geo = g.index ? g.toNonIndexed() : g.clone()
    if (m) geo.applyMatrix4(m)
    const p = geo.getAttribute('position')
    const col = new Float32Array(p.count * 3), sw = new Float32Array(p.count)
    _c.set(color)
    for (let i = 0; i < p.count; i++) {
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b
      sw[i] = typeof sway === 'number' ? sway : sway(p.getX(i), p.getY(i), p.getZ(i))
    }
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('sway', new THREE.BufferAttribute(sw, 1))
    this.parts.push(geo)
    return this
  }
  /** Quader mit Fase, von min bis max */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, bevel = 0.04): this {
    return this.add(chamferBox(x1 - x0, y1 - y0, z1 - z0, bevel), color, mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
  }
  done(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!
    for (const p of this.parts) p.dispose()
    this.parts = []
    return g
  }
}

/** Dreiecke aus Eckpunktlisten, flache Normalen, nach außen orientiert (bezogen auf den Ursprung). */
function faces(polys: number[][][], outward = true): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3()
  for (const poly of polys) {
    for (let i = 1; i < poly.length - 1; i++) {
      let tri = [poly[0], poly[i], poly[i + 1]]
      a.fromArray(tri[0]); b.fromArray(tri[1]); c.fromArray(tri[2])
      n.subVectors(b, a).cross(t.subVectors(c, a))
      if (n.lengthSq() < 1e-12) continue
      n.normalize()
      if (outward && n.dot(t.copy(a).add(b).add(c)) < 0) { tri = [tri[0], tri[2], tri[1]]; n.negate() }
      for (const p of tri) {
        pos.push(p[0], p[1], p[2]); nor.push(n.x, n.y, n.z)
        uv.push(p[3] ?? 0, p[4] ?? 0)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

function chamferBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const x = w / 2, y = h / 2, z = d / 2
  b = Math.min(b, x * 0.8, y * 0.8, z * 0.8)
  // je Ecke drei Punkte: auf der x-, y- und z-Fläche
  const P = (sx: number, sy: number, sz: number, axis: number) =>
    [sx * (axis === 0 ? x : x - b), sy * (axis === 1 ? y : y - b), sz * (axis === 2 ? z : z - b)]
  const polys: number[][][] = []
  for (const s of [-1, 1]) {
    polys.push([P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0)])
    polys.push([P(-1, s, -1, 1), P(1, s, -1, 1), P(1, s, 1, 1), P(-1, s, 1, 1)])
    polys.push([P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2)])
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    polys.push([P(-1, s, t, 1), P(1, s, t, 1), P(1, s, t, 2), P(-1, s, t, 2)])
    polys.push([P(s, -1, t, 0), P(s, 1, t, 0), P(s, 1, t, 2), P(s, -1, t, 2)])
    polys.push([P(s, t, -1, 0), P(s, t, 1, 0), P(s, t, 1, 1), P(s, t, -1, 1)])
    for (const u of [-1, 1]) polys.push([P(s, t, u, 0), P(s, t, u, 1), P(s, t, u, 2)])
  }
  return faces(polys)
}

/** Verjüngter Ast entlang von Punkten */
function limb(pts: THREE.Vector3[], r0: number, r1: number, sides = 6, segs = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts)
  const frames = curve.computeFrenetFrames(segs, false)
  const ring = (i: number) => {
    const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2, rr = r * (1 + 0.14 * Math.sin(a * 3 + i * 1.7))
      return [
        c.x + (frames.normals[i].x * Math.cos(a) + frames.binormals[i].x * Math.sin(a)) * rr,
        c.y + (frames.normals[i].y * Math.cos(a) + frames.binormals[i].y * Math.sin(a)) * rr,
        c.z + (frames.normals[i].z * Math.cos(a) + frames.binormals[i].z * Math.sin(a)) * rr,
      ]
    })
  }
  const polys: number[][][] = []
  let prev = ring(0)
  for (let i = 1; i <= segs; i++) {
    const cur = ring(i)
    for (let k = 0; k < sides; k++) {
      const l = (k + 1) % sides
      polys.push([prev[k], prev[l], cur[l], cur[k]])
    }
    prev = cur
  }
  const g = faces(polys, false)
  g.computeVertexNormals()
  return g
}

/** Geschwungenes Pyramidendach: Ringe aus (halbe Breite, Höhe), von unten nach oben */
function hipRoof(rings: [number, number][]): THREE.BufferGeometry {
  const polys: number[][][] = []
  let run = 0
  for (let i = 0; i < rings.length - 1; i++) {
    const [s0, y0] = rings[i], [s1, y1] = rings[i + 1]
    const len = Math.hypot(s0 - s1, y1 - y0)
    for (let k = 0; k < 4; k++) {
      const c = Math.cos((k * Math.PI) / 2), s = Math.sin((k * Math.PI) / 2)
      const P = (half: number, y: number, side: number, v: number) => [half * c - side * half * s, y, half * s + side * half * c, side * half, v]
      polys.push([P(s0, y0, -1, -run), P(s0, y0, 1, -run), P(s1, y1, 1, -run - len), P(s1, y1, -1, -run - len)])
    }
    run += len
  }
  // nur die Oberseiten, so orientieren, dass die Normalen nach oben zeigen
  const g = faces(polys, false)
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i += 3) {
    if (n.getY(i) >= 0) continue
    const uv = g.getAttribute('uv')
    for (let a = 0; a < 2; a++) { const t = uv.getComponent(i + 1, a); uv.setComponent(i + 1, a, uv.getComponent(i + 2, a)); uv.setComponent(i + 2, a, t) }
    for (let a = 0; a < 3; a++) { const t = p.getComponent(i + 1, a); p.setComponent(i + 1, a, p.getComponent(i + 2, a)); p.setComponent(i + 2, a, t) }
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, -n.getX(i + k), -n.getY(i + k), -n.getZ(i + k))
  }
  return g
}

/** Gezackter Brocken */
function rock(r: () => number, size: number): THREE.BufferGeometry {
  const pts: number[][] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    pts.push([sx * size * (0.55 + r() * 0.45), sy * size * (0.4 + r() * 0.4), sz * size * (0.55 + r() * 0.45)])
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
  return faces(F.flatMap((f) => [[pts[f[0]], pts[f[1]], pts[f[2]]], [pts[f[0]], pts[f[2]], pts[f[3]]]]))
}

// ---------------------------------------------------------------- Farben
const STONE = 0xb9a797, STONE_DARK = 0x84727a, STONE_LIGHT = 0xd2c0a8, MORTAR = 0x4a3c46
const WOOD = 0x8a4c38, WOOD_DARK = 0x5a3230, LACQUER = 0xa8392a
const TILE = 0x676c80, TILE_RIDGE = 0x454458, SLAB = 0x767a90

// ---------------------------------------------------------------- Bausatz Mauern
function stoneCourses(b: Builder, r: () => number, x0: number, x1: number, half: number, y0: number, rows: number, h: number, skip?: (row: number, i: number) => boolean, split?: (row: number) => number[]): void {
  const shades = [STONE, STONE, STONE_LIGHT, 0xab9c98, 0xbfa58c]
  for (let row = 0; row < rows; row++) {
    const cuts = [x0, ...(split ? split(row) : []), x1]
    for (let i = 0; i < cuts.length - 1; i++) {
      if (skip?.(row, i)) continue
      const j = (r() - 0.5) * 0.06
      b.box(cuts[i] + 0.012, cuts[i + 1] - 0.012, y0 + row * h + 0.012, y0 + (row + 1) * h - 0.008, -half - j, half + j, shades[(r() * shades.length) | 0], 0.045)
    }
  }
}

function armStone(variant: 'glatt' | 'fenster' | 'bruch', r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0, 1, 0, 0.3, -0.84, 0.84, STONE_DARK, 0.06)
  const split = (row: number) => (row % 2 ? [0.46 + (r() - 0.5) * 0.14] : [])
  if (variant === 'fenster') {
    stoneCourses(b, r, 0, 1, 0.7, 0.3, 1, 0.42)
    stoneCourses(b, r, 0, 1, 0.7, 1.54, 1, 0.42)
    b.box(0.82, 1, 0.72, 1.54, -0.69, 0.69, STONE, 0.04)
    b.box(0, 0.84, 0.72, 1.54, -0.3, 0.3, MORTAR, 0.02)
  } else {
    b.box(0, 1, 0.3, 1.94, -0.62, 0.62, MORTAR, 0)
    stoneCourses(b, r, 0, 1, 0.7, 0.3, 4, 0.41, variant === 'bruch' ? (row, i) => row === 2 && i === 0 : undefined,
      variant === 'bruch' ? (row) => (row === 2 ? [0.55] : row % 2 ? [0.4] : []) : split)
    if (variant === 'bruch') for (let i = 0; i < 4; i++) b.add(rock(r, 0.13 + r() * 0.08), STONE_DARK, mat(0.12 + r() * 0.3, 1.2 + r() * 0.12, (i % 2 ? 1 : -1) * (0.62 + r() * 0.05), r() * 6))
  }
  return b.done()
}

function armWood(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(0, 1, 1.94, 2.1, -0.79, 0.79, WOOD, 0.03)
  // Sparrenköpfe unter der Traufe
  for (const x of [0.25, 0.75]) b.box(x - 0.06, x + 0.06, 2.1, 2.2, -0.95, 0.95, WOOD_DARK, 0.02)
  return b.done()
}

// Dachquerschnitt (|z|, y) vom First zur Traufe, leicht nach innen geschwungen
const ROOF: [number, number][] = [[0.02, 2.74], [0.3, 2.52], [0.62, 2.33], [0.9, 2.24], [1.06, 2.25]]

function armRoof(): THREE.BufferGeometry {
  const b = new Builder()
  for (const side of [-1, 1]) {
    let run = 0
    const slab: number[][][] = []
    for (let i = 0; i < ROOF.length - 1; i++) {
      const [z0, y0] = ROOF[i], [z1, y1] = ROOF[i + 1], len = Math.hypot(z1 - z0, y1 - y0)
      slab.push([[0, y0, side * z0, 0, -run], [1, y0, side * z0, 1, -run], [1, y1, side * z1, 1, -run - len], [0, y1, side * z1, 0, -run - len]])
      // Stirnseiten
      for (const x of [0, 1]) slab.push([[x, y0, side * z0], [x, y1, side * z1], [x, y1 - 0.08, side * z1], [x, y0 - 0.08, side * z0]])
      run += len
      if (i !== 1) for (const x of [0.125, 0.375, 0.625, 0.875]) {
        const [z2, y2] = ROOF[i === 0 ? 2 : i + 1]
        b.add(limb([new THREE.Vector3(x, y0 + 0.025, side * z0), new THREE.Vector3(x, y2 + 0.025, side * z2)], 0.055, 0.055, 3, 1), TILE)
      }
    }
    const [ze, ye] = ROOF[ROOF.length - 1]
    slab.push([[0, ye, side * ze], [1, ye, side * ze], [1, ye - 0.09, side * ze], [0, ye - 0.09, side * ze]])
    slab.push([[0, ye - 0.09, side * ze], [1, ye - 0.09, side * ze], [1, 2.12, side * 0.5], [0, 2.12, side * 0.5]])
    // Orientierung: Normalen weg von der Firstachse
    const g = faces(slab.map((p) => p.map((q) => [q[0] - 0.5, q[1] - 2.2, q[2], q[3] ?? 0, q[4] ?? 0])))
    b.add(g, SLAB, mat(0.5, 2.2, 0))
    // Traufziegel als helle Punkte
    for (const x of [0.125, 0.375, 0.625, 0.875]) b.add(new THREE.CylinderGeometry(0.064, 0.064, 0.05, 5, 1), STONE_LIGHT, mat(x, ye + 0.01, side * (ze + 0.01), 0, 1, 1, 1, Math.PI / 2))
  }
  b.add(new THREE.CylinderGeometry(0.11, 0.11, 1, 8), TILE_RIDGE, mat(0.5, 2.78, 0, 0, 1, 1, 1, 0, Math.PI / 2))
  b.box(0, 1, 2.66, 2.76, -0.1, 0.1, TILE_RIDGE, 0.02)
  return b.done()
}

function postStone(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  b.box(-0.96, 0.96, 0, 0.34, -0.96, 0.96, STONE_DARK, 0.07)
  b.box(-0.74, 0.74, 0.34, 1.94, -0.74, 0.74, MORTAR, 0)
  stoneCourses(b, r, -0.83, 0.83, 0.83, 0.34, 4, 0.4, undefined, (row) => (row % 2 ? [-0.1] : [0.22]))
  return b.done()
}
function postWood(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(-0.91, 0.91, 1.94, 2.12, -0.91, 0.91, WOOD, 0.03)
  for (const x of [-0.5, 0, 0.5]) { b.box(x - 0.06, x + 0.06, 2.12, 2.23, -1.04, 1.04, WOOD_DARK, 0.02); b.box(-1.04, 1.04, 2.12, 2.22, x - 0.06, x + 0.06, WOOD_DARK, 0.02) }
  return b.done()
}
const POST_RINGS: [number, number][] = [[1.14, 2.26], [1.1, 2.34], [0.8, 2.45], [0.46, 2.68], [0.13, 3.04]]
function postRoof(): THREE.BufferGeometry {
  const b = new Builder()
  b.add(hipRoof([[1.04, 2.2], ...POST_RINGS]), SLAB)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add(limb(POST_RINGS.map(([s, y]) => new THREE.Vector3(sx * s, y + 0.02, sz * s)).reverse(), 0.06, 0.09, 5, 6), TILE_RIDGE)
    b.add(new THREE.ConeGeometry(0.08, 0.24, 5), TILE_RIDGE, mat(sx * 1.17, 2.37, sz * 1.17, 0, 1, 1, 1, sz * 0.7, -sx * 0.7))
  }
  b.box(-0.17, 0.17, 2.96, 3.1, -0.17, 0.17, TILE_RIDGE, 0.03)
  b.add(new THREE.SphereGeometry(0.13, 8, 6), 0x9a8060, mat(0, 3.2, 0))
  return b.done()
}

/** Gitter im Fenster-Arm (auf beiden Seiten) */
function lattice(): { wood: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const w = new Builder(), g = new Builder()
  for (const s of [-1, 1]) {
    const z = s * 0.66
    g.box(0.02, 0.8, 0.76, 1.5, s * 0.31 - 0.015, s * 0.31 + 0.015, 0xffffff, 0)
    w.box(0, 0.86, 0.68, 0.76, z - 0.08, z + 0.08, WOOD, 0.02)
    w.box(0, 0.86, 1.5, 1.58, z - 0.08, z + 0.08, WOOD, 0.02)
    w.box(0.78, 0.86, 0.76, 1.5, z - 0.07, z + 0.07, WOOD, 0.02)
    for (const x of [0.14, 0.36, 0.58]) w.box(x - 0.028, x + 0.028, 0.76, 1.5, z - 0.03, z + 0.03, WOOD_DARK, 0.01)
    w.box(0, 0.8, 1.11, 1.17, z - 0.025, z + 0.025, WOOD_DARK, 0.01)
  }
  return { wood: w.done(), glow: g.done() }
}

function leafShape(w: number, l: number): THREE.BufferGeometry {
  return faces([[[0, 0, 0], [w, 0.012, l * 0.5], [0, 0, l], [-w, 0.012, l * 0.5]]], false)
}

/** Rankenvorhang an der +z-Seite einer 1 m breiten Fläche, oben an der Traufe hängend */
function vines(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  const leaf = leafShape(0.075, 0.14)
  const greens = [0x5a7a3a, 0x6f8c3e, 0x48683a, 0x8a9444]
  for (let s = 0; s < 6; s++) {
    const x = 0.08 + r() * 0.84, len = 0.5 + r() * 1.5
    for (let y = 0; y < len; y += 0.085) {
      const yy = 2.2 - y
      b.add(leaf, greens[(r() * 4) | 0], mat(x + Math.sin(y * 5 + s) * 0.09 + (r() - 0.5) * 0.1, yy, 0.86 + r() * 0.1 - y * 0.04, r() * 6.3, 0.9 + r() * 0.6, 1, 1, 1.0 + r() * 0.8, (r() - 0.5)), Math.min(1, y * 0.5) * 0.7)
    }
  }
  return b.done()
}

function banner(): THREE.BufferGeometry {
  const b = new Builder()
  const cloth = (x0: number, x1: number, y0: number, y1: number, z: number, col: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 3, 8)
    b.add(g, col, mat((x0 + x1) / 2, (y0 + y1) / 2, z), (_x, y) => Math.max(0, (1.95 - y) / 1.5) * 1.3)
  }
  cloth(-0.34, 0.34, 0.55, 1.92, 1.0, 0x35408a)
  cloth(-0.34, -0.27, 0.55, 1.92, 1.006, 0xd8a85a)
  cloth(0.27, 0.34, 0.55, 1.92, 1.006, 0xd8a85a)
  const sun = new THREE.CircleGeometry(0.17, 14)
  b.add(sun, 0xf0c470, mat(0, 1.45, 1.012), 0.45)
  b.add(new THREE.CircleGeometry(0.09, 10), 0x35408a, mat(0.05, 1.49, 1.018), 0.42)
  b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.86, 6), WOOD_DARK, mat(0, 1.95, 0.99, 0, 1, 1, 1, 0, Math.PI / 2))
  return b.done()
}

// ---------------------------------------------------------------- Säule und Deko
function pillarStone(): THREE.BufferGeometry {
  const b = new Builder()
  b.box(-0.9, 0.9, 0, 0.26, -0.9, 0.9, STONE_DARK, 0.07)
  b.box(-0.68, 0.68, 0.26, 0.5, -0.68, 0.68, STONE, 0.06)
  b.add(new THREE.CylinderGeometry(0.46, 0.58, 0.3, 8), STONE_LIGHT, mat(0, 0.64, 0))
  return b.done()
}
function pillarWood(): THREE.BufferGeometry {
  const b = new Builder()
  b.add(new THREE.CylinderGeometry(0.34, 0.39, 2.0, 12), LACQUER, mat(0, 1.75, 0))
  // Kapitell: gekreuzte Konsolen
  b.box(-0.46, 0.46, 2.72, 2.86, -0.46, 0.46, WOOD, 0.04)
  b.box(-0.8, 0.8, 2.86, 3.0, -0.16, 0.16, LACQUER, 0.04)
  b.box(-0.16, 0.16, 2.86, 3.0, -0.8, 0.8, LACQUER, 0.04)
  b.box(-0.62, 0.62, 3.0, 3.12, -0.62, 0.62, WOOD_DARK, 0.03)
  // Laternenarme nach Süden
  b.box(-0.05, 0.05, 2.5, 2.6, 0.3, 0.95, WOOD_DARK, 0.01)
  return b.done()
}
function pillarTrim(): THREE.BufferGeometry {
  const b = new Builder()
  for (const y of [0.86, 2.55]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.11, 12), 0xd9a860, mat(0, y, 0))
  b.add(new THREE.SphereGeometry(0.16, 10, 8), 0xd9a860, mat(0, 3.82, 0))
  b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 4), 0x6a5040, mat(0, 2.44, 0.9))
  for (const y of [1.8, 2.36]) b.add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 10), 0x6a5040, mat(0, y, 0.9))
  return b.done()
}
function pillarRoof(): THREE.BufferGeometry {
  return new Builder().add(hipRoof([[0.6, 3.12], [0.72, 3.18], [0.46, 3.34], [0.22, 3.54], [0.08, 3.74]]), SLAB).done()
}
function pillarLamp(): THREE.BufferGeometry {
  const b = new Builder()
  b.add(new THREE.SphereGeometry(0.25, 12, 8), 0xffffff, mat(0, 2.08, 0.9, 0, 1, 1.15, 1))
  return b.done()
}

function lanternStone(r: () => number): { stone: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const b = new Builder(), g = new Builder()
  b.add(new THREE.CylinderGeometry(0.5, 0.62, 0.24, 6), STONE_DARK, mat(0, 0.12, 0))
  b.add(new THREE.CylinderGeometry(0.19, 0.27, 0.76, 6), STONE, mat(0, 0.62, 0))
  b.add(new THREE.CylinderGeometry(0.5, 0.3, 0.2, 6), STONE_LIGHT, mat(0, 1.1, 0))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.27 - 0.06, sx * 0.27 + 0.06, 1.2, 1.62, sz * 0.27 - 0.06, sz * 0.27 + 0.06, STONE, 0.02)
  g.box(-0.23, 0.23, 1.21, 1.6, -0.23, 0.23, 0xffffff, 0.02)
  b.add(hipRoof([[0.56, 1.62], [0.62, 1.72], [0.4, 1.82], [0.18, 1.98], [0.08, 2.06]]), STONE_DARK)
  b.add(new THREE.SphereGeometry(0.11, 8, 6), STONE, mat(0, 2.14, 0))
  for (let i = 0; i < 4; i++) b.add(rock(r, 0.1 + r() * 0.08), 0x8a9060, mat((r() - 0.5) * 1.3, 0.04, (r() - 0.5) * 1.3, r() * 6))
  return { stone: b.done(), glow: g.done() }
}

function planter(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    b.add(chamferBox(0.52, 0.34 + r() * 0.05, 0.24, 0.06), i % 2 ? STONE : STONE_DARK, mat(Math.cos(a) * 0.82, 0.17, Math.sin(a) * 0.82, -a + Math.PI / 2))
  }
  return b.done()
}
function soil(): THREE.BufferGeometry {
  return new Builder().add(new THREE.CylinderGeometry(0.78, 0.82, 0.22, 10), 0xffffff, mat(0, 0.11, 0)).done()
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** Kirschbaum: liefert Holz und die Ansatzpunkte der Blütenbüschel */
function cherryTree(r: () => number): { wood: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const b = new Builder(), tips: THREE.Vector3[] = []
  const bark = 0x6a4540
  const fork = V(0.18, 1.65, -0.08)
  b.add(limb([V(0, 0.1, 0), V(-0.14, 0.7, 0.07), V(0.04, 1.2, 0.02), fork], 0.3, 0.19, 7, 8), bark)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + r()
    b.add(limb([V(Math.cos(a) * 0.55, 0.14, Math.sin(a) * 0.55), V(Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2), V(0, 0.6, 0)], 0.05, 0.14, 5, 4), bark)
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r() * 0.8
    const reach = 0.85 + r() * 0.55, h = 2.55 + r() * 0.95
    const end = V(fork.x + Math.cos(a) * reach, h, fork.z + Math.sin(a) * reach)
    const mid = V(fork.x + Math.cos(a) * reach * 0.45, fork.y + (h - fork.y) * 0.7, fork.z + Math.sin(a) * reach * 0.45)
    b.add(limb([fork, mid, end], 0.13, 0.03, 5, 6), bark)
    const side = V(mid.x + Math.cos(a + 1.4) * 0.55, mid.y + 0.45, mid.z + Math.sin(a + 1.4) * 0.55)
    b.add(limb([mid, side], 0.06, 0.02, 4, 3), bark)
    tips.push(end, side, mid.clone().lerp(end, 0.6).add(V(0, 0.25, 0)))
  }
  tips.push(V(fork.x, 3.4, fork.z), V(fork.x - 0.3, 3.0, fork.z + 0.4))
  return { wood: b.done(), tips }
}

/** Blütenbüschel: viele kleine Blütenblätter in einer Kugelschale */
function blossomClump(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  const petal = faces([[[0, 0, -0.085], [0.07, 0.015, -0.01], [0.03, 0, 0.075], [-0.03, 0, 0.075], [-0.07, 0.015, -0.01]]], false)
  const tones = [0xffc4d8, 0xffdbe6, 0xf59cbc, 0xffe9ee, 0xfbb4cc]
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, z = r() * 2 - 1, rad = 0.22 + Math.sqrt(r()) * 0.26
    const s = Math.sqrt(1 - z * z)
    const y = z * rad * 0.72
    b.add(petal, y < -0.1 ? 0xd87aa4 : tones[(r() * tones.length) | 0], mat(Math.cos(a) * s * rad, y, Math.sin(a) * s * rad, r() * 6.3, 1.25 + r() * 0.85, 1, 1.25 + r() * 0.6, (r() - 0.3) * 1.4, (r() - 0.5) * 1.4), 0.45 + r() * 0.3)
  }
  // Normalen nach außen/oben biegen: weiche Beleuchtung der ganzen Krone
  const g = b.done(), p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i).normalize(); _v.y += 0.55; _v.normalize()
    n.setXYZ(i, _v.x, _v.y, _v.z)
  }
  return g
}

function vaseSet(r: () => number): { stone: THREE.BufferGeometry; metal: THREE.BufferGeometry; wood: THREE.BufferGeometry; tips: THREE.Vector3[] } {
  const b = new Builder(), m = new Builder(), w = new Builder()
  b.box(-0.55, 0.55, 0, 0.2, -0.55, 0.55, STONE_DARK, 0.05)
  b.box(-0.42, 0.42, 0.2, 0.46, -0.42, 0.42, STONE_LIGHT, 0.05)
  const prof = [[0.05, 0], [0.24, 0.01], [0.22, 0.08], [0.4, 0.3], [0.45, 0.52], [0.36, 0.76], [0.18, 0.92], [0.17, 1.02], [0.28, 1.14], [0.2, 1.15], [0.12, 1.02]]
  m.add(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 16), 0xd09a58, mat(0, 0.46, 0))
  for (const [y, rad] of [[0.62, 0.34], [1.22, 0.38]] as const) m.add(new THREE.TorusGeometry(rad, 0.035, 5, 18), 0xf0c478, mat(0, 0.46 + y * 0.72, 0, 0, 1, 1, 1, Math.PI / 2))
  for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.14, 0.035, 5, 10), 0xf0c478, mat(s * 0.36, 1.26, 0))
  const tips: THREE.Vector3[] = []
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + r(), end = V(Math.cos(a) * 0.5, 2.05 + r() * 0.4, Math.sin(a) * 0.5)
    w.add(limb([V(0, 1.45, 0), V(end.x * 0.3, 1.85, end.z * 0.3), end], 0.045, 0.015, 4, 5), 0x6a4540)
    tips.push(end)
  }
  return { stone: b.done(), metal: m.done(), wood: w.done(), tips }
}

// ---------------------------------------------------------------- Turmkante
function edgeStone(r: () => number): THREE.BufferGeometry {
  // Kante bei x = 1 (Zellrand), nach +x gerichtet, 2 m entlang z
  const b = new Builder()
  for (const [z0, z1] of [[-1, 0.02], [0.02, 1]]) {
    b.box(0.55, 1.36, -0.3, 0.02 - r() * 0.01, z0 + 0.01, z1 - 0.01, STONE_LIGHT, 0.07)
    b.box(0.6, 1.18, -0.58, -0.3, z0 + 0.01, z1 - 0.01, STONE_DARK, 0.05)
  }
  // Fundament in Lagen, nach unten dunkler
  const tones = [0xa08c90, 0x8c7a88, 0x786a82, 0x665a7a, 0x564c70, 0x484066]
  let y = -0.58
  for (let row = 0; row < 5; row++) {
    const h = 0.55 + row * 0.09, cut = row % 2 ? 0 : 0.45
    for (const [z0, z1] of [[-1, cut], [cut, 1]]) {
      const x1 = 1.0 + (r() - 0.5) * 0.07 + (row > 3 ? 0.25 : 0)
      if (row < 2) b.box(0.3, x1, y - h + 0.03, y, z0 + 0.015, z1 - 0.015, tones[row >> 1], 0.06)
      else b.add(new THREE.BoxGeometry(x1 - 0.3, h - 0.03, z1 - z0 - 0.03), tones[Math.min(5, row >> 1)], mat((0.3 + x1) / 2, y - h / 2, (z0 + z1) / 2))
    }
    y -= h
  }
  b.box(0.5, 1.22, -3.5, -3.2, -1, 1, STONE_DARK, 0.06)
  b.box(0.9, 1.2, -4.6, -0.6, -0.22, 0.22, 0x7a6880, 0.07)
  return b.done()
}
function edgeWood(): THREE.BufferGeometry {
  const b = new Builder()
  for (const z of [-0.6, 0.6]) {
    b.box(0.8, 1.58, -0.86, -0.62, z - 0.13, z + 0.13, WOOD, 0.03)
    b.add(chamferBox(0.16, 0.9, 0.16, 0.03), WOOD_DARK, mat(1.22, -1.18, z, 0, 1, 1, 1, 0, -0.72))
  }
  b.box(1.36, 1.52, -0.62, -0.5, -1, 1, WOOD_DARK, 0.02)
  return b.done()
}
/** niedriger Rest einer Brüstung am offenen Rand */
function curb(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  b.box(1.0, 1.28, 0, 0.16, -0.98, -0.06, STONE, 0.04)
  b.box(1.02, 1.26, 0, 0.13 + r() * 0.04, 0.05, 0.9, STONE_DARK, 0.04)
  b.box(0.98, 1.3, 0, 0.5, 0.86, 1.1, STONE_LIGHT, 0.05)
  b.box(0.95, 1.33, 0.5, 0.6, 0.83, 1.13, STONE_DARK, 0.03)
  return b.done()
}

function stump(r: () => number): THREE.BufferGeometry {
  // ragt von der Zellmitte 0.7 m nach +x, treppig abgebrochen
  const b = new Builder()
  b.box(-0.05, 0.85, 0, 0.3, -0.84, 0.84, STONE_DARK, 0.06)
  const lens = [0.82, 0.55, 0.3, 0.08]
  for (let row = 0; row < 4; row++) {
    b.box(-0.02, lens[row] * (0.85 + r() * 0.2), 0.31 + row * 0.41, 0.3 + (row + 1) * 0.41, -0.68, 0.68, row % 2 ? STONE : STONE_LIGHT, 0.06)
    b.add(rock(r, 0.17), row % 2 ? STONE_DARK : STONE, mat(lens[row], 0.36 + row * 0.41, (r() - 0.5) * 0.9, r() * 6))
  }
  return b.done()
}
function rubble(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 16; i++) {
    const s = 0.09 + r() * r() * 0.3, a = r() * 6.3, d = Math.sqrt(r()) * 0.95
    b.add(rock(r, s), [STONE, STONE_DARK, STONE_LIGHT, 0x8a7a80][(r() * 4) | 0], mat(Math.cos(a) * d, s * 0.3, Math.sin(a) * d, r() * 6, 1, 1, 1, r() - 0.5, r() - 0.5))
  }
  for (let i = 0; i < 3; i++) b.add(chamferBox(0.5, 0.07, 0.3, 0.02), TILE, mat((r() - 0.5) * 1.4, 0.08, (r() - 0.5) * 1.4, r() * 6, 1, 1, 1, r() * 0.4, r() * 0.4))
  b.add(chamferBox(1.0, 0.12, 0.14, 0.03), WOOD, mat((r() - 0.5) * 0.5, 0.14, (r() - 0.5) * 0.5, r() * 6, 1, 1, 1, 0, 0.12))
  return b.done()
}
function grassTuft(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 9; i++) {
    const h = 0.14 + r() * 0.24, w = 0.022 + r() * 0.012, lean = (r() - 0.5) * 0.18, lz = (r() - 0.5) * 0.18
    const g = faces([[[-w, 0, 0], [w, 0, 0], [w * 0.6 + lean * 0.4, h * 0.6, lz * 0.4], [-w * 0.6 + lean * 0.4, h * 0.6, lz * 0.4]], [[-w * 0.6 + lean * 0.4, h * 0.6, lz * 0.4], [w * 0.6 + lean * 0.4, h * 0.6, lz * 0.4], [lean, h, lz]]], false)
    const n = g.getAttribute('normal')
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0)
    b.add(g, [0x8a9446, 0xa3a04e, 0x6e8040, 0xb8a458][(r() * 4) | 0], mat((r() - 0.5) * 0.22, 0, (r() - 0.5) * 0.22, r() * 3), (_x, y) => y * 1.6)
  }
  return b.done()
}

// ---------------------------------------------------------------- Bausatz Sternwarte
const NAVY = 0x6c6ea8, NAVY_LIGHT = 0x9294cc, NAVY_DARK = 0x4a467c, NAVY_MORTAR = 0x2a2648
const BRASS = 0xe0ac58, BRASS_DARK = 0x8a6434, LEAD = 0x2e2640

const ring = (rad: number, t: number, seg = 16) => new THREE.TorusGeometry(rad, t, 4, seg)
const cyl = (r0: number, r1: number, h: number, seg = 8) => new THREE.CylinderGeometry(r0, r1, h, seg)
const gem = (rx: number, ry: number) => new THREE.OctahedronGeometry(1, 0).scale(rx, ry, rx)

function armObs(variant: 'glatt' | 'fenster' | 'bruch', r: () => number): { stone: THREE.BufferGeometry; brass: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } {
  const b = new Builder(), m = new Builder(), g = new Builder()
  b.box(0, 1, 0, 0.3, -0.82, 0.82, NAVY_DARK, 0.06)
  const window_ = variant === 'fenster'
  if (window_) {
    b.box(0.74, 1, 0.3, 1.94, -0.68, 0.68, NAVY, 0.04)
    b.box(0, 0.74, 0.3, 0.6, -0.68, 0.68, NAVY, 0.04)
    b.box(0, 0.76, 0.6, 1.94, -0.3, 0.3, NAVY_MORTAR, 0)
    // Spitzbogen aus zwei Keilsteinen
    for (const s of [-1, 1]) b.add(faces([
      [[0.76, 1.94, s * 0.68], [0, 1.94, s * 0.68], [0.3, 1.8, s * 0.68], [0.76, 1.3, s * 0.68]],
      [[0.3, 1.8, s * 0.68], [0.76, 1.3, s * 0.68], [0.76, 1.3, s * 0.3], [0.3, 1.8, s * 0.3]],
    ], false), NAVY_LIGHT)
  } else {
    b.box(0, 1, 0.3, 1.94, -0.6, 0.6, NAVY_MORTAR, 0)
    const cut = variant === 'bruch' ? 0.42 : 0.5 + (r() - 0.5) * 0.06
    for (const [y0, y1] of [[0.3, 1.12], [1.12, 1.94]]) for (const [x0, x1] of y0 < 1 ? [[0, 1]] : [[0, cut], [cut, 1]]) {
      if (variant === 'bruch' && y0 > 1 && x0 === 0) continue
      b.box(x0 + 0.008, x1 - 0.008, y0 + 0.012, y1 - 0.01, -0.68, 0.68, r() < 0.4 ? NAVY_LIGHT : NAVY, 0.035)
    }
    if (variant === 'bruch') for (let i = 0; i < 4; i++) b.add(rock(r, 0.13 + r() * 0.08), NAVY_DARK, mat(0.1 + r() * 0.25, 1.3 + r() * 0.3, (i % 2 ? 1 : -1) * 0.62, r() * 6))
  }
  // Gesims und flache Deckplatte
  b.box(0, 1, 1.94, 2.1, -0.8, 0.8, NAVY_LIGHT, 0.04)
  b.box(0, 1, 2.1, 2.22, -0.66, 0.66, NAVY_DARK, 0.03)
  // Messingbänder
  for (const s of [-1, 1]) {
    m.add(new THREE.BoxGeometry(1, 0.1, 0.05), BRASS, mat(0.5, 1.86, s * 0.7))
    m.add(new THREE.BoxGeometry(1, 0.05, 0.05), BRASS_DARK, mat(0.5, 0.4, s * 0.7))
    m.add(new THREE.BoxGeometry(1, 0.05, 0.09), BRASS, mat(0.5, 2.235, s * 0.58))
    if (!window_) m.add(gem(0.07, 0.11), BRASS, mat(0.5, 1.86, s * 0.74))
  }
  m.add(new THREE.BoxGeometry(1, 0.03, 0.04), BRASS_DARK, mat(0.5, 2.23, 0))
  if (window_) {
    for (const s of [-1, 1]) {
      const z = s * 0.42
      // Buntglas in Feldern
      const panes = [0x58c8ff, 0xb078ff, 0xffc060, 0x7a8cff]
      for (let ix = 0; ix < 3; ix++) for (let iy = 0; iy < 4; iy++) {
        const x0 = ix * 0.25, y0 = 0.6 + iy * 0.3
        g.add(new THREE.BoxGeometry(0.235, 0.285, 0.03), panes[(ix + iy * 2 + (r() * 2 | 0)) % 4], mat(x0 + 0.125, y0 + 0.15, z))
      }
      for (const x of [0.25, 0.5]) m.add(new THREE.BoxGeometry(0.035, 1.25, 0.05), LEAD, mat(x, 1.2, z + s * 0.03))
      for (const y of [0.9, 1.2, 1.5]) m.add(new THREE.BoxGeometry(0.75, 0.03, 0.05), LEAD, mat(0.37, y, z + s * 0.03))
      m.add(new THREE.BoxGeometry(0.82, 0.07, 0.14), BRASS, mat(0.4, 0.61, s * 0.66))
      m.add(limb([V(0, 1.78, s * 0.7), V(0.36, 1.68, s * 0.7), V(0.74, 1.28, s * 0.7), V(0.74, 0.62, s * 0.7)], 0.035, 0.035, 4, 6), BRASS)
    }
  }
  return { stone: b.done(), brass: m.done(), glass: window_ ? g.done() : (g.add(new THREE.BoxGeometry(0.01, 0.01, 0.01), 0).done(), null) }
}

function postObs(): { stone: THREE.BufferGeometry; brass: THREE.BufferGeometry } {
  const b = new Builder(), m = new Builder()
  b.add(cyl(0.98, 1.04, 0.34), NAVY_DARK, mat(0, 0.17, 0, Math.PI / 8))
  b.add(cyl(0.8, 0.86, 1.76), NAVY, mat(0, 1.22, 0, Math.PI / 8))
  b.add(cyl(1.0, 0.86, 0.22), NAVY_LIGHT, mat(0, 2.2, 0, Math.PI / 8))
  b.add(cyl(0.72, 0.76, 0.16), NAVY_DARK, mat(0, 2.38, 0, Math.PI / 8))
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    m.add(new THREE.BoxGeometry(0.13, 1.6, 0.06), BRASS_DARK, mat(Math.sin(a) * 0.81, 1.22, Math.cos(a) * 0.81, a))
    m.add(gem(0.12, 0.2), BRASS, mat(Math.sin(a) * 0.85, 1.55, Math.cos(a) * 0.85, a))
  }
  m.add(ring(0.82, 0.05), BRASS, mat(0, 0.42, 0, 0, 1, 1, 1, Math.PI / 2))
  m.add(ring(0.94, 0.045), BRASS, mat(0, 2.31, 0, 0, 1, 1, 1, Math.PI / 2))
  // Messingkuppel mit Rippen und Spitze
  m.add(new THREE.SphereGeometry(0.5, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x9a7040, mat(0, 2.44, 0, 0, 1, 0.92, 1))
  for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.51, 0.025, 3, 10, Math.PI), BRASS, mat(0, 2.44, 0, (i * Math.PI) / 4, 1, 0.92, 1))
  m.add(cyl(0.03, 0.07, 0.6, 6), BRASS, mat(0, 3.13, 0))
  m.add(gem(0.1, 0.17), 0xffe0a0, mat(0, 3.48, 0))
  return { stone: b.done(), brass: m.done() }
}

/** Säule als Kristallfassung */
function pillarObs(): { stone: THREE.BufferGeometry; brass: THREE.BufferGeometry; crystal: THREE.BufferGeometry } {
  const b = new Builder(), m = new Builder(), k = new Builder()
  b.add(cyl(0.9, 0.98, 0.26), NAVY_DARK, mat(0, 0.13, 0, Math.PI / 8))
  b.add(cyl(0.56, 0.72, 0.6), NAVY, mat(0, 0.56, 0, Math.PI / 8))
  b.add(cyl(0.68, 0.56, 0.16), NAVY_LIGHT, mat(0, 0.94, 0, Math.PI / 8))
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4, x = Math.cos(a), z = Math.sin(a)
    m.add(limb([V(x * 0.42, 0.95, z * 0.42), V(x * 0.82, 1.7, z * 0.82), V(x * 0.7, 2.55, z * 0.7), V(x * 0.34, 3.05, z * 0.34)], 0.085, 0.035, 5, 8), BRASS)
    m.add(gem(0.09, 0.14), BRASS, mat(x * 0.8, 1.72, z * 0.8))
  }
  for (const [y, rad] of [[1.05, 0.62], [3.05, 0.36]] as const) m.add(ring(rad, 0.055), BRASS, mat(0, y, 0, 0, 1, 1, 1, Math.PI / 2))
  m.add(gem(0.12, 0.3), BRASS, mat(0, 3.4, 0))
  k.add(gem(0.46, 0.95), 0x9ad8ff, mat(0, 2.02, 0, 0.3))
  for (let i = 0; i < 3; i++) k.add(gem(0.14, 0.34), 0xc89aff, mat(Math.cos(i * 2.1) * 0.36, 1.35, Math.sin(i * 2.1) * 0.36, i, 1, 1, 1, Math.sin(i * 2.1) * 0.45, -Math.cos(i * 2.1) * 0.45))
  return { stone: b.done(), brass: m.done(), crystal: k.done() }
}

function pedestal(b: Builder, h: number): void {
  b.add(cyl(0.62, 0.7, 0.18), NAVY_DARK, mat(0, 0.09, 0, Math.PI / 8))
  b.add(cyl(0.3, 0.4, h - 0.3), NAVY, mat(0, 0.18 + (h - 0.3) / 2, 0, Math.PI / 8))
  b.add(cyl(0.46, 0.34, 0.12), NAVY_LIGHT, mat(0, h - 0.06, 0, Math.PI / 8))
}
/** Armillarsphäre; die Ringe drehen sich im Shader (sway = Ringnummer) */
function armillary(): { stone: THREE.BufferGeometry; rings: THREE.BufferGeometry; orb: THREE.BufferGeometry } {
  const b = new Builder(), m = new Builder(), o = new Builder()
  pedestal(b, 0.9)
  m.add(cyl(0.05, 0.14, 0.4, 6), BRASS_DARK, mat(0, 1.05, 0))
  m.add(ring(0.86, 0.04, 28), BRASS, mat(0, 1.95, 0), 1)
  m.add(ring(0.72, 0.035, 24), 0xc89050, mat(0, 1.95, 0, 0, 1, 1, 1, 1.0), 2)
  m.add(ring(0.56, 0.035, 20), 0xffd088, mat(0, 1.95, 0, Math.PI / 2, 1, 1, 1, 0.5), 3)
  o.add(new THREE.IcosahedronGeometry(0.2, 1), 0xffd890, mat(0, 1.95, 0))
  return { stone: b.done(), rings: m.done(), orb: o.done() }
}
function telescope(): { stone: THREE.BufferGeometry; brass: THREE.BufferGeometry; lens: THREE.BufferGeometry } {
  const b = new Builder(), m = new Builder(), o = new Builder()
  b.add(cyl(0.7, 0.76, 0.14), NAVY_DARK, mat(0, 0.07, 0, Math.PI / 8))
  for (let i = 0; i < 3; i++) m.add(limb([V(Math.cos(i * 2.09 + 0.6) * 0.62, 0.12, Math.sin(i * 2.09 + 0.6) * 0.62), V(0, 1.3, 0)], 0.05, 0.07, 5, 2), BRASS_DARK)
  const tilt = 1.05, part = (r0: number, r1: number, len: number, at: number, col: number) =>
    m.add(cyl(r1, r0, len, 10), col, mat(0, 1.45 + Math.cos(tilt) * at, -Math.sin(tilt) * at, 0, 1, 1, 1, -tilt))
  part(0.16, 0.2, 1.0, 0.1, 0xc8904a)
  part(0.23, 0.26, 0.6, 0.85, BRASS)
  part(0.29, 0.29, 0.1, 1.18, BRASS_DARK)
  part(0.09, 0.09, 0.35, -0.55, LEAD)
  for (const at of [-0.3, 0.55]) part(0.24, 0.24, 0.07, at, BRASS_DARK)
  m.add(new THREE.SphereGeometry(0.13, 8, 6), BRASS, mat(0, 1.36, 0))
  o.add(cyl(0.24, 0.24, 0.03, 12), 0x90e0ff, mat(0, 1.45 + Math.cos(tilt) * 1.25, -Math.sin(tilt) * 1.25, 0, 1, 1, 1, -tilt))
  return { stone: b.done(), brass: m.done(), lens: o.done() }
}
function globe(r: () => number): { stone: THREE.BufferGeometry; brass: THREE.BufferGeometry; ball: THREE.BufferGeometry } {
  const b = new Builder(), m = new Builder()
  pedestal(b, 0.7)
  m.add(cyl(0.05, 0.16, 0.3, 6), BRASS_DARK, mat(0, 0.82, 0))
  m.add(new THREE.TorusGeometry(0.66, 0.045, 4, 20, Math.PI * 1.5), BRASS, mat(0, 1.55, 0, 0, 1, 1, 1, 0, -Math.PI * 0.9))
  m.add(ring(0.7, 0.03, 28), BRASS_DARK, mat(0, 1.55, 0, 0, 1, 1, 1, Math.PI / 2))
  const sphere = new THREE.IcosahedronGeometry(0.56, 3)
  const ball = new Builder().add(sphere, 0xffffff, mat(0, 1.55, 0)).done()
  const p = ball.getAttribute('position'), c = ball.getAttribute('color'), a = r() * 9
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i), y = p.getY(i) - 1.55, z = p.getZ(i)
    const land = Math.sin(x * 7 + a) * Math.sin(y * 8 + 1) * Math.sin(z * 6 + a) + Math.sin(x * 13 + z * 11) * 0.12 > 0.08
    _c.set(land ? 0xc8a460 : 0x34508c)
    for (let k = 0; k < 3; k++) c.setXYZ(i + k, _c.r, _c.g, _c.b)
  }
  return { stone: b.done(), brass: m.done(), ball }
}
function candelabra(): { brass: THREE.BufferGeometry; wax: THREE.BufferGeometry; flame: THREE.BufferGeometry } {
  const m = new Builder(), w = new Builder(), f = new Builder()
  m.add(cyl(0.26, 0.44, 0.16), BRASS_DARK, mat(0, 0.08, 0))
  m.add(cyl(0.06, 0.1, 1.7, 6), BRASS, mat(0, 1.0, 0))
  for (const y of [0.45, 1.25]) m.add(new THREE.SphereGeometry(0.11, 8, 6), BRASS, mat(0, y, 0))
  const spots: [number, number, number][] = [[0, 1.95, 0]]
  for (let i = 0; i < 4; i++) {
    const x = Math.cos((i * Math.PI) / 2 + 0.5), z = Math.sin((i * Math.PI) / 2 + 0.5)
    m.add(limb([V(0, 1.3, 0), V(x * 0.32, 1.28, z * 0.32), V(x * 0.52, 1.6, z * 0.52)], 0.04, 0.035, 4, 4), BRASS)
    spots.push([x * 0.52, 1.6, z * 0.52])
  }
  for (const [x, y, z] of spots) {
    m.add(cyl(0.11, 0.06, 0.08, 8), BRASS, mat(x, y, z))
    w.add(cyl(0.055, 0.055, 0.22, 6), 0xf0e4c8, mat(x, y + 0.15, z))
    f.add(gem(0.05, 0.12), 0xffffff, mat(x, y + 0.38, z))
  }
  return { brass: m.done(), wax: w.done(), flame: f.done() }
}
/** schwebende Kristalle; sway = Schwebehöhe */
function floaters(r: () => number): { stone: THREE.BufferGeometry; crystal: THREE.BufferGeometry } {
  const b = new Builder(), k = new Builder()
  b.add(cyl(0.72, 0.8, 0.16), NAVY_DARK, mat(0, 0.08, 0, Math.PI / 8))
  b.add(cyl(0.5, 0.56, 0.1), NAVY_LIGHT, mat(0, 0.2, 0, Math.PI / 8))
  k.add(gem(0.26, 0.55), 0xc8a0ff, mat(0, 1.45, 0), 1)
  for (let i = 0; i < 4; i++) k.add(gem(0.1 + r() * 0.06, 0.22 + r() * 0.12), [0x90e0ff, 0xc8a0ff][i % 2], mat(Math.cos(i * 1.6) * 0.55, 0.75 + r() * 0.9, Math.sin(i * 1.6) * 0.55, r() * 3, 1, 1, 1, r() - 0.5, r() - 0.5), 0.6 + r())
  return { stone: b.done(), crystal: k.done() }
}
/** flaches Wasserbecken mit Rand (nur auf DECO-Zellen) */
function basin(r: () => number, obs: boolean): { stone: THREE.BufferGeometry; water: THREE.BufferGeometry; extra: THREE.BufferGeometry } {
  const b = new Builder(), e = new Builder()
  const n = obs ? 8 : 11
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2
    b.add(chamferBox((5.4 / n) * 1.02, obs ? 0.34 : 0.28 + r() * 0.08, 0.24, 0.05), obs ? (i % 2 ? NAVY_LIGHT : NAVY) : (i % 2 ? STONE : STONE_DARK), mat(Math.cos(a) * 0.84, 0.15, Math.sin(a) * 0.84, -a + Math.PI / 2))
  }
  const water = new THREE.CircleGeometry(0.82, 24).rotateX(-Math.PI / 2).translate(0, 0.22, 0)
  if (obs) {
    e.add(ring(0.96, 0.035, 32), BRASS, mat(0, 0.31, 0, 0, 1, 1, 1, Math.PI / 2))
    e.add(gem(0.09, 0.3), BRASS, mat(0, 0.45, 0))
  } else {
    for (let i = 0; i < 5; i++) {
      const a = r() * 6.3, d = 0.15 + r() * 0.45, x = Math.cos(a) * d, z = Math.sin(a) * d
      e.add(new THREE.CircleGeometry(0.11 + r() * 0.07, 9, 0.5, 5.6).rotateX(-Math.PI / 2), i % 2 ? 0x5c8a48 : 0x487a50, mat(x, 0.232 + i * 0.001, z, r() * 6))
      if (i < 2) for (let k = 0; k < 6; k++) e.add(gem(0.035, 0.11), 0xffb8d0, mat(x + Math.cos(k) * 0.05, 0.29, z + Math.sin(k) * 0.05, 0, 1, 1, 1, Math.sin(k) * 0.8, -Math.cos(k) * 0.8))
    }
  }
  return { stone: b.done(), water, extra: e.done() }
}
/** aufgerissene Zelle: Erdloch, hochgestemmte Platten, Mauerfuß mit Bruchkante, große Stücke */
function wreck(r: () => number): { earth: THREE.BufferGeometry; slabs: THREE.BufferGeometry; stone: THREE.BufferGeometry; tiles: THREE.BufferGeometry; beam: THREE.BufferGeometry } {
  const e = new Builder(), p = new Builder(), b = new Builder(), t = new Builder(), w = new Builder()
  const rim = Array.from({ length: 14 }, (_, i) => { const a = (-i / 14) * Math.PI * 2, d = 0.75 + r() * 0.5; return [Math.cos(a) * d, 0.012, Math.sin(a) * d] })
  e.add(faces(rim.map((q, i) => [[0, 0.012, 0], q, rim[(i + 1) % rim.length]]), false), 0xffffff)
  // Platten am Rand des Lochs, schräg hochgestemmt
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.5, d = 0.85 + r() * 0.35, s = 0.32 + r() * 0.34
    p.add(chamferBox(s, 0.1, s * 0.75, 0.025), r() < 0.5 ? 0xd0c4b4 : 0xb0a49c, mat(Math.cos(a) * d, 0.05 + r() * 0.1, Math.sin(a) * d, -a, 1, 1, 1, 0, 0.15 + r() * 0.45))
  }
  // Reste der Mauer: unregelmäßig gebrochene Blöcke
  for (let i = 0; i < 6; i++) {
    const x = -0.72 + (i % 3) * 0.72 + (r() - 0.5) * 0.2, z = (i < 3 ? -0.38 : 0.38) + (r() - 0.5) * 0.3
    if (r() < 0.25) continue
    const hh = 0.14 + r() * r() * 0.6
    b.box(x - 0.3, x + 0.3, 0, hh, z - 0.26, z + 0.26, r() < 0.5 ? STONE : STONE_DARK, 0.06)
    b.add(rock(r, 0.2), STONE_LIGHT, mat(x + (r() - 0.5) * 0.2, hh, z, r() * 6, 1, 0.8, 1, r() - 0.5, r() - 0.5))
  }
  // umgestürzte Mauerstücke
  for (let i = 0; i < 3; i++) {
    const a = r() * 6.3, d = 0.7 + r() * 0.5
    b.box(Math.cos(a) * d - 0.3, Math.cos(a) * d + 0.3, 0.02, 0.26 + r() * 0.16, Math.sin(a) * d - 0.2, Math.sin(a) * d + 0.2, i % 2 ? STONE : STONE_LIGHT, 0.07)
  }
  // ein großes Stück Dach und ein Balken
  const a = r() * 6.3, x = Math.cos(a) * 0.45, z = Math.sin(a) * 0.45
  t.add(chamferBox(1.25, 0.11, 0.8, 0.03), SLAB, mat(x, 0.3, z, a, 1, 1, 1, 0.28, 0.2))
  for (let i = 0; i < 4; i++) t.add(cyl(0.05, 0.05, 0.82, 5), TILE, mat(x + Math.cos(a) * (i - 1.5) * 0.3, 0.385 - (i - 1.5) * 0.057, z - Math.sin(a) * (i - 1.5) * 0.3, a, 1, 1, 1, Math.PI / 2 + 0.28, 0))
  w.add(chamferBox(1.7, 0.15, 0.17, 0.03), WOOD, mat((r() - 0.5) * 0.5, 0.36, (r() - 0.5) * 0.5, a + 1.3, 1, 1, 1, 0, 0.17))
  return { earth: e.done(), slabs: p.done(), stone: b.done(), tiles: t.done(), beam: w.done() }
}

/** kleine Kristallsplitter am Mauerfuß (statt Gras) */
function shards(r: () => number): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 4; i++) {
    const h = 0.09 + r() * 0.17
    b.add(gem(0.035 + r() * 0.025, h), [0x8ac8ff, 0xb894ff, 0x9ae8e0][i % 3], mat((r() - 0.5) * 0.3, h * 0.6, (r() - 0.5) * 0.3, r() * 3, 1, 1, 1, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9))
  }
  return b.done()
}
/** Leuchtblume (Nacht) */
function glowFlower(): THREE.BufferGeometry {
  const b = new Builder()
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.11, z = i === 1 ? 0.09 : -0.04, h = 0.2 + i * 0.05
    b.add(new THREE.BoxGeometry(0.012, h, 0.012), 0x2a5a48, mat(x, h / 2, z), h * 0.5)
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2
      b.add(leafShape(0.028, 0.075), 0xffffff, mat(x, h, z, -a, 1, 1, 1, -0.45), h * 0.6)
    }
  }
  return b.done()
}

const WATER_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep, uSky, uSun, uSunDir;
varying vec3 vW;
void main() {
  vec2 p = vW.xz;
  vec3 n = normalize(vec3(
    sin(p.x * 7.0 + uTime * 1.6 + sin(p.y * 3.0)) * 0.07 + sin((p.x + p.y) * 13.0 - uTime * 2.3) * 0.04, 1.0,
    cos(p.y * 8.0 - uTime * 1.3 + sin(p.x * 4.0)) * 0.07 + sin((p.x - p.y) * 11.0 + uTime * 1.9) * 0.04));
  vec3 v = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 refl = reflect(-v, n);
  vec3 sky = uSky * (0.85 + 0.3 * smoothstep(-0.25, 0.3, sin(refl.x * 9.0 + refl.z * 6.0 + uTime * 0.4)));
  vec3 c = mix(uDeep, sky, clamp(0.18 + fr * 1.6, 0.0, 0.7));
  c += uSun * pow(max(dot(refl, normalize(uSunDir + vec3(0.0, 0.2, -1.2))), 0.0), 60.0) * 0.5;
  gl_FragColor = vec4(c, 1.0);
}`
const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
void main() { vUv = uv; vSeed = instanceMatrix[3].x + instanceMatrix[3].z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`
const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
void main() {
  float a = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x) * smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
  a *= 0.65 + 0.35 * sin(vUv.x * 17.0 + vSeed + uTime * 0.35);
  gl_FragColor = vec4(uColor * a * 0.09, 1.0);
}`

// ---------------------------------------------------------------- Texturen für Flecken und Leuchten
function glowTexture(): THREE.DataTexture {
  const n = 64, d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2, v = Math.pow(Math.max(0, 1 - r), 2.2) * 255
    d.set([255, 255, 255, v], (y * n + x) * 4)
  }
  const t = new THREE.DataTexture(d, n, n)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
/** 4 Kacheln nebeneinander: Brand, Reif, Risse, Raum */
function scorchTexture(): THREE.DataTexture {
  const n = 128, d = new Uint8Array(n * 4 * n * 4), r = rng(99)
  // verzweigte Risse als Streckenzüge
  const segs: [number, number, number, number, number][] = []
  const crack = (x: number, y: number, a: number, len: number, width: number) => {
    for (let l = 0; l < len; l += 0.11) {
      a += (r() - 0.5) * 1.1
      const nx = x + Math.cos(a) * 0.11, ny = y + Math.sin(a) * 0.11
      segs.push([x, y, nx, ny, width * (1 - (l / len) * 0.75)])
      x = nx; y = ny
      if (width > 0.018 && r() < 0.22) crack(x, y, a + (r() < 0.5 ? -1 : 1), (len - l) * 0.55, width * 0.55)
    }
  }
  for (let i = 0; i < 6; i++) crack(0, 0, (i / 6) * 6.283 + r() * 0.7, 0.5 + r() * 0.35, 0.034)
  const lineAt = (u: number, v: number) => {
    let best = 0
    for (const [x0, y0, x1, y1, wd] of segs) {
      const dx = x1 - x0, dy = y1 - y0
      const h = Math.max(0, Math.min(1, ((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy)))
      best = Math.max(best, 1 - Math.hypot(u - x0 - dx * h, v - y0 - dy * h) / wd)
    }
    return best
  }
  const noise = (x: number, y: number) => Math.sin(x * 13 + Math.sin(y * 17) * 2) * Math.sin(y * 11 + Math.sin(x * 7) * 2)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = ((x + 0.5) / n) * 2 - 1, v = ((y + 0.5) / n) * 2 - 1
    const rad = Math.hypot(u, v), nz = noise(u, v) * 0.6 + noise(u * 3.1, v * 2.7) * 0.4
    const edge = Math.max(0, 1 - rad), line = lineAt(u, v)
    for (let tile = 0; tile < 4; tile++) {
      let col: number[], a: number
      if (tile === 0) {
        a = Math.min(1, Math.max(0, (0.82 - rad + nz * 0.25) * 1.9)) * (0.7 + nz * 0.15)
        col = rad < 0.4 + nz * 0.12 ? [24, 15, 18] : [56, 32, 28]
        if (line > 0.45 && rad < 0.42) { col = [190, 80, 30]; a *= 0.8 }
      } else if (tile === 1) {
        a = Math.min(1, Math.max(0, (0.88 - rad + nz * 0.25) * 1.8)) * (0.42 + 0.25 * noise(u * 4, v * 4)) + line * 0.35 * edge
        col = [196, 232, 255]
      } else if (tile === 2) {
        a = line * 0.9 + Math.max(0, 0.4 - rad + nz * 0.1) * 0.8
        col = [34, 24, 30]
      } else {
        const ring = Math.max(0, 1 - Math.abs(rad - 0.68 - nz * 0.02) / 0.05)
        a = Math.max(ring * 0.75, line * 0.75, Math.max(0, 0.65 - rad + nz * 0.1))
        col = ring > 0.3 || line > 0.5 ? [170, 105, 245] : [40, 18, 64]
      }
      d.set([col[0], col[1], col[2], Math.min(1, a) * 255], (y * n * 4 + tile * n + x) * 4)
    }
  }
  const t = new THREE.DataTexture(d, n * 4, n)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// ---------------------------------------------------------------- Instanz-Sammler
interface Ref { batch: Batch; index: number }
/** Eine Sammlung gleicher Teile. Gezeichnet wird nur, was im Sichtfeld (mit Rand) liegt. */
class Batch {
  mesh!: THREE.InstancedMesh
  readonly matrices: THREE.Matrix4[] = []
  private colors: number[] = []
  private hidden = new Set<number>()
  private rgb = new Float32Array(0)
  private bounds = new Float32Array(0)
  /** Anteil der Instanzen, die gezeichnet werden (Bewuchs: thin) */
  detail = 1
  thin = false
  dirty = false
  constructor(readonly geo: THREE.BufferGeometry, readonly material: THREE.Material, readonly cast = true, readonly receive = true) {}
  add(m: THREE.Matrix4, color = 0xffffff, visible = true): Ref {
    const index = this.matrices.length
    this.matrices.push(m); this.colors.push(color)
    if (!visible) this.hidden.add(index)
    return { batch: this, index }
  }
  create(parent: THREE.Object3D): void {
    const n = this.matrices.length
    if (!n) { this.geo.dispose(); return }
    const m = new THREE.InstancedMesh(this.geo, this.material, n)
    this.geo.computeBoundingSphere()
    const s = this.geo.boundingSphere!
    this.rgb = new Float32Array(n * 3); this.bounds = new Float32Array(n * 4)
    this.matrices.forEach((mx, i) => {
      _c.set(this.colors[i]).toArray(this.rgb, i * 3)
      _v.copy(s.center).applyMatrix4(mx)
      this.bounds.set([_v.x, _v.y, _v.z, s.radius * mx.getMaxScaleOnAxis()], i * 4)
    })
    m.setColorAt(0, _c.set(0xffffff))
    m.count = 0
    m.castShadow = this.cast; m.receiveShadow = this.receive
    m.frustumCulled = false
    this.mesh = m
    parent.add(m)
  }
  show(index: number, on: boolean): void {
    if (on) this.hidden.delete(index)
    else this.hidden.add(index)
    this.dirty = true
  }
  cull(frustum: THREE.Frustum, margin: number): void {
    if (!this.mesh) return
    this.dirty = false
    const out = this.mesh.instanceMatrix.array as Float32Array, col = this.mesh.instanceColor!.array as Float32Array
    const limit = Math.ceil(this.matrices.length * this.detail), b = this.bounds
    let n = 0
    for (let i = 0; i < limit; i++) {
      if (this.hidden.has(i)) continue
      _sphere.center.set(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]); _sphere.radius = b[i * 4 + 3] + margin
      if (!frustum.intersectsSphere(_sphere)) continue
      this.matrices[i].toArray(out, n * 16)
      col[n * 3] = this.rgb[i * 3]; col[n * 3 + 1] = this.rgb[i * 3 + 1]; col[n * 3 + 2] = this.rgb[i * 3 + 2]
      n++
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

// ---------------------------------------------------------------- Punktlichter für Effekte
export class LightPool {
  private lights: THREE.PointLight[] = []
  private life: number[] = []
  private dur: number[] = []
  private peak: number[] = []
  constructor(private scene: THREE.Scene, n: number) { this.resize(n) }
  resize(n: number): void {
    while (this.lights.length > n) { const l = this.lights.pop()!; this.scene.remove(l); l.dispose() }
    while (this.lights.length < n) {
      const l = new THREE.PointLight(0xffffff, 0, 14, 1.6)
      this.scene.add(l); this.lights.push(l)
    }
    this.life.length = this.dur.length = this.peak.length = n
    this.life.fill(0); this.dur.fill(1); this.peak.fill(0)
  }
  /** kurzes Aufleuchten; ohne freies Licht wird das schwächste ersetzt */
  flashLight(x: number, y: number, z: number, color: number, intensity: number, dur: number): void {
    let best = -1, weakest = Infinity
    for (let i = 0; i < this.lights.length; i++) {
      const v = this.life[i] > 0 ? this.lights[i].intensity : 0
      if (v < weakest) { weakest = v; best = i }
    }
    if (best < 0 || weakest > intensity) return
    const l = this.lights[best]
    l.position.set(x, y, z); l.color.set(color); l.intensity = intensity
    this.life[best] = this.dur[best] = Math.max(0.01, dur); this.peak[best] = intensity
  }
  update(dt: number): void {
    for (let i = 0; i < this.lights.length; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      const k = Math.max(0, this.life[i] / this.dur[i])
      this.lights[i].intensity = this.peak[i] * k * k
    }
  }
}

// ---------------------------------------------------------------- Trümmer
class Debris {
  readonly mesh: THREE.InstancedMesh
  private max: number
  private d: Float32Array // x y z vx vy vz rx ry rz wx wz size life
  private next = 0
  constructor(geo: THREE.BufferGeometry, material: THREE.Material, max: number) {
    this.max = max
    this.d = new Float32Array(max * 13)
    this.mesh = new THREE.InstancedMesh(geo, material, max)
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, ZERO); this.mesh.setColorAt(i, _c.set(0xffffff)) }
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: number): void {
    const i = this.next; this.next = (this.next + 1) % this.max
    const d = this.d, o = i * 13
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz
    d[o + 6] = x * 3; d[o + 7] = z * 5; d[o + 8] = y * 7; d[o + 9] = vz * 2.5; d[o + 10] = -vx * 2.5
    d[o + 11] = size; d[o + 12] = life
    this.mesh.setColorAt(i, _c.set(color))
    this.mesh.instanceColor!.needsUpdate = true
  }
  update(dt: number, onGround: (x: number, z: number) => boolean): void {
    const d = this.d
    let dirty = false
    for (let i = 0; i < this.max; i++) {
      const o = i * 13
      if (d[o + 12] <= 0) continue
      d[o + 12] -= dt
      const size = d[o + 11], rest = size * 0.5
      const moving = d[o + 3] !== 0 || d[o + 4] !== 0 || d[o + 5] !== 0
      if (moving) {
        d[o + 4] -= 22 * dt
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt
        d[o + 6] += d[o + 9] * dt; d[o + 8] += d[o + 10] * dt
        if (d[o + 1] < rest && d[o + 1] > -0.6 && d[o + 4] < 0 && onGround(d[o], d[o + 2])) {
          d[o + 1] = rest
          d[o + 4] *= -0.32; d[o + 3] *= 0.55; d[o + 5] *= 0.55; d[o + 9] *= 0.4; d[o + 10] *= 0.4
          if (d[o + 4] < 1.2) {
            d[o + 4] = 0
            if (Math.abs(d[o + 3]) + Math.abs(d[o + 5]) < 0.6) {
              d[o + 3] = d[o + 5] = 0
              // flach hinlegen
              d[o + 6] = 0; d[o + 8] = 0
            }
          }
        }
        if (d[o + 1] < -25) d[o + 12] = 0
      } else if (d[o + 12] > 1) continue
      const k = d[o + 12] <= 0 ? 0 : Math.min(1, d[o + 12])
      _m.compose(_v.set(d[o], d[o + 1], d[o + 2]), _q.setFromEuler(_e.set(d[o + 6], d[o + 7], d[o + 8])), _s.setScalar(size * k))
      this.mesh.setMatrixAt(i, _m)
      dirty = true
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true
  }
}

// ---------------------------------------------------------------- Shader
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p; }`
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHorizon, uLow, uSun, uSunDir;
uniform float uStars;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(uHorizon, uTop, smoothstep(-0.02, 0.32, d.y));
    float s = max(0.0, dot(d, normalize(vec3(uSunDir.x, 0.12, -abs(uSunDir.z) - 0.6))));
  c += uSun * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.4);
  float band = sin(d.y * 60.0 + sin(d.x * 7.0) * 3.0 + sin(d.z * 11.0) * 2.0);
  c += uSun * smoothstep(0.55, 1.0, band) * 0.07 * smoothstep(0.02, 0.1, d.y) * (1.0 - smoothstep(0.15, 0.35, d.y));
  // ferne Wolkenbänke und Felstürme über dem Wolkenmeer
  float az = atan(d.x, -d.z);
  float bank = -0.07 + 0.035 * sin(az * 5.0 + 1.0) + 0.022 * sin(az * 13.0) + 0.012 * sin(az * 31.0 + 2.0);
  float peak = -0.1 + 0.19 * pow(max(0.0, sin(az * 3.0 + 0.6)), 22.0) + 0.13 * pow(max(0.0, sin(az * 7.0 + 2.6)), 34.0) + 0.008 * sin(az * 90.0) + 0.014 * sin(az * 41.0);
  vec3 rockCol = mix(mix(uTop, uHorizon, 0.4), uHorizon, smoothstep(0.07, -0.08, d.y + 0.012 * sin(az * 57.0 + d.y * 90.0)));
  c = mix(c, rockCol, (1.0 - smoothstep(peak - 0.004, peak + 0.004, d.y)) * 0.85);
  c = mix(c, mix(uHorizon, uLow, 0.35) * (1.0 + 0.25 * smoothstep(bank - 0.035, bank, d.y)), 1.0 - smoothstep(bank - 0.006, bank + 0.006, d.y));
  c = mix(c, uLow, smoothstep(0.1, 0.45, -d.y));
  if (uStars > 0.0 && d.y > 0.0) {
    vec3 cell = floor(d * 90.0);
    float h = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5453);
    c += vec3(0.8, 0.85, 1.0) * step(0.975, h) * smoothstep(0.55, 0.1, length(fract(d * 90.0) - 0.5)) * (h - 0.96) * 60.0 * uStars * smoothstep(0.02, 0.2, d.y);
    vec3 moon = normalize(vec3(-0.35, 0.22, -0.9));
    float m = dot(d, moon);
    c += vec3(1.5, 1.6, 1.9) * smoothstep(0.9990, 0.9993, m) * step(0.5, uStars) + vec3(0.2, 0.25, 0.5) * pow(max(m, 0.0), 60.0) * uStars;
  }
  gl_FragColor = vec4(c, 1.0);
}`
const CLOUD_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const CLOUD_FRAG = /* glsl */ `
uniform vec3 uLit, uShade, uFar;
uniform float uTime, uSolid, uScale, uEdge;
uniform vec2 uCenter;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += noise(p) * a; p = p * 2.03 + 17.3; a *= 0.5; } return s; }
void main() {
  vec2 p = vW.xz * uScale + vec2(uTime * 0.012, uTime * 0.004);
  float n = fbm(p + fbm(p * 1.7) * 0.8);
  float lit = clamp((n - fbm(p + vec2(-0.16, 0.08) + fbm(p * 1.7) * 0.8)) * 3.5 + 0.45, 0.0, 1.0);
  float cloud = smoothstep(uEdge, uEdge + 0.16, n);
  vec3 c = mix(uShade, uLit, lit);
  float far = smoothstep(30.0, 150.0, length(vW.xz - uCenter));
  gl_FragColor = vec4(mix(c, uFar, far), cloud * uSolid * (1.0 - far));
}`

const PETAL_VERT = /* glsl */ `
attribute vec4 seed;
uniform float uTime, uFall, uSize;
uniform vec3 uCenter;
varying float vShade;
void main() {
  float t = uTime * (0.6 + seed.w * 0.5);
  vec3 box = vec3(44.0, 9.0, 34.0);
  vec3 p = seed.xyz * box + vec3(t * 1.1 + sin(t * 1.3 + seed.w * 20.0) * 0.6, t * uFall, t * 0.35 + cos(t * 1.7 + seed.x * 30.0) * 0.5);
  p.xz = mod(p.xz - uCenter.xz + box.xz * 0.5, box.xz) - box.xz * 0.5 + uCenter.xz;
  p.y = mod(p.y, box.y);
  float a = t * 2.3 + seed.w * 40.0, b = t * 1.7 + seed.y * 40.0;
  vec3 v = position * uSize;
  v.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * v.yz;
  v.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * v.xz;
  vShade = 0.75 + 0.35 * abs(sin(a));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + v, 1.0);
}`
const PETAL_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vShade;
void main() { gl_FragColor = vec4(uColor * vShade, 1.0); }`

const SCORCH_VERT = /* glsl */ `
attribute vec2 info;
varying vec2 vUv;
varying float vA;
void main() {
  vUv = vec2((uv.x + info.x) * 0.25, uv.y);
  vA = info.y;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`
const SCORCH_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying float vA;
void main() { vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * 0.9, c.a * vA); }`

interface PatchOpts {
  world?: number; sway?: boolean; floor?: boolean; glow?: number
  /** vor dem Helden: 'kappen' drückt Höhen zusammen, 'weg' blendet aus */
  fade?: 'kappen' | 'weg'
  /** Gegenlicht-Schein */
  sss?: number
  /** Gebrauchsspuren auf Mauern */
  wear?: boolean
  /** sway = Ringnummer (dreht) bzw. Schwebehöhe (schwebt) */
  spin?: boolean; bob?: boolean
}

// ---------------------------------------------------------------- Umgebung
export class Environment {
  readonly lights: LightPool
  private theme: Theme = THEMES.abendgarten
  private quality: Quality
  private root = new THREE.Group()
  private sun = new THREE.DirectionalLight()
  private fill = new THREE.DirectionalLight()
  private hemi = new THREE.HemisphereLight()
  private sky: THREE.Mesh | null = null
  private clouds: THREE.ShaderMaterial[] = []
  private cloudMeshes: THREE.Mesh[] = []
  private petalsAir: THREE.Mesh | null = null
  private batches: Batch[] = []
  private cullPos = new THREE.Vector3(1e9, 0, 0)
  private cullDir = new THREE.Vector3()
  private cullDirty = true
  private beams: THREE.Object3D | null = null
  private debrisStone: Debris | null = null
  private debrisTile: Debris | null = null
  private scorchMesh: THREE.InstancedMesh | null = null
  private scorchInfo = new Float32Array(64 * 2)
  private scorchNext = 0
  private themeId: ThemeId = 'abendgarten'
  private kit = new Uint8Array(0)
  private w = 0
  private h = 0
  private cells = new Uint8Array(0)
  private cellRefs: Ref[][] = []
  private armRefs: Ref[][] = []
  private stumpRefs: Ref[] = []
  private rubbleRefs: Ref[][] = []
  private floorAo: THREE.DataTexture | null = null
  private zones: THREE.DataTexture | null = null
  private aoDirty = false
  private rand = rng(1)
  private push8 = Array.from({ length: PUSHES }, () => new THREE.Vector4(0, 0, 1, 0))
  private pushNext = 0
  private u = {
    uTime: { value: 0 },
    uPush: { value: [] as THREE.Vector4[] },
    uFocus: { value: new THREE.Vector3(0, 0, -1) },
    uAspect: { value: 16 / 9 },
    uOval: { value: new THREE.Vector2(0.22, 0.29) },
    /** Fokus am Boden (x, z) und Richtung zur Kamera (x, z) */
    uFocusW: { value: new THREE.Vector4(0, 0, 0, 1) },
    uFloorAo: { value: null as THREE.Texture | null },
    uMapSize: { value: new THREE.Vector2(1, 1) },
    uAbyss: { value: new THREE.Color() },
    uDetailTex: { value: null as THREE.Texture | null },
    uWear: { value: null as THREE.Texture | null },
    uBounce: { value: new THREE.Color() },
    uShaft: { value: new THREE.Color() },
    uMoss: { value: new THREE.Color() },
    uInlay: { value: new THREE.Color() },
    uCons: { value: 0 },
    uZones: { value: null as THREE.Texture | null },
    uWood: { value: null as THREE.Texture | null },
    uGround: { value: null as THREE.Texture | null },
    uPath: { value: new THREE.Color() },
    uBed: { value: new THREE.Color() },
    uPlank: { value: new THREE.Color() },
    uMosaicA: { value: new THREE.Color() },
    uMosaicB: { value: new THREE.Color() },
    /** Mosaike in Kammermitten: x, z, Radius */
    uMed: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uSunView: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
  }
  private onGround = (x: number, z: number): boolean => this.cellAt(Math.floor(x / CELL), Math.floor(z / CELL)) !== VOID

  constructor(private scene: THREE.Scene, quality: Quality) {
    this.quality = quality
    this.u.uPush.value = this.push8
    this.scene.add(this.root, this.sun, this.sun.target, this.fill, this.fill.target, this.hemi)
    this.sun.castShadow = true
    const c = this.sun.shadow.camera
    c.left = c.bottom = -SHADOW_HALF; c.right = c.top = SHADOW_HALF; c.near = 1; c.far = 110
    c.updateProjectionMatrix()
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.035
    this.sun.shadow.radius = 3
    this.lights = new LightPool(scene, LIGHTS[quality])
    this.applyShadowQuality()
    this.applyTheme()
  }

  get grade(): Grade { return this.theme.grade }

  private applyTheme(): void {
    const t = this.theme
    this.sun.color.set(t.sun); this.sun.intensity = t.sunIntensity
    this.fill.color.set(t.fill); this.fill.intensity = t.fillIntensity
    this.fill.position.set(14, 10, -6)
    this.hemi.color.set(t.hemiSky); this.hemi.groundColor.set(t.hemiGround); this.hemi.intensity = t.hemiIntensity
    this.scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar)
    this.scene.background = new THREE.Color(t.skyLow)
    this.u.uAbyss.value.set(t.land.haze)
    this.u.uBounce.value.set(t.bounce)
    this.u.uMoss.value.set(t.moss)
    this.u.uInlay.value.set(t.inlay)
    this.u.uCons.value = t === THEMES.abendgarten ? 0 : 1
    this.u.uSunCol.value.set(t.sun)
    this.u.uPath.value.set(t.path); this.u.uBed.value.set(t.bed); this.u.uPlank.value.set(t.plank)
    this.u.uMosaicA.value.set(t.mosaicA); this.u.uMosaicB.value.set(t.mosaicB)
  }

  private applyShadowQuality(): void {
    const s = SHADOW_SIZE[this.quality]
    if (this.sun.shadow.mapSize.x === s) return
    this.sun.shadow.mapSize.set(s, s)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map = null
  }

  setQuality(q: Quality): void {
    this.quality = q
    this.applyShadowQuality()
    this.lights.resize(LIGHTS[q])
    this.applyDetail()
  }

  private applyDetail(): void {
    const k = DETAIL[this.quality]
    for (const b of this.batches) if (b.thin) b.detail = k
    this.cullDirty = true
    const q = this.quality !== 'niedrig'
    this.u.uShaft.value.set(this.theme.shafts).multiplyScalar(q ? 0.13 : 0)
    if (this.beams) this.beams.visible = q
    if (this.petalsAir) (this.petalsAir.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(200 * k)
    for (const c of this.cloudMeshes) if (c.userData.wisp) c.visible = this.quality !== 'niedrig'
    // Landschaft: auf niedrig ohne Furchen und Wasserglitzer
    this.root.traverse((o) => { const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.uDetail; if (u) u.value = q ? 1 : 0 })
  }

  /** Material-Erweiterung: Welt-UV, Wind, Kappen vor dem Helden, Gebrauchsspuren, Aufhelllicht, Abgrund-Dunst. */
  private patch<T extends THREE.Material>(m: T, o: PatchOpts): T {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u)
      let v = s.vertexShader, f = s.fragmentShader
      v = v.replace('#include <common>', `#include <common>
varying vec3 vEnvW, vEnvN;
varying float vHide;
uniform float uTime;
uniform vec4 uPush[${PUSHES}];
uniform vec3 uFocus;
uniform vec4 uFocusW;
${o.sway || o.spin || o.bob ? 'attribute float sway;' : ''}`)
      if (o.world) {
        v = v.replace('#include <uv_vertex>', `#include <uv_vertex>
{
  vec4 q = vec4(position, 1.0); vec3 qn = normal;
  #ifdef USE_INSTANCING
  q = instanceMatrix * q; qn = mat3(instanceMatrix) * qn;
  #endif
  q = modelMatrix * q; qn = abs(normalize(mat3(modelMatrix) * qn));
  vec2 wuv = qn.y > 0.6 ? q.xz : (qn.x > qn.z ? q.zy : q.xy);
  wuv *= ${o.world.toFixed(5)};
  #ifdef USE_MAP
  vMapUv = wuv;
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv = wuv;
  #endif
  #ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = wuv;
  #endif
}`)
      }
      if (o.spin) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
if (sway > 0.5) {
  float a = uTime * (0.5 - sway * 0.11) * (sway > 1.5 && sway < 2.5 ? -1.0 : 1.0);
  vec3 q = transformed - vec3(0.0, 1.95, 0.0);
  mat2 m2 = mat2(cos(a), sin(a), -sin(a), cos(a));
  if (sway < 1.5) q.xz = m2 * q.xz; else if (sway < 2.5) { q.xz = m2 * q.xz; } else q.yz = m2 * q.yz;
  transformed = q + vec3(0.0, 1.95, 0.0);
}`)
      v = v.replace('#include <project_vertex>', `vec4 wPos = vec4(transformed, 1.0);
vec3 wN = objectNormal;
#ifdef USE_INSTANCING
wPos = instanceMatrix * wPos;
wN = mat3(instanceMatrix) * wN;
#endif
wPos = modelMatrix * wPos;
vEnvN = normalize(mat3(modelMatrix) * wN);
${o.bob ? 'wPos.y += sin(uTime * 1.4 + sway * 9.0 + wPos.x) * 0.09 * step(0.01, sway);' : ''}
${o.sway ? `if (sway > 0.0) {
  float ph = wPos.x * 0.7 + wPos.z * 0.9;
  vec2 wind = vec2(sin(uTime * 1.7 + ph) + 0.5 * sin(uTime * 3.9 + ph * 2.3), 0.6 * cos(uTime * 1.3 + ph * 1.2)) * 0.06;
  for (int i = 0; i < ${PUSHES}; i++) {
    vec2 d = wPos.xz - uPush[i].xy;
    float dist = length(d);
    float k = uPush[i].w * (1.0 - smoothstep(uPush[i].z * 0.4, uPush[i].z, dist));
    wind += d / max(dist, 0.05) * k * (0.8 + 0.2 * sin(uTime * 19.0 + ph * 3.0));
  }
  wPos.xz += wind * sway;
  wPos.y -= min(length(wind), 0.8) * sway * 0.3;
}` : ''}
vHide = 0.0;
${o.fade ? `if (uFocus.z > 0.0) {
  // was zur Kamera hin vor dem Helden steht
  vec2 rel = wPos.xz - uFocusW.xy;
  float fw = dot(rel, uFocusW.zw), lat = abs(rel.x * uFocusW.w - rel.y * uFocusW.z);
  float k = smoothstep(0.2, 0.9, fw) * (1.0 - smoothstep(4.2, 5.6, fw)) * (1.0 - smoothstep(2.6, 4.2, lat));
  ${o.fade === 'kappen' ? 'if (wPos.y > 0.65) wPos.y = 0.65 + (wPos.y - 0.65) * (1.0 - k * 0.98);' : 'vHide = k;'}
}` : ''}
vEnvW = wPos.xyz;
vec4 mvPosition = viewMatrix * wPos;
gl_Position = projectionMatrix * mvPosition;`)
      f = f.replace('#include <common>', `#include <common>
varying vec3 vEnvW, vEnvN;
varying float vHide;
uniform float uTime, uCons;
uniform vec3 uAbyss, uBounce, uShaft, uMoss, uInlay, uSunView, uSunCol;
uniform sampler2D uWear;
${o.floor ? `uniform sampler2D uFloorAo, uDetailTex, uZones, uWood, uGround;
uniform vec2 uMapSize;
uniform vec3 uPath, uBed, uPlank, uMosaicA, uMosaicB, uMed[8];
vec2 envHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float envSeg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }` : ''}`)
      if (o.fade === 'weg') f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vHide > 0.5 && vEnvW.y > 0.9) discard;`)
      if (o.wear) f = f.replace('#include <color_fragment>', `#include <color_fragment>
{
  vec4 wr = texture2D(uWear, vec2(vEnvW.x + vEnvW.z, vEnvW.y + (vEnvW.x - vEnvW.z) * step(0.7, abs(vEnvN.y))) / 6.0);
  vec3 an = abs(vEnvN);
  float top = step(0.8, vEnvN.y);
  // Risse und Flecken
  diffuseColor.rgb *= 1.0 - wr.r * 0.6;
  diffuseColor.rgb *= 1.0 - wr.g * 0.22 * (1.0 - top);
  // abgenutzte, helle Kanten an den Fasen
  float edge = smoothstep(0.08, 0.2, 1.0 - max(an.x, max(an.y, an.z)));
  diffuseColor.rgb *= 1.0 + edge * (0.15 + wr.a * 0.45);
  // Schmutz am Fuß, Moos unten und auf den Kronen
  diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.0, 0.75, vEnvW.y + (wr.b - 0.5) * 0.7));
  float low = 1.0 - smoothstep(0.1, 0.7, vEnvW.y);
  float moss = smoothstep(0.56, 0.7, wr.b + low * 0.16 + top * 0.04) * max(low, top);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (0.55 + wr.a * 0.9), moss * 0.85);
}`)
      if (o.floor) f = f.replace('#include <color_fragment>', `#include <color_fragment>
float envInlay = 0.0;
{
  // großflächige Variation gegen Wiederholung
  float macro = clamp((texture2D(uDetailTex, vEnvW.xz / 47.0).g - 0.6) * 2.5, -0.5, 0.5);
  float macro2 = clamp(texture2D(uDetailTex, vEnvW.xz / 19.0 + 0.37).g - 0.6, -0.3, 0.3);
  diffuseColor.rgb *= 1.0 + macro * 0.2 + macro2 * 0.18;
  diffuseColor.rgb *= mix(vec3(0.95, 0.98, 1.06), vec3(1.05, 0.99, 0.93), smoothstep(-0.25, 0.25, macro));
  vec2 pw = vEnvW.xz;
  vec4 zone = texture2D(uZones, pw / uMapSize);
  vec4 wob = texture2D(uWear, pw / 4.3);
  float wear = mix(smoothstep(0.35, 0.6, texture2D(uDetailTex, pw / 9.0).g), 1.0, uCons);
  // Wege: helle, kleinere Platten mit dunklem Saum
  float path = zone.r;
  diffuseColor.rgb = mix(diffuseColor.rgb, uPath * texture2D(uGround, vec2(pw.x, -pw.y) / 3.4).rgb * 0.9, smoothstep(0.45, 0.55, path));
  diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.2, 0.42, path) * (1.0 - smoothstep(0.58, 0.8, path));
  // Mosaikstreifen in Durchgängen
  {
    float m = zone.a;
    vec2 q = vec2(pw.x + pw.y, pw.x - pw.y) * 1.25;
    vec2 cell = floor(q), f = abs(fract(q) - 0.5);
    vec3 col = mod(cell.x + cell.y, 2.0) < 0.5 ? uMosaicA : uMosaicB;
    col *= (0.8 + wob.a * 0.4) * (1.0 - 0.35 * smoothstep(0.4, 0.47, max(f.x, f.y)));
    diffuseColor.rgb = mix(diffuseColor.rgb, col * (0.5 + dot(diffuseColor.rgb, vec3(1.0))), smoothstep(0.55, 0.65, m) * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInlay * 0.4, smoothstep(0.25, 0.4, m) * (1.0 - smoothstep(0.55, 0.65, m)) * 0.7);
  }
  // große Mosaike in den Kammermitten
  float ringL = 0.0;
  for (int i = 0; i < 8; i++) {
    float R = uMed[i].z;
    if (R <= 0.0) continue;
    vec2 c = pw - uMed[i].xy;
    float r = length(c) / R;
    if (r > 1.08) continue;
    float a = atan(c.y, c.x);
    float petal = 0.34 + 0.3 * pow(abs(cos(a * 4.0)), 3.0);
    vec3 col = r < 0.16 ? uMosaicB : r < petal ? uMosaicA : r < 0.78 ? uPath * 0.55 : mix(uMosaicB, uMosaicA, step(0.5, fract(a * 16.0 / 6.2832)));
    col *= 0.85 + wob.a * 0.3;
    float inside = 1.0 - smoothstep(0.99, 1.02, r);
    diffuseColor.rgb = mix(diffuseColor.rgb, col * (0.55 + dot(diffuseColor.rgb, vec3(1.1))), inside * (0.3 + 0.2 * wear));
    float lines = min(min(abs(r - 1.0), abs(r - 0.78)) - 0.012, min(abs(r - petal) - 0.008, abs(r - 0.16) - 0.01)) * R;
    ringL = max(ringL, 1.0 - smoothstep(0.02, 0.09, lines));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uInlay * 0.7, ringL * wear);
  // Holzstege an den offenen Kanten
  {
    float k = smoothstep(0.45, 0.55, zone.b + (wob.b - 0.5) * 0.1);
    float board = floor(pw.y / 0.4);
    float along = pw.x / 2.6 + board * 0.37;
    vec3 wd = uPlank * texture2D(uWood, vec2(pw.x / 1.6 + board * 0.37, pw.y / 1.6)).rgb * (0.85 + 0.3 * fract(sin(board * 12.9) * 43.7 + floor(along) * 0.61));
    float gap = max(1.0 - smoothstep(0.03, 0.07, abs(fract(pw.y / 0.4) - 0.5) * -1.0 + 0.5), 1.0 - smoothstep(0.006, 0.016, abs(fract(along) - 0.5)));
    diffuseColor.rgb = mix(diffuseColor.rgb, wd * (1.0 - gap * 0.7), k);
  }
  // Beete mit Steinrand
  {
    float g = zone.g + (wob.b - 0.5) * 0.45;
    vec4 wr3 = texture2D(uWear, pw / 2.6 + 0.21);
    vec3 soil = uBed * (0.45 + wr3.b * 0.8 + (wr3.a - 0.5) * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, soil, smoothstep(0.46, 0.56, g));
    float rim = smoothstep(0.26, 0.34, g) * (1.0 - smoothstep(0.46, 0.54, g));
    diffuseColor.rgb = mix(diffuseColor.rgb, uPath * (0.2 + 0.2 * step(0.3, wr3.a)), rim * 0.75 * step(0.04, zone.g));
  }
  if (uCons > 0.5) {
    // eingelegte Sternbilder
    vec2 g = vEnvW.xz / 7.0, id = floor(g), q = (g - id) * 7.0;
    vec2 p0 = 1.6 + envHash(id) * 1.4, p1 = vec2(3.3, 1.5) + envHash(id + 7.0) * 1.4;
    vec2 p2 = vec2(3.4, 3.3) + envHash(id + 13.0) * 1.8, p3 = vec2(1.6, 3.5) + envHash(id + 29.0) * 1.6;
    float line = min(min(envSeg(q, p0, p1), envSeg(q, p1, p2)), envHash(id + 3.0).x > 0.5 ? envSeg(q, p2, p3) : envSeg(q, p1, p3));
    float dots = 9.0;
    vec2 ps[4] = vec2[4](p0, p1, p2, p3);
    for (int i = 0; i < 4; i++) { vec2 d = abs(q - ps[i]); dots = min(dots, pow(sqrt(d.x) + sqrt(d.y), 2.0) * 0.6); }
    float l = 1.0 - smoothstep(0.012, 0.035, line);
    float s = 1.0 - smoothstep(0.1, 0.17, dots);
    envInlay = max(l * 0.3, s) * step(0.3, envHash(id + 41.0).x);
    // kleine Einzelsterne dazwischen
    vec2 g2 = vEnvW.xz / 2.3, id2 = floor(g2), q2 = abs((g2 - id2 - 0.2 - 0.6 * envHash(id2 + 5.0)) * 2.3);
    float tiny = (1.0 - smoothstep(0.03, 0.08, sqrt(q2.x * q2.y) + (q2.x + q2.y) * 0.3)) * step(0.55, envHash(id2).y);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInlay * 0.8, max(envInlay, tiny * 0.7));
  }
  // Risse, Flecken und Moos (am stärksten in den Winkeln an Mauern)
  float ao = texture2D(uFloorAo, vEnvW.xz / uMapSize).r;
  vec4 wr = texture2D(uWear, vEnvW.xz / 13.0);
  vec4 wr2 = texture2D(uWear, vec2(-vEnvW.z, vEnvW.x) / 31.0 + 0.43);
  diffuseColor.rgb *= 1.0 - wr.r * 0.55 * smoothstep(0.3, 0.6, wr2.b);
  diffuseColor.rgb *= 1.0 - wr2.g * 0.16;
  float nearW = smoothstep(0.02, 0.35, 1.0 - ao);
  float moss = smoothstep(0.5, 0.68, wr.b + nearW * 0.22 - 0.07) * max(nearW, smoothstep(0.62, 0.8, wr2.b) * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (0.5 + wr.a), moss * 0.8 * (1.0 - zone.b));
  // Kontaktschatten an Mauern und Dingen
  diffuseColor.rgb *= mix(vec3(0.38, 0.34, 0.5), vec3(1.0), ao);
}`)
      f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
// farbiges Aufhelllicht vom Boden (billige Näherung indirekten Lichts)
reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (0.55 - 0.45 * vEnvN.y) * exp(-max(vEnvW.y, 0.0) * 0.4) * 0.55;`)
      f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${o.glow ? `totalEmissiveRadiance += diffuseColor.rgb * ${o.glow.toFixed(3)};` : ''}
${o.sss ? `{
  float through = max(0.0, -dot(normal, uSunView));
  float fr = 1.0 - abs(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += diffuseColor.rgb * (uSunCol * through * 0.45 + (uSunCol * 0.4 + 0.5) * fr * fr) * ${o.sss.toFixed(3)};
}` : ''}
${o.floor ? 'totalEmissiveRadiance += uInlay * envInlay * 0.12;' : ''}
{
  // sanfte Lichtbahnen auf der Umgebung (nie auf Figuren)
  float q = vEnvW.x * 0.55 + vEnvW.z * 0.85 + vEnvW.y * 0.7;
  float band = sin(q * 0.42 + uTime * 0.11) * 0.6 + sin(q * 1.13 - uTime * 0.07 + 1.7) * 0.4;
  totalEmissiveRadiance += uShaft * smoothstep(0.45, 0.95, band) * (diffuseColor.rgb * 0.5 + 0.06);
}`)
      // Tiefe unter dem Turm versinkt im Dunst
      f = f.replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb, uAbyss, smoothstep(0.5, 13.0, -vEnvW.y) * 0.9);`)
      s.vertexShader = v; s.fragmentShader = f
    }
    m.customProgramCacheKey = () => `env|${JSON.stringify(o)}`
    return m
  }

  private surface(kind: MaterialKind, o: PatchOpts, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return this.patch(createMaterial(kind, params), { world: 1 / TILE_METERS[kind], wear: kind === 'stein', ...o })
  }
  private plain(o: PatchOpts, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return this.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...params }), o)
  }

  private cellAt(cx: number, cz: number): number {
    return cx < 0 || cz < 0 || cx >= this.w || cz >= this.h ? VOID : this.cells[cz * this.w + cx]
  }

  build(grid: Grid, theme: ThemeId, seed: number, floor = 1): void {
    this.clear()
    this.themeId = theme
    this.theme = THEMES[theme]
    this.applyTheme()
    const w = this.w = grid.w, h = this.h = grid.h
    this.cells = Uint8Array.from(grid.cells)
    const r = this.rand = rng(seed * 2654435761 + 7)
    this.cellRefs = Array.from({ length: w * h }, () => [])
    this.armRefs = Array.from({ length: w * h * 4 }, () => [])
    this.stumpRefs = []; this.rubbleRefs = []
    this.u.uMapSize.value.set(w * CELL, h * CELL)
    this.u.uDetailTex.value = textureSet('stein').map
    this.u.uWear.value = wearTexture()
    this.u.uWood.value = textureSet('holz').map
    this.u.uGround.value = textureSet('pflaster').map
    // Bereich je Zelle: 0 Garten, 1 Sternwarte; nachts beides gemischt
    this.kit = new Uint8Array(w * h)
    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
      this.kit[cz * w + cx] = theme === 'abendgarten' ? 0 : theme === 'sternwarte' ? 1 : rng(seed + ((cx / 8) | 0) * 131 + ((cz / 7) | 0) * 977)() < 0.5 ? 1 : 0
    }
    const night = theme === 'nacht'

    // ---- Materialien
    const stone = this.surface('stein', { fade: 'kappen' })
    const edge = this.surface('stein', {})
    const stoneLow = this.surface('stein', {})
    const wood = this.surface('holz', { fade: 'kappen' })
    const woodLow = this.surface('holz', {})
    const roofUv = this.patch(createMaterial('ziegel', { side: THREE.DoubleSide }), { fade: 'kappen' })
    const metal = this.surface('bronze', { fade: 'kappen' }, { roughness: 0.75, emissive: 0x2a1606 })
    const brass = this.plain({ fade: 'kappen', sss: 0.04 }, { metalness: 0.55, roughness: 0.38, emissive: 0x241404 })
    const brassSpin = this.plain({ fade: 'kappen', spin: true }, { metalness: 0.55, roughness: 0.34, emissive: 0x2e1a06 })
    const paper = this.plain({ fade: 'kappen', glow: night ? 2.6 : 2.2, sss: 0.6 }, { color: 0xffa050 })
    const flame = this.plain({ fade: 'weg', glow: 4 }, { color: 0xffa848 })
    const window_ = this.plain({ fade: 'kappen', glow: 0.95 }, { color: 0xff9448 })
    const glass = this.plain({ fade: 'kappen', glow: night ? 1.25 : 0.7, sss: 0.5 }, { roughness: 0.2 })
    const crystal = this.plain({ fade: 'kappen', glow: 0.55, sss: 1.1 }, { roughness: 0.18, metalness: 0.1, flatShading: true })
    const floating = this.plain({ fade: 'weg', glow: 0.8, sss: 1.0, bob: true }, { roughness: 0.2, flatShading: true })
    const shard = this.plain({ glow: 0.45, sss: 0.8 }, { roughness: 0.25, flatShading: true })
    const porcelain = this.plain({ fade: 'kappen', glow: 0.04 }, { roughness: 0.45 })
    const leaves = this.plain({ fade: 'weg', sway: true, sss: 0.45 }, { side: THREE.DoubleSide, roughness: 0.9 })
    const blossoms = this.plain({ fade: 'weg', sway: true, glow: 0.12, sss: 0.5 }, { side: THREE.DoubleSide, roughness: 0.85 })
    const grass = this.plain({ sway: true, glow: 0.04, sss: 0.35 }, { side: THREE.DoubleSide, roughness: 0.95 })
    const cloth = this.plain({ fade: 'weg', sway: true, glow: 0.04, sss: 0.35 }, { side: THREE.DoubleSide, roughness: 0.95 })
    const earth = this.surface('moos', { fade: 'kappen' })
    const water = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT, fragmentShader: WATER_FRAG,
      uniforms: {
        uTime: this.u.uTime, uSun: { value: new THREE.Color(this.theme.sun) }, uSunDir: { value: new THREE.Vector3(...this.theme.sunDir) },
        uDeep: { value: new THREE.Color(theme === 'abendgarten' ? 0x1c3050 : 0x0c1038) },
        uSky: { value: new THREE.Color(theme === 'abendgarten' ? 0xc08090 : theme === 'nacht' ? 0x4a60c0 : 0x8a7ae0) },
      },
    })

    // ---- Instanz-Sammlungen
    const batches = this.batches
    const B = (geo: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true) => { const b = new Batch(geo, m, cast, receive); batches.push(b); return b }
    const geoR = rng(seed + 1234)
    // Garten
    const arms = [B(armStone('glatt', geoR), stone), B(armStone('fenster', geoR), stone), B(armStone('bruch', geoR), stone)]
    const armW = B(armWood(), wood, false), armR = B(armRoof(), roofUv)
    const lat = lattice()
    const latW = B(lat.wood, wood, false), latG = B(lat.glow, window_, false, false)
    const pStone = B(postStone(geoR), stone), pWood = B(postWood(), wood, false), pRoof = B(postRoof(), roofUv)
    const vine = B(vines(geoR), leaves, false), flag = B(banner(), cloth)
    const colS = B(pillarStone(), stone), colW = B(pillarWood(), wood), colT = B(pillarTrim(), metal, false), colR = B(pillarRoof(), roofUv), colL = B(pillarLamp(), paper, false, false)
    const lg = lanternStone(geoR)
    const lanS = B(lg.stone, stone), lanG = B(lg.glow, paper, false, false)
    const plant = B(planter(geoR), stone, false), dirt = B(soil(), earth, false)
    const tree = cherryTree(geoR)
    const trunk = B(tree.wood, wood)
    const clump = B(blossomClump(geoR), blossoms)
    const vs = vaseSet(geoR)
    const vaseS = B(vs.stone, stone, false), vaseM = B(vs.metal, metal), vaseW = B(vs.wood, wood, false)
    const gb = basin(geoR, false), ob = basin(geoR, true)
    const pondS = B(gb.stone, stone, false), pondW = B(gb.water, water, false, false), pondE = B(gb.extra, porcelain, false)
    // Sternwarte
    const oa = [armObs('glatt', geoR), armObs('fenster', geoR), armObs('bruch', geoR)]
    const oArm = oa.map((a) => B(a.stone, stone)), oBrass = oa.map((a) => B(a.brass, brass, false))
    const oGlass = oa.map((a) => (a.glass ? B(a.glass, glass, false, false) : null))
    const op = postObs(), opS = B(op.stone, stone), opB = B(op.brass, brass)
    const oc = pillarObs(), ocS = B(oc.stone, stone), ocB = B(oc.brass, brass), ocK = B(oc.crystal, crystal)
    const am = armillary(), amS = B(am.stone, stone, false), amR = B(am.rings, brassSpin), amO = B(am.orb, paper, false, false)
    const tel = telescope(), teS = B(tel.stone, stone, false), teB = B(tel.brass, brass), teL = B(tel.lens, glass, false, false)
    const gl = globe(geoR), glS = B(gl.stone, stone, false), glB = B(gl.brass, brass, false), glK = B(gl.ball, porcelain)
    const cd = candelabra(), cdB = B(cd.brass, brass), cdW = B(cd.wax, porcelain, false), cdF = B(cd.flame, flame, false, false)
    const fl = floaters(geoR), flS = B(fl.stone, stone, false), flK = B(fl.crystal, floating)
    const obS = B(ob.stone, stone, false), obW = B(ob.water, water, false, false), obE = B(ob.extra, brass, false)
    // Gemeinsames
    const eS = B(edgeStone(geoR), edge, false), eW = B(edgeWood(), woodLow, false), curbB = B(curb(geoR), stoneLow)
    const stumps = B(stump(geoR), stone), rubbles = B(rubble(geoR), stoneLow)
    const hole = this.patch(createMaterial('stein', { color: 0x5c463e, polygonOffset: true, polygonOffsetFactor: -1 }), { world: 0.5 })
    const wrecks = [0, 1].map(() => {
      const k = wreck(geoR)
      return [B(k.earth, hole, false), B(k.slabs, stoneLow, false), B(k.stone, stoneLow), B(k.tiles, roofUv, false), B(k.beam, woodLow, false)]
    })

    const glows: THREE.Matrix4[] = [], glowColor: number[] = []
    const glowOwner: number[] = []
    const addGlow = (cell: number, x: number, z: number, size: number, color = 0xff8a3a) => { glows.push(mat(x, 0.02, z, 0, size, 1, size)); glowColor.push(color); glowOwner.push(cell) }
    const treeSpots: [number, number][] = []
    const tone = () => _c.setHSL(0.07 + r() * 0.05, 0.12, 0.88 + r() * 0.12).getHex()
    // kühle Tönung für gemeinsame Teile in der Sternwarte
    const tint = (i: number) => (this.kit[i] ? _c.setRGB(0.5 + r() * 0.06, 0.55, 0.9).getHex() : tone())

    const connects = (t: number) => t === WALL || t === PILLAR
    let decoCount = 0

    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
      const i = cz * w + cx, t = this.cells[i], obs = this.kit[i] === 1
      const x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL
      const refs = this.cellRefs[i]
      const at = (b: Batch, m: THREE.Matrix4, color?: number) => refs.push(b.add(m, color))

      if (t !== VOID) {
        for (let d = 0; d < 4; d++) {
          if (this.cellAt(cx + DX[d], cz + DZ[d]) !== VOID) continue
          const m = mat(x, 0, z, (-d * Math.PI) / 2), c = tint(i)
          eS.add(m, c)
          if (!obs) eW.add(m)
          if (t === FLOOR) curbB.add(m, c)
          // Außenecke schließen
          const e = (d + 1) & 3
          if (this.cellAt(cx + DX[e], cz + DZ[e]) === VOID) {
            const kx = x + (DX[d] + DX[e]) * 1.0, kz = z + (DZ[d] + DZ[e]) * 1.0
            eS.add(mat(kx - DX[d] * 0.75, -0.06, kz - DZ[d] * 0.75, (-d * Math.PI) / 2, 1, 1, 0.3), c)
          }
        }
      }

      if (t === WALL) {
        const mask = [0, 1, 2, 3].map((d) => connects(this.cellAt(cx + DX[d], cz + DZ[d])))
        const n = mask.filter(Boolean).length
        const straight = n === 2 && mask[0] === mask[2]
        const hasPost = !straight || (mask[0] ? cx : cz) % (obs ? 5 : 4) === 0
        const pick = r()
        const variant = straight && !hasPost ? (pick < (obs ? 0.34 : 0.17) ? 1 : pick < (obs ? 0.42 : 0.27) ? 2 : 0) : 0
        const col = tone()
        for (let d = 0; d < 4; d++) {
          if (!mask[d]) continue
          const list = this.armRefs[i * 4 + d]
          const m = mat(x, 0, z, (-d * Math.PI) / 2)
          if (obs) {
            list.push(oArm[variant].add(m, col), oBrass[variant].add(m))
            const g = oGlass[variant]
            if (g) list.push(g.add(m))
          } else {
            list.push(arms[variant].add(m, col), armW.add(m), armR.add(m, _c.setScalar(0.92 + r() * 0.08).getHex()))
            if (variant === 1) list.push(latW.add(m), latG.add(m))
            // Ranken nur an Armen längs der x-Achse, zur Kamera (+z)
            if (d % 2 === 0 && variant !== 1 && r() < 0.2) list.push(vine.add(mat(x + (d === 0 ? 0 : -1), 0, z)))
          }
          refs.push(...list)
        }
        if (hasPost) {
          if (obs) {
            at(opS, mat(x, 0, z), col); at(opB, mat(x, 0, z))
            if (this.cellAt(cx, cz + 1) === FLOOR && r() < 0.25) addGlow(i, x, z + 1.4, 3.4, 0x8a78ff)
          } else {
            at(pStone, mat(x, 0, z), col); at(pWood, mat(x, 0, z)); at(pRoof, mat(x, 0, z))
            if (this.cellAt(cx, cz + 1) === FLOOR && mask[0] && r() < 0.5) at(flag, mat(x, 0, z))
            else if (this.cellAt(cx, cz + 1) === FLOOR && r() < 0.35) at(vine, mat(x - 0.5, 0, z + 0.04))
          }
        }
      } else if (t === PILLAR) {
        const m = mat(x, 0, z)
        if (obs) {
          at(ocS, m, tone()); at(ocB, m); at(ocK, mat(x, 0, z, r() * 6.3))
          addGlow(i, x, z, 4.4, 0x60a0ff)
        } else {
          at(colS, m, tone()); at(colW, m); at(colT, m); at(colR, m); at(colL, m)
          addGlow(i, x, z + 1.1, night ? 5.6 : 4.6)
        }
      } else if (t === DECO && floor === 0) {
        // Lager: die Stationsflächen stellt CampView selbst voll
      } else if (t === DECO && obs) {
        const kind = [0, 1, 3, 2, 4, 0, 5][(decoCount++ + seed) % 7]
        const turn = r() * 6.3
        if (kind === 0) {
          at(amS, mat(x, 0, z), tone()); at(amR, mat(x, 0, z, turn)); at(amO, mat(x, 0, z))
          addGlow(i, x, z, 4, 0xffb060)
        } else if (kind === 1) {
          const m = mat(x, 0, z, turn)
          at(teS, m, tone()); at(teB, m); at(teL, m)
        } else if (kind === 2) {
          const m = mat(x, 0, z, turn)
          at(glS, m, tone()); at(glB, m); at(glK, m)
        } else if (kind === 3) {
          const m = mat(x, 0, z, turn)
          at(cdB, m); at(cdW, m); at(cdF, m)
          addGlow(i, x, z, 5.6, 0xffa048)
        } else if (kind === 4) {
          at(flS, mat(x, 0, z), tone()); at(flK, mat(x, 0, z, turn))
          addGlow(i, x, z, 4, 0x9060ff)
        } else {
          at(obS, mat(x, 0, z), tone()); at(obW, mat(x, 0, z)); at(obE, mat(x, 0, z))
        }
      } else if (t === DECO) {
        const kind = [1, 0, 3, 1, 0, 1, 2][(decoCount++ + seed) % 7]
        if (kind === 0) {
          const m = mat(x, 0, z, ((r() * 4) | 0) * (Math.PI / 2))
          at(lanS, m, tone()); at(lanG, m)
          addGlow(i, x, z, night ? 7.6 : 6.8)
          addGlow(i, x, z, 3, 0xffb050)
        } else if (kind === 1) {
          const m = mat(x, 0, z, r() * 6.3, 0.95 + r() * 0.15)
          at(plant, mat(x, 0, z, r())); at(dirt, mat(x, 0, z)); at(trunk, m)
          for (const tip of tree.tips) {
            const p = tip.clone().applyMatrix4(m)
            at(clump, mat(p.x, p.y, p.z, r() * 6.3, 0.85 + r() * 0.5), _c.setHSL(0.94 + r() * 0.04, 0.5, 0.9 + r() * 0.1).getHex())
          }
          treeSpots.push([x, z])
        } else if (kind === 2) {
          const m = mat(x, 0, z, r() * 6.3)
          at(vaseS, m, tone()); at(vaseM, m); at(vaseW, m)
          for (const tip of vs.tips) {
            const p = tip.clone().applyMatrix4(m)
            at(clump, mat(p.x, p.y, p.z, r() * 6.3, 0.45 + r() * 0.15))
          }
        } else {
          at(pondS, mat(x, 0, z, r() * 6.3), tone()); at(pondW, mat(x, 0, z)); at(pondE, mat(x, 0, z, r() * 6.3))
        }
      }

      // Stümpfe und Schutt vorbereiten (unsichtbar, bis eine Mauer fällt)
      if (t === WALL || t === PILLAR || t === DECO) {
        const turn = r() * 6.3, col = tint(i)
        this.rubbleRefs[i] = t === DECO
          ? [rubbles.add(mat(x, 0, z, turn, 0.6), col, false)]
          : [rubbles.add(mat(x, 0, z, turn), col, false), ...wrecks[(r() * 2) | 0].map((b, n) => b.add(mat(x, n === 0 ? r() * 0.004 : 0, z, turn), n === 0 || n === 4 ? 0xffffff : col, false))]
        if (t === WALL) for (let d = 0; d < 4; d++) {
          if (connects(this.cellAt(cx + DX[d], cz + DZ[d]))) this.stumpRefs[i * 4 + d] = stumps.add(mat(x, 0, z, (-d * Math.PI) / 2), tint(i), false)
        }
      }
    }

    this.buildZones(seed, floor === 0)
    this.buildFloor()
    this.buildFoliage(r, treeSpots, grass, shard)
    this.buildGlows(glows, glowColor, glowOwner)
    for (const b of batches) b.create(this.root)
    this.buildScorch()
    this.buildSky(floor)
    this.buildBeyond(seed, floor)

    const chunk = new Builder().add(rock(rng(5), 1), 0xffffff).done()
    const tile = new Builder().add(chamferBox(2.2, 0.35, 1.3, 0.08), 0xffffff).done()
    const rubbleMat = this.surface('stein', {})
    const n = DEBRIS[this.quality]
    this.debrisStone = new Debris(chunk, rubbleMat, n)
    this.debrisTile = new Debris(tile, this.patch(createMaterial('ziegel'), {}), Math.ceil(n * 0.4))
    this.root.add(this.debrisStone.mesh, this.debrisTile.mesh)
    this.applyDetail()
  }

  /** Welt unter dem Turm: Landschaft, Turmschaft und Lichtbahnen neben den Kanten. */
  private buildBeyond(seed: number, floor: number): void {
    const w = this.w, h = this.h
    const box = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }
    const rim: number[] = []
    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
      if (this.cells[cz * w + cx] === VOID) continue
      box.x0 = Math.min(box.x0, cx * CELL); box.x1 = Math.max(box.x1, (cx + 1) * CELL)
      box.z0 = Math.min(box.z0, cz * CELL); box.z1 = Math.max(box.z1, (cz + 1) * CELL)
      if (this.cellAt(cx - 1, cz) === VOID) rim.push(cx * CELL, (cz + 0.5) * CELL, -1, 0)
      if (this.cellAt(cx, cz + 1) === VOID) rim.push((cx + 0.5) * CELL, (cz + 1) * CELL, 0, 1)
    }
    if (box.x1 < 0) return
    this.root.add(buildLandscape(seed % 3, floor, this.theme.land, this.theme.sunDir, box, this.u.uTime))

    // schräge Lichtbahnen über dem Abgrund, nie über der Spielfläche
    const r = rng(seed + 55), n = 14
    if (!rim.length) return
    const m = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: this.u.uTime, uColor: { value: new THREE.Color(this.theme.shafts) } },
    })
    const beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n)
    for (let i = 0; i < n; i++) {
      const k = ((r() * (rim.length / 4)) | 0) * 4, out = 5 + r() * 8
      beams.setMatrixAt(i, mat(rim[k] + rim[k + 2] * out, -9 - r() * 5, rim[k + 1] + rim[k + 3] * out, 0, 3 + r() * 5, 24 + r() * 14, 1, 0, -0.6))
    }
    beams.computeBoundingSphere()
    this.beams = beams
    this.root.add(beams)
  }

  /**
   * Bodengliederung aus dem Raster: r = Weg, g = Beet, b = Holzsteg, a = Mosaikstreifen.
   * Dazu die Mitten der Kammern für große Mosaike.
   */
  private buildZones(seed: number, camp: boolean): void {
    const w = this.w, h = this.h, S = 4, W = w * S, H = h * S
    const data = new Uint8Array(W * H * 4)
    const t = (x: number, z: number) => this.cellAt(x, z)
    const paint = (x0: number, z0: number, x1: number, z1: number, ch: number) => {
      // Rechteck in Metern, nur auf Boden
      for (let tz = Math.max(0, Math.round(z0 * 2)); tz < Math.min(H, Math.round(z1 * 2)); tz++)
        for (let tx = Math.max(0, Math.round(x0 * 2)); tx < Math.min(W, Math.round(x1 * 2)); tx++)
          if (t((tx / S) | 0, (tz / S) | 0) === FLOOR) data[(tz * W + tx) * 4 + ch] = 255
    }
    // freier Abstand zur nächsten Mauer / Kante
    const dist = new Int16Array(w * h).fill(99)
    for (let pass = 0; pass < 9; pass++) for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const i = z * w + x
      if (t(x, z) === WALL || t(x, z) === VOID) { dist[i] = 0; continue }
      let m = dist[i]
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) m = Math.min(m, (dist[(z + dz) * w + x + dx] ?? 0) + 1)
      dist[i] = m
    }
    // Kammermitten
    const med: { x: number; z: number; r: number }[] = []
    const order = Array.from({ length: w * h }, (_, i) => i).filter((i) => dist[i] >= 2)
      .sort((a, b) => dist[b] - dist[a] || Math.abs((a % w) - w / 2) + Math.abs(((a / w) | 0) - h / 2) - Math.abs((b % w) - w / 2) - Math.abs(((b / w) | 0) - h / 2))
    for (const i of order) {
      if (camp || med.length >= 6) break // im Lager liegt dort der Kompass
      const x = ((i % w) + 0.5) * CELL, z = (((i / w) | 0) + 0.5) * CELL
      if (med.some((m) => Math.hypot(m.x - x, m.z - z) < 20)) continue
      med.push({ x, z, r: Math.min(4.4, dist[i] * CELL - 0.8) })
    }
    this.u.uMed.value.forEach((v, i) => v.set(med[i]?.x ?? 0, med[i]?.z ?? 0, med[i]?.r ?? 0))
    // Mosaikstreifen in Durchgängen
    const doors: { x: number; z: number }[] = []
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) for (const [ax, az] of [[1, 0], [0, 1]]) {
      // Lücke in einer Mauerzeile: links Mauer, dann 2..3 Boden, dann Mauer
      if (t(x - ax, z - az) !== WALL || t(x, z) !== FLOOR) continue
      let n = 0
      while (n < 5 && t(x + ax * n, z + az * n) === FLOOR) n++
      if (n < 2 || n > 4 || t(x + ax * n, z + az * n) !== WALL) continue
      const cx = (x + (ax ? n / 2 : 0.5)) * CELL, cz = (z + (az ? n / 2 : 0.5)) * CELL
      const half = Math.min(n * CELL, 6) / 2 - 1.1
      if (ax) paint(cx - half, cz - 3, cx + half, cz + 3, 3)
      else paint(cx - 3, cz - half, cx + 3, cz + half, 3)
      doors.push({ x: cx, z: cz })
    }
    // Wege: Kammern und Durchgänge verbinden
    const nodes = [...med, ...doors]
    const linked = nodes.slice(0, 1), rest = nodes.slice(1)
    while (rest.length) {
      let bi = 0, bj = 0, bd = 1e9
      for (let i = 0; i < linked.length; i++) for (let j = 0; j < rest.length; j++) {
        const d = Math.abs(linked[i].x - rest[j].x) + Math.abs(linked[i].z - rest[j].z)
        if (d < bd) { bd = d; bi = i; bj = j }
      }
      const a = linked[bi], b = rest.splice(bj, 1)[0]
      linked.push(b)
      paint(Math.min(a.x, b.x) - 1.2, a.z - 1.2, Math.max(a.x, b.x) + 1.2, a.z + 1.2, 0)
      paint(b.x - 1.2, Math.min(a.z, b.z) - 1.2, b.x + 1.2, Math.max(a.z, b.z) + 1.2, 0)
    }
    // Stege an offenen Kanten, Beete am Mauerfuß
    const r = rng(seed + 400), lat = Array.from({ length: 256 }, () => r())
    const noise = (x: number, z: number) => {
      const x0 = Math.floor(x), z0 = Math.floor(z), tx = x - x0, tz = z - z0
      const at = (i: number, j: number) => lat[((j & 15) << 4) | (i & 15)]
      return (at(x0, z0) * (1 - tx) + at(x0 + 1, z0) * tx) * (1 - tz) + (at(x0, z0 + 1) * (1 - tx) + at(x0 + 1, z0 + 1) * tx) * tz
    }
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      if (t(x, z) !== FLOOR) continue
      if (DX.some((dx, d) => t(x + dx, z + DZ[d]) === VOID)) { paint(x * CELL, z * CELL, (x + 1) * CELL, (z + 1) * CELL, 2); continue }
      for (let tz = z * S; tz < (z + 1) * S; tz++) for (let tx = x * S; tx < (x + 1) * S; tx++) {
        const px = (tx + 0.5) / 2, pz = (tz + 0.5) / 2
        const o = (tz * W + tx) * 4
        if (data[o] || data[o + 3]) continue
        let near = 9
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (t(x + dx, z + dz) !== WALL) continue
          near = Math.min(near, Math.hypot(Math.max(0, Math.abs(px - (x + dx + 0.5) * CELL) - 1), Math.max(0, Math.abs(pz - (z + dz + 0.5) * CELL) - 1)))
        }
        if (near < 0.6 + noise(px / 3, pz / 3) * 1.8 && noise(px / 6.5 + 7, pz / 6.5) > 0.42) data[o + 1] = 255
      }
    }
    this.zones = new THREE.DataTexture(data, W, H)
    this.zones.magFilter = this.zones.minFilter = THREE.LinearFilter
    this.zones.needsUpdate = true
    this.u.uZones.value = this.zones
  }

  private zoneAt(x: number, z: number, ch: number): boolean {
    const d = this.zones?.image.data as Uint8Array | undefined
    return !!d && d[(Math.floor(z * 2) * this.w * 4 + Math.floor(x * 2)) * 4 + ch] > 0
  }

  private buildFloor(): void {
    const w = this.w, h = this.h
    const S = 8
    this.floorAo = new THREE.DataTexture(new Uint8Array(w * S * h * S * 4), w * S, h * S)
    this.floorAo.magFilter = this.floorAo.minFilter = THREE.LinearFilter
    this.u.uFloorAo.value = this.floorAo
    this.paintAo(0, 0, w - 1, h - 1)
    const t = this.theme
    for (let kit = 0; kit < 2; kit++) {
      const kind: MaterialKind = kit ? 'marmor' : 'pflaster'
      const pos: number[] = [], uv: number[] = [], nor: number[] = []
      const k = 1 / TILE_METERS[kind]
      for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
        if (this.cells[cz * w + cx] === VOID || this.kit[cz * w + cx] !== kit) continue
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL
        for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
          pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(x * k, -z * k)
        }
      }
      if (!pos.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      const m = this.patch(createMaterial(kind, {
        vertexColors: false, color: t.floor, roughness: kit ? t.floorRough : 1,
        normalScale: new THREE.Vector2(0.75, 0.75),
      }), { floor: true })
      const floor = new THREE.Mesh(g, m)
      floor.receiveShadow = true
      this.root.add(floor)
    }
  }

  /** Kontaktschatten für die Zellen im Rechteck neu berechnen */
  private paintAo(ax: number, az: number, bx: number, bz: number): void {
    if (!this.floorAo) return
    const S = 8, W = this.w * S, data = this.floorAo.image.data as Uint8Array
    const step = CELL / S
    for (let tz = Math.max(0, az * S); tz < Math.min(this.h * S, (bz + 1) * S); tz++) {
      for (let tx = Math.max(0, ax * S); tx < Math.min(W, (bx + 1) * S); tx++) {
        const x = (tx + 0.5) * step, z = (tz + 0.5) * step
        const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
        let ao = 1
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, nz = cz + dz, t = this.cellAt(nx, nz)
          if (t !== WALL && t !== PILLAR && t !== DECO) continue
          // sichtbare Grundfläche ist schmaler als die Zelle
          const half = t === WALL ? 0.86 : t === PILLAR ? 0.8 : 0.55
          let ex = half, ez = half
          let mx = (nx + 0.5) * CELL, mz = (nz + 0.5) * CELL
          if (t === WALL) {
            if (this.cellAt(nx - 1, nz) === WALL) { ex += 0.1; mx -= 0.1 }
            if (this.cellAt(nx + 1, nz) === WALL) { ex += 0.1; mx += 0.1 }
            if (this.cellAt(nx, nz - 1) === WALL) { ez += 0.1; mz -= 0.1 }
            if (this.cellAt(nx, nz + 1) === WALL) { ez += 0.1; mz += 0.1 }
          }
          const d = Math.hypot(Math.max(0, Math.abs(x - mx) - ex), Math.max(0, Math.abs(z - mz) - ez))
          const k = Math.min(1, d / 0.9)
          ao *= 0.25 + 0.75 * Math.sqrt(k)
        }
        const o = (tz * W + tx) * 4
        data[o] = data[o + 1] = data[o + 2] = ao * 255; data[o + 3] = 255
      }
    }
    this.floorAo.needsUpdate = true
  }

  private buildFoliage(r: () => number, trees: [number, number][], grass: THREE.Material, shard: THREE.Material): void {
    const w = this.w, h = this.h
    const floor: number[] = [], edges: [number, number, number, number][] = []
    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
      if (this.cells[cz * w + cx] !== FLOOR) continue
      floor.push(cz * w + cx)
      for (let d = 0; d < 4; d++) if (this.cellAt(cx + DX[d], cz + DZ[d]) !== FLOOR) edges.push([cx, cz, d, this.cellAt(cx + DX[d], cz + DZ[d])])
    }
    if (!floor.length) return
    const tufts: THREE.Matrix4[] = [], crystals: THREE.Matrix4[] = [], flowers: THREE.Matrix4[] = []
    /** Büschel am Mauerfuß gehören zur Mauerzelle und verschwinden mit ihr */
    const owner = new Map<THREE.Matrix4, number>()
    const night = this.themeId === 'nacht'
    const kitAt = (x: number, z: number) => this.kit[Math.floor(z / CELL) * w + Math.floor(x / CELL)]
    for (const [cx, cz, d, t] of edges) {
      if (r() > 0.75) continue
      // Büschel am Fuß der Mauer bzw. an der Kante, in kleinen Gruppen
      const off = t === VOID ? 0.86 : t === WALL ? 1.0 : 0.95
      const base = (r() - 0.5) * 1.6, count = 2 + ((r() * 5) | 0)
      const obs = this.kit[cz * w + cx] === 1
      for (let k = 0; k < count; k++) {
        const along = base + (r() - 0.5) * 0.8, out = off - r() * 0.22
        const m = mat((cx + 0.5) * CELL + DX[d] * out - DZ[d] * along, 0, (cz + 0.5) * CELL + DZ[d] * out + DX[d] * along, r() * 6.3, 0.7 + r() * 0.7)
        if (t === WALL || t === PILLAR || t === DECO) owner.set(m, (cz + DZ[d]) * w + cx + DX[d])
        if (night && k === 0 && r() < 0.45) flowers.push(m)
        else if (!obs) tufts.push(m)
        else if (k === 0 && r() < 0.5) crystals.push(m)
      }
    }
    // Beete dicht bepflanzen
    for (const c of floor) {
      const x0 = (c % w) * CELL, z0 = Math.floor(c / w) * CELL, obs = this.kit[c] === 1
      for (let k = 0; k < 14; k++) {
        const x = x0 + r() * CELL, z = z0 + r() * CELL
        if (!this.zoneAt(x, z, 1)) continue
        const m = mat(x, 0, z, r() * 6.3, 0.55 + r() * 0.6)
        const p = r()
        if (p < (night ? 0.22 : 0.14)) flowers.push(m)
        else if (!obs) tufts.push(m)
        else if (p < 0.28) crystals.push(m)
        else continue
        for (let d = 0; d < 4; d++) if (this.cellAt((c % w) + DX[d], Math.floor(c / w) + DZ[d]) === WALL) owner.set(m, (Math.floor(c / w) + DZ[d]) * w + (c % w) + DX[d])
      }
    }
    const petal = faces([[[0, 0, -0.075], [0.055, 0.012, 0], [0.022, 0, 0.065], [-0.022, 0, 0.065], [-0.055, 0.012, 0]]], false)
    const pg = new Builder().add(petal, 0xffffff).done()
    const pn = pg.getAttribute('normal')
    for (let i = 0; i < pn.count; i++) pn.setXYZ(i, 0, 1, 0)
    const petals: THREE.Matrix4[] = []
    const onFloor = (x: number, z: number) => this.cellAt(Math.floor(x / CELL), Math.floor(z / CELL)) === FLOOR
    const drop = (x: number, z: number) => { if (onFloor(x, z) && kitAt(x, z) === 0) petals.push(mat(x, 0.012 + r() * 0.012, z, r() * 6.3, 0.7 + r() * 0.6)) }
    for (const [tx, tz] of trees) for (let i = 0; i < 420; i++) {
      const a = r() * 6.3, d = 0.6 + r() * r() * 3.4
      drop(tx + Math.cos(a) * d + d * 0.3, tz + Math.sin(a) * d)
    }
    // Verwehungen
    for (let i = 0; i < floor.length * 0.25; i++) {
      const c = floor[(r() * floor.length) | 0], x = ((c % w) + r()) * CELL, z = (Math.floor(c / w) + r()) * CELL
      for (let k = 0; k < 5; k++) drop(x + (r() - 0.5) * 1.2, z + (r() - 0.5) * 0.5)
    }
    // zufällige Reihenfolge: weniger Details = gleichmäßig ausgedünnt
    const scatter = (list: THREE.Matrix4[], geo: THREE.BufferGeometry, material: THREE.Material, color: () => number) => {
      if (!list.length) { geo.dispose(); return }
      for (let i = list.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]] }
      const b = new Batch(geo, material, false, true)
      for (const m of list) {
        const ref = b.add(m, color()), o = owner.get(m)
        if (o !== undefined) this.cellRefs[o]?.push(ref)
      }
      b.thin = true
      this.batches.push(b)
    }
    scatter(tufts, grassTuft(r), grass, () => night ? _c.setHSL(0.45 + r() * 0.1, 0.25, 0.6 + r() * 0.2).getHex() : _c.setHSL(0.12 + r() * 0.12, 0.2, 0.75 + r() * 0.25).getHex())
    scatter(petals, pg, this.plain({ sway: false, glow: 0.12 }, { side: THREE.DoubleSide }), () => [0xf7a8c2, 0xffc8d8, 0xe88aac, 0xffdde6][(r() * 4) | 0])
    scatter(crystals, shards(r), shard, () => _c.setScalar(0.85 + r() * 0.15).getHex())
    const blooms = night ? [0x60d8ff, 0xb080ff, 0x70ffc0, 0xff90d0] : this.themeId === 'sternwarte' ? [0x90b8ff, 0xc8a0ff] : [0xffd060, 0xff8aa8, 0xfff0e0, 0xe86860]
    scatter(flowers, glowFlower(), this.plain({ sway: true, glow: night ? 1.5 : 0.25 }, { side: THREE.DoubleSide }), () => blooms[(r() * blooms.length) | 0])

    // Blätter bzw. Lichtfunken in der Luft
    const kind = this.themeId === 'abendgarten' ? 0 : this.themeId === 'sternwarte' ? 1 : 2
    const air = new THREE.InstancedBufferGeometry()
    const base = faces([[[0, 0, -0.075], [0.048, 0.01, 0], [0, 0, 0.06], [-0.048, 0.01, 0]]], false)
    air.setAttribute('position', base.getAttribute('position'))
    const seed = new Float32Array(200 * 4)
    for (let i = 0; i < seed.length; i++) seed[i] = r()
    air.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
    air.instanceCount = 200
    this.petalsAir = new THREE.Mesh(air, new THREE.ShaderMaterial({
      vertexShader: PETAL_VERT, fragmentShader: PETAL_FRAG, side: THREE.DoubleSide,
      uniforms: {
        uTime: this.u.uTime, uCenter: { value: new THREE.Vector3(this.w, 0, this.h) },
        uFall: { value: kind === 0 ? -0.55 : 0.22 }, uSize: { value: kind === 0 ? 1 : 0.55 },
        uColor: { value: kind === 0 ? new THREE.Color(0.85, 0.3, 0.46) : kind === 1 ? new THREE.Color(1.3, 1.0, 2.2) : new THREE.Color(0.7, 1.6, 2.0) },
      },
    }))
    this.petalsAir.frustumCulled = false
    this.root.add(this.petalsAir)
  }

  /** Lichtpfützen unter Laternen und Kristallen (billiger Ersatz für echte Lichter) */
  private buildGlows(glows: THREE.Matrix4[], color: number[], owner: number[]): void {
    if (!glows.length) return
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const m = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: this.themeId === 'nacht' ? 0.55 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    m.userData.ownsMap = true
    const batch = new Batch(g, m, false, false)
    glows.forEach((mx, i) => this.cellRefs[owner[i]].push(batch.add(mx, color[i])))
    this.batches.push(batch)
  }

  private buildScorch(): void {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.scorchInfo.fill(0)
    g.setAttribute('info', new THREE.InstancedBufferAttribute(this.scorchInfo, 2))
    const m = new THREE.ShaderMaterial({
      vertexShader: SCORCH_VERT, fragmentShader: SCORCH_FRAG, uniforms: { map: { value: scorchTexture() } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    })
    this.scorchMesh = new THREE.InstancedMesh(g, m, 64)
    for (let i = 0; i < 64; i++) this.scorchMesh.setMatrixAt(i, ZERO)
    this.scorchMesh.frustumCulled = false
    this.scorchNext = 0
    this.root.add(this.scorchMesh)
  }

  private buildSky(floor: number): void {
    const t = this.theme
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(t.skyTop) }, uHorizon: { value: new THREE.Color(t.skyHorizon) }, uLow: { value: new THREE.Color(t.skyLow) },
        uSun: { value: new THREE.Color(t.sun) }, uSunDir: { value: new THREE.Vector3(...t.sunDir) }, uStars: { value: t.stars },
      },
    }))
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    this.root.add(this.sky)
    const layer = (y: number, opacity: number, scale: number, wisp: boolean, edge = 0.52) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false,
        uniforms: {
          uTime: this.u.uTime, uEdge: { value: edge }, uSolid: { value: opacity }, uScale: { value: scale }, uCenter: { value: new THREE.Vector2() },
          uLit: { value: new THREE.Color(t.cloudLit) }, uShade: { value: new THREE.Color(t.cloudShade) },
          uFar: { value: new THREE.Color(t.land.haze) },
        },
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), m)
      mesh.position.y = y
      mesh.userData.wisp = wisp
      mesh.frustumCulled = false
      this.clouds.push(m); this.cloudMeshes.push(mesh)
      this.root.add(mesh)
    }
    // unten wenige Wolken, mit jeder Etage mehr; ab der Sternwarte liegt eine Decke mit Lücken unter uns
    const high = floor >= 6
    layer(-24, high ? 0.85 : 0.5, 0.035, false, high ? 0.43 : 0.62 - floor * 0.02)
    layer(-13, high ? 0.25 : 0.12 + floor * 0.02, 0.06, true, 0.55)
  }

  update(dt: number, time: number, focusX: number, focusZ: number, camera: THREE.Camera): void {
    this.u.uTime.value = time
    for (const p of this.push8) p.w = p.w < 0.004 ? 0 : p.w * Math.exp(-dt * 3.5)

    camera.updateMatrixWorld()
    const [sx, sy, sz] = this.theme.sunDir
    this.u.uSunView.value.set(sx, sy, sz).transformDirection(camera.matrixWorldInverse)
    // nur neu auslesen, wenn sich die Kamera spürbar bewegt oder etwas zerbrochen ist
    camera.getWorldDirection(_v)
    if (this.cullDirty || this.cullPos.distanceToSquared(camera.position) > 2.25 || this.cullDir.dot(_v) < 0.999) {
      this.cullPos.copy(camera.position); this.cullDir.copy(_v); this.cullDirty = false
      _frustum.setFromProjectionMatrix(_m.multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse))
      for (const b of this.batches) b.cull(_frustum, 3)
    } else {
      for (const b of this.batches) if (b.dirty) b.cull(_frustum.setFromProjectionMatrix(_m.multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse)), 3)
    }
    // Fokus im Bild (für das Kappen der Mauern davor)
    _v.set(focusX, 1.2, focusZ).applyMatrix4(camera.matrixWorldInverse)
    const depth = -_v.z
    _v.applyMatrix4((camera as THREE.PerspectiveCamera).projectionMatrix)
    this.u.uFocus.value.set(_v.x, _v.y, depth)
    this.u.uAspect.value = (camera as THREE.PerspectiveCamera).aspect ?? 16 / 9
    // Oval etwa 2 x 2,6 m um den Helden, unabhängig vom Abstand
    const perM = (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5] / Math.max(1, depth)
    this.u.uOval.value.set(perM * 2.3, perM * 2.8)
    const vx = camera.position.x - focusX, vz = camera.position.z - focusZ, vl = Math.hypot(vx, vz) || 1
    this.u.uFocusW.value.set(focusX, focusZ, vx / vl, vz / vl)

    // Schattenausschnitt folgt dem Fokus, auf ganze Texel gerastet
    _v.set(sx, sy, sz).normalize()
    _m.lookAt(_v, _s.set(0, 0, 0), THREE.Object3D.DEFAULT_UP)
    const texel = (SHADOW_HALF * 2) / this.sun.shadow.mapSize.x
    const e = _m.elements
    const a = focusX * e[0] + focusZ * e[2], b = focusX * e[4] + focusZ * e[6]
    const da = Math.round(a / texel) * texel - a, db = Math.round(b / texel) * texel - b
    const tx = focusX + e[0] * da + e[4] * db, ty = e[1] * da + e[5] * db, tz = focusZ + e[2] * da + e[6] * db
    this.sun.target.position.set(tx, ty, tz)
    this.sun.position.set(tx + _v.x * 50, ty + _v.y * 50, tz + _v.z * 50)
    this.fill.position.set(focusX + 14, 10, focusZ - 6)
    this.fill.target.position.set(focusX, 0, focusZ)

    this.sky?.position.copy(camera.position)
    for (const c of this.cloudMeshes) { c.position.x = focusX; c.position.z = focusZ }
    for (const c of this.clouds) (c.uniforms.uCenter.value as THREE.Vector2).set(focusX, focusZ)
    if (this.petalsAir) ((this.petalsAir.material as THREE.ShaderMaterial).uniforms.uCenter.value as THREE.Vector3).set(focusX, 0, focusZ - 3)

    this.debrisStone?.update(dt, this.onGround)
    this.debrisTile?.update(dt, this.onGround)
    this.lights.update(dt)
    if (this.aoDirty) { this.aoDirty = false; this.paintDirty() }
  }

  private dirty = [1e9, 1e9, -1, -1]
  private paintDirty(): void {
    const d = this.dirty
    this.paintAo(d[0], d[1], d[2], d[3])
    d[0] = d[1] = 1e9; d[2] = d[3] = -1
  }

  /** Zelle dauerhaft zerstören: Instanzen ausblenden, Stümpfe und Schutt zeigen, Brocken werfen. */
  breakWall(cx: number, cz: number, dx: number, dz: number, element: Element): void {
    const t = this.cellAt(cx, cz)
    if (t !== WALL && t !== PILLAR && t !== DECO) return
    const i = cz * this.w + cx
    this.cells[i] = FLOOR
    for (const ref of this.cellRefs[i]) ref.batch.show(ref.index, false)
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX[d], nz = cz + DZ[d]
      if (this.cellAt(nx, nz) !== WALL) continue
      const j = nz * this.w + nx, back = (d + 2) & 3
      for (const ref of this.armRefs[j * 4 + back]) ref.batch.show(ref.index, false)
      const s = this.stumpRefs[j * 4 + back]
      if (s) { s.batch.show(s.index, true); this.cellRefs[j].push(s) }
    }
    for (const ref of this.rubbleRefs[i] ?? []) ref.batch.show(ref.index, true)

    const d = this.dirty
    d[0] = Math.min(d[0], cx - 1); d[1] = Math.min(d[1], cz - 1); d[2] = Math.max(d[2], cx + 1); d[3] = Math.max(d[3], cz + 1)
    this.aoDirty = true

    const len = Math.hypot(dx, dz) || 1
    dx /= len; dz /= len
    const r = this.rand
    const x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL
    const hot = element === 'feuer' ? 0xd89078 : element === 'frost' ? 0xc8e4ff : element === 'raum' ? 0xbaa0e0 : 0xffffff
    const obs = this.kit[i] === 1
    const stoneCols = obs ? [NAVY, NAVY_DARK, BRASS, hot] : [STONE, STONE_DARK, STONE_LIGHT, hot]
    const n = t === DECO ? 6 : 10
    for (let k = 0; k < n; k++) {
      const sp = 3 + r() * 7
      this.debrisStone?.spawn(
        x + (r() - 0.5) * 1.4, 0.3 + r() * 2, z + (r() - 0.5) * 1.4,
        dx * sp + (r() - 0.5) * 4, 2 + r() * 6, dz * sp + (r() - 0.5) * 4,
        0.1 + r() * r() * 0.28, 14 + r() * 10, stoneCols[(r() * 4) | 0])
    }
    if (t !== DECO) for (let k = 0; k < 3; k++) {
      const sp = 3 + r() * 6
      this.debrisStone?.spawn(x + (r() - 0.5), 0.6 + r() * 1.4, z + (r() - 0.5), dx * sp + (r() - 0.5) * 5, 2 + r() * 4, dz * sp + (r() - 0.5) * 5, 0.42 + r() * 0.24, 30 + r() * 20, stoneCols[(r() * 3) | 0])
    }
    if (t !== DECO) for (let k = 0; k < 5; k++) {
      const sp = 2 + r() * 6
      this.debrisTile?.spawn(x + (r() - 0.5) * 1.4, 2.4, z + (r() - 0.5) * 1.4, dx * sp + (r() - 0.5) * 5, 3 + r() * 5, dz * sp + (r() - 0.5) * 5, k < 2 ? 0.34 + r() * 0.14 : 0.14 + r() * 0.1, 20 + r() * 14, obs ? BRASS_DARK : TILE)
    }
  }

  /** drückt Gras, Blüten, Ranken und Stoff radial weg (klingt ab) */
  push(x: number, z: number, r: number, strength: number): void {
    const p = this.push8[this.pushNext]
    this.pushNext = (this.pushNext + 1) % PUSHES
    p.set(x, z, Math.max(0.5, r), Math.min(1.6, strength) * 0.6)
  }

  /** dauerhafte Spur am Boden (64 Stück, älteste wird ersetzt) */
  scorch(x: number, z: number, r: number, element: Element): void {
    const m = this.scorchMesh
    if (!m || this.cellAt(Math.floor(x / CELL), Math.floor(z / CELL)) === VOID) return
    const i = this.scorchNext
    this.scorchNext = (i + 1) % 64
    m.setMatrixAt(i, mat(x, 0.015 + i * 0.0001, z, this.rand() * 6.3, r, 1, r))
    this.scorchInfo[i * 2] = element === 'feuer' ? 0 : element === 'frost' ? 1 : element === 'raum' ? 3 : 2
    this.scorchInfo[i * 2 + 1] = 0.92
    m.instanceMatrix.needsUpdate = true
    m.geometry.getAttribute('info').needsUpdate = true
  }

  private clear(): void {
    const seen = new Set<{ dispose(): void }>()
    this.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      seen.add(m.geometry)
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
        seen.add(x)
        const sm = x as THREE.ShaderMaterial & THREE.MeshBasicMaterial
        if (sm.userData.ownsMap && sm.map) seen.add(sm.map)
        if (sm.uniforms?.map) seen.add(sm.uniforms.map.value as THREE.Texture)
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) seen.add(o as THREE.InstancedMesh)
    })
    for (const d of seen) d.dispose()
    this.floorAo?.dispose()
    this.floorAo = null
    this.zones?.dispose()
    this.zones = null
    this.root.clear()
    this.clouds = []; this.cloudMeshes = []
    for (const b of this.batches) if (!b.mesh) b.geo.dispose()
    this.batches = []; this.beams = null; this.cullDirty = true
    this.sky = null; this.petalsAir = null; this.scorchMesh = null
    this.debrisStone = this.debrisTile = null
    for (const p of this.push8) p.w = 0
    this.aoDirty = false
    this.dirty = [1e9, 1e9, -1, -1]
  }

  dispose(): void {
    this.clear()
    this.lights.resize(0)
    this.sun.shadow.map?.dispose()
    this.scene.remove(this.root, this.sun, this.sun.target, this.fill, this.fill.target, this.hemi)
    this.scene.fog = null
    this.scene.background = null
  }
}
