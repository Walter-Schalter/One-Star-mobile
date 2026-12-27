// Das Lager am Fuß des Turms: Turmtor, Sternenbaum, Schmiede, Lesepult, Lagerfeuer und alles drumherum.
// Feste Teile landen in fünf zusammengefassten Netzen, Bewegtes läuft im Shader oder in Instanzen.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { STATIONS, type StationId } from '../data/camp'
import { CELL } from '../sim/grid'
import { ball, hoop, jitter, lathe, setDetail, slab, spike, tube, type V3 } from './geo'
import { textureSet, TILE_METERS } from './materials'

type Bucket = 'stein' | 'holz' | 'ziegel' | 'metall' | 'stoff'
const BUCKETS: Bucket[] = ['stein', 'holz', 'ziegel', 'metall', 'stoff']
const ST: Record<StationId, number> = { tor: 1, baum: 2, schmiede: 3, buch: 4, feuer: 5 }

const STONE = 0xb9a797, STONE_D = 0x84727a, STONE_L = 0xd6c4ac, MORTAR = 0x54424e
const WOOD = 0x8a4c38, WOOD_D = 0x5a3230, WOOD_L = 0xb4744c, LACK = 0xa8392a, LACK_D = 0x74241f
const GOLD = 0xf0b450, IRON = 0x4a4660, TILE = 0x46687c, TILE_D = 0x2e465a
const CREAM = 0xf1e2c4, CLOTH_R = 0xb8403a, CLOTH_B = 0x3c5aa0, CLOTH_T = 0x2f8e86, CLOTH_Y = 0xe0a040

/** Mittelpunkte der massiven Stationszellen (Tor: die Schwelle davor) */
const SPOT: Record<StationId, { x: number; z: number; ring: number }> = {
  tor: { x: 20, z: 8.3, ring: 2.3 }, baum: { x: 9, z: 13, ring: 2.3 }, schmiede: { x: 31, z: 13, ring: 2.3 },
  buch: { x: 31, z: 21, ring: 2.1 }, feuer: { x: 13, z: 21, ring: 2.6 },
}

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const _c = new THREE.Color()
function mat(x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz))
}

interface AddOpts {
  p?: V3; r?: V3; s?: V3 | number
  glow?: number
  /** Ausschlag im Wind (m); Funktion rechnet mit Koordinaten vor der Platzierung */
  sway?: number | ((x: number, y: number, z: number) => number)
  /** Verlauf nach oben zu dieser Farbe */
  c2?: number
}

/** Quader mit einfacher Fase (44 Dreiecke) */
class ChamferBox extends ConvexGeometry {
  constructor(w: number, h: number, d: number, _seg = 1, b = 0.05) {
    const x = w / 2, y = h / 2, z = d / 2, pts: THREE.Vector3[] = []
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(sx * x, sy * (y - b), sz * (z - b)), new THREE.Vector3(sx * (x - b), sy * y, sz * (z - b)), new THREE.Vector3(sx * (x - b), sy * (y - b), sz * z))
    }
    super(pts)
  }
}

/** Sammelt Teile je Oberfläche und fügt sie einmal zusammen. */
class Builder {
  private parts: Record<Bucket, THREE.BufferGeometry[]> = { stein: [], holz: [], ziegel: [], metall: [], stoff: [] }
  /** Station, zu der die folgenden Teile gehören */
  st = 0
  private phase = 0

  add(b: Bucket, src: THREE.BufferGeometry, color: number, o: AddOpts = {}): void {
    const g = src.index ? src.toNonIndexed() : src
    if (g !== src) src.dispose()
    if (!g.attributes.normal) g.computeVertexNormals()
    const pos = g.attributes.position as THREE.BufferAttribute, n = pos.count
    const col = new Float32Array(n * 3), fx = new Float32Array(n * 4)
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < n; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)) }
    this.phase = (this.phase + 2.399) % 6.283
    const c2 = o.c2 === undefined ? null : new THREE.Color(o.c2)
    for (let i = 0; i < n; i++) {
      _c.setHex(color)
      if (c2 && hi > lo) _c.lerp(c2, (pos.getY(i) - lo) / (hi - lo))
      col.set([_c.r, _c.g, _c.b], i * 3)
      const sw = typeof o.sway === 'function' ? o.sway(pos.getX(i), pos.getY(i), pos.getZ(i)) : o.sway ?? 0
      fx.set([o.glow ?? 0, sw, this.st, this.phase], i * 4)
    }
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', pos.clone())
    out.setAttribute('normal', g.attributes.normal.clone())
    out.setAttribute('color', new THREE.BufferAttribute(col, 3))
    out.setAttribute('aFx', new THREE.BufferAttribute(fx, 4))
    g.dispose()
    const s = o.s ?? 1
    if (typeof s === 'number') _s.setScalar(s); else _s.set(...s)
    _m.compose(_p.set(...(o.p ?? [0, 0, 0])), _q.setFromEuler(_e.set(...(o.r ?? [0, 0, 0]), 'YXZ')), _s)
    out.applyMatrix4(_m)
    this.parts[b].push(out)
  }

  /** abgeschrägter Quader mit Mittelpunkt p */
  box(b: Bucket, w: number, h: number, d: number, color: number, p: V3, o: AddOpts = {}, bevel = 0.05): void {
    const r = Math.min(bevel, w * 0.3, h * 0.3, d * 0.3)
    this.add(b, r > 0 ? new ChamferBox(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), color, { ...o, p })
  }
  /** Stab von a nach z */
  rod(b: Bucket, pts: V3[], r: number, color: number, o: AddOpts = {}, sides = 6, steps = (pts.length - 1) * 2): void {
    this.add(b, tube(pts, pts.map(() => r), sides, 1, Math.max(1, steps)), color, o)
  }

  done(b: Bucket): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts[b], false)!
    for (const p of this.parts[b]) p.dispose()
    // Würfelprojektion für die Texturen, je Dreieck nach Flächenrichtung
    const pos = g.attributes.position as THREE.BufferAttribute
    const k = 1 / TILE_METERS[b === 'metall' ? 'bronze' : b === 'stoff' ? 'stein' : b]
    const uv = new Float32Array(pos.count * 2)
    const a = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i)
      e1.fromBufferAttribute(pos, i + 1).sub(a)
      e2.fromBufferAttribute(pos, i + 2).sub(a)
      e1.cross(e2)
      const ax = Math.abs(e1.x), ay = Math.abs(e1.y), az = Math.abs(e1.z)
      for (let j = i; j < i + 3; j++) {
        const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j)
        if (ay >= ax && ay >= az) uv.set([x * k, -z * k], j * 2)
        else if (ax >= az) uv.set([z * k, y * k], j * 2)
        else uv.set([x * k, y * k], j * 2)
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.computeBoundingSphere()
    return g
  }
}

interface Uniforms { uTime: { value: number }; uNear: { value: number[] } }

// Weiches Ausblenden hoher Teile, die vor dem Helden liegen (nur bei der Lagerkamera: Höhe 13,5).
const FADE = /* glsl */`
  if (vWp.y > 1.5 && abs(cameraPosition.y - 13.5) < 1.5) {
    vec3 hero = cameraPosition - vec3(0.0, 13.5, 12.5) + vec3(0.0, 1.0, 0.0);
    vec4 hv = viewMatrix * vec4(hero, 1.0);
    vec4 fv = viewMatrix * vec4(vWp, 1.0);
    if (-fv.z < -hv.z - 0.8) {
      vec2 d = (fv.xy / -fv.z - hv.xy / -hv.z) * -hv.z;
      float k = 1.0 - smoothstep(1.2, 2.4, length(d * vec2(1.0, 0.8)));
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (dither < k * 0.86) discard;
    }
  }`

const SWAY = /* glsl */`
  if (aFx.y > 0.0001) {
    float ph = aFx.w + position.x * 0.9 + position.z * 0.7;
    transformed.z += (sin(uTime * 2.1 + ph) + 0.4 * sin(uTime * 4.7 + ph * 2.0)) * aFx.y;
    transformed.x += sin(uTime * 1.4 + ph * 1.3) * aFx.y * 0.5;
  }`

function patch(m: THREE.MeshStandardMaterial, u: Uniforms, key: string): THREE.MeshStandardMaterial {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u.uTime
    sh.uniforms.uNear = u.uNear
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFx; varying vec4 vFx; varying vec3 vWp; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vFx = aFx;\n${SWAY}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            w = instanceMatrix * w;
          #endif
          vWp = (modelMatrix * w).xyz; }`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec3 vWp; uniform float uTime; uniform float uNear[6];')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FADE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float near = uNear[int(vFx.z + 0.5)];
          totalEmissiveRadiance += vColor.rgb * (vFx.x + near * (0.16 + 0.07 * sin(uTime * 3.2)));
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.3) * near * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 0.45;
        }`)
  }
  // Blüten: Lagerlichter dürfen sie nicht ausbrennen
  if (key === 'bluete') {
    const inner = m.onBeforeCompile
    m.onBeforeCompile = (sh, rd) => {
      inner.call(m, sh, rd)
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(0.95));\n#include <opaque_fragment>')
    }
  }
  m.customProgramCacheKey = () => 'camp-' + key
  return m
}

// ---------------------------------------------------------------- Shader für Bewegtes (alles auf der GPU)
function points(list: number[][], sizes: number[]): THREE.InstancedBufferGeometry {
  // Ein Quadrat, dazu je Instanz die Attribute aus list (flach hintereinander)
  const quad = new THREE.PlaneGeometry(1, 1)
  const g = new THREE.InstancedBufferGeometry()
  g.index = quad.index
  g.setAttribute('position', quad.attributes.position)
  g.setAttribute('uv', quad.attributes.uv)
  const names = ['aPos', 'aData']
  let off = 0
  for (let k = 0; k < sizes.length; k++) {
    const n = sizes[k], a = new Float32Array(list.length * n)
    list.forEach((row, i) => a.set(row.slice(off, off + n), i * n))
    g.setAttribute(names[k], new THREE.InstancedBufferAttribute(a, n))
    off += n
  }
  g.instanceCount = list.length
  return g
}

// aData = (Art, Zufall, Größe): 0 Glühwürmchen, 1 Funken, 2 Glut, 3 Sternenstaub, 4 Rauch
const MOTE_VERT = /* glsl */`
attribute vec3 aPos; attribute vec3 aData;
uniform float uTime;
varying vec2 vUv; varying vec4 vCol;
void main() {
  vUv = uv - 0.5;
  float k = aData.x, s = aData.y, size = aData.z;
  vec3 p = aPos;
  vec4 c = vec4(0.0);
  if (k < 0.5) {
    p += vec3(sin(uTime * 0.5 + s * 20.0) * 1.3 + sin(uTime * 1.3 + s * 7.0) * 0.4, sin(uTime * 0.9 + s * 13.0) * 0.5, cos(uTime * 0.4 + s * 31.0) * 1.2);
    float blink = smoothstep(-0.2, 0.8, sin(uTime * 2.0 + s * 40.0));
    c = vec4(vec3(1.6, 2.0, 0.6) * blink, 1.0);
  } else if (k < 1.5) {
    float t = fract(uTime * (0.9 + s * 0.8) + s * 7.0);
    float a = s * 40.0 + floor(uTime * (0.9 + s * 0.8) + s * 7.0) * 2.4;
    p += vec3(cos(a) * t * 1.1, t * 2.2 - t * t * 2.6, (0.35 + abs(sin(a))) * t * 0.9);
    c = vec4(vec3(3.5, 1.6, 0.4) * (1.0 - t), 1.0);
    size *= 1.0 - t * 0.6;
  } else if (k < 2.5) {
    float t = fract(uTime * (0.22 + s * 0.2) + s * 9.0);
    p += vec3(sin(t * 8.0 + s * 30.0) * 0.45 * t, t * 3.6, cos(t * 6.0 + s * 17.0) * 0.35 * t);
    c = vec4(vec3(3.0, 1.2, 0.3) * (1.0 - t) * smoothstep(0.0, 0.1, t), 1.0);
  } else if (k < 3.5) {
    float t = fract(uTime * 0.07 + s);
    p += vec3(sin(uTime * 0.3 + s * 20.0) * 0.5, t * 2.6 - 1.3, cos(uTime * 0.35 + s * 11.0) * 0.5);
    float tw = 0.5 + 0.5 * sin(uTime * 3.0 + s * 50.0);
    c = vec4(mix(vec3(0.7, 1.2, 2.4), vec3(2.0, 1.1, 1.9), fract(s * 3.7)) * tw * sin(t * 3.14159), 1.0);
  } else {
    float t = fract(uTime * 0.14 + s);
    p += vec3(t * t * 1.8 + sin(t * 7.0 + s * 20.0) * 0.2, t * 4.2, -t * 0.8);
    size *= 0.5 + t * 2.0;
    c = vec4(vec3(0.62, 0.48, 0.66), 0.3 * sin(min(t * 4.0, 1.0) * 1.5708) * (1.0 - t));
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * size;
  vCol = c;
  gl_Position = projectionMatrix * mv;
}`
const MOTE_FRAG = /* glsl */`
varying vec2 vUv; varying vec4 vCol;
void main() {
  float d = length(vUv) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  #ifdef SMOKE
    gl_FragColor = vec4(vCol.rgb, vCol.a * a);
  #else
    gl_FragColor = vec4(vCol.rgb * (a * a + smoothstep(0.35, 0.0, d)), 1.0);
  #endif
}`

