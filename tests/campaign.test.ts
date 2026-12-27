import { describe, expect, it } from 'vitest'
import { climb, playFloor } from '../src/bot/campaign'
import { COMPANIONS } from '../src/data/companions'
import { FLOORS } from '../src/data/floors'
import { newSave, parse, serialize } from '../src/meta/save'
import { testBuild } from '../src/meta/build'
import { floorDef } from '../src/data/floors'
import { Session } from '../src/meta/session'
import { Tutorial } from '../src/ui/tutorial'
import { DECO, FLOOR, PILLAR, VOID, WALL } from '../src/sim/grid'
import { makeCamp, makeFloor, probeRoom } from '../src/sim/floors'
import type { CompanionId, Input } from '../src/sim/types'
import { DT, World } from '../src/sim/world'

const idle: Input = { mx: 0, mz: 0, ax: 0, az: 0, dodge: false, cast: [false, false, false, false] }

describe('Etagen', () => {
  it('sind für viele Zufallswerte baubar und alle Ziele zu Fuß erreichbar', () => {
    for (let floor = 1; floor <= 25; floor++) for (let seed = 1; seed <= 12; seed++) {
      const { grid, spec } = makeFloor(floor, seed * 77)
      grid.flow(spec.start.x, spec.start.z)
      const at = (p: { x: number; z: number }) => grid.distAt(p.x, p.z)
      for (const p of [spec.exit, ...spec.seals, ...spec.leaders, ...(spec.fund ? [spec.fund] : [])]) expect(at(p), `Etage ${floor} Seed ${seed}`).not.toBe(65535)
      // Truhen sind eingemauert
      for (const c of spec.chests) expect(at(c)).toBe(65535)
      // Mauerring zum Abgrund oder offene Kante, nie Boden am Kartenrand
      for (let x = 0; x < grid.w; x++) { expect(grid.at(x, 0)).toBe(VOID); expect(grid.at(x, grid.h - 1)).toBe(VOID) }
    }
  })
  it('nach beliebigen Ultimates bleibt jedes Ziel erreichbar', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { grid, spec } = makeFloor(4, seed)
      spec.alive = [0, 0]
      const w = new World(grid, testBuild({ slots: ['sonnensturz', 'sternenschlund', 'himmelsschnitt', null], maxHp: 1e9 }), spec, seed)
      for (let i = 0; i < 9; i++) {
        w.hero.cd.fill(0)
        const c: Input['cast'] = [i % 3 === 0, i % 3 === 1, i % 3 === 2, false]
        w.step({ ...idle, ax: w.hero.x + Math.cos(i * 2) * 12, az: w.hero.z + Math.sin(i * 2) * 12, cast: c })
        for (let t = 0; t < 6 / DT; t++) w.step(idle)
      }
      grid.flow(w.hero.x, w.hero.z)
      for (const p of [spec.exit, ...spec.seals]) expect(grid.distAt(p.x, p.z)).not.toBe(65535)
    }
  })
  it('das Lager ist begehbar und ohne Gegner', () => {
    const { grid, spec } = makeCamp()
    const w = new World(grid, testBuild(), spec, 1)
    for (let t = 0; t < 20 / DT; t++) w.step(idle)
    expect(w.enemies.length).toBe(0)
    expect(w.hero.dead).toBe(false)
  })
  it('jede Etage 1 bis 10 hat Namen, Aufgabe und Mischung', () => {
    for (let i = 1; i <= 10; i++) { expect(FLOORS[i].need).toBeGreaterThan(0); expect(FLOORS[i].mix.length).toBeGreaterThan(0) }
    expect([FLOOR, WALL, PILLAR, DECO].length).toBe(4)
  })
})

