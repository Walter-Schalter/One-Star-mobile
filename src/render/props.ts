// Spielobjekte im Toon-Look: Bruchsiegel, Schatztruhen, Ausgangstor.
import * as THREE from 'three'
import type { Chest, Seal } from '../sim/types'
import { ball, hoop, jitter, lathe, merge, part, slab, spike, tube, type V3 } from './geo'
import { makeToon, toonMesh, type ToonSet } from './toon'

const GOLD = 0xe8b04a, BRONZE = 0x9a6a34, STONE = 0x5a5270, STONE_LIGHT = 0x8a80a0, IRON = 0x2e2a40, WOOD = 0x7a3c2a
const box = (w: number, h: number, d: number, b = 0.03) => slab([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, b)

// ---------------------------------------------------------------- Siegel
function sealBase(): THREE.BufferGeometry {
  const parts = [
    part(lathe([[0, 0], [1.2, 0], [1.2, 0.2], [0.95, 0.26], [0.85, 0.5], [0.55, 0.62], [0, 0.66]], 8), { c: STONE, c2: STONE_LIGHT, flat: true }),
    part(hoop(0.93, 0.05, 24), { c: GOLD, p: [0, 0.3, 0] }),
  ]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, x = Math.cos(a), z = Math.sin(a)
    // Krallen, die den Kristall fassen
    parts.push(part(tube([[x * 0.75, 0.3, z * 0.75], [x * 1.05, 0.9, z * 1.05], [x * 0.8, 1.45, z * 0.8]], [0.17, 0.1, 0.02], 6), { c: IRON, c2: GOLD, axis: 'v', pow: 3 }))
    // Ketten
    const from: V3 = [x * 1.35, 0.1, z * 1.35], to: V3 = [x * 0.4, 1.9, z * 0.4]
    for (let k = 0; k <= 9; k++) {
      const t = k / 9, sag = Math.sin(t * Math.PI) * 0.22
      parts.push(part(hoop(0.1, 0.032, 8), {
        c: 0x6a6488, p: [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag, from[2] + (to[2] - from[2]) * t],
        r: [k % 2 ? Math.PI / 2 : 0.5, -a, k % 2 ? 0.3 : Math.PI / 2],
      }))
    }
    parts.push(part(ball(0.16, 0.12, 0.16, 8, 6), { c: IRON, p: [from[0], 0.08, from[2]] }))
  }
  return merge(parts)
}
/** Kristall um den Ursprung, 2 m hoch */
function sealCrystal(): THREE.BufferGeometry {
  return merge([
    part(lathe([[0, -0.95], [0.52, -0.25], [0.6, 0.15], [0.42, 0.6], [0, 1.05]], 6), { c: 0x0f6ea8, c2: 0x8af0e0, glow: 0.2, glow2: 0.5, flat: true }),
    part(hoop(0.61, 0.06, 6), { c: GOLD, p: [0, 0.1, 0] }),
    part(spike(0.12, 0.34, 5), { c: GOLD, p: [0, 0.98, 0] }),
    ...[0, 1, 2].map((i) => part(spike(0.14, 0.45, 5), { c: 0x7ae8ff, glow: 0.6, p: [Math.cos(i * 2.1) * 0.5, -0.55, Math.sin(i * 2.1) * 0.5], r: [Math.sin(i * 2.1) * 0.6, 0, -Math.cos(i * 2.1) * 0.6] })),
  ])
}
function sealRing(r: number, glyphs: number): THREE.BufferGeometry {
  const parts = [part(hoop(r, 0.028, 40), { c: GOLD, glow: 0.7, line: false })]
  for (let i = 0; i < glyphs; i++) {
    const a = (i / glyphs) * Math.PI * 2
    parts.push(part(box(0.08 + (i % 3) * 0.035, 0.17 - (i % 2) * 0.06, 0.04, 0.01), { c: 0xfff0c0, glow: 0.85, p: [Math.cos(a) * r, 0, Math.sin(a) * r], r: [0, Math.PI / 2 - a, (i % 4) * 0.4] }))
  }
  return merge(parts)
}
/** Risse auf der Kristallfläche (dunkel, gut lesbar) */
function cracks(stage: number): THREE.BufferGeometry {
  // Radius des Kristalls in der Höhe y
  const rad = (y: number) => (y < -0.25 ? 0.52 * (y + 0.95) / 0.7 : y < 0.15 ? 0.52 + (y + 0.25) * 0.2 : y < 0.6 ? 0.6 - (y - 0.15) * 0.4 : 0.42 * (1.05 - y) / 0.45) + 0.012
  const parts: THREE.BufferGeometry[] = []
  for (let n = 0; n < 3; n++) {
    let a = stage * 2.1 + n * 2.09, y = 0.55 - n * 0.3 + stage * 0.1
    const pts: V3[] = []
    for (let k = 0; k < 6; k++) {
      pts.push([Math.cos(a) * rad(y), y, Math.sin(a) * rad(y)])
      a += (k % 2 ? 0.34 : -0.2) + (stage - 1) * 0.06
      y -= 0.16 + (k % 3) * 0.03
      y = Math.max(-0.85, y)
    }
    parts.push(part(tube(pts, [0.008, 0.04, 0.03, 0.006], 4, 1, 10), { c: 0x14082a, line: false }))
  }
  return merge(parts)
}

