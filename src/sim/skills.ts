// Alle neun Fähigkeiten, ihre Knoten, bleibende Flächen und Geschosse.
import { CELL, VOID } from './grid'
import type { Enemy, Input, Projectile, SkillId } from './types'
import { DT, segDist, type World } from './world'

/** slot -1 = Echo/ausgelöst durch andere Dinge. */
export function castSkill(w: World, id: SkillId, ax: number, az: number, slot: number, mult: number): void {
  const h = w.hero
  const { dmg: base, size } = w.skill(id)
  const dmg = base * mult
  const dir = Math.atan2(az - h.z, ax - h.x)
  const dist = Math.hypot(ax - h.x, az - h.z)
  const clampTo = (max: number) => {
    const d = Math.min(max, dist)
    return { x: h.x + Math.cos(dir) * d, z: h.z + Math.sin(dir) * d }
  }
  w.emit({ e: 'cast', skill: id, x: h.x, z: h.z, tx: ax, tz: az, rank: w.build.ranks[id] ?? 1 })
  switch (id) {
    case 'feuerball': {
      const n = w.has('fb5') ? 3 : 1
      for (let i = 0; i < n; i++) {
        const p = w.shoot('feuerball', h.x, h.z, dir + (i - (n - 1) / 2) * 0.3, 21, dmg, { life: 1.1, r: 0.55 * size, element: 'feuer', size })
        if (p) { p.x += Math.cos(dir) * 0.8; p.z += Math.sin(dir) * 0.8 }
      }
      break
    }
    case 'frostwoge': {
      frostWave(w, h.x, h.z, 6.5 * size, dmg)
      if (w.has('fr2')) w.addField('eis', h.x, h.z, 6.5 * size, 6, 0, 'frost')
      break
    }
    case 'sonnensturz': {
      const p = clampTo(16)
      const strike = (x: number, z: number, s: number, d: number, t: number) => {
        w.emit({ e: 'meteor', x, z, r: 8 * s, t })
        w.after(t, () => meteorHit(w, x, z, s, d))
      }
      strike(p.x, p.z, size, dmg, 0.75)
      if (w.has('so1')) {
        for (let i = 0; i < 2; i++) {
          const a = dir + (i ? 2.1 : -2.1)
          w.after(0.35 + i * 0.35, () => strike(p.x + Math.cos(a) * 8, p.z + Math.sin(a) * 8, size * 0.7, dmg * 0.6, 0.75))
        }
      }
      swordRain(w, p.x, p.z)
      break
    }
    case 'sog': {
      const p = clampTo(13)
      const spots = w.has('sg4') ? [[-0.55, 5], [0.55, 5]] : [[0, 0]]
      for (const [a, o] of spots) {
        const f = w.addField('sog', p.x + Math.cos(dir + Math.PI / 2) * Math.sign(a) * o, p.z + Math.sin(dir + Math.PI / 2) * Math.sign(a) * o, 6.2 * size, 2.6, dmg, 'raum')
        f.data = w.has('sg4') ? 1 : 0
      }
      break
    }
    case 'phasensprung':
      blink(w, ax, az, dmg, size)
      if (slot >= 0 && w.has('ph2')) {
        // Jeder zweite Sprung ist sofort danach frei
        if (blinkState.get(w)) blinkState.set(w, false)
        else { blinkState.set(w, true); h.cd[slot] = 0.22 }
      }
      break
    case 'sternenschlund': {
      const p = clampTo(15)
      const f = w.addField('schlund', p.x, p.z, 10 * size, 4.6, dmg, 'raum')
      f.data = size
      swordRain(w, p.x, p.z)
      break
    }
    case 'klingenwirbel': {
      // Als Echo läuft der Wirbel entsprechend länger
      h.whirl = slot < 0 ? h.whirl + 2.2 : 2.2; h.whirlSpent = 0
      break
    }
    case 'donnerstoss': {
      h.thrust = Math.min(9.5, Math.max(4, dist)) / 30
      if (w.has('ds4')) h.thrust *= 1.5
      h.thrustDx = Math.cos(dir); h.thrustDz = Math.sin(dir); h.thrustDist = 0
      h.iframes = Math.max(h.iframes, h.thrust + 0.15)
      thrustState.set(w, { slot, kills: w.kills, dmg, size })
      break
    }
    case 'himmelsschnitt': {
      skyCut(w, h.x, h.z, dir, dmg, size)
      if (w.has('hs1')) w.after(0.28, () => skyCut(w, ax, az, dir + Math.PI / 2, dmg * 0.7, size))
      if (w.has('hs3')) {
        // Tausend Schnitte: springt danach von Gegner zu Gegner
        for (let i = 0; i < 14; i++) w.after(0.45 + i * 0.07, () => {
          const c = w.enemies.filter((e) => !e.dead && e.state !== 'fall' && w.d2(e.x, e.z, w.hero.x, w.hero.z) < 400)
          if (!c.length) return
          const e = w.rng.pick(c), a = w.rng.range(0, 6.28)
          w.emit({ e: 'slash', x: e.x - Math.cos(a) * 3, z: e.z - Math.sin(a) * 3, x2: e.x + Math.cos(a) * 3, z2: e.z + Math.sin(a) * 3, w: 0.6, big: false })
          for (const q of w.near(e.x, e.z, 2)) w.hurt(q, dmg * 0.22, 'klinge', { fx: e.x, fz: e.z, knock: 2, pierce: true })
        })
      }
      swordRain(w, ax, az)
      break
    }
  }
}
const blinkState = new WeakMap<World, boolean>()
const thrustState = new WeakMap<World, { slot: number; kills: number; dmg: number; size: number }>()

