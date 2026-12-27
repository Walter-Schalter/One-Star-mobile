// Die beiden Gefährten: laufen mit, kämpfen selbst, reagieren auf den Helden.
import type { Companion, CompanionId, Enemy } from './types'
import { DT, turn, type World } from './world'

const RESPAWN = 8
interface Mind { cd: Record<string, number>; ults: number; combos: number; walls: number; revived: boolean; say: number; low: boolean; start: boolean; won: boolean; roll: number; rx: number; rz: number }
const minds = new WeakMap<Companion, Mind>()
const mindOf = (c: Companion): Mind => {
  let m = minds.get(c)
  if (!m) minds.set(c, (m = { cd: {}, ults: 0, combos: 0, walls: 0, revived: false, say: 0, low: false, start: false, won: false, roll: 0, rx: 0, rz: 0 }))
  return m
}

export function makeCompanions(w: World, old: Companion[] = []): Companion[] {
  return w.build.companions.map((b, i) => {
    const hp = w.build.maxHp * (b.id === 'brumm' ? 3 : 1.4)
    const o = old.find((c) => c.id === b.id)
    if (o) { o.hp = Math.min(hp, o.hp * (hp / o.maxHp)); o.maxHp = hp; return o }
    const p = w.freeSpot(w.hero.x + (i ? 2.2 : -2.2), w.hero.z + 1.5)
    return { id: b.id, x: p.x, z: p.z, px: p.x, pz: p.z, dir: -Math.PI / 2, hp, maxHp: hp, down: 0, attackCd: 0.5, skillCd: 4, skill2Cd: 8, attackT: 0, skillT: 0, target: 0, phase: 0, moving: false }
  })
}

const out = { x: 0, z: 0 }
export function updateCompanions(w: World): void {
  for (const c of w.companions) {
    const m = mindOf(c)
    c.px = c.x; c.pz = c.z
    c.attackT = Math.max(0, c.attackT - DT); c.skillT = Math.max(0, c.skillT - DT)
    c.attackCd -= DT; c.skillCd -= DT; c.skill2Cd -= DT; m.say -= DT
    if (c.giant) c.giant = Math.max(0, c.giant - DT)
    for (const k in m.cd) m.cd[k] -= DT
    if (c.down > 0) {
      c.down -= DT * (c.id === 'brumm' && w.mate('brumm', 'br8') ? 2 : 1)
      if (c.down <= 0) { c.down = 0; c.hp = c.maxHp; say(w, c, 'auf', true); w.emit({ e: 'companion', id: c.id, what: 'heil', x: c.x, z: c.z, tx: c.x, tz: c.z }) }
      continue
    }
    if (c.hp <= 0) { knockedOut(w, c, m); continue }
    c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.012 * DT)
    talk(w, c, m)
    if (w.hero.dead) { c.moving = false; continue }
    if (c.id === 'runa') runa(w, c, m)
    else brumm(w, c, m)
    // Beim Tele­port oder nach großen Sprüngen aufschließen
    if (w.d2(c.x, c.z, w.hero.x, w.hero.z) > 20 * 20) { const p = w.freeSpot(w.hero.x, w.hero.z + 2); w.emit({ e: 'blink', x: c.x, z: c.z, x2: p.x, z2: p.z }); c.x = c.px = p.x; c.z = c.pz = p.z }
  }
}

function knockedOut(w: World, c: Companion, m: Mind): void {
  if (c.id === 'runa' && w.mate('runa', 'ru9') && !m.revived) {
    m.revived = true
    c.hp = c.maxHp * 0.7
    w.explode(c.x, c.z, 6, 6, 'blitz', { big: 2, knock: 12 })
    say(w, c, 'auf', true)
    return
  }
  c.down = RESPAWN; c.giant = 0; m.roll = 0
  say(w, c, 'ko', true)
  if (c.id === 'brumm' && w.mate('brumm', 'br8')) w.explode(c.x, c.z, 5, 7, 'stein', { big: 2, knock: 16 })
}

