// Reine Klangerzeugung: rechnet Samples in Float32Array. Kein WebAudio, kein DOM.

export const SR = 32000
const TAU = Math.PI * 2

let seed = 1
function rnd(): number {
  seed = (seed * 16807) % 2147483647
  return (seed / 2147483647) * 2 - 1
}

const len = (s: number) => new Float32Array(Math.ceil(s * SR))
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)

type Shape = 'sin' | 'tri' | 'saw'
function wave(s: Shape, p: number): number {
  const f = p - Math.floor(p)
  if (s === 'sin') return Math.sin(TAU * f)
  if (s === 'tri') return 1 - 4 * Math.abs(f - 0.5)
  return 2 * f - 1
}

interface ToneOpt {
  at?: number; dur: number; f: number; f2?: number; amp: number
  /** Einschwingzeit, Abkling-Exponent (größer = kürzer) */
  a?: number; d?: number; shape?: Shape
  vib?: number; vibHz?: number
}
/** Ton mit exponentiellem Tonhöhenverlauf, wird aufaddiert */
function tone(b: Float32Array, o: ToneOpt): void {
  const s = Math.round((o.at ?? 0) * SR), n = Math.min(b.length - s, Math.round(o.dur * SR))
  const a = Math.max(1, (o.a ?? 0.002) * SR), d = o.d ?? 5, f2 = o.f2 ?? o.f
  const step = (f2 / o.f) ** (1 / Math.max(1, n))
  let f = o.f, p = 0
  for (let i = 0; i < n; i++) {
    const u = i / n
    const env = Math.min(1, i / a) * Math.exp(-d * u) * (1 - u * u * u)
    p += (f * (o.vib ? 1 + o.vib * Math.sin((TAU * (o.vibHz ?? 5) * i) / SR) : 1)) / SR
    f *= step
    b[s + i] += wave(o.shape ?? 'sin', p) * env * o.amp
  }
}

interface NoiseOpt {
  at?: number; dur: number; amp: number
  /** Filterart und Grenzfrequenz (Verlauf f → f2) */
  type: 'lp' | 'hp' | 'bp'; f: number; f2?: number; q?: number
  a?: number; d?: number
}
/** Gefiltertes Rauschen (State-Variable-Filter), wird aufaddiert */
function noise(b: Float32Array, o: NoiseOpt): void {
  const s = Math.round((o.at ?? 0) * SR), n = Math.min(b.length - s, Math.round(o.dur * SR))
  const a = Math.max(1, (o.a ?? 0.001) * SR), d = o.d ?? 5, f2 = o.f2 ?? o.f
  const k = 1 / (o.q ?? 0.8)
  let ic1 = 0, ic2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0
  for (let i = 0; i < n; i++) {
    const u = i / n
    if ((i & 31) === 0) {
      g = Math.tan(Math.PI * Math.min(0.45, (o.f * (f2 / o.f) ** u) / SR))
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
    }
    const x = rnd()
    const v3 = x - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2
    const y = o.type === 'lp' ? v2 : o.type === 'bp' ? v1 * k : x - k * v1 - v2
    b[s + i] += y * Math.min(1, i / a) * Math.exp(-d * u) * (1 - u * u * u) * o.amp
  }
}

/** Kleine zufällige Körner: Splittern, Bröckeln, Funkenknistern */
function grains(b: Float32Array, at: number, dur: number, count: number, fLo: number, fHi: number, amp: number, q = 3): void {
  for (let i = 0; i < count; i++) {
    const u = ((rnd() + 1) / 2) ** 1.6
    noise(b, { at: at + u * dur, dur: 0.02 + (rnd() + 1) * 0.02, amp: amp * (1 - u * 0.7), type: 'bp', f: fLo * (fHi / fLo) ** ((rnd() + 1) / 2), q, d: 6 })
  }
}

/** Glockenton aus unharmonischen Teiltönen */
function bell(b: Float32Array, at: number, f: number, dur: number, amp: number, d = 5): void {
  tone(b, { at, dur, f, amp, d, a: 0.004 })
  tone(b, { at, dur, f: f * 1.003, amp: amp * 0.5, d: d * 0.9 })
  tone(b, { at, dur: dur * 0.7, f: f * 2.76, amp: amp * 0.22, d: d * 1.4 })
  tone(b, { at, dur: dur * 0.4, f: f * 5.4, amp: amp * 0.07, d: d * 2 })
}