/** Schwertgeist-Ast: Jede Ultimate lässt Schwerter regnen. */
function swordRain(w: World, x: number, z: number): void {
  if (!w.has('sw3')) return
  for (let i = 0; i < 16; i++) w.after(0.3 + i * 0.09, () => {
    const a = w.rng.range(0, 6.28), d = w.rng.range(0, 9)
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
    w.emit({ e: 'slash', x: px, z: pz - 0.8, x2: px, z2: pz + 0.8, w: 0.5, big: false })
    w.explode(px, pz, 2, 3.4, 'klinge', { big: 0, knock: 5 })
  })
}

function frostWave(w: World, x: number, z: number, r: number, dmg: number, echo = false): void {
  w.emit({ e: 'ring', x, z, r, element: 'frost' })
  w.emit({ e: 'explosion', x, z, r: r * 0.5, element: 'frost', big: echo ? 0 : 2 })
  let n = 0
  const list = w.near(x, z, r)
  for (const e of list) {
    w.hurt(e, dmg, 'frost', { fx: x, fz: z, knock: 1, pierce: true })
    if (e.dead) continue
    w.freezeEnemy(e, 2.6)
    n++
  }
  w.hurtSeals(x, z, r, dmg)
  for (const f of w.fields) if (f.kind === 'sog' && f.element !== 'frost' && w.d2(f.x, f.z, x, z) < (r + f.r * 0.5) ** 2) {
    f.element = 'frost'; f.life += 0.8
    w.combo('eiskern', f.x, f.z, f.n)
  }
  if (!echo && w.has('fr3')) {
    const src = list.filter((e) => !e.dead)
    const spots = src.length <= 7 ? src : Array.from({ length: 7 }, () => w.rng.pick(src))
    spots.forEach((e, i) => w.after(0.55 + i * 0.09, () => frostWave(w, e.x, e.z, 3.2, dmg * 0.45, true)))
  }
  if (!echo && n >= 12 && w.has('fr5')) {
    w.hero.shield = Math.max(w.hero.shield, w.build.maxHp * 0.35)
    const s = w.build.slots.indexOf('frostwoge')
    if (s >= 0) w.after(0.02, () => { w.hero.cd[s] *= 0.5 })
  }
}

function meteorHit(w: World, x: number, z: number, size: number, dmg: number): void {
  let r = 8 * size, d = dmg
  const s = w.fields.find((f) => f.kind === 'schlund' && w.d2(f.x, f.z, x, z) < (f.r * 0.7 + 3) ** 2)
  if (s) { s.life = Math.min(s.life, s.t + 0.05); r *= 1.9; d *= 3; w.combo('supernova', x, z, s.n) }
  w.freeze = Math.max(w.freeze, 0.13)
  consumeSog(w, x, z, r, d)
  w.explode(x, z, r, d, 'feuer', { big: 3, knock: 17, burn: true, wall: 1, debris: true })
  // Krater nur auf festem Boden, sonst auf der nächsten Bodenstelle
  const p = w.grid.walkable(x, z) ? { x, z } : w.freeSpot(x, z)
  const lava = w.addField('lava', p.x, p.z, 4.3 * size, Infinity, 1.6 * Math.max(1, dmg / 24), 'feuer')
  if (w.has('so2')) lava.data = 1
  if (w.has('so3')) lava.n = 1
}

