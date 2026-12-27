// Der Held: Gelenkpuppe aus Toon-Teilen mit Umriss, prozedural animiert, mit physikalisch
// nachziehendem Leuchtschal. Modell schaut nach +z, seine rechte Hand liegt bei -x.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GearId, Hero, WeaponId } from '../sim/types'
import { ball, hoop, lathe, merge, part, slab, spike, tube, type V3 } from './geo'
import { makeToon, toonMesh, type ToonSet } from './toon'

const SKIN = 0xffcfa8, HAIR = 0x1b1738, TIP = 0x6ff0ff, COAT = 0x3054b8, COAT2 = 0x4a82e8, INNER = 0xf3ead8
const GOLD = 0xffc247, PANTS = 0x2a2440, BOOT = 0x4a2a28, LEATHER = 0x6a3a28, EYE = 0x40e8ff

export type HeroFlash = 'treffer' | 'heil' | 'stufe' | 'bereit'

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }
/** schnell raus mit Überschwingen */
const back = (v: number) => { const t = clamp01(v) - 1; return 1 + t * t * (2.7 * t + 1.7) }
// Helle Kontur über allem: erst die Figur als Maske an die Nahebene schreiben (ohne Farbe),
// dann die etwas größere Hülle knapp dahinter. Sichtbar bleibt nur der Saum, auch über Effekten und Mauern.
// Ein Mesh für die ganze Figur, Körperteile per Matrix uB[aBone] (aBone >= 64 = Glutriss beim Boss).
const KONTUR_V = /* glsl */ `
attribute vec3 aSmooth; attribute float aBone;
uniform mat4 uB[32];
uniform float uW; uniform float uZ; uniform float uVor;
void main() {
  int b = int(aBone + 0.5);
  vec3 q = position;
  if (b >= 64) { b -= 64; q -= normal * 0.055; }
  mat4 m = modelViewMatrix * uB[b];
  vec4 mv = m * vec4(q, 1.0);
  vec4 p = projectionMatrix * mv;
  if (uW > 0.0) {
    vec3 cn = mat3(projectionMatrix) * (mat3(m) * aSmooth);
    float asp = projectionMatrix[0][0] / projectionMatrix[1][1];
    vec2 d = vec2(cn.x / asp, cn.y);
    d /= max(length(d), 1e-5);
    float dunkel = clamp(0.03 * projectionMatrix[1][1] / p.w, 0.0032, 0.008);
    p.xy += d * vec2(asp, 1.0) * (dunkel + uW) * p.w;
  }
  if (uVor > 0.0) {                       // Tiefe zur Kamera rücken (Schemen): Eigenverdeckung zählt nicht
    vec4 n = projectionMatrix * vec4(mv.xyz + vec3(0.0, 0.0, uVor), 1.0);
    p.z = n.z / n.w * p.w;
  } else if (uZ != 0.0) p.z = uZ * p.w;
  gl_Position = p;
}`
export interface KonturPass { w: number; z: number; vor?: number; farbe: number; deck: number; ordnung: number; extra?: THREE.ShaderMaterialParameters }
/** Masken-Durchgang für die Kontur: schreibt nur Tiefe */
export const konturMaske = (z: number, ordnung: number): KonturPass =>
  ({ w: 0, z, farbe: 0, deck: 1, ordnung, extra: { depthFunc: THREE.AlwaysDepth, depthWrite: true, colorWrite: false } })
/** Hängt die Kontur-Durchgänge an parent. geo braucht position, normal, aSmooth, aBone; mats = je Knochen eine Matrix. */
export function kontur(parent: THREE.Object3D, geo: THREE.BufferGeometry, mats: THREE.Matrix4[], passes: KonturPass[]): THREE.ShaderMaterial[] {
  return passes.map(o => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uB: { value: mats }, uW: { value: o.w }, uZ: { value: o.z }, uVor: { value: o.vor ?? 0 }, uC: { value: new THREE.Color(o.farbe) }, uA: { value: o.deck } },
      vertexShader: KONTUR_V,
      fragmentShader: 'uniform vec3 uC; uniform float uA; void main() { gl_FragColor = vec4(uC, uA);\n#include <colorspace_fragment>\n }',
      transparent: true, depthWrite: false, ...o.extra,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.renderOrder = o.ordnung
    mesh.frustumCulled = false
    parent.add(mesh)
    return mat
  })
}

const both = (f: (s: 1 | -1) => THREE.BufferGeometry[]) => [...f(1), ...f(-1)]

// ---------------------------------------------------------------- Körperteile
function headGeo() {
  const hair: THREE.BufferGeometry[] = []
  // Strähne: Ansatz, Knick, Spitze (mit hellem Verlauf)
  const lock = (a: V3, b: V3, c: V3, r: number) =>
    hair.push(part(tube([a, b, c].map(v => [v[0] * 0.9, 0.36 + (v[1] - 0.36) * 0.9, v[2] * 0.9] as V3), [r * 0.93, r * 0.66, 0], 6, 0.62), { c: HAIR, c2: TIP, axis: 'v', pow: 2.6, glow: 0, glow2: 0.6 }))
  lock([0.05, 0.56, 0.05], [0.14, 0.8, -0.02], [0.34, 0.86, -0.14], 0.17)
  lock([-0.08, 0.57, 0], [-0.24, 0.76, -0.1], [-0.5, 0.74, -0.2], 0.17)
  lock([0, 0.54, -0.1], [-0.02, 0.74, -0.34], [0.08, 0.72, -0.66], 0.2)
  lock([0.18, 0.48, -0.12], [0.42, 0.56, -0.3], [0.62, 0.45, -0.5], 0.16)
  lock([-0.18, 0.46, -0.14], [-0.44, 0.48, -0.34], [-0.6, 0.3, -0.55], 0.16)
  lock([0.1, 0.34, -0.26], [0.2, 0.26, -0.52], [0.26, 0.08, -0.66], 0.17)
  lock([-0.1, 0.32, -0.26], [-0.18, 0.18, -0.48], [-0.16, -0.02, -0.58], 0.17)
  lock([0.27, 0.45, 0.05], [0.47, 0.42, -0.02], [0.56, 0.18, 0.0], 0.12)
  lock([-0.27, 0.45, 0.05], [-0.47, 0.4, -0.04], [-0.54, 0.2, -0.04], 0.12)
  // Pony
  lock([0.06, 0.58, 0.14], [0.02, 0.55, 0.36], [-0.15, 0.45, 0.4], 0.13)
  lock([0.12, 0.57, 0.12], [0.22, 0.52, 0.32], [0.21, 0.43, 0.39], 0.11)
  lock([-0.1, 0.57, 0.1], [-0.26, 0.5, 0.28], [-0.37, 0.38, 0.3], 0.11)
  lock([0.2, 0.55, 0.06], [0.38, 0.48, 0.2], [0.42, 0.32, 0.26], 0.09)
  return merge([
    part(lathe([[0, -0.02], [0.12, 0.01], [0.26, 0.11], [0.325, 0.25], [0.325, 0.4], [0.26, 0.53], [0.13, 0.6], [0, 0.62]], 18), { c: SKIN }),
    // Haarkappe hinten/oben
    part(new THREE.SphereGeometry(0.355, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), { c: HAIR, c2: 0x3a3478, p: [0, 0.33, -0.035], r: [-0.55, 0, 0], s: [1.02, 0.95, 1] }),
    ...hair,
    ...both(s => [
      part(ball(0.055, 0.085, 0.04, 8, 6), { c: SKIN, p: [s * 0.325, 0.27, 0] }),
      // große Anime-Augen
      part(ball(0.078, 0.082, 0.032, 12, 8), { line: false, c: 0xffffff, p: [s * 0.135, 0.265, 0.292], r: [0, s * 0.42, 0] }),
      part(ball(0.047, 0.064, 0.022, 10, 8), { line: false, c: EYE, c2: 0x1550a0, glow: 0.7, p: [s * 0.135, 0.258, 0.322], r: [0, s * 0.42, 0] }),
      part(ball(0.018, 0.026, 0.01, 8, 6), { line: false, c: 0x08142a, p: [s * 0.14, 0.258, 0.343], r: [0, s * 0.42, 0] }),
      part(ball(0.014, 0.014, 0.008, 6, 4), { line: false, c: 0xffffff, glow: 1, p: [s * 0.122, 0.285, 0.346] }),
      part(tube([[s * 0.055, 0.34, 0.317], [s * 0.14, 0.362, 0.32], [s * 0.232, 0.33, 0.262]], [0.008, 0.019, 0.01], 5), { line: false, c: 0x120c20 }),
      part(tube([[s * 0.05, 0.395, 0.325], [s * 0.225, 0.43, 0.258]], [0.008, 0.014], 5), { line: false, c: HAIR }),
    ]),
    part(ball(0.022, 0.026, 0.025, 6, 5), { line: false, c: 0xf4b890, p: [0, 0.19, 0.325] }),
    part(tube([[-0.05, 0.11, 0.283], [0.01, 0.1, 0.296], [0.065, 0.12, 0.273]], [0.006, 0.012, 0.006], 5), { line: false, c: 0x8a3a3a }),
  ])
}