/** DC entfernen, weich sättigen, auf Spitze normieren, Ränder ausblenden */
function finish(b: Float32Array, peak: number, drive = 0, fadeOut = 0.012): Float32Array {
  let x1 = 0, y1 = 0, max = 1e-9
  for (let i = 0; i < b.length; i++) {
    const y = b[i] - x1 + 0.997 * y1
    x1 = b[i]; y1 = y; b[i] = y
    if (Math.abs(y) > max) max = Math.abs(y)
  }
  const dn = drive > 0 ? Math.tanh(drive) : 1
  for (let i = 0; i < b.length; i++) {
    const v = b[i] / max
    b[i] = (drive > 0 ? Math.tanh(v * drive) / dn : v) * peak
  }
  const fi = 24, fo = Math.min(b.length, Math.round(fadeOut * SR))
  for (let i = 0; i < fi; i++) b[i] *= i / fi
  for (let i = 0; i < fo; i++) b[b.length - 1 - i] *= i / fo
  return b
}

/** Dumpfer Schlag: Sinus-Sturz plus kurzer Anschlag */
function thump(b: Float32Array, at: number, f: number, f2: number, dur: number, amp: number): void {
  tone(b, { at, dur, f, f2, amp, d: 4 })
  noise(b, { at, dur: 0.018, amp: amp * 0.5, type: 'lp', f: 2500, d: 4 })
}

function hit(el: 'feuer' | 'frost' | 'raum' | 'klinge' | 'blitz' | 'stein'): Float32Array {
  const b = len(0.17)
  thump(b, 0, 230, 70, 0.11, 0.9)
  noise(b, { dur: 0.045, amp: 0.7, type: 'bp', f: 2200, f2: 900, q: 1.2 })
  if (el === 'feuer') { noise(b, { dur: 0.15, amp: 0.5, type: 'lp', f: 1800, f2: 300 }); grains(b, 0.01, 0.1, 8, 900, 4000, 0.3) }
  if (el === 'frost') { grains(b, 0, 0.09, 9, 3500, 7500, 0.5, 9); tone(b, { dur: 0.12, f: 2350, amp: 0.12, d: 6 }) }
  if (el === 'raum') { tone(b, { dur: 0.15, f: 620, f2: 110, amp: 0.45, shape: 'tri', vib: 0.1, vibHz: 45 }) }
  if (el === 'klinge') { noise(b, { dur: 0.1, amp: 0.55, type: 'hp', f: 4200 }); tone(b, { dur: 0.09, f: 1750, f2: 1500, amp: 0.14, shape: 'tri' }) }
  if (el === 'blitz') { grains(b, 0, 0.12, 14, 1200, 7000, 0.55, 2); tone(b, { dur: 0.1, f: 140, f2: 90, amp: 0.25, shape: 'saw' }) }
  if (el === 'stein') { noise(b, { dur: 0.14, amp: 0.8, type: 'lp', f: 900, f2: 200 }); thump(b, 0, 130, 50, 0.14, 0.6) }
  return finish(b, 0.8, 1.6)
}

function swish(dur: number, f: number, f2: number, q: number): Float32Array {
  const b = len(dur)
  noise(b, { dur, amp: 1, type: 'bp', f, f2, q, a: dur * 0.35, d: 3 })
  return b
}

function death(pitch: number): Float32Array {
  const b = len(0.26)
  tone(b, { dur: 0.09, f: 150 * pitch, f2: 460 * pitch, amp: 0.55, d: 3 })
  noise(b, { at: 0.02, dur: 0.16, amp: 0.8, type: 'lp', f: 3200 * pitch, f2: 350, d: 5 })
  thump(b, 0.015, 160 * pitch, 55, 0.13, 0.55)
  grains(b, 0.03, 0.18, 7, 700, 3500, 0.35)
  return finish(b, 0.75, 1.3)
}

function boom(size: 0 | 1 | 2 | 3): Float32Array {
  const dur = [0.35, 0.7, 1.3, 2.8][size]
  const b = len(dur)
  noise(b, { dur: 0.05, amp: 0.8, type: 'lp', f: 6000, f2: 1500 })
  noise(b, { dur: dur * 0.85, amp: 1, type: 'lp', f: 2600 - size * 350, f2: 90, d: 4.5 })
  tone(b, { dur: dur * 0.6, f: 150 - size * 22, f2: 38, amp: 1, d: 3.5 })
  grains(b, 0.05, dur * 0.6, 6 + size * 8, 500, 3000, 0.25)
  if (size >= 2) { tone(b, { at: 0.02, dur: dur * 0.8, f: 62, f2: 29, amp: 0.8, a: 0.02, d: 3 }); noise(b, { at: 0.08, dur: dur * 0.9, amp: 0.5, type: 'lp', f: 400, f2: 60, a: 0.1, d: 3.5 }) }
  if (size === 3) { thump(b, 0.16, 90, 30, 1.2, 0.8); noise(b, { at: 0.25, dur: 2.4, amp: 0.3, type: 'bp', f: 700, f2: 120, a: 0.3, d: 4 }) }
  return finish(b, [0.7, 0.8, 0.9, 0.95][size], 1.8, 0.08)
}

