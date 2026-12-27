// Die beiden Bosse: je ein zusammengefasster Toon-Körper, dessen Teile per Knochen-Matrix im
// Vertexshader bewegt werden (wenige Draw Calls). Modelle schauen nach +z, rechte Hand bei -x.
// Der Bausatz (Rig, Spring, Motes) wird auch für die Gefährten benutzt.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Enemy } from '../sim/types'
import { ball, hoop, jitter, lathe, merge, part, slab, spike, tube, type V3 } from './geo'
import { makeToon, toonMesh, type ToonSet } from './toon'
import { HOSTILE } from './palette'
import { kontur, konturMaske } from './hero'

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }
export const both = (f: (s: 1 | -1) => THREE.BufferGeometry[]) => [...f(1), ...f(-1)]
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

// ================================================================ Bausatz
const NB = 32
/** aBone >= CRACK: Glutriss, liegt bei uCrack = 0 zusammengefallen (unsichtbar) in der Fläche */
const CRACK = 64
const CRACK_R = 0.055
const SKIN_ANIM = /* glsl */`
uniform mat4 uB[${NB}]; uniform float uCrack;
void tbAnim(inout vec3 p, inout vec3 n, int bone, float ph, float st, float stT, float t, inout float glow) {
  if (bone >= ${CRACK}) {
    bone -= ${CRACK};
    p -= normal * ${CRACK_R} * (1.0 - clamp(uCrack, 0.0, 1.0));
    glow *= uCrack * (0.85 + 0.25 * sin(uTime * 7.0 + p.y * 5.0));
  }
  mat4 m = uB[bone];
  p = (m * vec4(p, 1.0)).xyz;
  n = normalize(mat3(m) * n + vec3(0.0, 1e-5, 0.0));
}`

export type Parts = THREE.BufferGeometry[][]
/** Teile je Knochen (Koordinaten relativ zum Gelenk); Risse getrennt. */
export function bakeSkin(parts: Parts, cracks: Parts = []): THREE.BufferGeometry {
  const out: THREE.BufferGeometry[] = []
  const add = (list: Parts, off: number) => list.forEach((p, i) => {
    if (!p?.length) return
    const g = merge(p)
    ;(g.attributes.aBone.array as Float32Array).fill(i + off)
    out.push(g)
  })
  add(parts, 0); add(cracks, CRACK)
  const g = mergeGeometries(out, false)!
  for (const o of out) o.dispose()
  return g
}

/** Gelenkpuppe: unsichtbare Object3D-Knochen, ein Mesh plus Umriss. */
export class Rig {
  /** Position/Drehung/Größe der Figur */
  readonly mesh: THREE.Mesh
  readonly toon: ToonSet
  readonly bones: THREE.Object3D[] = []
  readonly mats: THREE.Matrix4[] = Array.from({ length: NB }, () => new THREE.Matrix4())
  readonly crack = { value: 0 }
  private skeleton = new THREE.Group()

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry) {
    this.toon = makeToon({ key: 'rig', anim: SKIN_ANIM })
    Object.assign(this.toon.uniforms, { uB: { value: this.mats }, uCrack: this.crack })
    this.mesh = toonMesh(geo, this.toon)
    this.mesh.frustumCulled = false
    this.mesh.children[0].frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }

  /** Dezenter Umriss in Gefahrenfarbe über allen Effekten (Bosse im Nahkampf). */
  umriss(): void {
    kontur(this.mesh, this.mesh.geometry, this.mats, [
      konturMaske(-0.998, 27),
      { w: 0.0042, z: -0.997, farbe: HOSTILE, deck: 0.9, ordnung: 28, extra: { depthWrite: true } },
      { w: 0.0068, z: -0.996, farbe: 0x14040a, deck: 0.6, ordnung: 29 },
    ])
  }

  /** Knochen i anlegen; parent < 0 = Wurzel */
  bone(i: number, parent: number, x = 0, y = 0, z = 0): THREE.Object3D {
    const b = new THREE.Object3D()
    b.position.set(x, y, z)
    b.userData.rest = b.position.clone()
    ;(parent < 0 ? this.skeleton : this.bones[parent]).add(b)
    return (this.bones[i] = b)
  }

  /** Knochen auf Ruhelage zurück (vor jeder Pose) */
  rest(): void {
    for (const b of this.bones) if (b) { b.position.copy(b.userData.rest as THREE.Vector3); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1) }
  }

  apply(): void {
    this.skeleton.updateMatrixWorld(true)
    for (let i = 0; i < this.bones.length; i++) if (this.bones[i]) this.mats[i].copy(this.bones[i].matrixWorld)
  }

  /** Punkt aus Knochenkoordinaten in Weltkoordinaten (nach apply) */
  world(i: number, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    this.mesh.updateMatrix()
    return out.set(x, y, z).applyMatrix4(this.mats[i]).applyMatrix4(this.mesh.matrix)
  }

  hide(i: number): void { this.bones[i].scale.setScalar(0.0001) }
}

/** Gefederte Posenwerte: unterdämpft = Nachschwingen. */
export class Spring<K extends string> {
  readonly goal: Record<K, number>
  readonly cur: Record<K, number>
  private vel: Record<K, number>
  private keys: readonly K[]
  private fresh = true
  constructor(keys: readonly K[]) {
    this.keys = keys
    const zero = () => Object.fromEntries(keys.map(k => [k, 0])) as Record<K, number>
    this.goal = zero(); this.cur = zero(); this.vel = zero()
  }
  clear(): void { for (const k of this.keys) this.goal[k] = 0 }
  reset(): void { this.fresh = true }
  step(dt: number, stiff: number, damp: number): void {
    const n = Math.max(1, Math.ceil(dt * 90)), h = Math.min(dt, 0.1) / n
    for (const k of this.keys) {
      if (this.fresh) { this.cur[k] = this.goal[k]; this.vel[k] = 0; continue }
      for (let i = 0; i < n; i++) {
        this.vel[k] += ((this.goal[k] - this.cur[k]) * stiff - this.vel[k] * damp) * h
        this.cur[k] += this.vel[k] * h
      }
    }
    this.fresh = false
  }
}

/** Instanzierte Schwebeteilchen (Blütenblätter, Splitter, Sterne). */
export class Motes {
  readonly mesh: THREE.InstancedMesh
  private max: number
  private next = 0
  private p: Float32Array; private v: Float32Array
  /** Alter, Lebensdauer, Größe, Schwerkraft, Drall */
  private d: Float32Array
  private dummy = new THREE.Object3D()
  private col = new THREE.Color()
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, max: number) {
    this.max = max
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.d = new Float32Array(max * 5)
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), max)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, this.col)
    this.mesh.count = 0
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  /** color darf über mul > 1 leuchten */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, mul = 1, grav = 0): void {
    const i = this.next
    this.next = (i + 1) % this.max
    const { p, v, d } = this, j = i * 3, k = i * 5
    p[j] = x; p[j + 1] = y; p[j + 2] = z; v[j] = vx; v[j + 1] = vy; v[j + 2] = vz
    d[k] = 0; d[k + 1] = life; d[k + 2] = size; d[k + 3] = grav; d[k + 4] = rnd(0, 6.28)
    this.mesh.setColorAt(i, this.col.setHex(color).multiplyScalar(mul))
    this.mesh.instanceColor!.needsUpdate = true
  }
  update(dt: number): void {
    const { p, v, d, dummy } = this
    let alive = false
    const drag = Math.pow(0.35, dt)
    for (let i = 0; i < this.max; i++) {
      const j = i * 3, k = i * 5
      let s = 0
      if (d[k] < d[k + 1]) {
        d[k] += dt
        v[j] *= drag; v[j + 2] *= drag; v[j + 1] = v[j + 1] * drag - d[k + 3] * dt
        p[j] += v[j] * dt; p[j + 1] = Math.max(0.04, p[j + 1] + v[j + 1] * dt); p[j + 2] += v[j + 2] * dt
        const u = d[k] / d[k + 1]
        s = d[k + 2] * Math.max(0, Math.min(1, u * 8, (1 - u) * 2.5))
        alive = true
      }
      dummy.position.set(p[j], p[j + 1], p[j + 2])
      dummy.rotation.set(d[k] * 3 + d[k + 4], d[k + 4] + d[k] * 2, d[k + 4] * 2)
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      this.mesh.setMatrixAt(i, dummy.matrix)
    }
    this.mesh.count = alive ? this.max : 0
    this.mesh.visible = alive
    this.mesh.instanceMatrix.needsUpdate = true
  }
  clear(): void { this.d.fill(0); this.mesh.count = 0; this.mesh.visible = false }
}

export function petalGeo(): THREE.BufferGeometry {
  const g = slab([[0, -0.5], [0.34, -0.1], [0.3, 0.38], [0.08, 0.5], [0, 0.36], [-0.08, 0.5], [-0.3, 0.38], [-0.34, -0.1]], 0.04, 0)
  g.deleteAttribute('uv')
  return g
}

/** Weicher Kontaktschatten; ring > 0: farbiger Außenring */
export function blob(scene: THREE.Scene, r: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float a = smoothstep(1.0, 0.3, length(vUv)); gl_FragColor = vec4(0.04, 0.015, 0.09, a * 0.6); }',
  }))
  m.scale.setScalar(r)
  m.userData.r = r
  m.renderOrder = 1
  m.visible = false
  scene.add(m)
  return m
}