function torsoGeo() {
  return merge([
    part(lathe([[0, -0.03], [0.17, 0], [0.175, 0.14], [0.24, 0.34], [0.25, 0.46], [0.16, 0.56], [0, 0.58]], 14), { c: COAT, c2: COAT2, s: [1.08, 1, 0.78] }),
    // helles Hemd im offenen Ausschnitt
    part(slab([[-0.11, 0.54], [0.11, 0.54], [0.0, 0.2]], 0.04, 0.012), { c: INNER, p: [0, 0, 0.19], r: [0.04, 0, 0] }),
    ...both(s => [
      part(tube([[s * 0.14, 0.56, 0.17], [s * 0.07, 0.38, 0.225], [s * 0.012, 0.2, 0.195], [s * 0.02, 0.04, 0.16]], [0.024, 0.024, 0.022, 0.018], 6), { c: GOLD, glow: 0.22 }),
    ]),
    // Gürtel mit Schnalle und Tasche
    part(hoop(0.2, 0.042), { c: LEATHER, p: [0, 0.07, 0], s: [1, 1, 0.78] }),
    part(slab([[-0.07, -0.05], [0.07, -0.05], [0.07, 0.05], [-0.07, 0.05]], 0.04, 0.015), { c: GOLD, glow: 0.2, p: [0, 0.07, 0.185] }),
    part(slab([[-0.075, -0.09], [0.075, -0.09], [0.085, 0.06], [-0.085, 0.06]], 0.07, 0.025), { c: LEATHER, p: [0.19, 0.01, 0.12], r: [0, 0.75, 0] }),
    // Riemen quer über den Rücken
    part(tube([[-0.19, 0.5, -0.13], [0, 0.32, -0.215], [0.18, 0.1, -0.14]], [0.03, 0.03, 0.03], 5, 0.5), { c: LEATHER }),
    part(hoop(0.05, 0.016, 10), { c: GOLD, p: [-0.01, 0.33, -0.23], r: [Math.PI / 2, 0, 0] }),
    // Schalwickel am Hals
    part(hoop(0.155, 0.075, 20), { c: 0x14c4c8, c2: 0x80fff0, glow: 0.55, p: [0, 0.57, 0], r: [0.12, 0, 0], s: [1.05, 1.15, 0.95] }),
    part(hoop(0.14, 0.055, 18), { c: 0x10a8b8, glow: 0.45, p: [0.01, 0.62, 0.005], r: [-0.14, 0, 0.1] }),
  ])
}

function hipsGeo() {
  return merge([
    part(ball(0.19, 0.12, 0.145, 12, 8), { c: PANTS }),
  ])
}

/** Mantelschoß: Trapez mit goldenem Saum, hängt an seiner Oberkante. */
function tailGeo(w0: number, w1: number, len: number, bend = 0) {
  return merge([
    part(slab([[-w0, 0.02], [w0, 0.02], [w1 + bend, -len], [bend, -len + 0.07], [-w1 + bend, -len]], 0.035, 0.012), { c: COAT2, c2: COAT, flip: true }),
    part(tube([[-w1 + bend, -len, 0], [bend, -len + 0.07, 0], [w1 + bend, -len, 0]], [0.022, 0.022, 0.022], 5), { c: GOLD, glow: 0.3 }),
  ])
}

function upperArmGeo(s: number) {
  return merge([
    part(tube([[0, 0.02, 0], [s * 0.015, -0.14, 0], [0, -0.29, 0]], [0.095, 0.085, 0.072], 8), { c: COAT2, c2: COAT, axis: 'v' }),
    part(ball(0.115, 0.095, 0.115, 10, 7), { c: COAT2, p: [s * 0.015, -0.01, 0] }),
    part(hoop(0.082, 0.022, 12), { c: GOLD, glow: 0.25, p: [0, -0.25, 0] }),
  ])
}

function forearmGeo(s: number) {
  return merge([
    part(tube([[0, 0.01, 0], [0, -0.27, 0]], [0.066, 0.055], 8), { c: SKIN }),
    // Armschiene
    part(lathe([[0.07, -0.25], [0.085, -0.22], [0.09, -0.09], [0.074, -0.06]], 10), { c: LEATHER }),
    ...[-0.23, -0.07].map(y => part(hoop(0.082, 0.017, 12), { c: GOLD, glow: 0.2, p: [0, y, 0] })),
    part(slab([[-0.045, 0.07], [0.045, 0.07], [0.02, -0.08], [-0.02, -0.08]], 0.03, 0.01), { c: GOLD, p: [s * 0.09, -0.15, 0], r: [0, Math.PI / 2, 0] }),
    // Faust mit Handschuh
    part(ball(0.078, 0.085, 0.082, 10, 8), { c: 0x2a1c2c, p: [0, -0.335, 0] }),
    part(ball(0.035, 0.035, 0.05, 6, 5), { c: SKIN, p: [-s * 0.045, -0.33, 0.055] }),
  ])
}

