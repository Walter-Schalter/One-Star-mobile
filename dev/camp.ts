// Testseite fürs Lager: ?s=start|tor|baum|schmiede|buch|feuer|alles&cleared=4&near=0
import * as THREE from 'three'
import { CampView } from '../src/render/camp'
import { Environment } from '../src/render/environment'
import { HeroView } from '../src/render/hero'
import { Pipeline } from '../src/render/pipeline'
import { CAMP_START, STATIONS, type StationId } from '../src/data/camp'
import { makeCamp } from '../src/sim/floors'
import { DECO, FLOOR } from '../src/sim/grid'
import type { Hero } from '../src/sim/types'

const p = new URLSearchParams(location.search)
const where = p.get('s') ?? 'start'
const station = STATIONS.find(s => s.id === where)

const pipe = new Pipeline(document.getElementById('c') as HTMLCanvasElement, 'hoch')
pipe.resize(innerWidth, innerHeight, 1)
const scene = new THREE.Scene()
// DECO-Zellen stellt CampView selbst voll: die Umgebung bekommt dort Boden
const grid = makeCamp().grid
if (!p.has('deco')) grid.cells.forEach((t, i) => { if (t === DECO) grid.cells[i] = FLOOR })
const env = new Environment(scene, 'hoch')
env.build(grid, 'abendgarten', 7)
pipe.setGrade(env.grade)
const camp = new CampView(scene)
camp.show(!p.has('leer'), { cleared: Number(p.get('cleared') ?? 4) })

// Standplätze direkt südlich bzw. neben der Station
const STAND: Record<string, [number, number]> = {
  start: [CAMP_START.x, CAMP_START.z], tor: [20, 8.6], baum: [10.6, 15.2], schmiede: [29.4, 15.2], buch: [29.2, 22.6], feuer: [14.8, 23.4],
}
const [hx, hz] = STAND[where] ?? [Number(p.get('x') ?? 20), Number(p.get('z') ?? 17)]
const hv = new HeroView(scene)
const hero: Hero = {
  x: hx, z: hz, px: hx, pz: hz, vx: 0, vz: 0, dir: station ? Math.atan2(station.z - hz, station.x - hx) : Math.PI / 2, hp: 100, dead: false,
  dodgeT: 0, dodgeDx: 0, dodgeDz: 0, dodgeCharges: 1, dodgeCd: 0, iframes: 0, shield: 0, cd: [0, 0, 0, 0], cdMax: [1, 1, 1, 1],
  attackCd: 0, attackStep: 0, sinceAttack: 9, whirl: 0, whirlSpent: 0, thrust: 0, thrustDx: 0, thrustDz: 0, thrustDist: 0,
  avatar: 0, castT: 0, castSkill: null, hurtT: 0,
}
const cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 400)
if (where === 'alles') { cam.position.set(20, 40, 52); cam.lookAt(20, 0, 14) }
else { cam.position.set(hx, 13.5, hz + 12.5); cam.lookAt(hx, 0.8, hz - 1.5) }

let time = Number(p.get('t') ?? 3)
function step(dt: number): void {
  time += dt
  env.update(dt, time, where === 'alles' ? 20 : hx, where === 'alles' ? 16 : hz, cam)
  camp.sync(time, dt, p.get('near') === '0' ? null : (station?.id as StationId) ?? null)
  hv.sync(hero, 'startklinge' as never, 1, dt, time)
}
const api = {
  step, draw: () => pipe.render(scene, cam, 1 / 60),
  stats: () => { pipe.renderer.info.autoReset = false; pipe.renderer.info.reset(); pipe.render(scene, cam, 1 / 60); const r = { ...pipe.renderer.info.render }; pipe.renderer.info.autoReset = true; return r },
}
declare global { interface Window { api: typeof api; ready: boolean } }
window.api = api
for (let i = 0; i < 20; i++) step(1 / 20)
window.ready = true