/** Alle Effektklänge. Schlüssel = Name in audio.ts */
export const SFX = {
  hit_feuer: () => hit('feuer'), hit_frost: () => hit('frost'), hit_raum: () => hit('raum'),
  hit_klinge: () => hit('klinge'), hit_blitz: () => hit('blitz'), hit_stein: () => hit('stein'),
  crit: () => {
    const b = len(0.3)
    thump(b, 0, 320, 60, 0.18, 1)
    noise(b, { dur: 0.05, amp: 0.9, type: 'hp', f: 3000 })
    bell(b, 0.004, 1180, 0.28, 0.28, 6)
    return finish(b, 0.9, 1.8)
  },
  blocked: () => {
    const b = len(0.25)
    bell(b, 0, 410, 0.24, 0.5, 7); noise(b, { dur: 0.04, amp: 0.7, type: 'bp', f: 1800, q: 2 })
    return finish(b, 0.65)
  },
  death1: () => death(1), death2: () => death(0.8), death3: () => death(1.25),
  death_frost: () => {
    const b = len(0.4)
    noise(b, { dur: 0.06, amp: 0.8, type: 'hp', f: 2500 })
    grains(b, 0, 0.3, 26, 2500, 8000, 0.7, 12)
    for (const f of [2093, 2794, 3520]) tone(b, { at: 0.01, dur: 0.3, f, amp: 0.07, d: 6 })
    thump(b, 0, 180, 80, 0.1, 0.5)
    return finish(b, 0.7)
  },
  death_elite: () => {
    const b = len(0.8)
    thump(b, 0, 180, 40, 0.5, 1); noise(b, { dur: 0.6, amp: 0.8, type: 'lp', f: 2500, f2: 120 })
    grains(b, 0.05, 0.5, 18, 500, 3000, 0.35); bell(b, 0.02, 294, 0.7, 0.2, 5)
    return finish(b, 0.9, 1.6)
  },
  boom0: () => boom(0), boom1: () => boom(1), boom2: () => boom(2), boom3: () => boom(3),
  swing_startklinge: () => finish(swish(0.2, 600, 2800, 1.6), 0.6),
  swing_sturmdolche: () => finish(swish(0.11, 1800, 5200, 2.2), 0.5),
  swing_turmhammer: () => { const b = swish(0.38, 140, 700, 1.2); thump(b, 0.2, 110, 42, 0.18, 0.9); return finish(b, 0.8, 1.5) },
  swing_sternbogen: () => {
    const b = len(0.26)
    tone(b, { dur: 0.16, f: 240, f2: 170, amp: 0.6, shape: 'tri', vib: 0.05, vibHz: 40, d: 6 })
    noise(b, { at: 0.015, dur: 0.22, amp: 0.6, type: 'bp', f: 3800, f2: 1300, q: 2.5 })
    return finish(b, 0.6)
  },
  swing_kettensichel: () => {
    const b = swish(0.34, 350, 1900, 2)
    grains(b, 0.04, 0.24, 12, 2000, 4200, 0.45, 14)
    return finish(b, 0.65)
  },
  cast_feuerball: () => {
    const b = len(0.55)
    noise(b, { dur: 0.5, amp: 0.9, type: 'lp', f: 300, f2: 2600, a: 0.08, d: 3 })
    tone(b, { dur: 0.3, f: 90, f2: 200, amp: 0.5, shape: 'tri' }); grains(b, 0.05, 0.4, 14, 800, 4000, 0.3)
    return finish(b, 0.75, 1.4)
  },
  cast_frostwoge: () => {
    const b = len(0.8)
    noise(b, { dur: 0.7, amp: 0.8, type: 'bp', f: 5500, f2: 900, q: 1.5, a: 0.05, d: 3 })
    grains(b, 0.05, 0.6, 24, 3000, 7500, 0.35, 14)
    for (const [i, f] of [1568, 1319, 1047, 784].entries()) bell(b, i * 0.05, f, 0.6, 0.12)
    thump(b, 0, 140, 60, 0.25, 0.5)
    return finish(b, 0.75)
  },
  cast_sonnensturz: () => {
    const b = len(1.3)
    noise(b, { dur: 1.25, amp: 0.7, type: 'lp', f: 150, f2: 3000, a: 0.8, d: 1 })
    for (const f of [73.4, 110, 146.8]) tone(b, { dur: 1.25, f, f2: f * 1.5, amp: 0.3, shape: 'saw', a: 0.6, d: 1 })
    bell(b, 0, 147, 1.2, 0.35, 3)
    return finish(b, 0.85, 1.5, 0.08)
  },
  cast_sog: () => {
    const b = len(0.8)
    tone(b, { dur: 0.75, f: 420, f2: 55, amp: 0.6, shape: 'tri', vib: 0.08, vibHz: 14, a: 0.1, d: 2 })
    noise(b, { dur: 0.75, amp: 0.6, type: 'bp', f: 2500, f2: 180, q: 3, a: 0.45, d: 2 })
    return finish(b, 0.75, 1.3)
  },
  cast_phasensprung: () => {
    const b = len(0.45)
    noise(b, { dur: 0.4, amp: 0.8, type: 'bp', f: 400, f2: 6000, q: 4, a: 0.12 })
    tone(b, { dur: 0.3, f: 180, f2: 920, amp: 0.3, a: 0.05 }); tone(b, { dur: 0.3, f: 183, f2: 931, amp: 0.3, a: 0.05 })
    return finish(b, 0.7)
  },
  cast_sternenschlund: () => {
    const b = len(1.8)
    tone(b, { dur: 1.7, f: 110, f2: 30, amp: 0.8, a: 0.25, d: 2 }); tone(b, { dur: 1.7, f: 165, f2: 44, amp: 0.4, shape: 'tri', vib: 0.06, vibHz: 7, a: 0.3, d: 2 })
    noise(b, { dur: 1.7, amp: 0.6, type: 'bp', f: 3000, f2: 90, q: 2.5, a: 0.6, d: 2 })
    bell(b, 0, 98, 1.6, 0.25, 3)
    return finish(b, 0.9, 1.7, 0.1)
  },
  cast_klingenwirbel: () => {
    const b = len(0.75)
    for (let i = 0; i < 5; i++) noise(b, { at: i * 0.12, dur: 0.17, amp: 0.9 - i * 0.08, type: 'bp', f: 900, f2: 3800, q: 2.5, a: 0.07, d: 3 })
    tone(b, { dur: 0.5, f: 880, f2: 860, amp: 0.08, shape: 'tri' })
    return finish(b, 0.7)
  },
  cast_donnerstoss: () => {
    const b = len(0.7)
    thump(b, 0, 260, 45, 0.45, 1); noise(b, { dur: 0.55, amp: 0.7, type: 'lp', f: 5000, f2: 200 })
    grains(b, 0, 0.35, 22, 1500, 7000, 0.5, 2)
    return finish(b, 0.85, 2)
  },
  cast_himmelsschnitt: () => {
    const b = len(1.2)
    noise(b, { dur: 0.45, amp: 0.7, type: 'hp', f: 800, f2: 6000, a: 0.25, d: 2 })
    noise(b, { at: 0.24, dur: 0.6, amp: 1, type: 'bp', f: 7000, f2: 700, q: 1.2 })
    bell(b, 0.24, 622, 0.9, 0.25, 4); thump(b, 0.25, 160, 35, 0.8, 0.9)
    return finish(b, 0.9, 1.6, 0.05)
  },
  wall: () => {
    const b = len(0.9)
    thump(b, 0, 140, 45, 0.35, 0.9); noise(b, { dur: 0.7, amp: 0.8, type: 'lp', f: 1600, f2: 150 })
    grains(b, 0.03, 0.75, 40, 250, 2200, 0.6, 2.5)
    return finish(b, 0.85, 1.5, 0.05)
  },
  combo: () => {
    const b = len(1.2)
    for (const [i, m] of [62, 69, 74, 78, 81].entries()) {
      bell(b, i * 0.022, mtof(m), 1.1 - i * 0.04, 0.25, 4)
      tone(b, { at: i * 0.022, dur: 0.7, f: mtof(m - 12), amp: 0.12, shape: 'saw', d: 5 })
    }
    noise(b, { dur: 0.5, amp: 0.25, type: 'hp', f: 5000 }); thump(b, 0, 150, 50, 0.3, 0.7)
    return finish(b, 0.85, 1.2, 0.08)
  },
  streak: () => {
    const b = len(0.6)
    for (const [i, m] of [74, 81, 86].entries()) bell(b, i * 0.05, mtof(m), 0.45, 0.3, 5)
    return finish(b, 0.6)
  },
  funke: () => {
    // Grundton D5, audio.ts stimmt ihn die Leiter hinauf
    const b = len(0.2)
    tone(b, { dur: 0.19, f: mtof(74), amp: 0.7, a: 0.004, d: 5 })
    tone(b, { dur: 0.12, f: mtof(86), amp: 0.2, d: 6 }); tone(b, { dur: 0.07, f: mtof(93), amp: 0.08, d: 6 })
    return finish(b, 0.55)
  },
  material: () => {
    const b = len(0.4)
    bell(b, 0, mtof(69), 0.35, 0.4, 5); bell(b, 0.07, mtof(76), 0.32, 0.35, 5)
    grains(b, 0, 0.06, 4, 2000, 5000, 0.25, 8)
    return finish(b, 0.6)
  },
  herz: () => {
    const b = len(0.55)
    for (const [i, m] of [62, 66, 69].entries()) tone(b, { at: i * 0.07, dur: 0.38, f: mtof(m), amp: 0.4, a: 0.03, d: 3 })
    return finish(b, 0.6)
  },
  levelup: () => {
    const b = len(1.7)
    for (const [i, m] of [62, 66, 69, 74].entries()) {
      const at = i * 0.11, dur = i === 3 ? 1.2 : 0.3
      bell(b, at, mtof(m + 12), dur, 0.25, 3)
      tone(b, { at, dur, f: mtof(m), amp: 0.2, shape: 'saw', a: 0.015, d: 3 }); tone(b, { at, dur, f: mtof(m) * 1.006, amp: 0.2, shape: 'saw', a: 0.015, d: 3 })
    }
    for (const m of [50, 57, 66, 69]) tone(b, { at: 0.33, dur: 1.3, f: mtof(m), amp: 0.2, shape: 'tri', a: 0.04, d: 2.5 })
    thump(b, 0.33, 130, 50, 0.4, 0.6); noise(b, { at: 0.33, dur: 0.9, amp: 0.15, type: 'hp', f: 6000 })
    return finish(b, 0.85, 1.2, 0.1)
  },
  dodge: () => { const b = swish(0.24, 2600, 500, 1.3); thump(b, 0, 120, 60, 0.08, 0.4); return finish(b, 0.6) },
  perfect: () => {
    const b = len(1.3)
    noise(b, { dur: 1.2, amp: 0.8, type: 'bp', f: 4500, f2: 200, q: 3, a: 0.15, d: 2.5 })
    tone(b, { dur: 1.1, f: 520, f2: 130, amp: 0.25, a: 0.1, d: 2 }); bell(b, 0, mtof(81), 1.1, 0.2, 4)
    return finish(b, 0.8, 0, 0.1)
  },
  blink: () => {
    const b = len(0.35)
    noise(b, { dur: 0.3, amp: 0.8, type: 'bp', f: 6500, f2: 500, q: 3 })
    tone(b, { dur: 0.18, f: 900, f2: 120, amp: 0.4, shape: 'tri' })
    return finish(b, 0.65)
  },
  heroHit: () => {
    const b = len(0.4)
    thump(b, 0, 180, 45, 0.3, 1); noise(b, { dur: 0.2, amp: 0.7, type: 'lp', f: 1400, f2: 250 })
    tone(b, { dur: 0.22, f: 196, f2: 150, amp: 0.3, shape: 'saw' })
    return finish(b, 0.9, 2)
  },
  heroDeath: () => {
    const b = len(2.6)
    thump(b, 0, 120, 30, 1, 1); noise(b, { dur: 1.2, amp: 0.5, type: 'lp', f: 900, f2: 80 })
    for (const [i, m] of [57, 53, 50, 45].entries()) {
      tone(b, { at: 0.15 + i * 0.3, dur: 1.4, f: mtof(m), amp: 0.3, shape: 'tri', a: 0.05, d: 3, vib: 0.006 })
    }
    return finish(b, 0.85, 1.3, 0.2)
  },
  revive: () => {
    const b = len(1.6)
    noise(b, { dur: 0.9, amp: 0.4, type: 'bp', f: 300, f2: 5000, q: 2, a: 0.7, d: 2 })
    for (const [i, m] of [50, 57, 62, 66, 69, 74].entries()) bell(b, i * 0.09, mtof(m + 12), 1, 0.2, 3)
    tone(b, { dur: 1.5, f: mtof(38), amp: 0.4, a: 0.5, d: 2 })
    return finish(b, 0.8, 0, 0.1)
  },
  spawn: () => {
    const b = len(0.35)
    noise(b, { dur: 0.33, amp: 0.8, type: 'bp', f: 250, f2: 900, q: 2, a: 0.18 })
    tone(b, { dur: 0.3, f: 70, f2: 130, amp: 0.4, a: 0.12 })
    return finish(b, 0.4)
  },
  shot: () => {
    const b = len(0.28)
    tone(b, { dur: 0.22, f: 380, f2: 150, amp: 0.6, shape: 'tri' }); noise(b, { dur: 0.25, amp: 0.4, type: 'bp', f: 1500, f2: 500, q: 2 })
    return finish(b, 0.55)
  },
  fall: () => {
    const b = len(0.8)
    tone(b, { dur: 0.75, f: 520, f2: 110, amp: 0.4, shape: 'tri', vib: 0.04, vibHz: 9, a: 0.05, d: 2.5 })
    noise(b, { dur: 0.7, amp: 0.4, type: 'bp', f: 1500, f2: 250, q: 2, a: 0.1, d: 3 })
    return finish(b, 0.5)
  },
  seal: () => {
    const b = len(0.5)
    bell(b, 0, 233, 0.48, 0.5, 5); thump(b, 0, 150, 70, 0.14, 0.7); grains(b, 0, 0.1, 6, 1500, 4000, 0.3)
    return finish(b, 0.7)
  },
  sealBreak: () => {
    const b = len(1.5)
    thump(b, 0, 150, 35, 0.7, 1); grains(b, 0, 0.6, 36, 1200, 7000, 0.5, 8)
    for (const [i, m] of [58, 65, 70, 77].entries()) bell(b, 0.03 + i * 0.03, mtof(m), 1.3, 0.22, 4)
    return finish(b, 0.9, 1.4, 0.1)
  },
  chest: () => {
    const b = len(1.2)
    thump(b, 0, 130, 70, 0.15, 0.6); tone(b, { dur: 0.25, f: 110, f2: 190, amp: 0.2, shape: 'saw', vib: 0.08, vibHz: 28, a: 0.05 })
    for (const [i, m] of [69, 73, 76, 81, 85].entries()) bell(b, 0.2 + i * 0.075, mtof(m), 0.75, 0.25, 4)
    return finish(b, 0.75, 0, 0.08)
  },
  bossPhase: () => {
    const b = len(2.4)
    for (const m of [33, 39, 45, 46]) tone(b, { dur: 2.2, f: mtof(m), f2: mtof(m - 1), amp: 0.35, shape: 'saw', a: 0.12, d: 2.5, vib: 0.012, vibHz: 6 })
    thump(b, 0, 110, 30, 1.2, 1); noise(b, { dur: 2, amp: 0.6, type: 'lp', f: 1200, f2: 100, a: 0.05, d: 3 }); bell(b, 0, 110, 2.2, 0.4, 3)
    return finish(b, 0.95, 2, 0.2)
  },
  bossAttack: () => {
    const b = len(0.9)
    for (const f of [87, 92.5]) tone(b, { dur: 0.85, f: f * 0.8, f2: f * 1.25, amp: 0.4, shape: 'saw', a: 0.4, d: 1.5 })
    noise(b, { dur: 0.85, amp: 0.5, type: 'bp', f: 200, f2: 1600, q: 1.5, a: 0.5, d: 1.5 })
    return finish(b, 0.8, 1.6, 0.06)
  },
  meteor: () => {
    // Fall-Heulen, 1 s; audio.ts passt die Länge über die Abspielrate an
    const b = len(1)
    noise(b, { dur: 1, amp: 0.9, type: 'bp', f: 3000, f2: 180, q: 3, a: 0.85, d: 0.3 })
    tone(b, { dur: 1, f: 300, f2: 55, amp: 0.4, shape: 'tri', a: 0.85, d: 0.3 })
    return finish(b, 0.75)
  },
  zap: () => {
    const b = len(0.35)
    grains(b, 0, 0.22, 26, 900, 6500, 0.7, 2)
    tone(b, { dur: 0.25, f: 130, f2: 70, amp: 0.4, shape: 'saw' })
    return finish(b, 0.65, 1.8)
  },
  ring: () => {
    const b = len(0.5)
    noise(b, { dur: 0.45, amp: 0.8, type: 'bp', f: 1800, f2: 250, q: 1.4, a: 0.03 }); thump(b, 0, 120, 55, 0.2, 0.5)
    return finish(b, 0.6)
  },
  say: () => {
    // weiches Holz-Klopfen statt Piepsen
    const b = len(0.3)
    tone(b, { dur: 0.14, f: 392, f2: 370, amp: 0.6, shape: 'tri', a: 0.008 })
    tone(b, { at: 0.11, dur: 0.17, f: 523, f2: 500, amp: 0.45, shape: 'tri', a: 0.008 })
    return finish(b, 0.45)
  },
  companion: () => {
    const b = len(0.4)
    noise(b, { dur: 0.3, amp: 0.5, type: 'bp', f: 800, f2: 2600, q: 2, a: 0.06 }); bell(b, 0.02, 660, 0.35, 0.3, 6)
    return finish(b, 0.55)
  },
  objective: () => {
    const b = len(1.6)
    for (const [i, m] of [57, 64, 69, 73].entries()) bell(b, i * 0.14, mtof(m), 1.1, 0.35, 3)
    thump(b, 0.42, 120, 55, 0.35, 0.5)
    return finish(b, 0.8, 0, 0.1)
  },
  exit: () => {
    const b = len(1.6)
    noise(b, { dur: 1.5, amp: 0.4, type: 'bp', f: 400, f2: 3500, q: 1.5, a: 0.7, d: 2 })
    for (const m of [50, 57, 62, 69]) tone(b, { dur: 1.5, f: mtof(m), amp: 0.25, a: 0.5, d: 1.5, vib: 0.004 })
    return finish(b, 0.65, 0, 0.2)
  },
  ready: () => {
    const b = len(0.35)
    tone(b, { dur: 0.33, f: mtof(81), amp: 0.5, a: 0.015, d: 5 }); tone(b, { dur: 0.3, f: mtof(69), amp: 0.3, a: 0.015, d: 5 })
    return finish(b, 0.35)
  },
  ui_klick: () => { const b = len(0.08); tone(b, { dur: 0.07, f: 520, f2: 300, amp: 0.7, shape: 'tri' }); noise(b, { dur: 0.012, amp: 0.3, type: 'bp', f: 2500 }); return finish(b, 0.5) },
  ui_hover: () => { const b = len(0.06); tone(b, { dur: 0.055, f: 330, f2: 390, amp: 0.7, a: 0.006 }); return finish(b, 0.22) },
  ui_kauf: () => { const b = len(0.55); bell(b, 0, mtof(74), 0.4, 0.4); bell(b, 0.09, mtof(81), 0.45, 0.4); grains(b, 0, 0.12, 8, 2500, 6000, 0.25, 10); thump(b, 0, 160, 80, 0.08, 0.4); return finish(b, 0.6) },
  ui_fehler: () => { const b = len(0.3); tone(b, { dur: 0.13, f: 160, f2: 140, amp: 0.7, shape: 'tri', a: 0.008, d: 2 }); tone(b, { at: 0.13, dur: 0.16, f: 120, f2: 100, amp: 0.7, shape: 'tri', a: 0.008, d: 3 }); return finish(b, 0.55) },
  ui_auf: () => { const b = swish(0.22, 500, 2400, 1.5); tone(b, { dur: 0.18, f: 220, f2: 440, amp: 0.3, a: 0.03 }); return finish(b, 0.4) },
  ui_zu: () => { const b = swish(0.2, 2200, 400, 1.5); tone(b, { dur: 0.16, f: 400, f2: 200, amp: 0.3, a: 0.02 }); return finish(b, 0.4) },
  ui_freischalten: () => {
    const b = len(1.2)
    thump(b, 0, 140, 50, 0.3, 0.7)
    for (const [i, m] of [62, 69, 74, 78, 86].entries()) bell(b, 0.04 + i * 0.07, mtof(m), 0.8, 0.25, 4)
    noise(b, { at: 0.05, dur: 0.8, amp: 0.15, type: 'hp', f: 5500, a: 0.2 })
    return finish(b, 0.75, 0, 0.08)
  },
  ui_herstellen: () => {
    const b = len(1.1)
    for (const at of [0, 0.18, 0.36]) { bell(b, at, 520, 0.22, 0.4, 7); thump(b, at, 190, 90, 0.09, 0.7); noise(b, { at, dur: 0.03, amp: 0.5, type: 'hp', f: 3000 }) }
    for (const [i, m] of [69, 76, 81].entries()) bell(b, 0.54 + i * 0.05, mtof(m), 0.5, 0.3, 4)
    return finish(b, 0.7, 0, 0.05)
  },
} satisfies Record<string, () => Float32Array>

