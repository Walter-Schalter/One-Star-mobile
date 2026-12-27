// Bot-Verstand: sieht den Spielzustand und liefert nur normale Eingaben (Laufen, Zielen, Tasten).
import { inTelegraph, type World } from '../sim/world'
import { SKILLS } from '../data/skills'
import type { Input } from '../sim/types'

export interface BotMind {
  /** 0..1: wie aufmerksam der Bot ausweicht und zielt. 0,5 = mittelmäßiger Spieler. */
  skill: number
  t: number
  strafe: number
  out: Input
  wait: number
  /** Pause bis zum nächsten Tastendruck und träge nachgeführtes Ziel */
  think: number; ax: number; az: number; errX: number; errZ: number
}
export function makeBot(skill = 0.6): BotMind {
  return { skill, t: 0, strafe: 1, wait: 0, think: 0.5, ax: 0, az: 0, errX: 0, errZ: 0, out: { mx: 0, mz: 0, ax: 0, az: 0, dodge: false, cast: [false, false, false, false] } }
}
const f = { x: 0, z: 0 }

/** Der Teil des Zustands, den der Bot braucht. */
export type BotView = Pick<World, 'hero' | 'enemies' | 'telegraphs' | 'projectiles' | 'fields' | 'seals' | 'chests' | 'exit' | 'pickups' | 'objective' | 'grid' | 'build' | 'time'>