function thighGeo() {
  return merge([part(tube([[0, 0.04, 0], [0, -0.18, 0.01], [0, -0.36, 0]], [0.125, 0.105, 0.082], 8), { c: PANTS })])
}

function shinGeo(s: number) {
  return merge([
    part(tube([[0, 0.01, 0], [0, -0.14, 0]], [0.082, 0.07], 8), { c: PANTS }),
    // Stiefel mit Stulpe und Goldkante
    part(lathe([[0.082, -0.37], [0.095, -0.2], [0.125, -0.1], [0.1, -0.09]], 10), { c: BOOT }),
    part(hoop(0.115, 0.022, 14), { c: GOLD, glow: 0.2, p: [0, -0.12, 0] }),
    part(ball(0.105, 0.075, 0.175, 10, 7), { c: BOOT, p: [0, -0.37, 0.065] }),
    part(ball(0.11, 0.03, 0.18, 10, 5), { c: 0x1c1016, p: [0, -0.415, 0.065] }),
    part(spike(0.04, 0.14, 4), { c: GOLD, p: [s * 0.095, -0.2, 0.02], r: [0, 0, -s * 0.35] }),
    part(slab([[-0.05, 0.06], [0.05, 0.06], [0, -0.08]], 0.03, 0.01), { c: GOLD, p: [0, -0.15, 0.115] }),
  ])
}

// ---------------------------------------------------------------- Waffen (Griff im Ursprung, Klinge nach +y)
function weaponGeos(): Record<WeaponId, THREE.BufferGeometry> {
  const grip = (len: number, r = 0.032) => [
    part(tube([[0, -len / 2, 0], [0, len / 2, 0]], [r, r], 7), { c: LEATHER }),
    ...[-0.3, 0, 0.3].map(k => part(hoop(r + 0.004, 0.009, 8), { c: 0x2a1420, p: [0, len * k, 0] })),
    part(ball(0.048, 0.048, 0.048, 8, 6), { c: GOLD, p: [0, -len / 2 - 0.02, 0] }),
  ]
  const sword = merge([
    ...grip(0.24),
    part(slab([[-0.17, 0.02], [-0.07, -0.03], [0.07, -0.03], [0.17, 0.02], [0.06, 0.045], [-0.06, 0.045]], 0.07, 0.015), { c: GOLD, glow: 0.3, p: [0, 0.14, 0] }),
    part(slab([[-0.075, 0], [0.065, 0], [0.085, 0.72], [0.015, 0.98], [-0.055, 0.78]], 0.028, 0.012), { c: 0xb8cce8, c2: 0xf4fbff, glow: 0.25, p: [0, 0.18, 0] }),
    part(tube([[0.066, 0.2, 0], [0.084, 0.9, 0], [0.022, 1.14, 0]], [0.014, 0.018, 0], 5), { c: 0x8ff4ff, glow: 2.2 }),
    part(slab([[0, 0.06], [0.028, 0], [0, -0.06], [-0.028, 0]], 0.08, 0.008), { c: EYE, glow: 2, p: [0, 0.14, 0] }),
  ])
  const dagger = merge([
    ...grip(0.18, 0.028),
    part(slab([[-0.11, 0], [0.11, 0], [0.05, 0.05], [-0.05, 0.05]], 0.05, 0.012), { c: GOLD, p: [0, 0.09, 0] }),
    part(slab([[-0.055, 0], [0.04, 0], [0.11, 0.26], [0.0, 0.52], [0.02, 0.28], [-0.08, 0.16]], 0.025, 0.01), { c: 0x6fd8e8, c2: 0xf4ffff, glow: 0.6, p: [0, 0.13, 0] }),
    part(tube([[0.043, 0.14, 0], [0.11, 0.39, 0], [0.004, 0.66, 0]], [0.012, 0.018, 0], 5), { c: 0x80fff4, glow: 2.4 }),
  ])
  const hammer = merge([
    part(tube([[0, -0.22, 0], [0, 0.86, 0]], [0.042, 0.048], 7), { c: LEATHER }),
    ...[-0.2, -0.08, 0.04, 0.6].map(y => part(hoop(0.052, 0.015, 10), { c: GOLD, p: [0, y, 0] })),
    part(slab([[-0.3, -0.17], [0.3, -0.17], [0.3, 0.17], [-0.3, 0.17]], 0.28, 0.05), { c: 0x7a7088, c2: 0xaaa0b8, p: [0, 0.97, 0], flat: true }),
    ...both(s => [
      part(slab([[-0.04, -0.21], [0.04, -0.21], [0.04, 0.21], [-0.04, 0.21]], 0.34, 0.015), { c: GOLD, glow: 0.25, p: [s * 0.19, 0.97, 0] }),
      part(slab([[0, 0.11], [0.08, 0], [0, -0.11], [-0.08, 0]], 0.02, 0.006), { c: 0xffa040, glow: 2.4, p: [0, 0.97, s * 0.168] }),
      part(spike(0.1, 0.18, 4), { c: GOLD, p: [s * 0.3, 0.97, 0], r: [0, 0, -s * Math.PI / 2] }),
    ]),
    part(spike(0.07, 0.2, 4), { c: GOLD, p: [0, 1.14, 0] }),
  ])
  const bow = merge([
    ...grip(0.22),
    ...both(s => [
      part(tube([[0, s * 0.1, 0.02], [0, s * 0.36, 0.14], [0, s * 0.62, 0.01], [0, s * 0.76, -0.13], [0, s * 0.88, -0.09]], [0.05, 0.045, 0.034, 0.024, 0], 7, 0.6), { c: 0x3a3478, c2: GOLD, axis: 'v', glow: 0, glow2: 1.2 }),
      part(spike(0.05, 0.2, 4), { c: 0xffe080, glow: 1.6, p: [0, s * 0.4, 0.14], r: [s > 0 ? 0.7 : 2.44, 0, 0] }),
      part(tube([[0, s * 0.78, -0.13], [0, 0, -0.16]], [0.008, 0.008], 4), { c: 0xbff4ff, glow: 2.6 }),
    ]),
    ...[0, 1, 2, 3].map(i => part(spike(0.035, i % 2 ? 0.1 : 0.15, 4), { c: 0xfff4c0, glow: 2.6, p: [0, 0, 0.05], r: [0, 0, i * Math.PI / 2] })),
  ])
  const links: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    links.push(part(hoop(0.04, 0.012, 8), { c: 0xb0a8c0, p: [Math.sin(t * 3.0) * 0.14, -0.2 - t * 0.42 + t * t * 0.12, -t * 0.12], r: [i % 2 ? Math.PI / 2 : 0, 0, i % 2 ? 0 : Math.PI / 2] }))
  }
  const sickle = merge([
    ...grip(0.34),
    part(tube([[0, 0.17, 0], [0, 0.34, 0]], [0.035, 0.04], 7), { c: GOLD }),
    part(slab([[-0.04, 0], [0.06, 0.02], [0.14, 0.2], [0.44, 0.27], [0.66, 0.06], [0.72, -0.2], [0.55, 0.01], [0.36, 0.08], [0.08, 0.02], [-0.07, 0.1]], 0.03, 0.012), { c: 0xd4c4ec, c2: 0xffffff, glow: 0.3, p: [0, 0.34, 0] }),
    part(tube([[-0.02, 0.45, 0], [0.16, 0.6, 0], [0.45, 0.62, 0], [0.68, 0.4, 0], [0.72, 0.14, 0]], [0.008, 0.018, 0.02, 0.016, 0], 5), { c: 0xd890ff, glow: 2.4 }),
    ...links,
    part(spike(0.08, 0.16, 5), { c: 0xd890ff, glow: 1.5, p: [0.02, -0.56, -0.12], r: [Math.PI, 0, 0] }),
  ])
  return { startklinge: sword, sturmdolche: dagger, turmhammer: hammer, sternbogen: bow, kettensichel: sickle }
}

