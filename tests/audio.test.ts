import { describe, expect, it } from 'vitest'
import { GameAudio, ladder } from '../src/audio/audio.ts'
import { BARS, ROOTS, compose, type Note } from '../src/audio/music.ts'
import { SFX, SR, impulse, instrument, type Instr } from '../src/audio/synth.ts'

function check(name: string, d: Float32Array): void {
  let max = 0, sum = 0, sq = 0, finite = true
  for (const v of d) { if (!Number.isFinite(v)) finite = false; max = Math.max(max, Math.abs(v)); sum += v; sq += v * v }
  expect(finite, name).toBe(true)
  expect(max, name).toBeLessThanOrEqual(1)
  expect(Math.sqrt(sq / d.length), name).toBeGreaterThan(0.01)
  expect(Math.abs(sum / d.length), name).toBeLessThan(0.02)
  expect(Math.abs(d[0]), name).toBeLessThan(0.01)
  expect(Math.abs(d[d.length - 1]), name).toBeLessThan(0.01)
}

describe('Klänge', () => {
  it('alle Effekte sind endlich, hörbar, unter 1 und ohne Sprung an den Rändern', () => {
    for (const [name, make] of Object.entries(SFX)) {
      const d = make()
      check(name, d)
      expect(d.length / SR, name).toBeLessThan(3)
    }
  })
  it('alle Instrumente', () => {
    for (const [i, roots] of Object.entries(ROOTS) as [Instr, number[]][]) for (const r of roots) check(i + r, instrument(i, r).data)
  })
  it('Nachhall-Antwort ist endlich und klingt aus', () => {
    for (const ch of impulse(2.2)) { expect(ch.every(Number.isFinite)).toBe(true); expect(Math.abs(ch[ch.length - 1])).toBeLessThan(0.001) }
  })
})

describe('Musik', () => {
  for (const t of ['titel', 'lager', 'garten', 'sternwarte', 'boss', 'nacht'] as const) {
    it(t, () => {
      const bars: Note[][] = Array.from({ length: BARS }, (_, b) => compose(t, b))
      for (const n of bars.flat()) {
        expect(n.beat).toBeGreaterThanOrEqual(0)
        expect(n.beat).toBeLessThan(4)
        expect(n.dur).toBeGreaterThan(0)
        expect(n.vel).toBeGreaterThan(0)
        expect(n.vel).toBeLessThanOrEqual(1)
        if (ROOTS[n.instr][0]) { expect(n.midi).toBeGreaterThan(20); expect(n.midi).toBeLessThan(100) }
      }
      // Variation: deutlich mehr als eine Schleife aus wenigen Takten
      expect(new Set(bars.map(b => JSON.stringify(b))).size).toBeGreaterThan(20)
    })
  }
})

describe('GameAudio ohne AudioContext', () => {
  it('wirft nie', () => {
    const a = new GameAudio()
    expect(() => {
      a.music('garten'); a.unlock(); a.intensity(1); a.setVolumes({ master: 0.5 }); a.ui('klick')
      a.handle({ e: 'heroDeath' }, 0, 0); a.suspend(); a.resume(); a.music('stille')
    }).not.toThrow()
  })
  it('blockierter Kontext wirft nie', () => {
    const g = globalThis as { AudioContext?: unknown }
    g.AudioContext = class { constructor() { throw new Error('blockiert') } }
    try { expect(() => { const a = new GameAudio(); a.unlock(); a.ui('klick') }).not.toThrow() } finally { delete g.AudioContext }
  })
})

describe('Funken-Leiter', () => {
  it('steigt', () => { for (let i = 1; i < 16; i++) expect(ladder(i)).toBeGreaterThan(ladder(i - 1)) })
})
