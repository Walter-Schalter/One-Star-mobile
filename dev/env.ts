// Testseite für Umgebung, Spielobjekte und Bildnachbearbeitung:
// ?floor=1&seed=3&cam=spiel|nah|kino|oben|rand&q=hoch&at=start|exit|siegel|truhe|fx,fz&foes=1
import * as THREE from 'three'
import { Pipeline } from '../src/render/pipeline'
import { Environment } from '../src/render/environment'
import { Props } from '../src/render/props'
import { EnemyViews } from '../src/render/enemies'
import { makeFloor } from '../src/sim/floors'
import { themeOf } from '../src/data/floors'
import { CELL, FLOOR, WALL } from '../src/sim/grid'
import type { Enemy, EnemyKind } from '../src/sim/types'
import type { Quality } from '../src/render/quality'

const p = new URLSearchParams(location.search)
const q = (p.get('q') ?? 'hoch') as Quality
const floor = Number(p.get('floor') ?? 1), seed = Number(p.get('seed') ?? 3)
const { grid, spec } = makeFloor(floor, seed)

const canvas = document.getElementById('c') as HTMLCanvasElement
const pipe = new Pipeline(canvas, q)
pipe.resize(innerWidth, innerHeight, 1)
const scene = new THREE.Scene()
let t0 = performance.now()
const env = new Environment(scene, q)
env.build(grid, themeOf(floor), seed, floor)
const buildMs = performance.now() - t0
pipe.setGrade(env.grade)

const world = {
  seals: spec.seals.map((s, i) => ({ id: i, x: s.x, z: s.z, hp: 100, maxHp: 100, flash: 0, dead: false, guard: 100, guardMax: 100 })),
  chests: spec.chests.map((c) => ({ x: c.x, z: c.z, open: false })),
  exit: { x: spec.exit.x, z: spec.exit.z, open: false },
  spec: {},
}
const props = new Props(scene)
props.build(world)

const at = p.get('at') ?? 'start'
let { x: fx, z: fz } = spec.start
if (at === 'exit') { fx = spec.exit.x; fz = spec.exit.z + 4 }
else if (at === 'siegel' && world.seals[0]) { fx = world.seals[0].x + 3; fz = world.seals[0].z + 1 }
else if (at === 'truhe' && world.chests[0]) { fx = world.chests[0].x; fz = world.chests[0].z + 5 }
else if (at === 'mitte') { fx = grid.w; fz = grid.h }
else if (at === 'sued') { fx = grid.w; fz = (grid.h - 4) * CELL }
else if (at === 'mauer') {
  // Held direkt hinter einer Mauer (Mauer zwischen Held und Kamera)
  find: for (let cz = Math.floor(grid.h / 2); cz < grid.h - 5; cz++) for (let cx = 6; cx < grid.w - 6; cx++) {
    if (grid.at(cx, cz + 1) === WALL && grid.at(cx - 1, cz + 1) === WALL && grid.at(cx + 1, cz + 1) === WALL && grid.at(cx, cz) === FLOOR) { fx = (cx + 0.5) * CELL; fz = (cz + 0.6) * CELL; break find }
  }
} else if (at.includes(',')) [fx, fz] = at.split(',').map(Number)

const cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 400)
const mode = p.get('cam') ?? 'spiel'
if (mode === 'nah') { cam.position.set(fx, 10, fz + 9); cam.lookAt(fx, 1, fz) }
else if (mode === 'kino') { cam.fov = 45; cam.position.set(fx - 12, 7, fz + 13); cam.lookAt(fx + 4, 0, fz - 4) }
else if (mode === 'rand') { cam.fov = 45; cam.position.set(grid.w * CELL + 14, 16, grid.h * CELL + 12); cam.lookAt(grid.w, -18, grid.h) }
else if (mode === 'oben') { fx = grid.w; fz = grid.h; cam.position.set(fx, 92, fz + 62); cam.lookAt(fx, 0, fz + 3) }
else { cam.position.set(fx, 21, fz + 16.5); cam.lookAt(fx, 0.8, fz) }
cam.updateProjectionMatrix()
if (mode === 'oben' || mode === 'rand') scene.fog = null

// Heldenattrappe
const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: 0x3060d0 }))
hero.position.set(fx, 1.05, fz); hero.castShadow = true; scene.add(hero)