// Flammen: aData = (Zufall, Breite, Höhe)
const FLAME_VERT = /* glsl */`
attribute vec3 aPos; attribute vec3 aData;
uniform float uTime;
varying vec2 vUv; varying float vS;
void main() {
  vUv = uv; vS = aData.x;
  float f = 0.85 + 0.15 * sin(uTime * 11.0 + aData.x * 30.0) + 0.1 * sin(uTime * 23.0 + aData.x * 9.0);
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
  mv.xyz += vec3(1.0, 0.0, 0.0) * position.x * aData.y + up * (position.y + 0.42) * aData.z * f;
  gl_Position = projectionMatrix * mv;
}`
const FLAME_FRAG = /* glsl */`
uniform float uTime;
varying vec2 vUv; varying float vS;
void main() {
  vec2 p = vUv - vec2(0.5, 0.0);
  float w = sin(p.y * 9.0 - uTime * 9.0 + vS * 20.0) * 0.09 * p.y + sin(p.y * 17.0 - uTime * 13.0) * 0.05 * p.y;
  float d = abs(p.x + w) / (0.46 * sin(clamp(p.y * 0.85 + 0.12, 0.0, 1.0) * 3.14159) * (1.0 - p.y * 0.55) + 0.001);
  float a = smoothstep(1.0, 0.45, d) * smoothstep(1.0, 0.7, p.y) * smoothstep(0.0, 0.1, p.y);
  vec3 c = mix(vec3(3.2, 0.55, 0.08), vec3(3.4, 2.2, 0.7), smoothstep(0.75, 0.1, d + p.y * 0.8));
  gl_FragColor = vec4(c * a * 0.62, 1.0);
}`

// Blütenblätter (Art 0) und wehende Buchseiten (Art 1); aData = (Art, Zufall, Streuung)
const FLUTTER_VERT = /* glsl */`
attribute vec3 aPos; attribute vec3 aData;
uniform float uTime;
varying vec3 vCol; varying vec2 vUv; varying float vK;
void main() {
  float k = aData.x, s = aData.y;
  vec3 p = aPos, q;
  vUv = uv; vK = k;
  float spin = uTime * (1.5 + s) + s * 30.0;
  if (k < 0.5) {
    float t = fract(uTime * (0.07 + s * 0.05) + s * 13.0);
    p += vec3((fract(s * 7.3) - 0.5) * aData.z + t * 3.0 + sin(t * 14.0 + s * 9.0) * 0.4, -t * p.y, (fract(s * 3.1) - 0.5) * aData.z + sin(t * 9.0 + s * 5.0) * 0.5);
    q = position * vec3(0.17, 0.12, 0.0);
    vCol = mix(vec3(0.95, 0.42, 0.58), vec3(1.0, 0.72, 0.8), fract(s * 11.0)) * 0.9;
  } else {
    float t = fract(uTime * 0.11 + s);
    float a = t * 5.0 + s * 6.28;
    p += vec3(cos(a) * (0.5 + t * 1.3), t * 1.8 + sin(uTime * 2.0 + s * 9.0) * 0.12, sin(a) * (0.4 + t * 0.9));
    q = position * vec3(0.34, 0.42, 0.0) * sin(min(t * 6.0, 1.0) * 1.5708) * (1.0 - smoothstep(0.75, 1.0, t));
    q.z = sin(q.x * 9.0 + uTime * 8.0 + s * 20.0) * 0.06;
    spin = uTime * 0.9 + s * 30.0;
    vCol = vec3(1.25, 1.1, 0.85);
  }
  float c = cos(spin), sn = sin(spin);
  q.yz = mat2(c, sn, -sn, c) * q.yz;
  q.xz = mat2(cos(spin * 0.7), sin(spin * 0.7), -sin(spin * 0.7), cos(spin * 0.7)) * q.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.0);
}`
const FLUTTER_FRAG = /* glsl */`
varying vec3 vCol; varying vec2 vUv; varying float vK;
void main() {
  vec3 c = vCol;
  if (vK < 0.5) { if (length((vUv - 0.5) * 2.0) > 1.0) discard; }
  else if (vUv.x > 0.14 && vUv.x < 0.86 && vUv.y > 0.14 && vUv.y < 0.86 && fract(vUv.y * 7.0) < 0.3) c *= vec3(0.45, 0.4, 0.6);
  gl_FragColor = vec4(c, 1.0);
}`

// Bodenlicht (additiv) und Kontaktschatten; Farbe je Instanz, iFlick > 0 flackert
const POOL_VERT = /* glsl */`
attribute float iFlick; uniform float uTime;
varying vec2 vUv; varying vec3 vC;
void main() {
  vUv = uv - 0.5;
  float f = 1.0 + iFlick * (sin(uTime * 9.0 + instanceMatrix[3].x) * 0.12 + sin(uTime * 17.0) * 0.07);
  vC = instanceColor * f;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`
const GLOW_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vC;
void main() { float a = max(0.0, 1.0 - length(vUv) * 2.0); gl_FragColor = vec4(vC * a * a, 1.0); }`
const SHADE_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vC;
void main() { float a = smoothstep(1.0, 0.25, length(vUv) * 2.0); gl_FragColor = vec4(0.06, 0.03, 0.12, a * vC.r); }`

const PLANE_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const PORTAL_FRAG = /* glsl */`
uniform float uTime; uniform float uNear[6];
varying vec2 vUv;
void main() {
  vec2 p = vUv - vec2(0.5, 0.42);
  float core = exp(-dot(p * vec2(4.2, 1.9), p * vec2(4.2, 1.9)));
  float wave = 0.75 + 0.25 * sin(vUv.y * 14.0 - uTime * 1.6 + sin(vUv.x * 11.0 + uTime) * 1.5);
  float swirl = pow(0.5 + 0.5 * sin(vUv.x * 23.0 + sin(vUv.y * 6.0 - uTime * 0.7) * 3.0), 6.0) * 0.5;
  vec3 c = mix(vec3(0.16, 0.07, 0.34), vec3(1.05, 0.68, 0.4), core * wave);
  c += vec3(0.5, 0.75, 1.6) * swirl * (1.0 - vUv.y) + vec3(0.6, 0.35, 0.2) * pow(1.0 - vUv.y, 3.0);
  gl_FragColor = vec4(c * (1.0 + uNear[1] * 0.45), 1.0);
}`
const RING_FRAG = /* glsl */`
uniform float uTime; uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p), a = atan(p.y, p.x);
  float line = smoothstep(0.035, 0.0, abs(r - 0.93)) + smoothstep(0.014, 0.0, abs(r - 0.8));
  float dash = smoothstep(0.022, 0.0, abs(r - 0.865)) * step(0.45, fract((a + uTime * 0.35) * 6.0 / 3.14159));
  float star = smoothstep(0.05, 0.0, abs(r - 0.865) + abs(fract((a - uTime * 0.2) * 4.0 / 6.28318) - 0.5) * 0.9);
  float soft = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.93, r) * 0.22;
  float v = (line + dash * 0.7 + star * 1.6 + soft) * uAlpha * (0.85 + 0.15 * sin(uTime * 3.2));
  gl_FragColor = vec4(vec3(2.1, 1.35, 0.42) * v, 1.0);
}`

const add = (o: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o })

// ---------------------------------------------------------------- Aufbau
interface Spots {
  motes: number[][]; smoke: number[][]; flames: number[][]; flutter: number[][]
  glows: { m: THREE.Matrix4; c: number; k: number; flick: number }[]
  shades: { m: THREE.Matrix4; k: number }[]
  blossoms: { m: THREE.Matrix4; c: number }[]
}

/** Geschwungenes Ziegeldach: u quer (-1..1), v von hinten (0) nach vorn (1). */
function curvedRoof(b: Builder, cx: number, z0: number, z1: number, half: number, yBack: number, yFront: number, up: number, ribs: number): void {
  const at = (u: number, v: number): V3 => {
    const sag = Math.sin(v * Math.PI) * 0.22
    const y = yBack + (yFront - yBack) * v - sag + up * Math.pow(Math.abs(u), 4) * (0.35 + 0.65 * v)
    return [cx + u * half * (0.86 + 0.14 * v), y, z0 + (z1 - z0) * v]
  }
  const nu = 16, nv = 6
  const pos: number[] = []
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = (i / nu) * 2 - 1, u1 = ((i + 1) / nu) * 2 - 1, v0 = j / nv, v1 = (j + 1) / nv
    const a = at(u0, v0), c = at(u1, v0), d = at(u1, v1), e = at(u0, v1)
    pos.push(...a, ...e, ...d, ...a, ...d, ...c)
    // Unterseite
    const lo = (p: V3): V3 => [p[0], p[1] - 0.14, p[2]]
    pos.push(...lo(a), ...lo(d), ...lo(e), ...lo(a), ...lo(c), ...lo(d))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  b.add('ziegel', g, TILE)
  for (let i = 0; i <= ribs; i++) {
    const u = (i / ribs) * 2 - 1
    b.rod('ziegel', [0, 0.35, 0.7, 1].map(v => { const p = at(u, v); p[1] += 0.04; return p }), i === 0 || i === ribs ? 0.13 : 0.075, TILE_D, {}, 5, 6)
    const e = at(u, 1)
    b.add('metall', ball(0.085, 0.085, 0.05, 6, 4), GOLD, { p: [e[0], e[1] + 0.02, e[2] + 0.05], glow: 0.08 })
  }
  const edge = [-1, -0.6, -0.2, 0.2, 0.6, 1].map(u => at(u, 1))
  b.rod('holz', edge.map(p => [p[0], p[1] - 0.15, p[2] - 0.02] as V3), 0.1, LACK, {}, 6, 14)
  const ridge = [-1.04, -0.6, 0, 0.6, 1.04].map(u => { const p = at(u, 0); p[1] += 0.2; return p })
  b.rod('ziegel', ridge, 0.19, TILE_D, {}, 6, 14)
  for (const s of [-1, 1]) {
    const r = at(s * 1.04, 0)
    b.add('metall', tube([[r[0], r[1] + 0.2, r[2]], [r[0] + s * 0.38, r[1] + 0.42, r[2]], [r[0] + s * 0.34, r[1] + 0.85, r[2]]], [0.19, 0.12, 0], 6), GOLD, { glow: 0.1 })
    const f = at(s, 1)
    b.add('ziegel', tube([f, [f[0] + s * 0.3, f[1] + 0.12, f[2] + 0.12], [f[0] + s * 0.42, f[1] + 0.45, f[2] + 0.15]], [0.14, 0.09, 0], 5), TILE_D)
  }
}

/** Sitzender Wächterlöwe auf Sockel, schaut nach +z. */
function guardian(b: Builder, x: number, z: number, turn: number, mirror: number): void {
  const base = mat(x, 0, z, turn)
  const put = (bk: Bucket, g: THREE.BufferGeometry, c: number, o: AddOpts = {}) => {
    const p = new THREE.Vector3(...(o.p ?? [0, 0, 0])).applyMatrix4(base)
    b.add(bk, g, c, { ...o, p: [p.x, p.y, p.z], r: [o.r?.[0] ?? 0, (o.r?.[1] ?? 0) + turn, o.r?.[2] ?? 0] })
  }
  const S = 0xc8b6a4
  put('stein', new ChamferBox(1.6, 0.28, 1.7, 1, 0.08), STONE_D, { p: [0, 0.14, 0] })
  put('stein', new ChamferBox(1.32, 0.72, 1.42, 1, 0.1), STONE, { p: [0, 0.62, 0] })
  put('stein', new ChamferBox(1.52, 0.2, 1.62, 1, 0.07), STONE_L, { p: [0, 1.07, 0] })
  put('metall', slab([[-0.28, 0], [0, -0.3], [0.28, 0], [0, 0.3]], 0.06, 0.02), GOLD, { p: [0, 0.62, 0.74] })
  // Körper: Hinterteil, schräge Brust, Kopf mit Mähne
  put('stein', jitter(ball(0.55, 0.5, 0.6, 12, 9), 0.012), S, { p: [0, 1.55, -0.3] })
  put('stein', jitter(ball(0.44, 0.66, 0.4, 12, 9), 0.012), S, { p: [0, 1.84, 0.12], r: [-0.3, 0, 0] })
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    put('stein', jitter(ball(0.21, 0.21, 0.17, 7, 5), 0.015), i % 2 ? STONE : STONE_D, { p: [Math.cos(a) * 0.43, 2.45 + Math.sin(a) * 0.45, 0.16] })
  }
  put('stein', ball(0.43, 0.4, 0.4, 14, 10), S, { p: [0, 2.46, 0.3] })
  put('stein', ball(0.26, 0.17, 0.22, 10, 7), STONE_L, { p: [0, 2.32, 0.66] })
  put('stein', ball(0.22, 0.09, 0.2, 9, 6), S, { p: [0, 2.14, 0.6] })
  put('stein', ball(0.09, 0.07, 0.06, 7, 5), 0x5a4a52, { p: [0, 2.41, 0.86] })
  put('metall', hoop(0.36, 0.075, 16), GOLD, { p: [0, 2.0, 0.22], r: [0.45, 0, 0] })
  put('metall', ball(0.12, 0.14, 0.12, 8, 6), GOLD, { p: [0, 1.82, 0.6], glow: 0.12 })
  for (const s of [-1, 1]) {
    put('stoff', ball(0.085, 0.06, 0.05, 8, 6), 0xffc050, { p: [s * 0.18, 2.54, 0.66], glow: 2.4 })
    put('stein', tube([[s * 0.04, 2.66, 0.66], [s * 0.19, 2.69, 0.68], [s * 0.34, 2.6, 0.56]], [0.05, 0.08, 0.04], 6), STONE_D)
    put('stein', spike(0.15, 0.34, 5), S, { p: [s * 0.33, 2.68, 0.18], r: [0, 0, -s * 0.45] })
    put('stein', tube([[s * 0.27, 1.95, 0.25], [s * 0.3, 1.55, 0.48], [s * 0.3, 1.24, 0.55]], [0.19, 0.14, 0.14], 8), S)
    put('stein', ball(0.19, 0.11, 0.24, 9, 6), STONE_L, { p: [s * 0.3, 1.24, 0.64] })
    put('stein', ball(0.24, 0.36, 0.42, 10, 8), S, { p: [s * 0.42, 1.48, -0.22] })
    put('stein', ball(0.17, 0.1, 0.25, 8, 6), STONE_L, { p: [s * 0.46, 1.23, 0.1] })
  }
  // eine Pranke auf der Kugel
  put('metall', ball(0.2, 0.2, 0.2, 12, 9), GOLD, { p: [mirror * 0.3, 1.36, 0.78] })
  put('stein', tube([[0, 1.3, -0.82], [mirror * 0.4, 1.6, -0.95], [mirror * 0.32, 2.15, -0.86], [mirror * 0.1, 2.3, -0.66]], [0.11, 0.1, 0.17, 0], 8), STONE)
}