// ---------------------------------------------------------------- Truhe
function chestBody(): THREE.BufferGeometry {
  const parts = [
    part(box(1.5, 0.66, 0.9, 0.06), { c: WOOD, c2: 0x9a5434, p: [0, 0.43, 0] }),
    part(box(1.62, 0.14, 1.02), { c: BRONZE, p: [0, 0.09, 0] }),
    part(box(1.56, 0.09, 0.96), { c: GOLD, p: [0, 0.77, 0] }),
    // Laternenfenster: warm glimmend
    ...[-0.4, 0.4].map((x) => part(box(0.34, 0.3, 0.05, 0.01), { c: 0xffb050, glow: 0.85, p: [x, 0.43, 0.46] })),
    ...[-0.4, 0.4].flatMap((x) => [-0.07, 0.07].map((d) => part(box(0.025, 0.32, 0.04, 0), { c: IRON, p: [x + d, 0.43, 0.49], line: false }))),
  ]
  for (const x of [-0.73, 0, 0.73]) parts.push(part(box(0.13, 0.74, 0.98), { c: BRONZE, c2: GOLD, p: [x, 0.44, 0] }))
  for (const x of [-0.72, 0.72]) for (const z of [-0.45, 0.45]) parts.push(part(ball(0.11, 0.09, 0.11, 8, 6), { c: GOLD, p: [x, 0.06, z] }))
  return merge(parts)
}
/** Deckel mit Drehpunkt an der Hinterkante (Ursprung) */
function chestLid(): THREE.BufferGeometry {
  const arch: [number, number][] = [[0, 0], [0.45, 0]]
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; arch.push([Math.cos(a) * 0.47, Math.sin(a) * 0.42 + 0.04]) }
  arch.push([-0.45, 0])
  const half = (w: number, grow: number) => {
    const g = slab(arch.map(([x, y]) => [x * grow, y * grow] as [number, number]), w, 0.02)
    g.rotateY(Math.PI / 2)
    return g
  }
  return merge([
    part(half(1.48, 1), { c: WOOD, c2: 0xa05c38, p: [0, 0, 0.45] }),
    ...[-0.73, 0, 0.73].map((x) => part(half(0.13, 1.07), { c: BRONZE, c2: GOLD, p: [x, 0, 0.45] })),
    part(box(0.26, 0.3, 0.1), { c: GOLD, p: [0, 0.03, 0.95] }),
    part(ball(0.07, 0.07, 0.05, 8, 6), { c: 0xfff0c0, glow: 0.9, p: [0, 0.03, 1.01] }),
  ])
}
function chestGold(): THREE.BufferGeometry {
  return merge([
    part(jitter(ball(0.64, 0.2, 0.34, 14, 8), 0.035, 17), { c: 0xffc040, c2: 0xfff2b0, glow: 0.8, p: [0, 0.79, 0], flat: true }),
    ...[0, 1, 2, 3, 4].map((i) => part(spike(0.07, 0.2, 4), { c: [0x6fe0ff, 0xff8ad0, 0xb48aff][i % 3], glow: 0.9, p: [-0.4 + i * 0.2, 0.86, Math.sin(i * 3) * 0.14], r: [Math.sin(i) * 0.5, 0, Math.cos(i * 2) * 0.5] })),
  ])
}