// Gegner zum Vergleich der Lesbarkeit
let foes: EnemyViews | null = null
const list: Enemy[] = []
if (p.has('foes')) {
  foes = new EnemyViews(scene)
  const kinds: EnemyKind[] = ['huscher', 'huscher', 'huscher', 'schild', 'werfer', 'rammer', 'sprenger']
  for (let i = 0; list.length < 26 && i < 400; i++) {
    const a = i * 2.4, d = 3 + (i % 30) * 0.3, x = fx + Math.cos(a) * d * 1.3, z = fz + Math.sin(a) * d * 0.8
    if (!grid.walkable(x, z)) continue
    list.push({ id: i + 1, kind: kinds[i % kinds.length], elite: null, leader: false, x, z, px: x, pz: z, y: 0, vx: 0, vz: 0, kx: 0, kz: 0, vy: 0, dir: Math.atan2(fz - z, fx - x), r: 0.5, scale: 1, hp: 1, maxHp: 1, dmg: 1, speed: 1, spawn: 1, burn: 0, burnDmg: 0, frozen: 0, chill: 0, stun: 0, shielded: 0, held: 0, state: 'lauf', t: 0, tx: 0, tz: 0, flash: 0, phase: i, dead: false } as unknown as Enemy)
  }
}

let time = 0
function step(dt: number): void {
  time += dt
  env.update(dt, time, fx, fz, cam)
  props.sync(world, time, dt)
  foes?.sync(list, 1, time, dt)
}
function draw(): void {
  pipe.render(scene, cam, 1 / 60)
}
const api = {
  step, draw,
  stats: () => ({ calls: pipe.renderer.info.render.calls, tris: pipe.renderer.info.render.triangles, buildMs: Math.round(buildMs) }),
  /** nur die Umgebung zählen (ohne Figuren, Objekte, Nachbearbeitung) */
  envStats(): unknown {
    const vis = scene.children.map((o) => o.visible)
    const own = (env as unknown as { root: THREE.Object3D }).root
    for (const o of scene.children) if (o !== own && !(o as THREE.Light).isLight && o.type !== 'Object3D') o.visible = false
    const r = pipe.renderer
    r.info.reset(); r.render(scene, cam)
    const out = { calls: r.info.render.calls, tris: r.info.render.triangles }
    scene.children.forEach((o, i) => (o.visible = vis[i]))
    return out
  },
  /** bricht Mauern rund um den Helden */
  breakSome(n = 7): void {
    const cx = Math.floor(fx / CELL), cz = Math.floor(fz / CELL)
    const found: [number, number, number][] = []
    for (let z = 0; z < grid.h; z++) for (let x = 0; x < grid.w; x++) if (grid.solid(grid.at(x, z))) found.push([Math.hypot(x - cx, z - cz), x, z])
    found.sort((a, b) => a[0] - b[0])
    for (const [, x, z] of found.slice(0, n)) env.breakWall(x, z, x - cx, z - cz, 'feuer')
    env.scorch(fx + 3, fz + 1, 2.2, 'feuer'); env.scorch(fx - 3, fz - 1, 1.8, 'frost')
  },
  openAll(): void {
    world.exit.open = true
    for (const c of world.chests) c.open = true
    world.seals.forEach((s, i) => { s.guard = 0; s.hp = [30, 55, 0][i % 3]; s.dead = i === 2 })
  },
  hurt(): void { world.seals.forEach((s, i) => { s.guard = 0; s.hp = [30, 60, 90][i % 3] }) },
  guard(): void { world.seals.forEach((s, i) => { s.guard = [100, 45, 12][i % 3] }) },
  push(): void { env.push(fx, fz, 9, 1.4) },
  quality(x: Quality): void { pipe.setQuality(x); env.setQuality(x) },
  rebuild(n: number): unknown {
    for (let i = 0; i < n; i++) { const f = makeFloor(1 + (i % 12), i); env.build(f.grid, themeOf(1 + (i % 12)), i, 1 + (i % 12)); props.build(world); step(1 / 60); draw() }
    return { ...pipe.renderer.info.memory }
  },
}
declare global { interface Window { api: typeof api & { env: Environment }; ready: boolean } }
window.api = Object.assign(api, { env })
step(1 / 60)
window.ready = true