// ---------------------------------------------------------------- Schal (Kette in Weltkoordinaten)
const SEG = 12
class Scarf {
  readonly mesh: THREE.Mesh
  private p = new Float32Array(SEG * 3)
  private o = new Float32Array(SEG * 3)
  private pos: THREE.BufferAttribute
  private started = false
  private len: number; private w: number; private side: number
  constructor(len: number, w: number, side: number) {
    this.len = len; this.w = w; this.side = side
    const g = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(new Float32Array(SEG * 3 * 3), 3)
    this.pos.setUsage(THREE.DynamicDrawUsage)
    const col = new Float32Array(SEG * 3 * 3), idx: number[] = []
    const a = new THREE.Color(0x0088b0), b = new THREE.Color(0x20ffd8), c = new THREE.Color()
    for (let i = 0; i < SEG; i++) {
      const t = i / (SEG - 1)
      c.copy(a).lerp(b, t).multiplyScalar(0.9 + t * 0.55)
      // Ränder dunkler/golden, Mitte hell
      for (let k = 0; k < 3; k++) {
        const f = k === 1 ? 1.2 : 0.55
        col.set([c.r * f, c.g * f, c.b * f], (i * 3 + k) * 3)
      }
      if (i < SEG - 1) {
        const v = i * 3
        idx.push(v, v + 3, v + 1, v + 1, v + 3, v + 4, v + 1, v + 4, v + 2, v + 2, v + 4, v + 5)
      }
    }
    g.setAttribute('position', this.pos)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
  }
  reset() { this.started = false }
  /** a = Ansatz, (bx,bz) = Richtung nach hinten, s = Größe, floor = Bodenhöhe */
  update(a: THREE.Vector3, bx: number, bz: number, s: number, dt: number, time: number) {
    const p = this.p, o = this.o, seg = (this.len / (SEG - 1)) * s
    const sx = -bz, sz = bx
    if (!this.started || Math.abs(p[0] - a.x) + Math.abs(p[2] - a.z) > 3) {
      for (let i = 0; i < SEG; i++) {
        p[i * 3] = a.x + bx * seg * i * 0.8; p[i * 3 + 1] = Math.max(0.1, a.y - seg * i * 0.35); p[i * 3 + 2] = a.z + bz * seg * i * 0.8
      }
      o.set(p); this.started = true
    }
    const h = Math.min(dt, 1 / 30), h2 = h * h, damp = Math.pow(0.03, h)
    for (let i = 1; i < SEG; i++) {
      const j = i * 3, t = i / SEG
      const wave = Math.sin(time * 6.5 - i * 0.75 + this.side * 2)
      const fx = bx * 9 + sx * (wave * 3 + this.side * 2.2), fz = bz * 9 + sz * (wave * 3 + this.side * 2.2)
      const fy = -5 + Math.sin(time * 5.2 - i * 0.6 + this.side) * 3 + (1 - t) * 2
      for (let k = 0; k < 3; k++) {
        const cur = p[j + k], v = (cur - o[j + k]) * damp
        o[j + k] = cur
        p[j + k] = cur + v + (k === 0 ? fx : k === 1 ? fy : fz) * h2
      }
    }
    p[0] = a.x; p[1] = a.y; p[2] = a.z
    for (let it = 0; it < 2; it++) for (let i = 1; i < SEG; i++) {
      const j = i * 3, k = j - 3
      let dx = p[j] - p[k], dy = p[j + 1] - p[k + 1], dz = p[j + 2] - p[k + 2]
      const l = Math.hypot(dx, dy, dz) || 1
      dx *= seg / l; dy *= seg / l; dz *= seg / l
      p[j] = p[k] + dx; p[j + 1] = Math.max(0.07, p[k + 1] + dy); p[j + 2] = p[k + 2] + dz
    }
    const arr = this.pos.array as Float32Array
    for (let i = 0; i < SEG; i++) {
      const j = i * 3, n = i < SEG - 1 ? j + 3 : j, m = i > 0 ? j - 3 : j
      const dx = p[n] - p[m], dz = p[n + 2] - p[m + 2], l = Math.hypot(dx, dz)
      const ux = l > 0.02 ? -dz / l : sx, uz = l > 0.02 ? dx / l : sz
      const t = i / (SEG - 1), w = this.w * s * (i === SEG - 1 ? 0.15 : 0.55 + Math.sin(t * 2.6) * 0.5)
      const tw = Math.sin(time * 4 - i * 0.6 + this.side) * 0.5
      const q = i * 9
      arr[q] = p[j] + ux * w; arr[q + 1] = p[j + 1] + tw * w; arr[q + 2] = p[j + 2] + uz * w
      arr[q + 3] = p[j]; arr[q + 4] = p[j + 1] + 0.015; arr[q + 5] = p[j + 2]
      arr[q + 6] = p[j] - ux * w; arr[q + 7] = p[j + 1] - tw * w; arr[q + 8] = p[j + 2] - uz * w
    }
    this.pos.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose() }
}

// ---------------------------------------------------------------- Pose
/** Alle Gelenkwinkel eines Bildes. Arme: x < 0 hebt nach vorn, z (rechts < 0, links > 0) spreizt ab. */
const POSE_KEYS = ['y', 'pitch', 'roll', 'spin', 'stretch', 'tx', 'ty', 'tz', 'hx', 'hy', 'hz',
  'arx', 'ary', 'arz', 'er', 'alx', 'aly', 'alz', 'el', 'lrx', 'lrz', 'kr', 'llx', 'llz', 'kl', 'wx', 'wy', 'wz'] as const