// ---------------------------------------------------------------- Tor
function gateFrame(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    parts.push(
      part(box(1.0, 0.5, 1.1, 0.08), { c: STONE, p: [s * 2.1, 0.25, 0] }),
      part(lathe([[0.42, 0], [0.36, 0.2], [0.34, 2.9], [0.46, 3.1]], 8), { c: STONE, c2: STONE_LIGHT, p: [s * 2.1, 0.5, 0], flat: true }),
      part(hoop(0.4, 0.06, 16), { c: GOLD, p: [s * 2.1, 1.0, 0] }),
      part(hoop(0.4, 0.06, 16), { c: GOLD, p: [s * 2.1, 3.1, 0] }),
      part(box(0.9, 0.3, 0.95, 0.05), { c: STONE_LIGHT, p: [s * 2.1, 3.75, 0] }),
      part(spike(0.2, 0.75, 6), { c: GOLD, c2: 0xfff0b0, p: [s * 2.1, 3.9, 0] }),
    )
  }
  // Spitzbogen
  for (const s of [-1, 1]) parts.push(
    part(tube([[s * 1.95, 3.6, 0], [s * 1.6, 4.45, 0], [s * 0.8, 4.95, 0], [0, 5.25, 0]], [0.3, 0.27, 0.25, 0.22], 6), { c: STONE_LIGHT, flat: true }),
    part(tube([[s * 1.72, 3.6, 0.22], [s * 1.4, 4.3, 0.22], [s * 0.7, 4.72, 0.22], [0, 4.98, 0.22]], [0.07, 0.07, 0.07, 0.07], 6), { c: GOLD }),
  )
  parts.push(
    part(hoop(0.42, 0.1, 20), { c: GOLD, p: [0, 5.3, 0.1], r: [Math.PI / 2, 0, 0] }),
    part(box(4.7, 0.16, 0.95, 0.04), { c: STONE, p: [0, 0.06, 0] }),
  )
  return merge(parts)
}
/** Sperre: gekreuzte Ketten und Schloss */
function gateLock(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) for (let k = 0; k <= 16; k++) {
    const t = k / 16
    parts.push(part(hoop(0.14, 0.045, 8), { c: 0x7a749a, p: [s * (-1.75 + 3.5 * t), 0.4 + 3.0 * t, 0.16], r: [k % 2 ? Math.PI / 2 : 0, 0, k % 2 ? 0 : s * 0.7] }))
  }
  parts.push(
    part(ball(0.5, 0.55, 0.16, 12, 8), { c: IRON, p: [0, 1.9, 0.22] }),
    part(hoop(0.5, 0.06, 20), { c: BRONZE, p: [0, 1.9, 0.3], r: [Math.PI / 2, 0, 0] }),
    part(ball(0.11, 0.11, 0.05, 8, 6), { c: 0xff6080, glow: 0.7, p: [0, 1.98, 0.4] }),
    part(box(0.08, 0.24, 0.05, 0), { c: 0xff6080, glow: 0.7, p: [0, 1.76, 0.4], line: false }),
  )
  return merge(parts)
}
const PORTAL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const PORTAL_FRAG = /* glsl */ `
uniform float uTime, uOpen;
varying vec2 vUv;
void main() {
  vec2 p = vec2((vUv.x - 0.5) * 3.6, vUv.y * 5.1);
  // Spitzbogen ausschneiden
  float half_ = p.y < 3.5 ? 1.8 : 1.8 * sqrt(max(0.0, 1.0 - pow((p.y - 3.5) / 1.55, 2.0)));
  if (abs(p.x) > half_) discard;
  vec2 q = p - vec2(0.0, 2.1);
  float r = length(q), a = atan(q.y, q.x);
  vec3 shut = mix(vec3(0.012, 0.008, 0.03), vec3(0.04, 0.025, 0.09), vUv.y);
  shut += vec3(0.16, 0.1, 0.34) * (1.0 - smoothstep(0.02, 0.05, abs(r - 1.25))) * (0.5 + 0.5 * step(0.4, fract(a * 3.8)));
  float swirl = sin(a * 5.0 + r * 4.0 - uTime * 2.4) * 0.5 + sin(a * 3.0 - r * 7.0 + uTime * 1.7) * 0.5;
  vec3 open = mix(vec3(1.6, 0.85, 0.35), vec3(0.45, 0.75, 1.5), smoothstep(0.2, 2.2, r));
  open *= 0.75 + 0.35 * swirl + 1.3 * exp(-r * r * 1.3);
  gl_FragColor = vec4(mix(shut, open * 0.7, uOpen), 1.0);
}`
const BEAM_FRAG = /* glsl */ `
uniform float uTime, uOpen;
varying vec2 vUv;
void main() {
  float a = (1.0 - vUv.y) * (1.0 - vUv.y) * (0.7 + 0.3 * sin(vUv.x * 44.0 + uTime * 2.0));
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.35) * a * uOpen * 0.5, 1.0);
}`