export function think(m: BotMind, w: BotView, dt: number, rnd: () => number): Input {
  const h = w.hero, o = m.out
  o.dodge = false
  for (let i = 0; i < 4; i++) o.cast[i] = false
  m.t -= dt; m.wait -= dt
  if (m.t <= 0) { m.t = 1 + rnd() * 2; m.strafe = rnd() < 0.5 ? -1 : 1; const q = (1 - m.skill) * 2.4; m.errX = (rnd() * 2 - 1) * q; m.errZ = (rnd() * 2 - 1) * q }
  m.think -= dt

  // Lagebild
  let near = null as null | BotView['enemies'][number], nd = 1e9, crowd = 0, cx = 0, cz = 0, cn = 0, rx = 0, rz = 0
  for (const e of w.enemies) {
    if (e.dead || e.state === 'fall') continue
    const dx = e.x - h.x, dz = e.z - h.z, d = Math.hypot(dx, dz)
    if (d < nd) { nd = d; near = e }
    if (d < 4) { crowd++; rx -= dx / (d + 0.3); rz -= dz / (d + 0.3) }
    if (d < 12 && d > 1.5) { cx += e.x; cz += e.z; cn++ }
  }
  if (cn) { cx /= cn; cz /= cn } else if (near) { cx = near.x; cz = near.z }
  // Ziel: dichteste Stelle nahe dem Schwerpunkt
  let ax = cx, az = cz, bestN = -1
  if (cn > 3) for (let i = 0; i < 10; i++) {
    const e = w.enemies[Math.floor(rnd() * w.enemies.length)]
    if (!e || e.dead || Math.hypot(e.x - h.x, e.z - h.z) > 13) continue
    let n = 0
    for (const q of w.enemies) if (Math.abs(q.x - e.x) < 4 && Math.abs(q.z - e.z) < 4) n += q.elite ? 4 : 1
    if (n > bestN) { bestN = n; ax = e.x; az = e.z }
  }
  // Wichtige Ziele zuerst
  const goalEnemy = w.enemies.find((e) => !e.dead && (e.leader || e.kind === 'waechter' || e.kind === 'spiegel') && Math.hypot(e.x - h.x, e.z - h.z) < 14)
  if (goalEnemy && rnd() < 0.8) { ax = goalEnemy.x; az = goalEnemy.z }
  let seal = null as null | BotView['seals'][number], sd = 1e9
  for (const s of w.seals) if (!s.dead) { const d = Math.hypot(s.x - h.x, s.z - h.z); if (d < sd) { sd = d; seal = s } }
  if (seal && sd < 9 && rnd() < 0.6) { ax = seal.x; az = seal.z }
  // Die Maus folgt mit Verzögerung und trifft nicht genau
  const lag = Math.min(1, dt * (3 + 14 * m.skill))
  m.ax += (ax + m.errX - m.ax) * lag; m.az += (az + m.errZ - m.az) * lag
  o.ax = m.ax; o.az = m.az
  if (!cn && !near) { o.ax = h.x + Math.cos(h.dir) * 5; o.az = h.z + Math.sin(h.dir) * 5 }

  // Laufen
  let mx = 0, mz = 0
  const go = (x: number, z: number, k: number) => { const d = Math.hypot(x - h.x, z - h.z) || 1; mx += ((x - h.x) / d) * k; mz += ((z - h.z) / d) * k }
  let goal: { x: number; z: number } | null = null
  if (w.exit.open) goal = w.exit
  else if (seal) goal = seal
  else {
    let bd = 1e9
    for (const e of w.enemies) if (!e.dead && (e.leader || e.kind === 'waechter' || e.kind === 'spiegel')) { const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; goal = e } }
  }
  const hurt = h.hp < w.build.maxHp * 0.45
  let heart = null as null | BotView['pickups'][number], hd = hurt ? 18 : 6
  for (const p of w.pickups) if (p.kind === 'herz') { const d = Math.hypot(p.x - h.x, p.z - h.z); if (d < hd) { hd = d; heart = p } }
  const reach = w.build.weapon === 'sternbogen' ? 8 : 2.6
  if (heart && (hurt || h.hp < w.build.maxHp * 0.85)) go(heart.x, heart.z, 2)
  else if (goal) {
    const d = Math.hypot(goal.x - h.x, goal.z - h.z)
    const stop = w.exit.open ? 0 : reach * 0.9
    if (d > stop) {
      if (d > 4 && routeDir(w, h.x, h.z, goal.x, goal.z)) { mx += f.x * 1.5; mz += f.z * 1.5 } else go(goal.x, goal.z, 1.5)
    }
  } else if (near && nd > reach) go(near.x, near.z, 0.9)
  // Abstand halten und kreisen
  const scare = hurt ? 0.5 : 0.16
  if (crowd > (hurt ? 1 : 5) && !w.exit.open) { mx += rx * scare; mz += rz * scare; if (near) { mx += (-(near.z - h.z) / (nd || 1)) * m.strafe * 0.8; mz += ((near.x - h.x) / (nd || 1)) * m.strafe * 0.8 } }
  // Funken einsammeln, wenn Luft ist
  if (!goal && crowd < 4) { let bd = 9, bp = null as null | BotView['pickups'][number]; for (const p of w.pickups) { const d = Math.hypot(p.x - h.x, p.z - h.z); if (d < bd) { bd = d; bp = p } } if (bp) go(bp.x, bp.z, 0.9) }

  // Gefahr am Boden
  let danger = false
  for (const t of w.telegraphs) {
    if (!t.hostile || !inTelegraph(t, h.x, h.z, 0.9)) continue
    const left = t.dur - t.t
    if (left > 0.75 * (0.4 + m.skill)) continue
    if (t.shape === 'linie') { const l = Math.hypot(t.x2 - t.x, t.z2 - t.z) || 1, nx = -(t.z2 - t.z) / l, nz = (t.x2 - t.x) / l; const s = Math.sign((h.x - t.x) * nx + (h.z - t.z) * nz) || 1; mx = nx * s * 2; mz = nz * s * 2 }
    else if (t.shape === 'ring') { const d = Math.hypot(h.x - t.x, h.z - t.z); const s = d - t.r2 < t.r - d ? -1 : 1; mx = ((h.x - t.x) / (d || 1)) * s * 2; mz = ((h.z - t.z) / (d || 1)) * s * 2 }
    else if (t.shape === 'kegel') { const s = Math.sin(Math.atan2(h.z - t.z, h.x - t.x) - t.dir) >= 0 ? 1 : -1; mx = -Math.sin(t.dir) * s * 2; mz = Math.cos(t.dir) * s * 2 }
    else { const d = Math.hypot(h.x - t.x, h.z - t.z) || 1; mx = (h.x - t.x) / d * 2 + 0.01; mz = (h.z - t.z) / d * 2 }
    if (left < 0.22) danger = true
  }
  for (const q of w.fields) if (q.kind === 'gefahr' && Math.hypot(q.x - h.x, q.z - h.z) < q.r + 0.8) { const d = Math.hypot(h.x - q.x, h.z - q.z) || 1; mx += ((h.x - q.x) / d) * 1.4; mz += ((h.z - q.z) / d) * 1.4 }
  for (const p of w.projectiles) if (p.hostile && p.kind !== 'gegnerwurf') { const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz); if (d < 4 && dx * p.vx + dz * p.vz > 0) { const l = Math.hypot(p.vx, p.vz) || 1; mx += (-p.vz / l) * 1.2; mz += (p.vx / l) * 1.2; if (d < 1.6) danger = true } }
  if (!danger && crowd > 0 && hurt) for (const e of w.enemies) if (!e.dead && e.state === 'angriff' && Math.hypot(e.x - h.x, e.z - h.z) < e.r + 1.6) { danger = true; break }
  if (danger && m.wait <= 0) { m.wait = 0.25; if (rnd() < 0.25 + 0.7 * m.skill) o.dodge = true }

  // Nicht an Mauern oder am Rand kleben bleiben
  const l = Math.hypot(mx, mz)
  if (l > 0.05) {
    mx /= Math.max(1, l); mz /= Math.max(1, l)
    if (!w.grid.walkable(h.x + mx * 1.2, h.z + mz * 1.2)) {
      if (w.grid.walkable(h.x + mz * 1.4 * m.strafe, h.z - mx * 1.4 * m.strafe)) { const q = mx; mx = mz * m.strafe; mz = -q * m.strafe }
      else if (w.grid.walkable(h.x - mz * 1.4 * m.strafe, h.z + mx * 1.4 * m.strafe)) { const q = mx; mx = -mz * m.strafe; mz = q * m.strafe }
    }
  }
  o.mx = mx; o.mz = mz

  // Fähigkeiten
  const target = goalEnemy || (seal && sd < 9)
  if (m.think <= 0) for (let i = 0; i < 4; i++) {
    const s = w.build.slots[i]
    if (!s || h.cd[i] > 0) continue
    const d = SKILLS[s]
    if (d.ult ? cn >= 14 || goalEnemy : cn >= 4 || target) {
      if (s === 'klingenwirbel' && crowd < 3 && !(target && Math.min(sd, nd) < 3)) continue
      if (s === 'frostwoge' && crowd < 3 && !target) continue
      o.cast[i] = true
      m.think = 0.25 + (1 - m.skill) * (0.4 + rnd() * 1.2)
      break
    }
  }
  return o
}