export type SfxName = keyof typeof SFX

// ---------------------------------------------------------------- Instrumente

export type Instr = 'zupf' | 'floete' | 'glocke' | 'flaeche' | 'bass' | 'blech' | 'taiko' | 'holz' | 'rassel' | 'becken'

export interface Sample { data: Float32Array; /** Grundfrequenz, 0 = Schlagzeug */ freq: number }

/** Karplus-Strong: gezupfte Saite */
function pluck(f: number, dur: number): Sample {
  const N = Math.max(2, Math.round(SR / f))
  const line = new Float32Array(N)
  let lp = 0, mean = 0
  for (let i = 0; i < N; i++) { lp += 0.55 * (rnd() - lp); line[i] = lp; mean += lp }
  for (let i = 0; i < N; i++) line[i] -= mean / N
  const b = len(dur)
  const loss = 0.001 ** (1 / (f * dur * 1.3))
  for (let i = 0; i < b.length; i++) {
    const j = i % N, v = line[j]
    b[i] = v
    line[j] = (v + line[(j + 1) % N]) * 0.5 * loss
  }
  return { data: finish(b, 0.7, 0, 0.1), freq: SR / (N + 0.5) }
}

/** Ton mit Teiltönen und gehaltener Hüllkurve */
function sustain(f: number, dur: number, parts: [number, number][], att: number, rel: number, vib: number, breath: number): Float32Array {
  const b = len(dur)
  for (const [mul, amp] of parts) {
    let p = (rnd() + 1) / 2
    for (let i = 0; i < b.length; i++) {
      const t = i / SR
      p += (f * mul * (1 + vib * Math.min(1, t * 2) * Math.sin(TAU * 5.2 * t))) / SR
      b[i] += Math.sin(TAU * p) * amp
    }
  }
  if (breath > 0) noise(b, { dur, amp: breath, type: 'bp', f: f * 2, q: 4, d: 0.01 })
  for (let i = 0; i < b.length; i++) b[i] *= Math.min(1, i / (att * SR), (b.length - i) / (rel * SR))
  return b
}