function skyCut(w: World, x: number, z: number, dir: number, dmg: number, size: number): void {
  const L = 60, wd = 2.2 * size
  const x1 = x - Math.cos(dir) * 5, z1 = z - Math.sin(dir) * 5, x2 = x + Math.cos(dir) * L, z2 = z + Math.sin(dir) * L
  w.emit({ e: 'slash', x: x1, z: z1, x2, z2, w: wd, big: true })
  w.freeze = Math.max(w.freeze, 0.16)
  for (const e of w.enemies) {
    if (e.dead || segDist(e.x, e.z, x1, z1, x2, z2) > wd + e.r) continue
    const side = Math.sign((e.z - z) * Math.cos(dir) - (e.x - x) * Math.sin(dir)) || 1
    w.hurt(e, dmg * (e.burn > 0 ? 1.4 : 1), 'klinge', { fx: e.x + Math.sin(dir) * side, fz: e.z - Math.cos(dir) * side, knock: 13, pierce: true, big: true })
  }
  for (const s of w.seals) if (!s.dead && segDist(s.x, s.z, x1, z1, x2, z2) < wd + 1) w.hurtSeals(s.x, s.z, 0.1, dmg)
  // Mauern entlang der Linie
  const g = w.grid
  let last = 0
  for (let i = 0; i < (L + 5) * 2; i++) {
    const px = x1 + Math.cos(dir) * i * 0.5, pz = z1 + Math.sin(dir) * i * 0.5
    if (g.atPos(px, pz) !== VOID) last = i
    for (const o of [-wd * 0.7, 0, wd * 0.7]) {
      const qx = px - Math.sin(dir) * o, qz = pz + Math.cos(dir) * o
      if (g.solidPos(qx, qz)) w.breakCell(Math.floor(qx / CELL), Math.floor(qz / CELL), qx - Math.cos(dir), qz - Math.sin(dir), 'klinge')
    }
  }
  const f = w.addField('riss', x1, z1, wd * 0.6, Infinity, 1.4 * Math.max(1, dmg / 28), 'klinge')
  f.x2 = x1 + Math.cos(dir) * last * 0.5; f.z2 = z1 + Math.sin(dir) * last * 0.5
  if (w.has('hs2')) f.data = 1
}

function blink(w: World, ax: number, az: number, dmg: number, size: number): void {
  const h = w.hero, g = w.grid
  const dir = Math.atan2(az - h.z, ax - h.x), max = Math.min(10, Math.max(3, Math.hypot(ax - h.x, az - h.z)))
  const through = w.has('ph4')
  let bx = h.x, bz = h.z
  for (let d = 0.5; d <= max; d += 0.5) {
    const x = h.x + Math.cos(dir) * d, z = h.z + Math.sin(dir) * d
    if (g.solidPos(x, z)) {
      if (!through) break
      w.breakCell(Math.floor(x / CELL), Math.floor(z / CELL), h.x, h.z, 'raum')
    }
    if (g.atPos(x, z) === VOID) break
    bx = x; bz = z
  }
  const sx = h.x, sz = h.z
  h.x = bx; h.z = bz; h.px = bx; h.pz = bz
  h.iframes = Math.max(h.iframes, 0.35)
  w.emit({ e: 'blink', x: sx, z: sz, x2: bx, z2: bz })
  const r = 3 * size
  w.explode(sx, sz, r, dmg * 0.8, 'raum', { big: 1, knock: 5 })
  w.explode(bx, bz, r, dmg, 'raum', { big: 1, knock: 7 })
  if (w.has('ph1')) {
    const f = w.addField('raumriss', sx, sz, 1.1 * size, 2.8, dmg * 0.22, 'raum')
    f.x2 = bx; f.z2 = bz
  }
  if (w.has('ph3')) w.addField('nachbild', sx, sz, 3.6 * size, 1.8, dmg * 1.4, 'raum')
  if (w.has('ph5')) w.slow = Math.max(w.slow, 1.3)
  // Kombo Raumfaltung: der Sprung führt durch einen Sog
  for (const f of w.fields) {
    if (f.kind !== 'sog' || f.t >= f.life || segDist(f.x, f.z, sx, sz, bx, bz) > Math.max(2.4, f.r * 0.55)) continue
    const held = w.near(f.x, f.z, f.r * 0.7).filter((e) => !w.anchored(e))
    f.life = 0
    for (const e of held) {
      const a = w.rng.range(0, 6.28), q = w.rng.range(1.2, 2.6)
      const p = g.walkable(bx + Math.cos(a) * q, bz + Math.sin(a) * q) ? { x: bx + Math.cos(a) * q, z: bz + Math.sin(a) * q } : { x: bx, z: bz }
      e.x = e.px = p.x; e.z = e.pz = p.z; e.kx = e.kz = 0; e.stun = 1
    }
    w.combo('raumfaltung', bx, bz, held.length)
    w.after(0.18, () => w.explode(bx, bz, 4.6 * size, dmg * (1.4 + held.length * 0.08), 'raum', { big: 2, knock: 15 }))
  }
}

