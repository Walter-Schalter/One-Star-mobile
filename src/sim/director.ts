// Regie einer Etage: Nachschub, Aufgabe, Ausgang.
import { CELL, FLOOR } from './grid'
import type { EliteAffix, EnemyKind, Objective } from './types'
import { DT, type World } from './world'

export interface FloorSpec {
  floor: number
  hpScale: number; dmgScale: number
  start: { x: number; z: number }
  exit: { x: number; z: number }
  objective: Objective
  seals: { x: number; z: number }[]
  chests: { x: number; z: number }[]
  /** Anführer der Jagd: Platz und Art */
  leaders: { x: number; z: number; kind: EnemyKind; elite: EliteAffix }[]
  /** So viele Wächter müssen in der Nähe eines Siegels fallen, bis es verwundbar wird */
  guard: number
  boss: EnemyKind | null
  /** Gegnermischung mit Gewicht */
  mix: { kind: EnemyKind; w: number }[]
  eliteChance: number
  /** gleichzeitig lebende Gegner: Beginn und nach etwa 90 s */
  alive: [number, number]
  /** Platz des Fundstücks */
  fund: { x: number; z: number } | null
  /** Mitten in der Etage liegt eine neue Fähigkeit als Fund bereit */
  gift: boolean
  /** Turmfluch im Endlos-Modus */
  curse: string | null
  pace: number
  theme?: string
}

export function updateDirector(w: World): void {
  const s = w.spec, o = w.objective, d = w.dir, h = w.hero
  if (o.done || (h.dead && o.have < o.need)) return
  d.t += DT
  if (d.wave === 0) {
    d.wave = 1
    for (const l of s.leaders) { const e = w.spawn(l.kind, l.x, l.z, l.elite, true); if (e) for (let i = 0; i < 6; i++) { const p = w.freeSpot(l.x + w.rng.range(-3, 3), l.z + w.rng.range(-3, 3)); w.spawn('huscher', p.x, p.z) } }
    if (s.fund) w.pickups.push({ id: w.id(), kind: 'fragment', x: s.fund.x, z: s.fund.z, px: s.fund.x, pz: s.fund.z, y: 0.3, vx: 0, vz: 0, vy: 0, amount: s.floor, magnet: false, t: 0 })
    if (s.boss) { const p = w.freeSpot(s.exit.x, s.exit.z); const e = w.spawn(s.boss, p.x, p.z); if (e) d.bossId = e.id }
  }
  if (o.have >= o.need) {
    o.done = true
    w.emit({ e: 'objective', done: true })
    // Alles Feindliche erlischt, der Rest der Horde zerplatzt nacheinander
    for (const f of w.fields) if (f.kind === 'gefahr') f.life = Math.min(f.life, f.t + 0.05)
    w.telegraphs = w.telegraphs.filter((t) => !t.hostile)
    w.projectiles = w.projectiles.filter((p) => !p.hostile)
    const rest = w.enemies.filter((e) => !e.dead)
    rest.forEach((e, i) => w.after(0.25 + i * Math.min(0.02, 1.2 / rest.length), () => { if (!e.dead) w.kill(e, 'klinge', h.x, h.z, 1) }))
    w.after(1.2, () => { w.exit.open = true; w.emit({ e: 'exit', x: w.exit.x, z: w.exit.z }) })
    return
  }
  if (s.gift && o.have >= o.need * 0.3) { s.gift = false; const p = w.freeSpot(h.x + Math.cos(h.dir) * 5, h.z + Math.sin(h.dir) * 5); w.drop('truhe', p.x, p.z, 1) }
  let alive = 0
  for (const e of w.enemies) if (!e.dead && e.state !== 'fall') alive++
  const ramp = Math.min(1, d.t / 90)
  let want = s.alive[0] + (s.alive[1] - s.alive[0]) * ramp
  // Wer schnell tötet, bekommt sofort mehr
  // Wer der Etage entwachsen ist, bekommt mehr und schnelleren Nachschub: Schwache Horden schmelzen, statt auf sich warten zu lassen
  const over = Math.max(0, w.might - 1.4)
  if (s.alive[1] > 0) want += Math.min(170, 24 * over) + (w.might > 3 ? 0 : Math.min(30, w.streak * 0.15))
  d.cd -= DT
  // Siegel sind bewacht: Steht der Held davor, kommt der Nachschub von allen Seiten
  if (d.cd > 0 || alive >= want) return
  const lack = want - alive
  const pace = Math.max(0.6, s.pace - over)
  const n = Math.max(3, Math.min(w.might > 3 ? 45 : 34 / (pace * pace), Math.ceil(lack * 0.6)))
  spawnPack(w, n)
  d.cd = w.might > 3 ? (lack > want * 0.4 ? 0.2 : 0.6) : (lack > want * 0.5 ? 1.1 : 1.8) * pace
}

/** Eine Gruppe erscheint außerhalb des direkten Umfelds, aber auf erreichbarem Boden. */
export function spawnPack(w: World, n: number): void {
  const g = w.grid, h = w.hero, s = w.spec
  let best = -1
  for (let i = 0; i < 40 && best < 0; i++) {
    const cx = w.rng.int(0, g.w - 1), cz = w.rng.int(0, g.h - 1)
    if (g.at(cx, cz) !== FLOOR) continue
    const dd = g.dist[cz * g.w + cx], e = Math.hypot((cx + 0.5) * CELL - h.x, (cz + 0.5) * CELL - h.z)
    if (dd >= 5 && dd <= 14 && e > 9 && e < 21) best = cz * g.w + cx
  }
  if (best < 0) {
    const c: number[] = []
    for (let i = 0; i < g.cells.length; i++) if (g.cells[i] === FLOOR && g.dist[i] !== 65535 && g.dist[i] >= 4 && g.dist[i] <= 24) c.push(i)
    if (!c.length) return
    best = w.rng.pick(c)
  }
  const bx = ((best % g.w) + 0.5) * CELL, bz = (Math.floor(best / g.w) + 0.5) * CELL
  let total = 0
  for (const m of s.mix) total += m.w
  // Schwere Gegner einzeln, der Rest der Gruppe sind Huscher
  let elite = w.rng.chance(s.eliteChance * Math.min(1, n / 10))
  for (let i = 0; i < n; i++) {
    let kind: EnemyKind = 'huscher', q = w.rng.next() * total
    for (const m of s.mix) { q -= m.w; if (q <= 0) { kind = m.kind; break } }
    const a = w.rng.range(0, 6.28), r = Math.sqrt(w.rng.next()) * (1.5 + n * 0.16)
    let x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r
    if (!g.walkable(x, z) || g.distAt(x, z) === 65535) { x = bx + w.rng.range(-0.8, 0.8); z = bz + w.rng.range(-0.8, 0.8) }
    w.spawn(kind, x, z, elite ? w.rng.pick(['riesig', 'brennend', 'flink', 'spaltend'] as const) : null)
    elite = false
  }
}
