// GPU-Partikel: ein Ringpuffer, ein Draw Call. Bewegung komplett im Vertexshader.
// Vormultipliziertes Alpha: add=1 leuchtet additiv, add=0 deckt wie gemalt.
import * as THREE from 'three'
import type { Quality } from './quality'

export const TILE = {
  punkt: 0, funke: 1, stern: 2, rauch: 3, flamme: 4, eis: 5, blatt: 6, stein: 7,
  ringstueck: 8, klinge: 9, tusche: 10, scheibe: 11, plus: 12, raute: 13, strahlen: 14, ring: 15,
} as const

/** Bewegungsart: Blickfläche, längs der Flugrichtung gestreckt, flach am Boden, Strudel um die Startposition. */
export const MODE = { bild: 0, strich: 1, boden: 2, strudel: 3 } as const

/** Startwerte eines Partikels. Ein gemeinsames Objekt, damit pro Partikel nichts angelegt wird. */
export interface Spec {
  x: number; y: number; z: number
  /** Strudel: vx = Radius, vy = Startwinkel, vz = Winkelgeschwindigkeit */
  vx: number; vy: number; vz: number
  life: number; delay: number
  s0: number; s1: number
  c0: THREE.Color; i0: number; a0: number
  c1: THREE.Color; i1: number; a1: number
  rot: number; spin: number
  /** Fallbeschleunigung (positiv = nach unten), Strudel: Steiggeschwindigkeit */
  grav: number
  drag: number
  tile: number; mode: number; add: number
}

const STRIDE = 25
const CAP: Record<Quality, number> = { hoch: 8000, mittel: 4000, niedrig: 1500 }
const WHITE = new THREE.Color(1, 1, 1)