// ================================================================ Leuchtband (Klingenspur)
const TR = 14, SUB = 4, TN = (TR - 1) * SUB + 1
/** Catmull-Rom */
const spline = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
class Trail {
  readonly mesh: THREE.Mesh
  private pts = new Float32Array(TR * 6)
  private a = new Float32Array(TR)
  private pos = new THREE.BufferAttribute(new Float32Array(TN * 9), 3)
  private col = new THREE.BufferAttribute(new Float32Array(TN * 9), 3)
  private tip = new THREE.Color(); private mid = new THREE.Color()
  private empty = true
  constructor(scene: THREE.Scene, tip: number, mid: number) {
    this.tip.setHex(tip); this.mid.setHex(mid)
    const g = new THREE.BufferGeometry(), idx: number[] = []
    for (let i = 0; i < TN - 1; i++) {
      const v = i * 3
      idx.push(v, v + 3, v + 1, v + 1, v + 3, v + 4, v + 1, v + 4, v + 2, v + 2, v + 4, v + 5)
    }
    g.setAttribute('position', this.pos); g.setAttribute('color', this.col); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  clear(): void { this.a.fill(0); this.empty = true; this.mesh.visible = false }
  /** base/tip in Welt, strength 0..1 */
  push(base: THREE.Vector3, tip: THREE.Vector3, strength: number, dt: number): void {
    const p = this.pts, a = this.a
    p.copyWithin(6, 0, (TR - 1) * 6); a.copyWithin(1, 0, TR - 1)
    p[0] = base.x; p[1] = base.y; p[2] = base.z; p[3] = tip.x; p[4] = tip.y; p[5] = tip.z
    if (this.empty) { for (let i = 1; i < TR; i++) p.copyWithin(i * 6, 0, 6); this.empty = false }
    a[0] = strength
    let max = 0
    for (let i = 0; i < TR; i++) {
      if (i) a[i] = Math.max(0, a[i] - dt * 2.5)
      max = Math.max(max, a[i])
    }
    const out = this.pos.array as Float32Array, col = this.col.array as Float32Array
    for (let n = 0; n < TN; n++) {
      const i = Math.min(TR - 2, (n / SUB) | 0), t = n / SUB - i, q = n * 9
      const j0 = Math.max(0, i - 1) * 6, j1 = i * 6, j2 = j1 + 6, j3 = Math.min(TR - 1, i + 2) * 6
      for (let k = 0; k < 3; k++) {
        const base = spline(p[j0 + k], p[j1 + k], p[j2 + k], p[j3 + k], t), top = spline(p[j0 + 3 + k], p[j1 + 3 + k], p[j2 + 3 + k], p[j3 + 3 + k], t)
        out[q + k] = base; out[q + 3 + k] = base + (top - base) * 0.75; out[q + 6 + k] = top
      }
      const f = (a[i] + (a[i + 1] - a[i]) * t) * (1 - n / TN) ** 1.3
      col[q] = 0; col[q + 1] = 0; col[q + 2] = 0
      col[q + 3] = this.mid.r * f; col[q + 4] = this.mid.g * f; col[q + 5] = this.mid.b * f
      col[q + 6] = this.tip.r * f * 2; col[q + 7] = this.tip.g * f * 2; col[q + 8] = this.tip.b * f * 2
    }
    this.pos.needsUpdate = this.col.needsUpdate = true
    this.mesh.visible = max > 0.01
  }
}

// ================================================================ Boss 5: Modell
const BARK = 0x4a3226, BARK2 = 0x8c6844, STONE = 0x6e7080, STONE2 = 0xaaa8b4, MOSS = 0x3f6b30, MOSS2 = 0x8cbc48
const FERN = 0x2f7c44, PINK = 0xff86b4, PINK2 = 0xffd8e8, TILE = 0x2c5660, TILE2 = 0x58909a, BRONZE = 0x9a6424, BRONZE2 = 0xf0b854
const GLUT = 0xff7a1c
const W = {
  root: 0, hips: 1, torso: 2, head: 3, beard: 4, armR: 5, foreR: 6, sickle: 7, armL: 8, foreL: 9,
  legR: 10, shinR: 11, legL: 12, shinL: 13, rage: 14, eyeG: 15, eyeR: 16, seeds: 17, hat: 18, brR: 19, brL: 20,
} as const

/** Stein: verbeulte, facettierte Kugel */
const rock = (rx: number, ry: number, rz: number, p: V3, r: V3 = [0, 0, 0], c = STONE, c2 = STONE2) =>
  part(jitter(ball(rx, ry, rz, 9, 7), Math.min(rx, ry, rz) * 0.09, 5), { c, c2, p, r, flat: true })
const moss = (rx: number, ry: number, rz: number, p: V3) =>
  part(jitter(ball(rx, ry, rz, 11, 7), ry * 0.22, 11), { c: MOSS, c2: MOSS2, p })
const root = (pts: V3[], radii: number[], c = BARK, c2 = BARK2) => part(tube(pts, radii, 7), { c, c2, axis: 'v', flat: true })
/** zwei bis drei umeinander geflochtene Wurzeln zwischen zwei Punkten */
function braid(a: V3, b: V3, spread: number, r0: number, r1: number, n = 3, turns = 0.75): THREE.BufferGeometry[] {
  return Array.from({ length: n }, (_, k) => {
    const pts: V3[] = [0, 0.33, 0.66, 1].map(t => {
      const w = k / n * Math.PI * 2 + t * turns * Math.PI * 2, s = spread * (1 + Math.sin(t * Math.PI) * 0.35)
      return [a[0] + (b[0] - a[0]) * t + Math.cos(w) * s, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + Math.sin(w) * s]
    })
    return root(pts, [r0, (r0 + r1) * 0.55, r1])
  })
}
function blossom(x: number, y: number, z: number, s: number, out: THREE.BufferGeometry[]): void {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + x * 3
    out.push(part(ball(0.11 * s, 0.045 * s, 0.085 * s, 6, 4), { c: PINK, c2: PINK2, axis: 'x', p: [x + Math.cos(a) * 0.1 * s, y, z + Math.sin(a) * 0.1 * s], r: [0, -a, 0.25], glow: 0.18, line: false }))
  }
  out.push(part(ball(0.05 * s, 0.05 * s, 0.05 * s, 6, 4), { c: 0xffd040, glow: 1.2, p: [x, y + 0.03 * s, z], line: false }))
}
/** Blütenzweig: Ast mit Büscheln */
function branch(pts: V3[], s: number): THREE.BufferGeometry[] {
  const out = [root(pts, [0.14 * s, 0.09 * s, 0.03])]
  for (let i = 1; i < pts.length; i++) {
    const [x, y, z] = pts[i]
    out.push(part(jitter(ball(0.3 * s, 0.2 * s, 0.3 * s, 9, 6), 0.05 * s, 14), { c: 0xe8709c, c2: PINK2, p: [x, y + 0.04, z], glow: 0.1 }))
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + i
      blossom(x + Math.cos(a) * 0.26 * s, y + 0.14 * s + (k % 2) * 0.09, z + Math.sin(a) * 0.26 * s, s * 1.15, out)
    }
  }
  return out
}
function fern(x: number, y: number, z: number, yaw: number, s: number): THREE.BufferGeometry[] {
  return [-0.7, 0, 0.7].map(d => {
    const a = yaw + d, dx = Math.sin(a), dz = Math.cos(a)
    return part(tube([[x, y, z], [x + dx * 0.35 * s, y + 0.4 * s, z + dz * 0.35 * s], [x + dx * 0.85 * s, y + 0.18 * s, z + dz * 0.85 * s]], [0.05 * s, 0.17 * s, 0], 6, 0.22), { c: FERN, c2: MOSS2, axis: 'v' })
  })
}
const crackLine = (pts: V3[]) => part(tube(pts, [CRACK_R, CRACK_R], 5), { c: GLUT, c2: 0xffc050, axis: 'v', glow: 2.2, line: false })

function wardenHand(s: number): THREE.BufferGeometry[] {
  return [
    rock(0.44, 0.4, 0.4, [0, -1.5, 0.05]),
    moss(0.3, 0.14, 0.3, [s * 0.1, -1.17, 0]),
    ...[-1, 0, 1].map(k => root([[k * 0.24, -1.6, 0.22], [k * 0.3, -1.92, 0.36], [k * 0.26, -2.13, 0.14]], [0.17, 0.13, 0.05])),
    root([[-s * 0.3, -1.45, 0.2], [-s * 0.5, -1.65, 0.42], [-s * 0.36, -1.92, 0.5]], [0.17, 0.12, 0.05]),
  ]
}