function lanternBody(b: Builder, x: number, y: number, z: number, s: number): void {
  b.add('holz', lathe([[0, 0], [0.2, 0], [0.24, 0.07], [0, 0.09]], 8), WOOD_D, { p: [x, y - 0.36 * s, z], s })
  b.add('holz', lathe([[0, 0], [0.3, 0.02], [0.16, 0.13], [0, 0.17]], 8), WOOD_D, { p: [x, y + 0.27 * s, z], s })
  for (const dy of [-0.18, 0, 0.18]) b.add('metall', hoop(Math.cos(dy * 3.6) * 0.29, 0.012, 10), GOLD, { p: [x, y + dy * s, z], s })
  b.add('stoff', tube([[0, -0.36, 0], [0, -0.56, 0]], [0.045, 0.015], 5, 1, 2), CLOTH_R, { p: [x, y, z], s, sway: (_x, yy) => Math.max(0, -yy - 0.36) * 0.25 })
}

function gate(b: Builder, sp: Spots, r: () => number): void {
  b.st = 0
  // Turmschaft: tief in den Abgrund, hoch in den Himmel
  const tower = (x0: number, x1: number, y0: number, y1: number, z1: number, c: number) =>
    b.box('stein', x1 - x0, y1 - y0, z1 + 4, c, [(x0 + x1) / 2, (y0 + y1) / 2, (z1 - 4) / 2], {}, 0)
  tower(8, 32, -30, 0, 3.6, 0x6e5a68)
  tower(8.4, 31.6, 0, 8.4, 3.3, MORTAR)
  tower(9.2, 30.8, 8.4, 17, 2.4, 0x8a7480)
  tower(10.4, 29.6, 17, 30, 1.4, 0x74627a)
  // Quader der Vorderwand
  const H = 0.82
  for (let row = 0; row < 10; row++) {
    let x = 8.3 - (row % 2) * 0.8
    while (x < 31.7) {
      const w = 1.5 + r() * 1.1
      const x0 = Math.max(8.3, x), x1 = Math.min(31.7, x + w - 0.07)
      x += w
      if (x1 - x0 < 0.35 || (x0 > 16.6 && x1 < 23.4 && row < 6)) continue
      const c = [STONE, STONE, STONE_D, STONE_L, 0xa8909a][(r() * 5) | 0]
      b.box('stein', x1 - x0, H - 0.07, 0.34, row === 0 ? STONE_D : c, [(x0 + x1) / 2, row * H + H / 2, 3.36 + r() * 0.08], {}, 0.09)
    }
  }
  // Strebepfeiler mit rotem Holz
  for (const x of [8.9, 15.4, 24.6, 31.1]) {
    b.box('stein', 1.1, 0.6, 1.0, STONE_D, [x, 0.3, 3.9], {}, 0.12)
    b.add('holz', lathe([[0.3, 0], [0.27, 3], [0.27, 8]], 10), LACK, { p: [x, 0.55, 3.9] })
    for (const y of [0.75, 4.6, 5.0]) b.add('metall', hoop(0.31, 0.055, 14), GOLD, { p: [x, y, 3.9] })
    b.box('holz', 1.1, 0.24, 0.9, LACK_D, [x, 5.35, 3.85])
    b.box('holz', 1.5, 0.2, 0.8, LACK, [x, 5.6, 3.85])
  }
  // Seitendächer und oberes Stockwerk
  for (const [cx, half] of [[11.6, 3.2], [28.4, 3.2]]) curvedRoof(b, cx, 3.35, 4.9, half, 6.75, 6.05, 0.5, 8)
  curvedRoof(b, 20, 2.45, 5.2, 11.5, 10.8, 9.5, 1.1, 22)
  curvedRoof(b, 20, 1.45, 3.9, 10.2, 18.4, 17.2, 1.1, 16)
  for (const x of [11.4, 13.8, 16.2, 18.6, 21.4, 23.8, 26.2, 28.6]) {
    b.box('stoff', 1.0, 1.4, 0.1, 0xffb060, [x, 8.55, 3.42], { glow: 0.85 }, 0)
    for (const dx of [-0.25, 0.25]) b.box('holz', 0.07, 1.5, 0.08, WOOD_D, [x + dx, 8.55, 3.5], {}, 0)
    b.box('holz', 1.2, 0.1, 0.12, LACK_D, [x, 8.55, 3.5], {}, 0)
    b.box('stoff', 0.9, 1.6, 0.1, 0xffc878, [x, 13, 2.45], { glow: 0.8 }, 0)
    b.box('holz', 0.09, 1.6, 0.1, WOOD_D, [x, 13, 2.5], {}, 0)
  }

  // ---- Torbogen
  b.st = ST.tor
  for (const s of [-1, 1]) {
    const x = 20 + s * 3.55
    b.box('stein', 1.05, 0.5, 1.15, STONE_L, [x, 0.25, 4.2], {}, 0.12)
    b.add('holz', lathe([[0.38, 0], [0.34, 2.6], [0.34, 5.1]], 12), LACK, { p: [x, 0.45, 4.2] })
    for (const y of [0.6, 0.78, 4.4, 5.05]) b.add('metall', hoop(0.4, 0.05, 16), GOLD, { p: [x, y, 4.2], glow: 0.05 })
    // Türflügel, halb geöffnet: Angel außen, Spalt in der Mitte
    const hinge = 20 + s * 3.15, a = s * 0.42, w = 2.35
    const dx = -s * Math.cos(a), dz = Math.abs(Math.sin(a))
    const on = (d: number, y: number, out: number): V3 => [hinge + dx * d - dz * s * -out * 0.4, y, 3.72 + dz * d + out * Math.cos(a)]
    const ry = s * 0.42
    b.add('holz', new ChamferBox(w, 4.55, 0.22, 1, 0.05), LACK, { p: on(w / 2, 2.35, 0), r: [0, ry, 0] })
    for (let i = 1; i < 6; i++) b.add('holz', new THREE.BoxGeometry(0.035, 4.4, 0.03), LACK_D, { p: on((w * i) / 6, 2.35, 0.12), r: [0, ry, 0] })
    for (const y of [0.45, 2.3, 4.25]) {
      b.add('metall', new ChamferBox(w + 0.04, 0.24, 0.08, 1, 0.03), GOLD, { p: on(w / 2, y, 0.13), r: [0, ry, 0], glow: 0.06 })
      for (let i = 0; i < 7; i++) b.add('metall', ball(0.06, 0.06, 0.05, 6, 4), 0xffd888, { p: on(0.2 + i * 0.32, y, 0.19), glow: 0.12 })
    }
    for (const y of [1.0, 1.65, 3.0, 3.65]) for (let i = 0; i < 5; i++) b.add('metall', ball(0.075, 0.075, 0.06, 8, 5), GOLD, { p: on(0.32 + i * 0.43, y, 0.14), glow: 0.08 })
    b.add('metall', ball(0.2, 0.2, 0.09, 10, 7), GOLD, { p: on(w - 0.42, 2.75, 0.18), r: [0, ry, 0] })
    b.add('metall', hoop(0.19, 0.04, 16), GOLD, { p: on(w - 0.42, 2.55, 0.26), r: [Math.PI / 2 - 0.12, ry, 0], glow: 0.2 })
  }
  b.box('holz', 7.9, 0.55, 0.6, LACK_D, [20, 4.98, 4.2])
  b.box('metall', 7.9, 0.09, 0.66, GOLD, [20, 4.7, 4.2], { glow: 0.06 }, 0.02)
  b.box('holz', 8.6, 0.3, 0.7, LACK, [20, 5.75, 4.2])
  for (let i = 0; i < 9; i++) b.box('holz', 0.3, 0.34, 0.6, LACK_D, [16.4 + i * 0.9, 5.42, 4.2])
  // Tafel mit Turmzeichen
  b.box('holz', 2.0, 0.95, 0.16, 0x2a2444, [20, 5.02, 4.62])
  b.add('metall', slab([[-1.08, -0.53], [1.08, -0.53], [1.08, 0.53], [-1.08, 0.53]], 0.05, 0), GOLD, { p: [20, 5.02, 4.55] })
  for (let i = 0; i < 4; i++) b.box('metall', 0.95 - i * 0.2, 0.09, 0.05, 0xffdc90, [20, 4.72 + i * 0.19, 4.72], { glow: 0.5 }, 0)
  b.add('metall', spike(0.09, 0.26, 4), 0xffdc90, { p: [20, 5.45, 4.72], glow: 0.6 })
  curvedRoof(b, 20, 3.35, 6.2, 4.9, 6.85, 5.95, 0.75, 14)
  // Schwelle und Stufen (flach, begehbar)
  b.box('stein', 7.2, 0.12, 1.1, STONE_D, [20, 0.04, 4.3], {}, 0.03)
  b.box('stein', 6.4, 0.09, 1.2, STONE, [20, 0.035, 5.4], {}, 0.03)
  for (let i = 0; i < 4; i++) b.box('stein', 1.38, 0.07, 1.6, i % 2 ? STONE_L : STONE, [17.9 + i * 1.4, 0.015, 6.9], {}, 0.025)

  // Wächter und Räuchergefäße
  guardian(b, 15.1, 6.9, 0.22, -1)
  guardian(b, 24.9, 6.9, -0.22, 1)
  for (const x of [17, 23]) {
    b.add('metall', lathe([[0, 0], [0.34, 0], [0.22, 0.2], [0.18, 0.5], [0.42, 0.75], [0.46, 1.0], [0.38, 1.02], [0, 0.94]], 14), 0xb08858, { p: [x, 0, 6.5] })
    b.add('stoff', ball(0.3, 0.09, 0.3, 10, 5), 0xff8030, { p: [x, 0.98, 6.5], glow: 1.8 })
    sp.flames.push([x, 1.15, 6.5, r(), 0.5, 0.7])
    for (let i = 0; i < 3; i++) sp.smoke.push([x, 1.4, 6.5, 4, r(), 0.4])
    sp.glows.push({ m: mat(x, 0.025, 6.6), c: 0xff8a3a, k: 0.3, flick: 1 })
    sp.shades.push({ m: mat(x, 0.012, 6.5, 0, 1.4), k: 0.5 })
  }
  for (const x of [15.1, 24.9]) sp.shades.push({ m: mat(x, 0.012, 6.9, 0, 2.6), k: 0.55 })
  sp.glows.push({ m: mat(20, 0.03, 6.2, 0, 7, 1, 8), c: 0xffc070, k: 0.4, flick: 0.3 })

  // Banner an der Wand
  b.st = 0
  for (const x of [8.95, 31.05]) {
    b.rod('holz', [[x - 0.75, 5.0, 4.35], [x + 0.75, 5.0, 4.35]], 0.06, WOOD_D)
    const cloth = new THREE.PlaneGeometry(1.2, 3.2, 3, 10)
    b.add('stoff', cloth, CLOTH_R, { p: [x, 3.35, 4.4], sway: (_x, y) => (1.6 - y) * 0.045, c2: 0xd0604a })
    b.add('stoff', slab([[0, -0.34], [0.3, 0], [0, 0.34], [-0.3, 0]], 0.02, 0), CLOTH_Y, { p: [x, 3.7, 4.43], sway: 0.05, glow: 0.15 })
  }
}

/** Fensterchen für die zehn Etagen-Laternen: fünf je Seite. */
function lanternSpots(): V3[] {
  const out: V3[] = []
  for (const [x, y] of [[14, 2.0], [12.3, 2.0], [10.6, 2.0], [13.15, 3.55], [11.45, 3.55]] as [number, number][]) {
    out.push([x, y, 4.15], [40 - x, y, 4.15])
  }
  return out
}