function drawAtlas(): THREE.CanvasTexture {
  const S = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = S * 4
  const g = cv.getContext('2d')!
  // Rot = Körperhelligkeit, Grün = weißglühender Kern, Alpha = Form
  const body = '#ff0000', core = '#ffff00', shade = '#a00000'
  const TAU = Math.PI * 2
  const poly = (pts: number[], fill: string) => {
    g.fillStyle = fill
    g.beginPath()
    for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[i], pts[i + 1])
    g.closePath()
    g.fill()
  }
  const disc = (x: number, y: number, r: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
  }
  const radial = (r: number, stops: [number, string][]) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r)
    for (const s of stops) gr.addColorStop(s[0], s[1])
    return gr
  }
  const star = (n: number, ro: number, ri: number, fill: string, jitter = 0) => {
    const pts: number[] = []
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU
      const r = i % 2 ? ri : ro * (1 - jitter * ((i * 7919) % 13) / 13)
      pts.push(Math.cos(a) * r, Math.sin(a) * r)
    }
    poly(pts, fill)
  }
  const tiles: (() => void)[] = [
    // 0 weicher Punkt
    () => disc(0, 0, 118, radial(118, [[0, 'rgba(255,255,0,1)'], [0.18, 'rgba(255,200,0,0.85)'], [0.45, 'rgba(255,0,0,0.35)'], [1, 'rgba(255,0,0,0)']])),
    // 1 harter Funke (spitz nach beiden Seiten)
    () => {
      poly([-118, 0, 10, -26, 112, 0, 10, 26], body)
      poly([-60, 0, 20, -13, 96, 0, 20, 13], core)
    },
    // 2 Stern
    () => {
      star(4, 118, 18, body)
      star(4, 86, 12, core)
      disc(0, 0, 22, core)
    },
    // 3 Comic-Rauch
    () => {
      const puffs = [[-48, 22, 50], [44, 28, 52], [-14, -30, 60], [42, -22, 44], [-56, -18, 36], [0, 30, 60]]
      for (const [x, y, r] of puffs) disc(x, y, r + 9, '#380000')
      for (const [x, y, r] of puffs) disc(x, y, r, '#8c0000')
      for (const [x, y, r] of puffs) disc(x - r * 0.1, y - r * 0.2, r * 0.78, '#cc0000')
      for (const [x, y, r] of puffs.slice(2, 5)) disc(x - r * 0.2, y - r * 0.36, r * 0.42, body)
    },
    // 4 Flamme
    () => {
      const flame = (s: number, dy: number, fill: string) => {
        g.save()
        g.translate(0, dy)
        g.scale(s, s)
        g.fillStyle = fill
        g.beginPath()
        g.moveTo(14, -116)
        g.bezierCurveTo(0, -62, 74, -34, 70, 34)
        g.bezierCurveTo(68, 82, 34, 112, 0, 112)
        g.bezierCurveTo(-38, 112, -72, 80, -68, 34)
        g.bezierCurveTo(-64, 6, -46, -10, -44, -38)
        g.bezierCurveTo(-22, -22, -20, -8, -18, 0)
        g.bezierCurveTo(-24, -48, -2, -76, 14, -116)
        g.fill()
        g.restore()
      }
      flame(1, 0, shade)
      flame(0.76, 24, body)
      flame(0.44, 52, core)
    },
    // 5 Eissplitter
    () => {
      poly([0, -118, 40, -20, 14, 112, -30, 8], body)
      poly([0, -118, 8, 6, 14, 112, -30, 8], '#c80000')
      poly([0, -112, 12, -22, -4, 40, -10, -20], core)
    },
    // 6 Kirschblütenblatt
    () => {
      g.fillStyle = body
      g.beginPath()
      g.moveTo(0, 108)
      g.bezierCurveTo(-92, 40, -86, -80, -26, -104)
      g.lineTo(0, -68)
      g.lineTo(26, -104)
      g.bezierCurveTo(86, -80, 92, 40, 0, 108)
      g.fill()
      poly([0, 100, -12, 0, 0, -46, 12, 0], '#ff9000')
    },
    // 7 Steinchen
    () => {
      poly([-70, -50, 10, -92, 86, -34, 68, 62, -20, 90, -90, 30], shade)
      poly([-70, -50, 10, -92, 86, -34, 6, -10], body)
      poly([-70, -50, 6, -10, -20, 90, -90, 30], '#d00000')
    },
    // 8 Ringstück
    () => {
      g.lineCap = 'round'
      g.strokeStyle = body
      g.lineWidth = 28
      g.beginPath(); g.arc(0, 40, 118, Math.PI * 1.22, Math.PI * 1.78); g.stroke()
      g.strokeStyle = core
      g.lineWidth = 9
      g.beginPath(); g.arc(0, 40, 122, Math.PI * 1.27, Math.PI * 1.73); g.stroke()
    },
    // 9 Klingenstrich
    () => {
      g.fillStyle = body
      g.beginPath(); g.moveTo(-122, 14); g.quadraticCurveTo(0, -58, 122, 14); g.quadraticCurveTo(0, -18, -122, 14); g.fill()
      g.fillStyle = core
      g.beginPath(); g.moveTo(-96, 1); g.quadraticCurveTo(0, -42, 96, 1); g.quadraticCurveTo(0, -30, -96, 1); g.fill()
    },
    // 10 Tuschespritzer
    () => {
      star(11, 112, 38, body, 0.55)
      disc(0, 0, 52, body)
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996, r = 88 + (i % 3) * 12
        disc(Math.cos(a) * r, Math.sin(a) * r, 7 + (i % 4) * 3, body)
      }
    },
    // 11 Scheibe mit hartem Rand
    () => {
      disc(0, 0, 112, shade)
      disc(0, 0, 92, body)
      disc(0, 0, 58, core)
    },
    // 12 Plus
    () => {
      poly([-30, -100, 30, -100, 30, -30, 100, -30, 100, 30, 30, 30, 30, 100, -30, 100, -30, 30, -100, 30, -100, -30, -30, -30], body)
      poly([-10, -78, 10, -78, 10, -10, 78, -10, 78, 10, 10, 10, 10, 78, -10, 78, -10, 10, -78, 10, -78, -10, -10, -10], core)
    },
    // 13 Raute (Raumsplitter)
    () => {
      poly([0, -116, 54, 0, 0, 116, -54, 0], body)
      poly([0, -74, 28, 0, 0, 74, -28, 0], '#380000')
      poly([0, -116, 54, 0, 40, 0, 0, -90], core)
    },
    // 14 Strahlenkranz
    () => {
      star(14, 122, 26, body, 0.5)
      star(10, 80, 24, core, 0.4)
      disc(0, 0, 34, core)
    },
    // 15 dünner Ring
    () => {
      g.strokeStyle = body
      g.lineWidth = 16
      g.beginPath(); g.arc(0, 0, 104, 0, TAU); g.stroke()
      g.strokeStyle = core
      g.lineWidth = 5
      g.beginPath(); g.arc(0, 0, 106, 0, TAU); g.stroke()
    },
  ]
  tiles.forEach((draw, i) => {
    g.save()
    g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2)
    draw()
    g.restore()
  })
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.NoColorSpace
  tex.flipY = false
  tex.premultiplyAlpha = false
  return tex
}