function wardenGeo(): THREE.BufferGeometry {
  const P: Parts = Array.from({ length: 21 }, () => [])
  const C: Parts = Array.from({ length: 21 }, () => [])
  // ---- Hüfte
  P[W.hips].push(
    part(jitter(ball(0.95, 0.55, 0.7, 12, 8), 0.06, 6), { c: BARK, c2: BARK2, flat: true }),
    part(hoop(0.86, 0.14, 20), { c: BARK2, p: [0, 0.14, 0], s: [1.05, 1.2, 0.82] }),
    ...[-2, -1, 0, 1, 2].map(k => rock(0.2, 0.42, 0.1, [k * 0.38, -0.3, 0.68 - k * k * 0.06], [-0.2, k * 0.3, k * 0.1])),
    ...[-1, 0, 1].map(k => moss(0.28, 0.12, 0.2, [k * 0.55, 0.2, 0.6])),
  )
  // ---- Rumpf: geflochtene Wurzeln, Steinbrust, breite Schultern
  P[W.torso].push(
    part(jitter(ball(0.9, 1.05, 0.62, 12, 10), 0.08, 5), { c: 0x2e1e18, c2: BARK, p: [0, 0.9, -0.05], flat: true }),
    ...both(s => [
      root([[s * 0.5, -0.1, 0.45], [-s * 0.15, 0.55, 0.72], [s * 0.55, 1.2, 0.7], [s * 1.25, 1.75, 0.35]], [0.2, 0.25, 0.27, 0.26]),
      root([[s * 0.95, -0.1, 0], [s * 0.75, 0.6, 0.45], [s * 1.05, 1.15, 0.2], [s * 1.4, 1.65, -0.25]], [0.21, 0.24, 0.25, 0.22]),
      root([[s * 0.35, -0.15, -0.5], [s * 0.85, 0.7, -0.62], [s * 0.6, 1.45, -0.68], [s * 1.25, 1.95, -0.3]], [0.22, 0.26, 0.26, 0.2]),
      rock(0.82, 0.55, 0.78, [s * 1.38, 1.86, -0.04], [0, s * 0.3, -s * 0.22]),
      rock(0.5, 0.36, 0.46, [s * 1.85, 1.55, 0.15], [0.2, 0, -s * 0.6]),
      moss(0.72, 0.26, 0.66, [s * 1.32, 2.28, -0.08]),
      moss(0.36, 0.18, 0.34, [s * 1.82, 1.98, 0.2]),
      ...fern(s * 1.75, 2.2, -0.35, s * 1.9, 1.05),
    ]),
    // Brustplatte mit eingelassenem Turmsiegel
    rock(0.66, 0.5, 0.24, [0, 1.2, 0.68], [-0.12, 0, 0]),
    part(hoop(0.27, 0.05, 20), { c: BRONZE2, p: [0, 1.2, 0.93], r: [Math.PI / 2 - 0.12, 0, 0], glow: 0.3 }),
    part(slab([[0, 0.16], [0.12, 0], [0, -0.16], [-0.12, 0]], 0.06, 0.02), { c: 0xffc040, glow: 2, p: [0, 1.2, 0.92] }),
    rock(0.42, 0.28, 0.18, [0, 0.55, 0.7]),
    // Rückenplatten
    rock(0.95, 0.62, 0.3, [0, 1.45, -0.68], [0.2, 0, 0]),
    rock(0.7, 0.42, 0.26, [0, 0.62, -0.68], [-0.1, 0, 0]),
    moss(0.85, 0.3, 0.45, [0, 2.0, -0.6]),
    ...fern(0.2, 2.15, -0.7, Math.PI, 1.2),
  )
  P[W.brR].push(...branch([[0, 0, 0], [-0.35, 0.55, -0.2], [-0.9, 0.85, -0.3], [-0.7, 1.35, -0.55]], 1.15))
  P[W.brL].push(...branch([[0, 0, 0], [0.3, 0.45, -0.3], [0.85, 0.65, -0.2], [1.15, 1.0, -0.55]], 1.0))
  // Zeichen der Wut: Dornenkranz auf Rücken und Schultern
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) / 3
    P[W.rage].push(part(tube([[a * 1.5, 1.7 - a * a * 0.3, -0.7], [a * 2.3, 2.5 - a * a * 0.5, -1.15], [a * 2.55, 3.15 - a * a * 0.8, -0.85]], [0.22, 0.13, 0], 6), { c: 0x3a1c1c, c2: 0x9a3a30, axis: 'v', flat: true }))
    P[W.rage].push(part(spike(0.09, 0.5, 5), { c: 0xff5020, c2: 0xffd060, glow: 2.2, p: [a * 2.3, 2.5 - a * a * 0.5, -1.15], r: [-0.3, 0, -a * 0.9] }))
  }
  // ---- Kopf
  P[W.head].push(
    root([[0, -0.6, -0.2], [0, -0.1, 0]], [0.5, 0.45]),
    part(jitter(ball(0.68, 0.62, 0.6, 12, 9), 0.035, 7), { c: BARK, c2: BARK2, flat: true }),
    // dunkle Augenhöhle, Brauenbalken, Nase
    part(ball(0.53, 0.22, 0.14, 12, 8), { c: 0x140c0a, p: [0, 0.07, 0.53] }),
    ...both(s => [
      root([[s * 0.02, 0.22, 0.66], [s * 0.3, 0.34, 0.68], [s * 0.66, 0.3, 0.46]], [0.09, 0.13, 0.05]),
      rock(0.18, 0.2, 0.18, [s * 0.5, -0.2, 0.42]),
    ]),
    rock(0.13, 0.25, 0.17, [0, -0.1, 0.66], [-0.2, 0, 0], BARK2, 0xb89468),
  )
  for (const s of [-1, 1]) {
    P[W.eyeG].push(part(ball(0.165, 0.105, 0.07, 10, 7), { c: 0xffd040, glow: 3, p: [s * 0.24, 0.07, 0.65], r: [0, s * 0.3, s * 0.18], line: false }))
    P[W.eyeR].push(part(ball(0.2, 0.11, 0.09, 10, 7), { c: 0xff4a12, glow: 3.4, p: [s * 0.25, 0.07, 0.66], r: [0, s * 0.3, s * 0.45], line: false }),
      part(tube([[s * 0.36, 0.1, 0.66], [s * 0.66, 0.24, 0.5], [s * 0.95, 0.52, 0.3]], [0.06, 0.035, 0], 5), { c: 0xff6a18, glow: 2.6, line: false }))
  }
  // ---- Bart aus Ranken
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.13, len = 1.55 - Math.abs(i) * 0.19 + (i % 2) * 0.12
    P[W.beard].push(part(tube([[x, 0.08, 0.02 - i * i * 0.012], [x * 1.25 + Math.sin(i * 2.3) * 0.09, -len * 0.45, 0.26], [x * 1.1 - Math.sin(i * 1.7) * 0.1, -len, 0.16]], [0.11, 0.085, 0.015], 6), { c: i % 2 ? 0x6c8c4a : 0x5a7840, c2: 0xc8dca0, axis: 'v' }))
    if (i % 3 === 0) P[W.beard].push(part(ball(0.075, 0.075, 0.075, 6, 5), { c: PINK, glow: 0.4, p: [x * 1.2, -len * 0.62, 0.35] }))
  }
  P[W.beard].push(...both(s => [part(tube([[s * 0.06, 0.2, 0.1], [s * 0.42, 0.1, 0.16], [s * 0.72, -0.38, 0.04]], [0.13, 0.11, 0.01], 6), { c: 0x86a85c, c2: 0xd8e8b0, axis: 'v' })]))
  // ---- Dach-Hut aus Ziegelreihen (vorn hochgeklappt, damit die Augen sichtbar bleiben)
  const hat = P[W.hat]
  hat.push(part(lathe([[0.62, -0.04], [1.5, 0], [1.02, 0.3], [0.5, 0.66], [0.16, 0.86], [0, 0.88]], 20), { c: 0x1c3238, c2: TILE, flat: true }))
  for (const [r, y, n, len] of [[1.42, 0.1, 22, 0.42], [1.02, 0.37, 17, 0.4], [0.64, 0.62, 12, 0.36]] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i + (n % 2) * 0.5) / n * Math.PI * 2
      hat.push(part(tube([[Math.sin(a) * r * 1.09, y - 0.06, Math.cos(a) * r * 1.09], [Math.sin(a) * (r - len * 0.8), y + len * 0.6, Math.cos(a) * (r - len * 0.8)]], [0.13, 0.085], 6, 0.75), { c: TILE, c2: TILE2, axis: 'v' }))
    }
  }
  hat.push(
    part(hoop(1.5, 0.06, 36), { c: BRONZE, c2: BRONZE2, p: [0, -0.02, 0] }),
    part(lathe([[0.22, 0.8], [0.27, 0.9], [0.1, 0.98], [0.16, 1.1], [0, 1.28]], 10), { c: BRONZE, c2: BRONZE2, glow: 0.25 }),
    ...[0, 1, 2, 3, 4].map(i => { const a = i * 1.2566 + 0.63; return part(tube([[Math.sin(a) * 1.45, 0.02, Math.cos(a) * 1.45], [Math.sin(a) * 1.68, 0.14, Math.cos(a) * 1.68], [Math.sin(a) * 1.72, 0.34, Math.cos(a) * 1.72]], [0.09, 0.05, 0], 5), { c: BRONZE, c2: BRONZE2, axis: 'v' }) }),
    moss(0.3, 0.12, 0.3, [0.66, 0.6, -0.35]), moss(0.24, 0.1, 0.24, [-0.95, 0.36, 0.25]),
  )
  blossom(0.7, 0.72, -0.32, 1.4, hat); blossom(-0.98, 0.48, 0.3, 1.2, hat)
  // ---- Arme
  for (const [s, up, fore] of [[-1, W.armR, W.foreR], [1, W.armL, W.foreL]] as const) {
    P[up].push(
      ...braid([0, 0.05, 0], [s * 0.08, -1.25, 0], 0.19, 0.26, 0.21),
      rock(0.5, 0.4, 0.5, [s * 0.14, -0.18, 0], [0, 0, -s * 0.3]),
      moss(0.36, 0.14, 0.36, [s * 0.2, 0.18, 0]),
    )
    P[fore].push(
      ...braid([0, 0.02, 0], [0, -1.25, 0], 0.2, 0.24, 0.27),
      part(lathe([[0.42, -1.18], [0.5, -0.95], [0.46, -0.52], [0.34, -0.42]], 9), { c: STONE, c2: STONE2, flat: true }),
      ...[-1.12, -0.55].map(y => part(hoop(0.46, 0.055, 16), { c: BRONZE, c2: BRONZE2, p: [0, y, 0] })),
      moss(0.22, 0.12, 0.3, [s * 0.4, -0.7, 0]),
      ...wardenHand(s),
    )
    C[up].push(crackLine([[s * 0.66, -0.02, 0.2], [s * 0.6, -0.22, 0.42], [s * 0.3, -0.34, 0.48]]))
    C[fore].push(crackLine([[0.1, -0.55, 0.48], [-0.08, -0.75, 0.5], [0.12, -0.94, 0.51]]), crackLine([[-s * 0.1, -1.3, 0.45], [s * 0.1, -1.52, 0.46], [-s * 0.04, -1.74, 0.41]]))
  }
  // ---- Gartensichel: Griff im Ursprung, Stange nach +y, Klinge biegt sich nach +x
  P[W.sickle].push(
    part(tube([[0, -1.0, 0], [0.05, 0.6, 0.02], [-0.03, 1.8, 0], [0, 2.45, 0]], [0.13, 0.12, 0.11, 0.13], 8), { c: 0x3a2418, c2: 0x7a5434, axis: 'v' }),
    ...[-0.95, -0.35, 0.35, 1.9, 2.4].map(y => part(hoop(0.15, 0.04, 12), { c: BRONZE, c2: BRONZE2, p: [0, y, 0] })),
    part(spike(0.14, 0.4, 6), { c: BRONZE2, p: [0, -0.98, 0], r: [Math.PI, 0, 0] }),
    part(slab([[-0.12, -0.15], [0.3, 0.1], [0.95, 0.42], [1.65, 0.28], [2.05, -0.2], [2.14, -0.95], [1.76, -0.28], [1.3, 0.0], [0.75, -0.02], [0.18, -0.28], [-0.12, -0.45]], 0.1, 0.035), { c: BRONZE, c2: BRONZE2, p: [0, 2.55, 0] }),
    // Schneide
    part(tube([[0.18, 2.27, 0], [0.75, 2.52, 0], [1.3, 2.54, 0], [1.76, 2.27, 0], [2.14, 1.6, 0]], [0.03, 0.045, 0.045, 0.035, 0], 5), { c: 0xffe4a0, glow: 1.5 }),
    part(tube([[-0.05, 2.7, 0.08], [0.4, 2.9, 0.08], [1.0, 2.95, 0.08]], [0.02, 0.035, 0], 5), { c: 0x2c6a58 }),
    part(spike(0.17, 0.55, 5), { c: BRONZE, c2: BRONZE2, p: [-0.12, 2.6, 0], r: [0, 0, 1.3] }),
    ...fern(0, 2.3, 0.05, 0.4, 0.55),
  )
  // ---- Beine: Wurzelsäulen mit Steinfüßen
  for (const [s, leg, shin] of [[-1, W.legR, W.shinR], [1, W.legL, W.shinL]] as const) {
    P[leg].push(...braid([0, 0.1, 0], [s * 0.1, -0.9, 0.05], 0.2, 0.3, 0.27))
    P[shin].push(
      ...braid([0, 0.05, 0], [s * 0.05, -0.8, 0], 0.18, 0.28, 0.31),
      rock(0.34, 0.3, 0.26, [0, -0.02, 0.36]),
      rock(0.55, 0.26, 0.72, [s * 0.05, -0.76, 0.15]),
      moss(0.3, 0.1, 0.36, [s * 0.05, -0.52, 0.25]),
      ...[-1, 0, 1].map(k => root([[k * 0.3, -0.7, 0.55], [k * 0.45, -0.86, 0.9], [k * 0.52, -0.99, 1.05]], [0.16, 0.11, 0.03])),
      root([[s * 0.35, -0.7, -0.2], [s * 0.7, -0.92, -0.4], [s * 0.95, -0.99, -0.45]], [0.15, 0.09, 0.02]),
    )
    C[shin].push(crackLine([[0.1, -0.18, 0.6], [-0.08, -0.4, 0.52], [0.06, -0.6, 0.55]]))
  }
  // Samen in der linken Hand
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    P[W.seeds].push(part(ball(0.14, 0.19, 0.14, 8, 6), { c: 0x80c040, c2: 0xfff080, glow: 1.6, p: [Math.cos(a) * 0.27, Math.sin(i * 2) * 0.14, Math.sin(a) * 0.27] }))
  }
  // ---- Glutrisse auf Rumpf, Kopf, Hut
  C[W.torso].push(
    crackLine([[-0.1, 0.98, 0.96], [-0.3, 0.86, 0.94], [-0.36, 0.62, 0.9], [-0.55, 0.45, 0.82]]),
    crackLine([[0.12, 1.02, 0.96], [0.36, 0.84, 0.93], [0.3, 0.6, 0.9], [0.46, 0.25, 0.8]]),
    crackLine([[0.22, 1.32, 0.96], [0.5, 1.5, 0.9], [0.75, 1.55, 0.95], [1.0, 1.85, 0.75]]),
    crackLine([[-0.22, 1.34, 0.96], [-0.55, 1.45, 0.92], [-0.72, 1.72, 0.9], [-1.1, 1.9, 0.72]]),
    crackLine([[0, 1.95, -0.98], [-0.25, 1.55, -1.0], [0.1, 1.2, -0.99], [-0.15, 0.6, -0.96]]),
    ...both(s => [crackLine([[s * 0.95, 2.34, 0.45], [s * 1.35, 2.5, 0.25], [s * 1.6, 2.4, -0.2], [s * 1.95, 2.15, -0.1]])]),
  )
  C[W.head].push(crackLine([[0.12, 0.48, 0.46], [0.02, 0.36, 0.62], [0.1, 0.27, 0.68]]), ...both(s => [crackLine([[s * 0.3, -0.12, 0.59], [s * 0.45, -0.33, 0.55], [s * 0.34, -0.5, 0.45]])]))
  C[W.hat].push(...[0.6, 2.7, 4.4].map(a => crackLine([1.45, 1.08, 0.82, 0.4].map((r, i) => [Math.sin(a + (i % 2) * 0.22) * r, [0.14, 0.46, 0.6, 0.86][i], Math.cos(a + (i % 2) * 0.22) * r] as V3))))
  return bakeSkin(P, C)
}

// ================================================================ Boss 10: Modell (Maße wie der Held, später 1,4-fach)
const SKIN = 0xd4cce0, HAIR = 0x14102a, TIP = 0xffd060, ROBE = 0x9a94ae, ROBE2 = 0xd8d0c8, GOLD = 0xe8aa30
const NIGHT = 0x1c1838, EYE = 0xffb020, LIGHT = 0xfff0b8
const S = {
  root: 0, hips: 1, torso: 2, head: 3, armR: 4, foreR: 5, blade: 6, armL: 7, foreL: 8, legR: 9, kneeR: 10, legL: 11, kneeL: 12,
  tailR: 13, tailL: 14, orb: 15, brick: 16, wings: 23, zirkel: 24,
} as const
const BRICKS = 7

const goldLine = (pts: V3[], r = 0.014) => part(tube(pts, pts.map((_, i) => (i ? r : r * 0.8)), 4), { c: GOLD, glow: 0.7, line: false })

