// Erzeugt die Karten der Etagen aus Daten (data/floors.ts) und Zufall.
import { CELL, DECO, FLOOR, Grid, PILLAR, VOID, WALL } from './grid'
import { Rng } from './rng'
import type { FloorSpec } from './director'
import { floorDef, themeOf } from '../data/floors'
import { CAMP_H, CAMP_START, CAMP_W, STATIONS } from '../data/camp'

/** Fester Übungsraum für Tests und Leistungsmessung. */
export function probeRoom(seed: number): { grid: Grid; spec: FloorSpec } {
  const w = 30, h = 24, g = new Grid(w, h), rng = new Rng(seed)
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const inside = x >= 2 && z >= 2 && x < w - 2 && z < h - 2
    const edge = inside && (x === 2 || z === 2 || x === w - 3 || z === h - 3)
    g.set(x, z, !inside ? VOID : edge ? WALL : FLOOR)
  }
  const wall = (x: number, z: number, dx: number, dz: number, n: number) => { for (let i = 0; i < n; i++) g.set(x + dx * i, z + dz * i, WALL) }
  wall(8, 6, 1, 0, 5); wall(8, 6, 0, 1, 4)
  wall(21, 6, -1, 0, 4); wall(21, 6, 0, 1, 5)
  wall(8, 17, 1, 0, 4); wall(8, 17, 0, -1, 3)
  wall(21, 17, -1, 0, 5); wall(21, 17, 0, -1, 3)
  for (const [x, z] of [[12, 10], [17, 10], [12, 14], [17, 14], [5, 12], [24, 12]]) g.set(x, z, PILLAR)
  for (const [x, z] of [[4, 4], [25, 4], [4, 19], [25, 19], [15, 4], [14, 19], [10, 8], [19, 15]]) if (rng.chance(0.95)) g.set(x, z, DECO)
  // Eine Seite der Terrasse ist offen zum Abgrund
  for (let x = 12; x <= 17; x++) g.set(x, h - 3, FLOOR)
  const c = (x: number, z: number) => ({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL })
  return {
    grid: g,
    spec: {
      floor: 1, hpScale: 1, dmgScale: 1, start: c(14, 12), exit: c(14, 5), objective: { kind: 'probe', need: 600, have: 0, text: 'Besiege die Horde', done: false },
      seals: [], chests: [], leaders: [], boss: null, mix: [{ kind: 'huscher', w: 1 }], eliteChance: 0.25, guard: 0, pace: 1, gift: false, fund: null, curse: null, alive: [22, 150],
    },
  }
}

interface P { x: number; z: number }

export function makeFloor(floor: number, seed: number): { grid: Grid; spec: FloorSpec } {
  // Zur Sicherheit mehrere Anläufe, bis alles erreichbar ist
  for (let i = 0; i < 40; i++) { const r = tryFloor(floor, (seed + i * 7919) >>> 0); if (r) return r }
  throw new Error('Etage ließ sich nicht bauen')
}

