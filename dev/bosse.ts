// Testseite Bosse und Gefährten: window.shot(Szene) rendert ein Bild.
import * as THREE from 'three'
import { BossViews } from '../src/render/bosses'
import { HeroView } from '../src/render/hero'
import { EnemyViews } from '../src/render/enemies'
import { Pipeline, NEUTRAL_GRADE } from '../src/render/pipeline'
import type { Enemy, EnemyKind, Hero, Companion } from '../src/sim/types'

const canvas = document.querySelector('canvas')!
const pipe = new Pipeline(canvas, 'mittel')
pipe.setGrade({ ...NEUTRAL_GRADE })
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x4a4250)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8c8078 }))
ground.receiveShadow = true
const grid = new THREE.GridHelper(80, 40, 0x6a605c, 0x6a605c); grid.position.y = 0.005
const sun = new THREE.DirectionalLight(0xffd0a0, 2.6)
sun.position.set(-9, 13, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, far: 60 })
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03
scene.add(ground, grid, sun, new THREE.HemisphereLight(0x9ab0ff, 0x6a4a50, 1.3))
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 300)

let nextId = 1
function enemy(kind: EnemyKind, x: number, z: number, o: Partial<Enemy> = {}): Enemy {
  return {
    id: nextId++, kind, elite: null, leader: false, x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0, y: 0, vy: 0,
    dir: Math.PI / 2, r: kind === 'waechter' ? 2.2 : kind === 'spiegel' ? 1.1 : 0.45, scale: 1, hp: 1, maxHp: 1, dmg: 1, speed: 1, spawn: 1, burn: 0, burnDmg: 0, frozen: 0, chill: 0, stun: 0,
    shielded: 0, held: 0, state: 'lauf', t: 0, tx: 0, tz: 0, los: true, losT: 0, flash: 0, dotSum: 0, dotN: 0, phase: 1.2, bossPhase: 1, attack: '', data: 0, dead: false, cdA: 0, cdB: 0, ...o,
  }
}
const hero: Hero = {
  x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, dir: Math.PI / 2, hp: 1, dead: false, dodgeT: 0, dodgeDx: 0, dodgeDz: 0, dodgeCharges: 1, dodgeCd: 0,
  iframes: 0, shield: 0, cd: [], cdMax: [], attackCd: 0, attackStep: 0, sinceAttack: 9, whirl: 0, whirlSpent: 0,
  thrust: 0, thrustDx: 0, thrustDz: 0, thrustDist: 0, avatar: 0, castT: 0, castSkill: null, hurtT: 0,
}
const heroView = new HeroView(scene)
const enemies = new EnemyViews(scene)
const bosses = new BossViews(scene)
let companions: any = null
const compMod = import.meta.glob('../src/render/companions.ts')
const ready = (async () => { const f = Object.values(compMod)[0]; if (f) companions = new ((await f()) as any).CompanionViews(scene) })()

export interface Shot {
  boss?: Partial<Enemy> & { kind: EnemyKind; x?: number; z?: number }
  comps?: (Partial<Companion> & { id: 'runa' | 'brumm'; pose?: string })[]
  hero?: [number, number] | null
  husch?: number
  /** Sekunden Vorlauf im Zustand */
  T?: number
  /** Sekunden nach dem Verschwinden (Sterben) */
  die?: number
  cam?: 'spiel' | 'nah'
  look?: [number, number, number]
  dist?: number
}
let time = 10
async function shot(s: Shot) {
  await ready
  bosses.clear()
  time += 20
  const T = s.T ?? 0.8, dt = 1 / 60
  const b = s.boss ? enemy(s.boss.kind, s.boss.x ?? 0, s.boss.z ?? 0, s.boss) : null
  const list: Enemy[] = []
  for (let i = 0; i < (s.husch ?? 0); i++) list.push(enemy('huscher', -5 + i * 1.5 + (i % 2) * 0.3, 3.2 + (i % 3) * 0.7, { dir: 1.6 }))
  if (b) list.push(b)
  const comps = (s.comps ?? []).map(c => ({ x: 0, z: 0, dir: Math.PI / 2, hp: 1, maxHp: 1, down: 0, attackCd: 0, skillCd: 0, skill2Cd: 0, attackT: 0, skillT: 0, target: 0, phase: 0, moving: false, ...c, px: c.x ?? 0, pz: c.z ?? 0 }))
  heroView.sync({ ...hero, x: 0, z: 0, px: 0, pz: 0, dead: false }, 'startklinge', 1, dt, time)
  const hp = s.hero
  const end = b?.t ?? 0
  const n = Math.round(T * 60)
  for (let i = 0; i <= n; i++) {
    time += dt
    const left = (n - i) * dt
    if (b) {
      // Vorlauf: Restzeit und Abklingzeit zählen auf den Zielwert herunter
      b.t = end + left
      if (b.state === 'lauf') b.phase += dt * 4
      if (s.boss!.y === undefined && b.attack === 'sprung' && b.kind === 'waechter') b.y = Math.sin(Math.max(0, Math.min(1, b.t / 1.1)) * Math.PI) * 6
    }
    for (const c of comps) {
      if (c.moving) c.phase += dt * 6
      if (s.comps) { const o = s.comps.find(q => q.id === c.id)!; c.attackT = o.attackT ? o.attackT + left : 0; c.skillT = o.skillT ? o.skillT + left : 0 }
    }
    if (hp) heroView.sync({ ...hero, x: hp[0], z: hp[1], px: hp[0], pz: hp[1], dir: -Math.PI / 2 }, 'startklinge', 1, dt, time)
    else heroView.sync({ ...hero, x: 500, px: 500 }, 'startklinge', 1, dt, time)
    enemies.sync(list, 1, time, dt)
    bosses.sync(list, 1, time, dt)
    companions?.sync(comps, 1, time, dt)
  }
  for (let i = 0; i < Math.round((s.die ?? 0) * 60); i++) { time += dt; bosses.sync([], 1, time, dt) }
  const look = new THREE.Vector3(...(s.look ?? [0, 0.8, 0]))
  if (s.cam === 'nah') { const d = s.dist ?? 14; camera.position.set(look.x, look.y + d * 0.62, look.z + d * 0.78) }
  else { camera.position.set(look.x, 21, look.z + 16.5) }
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix(); camera.lookAt(look)
  pipe.resize(innerWidth, innerHeight, 1)
  pipe.render(scene, camera, dt)
  return { calls: pipe.renderer.info.render.calls, tris: pipe.renderer.info.render.triangles }
}
Object.assign(window, { shot, done: true })