function mirrorGeo(): THREE.BufferGeometry {
  const P: Parts = Array.from({ length: 25 }, () => [])
  const C: Parts = Array.from({ length: 25 }, () => [])
  // ---- Kopf: Frisur des Helden
  const hair: THREE.BufferGeometry[] = []
  const lock = (a: V3, b: V3, c: V3, r: number) =>
    hair.push(part(tube([a, b, c].map(v => [v[0] * 0.9, 0.36 + (v[1] - 0.36) * 0.9, v[2] * 0.9] as V3), [r * 0.93, r * 0.66, 0], 6, 0.62), { c: HAIR, c2: TIP, axis: 'v', pow: 2.6, glow: 0, glow2: 0.9 }))
  lock([0.05, 0.56, 0.05], [0.14, 0.8, -0.02], [0.34, 0.86, -0.14], 0.17)
  lock([-0.08, 0.57, 0], [-0.24, 0.76, -0.1], [-0.5, 0.74, -0.2], 0.17)
  lock([0, 0.54, -0.1], [-0.02, 0.74, -0.34], [0.08, 0.72, -0.66], 0.2)
  lock([0.18, 0.48, -0.12], [0.42, 0.56, -0.3], [0.62, 0.45, -0.5], 0.16)
  lock([-0.18, 0.46, -0.14], [-0.44, 0.48, -0.34], [-0.6, 0.3, -0.55], 0.16)
  lock([0.1, 0.34, -0.26], [0.2, 0.26, -0.52], [0.26, 0.08, -0.66], 0.17)
  lock([-0.1, 0.32, -0.26], [-0.18, 0.18, -0.48], [-0.16, -0.02, -0.58], 0.17)
  lock([0.27, 0.45, 0.05], [0.47, 0.42, -0.02], [0.56, 0.18, 0.0], 0.12)
  lock([-0.27, 0.45, 0.05], [-0.47, 0.4, -0.04], [-0.54, 0.2, -0.04], 0.12)
  lock([0.06, 0.58, 0.14], [0.02, 0.55, 0.36], [-0.15, 0.45, 0.4], 0.13)
  lock([0.12, 0.57, 0.12], [0.22, 0.52, 0.32], [0.21, 0.43, 0.39], 0.11)
  lock([-0.1, 0.57, 0.1], [-0.26, 0.5, 0.28], [-0.37, 0.38, 0.3], 0.11)
  lock([0.2, 0.55, 0.06], [0.38, 0.48, 0.2], [0.42, 0.32, 0.26], 0.09)
  P[S.head].push(
    part(lathe([[0, -0.02], [0.12, 0.01], [0.26, 0.11], [0.325, 0.25], [0.325, 0.4], [0.26, 0.53], [0.13, 0.6], [0, 0.62]], 18), { c: SKIN }),
    part(new THREE.SphereGeometry(0.355, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), { c: HAIR, c2: 0x2c2450, p: [0, 0.33, -0.035], r: [-0.55, 0, 0], s: [1.02, 0.95, 1] }),
    ...hair,
    ...both(s => [
      part(ball(0.055, 0.085, 0.04, 8, 6), { c: SKIN, p: [s * 0.325, 0.27, 0] }),
      part(ball(0.082, 0.062, 0.032, 12, 8), { line: false, c: 0x181028, p: [s * 0.135, 0.265, 0.292], r: [0, s * 0.42, s * 0.2] }),
      part(ball(0.056, 0.046, 0.022, 10, 8), { line: false, c: EYE, glow: 2.6, p: [s * 0.135, 0.262, 0.318], r: [0, s * 0.42, s * 0.2] }),
      part(ball(0.009, 0.03, 0.008, 6, 4), { line: false, c: 0x200c00, p: [s * 0.14, 0.262, 0.341], r: [0, s * 0.42, 0] }),
      part(tube([[s * 0.045, 0.315, 0.32], [s * 0.14, 0.34, 0.325], [s * 0.24, 0.36, 0.262]], [0.008, 0.02, 0.008], 5), { line: false, c: 0x120c20 }),
    ]),
    part(tube([[-0.05, 0.11, 0.283], [0.0, 0.112, 0.296], [0.055, 0.108, 0.278]], [0.006, 0.01, 0.006], 5), { line: false, c: 0x584060 }),
    // Stirnreif
    part(slab([[0, 0.06], [0.035, 0], [0, -0.05], [-0.035, 0]], 0.02, 0.006), { c: LIGHT, glow: 2, p: [0, 0.44, 0.345], r: [-0.3, 0, 0] }),
  )
  // ---- Rumpf
  P[S.torso].push(
    part(lathe([[0, -0.03], [0.17, 0], [0.175, 0.14], [0.24, 0.34], [0.25, 0.46], [0.16, 0.56], [0, 0.58]], 14), { c: ROBE, c2: ROBE2, s: [1.08, 1, 0.78] }),
    part(slab([[-0.11, 0.54], [0.11, 0.54], [0.0, 0.2]], 0.04, 0.012), { c: NIGHT, p: [0, 0, 0.19], r: [0.04, 0, 0] }),
    ...both(s => [
      part(tube([[s * 0.14, 0.56, 0.17], [s * 0.07, 0.38, 0.225], [s * 0.012, 0.2, 0.195], [s * 0.02, 0.04, 0.16]], [0.024, 0.024, 0.022, 0.018], 6), { c: GOLD, glow: 0.6 }),
      goldLine([[s * 0.24, 0.44, 0.1], [s * 0.15, 0.3, 0.19], [s * 0.15, 0.1, 0.15]]),
      // Schulterstücke: kleine Dachecken
      part(slab([[0, 0.02], [s * 0.24, -0.02], [s * 0.36, 0.11], [s * 0.2, 0.08], [0, 0.11]], 0.26, 0.025), { c: GOLD, glow: 0.2, p: [s * 0.2, 0.47, 0] }),
    ]),
    part(hoop(0.2, 0.042), { c: NIGHT, p: [0, 0.07, 0], s: [1, 1, 0.78] }),
    part(slab([[0, 0.08], [0.06, 0], [0, -0.08], [-0.06, 0]], 0.04, 0.012), { c: LIGHT, glow: 1.6, p: [0, 0.07, 0.185] }),
    part(hoop(0.155, 0.075, 20), { c: ROBE2, c2: 0xf0e8e0, p: [0, 0.57, 0], r: [0.12, 0, 0], s: [1.05, 1.15, 0.95] }),
    part(hoop(0.14, 0.055, 18), { c: ROBE2, p: [0.01, 0.62, 0.005], r: [-0.14, 0, 0.1] }),
    goldLine([[-0.19, 0.57, 0.04], [0, 0.55, 0.22], [0.19, 0.57, 0.04]], 0.018),
  )
  // Zirkel-Ornament am Rücken
  P[S.zirkel].push(
    part(hoop(0.25, 0.018, 30), { c: GOLD, glow: 1.3, r: [Math.PI / 2, 0, 0], line: false }),
    part(hoop(0.17, 0.008, 24), { c: LIGHT, glow: 1.6, r: [Math.PI / 2, 0, 0], line: false }),
    ...both(s => [part(tube([[0, 0.3, 0], [s * 0.22, -0.34, 0]], [0.035, 0.006], 5), { c: GOLD, glow: 0.8 })]),
    part(ball(0.05, 0.05, 0.035, 8, 6), { c: LIGHT, glow: 2.4, p: [0, 0.3, 0] }),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => part(spike(0.022, 0.11, 4), { c: GOLD, glow: 1.2, p: [Math.cos(i * 0.785) * 0.25, Math.sin(i * 0.785) * 0.25, 0], r: [0, 0, i * 0.785 - Math.PI / 2], line: false })),
  )
  P[S.hips].push(part(ball(0.19, 0.12, 0.145, 12, 8), { c: NIGHT }))
  // ---- Mantelschöße (lang)
  for (const [s, b] of [[-1, S.tailR], [1, S.tailL]] as const) {
    P[b].push(
      part(slab([[-0.11, 0.02], [0.11, 0.02], [0.2 + s * 0.04, -0.7], [s * 0.04, -0.6], [-0.2 + s * 0.04, -0.7]], 0.035, 0.012), { c: ROBE2, c2: ROBE, flip: true }),
      goldLine([[-0.2 + s * 0.04, -0.7, -0.03], [s * 0.04, -0.6, -0.03], [0.2 + s * 0.04, -0.7, -0.03]], 0.024),
      goldLine([[0, -0.05, -0.035], [s * 0.05, -0.3, -0.035], [s * 0.12, -0.45, -0.035]]),
      goldLine([[-0.12, -0.4, -0.035], [0.12, -0.4, -0.035]], 0.01),
    )
  }
  // ---- Arme
  for (const [s, up, fore] of [[-1, S.armR, S.foreR], [1, S.armL, S.foreL]] as const) {
    P[up].push(
      part(tube([[0, 0.02, 0], [s * 0.015, -0.14, 0], [0, -0.29, 0]], [0.095, 0.085, 0.072], 8), { c: ROBE2, c2: ROBE, axis: 'v' }),
      part(ball(0.115, 0.095, 0.115, 10, 7), { c: ROBE2, p: [s * 0.015, -0.01, 0] }),
      part(hoop(0.082, 0.022, 12), { c: GOLD, glow: 0.5, p: [0, -0.25, 0] }),
    )
    P[fore].push(
      part(tube([[0, 0.01, 0], [0, -0.27, 0]], [0.066, 0.055], 8), { c: SKIN }),
      part(lathe([[0.07, -0.25], [0.085, -0.22], [0.11, -0.06], [0.074, -0.03]], 10), { c: ROBE2 }),
      ...[-0.23, -0.05].map(y => part(hoop(0.09, 0.017, 12), { c: GOLD, glow: 0.5, p: [0, y, 0] })),
      part(ball(0.078, 0.085, 0.082, 10, 8), { c: NIGHT, p: [0, -0.335, 0] }),
    )
  }
  // ---- Beine
  for (const [s, leg, knee] of [[-1, S.legR, S.kneeR], [1, S.legL, S.kneeL]] as const) {
    P[leg].push(part(tube([[0, 0.04, 0], [0, -0.18, 0.01], [0, -0.36, 0]], [0.125, 0.105, 0.082], 8), { c: NIGHT }))
    P[knee].push(
      part(tube([[0, 0.01, 0], [0, -0.14, 0]], [0.082, 0.07], 8), { c: NIGHT }),
      part(lathe([[0.082, -0.37], [0.095, -0.2], [0.125, -0.1], [0.1, -0.09]], 10), { c: ROBE }),
      part(hoop(0.115, 0.022, 14), { c: GOLD, glow: 0.5, p: [0, -0.12, 0] }),
      part(ball(0.105, 0.075, 0.175, 10, 7), { c: ROBE2, p: [0, -0.37, 0.065] }),
      part(ball(0.11, 0.03, 0.18, 10, 5), { c: GOLD, p: [0, -0.415, 0.065] }),
      part(slab([[-0.05, 0.06], [0.05, 0.06], [0, -0.08]], 0.03, 0.01), { c: GOLD, glow: 0.4, p: [s * 0.0, -0.15, 0.115] }),
    )
  }
  // ---- Klinge aus Licht (Griff im Ursprung, nach +y)
  P[S.blade].push(
    part(tube([[0, -0.13, 0], [0, 0.12, 0]], [0.032, 0.032], 7), { c: NIGHT }),
    part(ball(0.05, 0.05, 0.05, 8, 6), { c: GOLD, p: [0, -0.15, 0] }),
    part(slab([[-0.24, 0.06], [-0.07, -0.03], [0.07, -0.03], [0.24, 0.06], [0.06, 0.05], [-0.06, 0.05]], 0.08, 0.015), { c: GOLD, glow: 0.5, p: [0, 0.13, 0] }),
    part(slab([[-0.085, 0], [0.085, 0], [0.095, 0.95], [0, 1.28], [-0.095, 0.95]], 0.03, 0.012), { c: 0xffd878, c2: 0xfff4d0, glow: 1.5, p: [0, 0.18, 0] }),
    part(tube([[0, 0.2, 0], [0, 1.4, 0]], [0.03, 0.008], 5), { c: 0xffffff, glow: 3, line: false }),
  )
  // ---- schwebende Mauersteine (zerbrochener Heiligenschein)
  for (let i = 0; i < BRICKS; i++) {
    const w = 0.13 + (i % 3) * 0.02
    P[S.brick + i].push(
      part(jitter(slab([[-w, -0.075], [w, -0.085], [w * (i % 2 ? 0.75 : 1), 0.08], [-w, 0.07]], 0.11, 0.025), 0.012, 14), { c: 0x8a84a0, c2: 0xd0c8d8, flat: true }),
      goldLine([[-w, 0.005, 0.072], [w * 0.85, -0.005, 0.072]], 0.012),
      goldLine([[0.02, -0.08, 0.072], [0.02, 0.0, 0.072]], 0.012),
    )
  }
  // ---- Zorn (letzter Abschnitt): Fächer aus Lichtklingen
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = 0.25 + i * 0.5
    P[S.wings].push(part(slab([[-0.035, 0], [0.035, 0], [0.075, 0.5], [0, 0.95 - i * 0.14], [-0.075, 0.5]], 0.02, 0.008), { c: 0xffc050, c2: 0xfff4d0, glow: 1.7, p: [s * Math.cos(a - 0.2) * 0.5, Math.sin(a - 0.2) * 0.5, 0], r: [0, 0, s * (a - Math.PI / 2)] }))
  }
  // Orb (Ladung in der Hand bzw. über dem Kopf), Größe per Knochen
  P[S.orb].push(
    part(ball(0.13, 0.13, 0.13, 12, 9), { c: 0xff2450, c2: 0xff8090, glow: 1.7, line: false }),
    ...[0, 1, 2, 3, 4, 5].map(i => part(spike(0.05, 0.3, 4), { c: HOSTILE, glow: 1.6, r: [i < 2 ? i * Math.PI : i < 4 ? Math.PI / 2 : 0, 0, i < 4 ? 0 : (i === 4 ? 1 : -1) * Math.PI / 2], line: false })),
  )
  // Risse: Gold bricht durch
  C[S.head].push(part(tube([[0.2, 0.5, 0.27], [0.17, 0.4, 0.31], [0.24, 0.3, 0.29], [0.2, 0.16, 0.28]], [CRACK_R, CRACK_R], 5), { c: 0xffb030, glow: 2.4, line: false, s: 1 }))
  C[S.torso].push(
    ...both(s => [part(tube([[s * 0.02, 0.3, 0.16], [s * 0.13, 0.36, 0.14], [s * 0.17, 0.22, 0.09]], [CRACK_R, CRACK_R], 5), { c: 0xffb030, glow: 2.4, line: false })]),
  )
  return bakeSkin(P, C)
}

