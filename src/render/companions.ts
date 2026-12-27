// Die Gefährten: Runa (Laternenträgerin) und Brumm (Steinwächter), gebaut mit dem Gelenk-Bausatz aus bosses.ts.
// Modelle schauen nach +z, rechte Hand bei -x. pose === 'sitzt' (am Feuer) setzt sie hin.
import * as THREE from 'three'
import type { Companion, CompanionId } from '../sim/types'
import { ball, hoop, jitter, lathe, part, slab, spike, tube, type V3 } from './geo'
import { Rig, Spring, Motes, bakeSkin, blob, both, clamp01, ease, type Parts } from './bosses'

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

// ================================================================ Runa
const SKIN = 0xffd2ac, HAIR = 0xe09422, HAIR2 = 0xffdc7a, CAPE = 0xee9a10, CAPE2 = 0xffcc28, TUNIC = 0xf6ecd8
const TRIM = 0xc8502c, BOOT = 0x6a3a26, WOOD = 0x8a5a34, EYE = 0x2a9a58, PAPER = 0xffb050
const R = {
  root: 0, hips: 1, torso: 2, head: 3, hair: 4, armR: 5, foreR: 6, staff: 7, lamp: 8, armL: 9, foreL: 10,
  legR: 11, kneeR: 12, legL: 13, kneeL: 14, cape: 15, cape2: 16,
} as const