// ───────────── Zurufe ─────────────
let _ = 0
function say(w: World, c: Companion, key: string, force = false): void {
  const m = mindOf(c)
  if (!force && m.say > 0) return
  m.say = 14 + (_++ % 3) * 4
  // Nicht beide gleichzeitig
  for (const o of w.companions) if (o !== c) mindOf(o).say = Math.max(mindOf(o).say, 4)
  w.emit({ e: 'say', who: c.id, key })
}
function talk(w: World, c: Companion, m: Mind): void {
  if (!m.start && w.time > 1.5) { m.start = true; if (w.rng.chance(0.6)) say(w, c, w.spec.boss ? 'boss' : 'start') }
  const low = w.hero.hp < w.build.maxHp * 0.3
  if (low && !m.low) say(w, c, 'tief', m.say < 9)
  m.low = low
  if (w.combos !== m.combos) { m.combos = w.combos; if (w.rng.chance(0.12)) say(w, c, 'kombo') }
  if (w.walls > m.walls + 5) { if (w.rng.chance(0.3)) say(w, c, 'wand'); m.walls = w.walls }
  if (w.objective.done && !m.won) { m.won = true; if (w.rng.chance(0.6)) say(w, c, 'sieg', true) }
  if (m.say <= 0 && !w.spec.boss && w.near(c.x, c.z, 11).some((e) => e.elite && !e.dead) && w.rng.chance(0.004)) say(w, c, 'elite')
}
function onUlt(w: World, c: Companion, m: Mind): boolean {
  if (w.ults === m.ults) return false
  m.ults = w.ults
  if (w.rng.chance(0.4)) say(w, c, 'ult')
  return true
}

// ───────────── Bewegung ─────────────
function moveTo(w: World, c: Companion, x: number, z: number, speed: number, stop: number): void {
  const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz)
  c.moving = d > stop
  if (!c.moving) return
  let mx = dx / d, mz = dz / d
  // Weg um Mauern: Fließfeld zeigt zum Helden, das reicht, weil Ziele stets in seiner Nähe liegen
  if (!w.grid.sight(c.x, c.z, x, z) && w.grid.flowDir(c.x, c.z, out)) { mx = out.x; mz = out.z }
  const r = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }
  w.grid.resolve(c.x + mx * speed * DT, c.z + mz * speed * DT, 0.5, true, r)
  c.x = r.x; c.z = r.z
  c.phase += speed * DT
  if (c.attackT <= 0 && c.skillT <= 0) c.dir = turn(c.dir, Math.atan2(mz, mx), DT * 9)
}
/** Bester Gegner im Umkreis; bevorzugt nah und wichtig. */
function pick(w: World, x: number, z: number, r: number, score: (e: Enemy, d: number) => number): Enemy | null {
  let best: Enemy | null = null, bs = -1e9
  for (const e of w.near(x, z, r)) {
    if (e.spawn < 0.6) continue
    const s = score(e, Math.sqrt(w.d2(e.x, e.z, x, z)))
    if (s > bs) { bs = s; best = e }
  }
  return best
}
const shine = (w: World, c: Companion, what: string, x: number, z: number) => w.emit({ e: 'companion', id: c.id, what, x: c.x, z: c.z, tx: x, tz: z })
const ready = (m: Mind, k: string, cd: number): boolean => { if ((m.cd[k] ?? 0) > 0) return false; m.cd[k] = cd; return true }