const DOME_VERT = /* glsl */ `
varying vec3 vN, vV, vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position;
  gl_Position = projectionMatrix * mv;
}`
// Schutzkuppel: nur Rand und Muster deckend, die Mitte bleibt klar
const DOME_FRAG = /* glsl */ `
uniform float uTime, uGuard, uBurst, uHit;
varying vec3 vN, vV, vP;
vec3 hash3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
void main() {
  float fr = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  // Bruchlinien: Zellkanten, je schwächer die Kuppel, desto mehr
  vec3 q = normalize(vP) * 3.2, i = floor(q), f = fract(q);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)), h = hash3(i + g);
    float d = length(g + h - f);
    if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d;
  }
  float crack = (1.0 - smoothstep(0.02, 0.07, d2 - d1)) * step(uGuard * 1.05, id);
  float band = smoothstep(0.93, 1.0, sin(vP.y * 7.0 - uTime * 2.2));
  float thin = 0.45 + 0.55 * uGuard;
  float rim = pow(fr, 2.6);
  float base = 1.0 - smoothstep(0.0, 0.12, vP.y / 1.9);
  float a = (0.03 + rim * 0.75 + band * 0.07 + base * 0.45) * thin + crack * 0.85 + uHit * 0.25;
  vec3 c = mix(vec3(0.55, 0.3, 1.2), vec3(1.5, 1.1, 0.45), clamp(rim * 1.1 + base, 0.0, 1.0));
  c = mix(c, vec3(2.4, 2.0, 1.4), max(crack, uHit * 0.6));
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.9) * (1.0 - uBurst));
}`

interface SealView { dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; burst: number; root: THREE.Group; crystal: THREE.Group; rings: THREE.Object3D[]; cracks: THREE.Object3D[]; toon: ToonSet; gone: number }
interface ChestView { lid: THREE.Object3D; gold: THREE.Object3D; glow: THREE.Mesh; t: number }

export class Props {
  private root = new THREE.Group()
  private seals: SealView[] = []
  private chests: ChestView[] = []
  private toons: ToonSet[] = []
  private geos: THREE.BufferGeometry[] = []
  private mats: THREE.Material[] = []
  private gate = new THREE.Group()
  private lock: THREE.Object3D | null = null
  private steps: THREE.Mesh | null = null
  private beam: THREE.Object3D | null = null
  private stepDark: THREE.Material | null = null
  private stepLight: THREE.Material | null = null
  private portal = { uTime: { value: 0 }, uOpen: { value: 0 } }

  constructor(private scene: THREE.Scene) { scene.add(this.root) }

  private geo<T extends THREE.BufferGeometry>(g: T): T { this.geos.push(g); return g }
  private mat<T extends THREE.Material>(m: T): T { this.mats.push(m); return m }
  private toon(): ToonSet { const t = makeToon(); this.toons.push(t); return t }

