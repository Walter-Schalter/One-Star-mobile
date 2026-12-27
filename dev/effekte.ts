// Testseite für die Kampfeffekte: feste Zeitschritte über window.run()/window.step().
import * as THREE from 'three'
import { EnemyViews } from '../src/render/enemies'
import { HeroView } from '../src/render/hero'
import { FLOOR, Grid, VOID, WALL } from '../src/sim/grid'
import { Overlay } from '../src/render/overlay'
import { NEUTRAL_GRADE, Pipeline } from '../src/render/pipeline'
import { Vfx, type VfxWorld } from '../src/render/vfx'
import type { Quality } from '../src/render/quality'
import type { Enemy, EliteAffix, EnemyKind, Field, FieldKind, GameEvent, Hero, Pickup, PickupKind, ProjKind, Projectile, Telegraph } from '../src/sim/types'

const canvas = document.getElementById('c') as HTMLCanvasElement
const ov = document.getElementById('ov') as HTMLCanvasElement
const q = (new URLSearchParams(location.search).get('q') ?? 'hoch') as Quality
const pipe = new Pipeline(canvas, q)
const W = innerWidth, H = innerHeight
pipe.resize(W, H, 1)
pipe.setGrade({ ...NEUTRAL_GRADE, bloom: 0.75 })

// Raster beginnt bei 0: Szene spielt um (O, O)
const O = 40
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x3a3048)
const cam = new THREE.PerspectiveCamera(36, W / H, 0.5, 200)
cam.position.set(O, 21, O + 16.5)
cam.lookAt(O, 0.8, O)
scene.add(new THREE.HemisphereLight(0xcfc4ff, 0x6a4a38, 1.3))
const sun = new THREE.DirectionalLight(0xffd6a8, 2)
sun.position.set(-8, 12, 6)
scene.add(sun)

// Boden aus Zellen, links ein Abgrund, unten eine Mauer (für Schemen-Test)
const grid = new Grid(40, 40)
for (let cz = 0; cz < 40; cz++) for (let cx = 0; cx < 14; cx++) grid.set(cx, cz, VOID)
for (let cx = 21; cx < 27; cx++) grid.set(cx, 22, WALL)
{
  const flaeche = new THREE.InstancedMesh(new THREE.BoxGeometry(1.96, 0.4, 1.96), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 1600)
  const mauer = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2.6, 2), new THREE.MeshStandardMaterial({ color: 0x6a5a50 }), 40)
  const m = new THREE.Matrix4(), c = new THREE.Color()
  let n = 0, k = 0
  for (let cz = 0; cz < 40; cz++) for (let cx = 0; cx < 40; cx++) {
    if (grid.at(cx, cz) === VOID) continue
    flaeche.setMatrixAt(n, m.makeTranslation(cx * 2 + 1, -0.2, cz * 2 + 1))
    flaeche.setColorAt(n++, c.setHex((cx + cz) % 2 ? 0x8d8078 : 0x968a80))
    if (grid.at(cx, cz) === WALL) mauer.setMatrixAt(k++, m.makeTranslation(cx * 2 + 1, 1.3, cz * 2 + 1))
  }
  flaeche.count = n; mauer.count = k
  scene.add(flaeche, mauer)
}

const heroView = new HeroView(scene)
const enemyViews = new EnemyViews(scene)
const enemies: Enemy[] = []
function horde(n = 180): void {
  const kinds: EnemyKind[] = ['huscher', 'huscher', 'huscher', 'huscher', 'schild', 'werfer', 'rammer', 'sprenger', 'rufer']
  const affix: EliteAffix[] = ['riesig', 'brennend', 'flink', 'spaltend']
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = 1.5 + Math.sqrt(i / n) * 11
    const x = O + Math.cos(a) * r * 1.2, z = O + Math.sin(a) * r * 0.8, el = i % 41 === 20
    enemies.push({ id: i, kind: el ? 'schild' : kinds[i % kinds.length], x, z, px: x, pz: z, y: 0, dir: Math.atan2(O - z, O - x), scale: el ? 1.35 : 1,
      state: 'lauf', phase: i, spawn: 1, flash: 0, frozen: 0, burn: 0, stun: 0, elite: el ? affix[(i / 41) & 3] : null, r: 0.5, shielded: 0, dead: false } as unknown as Enemy)
  }
}