// ================================================================ Lange Schals wie Bauplanpapier
const SG = 16
class PlanScarf {
  readonly mesh: THREE.Mesh
  private p = new Float32Array(SG * 6)
  private o = new Float32Array(SG * 6)
  private pos = new THREE.BufferAttribute(new Float32Array(SG * 12), 3)
  private started = false
  readonly fade = { value: 1 }
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(SG * 8), idx: number[] = []
    for (let s = 0; s < 2; s++) for (let i = 0; i < SG; i++) {
      const v = (s * SG + i) * 2
      uv.set([0, i / (SG - 1), 1, i / (SG - 1)], v * 2)
      if (i < SG - 1) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3)
    }
    this.pos.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', this.pos)
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uFade: this.fade },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uFade; varying vec2 vUv;
        void main() {
          if (fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.99, 78.23))) * 43758.5) > uFade) discard;
          // zerrissenes Ende
          if (vUv.y > 0.9 + 0.1 * abs(fract(vUv.x * 2.5) - 0.5) * 2.0 - 0.04) discard;
          vec3 c = mix(vec3(0.78, 0.76, 0.82), vec3(0.5, 0.62, 0.95), vUv.y * 0.8);
          float grid = max(step(0.9, fract(vUv.x * 4.0)), step(0.82, fract(vUv.y * 17.0)));
          c = mix(c, vec3(0.25, 0.36, 0.72), grid * 0.6);
          float edge = step(0.86, abs(vUv.x - 0.5) * 2.0);
          c = mix(c, vec3(1.7, 1.15, 0.35), edge);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  reset(): void { this.started = false }
  update(a: THREE.Vector3, bx: number, bz: number, dt: number, time: number): void {
    const sx = -bz, sz = bx, h = Math.min(dt, 1 / 30), damp = Math.pow(0.04, h), out = this.pos.array as Float32Array
    for (let s = 0; s < 2; s++) {
      const side = s ? -1 : 1, seg = (s ? 2.6 : 3.6) / (SG - 1), p = this.p, o = this.o, off = s * SG * 3
      const ax = a.x + sx * side * 0.14, az = a.z + sz * side * 0.14
      if (!this.started || Math.abs(p[off] - ax) + Math.abs(p[off + 2] - az) > 3) {
        for (let i = 0; i < SG; i++) {
          const j = off + i * 3
          p[j] = ax + (bx + sx * side * 0.35) * seg * i * 0.8; p[j + 1] = Math.max(0.15, a.y - seg * i * 0.2); p[j + 2] = az + (bz + sz * side * 0.35) * seg * i * 0.8
          o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2]
        }
      }
      for (let i = 1; i < SG; i++) {
        const j = off + i * 3, wave = Math.sin(time * 5 - i * 0.7 + side * 2)
        const fx = bx * 8 + sx * (wave * 6 + side * 5), fz = bz * 8 + sz * (wave * 6 + side * 5)
        const fy = -2.5 + Math.sin(time * 4.2 - i * 0.55 + side) * 7 + (1 - i / SG) * 3
        for (let k = 0; k < 3; k++) {
          const cur = p[j + k], v = (cur - o[j + k]) * damp
          o[j + k] = cur
          p[j + k] = cur + v + (k === 0 ? fx : k === 1 ? fy : fz) * h * h
        }
      }
      p[off] = ax; p[off + 1] = a.y; p[off + 2] = az
      for (let i = 1; i < SG; i++) {
        const j = off + i * 3, k = j - 3
        const dx = p[j] - p[k], dy = p[j + 1] - p[k + 1], dz = p[j + 2] - p[k + 2], l = seg / (Math.hypot(dx, dy, dz) || 1)
        p[j] = p[k] + dx * l; p[j + 1] = Math.max(0.1, p[k + 1] + dy * l); p[j + 2] = p[k + 2] + dz * l
      }
      for (let i = 0; i < SG; i++) {
        const j = off + i * 3, n = i < SG - 1 ? j + 3 : j, m = i > 0 ? j - 3 : j
        const dx = p[n] - p[m], dz = p[n + 2] - p[m + 2], l = Math.hypot(dx, dz)
        const ux = l > 0.02 ? -dz / l : sx, uz = l > 0.02 ? dx / l : sz
        const w = 0.19 + Math.sin((i / SG) * 2.4) * 0.11, tw = Math.sin(time * 3.4 - i * 0.55 + side) * 0.7
        const q = (s * SG + i) * 6
        out[q] = p[j] + ux * w; out[q + 1] = p[j + 1] + tw * w; out[q + 2] = p[j + 2] + uz * w
        out[q + 3] = p[j] - ux * w; out[q + 4] = p[j + 1] - tw * w; out[q + 5] = p[j + 2] - uz * w
      }
    }
    this.started = true
    this.pos.needsUpdate = true
  }
}

