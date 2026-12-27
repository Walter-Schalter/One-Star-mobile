// Jeder Knoten tut genau das, was sein Text sagt: immer mit/ohne Knoten im gestellten Aufbau.
import { describe, expect, it } from 'vitest'
import { COMPANIONS } from '../src/data/companions'
import { TREE } from '../src/data/tree'
import { computeBuild, testBuild } from '../src/meta/build'
import { newSave } from '../src/meta/save'
import { FLOOR, PILLAR, VOID, WALL, type CellType } from '../src/sim/grid'
import { probeRoom } from '../src/sim/floors'
import type { Build, CompanionId, Enemy, EnemyKind, GameEvent, Input, SkillId } from '../src/sim/types'
import { DT, World, segDist } from '../src/sim/world'

/** Leere Halle, Held in (29,25), ohne Nachschub, Autoangriff aus. */
function arena(node: string | string[] = [], over: Partial<Build> = {}, attack = false): World {
  const { grid, spec } = probeRoom(2)
  for (let z = 3; z < grid.h - 3; z++) for (let x = 3; x < grid.w - 3; x++) grid.set(x, z, FLOOR)
  spec.alive = [0, 0]; spec.objective.need = 1e9
  const w = new World(grid, testBuild({ nodes: new Set([node].flat()), maxHp: 1000, crit: 0, slots: [null, null, null, null], ...over }), spec, 7)
  if (!attack) w.hero.attackCd = 1e9
  return w
}
const skill = (id: SkillId, node: string | string[] = [], over: Partial<Build> = {}) => arena(node, { slots: [id, null, null, null], ...over })
const mate = (id: CompanionId, node?: string): World => arena([], { companions: [{ id, level: 1, nodes: new Set(node ? [node] : []) }] })
/** Gegner relativ zum Helden; steht still und stirbt nicht, wenn nichts anderes verlangt wird. */
function foe(w: World, dx: number, dz: number, o: Partial<Enemy> = {}, kind: EnemyKind = 'huscher'): Enemy {
  const e = w.spawn(kind, w.hero.x + dx, w.hero.z + dz)!
  Object.assign(e, { spawn: 1, stun: 1e9, hp: 1e9, maxHp: 1e9 }, o)
  return e
}
const lost = (e: Enemy) => 1e9 - e.hp
const inp = (w: World, o: Partial<Input> = {}): Input => ({ mx: 0, mz: 0, ax: w.hero.x + 8, az: w.hero.z, dodge: false, cast: [false, false, false, false], ...o })
/** Läuft t Sekunden; sammelt alle Ereignisse. */
function run(w: World, t: number, o: Partial<Input> = {}, each?: () => void): GameEvent[] {
  const ev: GameEvent[] = []
  const i = inp(w, o)
  for (let n = Math.max(1, Math.round(t / DT)); n > 0; n--) { w.step(i); ev.push(...w.events.splice(0)); each?.() }
  return ev
}
/** Wirkt Slot 0 auf einen Punkt relativ zum Helden und lässt weiterlaufen. */
function cast(w: World, t: number, dx = 8, dz = 0): GameEvent[] {
  const ax = w.hero.x + dx, az = w.hero.z + dz
  const first = run(w, DT, { ax, az, cast: [true, false, false, false] })
  return [...first, ...run(w, t, { ax, az })]
}
const count = <K extends GameEvent['e']>(ev: GameEvent[], k: K, f: (e: Extract<GameEvent, { e: K }>) => boolean = () => true) =>
  ev.filter((e) => e.e === k && f(e as Extract<GameEvent, { e: K }>)).length
const shots = (w: World, kind: string) => w.projectiles.filter((p) => p.kind === kind).length
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const cell = (w: World, dx: number, dz: number, t: CellType) => { const cx = Math.floor((w.hero.x + dx) / 2), cz = Math.floor((w.hero.z + dz) / 2); w.grid.set(cx, cz, t); return () => w.grid.at(cx, cz) }
/** Führt denselben Aufbau ohne und mit Knoten aus. */
const vs = <T>(f: (on: boolean) => T): [T, T] => [f(false), f(true)]
const on = (b: boolean, id: string) => (b ? [id] : [])

