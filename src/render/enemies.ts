// Die Horde: je Art ein InstancedMesh plus Umriss, Körperteile per Knochen-Id im Vertexshader bewegt.
// Wesen des Turms aus dunklem Stein, Tusche und Laternenlicht. Modelle schauen nach +z, Füße auf y = 0.
import * as THREE from 'three'
import type { Enemy, EnemyKind, EliteAffix } from '../sim/types'
import { ENEMY_COLORS } from './palette'
import { ball, hoop, jitter, lathe, merge, part, setDetail, slab, spike, tube, type V3 } from './geo'
import { makeToon, type ToonSet } from './toon'

type Kind = Exclude<EnemyKind, 'waechter' | 'spiegel'>
const KINDS: Kind[] = ['huscher', 'schild', 'werfer', 'rammer', 'sprenger', 'rufer']
const MAX = 320
const STATE = { lauf: 0, ziel: 1, angriff: 2, pause: 3, fall: 4 }
/** Kronenhöhe und -versatz nach vorn, Kronengröße */
const HEAD: Record<Kind, [number, number, number]> = {
  huscher: [1.28, 0.1, 0.8], schild: [2.22, -0.12, 1], werfer: [2.34, 0, 0.8],
  rammer: [1.92, 0.78, 1.25], sprenger: [1.62, 0, 0.9], rufer: [2.66, 0, 0.9],
}
const AFFIX: Record<EliteAffix, number> = { riesig: 0xc9a23c, brennend: 0xd8612a, flink: 0x3cbfa0, spaltend: 0x9a68d8 }

const both = (f: (s: 1 | -1) => THREE.BufferGeometry[]) => [...f(1), ...f(-1)]