const VERT = /* glsl */ `
attribute vec3 aPos; attribute vec3 aVel; attribute vec2 aTime; attribute vec2 aSize;
attribute vec4 aC0; attribute vec4 aC1; attribute vec4 aMisc; attribute vec3 aTile;
uniform float uTime;
varying vec2 vUv; varying vec4 vCol; varying float vAdd;
void main() {
  float age = uTime - aTime.x;
  float u = age / aTime.y;
  if (age < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float mode = aTile.y;
  float size = mix(aSize.x, aSize.y, 1.0 - (1.0 - u) * (1.0 - u));
  float rot = aMisc.x + aMisc.y * age;
  float drag = aMisc.w;
  float k = drag > 0.001 ? (1.0 - exp(-drag * age)) / drag : age;
  vec3 p = aPos + aVel * k;
  vec3 vel = aVel * exp(-drag * age);
  p.y -= 0.5 * aMisc.z * age * age;
  vel.y -= aMisc.z * age;
  if (mode > 2.5) {
    float r = aVel.x * (1.0 - u * u);
    float a = aVel.y + aVel.z * age;
    p = aPos + vec3(cos(a) * r, aMisc.z * age, sin(a) * r);
    vel = vec3(-sin(a), 0.0, cos(a)) * aVel.z * r + vec3(-cos(a), 0.0, -sin(a)) * aVel.x * 1.5;
  } else if (p.y < 0.05 && aMisc.z > 0.0) p.y = 0.05;
  vec2 q = position.xy;
  vec4 mv;
  if (mode > 1.5 && mode < 2.5) {
    float c = cos(rot), s = sin(rot);
    p.x += (c * q.x - s * q.y) * size;
    p.z += (s * q.x + c * q.y) * size;
    mv = viewMatrix * vec4(p, 1.0);
  } else {
    mv = viewMatrix * vec4(p, 1.0);
    vec2 off;
    if (mode > 0.5) {
      vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
      float sp = length(vv.xy);
      vec2 d = sp > 0.01 ? vv.xy / sp : vec2(1.0, 0.0);
      float len = size * (1.0 + min(sp * 0.13, 3.5));
      off = d * q.x * len + vec2(-d.y, d.x) * q.y * size * 0.55;
    } else {
      float c = cos(rot), s = sin(rot);
      off = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * size;
    }
    // zur Kamera ziehen, damit große Flächen nicht im Boden verschwinden (Bildgröße bleibt gleich)
    float f = max(0.5, 1.0 - min(size * 0.6, 4.0) / max(1.0, -mv.z));
    mv.xyz *= f;
    mv.xy += off * f;
  }
  gl_Position = projectionMatrix * mv;
  float t = aTile.x;
  vec2 cell = vec2(mod(t, 4.0), floor(t / 4.0));
  vUv = (cell + vec2(position.x, -position.y) * 0.96 + 0.5) * 0.25;
  vCol = mix(aC0, aC1, u);
  vCol.a *= (1.0 - smoothstep(0.65, 1.0, u)) * smoothstep(0.0, 0.04, age + 0.01);
  vAdd = aTile.z;
}`

/** Sichtzone: Über Held und Boss werden Effekte durchsichtig, damit beide immer zu erkennen sind. Werte in Bildpunkten: Mitte x/y, Radius. */
export const SICHT = { uSichtH: { value: new THREE.Vector3(0, 0, 0.001) }, uSichtB: { value: new THREE.Vector3(0, 0, 0.001) } }
export const SICHT_F = /* glsl */ `
uniform vec3 uSichtH, uSichtB;
float sicht() {
  return mix(0.28, 1.0, smoothstep(0.45, 1.25, distance(gl_FragCoord.xy, uSichtH.xy) / uSichtH.z))
       * mix(0.26, 1.0, smoothstep(0.5, 1.2, distance(gl_FragCoord.xy, uSichtB.xy) / uSichtB.z));
}
`
const FRAG = SICHT_F + /* glsl */ `
uniform sampler2D uMap; uniform float uDeck;
varying vec2 vUv; varying vec4 vCol; varying float vAdd;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * vCol.a * uDeck * sicht();
  if (a < 0.004) discard;
  float hell = max(vCol.r, max(vCol.g, vCol.b));
  vec3 col = mix(vCol.rgb * t.r, vec3(max(hell, 1.0) * 1.25), t.g * 0.75 * step(0.5, hell));
  col *= min(1.0, 1.9 / max(max(col.r, col.g), max(col.b, 0.001)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
}`