function runaGeo(): THREE.BufferGeometry {
  const P: Parts = Array.from({ length: 17 }, () => [])
  // ---- Kopf: groß, honigblonder Bob, große Augen
  const lock = (pts: V3[], r: number[], flat = 0.55) => part(tube(pts, r, 7, flat), { c: HAIR, c2: HAIR2, axis: 'v', pow: 1.6 })
  P[R.head].push(
    part(lathe([[0, 0], [0.11, 0.02], [0.24, 0.11], [0.29, 0.24], [0.29, 0.37], [0.23, 0.49], [0.11, 0.55], [0, 0.57]], 18), { c: SKIN }),
    part(new THREE.SphereGeometry(0.325, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), { c: HAIR, c2: HAIR2, p: [0, 0.31, -0.03], r: [-0.5, 0, 0], s: [1.04, 0.98, 1.02] }),
    // Pony schräg
    lock([[0.05, 0.57, 0.14], [-0.03, 0.52, 0.31], [-0.17, 0.4, 0.33]], [0.12, 0.09, 0]),
    lock([[0.1, 0.57, 0.12], [0.14, 0.5, 0.31], [0.04, 0.41, 0.36]], [0.1, 0.075, 0]),
    lock([[0.14, 0.56, 0.1], [0.27, 0.47, 0.25], [0.24, 0.36, 0.3]], [0.11, 0.08, 0]),
    lock([[-0.1, 0.55, 0.11], [-0.27, 0.46, 0.22], [-0.31, 0.3, 0.24]], [0.11, 0.08, 0]),
    // Strähnen am Hinterkopf
    ...[-2, -1, 0, 1, 2].map(k => lock([[k * 0.04, 0.6, -0.1], [k * 0.15, 0.44, -0.33 + Math.abs(k) * 0.02], [k * 0.19, 0.18 + Math.abs(k) * 0.02, -0.31 + Math.abs(k) * 0.03]], [0.08, 0.1, 0], 0.4)),
    // abstehende Strähne
    lock([[0.02, 0.62, -0.02], [0.08, 0.76, 0.02], [0.21, 0.74, 0.1]], [0.045, 0.035, 0], 1),
    ...both(s => [
      lock([[s * 0.24, 0.48, 0.08], [s * 0.34, 0.27, 0.1], [s * 0.31, 0.06, 0.15], [s * 0.21, -0.02, 0.2]], [0.11, 0.11, 0.07, 0]),
      // Augen
      part(ball(0.078, 0.09, 0.03, 12, 8), { line: false, c: 0xffffff, p: [s * 0.12, 0.235, 0.26], r: [0, s * 0.42, 0] }),
      part(ball(0.053, 0.074, 0.022, 10, 8), { line: false, c: EYE, c2: 0x10502c, glow: 0.35, p: [s * 0.118, 0.228, 0.286], r: [0, s * 0.42, 0] }),
      part(ball(0.024, 0.036, 0.01, 8, 6), { line: false, c: 0x0c2414, p: [s * 0.12, 0.226, 0.308], r: [0, s * 0.42, 0] }),
      part(ball(0.019, 0.019, 0.008, 6, 4), { line: false, c: 0xffffff, glow: 1, p: [s * 0.1, 0.262, 0.31] }),
      part(tube([[s * 0.042, 0.315, 0.285], [s * 0.125, 0.342, 0.29], [s * 0.215, 0.305, 0.232]], [0.008, 0.019, 0.01], 5), { line: false, c: 0x3a1c10 }),
      part(ball(0.042, 0.022, 0.01, 8, 6), { line: false, c: 0xff9a86, p: [s * 0.19, 0.135, 0.245], r: [0, s * 0.65, 0] }),
    ]),
    part(ball(0.018, 0.02, 0.018, 6, 5), { line: false, c: 0xf6b894, p: [0, 0.15, 0.292] }),
    // offenes Lachen
    part(slab([[-0.05, 0.012], [0.05, 0.012], [0.028, -0.026], [-0.028, -0.026]], 0.012, 0.004), { line: false, c: 0x8a2430, p: [0, 0.082, 0.268], r: [0.25, 0, 0] }),
    // Haarspange
    part(slab([[0, 0.05], [0.015, 0.015], [0.05, 0], [0.015, -0.015], [0, -0.05], [-0.015, -0.015], [-0.05, 0], [-0.015, 0.015]], 0.02, 0.004), { c: 0xfff0a0, glow: 1.4, p: [0.26, 0.42, 0.21], r: [-0.3, 0.8, 0] }),
  )
  P[R.hair].push(
    ...[-2, -1, 0, 1, 2].map(k => lock([[k * 0.1, 0.12, 0.04 - Math.abs(k) * -0.02], [k * 0.16, -0.08, -0.08], [k * 0.17, -0.22, -0.03 + Math.abs(k) * 0.02]], [0.13, 0.1, 0])),
  )
  // ---- Rumpf: Tunika, Kapuze im Nacken, Kragen
  P[R.torso].push(
    part(lathe([[0, -0.02], [0.14, 0], [0.135, 0.11], [0.17, 0.25], [0.165, 0.34], [0.1, 0.42], [0, 0.44]], 14), { c: TUNIC, s: [1.05, 1, 0.82] }),
    part(hoop(0.14, 0.03), { c: BOOT, p: [0, 0.07, 0], s: [1.04, 1, 0.84] }),
    part(slab([[-0.05, -0.04], [0.05, -0.04], [0.05, 0.04], [-0.05, 0.04]], 0.03, 0.012), { c: 0xffc850, glow: 0.3, p: [0, 0.07, 0.125] }),
    part(slab([[-0.06, -0.08], [0.06, -0.08], [0.065, 0.05], [-0.065, 0.05]], 0.06, 0.022), { c: TRIM, p: [0.16, 0.0, 0.07], r: [0, 0.8, 0] }),
    // Schulterkragen des Umhangs
    part(lathe([[0.225, 0.22], [0.19, 0.3], [0.12, 0.36], [0.085, 0.38]], 16), { c: CAPE, c2: CAPE2, s: [1.08, 1, 0.9] }),
    part(hoop(0.225, 0.016, 24), { c: TRIM, p: [0, 0.22, 0], s: [1.08, 1, 0.9] }),
    part(ball(0.035, 0.04, 0.025, 8, 6), { c: 0x60ffc0, glow: 1.8, p: [0, 0.27, 0.19] }),
    // Kapuze hängt hinten
    part(ball(0.2, 0.14, 0.13, 12, 8), { c: CAPE, c2: CAPE2, p: [0, 0.37, -0.17], r: [0.5, 0, 0] }),
    part(spike(0.09, 0.22, 7), { c: CAPE, p: [0, 0.34, -0.24], r: [-2.5, 0, 0] }),
  )
  // Rock der Tunika
  P[R.hips].push(
    part(lathe([[0.25, -0.2], [0.19, -0.06], [0.13, 0.07], [0, 0.09]], 16), { c: TUNIC, s: [1, 1, 0.88] }),
    part(hoop(0.245, 0.018, 24), { c: TRIM, p: [0, -0.19, 0], s: [1, 1, 0.88] }),
  )
  // ---- Umhang in zwei Stücken
  P[R.cape].push(part(slab([[-0.2, 0.02], [0.2, 0.02], [0.33, -0.34], [-0.33, -0.34]], 0.035, 0.012), { c: CAPE, c2: CAPE2 }))
  P[R.cape2].push(
    part(slab([[-0.33, 0.02], [0.33, 0.02], [0.42, -0.3], [0.21, -0.25], [0.0, -0.33], [-0.21, -0.25], [-0.42, -0.3]], 0.032, 0.012), { c: CAPE, c2: CAPE2 }),
    part(tube([[-0.42, -0.28, -0.02], [-0.21, -0.23, -0.02], [0, -0.31, -0.02], [0.21, -0.23, -0.02], [0.42, -0.28, -0.02]], [0.018, 0.018, 0.018, 0.018, 0.018], 5), { c: TRIM }),
    // Laternenzeichen auf dem Rücken
    part(slab([[0, 0.09], [0.07, 0.02], [0.045, -0.08], [-0.045, -0.08], [-0.07, 0.02]], 0.015, 0.004), { c: 0xfff0b0, glow: 1, p: [0, -0.1, -0.035] }),
  )
  // ---- Arme und Beine
  for (const [s, up, fore] of [[-1, R.armR, R.foreR], [1, R.armL, R.foreL]] as const) {
    P[up].push(
      part(ball(0.085, 0.08, 0.085, 10, 7), { c: TUNIC, p: [0, -0.01, 0] }),
      part(tube([[0, 0.01, 0], [s * 0.01, -0.1, 0], [0, -0.2, 0]], [0.07, 0.062, 0.052], 8), { c: TUNIC }),
    )
    P[fore].push(
      part(tube([[0, 0.01, 0], [0, -0.18, 0]], [0.046, 0.042], 8), { c: SKIN }),
      part(lathe([[0.052, -0.18], [0.064, -0.15], [0.058, -0.05], [0.05, -0.04]], 10), { c: BOOT }),
      part(ball(0.058, 0.064, 0.062, 10, 8), { c: SKIN, p: [0, -0.23, 0] }),
    )
  }
  for (const [s, leg, knee] of [[-1, R.legR, R.kneeR], [1, R.legL, R.kneeL]] as const) {
    P[leg].push(part(tube([[0, 0.03, 0], [0, -0.12, 0.005], [0, -0.26, 0]], [0.082, 0.07, 0.056], 8), { c: 0x7a3c34 }))
    P[knee].push(
      part(tube([[0, 0.01, 0], [0, -0.1, 0]], [0.056, 0.05], 8), { c: 0x7a3c34 }),
      part(lathe([[0.072, -0.29], [0.075, -0.17], [0.096, -0.07], [0.07, -0.065]], 10), { c: BOOT }),
      part(hoop(0.088, 0.018, 12), { c: 0xffc850, p: [0, -0.085, 0] }),
      part(ball(0.082, 0.062, 0.13, 10, 7), { c: BOOT, p: [s * 0.005, -0.29, 0.045] }),
    )
  }
  // ---- Stab mit Haken (Griff im Ursprung, nach +y)
  P[R.staff].push(
    part(tube([[0, -0.62, 0], [0.012, 0.1, 0], [0, 0.72, 0], [0, 0.95, 0.03], [0, 1.02, 0.17], [0, 0.93, 0.26]], [0.028, 0.032, 0.032, 0.034, 0.03, 0.018], 7), { c: WOOD, c2: 0xb8824c, axis: 'v' }),
    ...[-0.1, 0.12, 0.7].map(y => part(hoop(0.04, 0.014, 10), { c: 0xffc850, p: [0, y, 0] })),
  )
  // ---- Papierlaterne (hängt unter dem Ursprung)
  P[R.lamp].push(
    part(tube([[0, 0.02, 0], [0, -0.1, 0]], [0.008, 0.008], 4), { c: 0x3a2010 }),
    part(lathe([[0.07, -0.44], [0.15, -0.38], [0.18, -0.28], [0.15, -0.18], [0.07, -0.12]], 14), { c: 0xff9030, c2: 0xffb860, glow: 1.15, line: false }),
    ...[[-0.37, 0.158], [-0.28, 0.184], [-0.19, 0.158]].map(([y, r]) => part(hoop(r, 0.007, 20), { c: 0xc83c18, glow: 0.7, p: [0, y, 0], line: false })),
    part(lathe([[0, -0.1], [0.09, -0.12], [0.075, -0.09], [0, -0.06]], 10), { c: 0x8a2a20 }),
    part(lathe([[0, -0.48], [0.07, -0.45], [0.085, -0.43], [0, -0.43]], 10), { c: 0x8a2a20 }),
    part(tube([[0, -0.46, 0], [0, -0.58, 0]], [0.028, 0.004], 5), { c: 0xff5030, glow: 0.5 }),
  )
  return bakeSkin(P)
}