function tree(b: Builder, sp: Spots, r: () => number, stars: V3[]): void {
  b.st = ST.baum
  const X = 9, Z = 13
  const limb = (pts: V3[], radii: number[], c = 0x6a3c3e) => b.add('holz', tube(pts, radii, 9), c, { c2: 0x8c5a56 })
  limb([[X, -0.1, Z], [X - 0.25, 1.0, Z + 0.1], [X + 0.12, 2.0, Z - 0.15], [X - 0.2, 3.1, Z - 0.3]], [0.78, 0.55, 0.44, 0.32])
  limb([[X + 0.35, -0.1, Z + 0.2], [X + 0.4, 1.2, Z], [X - 0.1, 2.2, Z + 0.1]], [0.42, 0.28, 0.2], 0x5c3440)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + 0.4, L = 1.3 + r() * 0.5
    b.add('holz', tube([[X + Math.cos(a) * 0.3, 0.5, Z + Math.sin(a) * 0.3], [X + Math.cos(a) * 0.85, 0.08, Z + Math.sin(a) * 0.85], [X + Math.cos(a + 0.2) * L, -0.03, Z + Math.sin(a + 0.2) * L]], [0.24, 0.14, 0], 6), 0x6a3c3e)
  }
  // Äste und Blütenwolken
  const clouds: [number, number, number, number][] = [
    [-2.4, 4.2, -0.2, 1.25], [2.0, 4.3, -0.8, 1.2], [-0.9, 5.5, -1.2, 1.45], [1.0, 5.2, 0.2, 1.15], [-0.2, 4.4, -2.3, 1.1],
    [-1.7, 3.8, 1.1, 0.95], [1.9, 3.5, 0.9, 0.85], [0.2, 6.1, -0.5, 1.0], [-2.6, 5.0, -1.6, 0.9], [2.4, 5.1, -2.0, 0.85],
  ]
  for (const [dx, y, dz, rad] of clouds) {
    const tx = X + dx, tz = Z + dz
    limb([[X - 0.1, 2.3 + r() * 0.6, Z - 0.2], [X + dx * 0.4, y - 0.8, Z + dz * 0.4], [tx, y - 0.2, tz]], [0.24, 0.13, 0.03])
    for (let i = 0; i < rad * 46; i++) {
      const u = r() * 2 - 1, a = r() * 6.28, k = Math.cbrt(r()) * rad, q = Math.sqrt(1 - u * u)
      const col = [0xf59ac0, 0xffb4d0, 0xe87cb0, 0xffd2e2, 0xc890e8][(r() * 5) | 0]
      sp.blossoms.push({ m: mat(tx + Math.cos(a) * q * k, y + u * k * 0.66, tz + Math.sin(a) * q * k, r() * 6.3, 0.75 + r() * 0.6, undefined, undefined, (r() - 0.5) * 1.4, (r() - 0.5) * 1.4), c: col })
    }
    // Sternpunkt außen an der Wolke, zur Kamera hin
    stars.push([tx + (r() - 0.5) * rad * 0.9, y + rad * (0.35 + r() * 0.4), tz + rad * (0.45 + r() * 0.35)])
  }
  // Sternbildlinien zwischen den Sternpunkten
  const links = [[0, 2], [2, 7], [7, 3], [3, 1], [1, 9], [2, 4], [4, 9], [0, 5], [5, 3], [3, 6], [0, 8]]
  for (const [i, j] of links) b.rod('stoff', [stars[i], stars[j]], 0.014, 0x9ad0ff, { glow: 1.7 }, 4, 1)
  for (const s of stars) {
    b.add('stoff', new THREE.OctahedronGeometry(0.17), 0xfff0c0, { p: s, s: [0.55, 1.35, 0.55], glow: 2.6 })
    b.add('stoff', new THREE.OctahedronGeometry(0.17), 0xfff0c0, { p: s, s: [1.2, 0.45, 0.55], glow: 2.6 })
  }
  // hängende Lichtfrüchte und Wunschbänder
  for (let i = 0; i < 9; i++) {
    const [dx, y, dz] = clouds[i % 8], x = X + dx + (r() - 0.5), z = Z + dz + 0.3 + r() * 0.6, y0 = y - 0.5
    const len = 0.6 + r() * 0.8
    const sway = (_x: number, yy: number) => Math.max(0, -yy) * 0.08
    if (i % 3 === 0) {
      b.add('stoff', new THREE.BoxGeometry(0.015, len, 0.015, 1, 4, 1).translate(0, -len / 2, 0), 0xc8a0ff, { p: [x, y0, z], sway, glow: 0.5 })
      b.add('stoff', new THREE.OctahedronGeometry(0.11), [0xa8e0ff, 0xffd890][i % 2], { p: [x, y0 - len, z], s: [1, 1.5, 1], glow: 2.2, sway: len * 0.08 })
    } else {
      b.add('stoff', new THREE.PlaneGeometry(0.13, len, 1, 6).translate(0, -len / 2, 0), [CLOTH_R, CREAM, CLOTH_Y, CLOTH_T][(r() * 4) | 0], { p: [x, y0, z], sway, glow: 0.15 })
    }
  }
  // Steinkreis mit Runen
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + 0.2, x = X + Math.cos(a) * 1.5, z = Z + Math.sin(a) * 1.5
    b.add('stein', jitter(ball(0.26, 0.2 + r() * 0.1, 0.22, 7, 5), 0.02), i % 2 ? STONE : STONE_D, { p: [x, 0.08, z], r: [0, -a, 0] })
    if (i % 2 === 0) b.add('stoff', new THREE.OctahedronGeometry(0.07), 0x90c8ff, { p: [x, 0.3, z], s: [1, 0.3, 1], glow: 2 })
  }
  sp.shades.push({ m: mat(X, 0.012, Z, 0, 4.2), k: 0.55 })
  sp.glows.push({ m: mat(X, 0.02, Z + 0.4, 0, 8.5), c: 0xb890ff, k: 0.2, flick: 0 })
  for (let i = 0; i < 46; i++) sp.motes.push([X + (r() - 0.5) * 6, 2 + r() * 3.6, Z - 0.5 + (r() - 0.5) * 4, 3, r(), 0.16 + r() * 0.12])
  for (let i = 0; i < 70; i++) sp.flutter.push([X - 0.5, 3.4 + r() * 2, Z - 0.3, 0, r(), 5.5])
}

function forge(b: Builder, sp: Spots, r: () => number): void {
  b.st = ST.schmiede
  const X = 31, Z = 13
  // Werkplatz-Pflaster
  b.add('stein', new THREE.CylinderGeometry(1.75, 1.82, 0.07, 10), STONE_D, { p: [X, 0.01, Z + 0.1], r: [0, 0.3, 0] })
  // Esse
  b.box('stein', 1.75, 0.55, 0.85, STONE_D, [X, 0.32, 12.45], {}, 0.1)
  for (const s of [-1, 1]) b.box('stein', 0.42, 0.75, 0.85, STONE, [X + s * 0.66, 0.95, 12.45], {}, 0.1)
  b.box('stein', 1.85, 0.3, 0.95, STONE_L, [X, 1.45, 12.45], {}, 0.08)
  b.box('stoff', 0.95, 0.72, 0.1, 0xff6a18, [X, 0.95, 12.3], { glow: 2.2, c2: 0x50140a }, 0)
  for (let i = 0; i < 16; i++) b.add('stoff', new THREE.OctahedronGeometry(0.1), [0xffb030, 0xff6a18, 0x401810][i % 3], { p: [X + (r() - 0.5) * 0.85, 0.65 + r() * 0.1, 12.45 + r() * 0.4], r: [r() * 3, r() * 3, 0], glow: i % 3 === 2 ? 0 : 2.6 })
  for (let i = 0; i < 5; i++) sp.flames.push([X + (r() - 0.5) * 0.55, 0.68, 12.75 + r() * 0.1, r(), 0.42, 0.45 + r() * 0.4])
  b.add('stein', lathe([[0.95, 0], [0.45, 0.85], [0.33, 1.0]], 4), STONE_D, { p: [X, 1.58, 12.4], r: [0, Math.PI / 4, 0], s: [1, 1, 0.65] })
  b.box('stein', 0.55, 2.2, 0.45, STONE, [X, 3.4, 12.3], {}, 0.06)
  b.box('stein', 0.72, 0.16, 0.62, STONE_D, [X, 4.55, 12.3])
  for (let i = 0; i < 7; i++) sp.smoke.push([X, 4.75, 12.3, 4, r(), 0.7])
  // Amboss auf Klotz
  b.add('holz', lathe([[0, 0], [0.36, 0], [0.3, 0.45], [0, 0.45]], 9), WOOD_L, { p: [30.55, 0, 13.55] })
  b.add('metall', new ChamferBox(0.46, 0.14, 0.34, 1, 0.04), 0x6c6c98, { p: [30.55, 0.52, 13.55] })
  b.add('metall', new ChamferBox(0.24, 0.2, 0.22, 1, 0.04), 0x585880, { p: [30.55, 0.66, 13.55] })
  b.add('metall', new ChamferBox(0.74, 0.2, 0.36, 1, 0.05), 0x9090b8, { p: [30.55, 0.85, 13.55] })
  b.add('metall', spike(0.13, 0.42, 7), 0x9090b8, { p: [30.2, 0.87, 13.55], r: [0, 0, Math.PI / 2] })
  // glühende Klinge auf dem Amboss
  b.add('stoff', slab([[-0.45, -0.045], [0.32, -0.06], [0.5, 0], [0.32, 0.06], [-0.45, 0.045]], 0.03, 0.008), 0xffa030, { p: [30.62, 0.975, 13.57], r: [Math.PI / 2, 0.25, 0], glow: 2.2 })
  // Hammer
  b.rod('holz', [[30.75, 1.0, 13.45], [31.1, 1.14, 13.3]], 0.04, WOOD_L)
  b.add('metall', new ChamferBox(0.16, 0.16, 0.3, 1, 0.03), IRON, { p: [30.74, 1.01, 13.45], r: [0, 0.9, 0] })
  for (let i = 0; i < 26; i++) sp.motes.push([30.6, 1.0, 13.55, 1, r(), 0.1 + r() * 0.06])
  // Wassertrog
  b.add('holz', lathe([[0, 0], [0.34, 0], [0.4, 0.35], [0.34, 0.66], [0.29, 0.66], [0.29, 0.52], [0, 0.52]], 12), WOOD, { p: [31.6, 0, 13.55] })
  for (const y of [0.14, 0.52]) b.add('metall', hoop(0.385, 0.03, 18), IRON, { p: [31.6, y, 13.55] })
  b.add('stoff', new THREE.CircleGeometry(0.29, 14).rotateX(-Math.PI / 2), 0x5a90c8, { p: [31.6, 0.55, 13.55], glow: 0.25 })
  // Dach auf vier Pfosten
  for (const [x, z] of [[29.65, 11.9], [32.35, 11.9], [29.65, 13.9], [32.35, 13.9]]) {
    b.box('stein', 0.34, 0.2, 0.34, STONE_D, [x, 0.1, z])
    b.box('holz', 0.16, z > 13 ? 2.75 : 3.3, 0.16, LACK_D, [x, z > 13 ? 1.5 : 1.75, z], {}, 0.03)
  }
  for (const x of [29.65, 32.35]) b.rod('holz', [[x, 3.35, 11.9], [x, 2.85, 13.9]], 0.08, WOOD_D)
  curvedRoof(b, X, 11.45, 13.0, 1.75, 3.85, 3.2, 0.35, 6)
  // Werkzeugbalken an den vorderen Pfosten
  b.rod('holz', [[29.65, 2.55, 13.9], [32.35, 2.55, 13.9]], 0.06, WOOD)
  for (const [x, len] of [[30.2, 0.5], [30.6, 0.62], [31.5, 0.45], [31.95, 0.55]]) {
    b.rod('metall', [[x, 2.5, 13.96], [x, 2.5 - len, 13.96]], 0.022, 0x8a8ab0)
    b.add('metall', len > 0.5 ? new ChamferBox(0.22, 0.11, 0.1, 1, 0.02) : hoop(0.07, 0.022, 8), 0x9a9ac0, { p: [x, 2.45 - len, 13.96] })
  }
  lanternBody(b, 29.5, 2.35, 14.05, 0.8)
  b.add('stoff', ball(0.22, 0.24, 0.22, 10, 8), 0xffb060, { p: [29.5, 2.35, 14.05], glow: 1.7 })
  // Blasebalg und Kohlen
  b.add('holz', slab([[0, -0.3], [0.7, -0.08], [0.7, 0.08], [0, 0.3]], 0.3, 0.04), WOOD_L, { p: [29.45, 0.45, 12.45], r: [0, 0, 0.1] })
  b.add('metall', tube([[30.1, 0.5, 12.45], [30.4, 0.55, 12.4]], [0.06, 0.04], 6), IRON)
  for (let i = 0; i < 14; i++) b.add('stein', jitter(ball(0.11, 0.09, 0.11, 5, 4), 0.02), 0x2e2630, { p: [32.3 + (r() - 0.5) * 0.45, 0.07 + r() * 0.14, 12.55 + (r() - 0.5) * 0.5] })
  sp.glows.push({ m: mat(X, 0.06, 13.6, 0, 6.5), c: 0xff6a20, k: 0.45, flick: 1 })
  sp.shades.push({ m: mat(X, 0.05, Z, 0, 3.8), k: 0.4 })
}

/** Schwerter, Speer, Axt im Ständer (Front nach +z). */
function weaponRack(b: Builder, x: number, z: number, ry: number): void {
  const base = mat(x, 0, z, ry)
  const at = (px: number, py: number, pz: number): V3 => { const p = new THREE.Vector3(px, py, pz).applyMatrix4(base); return [p.x, p.y, p.z] }
  for (const s of [-1.05, 1.05]) b.rod('holz', [at(s, 0, 0), at(s, 1.45, 0)], 0.08, WOOD_D)
  for (const y of [0.3, 1.25]) b.rod('holz', [at(-1.15, y, 0), at(1.15, y, 0)], 0.06, WOOD)
  for (let i = 0; i < 3; i++) {
    const px = -0.75 + i * 0.42
    b.add('metall', slab([[-0.075, 0], [0.075, 0], [0.06, 0.9], [0, 1.08], [-0.06, 0.9]], 0.035, 0.012), [0xd8e0ff, 0xf0e0c0, 0xc0d0f0][i], { p: at(px, 0.32, 0.09), r: [-0.06, ry, 0], glow: 0.12 })
    b.add('metall', new ChamferBox(0.34, 0.07, 0.09, 1, 0.02), GOLD, { p: at(px, 1.4, 0.04), r: [0, ry, 0] })
    b.rod('holz', [at(px, 1.42, 0.03), at(px, 1.68, 0.02)], 0.045, LACK_D)
    b.add('metall', ball(0.065, 0.065, 0.065, 8, 6), GOLD, { p: at(px, 1.72, 0.02) })
  }
  b.rod('holz', [at(0.55, 0.05, 0.12), at(0.55, 2.05, 0.04)], 0.04, WOOD_L)
  b.add('metall', spike(0.1, 0.42, 4), 0xd8e0ff, { p: at(0.55, 2.03, 0.04), glow: 0.15 })
  b.add('stoff', tube([at(0.55, 2.0, 0.06), at(0.72, 1.82, 0.1), at(0.8, 1.55, 0.1)], [0.06, 0.04, 0], 5), CLOTH_R, { sway: 0.02 })
  b.rod('holz', [at(0.88, 0.05, 0.14), at(0.9, 1.6, 0.05)], 0.05, WOOD)
  b.add('metall', slab([[0, -0.22], [0.34, -0.3], [0.4, 0], [0.34, 0.3], [0, 0.22]], 0.07, 0.025), 0xc0c8e0, { p: at(0.9, 1.45, 0.07), r: [0, ry, 0] })
}