const hero: Record<string, () => void> = {
  fb1: () => { const [a, b] = vs((k) => { const w = skill('feuerball', on(k, 'fb1')); foe(w, 8, 0); const s = foe(w, 8, 3.3); cast(w, 1); return lost(s) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  fb2: () => {
    const [a, b] = vs((k) => {
      const w = skill('feuerball', on(k, 'fb2')); foe(w, 8, 0); const s = foe(w, 8, 3); const c = { x: w.hero.x + 7.5, z: w.hero.z }
      let d = 0; const i = inp(w, { cast: [true, false, false, false] })
      for (let n = 0; n < 90 && !d; n++) { const before = dist(s, c); w.step(i); i.cast = [false, false, false, false]; if (w.events.splice(0).some((e) => e.e === 'explosion')) d = before }
      return d
    })
    expect(b).toBeLessThan(a - 1)
  },
  fb3: () => { for (const t of [WALL, PILLAR] as CellType[]) { const [a, b] = vs((k) => { const w = skill('feuerball', on(k, 'fb3')); const at = cell(w, 7, 0, t); cast(w, 1.2); return at() }); expect(a).toBe(t); expect(b).toBe(FLOOR) } },
  fb4: () => {
    const [a, b] = vs((k) => {
      const w = skill('feuerball', on(k, 'fb4')); foe(w, 8, 0); const c = { x: w.hero.x + 7.5, z: w.hero.z }
      let n = 0; const i = inp(w, { cast: [true, false, false, false] })
      for (let t = 0; t < 120; t++) { w.step(i); i.cast = [false, false, false, false]; n = Math.max(n, shots(w, 'truemmer')) }
      return { n, weit: w.fields.filter((f) => f.kind === 'feuer' && dist(f, c) > 2.5).length }
    })
    expect(a).toEqual({ n: 0, weit: 0 }); expect(b.n).toBe(4); expect(b.weit).toBeGreaterThan(1)
  },
  fb5: () => { const [a, b] = vs((k) => { const w = skill('feuerball', on(k, 'fb5')); cast(w, 0.1); return shots(w, 'feuerball') }); expect([a, b]).toEqual([1, 3]) },
  fb6: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'fb6')); const e = foe(w, 8, 0, { burn: 3 }), s = foe(w, 9.5, 0); run(w, DT); w.kill(e, 'klinge', 0, 0); run(w, 0.3); return { d: lost(s) > 0, b: s.burn > 0 } }); expect(a).toEqual({ d: false, b: false }); expect(b).toEqual({ d: true, b: true }) },

  fr1: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'fr1')); const e = foe(w, 8, 0, { frozen: 5 }); run(w, DT); w.kill(e, 'blitz', 0, 0); return shots(w, 'splitter') }); expect(a).toBe(0); expect(b).toBeGreaterThanOrEqual(4) },
  fr2: () => {
    const [a, b] = vs((k) => {
      const w = skill('frostwoge', on(k, 'fr2')); cast(w, 0.3)
      const e = foe(w, -4, -3); run(w, DT); const x = e.x; e.kx = 15; run(w, 1.5); const rutsch = e.x - x
      const h = w.hero.x; run(w, 0.5, { mx: -1 }); return { rutsch, lauf: h - w.hero.x }
    })
    expect(b.rutsch).toBeGreaterThan(a.rutsch * 1.5); expect(b.lauf).toBeGreaterThan(a.lauf * 1.2)
  },
  fr3: () => { const [a, b] = vs((k) => { const w = skill('frostwoge', on(k, 'fr3')); foe(w, 6, 0); const s = foe(w, 9, 0); const ev = cast(w, 1.5); return { r: count(ev, 'ring', (e) => e.element === 'frost' && e.r < 5), s: lost(s) > 0 } }); expect(a).toEqual({ r: 0, s: false }); expect(b.r).toBeGreaterThan(0); expect(b.s).toBe(true) },
  fr4: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'fr4')); const e = foe(w, 5, 0, { frozen: 5 }), s = foe(w, 8, 0.3); run(w, DT); const x = s.x; e.kx = 20; run(w, 0.8); return { d: lost(s) > 0, x: s.x - x } }); expect(a.d).toBe(false); expect(b.d).toBe(true); expect(b.x).toBeGreaterThan(a.x + 0.5) },
  fr5: () => {
    const go = (k: boolean, n: number) => { const w = skill('frostwoge', on(k, 'fr5')); for (let i = 0; i < n; i++) foe(w, Math.cos(i) * 4, Math.sin(i) * 4); cast(w, 0.2); return { schild: w.hero.shield > 0, halb: w.hero.cd[0] < 5 } }
    expect(go(false, 14)).toEqual({ schild: false, halb: false }); expect(go(true, 11)).toEqual({ schild: false, halb: false }); expect(go(true, 12)).toEqual({ schild: true, halb: true })
  },

  so1: () => { const [a, b] = vs((k) => count(cast(skill('sonnensturz', on(k, 'so1')), 2.5), 'meteor')); expect([a, b]).toEqual([1, 3]) },
  so2: () => { const [a, b] = vs((k) => { const w = skill('sonnensturz', on(k, 'so2')); cast(w, 1); const f = w.fields.find((q) => q.kind === 'lava')!, r = f.r; run(w, 6); return f.r - r }); expect(a).toBe(0); expect(b).toBeGreaterThan(1.5) },
  so3: () => { const [a, b] = vs((k) => { const w = skill('sonnensturz', on(k, 'so3')); cast(w, 1); foe(w, 8, 9); let n = 0; run(w, 4, {}, () => { n += shots(w, 'feuerball') }); return n }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },

  sg1: () => {
    const knall = (k: boolean, n: number) => { const w = skill('sog', on(k, 'sg1')); const e = foe(w, 8, 0); for (let i = 1; i < n; i++) foe(w, 8 + Math.cos(i), Math.sin(i)); return Math.max(0, ...cast(w, 3.5).map((q) => (q.e === 'hit' && q.id === e.id ? q.dmg : 0))) }
    expect(knall(true, 1)).toBeGreaterThan(knall(false, 1) * 2); expect(knall(true, 15)).toBeGreaterThan(knall(true, 1) * 1.3)
  },
  sg2: () => { const [a, b] = vs((k) => { const w = skill('sog', on(k, 'sg2')); const at = cell(w, 10, 0, WALL); foe(w, 8, 4.5); const ev = cast(w, 2); return { wand: at(), brocken: count(ev, 'hit', (e) => e.element === 'stein') } }); expect(a).toEqual({ wand: WALL, brocken: 0 }); expect(b.wand).toBe(FLOOR); expect(b.brocken).toBeGreaterThan(0) },
  sg3: () => { const [a, b] = vs((k) => { const w = skill('sog', on(k, 'sg3')); cast(w, 0.1); const f = w.fields.find((q) => q.kind === 'sog')!, z = f.z; run(w, 1, { ax: f.x, az: z + 8 }); return f.z - z }); expect(a).toBe(0); expect(b).toBeGreaterThan(5) },
  sg4: () => {
    const [a, b] = vs((k) => { const w = skill('sog', on(k, 'sg4')); cast(w, DT); const n = w.fields.length, r = w.fields[0].r; run(w, 1.8); return { n, danach: w.fields.length, gross: w.fields[0].r / r } })
    expect(a).toEqual({ n: 1, danach: 1, gross: 1 }); expect([b.n, b.danach]).toEqual([2, 1]); expect(b.gross).toBeGreaterThan(1.3)
  },
  sg5: () => {
    const [a, b] = vs((k) => { const w = skill('sog', on(k, 'sg5')); w.drop('splitter', w.hero.x + 13, w.hero.z, 1); const p = w.pickups[0]; cast(w, 2, 13); return w.pickups.includes(p) })
    expect([a, b]).toEqual([true, false])
    const [c, d] = vs((k) => { const w = arena(on(k, 'sg5')); let n = 0; for (let i = 0; i < 300; i++) { const e = foe(w, 8, 0, { held: 1 }, 'werfer'); w.kill(e, 'raum', 0, 0); n += w.pickups.splice(0).filter((p) => p.kind === 'leerenstaub').length } return n })
    expect(d).toBeGreaterThan(c * 1.5)
  },

  ph1: () => { const [a, b] = vs((k) => { const w = skill('phasensprung', on(k, 'ph1')); const e = foe(w, 5, 0); cast(w, 1, 10); return lost(e) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  ph2: () => { const [a, b] = vs((k) => { const w = skill('phasensprung', on(k, 'ph2')); let n = 0; for (const dz of [5, -5, 5]) { n += count(cast(w, 0.3, 0, dz), 'blink') } return n }); expect([a, b]).toEqual([1, 2]) },
  ph3: () => {
    const [a, b] = vs((k) => { const w = skill('phasensprung', on(k, 'ph3')); const x = w.hero.x; cast(w, DT, 10); const e = foe(w, -16, 0, { stun: 0 }); const d0 = e.x - x; run(w, 1.2); const nah = Math.abs(e.x - x) < Math.abs(d0); e.x = x; e.stun = 9; const hp = e.hp; run(w, 1); return { nah, abbild: w.fields.some((f) => f.kind === 'nachbild'), knall: e.hp < hp } })
    expect(a.knall).toBe(false); expect(b).toEqual({ nah: true, abbild: false, knall: true })
    const w = skill('phasensprung', 'ph3'); const sx = w.hero.x, sz = w.hero.z; cast(w, DT, 8); const e = foe(w, -8, 5, { stun: 0 }); run(w, 1); expect(dist(e, { x: sx, z: sz })).toBeLessThan(dist(e, w.hero))
  },
  ph4: () => { const [a, b] = vs((k) => { const w = skill('phasensprung', on(k, 'ph4')); const at = cell(w, 4, 0, WALL), x = w.hero.x; cast(w, 0.5, 9); return { durch: w.hero.x - x > 8, wand: at() } }); expect(a).toEqual({ durch: false, wand: WALL }); expect(b).toEqual({ durch: true, wand: FLOOR }) },
  ph5: () => { const [a, b] = vs((k) => { const w = skill('phasensprung', on(k, 'ph5')); cast(w, DT, 0, 3); const e = foe(w, 15, 0, { stun: 0 }); const x = e.x; run(w, 0.8); return x - e.x }); expect(b).toBeLessThan(a * 0.6) },

  ss1: () => { const [a, b] = vs((k) => { const w = skill('sternenschlund', on(k, 'ss1')); cast(w, DT); const f = w.fields.find((q) => q.kind === 'schlund')!, r = f.r; for (let i = 0; i < 20; i++) foe(w, 8 + Math.cos(i), Math.sin(i), { hp: 1, maxHp: 1 }); run(w, 1); return f.r - r }); expect(a).toBe(0); expect(b).toBeGreaterThan(0.5) },
  ss2: () => { const [a, b] = vs((k) => { const w = skill('sternenschlund', on(k, 'ss2')); cast(w, DT); const f = w.fields.find((q) => q.kind === 'schlund')!, z = f.z; foe(w, 8, 16); run(w, 2); return f.z - z }); expect(a).toBe(0); expect(b).toBeGreaterThan(4) },
  ss3: () => {
    const [a, b] = vs((k) => { const w = skill('sternenschlund', on(k, 'ss3')); cast(w, 0.1); const q = new Set<number>(); let n = 0; run(w, 5, {}, () => { const p = w.projectiles.filter((s) => s.kind === 'klinge'); n = Math.max(n, p.length); for (const s of p) q.add((s.vx > 0 ? 1 : 0) + (s.vz > 0 ? 2 : 0)) }); return { n, q: q.size } })
    expect(a).toEqual({ n: 0, q: 0 }); expect(b.n).toBeGreaterThan(20); expect(b.q).toBe(4)
  },

  kw1: () => { const [a, b] = vs((k) => { const w = skill('klingenwirbel', on(k, 'kw1')); cast(w, 0.1); const t = w.hero.whirl; w.kill(foe(w, 10, 0), 'klinge', 0, 0); return w.hero.whirl - t }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  kw2: () => { const [a, b] = vs((k) => { const w = skill('klingenwirbel', on(k, 'kw2')); cast(w, 0.4); return shots(w, 'klinge') }); expect(a).toBe(0); expect(b).toBeGreaterThan(2) },
  kw3: () => { const [a, b] = vs((k) => { const w = skill('klingenwirbel', on(k, 'kw3')); const e = foe(w, 6, 0); cast(w, 1); return dist(e, w.hero) }); expect(a).toBeCloseTo(6, 1); expect(b).toBeLessThan(4) },
  kw4: () => { const [a, b] = vs((k) => { const w = skill('klingenwirbel', on(k, 'kw4')); const at = cell(w, 2, 0, WALL); cast(w, 0.5); return at() }); expect([a, b]).toEqual([WALL, FLOOR]) },
  kw5: () => { const [a, b] = vs((k) => { const w = skill('klingenwirbel', on(k, 'kw5')); const e = foe(w, 6, 0); cast(w, 2.8); return dist(e, w.hero) }); expect(a).toBeCloseTo(6, 1); expect(b).toBeGreaterThan(8) },

  ds1: () => {
    const [a, b] = vs((k) => { const w = arena(on(k, 'ds1')); const at = cell(w, 4, 0, WALL); const e = foe(w, 2.4, 0), s = foe(w, 2.4, 2); run(w, DT); e.kx = 25; run(w, 0.3); return { wand: at(), knall: lost(s) > 0 } })
    expect(a).toEqual({ wand: WALL, knall: false }); expect(b).toEqual({ wand: FLOOR, knall: true })
  },
  ds2: () => { const [a, b] = vs((k) => { const w = skill('donnerstoss', on(k, 'ds2')); foe(w, 8, 0); foe(w, 12, 3); foe(w, 14, 7); return count(cast(w, 0.6), 'beam', (e) => e.element === 'blitz') }); expect(a).toBe(0); expect(b).toBeGreaterThanOrEqual(3) },
  ds3: () => {
    const go = (k: boolean, n: number) => { const w = skill('donnerstoss', on(k, 'ds3')); for (let i = 0; i < n; i++) foe(w, 4 + i, 0, { hp: 1, maxHp: 1 }); cast(w, 0.8); return w.hero.cd[0] < 0.3 }
    expect([go(false, 3), go(true, 2), go(true, 3)]).toEqual([false, false, true])
  },
  ds4: () => {
    const [a, b] = vs((k) => { const w = skill('donnerstoss', on(k, 'ds4')); const x = w.hero.x; cast(w, 0.8, 9.5); return w.hero.x - x })
    expect(b).toBeGreaterThan(a * 1.4)
    const hit = (d: number) => { const w = skill('donnerstoss', 'ds4'); const e = foe(w, d * 1.5 + 1.5, 0); return Math.max(0, ...cast(w, 0.8, d).map((q) => (q.e === 'hit' && q.id === e.id ? q.dmg : 0))) }
    expect(hit(9.5)).toBeGreaterThan(hit(4) * 1.3)
  },
  ds5: () => { const [a, b] = vs((k) => { const w = skill('donnerstoss', on(k, 'ds5')); const x = w.hero.x; const ev = cast(w, 1, 9.5); return count(ev, 'explosion', (e) => e.element === 'stein' && e.x < x + 9) }); expect(a).toBe(0); expect(b).toBeGreaterThan(2) },

  hs1: () => {
    const w = skill('himmelsschnitt', 'hs1'), m = { x: w.hero.x + 8, z: w.hero.z }; const e = foe(w, 8, 8)
    const s = cast(w, 0.6).flatMap((q) => (q.e === 'slash' && q.big ? [q] : []))
    expect(s.length).toBe(2); expect(segDist(m.x, m.z, s[1].x, s[1].z, s[1].x2, s[1].z2)).toBeLessThan(0.1); expect(Math.abs(s[1].x2 - s[1].x)).toBeLessThan(0.1); expect(lost(e)).toBeGreaterThan(0)
    const o = skill('himmelsschnitt'); const f = foe(o, 8, 8); cast(o, 0.6); expect(lost(f)).toBe(0)
  },
  hs2: () => { const [a, b] = vs((k) => { const w = skill('himmelsschnitt', on(k, 'hs2')); cast(w, 0.5); let n = 0; for (let i = 0; i < 3; i++) n += count(run(w, 2.4), 'explosion') ? 1 : 0; return n }); expect([a, b]).toEqual([0, 3]) },
  hs3: () => { const [a, b] = vs((k) => { const w = skill('himmelsschnitt', on(k, 'hs3')); const e = foe(w, -2, 15); cast(w, 2); return lost(e) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },

  kp1: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'kp1')); return count([...run(w, DT, { dodge: true }), ...run(w, 0.3), ...run(w, DT, { dodge: true }), ...run(w, 0.3)], 'dodge') }); expect([a, b]).toEqual([1, 2]) },
  kp2: () => {
    const [a, b] = vs((k) => { const w = arena(on(k, 'kp2')); w.hero.cd[0] = 5; w.telegraph({ shape: 'kreis', x: w.hero.x, z: w.hero.z, r: 3, dur: 0.1, dmg: 1 }); run(w, DT, { dodge: true }); return { slow: w.slow > 0, cd: w.hero.cd[0] } })
    expect(a.slow).toBe(false); expect(b.slow).toBe(true); expect(b.cd).toBeLessThan(a.cd - 1)
  },
  kp3: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'kp3')); const e = foe(w, 2, 0); run(w, DT); run(w, 0.3, { dodge: true }); return lost(e) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  kp4: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'kp4')); w.drop('funke', w.hero.x + 6.5, w.hero.z, 1); w.pickups[0].vx = w.pickups[0].vz = 0; run(w, 2); return w.pickups.length }); expect([a, b]).toEqual([1, 0]) },
  kp5: () => { const s = newSave(), a = computeBuild(s); s.nodes.kp5 = true; const b = computeBuild(s); expect(b.maxHp).toBeCloseTo(a.maxHp * 1.3); expect(b.power).toBeCloseTo(a.power * 1.2) },
  kp6: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'kp6')); w.hero.hp = 100; const e = foe(w, 8, 0, { frozen: 5 }); run(w, DT); w.hurt(e, 1, 'klinge'); return w.hero.hp - 100 }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },

  px1: () => {
    const die = (w: World) => { w.hero.iframes = 0; w.damageHero(1e6, w.hero.x + 1, w.hero.z); return run(w, 0.3) }
    const o = arena(); die(o); expect(o.hero.dead).toBe(true)
    const w = arena('px1'); const e = foe(w, 8, 0); const ev = die(w); expect(w.hero.dead).toBe(false); expect(count(ev, 'explosion', (q) => q.r >= 8)).toBe(1); expect(lost(e)).toBeGreaterThan(0)
    die(w); expect(w.hero.dead).toBe(true)
  },
  px2: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'px2')); const e = foe(w, 8, 0); run(w, 2); return lost(e) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  px3: () => {
    const [a, b] = vs((k) => { const w = arena(on(k, 'px3')); const e = foe(w, 8, 0, { frozen: 30 }); foe(w, 11, 0); run(w, DT); const blitze: number[] = []; let eis = false; for (let i = 0; i < 2; i++) { e.frozen = 30; w.hurt(e, 1, 'feuer'); eis = e.frozen > 0; blitze.push(count(w.events.splice(0), 'beam', (q) => q.element === 'blitz') > 0 ? 1 : 0); run(w, 1.5) } return { eis, blitze } })
    expect(a).toEqual({ eis: false, blitze: [0, 0] }); expect(b).toEqual({ eis: true, blitze: [1, 1] })
  },
  px4: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'px4')); foe(w, 8, 0, { burn: 3, burnDmg: 1 }); const s = foe(w, 9.5, 0); run(w, 1); return s.burn > 0 }); expect([a, b]).toEqual([false, true]) },
  lw1: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'lw1')); for (let i = 0; i < 100; i++) w.kill(foe(w, 8, 0), 'klinge', 0, 0); return w.fields.filter((f) => f.kind === 'sog').length }); expect(a).toBe(0); expect(b).toBeGreaterThan(0); expect(b).toBeLessThan(40) },
  lw2: () => { const [a, b] = vs((k) => { const w = skill('feuerball', on(k, 'lw2')); const n: number[] = []; for (let i = 0; i < 3; i++) { w.hero.cd[0] = 0; n.push(count(cast(w, 1.5), 'cast')) } return n }); expect(a).toEqual([1, 1, 1]); expect(b).toEqual([1, 1, 2]) },
  lw3: () => { const [a, b] = vs((k) => { const w = skill('sog', on(k, 'lw3')); cast(w, 3); const da = w.fields.filter((f) => f.kind === 'loch').length; const e = foe(w, 8, 0); run(w, 0.2); const faellt = e.state === 'fall'; run(w, 6.5); return { da, faellt, rest: w.fields.length } }); expect(a).toEqual({ da: 0, faellt: false, rest: 0 }); expect(b).toEqual({ da: 1, faellt: true, rest: 0 }) },
  lw4: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'lw4')); const e = foe(w, 4.2, 0); const x = e.x, z = e.z; run(w, 2); return { d: lost(e) > 0, weg: Math.hypot(e.x - x, e.z - z) > 0.3 } }); expect(a).toEqual({ d: false, weg: false }); expect(b).toEqual({ d: true, weg: true }) },
  sw1: () => { const [a, b] = vs((k) => { const w = arena(on(k, 'sw1')); const e = foe(w, 6, 0); run(w, 1); return lost(e) }); expect(a).toBe(0); expect(b).toBeGreaterThan(0) },
  sw2: () => {
    const go = (k: boolean, n: number) => { const w = arena(on(k, 'sw2')); for (let i = 0; i < n; i++) w.kill(foe(w, 8, 0), 'klinge', 0, 0); return w }
    expect(go(false, 80).hero.avatar).toBe(0); expect(go(true, 79).hero.avatar).toBe(0)
    const w = go(true, 80); expect(w.hero.avatar).toBeGreaterThan(5); expect(w.skill('sog').size).toBeGreaterThan(1.2); run(w, 10); expect(w.hero.avatar).toBeLessThanOrEqual(0)
  },
  sw3: () => { for (const id of ['sonnensturz', 'sternenschlund', 'himmelsschnitt'] as SkillId[]) { const [a, b] = vs((k) => count(cast(skill(id, on(k, 'sw3')), 2.5), 'slash', (e) => !e.big)); expect(a, id).toBe(0); expect(b, id).toBe(16) } },
  sw4: () => {
    // rund 300 Schaden auf 10 Restleben: etwa 290 sind überschüssig
    const [a, b] = vs((k) => { const w = arena(on(k, 'sw4')); const e = foe(w, 8, 0, { hp: 10, maxHp: 1000 }), s = foe(w, 10, 0); run(w, DT); w.hurt(e, 30, 'klinge'); return lost(s) })
    expect(a).toBe(0); expect(b).toBeGreaterThan(0)
  },
}