export function instrument(name: Instr, midi: number): Sample {
  const f = mtof(midi)
  switch (name) {
    case 'zupf': return pluck(f, 1.8)
    case 'floete': return { data: finish(sustain(f, 3, [[1, 1], [2, 0.22], [3, 0.08]], 0.07, 0.3, 0.006, 0.16), 0.6), freq: f }
    case 'flaeche': return {
      data: finish(sustain(f, 6, [[1, 0.6], [1.004, 0.5], [0.996, 0.5], [2.002, 0.22], [3.003, 0.08], [1.5, 0.05]], 0.9, 1.6, 0.002, 0), 0.5),
      freq: f,
    }
    case 'glocke': { const b = len(2.6); bell(b, 0, f, 2.6, 0.8, 5); return { data: finish(b, 0.6, 0, 0.2), freq: f } }
    case 'bass': {
      const b = len(1.4)
      tone(b, { dur: 1.4, f, amp: 0.8, a: 0.008, d: 2.5 }); tone(b, { dur: 0.9, f: f * 2, amp: 0.55, d: 3 })
      tone(b, { dur: 0.6, f: f * 3, amp: 0.28, shape: 'tri', d: 4 })
      return { data: finish(b, 0.7, 1.3, 0.05), freq: f }
    }
    case 'blech': {
      const b = len(1.2)
      for (const d of [0.995, 1, 1.006]) tone(b, { dur: 1.2, f: f * d, amp: 0.3, shape: 'saw', a: 0.04, d: 2 })
      // weicher Tiefpass, damit nichts schneidet
      let y = 0, z = 0
      for (let i = 0; i < b.length; i++) { y += 0.4 * (b[i] - y); z += 0.5 * (y - z); b[i] = z }
      return { data: finish(b, 0.6, 1.4, 0.08), freq: f }
    }
    case 'taiko': {
      const b = len(0.9)
      tone(b, { dur: 0.85, f: 120, f2: 52, amp: 1, d: 5 }); tone(b, { dur: 0.3, f: 185, f2: 95, amp: 0.4, d: 6 })
      noise(b, { dur: 0.07, amp: 0.6, type: 'lp', f: 1800, f2: 300 })
      return { data: finish(b, 0.9, 1.5, 0.05), freq: 0 }
    }
    case 'holz': {
      const b = len(0.14)
      tone(b, { dur: 0.1, f: 820, f2: 760, amp: 0.5, shape: 'tri', d: 8 }); noise(b, { dur: 0.05, amp: 0.6, type: 'bp', f: 1700, q: 3 })
      return { data: finish(b, 0.6), freq: 0 }
    }
    case 'rassel': { const b = len(0.1); noise(b, { dur: 0.09, amp: 1, type: 'hp', f: 6000, a: 0.012 }); return { data: finish(b, 0.45), freq: 0 } }
    case 'becken': {
      const b = len(2.2)
      noise(b, { dur: 2.2, amp: 1, type: 'hp', f: 4500, f2: 7000, a: 0.02, d: 4 })
      return { data: finish(b, 0.5, 0, 0.2), freq: 0 }
    }
  }
}

/** Stereo-Impulsantwort für den Nachhall */
export function impulse(sec: number): [Float32Array, Float32Array] {
  const make = () => {
    const b = len(sec)
    let lp = 0
    for (let i = 0; i < b.length; i++) {
      const u = i / b.length
      lp += (1 - u * 0.85) * 0.6 * (rnd() - lp)
      b[i] = lp * (1 - u) ** 3 * Math.min(1, i / 200)
    }
    return b
  }
  return [make(), make()]
}
