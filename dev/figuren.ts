// Testseite für Held und Gegner. ?view=aufstellung|status|held|waffen|spiel&t=Sekunden
import * as THREE from 'three'
import { HeroView } from '../src/render/hero'
import { EnemyViews } from '../src/render/enemies'
import type { Enemy, EnemyKind, GearId, Hero, WeaponId } from '../src/sim/types'

const q = new URLSearchParams(location.search)
const view = q.get('view') ?? 'aufstellung'
const T = Number(q.get('t') ?? 1.3)

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x6a5a62)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9c8c7c }))
ground.receiveShadow = true
scene.add(ground)
const sun = new THREE.DirectionalLight(0xffd0a0, 3.0)
sun.position.set(-9, 13, 7)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, far: 60 })
sun.shadow.bias = -0.0005
sun.shadow.normalBias = 0.03
scene.add(sun, new THREE.HemisphereLight(0x9ab0ff, 0x6a4a50, 1.4))
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 300)

let nextId = 1
function enemy(kind: EnemyKind, x: number, z: number, o: Partial<Enemy> = {}): Enemy {
  const r = { huscher: 0.45, schild: 0.75, werfer: 0.55, rammer: 0.95, sprenger: 0.55, rufer: 0.6, waechter: 2, spiegel: 2 }[kind]
  return {
    id: nextId++, kind, elite: null, leader: false, x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0, y: 0, vy: 0,
    dir: Math.PI / 2, r, scale: 1, hp: 1, maxHp: 1, dmg: 1, speed: 1, spawn: 1, burn: 0, burnDmg: 0, frozen: 0, chill: 0, stun: 0,
    shielded: 0, held: 0, state: 'lauf', t: 0, tx: 0, tz: 0, flash: 0, phase: 1.2, bossPhase: 1, attack: '', dead: false, cdA: 0, cdB: 0, ...o,
  }
}
function hero(x: number, z: number, o: Partial<Hero> = {}): Hero {
  return {
    x, z, px: x, pz: z, vx: 0, vz: 0, dir: Math.PI / 2, hp: 1, dead: false, dodgeT: 0, dodgeDx: 0, dodgeDz: 0, dodgeCharges: 1, dodgeCd: 0,
    iframes: 0, shield: 0, cd: [], cdMax: [], attackCd: 0, attackStep: 0, sinceAttack: 9, whirl: 0, whirlSpent: 0,
    thrust: 0, thrustDx: 0, thrustDz: 0, thrustDist: 0, avatar: 0, castT: 0, castSkill: null, hurtT: 0, ...o,
  }
}

const enemies: Enemy[] = []
const heroes: { v: HeroView; h: Hero; w: WeaponId }[] = []
const addHero = (h: Hero, w: WeaponId = 'startklinge', gear: GearId[] = []) => {
  const v = new HeroView(scene)
  v.setGear(new Set(gear))
  heroes.push({ v, h, w })
}
const kinds: EnemyKind[] = ['huscher', 'schild', 'werfer', 'rammer', 'sprenger', 'rufer']
const views = new EnemyViews(scene)
const look = new THREE.Vector3()

