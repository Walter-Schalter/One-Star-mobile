// Verhalten der sechs Gegnerarten. Bosse: boss.ts.
import { ENEMIES } from '../data/enemies'
import { updateBoss } from './boss'
import type { Enemy } from './types'
import { DT, angDiff, turn, type World } from './world'

const out = { x: 0, z: 0 }

export function updateEnemies(w: World, edt: number): void {
  const list = w.enemies, count = list.length
  for (let i = 0; i < count; i++) {
    const e = list[i]
    if (e.dead) continue
    e.px = e.x; e.pz = e.z
    if (e.flash > 0) e.flash -= DT
    if (e.state === 'fall') {
      e.t += DT; e.vy -= 26 * DT; e.y += e.vy * DT
      e.x += e.kx * DT * 0.5; e.z += e.kz * DT * 0.5
      if (e.t > 0.9) w.kill(e, 'raum', w.hero.x, w.hero.z, 0, true)
      continue
    }
    if (e.spawn < 1) { e.spawn = Math.min(1, e.spawn + edt * 2.4); continue }
    status(w, e, edt)
    if (e.dead) continue
    knockback(w, e)
    if (e.dead || (e.state as string) === 'fall') continue
    if (e.frozen > 0 || e.stun > 0) { if (e.state === 'angriff') { e.state = 'lauf'; e.t = 0 } continue }
    if (w.isBoss(e)) { updateBoss(w, e, edt); continue }
    brain(w, e, e.elite === 'flink' ? edt * 1.5 : e.chill > 0 ? edt * 0.6 : edt)
    w.separate(e, edt)
  }
}

function status(w: World, e: Enemy, edt: number): void {
  if (e.frozen > 0) { e.frozen -= DT; if (e.frozen <= 0) e.chill = 1.5 }
  else if (e.chill > 0) e.chill -= DT
  if (e.stun > 0) e.stun -= DT
  if (e.shielded > 0) e.shielded -= edt
  if (e.burn > 0) {
    const a = Math.floor(e.burn * 2.5)
    e.burn -= DT
    if (Math.floor(e.burn * 2.5) !== a) {
      if (w.has('px4')) for (const o of w.near(e.x, e.z, 1.5)) if (o.burn <= 0) w.ignite(o, e.burnDmg, 2.5)
      w.hurt(e, e.burnDmg * 0.4, 'feuer', { dot: true, noCombo: true })
    }
    if (e.burn <= 0) e.burnDmg = 0
  }
  if (e.elite === 'brennend') { e.cdB -= 0; if (Math.floor(w.time * 2 + e.id) !== Math.floor((w.time - DT) * 2 + e.id)) w.addField('gefahr', e.x, e.z, 0.9, 2.2, 6, 'feuer') }
}

/** Rückstoß, Sog und der Aufprall an Mauern (Kombo Mauerknall). */
function knockback(w: World, e: Enemy): void {
  const s2 = e.kx * e.kx + e.kz * e.kz
  if (s2 < 0.05) { e.kx = 0; e.kz = 0; return }
  const s = Math.sqrt(s2)
  const wall = w.moveEnemy(e, e.kx * DT, e.kz * DT)
  if ((e.state as string) === 'fall') return
  const n = w.wallNormal()
  const into = -(e.kx * n.x + e.kz * n.z)
  if (wall && into > 9 && !e.held && w.grid.solidPos(e.x - n.x * (e.r + 0.4), e.z - n.z * (e.r + 0.4))) {
    const mult = w.skill('donnerstoss').dmg * 0.75 * Math.min(2, into / 14)
    const wx = e.x - n.x * (e.r + 0.6), wz = e.z - n.z * (e.r + 0.6)
    e.kx = n.x * 3; e.kz = n.z * 3
    e.stun = Math.max(e.stun, w.isBoss(e) ? 0 : 1)
    if (w.combo('mauerknall', e.x, e.z, 1)) w.emit({ e: 'explosion', x: wx, z: wz, r: 1.6, element: 'stein', big: 0 })
    if (w.has('ds1')) {
      w.breakWalls(wx, wz, 1.3, 'klinge')
      w.explode(e.x, e.z, 2.6, mult * 0.7, 'stein', { big: 0, knock: 6, noCombo: true })
    }
    if (!e.dead) w.hurt(e, mult, 'stein', { fx: wx, fz: wz, pierce: true, big: true })
    return
  }
  // Gefrorene als Kegelkugeln
  if ((e.frozen > 0 || e.chill > 0) && s > 6 && w.has('fr4')) for (const o of w.near(e.x, e.z, e.r + 0.3)) {
    if (o === e || o.cdB > w.time) continue
    o.cdB = w.time + 0.4
    w.hurt(o, w.skill('frostwoge').dmg * 1.6, 'stein', { fx: e.x, fz: e.z, knock: s * 0.8, pierce: true })
  }
  const damp = Math.exp(-(w.onIce(e) || e.frozen > 0 ? 2.6 : 5.5) * DT)
  e.kx *= damp; e.kz *= damp
}