/** Feuer in einem Sog: alles geht auf einmal hoch. */
function consumeSog(w: World, x: number, z: number, r: number, dmg: number): void {
  for (const f of w.fields) {
    if (f.kind !== 'sog' || f.data === 9 || f.t >= f.life || w.d2(f.x, f.z, x, z) > (r + f.r * 0.45) ** 2) continue
    const n = f.n
    f.life = 0
    w.combo('implosionsbrand', f.x, f.z, n)
    w.freeze = Math.max(w.freeze, 0.07)
    w.explode(f.x, f.z, f.r * 1.05, dmg * (1.2 + Math.min(40, n) * 0.07), 'feuer', { big: 2, knock: 13, burn: true, wall: w.has('fb3') ? 0.8 : 0, debris: w.has('fb4') })
    w.addField('feuer', f.x, f.z, f.r * 0.5, 4, 1, 'feuer')
  }
}

function fireballHit(w: World, p: Projectile): void {
  const big = w.has('fb1')
  const r = (big ? 3.7 : 2.1) * p.size
  const boom = () => {
    consumeSog(w, p.x, p.z, r, p.power)
    w.explode(p.x, p.z, r, p.power, 'feuer', { big: big ? 1 : 0, knock: w.has('fb2') ? 3 : 6, burn: true, wall: w.has('fb3') ? 0.75 : 0, debris: w.has('fb4') })
    if (w.has('fb4')) {
      w.addField('feuer', p.x, p.z, r * 0.6, 3.5, 0.9, 'feuer')
      for (let i = 0; i < 4; i++) w.shoot('truemmer', p.x, p.z, w.rng.range(0, 6.28), w.rng.range(7, 13), p.power * 0.35, { life: 0.5, pierce: 9, r: 0.55, element: 'feuer' })
    }
  }
  if (w.has('fb2')) {
    // Explosion saugt erst an
    w.emit({ e: 'ring', x: p.x, z: p.z, r: r * 1.7, element: 'raum' })
    for (const e of w.near(p.x, p.z, r * 1.8)) if (!w.anchored(e)) {
      const d = Math.hypot(e.x - p.x, e.z - p.z)
      e.kx = ((p.x - e.x) / (d || 1)) * d * 6.5; e.kz = ((p.z - e.z) / (d || 1)) * d * 6.5
      e.stun = Math.max(e.stun, 0.3)
    }
    w.after(0.2, boom)
  } else boom()
}