if (view === 'aufstellung') {
  const yaw = Number(q.get('dir') ?? 1.2)
  kinds.forEach((k, i) => enemies.push(enemy(k, -6.6 + i * 2.65, 0, { dir: yaw })))
  addHero(hero(-0.1, 2.9, { dir: 1.2 }))
  camera.position.set(0, 7.5, 15); look.set(0, 0.9, 0.6)
  camera.fov = 30
} else if (view === 'status') {
  kinds.forEach((k, i) => {
    const x = -6.6 + i * 2.65
    enemies.push(enemy(k, x, -4.5, { elite: (['riesig', 'brennend', 'flink', 'spaltend'] as const)[i % 4], scale: 1.25, dir: 1.3 }))
    enemies.push(enemy(k, x, -1.5, { state: 'ziel', dir: 1.0 }))
    enemies.push(enemy(k, x, 1.2, { state: 'angriff', dir: 0.7 }))
    const s: Partial<Enemy>[] = [{ frozen: 1 }, { burn: 1 }, { stun: 1 }, { shielded: 1 }, { spawn: 0.55 }, { flash: 0.12 }]
    enemies.push(enemy(k, x, 3.8, { ...s[i], dir: 1.3 }))
  })
  camera.position.set(0, 14, 15); look.set(0, 0.6, -0.2)
} else if (view === 'held') {
  addHero(hero(-5.2, -0.8, { dir: 1.25 }))
  addHero(hero(-2.6, -0.8, { dir: 0.35, vx: 5.5, vz: 2 }))
  addHero(hero(0, -0.8, { dir: 1.2, attackStep: 0, sinceAttack: 0.07 }))
  addHero(hero(2.6, -0.8, { dir: 1.0, attackStep: 2, sinceAttack: 0.02 }))
  addHero(hero(5.2, -0.8, { dir: 0.5, castT: 0.3 }))
  addHero(hero(-5.2, 2.2, { dir: 0.2, dodgeT: 0.12 }))
  addHero(hero(-2.6, 2.2, { dir: 1.2, whirl: 1 }))
  addHero(hero(0, 2.2, { dir: 0.4, thrust: 0.2 }))
  addHero(hero(2.6, 2.2, { dir: 1.0, dead: true }))
  addHero(hero(5.6, 1.6, { dir: -1.9 }), 'startklinge', ['glutmantel', 'rissstiefel', 'echohandschuhe', 'turmherz'])
  camera.position.set(0, 8, 12.5); look.set(0, 0.8, 0.5)
} else if (view === 'waffen') {
  const ws: WeaponId[] = ['startklinge', 'sturmdolche', 'turmhammer', 'sternbogen', 'kettensichel']
  ws.forEach((w, i) => addHero(hero(-4.4 + i * 2.2, 0, { dir: 1.15 }), w))
  addHero(hero(-7.4, 1.6, { dir: 0.9, avatar: 5 }), 'startklinge')
  addHero(hero(-2.2, 2.6, { dir: 1.0, attackStep: 0, sinceAttack: 0.08 }), 'turmhammer')
  addHero(hero(0.6, 2.6, { dir: 1.0, attackStep: 1, sinceAttack: 0.08 }), 'sturmdolche')
  addHero(hero(6.4, 2.6, { dir: 1.4, attackStep: 0, sinceAttack: 0.09 }), 'kettensichel')
  addHero(hero(3.4, 2.6, { dir: 0.4, sinceAttack: 0.08 }), 'sternbogen')
  if (q.has('stand')) for (const x of heroes.splice(5)) x.v.dispose()
  camera.position.set(0, 6.5, 11.5); look.set(0, 1.1, 0.8)
} else {
  // Spielkamera: 150 gemischte Gegner
  addHero(hero(0, 0, { dir: 0.3, vx: 4, vz: 1.2 }), 'startklinge')
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const n = Number(q.get('n') ?? 150)
  while (enemies.length < n) {
    const x = (rnd() - 0.5) * 36, z = (rnd() - 0.5) * 22 - 1
    if (Math.hypot(x, z) < 3.2 || enemies.some(e => Math.hypot(e.x - x, e.z - z) < e.r + 0.55)) continue
    const p = rnd()
    const k = p < 0.55 ? 'huscher' : p < 0.64 ? 'schild' : p < 0.73 ? 'werfer' : p < 0.82 ? 'rammer' : p < 0.91 ? 'sprenger' : 'rufer'
    const i = enemies.length
    enemies.push(enemy(k, x, z, {
      dir: Math.atan2(-z, -x), phase: rnd() * 6, elite: i % 37 === 5 ? 'brennend' : i % 41 === 9 ? 'flink' : null, scale: i % 37 === 5 || i % 41 === 9 ? 1.3 : 1,
      frozen: i % 23 === 3 ? 1 : 0, burn: i % 29 === 4 ? 1 : 0, state: i % 9 === 0 ? 'ziel' : 'lauf',
    }))
  }
  camera.position.set(0, 21, 16.5); look.set(0, 0.8, 0)
}
const zoom = Number(q.get('zoom') ?? 0)
if (zoom) { look.set(Number(q.get('x') ?? 0), 1.2, Number(q.get('z') ?? 0)); camera.position.set(look.x, look.y + zoom * 0.45, look.z + zoom) }
camera.updateProjectionMatrix()
camera.lookAt(look)

// Simulierter Zeitlauf, damit Schal und Posen einschwingen; dann ein Bild rendern
const dt = 1 / 60
let time = 0
const step = () => {
  time += dt
  for (const e of enemies) if (e.state === 'lauf' && !e.frozen) e.phase += dt * 7
  for (const { v, h, w } of heroes) {
    // Laufende Helden bewegen sich kurz auf die Stelle zu
    const left = T - time
    const hx = h.x - h.vx * Math.max(0, left), hz = h.z - h.vz * Math.max(0, left)
    v.sync({ ...h, x: hx, z: hz, px: hx, pz: hz, dead: h.dead, sinceAttack: left > 0.001 && h.sinceAttack < 1 ? 9 : h.sinceAttack }, w, 1, dt, time)
  }
  views.sync(enemies, 1, time, dt)
}
for (let i = 0; i < T * 60; i++) step()
// zweimal mit festem Endzustand, damit schnelle Posen erreicht sind
for (let i = 0; i < 4; i++) step()
renderer.render(scene, camera)
const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }
Object.assign(window, { info, done: true })