  build(w: { seals: Seal[]; chests: Chest[]; exit: { x: number; z: number; open: boolean }; spec: { theme?: string; boss?: string | null } }): void {
    this.boss = !!w.spec.boss; this.rise = 0
    this.clear()
    const toon = this.toon()
    const disc = this.geo(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2))
    const halo = (color: number, r: number, opacity: number) => {
      const m = new THREE.Mesh(disc, this.mat(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3,
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vP;
          void main() { float r = length(vP); float a = (1.0 - smoothstep(0.2, 1.0, r)) * 0.6 + (1.0 - smoothstep(0.02, 0.05, abs(r - 0.86))); gl_FragColor = vec4(uColor * a * uOpacity, 1.0); }`,
      })))
      m.scale.setScalar(r); m.position.y = 0.03
      return m
    }

    if (w.seals.length) {
      const base = this.geo(sealBase()), crystal = this.geo(sealCrystal()), r1 = this.geo(sealRing(1.0, 12)), r2 = this.geo(sealRing(0.82, 8))
      const cr = [0, 1, 2].map((i) => this.geo(cracks(i)))
      const domeGeo = this.geo(new THREE.SphereGeometry(1.9, 36, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).translate(0, 0.3, 0))
      for (const s of w.seals) {
        const dome = new THREE.Mesh(domeGeo, this.mat(new THREE.ShaderMaterial({
          vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, transparent: true, depthWrite: false,
          uniforms: { uTime: { value: 0 }, uGuard: { value: 1 }, uBurst: { value: 0 }, uHit: { value: 0 } },
        })))
        dome.position.set(s.x, 0.25, s.z)
        dome.renderOrder = 3
        dome.visible = false
        this.root.add(dome)
        const t = this.toon() // eigener Satz: Aufblitzen je Siegel
        const root = new THREE.Group(), float = new THREE.Group()
        root.position.set(s.x, 0, s.z)
        float.position.y = 2.05
        float.add(toonMesh(crystal, t))
        const crackMeshes = cr.map((g) => { const m = new THREE.Mesh(g, t.mat); m.visible = false; float.add(m); return m })
        const rings = [r1, r2].map((g, i) => { const m = toonMesh(g, toon); m.position.y = 2.05 - i * 0.55; m.rotation.x = i ? -0.3 : 0.24; root.add(m); return m })
        root.add(toonMesh(base, t), float, halo(0x40c8e0, 1.9, 0.35))
        this.root.add(root)
        this.seals.push({ dome, burst: 1, root, crystal: float, rings, cracks: crackMeshes, toon: t, gone: 0 })
      }
    }

    if (w.chests.length) {
      const body = this.geo(chestBody()), lid = this.geo(chestLid()), gold = this.geo(chestGold())
      for (const c of w.chests) {
        const root = new THREE.Group()
        root.position.set(c.x, 0, c.z)
        const l = toonMesh(lid, toon)
        l.position.set(0, 0.8, -0.45)
        const g = toonMesh(gold, toon)
        g.visible = false
        const glow = halo(0xffb040, 1.5, 0.3)
        root.add(toonMesh(body, toon), l, g, glow)
        this.root.add(root)
        this.chests.push({ lid: l, gold: g, glow, t: 0 })
      }
    }

    // Ausgang
    this.gate = new THREE.Group()
    this.gate.position.set(w.exit.x, 0, w.exit.z)
    const portal = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(3.6, 5.1).translate(0, 2.55, 0)),
      this.mat(new THREE.ShaderMaterial({ vertexShader: PORTAL_VERT, fragmentShader: PORTAL_FRAG, uniforms: this.portal, side: THREE.DoubleSide })))
    this.lock = toonMesh(this.geo(gateLock()), toon)
    const stepParts = [0, 1, 2, 3].map((i) => part(box(3.3 - i * 0.22, 0.08 + i * 0.09, 0.34, 0.02), { c: 0xffffff, p: [0, (0.08 + i * 0.09) / 2, 1.75 - i * 0.42] }))
    this.stepDark = toon.mat
    this.stepLight = this.mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.55), transparent: true, opacity: 0.8 }))
    const stepGeo = this.geo(merge(stepParts))
    const col = stepGeo.getAttribute('color') as THREE.BufferAttribute
    const stone = new THREE.Color(STONE)
    for (let i = 0; i < col.count; i++) col.setXYZ(i, stone.r, stone.g, stone.b)
    this.steps = new THREE.Mesh(stepGeo, this.stepDark)
    this.beam = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(1.7, 1.9, 9, 24, 1, true).translate(0, 4.5, 0)),
      this.mat(new THREE.ShaderMaterial({ vertexShader: PORTAL_VERT, fragmentShader: BEAM_FRAG, uniforms: this.portal, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))
    this.beam.visible = false
    this.gate.add(toonMesh(this.geo(gateFrame()), toon), portal, this.lock, this.steps, this.beam)
    this.root.add(this.gate)
    this.portal.uOpen.value = 0
  }

  sync(w: { seals: Seal[]; chests: Chest[]; exit: { x: number; z: number; open: boolean } }, time: number, dt: number): void {
    for (const t of this.toons) t.uniforms.uTime.value = time
    for (let i = 0; i < this.seals.length && i < w.seals.length; i++) {
      const s = w.seals[i], v = this.seals[i]
      // Schutzkuppel
      const guard = s.guardMax > 0 ? Math.max(0, s.guard / s.guardMax) : 0
      const du = v.dome.material.uniforms
      if (guard > 0 && !s.dead) v.burst = 0
      else if (v.dome.visible) v.burst = Math.min(1, v.burst + dt * 2.8)
      v.dome.visible = v.burst < 1 && (guard > 0 || v.dome.visible)
      du.uTime.value = time
      if (guard > 0) du.uGuard.value = guard
      else du.uGuard.value = 0
      du.uBurst.value = v.burst
      du.uHit.value = guard > 0 ? Math.min(1, Math.max(0, s.flash * 9)) : 0
      v.dome.scale.setScalar(1 + v.burst * 0.55 + (guard > 0 ? Math.sin(time * 2.3 + i) * 0.012 : 0))
      if (s.dead) {
        // kurz aufblähen, dann weg
        v.gone += dt
        v.toon.uniforms.aFx.value.x = 1
        v.root.scale.setScalar(Math.max(0.001, 1 + v.gone * 2 - v.gone * v.gone * 30))
        v.root.visible = v.gone < 0.22
        continue
      }
      const hp = s.hp / s.maxHp
      const flash = Math.min(1, Math.max(0, s.flash * 9))
      v.toon.uniforms.aFx.value.x = flash * 0.7
      for (let k = 0; k < 3; k++) v.cracks[k].visible = hp < 0.8 - k * 0.27
      const nervous = hp < 0.4 ? 0.03 : 0
      v.crystal.position.set(Math.sin(time * 37 + i) * (nervous + flash * 0.06), 2.05 + Math.sin(time * 1.6 + i * 2) * 0.09, 0)
      v.crystal.rotation.y = time * 0.45 + i
      v.rings[0].rotation.y = time * 0.7 + i
      v.rings[1].rotation.y = -time * 1.05
    }
    for (let i = 0; i < this.chests.length && i < w.chests.length; i++) {
      const c = w.chests[i], v = this.chests[i]
      if (c.open) v.t += dt
      else v.t = 0
      // federndes Aufspringen
      const k = v.t <= 0 ? 0 : 1 - Math.exp(-v.t * 7) * Math.cos(v.t * 13)
      v.lid.rotation.x = -1.85 * k
      v.gold.visible = v.t > 0
      v.glow.scale.setScalar(c.open ? 2.1 : 1.45 + Math.sin(time * 2.4 + i) * 0.1)
    }
    const open = w.exit.open
    this.portal.uTime.value = time
    this.portal.uOpen.value = Math.min(1, Math.max(0, this.portal.uOpen.value + (open ? dt * 1.6 : -dt * 4)))
    if (this.lock) this.lock.visible = !open
    // Im Bosskampf stünde das Tor mitten in der Arena: erst nach dem Sieg wächst es aus dem Boden
    if (this.boss && this.gate) {
      this.rise = open ? Math.min(1, this.rise + dt * 1.2) : 0
      this.gate.visible = this.rise > 0
      this.gate.position.y = -5.5 * (1 - this.rise) ** 2
    }
    if (this.beam) this.beam.visible = open
    if (this.steps) this.steps.material = (open ? this.stepLight : this.stepDark)!
  }

  private clear(): void {
    this.root.clear()
    for (const g of this.geos) g.dispose()
    for (const m of this.mats) m.dispose()
    for (const t of this.toons) t.dispose()
    this.geos = []; this.mats = []; this.toons = []; this.seals = []; this.chests = []
  }

  private boss = false
  private rise = 0
  dispose(): void { this.clear(); this.scene.remove(this.root) }
}
