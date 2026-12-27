// Generative Musik: compose() ist rein (Takt → Noten), MusicPlayer plant sie mit Vorlauf.
import type { Instr, Sample } from './synth.ts'
import { mtof } from './synth.ts'

export type Track = 'titel' | 'lager' | 'garten' | 'sternwarte' | 'boss' | 'nacht' | 'stille'
type Playing = Exclude<Track, 'stille'>

export interface Note {
  /** Schlag innerhalb des 4/4-Takts */
  beat: number
  instr: Instr
  midi: number
  /** Länge in Schlägen */
  dur: number
  vel: number
  /** 0 = immer, 1 = ab etwas Gefecht, 2 = dichtes Gefecht */
  layer: 0 | 1 | 2
  pan: number
}

export const BARS = 32
export const LAYER_AT = [0, 0.22, 0.55]

/** Stützpunkte, für die Instrument-Samples gerechnet werden */
export const ROOTS: Record<Instr, number[]> = {
  zupf: [50, 62, 74], floete: [69, 81], glocke: [69, 81], flaeche: [50, 62], bass: [33, 45],
  blech: [45, 57], taiko: [0], holz: [0], rassel: [0], becken: [0],
}

/** Melodie je Takt: Tripel [Schlag, Tonstufe, Länge]; Tonstufe zählt in der Leiter des Stücks */
type Melody = number[][]
interface Song {
  bpm: number
  root: number
  scale: number[]
  /** Akkorde je Takt als Halbtöne über root: [Grundton, Terz, Quinte] */
  chords: number[][]
  a: Melody
  b: Melody
}