export class Particles {
  readonly mesh: THREE.Mesh
  /** gemeinsame Vorlage: erst reset(), dann Felder setzen, dann emit() */
  readonly s: Spec = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, delay: 0, s0: 1, s1: 1,
    c0: WHITE, i0: 1, a0: 1, c1: WHITE, i1: 1, a1: 1, rot: 0, spin: 0, grav: 0, drag: 0, tile: 0, mode: 0, add: 1,
  }
  private geo!: THREE.InstancedBufferGeometry
  private buf!: THREE.InstancedInterleavedBuffer
  private data!: Float32Array
  private cap = 0
  private head = 0
  private used = 0
  private from = 0
  private fresh = 0
  private time = 0
  private readonly mat: THREE.ShaderMaterial

  constructor(quality: Quality) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: drawAtlas() }, uDeck: { value: 1 }, ...SICHT },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 12
    this.setQuality(quality)
  }

  get capacity(): number { return this.cap }

  setQuality(q: Quality): void {
    if (CAP[q] === this.cap) return
    this.cap = CAP[q]
    this.mesh.geometry.dispose()
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    this.data = new Float32Array(this.cap * STRIDE)
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    let off = 0
    for (const [name, n] of [['aPos', 3], ['aVel', 3], ['aTime', 2], ['aSize', 2], ['aC0', 4], ['aC1', 4], ['aMisc', 4], ['aTile', 3]] as const) {
      geo.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, n, off))
      off += n
    }
    geo.instanceCount = 0
    this.geo = geo
    this.mesh.geometry = geo
    this.head = this.used = this.from = this.fresh = 0
  }

  reset(): Spec {
    const s = this.s
    s.x = s.y = s.z = s.vx = s.vy = s.vz = s.delay = s.rot = s.spin = s.grav = s.drag = 0
    s.life = 0.5; s.s0 = 0.5; s.s1 = 0
    s.c0 = s.c1 = WHITE; s.i0 = s.i1 = 1; s.a0 = s.a1 = 1
    s.tile = TILE.punkt; s.mode = MODE.bild; s.add = 1
    return s
  }

  emit(): void {
    const s = this.s, d = this.data
    let o = this.head * STRIDE
    d[o++] = s.x; d[o++] = s.y; d[o++] = s.z
    d[o++] = s.vx; d[o++] = s.vy; d[o++] = s.vz
    d[o++] = this.time + s.delay; d[o++] = s.life
    d[o++] = s.s0; d[o++] = s.s1
    d[o++] = s.c0.r * s.i0; d[o++] = s.c0.g * s.i0; d[o++] = s.c0.b * s.i0; d[o++] = s.a0
    d[o++] = s.c1.r * s.i1; d[o++] = s.c1.g * s.i1; d[o++] = s.c1.b * s.i1; d[o++] = s.a1
    d[o++] = s.rot; d[o++] = s.spin; d[o++] = s.grav; d[o++] = s.drag
    d[o++] = s.tile; d[o++] = s.mode; d[o] = s.add
    this.head = (this.head + 1) % this.cap
    if (this.used < this.cap) this.used++
    this.fresh++
  }

  /** Uhr stellen und neu geschriebene Bereiche hochladen. */
  update(time: number): void {
    this.time = time
    this.mat.uniforms.uTime.value = time
    if (!this.fresh) return
    const b = this.buf
    if (this.fresh >= this.cap) b.addUpdateRange(0, this.cap * STRIDE)
    else if (this.from + this.fresh <= this.cap) b.addUpdateRange(this.from * STRIDE, this.fresh * STRIDE)
    else {
      b.addUpdateRange(this.from * STRIDE, (this.cap - this.from) * STRIDE)
      b.addUpdateRange(0, (this.from + this.fresh - this.cap) * STRIDE)
    }
    b.needsUpdate = true
    this.geo.instanceCount = this.used
    this.from = this.head
    this.fresh = 0
  }

  setDeck(v: number): void { this.mat.uniforms.uDeck.value = v }

  clear(): void {
    this.head = this.used = this.from = this.fresh = 0
    this.geo.instanceCount = 0
  }

  dispose(): void {
    this.geo.dispose()
    ;(this.mat.uniforms.uMap.value as THREE.Texture).dispose()
    this.mat.dispose()
  }
}
