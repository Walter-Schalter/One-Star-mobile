// Testseite für Umgebung und Bildnachbearbeitung: ?cam=spiel|nah|kino|oben&q=hoch&theme=abendgarten&fx=..&fz=..
import * as THREE from 'three'
import { Pipeline } from '../src/render/pipeline'
import { Environment, type ThemeId } from '../src/render/environment'
import { CELL, DECO, FLOOR, Grid, PILLAR, VOID, WALL, type CellType } from '../src/sim/grid'
import type { Quality } from '../src/render/quality'

const p = new URLSearchParams(location.search)
const q = (p.get('q') ?? 'hoch') as Quality
const big = p.has('big')
const W = big ? 40 : 24, H = big ? 40 : 18
const grid = new Grid(W, H)
const set = (x: number, z: number, t: CellType) => grid.set(x, z, t)
for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
  set(x, z, FLOOR)
  if (x === 0 || z === 0 || z === H - 1) set(x, z, WALL)
  // rechts offen zum Abgrund
  if (x >= W - 2) set(x, z, VOID)
}
for (let x = 3; x <= 8; x++) set(x, 4, WALL)
for (let z = 5; z <= 7; z++) set(3, z, WALL)
for (let z = 2; z <= 6; z++) set(16, z, WALL)
for (let x = 17; x <= 19; x++) set(x, 4, WALL)
for (let x = 5; x <= 10; x++) set(x, 12, WALL)
set(10, 13, WALL); set(10, 14, WALL)
for (const [x, z] of [[8, 7], [15, 7], [8, 11], [15, 11], [4, 9], [19, 9]]) set(x, z, PILLAR)
for (const [x, z] of [[6, 2], [12, 2], [13, 5], [2, 11], [20, 13], [13, 14], [18, 2], [7, 15], [18, 15], [2, 2]]) set(x, z, DECO)

const canvas = document.getElementById('c') as HTMLCanvasElement
const pipe = new Pipeline(canvas, q)
pipe.resize(innerWidth, innerHeight, 1)
const scene = new THREE.Scene()
let t0 = performance.now()
const env = new Environment(scene, q)
env.build(grid, (p.get('theme') ?? 'abendgarten') as ThemeId, 3)
const buildMs = performance.now() - t0
pipe.setGrade(env.grade)

const fx = Number(p.get('fx') ?? 12) * CELL, fz = Number(p.get('fz') ?? 9) * CELL
const cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 400)
const mode = p.get('cam') ?? 'spiel'
if (mode === 'nah') { cam.position.set(fx, 10, fz + 9); cam.lookAt(fx, 1, fz) }
else if (mode === 'kino') { cam.fov = 45; cam.position.set(fx - 12, 5, fz + 11); cam.lookAt(fx + 6, 1, fz - 4) }
else if (mode === 'rand') { cam.fov = 45; cam.position.set(W * CELL + 17, 9, fz + 17); cam.lookAt(W * CELL - 9, -3, fz - 3) }
else if (mode === 'oben') { cam.position.set(fx, 60, fz + 40); cam.lookAt(fx, 0, fz) }
else { cam.position.set(fx, 21, fz + 16.5); cam.lookAt(fx, 0.8, fz) }
cam.updateProjectionMatrix()

// Heldenattrappe
const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: 0x3060d0 }))
hero.position.set(fx, 1.05, fz); hero.castShadow = true; scene.add(hero)

let time = 0
function step(dt: number): void {
  time += dt
  env.update(dt, time, fx, fz, cam)
}
function draw(): void {
  t0 = performance.now()
  pipe.render(scene, cam, 1 / 60)
}
const broken: [number, number][] = [[5, 4], [6, 4], [16, 5], [10, 13]]
const api = {
  step, draw,
  stats: () => ({ calls: pipe.renderer.info.render.calls, tris: pipe.renderer.info.render.triangles, buildMs, programs: pipe.renderer.info.programs?.length }),
  breakSome(): void {
    for (const [x, z] of broken) env.breakWall(x, z, 0.3, 1, 'feuer')
    env.scorch(11 * CELL, 9 * CELL, 2.2, 'feuer'); env.scorch(14 * CELL, 9.5 * CELL, 1.8, 'frost')
    env.scorch(12 * CELL, 11 * CELL, 2, 'stein'); env.scorch(10 * CELL, 8 * CELL, 1.6, 'raum')
  },
  breakMany(): number {
    const s = performance.now()
    let n = 0
    for (let z = 0; z < H && n < 30; z++) for (let x = 0; x < W && n < 30; x++) if (grid.at(x, z) === WALL) { env.breakWall(x, z, 0, 1, 'raum'); n++ }
    return performance.now() - s
  },
  rebuild(): unknown {
    for (let i = 0; i < 2; i++) { env.build(grid, 'sternwarte', 5 + i); pipe.setGrade(env.grade); step(1 / 60); draw() }
    return { ...pipe.renderer.info.memory }
  },
  push(): void { env.push(fx, fz, 9, 1.4) },
  light(): void { env.lights.flashLight(fx + 3, 2, fz, 0x8050ff, 60, 5); pipe.flash(0xffffff, 0.3); pipe.impulse(1) },
  quality(x: Quality): void { pipe.setQuality(x); env.setQuality(x) },
}
declare global { interface Window { api: typeof api; ready: boolean } }
window.api = api
step(1 / 60)
window.ready = true