const SONGS: Record<Playing, Song> = {
  garten: {
    bpm: 104, root: 62, scale: [0, 2, 4, 7, 9],
    chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2], [0, 4, 7], [-3, 0, 4], [2, 5, 9], [-5, -1, 2]],
    a: [[0, 3, 1.5, 1.5, 4, 0.5, 2, 5, 2], [0, 4, 1, 1, 3, 1, 2, 2, 2], [0, 1, 1.5, 1.5, 2, 0.5, 2, 3, 1, 3, 5, 1], [0, 4, 3], [0, 3, 0.5, 0.5, 4, 0.5, 1, 5, 2, 3, 6, 1], [0, 7, 2, 2, 5, 2], [0, 6, 1, 1, 5, 1, 2, 4, 1, 3, 3, 1], [0, 3, 2.5, 3, 2, 1]],
    b: [[0, 7, 3], [2, 6, 1, 3, 5, 1], [0, 5, 2, 2, 7, 2], [0, 8, 3.5], [0, 9, 1.5, 1.5, 8, 0.5, 2, 7, 2], [0, 5, 3], [0, 4, 1, 1, 5, 1, 2, 7, 2], [0, 6, 2, 2, 3, 2]],
  },
  sternwarte: {
    bpm: 84, root: 61, scale: [0, 2, 3, 7, 8],
    chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-4, 0, 3], [3, 7, 10], [3, 7, 10], [-2, 2, 5], [-2, 2, 5]],
    a: [[0, 5, 2], [1, 7, 1, 2.5, 8, 1.5], [0, 7, 3], [2, 5, 1, 3, 4, 1], [0, 8, 2, 2, 10, 2], [0, 9, 4], [0, 7, 1.5, 1.5, 6, 2.5], [0, 5, 4]],
    b: [[0, 10, 1, 1, 9, 1, 2, 7, 2], [0, 8, 3], [0, 8, 1, 1, 10, 1, 2, 12, 2], [0, 10, 4], [0, 12, 2, 2, 11, 2], [0, 10, 3], [0, 9, 1, 1, 8, 1, 2, 6, 2], [0, 7, 4]],
  },
  boss: {
    bpm: 142, root: 50, scale: [0, 1, 3, 5, 7, 8, 10],
    chords: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [1, 5, 8], [0, 3, 7]],
    a: [[0, 7, 1.5, 1.5, 8, 0.5, 2, 7, 2], [0, 4, 1, 1, 5, 1, 2, 4, 2], [0, 8, 1.5, 1.5, 9, 0.5, 2, 8, 2], [0, 7, 4], [0, 9, 1, 1, 7, 1, 2, 5, 2], [0, 8, 1, 1, 6, 1, 2, 10, 2], [0, 8, 2, 2, 5, 2], [0, 7, 3, 3, 4, 1]],
    b: [[0, 11, 2, 2, 10, 2], [0, 11, 1, 1, 12, 1, 2, 11, 2], [0, 12, 3, 3, 10, 1], [0, 11, 4], [0, 14, 2, 2, 12, 2], [0, 13, 2, 2, 10, 2], [0, 12, 1, 1, 11, 1, 2, 10, 1, 3, 8, 1], [0, 7, 4]],
  },
  lager: {
    bpm: 72, root: 55, scale: [0, 2, 4, 7, 9],
    chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-8, -5, -1], [-7, -3, 0], [-5, -1, 2]],
    a: [[0, 7, 2, 2.5, 8, 1.5], [0, 6, 3], [1, 5, 1, 2, 6, 2], [0, 4, 4], [0, 7, 1.5, 1.5, 9, 2.5], [0, 8, 3], [1, 7, 1, 2, 5, 2], [0, 6, 4]],
    b: [[0, 10, 3], [0, 8, 2, 2, 9, 2], [0, 9, 1, 1, 10, 3], [0, 7, 4], [2, 9, 1, 3, 10, 1], [0, 11, 3], [0, 10, 2, 2, 8, 2], [0, 5, 4]],
  },
  titel: {
    bpm: 76, root: 57, scale: [0, 2, 3, 5, 7, 8, 10],
    chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [0, 3, 7], [-7, -4, 0], [-4, 0, 3], [-5, -1, 2]],
    a: [[0, 4, 1.5, 1.5, 7, 2.5], [0, 9, 2, 2, 8, 1, 3, 7, 1], [0, 9, 3, 3, 11, 1], [0, 10, 4], [0, 7, 1.5, 1.5, 9, 0.5, 2, 11, 2], [0, 12, 2.5, 2.5, 10, 1.5], [0, 9, 2, 2, 7, 2], [0, 8, 4]],
    b: [[0, 11, 3, 3, 12, 1], [0, 12, 2, 2, 14, 2], [0, 13, 3, 3, 11, 1], [0, 10, 4], [0, 14, 2, 2, 11, 2], [0, 12, 2, 2, 10, 2], [0, 9, 1, 1, 8, 1, 2, 7, 2], [0, 6, 4]],
  },
  nacht: {
    bpm: 112, root: 52, scale: [0, 2, 3, 5, 7, 8, 10],
    chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [3, 7, 10], [-4, 0, 3], [-5, -2, 2]],
    a: [[0, 7, 3], [2, 9, 2], [0, 7, 1.5, 1.5, 5, 2.5], [0, 6, 4], [0, 4, 3], [2, 7, 1, 3, 9, 1], [0, 12, 2, 2, 9, 2], [0, 8, 4]],
    b: [[0, 11, 1.5, 1.5, 9, 2.5], [0, 7, 4], [0, 12, 1, 1, 11, 1, 2, 9, 2], [0, 10, 4], [0, 14, 3], [2, 13, 2], [0, 12, 2, 2, 11, 2], [0, 8, 4]],
  },
}

export const bpm = (t: Playing) => SONGS[t].bpm

function degree(s: Song, d: number): number {
  const n = s.scale.length
  return s.root + 12 * Math.floor(d / n) + s.scale[((d % n) + n) % n]
}

