// Erzeugt die Karten. Phase 1: ein einzelner Raum.
import { CELL, DECO, FLOOR, Grid, PILLAR, VOID, WALL } from './grid'
import { Rng } from './rng'
import type { FloorSpec } from './director'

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
      seals: [], chests: [], leaders: [], boss: null, mix: [{ kind: 'huscher', w: 1 }], eliteChance: 0.25, alive: [22, 150],
    },
  }
}

export function makeFloor(floor: number, seed: number): { grid: Grid; spec: FloorSpec } {
  const r = probeRoom(seed)
  r.spec.floor = floor
  return r
}