// ================================================================ Brumm
const ST = 0x767c8c, ST2 = 0xb4bac2, STD = 0x4c5266, MOSS = 0x447030, MOSS2 = 0x94c04c, TIL = 0xa04a34, TIL2 = 0xd87850, TEAL = 0x18e0c8
const G = {
  root: 0, hips: 1, torso: 2, head: 3, armR: 4, foreR: 5, armL: 6, foreL: 7, legR: 8, legL: 9, flower: 10, collar: 11,
} as const

/** kantiger Steinblock: abgeschrägter Quader, leicht verbeult */
function block(w: number, h: number, d: number, p: V3, r: V3 = [0, 0, 0], c = ST, c2 = ST2): THREE.BufferGeometry {
  const x = w / 2, y = h / 2, k = Math.min(w, h) * 0.22
  return part(jitter(slab([[-x + k, -y], [x - k * 0.6, -y], [x, -y + k], [x, y - k], [x - k, y], [-x + k * 0.6, y], [-x, y - k * 0.7], [-x, -y + k]], d, Math.min(w, h, d) * 0.14), Math.min(w, h) * 0.025, 6), { c, c2, p, r, flat: true })
}
const moss = (rx: number, ry: number, rz: number, p: V3) => part(jitter(ball(rx, ry, rz, 11, 7), ry * 0.25, 13), { c: MOSS, c2: MOSS2, p })
const seam = (pts: V3[], r = 0.022) => part(tube(pts, pts.map(() => r), 5), { c: TEAL, glow: 1.6, line: false })