type Pose = Record<typeof POSE_KEYS[number], number>
/** blendet ein Gelenk mit Gewicht k auf den Wert v */
const mixP = (P: Pose, key: keyof Pose, v: number, k: number) => { P[key] += (v - P[key]) * k }
const WEAPONS: WeaponId[] = ['startklinge', 'sturmdolche', 'turmhammer', 'sternbogen', 'kettensichel']
const emptyPose = () => Object.fromEntries(POSE_KEYS.map(k => [k, 0])) as Pose

export class HeroView {
  private scene: THREE.Scene
  private toon: ToonSet
  private root = new THREE.Group()
  /** kippt und dreht den ganzen Körper um die Hüfte */
  private body = new THREE.Group()
  private hips = new THREE.Group()
  private torso = new THREE.Group()
  private head = new THREE.Group()
  private armR = new THREE.Group(); private armL = new THREE.Group()
  private foreR = new THREE.Group(); private foreL = new THREE.Group()
  private legR = new THREE.Group(); private legL = new THREE.Group()
  private kneeR = new THREE.Group(); private kneeL = new THREE.Group()
  private tails: THREE.Group[] = []
  private handR = new THREE.Group(); private handL = new THREE.Group()
  private weapons: Record<WeaponId, THREE.Mesh>
  private daggerL: THREE.Mesh
  private gearGroups: Record<GearId, THREE.Mesh[]> = { glutmantel: [], rissstiefel: [], echohandschuhe: [], turmherz: [] }
  private scarves = [new Scarf(2.4, 0.2, 1), new Scarf(1.6, 0.14, -1)]
  private shadow: THREE.Mesh
  private neck = new THREE.Object3D()
  private tmp = new THREE.Vector3()
  private pose = emptyPose()
  private cur = emptyPose()
  private facing = 0
  private first = true
  private runPhase = 0
  private runBlend = 0
  private deadT = 0
  private size = 1
  private flashT = 0; private flashDur = 0.001
  private flashColor = new THREE.Color()
  private lastHurt = 0
  private konturTeile: THREE.Mesh[] = []
  private konturMats: THREE.Matrix4[] = []
  private konturWurzel = new THREE.Group()
  private konturGeo!: THREE.BufferGeometry
  private konturShader: THREE.ShaderMaterial[] = []

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.toon = makeToon({ key: 'held' })
    const m = (g: THREE.BufferGeometry, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const mesh = toonMesh(g, this.toon)
      mesh.position.set(x, y, z)
      parent.add(mesh)
      return mesh
    }
    this.root.add(this.body)
    this.body.position.y = 0.82
    this.body.add(this.hips)
    this.hips.add(this.torso)
    m(hipsGeo(), this.hips)
    this.torso.position.y = 0.03
    m(torsoGeo(), this.torso)
    this.head.position.y = 0.6
    this.head.scale.setScalar(1.02)
    this.torso.add(this.head)
    m(headGeo(), this.head)
    this.neck.position.set(0, 0.6, -0.17)
    this.torso.add(this.neck)

    for (const [s, arm, fore, hand] of [[-1, this.armR, this.foreR, this.handR], [1, this.armL, this.foreL, this.handL]] as const) {
      arm.position.set(s * 0.29, 0.46, 0)
      this.torso.add(arm)
      m(upperArmGeo(s), arm)
      fore.position.y = -0.29
      arm.add(fore)
      m(forearmGeo(s), fore)
      hand.position.y = -0.335
      fore.add(hand)
    }
    for (const [s, leg, knee] of [[-1, this.legR, this.kneeR], [1, this.legL, this.kneeL]] as const) {
      leg.position.set(s * 0.125, -0.02, 0)
      this.hips.add(leg)
      m(thighGeo(), leg)
      knee.position.y = -0.36
      leg.add(knee)
      m(shinGeo(s), knee)
    }
    // Mantelschöße: hinten links/rechts und an den Hüften
    const tail = (geo: THREE.BufferGeometry, x: number, z: number, ry: number) => {
      const holder = new THREE.Group(), g = new THREE.Group()
      holder.position.set(x, 0.08, z); holder.rotation.y = ry
      holder.add(g); this.hips.add(holder)
      m(geo, g)
      this.tails.push(g)
      return g
    }
    tail(tailGeo(0.1, 0.15, 0.56, -0.03), -0.11, -0.14, Math.PI + 0.15)
    tail(tailGeo(0.1, 0.15, 0.56, 0.03), 0.11, -0.14, Math.PI - 0.15)
    tail(tailGeo(0.08, 0.11, 0.44), -0.21, 0.0, -Math.PI / 2)
    tail(tailGeo(0.08, 0.11, 0.44), 0.21, 0.0, Math.PI / 2)

    this.root.traverse(o => { if (o instanceof THREE.Mesh && o.material === this.toon.mat) this.konturTeile.push(o) })
    const teile = this.konturTeile.map((o, i) => {
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, g = new THREE.BufferGeometry()
      for (const n of ['position', 'normal', 'aSmooth']) g.setAttribute(n, src.getAttribute(n))
      g.setAttribute('aBone', new THREE.BufferAttribute(new Float32Array(src.getAttribute('position').count).fill(i), 1))
      this.konturMats.push(o.matrixWorld)
      return g
    })
    this.konturGeo = mergeGeometries(teile)!
    while (this.konturMats.length < 32) this.konturMats.push(new THREE.Matrix4())
    this.konturShader = kontur(this.konturWurzel, this.konturGeo, this.konturMats, [
      { w: 0, z: 0, vor: 1.2, farbe: 0x70e8ff, deck: 0.4, ordnung: 30, extra: { depthFunc: THREE.GreaterDepth } },   // Schemen hinter Mauern
      konturMaske(-0.9995, 31),
      { w: 0.0036, z: -0.9993, farbe: 0xc8fbff, deck: 0.8, ordnung: 32, extra: { depthWrite: true } },
      { w: 0.0072, z: -0.9991, farbe: 0x0c0618, deck: 0.85, ordnung: 33 },   // dunkler Außensaum: auch auf grellem Weiß zu sehen
    ])
    scene.add(this.konturWurzel)

    const geos = weaponGeos()
    this.weapons = {} as Record<WeaponId, THREE.Mesh>
    for (const id of Object.keys(geos) as WeaponId[]) {
      const w = m(geos[id], id === 'sternbogen' ? this.handL : this.handR)
      w.visible = false
      this.weapons[id] = w
    }
    this.daggerL = m(geos.sturmdolche, this.handL)
    this.daggerL.visible = false