// ───────────── Runa ─────────────
function bolt(w: World, x: number, z: number, first: Enemy, jumps: number, mult: number): void {
  const seen = new Set<number>()
  let cx = x, cz = z, e: Enemy | null = first
  for (let i = 0; i <= jumps && e; i++) {
    seen.add(e.id)
    w.emit({ e: 'beam', x: cx, z: cz, x2: e.x, z2: e.z, element: 'blitz', w: i ? 0.25 : 0.4 })
    const burst = w.mate('runa', 'ru8') && (e.frozen > 0 || e.stun > 0.3)
    cx = e.x; cz = e.z
    w.hurt(e, mult, 'blitz', { fx: x, fz: z, pierce: true, knock: 1, by: 'runa' })
    if (!e.dead && w.mate('runa', 'ru4')) w.ignite(e, mult * 0.35, 2.5)
    if (burst) w.explode(cx, cz, 2.6, mult * 1.2, 'blitz', { big: 0, noCombo: true, knock: 3 })
    e = pick(w, cx, cz, 5, (q, d) => (seen.has(q.id) ? -1e9 : -d))
    if (e && seen.has(e.id)) e = null
  }
}
function storm(w: World, x: number, z: number, r: number, n: number, mult: number): void {
  for (let i = 0; i < n; i++) w.after(0.12 + i * 0.13, () => {
    const t = pick(w, x + w.rng.range(-r, r) * 0.5, z + w.rng.range(-r, r) * 0.5, r, () => w.rng.next())
    const px = t ? t.x : x + w.rng.range(-r, r), pz = t ? t.z : z + w.rng.range(-r, r)
    w.emit({ e: 'beam', x: px + 1.5, z: pz - 7, x2: px, z2: pz, element: 'blitz', w: 0.5 })
    w.explode(px, pz, 2.2, mult, 'blitz', { big: 0, noCombo: true, knock: 3 })
  })
}
function runa(w: World, c: Companion, m: Mind): void {
  const h = w.hero
  // hält sich hinter dem Helden und weicht der Horde aus
  let gx = h.x - Math.cos(h.dir) * 3.2, gz = h.z - Math.sin(h.dir) * 3.2
  for (const e of w.near(c.x, c.z, 2.6)) { const d = Math.sqrt(w.d2(e.x, e.z, c.x, c.z)) || 1; gx += ((c.x - e.x) / d) * 1.2; gz += ((c.z - e.z) / d) * 1.2 }
  for (const t of w.telegraphs) if (t.hostile && t.shape === 'kreis' && w.d2(t.x, t.z, c.x, c.z) < (t.r + 0.6) ** 2) { gx += c.x - t.x; gz += c.z - t.z }
  moveTo(w, c, gx, gz, w.d2(c.x, c.z, h.x, h.z) > 64 ? 11 : 7.6, 0.8)
  const mult = 1.5
  if (c.attackCd <= 0) {
    const e = pick(w, c.x, c.z, 11, (q, d) => -d + (q.elite ? 4 : 0) + (q.held ? 3 : 0))
    if (e && w.grid.sight(c.x, c.z, e.x, e.z)) {
      c.attackCd = 0.95; c.attackT = 0.35; c.dir = Math.atan2(e.z - c.z, e.x - c.x)
      bolt(w, c.x, c.z, e, w.mate('runa', 'ru1') ? 6 : 2, mult)
      // Zwei kreisende Laternen schießen mit
      if (w.mate('runa', 'ru2')) for (let i = 0; i < 2; i++) w.after(0.2 + i * 0.2, () => {
        const a = w.time * 3 + i * Math.PI, x = c.x + Math.cos(a) * 1.8, z = c.z + Math.sin(a) * 1.8
        const q = pick(w, x, z, 10, (_e, d) => -d + w.rng.range(0, 6))
        if (q) { w.shoot('laterne', x, z, Math.atan2(q.z - z, q.x - x), 16, mult * 0.8, { life: 0.8, pierce: 2, r: 0.5, element: 'blitz', src: 'runa' }); }
      })
    } else c.attackCd = 0.2
    // Siegel zählt auch
    if (!e) for (const s of w.seals) if (!s.dead && w.d2(s.x, s.z, c.x, c.z) < 90) { c.attackCd = 0.95; c.attackT = 0.35; w.emit({ e: 'beam', x: c.x, z: c.z, x2: s.x, z2: s.z, element: 'blitz', w: 0.4 }); w.hurtSeals(s.x, s.z, 0.5, mult); break }
  }
  if (w.mate('runa', 'ru3') && w.near(h.x, h.z, 3.4).length >= 7 && ready(m, 'blend', 11)) {
    c.skillT = 0.8
    shine(w, c, 'blend', h.x, h.z)
    w.emit({ e: 'ring', x: h.x, z: h.z, r: 7, element: 'blitz' })
    for (const e of w.near(h.x, h.z, 7)) { w.hurt(e, 1, 'blitz', { fx: h.x, fz: h.z, knock: 7, pierce: true, by: 'runa' }); if (!e.dead && !w.isBoss(e)) e.stun = Math.max(e.stun, 1.8) }
  }
  if (w.mate('runa', 'ru5')) for (const f of w.fields) if ((f.kind === 'sog' && f.data !== 9 || f.kind === 'schlund') && f.t > 0.7 && f.n >= 4 && ready(m, 'gewitter', 6)) { c.skillT = 0.8; shine(w, c, 'gewitter', f.x, f.z); storm(w, f.x, f.z, 3.2, 8, 3); break }
  if (w.mate('runa', 'ru6') && h.hp < w.build.maxHp * 0.45 && ready(m, 'heil', 16)) { c.skillT = 0.8; shine(w, c, 'heil', h.x, h.z); w.addField('heil', h.x, h.z, 3, 6, 0.03, 'blitz') }
  if (w.mate('runa', 'ru7') && (m.cd.gross ?? 0) <= 0) {
    const e = pick(w, h.x, h.z, 12, (q) => w.near(q.x, q.z, 3).length + w.rng.next())
    if (e) {
      m.cd.gross = 15; c.skillT = 0.8
      const x = e.x, z = e.z
      w.emit({ e: 'meteor', x, z, r: 5, t: 0.8 })
      w.after(0.8, () => { w.explode(x, z, 5, 9, 'feuer', { big: 2, burn: true, knock: 9 }); w.addField('feuer', x, z, 2.6, 4, 1, 'feuer') })
    }
  }
  if (onUlt(w, c, m) && w.mate('runa', 'ru10')) { c.skillT = 0.8; shine(w, c, 'gewitter', h.x, h.z); storm(w, h.x, h.z, 11, 26, 4) }
}