function brummGeo(): THREE.BufferGeometry {
  const P: Parts = Array.from({ length: 12 }, () => [])
  P[G.hips].push(
    block(0.95, 0.4, 0.66, [0, 0, 0], [0, 0, 0], STD, ST),
    block(0.34, 0.36, 0.2, [0, -0.14, 0.34], [-0.15, 0, 0]),
    seam([[-0.42, 0.19, 0.3], [0, 0.17, 0.37], [0.42, 0.19, 0.3]]),
  )
  P[G.torso].push(
    // Kern leuchtet in den Fugen
    part(ball(0.5, 0.5, 0.34, 10, 8), { c: TEAL, glow: 1.2, p: [0, 0.55, 0], line: false }),
    block(0.74, 0.34, 0.74, [0, 0.14, 0.02]),
    block(0.72, 0.62, 0.34, [-0.37, 0.66, 0.29], [-0.06, -0.14, 0.05]),
    block(0.66, 0.54, 0.34, [0.39, 0.7, 0.28], [-0.05, 0.16, -0.07]),
    block(0.5, 0.26, 0.28, [0.28, 0.31, 0.34], [0, 0.1, 0.1], STD, ST2),
    block(1.54, 0.72, 0.4, [0, 0.75, -0.3], [0.1, 0, 0]),
    block(1.0, 0.42, 0.34, [0, 0.27, -0.32], [-0.1, 0, 0], STD, ST),
    block(0.56, 0.3, 0.62, [-0.6, 1.1, -0.04], [0, 0.2, 0.16]),
    block(0.62, 0.34, 0.66, [0.58, 1.12, -0.06], [0, -0.15, -0.14]),
    moss(0.4, 0.13, 0.4, [-0.66, 1.29, -0.1]), moss(0.3, 0.1, 0.34, [0.68, 1.31, -0.16]), moss(0.5, 0.2, 0.22, [0.2, 1.02, -0.48]), moss(0.18, 0.09, 0.1, [-0.42, 0.98, 0.45]),
    // Rune auf der Brust
    part(hoop(0.11, 0.022, 16), { c: TEAL, glow: 2, p: [-0.36, 0.67, 0.49], r: [Math.PI / 2, 0, 0], line: false }),
    part(slab([[0, 0.07], [0.045, 0], [0, -0.07], [-0.045, 0]], 0.02, 0.006), { c: 0xc0fff4, glow: 2.4, p: [-0.36, 0.67, 0.49] }),
  )
  // Kragen aus Dachziegeln
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.24
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45) continue
    const s = Math.sin(a), c = Math.cos(a)
    P[G.collar].push(part(tube([[s * 0.66, -0.06, c * 0.56], [s * 0.46, 0.09, c * 0.4], [s * 0.3, 0.17, c * 0.27]], [0.13, 0.11, 0.09], 7, 0.45), { c: TIL2, c2: TIL, axis: 'v' }))
  }
  P[G.collar].push(part(hoop(0.3, 0.06, 20), { c: 0x6a2c20, p: [0, 0.16, 0], s: [1, 1, 0.9] }))
  // Kopf: kleiner Block mit großen sanften Augen
  P[G.head].push(
    block(0.66, 0.5, 0.56, [0, 0.27, 0]),
    block(0.74, 0.14, 0.2, [0, 0.45, 0.24], [0.12, 0, 0]),
    block(0.5, 0.15, 0.18, [0, 0.08, 0.25], [0, 0, 0], STD, ST),
    part(ball(0.27, 0.12, 0.05, 12, 8), { c: 0x1c2030, p: [0, 0.27, 0.275], line: false }),
    ...both(s => [
      part(ball(0.08, 0.095, 0.045, 12, 9), { c: TEAL, c2: 0x80ffe8, glow: 1.25, p: [s * 0.14, 0.27, 0.32], line: false }),
      part(ball(0.024, 0.024, 0.012, 6, 5), { c: 0xffffff, glow: 2.4, p: [s * 0.115, 0.305, 0.365], line: false }),
      block(0.14, 0.2, 0.22, [s * 0.38, 0.22, 0], [0, 0, s * 0.12], STD, ST),
    ]),
    moss(0.3, 0.11, 0.27, [0.08, 0.55, -0.05]),
    part(tube([[0.12, 0.6, -0.05], [0.17, 0.76, -0.03], [0.26, 0.8, 0]], [0.018, 0.013, 0], 5), { c: MOSS2 }),
    part(ball(0.07, 0.02, 0.045, 7, 5), { c: MOSS2, p: [0.11, 0.73, -0.03], r: [0, 0, 0.6] }),
  )
  // Blume auf der linken Schulter
  const fl: THREE.BufferGeometry[] = [
    part(tube([[0, 0, 0], [0.03, 0.14, 0], [0, 0.27, 0.03]], [0.022, 0.018, 0.016], 5), { c: MOSS2 }),
    ...both(s => [part(ball(0.09, 0.015, 0.045, 8, 5), { c: MOSS2, p: [s * 0.08, 0.09, 0], r: [0, 0, s * 0.5] })]),
    part(ball(0.06, 0.04, 0.06, 8, 6), { c: 0xffc830, glow: 0.8, p: [0, 0.3, 0.05] }),
  ]
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047
    fl.push(part(ball(0.085, 0.022, 0.055, 8, 5), { c: 0xff8ab0, c2: 0xfff0f4, axis: 'x', flip: i > 1 && i < 5, p: [Math.cos(a) * 0.1, 0.285, 0.05 + Math.sin(a) * 0.1], r: [0.15, -a, 0.2], glow: 0.15 }))
  }
  P[G.flower] = fl
  // Arme: oben klein, Fäuste riesig
  for (const [s, up, fore] of [[-1, G.armR, G.foreR], [1, G.armL, G.foreL]] as const) {
    P[up].push(
      block(0.46, 0.4, 0.48, [s * 0.08, -0.02, 0], [0, 0, -s * 0.2]),
      moss(0.2, 0.08, 0.22, [s * 0.13, 0.19, 0]),
      part(ball(0.13, 0.13, 0.13, 8, 6), { c: TEAL, glow: 1.3, p: [s * 0.08, -0.32, 0], line: false }),
      block(0.3, 0.34, 0.32, [s * 0.09, -0.46, 0], [0, 0, 0], STD, ST),
    )
    P[fore].push(
      part(ball(0.1, 0.1, 0.1, 8, 6), { c: TEAL, glow: 1.3, line: false }),
      block(0.48, 0.5, 0.5, [0, -0.3, 0], [0, 0.1, 0]),
      block(0.56, 0.18, 0.58, [0, -0.53, 0], [0, -0.08, 0], STD, ST),
      block(0.44, 0.3, 0.46, [0, -0.73, 0.03]),
      ...[-1, 0, 1].map(k => block(0.13, 0.17, 0.2, [k * 0.145, -0.85, 0.17], [0.25, 0, 0], STD, ST2)),
      seam([[-0.2, -0.43, 0.27], [0, -0.43, 0.29], [0.2, -0.43, 0.27]]),
      moss(0.14, 0.07, 0.18, [s * 0.2, -0.11, 0]),
    )
  }
  for (const [s, leg] of [[-1, G.legR], [1, G.legL]] as const) {
    P[leg].push(
      block(0.38, 0.4, 0.42, [0, -0.2, 0], [0, 0, 0], STD, ST),
      part(ball(0.11, 0.11, 0.11, 8, 6), { c: TEAL, glow: 1.3, p: [0, -0.43, 0], line: false }),
      block(0.52, 0.38, 0.58, [s * 0.04, -0.66, 0.05]),
      block(0.56, 0.16, 0.24, [s * 0.04, -0.78, 0.36], [0.12, 0, 0], STD, ST2),
      moss(0.2, 0.06, 0.2, [s * 0.1, -0.46, 0.16]),
    )
  }
  return bakeSkin(P)
}

/** Steinhaufen nach K.o.: je Knochen Ort und Drehung in Figurkoordinaten; der Kopf liegt obenauf */
const PILE: [number, number, number, number, number, number][] = [
  [0, 0, 0, 0, 0, 0],
  [0.05, 0.18, -0.15, 0.1, 0.4, 0.15], // Hüfte
  [-0.1, -0.25, -0.2, -0.45, 0.3, 0.12], // Rumpf
  [0.05, 0.5, 0.42, -0.3, 0.15, 0.1], // Kopf
  [-0.85, 0.22, 0.0, 0.2, 0.5, 1.35], // Oberarm R
  [-0.75, 0.62, 0.62, -0.5, 0.6, 0.35], // Faust R
  [0.85, 0.22, -0.15, -0.2, -0.4, -1.4],
  [0.82, 0.68, 0.45, -0.3, -0.7, -0.45],
  [-0.45, 0.5, -0.6, 1.3, 0.3, 0.2],
  [0.55, 0.5, -0.55, 1.4, -0.5, -0.2],
  [0.42, 0.66, -0.2, 0.2, 0, -0.5], // Blume
  [-0.55, 0.14, 0.5, 0.35, 0.8, 0.2], // Kragen
]