function barrel(b: Builder, sp: Spots, x: number, z: number, s = 1): void {
  b.add('holz', lathe([[0, 0], [0.34, 0], [0.44, 0.42], [0.34, 0.86], [0, 0.86]], 12), WOOD, { p: [x, 0, z], s })
  for (const y of [0.16, 0.7]) b.add('metall', hoop(0.39, 0.03, 18), IRON, { p: [x, y * s, z], s })
  sp.shades.push({ m: mat(x, 0.012, z, 0, 1.4 * s), k: 0.5 })
}

function crate(b: Builder, sp: Spots, x: number, z: number, s: number, ry: number, y = 0): void {
  b.add('holz', new ChamferBox(s, s, s, 1, 0.05), WOOD_L, { p: [x, y + s / 2, z], r: [0, ry, 0] })
  for (const dy of [0.08, 0.92]) b.add('holz', new THREE.BoxGeometry(s * 1.05, s * 0.1, s * 1.05), WOOD_D, { p: [x, y + s * dy, z], r: [0, ry, 0] })
  b.add('holz', new THREE.BoxGeometry(s * 1.15, s * 0.09, 0.03), WOOD_D, { p: [x + Math.sin(ry) * s * 0.51, y + s / 2, z + Math.cos(ry) * s * 0.51], r: [0, ry, 0.72] })
  if (!y) sp.shades.push({ m: mat(x, 0.012, z, 0, s * 2), k: 0.5 })
}

function lectern(b: Builder, sp: Spots, r: () => number): void {
  b.st = ST.buch
  const X = 31, Z = 21
  b.add('stein', new THREE.CylinderGeometry(1.45, 1.55, 0.09, 20), STONE_L, { p: [X, 0.015, Z] })
  b.add('metall', hoop(1.22, 0.035, 40), GOLD, { p: [X, 0.07, Z], glow: 0.35 })
  b.add('holz', lathe([[0, 0], [0.5, 0], [0.46, 0.12], [0.2, 0.25], [0.16, 0.85], [0.3, 1.05], [0, 1.05]], 10), WOOD_D, { p: [X, 0.05, Z - 0.1] })
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785
    b.add('holz', tube([[X, 0.55, Z - 0.1], [X + Math.cos(a) * 0.45, 0.3, Z - 0.1 + Math.sin(a) * 0.4], [X + Math.cos(a) * 0.62, 0.06, Z - 0.1 + Math.sin(a) * 0.55]], [0.1, 0.07, 0.09], 6), WOOD)
  }
  // schräge Platte, darauf das aufgeschlagene Buch (Neigung zur Kamera)
  const tilt = 0.5, cy = 1.34, cz = Z
  const on = (x: number, d: number, h: number): V3 => [X + x, cy - Math.sin(tilt) * d + Math.cos(tilt) * h, cz + Math.cos(tilt) * d + Math.sin(tilt) * h]
  const rot: V3 = [tilt, 0, 0]
  b.add('holz', new ChamferBox(2.0, 0.12, 1.3, 1, 0.04), WOOD, { p: on(0, 0, -0.1), r: rot })
  b.add('holz', new ChamferBox(2.0, 0.14, 0.12, 1, 0.04), WOOD_D, { p: on(0, 0.68, 0.02), r: rot })
  b.add('holz', new ChamferBox(1.86, 0.09, 1.14, 1, 0.03), LACK_D, { p: on(0, 0, -0.005), r: rot })
  for (const s of [-1, 1]) {
    for (const sz of [-1, 1]) b.add('metall', new ChamferBox(0.16, 0.11, 0.16, 1, 0.03), GOLD, { p: on(s * 0.88, sz * 0.51, 0), r: rot })
    // gewölbte Seite
    const page = new THREE.PlaneGeometry(0.84, 1.02, 8, 1).rotateX(-Math.PI / 2)
    const pa = page.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pa.count; i++) {
      const u = (pa.getX(i) * s + 0.42) / 0.84
      pa.setY(i, Math.sin(Math.pow(u, 0.6) * Math.PI) * 0.09 + (1 - u) * 0.015)
    }
    page.computeVertexNormals()
    b.add('stoff', page, CREAM, { p: on(s * 0.42, -0.01, 0.075), r: rot, glow: 0.22 })
    for (let i = 0; i < 7; i++) {
      const w = 0.3 + r() * 0.28
      b.add('stoff', new THREE.BoxGeometry(w, 0.006, 0.035), 0x6a5aa8, { p: on(s * (0.16 + w / 2), -0.36 + i * 0.12, 0.175), r: rot, glow: 0.15 })
    }
  }
  b.add('stoff', new THREE.TorusGeometry(0.14, 0.012, 4, 20).rotateX(-Math.PI / 2), 0x80c0ff, { p: on(0.42, 0.02, 0.19), r: rot, glow: 2 })
  b.add('stoff', tube([on(0.02, -0.5, 0.14), on(0.05, 0.3, 0.15), on(0.1, 0.72, 0.1), on(0.13, 0.8, -0.2)], [0.035, 0.035, 0.035, 0.03], 5, 0.3), CLOTH_R, {})
  // schwebendes Zeichen über dem Buch
  b.add('stoff', new THREE.OctahedronGeometry(0.13), 0xa8d8ff, { p: [X, 2.45, Z - 0.1], s: [0.8, 1.5, 0.8], glow: 2.2 })
  b.add('stoff', new THREE.TorusGeometry(0.3, 0.014, 4, 28), 0xa8d8ff, { p: [X, 2.45, Z - 0.1], glow: 1.4 })
  // Kerzenständer
  const candle = (x: number, z: number, y: number) => {
    b.add('stoff', new THREE.CylinderGeometry(0.06, 0.065, 0.28, 8), 0xf4e6c8, { p: [x, y + 0.14, z], glow: 0.2 })
    sp.flames.push([x, y + 0.33, z, r(), 0.17, 0.3])
    sp.glows.push({ m: mat(x, y + 0.3, z + 0.05, 0, 0.9, 1, 0.9), c: 0xffa040, k: 0.3, flick: 1 })
  }
  for (const [x, z, h] of [[29.85, 20.55, 1.35], [32.2, 20.6, 1.6], [32.1, 21.75, 0.95]]) {
    b.add('metall', lathe([[0, 0], [0.22, 0], [0.05, 0.1], [0.04, 1], [0.14, 1.04], [0, 1.06]], 9), GOLD, { p: [x, 0, z], s: [1, h, 1] })
    candle(x, z, h * 1.05)
  }
  // Bücherstapel
  const COVERS = [CLOTH_B, CLOTH_R, CLOTH_T, 0x7a4a8a, 0xa06a30]
  const stack = (x: number, z: number, n: number) => {
    let y = 0.05
    for (let i = 0; i < n; i++) {
      const h = 0.11 + r() * 0.07, w = 0.56 - i * 0.025 + r() * 0.08, ry = r() * 0.6 - 0.3
      b.add('stoff', new ChamferBox(w, h, w * 0.72, 1, 0.025), COVERS[(r() * 5) | 0], { p: [x, y + h / 2, z], r: [0, ry, 0] })
      b.add('stoff', new THREE.BoxGeometry(w - 0.05, h - 0.05, w * 0.72), CREAM, { p: [x + 0.035 * Math.cos(ry), y + h / 2, z + 0.01 - 0.035 * Math.sin(ry)], r: [0, ry, 0] })
      y += h
    }
    sp.shades.push({ m: mat(x, 0.012, z, 0, 1.3), k: 0.45 })
  }
  stack(29.9, 21.55, 4); stack(32.05, 21.15, 6); stack(30.35, 20.35, 2)
  b.add('metall', ball(0.2, 0.2, 0.2, 12, 9), 0xb0d8c0, { p: [31.85, 0.3, 20.35], glow: 0.2 })
  b.add('metall', hoop(0.27, 0.02, 22), GOLD, { p: [31.85, 0.3, 20.35], r: [0.5, 0, 0.3] })
  sp.glows.push({ m: mat(X, 0.08, 21.5, 0, 6), c: 0xffb060, k: 0.25, flick: 0.4 })
  sp.shades.push({ m: mat(X, 0.075, 20.9, 0, 2.2), k: 0.45 })
  for (let i = 0; i < 9; i++) sp.flutter.push([X, 1.5, Z - 0.1, 1, i / 9 + r() * 0.05, 0])
  for (let i = 0; i < 14; i++) sp.motes.push([X + (r() - 0.5) * 2, 1.8 + r(), Z + (r() - 0.5), 3, r(), 0.13])
}

function campfire(b: Builder, sp: Spots, r: () => number): void {
  b.st = ST.feuer
  const X = 13, Z = 21
  b.add('stein', new THREE.CylinderGeometry(1.05, 1.1, 0.05, 18), 0x4a3a44, { p: [X, 0.005, Z] })
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.28
    b.add('stein', jitter(ball(0.23, 0.17, 0.2, 7, 5), 0.02), i % 2 ? STONE : STONE_D, { p: [X + Math.cos(a) * 0.82, 0.1, Z + Math.sin(a) * 0.82], r: [0, -a, 0] })
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + 0.3
    b.rod('holz', [[X + Math.cos(a) * 0.68, 0.08, Z + Math.sin(a) * 0.68], [X - Math.cos(a) * 0.06, 0.5, Z - Math.sin(a) * 0.06]], 0.1, WOOD_D)
    b.add('stoff', ball(0.1, 0.1, 0.1, 6, 4), 0xff7a20, { p: [X + Math.cos(a) * 0.26, 0.14, Z + Math.sin(a) * 0.26], glow: 2.4 })
  }
  for (let i = 0; i < 9; i++) sp.flames.push([X + (r() - 0.5) * 0.6, 0.12, Z + (r() - 0.5) * 0.5, r(), 0.55 + r() * 0.25, 0.8 + r() * 0.55])
  for (let i = 0; i < 30; i++) sp.motes.push([X + (r() - 0.5) * 0.4, 0.6, Z, 2, r(), 0.09 + r() * 0.07])
  for (let i = 0; i < 8; i++) sp.smoke.push([X, 2.1, Z, 4, r(), 0.75])
  // Dreibein mit Kessel
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28 + 0.52
    b.rod('holz', [[X + Math.cos(a) * 1.0, 0, Z + Math.sin(a) * 0.9], [X - Math.cos(a) * 0.1, 2.35, Z - Math.sin(a) * 0.1]], 0.055, WOOD_D)
  }
  b.rod('metall', [[X, 2.2, Z], [X, 1.55, Z]], 0.018, IRON)
  b.add('metall', lathe([[0, 0], [0.26, 0.04], [0.4, 0.22], [0.4, 0.38], [0.3, 0.52], [0.34, 0.58], [0.29, 0.58], [0, 0.52]], 14), 0x5a5478, { p: [X, 0.9, Z] })
  b.add('metall', hoop(0.32, 0.018, 16, Math.PI), IRON, { p: [X, 1.45, Z], r: [-Math.PI / 2, 0, 0] })
  b.add('stoff', new THREE.CircleGeometry(0.29, 14).rotateX(-Math.PI / 2), 0xd8903c, { p: [X, 1.45, Z], glow: 0.55 })
  for (let i = 0; i < 4; i++) sp.smoke.push([X, 1.6, Z, 4, r(), 0.35])

  // Sitzstämme (an den Plätzen der Gefährten niedrig), Decken darauf und daneben
  const log = (x: number, z: number, len: number, cloth: number) => {
    const a = Math.atan2(z - Z, x - X), tx = -Math.sin(a), tz = Math.cos(a), h = len / 2
    b.add('holz', tube([[x - tx * h, 0.2, z - tz * h], [x + tx * h, 0.2, z + tz * h]], [0.27, 0.25], 10, 1, 3), 0x7a4636)
    for (const s of [-1, 1]) {
      const e: V3 = [x + tx * h * s * 1.005, 0.2, z + tz * h * s * 1.005]
      for (const [rad, c] of [[0.24, WOOD_L], [0.15, 0xd8a070], [0.06, WOOD_L]]) b.add('holz', new THREE.CircleGeometry(rad, 12), c, { p: [e[0] + tx * s * (0.25 - rad) * 0.03, e[1], e[2] + tz * s * (0.25 - rad) * 0.03], r: [0, Math.atan2(tx * s, tz * s), 0] })
    }
    b.add('stoff', new ChamferBox(0.66, 0.07, 0.56, 1, 0.025), cloth, { p: [x, 0.46, z], r: [0, Math.atan2(tx, tz), 0] })
    for (const d of [-0.17, 0.17]) b.add('stoff', new THREE.BoxGeometry(0.67, 0.074, 0.07), CREAM, { p: [x + tx * d, 0.46, z + tz * d], r: [0, Math.atan2(tx, tz), 0] })
    sp.shades.push({ m: mat(x, 0.014, z, Math.atan2(tx, tz), 1.1, 1, len * 1.3), k: 0.5 })
  }
  log(11.2, 20.4, 1.7, CLOTH_B)
  log(12.0, 24.0, 1.7, CLOTH_R)
  log(15.5, 22.3, 1.5, CLOTH_T)
  const rug = (x: number, z: number, ry: number, c: number, c2: number) => {
    b.box('stoff', 1.5, 0.025, 1.05, c, [x, 0.02, z], { r: [0, ry, 0] }, 0)
    for (const d of [-0.56, -0.42, 0.42, 0.56]) b.box('stoff', 0.07, 0.028, 1.06, c2, [x + Math.cos(ry) * d, 0.022, z - Math.sin(ry) * d], { r: [0, ry, 0] }, 0)
    b.box('stoff', 0.4, 0.03, 0.4, c2, [x, 0.022, z], { r: [0, ry + 0.785, 0] }, 0)
  }
  rug(10.6, 22.9, 0.7, 0x8a4470, CLOTH_Y)
  rug(15.6, 20.0, -0.5, 0x3c7078, CREAM)
  // Teekanne und Tassen
  b.add('stoff', ball(0.2, 0.16, 0.2, 12, 9), CLOTH_T, { p: [15.4, 0.19, 20.1] })
  b.add('stoff', tube([[15.55, 0.18, 20.1], [15.72, 0.22, 20.1], [15.8, 0.36, 20.1]], [0.05, 0.035, 0.028], 6), CLOTH_T)
  b.add('stoff', hoop(0.1, 0.025, 14), CLOTH_T, { p: [15.19, 0.22, 20.1], r: [Math.PI / 2, 0, 0] })
  b.add('metall', ball(0.05, 0.045, 0.05, 8, 6), GOLD, { p: [15.4, 0.36, 20.1] })
  for (const [x, z] of [[15.85, 20.35], [15.2, 19.75]]) b.add('stoff', lathe([[0, 0], [0.07, 0], [0.1, 0.13], [0.08, 0.13], [0, 0.09]], 10), CREAM, { p: [x, 0.04, z] })
  // Holzstapel
  for (let i = 0; i < 6; i++) b.add('holz', tube([[10.0, 0.13 + (i > 2 ? 0.2 : 0), 24.6 + (i % 3) * 0.24 + (i > 2 ? 0.12 : 0)], [10.9, 0.13 + (i > 2 ? 0.2 : 0), 24.75 + (i % 3) * 0.24 + (i > 2 ? 0.12 : 0)]], [0.12, 0.12], 7, 1, 1), i % 2 ? WOOD : WOOD_L)
  sp.glows.push({ m: mat(X, 0.05, Z + 0.2, 0, 10.5), c: 0xff7a28, k: 0.42, flick: 1 })
}