function tryFloor(floor: number, seed: number): { grid: Grid; spec: FloorSpec } | null {
  const def = floorDef(floor), rng = new Rng(seed)
  const [w, h] = def.size, g = new Grid(w, h)
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) g.set(x, z, VOID)
  const boss = def.kind === 'boss'
  // Umriss: großes Feld mit eingekerbten Ecken, Boss-Etagen als abgerundete Arena
  const cut = boss ? [] : [0, 1, 2, 3].map(() => ({ a: rng.int(0, 7), b: rng.int(0, 6) }))
  const inside = (x: number, z: number): boolean => {
    if (x < 3 || z < 3 || x >= w - 3 || z >= h - 3) return false
    if (boss) { const u = (x + 0.5 - w / 2) / (w / 2 - 3), v = (z + 0.5 - h / 2) / (h / 2 - 3); return u ** 4 + v ** 4 <= 1 }
    const l = x - 3, r = w - 4 - x, t = z - 3, b = h - 4 - z
    return !((l < cut[0].a && t < cut[0].b) || (r < cut[1].a && t < cut[1].b) || (l < cut[2].a && b < cut[2].b) || (r < cut[3].a && b < cut[3].b))
  }
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if (inside(x, z)) {
    let edge = false
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!inside(x + dx, z + dz)) edge = true
    g.set(x, z, edge ? WALL : FLOOR)
  }
  const isRim = (x: number, z: number) => g.at(x - 1, z) === VOID || g.at(x + 1, z) === VOID || g.at(x, z - 1) === VOID || g.at(x, z + 1) === VOID
  // Offene Terrassenkanten zum Abgrund
  const gaps = def.curse?.id === 'duenn' ? 26 : boss ? 6 : rng.int(2, 4)
  const rim: P[] = []
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if (g.at(x, z) === WALL && isRim(x, z)) rim.push({ x, z })
  for (let i = 0; i < gaps && rim.length; i++) {
    const c = rng.pick(rim), n = rng.int(3, 5), horiz = g.at(c.x, c.z - 1) === VOID || g.at(c.x, c.z + 1) === VOID
    for (let k = 0; k < n; k++) { const x = c.x + (horiz ? k : 0), z = c.z + (horiz ? 0 : k); if (g.at(x, z) === WALL && isRim(x, z)) g.set(x, z, FLOOR) }
  }

  // Kammern: rekursiv teilen, jede Trennmauer bekommt breite Durchgänge
  const rooms: { x0: number; z0: number; x1: number; z1: number }[] = []
  const split = (x0: number, z0: number, x1: number, z1: number, depth: number) => {
    const sw = x1 - x0, sh = z1 - z0
    if (depth <= 0 || (sw < 15 && sh < 15)) { rooms.push({ x0, z0, x1, z1 }); return }
    const vert = sw > sh * 1.05 || (sw >= 15 && sh < 15)
    const m = vert ? rng.int(x0 + 6, x1 - 6) : rng.int(z0 + 6, z1 - 6)
    const len = vert ? sh : sw, start = vert ? z0 : x0
    const doors = [start + rng.int(1, Math.floor(len * 0.4)), start + rng.int(Math.floor(len * 0.5), len - 4)]
    for (let i = 0; i <= len; i++) {
      const p = start + i
      if (doors.some((d) => p >= d && p < d + 3)) continue
      const x = vert ? m : p, z = vert ? p : m
      if (g.at(x, z) === FLOOR && !isRim(x, z)) g.set(x, z, WALL)
    }
    if (vert) { split(x0, z0, m - 1, z1, depth - 1); split(m + 1, z0, x1, z1, depth - 1) }
    else { split(x0, z0, x1, m - 1, depth - 1); split(x0, m + 1, x1, z1, depth - 1) }
  }
  if (!boss) split(4, 4, w - 5, h - 5, floor === 1 ? 1 : 2)
  else rooms.push({ x0: 5, z0: 5, x1: w - 6, z1: h - 6 })

  const free = (x: number, z: number, r: number) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (g.at(x + dx, z + dz) !== FLOOR) return false; return true }
  // Säulen als Muster, damit es gebaut und nicht gestreut wirkt
  if (boss) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; const x = Math.round(w / 2 - 0.5 + Math.cos(a) * (w / 2 - 8)), z = Math.round(h / 2 - 0.5 + Math.sin(a) * (h / 2 - 8)); if (free(x, z, 1)) g.set(x, z, PILLAR) }
  } else for (const r of rooms) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, dx = rng.int(2, 4), dz = rng.int(2, 3)
    if (rng.chance(0.75)) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = Math.round(cx + sx * dx), z = Math.round(cz + sz * dz); if (free(x, z, 1)) g.set(x, z, PILLAR) }
  }

  // Geheimkammern: 4×4 Mauerring mit 2×2 Hohlraum, nur mit starken Skills zu öffnen
  const chests: P[] = []
  for (let i = 0, t = 0; i < def.vaults && t < 200; t++) {
    const x = rng.int(5, w - 9), z = rng.int(5, h - 9)
    let ok = true
    for (let dz = -1; dz <= 4 && ok; dz++) for (let dx = -1; dx <= 4; dx++) if (g.at(x + dx, z + dz) !== FLOOR) { ok = false; break }
    if (!ok) continue
    for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) g.set(x + dx, z + dz, dx === 0 || dz === 0 || dx === 3 || dz === 3 ? WALL : FLOOR)
    chests.push({ x: x + 2, z: z + 2 })
    i++
  }
  const inVault = (x: number, z: number) => chests.some((c) => Math.abs(c.x - 0.5 - x) < 2.2 && Math.abs(c.z - 0.5 - z) < 2.2)

  // Start und Ausgang weit auseinander
  const cells: P[] = []
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if (free(x, z, 1) && !inVault(x, z)) cells.push({ x, z })
  if (cells.length < 60) return null
  const start = boss ? { x: Math.floor(w / 2), z: h - 8 } : rng.pick(cells.filter((c) => c.z > h * 0.55 || c.x < w * 0.3))
  if (!start || g.at(start.x, start.z) !== FLOOR) return null
  g.flow((start.x + 0.5) * CELL, (start.z + 0.5) * CELL)
  const reach = cells.filter((c) => g.dist[c.z * w + c.x] !== 65535)
  // Alles außer den Geheimkammern muss zu Fuß erreichbar sein
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if (g.at(x, z) === FLOOR && !inVault(x, z) && g.dist[z * w + x] === 65535) g.set(x, z, DECO)
  if (reach.length < cells.length * 0.8) return null
  const far = (c: P, list: P[]) => Math.min(...list.map((o) => Math.hypot(o.x - c.x, o.z - c.z)))
  const take = (n: number, avoid: P[], min: number): P[] | null => {
    const out: P[] = []
    for (let k = 0; k < n; k++) {
      let best: P | null = null, bs = -1
      for (let i = 0; i < 60; i++) { const c = rng.pick(reach), s = far(c, [...avoid, ...out]) + rng.range(0, 3); if (s > bs) { bs = s; best = c } }
      if (!best || bs < min) return null
      out.push(best)
    }
    return out
  }
  const exitP = boss ? { x: Math.floor(w / 2), z: 8 } : take(1, [start], 12)?.[0]
  if (!exitP) return null
  const seals = take(def.seals ?? 0, [start], 6), leaders = take(def.leaders?.length ?? 0, [start, ...(seals ?? [])], 6)
  const fund = take(1, [start, exitP, ...(seals ?? []), ...(leaders ?? [])], 3)
  if (!seals || !leaders || !fund) return null

  // Zierde (Laternen, Bäume, Vasen), nie direkt an wichtigen Punkten
  const keep = [start, exitP, ...seals, ...leaders, ...fund]
  for (let i = 0, t = 0; i < (boss ? 6 : Math.floor((w * h) / 75)) && t < 400; t++) {
    const x = rng.int(4, w - 5), z = rng.int(4, h - 5)
    if (!free(x, z, 1) || inVault(x, z) || far({ x, z }, keep) < 3) continue
    g.set(x, z, DECO); i++
  }
  g.flow((start.x + 0.5) * CELL, (start.z + 0.5) * CELL)
  for (const k of keep) if (g.dist[k.z * w + k.x] === 65535) return null

  const m = (c: P) => ({ x: (c.x + 0.5) * CELL, z: (c.z + 0.5) * CELL })
  const over = Math.max(0, floor - 10)
  return {
    grid: g,
    spec: {
      floor, start: m(start), exit: m(exitP),
      hpScale: (def.curse?.id === 'flut' ? 0.55 : def.curse?.id === 'glocken' ? 0.5 : 1) * (over === 0 || !boss ? 1 : (floor % 10 === 5 ? 0.28 : 0.6) * 0.92 ** Math.max(0, floor - 15)), dmgScale: boss ? (floor === 5 ? 0.55 : 0.7) : floor === 3 ? 0.8 : 1,
      objective: { kind: def.kind, need: def.need, have: 0, text: def.text, done: false },
      seals: seals.map(m), chests: chests.map((c) => ({ x: c.x * CELL, z: c.z * CELL })),
      leaders: leaders.map((p, i) => ({ ...m(p), ...def.leaders![i] })),
      boss: def.boss ?? null, mix: def.mix, eliteChance: def.elite, guard: def.guard ?? 0, pace: def.pace ?? 1, gift: false, alive: def.alive, fund: m(fund[0]), curse: def.curse?.id ?? null, theme: themeOf(floor),
    },
  }
}

