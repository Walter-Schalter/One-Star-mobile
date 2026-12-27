// Bildnachbearbeitung: HDR-Ziel -> SSAO (halbe Auflösung) -> Bloom -> Schluss-Pass (Tonemapping, Farbabstimmung, Vignette).
import * as THREE from 'three'
import type { Quality } from './quality'

/** Farbabstimmung eines Bereichs, kommt von Environment.grade. */
export interface Grade {
  exposure: number
  /** Tönung der Schatten / Lichter (Farbe, 0x808080 = neutral) */
  shadows: number
  highlights: number
  saturation: number
  contrast: number
  vignette: number
  bloom: number
  /** ab dieser Helligkeit glüht etwas */
  threshold: number
  ao: number
}

export const NEUTRAL_GRADE: Grade = {
  exposure: 1, shadows: 0x808080, highlights: 0x808080, saturation: 1, contrast: 1, vignette: 0.2, bloom: 0.7, threshold: 1, ao: 0.7,
}

const LEVELS: Record<Quality, number> = { niedrig: 3, mittel: 5, hoch: 6 }
const SAMPLES: Record<Quality, number> = { niedrig: 0, mittel: 2, hoch: 4 }
const AO_TAPS: Record<Quality, number> = { niedrig: 0, mittel: 8, hoch: 14 }
const MAX_DPR: Record<Quality, number> = { niedrig: 1, mittel: 1.25, hoch: 1.75 }

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const DEPTH_UTIL = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProjInv;
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}`

// Ergebnis: r = Verdeckung (1 = frei), g = lineare Tiefe für die Unschärfe
const AO_FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec2 uTexel;
uniform float uScale; // Pixel je Meter bei Abstand 1, relativ zur Bildhöhe
uniform float uAspect;
${DEPTH_UTIL}
void main() {
  vec3 p = viewPos(vUv);
  float d = -p.z;
  if (d > 120.0) { gl_FragColor = vec4(1.0, d, 0.0, 1.0); return; }
  // Normale aus der Tiefe, jeweils die flachere Seite nehmen
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p, l = p - viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - p, b = p - viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float radius = 0.9;
  float screenR = radius * uScale / d;
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float occ = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float f = (float(i) + 0.5) / float(TAPS);
    float a = float(i) * 2.39996 + rot;
    vec2 off = vec2(cos(a) / uAspect, sin(a)) * screenR * sqrt(f);
    vec3 v = viewPos(vUv + off) - p;
    float len = length(v);
    float falloff = 1.0 - smoothstep(radius * 0.7, radius * 1.8, len);
    occ += max(0.0, dot(n, v / max(len, 1e-4)) - 0.12) * falloff;
  }
  occ = clamp(1.0 - occ / float(TAPS) * 2.2, 0.0, 1.0);
  gl_FragColor = vec4(occ, d, 0.0, 1.0);
}`

const BLUR_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uDir;
void main() {
  vec2 c = texture2D(tSrc, vUv).rg;
  float sum = c.r, w = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tSrc, vUv + uDir * float(i)).rg;
    float k = exp(-abs(s.g - c.g) * 3.0) * (1.0 - abs(float(i)) * 0.2);
    sum += s.r * k; w += k;
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`

const DOWN_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform bool uFirst;
vec3 tap(vec2 o) {
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  if (uFirst) {
    // NaN/Inf abfangen, sehr helle Einzelpixel begrenzen (kein Flimmern)
    c = min(max(c, vec3(0.0)), vec3(5.0));
    float m = max(c.r, max(c.g, c.b));
    float soft = clamp(m - uThreshold + 0.3, 0.0, 0.6);
    c *= max(soft * soft / 1.2, m - uThreshold) / max(m, 1e-4);
  }
  return c;
}
void main() {
  vec3 c = tap(vec2(0.0)) * 4.0;
  c += tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
  gl_FragColor = vec4(c / 8.0, 1.0);
}`