const crowd = (w: World, n: number, dx: number, dz: number, r = 1.5, o: Partial<Enemy> = {}) => Array.from({ length: n }, (_, i) => foe(w, dx + Math.cos(i * 2.4) * r, dz + Math.sin(i * 2.4) * r, o))
const stand = (w: World, dx: number, dz: number) => { const c = w.companions[0]; c.x = c.px = w.hero.x + dx; c.z = c.pz = w.hero.z + dz; return c }
/** Gefährte ohne/mit Knoten. */
const vm = <T>(id: CompanionId, node: string, f: (w: World) => T): [T, T] => [f(mate(id)), f(mate(id, node))]

const mates: Record<string, () => void> = {
  ru1: () => { const [a, b] = vm('runa', 'ru1', (w) => { for (let i = 0; i < 10; i++) foe(w, 3 + i * 1.5, 0); return count(run(w, 0.6), 'beam') }); expect([a, b]).toEqual([3, 7]) },
  ru2: () => { const [a, b] = vm('runa', 'ru2', (w) => { foe(w, 5, 0); let n = 0; run(w, 1.2, {}, () => { n = Math.max(n, shots(w, 'laterne')) }); return n }); expect([a, b]).toEqual([0, 2]) },
  ru3: () => { const [a, b] = vm('runa', 'ru3', (w) => { const c = crowd(w, 8, 0, 0, 3, { stun: 0, speed: 0 }); run(w, 0.3); return c.filter((e) => e.stun > 1).length }); expect([a, b]).toEqual([0, 8]) },
  ru4: () => { const [a, b] = vm('runa', 'ru4', (w) => { const e = foe(w, 5, 0); run(w, 1); return e.burn > 0 }); expect([a, b]).toEqual([false, true]) },
  ru5: () => { const [a, b] = vm('runa', 'ru5', (w) => { crowd(w, 8, 9, 0); w.addField('sog', w.hero.x + 9, w.hero.z, 6, 2.6, 0.3, 'raum'); return count(run(w, 2.5), 'explosion', (e) => e.element === 'blitz') }); expect(a).toBe(0); expect(b).toBeGreaterThanOrEqual(8) },
  ru6: () => { const [a, b] = vm('runa', 'ru6', (w) => { w.hero.hp = 200; run(w, 3); return { hp: w.hero.hp > 250, da: w.fields.some((f) => f.kind === 'heil' && dist(f, w.hero) < 1) } }); expect(a).toEqual({ hp: false, da: false }); expect(b).toEqual({ hp: true, da: true }) },
  ru7: () => { const [a, b] = vm('runa', 'ru7', (w) => { crowd(w, 8, 8, 0); const t: number[] = []; run(w, 31, {}, () => { if ((w.companions[0].skillT > 0.79)) t.push(Math.round(w.time)) }); return t }); expect(a).toEqual([]); expect(b).toEqual([0, 15, 30]) },
  ru8: () => { const [a, b] = vm('runa', 'ru8', (w) => { foe(w, 5, 0); const s = foe(w, 5, 2.4); w.companions[0].skillCd = 99; return { n: count(run(w, 0.6), 'explosion', (e) => e.element === 'blitz'), s: lost(s) > 0 } }); expect(a.n).toBe(0); expect(b.n).toBeGreaterThan(0); expect(b.s).toBe(true) },
  ru9: () => {
    const [a, b] = vm('runa', 'ru9', (w) => { const c = w.companions[0]; c.hp = 0; const ev = run(w, DT); const eins = { steht: c.down === 0 && c.hp > 0, blitz: count(ev, 'explosion', (e) => e.element === 'blitz') }; c.hp = 0; run(w, DT); return { ...eins, zwei: c.down > 0 } })
    expect(a).toEqual({ steht: false, blitz: 0, zwei: true }); expect(b).toEqual({ steht: true, blitz: 1, zwei: true })
  },
  ru10: () => {
    const [a, b] = [mate('runa'), mate('runa', 'ru10')].map((w) => { w.build.slots[0] = 'sonnensturz'; return count(cast(w, 4, -15, 0), 'beam', (e) => e.z < e.z2 - 5) })
    expect(a).toBe(0); expect(b).toBeGreaterThan(20)
  },
  br1: () => { const [a, b] = vm('brumm', 'br1', (w) => { const c = crowd(w, 6, 13, 0); stand(w, -2, 0); run(w, 1); return c.filter((e) => lost(e) > 0).length }); expect(a).toBe(0); expect(b).toBeGreaterThan(2) },
  br2: () => { const [a, b] = vm('brumm', 'br2', (w) => { const c = stand(w, 8, 0); c.attackCd = 99; const e = foe(w, 9, 0, { stun: 0, state: 'angriff', t: 0, tx: -1, tz: 0 }); let getroffen = false; run(w, 0.1, {}, () => { getroffen ||= c.hp < c.maxHp }); return { getroffen, zurueck: lost(e) > 0 } }); expect(a).toEqual({ getroffen: true, zurueck: false }); expect(b).toEqual({ getroffen: true, zurueck: true }) },
  br3: () => {
    const [a, b] = vm('brumm', 'br3', (w) => { foe(w, 6, 0); w.hero.hp = 200; run(w, 0.5); return w.hero.shield })
    expect(a).toBe(0); expect(b).toBeGreaterThan(0)
  },
  'br3 (Gegner nur weit weg)': () => { const w = mate('brumm', 'br3'); foe(w, 13, 0, {}, 'werfer'); w.hero.hp = 200; run(w, 0.5); expect(w.hero.shield).toBeGreaterThan(0) },
  br4: () => { const [a, b] = vm('brumm', 'br4', (w) => { stand(w, 8, 0); w.companions[0].skillCd = 0; crowd(w, 5, 8, 0, 2); const p = run(w, 1).flatMap((e) => (e.e === 'explosion' && e.r === 1.4 ? [Math.round(Math.atan2(e.z - w.companions[0].z, e.x - w.companions[0].x))] : [])); return new Set(p).size }); expect(a).toBe(0); expect(b).toBeGreaterThanOrEqual(5) },
  br5: () => {
    const [a, b] = vm('brumm', 'br5', (w) => { stand(w, 8, 0); const e = foe(w, 9.5, 0); let v = 0; run(w, 0.8, {}, () => { v = Math.max(v, Math.hypot(e.kx, e.kz)) }); return v })
    expect(a).toBeLessThan(15); expect(b).toBeGreaterThan(20)
    const w = mate('brumm', 'br5'); for (let z = 0; z < 24; z++) w.grid.set(21, z, VOID); stand(w, 8, 0); w.companions[0].attackCd = 0; const e = foe(w, 9.5, 0); run(w, 1.5); expect(e.dead).toBe(true)
  },
  br6: () => { const [a, b] = vm('brumm', 'br6', (w) => { const c = stand(w, 6, 0); crowd(w, 12, 9, 0, 3); const x = c.x, z = c.z; let d = 0; run(w, 1.8, {}, () => { d = Math.max(d, Math.hypot(c.x - x, c.z - z)) }); return d }); expect(a).toBeLessThan(5); expect(b).toBeGreaterThan(9) },
  br7: () => { const [a, b] = vm('brumm', 'br7', (w) => { const c = stand(w, 8, 0); c.skillCd = 0; c.attackCd = 99; crowd(w, 5, 8, 0, 2); const e = foe(w, 8, 8); run(w, 0.34); return dist(e, c) }); expect(b).toBeLessThan(a - 0.8) },
  br8: () => { const [a, b] = vm('brumm', 'br8', (w) => { const c = w.companions[0]; const e = foe(w, c.x - w.hero.x + 2, c.z - w.hero.z); run(w, DT); c.hp = 0; run(w, DT); const knall = lost(e) > 0; let t = 0; while (c.down > 0) { run(w, DT); t += DT } return { knall, t: Math.round(t) } }); expect(a).toEqual({ knall: false, t: 8 }); expect(b).toEqual({ knall: true, t: 4 }) },
  br9: () => { const [a, b] = vm('brumm', 'br9', (w) => { stand(w, 2, 0); w.damageHero(100, w.hero.x + 1, w.hero.z); return 1000 - w.hero.hp }); expect(b).toBeLessThan(a * 0.8); expect(b).toBeGreaterThan(0) },
  br10: () => { const [a, b] = vm('brumm', 'br10', (w) => { w.build.slots[0] = 'sonnensturz'; cast(w, 0.1); const g = w.companions[0].giant ?? 0; run(w, 10); return [Math.round(g), Math.round(w.companions[0].giant ?? 0)] }); expect(a).toEqual([0, 0]); expect(b).toEqual([10, 0]) },
}