const vfx = new Vfx(scene, q)
const overlay = new Overlay(ov)
let shake = 0
vfx.onShake = a => { shake = Math.max(shake, a) }
vfx.onImpulse = s => pipe.impulse(s)

const hero: Hero = {
  x: O, z: O, px: O, pz: O, vx: 0, vz: 0, dir: 0, hp: 100, dead: false, dodgeT: 0, dodgeDx: 0, dodgeDz: 0, dodgeCharges: 2, dodgeCd: 0,
  iframes: 0, shield: 0, cd: [0, 0, 0, 0], cdMax: [1, 1, 1, 1], attackCd: 0, attackStep: 0, sinceAttack: 0, whirl: 0, whirlSpent: 0,
  thrust: 0, thrustDx: 1, thrustDz: 0, thrustDist: 0, avatar: 0, castT: 0, castSkill: null, hurtT: 0,
}
const world: VfxWorld = { hero, projectiles: [], fields: [], telegraphs: [], pickups: [], time: 0 }
let nid = 1
vfx.setGrid(grid)
const ev = (e: GameEvent) => {
  const o = { ...e } as Record<string, unknown>
  for (const k of ['x', 'z', 'x2', 'z2', 'tx', 'tz']) if (typeof o[k] === 'number') o[k] = (o[k] as number) + O
  vfx.handle(o as GameEvent); overlay.handle(o as GameEvent)
}

const field = (kind: FieldKind, x: number, z: number, r: number, x2 = x, z2 = z, life = 1000): Field => {
  const f: Field = { id: nid++, kind, x: x + O, z: z + O, x2: x2 + O, z2: z2 + O, vx: 0, vz: 0, r, t: 0, life, power: 1, tick: 0, n: 12, element: 'feuer', data: 0 }
  world.fields.push(f)
  return f
}
const proj = (kind: ProjKind, x: number, z: number, vx: number, vz: number, size = 1) => {
  const p: Projectile = { id: nid++, kind, hostile: kind.startsWith('gegner') || kind === 'bossscherbe', x: x + O, z: z + O, y: 1.1, px: x + O, pz: z + O, vx, vz, vy: 0, r: 0.4, t: 0, life: 9, power: 1, pierce: 0, hit: new Set(), element: 'feuer', size, tx: 0, tz: 0, src: '' }
  world.projectiles.push(p)
}
const tele = (shape: Telegraph['shape'], x: number, z: number, o: Partial<Telegraph> = {}) => {
  const g = { id: nid++, shape, x, z, x2: x, z2: z, r: 2, r2: 0, dir: 0, arc: 1.4, t: 0, dur: 1.2, dmg: 1, owner: 0, effect: '' as const, hostile: true, ...o }
  g.x += O; g.z += O; g.x2 += O; g.z2 += O
  world.telegraphs.push(g)
}
const pickup = (kind: PickupKind, x: number, z: number) => {
  world.pickups.push({ id: nid++, kind, x: x + O, z: z + O, px: x + O, pz: z + O, y: 0, vx: 0, vz: 0, vy: 0, amount: 3, magnet: false, t: 1 })
}
const death = (x: number, z: number, o: Partial<Extract<GameEvent, { e: 'death' }>> = {}) =>
  ev({ e: 'death', x, z, y: 0, kind: 'huscher', scale: 1, dx: Math.sign(x) || 1, dz: Math.sign(z) * 0.5, overkill: 0, element: 'feuer', frozen: false, elite: false, ...o })

