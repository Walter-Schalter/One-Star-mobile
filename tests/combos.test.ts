import { describe, expect, it } from 'vitest'
import { testBuild } from '../src/meta/build'
import { probeRoom } from '../src/sim/floors'
import type { ComboId, Input, SkillId } from '../src/sim/types'
import { DT, World } from '../src/sim/world'

/** Wirkt zwei Fähigkeiten nacheinander auf dieselbe Gruppe. */
function duo(a: SkillId, b: SkillId, wait: number, target = { dx: 5, dz: 0 }, power = 1): { w: World; kills: number } {
  const { grid, spec } = probeRoom(2)
  spec.alive = [0, 0]
  const w = new World(grid, testBuild({ slots: [a, b, null, null], power, maxHp: 1e6 }), spec, 2)
  const x = w.hero.x + target.dx, z = w.hero.z + target.dz
  for (let i = 0; i < 24; i++) w.spawn('huscher', x + Math.cos(i) * 2.5, z + Math.sin(i) * 2.5)
  const step = (cast: number, s: number) => { for (let t = 0; t < s; t += DT) { w.step({ mx: 0, mz: 0, ax: x, az: z, dodge: false, cast: [cast === 0 && t === 0, cast === 1 && t === 0, false, false] } as Input) } }
  step(-1, 0.6); step(0, wait); step(1, 2.5)
  return { w, kills: w.kills }
}
const cases: [ComboId, SkillId, SkillId, number][] = [
  ['implosionsbrand', 'sog', 'feuerball', 0.8], ['thermoschock', 'frostwoge', 'feuerball', 0.3], ['zersplittern', 'frostwoge', 'klingenwirbel', 0.4],
  ['klingensturm', 'sog', 'klingenwirbel', 0.6], ['raumfaltung', 'sog', 'phasensprung', 0.8], ['eiskern', 'sog', 'frostwoge', 0.8], ['supernova', 'sternenschlund', 'sonnensturz', 0.8],
]
describe('Kombos', () => {
  it.each(cases)('%s entsteht aus %s und %s', (id, a, b, wait) => {
    const { w } = duo(a, b, wait, id === 'klingensturm' ? { dx: 3, dz: 0 } : undefined)
    expect(w.combosSeen[id] ?? 0).toBeGreaterThan(0)
  })
  it('mauerknall: Donnerstoß gegen eine Mauer', () => {
    const { grid, spec } = probeRoom(2); spec.alive = [0, 0]
    const w = new World(grid, testBuild({ slots: ['donnerstoss', null, null, null], maxHp: 1e6 }), spec, 2)
    // Mauer bei Zelle z = 6, Gegner davor
    w.hero.x = 23; w.hero.z = 20
    for (let i = 0; i < 6; i++) w.spawn('huscher', 22 + i * 0.4, 17)
    for (let i = 0; i < 40; i++) w.step({ mx: 0, mz: 0, ax: 23, az: 10, dodge: false, cast: [false, false, false, false] })
    for (let i = 0; i < 60; i++) w.step({ mx: 0, mz: 0, ax: 23, az: 10, dodge: false, cast: [i === 0, false, false, false] })
    expect(w.combosSeen.mauerknall ?? 0).toBeGreaterThan(0)
  })
  it('Kombos lohnen sich: gemeinsam mehr Schaden als beide einzeln', () => {
    const total = (w: World) => { let s = 0; for (const e of w.events) if (e.e === 'hit') s += e.dmg; return s }
    const both = total(duo('sog', 'feuerball', 0.8).w), a = total(duo('sog', 'sog', 0.8).w), b = total(duo('feuerball', 'feuerball', 0.8).w)
    expect(both).toBeGreaterThan(a + b)
  })
})