describe('Heldenknoten', () => {
  it('jeder Knoten hat einen Test', () => expect(TREE.map((t) => t.id).filter((id) => !hero[id])).toEqual([]))
  it.each(TREE.map((t) => [t.id, t.name, t.text]))('%s %s: %s', (id) => hero[id]())
})
describe('Gefährtenknoten', () => {
  const all = Object.values(COMPANIONS).flatMap((c) => c.nodes)
  it('jeder Knoten hat einen Test', () => expect(all.map((t) => t.id).filter((id) => !mates[id])).toEqual([]))
  it.each(Object.keys(mates))('%s', (id) => mates[id]())
})

/** Gesamtschaden aller Treffer. */
const total = (ev: GameEvent[]) => ev.reduce((s, e) => s + (e.e === 'hit' ? e.dmg : 0), 0)
describe('Kombos: Wirkung laut Text (Entstehen prüft combos.test.ts)', () => {
  it('Implosionsbrand: je mehr im Sog, desto stärker', () => {
    const go = (n: number) => { const w = skill('feuerball'); const e = foe(w, 8, 0); crowd(w, n, 8, 0, 1); w.addField('sog', w.hero.x + 8, w.hero.z, 6, 5, 0, 'raum'); return Math.max(...cast(w, 1).map((q) => (q.e === 'hit' && q.id === e.id ? q.dmg : 0))) }
    expect(go(25)).toBeGreaterThan(go(2) * 1.5)
  })
  it('Zersplittern: dreifacher Schaden und Splitter', () => {
    const go = (frozen: number) => { const w = arena(); const e = foe(w, 8, 0, { frozen }); run(w, DT); w.hurt(e, 10, 'klinge'); return { d: lost(e), s: shots(w, 'splitter') } }
    const a = go(0), b = go(5); expect(b.d / a.d).toBeCloseTo(3); expect(b.s).toBeGreaterThan(a.s)
  })
  it('Thermoschock: Dampf trifft den Umkreis', () => { const w = arena(); const e = foe(w, 8, 0, { frozen: 5 }), s = foe(w, 10.5, 0); run(w, DT); w.hurt(e, 1, 'feuer'); expect(lost(s)).toBeGreaterThan(0) })
  it('Klingensturm: jagt selbst weiter', () => { const w = skill('klingenwirbel'); w.addField('sog', w.hero.x + 2, w.hero.z, 6, 5, 0, 'raum'); cast(w, 0.1); foe(w, 2, 14); const f = w.fields.find((q) => q.kind === 'klingensturm')!, z = f.z; run(w, 2); expect(f.z - z).toBeGreaterThan(4) })
  it('Mauerknall: der Aufprall zertrümmert den Gegner', () => { const w = arena(); cell(w, 4, 0, WALL); const e = foe(w, 2.4, 0, { hp: 54, maxHp: 54 }); run(w, DT); e.kx = 30; run(w, 0.3); expect(e.hp).toBeLessThan(30) })
  it('Raumfaltung: das Knäuel reist mit und zerbirst', () => { const w = skill('phasensprung'); const c = crowd(w, 5, 5, 0, 1); w.addField('sog', w.hero.x + 5, w.hero.z, 6, 5, 0, 'raum'); const x = w.hero.x; cast(w, 0.1, 10); expect(c.every((e) => e.x > x + 6)).toBe(true); const hp = c[0].hp; run(w, 0.4); expect(c[0].hp).toBeLessThan(hp) })
  it('Eiskern: gefriert und birst in Splittern', () => { const w = skill('frostwoge'); w.addField('sog', w.hero.x + 8, w.hero.z, 6, 2, 0.3, 'raum'); const e = foe(w, 8, 0); cast(w, 0.5); expect(e.frozen).toBeGreaterThan(0); let n = 0; run(w, 2.5, {}, () => { n = Math.max(n, shots(w, 'splitter')) }); expect(n).toBeGreaterThan(8) })
  it('Supernova: viel gewaltiger als der Sturz allein', () => {
    const go = (k: boolean) => { const w = skill('sonnensturz'); const e = foe(w, 8, 0); if (k) w.addField('schlund', w.hero.x + 8, w.hero.z, 10, 4, 0, 'raum', 0, 1); return total(cast(w, 1.2).filter((q) => q.e === 'hit' && q.id === e.id)) }
    expect(go(true)).toBeGreaterThan(go(false) * 2)
  })
})