/** Noten eines Takts. Form über 32 Takte: A (dünn), A, B, A' */
export function compose(track: Playing, barNo: number): Note[] {
  const s = SONGS[track]
  const bar = ((barNo % BARS) + BARS) % BARS
  const part = Math.floor(bar / 8), i = bar % 8, round = Math.floor(barNo / BARS)
  const [c0, c1, c2] = s.chords[i].map(x => s.root + x)
  const out: Note[] = []
  const n = (instr: Instr, beat: number, midi: number, dur: number, vel: number, layer: 0 | 1 | 2 = 0, pan = 0) =>
    out.push({ instr, beat, midi, dur, vel, layer, pan })
  const hits = (instr: Instr, beats: number[], vel: number, layer: 0 | 1 | 2, pan = 0) => {
    for (const b of beats) n(instr, b, 0, 1, vel * (b % 1 === 0 ? 1 : 0.65), layer, pan)
  }
  const melody = (instr: Instr, m: Melody, shift: number, vel: number, pan: number) => {
    const line = m[i]
    for (let k = 0; k < line.length; k += 3) n(instr, line[k], degree(s, line[k + 1]) + shift, line[k + 2], vel, 0, pan)
  }
  const pad = (low: number, vel: number, len = 4) => {
    for (const [k, m] of [c0, c1, c2].entries()) n('flaeche', 0, m + low, len, vel, 0, (k - 1) * 0.5)
  }
  const fill = i === 7

  switch (track) {
    case 'garten': {
      // Zupf-Ostinato, zwei Muster im Wechsel
      const pat = part % 2 ? [c0, c2, c1 + 12, c2, c0 + 12, c2, c1, c2] : [c0, c1, c2, c0 + 12, c2, c1, c2, c1]
      pat.forEach((m, k) => n('zupf', k / 2, m, 1, k % 4 === 0 ? 0.42 : 0.27, 0, -0.3))
      pad(-12, 0.16)
      n('bass', 0, c0 - 24, 1.5, 0.5); n('bass', 2.5, c0 - 24, 1, 0.35); n('bass', 3.5, c2 - 24, 0.5, 0.25)
      if (part === 1 || part === 3) melody('floete', s.a, 0, 0.36, 0.2)
      if (part === 2) melody('floete', s.b, 0, 0.38, 0.2)
      if (part === 0 && i % 2 === 1) melody('zupf', s.a, 0, 0.3, 0.3)
      if (part === 3) melody('glocke', s.a, 12, 0.1, -0.4)
      hits('taiko', [0, 2.5], 0.42, 0)
      hits('taiko', fill ? [1.5, 3, 3.25, 3.5, 3.75] : [1.5, 3], 0.55, 1)
      hits('holz', [1, 3], 0.3, 1, 0.4)
      hits('rassel', [0.5, 1.5, 2.5, 3.5], 0.35, 1, -0.4)
      hits('rassel', [0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75], 0.3, 2, 0.45)
      hits('taiko', [0.75, 2, 2.75], 0.35, 2, -0.25)
      break
    }
    case 'sternwarte': {
      if (i % 2 === 0) { pad(-12, 0.3, 8); pad(0, 0.1, 8) }
      for (let k = 0; k < 8; k++) n('bass', k / 2, c0 - 24, 0.45, k % 2 ? 0.2 : 0.36)
      const arp = [c0, c2, c1 + 12, c2 + 12, c1 + 12, c2]
      const step = part === 2 ? 0.5 : 2 / 3
      for (let k = 0; k * step < 4; k++) n('glocke', k * step, arp[(k + (part % 2) * 2) % arp.length] + 12, 1, 0.15, 0, k % 2 ? 0.55 : -0.55)
      if (part === 1 || part === 3) melody('glocke', s.a, 12, 0.34, 0.1)
      if (part === 2) melody('floete', s.b, 0, 0.27, -0.15)
      if (part === 3 && i >= 4) melody('floete', s.a, -12, 0.2, -0.2)
      hits('taiko', [0], 0.35, 0)
      hits('taiko', [2, 2.75], 0.4, 1)
      hits('rassel', [0.5, 1.5, 2.5, 3.5], 0.25, 1, 0.3)
      hits('holz', [1, 2.5, 3], 0.22, 2, -0.45)
      hits('taiko', fill ? [3, 3.25, 3.5, 3.75] : [1.5, 3.5], 0.3, 2)
      if (bar % 16 === 0) n('becken', 0, 0, 4, 0.18)
      break
    }
    case 'boss': {
      const riff = [0, 0, 12, 0, 0, 1, 0, fill ? 6 : 12]
      riff.forEach((x, k) => n('bass', k / 2, c0 - 12 + x, 0.4, k % 2 ? 0.34 : 0.5))
      for (const b of part % 2 ? [0, 1.5, 3] : [0, 2.5]) for (const m of [c0, c2]) n('blech', b, m, 0.75, 0.26, 0, m === c0 ? -0.3 : 0.3)
      pad(0, 0.11)
      if (part === 1 || part === 3) melody('blech', s.a, 0, 0.36, 0)
      if (part === 2) melody('floete', s.b, 0, 0.34, 0.15)
      if (part === 3) melody('floete', s.a, 12, 0.2, -0.25)
      hits('taiko', [0, 0.75, 2, 2.5], 0.65, 0)
      hits('holz', [1, 3], 0.4, 0, 0.35)
      hits('taiko', fill ? [3, 3.25, 3.5, 3.75] : [1.5, 3.5, 3.75], 0.5, 1, -0.3)
      hits('rassel', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.35, 1, -0.45)
      hits('rassel', [0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75], 0.3, 2, 0.45)
      hits('taiko', [1.25, 2.25], 0.4, 2, 0.3)
      if (bar % 8 === 0) n('becken', 0, 0, 4, 0.25)
      break
    }
    case 'lager': {
      const pat = [c0 - 12, c2 - 12, c0, c1, c2, c1, c0, c2 - 12]
      pat.forEach((m, k) => {
        // hin und wieder eine Note weglassen: atmet
        if (!((i * 3 + k + part + round) % 11 === 0 && k)) n('zupf', k / 2, m + (part === 2 && k === 4 ? 12 : 0), 2, k ? 0.24 : 0.4, 0, -0.2)
      })
      pad(0, 0.11)
      n('bass', 0, c0 - 12, 3, 0.25)
      if (part === 1) melody('zupf', s.a, 0, 0.42, 0.3)
      if (part === 2) melody('floete', s.b, 0, 0.22, 0.2)
      if (part === 3) melody('floete', s.a, 0, 0.2, 0.2)
      if (part === 3 && i % 2 === 0) n('glocke', 2, c2 + 24, 1, 0.07, 0, 0.5)
      hits('holz', [2], 0.12, 1, 0.3)
      hits('rassel', [1, 3], 0.15, 2, -0.3)
      break
    }
    case 'titel': {
      pad(-12, 0.24); pad(0, part ? 0.13 : 0.08)
      const pat = [c0, c2, c0 + 12, c1 + 12, c2 + 12, c1 + 12, c0 + 12, c2]
      pat.forEach((m, k) => n('zupf', k / 2, m, 1.5, k ? 0.2 : 0.32, 0, -0.35))
      n('bass', 0, c0 - 12 - (c0 > 55 ? 12 : 0), 3.5, 0.4)
      if (part === 1 || part === 3) melody('floete', s.a, 0, 0.36, 0.15)
      if (part === 2) melody('floete', s.b, 0, 0.36, 0.15)
      if (part === 0 && i % 2 === 0) melody('glocke', s.a, 12, 0.16, 0.4)
      if (part === 3) melody('glocke', s.a, 12, 0.11, -0.4)
      if (part >= 2) hits('taiko', [0], 0.3, 0)
      if (part === 3) hits('taiko', fill ? [2, 3, 3.5] : [2.5], 0.25, 0)
      if (bar === 16) n('becken', 0, 0, 4, 0.14)
      break
    }
    case 'nacht': {
      for (let k = 0; k < 16; k++) n('bass', k / 4, c0 - 12 + (k === 14 && i % 2 ? 12 : 0), 0.22, k % 4 === 0 ? 0.42 : k % 2 ? 0.14 : 0.22)
      pad(0, 0.17)
      if (i % 2 === 0) n('flaeche', 0, c0 - 12, 8, 0.2)
      const fig = [c2, c1 + 12, c0 + 12, c2]
      for (let k = 0; k < 8; k++) if ((k * 5 + part) % 8 < 4) n('zupf', k / 2, fig[k % 4], 0.6, 0.2, 0, k % 2 ? 0.5 : -0.5)
      if (part === 1 || part === 3) melody('glocke', s.a, 12, 0.18, 0.2)
      if (part === 2) melody('floete', s.b, 0, 0.28, -0.1)
      hits('taiko', [0, 2], 0.45, 0)
      hits('holz', [1, 3], 0.25, 0, 0.3)
      hits('taiko', fill ? [1.5, 3, 3.25, 3.5, 3.75] : [1.75, 3.5], 0.45, 1)
      hits('rassel', [0.5, 1.5, 2.5, 3.5], 0.35, 1, -0.3)
      hits('rassel', [0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75], 0.25, 2, 0.45)
      hits('taiko', [0.75, 2.75], 0.35, 2, -0.3)
      break
    }
  }
  return out
}

