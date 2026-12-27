// Die beiden Bosse. Alle Angriffe werden am Boden angekündigt.
import type { Enemy } from './types'
import { turn, type World } from './world'

export function updateBoss(w: World, e: Enemy, edt: number): void {
  const h = w.hero
  const f = e.hp / e.maxHp, phase = f > 0.66 ? 1 : f > 0.33 ? 2 : 3
  if (phase > e.bossPhase) {
    e.bossPhase = phase
    w.emit({ e: 'bossPhase', phase, x: e.x, z: e.z })
    w.emit({ e: 'ring', x: e.x, z: e.z, r: 14, element: e.kind === 'waechter' ? 'stein' : 'raum' })
    // Atempause mit Herz, dann geht es härter weiter
    w.drop('herz', h.x, h.z, 1)
    e.state = 'pause'; e.t = 1.4; e.attack = ''; e.y = 0
    adds(w, e, phase === 2 ? 14 : 24)
  }
  if (h.dead) return
  const dt = edt * (e.chill > 0 ? 0.75 : 1)
  e.t -= dt; e.cdB -= dt
  const dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz) || 0.01, to = Math.atan2(dz, dx)
  if (e.kind === 'waechter') gardener(w, e, dt, d, to)
  else mirror(w, e, dt, d, to)
  // Nachschub, damit Horden-Fähigkeiten auch im Bosskampf zählen
  if (e.cdB <= 0) { e.cdB = 9 - phase * 1.5; adds(w, e, 7 + phase * 3) }
}

function adds(w: World, e: Enemy, n: number): void {
  let alive = 0
  for (const q of w.enemies) if (!q.dead) alive++
  if (alive > 70) return
  const a = w.rng.range(0, 6.28)
  for (let i = 0; i < n; i++) {
    const b = a + (i / n) * 6.28, p = w.freeSpot(e.x + Math.cos(b) * 7, e.z + Math.sin(b) * 7)
    w.spawn(i % 9 === 8 ? 'sprenger' : 'huscher', p.x + w.rng.range(-0.6, 0.6), p.z + w.rng.range(-0.6, 0.6))
  }
}
function step(w: World, e: Enemy, dir: number, speed: number, dt: number): boolean {
  e.phase += dt * speed * 1.4
  return w.moveEnemy(e, Math.cos(dir) * speed * dt, Math.sin(dir) * speed * dt)
}
function choose(w: World, e: Enemy, list: string[]): string {
  const c = list.filter((a) => a !== e.attack)
  const a = w.rng.pick(c.length ? c : list)
  e.attack = a; e.state = 'ziel'; e.cdA = 0
  w.emit({ e: 'bossAttack', name: a, x: e.x, z: e.z })
  return a
}
/** Kreis, der nach dur zündet. */
const circle = (w: World, e: Enemy, x: number, z: number, r: number, dur: number, dmg: number, effect = 'feuer') => w.telegraph({ shape: 'kreis', x, z, r, dur, dmg, effect, owner: e.id })