// ================================================================ Nachbilder
class Ghost {
  readonly mesh: THREE.Mesh
  private mats = Array.from({ length: NB }, () => new THREE.Matrix4())
  private a = { value: 0 }
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry) {
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uB: { value: this.mats }, uA: this.a },
      vertexShader: `attribute float aBone; uniform mat4 uB[${NB}]; varying vec3 vN; varying vec3 vV;
        void main() {
          int b = int(aBone + 0.5);
          if (b >= ${CRACK}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 mv = modelViewMatrix * uB[b] * vec4(position, 1.0);
          vN = mat3(modelViewMatrix) * mat3(uB[b]) * normal; vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uA; varying vec3 vN; varying vec3 vV;
        void main() {
          float f = 1.0 - abs(dot(normalize(vN + 1e-5), normalize(vV)));
          gl_FragColor = vec4(mix(vec3(0.5, 0.06, 0.3), vec3(1.6, 1.0, 0.45), f * f) * uA * (0.18 + f), 1.0);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  take(r: Rig): void {
    for (let i = 0; i < NB; i++) this.mats[i].copy(r.mats[i])
    this.mesh.position.copy(r.mesh.position); this.mesh.rotation.copy(r.mesh.rotation); this.mesh.scale.copy(r.mesh.scale)
    this.a.value = 0.65
  }
  update(dt: number): void {
    this.a.value = Math.max(0, this.a.value - dt * 3)
    this.mesh.visible = this.a.value > 0
  }
  clear(): void { this.a.value = 0; this.mesh.visible = false }
}

// ================================================================ Posen
const KEYS = ['y', 'pitch', 'roll', 'spin', 'tx', 'ty', 'tz', 'hx', 'hy', 'arx', 'ary', 'arz', 'er', 'alx', 'aly', 'alz', 'el',
  'lrx', 'lrz', 'kr', 'llx', 'llz', 'kl', 'w', 'wy', 'wz', 'orb', 'blade', 'squash'] as const
type Key = typeof KEYS[number]
type Goal = Record<Key, number>

const DIE = 2.5
interface Boss {
  kind: 'waechter' | 'spiegel'
  rig: Rig
  motes: Motes
  trail: Trail
  shadow: THREE.Mesh
  pose: Spring<Key>
  scarf?: PlanScarf
  ghosts: Ghost[]
  id: number
  seen: boolean
  /** >= 0: stirbt seit */
  dying: number
  facing: number
  phase: number
  state: string
  attack: string
  /** letzter Angriff und Zeit seit seinem Ende */
  last: string
  since: number
  /** Zeit seit Angriffsbeginn */
  age: number
  emit: number
  ghostT: number
  ghostN: number
  seeded: boolean
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3()
const DEAD = { state: 'pause' } as Enemy

export class BossViews {
  private bosses: Boss[] = []

  constructor(scene: THREE.Scene) {
    this.bosses.push(this.makeWarden(scene), this.makeMirror(scene))
  }

  private base(scene: THREE.Scene, kind: Boss['kind'], rig: Rig, motes: Motes, trail: Trail, shadowR: number): Boss {
    return {
      kind, rig, motes, trail, shadow: blob(scene, shadowR), pose: new Spring(KEYS), ghosts: [], id: -1, seen: false, dying: -1,
      facing: 0, phase: 1, state: '', attack: '', last: '', since: 9, age: 0, emit: 0, ghostT: 0, ghostN: 0, seeded: false,
    }
  }

  private makeWarden(scene: THREE.Scene): Boss {
    const rig = new Rig(scene, wardenGeo())
    rig.umriss()
    const b = (i: number, p: number, x = 0, y = 0, z = 0) => rig.bone(i, p, x, y, z)
    b(W.root, -1); b(W.hips, W.root, 0, 1.95, 0); b(W.torso, W.hips, 0, 0.25, 0)
    b(W.head, W.torso, 0, 2.3, 0.6); b(W.beard, W.head, 0, -0.34, 0.5)
    for (const [s, up, fore] of [[-1, W.armR, W.foreR], [1, W.armL, W.foreL]] as const) {
      b(up, W.torso, s * 1.72, 1.72, 0.02); b(fore, up, s * 0.08, -1.25, 0)
    }
    b(W.sickle, W.foreR, 0, -1.6, 0.12)
    b(W.legR, W.hips, -0.66, -0.1, 0); b(W.shinR, W.legR, -0.1, -0.9, 0.05)
    b(W.legL, W.hips, 0.66, -0.1, 0); b(W.shinL, W.legL, 0.1, -0.9, 0.05)
    b(W.rage, W.torso); b(W.eyeG, W.head); b(W.eyeR, W.head); b(W.seeds, W.foreL, 0, -1.75, 0.35)
    b(W.hat, W.head, 0, 0.6, -0.14)
    b(W.brR, W.torso, -1.3, 2.15, -0.35); b(W.brL, W.torso, 1.3, 2.15, -0.35)
    return this.base(scene, 'waechter', rig, new Motes(scene, petalGeo(), 320), new Trail(scene, HOSTILE, 0xffa040), 2.9)
  }

  private makeMirror(scene: THREE.Scene): Boss {
    const geo = mirrorGeo()
    const rig = new Rig(scene, geo)
    rig.umriss()
    const b = (i: number, p: number, x = 0, y = 0, z = 0) => rig.bone(i, p, x, y, z)
    b(S.root, -1); b(S.hips, S.root, 0, 0.82, 0); b(S.torso, S.hips, 0, 0.03, 0); b(S.head, S.torso, 0, 0.6, 0)
    for (const [s, up, fore] of [[-1, S.armR, S.foreR], [1, S.armL, S.foreL]] as const) {
      b(up, S.torso, s * 0.29, 0.46, 0); b(fore, up, 0, -0.29, 0)
    }
    b(S.blade, S.foreR, 0, -0.335, 0)
    for (const [s, leg, knee] of [[-1, S.legR, S.kneeR], [1, S.legL, S.kneeL]] as const) { b(leg, S.hips, s * 0.125, -0.02, 0); b(knee, leg, 0, -0.36, 0) }
    b(S.tailR, S.hips, -0.13, 0.08, -0.15); b(S.tailL, S.hips, 0.13, 0.08, -0.15)
    b(S.orb, S.root)
    for (let i = 0; i < BRICKS; i++) b(S.brick + i, S.torso)
    b(S.wings, S.torso, 0, 0.5, -0.36); b(S.zirkel, S.torso, 0, 0.3, -0.27)
    const shard = new THREE.OctahedronGeometry(0.5).scale(0.45, 1.2, 0.2)
    const o = this.base(scene, 'spiegel', rig, new Motes(scene, shard, 260), new Trail(scene, 0xffc060, HOSTILE), 1.3)
    o.scarf = new PlanScarf(scene)
    o.ghosts = Array.from({ length: 3 }, () => new Ghost(scene, geo))
    return o
  }

  clear(): void { for (const o of this.bosses) this.hide(o) }

  private hide(o: Boss): void {
    o.id = -1; o.dying = -1
    o.rig.mesh.visible = false; o.shadow.visible = false
    o.motes.clear(); o.trail.clear()
    if (o.scarf) o.scarf.mesh.visible = false
    for (const g of o.ghosts) g.clear()
  }

  sync(list: Enemy[], alpha: number, time: number, dt: number): void {
    for (let i = 0; i < this.bosses.length; i++) this.bosses[i].seen = false
    for (let j = 0; j < list.length; j++) {
      const e = list[j]
      if (e.dead || (e.kind !== 'waechter' && e.kind !== 'spiegel')) continue
      for (let i = 0; i < this.bosses.length; i++) {
        const o = this.bosses[i]
        if (o.kind !== e.kind || o.seen) continue
        this.live(o, e, alpha, time, dt)
        break
      }
    }
    for (let i = 0; i < this.bosses.length; i++) {
      const o = this.bosses[i]
      if (!o.seen && o.id >= 0) this.die(o, time, dt)
      if (o.rig.mesh.visible || o.motes.mesh.visible) o.motes.update(dt)
    }
  }

  private live(o: Boss, e: Enemy, alpha: number, time: number, dt: number): void {
    const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha
    const goal = Math.PI / 2 - e.dir
    if (o.id !== e.id || o.dying >= 0) {
      this.hide(o)
      o.id = e.id; o.facing = goal; o.state = ''; o.attack = ''; o.last = ''; o.since = 9; o.age = 0; o.phase = e.bossPhase; o.seeded = false
      o.pose.reset(); o.scarf?.reset()
    }
    o.seen = true
    o.phase = e.bossPhase
    // Angriffswechsel merken (für Nachschwung)
    const acting = e.state === 'ziel' || e.state === 'angriff'
    const attack = acting ? e.attack : ''
    if (attack !== o.attack) {
      if (o.attack) { o.last = o.attack; o.since = 0 }
      o.attack = attack; o.age = 0; o.seeded = false
    } else { o.age += dt; o.since += dt }
    o.state = e.state
    const spin = o.kind === 'spiegel' && attack === 'wirbel' && e.t < 2.4
    const diff = Math.atan2(Math.sin(goal - o.facing), Math.cos(goal - o.facing))
    o.facing = spin ? goal : o.facing + diff * Math.min(1, dt * (o.kind === 'spiegel' ? 20 : 7))

    const m = o.rig.mesh
    m.visible = true
    m.position.set(x, Math.max(-3, e.y), z)
    const u = o.rig.toon.uniforms
    u.uTime.value = time
    u.aAnim.value.set(0, 0, 0, clamp01(e.spawn))
    // gedämpft: Bosse werden dauernd getroffen und sollen lesbar bleiben
    u.aFx.value.set(Math.min(0.12, Math.max(0, (e.flash - 0.05) * 2.5)), e.frozen, 0, 0)
    if (e.burn > 0) u.uTint.value.set(1, 0.36, 0.05, 0.17 + Math.sin(time * 13) * 0.05)
    else u.uTint.value.set(0.35, 0.65, 1, e.chill > 0 ? 0.22 : 0)
    u.uGlowMul.value = 1 + (e.bossPhase - 1) * 0.12

    o.pose.clear()
    if (o.kind === 'waechter') this.warden(o, e, time, dt)
    else this.mirror(o, e, time, dt, x, z)

    o.shadow.visible = e.spawn > 0.05 && e.y > -0.2
    o.shadow.position.set(x, 0.03, z)
    o.shadow.scale.setScalar((o.shadow.userData.r as number) / (1 + Math.max(0, e.y) * 0.12) * clamp01(e.spawn))
  }

  // -------------------------------------------------------------- Boss 5
  private warden(o: Boss, e: Enemy, time: number, dt: number): void {
    const P = o.pose.goal as Goal, p = e.bossPhase, rage = p >= 3 ? 1 : 0
    const br = Math.sin(time * (1.5 + p * 0.5))
    // Grundhaltung; im letzten Abschnitt geduckt, Arme weit
    P.y = br * 0.05 - rage * 0.22
    P.tx = 0.04 + br * 0.025 + rage * 0.26
    P.hx = -rage * 0.24
    P.arz = -0.2 - rage * 0.3; P.alz = 0.22 + rage * 0.36 + br * 0.02
    P.arx = -0.25 - rage * 0.15; P.er = -0.4 - rage * 0.3
    P.alx = -rage * 0.3; P.el = -0.25 - rage * 0.45
    P.lrz = -0.06 - rage * 0.14; P.llz = 0.06 + rage * 0.14
    /** Sichelneigung: Winkel von oben nach vorn */
    P.w = 0.12 + rage * 0.3; P.wz = -0.24; P.wy = Math.PI
    let stiff = 70, damp = 11
    const t = e.t, a = o.attack

    if (e.state === 'lauf') {
      const ph = e.phase * 0.85, s = Math.sin(ph), c = Math.cos(ph)
      P.y += Math.abs(c) * 0.24 - 0.14
      P.roll = s * 0.075; P.ty = s * 0.14; P.tx += 0.08; P.tz = -s * 0.05
      P.lrx = s * 0.55; P.llx = -s * 0.55
      P.kr = Math.max(0, -c) * 0.8; P.kl = Math.max(0, c) * 0.8
      P.alx += s * 0.4; P.arx += -s * 0.18
      // Stampfer
      const step = Math.sin(e.phase * 0.85 + 1.5708) > 0 ? 1 : -1
      if (step !== o.ghostN && o.pose.cur.y !== 0) {
        o.ghostN = step
        const m = o.rig.mesh.position
        for (let i = 0; i < 8; i++) { const an = rnd(0, 6.28); o.motes.emit(m.x + Math.cos(an) * 1.3, 0.1, m.z + Math.sin(an) * 1.3, Math.cos(an) * 2, rnd(0.5, 1.6), Math.sin(an) * 2, 0.6, rnd(0.2, 0.34), 0x8a7a60, 1, 3) }
      }
    }

    if (a === 'hieb') {
      stiff = 120; damp = 16
      if (t > 0.16) { // weit nach hinten ausholen
        const k = ease(o.age / 0.45), shake = Math.sin(time * 34) * 0.018 * k
        P.ty = -1.15 * k; P.tx = -0.08 * k + shake; P.wy = 0; P.arx = -0.55; P.arz = -1.35 * k; P.er = -0.35; P.w = 0.7 + 0.35 * k; P.wz = 0.55 * k
        P.alx = -1.1 * k; P.alz = 0.35; P.el = -0.6; P.y -= 0.22 * k; P.lrx = 0.35 * k; P.llx = -0.45 * k; P.kl = 0.4 * k; P.hy = 0.6 * k
      } else { stiff = 420; damp = 30; this.sweep(P) }
    } else if (a === 'wurzeln') {
      stiff = 140; damp = 17
      if (o.age < 0.32) { P.alx = -3.0; P.el = -0.35; P.alz = 0.3; P.tx = -0.32; P.hx = -0.2; P.y += 0.12 }
      else {
        stiff = 340; damp = 27
        P.tx = 0.82; P.y -= 0.55; P.alx = -1.05; P.el = -0.12; P.alz = -0.12; P.ty = -0.3
        P.lrx = -0.85; P.kr = 1.35; P.llx = 0.4; P.kl = 0.9; P.hx = -0.55; P.arz = -0.75; P.arx = 0.35
        if (!o.seeded) { o.seeded = true; this.burst(o, 0.5, 2.6, 34, 0x8a6a40, 1, 5, 9) }
      }
    } else if (a === 'saat') {
      if (t > 0.75) { const k = ease(o.age / 0.3); P.alx = 0.75 * k; P.alz = 0.7; P.el = -0.55; P.ty = 0.55 * k; P.tx = 0.3; P.y -= 0.2; P.kr = 0.4; P.kl = 0.4 }
      else {
        stiff = 300; damp = 22
        P.alx = -2.75; P.alz = 0.35; P.el = -0.1; P.ty = -0.35; P.tx = -0.22; P.hx = -0.25
        if (!o.seeded) {
          o.seeded = true
          o.rig.world(W.seeds, 0, 0, 0, v1)
          for (let i = 0; i < 40; i++) o.motes.emit(v1.x, v1.y + 1.2, v1.z, rnd(-6, 6), rnd(6, 14), rnd(-6, 6), rnd(0.8, 1.3), rnd(0.28, 0.5), i % 3 ? 0xa0e040 : 0xfff080, 1.6, 14)
        }
      }
    } else if (a === 'sprung') {
      stiff = 200; damp = 20
      const u = 1 - t / 1.1
      if (u < 0.12) { P.y -= 0.7; P.lrx = P.llx = -0.7; P.kr = P.kl = 1.35; P.tx = 0.5; P.arx = 0.6; P.alx = 0.6 }
      else if (u < 0.68) { P.lrx = -1.0; P.llx = -0.6; P.kr = 1.6; P.kl = 1.3; P.tx = -0.15; P.arx = -2.7; P.alx = -2.7; P.arz = -0.55; P.alz = 0.55; P.er = -0.5; P.el = -0.5; P.w = -0.5; P.pitch = -0.08 }
      else { P.lrx = -0.4; P.llx = -0.2; P.kr = 0.6; P.kl = 0.5; P.tx = 0.45; P.arx = -1.0; P.alx = -1.0; P.er = -0.2; P.el = -0.2; P.w = 1.9; P.pitch = 0.18 }
    } else if (a === 'bluetenring') {
      stiff = 110; damp = 14
      const k = ease(o.age / 0.4)
      P.arz = -1.5 * k; P.alz = 1.5 * k; P.arx = P.alx = -0.15; P.er = P.el = -0.1; P.w = 0.12 + 2.8 * k; P.wz = -1.27 * k; P.wy = Math.PI * (1 - k)
      P.tx = 0.05; P.y += Math.sin(time * 9) * 0.08; P.hx = -0.15; P.lrz = -0.2; P.llz = 0.2; P.kr = P.kl = 0.3
      this.ringPetals(o, dt, k)
    } else if (a === 'sturm') {
      stiff = 130; damp = 14
      const ph = o.age * 7.2, s = Math.sin(ph), c = Math.cos(ph)
      P.tx = 0.5; P.hx = -0.45; P.y += Math.abs(c) * 0.35 - 0.3; P.ty = s * 0.38; P.roll = s * 0.11
      P.arx = -1.2 + s * 1.5; P.alx = -1.2 - s * 1.5; P.arz = -0.45; P.alz = 0.45; P.er = -0.5 - Math.max(0, s) * 0.5; P.el = -0.5 - Math.max(0, -s) * 0.5
      P.w = 1.5 - s * 0.9; P.wy = 0
      P.lrx = s * 0.9 - 0.2; P.llx = -s * 0.9 - 0.2; P.kr = 0.4 + Math.max(0, -c); P.kl = 0.4 + Math.max(0, c)
    } else if (o.since < 0.9 && e.state === 'pause' && o.last) {
      // Nachschwung, dann schwer atmend zusammensacken
      if (o.last === 'hieb' && o.since < 0.45) { stiff = 260; damp = 22; this.sweep(P) }
      else if (o.last === 'sprung') {
        stiff = 240; damp = 18
        P.y -= 0.75; P.lrx = -0.75; P.llx = -0.6; P.kr = 1.4; P.kl = 1.3; P.tx = 0.65; P.arx = -0.7; P.alx = -0.9; P.er = -0.1; P.el = -0.1; P.w = 1.9; P.hx = -0.3
        if (!o.seeded) { o.seeded = true; this.burst(o, 0, 2.6, 60, 0x9a8a70, 9, 3, 6) }
      } else this.exhausted(P, time)
    } else if (e.state === 'pause') this.exhausted(P, time)

    o.pose.step(dt, stiff, damp)
    const C = o.pose.cur as Goal, rig = o.rig
    rig.rest()
    this.wardenApply(rig, C, o, time)
    // Ambiente: Blütenblätter rieseln, in Wut Glutfunken
    o.emit += dt * (p === 1 ? 5 : p === 2 ? 11 : 28)
    const m = rig.mesh.position
    while (o.emit >= 1) {
      o.emit--
      if (rage && Math.random() < 0.65) {
        const an = rnd(0, 6.28), r = rnd(0.5, 2.4)
        o.motes.emit(m.x + Math.cos(an) * r, m.y + rnd(0.2, 3.5), m.z + Math.sin(an) * r, rnd(-0.4, 0.4), rnd(1.5, 3.2), rnd(-0.4, 0.4), rnd(0.7, 1.3), rnd(0.12, 0.26), Math.random() < 0.5 ? 0xff5a18 : 0xffb030, 2.4)
      } else o.motes.emit(m.x + rnd(-2.2, 2.2), m.y + rnd(4, 6), m.z + rnd(-1.4, 1), rnd(-0.8, 0.8), rnd(-0.4, 0.3), rnd(-0.3, 0.9), rnd(2, 3), rnd(0.16, 0.28), Math.random() < 0.5 ? PINK : PINK2, 1.1, 0.9)
    }
    rig.world(W.sickle, 0.5, 2.4, 0, v1); rig.world(W.sickle, 2.05, 2.0, 0, v2)
    const swinging = (a === 'hieb' && t <= 0.16) || (o.last === 'hieb' && o.since < 0.2) || a === 'bluetenring' || a === 'sturm'
    o.trail.push(v1, v2, swinging ? (a === 'sturm' ? 0.4 : 0.9) : 0, dt)
  }

  private sweep(P: Goal): void {
    P.ty = 1.1; P.tx = 0.42; P.tz = 0; P.arx = -1.15; P.arz = 0.05; P.ary = 0.35; P.er = -0.12; P.w = 1.82; P.wz = -0.2
    P.wy = 0; P.alx = 0.5; P.alz = 0.9; P.el = -0.4; P.y -= 0.35; P.lrx = -0.55; P.kr = 0.7; P.llx = 0.45; P.kl = 0.4; P.hy = -0.5; P.hx = -0.25
  }

  private exhausted(P: Goal, time: number): void {
    const h = Math.sin(time * 5)
    P.y -= 0.3 - h * 0.05; P.tx = 0.46 + h * 0.05; P.hx = 0.02; P.arz = -0.14; P.alz = 0.14; P.arx = -0.45; P.alx = -0.45; P.er = -0.15; P.el = -0.15
    P.lrx = -0.25; P.llx = -0.25; P.kr = P.kl = 0.55; P.w = 0.4
  }

  private wardenApply(rig: Rig, C: Goal, o: Boss, time: number): void {
    const b = rig.bones, p = o.phase, rage = p >= 3
    rig.mesh.rotation.set(0, o.facing + (o.attack === 'bluetenring' ? ease(o.age / 0.6) * o.age * 9 : 0), 0)
    b[W.hips].position.y += C.y
    b[W.hips].rotation.set(C.pitch, 0, C.roll)
    b[W.torso].rotation.set(C.tx, C.ty, C.tz)
    b[W.head].rotation.set(C.hx - C.tx * 0.45, C.hy, -C.tz)
    // Bart und Zweige schwingen nach
    b[W.beard].rotation.set(-C.tx * 0.7 - Math.max(0, C.hx) + Math.sin(time * 1.7) * 0.06, 0, -C.ty * 0.25 + Math.sin(time * 1.3) * 0.08)
    b[W.brR].rotation.set(Math.sin(time * 2.1) * 0.05 - C.y * 0.25, 0, -C.ty * 0.18 + Math.sin(time * 1.6) * 0.05)
    b[W.brL].rotation.set(Math.sin(time * 2.4) * 0.05 - C.y * 0.25, 0, -C.ty * 0.18 - Math.sin(time * 1.9) * 0.05)
    b[W.hat].rotation.set(-0.3 - C.y * 0.12, 0, rage ? 0.13 : 0.03 + C.roll * 0.3)
    b[W.armR].rotation.set(C.arx, C.ary, C.arz); b[W.armL].rotation.set(C.alx, C.aly, C.alz)
    b[W.foreR].rotation.x = C.er; b[W.foreL].rotation.x = C.el
    b[W.sickle].rotation.set(C.w - C.arx - C.er - C.tx, C.wy, C.wz - C.arz * 0.85)
    b[W.legR].rotation.set(C.lrx - C.pitch, 0, C.lrz); b[W.legL].rotation.set(C.llx - C.pitch, 0, C.llz)
    b[W.shinR].rotation.set(C.kr, 0, -C.lrz); b[W.shinL].rotation.set(C.kl, 0, -C.llz)
    b[W.seeds].rotation.y = time * 2
    if (!(o.attack === 'saat' && !o.seeded)) rig.hide(W.seeds)
    if (rage) rig.hide(W.eyeG); else rig.hide(W.eyeR)
    if (rage) b[W.rage].scale.setScalar(1 + Math.sin(time * 4) * 0.015); else rig.hide(W.rage)
    rig.crack.value += ((p === 1 ? 0 : p === 2 ? 0.55 : 1) - rig.crack.value) * 0.1
    rig.apply()
  }

  private burst(o: Boss, forward: number, r: number, n: number, color: number, spread: number, up: number, grav: number): void {
    const m = o.rig.mesh.position, fx = Math.sin(o.facing), fz = Math.cos(o.facing)
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28), rr = rnd(0.5, 1) * r, c = Math.cos(a), s = Math.sin(a)
      o.motes.emit(m.x + fx * forward * 4 + c * rr * 0.7, rnd(0.1, 0.5), m.z + fz * forward * 4 + s * rr * 0.7, c * (2 + spread * 0.6), rnd(1, up), s * (2 + spread * 0.6), rnd(0.6, 1.2), rnd(0.2, 0.5), color, 1, grav)
    }
  }

  private ringPetals(o: Boss, dt: number, k: number): void {
    const m = o.rig.mesh.position
    o.emit += dt * 90 * k
    while (o.emit >= 1) {
      o.emit--
      const a = rnd(0, 6.28), r = rnd(2.6, 4.2), c = Math.cos(a), s = Math.sin(a)
      o.motes.emit(m.x + c * r, rnd(0.6, 4), m.z + s * r, -s * 9 + c, rnd(-0.5, 1.5), c * 9 + s, rnd(0.5, 1), rnd(0.25, 0.45), Math.random() < 0.3 ? HOSTILE : Math.random() < 0.5 ? PINK : PINK2, 1.4)
    }
  }

  // -------------------------------------------------------------- Boss 10
  private mirror(o: Boss, e: Enemy, time: number, dt: number, x: number, z: number): void {
    const P = o.pose.goal as Goal, p = e.bossPhase, rage = p >= 3 ? 1 : 0, br = Math.sin(time * (2 + p * 0.4))
    // Stand: aufrecht und kühl, Klinge gesenkt zur Seite; im Zorn leicht schwebend und gebeugt
    P.y = br * 0.012 + rage * (0.2 + Math.sin(time * 3) * 0.04)
    P.tx = rage * 0.14; P.hx = 0.04 - rage * 0.16; P.ty = -0.12; P.hy = 0.1
    P.arx = -0.2; P.arz = -0.5 - rage * 0.35; P.er = -0.35; P.alz = 0.28 + rage * 0.55; P.alx = -rage * 0.35; P.el = -0.2 - rage * 0.5
    P.lrz = -0.09; P.llz = 0.09; P.lrx = -0.05 + rage * 0.2; P.llx = 0.08 - rage * 0.35; P.kl = 0.1 + rage * 0.9; P.kr = rage * 0.25
    P.w = 2.45; P.wz = -0.2; P.blade = 1
    let stiff = 260, damp = 24, slash = 0, dashing = false
    const a = o.attack, t = e.t
    /** Ladung: 0 = keine, sonst Größe; above = über dem Kopf */
    let above = false

    if (e.state === 'lauf') {
      const s = Math.sin(e.phase), c = Math.cos(e.phase), run = 1 - rage * 0.5
      // Seitwärtsschritte beim Umkreisen
      P.y += (Math.abs(c) * 0.08 - 0.05) * run; P.lrx += s * 0.6 * run; P.llx += -s * 0.6 * run
      P.kr += Math.max(0, -c) * 0.9 * run; P.kl += Math.max(0, c) * 0.9 * run; P.tx += 0.12; P.arx += 0.4; P.alx += s * 0.25
    }

    if (a === 'feuer') {
      const kick = e.cdA > 0.3 ? 1 : 0
      P.alx = -1.55 + kick * -0.18; P.alz = 0.12; P.el = -0.05; P.ty = -0.6; P.hy = 0.5; P.tx = 0.1 - kick * 0.15
      P.arx = 0.5; P.arz = -0.75; P.lrx = 0.4; P.llx = -0.45; P.kl = 0.45
      P.orb = 0.75 + kick * 0.5 + Math.sin(time * 30) * 0.06
    } else if (a === 'sog') {
      if (t > 0.3) { P.alx = -2.35; P.alz = 0.4; P.el = -0.35; P.tx = -0.12; P.hx = -0.15; P.ty = -0.3; P.orb = 0.4 + ease((1.9 - t) / 1.6) * 1.5 }
      else { stiff = 500; damp = 30; P.alx = -1.25; P.alz = 0.1; P.el = -1.75; P.tx = 0.3; P.hx = 0; P.ty = 0.35; P.y -= 0.12; P.orb = 0 }
      P.arx = 0.3; P.arz = -0.8
    } else if (a === 'stoss') {
      stiff = 420; damp = 32
      if (e.data % 2 === 1 && e.cdA <= 0) {
        dashing = true; stiff = 900; damp = 50
        P.arx = -1.55; P.arz = -0.05; P.er = 0; P.w = 1.57; P.wz = 0
        P.alx = 1.1; P.alz = 0.5; P.el = -0.3; P.pitch = 0.55; P.tx = 0.25; P.ty = 0.3; P.hx = -0.6; P.hy = -0.2
        P.lrx = -1.15; P.kr = 1.2; P.llx = 0.85; P.kl = 0.25; P.y = -0.2; P.blade = 1.35; slash = 0.8
      } else {
        P.y -= 0.24; P.tx = 0.42; P.ty = -0.75; P.hy = 0.65; P.hx = -0.3; P.arx = 0.85; P.arz = -0.35; P.er = -1.15; P.w = 1.6; P.wz = 0
        P.alx = -1.25; P.alz = 0.1; P.el = -0.35; P.lrx = 0.6; P.llx = -0.95; P.kl = 1.1; P.kr = 0.35; P.blade = 1.15
      }
    } else if (a === 'wirbel') {
      stiff = 600; damp = 38
      if (t < 2.4) {
        slash = 1
        P.arx = -0.2; P.arz = -1.55; P.er = -0.05; P.w = 3.07; P.wz = -1.4; P.alz = 1.4; P.alx = -0.15; P.el = -0.1
        P.tx = 0.18; P.ty = 0; P.hy = 0; P.y -= 0.1; P.lrx = -0.25; P.llx = 0.2; P.lrz = -0.22; P.llz = 0.22; P.kr = 0.55; P.kl = 0.45; P.blade = 1.45
      } else { P.ty = -1.0; P.hy = 0.8; P.arx = -0.9; P.arz = -1.2; P.er = -0.7; P.w = 1.2; P.y -= 0.2; P.kl = 0.7; P.llx = -0.6 }
    } else if (a === 'sprung') {
      if (t > 0.12) { P.arx = -2.85; P.arz = -0.25; P.er = -0.75; P.alx = -2.3; P.alz = 0.1; P.el = -0.9; P.tx = -0.3; P.w = -0.7; P.y += 0.28; P.lrx = -0.9; P.kr = 1.5; P.llx = 0.15; P.kl = 1.1; P.blade = 1.3 }
      else { stiff = 800; damp = 45; this.chop(P); slash = 1 }
    } else if (a === 'schnitt') {
      // je Linie ein Riss nach unten
      const since = 0.65 - t, cut = since > 0 && since < 0.22 * (p + 1) && since % 0.22 < 0.13
      if (cut || since >= 0.22 * (p + 1)) { stiff = 900; damp = 50; this.chop(P); slash = cut ? 1 : 0; P.blade = 1.6 }
      else {
        stiff = since > 0 ? 500 : 180; damp = since > 0 ? 34 : 20
        P.arx = -3.0; P.arz = -0.1; P.er = -0.15; P.alx = -2.9; P.alz = -0.1; P.el = -0.3; P.tx = -0.28; P.hx = -0.25; P.w = -0.12; P.wz = 0
        P.y += 0.12; P.lrz = -0.2; P.llz = 0.2; P.blade = 1 + ease(o.age / 0.7) * 0.9
      }
    } else if (a === 'sonne') {
      if (t > 0.45) {
        const k = ease((2.4 - t) / 1.6)
        P.arx = -2.75; P.arz = -0.5; P.er = -0.2; P.alx = -2.75; P.alz = 0.5; P.el = -0.2; P.tx = -0.28; P.hx = -0.45; P.ty = 0; P.w = -0.2
        P.y += 0.25 + k * 0.3; P.lrx = 0.15; P.kr = 0.4; P.llx = -0.35; P.kl = 0.9
        P.orb = 0.6 + k * 2.8; above = true
      } else { stiff = 600; damp = 36; this.chop(P); P.alx = -0.7; P.arx = -0.6 }
    } else if (o.since < 0.3) {
      if (o.last === 'sprung' || o.last === 'schnitt' || o.last === 'sonne') { this.chop(P); slash = o.since < 0.1 ? 1 : 0 }
      else if (o.last === 'wirbel') { P.ty = 0.9; P.arz = -1.0; P.arx = -0.6; P.w = 1.7; P.y -= 0.15; P.kl = 0.6 }
    } else if (e.state === 'pause') {
      const h = Math.sin(time * 6)
      P.y = -0.3 + h * 0.02; P.tx = 0.55 + h * 0.04; P.hx = 0.25; P.arx = -0.5; P.arz = -0.35; P.er = -0.3; P.w = 2.9; P.alx = -0.7; P.el = -0.8; P.alz = 0.15
      P.lrx = -1.1; P.kr = 1.5; P.llx = 0.2; P.kl = 1.4
    }

    o.pose.step(dt, stiff, damp)
    const C = o.pose.cur as Goal, rig = o.rig
    rig.rest()
    this.mirrorApply(rig, C, o, e, time, above)

    // Klingenspur
    rig.world(S.blade, 0, 0.45, 0, v1); rig.world(S.blade, 0, 1.55, 0, v2)
    o.trail.push(v1, v2, slash, dt)
    // Nachbilder beim Sturmlauf
    o.ghostT -= dt
    if (dashing && o.ghostT <= 0) { o.ghostT = 0.07; o.ghosts[o.ghostN = (o.ghostN + 1) % o.ghosts.length].take(rig) }
    for (let i = 0; i < o.ghosts.length; i++) o.ghosts[i].update(dt)

    // Lichtsplitter: beim Laden angesogen, sonst aufsteigend
    o.emit += dt * (C.orb > 0.1 ? 40 : p === 1 ? 5 : p === 2 ? 12 : 30)
    while (o.emit >= 1) {
      o.emit--
      if (C.orb > 0.1) {
        rig.world(S.orb, 0, 0, 0, v1)
        const dx = rnd(-1, 1), dy = rnd(-1, 1), dz = rnd(-1, 1), r = 0.6 + C.orb * 0.5
        o.motes.emit(v1.x + dx * r, v1.y + dy * r, v1.z + dz * r, -dx * r * 2.6, -dy * r * 2.6, -dz * r * 2.6, 0.35, rnd(0.1, 0.22), Math.random() < 0.6 ? HOSTILE : 0xffa050, 2.2)
      } else {
        const an = rnd(0, 6.28), r = rnd(0.4, 1.4)
        o.motes.emit(x + Math.cos(an) * r, rnd(0.1, 2.4), z + Math.sin(an) * r, 0, rnd(0.4, 1.4 + rage * 2), 0, rnd(0.6, 1.3), rnd(0.1, 0.24 + rage * 0.1), rage && Math.random() < 0.4 ? HOSTILE : Math.random() < 0.5 ? 0xffc050 : LIGHT, 1.8)
      }
    }
    const s = o.scarf!
    s.mesh.visible = e.spawn > 0.3
    s.fade.value = clamp01(e.spawn)
    rig.world(S.torso, 0, 0.6, -0.17, v1)
    s.update(v1, -Math.sin(rig.mesh.rotation.y), -Math.cos(rig.mesh.rotation.y), dt, time)
  }

  private chop(P: Goal): void {
    P.arx = -0.55; P.arz = -0.1; P.er = -0.1; P.alx = -0.6; P.alz = 0.1; P.el = -0.2; P.tx = 0.65; P.hx = -0.4; P.ty = 0.1
    P.w = 2.0; P.wz = 0; P.y = -0.28; P.lrx = -0.8; P.kr = 1.0; P.llx = 0.55; P.kl = 0.8
  }

  private mirrorApply(rig: Rig, C: Goal, o: Boss, e: Enemy, time: number, above: boolean): void {
    const b = rig.bones, p = o.phase, rage = p >= 3
    rig.mesh.rotation.set(0, o.facing, 0)
    rig.mesh.scale.setScalar(1.45)
    b[S.hips].position.y += C.y
    b[S.hips].rotation.set(C.pitch, 0, C.roll)
    b[S.torso].rotation.set(C.tx, C.ty, C.tz)
    b[S.head].rotation.set(C.hx, C.hy, 0)
    b[S.head].scale.setScalar(1.02)
    b[S.armR].rotation.set(C.arx, C.ary, C.arz); b[S.armL].rotation.set(C.alx, C.aly, C.alz)
    b[S.foreR].rotation.x = C.er; b[S.foreL].rotation.x = C.el
    b[S.blade].rotation.set(C.w - C.arx - C.er - C.tx - C.pitch, C.wy, C.wz - C.arz * 0.9)
    b[S.blade].scale.set(1 + (C.blade - 1) * 0.3, C.blade, 1)
    b[S.legR].rotation.set(C.lrx, 0, C.lrz); b[S.legL].rotation.set(C.llx, 0, C.llz)
    b[S.kneeR].rotation.x = C.kr; b[S.kneeL].rotation.x = C.kl
    const flare = 0.3 + (e.state === 'lauf' ? 0.35 : 0) + (rage ? 0.35 : 0) + (o.attack === 'wirbel' || o.attack === 'stoss' ? 0.7 : 0)
    for (let i = 0; i < 2; i++) b[S.tailR + i].rotation.set(flare + Math.sin(time * 9 + i * 2) * 0.1 * flare, 0, (i ? 1 : -1) * flare * 0.3)
    // Heiligenschein: Bogen mit Lücke, im Zorn weit und kreisend
    const spread = 0.56 + (p - 1) * 0.11
    for (let i = 0; i < BRICKS; i++) {
      const gap = rage ? time * 0.9 + i * (6.283 / BRICKS) : -0.55 + i * 0.66 + Math.sin(time * 0.7 + i) * 0.06
      const r = spread + Math.sin(time * 2.2 + i * 1.7) * 0.045 + (i % 3 === 2 ? 0.1 : 0)
      const br = b[S.brick + i]
      br.position.set(Math.cos(gap) * r, 0.86 + Math.sin(gap) * r, -0.46 + Math.sin(i * 2.6) * 0.07)
      br.rotation.set(Math.sin(time + i) * 0.18, Math.sin(time * 1.3 + i * 2) * 0.22, gap - Math.PI / 2 + (i % 2 ? 0.14 : -0.08))
      br.scale.setScalar(i === BRICKS - 1 && p === 1 ? 0.6 : 1)
    }
    b[S.zirkel].rotation.z = time * (0.3 + p * 0.25)
    if (rage) { b[S.wings].rotation.set(-0.15, 0, Math.sin(time * 3) * 0.07); b[S.wings].scale.setScalar(1.05 + Math.sin(time * 5) * 0.04) }
    else rig.hide(S.wings)
    rig.crack.value += ((p === 1 ? 0 : p === 2 ? 0.45 : 0.75) - rig.crack.value) * 0.1
    rig.hide(S.orb)
    rig.apply()
    // Ladung an die Hand bzw. über den Kopf setzen
    if (C.orb > 0.05) {
      const orb = b[S.orb]
      if (above) orb.position.set(0, 2.95 + C.orb * 0.2, -0.15)
      else orb.position.set(0, -0.45, 0.05).applyMatrix4(b[S.foreL].matrixWorld)
      orb.scale.setScalar(C.orb)
      orb.rotation.set(time * 3, time * 5, 0)
      rig.apply()
    }
  }

  // -------------------------------------------------------------- Sterben
  private die(o: Boss, time: number, dt: number): void {
    const rig = o.rig
    if (o.dying < 0) {
      o.dying = 0; o.attack = ''
      for (const g of o.ghosts) g.clear()
    }
    o.dying += dt
    const d = o.dying, w = o.kind === 'waechter'
    if (d >= DIE) {
      o.id = -1; o.dying = -1
      rig.mesh.visible = false; o.shadow.visible = false; o.trail.clear()
      if (o.scarf) o.scarf.mesh.visible = false
      return
    }
    const u = rig.toon.uniforms
    u.uTime.value = time
    u.aAnim.value.w = 1
    u.aFx.value.set(d < 0.25 ? 0.6 * (1 - d * 4) : 0, 0, 0, 0)
    const glow = ease(d / 1.4)
    u.uGlowMul.value = 1 + glow
    if (w) u.uTint.value.set(1, 0.5, 0.68, glow * 0.38); else u.uTint.value.set(1, 0.86, 0.45, glow * 0.55)
    rig.crack.value = 1

    // 1) auf die Knie, zittern  2) Teile lösen sich, steigen auf und vergehen
    const P = o.pose.goal as Goal
    o.pose.clear()
    const kn = ease(d / 0.7), sh = Math.sin(time * 40) * 0.03 * (1 - kn * 0.5)
    P.y = w ? -0.8 * kn : -0.3 * kn
    P.lrx = -1.0 * kn; P.kr = 1.6 * kn; P.llx = 0.1 * kn; P.kl = 1.5 * kn
    P.tx = (w ? 0.4 : -0.2) * kn + sh; P.hx = (w ? 0.3 : -0.5) * kn
    P.arz = -0.5 * kn; P.alz = 0.5 * kn; P.arx = w ? -0.4 : -0.2; P.alx = -0.3; P.er = P.el = -0.2
    P.w = w ? 0.6 : 2.8; P.blade = 1 - kn * 0.4
    o.pose.step(dt, 60, 12)
    rig.rest()
    const C = o.pose.cur as Goal
    if (w) this.wardenApply(rig, C, o, time)
    else {
      this.mirrorApply(rig, C, o, DEAD, time, false)
      o.scarf!.fade.value = clamp01(1 - (d - 0.8) / 1.2)
      rig.world(S.torso, 0, 0.6, -0.17, v1)
      o.scarf!.update(v1, -Math.sin(rig.mesh.rotation.y), -Math.cos(rig.mesh.rotation.y), dt, time)
    }
    const br = clamp01((d - 0.8) / (DIE - 0.8))
    if (br > 0) {
      for (let i = 1; i < rig.bones.length; i++) {
        const bone = rig.bones[i]
        if (!bone || bone.scale.x < 0.01) continue
        // Knochenmatrix direkt verschieben und um das Gelenk schrumpfen
        const m = rig.mats[i], el = m.elements
        const k = clamp01(br * 1.5 - ((i * 7) % 11) / 22), s = Math.max(0.001, 1 - k * k)
        const px = el[12], py = el[13], pz = el[14]
        for (let c = 0; c < 12; c++) el[c] *= s
        el[12] = px * (1 + k * 0.5); el[13] = py + k * k * (w ? 2.2 : 1.6) + Math.sin(i + d * 3) * k * 0.3; el[14] = pz * (1 + k * 0.5)
      }
    }
    // Blüten bzw. Lichtsplitter aus allen Teilen
    o.emit += dt * (w ? 60 + br * 220 : 50 + br * 180) * (d > 2.2 ? 0.2 : 1)
    let guard = 0
    while (o.emit >= 1 && guard++ < 40) {
      o.emit--
      const i = 1 + Math.floor(Math.random() * (rig.bones.length - 1))
      if (!rig.bones[i] || rig.bones[i].scale.x < 0.01) continue
      const r = w ? 0.8 : 0.25
      rig.world(i, rnd(-r, r), rnd(-r, r), rnd(-r, r), v1)
      const col = w ? (Math.random() < 0.55 ? PINK : Math.random() < 0.6 ? PINK2 : 0xffd060) : (Math.random() < 0.5 ? 0xffc050 : Math.random() < 0.6 ? LIGHT : 0xb0c8ff)
      o.motes.emit(v1.x, v1.y, v1.z, rnd(-2.5, 2.5), rnd(0.5, 4), rnd(-2.5, 2.5), rnd(1, 2), w ? rnd(0.25, 0.5) : rnd(0.15, 0.42), col, w ? 1.3 : 2, w ? 1.2 : -0.6)
    }
    o.trail.clear()
    o.shadow.scale.setScalar((o.shadow.userData.r as number) * (1 - br))
  }
}