const orbT = new WeakMap<World, { a: number; b: number; c: number }>()
/** Laufende Fähigkeiten und Dauerwirkungen des Helden. */
export function updateSkills(w: World): void {
  const h = w.hero
  if (h.dead) { h.whirl = 0; h.thrust = 0; return }
  // Klingenwirbel
  if (h.whirl > 0) {
    const before = h.whirlSpent
    h.whirl -= DT; h.whirlSpent += DT
    const { dmg, size } = w.skill('klingenwirbel')
    const r = 3.4 * size
    if (Math.floor(before / 0.15) !== Math.floor(h.whirlSpent / 0.15)) {
      for (const e of w.near(h.x, h.z, r)) w.hurt(e, dmg, 'klinge', { fx: h.x, fz: h.z, knock: w.has('kw3') ? -3 : 2.5, canCrit: true })
      w.hurtSeals(h.x, h.z, r, dmg)
      if (w.has('kw4')) w.breakWalls(h.x, h.z, r * 0.72, 'klinge')
    }
    if (w.has('kw3')) for (const e of w.near(h.x, h.z, r * 2)) if (!w.anchored(e)) {
      const d = Math.hypot(e.x - h.x, e.z - h.z)
      if (d > 1.6) { e.kx += ((h.x - e.x) / d) * 38 * DT; e.kz += ((h.z - e.z) / d) * 38 * DT }
    }
    if (w.has('kw2') && Math.floor(before / 0.22) !== Math.floor(h.whirlSpent / 0.22))
      for (let i = 0; i < 3; i++) w.shoot('klinge', h.x, h.z, h.whirlSpent * 5 + i * 2.094, 17, dmg * 1.3, { life: 0.6, pierce: 5, r: 0.55, element: 'klinge', size })
    // Kombo Klingensturm
    for (const f of w.fields) if (f.kind === 'sog' && f.t < f.life && f.data !== 9 && w.d2(f.x, f.z, h.x, h.z) < (f.r * 0.6 + 1.5) ** 2) {
      f.life = 0
      w.combo('klingensturm', f.x, f.z, f.n)
      const k = w.addField('klingensturm', f.x, f.z, 4.4 * size, 5, dmg * 1.1, 'klinge')
      k.vx = Math.cos(h.dir) * 4; k.vz = Math.sin(h.dir) * 4
    }
    if (h.whirl <= 0 && w.has('kw5')) {
      w.emit({ e: 'ring', x: h.x, z: h.z, r: r * 2.2, element: 'klinge' })
      w.freeze = Math.max(w.freeze, 0.05)
      for (const e of w.near(h.x, h.z, r * 2.2)) w.hurt(e, dmg * 5, 'klinge', { fx: h.x, fz: h.z, knock: 18, pierce: true, big: true })
    }
  }
  // Donnerstoß
  if (h.thrust > 0) {
    const s = thrustState.get(w)!
    h.thrust -= DT
    h.thrustDist += 30 * DT
    const r = 2.1 * s.size
    for (const e of w.near(h.x + h.thrustDx, h.z + h.thrustDz, r)) {
      if (w.anchored(e)) continue
      const f = 1 - Math.min(0.6, e.r * 0.25)
      e.kx = h.thrustDx * 31 * f; e.kz = h.thrustDz * 31 * f
      e.stun = Math.max(e.stun, 0.4)
      if (e.cdB <= w.time) { e.cdB = w.time + 0.5; w.hurt(e, s.dmg * 0.4, 'klinge', { fx: h.x, fz: h.z, pierce: true }) }
    }
    if (w.has('ds5') && Math.floor(h.thrustDist / 1.8) !== Math.floor((h.thrustDist - 30 * DT) / 1.8)) {
      const x = h.x, z = h.z
      w.after(0.35, () => w.explode(x, z, 2.1, s.dmg * 0.45, 'stein', { big: 0, knock: 5 }))
    }
    const wall = w.grid.solidPos(h.x + h.thrustDx * 1.1, h.z + h.thrustDz * 1.1)
    if (wall && w.has('ds4') && w.has('ds1')) w.breakWalls(h.x + h.thrustDx * 1.6, h.z + h.thrustDz * 1.6, 1.6, 'klinge')
    else if (wall) h.thrust = 0
    if (h.thrust <= 0) {
      h.thrust = 0
      const x = h.x + h.thrustDx * 1.5, z = h.z + h.thrustDz * 1.5
      const m = w.has('ds4') ? 1 + h.thrustDist * 0.09 : 1
      w.freeze = Math.max(w.freeze, 0.06)
      w.explode(x, z, 2.9 * s.size, s.dmg * m, 'klinge', { big: w.has('ds4') ? 2 : 1, knock: 17 })
      if (w.has('ds2')) w.chain(x, z, 8, s.dmg * 0.5)
      if (w.has('ds3') && s.slot >= 0 && w.kills - s.kills >= 3) h.cd[s.slot] = Math.min(h.cd[s.slot], 0.25)
    }
  }
  // Begleitende Kräfte aus den versiegelten Ästen
  let o = orbT.get(w)
  if (!o) orbT.set(w, (o = { a: 0, b: 0, c: 0 }))
  if (w.has('px2') && (o.a -= DT) <= 0) {
    // Flammengeister: feuern selbst auf Gegner in der Nähe
    const t = nearest(w, h.x, h.z, 11)
    if (t) { o.a = 0.55; w.shoot('feuerball', h.x, h.z, Math.atan2(t.z - h.z, t.x - h.x), 20, w.skill('feuerball').dmg * 0.4, { life: 0.8, r: 0.5, element: 'feuer', size: 0.7 }) }
  }
  if (w.has('sw1') && (o.b -= DT) <= 0) {
    // Geisterklingen
    const c = w.near(h.x, h.z, 9)
    if (c.length) {
      o.b = 0.32
      const t = w.rng.pick(c)
      w.emit({ e: 'slash', x: t.x - 1.2, z: t.z - 1.2, x2: t.x + 1.2, z2: t.z + 1.2, w: 0.35, big: false })
      for (const e of w.near(t.x, t.z, 1.2)) w.hurt(e, 1.4, 'klinge', { fx: h.x, fz: h.z, knock: 2, canCrit: true })
    }
  }
  if (w.has('lw4') && (o.c -= DT) <= 0) {
    // Kreisende kleine Schwerkraftkerne reißen Gegner in der Nähe herum
    o.c = 0.25
    for (let i = 0; i < 2; i++) {
      const a = w.time * 2.4 + i * Math.PI, x = h.x + Math.cos(a) * 4.2, z = h.z + Math.sin(a) * 4.2
      for (const e of w.near(x, z, 2)) { w.hurt(e, 0.7, 'raum', { fx: x, fz: z, pierce: true }); w.push(e, x, z, -6) }
      w.emit({ e: 'ring', x, z, r: 1.8, element: 'raum' })
    }
  }
}
export function nearest(w: World, x: number, z: number, r: number): Enemy | null {
  let best: Enemy | null = null, bd = r * r
  for (const e of w.enemies) { if (e.dead || e.state === 'fall' || e.spawn < 0.5) continue; const d = w.d2(e.x, e.z, x, z); if (d < bd) { bd = d; best = e } }
  return best
}