const UP_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += (texture2D(tSrc, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(uTexel.x, 0.0)).rgb
      + texture2D(tSrc, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
  c += texture2D(tSrc, vUv + uTexel).rgb + texture2D(tSrc, vUv - uTexel).rgb
     + texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`

const FINAL_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tAo;
uniform float uBloom, uAo, uExposure, uSat, uContrast, uVignette, uImpulse, uTime;
uniform vec3 uShadows, uHighlights;
uniform vec4 uFlash;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 uv = vUv, c = vUv - 0.5;
  vec3 col;
  if (uImpulse > 0.001) {
    float r = length(c);
    uv -= c * uImpulse * 0.04 * sin(clamp(r * 2.0, 0.0, 1.0) * 3.14159);
    vec2 ca = c * uImpulse * 0.009;
    col = vec3(texture2D(tScene, uv - ca).r, texture2D(tScene, uv).g, texture2D(tScene, uv + ca).b);
  } else col = texture2D(tScene, uv).rgb;
  col = max(col, vec3(0.0));
#ifdef USE_AO
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float ao = texture2D(tAo, uv).r;
  // Leuchtendes und Effekte bleiben unberührt, Schatten leicht bläulich statt schwarz
  float k = (1.0 - ao) * uAo * (1.0 - smoothstep(0.7, 1.4, lum));
  col *= mix(vec3(1.0), vec3(0.22, 0.17, 0.34), k);
#endif
  // Bloom mit weicher Obergrenze, danach Spitzen stauchen: viele Effekte übereinander werden nie reinweiß
  vec3 glanz = texture2D(tBloom, uv).rgb * uBloom;
  col += glanz / (1.0 + max(glanz.r, max(glanz.g, glanz.b)) * 2.2);
  float spitze = max(col.r, max(col.g, col.b));
  if (spitze > 0.8) col *= (0.8 + (spitze - 0.8) / (1.0 + (spitze - 0.8) * 2.2)) / spitze;
  col = aces(col * uExposure);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(1.0), uShadows * 2.0, (1.0 - smoothstep(0.0, 0.45, l)));
  col *= mix(vec3(1.0), uHighlights * 2.0, smoothstep(0.35, 1.0, l));
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSat);
  // Ausgabe in sRGB, Kontrast im Wahrnehmungsraum
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
  float v = smoothstep(0.35, 0.85, length(c * vec2(1.0, 0.9)));
  col *= mix(vec3(1.0), vec3(0.5, 0.42, 0.62), v * uVignette * 2.0);
  col = mix(col, uFlash.rgb, uFlash.a);
  col += (fract(sin(dot(gl_FragCoord.xy + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`

function pass(frag: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, blending, depthTest: false, depthWrite: false, transparent: blending !== THREE.NoBlending })
}
const u = (value: unknown): THREE.IUniform => ({ value })