function gardener(w: World, e: Enemy, dt: number, d: number, to: number): void {
  const h = w.hero, p = e.bossPhase, fast = 1 - (p - 1) * 0.14
  if (e.state === 'lauf' || e.state === 'pause') {
    if (e.state === 'lauf') { e.dir = turn(e.dir, to, dt * 2.5); if (d > 4.5) step(w, e, to, e.speed * (0.9 + p * 0.15), dt) }
    if (e.t > 0) return
    const a = choose(w, e, ['hieb', 'wurzeln', 'saat', 'sprung', ...(p >= 2 ? ['bluetenring', 'hieb'] : []), ...(p >= 3 ? ['bluetenring', 'sturm'] : [])])
    switch (a) {
      case 'hieb': e.t = 1.0 * fast; e.dir = to; w.telegraph({ shape: 'kegel', x: e.x, z: e.z, r: 9.5, dir: to, arc: 2.1, dur: e.t, dmg: 26, effect: 'stein', owner: e.id }); break
      case 'wurzeln': {
        e.t = 1.5 * fast; e.dir = to
        for (const k of p >= 2 ? [-1, 0, 1] : [0]) for (let i = 0; i < 8; i++) {
          const b = to + k * 0.5, r = 3 + i * 2.3
          const x = e.x + Math.cos(b) * r, z = e.z + Math.sin(b) * r
          w.after(i * 0.09, () => circle(w, e, x, z, 1.7, 0.75, 20, 'stein'))
        }
        break
      }
      case 'saat': {
        e.t = 1.3 * fast
        const n = 6 + p * 2
        for (let i = 0; i < n; i++) {
          const b = w.rng.range(0, 6.28), r = i ? w.rng.range(2, 8.5) : 0
          const x = h.x + Math.cos(b) * r, z = h.z + Math.sin(b) * r
          w.after(i * 0.07, () => circle(w, e, x, z, 2.1, 1.05, 20, 'glut'))
        }
        break
      }
      case 'sprung': e.t = 1.1; e.tx = h.x + h.vx * 0.35; e.tz = h.z + h.vz * 0.35; circle(w, e, e.tx, e.tz, 5.2, 1.1, 30, 'stein'); break
      case 'bluetenring': e.t = 2.4; break
      case 'sturm': e.t = 3.2; break
    }
    return
  }
  // Angriff läuft
  switch (e.attack) {
    case 'sprung': {
      const k = Math.min(1, dt / Math.max(dt, e.t))
      if (w.grid.walkable(e.x + (e.tx - e.x) * k, e.z + (e.tz - e.z) * k)) { e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k }
      e.y = Math.sin(Math.max(0, Math.min(1, e.t / 1.1)) * Math.PI) * 6
      if (e.t <= 0) { e.y = 0; for (let i = 1; i <= (e.bossPhase >= 2 ? 2 : 1); i++) w.telegraph({ shape: 'ring', x: e.x, z: e.z, r: 5 + i * 4.2, r2: 1.5 + i * 4.2, dur: 0.55 * i, dmg: 18, effect: 'stein', owner: e.id }) }
      break
    }
    case 'bluetenring': {
      e.cdA -= dt
      if (e.cdA <= 0) { e.cdA = 0.42; e.tx += 0.19; const n = 15 + e.bossPhase * 2; for (let i = 0; i < n; i++) w.shoot('gegnerkugel', e.x, e.z, e.tx + (i / n) * 6.283, 7.5, 14, { life: 3.4, r: 0.38, hostile: true, element: 'feuer' }) }
      break
    }
    case 'sturm': {
      e.dir = turn(e.dir, to, dt * 1.6)
      e.cdA -= dt
      step(w, e, to, e.speed * 1.3, dt)
      if (e.cdA <= 0) { e.cdA = 0.5; circle(w, e, h.x + w.rng.range(-1.5, 1.5), h.z + w.rng.range(-1.5, 1.5), 2.4, 0.9, 20, 'glut') }
      break
    }
  }
  if (e.t <= 0) { e.state = 'pause'; e.t = 0.5; e.y = 0; w.after(0.5, () => { if (!e.dead) { e.state = 'lauf'; e.t = 1.5 - e.bossPhase * 0.3 } }) }
}