export function updateFields(w: World, dt: number, input: Input): void {
  const h = w.hero
  for (const e of w.enemies) e.held = 0
  for (let i = 0; i < w.fields.length; i++) {
    const f = w.fields[i]
    f.t += dt
    f.tick -= dt
    const due = f.tick <= 0
    switch (f.kind) {
      case 'feuer': case 'lava': {
        if (f.kind === 'lava' && f.data === 1 && f.r < 9) f.r += dt * 0.35
        if (due) {
          f.tick = 0.4
          for (const e of w.near(f.x, f.z, f.r)) { w.hurt(e, f.power * 0.4, 'feuer', { dot: true }); if (!e.dead) w.ignite(e, f.power * 0.5, 2) }
          if (f.kind === 'lava' && f.n === 1 && w.rng.chance(0.3)) {
            const t = nearest(w, f.x, f.z, 13)
            if (t) w.shoot('feuerball', f.x, f.z, Math.atan2(t.z - f.z, t.x - f.x), 17, f.power * 1.6, { life: 0.9, r: 0.5, element: 'feuer', size: 0.8 })
          }
        }
        break
      }
      case 'sog': {
        if (w.has('sg3') && f.n >= 0 && f.data !== 9) {
          const d = Math.hypot(input.ax - f.x, input.az - f.z), s = Math.min(d, 7.5 * dt)
          if (d > 0.3) { const nx = f.x + ((input.ax - f.x) / d) * s, nz = f.z + ((input.az - f.z) / d) * s; if (!w.grid.solidPos(nx, nz)) { f.x = nx; f.z = nz } }
        }
        if (f.data === 1) for (const g of w.fields) if (g !== f && g.kind === 'sog' && g.data === 1 && g.t < g.life) {
          // Zwillinge ziehen sich an und verschmelzen
          const d = Math.hypot(g.x - f.x, g.z - f.z)
          if (d < 1.2) { g.life = 0; f.data = 0; f.r *= 1.35; f.power *= 1.9; f.life += 1; w.emit({ e: 'explosion', x: f.x, z: f.z, r: f.r * 0.6, element: 'raum', big: 1 }) }
          else { f.x += ((g.x - f.x) / d) * 4 * dt; f.z += ((g.z - f.z) / d) * 4 * dt }
        }
        let n = 0
        for (const e of w.near(f.x, f.z, f.r)) { if (w.anchored(e)) continue; pull(w, e, f.x, f.z, 13, dt, 0.35 + e.r); e.held = f.id; n++ }
        f.n = n
        if (w.has('sg5')) for (const p of w.pickups) if (!p.magnet && w.d2(p.x, p.z, f.x, f.z) < (f.r * 2.2) ** 2) p.magnet = true, p.t = Math.max(p.t, 0.36)
        if (due) {
          f.tick = 0.3
          for (const e of w.near(f.x, f.z, f.r * 0.55)) { w.hurt(e, f.power, 'raum', { dot: true, pierce: true }); if (f.element === 'frost' && !e.dead) w.freezeEnemy(e, 1.4) }
          if (w.has('sg2') && f.data !== 9) {
            w.breakWalls(f.x, f.z, f.r * 0.62, 'raum')
            for (const e of w.near(f.x, f.z, f.r)) if (w.d2(e.x, e.z, f.x, f.z) > (f.r * 0.45) ** 2) w.hurt(e, f.power * 1.6, 'stein', { fx: f.x, fz: f.z, pierce: true, noCombo: true })
          }
        }
        if (f.t >= f.life && f.life > 0.01 && f.data !== 9) {
          if (w.has('lw3') && w.grid.walkable(f.x, f.z)) w.addField('loch', f.x, f.z, 1.9, 6, 0, 'raum')
          if (f.element === 'frost') {
            w.explode(f.x, f.z, f.r, f.power * 9, 'frost', { big: 2, knock: 9, noCombo: true })
            for (let k = 0; k < 14; k++) w.shoot('splitter', f.x, f.z, (k / 14) * 6.28, 17, f.power * 5, { life: 0.5, pierce: 3, r: 0.4, element: 'frost' })
          } else if (w.has('sg1')) w.explode(f.x, f.z, f.r * 0.9, f.power * (7 + f.n * 0.35), 'raum', { big: 2, knock: 12 })
        }
        break
      }
      case 'schlund': {
        const s = f.data
        if (w.has('ss2')) { const t = nearest(w, f.x, f.z, 30); if (t) { const d = Math.hypot(t.x - f.x, t.z - f.z); if (d > 1) { f.x += ((t.x - f.x) / d) * 3.4 * dt; f.z += ((t.z - f.z) / d) * 3.4 * dt } } }
        for (const e of w.near(f.x, f.z, f.r * 1.25)) if (!w.anchored(e)) { pull(w, e, f.x, f.z, 17, dt, 0.2); e.held = f.id }
        if (due) {
          f.tick = 0.25
          const k0 = w.kills
          w.breakWalls(f.x, f.z, f.r * (0.45 + 0.35 * Math.min(1, f.t / 2)), 'raum')
          for (const e of w.near(f.x, f.z, f.r * 0.8)) {
            const near = w.d2(e.x, e.z, f.x, f.z) < (2.4 * s) ** 2
            w.hurt(e, f.power * (near ? 3 : 1), 'raum', { fx: f.x, fz: f.z, pierce: true, canCrit: false })
          }
          w.hurtSeals(f.x, f.z, f.r * 0.8, f.power * 2)
          f.n += w.kills - k0
          if (w.has('ss1') && f.r < 17 * s) f.r += (w.kills - k0) * 0.05
        }
        if (f.t >= f.life) {
          w.explode(f.x, f.z, f.r * 0.7, f.power * 8, 'raum', { big: 3, knock: 14, wall: 0.8 })
          w.freeze = Math.max(w.freeze, 0.1)
          if (w.grid.walkable(f.x, f.z)) w.addField('loch', f.x, f.z, 2.8 * s, Infinity, 0, 'raum')
          if (w.has('ss3')) for (let k = 0; k < 26; k++) w.shoot('klinge', f.x, f.z, (k / 26) * 6.283, 20, f.power * 3, { life: 0.8, pierce: 6, r: 0.6, element: 'raum', size: 1.3 })
        }
        break
      }
      case 'loch': {
        for (const e of w.near(f.x, f.z, f.r + 2.2)) {
          if (w.isBoss(e) || e.leader) continue
          const d2 = w.d2(e.x, e.z, f.x, f.z)
          if (d2 < (f.r * 0.8) ** 2 && e.kind !== 'werfer') w.startFall(e)
          else if (e.kind !== 'werfer') pull(w, e, f.x, f.z, 3.2, dt, 0)
        }
        break
      }
      case 'riss': {
        if (due) {
          f.tick = 0.4
          for (const e of w.enemies) if (!e.dead && e.state !== 'fall' && segDist(e.x, e.z, f.x, f.z, f.x2, f.z2) < f.r + e.r) { w.hurt(e, f.power, 'klinge', { dot: true, noCombo: true }); if (!e.dead) w.ignite(e, f.power * 0.4, 1.5) }
        }
        if (f.data === 1 && Math.floor(f.t / 2.4) !== Math.floor((f.t - dt) / 2.4)) {
          const L = Math.hypot(f.x2 - f.x, f.z2 - f.z), n = Math.min(14, Math.floor(L / 3.5))
          for (let k = 0; k <= n; k++) { const x = f.x + ((f.x2 - f.x) * k) / n, z = f.z + ((f.z2 - f.z) * k) / n; w.after(k * 0.03, () => w.explode(x, z, 2.4, f.power * 2, 'klinge', { big: 0, knock: 8 })) }
        }
        break
      }
      case 'raumriss':
        if (due) { f.tick = 0.2; for (const e of w.near((f.x + f.x2) / 2, (f.z + f.z2) / 2, Math.hypot(f.x2 - f.x, f.z2 - f.z) / 2 + 2)) if (segDist(e.x, e.z, f.x, f.z, f.x2, f.z2) < f.r + e.r) w.hurt(e, f.power, 'raum', { pierce: true, dot: true }) }
        break
      case 'klingensturm': {
        const t = nearest(w, f.x, f.z, 24)
        if (t) { const d = Math.hypot(t.x - f.x, t.z - f.z) || 1; f.vx += ((t.x - f.x) / d) * 22 * dt; f.vz += ((t.z - f.z) / d) * 22 * dt; const s = Math.hypot(f.vx, f.vz); if (s > 7.5) { f.vx *= 7.5 / s; f.vz *= 7.5 / s } }
        if (!w.grid.solidPos(f.x + f.vx * dt, f.z + f.vz * dt)) { f.x += f.vx * dt; f.z += f.vz * dt } else { f.vx *= -0.8; f.vz *= -0.8 }
        for (const e of w.near(f.x, f.z, f.r * 1.25)) if (!w.anchored(e)) pull(w, e, f.x, f.z, 9, dt, 0.8)
        if (due) { f.tick = 0.17; for (const e of w.near(f.x, f.z, f.r * 0.85)) w.hurt(e, f.power, 'klinge', { fx: f.x, fz: f.z, pierce: true }); if (w.has('kw4')) w.breakWalls(f.x, f.z, f.r * 0.5, 'klinge') }
        break
      }
      case 'dampf':
        if (due) { f.tick = 0.35; for (const e of w.near(f.x, f.z, f.r)) { w.hurt(e, f.power, 'stein', { dot: true, pierce: true }); if (!w.isBoss(e)) e.stun = Math.max(e.stun, 0.15) } }
        break
      case 'nachbild':
        if (f.t >= f.life) w.explode(f.x, f.z, f.r, f.power, 'raum', { big: 2, knock: 12 })
        break
      case 'heil':
        if (due) { f.tick = 0.5; if (w.d2(h.x, h.z, f.x, f.z) < f.r * f.r) w.heal(w.build.maxHp * f.power) }
        break
      case 'gefahr':
        if (f.data === 1) {
          const d = Math.hypot(h.x - f.x, h.z - f.z)
          if (d < f.r && d > 0.5 && h.dodgeT <= 0 && h.thrust <= 0) w.dragHero(((f.x - h.x) / d) * 4.6 * dt, ((f.z - h.z) / d) * 4.6 * dt)
          break
        }
        if (due && w.d2(h.x, h.z, f.x, f.z) < (f.r + 0.2) ** 2 && f.t > 0.15) { if (h.dodgeT <= 0) w.damageHero(f.power, f.x, f.z); f.tick = 0.3 }
        break
      case 'eis': break
    }
  }
  let n = 0
  for (const f of w.fields) if (f.t < f.life) w.fields[n++] = f
  w.fields.length = n
}
function pull(w: World, e: Enemy, x: number, z: number, speed: number, dt: number, stop: number): void {
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz)
  if (d < stop) return
  const s = Math.min(speed * (e.elite === 'riesig' ? 0.6 : 1), d * 9)
  // Sog mit leichtem Drall, ersetzt vorhandenen Rückstoß
  const tx = (dx / d) * s - (dz / d) * s * 0.3, tz = (dz / d) * s + (dx / d) * s * 0.3
  const k = Math.min(1, dt * 14)
  e.kx += (tx - e.kx) * k; e.kz += (tz - e.kz) * k
}