/** Mischverhältnis: tiefe Instrumente zurück, Melodieträger nach vorn (auch auf kleinen Lautsprechern hörbar) */
const MIX: Record<Instr, number> = {
  zupf: 2, floete: 1.6, glocke: 1.7, flaeche: 1.5, bass: 0.55, blech: 1.4, taiko: 0.55, holz: 1.5, rassel: 1.5, becken: 1,
}

/** Spielt ein Stück: eigene Lautstärke zum Überblenden, je Schicht ein Regler */
export class MusicPlayer {
  readonly out: GainNode
  private layers: GainNode[]
  private bar = 0
  private barAt: number
  private intensity: number

  constructor(
    private ctx: BaseAudioContext,
    readonly track: Playing,
    private sample: (i: Instr, root: number) => { buf: AudioBuffer; freq: number } | undefined,
    dest: AudioNode,
    intensity: number,
    fade = 2.5,
  ) {
    const t = ctx.currentTime
    this.intensity = intensity
    this.barAt = t + 0.06
    this.out = ctx.createGain()
    this.out.gain.setValueAtTime(0, t)
    this.out.gain.linearRampToValueAtTime(1, t + fade)
    this.out.connect(dest)
    this.layers = LAYER_AT.map(at => {
      const g = ctx.createGain()
      g.gain.value = intensity >= at ? 1 : 0
      g.connect(this.out)
      return g
    })
  }