describe('Ganzer Aufstieg', () => {
  it('Bot schafft Etage 1 bis 10 samt Speichern und Laden, Etage 1 danach mindestens zehnmal schneller', () => {
    const l = climb(4000, { skill: 0.5, maxRuns: 60 })
    expect(l.save.cleared).toBe(10)
    const first = l.runs.find((r) => r.floor === 1 && r.won)!.time
    const s = new Session(l.save)
    const again = playFloor(s, 1, 99, 0.5)
    console.log(`Aufstieg: ${(l.time / 60).toFixed(0)} Min. Spielzeit, ${l.runs.length} Etagenläufe, ${l.deaths} Tode, Stufe ${l.save.level}. Etage 1: ${first.toFixed(0)} s → ${again.time.toFixed(1)} s`)
    expect(again.won).toBe(true)
    expect(first / again.time).toBeGreaterThan(10)
    // Alle Rezepte, Gefährten und Fähigkeiten sind auf dem Weg zu bekommen
    expect(l.save.recipes.length).toBe(16)
    expect(Object.keys(l.save.companions).length).toBe(2)
    // Im Schnitt spätestens alle 4 Minuten etwas Neues
    expect(l.time / 60 / l.newsTimes.length).toBeLessThan(4)
  }, 120000)
  it('Endlos-Etagen lassen sich spielen und bringen neue Checkpoints', () => {
    const s = newSave(0); s.cleared = 14; s.next = 15; s.level = 60
    const q = new Session(s)
    expect(q.floors()).toContain(15)
    expect(q.checkpoint()).toBe(11)
    s.cleared = 15; s.next = null
    expect(q.checkpoint()).toBe(16)
    for (const f of [11, 12, 13, 14, 16]) { const w = q.startFloor(f, 5); for (let t = 0; t < 600; t++) q.step(idle); expect(w.enemies.length).toBeGreaterThan(5) }
  })
  it('eine alte Etage wiederholen nimmt nie eine schon erreichte weg', () => {
    const s = newSave(0); s.cleared = 7; s.next = 8
    const q = new Session(s); q.startFloor(1, 3); q.finishFloor()
    expect(q.floors()).toContain(8)
    expect(q.suggested()).toBe(8)
  })
  it('Vorschau auf dem Titelbild verstellt den Checkpoint nicht', () => {
    const s = newSave(0); s.cleared = 11; s.next = null
    const q = new Session(s); q.startFloor(10, 3)
    expect(q.suggested()).toBe(11)
  })
  it('erfüllte Aufgabe heißt gewonnen: kein Tod mehr, auch nicht im selben Moment', () => {
    const s = newSave(0); s.cleared = 4; s.next = 5; s.level = 20
    const q = new Session(s); let w = q.startFloor(5, 3)
    for (let t = 0; t < 120; t++) q.step(idle)
    // Boss und Held fallen im selben Schritt
    const boss = w.enemies.find((e) => w.isBoss(e))!
    w.after(0.001, () => { w.hero.iframes = 0; w.hero.hp = 0.001; w.damageHero(50, boss.x, boss.z); w.kill(boss, 'klinge', w.hero.x, w.hero.z) })
    q.step(idle); q.step(idle)
    expect(w.objective.done).toBe(true)
    expect(w.hero.dead).toBe(false)
    // Danach kann ihm nichts mehr etwas anhaben, und es kommt nichts nach
    for (let i = 0; i < 6; i++) w.kesselBlast(w.hero.x, w.hero.z, 1)
    for (let t = 0; t < 300; t++) q.step(idle)
    expect(w.hero.dead).toBe(false)
    expect(w.enemies.length).toBe(0)
    expect(w.exit.open).toBe(true)
    // Bosse lassen Material da, vor allem Wächterherzen
    q.finishFloor()
    for (const k of ['waechterherz', 'splitter', 'glutkern', 'leerenstaub', 'klingenstahl'] as const) expect(s.mats[k]).toBeGreaterThanOrEqual(12)
    // Ohne erfüllte Aufgabe bleibt der Tod ein Tod
    w = q.startFloor(5, 3); w.hero.iframes = 0; w.hero.hp = 0.001; w.damageHero(50, 0, 0); q.step(idle)
    expect(w.hero.dead).toBe(true)
  })
  it('Nachbarsuche und Hinweise laufen schon vor dem allerersten Schritt', () => {
    const s = newSave(0); s.flags.push('tipp_laufen')
    const q = new Session(s), w = q.startFloor(1, 3)
    // Eine Endlosschleife ließe diesen Test hängen, deshalb zuerst der Zustand der Liste
    expect([...(w as unknown as { head: Int32Array }).head].every((i) => i === -1)).toBe(true)
    expect(w.near(w.hero.x, w.hero.z, 4)).toEqual([])
    const t = new Tutorial(); t.start(q)
    expect(() => t.hint(q)).not.toThrow()
  })
  it('Sieg zählt sofort: Lager oder Neuladen vor dem Tor nimmt ihn nicht weg', () => {
    const s = newSave(0); s.cleared = 4; s.next = 5; s.level = 20; s.companions.runa = { points: 1, nodes: {}, aktiv: true }
    const q = new Session(s), w = q.startFloor(5, 3)
    for (let t = 0; t < 60; t++) q.step(idle)
    w.kill(w.enemies.find((e) => w.isBoss(e))!, 'klinge', 0, 0)
    q.step(idle); q.step(idle)
    expect(w.left).toBe(false)
    // Fenster zu, neu laden, ins Lager: alles da, nichts doppelt
    const r = parse(serialize(s))
    if (!r.ok) throw new Error('Spielstand')
    const n = new Session(r.save); n.startCamp()
    expect(r.save.cleared).toBe(5)
    expect(n.suggested()).toBe(6)
    for (const c of Object.values(COMPANIONS)) expect(!!r.save.companions[c.id]).toBe(c.ab <= 5 || c.id === 'runa')
    q.finishFloor(); q.finishFloor()
    expect(s.companions.runa!.points).toBe(2)
  })
  it('Boss fällt kurz nach dem Helden: zählt trotzdem als Sieg', () => {
    const s = newSave(0); s.cleared = 4; s.next = 5; s.level = 20
    const q = new Session(s), w = q.startFloor(5, 3)
    for (let t = 0; t < 60; t++) q.step(idle)
    w.hero.iframes = 0; w.hero.hp = 0.001; w.damageHero(50, 0, 0); q.step(idle)
    expect(w.hero.dead).toBe(true)
    expect(s.next).toBe(null)
    w.kill(w.enemies.find((e) => w.isBoss(e))!, 'klinge', 0, 0); q.step(idle); q.step(idle)
    expect(s.cleared).toBe(5)
    expect(q.suggested()).toBe(6)
  })
  it('Abzeichen zählt nur Punkte, für die es noch etwas zu lernen gibt', () => {
    const s = newSave(0); s.level = 300
    const q = new Session(s); q.startFloor(1, 3)
    expect(q.openPoints()).toBe(299)
    for (let i = 0; i < 100; i++) q.learnable().forEach((t) => q.learn(t.id))
    expect(q.points()).toBeGreaterThan(0)
    expect(q.openPoints()).toBe(0)
  })
  it('Glockenläuten bringt deutlich mehr Rufer als andere Nächte', () => {
    const share = (f: number) => { const m = floorDef(f).mix; return (m.find((q) => q.kind === 'rufer')?.w ?? 0) / m.reduce((n, q) => n + q.w, 0) }
    const nights = Array.from({ length: 40 }, (_, i) => i + 11).filter((f) => f % 5)
    const other = Math.max(...nights.filter((f) => floorDef(f).curse?.id !== 'glocken').map(share))
    const bells = nights.filter((f) => floorDef(f).curse?.id === 'glocken')
    expect(bells.length).toBeGreaterThan(0)
    for (const f of bells) expect(share(f)).toBeGreaterThan(other * 2)
  })
  it('Endlos-Bosse werden gleichmäßig zäher, ohne Sprung', () => {
    const hp = (f: number) => { const w = new Session(newSave(0)).startFloor(f, 3); for (let t = 0; t < 30; t++) w.step(idle); return w.enemies.find((e) => w.isBoss(e))!.maxHp }
    for (const f of [15, 20, 25]) { const r = hp(f + 5) / hp(f); expect(r).toBeGreaterThan(4); expect(r).toBeLessThan(12) }
  })
  it('Neue Fähigkeiten starten nahe am besten Rang', () => {
    const s = newSave(0); s.skills.feuerball = 9
    new Session(s).unlockSkill('sog')
    expect(s.skills.sog).toBe(7)
  })
  it('Tod behält alles und wählt den Checkpoint vor', () => {
    const s = newSave(0); s.cleared = 7; s.level = 20; s.mats.splitter = 55
    const q = new Session(s); const w = q.startFloor(8, 3)
    w.hero.hp = 0.01; for (let t = 0; t < 4000 && !w.hero.dead; t++) { q.step(idle); w.hero.hp = Math.min(w.hero.hp, 0.01) }
    expect(w.hero.dead).toBe(true)
    expect(s.next).toBeNull()
    expect(q.suggested()).toBe(6)
    expect(q.floors()).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(s.mats.splitter).toBeGreaterThanOrEqual(55)
    expect(s.level).toBeGreaterThanOrEqual(20)
  })
})

