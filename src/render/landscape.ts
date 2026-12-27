// Welt unter dem Turm: erodierte Landschaft (einmal berechnet) und der Turmschaft, beides im Dunst.
import * as THREE from 'three'

const N = 129 // Stützpunkte je Seite
const SIZE = 440 // Meter
const RELIEF = 34

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let cached: { seed: number; h: Float32Array; wet: Float32Array } | null = null

/** Höhenfeld 0..1 mit Tropfen-Erosion. wet = wie viel Wasser durchfloss (Flussläufe). */
function heightfield(seed: number): { seed: number; h: Float32Array; wet: Float32Array } {
  if (cached?.seed === seed) return cached
  const r = rng(seed * 31 + 5)
  const h = new Float32Array(N * N), wet = new Float32Array(N * N)
  // Grundform: Grat-Rauschen, in der Mitte ein Tal, außen Gebirge
  const lat = new Float32Array(64 * 64)
  for (let i = 0; i < lat.length; i++) lat[i] = r()
  const noise = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y)
    let tx = x - x0, ty = y - y0
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty)
    const at = (i: number, j: number) => lat[(j & 63) * 64 + (i & 63)]
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx
    return a + (b - a) * ty
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, amp = 0.55, f = 5 / N
    for (let o = 0; o < 5; o++) {
      const n = 1 - Math.abs(noise(x * f + o * 17.3, y * f + o * 9.1) * 2 - 1)
      v += n * n * amp; amp *= 0.5; f *= 2.1
    }
    const d = Math.hypot(x / (N - 1) - 0.5, y / (N - 1) - 0.5) * 2
    h[y * N + x] = v * (0.35 + 0.65 * Math.min(1, d * d * 1.3))
  }
  // Tropfen-Erosion
  for (let drop = 0; drop < 36000; drop++) {
    let x = r() * (N - 2), y = r() * (N - 2), dx = 0, dy = 0, speed = 1, water = 1, sed = 0
    for (let step = 0; step < 32; step++) {
      const ix = x | 0, iy = y | 0, u = x - ix, v = y - iy, i = iy * N + ix
      const a = h[i], b = h[i + 1], c = h[i + N], d = h[i + N + 1]
      const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u
      const old = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
      dx = dx * 0.1 - gx * 0.9; dy = dy * 0.1 - gy * 0.9
      const l = Math.hypot(dx, dy)
      if (l < 1e-6) break
      dx /= l; dy /= l; x += dx; y += dy
      if (x < 0 || y < 0 || x >= N - 1 || y >= N - 1) break
      const jx = x | 0, jy = y | 0, s = x - jx, t = y - jy, j = jy * N + jx
      const now = h[j] * (1 - s) * (1 - t) + h[j + 1] * s * (1 - t) + h[j + N] * (1 - s) * t + h[j + N + 1] * s * t
      const diff = now - old
      const cap = Math.max(-diff, 0.004) * speed * water * 6
      let amount: number
      if (diff > 0 || sed > cap) { // ablagern
        amount = diff > 0 ? Math.min(diff, sed) : (sed - cap) * 0.3
        sed -= amount
      } else { // abtragen
        amount = -Math.min((cap - sed) * 0.35, -diff)
        sed -= amount
      }
      h[i] += amount * (1 - u) * (1 - v); h[i + 1] += amount * u * (1 - v)
      h[i + N] += amount * (1 - u) * v; h[i + N + 1] += amount * u * v
      wet[i] += water
      speed = Math.sqrt(Math.max(0, speed * speed - diff * 9))
      water *= 0.96
    }
  }
  return (cached = { seed, h, wet })
}

export interface LandStyle {
  low: number; mid: number; high: number; peak: number; water: number
  sun: number; shade: number; haze: number
  /** Lichter von Dörfern (0 = keine) */
  lights: number
}