const scenes: Record<string, () => void> = {
  swing: () => ev({ e: 'swing', weapon: 'startklinge', x: 0, z: 0, dir: 0.3, arc: 2.3, r: 2.8, step: 0 }),
  finisher: () => ev({ e: 'swing', weapon: 'startklinge', x: 0, z: 0, dir: 0.3, arc: 2.3, r: 2.8, step: 2 }),
  dolche: () => ev({ e: 'swing', weapon: 'sturmdolche', x: 0, z: 0, dir: -0.5, arc: 1.9, r: 2.5, step: 0 }),
  hammer: () => ev({ e: 'swing', weapon: 'turmhammer', x: 0, z: 0, dir: 0, arc: 6.3, r: 3.6, step: 0 }),
  sichel: () => ev({ e: 'swing', weapon: 'kettensichel', x: 0, z: 0, dir: 0, arc: 6.3, r: 5, step: 0 }),
  bogen: () => ev({ e: 'swing', weapon: 'sternbogen', x: 0, z: 0, dir: 0, arc: 0.3, r: 13, step: 0 }),
  feuer1: () => ev({ e: 'explosion', x: 4, z: 0, r: 2.1, element: 'feuer', big: 1 }),
  feuer2: () => ev({ e: 'explosion', x: 4, z: 0, r: 4, element: 'feuer', big: 2 }),
  feuer3: () => ev({ e: 'explosion', x: 2, z: -1, r: 8, element: 'feuer', big: 3 }),
  frost2: () => ev({ e: 'explosion', x: 4, z: 0, r: 4, element: 'frost', big: 2 }),
  raum2: () => ev({ e: 'explosion', x: -4, z: 0, r: 4, element: 'raum', big: 2 }),
  klinge2: () => ev({ e: 'explosion', x: 4, z: 0, r: 4, element: 'klinge', big: 2 }),
  blitz2: () => ev({ e: 'explosion', x: -4, z: 1, r: 3.5, element: 'blitz', big: 2 }),
  frostwoge: () => { ev({ e: 'cast', skill: 'frostwoge', x: 0, z: 0, tx: 4, tz: 0, rank: 1 }); ev({ e: 'ring', x: 0, z: 0, r: 6.5, element: 'frost' }) },
  ultcast: () => ev({ e: 'cast', skill: 'sternenschlund', x: 0, z: 0, tx: 6, tz: -2, rank: 1 }),
  meteor: () => ev({ e: 'meteor', x: 2, z: -1, r: 8, t: 1 }),
  schnitt: () => ev({ e: 'slash', x: -16, z: 4, x2: 16, z2: -5, w: 2.2, big: true }),
  strahl: () => { ev({ e: 'beam', x: 0, z: 0, x2: 9, z2: -4, element: 'blitz', w: 1 }); ev({ e: 'beam', x: 0, z: 0, x2: -9, z2: -3, element: 'raum', w: 1.2 }) },
  blink: () => ev({ e: 'blink', x: -6, z: 2, x2: 5, z2: -3 }),
  tode: () => { for (let i = 0; i < 4; i++) death(3.5 + i * 1.3, -2 + i * 1.3, { overkill: i }); death(-5, 2, { frozen: true }); death(-6, -2, { elite: true, scale: 1.5 }) },
  kombo: () => { ev({ e: 'combo', id: 'implosionsbrand', x: 4, z: 0, n: 23 }); ev({ e: 'streak', n: 128 }) },
  zahlen: () => {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, r = 3 + Math.sqrt(i) * 1.7
      ev({ e: 'hit', x: Math.cos(a) * r * 1.25, z: Math.sin(a) * r * 0.75, y: 0.5, dmg: 12 * Math.pow(2.1, i % 17), crit: i % 7 === 3, element: (['feuer', 'frost', 'raum', 'klinge'] as const)[i % 4], kill: false, big: false, id: i })
    }
    ev({ e: 'streak', n: 37 }); ev({ e: 'perfect', x: 0, z: 0 })
  },
  levelup: () => ev({ e: 'levelup', level: 5 }),
  siegel: () => { ev({ e: 'seal', x: -6, z: -1, broken: true }); ev({ e: 'chest', x: 6, z: 1 }) },
  spawn: () => { for (let i = 0; i < 6; i++) ev({ e: 'spawn', x: -7 + i * 2.8, z: 4, kind: 'huscher', elite: i === 5 }) },
  boss: () => { ev({ e: 'bossPhase', phase: 2, x: 0, z: -5 }); ev({ e: 'enemyShot', x: 6, z: 2, kind: 'werfer' }) },
  klein: () => {
    ev({ e: 'dodge', x: -5, z: 3, dx: 1, dz: 0 }); ev({ e: 'blocked', x: 5, z: 3, dir: -2 }); ev({ e: 'heal', amount: 10 })
    ev({ e: 'fall', x: -7, z: -3, kind: 'huscher' }); ev({ e: 'companion', id: 'runa', what: 'blitz', x: 3, z: 2, tx: 8, tz: -3 })
    ev({ e: 'companion', id: 'brumm', what: 'stampf', x: -3, z: -2, tx: -5, tz: -4 }); ev({ e: 'wall', cx: 3, cz: -3, type: 1, dx: 1, dz: 0, element: 'feuer' })
    ev({ e: 'heroHit', dmg: 9, dx: 1, dz: 0 }); ev({ e: 'exit', x: 9, z: 4 })
  },
  felder1: () => { field('feuer', -9, -3, 3); field('lava', 0, -5, 3.6); field('eis', 9, -3, 3); field('sog', -6, 4, 3.5); field('loch', 5, 4, 2.8) },
  felder2: () => {
    field('schlund', -5, -1, 6); field('riss', 1, 4, 1.1, 13, -1); field('raumriss', 2, 6, 0.8, 11, 5); field('klingensturm', 8, -5, 2.6)
    field('dampf', -12, 5, 2.4); field('gefahr', 3, -5, 2); field('heil', -3, 6.5, 1.8); field('nachbild', 12, 4, 1)
  },
  warnungen: () => {
    tele('kreis', -8, -2, { r: 3 }); tele('linie', -3, 3, { x2: 8, z2: 5, r: 1.6 }); tele('kegel', 2, -2, { r: 5, dir: -0.6, arc: 1.2 })
    tele('ring', 9, -3, { r: 3.4, r2: 1.6 }); tele('kreis', -10, 4, { r: 2, hostile: false })
  },
  geschosse: () => {
    const kinds: ProjKind[] = ['feuerball', 'gegnerkugel', 'gegnerwurf', 'bossscherbe', 'klinge', 'pfeil', 'schwert', 'splitter', 'truemmer', 'fels', 'laterne']
    kinds.forEach((k, i) => proj(k, -8 + (i % 4) * 5, -4 + Math.floor(i / 4) * 3.5, 9, i % 2 ? 2 : -2))
    for (let i = 0; i < 8; i++) proj('gegnerkugel', -10 + i * 2.6, 6.5, 0, 7)
  },
  beute: () => {
    const kinds: PickupKind[] = ['funke', 'herz', 'splitter', 'glutkern', 'leerenstaub', 'klingenstahl', 'waechterherz', 'truhe', 'fragment']
    kinds.forEach((k, i) => pickup(k, -8 + i * 2, 2.5))
    for (let i = 0; i < 40; i++) pickup('funke', -6 + (i % 10) * 1.3, 4.5 + Math.floor(i / 10) * 0.8)
  },
  wirbel: () => { hero.whirl = 3; ev({ e: 'cast', skill: 'klingenwirbel', x: 0, z: 0, tx: 1, tz: 0, rank: 1 }) },
  stoss: () => { hero.thrust = 1; ev({ e: 'cast', skill: 'donnerstoss', x: 0, z: 0, tx: 7, tz: 0, rank: 1 }) },
  geist: () => { hero.avatar = 5; hero.shield = 20 },
  horde: () => horde(),
  horde300: () => horde(300),
  kampfviel: () => { for (let i = 0; i < 14; i++) ev({ e: 'explosion', x: Math.cos(i) * (2 + i % 5), z: Math.sin(i * 2) * 4, r: 3.5, element: 'feuer', big: 2 }); field('lava', -4, 1, 4); field('lava', 4, 0, 4); field('lava', 1, -3, 4); tele('kreis', 3, 2, { r: 3 }) },
  treffer: () => {
    for (const e of enemies) if (Math.hypot(e.x - hero.x, e.z - hero.z) < 6) ev({ e: 'hit', x: e.x - O, z: e.z - O, y: 0.5, dmg: 9 + (e.id % 9) * 4, crit: e.id % 9 === 3, element: 'klinge', kill: false, big: false, id: e.id })
    ev({ e: 'streak', n: 128 })
  },
  sog: () => { const f = field('gefahr', 0.5, 0.5, 7); f.data = 1; tele('kreis', 0.5, 0.5, { r: 4.4 }) },
  abgrund: () => { field('lava', -12, -2, 4); field('feuer', -11.5, 6, 3); tele('kreis', -12.5, -7, { r: 3 }) },
  mauer: () => { hero.x = hero.px = O + 6; hero.z = hero.pz = O + 3.4 },
  fund: () => { pickup('truhe', -7, -5); pickup('fragment', 8, -4); pickup('funke', 2, 3) },
  neu: () => { proj('laterne', -4, -3, 9, 1); proj('fels', 4, -3, 9, 1, 1.4); field('heil', 6, 3, 3) },
  sturz: () => ev({ e: 'explosion', x: 2, z: -1, r: 8.5, element: 'feuer', big: 3 }),
}

