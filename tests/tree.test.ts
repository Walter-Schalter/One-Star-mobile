import { describe, expect, it } from 'vitest'
import { SKILLS } from '../src/data/skills'
import { NODE, SEALED, TREE } from '../src/data/tree'
import { testBuild } from '../src/meta/build'
import { newSave } from '../src/meta/save'
import { Session } from '../src/meta/session'
import { probeRoom } from '../src/sim/floors'
import type { Input, SkillId } from '../src/sim/types'
import { DT, World } from '../src/sim/world'

const SKILL_OF: Record<string, SkillId> = { fb: 'feuerball', fr: 'frostwoge', so: 'sonnensturz', sg: 'sog', ph: 'phasensprung', ss: 'sternenschlund', kw: 'klingenwirbel', ds: 'donnerstoss', hs: 'himmelsschnitt' }

/** Festes Drehbuch in einem Raum voller Gegner. Liefert einen Fingerabdruck des Verlaufs. */
function play(node: string, on: boolean): string { return script(node, on, 4) + script(node, on, 1) }
function script(node: string, on: boolean, hp: number): string {
  const need: string[] = []
  const add = (id: string) => { for (const r of NODE[id].req.slice(0, 1)) { add(r); need.push(r) } }
  add(node)
  const main = SKILL_OF[node.slice(0, 2)] ?? 'sog'
  const slots: SkillId[] = [main, main === 'sog' ? 'feuerball' : 'sog', main === 'sonnensturz' ? 'feuerball' : 'sonnensturz', main === 'frostwoge' ? 'donnerstoss' : 'frostwoge']
  if (node.startsWith('px')) slots.splice(0, 4, 'frostwoge', 'feuerball', 'sonnensturz', 'sog')
  const { grid, spec } = probeRoom(4)
  spec.alive = [70, 90]; spec.objective.need = 1e9; spec.hpScale = hp
  // Säulen rund um den Helden, damit auch Wandknoten zum Zug kommen
  for (let i = 0; i < 12; i++) grid.set(Math.round(14 + Math.cos(i * 0.52) * 4), Math.round(12 + Math.sin(i * 0.52) * 4), i % 3 ? 2 : 0)
  const hard = node === 'px1'
  const w = new World(grid, testBuild({ slots, nodes: new Set(on ? [...need, node] : need), maxHp: hard ? 5 : 4000, power: hard ? 1 : 10 }), spec, 4)
  const seen: Record<string, number> = {}
  let slow = 0
  for (let t = 0; t < 45 / DT; t++) {
    const a = t * 0.013, s = t % 180
    const i: Input = { mx: Math.cos(a), mz: Math.sin(a * 0.7), ax: w.hero.x + Math.cos(a * 1.7) * 7, az: w.hero.z + Math.sin(a * 1.7) * 7, dodge: t % 90 === 0 || t % 90 === 30, cast: [s === 40 || s === 55, s === 10, s === 90, s === 130] }
    w.step(i)
    if (w.slow > 0) slow++
    for (const e of w.events) { const k = e.e + ('element' in e ? e.element : ''); seen[k] = (seen[k] ?? 0) + 1 }
    w.events.length = 0
  }
  return JSON.stringify([seen, w.kills, slow, w.fields.length, Math.round(w.hero.x * 100), w.hero.dead])
}

describe('Skilltree', () => {
  it('hat genug Knoten, die das Verhalten ändern, und drei versiegelte Äste', () => {
    expect(TREE.length).toBeGreaterThanOrEqual(45)
    expect(TREE.filter((t) => t.verhalten).length).toBeGreaterThanOrEqual(30)
    expect(Object.keys(SEALED).length).toBe(3)
    expect(new Set(TREE.map((t) => t.id)).size).toBe(TREE.length)
    for (const t of TREE) for (const r of t.req) expect(NODE[r]?.branch).toBe(t.branch)
    for (const s in SKILLS) expect(TREE.filter((t) => t.branch === s).length).toBeGreaterThanOrEqual(3)
  })
  it.each(TREE.filter((t) => t.verhalten).map((t) => [t.id, t.name]))('Knoten %s (%s) verändert den Spielverlauf', (id) => {
    expect(play(id, true)).not.toBe(play(id, false))
  }, 30000)
  it('gleiches Drehbuch ohne Änderung ergibt denselben Verlauf (Test ist aussagekräftig)', () => {
    expect(play('fb1', true)).toBe(play('fb1', true))
  })
  it('Lernen kostet Punkte, verlangt Vorgänger und Schlüssel, Ausschalten verliert nichts', () => {
    const s = newSave(); s.level = 4
    const q = new Session(s); q.startFloor(1, 1)
    expect(q.learn('fb2')).toBe(false)
    expect(q.learn('px1')).toBe(false)
    expect(q.learn('fb1')).toBe(true)
    expect(q.learn('fb2')).toBe(true)
    q.toggle('fb1')
    expect(q.world.has('fb1')).toBe(false)
    expect('fb1' in s.nodes).toBe(true)
    s.keys.push('schluessel_glut')
    expect(q.learn('px1')).toBe(true)
    expect(q.points()).toBe(0)
    expect(q.learn('fb5')).toBe(false)
  })
})