  setIntensity(v: number): void {
    this.intensity = v
    const t = this.ctx.currentTime
    this.layers.forEach((g, k) => g.gain.setTargetAtTime(v >= LAYER_AT[k] ? 1 : 0, t, 0.6))
  }

  /** Alle Takte planen, die vor `until` beginnen */
  scheduleUntil(until: number): void {
    const beat = 60 / SONGS[this.track].bpm
    // nach Aussetzern (Tab im Hintergrund) nicht alles nachholen
    if (this.barAt < this.ctx.currentTime - 0.5) this.barAt = this.ctx.currentTime + 0.05
    while (this.barAt < until) {
      for (const note of compose(this.track, this.bar)) {
        if (this.intensity >= LAYER_AT[note.layer]) this.play(note, this.barAt + note.beat * beat, note.dur * beat)
      }
      this.barAt += 4 * beat
      this.bar++
    }
  }

  private play(n: Note, at: number, dur: number): void {
    const roots = ROOTS[n.instr]
    let root = roots[0]
    for (const r of roots) if (Math.abs(r - n.midi) < Math.abs(root - n.midi)) root = r
    const s = this.sample(n.instr, root)
    if (!s) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = s.buf
    if (s.freq) src.playbackRate.value = mtof(n.midi) / s.freq
    // Menschliches Schwanken
    const t = Math.max(ctx.currentTime, at + Math.random() * 0.008)
    const g = ctx.createGain()
    const vel = n.vel * MIX[n.instr] * (0.92 + Math.random() * 0.16)
    g.gain.setValueAtTime(vel, t)
    const held = n.instr === 'floete' || n.instr === 'flaeche' || n.instr === 'bass' || n.instr === 'blech'
    let end = t + s.buf.duration / src.playbackRate.value
    if (held) {
      const rel = n.instr === 'flaeche' ? 1.2 : n.instr === 'floete' ? 0.18 : 0.08
      g.gain.setValueAtTime(vel, t + dur)
      g.gain.linearRampToValueAtTime(0, t + dur + rel)
      end = Math.min(end, t + dur + rel)
    }
    src.connect(g)
    if (n.pan) {
      const p = ctx.createStereoPanner()
      p.pan.value = n.pan
      g.connect(p)
      p.connect(this.layers[n.layer])
    } else g.connect(this.layers[n.layer])
    src.start(t)
    src.stop(end + 0.02)
  }

  stop(fade = 2.5): void {
    const t = this.ctx.currentTime
    this.out.gain.cancelScheduledValues(t)
    this.out.gain.setValueAtTime(this.out.gain.value, t)
    this.out.gain.linearRampToValueAtTime(0, t + fade)
  }
}