let time = 0
function sim(dt: number): void {
  time += dt
  for (const f of world.fields) f.t += dt
  for (const g of world.telegraphs) g.t = Math.min(g.dur * 0.9, g.t + dt)
  for (const p of world.projectiles) { p.t += dt; p.px = p.x; p.pz = p.z; p.x += p.vx * dt * 0.15; p.z += p.vz * dt * 0.15 }
  if (hero.thrust > 0) { hero.px = hero.x; hero.x += dt * 12 }
  world.time = time
  overlay.setHero(hero.x, hero.z)
  heroView.sync(hero, 'startklinge', 1, dt, time)
  enemyViews.sync(enemies, 1, time, dt)
  vfx.update(dt, time)
  vfx.sync(world, 1, time)
}
const proj2 = new THREE.Vector3()
function render(dt: number): void {
  pipe.render(scene, cam, dt)
  overlay.draw(dt, (x, y, z, out) => {
    proj2.set(x, y, z).project(cam)
    out.x = (proj2.x * 0.5 + 0.5) * W
    out.y = (0.5 - proj2.y * 0.5) * H
    out.visible = proj2.z < 1
  }, W, H, 1)
}

const api = {
  /** Zeit in festen Schritten vorrücken, danach ein Bild zeichnen */
  step(t: number) {
    const n = Math.max(1, Math.round(t * 60))
    for (let i = 0; i < n; i++) {
      sim(1 / 60)
      // Overlay altert mit (ohne 3D zu zeichnen)
      if (i < n - 1) overlay.draw(1 / 60, (_x, _y, _z, o) => { o.visible = false }, W, H, 1)
    }
    render(1 / 60)
    return { calls: pipe.renderer.info.render.calls, tris: pipe.renderer.info.render.triangles, shake }
  },
  clear() {
    world.fields.length = world.telegraphs.length = world.projectiles.length = world.pickups.length = 0
    enemies.length = 0
    Object.assign(hero, { x: O, px: O, z: O, pz: O, whirl: 0, thrust: 0, avatar: 0, shield: 0 })
    vfx.clear(); overlay.clear(); shake = 0
    for (let i = 0; i < 40; i++) sim(0.05)
  },
  run(name: string) { scenes[name]() },
  names: Object.keys(scenes),
}
Object.assign(window, { fx: api })
api.step(0.02)
document.title = 'bereit'