export class Pipeline {
  readonly renderer: THREE.WebGLRenderer
  private quality: Quality
  private width = 1
  private height = 1
  private dpr = 1
  private hdr!: THREE.WebGLRenderTarget
  private aoA: THREE.WebGLRenderTarget | null = null
  private aoB: THREE.WebGLRenderTarget | null = null
  private mips: THREE.WebGLRenderTarget[] = []
  private quad: THREE.Mesh
  private quadScene = new THREE.Scene()
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private aoMat: THREE.ShaderMaterial
  private blurMat = pass(BLUR_FRAG, { tSrc: u(null), uDir: u(new THREE.Vector2()) })
  private downMat = pass(DOWN_FRAG, { tSrc: u(null), uTexel: u(new THREE.Vector2()), uThreshold: u(1), uFirst: u(false) })
  private upMat = pass(UP_FRAG, { tSrc: u(null), uTexel: u(new THREE.Vector2()) }, THREE.AdditiveBlending)
  private finalMat: THREE.ShaderMaterial
  private flashA = 0
  private imp = 0
  private time = 0
  private bloomStrength = NEUTRAL_GRADE.bloom

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NoToneMapping
    // Zähler über alle Durchgänge eines Bildes (renderer.info)
    this.renderer.info.autoReset = false
    this.aoMat = pass(AO_FRAG, { tDepth: u(null), uProjInv: u(new THREE.Matrix4()), uTexel: u(new THREE.Vector2()), uScale: u(1), uAspect: u(1) })
    this.finalMat = pass(FINAL_FRAG, {
      tScene: u(null), tBloom: u(null), tAo: u(null), uBloom: u(0), uAo: u(0.7), uExposure: u(1), uSat: u(1), uContrast: u(1),
      uVignette: u(0.2), uImpulse: u(0), uTime: u(0), uShadows: u(new THREE.Vector3(0.5, 0.5, 0.5)),
      uHighlights: u(new THREE.Vector3(0.5, 0.5, 0.5)), uFlash: u(new THREE.Vector4()),
    })
    const tri = new THREE.BufferGeometry()
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.quad = new THREE.Mesh(tri, this.finalMat)
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
    this.setGrade(NEUTRAL_GRADE)
    this.width = canvas.clientWidth || canvas.width || 1280
    this.height = canvas.clientHeight || canvas.height || 720
    this.dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio
    this.build()
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return
    this.quality = q
    this.build()
  }

  resize(w: number, h: number, dpr: number): void {
    this.width = w; this.height = h; this.dpr = dpr
    this.build()
  }

  setGrade(g: Grade): void {
    const m = this.finalMat.uniforms
    this.bloomStrength = g.bloom
    m.uExposure.value = g.exposure; m.uSat.value = g.saturation; m.uContrast.value = g.contrast
    m.uVignette.value = g.vignette; m.uAo.value = g.ao
    // Tönungen als Anzeigewerte lesen (ohne Farbraum-Umrechnung)
    const set = (v: THREE.Vector3, c: number) => v.set(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
    set(m.uShadows.value, g.shadows); set(m.uHighlights.value, g.highlights)
    this.downMat.uniforms.uThreshold.value = g.threshold
  }

  /** kurzes Aufblitzen des ganzen Bildes, strength 0..1 */
  flash(color: number, strength: number): void {
    if (strength < this.flashA) return
    this.flashA = Math.min(1, strength)
    const f = this.finalMat.uniforms.uFlash.value as THREE.Vector4
    f.x = ((color >> 16) & 255) / 255; f.y = ((color >> 8) & 255) / 255; f.z = (color & 255) / 255
  }

  /** Verzerrungs- und Farbsaum-Stoß für Ultimates, strength 0..1 */
  impulse(strength: number): void { this.imp = Math.max(this.imp, Math.min(1.5, strength)) }

  private build(): void {
    const q = this.quality
    const dpr = Math.min(this.dpr, MAX_DPR[q])
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.width, this.height, false)
    const w = Math.max(2, Math.floor(this.width * dpr)), h = Math.max(2, Math.floor(this.height * dpr))
    this.disposeTargets()
    const opts = { type: THREE.HalfFloatType, depthBuffer: false }
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: SAMPLES[q] })
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1)
    if (AO_TAPS[q]) {
      this.hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
      this.aoA = new THREE.WebGLRenderTarget(hw, hh, opts)
      this.aoB = new THREE.WebGLRenderTarget(hw, hh, opts)
      this.aoMat.defines = { TAPS: AO_TAPS[q] }
      this.aoMat.needsUpdate = true
    }
    for (let i = 0; i < LEVELS[q]; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), opts))
    this.finalMat.defines = AO_TAPS[q] ? { USE_AO: 1 } : {}
    this.finalMat.needsUpdate = true
  }

  private draw(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.quadScene, this.quadCam)
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number): void {
    const r = this.renderer
    this.time += dt
    r.info.reset()
    r.setRenderTarget(this.hdr)
    r.render(scene, camera)
    const autoClear = r.autoClear
    const fm = this.finalMat.uniforms

    if (this.aoA && this.aoB) {
      const m = this.aoMat.uniforms
      const proj = (camera as THREE.PerspectiveCamera).projectionMatrix
      m.tDepth.value = this.hdr.depthTexture
      m.uProjInv.value.copy((camera as THREE.PerspectiveCamera).projectionMatrixInverse)
      m.uTexel.value.set(1 / this.aoA.width, 1 / this.aoA.height)
      m.uScale.value = proj.elements[5] * 0.5
      m.uAspect.value = this.aoA.width / this.aoA.height
      this.draw(this.aoMat, this.aoA)
      this.blurMat.uniforms.tSrc.value = this.aoA.texture
      this.blurMat.uniforms.uDir.value.set(1 / this.aoA.width, 0)
      this.draw(this.blurMat, this.aoB)
      this.blurMat.uniforms.tSrc.value = this.aoB.texture
      this.blurMat.uniforms.uDir.value.set(0, 1 / this.aoA.height)
      this.draw(this.blurMat, this.aoA)
      fm.tAo.value = this.aoA.texture
    }

    let src: THREE.Texture = this.hdr.texture, sw = this.hdr.width, sh = this.hdr.height
    const d = this.downMat.uniforms
    for (let i = 0; i < this.mips.length; i++) {
      d.tSrc.value = src; d.uTexel.value.set(1 / sw, 1 / sh); d.uFirst.value = i === 0
      this.draw(this.downMat, this.mips[i])
      src = this.mips[i].texture; sw = this.mips[i].width; sh = this.mips[i].height
    }
    r.autoClear = false
    const up = this.upMat.uniforms
    for (let i = this.mips.length - 1; i > 0; i--) {
      const s = this.mips[i]
      up.tSrc.value = s.texture; up.uTexel.value.set(1 / s.width, 1 / s.height)
      this.draw(this.upMat, this.mips[i - 1])
    }
    r.autoClear = autoClear

    this.flashA = Math.max(0, this.flashA - dt * 3.2)
    this.imp = Math.max(0, this.imp - dt * (1.2 + this.imp * 2))
    fm.tScene.value = this.hdr.texture
    fm.tBloom.value = this.mips[0].texture
    // Summe aller Stufen -> durch die Stufenzahl teilen
    fm.uBloom.value = (this.bloomStrength * 2.2) / this.mips.length
    fm.uImpulse.value = this.imp
    fm.uTime.value = this.time
    fm.uFlash.value.w = this.flashA * 0.85
    this.draw(this.finalMat, null)
  }

  private disposeTargets(): void {
    this.hdr?.depthTexture?.dispose()
    this.hdr?.dispose()
    this.aoA?.dispose(); this.aoB?.dispose()
    this.aoA = this.aoB = null
    for (const m of this.mips) m.dispose()
    this.mips.length = 0
  }
}