/** Zelt, Teetisch, Kisten: alles auf Podesten jenseits der Kante. */
function decks(b: Builder, sp: Spots, r: () => number): void {
  b.st = 0
  const deck = (x0: number, x1: number, z0: number, z1: number) => {
    for (let z = z0; z < z1 - 0.1; z += 0.55) b.box('holz', x1 - x0, 0.12, 0.52, [WOOD, 0x7e4636, 0x96583e][(r() * 3) | 0], [(x0 + x1) / 2, -0.085, z + 0.27], {}, 0.02)
    b.box('holz', x1 - x0 + 0.15, 0.3, z1 - z0 + 0.15, WOOD_D, [(x0 + x1) / 2, -0.32, (z0 + z1) / 2], {}, 0.04)
    for (const x of [x0 + 0.3, x1 - 0.3]) for (const z of [z0 + 0.3, z1 - 0.3]) {
      b.box('holz', 0.3, 5, 0.3, WOOD_D, [x, -2.9, z], {}, 0)
    }
  }
  const post = (x: number, z: number, h: number) => { b.box('holz', 0.14, h, 0.14, LACK_D, [x, h / 2, z], {}, 0.03); b.add('metall', ball(0.11, 0.11, 0.11, 8, 6), GOLD, { p: [x, h + 0.07, z] }) }
  // Nordwest: Zelt
  deck(1.2, 8, 3.6, 8)
  deck(1.2, 6, 8, 10.2)
  const tx = 4.3, tz = 6.6
  const cone = (rad: number, h: number, from: number, len: number, c: number) =>
    b.add('stoff', new THREE.ConeGeometry(rad, h, 12, 3, true, from, len), c, { p: [tx, h / 2, tz], sway: (_x, y) => (y + h / 2 > 0.2 && y < h * 0.3 ? 0.015 : 0), r: [0, 0, 0] })
  for (let i = 0; i < 12; i++) if (i !== 1) cone(2.0, 2.9, (i / 12) * 6.283 - 0.26, 6.283 / 12, i % 2 ? CREAM : 0xc85848)
  cone(1.85, 2.7, 0, 6.283, 0x3a2030)
  for (const s of [-1, 1]) b.add('stoff', slab([[0, 0], [s * 0.5, 0.05], [0, 1.95]], 0.04, 0), CREAM, { p: [tx + 0.5 + s * 0.52, 0, tz + 1.8], r: [-0.62, 0.27, 0], sway: (_x, y) => (y < 0.4 ? 0.03 : 0) })
  b.add('stoff', new THREE.PlaneGeometry(0.9, 1.4), 0xffb060, { p: [tx + 0.36, 0.65, tz + 1.35], r: [-0.45, 0.27, 0], glow: 0.55 })
  b.rod('holz', [[tx, 2.6, tz], [tx, 3.5, tz]], 0.05, WOOD_D)
  b.add('stoff', new THREE.PlaneGeometry(0.8, 0.4, 6, 1).translate(0.4, 0, 0), CLOTH_R, { p: [tx, 3.3, tz], sway: (x) => x * 0.14 })
  sp.shades.push({ m: mat(tx, 0.012, tz, 0, 5), k: 0.55 })
  sp.glows.push({ m: mat(tx + 0.7, 0.03, tz + 2.2, 0, 3.2), c: 0xffa050, k: 0.3, flick: 0.5 })
  b.add('stoff', new THREE.CylinderGeometry(0.22, 0.22, 0.85, 10), CLOTH_B, { p: [6.7, 0.24, 6.2], r: [0, 0, Math.PI / 2] })
  b.add('stoff', hoop(0.225, 0.03, 14), CLOTH_Y, { p: [6.7, 0.24, 6.2], r: [0, 0, Math.PI / 2] })
  crate(b, sp, 7.1, 4.8, 0.9, 0.3)
  barrel(b, sp, 6.0, 4.4, 0.9)
  post(1.45, 3.9, 1.3); post(1.45, 9.9, 1.1)

  // Nordost: Teetisch unter dem Schirm
  deck(32, 38.8, 3.6, 8)
  deck(34, 38.8, 8, 10.2)
  b.box('holz', 1.5, 0.1, 1.0, LACK, [34.3, 0.5, 6.3])
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.35, 0.35]) b.box('holz', 0.1, 0.45, 0.1, LACK_D, [34.3 + sx, 0.23, 6.3 + sz], {}, 0.02)
  b.add('stoff', ball(0.2, 0.17, 0.2, 12, 9), CLOTH_T, { p: [34.15, 0.72, 6.2] })
  b.add('stoff', tube([[34.3, 0.7, 6.2], [34.46, 0.74, 6.2], [34.55, 0.9, 6.2]], [0.05, 0.035, 0.028], 6), CLOTH_T)
  b.add('metall', ball(0.055, 0.045, 0.055, 8, 6), GOLD, { p: [34.15, 0.9, 6.2] })
  for (const [x, z] of [[34.75, 6.55], [33.8, 6.6]]) b.add('stoff', lathe([[0, 0], [0.07, 0], [0.1, 0.13], [0.08, 0.13], [0, 0.09]], 10), CREAM, { p: [x, 0.55, z] })
  b.add('stoff', ball(0.2, 0.05, 0.2, 10, 5), CLOTH_Y, { p: [34.55, 0.58, 6.05] })
  for (let i = 0; i < 3; i++) sp.smoke.push([34.15, 0.95, 6.2, 4, r(), 0.3])
  for (const [x, z, c] of [[33.0, 6.6, CLOTH_R], [35.6, 6.5, CLOTH_B], [34.4, 7.5, CLOTH_T]]) b.add('stoff', ball(0.45, 0.13, 0.45, 12, 6), c, { p: [x, 0.1, z] })
  b.rod('holz', [[36.3, 0, 5.4], [35.6, 2.8, 5.9]], 0.06, WOOD_D)
  for (let i = 0; i < 10; i++) b.add('stoff', new THREE.ConeGeometry(1.5, 0.55, 3, 1, true, (i / 10) * 6.283, 6.283 / 10), i % 2 ? CLOTH_R : CREAM, { p: [35.5, 2.85, 5.95], r: [0.2, 0, -0.18], sway: 0.012 })
  crate(b, sp, 37.4, 4.8, 1.0, 0.2); crate(b, sp, 37.5, 4.9, 0.65, -0.3, 1.0); crate(b, sp, 37.9, 6.2, 0.7, 0.6)
  barrel(b, sp, 32.8, 4.5)
  post(38.5, 3.9, 1.3); post(38.5, 9.9, 1.1)

  // Ost: Waffen neben der Schmiede
  deck(36, 39.4, 10.2, 16)
  b.st = ST.schmiede
  weaponRack(b, 36.9, 11.6, -0.3)
  barrel(b, sp, 38.4, 13.0)
  crate(b, sp, 37.0, 15.2, 0.75, 0.25)
  // Schleifstein
  b.add('stein', new THREE.CylinderGeometry(0.55, 0.55, 0.2, 18), STONE, { p: [37.5, 0.75, 13.8], r: [Math.PI / 2, 0.35, 0] })
  b.add('holz', new ChamferBox(0.9, 0.3, 0.5, 1, 0.05), WOOD_D, { p: [37.5, 0.2, 13.8], r: [0, 0.35, 0] })
  b.rod('metall', [[37.3, 0.75, 13.3], [37.7, 0.75, 14.3]], 0.04, IRON)
  b.st = 0
  post(39.1, 10.6, 1.1); post(39.1, 15.7, 1.1)

  // West: kleiner Steingarten beim Baum
  for (const [x, z, s] of [[2.6, 13, 1.7], [3.1, 15, 1.2], [2.3, 17.5, 1.4], [3.2, 19.6, 0.9]]) {
    b.add('stein', jitter(ball(1, 1, 1, 10, 8), 0.07, 4), 0x8a7280, { p: [x, -0.9, z], s: [s, 1.1, s * 0.9], r: [0, r() * 6, 0] })
    b.add('stein', ball(1, 1, 1, 10, 5), 0x6a8a48, { p: [x, 0.05, z], s: [s * 0.75, 0.2, s * 0.68] })
    for (let i = 0; i < 7; i++) b.add('stoff', spike(0.07, 0.3 + r() * 0.4, 4), 0x6a9a50, { p: [x + (r() - 0.5) * s, 0.15, z + (r() - 0.5) * s * 0.8], r: [(r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8], sway: (_x, y) => y * 0.06, c2: 0xb0c870 })
  }
  stoneLantern(b, sp, 2.8, 13.0, 1.0, 0.2)
  stoneLantern(b, sp, 2.4, 17.6, 0.8, 0.2)
}

function stoneLantern(b: Builder, sp: Spots, x: number, z: number, s: number, y = 0): void {
  b.add('stein', lathe([[0, 0], [0.34, 0], [0.16, 0.14], [0.13, 0.55], [0.3, 0.66], [0.3, 0.72], [0, 0.72]], 8), STONE, { p: [x, y, z], s })
  b.add('stoff', new THREE.BoxGeometry(0.3, 0.26, 0.3), 0xffb050, { p: [x, y + 0.85 * s, z], s, glow: 1.9 })
  for (const sx of [-0.17, 0.17]) for (const sz of [-0.17, 0.17]) b.add('stein', new THREE.BoxGeometry(0.07, 0.28, 0.07), STONE_D, { p: [x + sx * s, y + 0.85 * s, z + sz * s], s })
  b.add('stein', lathe([[0, 0.98], [0.46, 1.0], [0.2, 1.14], [0.06, 1.2], [0.1, 1.28], [0, 1.36]], 8), STONE_D, { p: [x, y, z], s })
  sp.glows.push({ m: mat(x, y + 0.04, z, 0, 2.6 * s), c: 0xff9a40, k: 0.3, flick: 0.6 })
  sp.shades.push({ m: mat(x, y + 0.012, z, 0, 1.2 * s), k: 0.4 })
}