/** Ziel: Held, ein Köder oder der spottende Brumm. */
function target(w: World, e: Enemy): { x: number; z: number; lure: 'held' | 'bild' | 'brumm' } {
  for (const f of w.fields) if (f.kind === 'nachbild' && w.d2(f.x, f.z, e.x, e.z) < 169) return { x: f.x, z: f.z, lure: 'bild' }
  for (const c of w.companions) if (c.id === 'brumm' && c.down <= 0) {
    const r = c.skillT > 0 ? 100 : 9
    if (w.d2(c.x, c.z, e.x, e.z) < r && (c.skillT > 0 || w.d2(c.x, c.z, e.x, e.z) < w.d2(w.hero.x, w.hero.z, e.x, e.z))) return { x: c.x, z: c.z, lure: 'brumm' }
  }
  return { x: w.hero.x, z: w.hero.z, lure: 'held' }
}
function strike(w: World, e: Enemy, reach: number): void {
  const h = w.hero
  if (w.d2(e.x, e.z, h.x, h.z) < (reach + 0.4) ** 2) w.damageHero(e.dmg, e.x, e.z)
  for (const c of w.companions) if (c.down <= 0 && w.d2(e.x, e.z, c.x, c.z) < (reach + 0.6) ** 2) {
    c.hp -= e.dmg * w.dmgMult * (c.id === 'brumm' ? (c.giant ? 0.1 : 0.35) : 0.6)
    if (c.id === 'brumm' && w.mate('brumm', 'br2')) w.hurt(e, 3, 'stein', { fx: c.x, fz: c.z, knock: 6, pierce: true, by: 'brumm' })
  }
}