// ---------------------------------------------------------------- Huscher: Tusche-Kobold
function huscher(): THREE.BufferGeometry {
  const ink = ENEMY_COLORS.huscher, dark = 0x241a48, light = 0x8a6ad8, eye = 0xffb400
  return merge([
    // geduckter Rumpf
    part(lathe([[0, 0.2], [0.2, 0.24], [0.33, 0.4], [0.3, 0.6], [0.17, 0.76], [0, 0.8]], 12), { c: dark, c2: ink, p: [0, 0, -0.04], r: [0.25, 0, 0], s: [1, 1, 0.95] }),
    part(ball(0.2, 0.22, 0.14), { c: light, p: [0, 0.44, 0.17] }),
    // großer Kopf
    part(ball(0.37, 0.31, 0.32, 16, 12), { c: ink, c2: 0x55409a, p: [0, 0.84, 0.09], bone: 1 }),
    // Ohren: lang, spitz, nach außen
    ...both(s => [
      part(tube([[s * 0.24, 0.94, 0.02], [s * 0.5, 1.1, -0.05], [s * 0.68, 1.34, -0.14]], [0.12, 0.085, 0], 7, 0.45), { c: ink, c2: light, axis: 'v', bone: 1 }),
      // große Leuchtaugen, schräg gestellt
      part(ball(0.15, 0.115, 0.065, 12, 8), { c: eye, glow: 2.4, p: [s * 0.16, 0.89, 0.37], r: [-0.15, s * 0.35, s * 0.32], bone: 1 }),
      part(ball(0.033, 0.075, 0.025, 8, 6), { c: 0x2a0a20, p: [s * 0.15, 0.885, 0.437], r: [0, s * 0.35, s * 0.32], bone: 1 }),
      part(tube([[s * 0.03, 0.95, 0.41], [s * 0.18, 1.05, 0.4], [s * 0.33, 1.06, 0.29]], [0.02, 0.045, 0.01], 6), { c: dark, bone: 1 }),
      // Zahn
      part(spike(0.028, 0.09, 5), { c: 0xfff0d0, p: [s * 0.07, 0.75, 0.37], r: [Math.PI, 0, 0], bone: 1 }),
      // Arme mit Krallen
      part(tube([[s * 0.26, 0.62, 0.02], [s * 0.44, 0.45, 0.1], [s * 0.46, 0.26, 0.26]], [0.085, 0.06, 0.085], 7), { c: ink, c2: dark, bone: s > 0 ? 2 : 3 }),
      ...[-1, 0, 1].map(k => part(tube([[s * 0.46 + k * 0.05, 0.26, 0.3], [s * 0.47 + k * 0.08, 0.19, 0.4], [s * 0.46 + k * 0.09, 0.08, 0.43]], [0.032, 0.022, 0], 5), { c: 0xf2e6c8, bone: s > 0 ? 2 : 3 })),
      // Beine und Füße
      part(tube([[s * 0.15, 0.36, -0.04], [s * 0.21, 0.2, 0.03], [s * 0.18, 0.08, -0.02]], [0.11, 0.065, 0.06], 7), { c: dark, bone: s > 0 ? 4 : 5 }),
      part(ball(0.1, 0.065, 0.16, 10, 6), { c: ink, p: [s * 0.18, 0.065, 0.07], bone: s > 0 ? 4 : 5 }),
    ]),
    part(tube([[-0.16, 0.76, 0.375], [0, 0.745, 0.41], [0.16, 0.76, 0.375]], [0.008, 0.032, 0.008], 6), { c: 0x10061c, bone: 1 }),
    // Stirntuschfleck mit Siegel
    part(spike(0.05, 0.2, 4), { c: eye, glow: 1.4, p: [0, 0.99, 0.35], r: [0.55, 0, 0], s: [1, 1, 0.35], bone: 1 }),
    // Tuschesträhnen am Hinterkopf und Schwanz
    ...[-1, 0, 1].map(k => part(tube([[k * 0.14, 1.04, -0.08], [k * 0.19, 1.14, -0.28], [k * 0.21, 1.08, -0.5]], [0.09, 0.055, 0], 6), { c: ink, c2: light, axis: 'v', bone: 1 })),
    part(tube([[0, 0.34, -0.24], [0, 0.34, -0.52], [0, 0.56, -0.68], [0, 0.78, -0.6]], [0.09, 0.06, 0.035, 0], 7), { c: dark, c2: light, axis: 'v', bone: 6 }),
  ])
}
const A_HUSCHER = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float run = st < 0.5 ? 1.0 : 0.0, w = st == 1.0 ? smoothstep(0.0, 0.25, stT) : 0.0, a = st == 2.0 ? 1.0 : 0.0;
  float s = sin(ph), side = (b == 2 || b == 4) ? 1.0 : -1.0;
  if (b == 1) {
    tbRot(p, n, vec3(0.0, 0.66, 0.0), 0, -0.24);
    tbRot(p, n, vec3(0.0, 0.66, 0.0), 2, sin(t * 3.1) * 0.08 + s * 0.07 * run);
  }
  if (b == 2 || b == 3) {
    tbRot(p, n, vec3(side * 0.26, 0.62, 0.02), 0, side * s * 0.8 * run - w * 2.2 - a * 1.1);
    tbRot(p, n, vec3(side * 0.26, 0.62, 0.02), 2, side * (w * 0.7 + sin(t * 4.0) * 0.06));
  }
  if (b == 4 || b == 5) tbRot(p, n, vec3(side * 0.15, 0.36, -0.04), 0, side * s * 0.9 * run + a * 0.6);
  if (b == 6) tbRot(p, n, vec3(0.0, 0.34, -0.24), 1, sin(t * 6.0) * 0.4);
  if (b != 4 && b != 5) {
    float sq = abs(s) * run;
    p.y += sq * 0.15 + sin(t * 4.0) * 0.015;
    tbRot(p, n, vec3(0.0, 0.3, 0.0), 0, 0.14 * run - w * 0.45 + a * 0.55);
    p.y *= 1.0 - w * 0.12;
  }
  p.z += a * 0.25; p.y += a * 0.18;
}`

// ---------------------------------------------------------------- Schildträger: Torflügel
function schild(): THREE.BufferGeometry {
  const teal = ENEMY_COLORS.schild, stone = 0x4a5468, dstone = 0x2c3346, bronze = 0xc99a4a, eye = 0x6ff6ff
  const arch = (w: number, lo: number, mid: number, top: number): [number, number][] => [
    [-w, lo], [w, lo], [w, mid], [w * 0.82, mid + (top - mid) * 0.62], [w * 0.45, mid + (top - mid) * 0.9], [0, top],
    [-w * 0.45, mid + (top - mid) * 0.9], [-w * 0.82, mid + (top - mid) * 0.62], [-w, mid]]
  return merge([
    // Torflügel (Knochen 1)
    part(slab(arch(0.7, 0.14, 1.18, 1.62), 0.14, 0.04), { c: bronze, p: [0, 0, 0.56], bone: 1, flat: true }),
    part(slab(arch(0.6, 0.23, 1.15, 1.51), 0.1, 0.025), { c: 0x1d4256, c2: 0x418aa0, p: [0, 0, 0.62], bone: 1, flat: true }),
    ...[-0.36, -0.12, 0.12, 0.36].map(x => part(slab([[-0.015, 0.27], [0.015, 0.27], [0.015, 1.3], [-0.015, 1.3]], 0.03, 0.008), { c: 0x16303f, p: [x, 0, 0.685], bone: 1 })),
    ...[0.42, 1.12].flatMap(y => [
      part(slab([[-0.66, -0.07], [0.66, -0.07], [0.66, 0.07], [-0.66, 0.07]], 0.06, 0.02), { c: bronze, p: [0, y, 0.7], bone: 1 }),
      ...[-0.5, -0.3, 0.3, 0.5].map(x => part(ball(0.045, 0.045, 0.04, 8, 6), { c: 0xffe0a0, p: [x, y, 0.74], bone: 1 })),
    ]),
    // Laternenauge auf dem Tor
    part(hoop(0.21, 0.05, 20), { c: bronze, p: [0, 0.78, 0.71], r: [Math.PI / 2, 0, 0], bone: 1 }),
    part(slab([[0, 0.15], [0.085, 0], [0, -0.15], [-0.085, 0]], 0.04, 0.015), { c: eye, glow: 1.7, p: [0, 0.78, 0.715], bone: 1 }),
    ...[0, 1, 2, 3].map(i => part(spike(0.04, 0.13, 4), { c: bronze, p: [Math.cos(i * 1.57 + 0.785) * 0.25, 0.78 + Math.sin(i * 1.57 + 0.785) * 0.25, 0.71], r: [0, 0, i * 1.57 + 0.785 - Math.PI / 2], bone: 1 })),
    part(spike(0.09, 0.28, 5), { c: bronze, p: [0, 1.6, 0.56], bone: 1, flat: true }),
    ...both(s => [
      part(lathe([[0, 0], [0.09, 0.02], [0.09, 1.0], [0.12, 1.04], [0.07, 1.14], [0, 1.2]], 8), { c: stone, p: [s * 0.72, 0.1, 0.56], bone: 1, flat: true }),
      // Hände greifen um die Kante
      part(jitter(ball(0.13, 0.15, 0.13, 9, 7), 0.012), { c: stone, p: [s * 0.78, 0.86, 0.55], bone: 1, flat: true }),
      part(tube([[s * 0.55, 1.28, -0.04], [s * 0.8, 1.02, 0.14], [s * 0.78, 0.87, 0.52]], [0.17, 0.12, 0.13], 7), { c: dstone, bone: 1, flat: true }),
      // wuchtige Schulterplatten
      part(jitter(ball(0.34, 0.26, 0.32, 10, 7), 0.02), { c: stone, c2: 0x6a7890, p: [s * 0.6, 1.4, -0.08], r: [0, 0, -s * 0.35], flat: true }),
      part(spike(0.1, 0.36, 5), { c: bronze, p: [s * 0.72, 1.56, -0.1], r: [-0.2, 0, -s * 0.65], flat: true }),
      // Beine
      part(tube([[s * 0.3, 0.62, -0.14], [s * 0.36, 0.34, -0.1], [s * 0.36, 0.1, -0.14]], [0.19, 0.15, 0.18], 7), { c: dstone, bone: s > 0 ? 2 : 3, flat: true }),
      part(jitter(ball(0.2, 0.12, 0.27, 9, 6), 0.012), { c: stone, p: [s * 0.37, 0.11, -0.07], bone: s > 0 ? 2 : 3, flat: true }),
      // Kopf: Augen und Helmhörner
      part(ball(0.085, 0.048, 0.04, 10, 6), { c: eye, glow: 3, p: [s * 0.11, 1.79, 0.215], r: [0, s * 0.3, s * 0.25], bone: 4 }),
      part(tube([[s * 0.24, 1.9, -0.05], [s * 0.48, 2.0, -0.04], [s * 0.54, 2.26, 0.02]], [0.1, 0.07, 0], 7), { c: 0xe8dcc0, c2: bronze, axis: 'v', bone: 4 }),
    ]),
    // Rumpf hinter dem Tor
    part(jitter(lathe([[0, 0.45], [0.34, 0.5], [0.4, 0.8], [0.56, 1.25], [0.42, 1.55], [0, 1.66]], 11), 0.018), { c: dstone, c2: stone, p: [0, 0, -0.12], flat: true }),
    part(hoop(0.4, 0.07), { c: bronze, p: [0, 0.64, -0.12] }),
    part(slab([[-0.14, 0], [0.14, 0], [0.09, -0.34], [0, -0.42], [-0.09, -0.34]], 0.05), { c: teal, p: [0, 0.62, -0.52] }),
    part(lathe([[0, 0], [0.24, 0.02], [0.27, 0.2], [0.24, 0.36], [0.13, 0.46], [0, 0.49]], 10), { c: stone, c2: 0x7a89a0, p: [0, 1.56, -0.03], bone: 4, flat: true }),
    part(slab([[-0.2, -0.07], [0.2, -0.07], [0.22, 0.07], [-0.22, 0.07]], 0.05), { c: 0x10141f, p: [0, 1.79, 0.19], bone: 4 }),
    part(spike(0.06, 0.26, 4), { c: bronze, p: [0, 2.0, -0.03], s: [0.6, 1, 1.6], bone: 4 }),
  ])
}
const A_SCHILD = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float run = st < 0.5 ? 1.0 : 0.0, w = st == 1.0 ? smoothstep(0.0, 0.35, stT) : 0.0, a = st == 2.0 ? smoothstep(0.0, 0.09, stT) : 0.0;
  float s = sin(ph), side = b == 2 ? 1.0 : -1.0;
  if (b == 2 || b == 3) {
    tbRot(p, n, vec3(side * 0.32, 0.62, -0.13), 0, side * s * 0.55 * run);
    p.y += max(0.0, side * cos(ph)) * 0.08 * run;
    return;
  }
  if (b == 1) { p.z += -w * 0.22 + a * 0.55; tbRot(p, n, vec3(0.0, 0.2, 0.55), 0, -w * 0.28 + a * 0.42); }
  if (b == 4) tbRot(p, n, vec3(0.0, 1.56, 0.0), 1, sin(t * 1.3) * 0.18 * run);
  tbRot(p, n, vec3(0.0, 0.3, 0.0), 2, s * 0.06 * run);
  tbRot(p, n, vec3(0.0, 0.5, -0.1), 0, -w * 0.12 + a * 0.2);
  p.y += abs(cos(ph)) * 0.05 * run + sin(t * 2.0) * 0.012;
}`