/** Geländer an der Kante, Pfosten mit Laternenketten an den Seiten. */
function rim(b: Builder, sp: Spots, r: () => number, floor: (cx: number, cz: number) => boolean): void {
  b.st = 0
  const posts = new Set<string>()
  // Öffnungen zu den Podesten
  const open = (x: number, z: number) => (z < 10.3 && (x < 8.1 || x > 31.9)) || (x > 35.9 && z > 10 && z < 16.1)
  const seg = (ax: number, az: number, bx: number, bz: number) => {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2
    if (mz < 4.5 || open(mx, mz)) return
    const low = mz > 21 ? 0.62 : 0.92
    for (const [x, z] of [[ax, az], [bx, bz]]) {
      const k = `${x},${z}`
      if (posts.has(k)) continue
      posts.add(k)
      b.box('holz', 0.18, low + 0.12, 0.18, LACK_D, [x, (low + 0.12) / 2, z], {}, 0.03)
      b.add('metall', ball(0.11, 0.13, 0.11, 8, 6), GOLD, { p: [x, low + 0.22, z] })
    }
    const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az)
    b.add('holz', new ChamferBox(0.13, 0.12, len, 1, 0.03), LACK, { p: [mx, low, mz], r: [0, ry, 0] })
    b.add('holz', new THREE.BoxGeometry(0.07, 0.07, len), LACK_D, { p: [mx, low * 0.45, mz], r: [0, ry, 0] })
    b.add('holz', new THREE.BoxGeometry(0.07, low * 0.55, 0.07), LACK_D, { p: [mx, low * 0.72, mz] })
  }
  for (let cz = 0; cz < 16; cz++) for (let cx = 0; cx < 20; cx++) {
    if (!floor(cx, cz)) continue
    const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL, i = 0.1
    if (!floor(cx - 1, cz)) seg(x0 + i, z0, x0 + i, z1)
    if (!floor(cx + 1, cz)) seg(x1 - i, z0, x1 - i, z1)
    if (!floor(cx, cz + 1)) seg(x0, z1 - i, x1, z1 - i)
    if (!floor(cx, cz - 1)) seg(x0, z0 + i, x1, z0 + i)
  }

  // Laternenketten an beiden Seiten
  const COLORS = [0xff9a40, 0xffc860, 0xff7060, 0xffb050]
  const chain = (list: V3[]) => {
    for (const [x, y, z] of list) {
      b.box('holz', 0.2, y + 6, 0.2, LACK_D, [x, y / 2 - 3, z], {}, 0.04)
      b.add('metall', spike(0.13, 0.35, 6), GOLD, { p: [x, y, z] })
    }
    for (let i = 0; i + 1 < list.length; i++) {
      const [ax, ay, az] = list[i], [bx, by, bz] = list[i + 1]
      const at = (t: number): V3 => [ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.75 - 0.08, az + (bz - az) * t]
      b.rod('holz', [0, 0.25, 0.5, 0.75, 1].map(at), 0.022, 0x3a2428, {}, 4, 10)
      const n = Math.max(3, Math.round(Math.hypot(bx - ax, bz - az) / 1.25))
      for (let k = 1; k < n; k++) {
        const [x, y, z] = at(k / n), c = COLORS[(i + k) % 4]
        b.add('stoff', ball(0.17, 0.2, 0.17, 9, 7), c, { p: [x, y - 0.27, z], glow: 1.35, sway: 0.02 })
        b.add('holz', new THREE.CylinderGeometry(0.08, 0.08, 0.06, 7), WOOD_D, { p: [x, y - 0.06, z], sway: 0.02 })
        b.add('holz', new THREE.CylinderGeometry(0.07, 0.07, 0.05, 7), WOOD_D, { p: [x, y - 0.48, z], sway: 0.02 })
      }
    }
  }
  chain([[8.2, 3.6, 4.4], [1.5, 3.3, 8.2], [1.6, 2.9, 12.2], [3.9, 3.0, 20]])
  chain([[31.8, 3.6, 4.4], [39, 3.3, 9.9], [36.3, 2.9, 17.5], [35.8, 2.7, 22]])
  // Wimpelketten vom Turm zu den Seiten
  const pennants = (a: V3, c: V3) => {
    const at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.8, a[2] + (c[2] - a[2]) * t]
    b.rod('holz', [0, 0.25, 0.5, 0.75, 1].map(at), 0.018, 0x3a2428, {}, 4, 10)
    const ry = Math.atan2(-(c[2] - a[2]), c[0] - a[0])
    for (let k = 1; k < 13; k++) {
      const col = [CLOTH_R, CREAM, CLOTH_T, CLOTH_Y, CLOTH_B][k % 5]
      b.add('stoff', new THREE.PlaneGeometry(0.36, 0.5, 1, 3).translate(0, -0.25, 0), col, { p: at(k / 13), r: [0, ry, 0], sway: (_x, y) => -y * 0.22, glow: 0.12 })
    }
  }
  pennants([8.9, 5.6, 4.3], [1.5, 3.3, 8.2])
  pennants([31.1, 5.6, 4.3], [39, 3.3, 9.9])

  // Südrand: niedrige Blumen und Steinlaternen
  for (const [x, z] of [[14.6, 27.2], [25.4, 27.2], [6.0, 24.6], [34.0, 24.6]]) stoneLantern(b, sp, x, z, 0.62)
  for (let cz = 4; cz < 14; cz++) for (let cx = 0; cx < 20; cx++) {
    if (!floor(cx, cz)) continue
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, 1]]) {
      if (floor(cx + dx, cz + dz) || r() < 0.3) continue
      const x = (cx + 0.5) * CELL + dx * 0.6 + (dx ? 0 : (r() - 0.5) * 1.4)
      const z = (cz + 0.5) * CELL + dz * 0.6 + (dz ? 0 : (r() - 0.5) * 1.4)
      if (open(x + dx * 0.4, z)) continue
      for (let k = 0; k < 5; k++) {
        const px = x + (r() - 0.5) * 0.7, pz = z + (r() - 0.5) * 0.5, h = 0.1 + r() * 0.22
        b.add('stoff', spike(0.06, h + 0.1, 4), 0x5a8a48, { p: [px + 0.06, 0, pz], r: [(r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7], c2: 0x9ab868, sway: (_x, y) => y * 0.08 })
        if (k < 3) b.add('stoff', new THREE.OctahedronGeometry(0.085), [0xf48cb4, 0xfff0d8, 0xb090f0, 0xffc050][(r() * 4) | 0], { p: [px, h, pz], s: [1, 0.55, 1], glow: 0.3, sway: 0.012 })
      }
    }
  }
}

/** Mosaik in der Mitte und Trittsteine zu den Stationen (alles ganz flach). */
function paths(b: Builder, r: () => number): void {
  b.st = 0
  const C = { x: 20, z: 16 }
  const disc = (rad: number, y: number, c: number, seg = 32) => b.add('stein', new THREE.CircleGeometry(rad, seg).rotateX(-Math.PI / 2), c, { p: [C.x, y, C.z] })
  disc(3.1, 0.008, STONE_D); disc(2.9, 0.012, STONE_L); disc(2.25, 0.016, 0x9a8290)
  b.add('metall', new THREE.RingGeometry(2.25, 2.34, 48).rotateX(-Math.PI / 2), GOLD, { p: [C.x, 0.02, C.z] })
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0, len = long ? 2.15 : 1.35
    b.add('stein', slab([[-0.28, 0], [0, len], [0.28, 0]], 0.012, 0).rotateX(-Math.PI / 2), long ? STONE_L : 0xc89878, { p: [C.x, long ? 0.03 : 0.024, C.z], r: [0, (i * Math.PI) / 4, 0] })
  }
  disc(0.5, 0.045, STONE_D, 20)
  b.add('metall', new THREE.CircleGeometry(0.3, 8).rotateX(-Math.PI / 2), GOLD, { p: [C.x, 0.05, C.z], glow: 0.3 })
  const way = (tx: number, tz: number, bend: number) => {
    const dx = tx - C.x, dz = tz - C.z, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len
    for (let d = 3.6, i = 0; d < len - 2; d += 0.95, i++) {
      const t = d / len, off = Math.sin(t * Math.PI) * bend + (i % 2 ? 0.16 : -0.16)
      const x = C.x + dx * t + nx * off, z = C.z + dz * t + nz * off
      b.add('stein', new THREE.CylinderGeometry(0.46, 0.5, 0.05, 7), [STONE, 0xa89490, 0xb4a09a][(r() * 3) | 0], { p: [x, 0.005 + r() * 0.008, z], r: [0, r() * 6, 0], s: [1 + r() * 0.3, 1, 0.75 + r() * 0.25] })
    }
  }
  way(20, 7.4, 0); way(9, 13, 0.9); way(31, 13, -0.9); way(31, 21, 0.8); way(13, 21, -0.6)
}

/** Bricht das gleichförmige Pflaster: helle Wege, Grasflecken, Farbflecken, Teppiche, Blüten und Laub. */
function groundCover(b: Builder, sp: Spots, r: () => number, floor: (cx: number, cz: number) => boolean): void {
  b.st = 0
  const onDeck = (x: number, z: number) => floor(Math.floor(x / 2), Math.floor(z / 2))
  const flat = (x: number, z: number, rx: number, rz: number, y: number, c: number) => {
    const g = new THREE.CircleGeometry(1, 14), a = g.attributes.position
    for (let i = 1; i < a.count; i++) { const k = 0.7 + r() * 0.5; a.setXY(i, a.getX(i) * k, a.getY(i) * k) }
    a.setXY(a.count - 1, a.getX(1), a.getY(1)) // Rand schließen
    b.add('stein', g.rotateX(-Math.PI / 2), c, { p: [x, y, z], s: [rx, 1, rz], r: [0, r() * 6, 0] })
  }
  // breite helle Sandwege unter den Trittsteinen
  for (const [tx, tz] of [[20, 7.4], [9, 13], [31, 13], [31, 21], [13, 21]]) {
    const dx = tx - 20, dz = tz - 16, len = Math.hypot(dx, dz)
    for (let d = 3.4, i = 0; d < len - 1.5; d += 0.8, i++) flat(20 + (dx / len) * d, 16 + (dz / len) * d, 1.0, 1.0, 0.0015 + (i % 3) * 0.0002, 0xd8bca0)
  }
  // Farbflecken im Pflaster
  for (let i = 0; i < 26; i++) {
    const x = 5 + r() * 30, z = 6 + r() * 22
    if (onDeck(x, z) && Math.hypot(x - 20, z - 16) > 4.5) flat(x, z, 0.7 + r(), 0.6 + r() * 0.8, 0.0022 + i * 0.00002, [0x96707c, 0xb89078, 0x7a6a8c, 0xc0a090][i % 4])
  }
  // Grasinseln mit Büscheln und Blumen
  for (const [x, z, s] of [[6, 10.5, 2], [13.5, 9, 1.4], [26, 9.2, 1.6], [34, 17.5, 1.8], [7, 18.5, 1.7], [15.5, 27, 2], [24.5, 26.5, 2.3], [33, 25, 1.6], [26.5, 19.5, 1.1], [14.5, 15.5, 1.1], [22.5, 22, 0.9], [7.5, 25, 1.8]]) {
    if (!onDeck(x, z)) continue
    flat(x, z, s, s * 0.7, 0.004, 0x5c7038)
    flat(x + 0.3, z - 0.1, s * 0.6, s * 0.45, 0.006, 0x74883e)
    for (let i = 0; i < s * 16; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * s, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d * 0.7
      b.add('stoff', spike(0.05, 0.16 + r() * 0.2, 3), 0x5a8040, { p: [px, 0.08, pz], r: [(r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7], sway: (_x, y) => y * 0.06, c2: 0xa0c060 })
      if (i % 4 === 0) b.add('stoff', ball(0.06, 0.035, 0.06, 6, 4), [0xf4e8f0, 0xf0a8c8, 0xf0d060][i % 3], { p: [px + 0.12, 0.09, pz], glow: 0.12 })
    }
  }
  // Blütenblätter (dicht unterm Baum) und Herbstlaub
  for (let i = 0; i < 520; i++) {
    const tree = i < 300, a = r() * 6.28, d = r() * (tree ? 5.5 : 1)
    const x = tree ? 9 + Math.cos(a) * d : 5 + r() * 30, z = tree ? 13 + Math.sin(a) * d * 0.8 : 6 + r() * 22
    if (!onDeck(x, z)) continue
    b.add('stoff', new THREE.CircleGeometry(0.07 + r() * 0.04, 5).rotateX(-Math.PI / 2), tree ? [0xf0a8c4, 0xf8c8d8, 0xd880a8][i % 3] : [0xc86838, 0xd89848, 0x8a9048][i % 3], { p: [x, 0.012 + r() * 0.01, z], r: [0, r() * 6, 0], s: [1, 1, 0.6] })
  }
  // Teppiche
  for (const [x, z, ry, c, c2] of [[16.5, 25, 0.25, 0x8a4470, CLOTH_Y], [27.5, 10.5, -0.35, 0x3c7078, CREAM], [27, 24, 0.15, 0xa04840, CREAM]]) {
    b.box('stoff', 2.6, 0.025, 1.7, c, [x, 0.018, z], { r: [0, ry, 0] }, 0)
    b.box('stoff', 2.3, 0.028, 1.4, c2, [x, 0.019, z], { r: [0, ry, 0] }, 0)
    b.box('stoff', 2.1, 0.031, 1.2, c, [x, 0.02, z], { r: [0, ry, 0] }, 0)
    b.box('stoff', 0.6, 0.034, 0.6, c2, [x, 0.021, z], { r: [0, ry + 0.785, 0] }, 0)
  }
}

function blossomGeo(): THREE.BufferGeometry {
  // ein Büschel aus drei fünfblättrigen Blüten
  const parts: THREE.BufferGeometry[] = []
  for (let f = 0; f < 3; f++) {
    const s = new THREE.Shape()
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2, rad = i % 2 ? 0.065 : 0.14
      if (i) s.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); else s.moveTo(rad, 0)
    }
    const g = new THREE.ShapeGeometry(s)
    g.applyMatrix4(mat([0, 0.16, -0.13][f], [0, 0.07, 0.11][f], [0.06, -0.05, 0.02][f], f * 2, 1, 1, 1, -0.9 + f * 0.5, f * 0.4))
    parts.push(g)
  }
  const out = mergeGeometries(parts, false)!.toNonIndexed()
  const n = out.attributes.position.count
  const col = new Float32Array(n * 3).fill(1), fx = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) fx.set([0.2, 0.025, ST.baum, 0], i * 4)
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setAttribute('aFx', new THREE.BufferAttribute(fx, 4))
  return out
}

export class CampView {
  private root = new THREE.Group()
  private u: Uniforms = { uTime: { value: 0 }, uNear: { value: [0, 0, 0, 0, 0, 0] } }
  private ringU = { uTime: this.u.uTime, uAlpha: { value: 0 } }
  private ring: THREE.Mesh
  private lamps: THREE.InstancedMesh
  private lampGlow: THREE.InstancedMesh
  private lampPos = lanternSpots()
  private cleared = -1
  private orbs: THREE.InstancedMesh
  private stars: THREE.Mesh
  private fire = new THREE.PointLight(0xff8a38, 16, 13, 1.6)
  private forge = new THREE.PointLight(0xff6020, 18, 9, 1.6)
  private catHead = new THREE.Group()
  private catTail = new THREE.Group()
  private catLook = 0