// Kleine Wegsuche zum Etagenziel (Breitensuche auf dem Raster, zwischengespeichert)
const cache = { key: '', dist: new Uint16Array(0) }
function routeDir(w: BotView, x: number, z: number, gx: number, gz: number): boolean {
  const g = w.grid, C = 2
  const tx = Math.floor(gx / C), tz = Math.floor(gz / C)
  const key = `${g.w}x${g.h}:${tx},${tz}:${g.version}`
  if (cache.key !== key) {
    cache.key = key
    cache.dist = new Uint16Array(g.w * g.h).fill(65535)
    const q = [tz * g.w + tx]
    cache.dist[q[0]] = 0
    for (let i = 0; i < q.length; i++) {
      const c = q[i], d = cache.dist[c] + 1, qx = c % g.w, qz = (c / g.w) | 0
      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (g.at(qx + ox, qz + oz) !== 0) continue
        const n = (qz + oz) * g.w + qx + ox
        if (cache.dist[n] === 65535) { cache.dist[n] = d; q.push(n) }
      }
    }
  }
  const cx = Math.floor(x / C), cz = Math.floor(z / C)
  let best = cache.dist[cz * g.w + cx] ?? 65535, bx = 0, bz = 0
  for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
    if ((!ox && !oz) || g.at(cx + ox, cz + oz) !== 0) continue
    if (ox && oz && (g.at(cx + ox, cz) !== 0 || g.at(cx, cz + oz) !== 0)) continue
    const d = cache.dist[(cz + oz) * g.w + cx + ox]
    if (d < best) { best = d; bx = ox; bz = oz }
  }
  if (!bx && !bz) return false
  const dx = (cx + bx + 0.5) * C - x, dz = (cz + bz + 0.5) * C - z, l = Math.hypot(dx, dz) || 1
  f.x = dx / l; f.z = dz / l
  return true
}