/** Autoangriffe: läuft n Schläge und liefert alles Gesehene. */
function swings(weapon: Build['weapon'], n: number, place: (w: World) => void) {
  const w = arena([], { weapon }, true); place(w)
  const ev: GameEvent[] = []; let klingen = 0, pfeile = 0
  for (let i = 0; i < 600 && count(ev, 'swing') < n; i++) { ev.push(...run(w, DT)); klingen = Math.max(klingen, shots(w, 'klinge')); pfeile = Math.max(pfeile, shots(w, 'pfeil')) }
  return { w, ev, klingen, pfeile }
}
describe('Waffen', () => {
  it('Schartige Klinge: dritter Schlag weit und stark', () => {
    const s = swings('startklinge', 3, (w) => { foe(w, 2, 0) }).ev.flatMap((e) => (e.e === 'swing' ? [e] : []))
    const d = swings('startklinge', 3, (w) => { foe(w, 2, 0) }).ev.flatMap((e) => (e.e === 'hit' ? [e.dmg] : []))
    expect(s[2].arc).toBeGreaterThan(s[0].arc); expect(s[2].r).toBeGreaterThan(s[0].r); expect(d[2]).toBeGreaterThan(d[0] * 1.3)
  })
  it('Sturmdolche: jeder fünfte Schlag wirft einen Fächer', () => { expect(swings('sturmdolche', 4, (w) => { foe(w, 2, 0) }).klingen).toBe(0); expect(swings('sturmdolche', 5, (w) => { foe(w, 2, 0) }).klingen).toBeGreaterThanOrEqual(3) })
  it('Turmhammer: schmettert davon, dritter Hieb mit Druckwelle', () => {
    let e!: Enemy; const a = swings('turmhammer', 1, (w) => { e = foe(w, 2.5, 0) }); run(a.w, 0.5); expect(dist(e, a.w.hero)).toBeGreaterThan(4)
    const ringe = (n: number) => count(swings('turmhammer', n, (w) => { foe(w, 2.5, 0, {}, 'waechter') }).ev, 'ring')
    expect([ringe(2), ringe(3)]).toEqual([0, 1])
  })
  it('Sternbogen: drei Pfeile durch Reihen, sechster Schuss Sternenregen', () => {
    let hinten!: Enemy; const a = swings('sternbogen', 1, (w) => { foe(w, 6, 0); hinten = foe(w, 9, 0) }); expect(a.pfeile).toBe(3); run(a.w, 0.5); expect(lost(hinten)).toBeGreaterThan(0)
    const stern = (n: number) => { const s = swings('sternbogen', n, (w) => { foe(w, 8, 0) }); s.w.hero.attackCd = 1e9; return count([...s.ev, ...run(s.w, 1)], 'explosion') }
    expect(stern(5)).toBe(0); expect(stern(6)).toBe(6)
  })
  it('Kettensichel: rundum, reißt heran', () => {
    let v!: Enemy, h!: Enemy; const a = swings('kettensichel', 1, (w) => { v = foe(w, 4, 0); h = foe(w, -4.2, 0) }); run(a.w, 0.5)
    expect(dist(v, a.w.hero)).toBeLessThan(3.5); expect(dist(h, a.w.hero)).toBeLessThan(3.5)
  })
})