const VERT = /* glsl */ `
attribute vec3 color;
attribute float glow;
varying vec3 vC, vW;
varying float vG;
void main() {
  vC = color; vG = glow;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform float uAmount;
uniform vec2 uCenter;
varying vec3 vC, vW;
varying float vG;
void main() {
  float far = smoothstep(40.0, 210.0, length(vW.xz - uCenter));
  float k = mix(uAmount, 0.96, far);
  vec3 c = mix(vC, uHaze, k);
  // Dörfer: einzelne kleine Lichter, wo die Maske gesetzt ist
  vec2 cell = floor(vW.xz / 2.4);
  float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  float dot_ = smoothstep(0.42, 0.18, length(fract(vW.xz / 2.4) - 0.5)) * step(0.9, h);
  c += vec3(1.0, 0.62, 0.25) * dot_ * smoothstep(0.05, 0.5, vG) * (1.0 - far) * 2.4;
  gl_FragColor = vec4(c, 1.0);
}`

/** Landschaft und Turmschaft. footprint = Ausdehnung der Plattform in Metern. */
export function buildLandscape(
  seed: number, floor: number, style: LandStyle, sunDir: [number, number, number],
  footprint: { x0: number; z0: number; x1: number; z1: number },
): THREE.Group {
  const { h, wet } = heightfield(seed)
  const cx = (footprint.x0 + footprint.x1) / 2, cz = (footprint.z0 + footprint.z1) / 2
  // je Etage tiefer und dunstiger
  const baseY = -(46 + Math.min(floor, 16) * 4)
  const amount = Math.min(0.42, 0.06 + floor * 0.022)
  const group = new THREE.Group()
  const material = () => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uHaze: { value: new THREE.Color(style.haze) }, uAmount: { value: amount }, uCenter: { value: new THREE.Vector2(cx, cz) } },
  })

  const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), glow = new Float32Array(N * N)
  const step = SIZE / (N - 1)
  const sun = new THREE.Vector3(...sunDir).normalize(), n = new THREE.Vector3()
  const c = new THREE.Color(), tmp = new THREE.Color()
  const sunC = new THREE.Color(style.sun), shade = new THREE.Color(style.shade)
  const r = rng(seed + 91)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, v = h[k]
    pos[k * 3] = cx - SIZE / 2 + i * step
    pos[k * 3 + 2] = cz - SIZE / 2 + j * step
    pos[k * 3 + 1] = baseY + v * RELIEF
    const l = h[j * N + Math.max(0, i - 1)], rr = h[j * N + Math.min(N - 1, i + 1)]
    const u = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i]
    n.set((l - rr) * RELIEF, 2 * step, (u - d) * RELIEF).normalize()
    c.set(style.low).lerp(tmp.set(style.mid), THREE.MathUtils.smoothstep(v, 0.14, 0.34))
    c.lerp(tmp.set(style.high), THREE.MathUtils.smoothstep(1 - n.y, 0.16, 0.38))
    c.lerp(tmp.set(style.peak), THREE.MathUtils.smoothstep(v, 0.55, 0.8) * THREE.MathUtils.smoothstep(n.y, 0.6, 0.85))
    // Wälder als Tupfen
    if (v < 0.45 && n.y > 0.8 && Math.sin(i * 0.31) * Math.sin(j * 0.27) + r() * 0.8 > 0.55) c.multiplyScalar(0.55 + r() * 0.3)
    const river = THREE.MathUtils.smoothstep(wet[k], 38, 80) * THREE.MathUtils.smoothstep(n.y, 0.75, 0.95)
    c.lerp(tmp.set(style.water), river)
    // Licht fest einbacken (Grate hell, Täler dunkel)
    const lit = THREE.MathUtils.clamp(n.dot(sun) * 1.5 - 0.25, 0, 1)
    const ao = THREE.MathUtils.clamp(0.8 + (v * 4 - (l + rr + u + d)) * 3.5, 0.45, 1.25)
    tmp.copy(shade).lerp(sunC, lit)
    c.multiply(tmp).multiplyScalar(ao)
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b
    if (style.lights && v < 0.4 && n.y > 0.85 && r() < 0.09 && Math.sin(i * 0.17 + 2) * Math.sin(j * 0.13) > 0.2) glow[k] = style.lights
  }
  const idx = new Uint32Array((N - 1) * (N - 1) * 6)
  let o = 0
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i
    idx[o++] = a; idx[o++] = a + N; idx[o++] = a + 1
    idx[o++] = a + 1; idx[o++] = a + N; idx[o++] = a + N + 1
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.computeBoundingSphere()
  group.add(new THREE.Mesh(g, material()))

  group.add(new THREE.Mesh(shaft(footprint, baseY, style, sun, r), material()))
  return group
}