/** Das Lager: eine Terrasse am Fuß des Turms, ohne Gegner. */
export function makeCamp(): { grid: Grid; spec: FloorSpec } {
  const g = new Grid(CAMP_W, CAMP_H)
  for (let z = 0; z < CAMP_H; z++) for (let x = 0; x < CAMP_W; x++) {
    const u = (x + 0.5 - CAMP_W / 2) / (CAMP_W / 2 - 1.6), v = (z + 0.5 - CAMP_H / 2) / (CAMP_H / 2 - 1.6)
    g.set(x, z, Math.abs(u) ** 3.2 + Math.abs(v) ** 3.2 > 1 ? VOID : FLOOR)
  }
  // Grundflächen der Stationen, damit man nicht hindurchläuft (gezeichnet in render/camp.ts)
  for (const s of STATIONS) {
    const cx = Math.floor(s.x / CELL), cz = Math.floor(s.z / CELL)
    if (s.id === 'tor') for (let x = cx - 3; x <= cx + 2; x++) { g.set(x, 2, DECO); if (x < cx - 1 || x > cx) g.set(x, 3, DECO) }
    else g.set(cx, cz, DECO)
  }
  const [grid, start] = [g, CAMP_START]
  return {
    grid,
    spec: {
      floor: 1, start, exit: { x: -99, z: -99 }, hpScale: 1, dmgScale: 1, objective: { kind: 'probe', need: 1e9, have: 0, text: '', done: false },
      seals: [], chests: [], leaders: [], boss: null, mix: [{ kind: 'huscher', w: 1 }], eliteChance: 0, guard: 0, pace: 1, gift: false, fund: null, curse: null, alive: [0, 0],
    },
  }
}