describe('Ausrüstung', () => {
  const gear = (k: boolean, g: 'glutmantel' | 'rissstiefel' | 'echohandschuhe' | 'turmherz', over: Partial<Build> = {}) => arena([], { gear: new Set(k ? [g] : []), ...over })
  it('Glutmantel: Feuerspur beim Ausweichen', () => { const [a, b] = vs((k) => { const w = gear(k, 'glutmantel'); run(w, 0.3, { dodge: true }); return w.fields.filter((f) => f.kind === 'feuer').length }); expect(a).toBe(0); expect(b).toBeGreaterThan(1) })
  it('Rissstiefel: reißt Gegner mit', () => { const [a, b] = vs((k) => { const w = gear(k, 'rissstiefel'); const e = foe(w, 2, 0); run(w, DT); const x = e.x; run(w, 0.5, { dodge: true }); return e.x - x }); expect(a).toBe(0); expect(b).toBeGreaterThan(2) })
  it('Echohandschuhe: jede vierte Fähigkeit doppelt', () => { const [a, b] = vs((k) => { const w = gear(k, 'echohandschuhe', { slots: ['feuerball', null, null, null] }); const n: number[] = []; for (let i = 0; i < 4; i++) { w.hero.cd[0] = 0; n.push(count(cast(w, 1), 'cast')) } return n }); expect(a).toEqual([1, 1, 1, 1]); expect(b).toEqual([1, 1, 1, 2]) })
  it('Turmherz: einmal je Etage überleben und alles wegschleudern', () => {
    const die = (w: World) => { w.hero.iframes = 0; w.hero.shield = 0; w.damageHero(1e6, w.hero.x + 1, w.hero.z); run(w, DT) }
    const o = gear(false, 'turmherz'); die(o); expect(o.hero.dead).toBe(true)
    const w = gear(true, 'turmherz'); const e = foe(w, 4, 0); run(w, DT); die(w); run(w, 0.8); expect(w.hero.dead).toBe(false); expect(dist(e, w.hero)).toBeGreaterThan(6); die(w); expect(w.hero.dead).toBe(true)
  })
})