/** Turmschaft: abgeschrägtes Achteck mit Gesimsen und Fensterreihen, läuft in die Tiefe. */
function shaft(f: { x0: number; z0: number; x1: number; z1: number }, baseY: number, style: LandStyle, sun: THREE.Vector3, r: () => number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], glow: number[] = []
  const wall = new THREE.Color(), c = new THREE.Color(), haze = new THREE.Color(style.haze)
  const quad = (p: number[][], color: THREE.Color, g = 0) => {
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(color.r, color.g, color.b); glow.push(g) }
  }
  const ring = (inset: number): [number, number][] => {
    const x0 = f.x0 + inset, x1 = f.x1 - inset, z0 = f.z0 + inset, z1 = f.z1 - inset, k = Math.max(3, 11 - inset)
    return [[x0 + k, z0], [x1 - k, z0], [x1, z0 + k], [x1, z1 - k], [x1 - k, z1], [x0 + k, z1], [x0, z1 - k], [x0, z0 + k]]
  }
  // Stockwerke: je eines ein Band Wand mit Fenstern und ein vorstehendes Gesims
  const top = -5, levels = Math.ceil((top - baseY) / 11)
  for (let level = 0; level < levels; level++) {
    const y1 = top - level * 11, y0 = y1 - 11
    const inset = 8.5 - level * 0.3, pts = ring(inset), out = ring(inset - 0.9)
    const fade = Math.min(0.8, (level / levels) * 0.9)
    for (let s = 0; s < 8; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[(s + 1) % 8]
      const len = Math.hypot(bx - ax, bz - az) || 1
      const nx = (bz - az) / len, nz = -(bx - ax) / len
      const lit = Math.max(0, nx * sun.x + nz * sun.z)
      wall.set(style.high).multiply(c.set(style.shade).lerp(new THREE.Color(style.sun), lit)).lerp(haze, fade)
      quad([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], wall)
      const windows = Math.floor(len / 4.5)
      for (let w = 0; w < windows; w++) {
        const t0 = (w + 0.34) / windows, t1 = (w + 0.66) / windows
        const P = (t: number, y: number) => [ax + (bx - ax) * t + nx * 0.06, y, az + (bz - az) * t + nz * 0.06]
        const on = r() < 0.4
        quad([P(t0, y0 + 3.5), P(t1, y0 + 3.5), P(t1, y0 + 7), P(t0, y0 + 7)], c.copy(wall).multiplyScalar(0.45), on ? 0.35 * (1 - fade) : 0)
      }
      // Gesims
      const [ox, oz] = out[s], [px, pz] = out[(s + 1) % 8]
      c.copy(wall).multiplyScalar(1.5)
      quad([[ax, y0 + 1.2, az], [ox, y0 + 0.9, oz], [px, y0 + 0.9, pz], [bx, y0 + 1.2, bz]], c)
      quad([[ox, y0 + 0.9, oz], [ox, y0, oz], [px, y0, pz], [px, y0 + 0.9, pz]], c.copy(wall).multiplyScalar(0.9))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  // Reihenfolge der Dreiecke zeigt nach außen
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1))
  g.computeBoundingSphere()
  return g
}