// ---------------------------------------------------------------- Werfer: Laternenpriester
function werfer(): THREE.BufferGeometry {
  const robe = ENEMY_COLORS.werfer, dark = 0x3a1438, trim = 0xf0b45a, eye = 0xff9ad8, lamp = 0xffb060
  const hem: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a)
    hem.push(part(tube([[x * 0.3, 0.6, z * 0.3], [x * 0.4, 0.34, z * 0.4], [x * 0.42, i % 2 ? 0.06 : 0.16, z * 0.45 - 0.06]], [0.13, 0.08, 0], 6, 0.5), { c: dark, c2: robe, axis: 'v', flip: true, bone: 4 }))
  }
  return merge([
    ...hem,
    part(lathe([[0.3, 0.46], [0.36, 0.55], [0.27, 0.9], [0.19, 1.2], [0.27, 1.45], [0.22, 1.58], [0, 1.64]], 14), { c: dark, c2: robe }),
    part(hoop(0.245, 0.045), { c: trim, p: [0, 1.04, 0] }),
    part(slab([[-0.09, 0], [0.09, 0], [0.11, -0.62], [0, -0.72], [-0.11, -0.62]], 0.03, 0.01), { c: trim, c2: 0xfff0c8, p: [0, 1.32, 0.285], r: [-0.14, 0, 0] }),
    part(slab([[0, 0.1], [0.05, 0], [0, -0.1], [-0.05, 0]], 0.02, 0.008), { c: eye, glow: 1.6, p: [0, 1.1, 0.33], r: [-0.14, 0, 0] }),
    // breiter Kragen
    part(lathe([[0.42, 1.38], [0.4, 1.46], [0.16, 1.62], [0, 1.63]], 12), { c: trim, c2: robe, axis: 'y' }),
    // Kapuze mit dunklem Gesicht
    part(ball(0.27, 0.29, 0.27), { c: robe, p: [0, 1.83, -0.04], bone: 5 }),
    part(tube([[0, 1.98, -0.08], [0, 2.14, -0.24], [0, 2.1, -0.48]], [0.19, 0.1, 0], 8), { c: robe, c2: dark, axis: 'v', bone: 5 }),
    part(ball(0.19, 0.22, 0.14), { c: 0x0d0414, p: [0, 1.8, 0.16], bone: 5 }),
    part(hoop(0.23, 0.035, 18), { c: trim, p: [0, 1.83, 0.19], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.15], bone: 5 }),
    ...both(s => [
      part(ball(0.058, 0.04, 0.03, 9, 6), { c: eye, glow: 3, p: [s * 0.08, 1.83, 0.3], r: [0, 0, s * 0.35], bone: 5 }),
      // weite Ärmel
      part(tube([[s * 0.24, 1.46, 0], [s * 0.42, 1.24, 0.08], [s * 0.48, 1.1, 0.24]], [0.09, 0.11, 0.19], 9), { c: robe, c2: dark, axis: 'v', bone: s > 0 ? 3 : 1 }),
      part(hoop(0.18, 0.03, 14), { c: trim, p: [s * 0.48, 1.1, 0.24], r: [-0.7, 0, s * 0.5], bone: s > 0 ? 3 : 1 }),
      part(ball(0.075, 0.075, 0.075, 8, 6), { c: 0xd8c8e8, p: [s * 0.5, 1.07, 0.28], bone: s > 0 ? 3 : 1 }),
    ]),
    // langer Stab rechts (x < 0) mit Haken
    part(tube([[-0.52, 0.3, 0.26], [-0.5, 1.2, 0.3], [-0.54, 2.05, 0.26], [-0.48, 2.34, 0.36], [-0.44, 2.3, 0.58], [-0.44, 2.14, 0.62]], [0.035, 0.05, 0.045, 0.045, 0.035, 0.012], 7, 1, 24), { c: 0x6a4428, c2: trim, bone: 1 }),
    part(spike(0.06, 0.18, 4), { c: trim, p: [-0.54, 2.08, 0.25], r: [-0.5, 0, 0.4], bone: 1 }),
    // hängende Laterne
    part(tube([[-0.44, 2.15, 0.62], [-0.44, 1.98, 0.62]], [0.014, 0.014], 5), { c: 0x2a1a20, bone: 2 }),
    part(lathe([[0, 0], [0.09, 0.02], [0.175, 0.14], [0.19, 0.22], [0.155, 0.34], [0.08, 0.4], [0, 0.41]], 10), { c: lamp, c2: 0xffe6a8, glow: 2.1, p: [-0.44, 1.55, 0.62], bone: 2 }),
    ...[1.56, 1.95].map(y => part(lathe([[0, 0], [0.11, 0], [0.13, 0.035], [0.06, 0.08], [0, 0.09]], 10), { c: 0x3a1c14, p: [-0.44, y - (y < 1.7 ? 0.04 : 0.01), 0.62], bone: 2 })),
    ...[0, 1, 2, 3].map(i => part(tube([0, 1, 2].map(k => [-0.44 + Math.sin(i * 1.57 + 0.4) * [0.1, 0.197, 0.09][k], [1.57, 1.77, 1.95][k], 0.62 + Math.cos(i * 1.57 + 0.4) * [0.1, 0.197, 0.09][k]] as V3), [0.014, 0.014, 0.014], 4), { c: 0x5a2a18, bone: 2 })),
    part(tube([[-0.44, 1.52, 0.62], [-0.44, 1.34, 0.6]], [0.04, 0], 6), { c: eye, glow: 0.7, bone: 2 }),
  ])
}
const A_WERFER = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float w = st == 1.0 ? smoothstep(0.0, 0.4, stT) : 0.0, a = st == 2.0 ? smoothstep(0.0, 0.1, stT) : 0.0;
  if (b == 2) {
    tbRot(p, n, vec3(-0.44, 2.14, 0.62), 0, sin(t * 2.6) * 0.22);
    tbRot(p, n, vec3(-0.44, 2.14, 0.62), 2, sin(t * 1.9) * 0.14);
    glow *= 1.0 + w * 1.2 + sin(t * 9.0) * 0.08;
  }
  if (b == 1 || b == 2) tbRot(p, n, vec3(-0.3, 1.35, 0.05), 0, -w * 0.75 + a * 1.0);
  if (b == 3) tbRot(p, n, vec3(0.24, 1.46, 0.0), 0, -w * 1.4 - a * 0.5 + sin(t * 2.0) * 0.08);
  if (b == 4) { float k = clamp((0.6 - p.y) / 0.5, 0.0, 1.0); p.z -= k * (st < 0.5 ? 0.22 : 0.0); p.x += sin(t * 3.0 + p.z * 5.0) * 0.07 * k; }
  if (b == 5) tbRot(p, n, vec3(0.0, 1.62, 0.0), 2, sin(t * 1.4) * 0.09);
  tbRot(p, n, vec3(0.0, 1.0, 0.0), 0, (st < 0.5 ? 0.13 : 0.0) - w * 0.2 + a * 0.3);
  p.y += 0.16 + sin(t * 2.2) * 0.09;
}`

// ---------------------------------------------------------------- Rammer: steinerner Löwenhund
function rammer(): THREE.BufferGeometry {
  const hide = ENEMY_COLORS.rammer, dark = 0x45202e, plate = 0x57465a, horn = 0xf0dfb8, ember = 0xffa030
  const mane: THREE.BufferGeometry[] = []
  for (let i = 0; i < 13; i++) {
    const a = -2.3 + (i / 12) * 4.6, x = Math.sin(a), y = Math.cos(a)
    mane.push(part(tube([[x * 0.42, 1.08 + y * 0.36, 0.5], [x * 0.66, 1.08 + y * 0.58, 0.34], [x * 0.72, 1.12 + y * 0.66, 0.06]], [0.17, 0.11, 0], 5), { c: 0x6a2030, c2: 0xe06048, axis: 'v', bone: 1, flat: true }))
  }
  return merge([
    part(jitter(ball(0.6, 0.55, 0.78, 13, 10), 0.028, 7), { c: dark, c2: hide, p: [0, 0.96, -0.1], r: [-0.12, 0, 0], flat: true }),
    part(jitter(ball(0.68, 0.58, 0.46, 12, 9), 0.026, 8), { c: dark, c2: hide, p: [0, 1.08, 0.24], flat: true }),
    // Rückenplatten mit Glutfugen
    ...[0, 1, 2].map(i => part(jitter(ball(0.34 - i * 0.04, 0.13, 0.2, 9, 6), 0.014), { c: plate, c2: 0x8a768c, p: [0, 1.62 - i * 0.13, 0.04 - i * 0.34], r: [-0.3, 0, 0], flat: true })),
    ...[0, 1].map(i => part(hoop(0.23 - i * 0.03, 0.02, 14, Math.PI), { c: ember, glow: 2.2, p: [0, 1.52 - i * 0.13, -0.13 - i * 0.34], r: [-1.85, 0, 0] })),
    ...mane,
    // Kopf
    part(jitter(ball(0.42, 0.38, 0.38, 12, 9), 0.015), { c: hide, c2: 0xb04448, p: [0, 1.02, 0.74], bone: 1, flat: true }),
    part(jitter(ball(0.29, 0.21, 0.26, 10, 7), 0.01), { c: 0xb8584c, p: [0, 0.86, 1.04], bone: 1, flat: true }),
    part(ball(0.13, 0.08, 0.08, 8, 6), { c: 0x25101a, p: [0, 0.98, 1.27], bone: 1 }),
    part(jitter(ball(0.25, 0.11, 0.21, 9, 6), 0.008), { c: dark, p: [0, 0.65, 1.02], bone: 1, flat: true }),
    part(tube([[-0.22, 0.755, 1.14], [0, 0.73, 1.25], [0.22, 0.755, 1.14]], [0.02, 0.05, 0.02], 6), { c: ember, glow: 1.8, bone: 1 }),
    part(slab([[-0.4, 0.02], [-0.08, -0.07], [0, -0.03], [0.08, -0.07], [0.4, 0.02], [0.34, 0.14], [-0.34, 0.14]], 0.18, 0.04), { c: plate, p: [0, 1.2, 1.02], r: [-0.25, 0, 0], bone: 1, flat: true }),
    ...both(s => [
      part(ball(0.11, 0.065, 0.05, 10, 7), { c: 0xffe060, glow: 3, p: [s * 0.18, 1.11, 1.1], r: [-0.1, s * 0.3, s * 0.3], bone: 1 }),
      // Hauer
      part(tube([[s * 0.19, 0.68, 1.17], [s * 0.28, 0.74, 1.3], [s * 0.3, 0.92, 1.33]], [0.065, 0.045, 0], 6), { c: horn, bone: 1 }),
      // große gebogene Hörner
      part(tube([[s * 0.26, 1.32, 0.76], [s * 0.64, 1.5, 0.66], [s * 0.86, 1.36, 0.9], [s * 0.74, 1.32, 1.26], [s * 0.62, 1.52, 1.42]], [0.17, 0.14, 0.11, 0.07, 0], 8), { c: 0x8a6a50, c2: horn, axis: 'v', bone: 1 }),
      part(hoop(0.15, 0.025, 12), { c: 0xc99a4a, p: [s * 0.44, 1.42, 0.71], r: [0, 0, Math.PI / 2 + s * 0.45], bone: 1 }),
      part(jitter(ball(0.26, 0.25, 0.3, 9, 7), 0.012), { c: plate, p: [s * 0.52, 1.2, 0.2], r: [0, 0, -s * 0.3], flat: true }),
      part(hoop(0.13, 0.022, 14), { c: ember, glow: 1.8, p: [s * 0.76, 1.19, 0.2], r: [0, 0, Math.PI / 2] }),
      // Beine: vorn Knochen 2/3, hinten 4/5
      ...[1, 0].flatMap(front => {
        const z = front ? 0.34 : -0.58, x = s * (front ? 0.46 : 0.39), bone = front ? (s > 0 ? 2 : 3) : (s > 0 ? 4 : 5)
        return [
          part(tube([[x * 0.85, 0.92, z], [x * 1.08, 0.52, z + (front ? 0.04 : -0.1)], [x * 1.08, 0.14, z + 0.04]], front ? [0.26, 0.17, 0.19] : [0.24, 0.14, 0.16], 7), { c: hide, c2: dark, axis: 'v', bone, flat: true }),
          part(jitter(ball(0.2, 0.13, 0.25, 9, 6), 0.012), { c: plate, p: [x * 1.08, 0.12, z + 0.1], bone, flat: true }),
          ...[-1, 0, 1].map(k => part(spike(0.04, 0.14, 4), { c: horn, p: [x * 1.08 + k * 0.1, 0.07, z + 0.3], r: [1.75, 0, 0], bone })),
        ]
      }),
    ]),
    part(tube([[0, 1.0, -0.84], [0, 1.22, -1.08], [0, 1.54, -1.02]], [0.11, 0.07, 0.06], 7), { c: hide, bone: 6 }),
    part(spike(0.17, 0.4, 6), { c: 0xffb040, c2: 0xff4018, glow: 1.2, p: [0, 1.46, -1.03], r: [0.3, 0, 0], bone: 6 }),
  ])
}
const A_RAMMER = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float run = st < 0.5 ? 1.0 : 0.0, w = st == 1.0 ? smoothstep(0.0, 0.3, stT) : 0.0, a = st == 2.0 ? 1.0 : 0.0;
  float ph2 = a > 0.5 ? t * 22.0 : ph, amp = run * 0.55 + a * 0.85;
  if (b >= 2 && b <= 5) {
    float off = (b == 2 || b == 5) ? 0.0 : 3.14159;
    if (a > 0.5) off = b <= 3 ? 0.0 : 2.4;
    float z = b <= 3 ? 0.34 : -0.58;
    float x = (b == 2 || b == 4) ? 0.45 : -0.45;
    tbRot(p, n, vec3(x, 0.92, z), 0, sin(ph2 + off) * amp);
    p.y += max(0.0, cos(ph2 + off)) * 0.1 * amp;
    if (b == 2) tbRot(p, n, vec3(x, 0.92, z), 0, w * (-0.4 + sin(stT * 16.0) * 0.45));
    return;
  }
  if (b == 1) tbRot(p, n, vec3(0.0, 1.05, 0.45), 0, w * 0.4 + a * 0.3 + sin(t * 1.7) * 0.05);
  if (b == 6) tbRot(p, n, vec3(0.0, 1.0, -0.84), 2, sin(t * (3.0 + w * 14.0)) * 0.3);
  tbRot(p, n, vec3(0.0, 0.9, -0.2), 0, w * 0.17 + sin(ph2) * 0.04 * (run + a * 2.0));
  p.y += abs(sin(ph2)) * 0.07 * (run + a) - w * 0.1 + sin(t * 2.4) * 0.012;
  p.z += -w * 0.2 + a * 0.15;
  if (w > 0.0) glow *= 1.0 + w * 0.8;
}`