export function updateProjectiles(w: World, dt: number, edt: number): void {
  const h = w.hero, g = w.grid
  let n = 0
  const list = w.projectiles, count = list.length
  for (let i = 0; i < count; i++) {
    const p = list[i]
    const d = p.hostile ? edt : dt
    p.t += d
    p.px = p.x; p.pz = p.z
    p.x += p.vx * d; p.z += p.vz * d
    let gone = p.t >= p.life
    if (p.kind === 'truemmer' || p.kind === 'gegnerwurf' || p.kind === 'fels') { const u = Math.min(1, p.t / p.life); p.y = 0.5 + Math.sin(u * Math.PI) * (p.kind === 'truemmer' ? 1.8 : 4) }
    if (p.hostile) {
      if (p.kind !== 'gegnerwurf') {
        if (g.solidPos(p.x, p.z)) gone = true
        else if (w.d2(p.x, p.z, h.x, h.z) < (p.r + 0.4) ** 2 && w.damageHero(p.power, p.x - p.vx, p.z - p.vz)) gone = true
      }
    } else {
      const lob = p.kind === 'fels'
      if (!lob && g.solidPos(p.x, p.z) && p.kind !== 'laterne') {
        p.x = p.px; p.z = p.pz
        gone = true
      }
      if (!lob) for (const e of w.near(p.x, p.z, p.r)) {
        if (p.hit.has(e.id)) continue
        p.hit.add(e.id)
        if (p.kind === 'feuerball') { gone = true; break }
        w.hurt(e, p.power, p.element, { fx: p.x - p.vx, fz: p.z - p.vz, knock: 2.5, canCrit: p.kind === 'pfeil', noCombo: p.kind === 'splitter', by: p.src === 'runa' ? 'runa' : p.src === 'brumm' ? 'brumm' : 'held' })
        if (p.element === 'feuer' && !e.dead) w.ignite(e, p.power * 0.3)
        if (p.kind === 'truemmer' && !w.anchored(e)) e.stun = Math.max(e.stun, 0.15)
        if (--p.pierce < 0) { gone = true; break }
      }
      if (!lob && !gone) for (const s of w.seals) if (!s.dead && w.d2(s.x, s.z, p.x, p.z) < (p.r + 0.9) ** 2 && !p.hit.has(s.id)) { p.hit.add(s.id); if (p.kind === 'feuerball') gone = true; else w.hurtSeals(p.x, p.z, p.r, p.power) }
      if (gone) {
        if (p.kind === 'feuerball') fireballHit(w, p)
        if (p.kind === 'truemmer' && g.walkable(p.x, p.z)) w.addField('feuer', p.x, p.z, 1.3, 3, 0.7, 'feuer')
        if (lob) w.explode(p.x, p.z, p.r, p.power, p.element, { big: 1, knock: 12 })
      }
    }
    if (!gone) list[n++] = p
  }
  // während der Schleife neu entstandene Geschosse behalten
  for (let i = count; i < list.length; i++) list[n++] = list[i]
  list.length = n
}