describe('Gefährten', () => {
  function run(id: CompanionId, nodes: string[]): string {
    const { grid, spec } = probeRoom(3)
    spec.alive = [60, 80]; spec.objective.need = 1e9; spec.hpScale = 3
    const w = new World(grid, testBuild({ maxHp: 200, slots: ['sog', 'feuerball', 'sonnensturz', 'frostwoge'], companions: [{ id, nodes: new Set(nodes), level: 5 }] }), spec, 3)
    const seen: Record<string, number> = {}
    let wounds = 0
    for (let t = 0; t < 40 / DT; t++) {
      const a = t * 0.012
      w.step({ mx: Math.cos(a) * 0.5, mz: Math.sin(a) * 0.5, ax: w.hero.x + 6, az: w.hero.z, dodge: false, cast: [t % 300 === 20, t % 200 === 90, t % 900 === 400, t % 400 === 200] })
      if (t === 1200) w.companions[0].hp = 0
      if (t % 700 === 650) w.hero.hp = Math.min(w.hero.hp, 60)
      w.hero.hp = Math.max(w.hero.hp, 30)
      for (const e of w.events) { const k = e.e + ('what' in e ? e.what : ''); seen[k] = (seen[k] ?? 0) + 1; if (e.e === 'heroHit') wounds += e.dmg }
      w.events.length = 0
    }
    return JSON.stringify([seen, Math.round(wounds), w.kills, Math.round(w.hero.hp)])
  }
  for (const c of Object.values(COMPANIONS)) {
    it(`${c.name}: kämpft mit, geht k.o. und steht wieder auf`, () => {
      const r = JSON.parse(run(c.id, []))
      expect(r[0].say).toBeGreaterThan(1)
      expect(r[2]).toBeGreaterThan(20)
    }, 30000)
    it.each(c.nodes.map((n) => [n.id, n.name]))('Knoten %s (%s) wirkt', (id) => {
      const need: string[] = []
      const add = (q: string) => { for (const r of c.nodes.find((n) => n.id === q)!.req.slice(0, 1)) { add(r); need.push(r) } }
      add(id)
      expect(run(c.id, [...need, id])).not.toBe(run(c.id, need))
    }, 30000)
  }
})