function mirror(w: World, e: Enemy, dt: number, d: number, to: number): void {
  const h = w.hero, p = e.bossPhase, fast = 1 - (p - 1) * 0.15
  if (e.state === 'lauf' || e.state === 'pause') {
    if (e.state === 'lauf') {
      // umkreist den Helden wie ein Spieler
      const side = Math.floor(w.time / 2.3) % 2 ? 1 : -1
      const dir = d > 8 ? to : d < 4 ? to + Math.PI : to + (Math.PI / 2) * side
      e.dir = turn(e.dir, to, dt * 8)
      step(w, e, dir, e.speed * 0.8, dt)
    }
    if (e.t > 0) return
    const a = choose(w, e, ['feuer', 'sog', 'stoss', 'wirbel', 'sprung', ...(p >= 2 ? ['schnitt', 'stoss'] : []), ...(p >= 3 ? ['sonne', 'schnitt'] : [])])
    switch (a) {
      case 'feuer': e.t = 0.9; e.data = 0; break
      case 'sog': {
        e.t = 1.9
        const f = w.addField('gefahr', h.x, h.z, 7, 1.6, 0, 'raum', 0, 1)
        circle(w, e, f.x, f.z, 4.4, 1.7, 30, 'raum')
        break
      }
      case 'stoss': e.data = 0; e.t = 0.01; break
      case 'wirbel': e.t = 3; w.telegraph({ shape: 'kreis', x: e.x, z: e.z, r: 3.6, dur: 0.6, dmg: 0, owner: e.id }); break
      case 'sprung': {
        // taucht hinter dem Helden auf
        const b = h.dir + Math.PI + w.rng.range(-0.6, 0.6), x = h.x + Math.cos(b) * 3.2, z = h.z + Math.sin(b) * 3.2
        const q = w.grid.walkable(x, z) ? { x, z } : w.freeSpot(x, z)
        w.emit({ e: 'blink', x: e.x, z: e.z, x2: q.x, z2: q.z })
        e.x = e.px = q.x; e.z = e.pz = q.z
        e.dir = Math.atan2(h.z - e.z, h.x - e.x); e.t = 0.75 * fast
        w.telegraph({ shape: 'kegel', x: e.x, z: e.z, r: 6.5, dir: e.dir, arc: 2.4, dur: e.t, dmg: 26, effect: 'klinge', owner: e.id })
        break
      }
      case 'schnitt': {
        e.t = 1.7
        const n = p + 1
        for (let i = 0; i < n; i++) {
          const b = to + (i / n) * Math.PI + w.rng.range(-0.2, 0.2), x = h.x, z = h.z
          w.after(i * 0.22, () => {
            w.telegraph({ shape: 'linie', x: x - Math.cos(b) * 24, z: z - Math.sin(b) * 24, x2: x + Math.cos(b) * 24, z2: z + Math.sin(b) * 24, r: 1.3, dur: 1.05, dmg: 28, owner: e.id })
            w.after(1.05, () => w.emit({ e: 'slash', x: x - Math.cos(b) * 24, z: z - Math.sin(b) * 24, x2: x + Math.cos(b) * 24, z2: z + Math.sin(b) * 24, w: 1.3, big: false }))
          })
        }
        break
      }
      case 'sonne': {
        e.t = 2.4
        const x = h.x, z = h.z
        w.emit({ e: 'meteor', x, z, r: 8.5, t: 2 })
        circle(w, e, x, z, 8.5, 2, 45, '')
        w.after(2, () => { w.emit({ e: 'explosion', x, z, r: 8.5, element: 'feuer', big: 3 }); w.addField('gefahr', x, z, 5, 7, 8, 'feuer') })
        break
      }
    }
    return
  }
  switch (e.attack) {
    case 'feuer':
      e.dir = turn(e.dir, to, dt * 6); e.cdA -= dt
      if (e.cdA <= 0) { e.cdA = 0.42; const n = 2 + p; for (let i = 0; i < n; i++) w.shoot('gegnerkugel', e.x, e.z, to + (i - (n - 1) / 2) * 0.24, 13, 18, { life: 2, r: 0.5, hostile: true, element: 'feuer', size: 1.4 }); w.emit({ e: 'enemyShot', x: e.x, z: e.z, kind: e.kind }) }
      break
    case 'stoss': {
      // zwei bis vier Sturmläufe hintereinander
      e.cdA -= dt
      if (e.data % 2 === 0) {
        if (e.data >= 2 * (p + 1)) { e.t = 0; break }
        e.data++; e.cdA = 0.55 * fast + 0.1; e.tx = Math.cos(to); e.tz = Math.sin(to); e.dir = to
        w.telegraph({ shape: 'linie', x: e.x, z: e.z, x2: e.x + e.tx * 13, z2: e.z + e.tz * 13, r: 1.2, dur: e.cdA, dmg: 0, owner: e.id })
        e.t = 9
      } else if (e.cdA <= 0) {
        const hit = w.moveEnemy(e, e.tx * 34 * dt, e.tz * 34 * dt)
        if (w.d2(e.x, e.z, h.x, h.z) < 2.6) w.damageHero(22, e.x - e.tx, e.z - e.tz)
        if (hit || e.cdA < -0.38) e.data++
      }
      break
    }
    case 'wirbel': {
      if (e.t < 2.4) {
        e.dir += dt * 22
        step(w, e, to, 5.6 + p * 0.5, dt)
        e.cdA -= dt
        if (e.cdA <= 0) { e.cdA = 0.18; w.emit({ e: 'swing', weapon: 'startklinge', x: e.x, z: e.z, dir: e.dir, arc: 6.28, r: 3.4, step: 2 }) }
        if (d < 3.4) w.damageHero(16, e.x, e.z)
      }
      break
    }
  }
  if (e.t <= 0) { e.state = 'lauf'; e.t = 1.35 - p * 0.28 }
}