  constructor(scene: THREE.Scene) {
    const r = rng(20241227)
    const b = new Builder()
    const sp: Spots = { motes: [], smoke: [], flames: [], flutter: [], glows: [], shades: [], blossoms: [] }
    const stars: V3[] = []
    const floor = (cx: number, cz: number) => {
      // gleiche Form wie das Raster aus makeCamp()
      if (cx < 0 || cz < 0 || cx >= 20 || cz >= 16) return false
      return Math.abs((cx + 0.5 - 10) / 8.4) ** 3.2 + Math.abs((cz + 0.5 - 8) / 6.4) ** 3.2 <= 1
    }

    setDetail(0.65) // Rundungen sparsam
    gate(b, sp, r)
    tree(b, sp, r, stars)
    forge(b, sp, r)
    lectern(b, sp, r)
    campfire(b, sp, r)
    decks(b, sp, r)
    rim(b, sp, r, floor)
    paths(b, r)
    groundCover(b, sp, r, floor)

    // Etagen-Laternen: Halter und Gestell fest, der Papierkörper als Instanz
    b.st = ST.tor
    for (const [x, y, z] of this.lampPos) {
      b.rod('holz', [[x, y + 0.62, 3.5], [x, y + 0.62, z + 0.05]], 0.05, WOOD_D)
      b.rod('metall', [[x, y + 0.62, z], [x, y + 0.4, z]], 0.015, GOLD)
      lanternBody(b, x, y, z, 1.05)
    }
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9).scale(0.31, 0.34, 0.31), new THREE.MeshBasicMaterial(), this.lampPos.length)
    this.lampPos.forEach(([x, y, z], i) => { this.lamps.setMatrixAt(i, mat(x, y, z)); this.lamps.setColorAt(i, _c.setHex(0x000000)) })

    // Stein-Katze: Körper fest, Kopf und Schwanz bewegen sich
    b.st = 0
    const CX = 17.3, CZ = 23.4, CAT = 0xa89cc0
    b.add('stein', ball(0.24, 0.25, 0.3, 12, 9), CAT, { p: [CX, 0.27, CZ - 0.04] })
    b.add('stein', ball(0.17, 0.24, 0.16, 10, 8), 0xd8ccd8, { p: [CX, 0.34, CZ + 0.14] })
    for (const s of [-1, 1]) {
      b.add('stein', ball(0.08, 0.06, 0.12, 8, 6), 0xd8ccd8, { p: [CX + s * 0.11, 0.06, CZ + 0.27] })
      b.add('stein', ball(0.11, 0.14, 0.18, 8, 6), CAT, { p: [CX + s * 0.2, 0.14, CZ - 0.08] })
    }
    b.add('stoff', hoop(0.17, 0.03, 14), CLOTH_R, { p: [CX, 0.53, CZ + 0.08], r: [0.2, 0, 0] })
    b.add('metall', ball(0.055, 0.055, 0.055, 8, 6), GOLD, { p: [CX, 0.48, CZ + 0.27], glow: 0.4 })
    sp.shades.push({ m: mat(CX, 0.02, CZ, 0, 1.1), k: 0.55 })

    setDetail(1)

    // ---- feste Netze
    const mats: Record<Bucket, THREE.MeshStandardMaterial> = {
      stein: patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: textureSet('stein').map, normalMap: textureSet('stein').normalMap, roughness: 0.9 }), this.u, 'stein'),
      holz: patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: textureSet('holz').map, normalMap: textureSet('holz').normalMap, roughness: 0.75 }), this.u, 'holz'),
      ziegel: patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: textureSet('ziegel').map, normalMap: textureSet('ziegel').normalMap, roughness: 0.6, side: THREE.DoubleSide }), this.u, 'ziegel'),
      metall: patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.36, emissive: 0x241404 }), this.u, 'metall'),
      stoff: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), this.u, 'stoff'),
    }
    for (const k of BUCKETS) {
      const m = new THREE.Mesh(b.done(k), mats[k])
      m.castShadow = k !== 'metall' && k !== 'stoff'; m.receiveShadow = true
      this.root.add(m)
    }
    this.root.add(this.lamps)

    // Katzenkopf und -schwanz
    const catMat = new THREE.MeshStandardMaterial({ color: CAT, roughness: 0.85, emissive: 0x181020 })
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 2.2, 1.9) })
    const head: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.22, 14, 10).scale(1.08, 0.92, 0.98)]
    for (const s of [-1, 1]) head.push(new THREE.ConeGeometry(0.09, 0.2, 5).applyMatrix4(mat(s * 0.14, 0.2, 0, 0, 1, 1, 1, 0, -s * 0.35)))
    const eyes = mergeGeometries([-1, 1].map(s => new THREE.SphereGeometry(0.048, 8, 6).scale(1, 1.25, 0.5).translate(s * 0.09, 0.03, 0.205)))!
    this.catHead.add(new THREE.Mesh(mergeGeometries(head)!, catMat), new THREE.Mesh(eyes, eyeMat))
    this.catHead.position.set(CX, 0.72, CZ + 0.08)
    this.catTail.add(new THREE.Mesh(tube([[0, 0, 0], [0.28, -0.02, -0.14], [0.45, 0.14, 0], [0.42, 0.42, 0.04]], [0.07, 0.065, 0.055, 0.03], 8), catMat))
    this.catTail.position.set(CX + 0.05, 0.12, CZ - 0.26)
    this.root.add(this.catHead, this.catTail)

    // Blüten
    const bloom = new THREE.InstancedMesh(blossomGeo(), patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), this.u, 'bluete'), sp.blossoms.length)
    sp.blossoms.forEach((q, i) => { bloom.setMatrixAt(i, q.m); bloom.setColorAt(i, _c.setHex(q.c)) })
    this.root.add(bloom)

    // Lichtknoten, die um den Baum kreisen
    this.orbs = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 9)
    for (let i = 0; i < 9; i++) this.orbs.setColorAt(i, _c.setRGB(i % 3 === 0 ? 2.6 : 1.1, i % 3 === 1 ? 1.2 : 1.9, i % 3 === 0 ? 1.0 : 2.8))
    this.orbs.frustumCulled = false
    this.root.add(this.orbs)

    // Bodenlicht und Kontaktschatten
    const pool = (list: { m: THREE.Matrix4; c: number; k: number; flick: number }[], frag: string, blend: THREE.Blending, order: number) => {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
      g.setAttribute('iFlick', new THREE.InstancedBufferAttribute(Float32Array.from(list, q => q.flick), 1))
      const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
        vertexShader: POOL_VERT, fragmentShader: frag, uniforms: { uTime: this.u.uTime }, transparent: true, depthWrite: false,
        blending: blend, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }), list.length)
      list.forEach((q, i) => { m.setMatrixAt(i, q.m); m.setColorAt(i, _c.setHex(q.c).multiplyScalar(q.k)) })
      m.renderOrder = order
      m.frustumCulled = false
      this.root.add(m)
      return m
    }
    pool(sp.shades.map(q => ({ m: q.m, c: 0xffffff, k: q.k, flick: 0 })), SHADE_FRAG, THREE.NormalBlending, 1)
    pool(sp.glows, GLOW_FRAG, THREE.AdditiveBlending, 2)
    // Lichthöfe der Etagen-Laternen an der Wand
    this.lampGlow = pool(this.lampPos.map(([x, y, z]) => ({ m: mat(x, y, z - 0.45, 0, 2.4, 1, 2.4, Math.PI / 2), c: 0, k: 1, flick: 0.4 })), GLOW_FRAG, THREE.AdditiveBlending, 2)

    // Licht im Tor
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.6), new THREE.ShaderMaterial({
      vertexShader: PLANE_VERT, fragmentShader: PORTAL_FRAG, uniforms: { uTime: this.u.uTime, uNear: this.u.uNear },
    }))
    portal.position.set(20, 2.3, 3.55)
    this.root.add(portal)

    // Teilchen
    const fly = [[10, 23.5], [30, 24], [7, 16], [33, 16], [16, 11], [25, 25], [5, 8], [35, 8], [24, 11]]
    for (const [x, z] of fly) for (let i = 0; i < 5; i++) sp.motes.push([x + (r() - 0.5) * 2, 0.6 + r() * 1.6, z + (r() - 0.5) * 2, 0, r(), 0.13 + r() * 0.05])
    for (let i = 0; i < 60; i++) sp.flutter.push([2 + r() * 34, 3 + r() * 3, 5 + r() * 22, 0, r(), 2])
    const inst = (list: number[][], m: THREE.ShaderMaterial) => {
      const mesh = new THREE.Mesh(points(list, [3, 3]), m)
      mesh.frustumCulled = false
      this.root.add(mesh)
      return mesh
    }
    const time = { uTime: this.u.uTime }
    inst(sp.smoke, new THREE.ShaderMaterial({ vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, uniforms: time, defines: { SMOKE: '' }, transparent: true, depthWrite: false })).renderOrder = 3
    inst(sp.flames, add({ vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, uniforms: time })).renderOrder = 4
    inst(sp.motes, add({ vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, uniforms: time })).renderOrder = 5
    // Glühwürmchen der ersten Nacht
    const night: number[][] = []
    for (let i = 0; i < 140; i++) night.push([4 + r() * 32, 0.4 + r() * 3, 5 + r() * 23, 0, r(), 0.1 + r() * 0.08])
    this.stars = inst(night, add({ vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, uniforms: time }))
    inst(sp.flutter, new THREE.ShaderMaterial({ vertexShader: FLUTTER_VERT, fragmentShader: FLUTTER_FRAG, uniforms: time, side: THREE.DoubleSide }))

    // Goldring unter der Station, bei der der Held steht
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), add({ vertexShader: PLANE_VERT, fragmentShader: RING_FRAG, uniforms: this.ringU, polygonOffset: true, polygonOffsetFactor: -3 }))
    this.ring.renderOrder = 6
    this.ring.visible = false
    this.root.add(this.ring)

    this.fire.position.set(13, 2.3, 21.3)
    this.forge.position.set(30.8, 1.5, 13.4)
    this.root.add(this.fire, this.forge)
    this.root.visible = false
    scene.add(this.root)
    this.setCleared(0)
  }

  private setCleared(n: number): void {
    n = Math.max(0, Math.min(this.lampPos.length, Math.floor(n)))
    if (n === this.cleared) return
    this.cleared = n
    for (let i = 0; i < this.lampPos.length; i++) {
      const on = i < n
      this.lamps.setColorAt(i, on ? _c.setRGB(2.2, 1.15, 0.4) : _c.setRGB(0.07, 0.04, 0.09))
      this.lampGlow.setColorAt(i, on ? _c.setRGB(0.5, 0.24, 0.07) : _c.setRGB(0, 0, 0))
    }
    this.lamps.instanceColor!.needsUpdate = true
    this.lampGlow.instanceColor!.needsUpdate = true
    this.stars.visible = n >= 10
  }

  show(on: boolean, o?: { cleared: number }): void {
    this.root.visible = on
    if (o) this.setCleared(o.cleared)
    if (on && this.cleared >= 10) this.nightfall()
  }

  /** Nach dem Ende ist es Nacht. Die Umgebung setzt bei jedem Neubau ihr Licht selbst zurück, darum kein Rückweg. */
  private nightfall(): void {
    const scene = this.root.parent as THREE.Scene
    scene.traverse((o) => {
      if (o instanceof THREE.HemisphereLight) { o.color.set(0x5868b8); o.groundColor.set(0x3c2c50); o.intensity = 1.15 }
      else if (o instanceof THREE.DirectionalLight) {
        if (o.castShadow) { o.color.set(0x9ab4ff); o.intensity = 1.9 } else { o.color.set(0x5060c0); o.intensity = 0.4 }
      }
      const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms
      if (!u) return
      if (u.uStars) { u.uStars.value = 1; u.uTop.value.set(0x060818); u.uHorizon.value.set(0x26285c); u.uLow.value.set(0x10142e); u.uSun.value.set(0x304080) }
      if (u.uEdge) { u.uLit.value.set(0x5464b0); u.uShade.value.set(0x1a1e48); u.uFar.value.set(0x0e1230) }
      if (u.uHaze) { u.uHaze.value.set(0x0e1230); u.uLow?.value.set(0x182448); u.uMid?.value.set(0x223058); u.uHigh?.value.set(0x2c2c50); u.uWater?.value.set(0x7090e0); u.uLights.value = 1.4 }
    })
    scene.fog?.color.set(0x1e2450)
    ;(scene.background as THREE.Color | null)?.set(0x10142e)
  }

  sync(time: number, dt: number, near: StationId | null): void {
    if (!this.root.visible) return
    this.u.uTime.value = time
    const w = this.u.uNear.value, id = near ? ST[near] : 0
    const k = 1 - Math.exp(-dt * 7)
    for (let i = 1; i < 6; i++) w[i] += ((i === id ? 1 : 0) - w[i]) * k
    if (near) {
      const s = SPOT[near]
      if (this.ring.position.x !== s.x || this.ring.position.z !== s.z) {
        this.ring.position.set(s.x, 0.09, s.z)
        this.ringU.uAlpha.value = 0
      }
      this.ring.visible = true
    }
    const a = this.ringU.uAlpha
    a.value += ((near ? 1 : 0) - a.value) * k
    if (a.value < 0.01) this.ring.visible = false
    this.ring.scale.setScalar((near ? SPOT[near].ring : this.ring.scale.x) * (0.8 + 0.2 * Math.min(1, a.value)))

    const flick = Math.sin(time * 11) * 0.09 + Math.sin(time * 23 + 1) * 0.06 + Math.sin(time * 5) * 0.05
    this.fire.intensity = 16 * (1 + flick) * (1 + w[5] * 0.35)
    this.forge.intensity = 18 * (1 - flick + 0.8 * Math.pow(Math.max(0, Math.sin(time * 3.1)), 12)) * (1 + w[3] * 0.35)

    // Lichtknoten kreisen, beim Baum schneller und weiter
    for (let i = 0; i < 9; i++) {
      const t = time * (0.35 + (i % 3) * 0.08) + i * 2.1
      const rad = 2.0 + (i % 3) * 0.55 + w[2] * 0.3
      const s = 0.75 + 0.3 * Math.sin(time * 3 + i * 1.7) + w[2] * 0.35
      _m.makeScale(s, s, s)
      _m.setPosition(9 + Math.cos(t) * rad, 2.4 + (i % 4) * 0.75 + Math.sin(time * 1.3 + i) * 0.3, 12.8 + Math.sin(t) * rad * 0.8)
      this.orbs.setMatrixAt(i, _m)
    }
    this.orbs.instanceMatrix.needsUpdate = true

    // Die Katze schaut zur Station, bei der man steht
    const goal = near ? Math.max(-1.1, Math.min(1.1, Math.atan2(SPOT[near].x - 17.3, Math.abs(SPOT[near].z - 23.5) + 4))) : Math.sin(time * 0.37) * 0.45
    this.catLook += (goal - this.catLook) * Math.min(1, dt * 3)
    this.catHead.rotation.set(Math.sin(time * 1.1) * 0.05, this.catLook, Math.sin(time * 0.53) * 0.1)
    this.catTail.rotation.y = Math.sin(time * 1.6) * 0.35
  }
}