// ───────────── Brumm ─────────────
function stomp(w: World, c: Companion, m: Mind): void {
  const g = c.giant ? 1.8 : 1, x = c.x, z = c.z
  c.skillT = 0.8
  // br7: zieht erst heran
  if (w.mate('brumm', 'br7')) for (const e of w.near(x, z, 9 * g)) w.push(e, x, z, -13)
  w.after(0.35, () => {
    if (c.down > 0) return
    shine(w, c, 'stampfer', c.x, c.z)
    w.explode(c.x, c.z, 4.6 * g, 4.5 * g, 'stein', { big: 1, knock: w.mate('brumm', 'br7') ? 3 : 9 })
    for (const e of w.near(c.x, c.z, 4.6 * g)) if (!w.isBoss(e)) e.stun = Math.max(e.stun, 0.8)
    if (w.mate('brumm', 'br4')) for (let i = 0; i < 6; i++) for (let k = 1; k <= 4; k++) {
      const a = (i / 6) * 6.283, px = c.x + Math.cos(a) * (2.5 + k * 1.9), pz = c.z + Math.sin(a) * (2.5 + k * 1.9)
      w.after(k * 0.07, () => { if (w.grid.walkable(px, pz)) w.explode(px, pz, 1.4, 2.5, 'stein', { big: 0, knock: 5, noCombo: true }) })
    }
  })
  void m
}
function brumm(w: World, c: Companion, m: Mind): void {
  const h = w.hero, g = c.giant ? 1.8 : 1
  if (onUlt(w, c, m) && w.mate('brumm', 'br10')) { c.giant = 10; c.hp = c.maxHp; shine(w, c, 'riese', c.x, c.z); w.explode(c.x, c.z, 6, 6, 'stein', { big: 2, knock: 12 }) }
  // Lawine: rollt durch die Horde
  if (m.roll > 0) {
    m.roll -= DT; c.moving = true; c.phase += DT * 24; c.skillT = Math.max(c.skillT, 0.05)
    const r = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }
    w.grid.resolve(c.x + m.rx * 17 * DT, c.z + m.rz * 17 * DT, 0.8, true, r)
    c.x = r.x; c.z = r.z
    if (r.hit) { const d = m.rx * r.nx + m.rz * r.nz; m.rx -= 2 * d * r.nx; m.rz -= 2 * d * r.nz }
    c.dir = Math.atan2(m.rz, m.rx)
    for (const e of w.near(c.x, c.z, 1.9 * g)) if (e.cdB <= w.time) { e.cdB = w.time + 0.35; w.hurt(e, 4 * g, 'stein', { fx: c.x, fz: c.z, knock: 12, pierce: true, by: 'brumm' }) }
    return
  }
  const e = pick(w, h.x, h.z, 10, (q, d) => -d * 0.6 - Math.sqrt(w.d2(q.x, q.z, c.x, c.z)) * 0.5 + (q.elite ? 5 : 0) + (w.isBoss(q) ? 8 : 0))
  const reach = 2.4 * g
  if (e) moveTo(w, c, e.x, e.z, c.giant ? 7 : 6, reach + e.r - 0.5)
  else moveTo(w, c, h.x + Math.cos(h.dir) * 2.6, h.z + Math.sin(h.dir) * 2.6, w.d2(c.x, c.z, h.x, h.z) > 49 ? 9.5 : 6, 1.2)
  // Felswurf und Steinschild brauchen keinen Gegner in der Nähe
  if (w.mate('brumm', 'br1') && ready(m, 'fels', 5)) {
    const t = pick(w, h.x, h.z, 16, (q) => w.near(q.x, q.z, 2.6).length - (w.d2(q.x, q.z, c.x, c.z) < 16 ? 9 : 0))
    if (t) { c.attackT = 0.35; const life = 0.75, p = w.shoot('fels', c.x, c.z, 0, 0, 5.5 * g, { life, r: 3, element: 'stein', size: 1.4, src: 'brumm' }); if (p) { p.vx = (t.x - c.x) / life; p.vz = (t.z - c.z) / life } }
  }
  if (w.mate('brumm', 'br3') && h.hp < w.build.maxHp * 0.4 && ready(m, 'schild', 18)) { h.shield = Math.max(h.shield, w.build.maxHp * 0.4); shine(w, c, 'schild', h.x, h.z) }
  if (!e) return
  const d = Math.sqrt(w.d2(e.x, e.z, c.x, c.z)) - e.r
  if (c.attackCd <= 0 && d < reach) {
    c.attackCd = 1.15; c.attackT = 0.35; c.dir = Math.atan2(e.z - c.z, e.x - c.x)
    const dir = c.dir
    w.after(0.16, () => {
      const x = c.x + Math.cos(dir) * 1.7 * g, z = c.z + Math.sin(dir) * 1.7 * g
      shine(w, c, 'schlag', x, z)
      for (const q of w.near(x, z, 2.2 * g)) w.hurt(q, 2.6 * g, 'stein', { fx: c.x, fz: c.z, knock: 10, pierce: true, by: 'brumm' })
      w.hurtSeals(x, z, 2.2 * g, 2.6 * g)
      if (w.mate('brumm', 'br5')) {
        // Rauswurf, am liebsten über eine offene Kante
        const v = pick(w, c.x, c.z, 3, (q) => (q.elite ? 2 : 0) + w.rng.next())
        if (v && !w.isBoss(v)) { const t = edge(w, c.x, c.z) ?? { x: Math.cos(dir), z: Math.sin(dir) }; v.kx = t.x * 28; v.kz = t.z * 28; v.stun = Math.max(v.stun, 1) }
      }
    })
  }
  if (c.skillCd <= 0 && w.near(c.x, c.z, 4.6).length >= 4) { c.skillCd = c.giant ? 3 : 7; stomp(w, c, m) }
  if (w.mate('brumm', 'br6') && w.near(c.x, c.z, 7).length >= 9 && ready(m, 'lawine', 12)) { m.roll = 1.9; const a = Math.atan2(e.z - c.z, e.x - c.x); m.rx = Math.cos(a); m.rz = Math.sin(a) }
}
/** Richtung zur nächsten offenen Turmkante, falls nah. */
function edge(w: World, x: number, z: number): { x: number; z: number } | null {
  for (let r = 2; r <= 10; r += 2) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
    if (!w.grid.walkable(px, pz) && !w.grid.solidPos(px, pz) && w.grid.sight(x, z, px - Math.cos(a), pz - Math.sin(a))) return { x: Math.cos(a), z: Math.sin(a) }
  }
  return null
}
export type { CompanionId }