// ================================================================ Posen
const KEYS = ['y', 'pitch', 'roll', 'tx', 'ty', 'tz', 'hx', 'hy', 'hz', 'arx', 'arz', 'er', 'alx', 'alz', 'el', 'lrx', 'lrz', 'kr', 'llx', 'llz', 'kl', 'sw', 'swz', 'cape'] as const
type Key = typeof KEYS[number]
type Goal = Record<Key, number>

interface View {
  id: CompanionId
  rig: Rig
  pose: Spring<Key>
  shadow: THREE.Mesh
  facing: number
  first: boolean
  seen: boolean
  /** 0 = steht, 1 = liegt */
  ko: number
  lastSkill: number
  lastStep: number
  emit: number
}

const v1 = new THREE.Vector3()
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()

export class CompanionViews {
  private views: View[] = []
  private motes: Motes
  private halo: THREE.Sprite
  private pool: THREE.Mesh

  constructor(scene: THREE.Scene) {
    const runa = new Rig(scene, runaGeo())
    {
      const b = (i: number, p: number, x = 0, y = 0, z = 0) => runa.bone(i, p, x, y, z)
      b(R.root, -1); b(R.hips, R.root, 0, 0.6, 0); b(R.torso, R.hips, 0, 0.03, 0); b(R.head, R.torso, 0, 0.47, 0); b(R.hair, R.head, 0, 0.14, -0.2)
      for (const [s, up, fore] of [[-1, R.armR, R.foreR], [1, R.armL, R.foreL]] as const) { b(up, R.torso, s * 0.21, 0.33, 0); b(fore, up, 0, -0.2, 0) }
      b(R.staff, R.foreR, 0, -0.23, 0); b(R.lamp, R.root)
      for (const [s, leg, knee] of [[-1, R.legR, R.kneeR], [1, R.legL, R.kneeL]] as const) { b(leg, R.hips, s * 0.095, -0.02, 0); b(knee, leg, 0, -0.26, 0) }
      b(R.cape, R.torso, 0, 0.34, -0.19); b(R.cape2, R.cape, 0, -0.33, 0)
    }
    const brumm = new Rig(scene, brummGeo())
    {
      const b = (i: number, p: number, x = 0, y = 0, z = 0) => brumm.bone(i, p, x, y, z)
      b(G.root, -1); b(G.hips, G.root, 0, 1.05, 0); b(G.torso, G.hips, 0, 0.14, 0); b(G.head, G.torso, 0, 1.2, 0.22)
      for (const [s, up, fore] of [[-1, G.armR, G.foreR], [1, G.armL, G.foreL]] as const) { b(up, G.torso, s * 0.94, 0.92, 0); b(fore, up, s * 0.1, -0.64, 0) }
      b(G.legR, G.hips, -0.34, -0.17, 0); b(G.legL, G.hips, 0.34, -0.17, 0)
      b(G.flower, G.torso, 0.72, 1.3, 0.08); b(G.collar, G.torso, 0, 1.16, 0.02)
    }
    const view = (id: CompanionId, rig: Rig, r: number): View => ({ id, rig, pose: new Spring(KEYS), shadow: blob(scene, r), facing: 0, first: true, seen: false, ko: 0, lastSkill: 0, lastStep: 0, emit: 0 })
    this.views.push(view('runa', runa, 0.6), view('brumm', brumm, 1.25))
    const petal = new THREE.OctahedronGeometry(0.5).scale(1, 1.4, 0.4)
    this.motes = new Motes(scene, petal, 140)

    // weicher Laternenschein (Lichthof und Bodenfleck)
    const glowMat = (strength: number) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: strength } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uA; varying vec2 vUv; void main() { float a = max(0.0, 1.0 - length(vUv)); gl_FragColor = vec4(vec3(1.0, 0.55, 0.16) * a * a * uA, 1.0); }',
    })
    this.halo = new THREE.Sprite()
    const hm = glowMat(0.55)
    hm.vertexShader = 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * 1.5; c.z += 0.3; gl_Position = projectionMatrix * c; }'
    this.halo.material = hm as unknown as THREE.SpriteMaterial
    this.halo.frustumCulled = false
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), glowMat(0.2))
    this.pool.renderOrder = 1
    this.halo.visible = this.pool.visible = false
    scene.add(this.halo, this.pool)
  }

  sync(list: Companion[], alpha: number, time: number, dt: number): void {
    for (let i = 0; i < this.views.length; i++) this.views[i].seen = false
    for (let j = 0; j < list.length; j++) {
      const c = list[j]
      for (let i = 0; i < this.views.length; i++) if (this.views[i].id === c.id) this.one(this.views[i], c, alpha, time, dt)
    }
    for (let i = 0; i < this.views.length; i++) {
      const v = this.views[i]
      if (v.seen) continue
      v.rig.mesh.visible = v.shadow.visible = false
      v.first = true
      if (v.id === 'runa') this.halo.visible = this.pool.visible = false
    }
    this.motes.update(dt)
  }

  private one(v: View, c: Companion, alpha: number, time: number, dt: number): void {
    const x = c.px + (c.x - c.px) * alpha, z = c.pz + (c.z - c.pz) * alpha
    const goal = Math.PI / 2 - c.dir, down = c.down > 0
    if (v.first) { v.facing = goal; v.ko = down ? 1 : 0; v.pose.reset(); v.first = false }
    v.seen = true
    const diff = Math.atan2(Math.sin(goal - v.facing), Math.cos(goal - v.facing))
    v.facing += diff * Math.min(1, dt * 14)
    const before = v.ko
    v.ko = clamp01(v.ko + (down ? dt / 0.6 : -dt / 0.7))
    const rig = v.rig, m = rig.mesh
    m.visible = v.shadow.visible = true
    m.position.set(x, 0, z)
    if (v.id === 'runa') m.scale.setScalar(1.1)
    // Riesengestalt wächst und schrumpft weich
    else m.scale.setScalar(m.scale.x + ((c.giant ? 1.8 : 1) - m.scale.x) * Math.min(1, dt * 6))
    m.rotation.y = v.facing
    rig.toon.uniforms.uTime.value = time
    v.shadow.position.set(x, 0.028, z)

    v.pose.clear()
    const P = v.pose.goal as Goal
    const sit = (c as Companion & { pose?: string }).pose === 'sitzt' && !down
    if (v.id === 'runa') this.runa(v, c, P, sit, time, dt, before)
    else this.brumm(v, c, P, sit, time, dt, before)
  }

  // -------------------------------------------------------------- Runa
  private runa(v: View, c: Companion, P: Goal, sit: boolean, time: number, dt: number, before: number): void {
    const br = Math.sin(time * 2.8)
    const attack = c.attackT > 0 ? clamp01(1 - c.attackT / 0.35) : -1
    const skill = c.skillT > 0 ? clamp01(1 - c.skillT / 0.8) : -1
    let stiff = 260, damp = 20
    // Stand: fröhlich, Stab seitlich
    P.y = br * 0.012; P.arz = -0.62; P.arx = -0.25; P.er = -0.75; P.alz = 0.3 + br * 0.05; P.el = -0.35; P.hz = 0.07 + Math.sin(time * 1.3) * 0.05
    P.lrz = -0.05; P.llz = 0.05; P.sw = 0.08; P.swz = -0.26; P.cape = 0.12 + br * 0.03
    if (sit) {
      stiff = 90; damp = 13
      // Erzählt lebhaft: freie Hand in der Luft, Kopf wippt, Füße strampeln
      const a = Math.sin(time * 3.1), b = Math.sin(time * 5.3), tell = 0.5 + 0.5 * Math.sin(time * 0.9)
      P.y = -0.4 + Math.abs(a) * 0.025
      P.lrx = -1.55 + Math.max(0, b) * 0.12 * tell; P.llx = -1.5 + Math.max(0, -b) * 0.12 * tell; P.kr = 0.35 + Math.max(0, b) * 0.5; P.kl = 0.4 + Math.max(0, -b) * 0.5
      P.lrz = -0.2; P.llz = 0.2; P.tx = 0.08 + a * 0.08; P.ty = Math.sin(time * 1.4) * 0.3
      P.hy = Math.sin(time * 1.4) * 0.35; P.hz = a * 0.14; P.hx = -0.12 + b * 0.05
      P.alx = -1.3 - a * 0.6 * tell - 0.3; P.alz = 0.65 + b * 0.35; P.el = -0.9 + b * 0.6
      P.arx = -0.35; P.arz = -0.95; P.er = -0.5; P.sw = -0.1; P.swz = -0.45; P.cape = 0.75
    } else if (c.moving) {
      // hüpfender Gang
      const s = Math.sin(c.phase), cs = Math.cos(c.phase)
      P.y += Math.abs(cs) * 0.17 - 0.05
      P.tx = 0.2; P.ty = s * 0.22; P.hz = s * 0.1; P.hx = -0.12; P.roll = s * 0.05
      P.lrx = s * 0.95; P.llx = -s * 0.95; P.kr = 0.25 + Math.max(0, -cs) * 1.4; P.kl = 0.25 + Math.max(0, cs) * 1.4
      P.alx = s * 1.0; P.alz = 0.45; P.el = -0.8; P.arx = -0.45 - s * 0.25; P.er = -0.7
      P.sw = 0.3; P.cape = 0.85 + Math.abs(s) * 0.25
    }
    if (skill >= 0 && !sit) {
      // Laterne hoch über den Kopf, Licht bricht aus
      stiff = 340; damp = 22
      const up = ease(skill / 0.25) * (1 - ease((skill - 0.82) / 0.18))
      P.arx += (-2.7 - P.arx) * up; P.arz += (-0.35 - P.arz) * up; P.er += (-0.15 - P.er) * up
      P.alx += (-2.4 - P.alx) * up; P.alz += (0.6 - P.alz) * up; P.el += (-0.2 - P.el) * up
      P.sw += (0 - P.sw) * up; P.tx -= 0.28 * up; P.hx -= 0.3 * up; P.y += 0.2 * Math.sin(Math.PI * clamp01(skill / 0.7)); P.cape += 0.7 * up
      P.kr += 0.7 * up; P.llx -= 0.4 * up
    } else if (attack >= 0 && !sit) {
      // Schwung mit dem Stab von hinten nach vorn
      stiff = 800; damp = 44
      if (attack < 0.3) { P.arx = -2.4; P.er = -0.7; P.sw = -0.8; P.ty = -0.7; P.tx = -0.15; P.alx = -0.9; P.arz = -0.5 }
      else { P.arx = -1.2; P.er = -0.1; P.sw = 1.7; P.ty = 0.55; P.tx = 0.38; P.alx = 0.7; P.alz = 0.7; P.hx = -0.15; P.llx = -0.5; P.kl = 0.5; P.lrx = 0.45; P.arz = -0.1 }
    }
    v.pose.step(dt, stiff, damp)
    const C = v.pose.cur as Goal, rig = v.rig, b = rig.bones
    rig.rest()
    b[R.hips].position.y += C.y
    b[R.hips].rotation.set(C.pitch, 0, C.roll)
    b[R.torso].rotation.set(C.tx, C.ty, C.tz)
    b[R.head].rotation.set(C.hx, C.hy, C.hz)
    b[R.hair].rotation.set(-C.cape * 0.3 - C.y * 1.2, 0, Math.sin(time * 6) * 0.04 - C.hz * 0.5)
    b[R.armR].rotation.set(C.arx, 0, C.arz); b[R.armL].rotation.set(C.alx, 0, C.alz)
    b[R.foreR].rotation.x = C.er; b[R.foreL].rotation.x = C.el
    b[R.staff].rotation.set(C.sw - C.arx - C.er - C.tx, attack >= 0.3 ? 0 : -1.35, C.swz - C.arz, 'XZY')
    b[R.legR].rotation.set(C.lrx, 0, C.lrz); b[R.legL].rotation.set(C.llx, 0, C.llz)
    b[R.kneeR].rotation.x = C.kr; b[R.kneeL].rotation.x = C.kl
    const flut = Math.sin(time * 9) * 0.09 * (c.moving ? 1 : 0.25)
    b[R.cape].rotation.set(Math.max(0.06, C.cape * 0.75 - C.tx * 0.3 + flut), -C.ty * 0.2, 0)
    b[R.cape2].rotation.x = C.cape * 0.45 + Math.sin(time * 9 - 1.4) * 0.14 * (c.moving ? 1 : 0.25)

    // K.o.: kippt nach hinten um und bleibt liegen, Laterne neben ihr
    const k = ease(v.ko)
    if (k > 0) {
      const root = b[R.root]
      root.rotation.set(-1.5 * k * k, 0, 0.12 * k)
      root.position.y = 0.2 * k
      root.position.z = 0.55 * k
      b[R.armR].rotation.set(-0.3, 0, -1.2 * k); b[R.armL].rotation.set(-0.2, 0, 1.15 * k)
      b[R.head].rotation.set(0.15 * k, 0.55 * k, 0.2 * k)
      b[R.legR].rotation.set(-0.1 * k, 0, -0.22 * k); b[R.legL].rotation.set(-0.55 * k, 0, 0.18 * k)
      b[R.kneeR].rotation.x = 0.1; b[R.kneeL].rotation.x = 1.1 * k
      b[R.cape].rotation.set(0.05, 0, 0); b[R.cape2].rotation.set(0, 0, 0)
    }
    rig.hide(R.lamp)
    rig.apply()

    // Laterne hängt senkrecht an der Stabspitze und pendelt
    const lamp = b[R.lamp]
    lamp.position.set(0, 0.93, 0.26).applyMatrix4(b[R.staff].matrixWorld)
    lamp.rotation.set(Math.sin(c.moving ? c.phase * 2 : time * 2.2) * (c.moving ? 0.28 : 0.09) + (attack >= 0.3 ? -0.7 : 0), 0, Math.sin(c.moving ? c.phase : time * 1.7) * (c.moving ? 0.22 : 0.07))
    if (k > 0) {
      lamp.position.lerp(_p.set(-0.8, 0.49, 0.3), k)
      lamp.rotation.z += 0.25 * k
    }
    const big = skill >= 0 ? 1 + Math.sin(Math.PI * skill) * 0.6 : 1
    lamp.scale.setScalar(big)
    rig.apply()

    // Schein
    rig.world(R.lamp, 0, -0.28, 0, v1)
    const flick = 1 + Math.sin(time * 11) * 0.04 + Math.sin(time * 23) * 0.03
    const power = (1 - k * 0.7) * flick * (skill >= 0 ? 1 + Math.sin(Math.PI * skill) * 1.3 : 1)
    this.halo.visible = this.pool.visible = true
    this.halo.position.copy(v1)
    ;((this.halo.material as unknown as THREE.ShaderMaterial).uniforms.uA).value = 0.42 * power
    this.pool.position.set(v1.x, 0.035, v1.z)
    this.pool.scale.setScalar(0.85 + power * 0.15)
    ;((this.pool.material as THREE.ShaderMaterial).uniforms.uA).value = 0.17 * power
    v.shadow.scale.setScalar(0.55 + k * 0.45)

    v.emit += dt * (skill >= 0.15 && skill < 0.8 ? 60 : k >= 1 ? 4 : 2.5)
    while (v.emit >= 1) {
      v.emit--
      const a = rnd(0, 6.28)
      if (k >= 1) {
        // Sternchen kreisen über dem Kopf
        rig.world(R.head, 0, 0.3, 0, v1)
        this.motes.emit(v1.x + Math.cos(time * 4) * 0.4, v1.y + 0.55, v1.z + Math.sin(time * 4) * 0.4, 0, 0.1, 0, 0.6, 0.16, 0xffe060, 2)
      } else if (skill >= 0) this.motes.emit(v1.x, v1.y, v1.z, Math.cos(a) * rnd(2, 4.5), rnd(-0.5, 2), Math.sin(a) * rnd(2, 4.5), rnd(0.5, 0.9), rnd(0.12, 0.24), 0xffb040, 2.6)
      else this.motes.emit(v1.x + Math.cos(a) * 0.25, v1.y, v1.z + Math.sin(a) * 0.25, 0, rnd(0.2, 0.6), 0, rnd(0.7, 1.3), rnd(0.06, 0.11), 0xffc860, 2.4)
    }
    // Staub beim Umfallen
    if (before < 0.7 && v.ko >= 0.7 && v.ko > before) this.dust(v.rig.mesh.position, 14, 0.7)
  }

  // -------------------------------------------------------------- Brumm
  private brumm(v: View, c: Companion, P: Goal, sit: boolean, time: number, dt: number, before: number): void {
    const br = Math.sin(time * 1.6)
    const attack = c.attackT > 0 ? clamp01(1 - c.attackT / 0.35) : -1
    const skill = c.skillT > 0 ? clamp01(1 - c.skillT / 0.8) : -1
    let stiff = 110, damp = 13
    P.y = br * 0.022; P.tx = 0.06 + br * 0.015; P.arz = -0.14 - br * 0.02; P.alz = 0.14 + br * 0.02; P.arx = P.alx = -0.08; P.er = P.el = -0.2
    P.hz = Math.sin(time * 0.7) * 0.11; P.hy = Math.sin(time * 0.45) * 0.2
    if (sit) {
      stiff = 60; damp = 14
      // ruhig im Schneidersitz, Hände im Schoß
      P.y = -0.68 + br * 0.012; P.lrx = -1.5; P.llx = -1.42; P.lrz = 0.95; P.llz = -0.95; P.tx = 0.1 + br * 0.02
      P.arx = -0.6; P.alx = -0.6; P.arz = -0.05; P.alz = 0.05; P.er = -0.9; P.el = -0.9
      P.hz = Math.sin(time * 0.5) * 0.14; P.hx = 0.08 + Math.sin(time * 0.8) * 0.05; P.hy = Math.sin(time * 0.35) * 0.3
    } else if (c.moving) {
      // schwerer Stampfgang
      const ph = c.phase * 0.8, s = Math.sin(ph), cs = Math.cos(ph)
      P.y = Math.abs(cs) * 0.15 - 0.09
      P.roll = s * 0.12; P.ty = s * 0.16; P.tx = 0.14; P.hz = -s * 0.08
      P.lrx = s * 0.6; P.llx = -s * 0.6
      P.arx = -s * 0.55; P.alx = s * 0.55; P.er = P.el = -0.4
      const step = cs > 0 ? 1 : -1
      if (step !== v.lastStep) { if (v.lastStep) this.dust(v.rig.mesh.position, 7, 0.6); v.lastStep = step }
    }
    if (skill >= 0 && !sit) {
      // zweihändiger Stampfer
      if (skill < 0.45) { stiff = 200; damp = 20; P.arx = P.alx = -2.85; P.arz = -0.3; P.alz = 0.3; P.er = P.el = -0.45; P.tx = -0.25; P.hx = -0.15; P.y = 0.14; P.lrx = P.llx = 0.05 }
      else { stiff = 700; damp = 38; P.arx = P.alx = -0.8; P.arz = -0.12; P.alz = 0.12; P.er = P.el = -0.1; P.tx = 0.75; P.hx = -0.5; P.y = -0.32; P.lrx = -0.45; P.llx = 0.35 }
      if (v.lastSkill < 0.55 && skill >= 0.55) {
        const p = v.rig.mesh.position, fx = Math.sin(v.facing), fz = Math.cos(v.facing)
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * 6.283, s = rnd(4, 7)
          this.motes.emit(p.x + fx * 1.2 + Math.cos(a) * 0.5, 0.15, p.z + fz * 1.2 + Math.sin(a) * 0.5, Math.cos(a) * s, rnd(0.8, 3), Math.sin(a) * s, rnd(0.4, 0.8), rnd(0.18, 0.4), i % 3 ? 0x8a8078 : TEAL, i % 3 ? 1 : 2, 8)
        }
      }
    } else if (attack >= 0 && !sit) {
      // Faustschlag rechts
      stiff = 800; damp = 44
      if (attack < 0.3) { P.ty = -0.7; P.arx = 0.6; P.arz = -0.45; P.er = -1.5; P.alx = -0.8; P.el = -0.8 }
      else { P.ty = 0.65; P.tx = 0.32; P.arx = -1.55; P.arz = -0.02; P.er = -0.02; P.alx = 0.55; P.el = -0.9; P.llx = -0.45; P.lrx = 0.4; P.y = -0.14 }
    }
    v.lastSkill = skill
    v.pose.step(dt, stiff, damp)
    const C = v.pose.cur as Goal, rig = v.rig, b = rig.bones
    rig.rest()
    b[G.hips].position.y += C.y
    b[G.hips].rotation.set(C.pitch, 0, C.roll)
    b[G.torso].rotation.set(C.tx, C.ty, C.tz)
    b[G.head].rotation.set(C.hx - C.tx * 0.5, C.hy - C.ty * 0.5, C.hz)
    b[G.armR].rotation.set(C.arx, 0, C.arz); b[G.armL].rotation.set(C.alx, 0, C.alz)
    b[G.foreR].rotation.x = C.er; b[G.foreL].rotation.x = C.el
    b[G.legR].rotation.set(C.lrx, 0, C.lrz); b[G.legL].rotation.set(C.llx, 0, C.llz)
    b[G.flower].rotation.set(Math.sin(time * 2.3) * 0.1 - C.y, 0, Math.sin(time * 1.9) * 0.14 - C.roll)
    b[G.collar].rotation.x = -C.tx * 0.15
    rig.apply()

    // K.o.: Blöcke fallen nacheinander in den Haufen und setzen sich genauso wieder zusammen
    if (v.ko > 0) {
      for (let i = 1; i < PILE.length; i++) {
        const u = clamp01(v.ko * 1.5 - ((i * 5) % 11) / 22)
        if (u <= 0) continue
        const [px, py, pz, rx, ry, rz] = PILE[i]
        const m = rig.mats[i]
        m.decompose(_p, _q, _s)
        _q2.setFromEuler(_e.set(rx, ry, rz))
        const k = ease(u)
        // Fallen beschleunigt, kleiner Hüpfer beim Aufprall
        const fall = v.ko < 1 && c.down > 0 ? u * u : k
        _p.set(_p.x + (px - _p.x) * k, _p.y + (py - _p.y) * fall + Math.sin(Math.PI * k) * 0.25, _p.z + (pz - _p.z) * k)
        m.compose(_p, _q.slerp(_q2, k), _s)
      }
      // der Haufen blinzelt und wackelt ab und zu
      if (v.ko >= 1) rig.mats[G.head].elements[13] += Math.max(0, Math.sin(time * 2.2) - 0.8) * 0.3
    }
    if (before < 0.75 && v.ko >= 0.75 && v.ko > before) this.dust(rig.mesh.position, 26, 1.3)
    v.shadow.scale.setScalar(1.25 + v.ko * 0.35)
  }

  private dust(p: THREE.Vector3, n: number, r: number): void {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28)
      this.motes.emit(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r, Math.cos(a) * 2.2, rnd(0.3, 1.4), Math.sin(a) * 2.2, rnd(0.35, 0.7), rnd(0.12, 0.28), 0x9a8c78, 1, 3)
    }
  }
}