// ---------------------------------------------------------------- Sprenger: Glutkessel
function sprenger(): THREE.BufferGeometry {
  const iron = 0x4a2c2c, hot = ENEMY_COLORS.sprenger, brass = 0xc8913c, ember = 0xff7a18
  const cracks: THREE.BufferGeometry[] = []
  const surf = (a: number, y: number): V3 => {
    const d = (y - 0.64) / 0.42, r = 0.48 * Math.sqrt(Math.max(0.15, 1 - d * d * 0.9)) + 0.012
    return [Math.sin(a) * r, y, Math.cos(a) * r]
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.52
    cracks.push(part(tube([surf(a - 0.04, 0.3), surf(a + 0.14, 0.46), surf(a - 0.1, 0.58), surf(a + 0.04, 0.74)], [0.006, 0.032, 0.03, 0.006], 5), { c: ember, c2: 0xffd050, glow: 2.2, bone: 4 }))
  }
  return merge([
    part(lathe([[0, 0.24], [0.26, 0.28], [0.44, 0.45], [0.485, 0.66], [0.4, 0.9], [0.27, 0.99], [0.31, 1.04], [0.3, 1.1], [0.22, 1.1]], 16), { c: iron, c2: hot, bone: 4 }),
    ...cracks,
    part(hoop(0.45, 0.04, 22), { c: brass, p: [0, 0.47, 0], bone: 4 }),
    part(hoop(0.3, 0.05, 20), { c: brass, p: [0, 1.06, 0], bone: 4 }),
    // Glut oben, Deckel schief
    part(ball(0.25, 0.1, 0.25, 12, 8), { c: ember, c2: 0xffe070, glow: 2.4, p: [0, 1.05, 0], bone: 4 }),
    part(lathe([[0.27, 0], [0.24, 0.06], [0.1, 0.12], [0.05, 0.13], [0.08, 0.19], [0, 0.2]], 12), { c: iron, p: [-0.06, 1.14, -0.03], r: [-0.18, 0, 0.22], bone: 4 }),
    // Lunte mit Funke
    part(tube([[0.1, 1.1, 0.02], [0.2, 1.28, 0.05], [0.08, 1.38, 0.0], [0.16, 1.5, -0.04]], [0.035, 0.03, 0.028, 0.026], 6), { c: 0xd8c8a0, c2: 0x40201a, axis: 'v', bone: 3 }),
    part(ball(0.075, 0.075, 0.075, 8, 6), { c: 0xfff2a0, glow: 3.2, p: [0.16, 1.52, -0.04], bone: 3 }),
    ...[0, 1, 2, 3, 4].map(i => part(spike(0.035, 0.17, 4), { c: 0xffb030, glow: 2.6, p: [0.16, 1.52, -0.04], r: [Math.sin(i * 2.5) * 1.3, 0, i * 1.26 - 2.4], bone: 3 })),
    // Gesicht
    part(ball(0.3, 0.2, 0.08, 12, 8), { c: 0x1c0a0c, p: [0, 0.71, 0.43], r: [-0.08, 0, 0], bone: 4 }),
    part(slab([[-0.17, 0.03], [-0.1, -0.035], [-0.04, 0.02], [0.03, -0.04], [0.1, 0.02], [0.17, -0.02], [0.12, -0.08], [-0.12, -0.08]], 0.02, 0.006), { c: 0xffc040, glow: 2.2, p: [0, 0.66, 0.515], bone: 4 }),
    ...both(s => [
      part(slab([[-0.085, 0.015], [0.07, 0.06], [0.055, -0.045], [-0.05, -0.05]], 0.02, 0.008), { c: 0xffee70, glow: 3, p: [s * 0.12, 0.76, 0.515], s: [-s, 1, 1], bone: 4 }),
      part(spike(0.09, 0.28, 5), { c: brass, p: [s * 0.42, 0.82, 0], r: [0, 0, -s * 1.15], bone: 4, flat: true }),
      // dünne Beine, große Füße
      part(tube([[s * 0.2, 0.36, 0], [s * 0.34, 0.24, -0.05], [s * 0.28, 0.07, 0.02]], [0.055, 0.045, 0.045], 6), { c: 0x2a1820, bone: s > 0 ? 1 : 2 }),
      part(ball(0.065, 0.065, 0.065, 8, 6), { c: brass, p: [s * 0.34, 0.24, -0.05], bone: s > 0 ? 1 : 2 }),
      part(ball(0.12, 0.07, 0.17, 10, 6), { c: iron, p: [s * 0.28, 0.065, 0.07], bone: s > 0 ? 1 : 2 }),
    ]),
  ])
}
const A_SPRENGER = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float run = st < 0.5 ? 1.0 : 0.0, z = st == 1.0 ? 1.0 : 0.0;
  float beat = z > 0.5 ? step(0.0, sin(stT * 10.0 + stT * stT * 22.0)) : 0.5 + 0.5 * sin(t * 3.0);
  if (z > 0.5) glow = glow > 0.05 ? glow * (0.6 + beat * 1.3) : beat * 0.55;
  else glow *= 0.75 + beat * 0.45;
  if (b == 1 || b == 2) {
    float side = b == 1 ? 1.0 : -1.0;
    tbRot(p, n, vec3(side * 0.2, 0.36, 0.0), 0, side * sin(ph) * 0.9 * run);
    p.y += max(0.0, side * cos(ph)) * 0.1 * run;
    return;
  }
  if (b == 3) tbRot(p, n, vec3(0.1, 1.1, 0.0), 2, sin(t * 8.0) * 0.12);
  float swell = z * (smoothstep(0.0, 0.7, stT) * 0.18 + beat * 0.08);
  p = (p - vec3(0.0, 0.66, 0.0)) * (1.0 + swell) + vec3(0.0, 0.66, 0.0);
  tbRot(p, n, vec3(0.0, 0.36, 0.0), 2, sin(ph) * 0.17 * run + z * sin(stT * 45.0) * 0.06);
  p.y += abs(cos(ph)) * 0.06 * run;
}`

// ---------------------------------------------------------------- Rufer: Glockenträger
function rufer(): THREE.BufferGeometry {
  const robe = ENEMY_COLORS.rufer, dark = 0x123c34, bronze = 0xb8823a, shine = 0xf0c060, paper = 0xf4ead0, green = 0x60ffa0
  const strips: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35, len = 0.42 + (i % 3) * 0.14
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.55) continue
    const x = Math.sin(a) * 0.46, z = Math.cos(a) * 0.46
    strips.push(part(slab([[-0.055, 0], [0.055, 0], [0.055, -len], [0, -len + 0.08], [-0.055, -len]], 0.012, 0), { c: paper, p: [x, 1.8, z], r: [0, a, 0], bone: 2 }))
    strips.push(part(slab([[-0.018, -0.1], [0.018, -0.14], [0.018, -len + 0.14], [-0.018, -len + 0.18]], 0.02, 0), { c: 0x1c8a58, glow: 0.8, p: [x, 1.8, z], r: [0, a, 0], bone: 2 }))
  }
  return merge([
    part(lathe([[0.46, 0.04], [0.42, 0.14], [0.28, 0.6], [0.2, 1.1], [0.34, 1.45], [0.3, 1.6], [0, 1.68]], 12), { c: dark, c2: robe }),
    part(hoop(0.44, 0.04, 20), { c: shine, p: [0, 0.12, 0] }),
    part(hoop(0.235, 0.05), { c: bronze, p: [0, 0.98, 0] }),
    part(slab([[-0.12, 0], [0.12, 0], [0.15, -0.72], [-0.15, -0.72]], 0.03, 0.01), { c: paper, p: [0, 1.0, 0.27], r: [-0.19, 0, 0] }),
    ...[0.72, 0.56, 0.4].map(y => part(slab([[-0.07, 0.02], [0.07, 0.035], [0.05, -0.03], [-0.06, -0.02]], 0.02, 0), { c: 0x145c3c, p: [0, y, 0.3 + (1.0 - y) * 0.19], r: [-0.19, 0, 0] })),
    part(lathe([[0.45, 1.4], [0.43, 1.5], [0.18, 1.66], [0, 1.68]], 12), { c: bronze }),
    // Glocke als Kopf
    part(lathe([[0.5, 1.76], [0.52, 1.83], [0.43, 1.9], [0.36, 2.1], [0.32, 2.3], [0.23, 2.42], [0.1, 2.47], [0, 2.48]], 18), { c: bronze, c2: shine, bone: 1 }),
    part(lathe([[0, 1.95], [0.3, 1.9], [0.48, 1.77]], 18), { c: green, glow: 2.2, bone: 1 }),
    part(hoop(0.51, 0.045, 26), { c: shine, p: [0, 1.8, 0], bone: 1 }),
    part(hoop(0.355, 0.03, 22), { c: 0x70481c, p: [0, 2.13, 0], bone: 1 }),
    part(hoop(0.11, 0.04, 14), { c: shine, p: [0, 2.53, 0], r: [Math.PI / 2, 0, 0], bone: 1 }),
    // Leuchtendes Zeichen auf der Glocke
    part(slab([[-0.19, 0.02], [-0.04, 0.05], [-0.07, -0.02]], 0.04, 0.008), { c: green, glow: 3, p: [0, 2.04, 0.385], r: [-0.22, 0, 0], bone: 1 }),
    part(slab([[0.19, 0.02], [0.04, 0.05], [0.07, -0.02]], 0.04, 0.008), { c: green, glow: 3, p: [0, 2.04, 0.385], r: [-0.22, 0, 0], bone: 1 }),
    part(ball(0.035, 0.085, 0.03, 8, 6), { c: green, glow: 2.4, p: [0, 2.2, 0.345], bone: 1 }),
    ...strips,
    ...both(s => [
      part(tube([[s * 0.3, 1.46, 0], [s * 0.56, 1.22, 0.04], [s * 0.6, 1.0, 0.28]], [0.09, 0.09, 0.17], 8), { c: robe, c2: dark, axis: 'v', bone: s > 0 ? 3 : 4 }),
      part(ball(0.08, 0.08, 0.08, 8, 6), { c: 0xa8d8c0, p: [s * 0.62, 0.95, 0.33], bone: s > 0 ? 3 : 4 }),
      part(ball(0.17, 0.13, 0.2, 9, 6), { c: bronze, p: [s * 0.34, 1.54, 0], flat: true }),
    ]),
    // Schlegel rechts, Handglocke links
    part(tube([[-0.62, 0.55, 0.3], [-0.62, 1.5, 0.38]], [0.03, 0.03], 6), { c: 0x6a4428, bone: 4 }),
    part(ball(0.11, 0.13, 0.11, 10, 8), { c: green, glow: 1.8, p: [-0.62, 1.58, 0.39], bone: 4 }),
    part(hoop(0.11, 0.025, 12), { c: shine, p: [-0.62, 1.56, 0.385], bone: 4 }),
    part(lathe([[0.14, 0], [0.11, 0.06], [0.08, 0.17], [0, 0.2]], 10), { c: shine, p: [0.62, 0.68, 0.34], bone: 3 }),
    part(tube([[0.62, 0.9, 0.34], [0.62, 0.98, 0.33]], [0.025, 0.025], 5), { c: 0x3a2418, bone: 3 }),
  ])
}
const A_RUFER = /* glsl */`
void tbAnim(inout vec3 p, inout vec3 n, int b, float ph, float st, float stT, float t, inout float glow) {
  float run = st < 0.5 ? 1.0 : 0.0, w = st == 1.0 ? smoothstep(0.0, 0.35, stT) : 0.0, a = st == 2.0 ? 1.0 : 0.0;
  float ring = a * sin(stT * 24.0) * exp(-stT * 2.5) + w * sin(stT * 14.0) * 0.5;
  if (b == 1 || b == 2) {
    tbRot(p, n, vec3(0.0, 2.3, 0.0), 2, ring * 0.32 + sin(t * 1.6) * 0.05 + sin(ph) * 0.06 * run);
    if (b == 2) { float k = clamp((1.8 - p.y) * 1.6, 0.0, 1.0); p.z += sin(t * 3.3 + p.x * 7.0) * 0.07 * k - run * k * 0.14; p.x += sin(t * 2.7 + p.z * 6.0) * 0.05 * k; }
  }
  if (b == 3) tbRot(p, n, vec3(0.3, 1.46, 0.0), 0, -w * 1.3 - a * 1.1 + sin(ph) * 0.25 * run);
  if (b == 4) tbRot(p, n, vec3(-0.3, 1.46, 0.0), 0, -w * 1.6 + a * 0.3 - sin(ph) * 0.25 * run);
  glow *= 1.0 + w * 0.9 + a * 0.6 + sin(t * 3.0) * 0.12;
  tbRot(p, n, vec3(0.0, 0.1, 0.0), 2, sin(ph) * 0.07 * run);
  p.y += abs(cos(ph)) * 0.06 * run + sin(t * 1.8) * 0.012;
}`

const BUILD: Record<Kind, [() => THREE.BufferGeometry, string]> = {
  huscher: [huscher, A_HUSCHER], schild: [schild, A_SCHILD], werfer: [werfer, A_WERFER],
  rammer: [rammer, A_RAMMER], sprenger: [sprenger, A_SPRENGER], rufer: [rufer, A_RUFER],
}

// ---------------------------------------------------------------- Ansicht
interface Batch {
  mesh: THREE.InstancedMesh
  outline: THREE.InstancedMesh
  toon: ToonSet
  anim: THREE.InstancedBufferAttribute
  fx: THREE.InstancedBufferAttribute
  seed: THREE.InstancedBufferAttribute
  n: number
  /** volle und vereinfachte Geometrie */
  fein: THREE.BufferGeometry
  grob: THREE.BufferGeometry
}

/** Ab so vielen Gegnern keine echten Schatten mehr bzw. grobe Modelle (zurück erst darunter: kein Flackern) */
const SCHATTEN_AUS = 120, SCHATTEN_AN = 100, GROB_AN = 150, GROB_AUS = 130

function dynAttr(items: number, max: number): THREE.InstancedBufferAttribute {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(items * max), items)
  a.setUsage(THREE.DynamicDrawUsage)
  return a
}
function upload(a: THREE.BufferAttribute, n: number) {
  a.clearUpdateRanges()
  if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
}
function inst(g: THREE.BufferGeometry, m: THREE.Material, max: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(g, m, max)
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return mesh
}
/** Schreibt Drehung um y, Größe und Position ohne Zwischenobjekte. */
function place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rot: number, sx: number, sy = sx) {
  const a = mesh.instanceMatrix.array as Float32Array, o = i * 16, c = Math.cos(rot) * sx, s = Math.sin(rot) * sx
  a[o] = c; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0
  a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0
  a[o + 8] = s; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1
}

const HASH_N = 4096

export class EnemyViews {
  private scene: THREE.Scene
  private batches = {} as Record<Kind, Batch>
  private shadows: THREE.InstancedMesh
  private crowns: THREE.InstancedMesh
  private crownOut: THREE.InstancedMesh
  private crownToon: ToonSet
  private auras: THREE.InstancedMesh
  private bubbles: THREE.InstancedMesh
  private fxTime = { value: 0 }
  private schatten = true
  private grob = false
  private nShadow = 0; private nElite = 0; private nBubble = 0
  // Zustandswechsel merken, damit Ausholen bei 0 beginnt
  private sId = new Int32Array(HASH_N).fill(-1)
  private sState = new Uint8Array(HASH_N)
  private sStart = new Float64Array(HASH_N)
  private tmpColor = new THREE.Color()

  constructor(scene: THREE.Scene) {
    this.scene = scene
    for (const k of KINDS) {
      const [build, anim] = BUILD[k]
      setDetail(k === 'huscher' ? 0.62 : 0.7)
      const g = build()
      setDetail(k === 'huscher' ? 0.3 : 0.4)
      const grob = build()
      setDetail(1)
      const toon = makeToon({ instanced: true, key: k, anim })
      const a = dynAttr(4, MAX), fx = dynAttr(4, MAX), seed = dynAttr(1, MAX)
      for (const q of [g, grob]) { q.setAttribute('aAnim', a); q.setAttribute('aFx', fx); q.setAttribute('aSeed', seed) }
      const mesh = inst(g, toon.mat, MAX)
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.customDepthMaterial = toon.depth
      const outline = inst(g, toon.outline, MAX)
      outline.instanceMatrix = mesh.instanceMatrix
      scene.add(mesh, outline)
      this.batches[k] = { mesh, outline, toon, anim: a, fx, seed, n: 0, fein: g, grob }
    }

    // weiche Kontaktschatten
    const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.shadows = inst(disc, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float a = smoothstep(1.0, 0.25, length(vUv)); gl_FragColor = vec4(0.04, 0.015, 0.09, a * 0.55); }',
    }), MAX)
    this.shadows.renderOrder = 1

    // goldene Hörnerkrone
    const gold = 0xffc53d
    const crown = merge([
      part(hoop(0.27, 0.05, 18), { c: gold, glow: 0.35 }),
      ...both(s => [part(tube([[s * 0.24, 0, 0], [s * 0.5, 0.08, 0], [s * 0.55, 0.38, 0.06]], [0.09, 0.06, 0], 6), { c: gold, c2: 0xfff0b0, axis: 'v', glow: 0.45 })]),
      ...[-1, 0, 1].map(k => part(spike(0.07, k ? 0.2 : 0.32, 4), { c: gold, c2: 0xfff0b0, glow: 0.45, p: [k * 0.16, 0.02, 0.23] })),
      part(ball(0.06, 0.07, 0.04, 8, 6), { c: 0xffffff, glow: 2.5, p: [0, 0.03, 0.31] }),
    ])
    this.crownToon = makeToon({ instanced: true, key: 'krone' })
    const fill = (n: number, v: number[]) => new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, () => v).flat()), v.length)
    crown.setAttribute('aAnim', fill(MAX, [0, 0, 0, 1])); crown.setAttribute('aFx', fill(MAX, [0, 0, 0, 0])); crown.setAttribute('aSeed', fill(MAX, [0]))
    this.crowns = inst(crown, this.crownToon.mat, MAX)
    this.crownOut = inst(crown, this.crownToon.outline, MAX)
    this.crownOut.instanceMatrix = this.crowns.instanceMatrix

    // Aura: dünner, geschlossener Bodenring in Affix-Farbe mit ein paar aufsteigenden Funken
    const pos: number[] = [], art: number[] = []
    const dazu = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number]) => {
      const q = (g.index ? g.toNonIndexed() : g), p = q.attributes.position
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); art.push(...f(p.getX(i), p.getY(i), p.getZ(i))) }
      q.dispose(); g.dispose()
    }
    dazu(new THREE.RingGeometry(1.06, 1.3, 48).rotateX(-Math.PI / 2).translate(0, 0.05, 0), (x, _y, z) => [(Math.hypot(x, z) - 1.06) / 0.24, 0])
    for (let i = 0; i < 5; i++) dazu(new THREE.OctahedronGeometry(0.07).scale(1, 2, 1), () => [i / 5, 1])
    const auraG = new THREE.BufferGeometry()
    auraG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    auraG.setAttribute('aUv', new THREE.Float32BufferAttribute(art, 2))
    const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }
    this.auras = inst(auraG, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uTime: this.fxTime },
      vertexShader: `uniform float uTime; attribute vec2 aUv; varying vec2 vU; varying vec3 vC;
        void main() {
          vU = aUv; vC = instanceColor;
          vec3 p = position;
          if (aUv.y > 0.5) {
            float u = fract(uTime * 0.6 + aUv.x * 3.0), w = aUv.x * 6.2832 + uTime * 1.3;
            p = p * (1.0 - u) + vec3(cos(w) * 1.18, 0.1 + u * 1.1, sin(w) * 1.18);
          }
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float uTime; varying vec2 vU; varying vec3 vC;
        void main() {
          vec3 c = vC; float a = 0.9;
          if (vU.y < 0.5) {
            float kante = step(0.28, vU.x) * step(vU.x, 0.72);     // dunkler Saum außen und innen
            c = mix(vC * 0.12, vC, kante); a = mix(0.5, 0.7 + 0.15 * sin(uTime * 4.0), kante);
          } else c = vC * 1.6;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }), MAX)
    this.auras.setColorAt(0, this.tmpColor.setHex(0xffffff))
    this.auras.instanceColor!.setUsage(THREE.DynamicDrawUsage)

    // Schutzblase
    this.bubbles = inst(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
      ...additive, side: THREE.FrontSide, uniforms: { uTime: this.fxTime },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float band = smoothstep(0.9, 1.0, sin(vP.y * 9.0 - uTime * 3.0));
          float a = pow(f, 2.5) * 1.3 + band * 0.12 * (0.3 + f) + 0.03;
          gl_FragColor = vec4(vec3(0.35, 1.0, 0.75) * a, 1.0);
        }`,
    }), MAX)
    this.bubbles.renderOrder = 3; this.auras.renderOrder = 2
    scene.add(this.shadows, this.crowns, this.crownOut, this.auras, this.bubbles)
  }

  sync(enemies: Enemy[], alpha: number, time: number, _dt: number): void {
    this.fxTime.value = time
    for (const k of KINDS) { const b = this.batches[k]; b.n = 0; b.toon.uniforms.uTime.value = time }
    this.crownToon.uniforms.uTime.value = time
    this.nShadow = this.nElite = this.nBubble = 0
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j]
      if (e.dead || e.kind === 'waechter' || e.kind === 'spiegel') continue
      const b = this.batches[e.kind]
      if (b.n >= MAX) continue
      const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha
      const rot = Math.PI / 2 - e.dir, sc = e.scale, i = b.n++
      place(b.mesh, i, x, e.y, z, rot, sc)

      const h = e.id & (HASH_N - 1), st = STATE[e.state]
      if (this.sId[h] !== e.id || this.sState[h] !== st || this.sStart[h] > time) { this.sId[h] = e.id; this.sState[h] = st; this.sStart[h] = time }
      const a = b.anim.array as Float32Array, f = b.fx.array as Float32Array, o = i * 4
      a[o] = e.phase; a[o + 1] = st; a[o + 2] = time - this.sStart[h]; a[o + 3] = Math.min(1, Math.max(0, e.spawn))
      f[o] = Math.min(e.elite ? 0.25 : 0.45, Math.max(0, (e.flash - 0.05) * 7)); // nur ~70 ms f[o + 1] = e.frozen; f[o + 2] = e.burn; f[o + 3] = e.stun
      ;(b.seed.array as Float32Array)[i] = (e.id * 2.39996) % 6.2832

      // Kontaktschatten schrumpft mit der Höhe, verschwindet über dem Abgrund
      if (e.y > -0.2 && this.nShadow < MAX) {
        const r = e.r * 1.45 * (sc / (1 + Math.max(0, e.y) * 0.3)) * Math.max(0.2, e.spawn)
        place(this.shadows, this.nShadow++, x, 0.02, z, 0, r, 1)
      }
      if (e.elite && this.nElite < MAX) {
        const [hy, hz, hs] = HEAD[e.kind], n = this.nElite++
        const grow = Math.min(1, e.spawn)
        place(this.crowns, n, x + Math.cos(e.dir) * hz * sc, e.y + (hy + Math.sin(time * 3 + e.id) * 0.05) * sc * grow, z + Math.sin(e.dir) * hz * sc, rot, hs * sc * grow * 0.8)
        place(this.auras, n, x, Math.max(0, e.y), z, 0, e.r * sc * 1.15 * grow, sc * grow)
        this.auras.setColorAt(n, this.tmpColor.setHex(AFFIX[e.elite]))
      }
      if (e.shielded > 0 && this.nBubble < MAX) {
        const hh = HEAD[e.kind][0] * sc * 0.5, r = Math.max(e.r * sc * 1.4, hh * 1.05)
        const pop = 1 + Math.sin(time * 4 + e.id) * 0.03
        place(this.bubbles, this.nBubble++, x, e.y + hh, z, 0, r * pop, Math.max(r, hh * 1.2) * pop)
      }
    }
    let gesamt = 0
    for (const k of KINDS) gesamt += this.batches[k].n
    this.schatten = gesamt < (this.schatten ? SCHATTEN_AUS : SCHATTEN_AN)
    this.grob = gesamt > (this.grob ? GROB_AUS : GROB_AN)
    for (const k of KINDS) {
      const b = this.batches[k]
      b.mesh.castShadow = this.schatten
      b.mesh.geometry = b.outline.geometry = this.grob ? b.grob : b.fein
      b.mesh.count = b.outline.count = b.n
      upload(b.mesh.instanceMatrix, b.n); upload(b.anim, b.n); upload(b.fx, b.n); upload(b.seed, b.n)
    }
    this.shadows.count = this.nShadow; upload(this.shadows.instanceMatrix, this.nShadow)
    this.crowns.count = this.crownOut.count = this.auras.count = this.nElite
    upload(this.crowns.instanceMatrix, this.nElite); upload(this.auras.instanceMatrix, this.nElite); upload(this.auras.instanceColor!, this.nElite)
    this.bubbles.count = this.nBubble; upload(this.bubbles.instanceMatrix, this.nBubble)
  }

  dispose(): void {
    const all = [...KINDS.map(k => this.batches[k].mesh), ...KINDS.map(k => this.batches[k].outline), this.shadows, this.crowns, this.crownOut, this.auras, this.bubbles]
    for (const m of all) { this.scene.remove(m); m.geometry.dispose(); m.dispose() }
    for (const k of KINDS) { const b = this.batches[k]; b.toon.dispose(); b.fein.dispose(); b.grob.dispose() }
    this.crownToon.dispose()
    for (const m of [this.shadows, this.auras, this.bubbles]) (m.material as THREE.Material).dispose()
  }
}
