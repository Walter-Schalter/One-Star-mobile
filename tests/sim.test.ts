import { describe, expect, it } from 'vitest'
import { makeBot, think } from '../src/bot/bot'
import { testBuild } from '../src/meta/build'
import { CELL, DECO, FLOOR, PILLAR, VOID, WALL } from '../src/sim/grid'
import { probeRoom } from '../src/sim/floors'
import type { Input, SkillId } from '../src/sim/types'
import { DT, World } from '../src/sim/world'

const idle = (o: Partial<Input> = {}): Input => ({ mx: 0, mz: 0, ax: 0, az: 0, dodge: false, cast: [false, false, false, false], ...o })
function quiet(build = testBuild(), seed = 1) {
  const { grid, spec } = probeRoom(seed)
  spec.alive = [0, 0]
  return new World(grid, build, spec, seed)
}
const SOLID = [WALL, PILLAR, DECO]
const run = (w: World, s: number, i = idle()) => { for (let t = 0; t < s; t += DT) w.step(i) }

describe('Spiellogik', () => {
  it('Held bleibt auf dem Turm und läuft nicht durch Mauern', () => {
    const w = quiet()
    for (const [mx, mz] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7]]) {
      run(w, 6, idle({ mx, mz }))
      expect(w.grid.walkable(w.hero.x, w.hero.z)).toBe(true)
    }
  })
  it('normale Schläge gehen automatisch', () => {
    const w = quiet()
    const e = w.spawn('huscher', w.hero.x + 1.5, w.hero.z)!
    run(w, 2)
    expect(e.dead).toBe(true)
  })
  it('Feuerball bricht ohne Knoten keine Mauer, mit Knoten schon', () => {
    for (const has of [false, true]) {
      const w = quiet(testBuild({ nodes: new Set(has ? ['fb1', 'fb3'] : []) }))
      const before = w.grid.cells.filter((c) => SOLID.includes(c)).length
      const cast: Input['cast'] = [true, false, false, false]
      run(w, 2, idle({ ax: 9 * CELL, az: 6.5 * CELL, cast }))
      const after = w.grid.cells.filter((c) => SOLID.includes(c)).length
      expect(after < before).toBe(has)
    }
  })
  it('jede Ultimate reißt Mauern ein und hinterlässt etwas Bleibendes', () => {
    const rest: Record<string, string> = { sonnensturz: 'lava', sternenschlund: 'loch', himmelsschnitt: 'riss' }
    for (const s of Object.keys(rest) as SkillId[]) {
      const w = quiet(testBuild({ slots: [s, null, null, null] }))
      const before = w.grid.cells.filter((c) => c === WALL).length
      const i = idle({ ax: w.hero.x - 8, az: w.hero.z - 8 })
      w.step({ ...i, cast: [true, false, false, false] })
      run(w, 8, i)
      expect(w.grid.cells.filter((c) => c === WALL).length).toBeLessThan(before)
      expect(w.fields.some((f) => f.kind === rest[s] && f.life === Infinity)).toBe(true)
    }
  })
  it('Sog plus Feuer löst Implosionsbrand aus und trifft das ganze Knäuel', () => {
    const w = quiet()
    const x = w.hero.x + 7, z = w.hero.z
    const pack = Array.from({ length: 20 }, (_, i) => w.spawn('huscher', x + Math.cos(i) * 3, z + Math.sin(i) * 3)!)
    run(w, 0.6)
    w.step(idle({ ax: x, az: z, cast: [false, false, true, false] }))
    run(w, 0.8, idle({ ax: x, az: z }))
    w.step(idle({ ax: x, az: z, cast: [true, false, false, false] }))
    run(w, 1, idle({ ax: x, az: z }))
    expect(w.combosSeen.implosionsbrand).toBeGreaterThan(0)
    expect(pack.filter((e) => !e.dead).length).toBe(0)
  })
  it('Gegner stürzen durch die offene Seite vom Turm, Beute landet auf dem Boden', () => {
    const w = quiet()
    const e = w.spawn('huscher', 14.5 * CELL, 21 * CELL)!
    run(w, 0.6)
    e.kz = 30
    run(w, 2)
    expect(e.dead).toBe(true)
    for (const p of w.pickups) expect(w.grid.atPos(p.x, p.z)).toBe(FLOOR)
    expect(w.grid.atPos(14.5 * CELL, 23 * CELL)).toBe(VOID)
  })
  it('Bot räumt den Raum in verschiedenen Zufallswelten, ohne NaN', () => {
    const res: string[] = []
    let wins = 0
    for (let seed = 1; seed <= 6; seed++) {
      const { grid, spec } = probeRoom(seed)
      const w = new World(grid, testBuild(), spec, seed), b = makeBot(0.6)
      let peak = 0
      while (w.time < 600 && !w.left && !w.hero.dead) { w.step(think(b, w, DT, () => w.rng.next())); w.events.length = 0; peak = Math.max(peak, w.enemies.length) }
      expect(Number.isFinite(w.hero.x + w.hero.z + w.hero.hp)).toBe(true)
      for (const e of w.enemies) expect(Number.isFinite(e.x + e.z + e.hp)).toBe(true)
      if (w.left) wins++
      res.push(`Seed ${seed}: ${w.left ? 'geschafft' : w.hero.dead ? 'tot' : 'hängt'} nach ${w.time.toFixed(0)} s, ${w.kills} Kills, max ${peak} Gegner, Kombos ${Object.keys(w.combosSeen).join('/')}`)
    }
    console.log(res.join('\n'))
    expect(wins).toBeGreaterThanOrEqual(3)
  }, 120000)
  it('Logik bleibt mit 300 Gegnern schnell', () => {
    const { grid, spec } = probeRoom(3)
    spec.alive = [300, 300]; spec.objective.need = 1e9
    const w = new World(grid, testBuild({ maxHp: 1e9 }), spec, 3), b = makeBot()
    run(w, 8)
    w.events.length = 0
    const t0 = performance.now()
    for (let i = 0; i < 600; i++) { w.step(think(b, w, DT, () => w.rng.next())); w.events.length = 0 }
    const ms = (performance.now() - t0) / 600
    console.log(`Logik je Schritt mit ${w.enemies.length} Gegnern: ${ms.toFixed(2)} ms`)
    expect(ms).toBeLessThan(6)
  }, 60000)
})