    // Ausrüstung: kleine sichtbare Zusätze
    const gear = (id: GearId, g: THREE.BufferGeometry, parent: THREE.Object3D) => {
      const mesh = m(g, parent)
      mesh.visible = false
      this.gearGroups[id].push(mesh)
    }
    for (const [i, t] of this.tails.entries()) {
      const len = i < 2 ? 0.56 : 0.44, bend = i === 0 ? -0.03 : i === 1 ? 0.03 : 0, w = i < 2 ? 0.14 : 0.1
      gear('glutmantel', merge([-1, -0.33, 0.33, 1].map(k => part(spike(0.04, 0.16, 4), { c: 0xffb030, c2: 0xff3808, glow: 2, p: [bend + k * w, -len + 0.04, 0], r: [Math.PI, 0, 0] }))), t)
    }
    for (const s of [-1, 1]) {
      gear('rissstiefel', merge([0, 1].map(i => part(tube([[s * 0.11, -0.2 - i * 0.09, -0.02], [s * 0.2, -0.17 - i * 0.08, -0.14], [s * 0.24, -0.06 - i * 0.07, -0.3]], [0.04, 0.025, 0], 5, 0.4), { c: 0xc070ff, c2: 0xf0d0ff, axis: 'v', glow: 1.8 }))), s < 0 ? this.kneeR : this.kneeL)
      gear('echohandschuhe', merge([
        part(hoop(0.11, 0.018, 16), { c: 0x70ffe0, glow: 2.2, p: [0, -0.24, 0] }),
        part(ball(0.094, 0.096, 0.096, 10, 8), { c: 0x8060d0, c2: 0xd0b0ff, glow: 0.6, p: [0, -0.335, 0] }),
      ]), s < 0 ? this.foreR : this.foreL)
    }
    gear('turmherz', merge([
      part(slab([[0, 0.09], [0.065, 0], [0, -0.09], [-0.065, 0]], 0.05, 0.02), { c: 0xff5070, c2: 0xffc0a0, glow: 2.2, p: [0, 0.34, 0.235] }),
      part(hoop(0.085, 0.016, 16), { c: GOLD, glow: 0.4, p: [0, 0.34, 0.222], r: [Math.PI / 2, 0, 0] }),
    ]), this.torso)

    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; void main() {
        float d = length(vUv);
        float a = smoothstep(0.8, 0.1, d) * 0.55;
        // feiner heller Ring, damit man den Helden in der Horde sofort findet
        float ring = smoothstep(0.09, 0.02, abs(d - 0.86));
        gl_FragColor = vec4(mix(vec3(0.04, 0.015, 0.09), vec3(0.5, 1.4, 1.5), ring), max(a, ring * 0.9));
      }`,
    }))
    this.shadow.renderOrder = 1
    scene.add(this.root, this.shadow, this.scarves[0].mesh, this.scarves[1].mesh)
  }

  setGear(gear: Set<GearId>): void {
    for (const id of Object.keys(this.gearGroups) as GearId[]) for (const m of this.gearGroups[id]) m.visible = gear.has(id)
  }

  /** Kurzes Aufblitzen/Aufleuchten. */
  flash(kind: HeroFlash = 'treffer', dur = kind === 'treffer' ? 0.09 : 0.5): void {
    this.flashColor.setHex(kind === 'heil' ? 0x60ff90 : kind === 'stufe' ? 0xffd860 : kind === 'bereit' ? 0x60e8ff : 0xffffff)
    this.flashT = this.flashDur = dur
  }

  sync(h: Hero, weapon: WeaponId, alpha: number, dt: number, time: number): void {
    const x = h.px + (h.x - h.px) * alpha, z = h.pz + (h.z - h.pz) * alpha
    const P = this.pose
    for (const k of POSE_KEYS) P[k] = 0

    // Blickrichtung weich nachziehen
    const goal = Math.PI / 2 - h.dir
    if (this.first) { this.facing = goal; this.first = false }
    const diff = Math.atan2(Math.sin(goal - this.facing), Math.cos(goal - this.facing))
    this.facing += diff * Math.min(1, dt * 22)

    // Geschwindigkeit in Körperkoordinaten
    const speed = Math.hypot(h.vx, h.vz)
    const sf = Math.sin(this.facing), cf = Math.cos(this.facing)
    const fwd = h.vx * sf + h.vz * cf, side = h.vx * cf - h.vz * sf
    this.runBlend += ((speed > 0.6 && !h.dead ? 1 : 0) - this.runBlend) * Math.min(1, dt * 14)
    this.runPhase += dt * Math.min(16, 4 + speed * 1.4) * (fwd < -0.5 ? -1 : 1)
    const run = this.runBlend, ph = this.runPhase, s = Math.sin(ph), c = Math.cos(ph)
    const idle = 1 - run, br = Math.sin(time * 2.4)

    // Stand: tiefe, breite Kampfhaltung mit Atmen
    P.y = idle * (-0.05 + br * 0.012)
    P.ty = idle * -0.18; P.tx = idle * 0.08 + br * 0.015
    P.hy = idle * 0.16; P.hx = idle * -0.2
    P.arx = idle * -0.35; P.arz = idle * -0.4; P.er = idle * -0.55
    P.alx = idle * 0.1; P.alz = idle * 0.42 + br * 0.03; P.el = idle * -0.4
    P.lrx = idle * -0.12; P.lrz = idle * -0.13; P.kr = idle * 0.22
    P.llx = idle * 0.1; P.llz = idle * 0.13; P.kl = idle * 0.14
    P.wx = 2.25; P.wy = 0; P.wz = -0.15

    // Lauf: weite Schritte, Vorlage in Laufrichtung, Arme nach hinten geworfen
    if (run > 0.01) {
      const lf = Math.max(-1, Math.min(1, fwd / 5)), ls = Math.max(-1, Math.min(1, side / 5))
      P.y += run * (Math.abs(c) * 0.11 - 0.06)
      P.pitch += run * lf * 0.3
      P.roll += run * -ls * 0.28
      P.tx += run * 0.14 * lf
      P.ty += run * s * 0.22
      P.hx += run * -0.36 * lf
      P.lrx += run * (s * 1.05 - 0.15); P.llx += run * (-s * 1.05 - 0.15)
      P.kr += run * (0.45 + Math.max(0, -c) * 1.35); P.kl += run * (0.45 + Math.max(0, c) * 1.35)
      // Waffenarm schräg hinten, freier Arm pumpt
      P.arx += run * (0.75 + s * 0.15); P.arz += run * -0.45; P.er += run * -0.35
      P.alx += run * s * 0.9; P.alz += run * 0.3; P.el += run * -1.1
      P.wx = 2.25 + run * 0.35
    }

    // Haltung je Waffe, damit sie auch im Stand und Lauf klar zu sehen ist
    if (weapon === 'sternbogen') { P.wx = 0.15; P.wy = 1.2; P.alz += 0.3; P.alx -= 0.35 }
    else if (weapon === 'kettensichel') { P.wx = 1.0; P.wy = 1.25; P.wz = -0.5; P.arz -= 0.35 }
    else if (weapon === 'sturmdolche') { P.wx = 2.4; P.wz = -0.7; P.arz -= 0.15; P.alz += 0.15; P.alx -= 0.3; P.el -= 0.4 }

    // ---------- Schlagfolge ----------
    const t = h.sinceAttack, step = ((h.attackStep % 3) + 3) % 3
    const dur = weapon === 'turmhammer' ? 0.55 : weapon === 'sturmdolche' ? 0.22 : weapon === 'kettensichel' ? 0.45 : 0.36
    if (t >= 0 && t < dur && !h.dead) {
      const u = t / dur
      const hit = back(u / 0.32)               // Schwung mit Überschwingen
      const out = 1 - ease((u - 0.68) / 0.32)  // zurück in die Haltung
      if (weapon === 'sternbogen') {
        const draw = 1 - back(u / 0.25)
        mixP(P, 'ty', -1.0, out); mixP(P, 'hy', 0.9, out)
        mixP(P, 'alx', -0.25, out); mixP(P, 'alz', 1.5 + (1 - draw) * 0.12, out); mixP(P, 'el', -0.05, out)
        mixP(P, 'arx', -1.45, out); mixP(P, 'arz', 0.2, out); mixP(P, 'ary', 0.0, out); mixP(P, 'er', -0.6 - draw * 1.7, out)
        mixP(P, 'wx', 0, out); mixP(P, 'wy', 1.57, out); mixP(P, 'wz', -1.5, out)
        mixP(P, 'tx', -0.12 * (1 - draw), out)
      } else if (weapon === 'sturmdolche') {
        const r = step !== 1, l = step !== 0
        mixP(P, 'ty', step === 0 ? -0.6 + hit * 1.0 : step === 1 ? 0.6 - hit * 1.0 : 0, out); mixP(P, 'tx', 0.3, out)
        if (r) { mixP(P, 'arx', -0.2 - hit * 1.4, out); mixP(P, 'arz', -0.5 + hit * 0.4, out); mixP(P, 'er', -1.6 + hit * 1.5, out) }
        if (l) { mixP(P, 'alx', -0.2 - hit * 1.4, out); mixP(P, 'alz', 0.5 - hit * 0.4, out); mixP(P, 'el', -1.6 + hit * 1.5, out) }
        if (step === 2) { mixP(P, 'arz', -1.0 + hit * 0.8, out); mixP(P, 'alz', 1.0 - hit * 0.8, out); mixP(P, 'y', -0.12, out) }
        mixP(P, 'wx', 1.75, out)
      } else if (step < 2) {
        // Querschnitt: rechts nach links, dann Rückhand
        const dirS = step === 0 ? 1 : -1
        const sweep = (-1 + hit * 2) * dirS
        const big = weapon === 'turmhammer' || weapon === 'kettensichel' ? 1.25 : 1
        mixP(P, 'ty', sweep * 1.15 * big, out); mixP(P, 'hy', -sweep * 0.65, out); mixP(P, 'tx', 0.22, out)
        mixP(P, 'arx', -1.35, out); mixP(P, 'arz', -0.95 + hit * 0.25 * dirS, out); mixP(P, 'ary', sweep * 0.55, out); mixP(P, 'er', -0.2, out)
        mixP(P, 'alx', 0.35 * dirS, out); mixP(P, 'alz', 0.8, out); mixP(P, 'el', -0.5, out)
        mixP(P, 'wx', 1.85, out); mixP(P, 'wz', weapon === 'kettensichel' ? -0.6 * dirS : 0, out)
        mixP(P, 'y', -0.1, out); mixP(P, 'lrx', -0.55 * dirS, out); mixP(P, 'llx', 0.55 * dirS, out); mixP(P, 'kr', 0.5, out); mixP(P, 'kl', 0.5, out)
      } else {
        // Überkopfschlag
        const up = 1 - hit
        mixP(P, 'arx', -0.65 - up * 2.5, out); mixP(P, 'arz', -0.2, out); mixP(P, 'er', -0.3 - up * 0.8, out)
        mixP(P, 'alx', -0.65 - up * 2.3, out); mixP(P, 'alz', 0.05, out); mixP(P, 'el', -0.7 - up * 0.6, out)
        mixP(P, 'tx', 0.55 - up * 0.85, out); mixP(P, 'hx', -0.15 + up * 0.2, out); mixP(P, 'ty', 0, out)
        mixP(P, 'y', -0.2 * hit + up * 0.18, out); mixP(P, 'lrx', -0.8, out); mixP(P, 'llx', 0.5, out); mixP(P, 'kr', 0.9, out); mixP(P, 'kl', 0.8, out)
        mixP(P, 'wx', 1.9 + up * 0.5, out)
      }
    }

    // ---------- Fähigkeiten ----------
    if (h.castT > 0 && !h.dead) {
      const k = clamp01(h.castT / 0.12)
      mixP(P, 'alx', -1.75, k); mixP(P, 'alz', 0.2, k); mixP(P, 'el', -0.1, k); mixP(P, 'arx', 0.6, k); mixP(P, 'arz', -0.7, k); mixP(P, 'er', -0.4, k)
      mixP(P, 'ty', -0.55, k); mixP(P, 'hy', 0.45, k); mixP(P, 'tx', 0.12, k); mixP(P, 'lrx', 0.45, k); mixP(P, 'llx', -0.55, k); mixP(P, 'kr', 0.3, k); mixP(P, 'kl', 0.55, k); mixP(P, 'y', -0.1, k)
    }
    if (h.thrust > 0 && !h.dead) {
      P.arx = -1.55; P.arz = -0.05; P.ary = 0; P.er = 0; P.wx = 1.55; P.wz = 0
      P.alx = 1.1; P.alz = 0.5; P.el = -0.3
      P.pitch = 0.5; P.tx = 0.25; P.ty = 0.3; P.hx = -0.55; P.hy = -0.2
      P.lrx = -1.15; P.kr = 1.2; P.llx = 0.85; P.kl = 0.25; P.y = -0.22; P.stretch = 0.14
    }
    if (h.whirl > 0 && !h.dead) {
      P.spin = time * 21
      P.arx = -0.15; P.arz = -1.55; P.ary = 0; P.er = -0.05
      P.alx = -0.15; P.alz = 1.45; P.el = -0.1
      P.wx = 2.95; P.wz = 0.1
      if (weapon === 'sternbogen') P.wx = 0
      P.tx = 0.2; P.ty = 0; P.hy = 0; P.pitch = 0.08; P.roll = Math.sin(time * 21) * 0.08
      P.lrx = -0.25; P.llx = 0.2; P.lrz = -0.2; P.llz = 0.2; P.kr = 0.65; P.kl = 0.5; P.y = -0.12
    }
    if (h.dodgeT > 0 && !h.dead) {
      // tiefer Hechtsprung mit Streckung
      const u = clamp01(1 - h.dodgeT / 0.2)
      const k = Math.min(1, Math.sin(Math.PI * Math.min(0.94, u * 0.85 + 0.1)) * 1.5)
      mixP(P, 'pitch', 1.3, k); mixP(P, 'tx', 0.1, k); mixP(P, 'hx', -0.85, k); mixP(P, 'ty', 0, k); mixP(P, 'hy', 0, k); mixP(P, 'roll', 0, k)
      mixP(P, 'arx', -2.7, k); mixP(P, 'arz', -0.2, k); mixP(P, 'er', -0.1, k); mixP(P, 'alx', 0.5, k); mixP(P, 'alz', 0.35, k); mixP(P, 'el', -0.15, k)
      mixP(P, 'lrx', 0.1, k); mixP(P, 'llx', 0.55, k); mixP(P, 'kr', 0.2, k); mixP(P, 'kl', 0.85, k); mixP(P, 'lrz', 0, k); mixP(P, 'llz', 0, k)
      mixP(P, 'stretch', 0.22, k); mixP(P, 'y', -0.2 + Math.sin(Math.PI * u) * 0.25, k); mixP(P, 'wx', 1.6, k)
    }
    if (h.hurtT > 0 && !h.dead) {
      const k = clamp01((h.hurtT - 0.15) / 0.2)
      P.tx -= 0.45 * k; P.hx += 0.35 * k; P.alz += 0.6 * k; P.arz -= 0.3 * k; P.y -= 0.06 * k
    }
    if (h.hurtT > this.lastHurt + 0.01) this.flash('treffer')
    this.lastHurt = h.hurtT

    // ---------- Tod: auf die Knie, dann um ----------
    this.deadT = h.dead ? this.deadT + dt : 0
    if (h.dead) {
      for (const k of POSE_KEYS) P[k] = 0
      const kn = ease(this.deadT / 0.45), fall = clamp01((this.deadT - 0.9) / 0.5), f = fall * fall
      P.y = -0.34 * kn - 0.3 * f
      P.lrx = -0.3 * kn - 1.0 * f; P.llx = -0.2 * kn - 1.1 * f
      P.kr = 1.85 * kn - 0.7 * f; P.kl = 1.75 * kn - 0.6 * f
      P.lrz = -0.1; P.llz = 0.1
      P.pitch = 1.42 * f; P.roll = 0.18 * f
      P.tx = 0.22 * kn - 0.1 * f; P.hx = 0.5 * kn - 0.75 * f; P.hy = 0.7 * f
      P.arz = -0.22 - 0.5 * f; P.alz = 0.22 + 0.7 * f; P.arx = -0.15 - 1.4 * f; P.alx = -0.15 - 0.7 * f
      P.er = -0.3; P.el = -0.3; P.wx = 2.4
    }

    // Pose glätten: schnelle Posen folgen direkt, Ruhe schwingt weich nach
    const C = this.cur
    const rate = h.dead || h.whirl > 0 ? 60 : t < 0.2 || h.dodgeT > 0 || h.thrust > 0 ? 45 : 18
    const a = 1 - Math.exp(-dt * rate)
    for (const k of POSE_KEYS) C[k] = k === 'spin' ? P[k] : C[k] + (P[k] - C[k]) * a

    // ---------- anwenden ----------
    const avatar = h.avatar > 0 && !h.dead
    this.size += ((avatar ? 2 : 1) - this.size) * Math.min(1, dt * 8)
    const size = this.size
    this.root.position.set(x, 0, z)
    this.root.rotation.y = this.facing + C.spin
    this.root.scale.setScalar(size)
    this.body.position.y = 0.82 + C.y
    this.body.rotation.set(C.pitch, 0, C.roll)
    this.body.scale.set(1 - C.stretch * 0.4, 1 + C.stretch, 1 - C.stretch * 0.4)
    // bei gekipptem Körper verlaufen Hecht-Achsen entlang y
    this.torso.rotation.set(C.tx, C.ty, C.tz)
    this.head.rotation.set(C.hx, C.hy, C.hz)
    this.armR.rotation.set(C.arx, C.ary, C.arz)
    this.armL.rotation.set(C.alx, C.aly, C.alz)
    this.foreR.rotation.x = C.er; this.foreL.rotation.x = C.el
    this.legR.rotation.set(C.lrx, 0, C.lrz); this.legL.rotation.set(C.llx, 0, C.llz)
    this.kneeR.rotation.x = C.kr; this.kneeL.rotation.x = C.kl

    const flare = Math.min(1, speed / 7) + (h.whirl > 0 ? 1 : 0) + (h.dodgeT > 0 ? 0.8 : 0)
    for (let i = 0; i < this.tails.length; i++) {
      // Mantel folgt dem Oberschenkel nicht: er flattert nach außen
      const leg = i === 0 || i === 2 ? C.lrx : C.llx
      const flap = Math.sin(time * 11 + i * 1.9) * 0.1 * flare
      const out = i < 2 ? Math.max(0, leg) : Math.abs(leg) * 0.3
      this.tails[i].rotation.x = -(0.12 + flare * 0.65 + out * 0.8 + flap) * (h.dead ? 0.1 : 1)
    }

    for (let i = 0; i < WEAPONS.length; i++) this.weapons[WEAPONS[i]].visible = WEAPONS[i] === weapon
    this.daggerL.visible = weapon === 'sturmdolche'
    const w = this.weapons[weapon]
    w.rotation.set(C.wx, C.wy, C.wz)
    if (weapon === 'sturmdolche') this.daggerL.rotation.set(C.wx, -C.wy, -C.wz)
    if (weapon === 'turmhammer') w.rotation.x += idle * (t > dur ? 0.35 : 0)

    // Material: Aufblitzen, Avatar-Glühen
    const u = this.toon.uniforms
    u.uTime.value = time
    this.flashT = Math.max(0, this.flashT - dt)
    const fl = this.flashT / this.flashDur
    const white = this.flashColor.r > 0.99 && this.flashColor.g > 0.99 && this.flashColor.b > 0.99
    u.aFx.value.x = white ? fl * 0.45 : 0
    const av = clamp01(this.size - 1)
    if (!white && fl > 0) u.uTint.value.set(this.flashColor.r, this.flashColor.g, this.flashColor.b, fl * 0.7)
    else u.uTint.value.set(1, 0.55, 0.12, av * (0.32 + 0.08 * Math.sin(time * 9)))
    u.uGlowMul.value = 1 + av * 0.5

    this.shadow.position.set(x, 0.025, z)
    this.shadow.scale.setScalar(size)

    // Schal
    this.root.updateMatrixWorld(true)
    this.neck.getWorldPosition(this.tmp)
    const bx = -Math.sin(this.root.rotation.y), bz = -Math.cos(this.root.rotation.y)
    for (let i = 0; i < this.scarves.length; i++) this.scarves[i].update(this.tmp, bx, bz, size, dt, time)
  }

  dispose(): void {
    this.scene.remove(this.root, this.shadow)
    const geos = new Set<THREE.BufferGeometry>()
    this.root.traverse(o => { if (o instanceof THREE.Mesh) geos.add(o.geometry) })
    for (const g of geos) g.dispose()
    for (const s of this.scarves) { this.scene.remove(s.mesh); s.dispose() }
    this.shadow.geometry.dispose(); (this.shadow.material as THREE.Material).dispose()
    this.toon.dispose()
    for (const k of this.konturShader) k.dispose()
    this.konturGeo.dispose()
    this.scene.remove(this.konturWurzel)
  }
}