function brain(w: World, e: Enemy, dt: number): void {
  const t = target(w, e), h = w.hero
  const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz) || 0.01
  const to = Math.atan2(dz, dx)
  e.losT -= dt
  if (e.losT <= 0) { e.losT = 0.3 + w.rng.next() * 0.2; e.los = d < 16 && w.grid.sight(e.x, e.z, t.x, t.z) }
  e.t -= dt
  e.cdA -= dt
  if (h.dead) { e.dir = turn(e.dir, to, dt * 2); return }
  // Anführer der Jagd warten an ihrem Platz, bis jemand kommt
  if (e.leader && d > 17 && e.hp >= e.maxHp) { e.dir = turn(e.dir, to, dt); return }
  const reach = e.r + 0.75 + (e.elite ? 0.4 : 0)

  const walk = (sign: number, sp = e.speed) => {
    let mx = dx / d, mz = dz / d
    if (sign > 0 && (!e.los || d > 14) && t.lure !== 'bild') { if (w.grid.flowDir(e.x, e.z, out)) { mx = out.x; mz = out.z } }
    if (sign < 0) { mx = -mx; mz = -mz }
    const k = Math.min(1, dt * 8)
    e.vx += (mx * sp - e.vx) * k; e.vz += (mz * sp - e.vz) * k
    w.moveEnemy(e, e.vx * dt, e.vz * dt)
    e.phase += dt * sp * 2.2
    const face = sign < 0 ? to : Math.atan2(e.vz, e.vx)
    e.dir = turn(e.dir, face, dt * (e.kind === 'schild' ? 2 : 9))
  }

  switch (e.kind) {
    case 'huscher': case 'schild': {
      const heavy = e.kind === 'schild' || e.elite === 'riesig'
      if (e.state === 'lauf') {
        if (d < reach + (heavy ? 0.5 : 0.2)) { e.state = 'ziel'; e.t = heavy ? 0.55 : 0.34 }
        // Wartende bleiben locker im Ring stehen, statt sich ineinander zu schieben
        else walk(1, d > 12 ? e.speed * 1.35 : e.speed)
      } else if (e.state === 'ziel') {
        e.dir = turn(e.dir, to, dt * (heavy ? 2 : 6))
        if (e.t <= 0) { e.state = 'angriff'; e.t = 0.16; e.tx = Math.cos(e.dir); e.tz = Math.sin(e.dir) }
      } else if (e.state === 'angriff') {
        w.moveEnemy(e, e.tx * 8 * dt, e.tz * 8 * dt)
        if (e.t <= 0) { strike(w, e, reach + 0.1); e.state = 'pause'; e.t = heavy ? 0.9 : 0.6 + w.rng.next() * 0.4 }
      } else if (e.t <= 0) e.state = 'lauf'
      break
    }
    case 'werfer': {
      if (e.state === 'ziel') {
        e.dir = turn(e.dir, to, dt * 7)
        if (e.t <= 0) {
          const lead = 0.45
          const tx = t.lure === 'held' ? h.x + h.vx * lead : t.x, tz = t.lure === 'held' ? h.z + h.vz * lead : t.z
          const shots = e.elite ? 3 : 1
          for (let i = 0; i < shots; i++) {
            const ox = tx + (i ? w.rng.range(-3.5, 3.5) : 0), oz = tz + (i ? w.rng.range(-3.5, 3.5) : 0)
            const dur = 1.05 + i * 0.15
            w.telegraph({ shape: 'kreis', x: ox, z: oz, r: 1.9 * (e.elite ? 1.25 : 1), dur, dmg: e.dmg, effect: 'glut', owner: e.id })
            const p = w.shoot('gegnerwurf', e.x, e.z, 0, 0, 0, { life: dur, hostile: true, element: 'feuer' })
            if (p) { p.vx = (ox - e.x) / dur; p.vz = (oz - e.z) / dur; p.tx = ox; p.tz = oz }
          }
          w.emit({ e: 'enemyShot', x: e.x, z: e.z, kind: e.kind })
          e.state = 'pause'; e.t = 0.5; e.cdA = w.rng.range(2.4, 3.8)
        }
      } else if (e.state === 'pause') { if (e.t <= 0) e.state = 'lauf' }
      else if (e.cdA <= 0 && d < 13 && e.los) { e.state = 'ziel'; e.t = 0.65 }
      else if (d < 6.5) walk(-1)
      else if (d > 10.5 || !e.los) walk(1)
      else {
        // seitlich gleiten
        const s = e.id % 2 ? 1 : -1
        w.moveEnemy(e, (-dz / d) * s * e.speed * 0.5 * dt, (dx / d) * s * e.speed * 0.5 * dt)
        e.phase += dt * 4; e.dir = turn(e.dir, to, dt * 6)
      }
      break
    }
    case 'rammer': {
      if (e.state === 'ziel') {
        if (e.t <= 0) { e.state = 'angriff'; e.t = 0.85 }
      } else if (e.state === 'angriff') {
        const hit = w.moveEnemy(e, e.tx * 17 * dt, e.tz * 17 * dt)
        e.phase += dt * 26
        if (w.d2(e.x, e.z, h.x, h.z) < (e.r + 0.7) ** 2) w.damageHero(e.dmg, e.x - e.tx, e.z - e.tz)
        for (const c of w.companions) if (c.down <= 0 && w.d2(e.x, e.z, c.x, c.z) < (e.r + 0.8) ** 2 && e.cdB < w.time) { e.cdB = w.time + 1; c.hp -= e.dmg * w.dmgMult * 0.4 }
        // walzt auch eigene Leute um
        for (const o of w.near(e.x, e.z, e.r)) if (o !== e && ENEMIES[o.kind].mass < 0.5) w.push(o, e.x, e.z, 3)
        if (hit) {
          e.state = 'pause'; e.t = 0.6; e.stun = 1.7
          w.emit({ e: 'explosion', x: e.x + e.tx, z: e.z + e.tz, r: 1.8, element: 'stein', big: 0 })
        } else if (e.t <= 0) { e.state = 'pause'; e.t = 0.8 }
        if (e.state === 'pause') e.cdA = w.rng.range(2.5, 4)
      } else if (e.state === 'pause') { if (e.t <= 0) e.state = 'lauf' }
      else if (e.cdA <= 0 && d < 12 && d > 3 && e.los && Math.abs(angDiff(to, e.dir)) < 0.5) {
        e.state = 'ziel'; e.t = 0.8; e.tx = Math.cos(to); e.tz = Math.sin(to); e.dir = to
        w.telegraph({ shape: 'linie', x: e.x, z: e.z, x2: e.x + e.tx * 14, z2: e.z + e.tz * 14, r: e.r + 0.2, dur: 0.8, dmg: 0, owner: e.id })
      } else if (d > 2.2) walk(1)
      else e.dir = turn(e.dir, to, dt * 5)
      break
    }
    case 'sprenger': {
      if (e.state === 'ziel') {
        if (e.t <= 0) w.kill(e, 'feuer', e.x, e.z, 0.5)
      } else {
        walk(1)
        if (d < 2.1) { e.state = 'ziel'; e.t = 0.8; w.telegraph({ shape: 'kreis', x: e.x, z: e.z, r: 2.25 * e.scale, dur: 0.86, dmg: 0, owner: e.id }) }
      }
      break
    }
    case 'rufer': {
      if (e.state === 'ziel') {
        e.dir = turn(e.dir, to, dt * 5)
        if (e.t <= 0) {
          let n = 0
          for (const o of w.near(e.x, e.z, 9)) if (o !== e && o.kind !== 'rufer' && n < 8) { o.shielded = 4.5; o.hp = Math.min(o.maxHp, o.hp + o.maxHp * (o.leader ? 0.05 : 0.25)); n++ }
          for (let i = 0; i < (e.elite ? 9 : 5); i++) { const p = w.freeSpot(e.x + w.rng.range(-3, 3), e.z + w.rng.range(-3, 3)); w.spawn('huscher', p.x + w.rng.range(-0.8, 0.8), p.z + w.rng.range(-0.8, 0.8)) }
          w.emit({ e: 'enemyShot', x: e.x, z: e.z, kind: e.kind })
          e.state = 'pause'; e.t = 0.6; e.cdA = 6.5
        }
      } else if (e.state === 'pause') { if (e.t <= 0) e.state = 'lauf' }
      else if (e.cdA <= 0 && d < 20) { e.state = 'ziel'; e.t = 1 }
      else if (d < 8) walk(-1)
      else if (d > 13) walk(1)
      else { e.dir = turn(e.dir, to, dt * 5); e.phase += dt * 2 }
      break
    }
  }
}
