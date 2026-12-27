// Alle Kampfeffekte. Ereignisse kommen über handle(), laufende Dinge aus dem Zustand über sync().
// Alles instanziert: je Art ein Stapel (Batch) mit gleichem 24-Werte-Layout, vormultipliziertes Alpha.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CELL, VOID, type Grid } from '../sim/grid'
import type { Element, Field, GameEvent, Hero, Pickup, PickupKind, ProjKind, Projectile, Telegraph, WeaponId } from '../sim/types'
import { COMBOS } from '../data/combos'
import { ELEMENT_COLORS, HOSTILE, SKILL_ELEMENT } from './palette'
import { MODE, Particles, SICHT, SICHT_F, TILE } from './particles'
import { rankSize } from '../data/skills'
import type { Quality } from './quality'

export interface VfxWorld {
  hero: Hero
  projectiles: Projectile[]
  fields: Field[]
  telegraphs: Telegraph[]
  pickups: Pickup[]
  time: number
}

// ---------------------------------------------------------------- Farben

type Col = THREE.Color
const C = (hex: number): Col => new THREE.Color(hex)
interface Pal { kern: Col; haupt: Col; rand: Col; hex: number }
const pal = (kern: number, haupt: number, rand: number): Pal => ({ kern: C(kern), haupt: C(haupt), rand: C(rand), hex: haupt })
const EC = {} as Record<Element, Pal>
for (const k of Object.keys(ELEMENT_COLORS) as Element[]) {
  const c = ELEMENT_COLORS[k]
  EC[k] = pal(c.kern, c.haupt, c.rand)
}
const FEIND = pal(0xffe3ea, HOSTILE, 0x47000f)
// kräftiger als die helle Grundpalette, sonst brennen Klinge und Blitz weiß aus
EC.klinge = pal(0xfff8ee, 0xffb238, 0xd8204a)
EC.blitz = pal(0xfff8c0, 0xffc800, 0xc85a00)
const GOLD = pal(0xfff6c8, 0xffc53d, 0xb05a00)
const FLAMME = pal(0xffd23a, 0xff5a0a, 0xa30f08)
const VIOLETT = pal(0xd29aff, 0x8a2cff, 0x1c0650)
const HEIL = pal(0xeaffea, 0x54e58a, 0x0f7a4a)
const WAFFE: Record<WeaponId, Pal> = {
  startklinge: EC.klinge, sturmdolche: pal(0xffffff, 0x8ff2d0, 0x1f8a8a), turmhammer: pal(0xfff6e0, 0xffa53d, 0x8a2f10),
  sternbogen: pal(0xffffff, 0x9fe0ff, 0x2b54c0), kettensichel: pal(0xfff0f4, 0xff6a8a, 0x6a1030),
}
/** Waffenfarbe ohne weißen Kern, für Dauer-Effekte um den Helden */
const zahm = (p: Pal): Pal => ({ kern: p.haupt.clone().lerp(new THREE.Color(0xffffff), 0.3), haupt: p.haupt, rand: p.rand, hex: p.hex })
const WIRBEL = Object.fromEntries(Object.entries(WAFFE).map(([k, p]) => [k, zahm(p)])) as Record<WeaponId, Pal>
const WEISS = C(0xffffff)
const TUSCHE = C(0x140d22)
const RAUCH = C(0x55414a)
const RAUCH2 = C(0x8a7a74)
const STAUB = C(0xb59e86)
const STEIN = C(0x55463c)

const TAU = Math.PI * 2
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

// ---------------------------------------------------------------- Shader-Bausteine

const HEAD_V = /* glsl */ `
attribute vec4 iPR; attribute vec4 iS; attribute vec4 iP; attribute vec4 iC0; attribute vec4 iC1; attribute vec4 iC2;
uniform float uTime;
varying vec2 vUv; varying vec4 vS; varying vec4 vP; varying vec4 vC0; varying vec4 vC1; varying vec4 vC2; varying vec3 vN; varying vec3 vV;
#define PASS vS = iS; vP = iP; vC0 = iC0; vC1 = iC1; vC2 = iC2; vN = vec3(0.0, 1.0, 0.0); vV = vec3(0.0, 0.0, 1.0);
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
`

const HEAD_F = SICHT_F + /* glsl */ `
uniform float uTime;
uniform float uDeck;     // < 1, wenn viele Effekte gleichzeitig laufen
float gSchutz = 0.0;     // 1 = gegnerisch, bleibt voll deckend
varying vec2 vUv; varying vec4 vS; varying vec4 vP; varying vec4 vC0; varying vec4 vC1; varying vec4 vC2; varying vec3 vN; varying vec3 vV;
#define PI 3.14159265
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.3 + noise(p * 4.7 + 3.3) * 0.15; }
// Abstand zur nächsten Zellkante (Risse)
float rissnetz(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = vec2(h2(i + g), h2(i + g + 17.3));
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
// weiche Kante mit fester Pixelbreite
float ab(float grenze, float x) { float w = fwidth(x) + 1e-4; return smoothstep(grenze - w, grenze + w, x); }
// Farbe + Deckung: a = Sichtbarkeit, deck 1 = gemalt, 0 = rein additiv
void aus(vec3 col, float a, float deck) {
  a *= mix(uDeck * sicht(), 1.0, gSchutz);
  if (a < 0.004) discard;
  col *= min(1.0, 1.9 / max(max(col.r, col.g), max(col.b, 0.001)));   // Helligkeit deckeln, Farbton bleibt
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * deck);
}
`

// ---- Bodenflächen (Felder, Warnungen, Ringe)
// Boden-Maske: über dem Abgrund nichts zeichnen
const MASKE_F = /* glsl */ `
uniform sampler2D uMask; uniform vec2 uMaskK;
varying vec2 vW;
float boden() { return smoothstep(0.4, 0.6, texture2D(uMask, vW * uMaskK).r); }
`
const GROUND_V = 'varying vec2 vW;\n' + HEAD_V + /* glsl */ `
void main() {
  PASS
  vUv = position.xz;
  float c = cos(iPR.w), s = sin(iPR.w);
  vec2 p = position.xz * iS.xy;
  vec3 w = iPR.xyz + vec3(c * p.x - s * p.y, 0.0, s * p.x + c * p.y);
  vW = w.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

// vP: x = Alter, y = Deckkraft, z = Radius, w = halbe Länge
const FIELD_F = HEAD_F + MASKE_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  float t = vP.x, fade = vP.y, R = vP.z, seed = vS.w * 37.0;
  vec2 m = vUv * vS.xy;           // Meter ab Mitte
  float d = length(m) / R;        // 1 = Rand
  float ang = atan(m.y, m.x);
  vec3 col = vec3(0.0); float a = 0.0, deck = 1.0;
  if (typ == 0) {          // Feuer: verbrannter Boden mit Glutrand
    float n = fbm(m * 1.3 + seed);
    float e = d + (n - 0.5) * 0.35;
    float fl = fbm(m * 2.2 + vec2(0.0, -t * 2.4) + seed);
    float innen = 1.0 - ab(1.0, e);
    col = mix(vec3(0.09, 0.02, 0.01), vC2.rgb, ab(0.5, fl));
    col = mix(col, vC1.rgb, ab(0.66, fl));
    float kante = innen * ab(0.82, e);
    col = mix(col, vC1.rgb * 1.35, kante);
    a = innen * (0.5 + 0.2 * ab(0.5, fl) + 0.3 * kante) + exp(-abs(e - 1.0) * 9.0) * 0.25;
  } else if (typ == 1) {   // Lava: Krater, Kruste, glühende Risse
    float n = fbm(m * 0.8 + seed);
    float e = d + (n - 0.5) * 0.28;
    float cr = rissnetz(m * 0.85 + vec2(fbm(m * 0.7 + t * 0.12), fbm(m * 0.7 - t * 0.1)) * 1.3 + seed);
    float puls = 0.8 + 0.3 * sin(t * 2.2 + fbm(m * 1.1) * 8.0);
    float heiss = smoothstep(1.0, 0.15, d);
    col = mix(vec3(0.07, 0.025, 0.02), vec3(0.2, 0.05, 0.02), noise(m * 4.0));
    col = mix(col, vC1.rgb * 0.95 * puls, 1.0 - ab(0.13 + heiss * 0.09, cr));
    col = mix(col, vC0.rgb * 1.05 * puls, (1.0 - ab(0.04 + heiss * 0.05, cr)));
    col = mix(col, mix(vC1.rgb, vC0.rgb, ab(0.6, fbm(m * 1.7 - t * 0.5))) * 1.15, 1.0 - ab(0.3, d + (n - 0.5) * 0.5));
    float wall = ab(0.86, e);
    col = mix(col, vec3(0.05, 0.02, 0.02), wall);
    col = mix(col, vC1.rgb * 1.2 * puls, ab(0.86, e) * (1.0 - ab(0.91, e)));
    a = (1.0 - ab(1.04, e)) * 0.95;
    if (a < 0.5) { float g = exp(-max(0.0, e - 1.0) * 5.0) * 0.3 * puls; col = vC1.rgb; a = max(a, g); deck = 0.3; }
  } else if (typ == 2) {   // Eis: Glasur mit Facetten
    float e = d + (fbm(m * 1.4 + seed) - 0.5) * 0.3;
    float cr = rissnetz(m * 0.9 + seed);
    float innen = 1.0 - ab(1.0, e);
    col = mix(vC1.rgb * 0.75, vC0.rgb * 1.05, smoothstep(0.35, 0.95, d) * 0.6 + noise(m * 1.5) * 0.25);
    col = mix(col, vec3(1.6), (1.0 - ab(0.045, cr)) * 0.7);
    float spark = step(0.985, h2(floor(m * 7.0))) * step(0.6, sin(t * 5.0 + h2(floor(m * 7.0) + 3.0) * 30.0));
    col += spark * 3.0;
    float kante = innen * ab(0.86, e);
    col = mix(col, vC0.rgb * 1.7, kante);
    col = mix(col, vC2.rgb, ab(0.95, e));
    a = innen * (0.5 + 0.35 * kante + 0.2 * (1.0 - ab(0.045, cr)));
  } else if (typ == 3 || typ == 4) { // Sog / Schlund: Akkretionsspirale
    bool gross = typ == 4;
    float arme = gross ? 5.0 : 3.0;
    float sp = ang * arme + log(d + 0.08) * (gross ? 9.0 : 7.0) + t * (gross ? 6.0 : 7.5);
    float n = fbm(vec2(ang * 3.0 + d * 5.0, d * 9.0 - t * 2.0) + seed);
    float s = sin(sp) + (n - 0.5) * 1.5;
    float aussen = 1.0 - smoothstep(0.55, 1.0, d);
    float loch = gross ? 0.36 : 0.16;
    col = mix(vC2.rgb * 0.5, vC1.rgb * 0.95, ab(0.15, s));
    col = mix(col, vC0.rgb * 1.3, ab(0.8, s));
    a = aussen * (0.22 + 0.55 * ab(0.15, s));
    if (gross) {
      float kern = 1.0 - ab(loch, d);
      col = mix(col, vec3(0.004, 0.0, 0.012), kern);
      a = max(a, kern);
      float ring = exp(-abs(d - loch - 0.03 - (n - 0.5) * 0.05) * 38.0);
      col = mix(col, vC0.rgb * 2.4, clamp(ring * 1.3, 0.0, 1.0)); a = max(a, ring);
      float linse = exp(-abs(fract(d * 3.0 + t * 0.9) - 0.5) * 16.0) * aussen * (1.0 - kern);
      col += vC1.rgb * linse * 0.8; a = max(a, linse * 0.45);
    }
    float rand = 1.0 - smoothstep(0.0, 0.03, abs(d - 0.985));
    col = mix(col, vC1.rgb * 2.0, rand); a = max(a, rand * 0.55);
    deck = 0.85;
  } else if (typ == 5) {   // bleibendes Loch mit Tiefe
    float wob = (fbm(vec2(ang * 3.0, seed)) - 0.5) * 0.16;
    float e = d + wob;
    float innen = 1.0 - ab(1.0, e);
    col = vec3(0.012, 0.004, 0.03);
    for (int i = 1; i <= 3; i++) {  // Wände nach unten, zur Kamera versetzt
      float fi = float(i);
      float q = length(m / R - vec2(0.0, 0.1 * fi)) + wob;
      float r = 1.0 - fi * 0.15;
      float wand = ab(r, q);
      vec3 stein = mix(vec3(0.09, 0.05, 0.16), vec3(0.015, 0.006, 0.04), fi / 3.0) * (0.6 + 0.8 * noise(vec2(ang * 14.0, q * 9.0 + fi)));
      col = mix(col, stein, wand);
      col += vC1.rgb * 0.35 / fi * exp(-abs(q - r) * 45.0);
    }
    float stern = step(0.99, h2(floor(m * 6.0))) * step(e, 0.5);
    col += vC0.rgb * stern * (1.0 + sin(t * 3.0 + h2(floor(m * 6.0)) * 40.0));
    float lippe = exp(-abs(e - 0.97) * 28.0);
    col = mix(col, vC1.rgb * 2.4, clamp(lippe, 0.0, 1.0));
    a = max(innen, lippe * 0.9);
    if (e > 1.0) { col = vC1.rgb; a = max(a, exp(-(e - 1.0) * 9.0) * 0.45); deck = 0.4; }
  } else if (typ == 6 || typ == 7) { // Riss / Raumriss, Linie entlang x
    float L = vP.w;
    float x = m.x / max(L, 0.001);
    float spitz = sqrt(max(0.0, 1.0 - x * x));
    float zick = (noise(vec2(m.x * 0.9, seed)) - 0.5) * R * 0.9 + (noise(vec2(m.x * 3.3, seed + 5.0)) - 0.5) * R * 0.35;
    float q = abs(m.y - zick) / (R * spitz + 0.001);
    if (abs(x) > 1.0) q = 9.0;
    float puls = 0.85 + 0.25 * sin(t * 4.0 + m.x * 2.0);
    float kern = 1.0 - ab(0.22, q), mitte = 1.0 - ab(0.45, q), dunkel = 1.0 - ab(0.62, q);
    col = vC2.rgb * 0.35;
    col = mix(col, vC1.rgb * 1.3 * puls, mitte);
    col = mix(col, typ == 7 ? vec3(0.02, 0.0, 0.05) : vC0.rgb * 1.8 * puls, kern);
    float glow = exp(-q * 2.2) * step(abs(x), 1.0);
    a = max(dunkel * 0.92, glow * 0.45);
    if (dunkel < 0.5) col = vC1.rgb * 1.3;
    float seiten = (1.0 - ab(0.035, rissnetz(m * 1.1 + seed))) * (1.0 - ab(1.1, q));
    col = mix(col, vC1.rgb * 1.8, seiten); a = max(a, seiten * 0.7);
    deck = 0.9;
  } else if (typ == 8) {   // Klingensturm: kreisende Schnitte
    float s = sin(ang * 4.0 - d * 9.0 + t * 14.0) + (noise(vec2(ang * 8.0, d * 7.0 - t * 5.0)) - 0.5);
    float aussen = 1.0 - ab(1.0, d);
    col = mix(vC2.rgb, vC0.rgb * 1.8, ab(0.82, s));
    a = aussen * (0.14 + ab(0.55, s) * 0.55) * smoothstep(0.1, 0.45, d);
    if (vP.w > 0.5) a = aussen * ab(0.55, s) * 0.6 * smoothstep(0.66, 0.9, d);
    float rand = 1.0 - smoothstep(0.0, 0.04, abs(d - 0.97));
    col = mix(col, vC1.rgb * 1.8, rand); a = max(a, rand * 0.7);
  } else if (typ == 9) {   // Dampf
    float n = fbm(m * 1.2 + vec2(t * 0.5, -t * 0.3) + seed);
    col = vec3(0.85, 0.82, 0.86);
    a = ab(0.45, n) * (1.0 - smoothstep(0.6, 1.0, d)) * 0.35;
  } else if (typ == 10 || typ == 11) { // Nachbild / Heilfläche
    float ring = 1.0 - smoothstep(0.02, 0.05, abs(d - 0.93));
    float ring2 = 1.0 - smoothstep(0.0, 0.03, abs(d - 0.75 - 0.03 * sin(t * 3.0)));
    float strich = step(0.5, sin(ang * 16.0 + t * 2.0));
    float welle = exp(-abs(fract(d * 1.4 - t * 0.7) - 0.5) * 9.0) * (1.0 - ab(0.93, d));
    col = mix(vC1.rgb * 1.3, vC0.rgb * 1.8, ring);
    a = max(max(ring * 0.9, ring2 * strich * 0.8), welle * 0.3 + (1.0 - ab(0.93, d)) * 0.12);
    deck = 0.7;
  } else if (typ == 13) {  // Boss-Sog: gefährlicher Strudel, zieht nach innen
    float aussen = 1.0 - ab(1.0, d);
    float s = sin(ang * 4.0 + log(d + 0.12) * 14.0 + t * 8.0);
    float arm = ab(0.2, s);
    col = mix(vec3(0.05, 0.0, 0.018), vC1.rgb * 0.95, arm);
    a = aussen * (0.5 + 0.3 * arm) * (0.55 + 0.45 * smoothstep(0.1, 0.55, d));
    // Pfeilspitzen wandern zur Mitte
    float w = abs(fract(ang * 14.0 / (2.0 * PI)) - 0.5);
    float pfeil = (1.0 - ab(0.07, abs(fract(d * 2.2 + t * 1.3 - w * 0.6) - 0.5))) * step(w, 0.26);
    pfeil *= aussen * ab(0.28, d) * (1.0 - ab(0.92, d));
    col = mix(col, vC1.rgb * 1.7, pfeil); a = max(a, pfeil * 0.9);
    float rand = (1.0 - ab(1.0, d)) * ab(0.945, d);
    col = mix(col, vC1.rgb * 2.0, rand); a = max(a, rand);
    float kontur = ab(1.0, d) * (1.0 - ab(1.03, d));
    col = mix(col, vec3(0.03, 0.0, 0.01), kontur); a = max(a, kontur * 0.85);
    float auge = 1.0 - ab(0.17, d);
    col = mix(col, vec3(0.02, 0.0, 0.01), auge); a = max(a, auge * 0.9);
    float auge2 = exp(-abs(d - 0.18) * 45.0);
    col = mix(col, vC0.rgb * 1.8, auge2); a = max(a, auge2);
  } else {                 // Gegnerfläche: brodelndes Rot
    float n = fbm(m * 2.0 + vec2(0.0, t * 0.9) + seed);
    float e = d + (n - 0.5) * 0.12;
    float innen = 1.0 - ab(1.0, e);
    float blase = 1.0 - ab(0.09, rissnetz(m * 1.5 + vec2(t * 0.3, t * 0.2)));
    float kante = innen * ab(0.86, e);
    col = mix(vC2.rgb, vC1.rgb * 1.1, ab(0.55, n));
    col = mix(col, vC1.rgb * 1.9, blase);
    col = mix(col, vC0.rgb * 2.2, kante);
    a = innen * (0.55 + 0.15 * blase + 0.4 * kante);
    float aussenrand = (1.0 - ab(1.07, e)) * ab(1.0, e);
    col = mix(col, vec3(0.03, 0.0, 0.01), aussenrand); a = max(a, aussenrand * 0.75);
  }
  // Schein läuft vor der Quadratkante auf 0
  a *= typ == 6 || typ == 7 ? (1.0 - smoothstep(0.75, 1.0, abs(vUv.y))) * (1.0 - smoothstep(0.85, 1.0, abs(vUv.x))) : 1.0 - smoothstep(0.82, 0.99, length(vUv));
  if (typ >= 12) gSchutz = 1.0;
  else if (typ < 3 || typ == 6) a *= 0.68;   // eigene Flächen: Boden und Gegner bleiben sichtbar
  aus(col, a * fade * boden(), deck);
}`

// vP: x = Fortschritt, y = Radius, z = Innenradius / halbe Länge, w = Öffnungswinkel. vC0 Rand, vC1 Fläche, vC2 Kontur
const TELE_F = HEAD_F + MASKE_F + /* glsl */ `
uniform float uNurRand;
void main() {
  int typ = int(vS.z + 0.5);
  float p = clamp(vP.x, 0.0, 1.0), R = vP.y;
  vec2 m = vUv * vS.xy;
  float d = length(m);
  float sd;      // Abstand zum Rand in Metern, negativ = innen
  float f;       // Füllkoordinate 0..1
  if (typ == 0) { sd = d - R; f = d / R; }
  else if (typ == 1) {
    float L = vP.z;
    sd = max(abs(m.x) - L, abs(m.y) - R);
    f = (m.x + L) / (2.0 * L);
  } else if (typ == 2) {
    float a = abs(atan(m.y, m.x)), halb = vP.w * 0.5;
    sd = max(d - R, halb < PI ? (a - halb) * max(d, 0.25) : -1.0);
    f = d / R;
  } else {
    float r2 = vP.z;
    sd = max(d - R, r2 - d);
    f = (d - r2) / max(0.001, R - r2);
  }
  if (sd > 0.14) discard;
  float innen = 1.0 - ab(0.0, sd);
  float voll = (1.0 - ab(p, f)) * innen;
  float front = exp(-abs(f - p) * 16.0) * innen * step(f, p + 0.02);
  float blink = p > 0.8 ? 0.5 + 0.5 * step(0.0, sin(uTime * 38.0)) : 0.0;
  float streif = step(0.55, fract((m.x + m.y) * 0.9 - uTime * 0.6));
  vec3 col = mix(vC2.rgb, vC1.rgb, 0.35 + streif * 0.2);
  float a = innen * (0.24 + streif * 0.07);
  col = mix(col, vC1.rgb * (1.15 + blink * 0.6), voll);
  a = max(a, voll * (0.5 + 0.2 * blink));
  col = mix(col, vC0.rgb * 1.2, front); a = max(a, front * 0.9);
  float rand = ab(-0.13, sd) * innen;
  col = mix(col, mix(vC1.rgb * 1.6, vC0.rgb * 1.5, blink), rand); a = max(a, rand);
  float kontur = ab(0.0, sd) * (1.0 - ab(0.11, sd));
  col = mix(col, vec3(0.03, 0.0, 0.015), kontur); a = max(a, kontur * 0.85);
  if (vC1.g < vC1.r * 0.3) {   // Gegner: dunkler Unterleger (dämpft eigene Effekte darunter), klarer heller Rand
    float unter = innen * (1.0 - max(voll, max(front, rand)));
    col = mix(col, col * 0.3, unter * (1.0 - streif * 0.6));
    a = max(a, unter * 0.55);
    float hell = ab(-0.06, sd) * innen;
    col = mix(col, vC0.rgb * 1.8, hell); a = max(a, hell);
    float dunkel = ab(-0.24, sd) * (1.0 - ab(-0.13, sd));
    col = mix(col, vec3(0.03, 0.0, 0.015), dunkel); a = max(a, dunkel * 0.85);
    // Ebene über den Effekten: nur Ränder, damit Figuren darin lesbar bleiben
    if (uNurRand > 0.5) a = max(max(rand, dunkel * 0.8), max(kontur * 0.9, front * 0.6));
  } else if (uNurRand > 0.5) a = max(rand, max(kontur * 0.9, front * 0.6));
  gSchutz = 1.0;
  aus(col, a * vC0.a * boden(), 0.92);
}`

// Ereignis-Ringe am Boden. vP: x = Fortschritt, yzw frei
const DECAL_F = HEAD_F + MASKE_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  float u = vP.x, seed = vS.w * 61.0;
  vec2 q = vUv * 1.3;          // Radius 1 = Sollradius
  float d = length(q), ang = atan(q.y, q.x);
  float aus1 = 1.0 - u;
  float raus = 1.0 - aus1 * aus1 * aus1;
  vec3 col = vec3(0.0); float a = 0.0, deck = 0.85;
  if (typ == 0) {          // Schockring
    float zack = noise(vec2(ang * 9.0, seed)) * 0.6 + noise(vec2(ang * 23.0, seed + 3.0)) * 0.4;
    float vorn = raus * (1.0 + (zack - 0.5) * 0.1);
    float breite = (0.34 * aus1 * aus1 + 0.025 + zack * zack * 0.2 * aus1) * min(1.0, 7.0 / vS.x);
    float x = (vorn - d) / breite;   // 0 = Vorderkante, 1 = Hinterkante
    float band = ab(0.0, x) * (1.0 - ab(1.0, x));
    col = mix(vC0.rgb * 1.3, vC1.rgb * 1.2, ab(0.2, x));
    col = mix(col, vC2.rgb, ab(0.65, x));
    a = band * (1.0 - smoothstep(0.6, 1.0, u));
    float linie = (1.0 - smoothstep(0.0, 0.02, abs(d - vorn - 0.015)));
    col = mix(col, vec3(0.05, 0.02, 0.04), linie * (1.0 - band)); a = max(a, linie * 0.55 * aus1);
    float glut = (1.0 - ab(vorn, d)) * aus1 * aus1 * 0.35;
    if (band < 0.5) col = mix(col, vC1.rgb, step(a, glut));
    a = max(a, glut);
  } else if (typ == 1) {   // Tusche-Portal
    float auf = smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.7, 1.0, u));
    float n = fbm(vec2(ang * 2.5 + d * 4.0 - u * 9.0, d * 5.0) + seed);
    float e = d / max(auf, 0.01) + (n - 0.5) * 0.55;
    float innen = 1.0 - ab(1.0, e);
    col = vec3(0.015, 0.006, 0.03);
    float wirbel = sin(ang * 3.0 + d * 11.0 - u * 16.0);
    col = mix(col, vC2.rgb, ab(0.6, wirbel) * 0.8);
    float kante = innen * ab(0.72, e);
    col = mix(col, vC1.rgb * 1.8, kante);
    a = innen * 0.92;
  } else if (typ == 2) {   // Runenkreis
    float spin = u * 2.5;
    float auf = smoothstep(0.0, 0.18, u);
    float r = d / (0.55 + 0.45 * auf);
    float ring = 1.0 - smoothstep(0.012, 0.035, abs(r - 0.98));
    ring = max(ring, 1.0 - smoothstep(0.006, 0.022, abs(r - 0.82)));
    ring = max(ring, 1.0 - smoothstep(0.005, 0.02, abs(r - 0.45)));
    float w = ang + spin;
    float zeichen = step(0.5, h2(floor(vec2(w * 36.0 / PI, r * 22.0)) + seed)) * step(0.84, r) * step(r, 0.96);
    float ecke = PI / 3.0;
    float hex = r * cos(mod(ang - spin, ecke) - ecke * 0.5);
    float hex2 = r * cos(mod(ang - spin + ecke * 0.5, ecke) - ecke * 0.5);
    ring = max(ring, (1.0 - smoothstep(0.006, 0.022, abs(hex - 0.7))) * 0.9);
    ring = max(ring, (1.0 - smoothstep(0.006, 0.022, abs(hex2 - 0.7))) * 0.9);
    ring = max(ring, zeichen * 0.85);
    float f = (1.0 - smoothstep(0.65, 1.0, u)) * auf;
    col = mix(vC1.rgb * 1.3, vC0.rgb * 1.6, ring);
    a = (ring + (1.0 - ab(0.98, r)) * 0.14) * f;
    deck = 0.6;
  } else if (typ == 3) {   // Lichtfleck
    col = mix(vC1.rgb, vC0.rgb, exp(-d * 3.0)) * 2.0;
    a = exp(-d * d * 3.5) * aus1 * aus1 * 0.8;
    deck = 0.15;
  } else if (typ == 4) {   // Einschlag-Warnung (eigene Farbe): füllt sich
    float innen = 1.0 - ab(1.0, d);
    float voll = 1.0 - ab(u, d);
    float ring = 1.0 - smoothstep(0.015, 0.04, abs(d - 0.985));
    float zacken = step(0.95, d) * step(d, 1.04) * step(0.75, sin(ang * 36.0 + uTime * 3.0));
    float ring2 = 1.0 - smoothstep(0.0, 0.02, abs(d - 1.0 + fract(uTime * 1.8) * 0.9));
    col = vC1.rgb * 1.3;
    a = innen * 0.1 + voll * 0.22 + ring2 * 0.35 * innen;
    float hell = max(ring, zacken * 0.8);
    col = mix(col, vC1.rgb * 2.0, hell); a = max(a, hell);
    deck = 0.8;
  } else if (typ == 5) {   // Glutrisse vom Aufschlag
    float zick = noise(vec2(d * 7.0, ang * 3.0 + seed)) - 0.5;
    float w = ang + zick * 0.45;
    float zelle = floor(w * 11.0 / (2.0 * PI));
    float mitte = abs(fract(w * 11.0 / (2.0 * PI)) - 0.5) * 2.0;
    float laenge = 0.55 + 0.45 * h2(vec2(zelle, seed));
    float strahl = (1.0 - ab(0.22 * (1.0 - d / laenge), mitte * d)) * step(d, laenge);
    float cr = (1.0 - ab(0.07, rissnetz(q * 3.5 + seed))) * step(d, 0.55);
    float r = max(strahl, cr);
    float f = 1.0 - smoothstep(0.45, 1.0, u);
    col = mix(vC2.rgb * 1.4, mix(vC1.rgb * 1.4, vC0.rgb * 1.8, aus1 * aus1 * aus1), aus1);
    a = r * f * step(d, raus * 3.0 + 0.2);
    float scorch = (1.0 - smoothstep(0.35, 0.85, d + zick * 0.3)) * 0.45 * f;
    if (r < 0.5) col = vec3(0.04, 0.02, 0.02);
    a = max(a, scorch);
  } else {                 // Eisblüte
    float w = ang * 12.0 / (2.0 * PI);
    float zelle = floor(w);
    float mitte = abs(fract(w) - 0.5) * 2.0;
    float laenge = (0.55 + 0.45 * h2(vec2(zelle, seed))) * min(1.0, raus * 1.15);
    float spitze = step(mitte, clamp(1.0 - d / max(laenge, 0.01), 0.0, 1.0) * 1.35) * step(d, laenge);
    float innen = 1.0 - ab(0.5 * raus, d);
    float f = 1.0 - smoothstep(0.55, 1.0, u);
    col = mix(vC1.rgb * 1.1, vC0.rgb * 1.8, step(0.5, fract(w)));
    col = mix(col, vC2.rgb, smoothstep(0.7, 1.0, mitte / max(0.01, (1.0 - d / laenge) * 1.35)) * 0.6);
    a = max(spitze * 0.85, innen * 0.35) * f;
  }
  a *= 1.0 - smoothstep(0.88, 1.0, max(abs(vUv.x), abs(vUv.y)));
  aus(col, a * vC0.a * boden(), deck);
}`

// ---- Blickflächen in der Luft. iPR.w = Drehung, iS.xy = halbe Größe, vP.x = Fortschritt
const BILL_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  vUv = position.xy;
  float c = cos(iPR.w), s = sin(iPR.w);
  int typ = int(iS.z + 0.5);
  vec2 p = position.xy;
  if (typ == 4 || typ == 6) p.y += 0.85;   // Fuß am Ankerpunkt
  p *= iS.xy;
  vec4 mv = viewMatrix * vec4(iPR.xyz, 1.0);
  float big = max(iS.x, iS.y);
  float f = max(0.5, 1.0 - min(big * 0.8, 6.0) / max(1.0, -mv.z));
  mv.xyz *= f;
  mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y) * f;
  gl_Position = projectionMatrix * mv;
}`

const BILL_F = HEAD_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  float u = vP.x, seed = vS.w * 53.0;
  vec2 q = vUv;
  float d = length(q), ang = atan(q.y, q.x);
  float aus1 = 1.0 - u;
  vec3 col = vec3(0.0); float a = 0.0, deck = 0.9;
  if (typ == 0) {          // Explosionsblitz: gezackter Stern mit hartem Kern
    float raus = 1.0 - aus1 * aus1 * aus1;
    float n1 = noise(vec2(ang * 4.5, seed)), n2 = noise(vec2(ang * 11.0, seed + 9.0));
    float zacke = 0.42 + 0.58 * pow(n1 * 0.6 + n2 * 0.4, 1.6);
    float e = d / (zacke * (0.35 + 0.65 * raus));
    float loch = smoothstep(0.25, 1.0, u) * 1.25 * (0.75 + 0.5 * noise(vec2(ang * 7.0, seed + 2.0)));
    float form = (1.0 - ab(1.0, e)) * ab(loch, e);
    col = mix(vC0.rgb * 1.7, vC1.rgb * 1.3, ab(0.3, e + u * 0.4));
    col = mix(col, vC2.rgb * 1.0, ab(0.76, e + u * 0.25));
    a = form * (1.0 - smoothstep(0.75, 1.0, u));
    float halo = exp(-d * d * 4.0) * aus1 * aus1 * 0.7;
    if (a < 0.5) { col = mix(vC1.rgb * 1.6, col, a); deck = 0.25; }
    a = max(a, halo);
  } else if (typ == 1) {   // weiches Leuchten
    a = exp(-d * d * 4.0) * (1.0 - smoothstep(0.7, 1.0, d));
    col = mix(vC1.rgb, vC0.rgb * 1.8, exp(-d * d * 14.0));
    a *= aus1; deck = 0.1;
  } else if (typ == 2) {   // Lichtkreuz
    float k = aus1;
    float s = max((1.0 - abs(q.x)) * exp(-abs(q.y) * 34.0 / (k + 0.2)), (1.0 - abs(q.y)) * exp(-abs(q.x) * 34.0 / (k + 0.2)));
    float schraeg = (abs(q.x + q.y), abs(q.x - q.y));
    float s2 = exp(-min(abs(q.x + q.y), abs(q.x - q.y)) * 40.0) * max(0.0, 0.6 - d);
    s = clamp(s + s2 + exp(-d * d * 28.0), 0.0, 1.0);
    col = mix(vC1.rgb * 1.3, vC0.rgb * 2.5, smoothstep(0.4, 0.9, s));
    a = s * (1.0 - u * u); deck = 0.25;
  } else if (typ == 3) {   // Tuscheklecks
    float n = noise(vec2(ang * 5.0, seed)), n2 = noise(vec2(ang * 13.0, seed + 4.0));
    float raus = 1.0 - aus1 * aus1 * aus1 * aus1;
    float r = (0.28 + 0.2 * n + 0.52 * pow(n2, 5.0)) * (0.4 + 0.6 * raus);
    float loch = smoothstep(0.3, 1.0, u) * r * 1.1;
    float form = (1.0 - ab(r, d)) * ab(loch, d + (noise(q * 5.0 + seed) - 0.5) * 0.25);
    col = mix(vC2.rgb, vC1.rgb * 1.2, ab(r - 0.1, d));
    a = form * (1.0 - smoothstep(0.7, 1.0, u)); deck = 1.0;
  } else if (typ == 4) {   // Nachbild des Helden (Kopf, Rumpf, Umrisslicht)
    float kopf = length((q - vec2(0.0, 0.46)) * vec2(1.0, 1.55)) - 0.62;
    float rumpf = length(vec2(q.x * 1.7, max(0.0, abs(q.y + 0.34) - 0.34) * 1.6)) - 0.7;
    float sd = min(kopf, rumpf);
    float form = 1.0 - ab(0.0, sd);
    float rand = form * smoothstep(-0.28, -0.04, sd);
    float zeilen = 0.75 + 0.25 * step(0.4, fract(q.y * 14.0));
    col = mix(vC1.rgb * 1.3, vC0.rgb * 2.4, rand);
    a = form * (0.25 + rand * 0.65) * zeilen * aus1; deck = 0.55;
  } else if (typ == 5) {   // Luftring
    float raus = 1.0 - aus1 * aus1 * aus1;
    float x = (raus * 0.95 - d) / ((0.2 * aus1 + 0.015) * min(1.0, 5.0 / vS.x));
    float band = ab(0.0, x) * (1.0 - ab(1.0, x));
    col = mix(vC0.rgb * 1.3, vC1.rgb * 1.3, ab(0.3, x));
    a = band * (1.0 - u * u) * 0.8; deck = 0.7;
  } else if (typ == 6) {   // Comic-Flamme, unten verankert
    float t = vP.x * 3.2 + seed;     // vP.x = Zeit
    float y = q.y * 0.5 + 0.5;
    float wob = (noise(vec2(q.x * 1.6 + seed, y * 2.4 - t * 1.5)) - 0.5) * 0.9 * y
              + sin(y * 5.0 - t * 2.6) * 0.16 * y;
    float breite = sin(clamp(y * 0.86 + 0.14, 0.0, 1.0) * PI) * (1.0 - y * 0.45);
    float e = abs(q.x + wob) / max(0.001, breite * 0.8);
    float zunge = y + (noise(vec2(q.x * 3.5 - t * 0.3, y * 3.0 - t * 2.2)) - 0.5) * 0.55;
    e = max(e, smoothstep(0.55, 0.97, zunge) * 1.6);
    float form = 1.0 - ab(1.0, e);
    col = vC2.rgb * 1.1;
    col = mix(col, vC1.rgb * 1.1, 1.0 - ab(0.74, e + y * 0.2));
    col = mix(col, vC0.rgb * 1.6, 1.0 - ab(0.4, e + y * 0.55));
    a = form * 0.95; deck = 0.88;
  } else {                 // Schildblase
    float rand = smoothstep(0.6, 0.98, d) * (1.0 - ab(1.0, d));
    float wabe = step(0.86, noise(q * 7.0 + vec2(0.0, uTime))) * (1.0 - ab(1.0, d));
    col = mix(vC1.rgb, vC0.rgb * 2.0, smoothstep(0.85, 1.0, d));
    a = rand * 0.75 + wabe * 0.25; deck = 0.3;
  }
  aus(col, a * vC0.a, deck);
}`

// ---- Kugeln: Feuerball, Sonne, schwarzes Loch. iS.x = Radius, iS.y = Höhenfaktor
const NOISE3 = /* glsl */ `
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  return mix(mix(mix(h1(n), h1(n + 1.0), f.x), mix(h1(n + 57.0), h1(n + 58.0), f.x), f.y),
             mix(mix(h1(n + 113.0), h1(n + 114.0), f.x), mix(h1(n + 170.0), h1(n + 171.0), f.x), f.y), f.z);
}`
const BALL_V = HEAD_V + NOISE3 + /* glsl */ `
varying float vH;
void main() {
  PASS
  int typ = int(iS.z + 0.5);
  float u = iP.x;
  float t = typ == 0 ? u * 2.5 : uTime;
  vec3 n = normalize(position);
  float n1 = n3(n * 2.3 + iS.w * 31.0 + vec3(0.0, -t * 1.6, 0.0));
  float n2 = n3(n * 5.1 - iS.w * 17.0 + vec3(t * 2.0, -t * 2.6, 0.0));
  vH = n1 * 0.65 + n2 * 0.35;
  float amp = typ == 0 ? 0.75 : typ == 1 ? 0.4 : 0.06;
  vec3 p = n * (1.0 + (vH - 0.45) * amp) * iS.x;
  p.y *= iS.y;
  vec4 w = vec4(iPR.xyz + p, 1.0);
  vec4 mv = viewMatrix * w;
  vN = normalize(mat3(viewMatrix) * n);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`
const BALL_F = HEAD_F + /* glsl */ `
varying float vH;
void main() {
  int typ = int(vS.z + 0.5);
  float u = vP.x;
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  vec3 col; float a = 1.0, deck = 1.0;
  if (typ == 0) {          // Feuerkugel: gestufte Bänder, löst sich auf
    float loch = smoothstep(0.3, 1.0, u) * 1.02;
    float n = vH + (noise(gl_FragCoord.xy * 0.03) - 0.5) * 0.12;
    if (n < loch - 0.04) discard;
    float hitze = vH + ndv * 0.55 - u * 0.95;
    col = vC2.rgb * 0.7;
    col = mix(col, vC1.rgb * 1.15, ab(0.45, hitze));
    col = mix(col, vC0.rgb * 1.9, ab(0.86, hitze));
    col = mix(vC1.rgb * 1.8, col, ab(loch + 0.05, n));
    a = 0.95 * (1.0 - smoothstep(0.82, 1.0, u));
    deck = 0.92;
  } else if (typ == 1) {   // Sonne
    float hitze = vH + ndv * 0.45;
    col = vC2.rgb * 1.4;
    col = mix(col, vC1.rgb * 2.4, ab(0.6, hitze));
    col = mix(col, vC0.rgb * 3.6, ab(0.92, hitze));
  } else if (typ == 2) {   // schwarzes Loch: schwarz mit Saum
    col = vec3(0.004, 0.0, 0.01);
    col = mix(col, vC1.rgb * 1.1, smoothstep(0.5, 0.25, ndv) * (0.6 + vH * 0.6));
    col = mix(col, vC0.rgb * 2.4, smoothstep(0.34, 0.14, ndv));
  } else {                 // Schildkugel
    float f = pow(1.0 - ndv, 2.0);
    col = mix(vC1.rgb, vC0.rgb * 2.4, f);
    a = f * 0.9 + 0.04; deck = 0.2;
  }
  aus(col, a * vC0.a, deck);
}`

// ---- Lichtsäulen und Windhose. iS.x = Radius, iS.y = Höhe
const PILLAR_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  int typ = int(iS.z + 0.5);
  float y = position.y;
  vUv = vec2(atan(position.z, position.x) / 6.2831853 + 0.5, y);
  float r = iS.x * (typ == 2 ? mix(0.35, 1.0, y) + sin(y * 9.0 - uTime * 9.0) * 0.08 : mix(1.15, 0.8, y));
  vec3 p = vec3(position.x * r, y * iS.y, position.z * r);
  if (typ == 2) p.xz += vec2(sin(y * 4.0 - uTime * 5.0), cos(y * 3.0 - uTime * 4.0)) * y * 0.35;
  vec4 mv = viewMatrix * vec4(iPR.xyz + p, 1.0);
  vN = mat3(viewMatrix) * vec3(position.x, 0.0, position.z);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`
const PILLAR_F = HEAD_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  float u = vP.x, y = vUv.y;
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float x = vUv.x * 14.0 + vS.w * 9.0;
  vec3 col; float a, deck;
  if (typ == 2) {
    float s = noise(vec2(vUv.x * 18.0 + y * 7.0 - uTime * 13.0, y * 9.0));
    col = mix(vC2.rgb, vC0.rgb * 2.2, ab(0.66, s));
    a = (ab(0.55, s) * 0.55 + 0.08) * (1.0 - smoothstep(0.7, 1.0, y));
    deck = 0.7;
  } else {
    float streif = noise(vec2(x, y * 1.5 - uTime * 7.0)) * 0.6 + noise(vec2(x * 2.3, y * 4.0 - uTime * 11.0)) * 0.4;
    float auf = 1.0 - smoothstep(0.55, 1.0, u);
    float kern = pow(ndv, 3.0);
    col = mix(vC2.rgb, vC1.rgb * 1.8, ab(0.42, streif));
    col = mix(col, vC0.rgb * 3.0, max(ab(0.66, streif), kern * 0.8));
    a = (0.2 + 0.5 * ab(0.45, streif) + kern * 0.3) * auf * pow(1.0 - y, 0.8) * smoothstep(0.0, 0.3, ndv);
    deck = typ == 1 ? 1.0 : 0.3;
    if (typ == 1) { col = mix(vec3(0.02, 0.0, 0.02), vC1.rgb * 1.6, ab(0.6, streif)); a = min(1.0, a * 1.3); }
  }
  aus(col, a * vC0.a, deck);
}`

// ---- Klingenbogen. iPR.w = Richtung, iS = (Außenradius, Breite, Richtungssinn, Zufall), iP = (Fortschritt, Winkel, Neigung, Form)
const ARC_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  float u = position.x, v = position.y;
  vUv = vec2(u, v);
  float sinn = iS.z;
  float a = iPR.w + (u - 0.5) * iP.y * sinn;
  float breite = iS.y * pow(max(0.0, sin(3.14159 * min(1.0, u * 0.9 + 0.05))), 0.6);
  float r = iS.x * (1.0 - breite * (1.0 - v)) * (0.88 + 0.12 * min(1.0, iP.x * 3.0));
  float y = (u - 0.5) * iP.z;
  vec3 w = iPR.xyz + vec3(cos(a) * r, y - (1.0 - v) * 0.15, sin(a) * r);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const ARC_F = HEAD_F + /* glsl */ `
void main() {
  float u = vUv.x, v = vUv.y, p = vP.x, seed = vS.w * 23.0;
  float kopf = 1.0 - pow(1.0 - min(1.0, p / 0.34), 2.0);
  float ende = smoothstep(0.12, 1.0, p);
  if (u > kopf) discard;
  float s = (u - ende) / max(0.001, kopf - ende);   // 0 Schweifende, 1 Spitze
  if (s < 0.0) discard;
  float faser = noise(vec2(u * 7.0 + seed, v * 14.0));
  float grenze = 1.0 - (0.15 + 0.85 * pow(s, 0.7)) + (faser - 0.5) * 0.55 * (1.0 - s * s);
  float form = ab(grenze, v) * (1.0 - ab(0.985, v));
  float h = v + (faser - 0.5) * 0.18;
  vec3 col = vC2.rgb * 1.0;
  col = mix(col, vC1.rgb * 1.15, ab(0.42, h));
  col = mix(col, vC0.rgb * 2.0, ab(0.76, h));
  float kontur = ab(0.945, v);
  col = mix(col, vC2.rgb * 0.45, kontur);
  float kopfhell = smoothstep(0.82, 1.0, s) * (1.0 - kontur);
  col = mix(col, vC0.rgb * 2.6, kopfhell * ab(0.45, v));
  aus(col, form * (1.0 - smoothstep(0.7, 1.0, p)) * vC0.a, 0.8);
}`

// ---- Bänder: Blitz, Strahl, großer Schnitt. iPR = Start, iP = (Fortschritt, Ende xyz), iS = (Breite, Zacken, Typ, Zufall)
const RIBBON_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  float u = position.x, v = position.y;
  int typ = int(iS.z + 0.5);
  vec3 A = iPR.xyz, B = iP.yzw;
  vec3 dir = B - A;
  float len = length(dir);
  vec3 p = mix(A, B, u);
  vec3 side = normalize(cross(dir, cameraPosition - p));
  float w = iS.x;
  if (typ == 0) {
    float k = floor(uTime * 22.0) + iS.w * 100.0;
    float i = u * len * 0.9;
    float a = h1(floor(i) + k), b = h1(floor(i) + 1.0 + k);
    float i2 = u * len * 2.7;
    float c = h1(floor(i2) + k * 1.7), e = h1(floor(i2) + 1.0 + k * 1.7);
    float off = (mix(a, b, fract(i)) - 0.5) + (mix(c, e, fract(i2)) - 0.5) * 0.4;
    p += side * off * iS.y * min(1.0, sin(3.14159 * u) * 3.0);
    w *= 1.0 - iP.x * 0.6;
  } else if (typ == 1) {
    w *= (1.0 - iP.x * iP.x) * (0.85 + 0.15 * sin(u * len * 3.0 - uTime * 40.0)) * min(1.0, 0.35 + u * 8.0) * min(1.0, 0.35 + (1.0 - u) * 8.0);
  } else {
    float auf = min(1.0, iP.x / 0.08);
    float zu = smoothstep(0.25, 1.0, iP.x);
    w *= pow(max(0.0, sin(3.14159 * u)), 0.55) * auf * (1.0 - zu * 0.92);
  }
  p += side * v * w;
  vUv = vec2(u, v);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xyz *= 0.95;
  gl_Position = projectionMatrix * mv;
}`
const RIBBON_F = HEAD_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  float u = vUv.x, v = abs(vUv.y), p = vP.x;
  vec3 col; float a, deck = 0.75;
  if (typ == 2) {
    if (u > p / 0.07) discard;
    float n = noise(vec2(u * 40.0 - uTime * 3.0, vUv.y * 5.0));
    float e = v + (n - 0.5) * 0.3 * smoothstep(0.2, 0.8, v);
    col = vC0.rgb * 2.4;
    col = mix(col, vC1.rgb * 1.2, ab(0.2, e));
    col = mix(col, vec3(0.02, 0.0, 0.02), ab(0.48, e) * (1.0 - ab(0.7, e)));
    col = mix(col, vC2.rgb * 1.3, ab(0.7, e));
    a = (1.0 - ab(0.95, e)) * (1.0 - smoothstep(0.65, 1.0, p));
    deck = 0.9;
  } else {
    col = mix(vC0.rgb * 4.0, vC1.rgb * 2.0, ab(0.3, v));
    col = mix(col, vC2.rgb * 1.3, ab(0.6, v));
    a = 1.0 - ab(0.82, v);
    float halo = (1.0 - v) * 0.4;
    if (a < 0.5) { col = vC1.rgb * 1.5; deck = 0.2; }
    a = max(a, halo) * (1.0 - smoothstep(0.55, 1.0, p));
  }
  aus(col, a * vC0.a, deck);
}`

// ---- Kristalle (Eisspitzen, fliegende Klingen). iS = (Dicke, Länge, Typ, Zufall), iP = (Fortschritt, Neigung, -, -)
const SPIKE_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  int typ = int(iS.z + 0.5);
  float u = iP.x;
  vec3 p = position;
  float tilt = iP.y;
  if (typ == 0) {          // wächst aus dem Boden und zerfällt
    float g = min(1.0, u * 7.0);
    g = 1.0 + 2.7 * pow(g - 1.0, 3.0) + 1.7 * pow(g - 1.0, 2.0);
    float zu = 1.0 - smoothstep(0.75, 1.0, u);
    p.xz *= iS.x * zu; p.y = (p.y + 0.55) * iS.y * g * (0.4 + 0.6 * zu);
    float c = cos(tilt), s = sin(tilt);
    p.xy = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  } else {                 // liegende Klinge, Spitze entlang der Drehung
    p = vec3(position.y * iS.y, position.x * iS.x * 0.35, position.z * iS.x);
    float c = cos(tilt), s = sin(tilt);
    p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  float c = cos(iPR.w), s = sin(iPR.w);
  p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
  vec4 mv = viewMatrix * vec4(iPR.xyz + p, 1.0);
  vV = -mv.xyz;
  vN = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`
const SPIKE_F = HEAD_F + /* glsl */ `
void main() {
  vec3 n = normalize(cross(dFdx(vN), dFdy(vN)));
  float l = dot(n, normalize(vec3(-0.45, 0.8, 0.4)));
  float rim = 1.0 - abs(dot(n, normalize(vV)));
  vec3 col = vC2.rgb * 0.9;
  col = mix(col, vC1.rgb * 1.15, ab(0.05, l));
  col = mix(col, vC0.rgb * 1.7, ab(0.6, l));
  col += vC0.rgb * pow(rim, 3.0) * 1.2;
  aus(col, vC0.a * 0.97, 0.95);
}`

// ---- Geschosse: liegen in Flugrichtung. iPR.w unbenutzt, iS = (halbe Länge, halbe Breite, Typ, Zufall), iP = (Alter, vx, vy, vz)
const BOLT_V = HEAD_V + /* glsl */ `
void main() {
  PASS
  int typ = int(iS.z + 0.5);
  vec4 mv = viewMatrix * vec4(iPR.xyz, 1.0);
  vec3 vv = (viewMatrix * vec4(iP.yzw, 0.0)).xyz;
  vec2 dir = length(vv.xy) > 0.01 ? normalize(vv.xy) : vec2(1.0, 0.0);
  float hinten = typ == 0 ? 3.4 : typ == 1 || typ == 3 ? 1.9 : typ == 9 ? 1.0 : 1.3;
  vec2 q = vec2(position.x > 0.0 ? 1.25 : -hinten, position.y * 1.25);
  vUv = q;
  mv.xyz *= 0.97;
  mv.xy += (dir * q.x * iS.x + vec2(-dir.y, dir.x) * q.y * iS.y) * 0.97;
  gl_Position = projectionMatrix * mv;
}`
const BOLT_F = HEAD_F + /* glsl */ `
void main() {
  int typ = int(vS.z + 0.5);
  if (typ >= 1 && typ <= 3) gSchutz = 1.0;
  vec2 q = vUv;
  float t = vP.x + vS.w * 10.0;
  float d = length(q);
  vec3 col = vec3(0.0); float a = 0.0, deck = 0.95;
  if (typ == 0) {          // Feuerball: Kern und Flammenschweif
    float x = q.x, y = q.y;
    float s = clamp(-x / 3.4, 0.0, 1.0);
    float wob = (noise(vec2(x * 1.7 + t * 14.0, y * 1.5)) - 0.5) * 0.9 * s + sin(x * 3.0 + t * 22.0) * 0.18 * s;
    float breite = x > 0.0 ? sqrt(max(0.0, 1.0 - x * x)) : 1.0 - pow(s, 1.3);
    float e = abs(y + wob) / max(0.001, breite);
    e += smoothstep(0.35, 1.0, s + (noise(vec2(x * 3.0 + t * 18.0, y * 4.0)) - 0.5) * 0.7) * 0.8;
    float form = 1.0 - ab(1.0, e);
    col = vC2.rgb * 1.3;
    col = mix(col, vC1.rgb * 2.2, 1.0 - ab(0.72, e + s * 0.35));
    col = mix(col, vec3(1.0, 0.72, 0.16) * 2.6, 1.0 - ab(0.45, e + s * 0.9));
    float kern = 1.0 - ab(0.56, length(vec2(x * 0.85 - 0.05, y)));
    col = mix(col, vC0.rgb * 4.5, kern);
    a = max(form, kern);
    if (a < 0.5) { col = vC1.rgb; a = max(a, exp(-d * d * 1.3) * 0.35); deck = 0.2; }
  } else if (typ == 1 || typ == 3) { // Gegnerkugel / Wurf: heller Kern, Rot, fast schwarzer Rand
    float puls = 1.0 + 0.07 * sin(t * 18.0);
    float e = d / puls;
    if (q.x < 0.0) { float s = clamp(-q.x / 1.9, 0.0, 1.0); e = min(e, abs(q.y) / max(0.001, 0.82 * (1.0 - s)) + s * 0.25); }
    float form = 1.0 - ab(1.0, e);
    col = vec3(0.025, 0.0, 0.012);
    col = mix(col, vC1.rgb * 2.0, 1.0 - ab(0.74, e));
    col = mix(col, vC0.rgb * 3.0, 1.0 - ab(0.34, d / puls));
    if (typ == 3) col = mix(col, vec3(0.04, 0.0, 0.015), (1.0 - ab(0.09, abs(d - 0.5))) * step(0.3, sin(atan(q.y, q.x) * 4.0 + t * 7.0)));
    a = form;
    float ring = (1.0 - ab(0.07, abs(e - 1.14))) * step(-0.2, q.x);
    col = mix(col, vC1.rgb * 1.6, ring); a = max(a, ring * 0.9);
  } else if (typ == 9) {   // Laternengeist
    float form = 1.0 - ab(0.6, d);
    col = mix(vC1.rgb * 2.0, vC0.rgb * 3.0, 1.0 - ab(0.34, d));
    col = mix(col, vC2.rgb, (1.0 - ab(0.06, abs(abs(q.x) - 0.3))) * form);
    a = form;
    if (a < 0.5) { col = vC1.rgb * 1.4; a = exp(-d * d * 1.8) * 0.6; deck = 0.15; }
  } else {
    float sd;   // < 0 innen
    float kernBreite = 0.0;
    if (typ == 2) sd = abs(q.x) * 0.95 + abs(q.y) * 1.05 - 0.95;                       // Scherbe (Boss)
    else if (typ == 4) sd = max(length(q - vec2(-0.1, 0.0)) - 1.0, 1.05 - length(q - vec2(-0.75, 0.0))); // Klingenmond
    else if (typ == 5) sd = min(max(abs(q.y) - 0.16, abs(q.x) - 1.0), max(abs(q.y) - (1.05 - q.x) * 0.95, 0.35 - q.x)); // Pfeil
    else if (typ == 6) sd = min(abs(q.x) * 0.35 + abs(q.y) * 1.3 - 0.36, max(abs(q.x + 0.55) - 0.09, abs(q.y) - 0.7)); // Schwert
    else if (typ == 7) sd = abs(q.x) * 0.75 + abs(q.y) * 1.6 - 0.8;                    // Splitter
    else sd = d - 0.72 - (noise(vec2(atan(q.y, q.x) * 2.5, vS.w * 9.0)) - 0.5) * 0.4;  // Fels
    float form = 1.0 - ab(0.0, sd);
    if (typ == 8) {
      float l = dot(q, vec2(-0.4, 0.9)) + noise(q * 3.0 + vS.w * 5.0) * 0.5 - 0.25;
      col = mix(vC2.rgb * 0.7, vC1.rgb, ab(-0.1, l));
      col = mix(col, vC0.rgb, ab(0.4, l));
      col = mix(col, vec3(0.03, 0.015, 0.01), ab(-0.13, sd));
      a = form; deck = 1.0;
    } else {
      col = mix(vC1.rgb * 1.3, vC0.rgb * 2.2, 1.0 - ab(-0.25, sd));
      a = form;
      float kontur = ab(0.0, sd) * (1.0 - ab(0.13, sd));
      col = mix(col, typ == 2 ? vec3(0.03, 0.0, 0.015) : vC2.rgb, kontur); a = max(a, kontur);
      if (a < 0.5) {
        col = vC1.rgb * 1.4;
        float spur = q.x < 0.0 ? exp(-abs(q.y) * 6.0) * clamp(1.0 + q.x / 1.3, 0.0, 1.0) : 0.0;
        float weg = 1.0 - smoothstep(0.6, 1.2, max(abs(q.y), abs(q.x) * 0.95));
        a = max(a, max(spur * 0.8, exp(-max(0.0, sd) * 5.0) * 0.35) * weg); deck = 0.3;
      }
    }
  }
  aus(col, a * vC0.a, deck);
}`

// ---------------------------------------------------------------- Stapel

const STRIDE = 24

/** Instanzierter Stapel. Entweder pro Bild neu befüllt (put) oder mit Lebensdauer (spawn + tick). */
class Batch {
  readonly mesh: THREE.Mesh
  private readonly geo: THREE.InstancedBufferGeometry
  private readonly buf: THREE.InstancedInterleavedBuffer
  private readonly data: Float32Array
  private readonly recs: Float32Array
  private readonly age: Float32Array
  private readonly dur: Float32Array
  private next = 0
  private alive = 0
  private n = 0

  constructor(base: THREE.BufferGeometry, readonly max: number, mat: THREE.ShaderMaterial, order: number) {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setIndex(base.getIndex())
    this.data = new Float32Array(max * STRIDE)
    this.recs = new Float32Array(max * STRIDE)
    this.age = new Float32Array(max)
    this.dur = new Float32Array(max)
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    ;['iPR', 'iS', 'iP', 'iC0', 'iC1', 'iC2'].forEach((name, i) => geo.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    geo.instanceCount = 0
    this.geo = geo
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.visible = false
  }

  private write(d: Float32Array, i: number,
    x: number, y: number, z: number, rot: number, sx: number, sy: number, type: number, seed: number,
    p0: number, p1: number, p2: number, p3: number, c: Pal, alpha: number): void {
    let o = i * STRIDE
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = rot
    d[o++] = sx; d[o++] = sy; d[o++] = type; d[o++] = seed
    d[o++] = p0; d[o++] = p1; d[o++] = p2; d[o++] = p3
    d[o++] = c.kern.r; d[o++] = c.kern.g; d[o++] = c.kern.b; d[o++] = alpha
    d[o++] = c.haupt.r; d[o++] = c.haupt.g; d[o++] = c.haupt.b; d[o++] = 0
    d[o++] = c.rand.r; d[o++] = c.rand.g; d[o++] = c.rand.b; d[o] = 0
  }

  begin(): void { this.n = 0 }

  put(x: number, y: number, z: number, rot: number, sx: number, sy: number, type: number, seed: number,
    p0: number, p1: number, p2: number, p3: number, c: Pal, alpha = 1): void {
    if (this.n >= this.max) return
    this.write(this.data, this.n++, x, y, z, rot, sx, sy, type, seed, p0, p1, p2, p3, c, alpha)
  }

  end(): void {
    this.geo.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (!this.n) return
    this.buf.addUpdateRange(0, this.n * STRIDE)
    this.buf.needsUpdate = true
  }

  /** Effekt mit Lebensdauer; p0 wird zum Fortschritt 0..1. Voller Stapel: ältesten ersetzen. */
  spawn(dur: number, delay: number, x: number, y: number, z: number, rot: number, sx: number, sy: number, type: number,
    p1: number, p2: number, p3: number, c: Pal, alpha = 1): void {
    const i = this.next
    this.next = (i + 1) % this.max
    this.write(this.recs, i, x, y, z, rot, sx, sy, type, Math.random(), 0, p1, p2, p3, c, alpha)
    this.age[i] = -delay
    this.dur[i] = dur
    if (this.alive < this.max) this.alive++
  }

  tick(dt: number): void {
    this.begin()
    if (this.alive) {
      let live = 0
      for (let i = 0; i < this.max; i++) {
        const dur = this.dur[i]
        if (dur <= 0) continue
        const age = this.age[i]
        this.age[i] = age + dt
        if (age < 0) { live++; continue }
        const u = age / dur
        if (u >= 1) { this.dur[i] = 0; continue }
        live++
        const o = this.n * STRIDE, r = i * STRIDE
        for (let k = 0; k < STRIDE; k++) this.data[o + k] = this.recs[r + k]
        this.data[o + 8] = u
        this.n++
      }
      this.alive = live
    }
    this.end()
  }

  clear(): void {
    this.dur.fill(0)
    this.alive = this.n = this.next = 0
    this.geo.instanceCount = 0
    this.mesh.visible = false
  }
}

function maskenTextur(w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(w * h).fill(255), w, h, THREE.RedFormat, THREE.UnsignedByteType)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function shader(vert: string, frag: string, gemeinsam: Record<string, THREE.IUniform>, ground = false, opts: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...gemeinsam }, vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: ground, polygonOffsetFactor: ground ? -2 : 0, polygonOffsetUnits: ground ? -2 : 0,
    ...opts,
  })
}

// ---------------------------------------------------------------- Beute (3D-Kristalle)

const PICK_V = /* glsl */ `
uniform float uOutline; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
void main() {
  vec3 p = position + normal * uOutline;
  vec4 w = instanceMatrix * vec4(p, 1.0);
  vec4 mv = modelViewMatrix * w;
  vN = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
  vV = -mv.xyz;
  vC = vec3(1.0);
  #ifdef USE_COLOR
  vC = color;
  #endif
  vY = p.y + w.x * 0.37;
  gl_Position = projectionMatrix * mv;
}`
const PICK_F = /* glsl */ `
uniform vec3 uCol; uniform vec3 uKern; uniform float uTime; uniform float uOutline;
varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
void main() {
  if (uOutline > 0.0) { gl_FragColor = vec4(uCol * vC * 0.06, 1.0); }
  else {
    vec3 n = normalize(vN);
    float l = dot(n, normalize(vec3(-0.4, 0.75, 0.5)));
    float rim = pow(1.0 - abs(dot(n, normalize(vV))), 2.0);
    vec3 base = uCol * vC;
    vec3 col = base * (0.45 + 0.55 * step(0.1, l) + 0.5 * step(0.65, l));
    col = mix(col, uKern * 1.25, step(0.88, l));
    col += uKern * rim * 0.45;
    col += uKern * 0.7 * step(0.94, fract(vY * 0.7 - uTime * 0.7));
    gl_FragColor = vec4(col, 1.0);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

interface PickDef { pal: Pal; scale: number; spin: number; hover: number; glow: number; geo: () => THREE.BufferGeometry }

/** Teil einfärben und flach schattieren (Kristallkanten). */
function part(g: THREE.BufferGeometry, color = 0xffffff, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, rz = 0): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g
  n.scale(sx, sy, sz)
  n.rotateZ(rz)
  n.translate(x, y, z)
  n.deleteAttribute('uv')
  n.computeVertexNormals()
  const c = new THREE.Color(color), count = n.getAttribute('position').count
  const a = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return n
}
const join = (...g: THREE.BufferGeometry[]) => mergeGeometries(g)!
const okta = () => new THREE.OctahedronGeometry(1)

function heartGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, -0.9)
  s.bezierCurveTo(-1.5, 0.05, -0.95, 1.25, 0, 0.45)
  s.bezierCurveTo(0.95, 1.25, 1.5, 0.05, 0, -0.9)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelThickness: 0.2, bevelSize: 0.16, bevelSegments: 1, curveSegments: 6 })
  g.translate(0, 0, -0.15)
  return part(g)
}

const PICKS: Record<PickupKind, PickDef> = {
  funke: { pal: pal(0xfff8d0, 0xffb21f, 0x8a4a00), scale: 0.2, spin: 3, hover: 0.35, glow: 0.55, geo: () => part(okta(), 0xffffff, 0.75, 1.35, 0.75) },
  herz: { pal: pal(0xffd9e0, 0xff3b5c, 0x7a0020), scale: 0.36, spin: 1.6, hover: 0.6, glow: 0.9, geo: heartGeo },
  splitter: { pal: pal(0xf0fbff, 0x7fa8d8, 0x23365c), scale: 0.3, spin: 1.8, hover: 0.45, glow: 0.7, geo: () => join(part(new THREE.TetrahedronGeometry(1), 0xffffff, 0.55, 1.7, 0.55), part(new THREE.TetrahedronGeometry(1), 0xc8d8ff, 0.35, 0.9, 0.35, 0.55, -0.35, 0, -0.5)) },
  glutkern: { pal: pal(0xfff0b0, 0xff5a12, 0x7a1000), scale: 0.32, spin: 2.2, hover: 0.55, glow: 1, geo: () => join(part(new THREE.IcosahedronGeometry(0.8)), part(okta(), 0x8a3a20, 1.2, 0.22, 1.2)) },
  leerenstaub: { pal: pal(0xf6dcff, 0x9a3dff, 0x1e0850), scale: 0.32, spin: 2.6, hover: 0.55, glow: 1, geo: () => join(part(okta(), 0xffffff, 0.65, 0.9, 0.65), part(new THREE.TorusGeometry(1.05, 0.13, 4, 14), 0xd0a0ff, 1, 1, 1, 0, 0, 0, 0.5)) },
  klingenstahl: { pal: pal(0xffffff, 0xaebccc, 0x2a3444), scale: 0.36, spin: 2.4, hover: 0.5, glow: 0.75, geo: () => join(part(okta(), 0xffffff, 0.34, 1.7, 0.14, 0, 0, 0, -0.5), part(okta(), 0xff8090, 0.8, 0.16, 0.3, 0.38, -0.7, 0, -0.5)) },
  waechterherz: { pal: pal(0xeaffd0, 0x33d98a, 0x054a30), scale: 0.4, spin: 1.4, hover: 0.7, glow: 1.3, geo: () => join(part(new THREE.DodecahedronGeometry(0.85)), part(new THREE.TorusGeometry(1.15, 0.1, 4, 6), 0xffd060, 1, 1, 1)) },
  truhe: { pal: pal(0xfff2c0, 0xffffff, 0x3a1a00), scale: 0.6, spin: 0, hover: 0.45, glow: 1.5, geo: () => join(
    part(new THREE.BoxGeometry(1.6, 0.75, 1.05), 0x8a3c1c, 1, 1, 1, 0, -0.2, 0),
    part(new THREE.CylinderGeometry(0.52, 0.52, 1.6, 8, 1, false, 0, Math.PI), 0xa8481f, 1, 1, 1, 0, 0.17, 0, Math.PI / 2),
    part(new THREE.BoxGeometry(0.16, 1.2, 1.14), 0xffc53d, 1, 1, 1, -0.55, 0.02, 0),
    part(new THREE.BoxGeometry(0.16, 1.2, 1.14), 0xffc53d, 1, 1, 1, 0.55, 0.02, 0),
    part(new THREE.BoxGeometry(0.3, 0.36, 0.16), 0xffe27a, 1, 1, 1, 0, 0.12, 0.56)) },
  fragment: { pal: pal(0xffffff, 0x6fe8ff, 0x0a5a80), scale: 0.4, spin: 1.2, hover: 0.8, glow: 1.4, geo: () => join(part(new THREE.CylinderGeometry(0.75, 0.75, 0.14, 3), 0xffffff, 1, 1, 1.5, 0, 0, 0, 1.2), part(okta(), 0xffffff, 0.18, 0.3, 0.18, 0.65, 0.65, 0)) },
}
const PICK_KINDS = Object.keys(PICKS) as PickupKind[]
const PICK_MAX = 500

// ---------------------------------------------------------------- Geschosse

const BOLTS: Record<ProjKind, { typ: number; len: number; w: number; pal: Pal }> = {
  feuerball: { typ: 0, len: 0.62, w: 0.6, pal: EC.feuer },
  gegnerkugel: { typ: 1, len: 0.46, w: 0.46, pal: FEIND },
  bossscherbe: { typ: 2, len: 0.95, w: 0.55, pal: FEIND },
  gegnerwurf: { typ: 3, len: 0.55, w: 0.55, pal: FEIND },
  klinge: { typ: 4, len: 0.7, w: 0.75, pal: EC.klinge },
  pfeil: { typ: 5, len: 0.95, w: 0.32, pal: pal(0xffffff, 0x9fe0ff, 0x2b54c0) },
  schwert: { typ: 6, len: 1.15, w: 0.6, pal: EC.klinge },
  splitter: { typ: 7, len: 0.5, w: 0.3, pal: EC.frost },
  truemmer: { typ: 8, len: 0.45, w: 0.45, pal: pal(0xc9ab90, 0x8a6e5a, 0x453428) },
  fels: { typ: 8, len: 0.75, w: 0.75, pal: pal(0xc9ab90, 0x8a6e5a, 0x453428) },
  laterne: { typ: 9, len: 0.5, w: 0.5, pal: pal(0xfffbe0, 0xffb03a, 0xa03018) },
}

const FIELD_TYPE: Record<Field['kind'], number> = {
  feuer: 0, lava: 1, eis: 2, sog: 3, schlund: 4, loch: 5, riss: 6, raumriss: 7, klingensturm: 8, dampf: 9, nachbild: 10, heil: 11, gefahr: 12,
}
const FIELD_PAL: Record<Field['kind'], Pal> = {
  feuer: FLAMME, lava: FLAMME, eis: EC.frost, sog: VIOLETT, schlund: VIOLETT, loch: VIOLETT, riss: EC.klinge, raumriss: VIOLETT,
  klingensturm: EC.klinge, dampf: EC.frost, nachbild: EC.raum, heil: HEIL, gefahr: FEIND,
}
/** Reihenfolge im Boden: Löcher unten, Warnflächen der Gegner oben */
const FIELD_LAYER: Record<Field['kind'], number> = {
  loch: 0, lava: 1, eis: 1, feuer: 2, riss: 2, raumriss: 2, sog: 3, schlund: 3, klingensturm: 3, dampf: 3, nachbild: 3, heil: 3, gefahr: 4,
}
const TELE_SHAPE = { kreis: 0, linie: 1, kegel: 2, ring: 3 } as const
const GOLD_ZAHM = pal(0xffc53d, 0xff9a10, 0x8a4400), FRAGMENT_ZAHM = pal(0x6fe8ff, 0x1fb4f0, 0x0a5a80)
const HERO_TELE = pal(0xfff6d8, 0xffc560, 0x5a3000)

const DENSITY: Record<Quality, number> = { niedrig: 0.45, mittel: 0.75, hoch: 1 }

// ---------------------------------------------------------------- Vfx

export class Vfx {
  private grid: Grid | null = null
  private gridV = -1
  private readonly maske = { uMask: { value: maskenTextur(1, 1) }, uMaskK: { value: new THREE.Vector2() } }
  private weapon: WeaponId = 'startklinge'
  onLight?: (x: number, y: number, z: number, color: number, intensity: number, dur: number) => void
  onPush?: (x: number, z: number, r: number, strength: number) => void
  onShake?: (amount: number) => void
  onImpulse?: (strength: number) => void
  onScorch?: (x: number, z: number, r: number, element: Element) => void

  readonly particles: Particles
  private readonly root = new THREE.Group()
  private readonly uTime = { value: 0 }
  private readonly uDeck = { value: 1 }
  private lastFlaechen = 0
  private dens = 1
  private t = 0
  private last = 0       // Effektlast: viele Explosionen und Flächen
  private syncT = 0
  private heroX = 0
  private heroZ = 0
  private heroDir = 0
  private ghostT = 0
  /** gezeichnete Größe des Klingenwirbels, wächst mit dem Rang wie sein Treffbereich */
  private whirlK = 1
  /** Deckel gegen Effekt-Lawinen in der Horde, wird je Bild zurückgesetzt */
  private nDeath = 0
  private nHit = 0

  private readonly batches: Batch[] = []
  // mit Lebensdauer
  private readonly decal: Batch
  private readonly burst: Batch
  private readonly ball: Batch
  private readonly pillar: Batch
  private readonly arc: Batch
  private readonly ribbon: Batch
  private readonly spike: Batch
  // je Bild aus dem Zustand
  private readonly fieldB: Batch
  private readonly decalS: Batch
  private readonly ribbonS: Batch
  private readonly teleB: Batch
  /** zarte Wiederholung der Gegner-Warnflächen über den Effekten */
  private readonly teleTop: Batch
  private readonly billS: Batch
  private readonly ballS: Batch
  private readonly pillarS: Batch
  private readonly arcS: Batch
  private readonly spikeS: Batch
  private readonly boltB: Batch

  private readonly picks: { mesh: THREE.InstancedMesh; out: THREE.InstancedMesh; n: number }[] = []
  private readonly meteors: { t: number; dur: number; x: number; z: number; r: number }[] = []
  private readonly exits: number[] = []
  private readonly fieldOrder: Field[] = []
  private readonly dummy = new THREE.Object3D()

  constructor(scene: THREE.Scene, quality: Quality) {
    this.particles = new Particles(quality)
    this.root.add(this.particles.mesh)

    const quad = new THREE.PlaneGeometry(2, 2)
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    const ico = new THREE.IcosahedronGeometry(1, 12)
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 28, 8, true).translate(0, 0.5, 0)
    const strip = new THREE.PlaneGeometry(1, 1, 64, 1).translate(0.5, 0.5, 0)   // x 0..1, y 0..1
    const band = new THREE.PlaneGeometry(1, 2, 96, 1).translate(0.5, 0, 0)      // x 0..1, y -1..1
    const gem = new THREE.OctahedronGeometry(1).scale(1, 0.55, 1)

    const u = { uTime: this.uTime, uDeck: this.uDeck, ...SICHT }
    const boden = { uniforms: { ...u, ...this.maske } }
    const mDecal = shader(GROUND_V, DECAL_F, u, true, boden)
    const mBill = shader(BILL_V, BILL_F, u)
    const mBall = shader(BALL_V, BALL_F, u, false, { side: THREE.FrontSide })
    const mPillar = shader(PILLAR_V, PILLAR_F, u)
    const mArc = shader(ARC_V, ARC_F, u)
    const mSpike = shader(SPIKE_V, SPIKE_F, u, false, { depthWrite: true })
    const mk = (g: THREE.BufferGeometry, max: number, m: THREE.ShaderMaterial, order: number) => {
      const b = new Batch(g, max, m, order)
      this.batches.push(b)
      this.root.add(b.mesh)
      return b
    }
    // Reihenfolge: Bodenfelder < Ereignisringe < Warnflächen (Gegner) < Figuren < Luft
    this.fieldB = mk(flat, 160, shader(GROUND_V, FIELD_F, u, true, boden), 1)
    this.decal = mk(flat, 160, mDecal, 3)
    this.decalS = mk(flat, 16, mDecal, 3)
    const tele = (nurRand: number, extra: THREE.ShaderMaterialParameters = {}) =>
      shader(GROUND_V, TELE_F, u, true, { uniforms: { ...u, uNurRand: { value: nurRand }, ...this.maske }, ...extra })
    this.teleB = mk(flat, 128, tele(0), 5)
    this.teleTop = mk(flat, 128, tele(1, { depthTest: false }), 20)     // gegnerische Ränder immer obenauf
    this.spikeS = mk(gem, 500, mSpike, 7)
    this.spike = mk(gem, 160, mSpike, 7)
    this.pillarS = mk(cyl, 24, mPillar, 9)
    this.pillar = mk(cyl, 40, mPillar, 9)
    this.ballS = mk(ico, 24, shader(BALL_V, BALL_F, u, false, { side: THREE.FrontSide, depthWrite: true }), 10)
    this.ball = mk(ico, 24, mBall, 10)
    this.billS = mk(quad, 900, mBill, 8)
    // Partikel: renderOrder 12
    this.burst = mk(quad, 200, mBill, 13)
    this.arcS = mk(strip, 16, mArc, 14)
    this.arc = mk(strip, 48, mArc, 14)
    this.boltB = mk(quad, 500, shader(BOLT_V, BOLT_F, u), 15)
    const mRibbon = shader(RIBBON_V, RIBBON_F, u)
    this.ribbon = mk(band, 48, mRibbon, 16)
    this.ribbonS = mk(band, 8, mRibbon, 16)

    for (const kind of PICK_KINDS) {
      const def = PICKS[kind], geo = def.geo()
      const mat = (outline: number) => new THREE.ShaderMaterial({
        uniforms: { uCol: { value: def.pal.haupt }, uKern: { value: def.pal.kern }, uTime: this.uTime, uOutline: { value: outline } },
        vertexShader: PICK_V, fragmentShader: PICK_F, vertexColors: true, side: outline ? THREE.BackSide : THREE.FrontSide,
      })
      const mesh = new THREE.InstancedMesh(geo, mat(0), PICK_MAX)
      const out = new THREE.InstancedMesh(geo, mat(0.14), PICK_MAX)
      out.instanceMatrix = mesh.instanceMatrix
      for (const m of [mesh, out]) { m.frustumCulled = false; m.count = 0; m.visible = false; this.root.add(m) }
      this.picks.push({ mesh, out, n: 0 })
    }
    this.setQuality(quality)
    scene.add(this.root)
  }

  /** Boden-Maske aus dem Raster: Decals, Felder und Warnflächen enden am Abgrund. */
  setGrid(grid: Grid): void {
    this.grid = grid
    const m = this.maske.uMask
    if (m.value.image.width !== grid.w || m.value.image.height !== grid.h) {
      m.value.dispose()
      m.value = maskenTextur(grid.w, grid.h)
    }
    this.maske.uMaskK.value.set(1 / (grid.w * CELL), 1 / (grid.h * CELL))
    this.maskeFuellen()
  }

  private maskeFuellen(): void {
    const g = this.grid!, t = this.maske.uMask.value, d = t.image.data as Uint8Array
    for (let i = 0; i < d.length; i++) d[i] = g.cells[i] === VOID ? 0 : 255
    t.needsUpdate = true
    this.gridV = g.version
  }

  private abgrund(x: number, z: number): boolean { return !!this.grid && this.grid.atPos(x, z) === VOID }

  setQuality(q: Quality): void {
    this.dens = DENSITY[q]
    this.particles.setQuality(q)
  }

  clear(): void {
    for (const b of this.batches) b.clear()
    this.particles.clear()
    for (const p of this.picks) { p.mesh.count = p.out.count = 0; p.mesh.visible = p.out.visible = false }
    this.meteors.length = 0
    this.exits.length = 0
    this.last = this.lastFlaechen = 0
    this.uDeck.value = 1
  }

  // ------------------------------------------------------------ Partikel-Helfer

  private count(n: number): number { return Math.max(1, Math.round(n * this.dens)) }

  /** Funkenfächer: Richtung zufällig (oder um dir mit Streuung), Aufwärtsanteil up. */
  private sparks(x: number, y: number, z: number, n: number, v0: number, v1: number, c0: Col, c1: Col,
    size = 0.35, life = 0.45, up = 0.5, grav = 14, dir = 0, spread = TAU, tile: number = TILE.funke, mode: number = MODE.strich, add = 0.8): void {
    const p = this.particles
    for (let i = this.count(n); i > 0; i--) {
      const s = p.reset(), a = dir + (Math.random() - 0.5) * spread, v = rnd(v0, v1)
      s.x = x; s.y = y; s.z = z
      s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = v * up * rnd(0.1, 1.4)
      s.life = life * rnd(0.6, 1.35); s.s0 = size * rnd(0.7, 1.4); s.s1 = size * 0.15
      s.c0 = c0; s.i0 = 2.4; s.c1 = c1; s.i1 = 1.4
      s.grav = grav; s.drag = 3; s.tile = tile; s.mode = mode; s.add = add
      p.emit()
    }
  }

  /** Comic-Rauch oder Staub: deckende Wölkchen, die aufsteigen. */
  private smoke(x: number, y: number, z: number, n: number, spread: number, size: number, col: Col, life = 0.9, rise = 1.4, delay = 0, alpha = 0.85): void {
    const p = this.particles
    for (let i = this.count(n); i > 0; i--) {
      const s = p.reset(), a = Math.random() * TAU, v = Math.sqrt(Math.random()) * spread
      s.x = x + Math.cos(a) * v * 0.5; s.z = z + Math.sin(a) * v * 0.5; s.y = y + rnd(0, size * 0.3)
      s.vx = Math.cos(a) * v * 1.8; s.vz = Math.sin(a) * v * 1.8; s.vy = rise * rnd(0.4, 1.3)
      s.drag = 2.6; s.life = life * rnd(0.7, 1.3); s.delay = delay * rnd(0.7, 1.3)
      s.s0 = size * rnd(0.4, 0.7); s.s1 = size * rnd(1.1, 1.6)
      s.c0 = col; s.c1 = col; s.i1 = 0.6; s.a0 = alpha; s.a1 = 0
      s.rot = rnd(-0.5, 0.5); s.spin = rnd(-0.6, 0.6); s.tile = TILE.rauch; s.add = 0
      p.emit()
    }
  }

  /** Brocken, die fliegen und fallen (Steine, Eis, Splitter). */
  private chunks(x: number, y: number, z: number, n: number, v: number, tile: number, col: Col, size: number, intensity = 1, dir = 0, spread = TAU, add = 0): void {
    const p = this.particles
    for (let i = this.count(n); i > 0; i--) {
      const s = p.reset(), a = dir + (Math.random() - 0.5) * spread, sp = v * rnd(0.35, 1)
      s.x = x; s.y = y; s.z = z
      s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = v * rnd(0.25, 1)
      s.grav = 18; s.drag = 1.2; s.life = rnd(0.55, 1); s.s0 = size * rnd(0.6, 1.4); s.s1 = s.s0 * 0.5
      s.c0 = col; s.c1 = col; s.i0 = intensity; s.i1 = intensity * 0.8
      s.rot = rnd(0, TAU); s.spin = rnd(-12, 12); s.tile = tile; s.add = add
      p.emit()
    }
  }

  private one(x: number, y: number, z: number, tile: number, c: Col, s0: number, s1: number, life: number, intensity = 2.5, add = 1, rot = 0, mode: number = MODE.bild): void {
    const p = this.particles, s = p.reset()
    s.x = x; s.y = y; s.z = z; s.tile = tile; s.c0 = c; s.c1 = c; s.i0 = intensity; s.i1 = intensity * 0.6
    s.s0 = s0; s.s1 = s1; s.life = life; s.add = add; s.rot = rot; s.mode = mode
    p.emit()
  }

  private light(x: number, y: number, z: number, c: Pal, intensity: number, dur: number): void { this.onLight?.(x, y, z, c.hex, intensity * this.uDeck.value, dur) }

  private ringFx(x: number, z: number, r: number, c: Pal, dur: number, delay = 0, y = 0.07, alpha = 1): void {
    this.decal.spawn(dur, delay, x, y, z, Math.random() * TAU, r * 1.3, r * 1.3, 0, 0, 0, 0, c, alpha)
  }
  private glow(x: number, y: number, z: number, size: number, c: Pal, dur: number, delay = 0, alpha = 1): void {
    this.burst.spawn(dur, delay, x, y, z, 0, size, size, 1, 0, 0, 0, c, alpha)
  }
  private flash(x: number, y: number, z: number, size: number, c: Pal, dur: number, delay = 0): void {
    this.burst.spawn(dur, delay, x, y, z, Math.random() * TAU, size, size, 0, 0, 0, 0, c)
  }
  private cross(x: number, y: number, z: number, size: number, c: Pal, dur: number, delay = 0, rot = 0.3): void {
    this.burst.spawn(dur, delay, x, y, z, rot, size, size, 2, 0, 0, 0, c)
  }
  private pillarFx(x: number, z: number, r: number, h: number, c: Pal, dur: number, type = 0, delay = 0): void {
    this.pillar.spawn(dur, delay, x, 0, z, 0, r, h, type, 0, 0, 0, c)
  }
  private ghost(x: number, z: number, c: Pal, dur: number, alpha = 1): void {
    this.burst.spawn(dur, 0, x, 0.05, z, 0, 0.62, 1.15, 4, 0, 0, 0, c, alpha)
  }
  private arcFx(x: number, y: number, z: number, dir: number, arc: number, r: number, width: number, sign: number, c: Pal, dur: number, tilt = 0.5, delay = 0, alpha = 1): void {
    this.arc.spawn(dur, delay, x, y, z, dir, r, width, sign, arc, tilt, 0, c, alpha)
  }
  private bandFx(x: number, y: number, z: number, x2: number, y2: number, z2: number, w: number, jitter: number, type: number, c: Pal, dur: number, delay = 0): void {
    this.ribbon.spawn(dur, delay, x, y, z, 0, w, jitter, type, x2, y2, z2, c)
  }
  private spikes(x: number, z: number, r: number, n: number, height: number, c: Pal, dur: number): void {
    n = this.count(n)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.3, 0.3), d = r * rnd(0.35, 1)
      const h = height * rnd(0.6, 1.3) * (0.6 + d / r * 0.6)
      this.spike.spawn(dur * rnd(0.75, 1.15), (d / r) * 0.12, x + Math.cos(a) * d, 0, z + Math.sin(a) * d, a, h * 0.22, h, 0, rnd(0.2, 0.6), 0, 0, c)
    }
  }
  private blades(x: number, y: number, z: number, n: number, v: number, c: Pal, size: number): void {
    const p = this.particles
    for (let i = this.count(n); i > 0; i--) {
      const s = p.reset(), a = Math.random() * TAU, sp = v * rnd(0.6, 1.3)
      s.x = x; s.y = y; s.z = z; s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = rnd(-1, 4)
      s.drag = 5; s.life = rnd(0.22, 0.42); s.s0 = size * rnd(0.7, 1.3); s.s1 = size * 0.3
      s.c0 = c.kern; s.i0 = 3.5; s.c1 = c.haupt; s.i1 = 2; s.tile = TILE.klinge; s.mode = MODE.strich; s.add = 0.6
      p.emit()
    }
  }
  /** Teilchen laufen spiralförmig nach innen (Sog). */
  private vortex(x: number, y: number, z: number, n: number, r: number, c: Pal, speed: number, life: number, size: number): void {
    const p = this.particles
    for (let i = this.count(n); i > 0; i--) {
      const s = p.reset()
      s.x = x; s.y = y + rnd(-0.2, 0.5); s.z = z
      s.vx = r * rnd(0.55, 1.1); s.vy = Math.random() * TAU; s.vz = speed * rnd(0.7, 1.4)
      s.life = life * rnd(0.6, 1.2); s.s0 = size * rnd(0.6, 1.3); s.s1 = size * 0.3
      s.c0 = c.haupt; s.i0 = 2; s.c1 = c.kern; s.i1 = 3; s.tile = TILE.funke; s.mode = MODE.strudel; s.add = 0.8
      p.emit()
    }
  }

  // ------------------------------------------------------------ Ereignisse

  handle(ev: GameEvent): void {
    switch (ev.e) {
      case 'swing': this.swing(ev.weapon, ev.x, ev.z, ev.dir, ev.arc, ev.r, ev.step); break
      case 'cast': this.cast(ev); break
      case 'explosion': this.explosion(ev.x, ev.z, ev.r, ev.element, ev.big); break
      case 'hit': {
        if (ev.kill || this.nHit++ > 12) break
        const c = EC[ev.element]
        // direkt am Helden kein Stern, damit er frei bleibt
        if (Math.hypot(ev.x - this.heroX, ev.z - this.heroZ) > 1.6) this.one(ev.x, ev.y + 0.3, ev.z, TILE.strahlen, c.haupt, ev.big || ev.crit ? 1.6 : 0.85, 0.3, 0.1, 2, 0.6, rnd(0, TAU))
        this.sparks(ev.x, ev.y + 0.3, ev.z, ev.crit ? 7 : 3, 5, 11, c.kern, c.haupt, 0.3, 0.25)
        break
      }
      case 'ring': {
        const c = EC[ev.element]
        this.ringFx(ev.x, ev.z, ev.r, c, 0.55)
        this.ringFx(ev.x, ev.z, ev.r * 0.75, c, 0.45, 0.06, 0.08, 0.7)
        if (ev.element === 'frost') {
          this.decal.spawn(0.9, 0, ev.x, 0.05, ev.z, rnd(0, TAU), ev.r * 1.3, ev.r * 1.3, 6, 0, 0, 0, c, 0.9)
          this.spikes(ev.x, ev.z, ev.r * 0.9, 22, 1.2, c, 0.9)
          this.chunks(ev.x, 0.6, ev.z, 18, ev.r * 1.3, TILE.eis, c.kern, 0.45, 1.3)
        }
        for (let i = 0, n = this.count(22); i < n; i++) {
          const a = (i / n) * TAU
          this.sparks(ev.x + Math.cos(a) * ev.r * 0.3, 0.3, ev.z + Math.sin(a) * ev.r * 0.3, 1, ev.r * 2.4, ev.r * 3, c.kern, c.haupt, 0.45, 0.35, 0.1, 4, a, 0.1)
        }
        this.onPush?.(ev.x, ev.z, ev.r, 0.6)
        this.light(ev.x, 1, ev.z, c, 2, 0.3)
        break
      }
      case 'beam': {
        const c = EC[ev.element]
        const jag = ev.element === 'blitz' || ev.element === 'klinge'
        const w = Math.max(0.25, ev.w * 0.5)
        this.bandFx(ev.x, 1.1, ev.z, ev.x2, 1.1, ev.z2, jag ? w * 0.6 : w, jag ? 1.4 : 0, jag ? 0 : 1, c, 0.28)
        if (jag) this.bandFx(ev.x, 1.1, ev.z, ev.x2, 1.1, ev.z2, w * 0.35, 2.4, 0, c, 0.22, 0.03)
        this.flash(ev.x2, 1.1, ev.z2, 0.9 + w, c, 0.22)
        this.sparks(ev.x2, 1.1, ev.z2, 10, 4, 10, c.kern, c.haupt, 0.35)
        this.glow(ev.x, 1.1, ev.z, 1 + w, c, 0.2)
        this.light(ev.x2, 1.2, ev.z2, c, 2, 0.2)
        break
      }
      case 'slash': this.slash(ev.x, ev.z, ev.x2, ev.z2, ev.w, ev.big); break
      case 'meteor': this.meteors.push({ t: 0, dur: Math.max(0.2, ev.t), x: ev.x, z: ev.z, r: ev.r }); break
      case 'death': this.death(ev); break
      case 'wall': {
        const x = ev.cx * 2 + 1, z = ev.cz * 2 + 1, a = Math.atan2(ev.dz, ev.dx)
        this.smoke(x, 0.6, z, 6, 2, 1.6, STAUB, 1, 1.2, 0, 0.7)
        this.chunks(x, 1.4, z, 10, 9, TILE.stein, STEIN, 0.5, 1.2, a, 2.2)
        this.sparks(x, 1.2, z, 6, 4, 10, EC[ev.element].kern, EC[ev.element].haupt, 0.35, 0.35, 0.6, 14, a, 2)
        break
      }
      case 'combo': {
        const def = COMBOS[ev.id]
        const a = EC[def.elements[0]], b = EC[def.elements[1]]
        const k = 1 + Math.min(1, ev.n / 30)
        this.flash(ev.x, 1.4, ev.z, 2.2 * k, a, 0.25)
        this.flash(ev.x, 1.5, ev.z, 1.6 * k, b, 0.2, 0.07)
        this.cross(ev.x, 1.6, ev.z, 5 * k, b, 0.22)
        this.ringFx(ev.x, ev.z, 5 * k, a, 0.6)
        this.ringFx(ev.x, ev.z, 3.8 * k, b, 0.6, 0.1, 0.08)
        this.burst.spawn(0.5, 0.04, ev.x, 1.4, ev.z, 0, 5 * k, 5 * k, 5, 0, 0, 0, b, 0.4)
        this.sparks(ev.x, 1.2, ev.z, 36, 8, 20, a.kern, a.haupt, 0.55, 0.55, 0.6)
        this.sparks(ev.x, 1.2, ev.z, 36, 6, 16, b.kern, b.haupt, 0.55, 0.65, 0.7)
        this.vortex(ev.x, 0.8, ev.z, 24, 4 * k, b, 9, 0.6, 0.45)
        this.light(ev.x, 2, ev.z, a, 4, 0.5)
        this.light(ev.x, 2, ev.z, b, 3, 0.7)
        this.onShake?.(0.45)
        this.onImpulse?.(0.45)
        this.onPush?.(ev.x, ev.z, 6 * k, 1)
        break
      }
      case 'pickup': {
        const def = PICKS[ev.kind]
        const small = ev.kind === 'funke'
        this.one(ev.x, 1, ev.z, TILE.stern, def.pal.kern, small ? 0.6 : 1.4, 0.1, 0.22, 2.5, 0.8)
        this.sparks(ev.x, 0.7, ev.z, small ? 2 : 10, 1, 4, def.pal.kern, def.pal.haupt, 0.22, 0.4, 1.5, 3)
        if (!small) this.burst.spawn(0.35, 0, ev.x, 1, ev.z, 0, 1.2, 1.2, 5, 0, 0, 0, def.pal)
        break
      }
      case 'levelup': {
        const x = this.heroX, z = this.heroZ
        this.pillar.spawn(0.7, 0, x, 0, z, 0, 0.9, 7, 0, 0, 0, 0, GOLD, 0.25)
        for (let i = 0; i < 3; i++) this.ringFx(x, z, 2.5 + i * 1.6, GOLD, 0.7, i * 0.14, 0.07 + i * 0.002)
        this.decal.spawn(1.3, 0, x, 0.055, z, 0, 2.6, 2.6, 2, 0, 0, 0, GOLD)
        this.cross(x, 3.2, z, 2.2, GOLD, 0.35)
        this.sparks(x, 0.5, z, 28, 3, 7, GOLD.kern, GOLD.haupt, 0.4, 0.9, 2.2, 4)
        this.vortex(x, 0.2, z, 30, 2, GOLD, 7, 0.9, 0.35)
        this.light(x, 2, z, GOLD, 4, 0.8)
        this.onPush?.(x, z, 5, 0.6)
        break
      }
      case 'dodge': {
        const a = Math.atan2(ev.dz, ev.dx)
        this.smoke(ev.x, 0.15, ev.z, 5, 1.1, 0.8, STAUB, 0.5, 0.5, 0, 0.75)
        this.ghost(ev.x, ev.z, EC.frost, 0.3, 0.8)
        this.sparks(ev.x, 0.8, ev.z, 6, 6, 12, WEISS, EC.frost.haupt, 0.5, 0.22, 0, 0, a + Math.PI, 0.5)
        this.ghostT = 0
        break
      }
      case 'perfect': {
        this.burst.spawn(0.45, 0, ev.x, 1.2, ev.z, 0, 3, 3, 5, 0, 0, 0, EC.frost)
        this.cross(ev.x, 1.9, ev.z, 3.2, EC.klinge, 0.4)
        this.ringFx(ev.x, ev.z, 2.6, EC.frost, 0.45)
        this.ghost(ev.x, ev.z, EC.frost, 0.6)
        this.sparks(ev.x, 1.1, ev.z, 14, 4, 9, WEISS, EC.frost.haupt, 0.4, 0.4)
        this.light(ev.x, 1.5, ev.z, EC.frost, 2, 0.35)
        break
      }
      case 'blink': {
        const c = EC.raum
        for (let i = 0; i < 2; i++) {
          const x = i ? ev.x2 : ev.x, z = i ? ev.z2 : ev.z, d = i * 0.06
          this.bandFx(x - 0.25, 0.1, z, x + 0.25, 3, z, 0.55, 0, 2, c, 0.4, d)
          this.flash(x, 1.2, z, i ? 2.4 : 1.6, c, 0.28, d)
          this.ringFx(x, z, i ? 3 : 2, c, 0.4, d)
          this.chunks(x, 1.2, z, 9, 7, TILE.raute, c.kern, 0.45, 1.8, 0, TAU, 0.6)
          this.smoke(x, 0.8, z, 3, 0.8, 1.2, TUSCHE, 0.45, 0.4, d, 0.7)
        }
        this.bandFx(ev.x, 1.1, ev.z, ev.x2, 1.1, ev.z2, 0.5, 0, 1, c, 0.3)
        this.bandFx(ev.x, 1.1, ev.z, ev.x2, 1.1, ev.z2, 0.14, 1.6, 0, c, 0.3, 0.02)
        for (let i = 1; i < 4; i++) this.ghost(ev.x + (ev.x2 - ev.x) * i / 4, ev.z + (ev.z2 - ev.z) * i / 4, c, 0.2 + i * 0.07, 0.75)
        this.vortex(ev.x, 1, ev.z, 14, 2, c, 12, 0.35, 0.4)
        this.light(ev.x2, 1.5, ev.z2, c, 3, 0.35)
        break
      }
      case 'heroHit': {
        const x = this.heroX, z = this.heroZ, a = Math.atan2(ev.dz, ev.dx)
        this.flash(x, 1.3, z, 1.5, FEIND, 0.24)
        this.sparks(x, 1.2, z, 12, 5, 12, FEIND.kern, FEIND.haupt, 0.45, 0.35, 0.6, 16, a, 1.8)
        this.burst.spawn(0.4, 0, x, 1.1, z, rnd(0, TAU), 1.2, 1.2, 3, 0, 0, 0, FEIND, 0.85)
        this.light(x, 1.4, z, FEIND, 2.5, 0.25)
        this.onShake?.(0.35)
        break
      }
      case 'heroDeath': {
        const x = this.heroX, z = this.heroZ
        this.burst.spawn(1.2, 0, x, 1.2, z, 0, 3.5, 3.5, 3, 0, 0, 0, FEIND)
        this.flash(x, 1.2, z, 3, FEIND, 0.5)
        this.ringFx(x, z, 5, FEIND, 0.9)
        this.pillarFx(x, z, 0.9, 8, FEIND, 1.2, 1)
        this.chunks(x, 1.2, z, 30, 9, TILE.tusche, TUSCHE, 0.7)
        this.sparks(x, 1.2, z, 30, 3, 10, WEISS, FEIND.haupt, 0.4, 0.9, 1, 8)
        this.onShake?.(0.8)
        this.onImpulse?.(0.6)
        break
      }
      case 'revive': {
        const x = this.heroX, z = this.heroZ
        this.pillar.spawn(1.2, 0, x, 0, z, 0, 1.2, 10, 0, 0, 0, 0, GOLD, 0.45)
        this.decal.spawn(1.5, 0, x, 0.055, z, 0, 3, 3, 2, 0, 0, 0, GOLD)
        this.ringFx(x, z, 7, GOLD, 0.8, 0.2)
        this.flash(x, 1.4, z, 3.5, GOLD, 0.5, 0.15)
        this.sparks(x, 0.4, z, 40, 2, 7, GOLD.kern, GOLD.haupt, 0.45, 1.1, 2.4, 3)
        this.onPush?.(x, z, 7, 1)
        this.light(x, 2, z, GOLD, 4, 1)
        break
      }
      case 'heal': {
        const x = this.heroX, z = this.heroZ
        const p = this.particles
        for (let i = this.count(9); i > 0; i--) {
          const s = p.reset()
          s.x = x + rnd(-0.8, 0.8); s.y = rnd(0.2, 1.6); s.z = z + rnd(-0.6, 0.6); s.vy = rnd(1.2, 2.6)
          s.life = rnd(0.6, 1); s.delay = rnd(0, 0.25); s.s0 = rnd(0.25, 0.5); s.s1 = 0.1
          s.c0 = HEIL.haupt; s.i0 = 2; s.c1 = HEIL.kern; s.i1 = 1.5; s.tile = TILE.plus; s.add = 0.4
          p.emit()
        }
        this.ringFx(x, z, 1.6, HEIL, 0.5)
        this.glow(x, 1.1, z, 1.8, HEIL, 0.5, 0, 0.7)
        break
      }
      case 'spawn': {
        const c = ev.elite ? FEIND : EC.raum
        const r = ev.elite ? 1.7 : 1.05
        this.decal.spawn(ev.elite ? 1 : 0.7, 0, ev.x, 0.045, ev.z, rnd(0, TAU), r * 1.3, r * 1.3, 1, 0, 0, 0, c)
        if (this.nDeath < 20) this.smoke(ev.x, 0.2, ev.z, 2, 0.8, r * 0.8, TUSCHE, 0.55, 1.8, 0.1, 0.75)
        if (ev.elite) {
          this.pillarFx(ev.x, ev.z, 0.8, 5, FEIND, 0.8, 1)
          this.sparks(ev.x, 0.3, ev.z, 12, 1, 4, FEIND.kern, FEIND.haupt, 0.35, 0.7, 2.5, 3)
        }
        break
      }
      case 'blocked': {
        const x = ev.x + Math.cos(ev.dir) * 0.6, z = ev.z + Math.sin(ev.dir) * 0.6
        this.cross(x, 1.2, z, 1.4, EC.klinge, 0.18, 0, ev.dir)
        this.arcFx(ev.x, 1.1, ev.z, ev.dir, 1.8, 1.05, 0.3, 1, EC.frost, 0.22, 0)
        this.sparks(x, 1.2, z, 8, 5, 12, WEISS, GOLD.haupt, 0.35, 0.28, 0.6, 14, ev.dir, 1.6)
        break
      }
      case 'fall': {
        this.smoke(ev.x, 0.2, ev.z, 3, 0.8, 0.9, STAUB, 0.5, 0.3)
        this.bandFx(ev.x, 0.4, ev.z, ev.x, -6, ev.z, 0.35, 0, 2, EC.raum, 0.45)
        this.sparks(ev.x, 0.3, ev.z, 8, 1, 4, WEISS, EC.raum.haupt, 0.3, 0.6, 2, 12)
        break
      }
      case 'seal': {
        if (!ev.broken) {
          this.sparks(ev.x, 1.4, ev.z, 5, 3, 8, GOLD.kern, EC.raum.haupt, 0.3, 0.3)
          this.glow(ev.x, 1.4, ev.z, 0.9, GOLD, 0.18)
          break
        }
        this.flash(ev.x, 1.5, ev.z, 4, GOLD, 0.5)
        this.cross(ev.x, 1.8, ev.z, 7, GOLD, 0.6)
        this.pillarFx(ev.x, ev.z, 1.2, 12, GOLD, 1.2)
        this.ringFx(ev.x, ev.z, 6, GOLD, 0.7)
        this.ringFx(ev.x, ev.z, 4, EC.raum, 0.7, 0.12, 0.08)
        this.chunks(ev.x, 1.5, ev.z, 28, 10, TILE.raute, GOLD.kern, 0.55, 1.8, 0, TAU, 0.5)
        this.sparks(ev.x, 1.5, ev.z, 30, 5, 14, GOLD.kern, GOLD.haupt, 0.45, 0.8, 0.9)
        this.light(ev.x, 2, ev.z, GOLD, 4, 0.8)
        this.onShake?.(0.5)
        this.onPush?.(ev.x, ev.z, 7, 1)
        break
      }
      case 'chest': {
        this.pillarFx(ev.x, ev.z, 0.8, 7, GOLD, 1)
        this.ringFx(ev.x, ev.z, 2.6, GOLD, 0.6)
        this.cross(ev.x, 1.5, ev.z, 3.5, GOLD, 0.6)
        this.sparks(ev.x, 0.9, ev.z, 36, 2, 7, GOLD.kern, GOLD.haupt, 0.4, 0.9, 2, 12)
        this.chunks(ev.x, 0.9, ev.z, 14, 7, TILE.scheibe, GOLD.haupt, 0.3, 1.8, 0, TAU, 0.3)
        this.light(ev.x, 1.5, ev.z, GOLD, 3, 0.8)
        break
      }
      case 'enemyShot': {
        this.flash(ev.x, 1.1, ev.z, 0.85, FEIND, 0.18)
        this.sparks(ev.x, 1.1, ev.z, 4, 2, 6, FEIND.kern, FEIND.haupt, 0.25, 0.25)
        break
      }
      case 'bossPhase': {
        this.flash(ev.x, 2, ev.z, 6, FEIND, 0.6)
        this.pillarFx(ev.x, ev.z, 2, 14, FEIND, 1.6, 1)
        for (let i = 0; i < 3; i++) this.ringFx(ev.x, ev.z, 6 + i * 3, FEIND, 0.8, i * 0.18, 0.08 + i * 0.002)
        this.chunks(ev.x, 1.5, ev.z, 30, 12, TILE.tusche, TUSCHE, 0.9)
        this.sparks(ev.x, 1.5, ev.z, 40, 6, 18, FEIND.kern, FEIND.haupt, 0.55, 0.8)
        this.light(ev.x, 3, ev.z, FEIND, 5, 1.2)
        this.onShake?.(0.8)
        this.onImpulse?.(0.7)
        this.onPush?.(ev.x, ev.z, 14, 1.4)
        break
      }
      case 'bossAttack': {
        this.burst.spawn(0.5, 0, ev.x, 2.2, ev.z, 0, 3, 3, 5, 0, 0, 0, FEIND)
        this.cross(ev.x, 3, ev.z, 3, FEIND, 0.4)
        this.ringFx(ev.x, ev.z, 3.5, FEIND, 0.5)
        this.vortex(ev.x, 1.6, ev.z, 16, 3, FEIND, 8, 0.45, 0.45)
        break
      }
      case 'companion': {
        const heal = /heil|schild|schutz/.test(ev.what)
        const c = heal ? HEIL : ev.id === 'runa' ? EC.blitz : EC.stein
        if (heal) {
          this.ringFx(ev.tx, ev.tz, 2.4, c, 0.6)
          this.glow(ev.tx, 1.1, ev.tz, 1.8, c, 0.45)
          this.sparks(ev.tx, 0.4, ev.tz, 10, 1, 3, c.kern, c.haupt, 0.35, 0.8, 2.5, 2, 0, TAU, TILE.plus, MODE.bild)
        } else if (ev.id === 'runa') {
          this.bandFx(ev.x, 1.4, ev.z, ev.tx, 0.9, ev.tz, 0.2, 1.3, 0, c, 0.25)
          this.flash(ev.tx, 0.9, ev.tz, 1.3, c, 0.24)
          this.sparks(ev.tx, 0.9, ev.tz, 8, 4, 10, c.kern, c.haupt, 0.35, 0.3)
          this.glow(ev.x, 1.4, ev.z, 0.9, c, 0.2)
        } else {
          this.ringFx(ev.tx, ev.tz, 2.8, c, 0.45)
          this.decal.spawn(1, 0, ev.tx, 0.045, ev.tz, rnd(0, TAU), 2.6, 2.6, 5, 0, 0, 0, c)
          this.chunks(ev.tx, 0.3, ev.tz, 14, 7, TILE.stein, STEIN, 0.45, 1.3)
          this.smoke(ev.tx, 0.3, ev.tz, 6, 2, 1.3, STAUB, 0.7, 0.8)
          this.onShake?.(0.15)
        }
        break
      }
      case 'exit': {
        this.exits.push(ev.x, ev.z)
        this.flash(ev.x, 1.5, ev.z, 3.5, GOLD, 0.6)
        this.ringFx(ev.x, ev.z, 5, GOLD, 0.8)
        break
      }
      case 'streak': case 'say': case 'objective': case 'ready': break
    }
  }

  private swing(weapon: WeaponId, x: number, z: number, dir: number, arc: number, r: number, step: number): void {
    const sign = step % 2 ? -1 : 1
    this.weapon = weapon
    const c = WIRBEL[weapon]
    switch (weapon) {
      case 'startklinge': {
        const finisher = step % 3 === 2
        this.arcFx(x, 1.05, z, dir, Math.min(arc * (finisher ? 1.25 : 1.1), 5.8), r * (finisher ? 1.12 : 1), finisher ? 0.62 : 0.46, sign, c, finisher ? 0.3 : 0.24, 0.55 * sign)
        if (finisher) {
          this.arcFx(x, 0.8, z, dir, arc, r * 0.8, 0.35, sign, c, 0.26, 0.2, 0.03, 0.8)
          this.sparks(x + Math.cos(dir) * r * 0.8, 0.9, z + Math.sin(dir) * r * 0.8, 8, 6, 12, c.kern, c.rand, 0.35, 0.3, 0.3, 8, dir, 1.6)
        }
        break
      }
      case 'sturmdolche': {
        for (let i = 0; i < 2; i++) {
          this.arcFx(x, 0.9 + i * 0.35, z, dir + (i ? 0.3 : -0.3) * sign, arc * 0.75, r * (i ? 0.82 : 1), 0.3, i ? -sign : sign, c, 0.17, (i ? -0.8 : 0.8) * sign, i * 0.04)
        }
        this.sparks(x + Math.cos(dir) * r * 0.8, 1, z + Math.sin(dir) * r * 0.8, 3, 8, 14, c.kern, c.haupt, 0.4, 0.18, 0, 0, dir, 0.6)
        break
      }
      case 'turmhammer': {
        this.arcFx(x, 1.2, z, dir, Math.min(arc, 6), r, 0.7, sign, c, 0.36, 0.3)
        const hx = x + Math.cos(dir) * r * 0.65, hz = z + Math.sin(dir) * r * 0.65
        this.ringFx(x, z, r * 1.05, c, 0.45, 0.07)
        this.decal.spawn(0.9, 0.07, hx, 0.045, hz, rnd(0, TAU), r * 0.8, r * 0.8, 5, 0, 0, 0, c)
        this.flash(hx, 0.6, hz, 1.8, c, 0.24, 0.07)
        this.smoke(hx, 0.3, hz, 9, 3, 1.3, STAUB, 0.7, 1, 0.07)
        this.chunks(hx, 0.3, hz, 9, 8, TILE.stein, STEIN, 0.4, 1.3)
        this.onShake?.(0.22)
        this.onPush?.(x, z, r * 1.2, 0.7)
        break
      }
      case 'sternbogen': {
        const bx = x + Math.cos(dir) * 0.8, bz = z + Math.sin(dir) * 0.8
        this.arcFx(x, 1.2, z, dir, 1.3, 1.25, 0.3, sign, c, 0.2, 0)
        this.cross(bx, 1.2, bz, 1.2, c, 0.16, 0, dir)
        this.sparks(bx, 1.2, bz, 7, 8, 18, c.kern, c.haupt, 0.4, 0.2, 0, 0, dir, 0.45)
        break
      }
      case 'kettensichel': {
        this.arcFx(x, 0.95, z, dir, 6.1, r, 0.3, sign, c, 0.38, 0.15)
        this.arcFx(x, 0.95, z, dir + Math.PI * 0.2 * sign, 5.2, r * 0.62, 0.22, sign, c, 0.34, -0.15, 0.03, 0.7)
        for (let i = 0, n = this.count(16); i < n; i++) {
          const a = (i / n) * TAU
          this.sparks(x + Math.cos(a) * r, 0.9, z + Math.sin(a) * r, 1, 5, 9, c.kern, c.haupt, 0.35, 0.25, 0, 0, a + Math.PI + sign * 0.6, 0.2)
        }
        break
      }
    }
  }

  private cast(ev: Extract<GameEvent, { e: 'cast' }>): void {
    const c = EC[SKILL_ELEMENT[ev.skill]]
    const { x, z, tx, tz } = ev
    const dir = Math.atan2(tz - z, tx - x)
    const ult = ev.skill === 'sonnensturz' || ev.skill === 'sternenschlund' || ev.skill === 'himmelsschnitt'
    this.decal.spawn(ult ? 1.3 : 0.5, 0, x, 0.055, z, dir, ult ? 3.4 : 1.7, ult ? 3.4 : 1.7, 2, 0, 0, 0, c, ult ? 0.7 : 0.6)
    this.light(x, 1.5, z, c, ult ? 4 : 1.6, ult ? 0.8 : 0.25)
    const hx = x + Math.cos(dir) * 0.9, hz = z + Math.sin(dir) * 0.9
    if (ult) {
      this.pillar.spawn(0.6, 0, x, 0, z, 0, 0.8, 8, 0, 0, 0, 0, c, 0.2)
      this.cross(x, 3.3, z, 3, c, 0.3)
      this.vortex(x, 0.3, z, 40, 4.5, c, 8, 0.7, 0.45)
      this.sparks(x, 0.3, z, 24, 1, 4, c.kern, c.haupt, 0.4, 0.9, 3, 0)
      this.ringFx(x, z, 4, c, 0.6)
      this.onImpulse?.(0.35)
      this.onShake?.(0.2)
      this.onPush?.(x, z, 5, 0.8)
    }
    switch (ev.skill) {
      case 'feuerball':
        this.flash(hx, 1.2, hz, 1.2, c, 0.2)
        this.sparks(hx, 1.2, hz, 9, 4, 11, c.kern, c.haupt, 0.4, 0.3, 0.4, 6, dir, 1.1)
        this.smoke(hx, 1, hz, 3, 0.7, 0.7, RAUCH2, 0.45, 0.8, 0.04, 0.6)
        break
      case 'frostwoge':
        this.flash(x, 1.2, z, 2.2, c, 0.3)
        this.smoke(x, 0.3, z, 8, 3.5, 1.3, c.kern, 0.6, 0.2, 0, 0.5)
        break
      case 'sog':
        this.bandFx(hx, 1.2, hz, tx, 1.2, tz, 0.22, 0, 1, c, 0.22)
        this.vortex(tx, 1, tz, 30, 5.5, c, 7, 0.55, 0.45)
        this.burst.spawn(0.35, 0, tx, 1.2, tz, 0, 2.2, 2.2, 5, 0, 0, 0, c)
        break
      case 'phasensprung':
        this.chunks(x, 1.2, z, 6, 5, TILE.raute, c.kern, 0.35, 1.8, 0, TAU, 0.6)
        break
      case 'klingenwirbel':
        this.whirlK = rankSize(ev.rank)
        this.arcFx(x, 1.1, z, dir, 6.2, 3.2, 0.22, 1, WIRBEL[this.weapon], 0.3, 0.2)
        this.blades(x, 1.1, z, 10, 16, WIRBEL[this.weapon], 0.7)
        break
      case 'donnerstoss':
        this.flash(hx, 1.2, hz, 1.6, EC.blitz, 0.22)
        this.bandFx(x, 1.2, z, tx, 1, tz, 0.28, 1.5, 0, EC.blitz, 0.28)
        this.smoke(x, 0.2, z, 5, 1.6, 1, STAUB, 0.5, 0.4)
        this.sparks(x, 1, z, 14, 6, 16, WEISS, EC.blitz.haupt, 0.45, 0.3, 0.3, 4, dir + Math.PI, 1.2)
        break
      case 'himmelsschnitt': {
        // Linien sammeln sich auf der Schnittbahn
        const p = this.particles
        for (let i = this.count(30); i > 0; i--) {
          const s = p.reset(), a = dir + (Math.random() < 0.5 ? 1 : -1) * rnd(1.2, 1.9), d = rnd(3, 6), along = rnd(-6, 10)
          s.x = x + Math.cos(dir) * along + Math.cos(a) * d; s.z = z + Math.sin(dir) * along + Math.sin(a) * d; s.y = rnd(0.3, 2.5)
          s.vx = -Math.cos(a) * d / 0.3; s.vz = -Math.sin(a) * d / 0.3
          s.life = 0.3; s.delay = rnd(0, 0.15); s.s0 = 0.7; s.s1 = 0.2; s.tile = TILE.funke; s.mode = MODE.strich
          s.c0 = c.haupt; s.i0 = 2; s.c1 = c.kern; s.i1 = 3.5; s.add = 0.8
          p.emit()
        }
        break
      }
      case 'sonnensturz': case 'sternenschlund': break
    }
  }

  private explosion(x: number, z: number, r: number, element: Element, big: 0 | 1 | 2 | 3): void {
    const c = EC[element]
    this.last = Math.min(20, this.last + 0.25 + big * 0.5)
    const voll = this.last > 3 && big < 3     // schon viel los: Ring und Funken reichen
    this.onPush?.(x, z, r * 1.8, 0.35 + big * 0.35)
    if (big === 0) {
      this.flash(x, 0.9, z, r * 0.9, c, 0.22)
      this.sparks(x, 0.8, z, 7, 4, 10, c.kern, c.haupt, 0.35, 0.3)
      this.ringFx(x, z, r, c, 0.3)
      this.light(x, 1, z, c, 1, 0.15)
      return
    }
    const h = 0.55 + r * 0.22
    this.onShake?.([0, 0.15, 0.4, 0.95][big])
    if (big >= 2) this.onScorch?.(x, z, r, element)
    this.light(x, h + 1, z, c, 1.5 + big * 0.7, 0.25 + big * 0.15)
    // Rauch zuerst, damit das Licht darüber liegt
    if (element === 'feuer' || element === 'stein') {
      this.smoke(x, 0.4, z, 5 + big * 4, r * 0.95, r * (big === 3 ? 0.4 : 0.55), RAUCH, 0.8 + big * 0.2, 1 + big * 0.5, 0.14 + big * 0.04, big === 3 ? 0.55 : 0.75)
      this.smoke(x, 0.2, z, 4 + big * 2, r * 1.5, r * 0.3, RAUCH2, 0.7, 0.4, 0.08, 0.65)
    } else {
      this.smoke(x, 0.3, z, 3 + big * 3, r, r * 0.45, element === 'frost' ? c.kern : TUSCHE, 0.7, 0.8, 0.1, element === 'frost' ? 0.55 : 0.7)
    }
    this.ringFx(x, z, r * 1.08, c, 0.4 + big * 0.1, 0, 0.07, big === 3 ? 0.6 : 1)
    this.decal.spawn(big === 3 ? 0.1 : 0.35, 0, x, 0.085, z, 0, r * 2.2, r * 2.2, 3, 0, 0, 0, c, 0.45)
    if (!voll) this.flash(x, h, z, r * (big === 3 ? 0.75 : 1.15), c, big === 3 ? 0.1 : 0.24 + big * 0.06)
    this.sparks(x, h * 0.8, z, 8 + big * 12, r * 2.5, r * 6, c.kern, c.haupt, 0.4 + big * 0.12, 0.45 + big * 0.1, 0.55)

    if (!voll && (element === 'feuer' || element === 'blitz' || element === 'stein')) {
      this.ball.spawn(big === 3 ? 0.45 : 0.34 + big * 0.14, 0, x, h * 0.9, z, 0, r * (big === 3 ? 0.45 : 0.62), 0.85, 0, 0, 0, 0, c, big === 3 ? 0.6 : 1)
      const lappen = big >= 2 ? 4 + big : big
      for (let i = 0; i < lappen; i++) {
        const a = (i / lappen) * TAU + rnd(-0.4, 0.4), d = r * rnd(0.45, 0.72)
        this.ball.spawn(0.3 + big * 0.1 + rnd(0, 0.12), 0.04 + i * 0.015, x + Math.cos(a) * d, rnd(0.4, h * 1.2), z + Math.sin(a) * d, 0, r * rnd(0.24, 0.36) * (big === 3 ? 0.7 : 1), 0.9, 0, 0, 0, 0, c, big === 3 ? 0.55 : 1)
      }
    }
    switch (element) {
      case 'feuer': {
        const p = this.particles
        for (let i = this.count(8 + big * 10); i > 0; i--) {
          const s = p.reset(), a = Math.random() * TAU, v = r * rnd(1.2, 3.6)
          s.x = x; s.y = h * 0.7; s.z = z; s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = rnd(0, 3) + big
          s.drag = 4.5; s.life = rnd(0.28, 0.6) + big * 0.06; s.s0 = Math.min(r, 4.5) * rnd(0.22, 0.42); s.s1 = 0.1
          s.c0 = c.haupt; s.i0 = 2.4; s.c1 = c.rand; s.i1 = 1.2; s.tile = TILE.flamme; s.add = 0.25
          s.rot = Math.PI / 2 - a * 0.25 - 1.2; s.spin = rnd(-2, 2)
          p.emit()
        }
        this.chunks(x, 0.5, z, 3 + big * 5, 4 + r * 1.6, TILE.stein, STEIN, 0.25 + big * 0.07)
        break
      }
      case 'frost':
        this.decal.spawn(0.8 + big * 0.2, 0, x, 0.05, z, rnd(0, TAU), r * 1.35, r * 1.35, 6, 0, 0, 0, c)
        this.spikes(x, z, r * 0.85, 6 + big * 7, 0.8 + r * 0.22, c, 0.7 + big * 0.2)
        this.chunks(x, h, z, 10 + big * 8, 4 + r * 2, TILE.eis, c.kern, 0.3 + big * 0.1, 1.4, 0, TAU, 0.35)
        this.sparks(x, h, z, 6 + big * 4, 2, r * 2.5, WEISS, c.haupt, 0.3, 0.8, 1, 3, 0, TAU, TILE.stern, MODE.bild)
        break
      case 'raum':
        this.ball.spawn(0.3 + big * 0.12, 0, x, h, z, 0, r * 0.42, 1, 0, 0, 0, 0, c)
        this.burst.spawn(0.35 + big * 0.08, 0.05, x, h, z, 0, r * 1.3, r * 1.3, 5, 0, 0, 0, c)
        this.chunks(x, h, z, 8 + big * 8, 4 + r * 2.2, TILE.raute, c.kern, 0.35 + big * 0.12, 1.8, 0, TAU, 0.6)
        this.vortex(x, h * 0.6, z, 12 + big * 8, r * 1.4, c, 10, 0.5, 0.45)
        break
      case 'klinge':
        for (let i = 0; i < 1 + big; i++) {
          const a = rnd(0, TAU), l = r * rnd(0.9, 1.3), y = rnd(0.5, h + 0.8)
          this.bandFx(x - Math.cos(a) * l, y - 0.3, z - Math.sin(a) * l, x + Math.cos(a) * l, y + 0.3, z + Math.sin(a) * l, 0.22 + big * 0.07, 0, 2, c, 0.3, i * 0.045)
        }
        this.blades(x, h, z, 10 + big * 8, r * 6, c, 0.6 + big * 0.2)
        break
      case 'blitz':
        for (let i = 0; i < 3 + big * 2; i++) {
          const a = (i / (3 + big * 2)) * TAU + rnd(-0.4, 0.4), l = r * rnd(0.8, 1.3)
          this.bandFx(x, h, z, x + Math.cos(a) * l, rnd(0.1, 0.6), z + Math.sin(a) * l, 0.14 + big * 0.04, 1.1, 0, c, 0.22 + big * 0.06, i * 0.012)
        }
        break
      case 'stein':
        this.decal.spawn(1.4, 0, x, 0.045, z, rnd(0, TAU), r * 1.2, r * 1.2, 5, 0, 0, 0, c)
        this.chunks(x, 0.5, z, 10 + big * 8, 4 + r * 1.8, TILE.stein, STEIN, 0.35 + big * 0.12, 1.4)
        break
    }
    if (big >= 2 && !voll) {
      this.ringFx(x, z, r * 1.45, c, 0.55, 0.09, 0.075, big === 3 ? 0.45 : 0.85)
      this.decal.spawn(1.8, 0, x, 0.042, z, rnd(0, TAU), r * 1.15, r * 1.15, 5, 0, 0, 0, c)
      this.cross(x, h + 0.3, z, r * 1.4, c, big === 3 ? 0.1 : 0.3)
    }
    if (big === 3) {
      this.onImpulse?.(0.8)
      this.pillar.spawn(0.8, 0, x, 0, z, 0, r * 0.2, 26, 0, 0, 0, 0, c, 0.4)
      this.pillar.spawn(0.45, 0.05, x, 0, z, 0, r * 0.6, 7, 0, 0, 0, 0, c, 0.18)
      this.ringFx(x, z, r * 2.1, c, 0.9, 0.2, 0.08, 0.4)
      this.burst.spawn(0.6, 0.08, x, 1.6, z, 0, r * 2.2, r * 2.2, 5, 0, 0, 0, c, 0.45)
      this.glow(x, h, z, r * 1.2, c, 0.4, 0, 0.18)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + rnd(-0.3, 0.3), d = r * rnd(0.8, 1.2)
        const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d
        this.flash(bx, rnd(0.4, 1.6), bz, r * 0.2, c, 0.25, rnd(0.16, 0.45))
        this.smoke(bx, 0.3, bz, 1, 1.2, r * 0.25, RAUCH, 1, 1.4, 0.35, 0.5)
      }
      this.sparks(x, 1, z, 90, r, r * 3.5, c.kern, c.haupt, 0.5, 1.3, 1.4, 12)
    }
  }

  private slash(x: number, z: number, x2: number, z2: number, w: number, big: boolean): void {
    const c = EC.klinge
    const dx = x2 - x, dz = z2 - z, len = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx)
    const ux = dx / len, uz = dz / len
    const mx = x + dx / 2, mz = z + dz / 2
    this.bandFx(x - ux * 2, 1.2, z - uz * 2, x2 + ux * 2, 1.2, z2 + uz * 2, Math.max(0.6, w * (big ? 0.62 : 0.6)), 0, 2, c, big ? 0.75 : 0.34)
    if (big) {
      this.bandFx(x, 2.4, z, x2, 2.4, z2, w * 0.14, 0, 2, c, 0.55, 0.06)
      this.bandFx(x, 0.4, z, x2, 0.4, z2, w * 0.25, 0, 2, EC.feuer, 0.9, 0.1)
      this.bandFx(x, 0.5, z, x2, 0.5, z2, 0.14, 2.2, 0, EC.klinge, 0.8, 0.12)
      this.onShake?.(0.75)
      this.onImpulse?.(0.9)
      this.flash(mx, 1.2, mz, 2.6, c, 0.26)
      this.light(mx, 3, mz, c, 5, 0.7)
    } else {
      this.onShake?.(0.12)
      this.light(mx, 1.5, mz, c, 2, 0.25)
    }
    const n = Math.min(24, Math.ceil(len / (big ? 1.4 : 2.2)))
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x + dx * t, pz = z + dz * t, d = t * 0.08
      const side = (i % 2 ? 1 : -1) * Math.PI / 2
      this.sparks(px, 1, pz, big ? 6 : 3, 4, big ? 16 : 10, c.kern, c.rand, big ? 0.55 : 0.35, big ? 0.6 : 0.3, 0.6, 12, a + side, 1.4)
      if (big) {
        if (i % 2 === 0) {
          this.burst.spawn(0.8, d, px, 0.8 + rnd(0, 0.8), pz, rnd(0, TAU), w * 0.8, w * 0.8, 3, 0, 0, 0, pal(0x2a0a14, 0x2a0a14, 0x120208), 0.85)
          this.smoke(px, 0.2, pz, 2, 1.5, 1.4, RAUCH, 1, 1, 0.15, 0.65)
          this.onPush?.(px, pz, w * 2, 1)
        }
        this.cross(px, rnd(0.6, 2.2), pz, rnd(0.8, 1.8), c, 0.3, d + rnd(0.05, 0.25), rnd(0, 1.5))
      }
    }
    if (big) this.onScorch?.(mx, mz, len / 2, 'klinge')
  }

  private death(ev: Extract<GameEvent, { e: 'death' }>): void {
    const n = this.nDeath++
    if (n > 60) return
    const licht = n > 18 ? 0.45 : 1
    const over = Math.min(2.5, Math.log10(1 + Math.max(0, ev.overkill)) * 1.6)
    const k = ev.scale * (1 + over * 0.25)
    const dir = Math.atan2(ev.dz, ev.dx)
    const spread = ev.dx || ev.dz ? 2.1 - Math.min(0.9, over * 0.3) : TAU
    const x = ev.x, z = ev.z, y = ev.y + 0.7 * ev.scale
    const c = EC[ev.element]
    const speed = 7 + over * 4
    if (ev.frozen) {
      this.chunks(x, y, z, 14 * licht * (1 + over * 0.4), speed, TILE.eis, EC.frost.kern, 0.55 * k, 1.5, dir, spread, 0.3)
      this.chunks(x, y, z, 6 * licht, speed * 0.7, TILE.eis, EC.frost.haupt, 0.4 * k, 1.3, dir, TAU)
      this.burst.spawn(0.3, 0, x, y, z, rnd(0, TAU), 1.2 * k, 1.2 * k, 0, 0, 0, 0, EC.frost)
      return
    }
    // Tusche zuerst, darüber Splitter
    this.burst.spawn(0.38 + over * 0.06, 0, x, y, z, rnd(0, TAU), 1.15 * k, 1.15 * k, 3, 0, 0, 0, pal(0x1a0f2e, 0x3b2a66, 0x120a1f), 0.95)
    const p = this.particles
    for (let i = this.count(7 * licht * (1 + over * 0.6)); i > 0; i--) {
      const s = p.reset(), a = dir + (Math.random() - 0.5) * spread, v = speed * rnd(0.4, 1.2)
      s.x = x; s.y = y; s.z = z; s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = rnd(1, 6)
      s.grav = 20; s.drag = 2; s.life = rnd(0.35, 0.65); s.s0 = rnd(0.25, 0.55) * k; s.s1 = 0.08
      s.c0 = TUSCHE; s.c1 = TUSCHE; s.tile = TILE.tusche; s.add = 0; s.rot = rnd(0, TAU); s.spin = rnd(-5, 5)
      p.emit()
    }
    this.chunks(x, y, z, 6 * licht * (1 + over * 0.6), speed * 1.1, TILE.raute, c.haupt, 0.34 * k, 2.2, dir, spread, 0.4)
    this.sparks(x, y, z, 4 * licht * (1 + over), speed, speed * 2, c.kern, c.haupt, 0.4, 0.3, 0.4, 10, dir, spread * 0.7)
    if (over > 1) {
      this.cross(x, y, z, 1.3 * k, c, 0.18)
      this.ringFx(x, z, 1.2 * k, c, 0.28)
    }
    if (ev.elite) {
      this.flash(x, y, z, 2.6 * k, c, 0.35)
      this.ringFx(x, z, 3.5, c, 0.5)
      this.cross(x, y + 0.5, z, 4, GOLD, 0.45)
      this.smoke(x, 0.4, z, 6, 2, 1.4, TUSCHE, 0.8, 1.2)
      this.sparks(x, y, z, 22, 5, 14, GOLD.kern, GOLD.haupt, 0.45, 0.6, 0.8)
      this.light(x, 1.5, z, c, 3, 0.4)
      this.onShake?.(0.25)
    }
  }

  // ------------------------------------------------------------ Zustand

  sync(w: VfxWorld, alpha: number, time: number): void {
    const dt = Math.min(0.05, Math.max(0, this.t - this.syncT))
    this.syncT = this.t
    const h = w.hero
    const hx = h.px + (h.x - h.px) * alpha, hz = h.pz + (h.z - h.pz) * alpha
    this.heroX = hx; this.heroZ = hz; this.heroDir = h.dir

    this.fieldB.begin(); this.decalS.begin(); this.ribbonS.begin(); this.teleB.begin(); this.teleTop.begin(); this.billS.begin(); this.ballS.begin()
    this.pillarS.begin(); this.arcS.begin(); this.spikeS.begin(); this.boltB.begin()

    if (this.grid && this.grid.version !== this.gridV) this.maskeFuellen()
    this.syncFields(w.fields, dt)
    this.syncTelegraphs(w.telegraphs)
    this.syncProjectiles(w.projectiles, alpha, dt)
    this.syncPickups(w.pickups, alpha, time)
    this.syncHero(h, hx, hz, dt)
    this.drawMeteors(dt)

    for (let i = 0; i < this.exits.length; i += 2) {
      const x = this.exits[i], z = this.exits[i + 1]
      this.pillarS.put(x, 0, z, 0, 1.2, 14, 0, 0.3, 0.2, 0, 0, 0, GOLD, 0.8)
      this.fieldB.put(x, 0.06, z, 0, 2.6, 2.6, 11, 0.5, this.t, 1, 2, 0, GOLD)
      if (Math.random() < dt * 14) this.sparks(x + rnd(-1, 1), 0.2, z + rnd(-1, 1), 1, 0, 0.5, GOLD.kern, GOLD.haupt, 0.3, 1.2, 8, -1)
    }

    this.fieldB.end(); this.decalS.end(); this.ribbonS.end(); this.teleB.end(); this.teleTop.end(); this.billS.end(); this.ballS.end()
    this.pillarS.end(); this.arcS.end(); this.spikeS.end(); this.boltB.end()
  }

  private syncFields(fields: Field[], dt: number): void {
    let flaechen = 0
    for (let i = 0; i < fields.length; i++) { const k = fields[i].kind; if (k === 'feuer' || k === 'lava' || k === 'schlund') flaechen += (fields[i].r * fields[i].r) / 25 }
    this.lastFlaechen = Math.min(8, flaechen)
    const order = this.fieldOrder
    order.length = 0
    for (let layer = 0; layer <= 4; layer++) for (let i = 0; i < fields.length; i++) if (FIELD_LAYER[fields[i].kind] === layer) order.push(fields[i])
    const T = this.t
    const rate = dt * this.dens
    for (let i = 0; i < order.length; i++) {
      const f = order[i]
      const c = f.kind === 'klingensturm' ? WIRBEL.startklinge : FIELD_PAL[f.kind]
      const seed = hash(f.id)
      const rest = f.life - f.t
      const fade = Math.max(0, Math.min(1, f.t / 0.15, rest / 0.45))
      const x = f.x, z = f.z, r = f.r
      const y = 0.032 + FIELD_LAYER[f.kind] * 0.004 + (f.id % 7) * 0.0004
      const sogBoss = f.kind === 'gefahr' && f.data === 1
      const type = sogBoss ? 13 : FIELD_TYPE[f.kind]
      if (f.kind === 'riss' || f.kind === 'raumriss') {
        const dx = f.x2 - f.x, dz = f.z2 - f.z, half = Math.hypot(dx, dz) / 2
        const wdt = Math.max(0.35, r)
        this.fieldB.put(x + dx / 2, y, z + dz / 2, Math.atan2(dz, dx), half + wdt, wdt * 2, type, seed, f.t, fade, wdt, half, c)
        if (Math.random() < rate * half * 2.2) {
          const t = Math.random()
          this.sparks(x + dx * t, 0.1, z + dz * t, 1, 0.2, 1, c.kern, c.rand, 0.28, 0.8, 3.5, -1)
        }
        continue
      }
      const big = f.kind === 'lava' || f.kind === 'sog' || f.kind === 'schlund' || f.kind === 'loch'
      const grow = big ? Math.min(1, 0.4 + f.t * 3) : Math.min(1, 0.5 + f.t * 5)
      const R = r * grow
      this.fieldB.put(x, y, z, 0, R * 1.3, R * 1.3, type, seed, f.t, fade, R, 0, c)

      switch (f.kind) {
        case 'feuer': case 'lava': {
          const lava = f.kind === 'lava'
          const n = Math.min(lava ? 9 : 14, Math.round(R * R * (lava ? 0.3 : 1.5)) + 2)
          for (let k = 0; k < n; k++) {
            const a = k * 2.39996 + seed * 6, d = R * Math.sqrt((k + 0.5) / n) * (lava ? 0.95 : 0.85)
            if (this.abgrund(x + Math.cos(a) * d, z + Math.sin(a) * d)) continue
            const flack = 0.8 + 0.2 * Math.sin(T * 7 + k * 2.1)
            const hh = (lava ? 0.45 : 0.72) * (0.7 + hash(f.id + k * 3) * 0.7) * flack * fade
            this.billS.put(x + Math.cos(a) * d, 0, z + Math.sin(a) * d, 0, hh * 0.72, hh, 6, hash(k + f.id), T, 0, 0, 0, FLAMME, fade)
          }
          if (Math.random() < rate * R * R * (lava ? 0.5 : 0.8)) {
            const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R
            this.sparks(x + Math.cos(a) * d, 0.3, z + Math.sin(a) * d, 1, 0.2, 1, c.kern, c.haupt, 0.22, 1, 4, -1.5)
          }
          if (lava && Math.random() < rate * 2.5) this.smoke(x + rnd(-R, R) * 0.6, 0.4, z + rnd(-R, R) * 0.6, 1, 0.3, 1.3, RAUCH, 1.8, 1.4, 0, 0.45)
          break
        }
        case 'eis': {
          const n = Math.min(30, Math.round(R * 5))
          for (let k = 0; k < n; k++) {
            const a = (k / n) * TAU + hash(f.id + k) * 0.3, d = R * (0.86 + hash(k * 7 + f.id) * 0.14)
            const hh = (0.3 + hash(k * 13 + f.id) * 0.55) * fade * Math.min(1, f.t * 6)
            if (this.abgrund(x + Math.cos(a) * d, z + Math.sin(a) * d)) continue
            this.spikeS.put(x + Math.cos(a) * d, 0, z + Math.sin(a) * d, a, hh * 0.25, hh, 0, 0, 0.5, 0.45, 0, 0, c)
          }
          if (Math.random() < rate * R * 2) this.one(x + rnd(-R, R) * 0.7, rnd(0.2, 0.9), z + rnd(-R, R) * 0.7, TILE.stern, c.kern, 0.45, 0, 0.5, 2, 0.8)
          break
        }
        case 'sog': {
          const s = (0.42 + Math.min(0.35, f.n * 0.012)) * (0.92 + 0.08 * Math.sin(T * 17)) * fade * Math.min(1.3, r / 5)
          this.ballS.put(x, 1.35, z, 0, s * 1.2, 1, 2, seed, 0, 0, 0, 0, VIOLETT)
          this.billS.put(x, 1.35, z, 0, s * 2.6, s * 2.6, 1, seed, 0.25, 0, 0, 0, c, 0.7 * fade)
          for (let k = 0; k < 3; k++) this.arcS.put(x, 1.35 + (k - 1) * 0.18, z, -T * (7 + k * 2) + k * 2.1, s * (2.1 + k * 0.45), 0.2, -1, seed + k * 0.3, 0.36, 3.6, (k - 1) * 0.9, 0, VIOLETT, fade * 0.9)
          if (Math.random() < rate * 45) this.vortex(x, 0.25, z, 1, R, c, 6, 0.65, 0.42)
          if (Math.random() < rate * 8) this.smoke(x, 0.2, z, 1, R * 0.7, 0.8, TUSCHE, 0.5, 0.3, 0, 0.35)
          break
        }
        case 'schlund': {
          const s = R * 0.21 * (0.95 + 0.05 * Math.sin(T * 13)) * fade
          this.ballS.put(x, s * 1.25, z, 0, s, 0.9, 2, seed, 0, 0, 0, 0, VIOLETT)
          this.billS.put(x, s * 1.25, z, 0, s * 2.3, s * 2.3, 1, seed, 0.3, 0, 0, 0, VIOLETT, 0.5 * fade)
          for (let k = 0; k < 5; k++) this.arcS.put(x, s * 1.25 + (k - 2) * s * 0.14, z, -T * (4 + k) + k * 1.3, s * (1.55 + k * 0.28), 0.17, -1, seed + k * 0.2, 0.36, 4, (k - 2) * s * 0.55, 0, VIOLETT, fade * 0.8)
          if (Math.random() < rate * 90) this.vortex(x, 0.2, z, 2, R, c, 5, 0.9, 0.6)
          if (Math.random() < rate * 14) this.chunks(x + rnd(-R, R) * 0.6, 0.3, z + rnd(-R, R) * 0.6, 1, 3, TILE.stein, STEIN, 0.3)
          break
        }
        case 'loch':
          if (Math.random() < rate * r) this.sparks(x + rnd(-r, r) * 0.6, -0.1, z + rnd(-r, r) * 0.6, 1, 0, 0.3, c.kern, c.haupt, 0.25, 1.4, 5, -0.8)
          break
        case 'klingensturm': {
          this.pillarS.put(x, 0, z, 0, R * 0.8, 4.2, 2, seed, 0, 0, 0, 0, c, fade)
          for (let k = 0; k < 22; k++) {
            const u = (k / 22 + T * 0.12) % 1
            const a = T * (9 - u * 3) + k * 2.39996, d = R * (0.35 + u * 0.7)
            this.spikeS.put(x + Math.cos(a) * d, 0.35 + u * 3.3, z + Math.sin(a) * d, a + Math.PI / 2, 0.22, 0.75, 1, 0, 0, Math.sin(k) * 0.4, 0, 0, c, fade)
          }
          for (let k = 0; k < 3; k++) this.arcS.put(x, 0.7 + k * 1.1, z, T * (11 + k) + k * 2, R * (0.7 + k * 0.22), 0.3, 1, seed + k, 0.36, 4.2, 0.4, 0, c, fade * 0.9)
          if (Math.random() < rate * 30) this.sparks(x, rnd(0.3, 3), z, 1, R * 3, R * 5, c.kern, c.rand, 0.4, 0.3, 0.3, 0)
          break
        }
        case 'dampf':
          if (Math.random() < rate * R * R * 1.4) this.smoke(x + rnd(-R, R) * 0.65, 0.2, z + rnd(-R, R) * 0.65, 1, 0.4, 1.4, WEISS, 1.1, 1.6, 0, 0.4)
          break
        case 'nachbild':
          this.billS.put(x, 0.05 + Math.sin(T * 4) * 0.05, z, 0, 0.66, 1.2, 4, seed, 0.1 + 0.1 * Math.sin(T * 11), 0, 0, 0, c, fade)
          if (Math.random() < rate * 12) this.sparks(x + rnd(-0.5, 0.5), rnd(0.2, 1.8), z, 1, 0, 0.4, c.kern, c.haupt, 0.22, 0.7, 4, -1)
          break
        case 'heil':
          if (Math.random() < rate * R * 4) {
            const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R
            this.sparks(x + Math.cos(a) * d, 0.2, z + Math.sin(a) * d, 1, 0, 0.3, c.kern, c.haupt, 0.3, 1, 7, -0.5, 0, TAU, TILE.plus, MODE.bild)
          }
          break
        case 'gefahr':
          if (sogBoss) {
            if (Math.random() < rate * 70) this.vortex(x, 0.3, z, 1, R, c, 5, 0.8, 0.55)
            break
          }
          if (Math.random() < rate * R * R) {
            const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R * 0.9
            this.sparks(x + Math.cos(a) * d, 0.1, z + Math.sin(a) * d, 1, 0, 0.3, c.kern, c.haupt, 0.35, 0.7, 6, 0, 0, TAU, TILE.punkt, MODE.bild)
          }
          break
      }
    }
  }

  private syncTelegraphs(list: Telegraph[]): void {
    for (let i = 0; i < list.length; i++) {
      const g = list[i]
      const c = g.hostile ? FEIND : HERO_TELE
      const p = g.dur > 0 ? g.t / g.dur : 1
      const fade = Math.min(1, 0.3 + g.t * 8)
      const y = (g.hostile ? 0.072 : 0.062) + (g.id % 5) * 0.0004
      const type = TELE_SHAPE[g.shape]
      const seed = hash(g.id)
      const top = g.hostile ? fade : 0
      if (g.shape === 'linie') {
        const dx = g.x2 - g.x, dz = g.z2 - g.z, half = Math.hypot(dx, dz) / 2, wh = Math.max(0.2, g.r / 2)
        const a = Math.atan2(dz, dx)
        this.teleB.put(g.x + dx / 2, y, g.z + dz / 2, a, half + 0.2, wh + 0.2, type, seed, p, wh, half, 0, c, fade)
        if (top) this.teleTop.put(g.x + dx / 2, y, g.z + dz / 2, a, half + 0.2, wh + 0.2, type, seed, p, wh, half, 0, c, top)
      } else {
        const kegel = g.shape === 'kegel'
        this.teleB.put(g.x, y, g.z, kegel ? g.dir : 0, g.r + 0.2, g.r + 0.2, type, seed, p, g.r, g.r2, g.arc, c, fade)
        if (top) this.teleTop.put(g.x, y, g.z, kegel ? g.dir : 0, g.r + 0.2, g.r + 0.2, type, seed, p, g.r, g.r2, g.arc, c, top)
      }
    }
  }

  private syncProjectiles(list: Projectile[], alpha: number, dt: number): void {
    const rate = dt * this.dens
    for (let i = 0; i < list.length; i++) {
      const q = list[i]
      const def = BOLTS[q.kind]
      const x = q.px + (q.x - q.px) * alpha, z = q.pz + (q.z - q.pz) * alpha, y = q.y
      const s = q.size || 1
      const hostile = q.hostile
      const c = hostile && def.pal !== FEIND && q.kind !== 'fels' && q.kind !== 'truemmer' ? FEIND : def.pal
      const rot = q.kind === 'truemmer' || q.kind === 'fels' || (q.kind === 'klinge' && q.pierce > 2)
      const spin = rot ? this.t * 14 + q.id : 0
      this.boltB.put(x, y, z, 0, def.len * s, def.w * s, def.typ, hash(q.id), q.t, rot ? Math.cos(spin) : q.vx, rot ? 0 : q.vy, rot ? Math.sin(spin) : q.vz, c)

      if (q.kind === 'feuerball') {
        this.billS.put(x, y, z, 0, 1.5 * s, 1.5 * s, 1, 0, 0.45, 0, 0, 0, EC.feuer, 0.8)
        if (Math.random() < rate * 40) this.sparks(x, y, z, 1, 1, 3.5, EC.feuer.kern, EC.feuer.haupt, 0.3 * s, 0.35, 1, 4)
        if (Math.random() < rate * 24) this.smoke(x - q.vx * 0.06, y - 0.2, z - q.vz * 0.06, 1, 0.25, 0.65 * s, RAUCH2, 0.45, 0.8, 0, 0.55)
      } else if (q.kind === 'gegnerwurf') {
        // Landemarke unter der Flugbahn
        this.teleB.put(x, 0.074, z, 0, 0.75, 0.75, 0, 0, 1, 0.5, 0, 0, FEIND, 0.7)
      } else if (q.kind === 'laterne' || q.kind === 'schwert') {
        if (Math.random() < rate * 25) this.sparks(x, y, z, 1, 0.2, 1, c.kern, c.haupt, 0.25, 0.4, 1, -0.5)
      } else if (q.kind === 'fels') {
        if (Math.random() < rate * 25) this.smoke(x, y - 0.3, z, 1, 0.3, 0.7, STAUB, 0.5, 0.4, 0, 0.6)
      }
    }
  }

  private syncPickups(list: Pickup[], alpha: number, time: number): void {
    const picks = this.picks, d = this.dummy
    for (let i = 0; i < picks.length; i++) picks[i].n = 0
    for (let i = 0; i < list.length; i++) {
      const q = list[i]
      const k = PICK_KINDS.indexOf(q.kind)
      const e = picks[k], def = PICKS[q.kind]
      if (!e || e.n >= PICK_MAX) continue
      const x = q.px + (q.x - q.px) * alpha, z = q.pz + (q.z - q.pz) * alpha
      const bob = Math.sin(time * 3 + q.id * 1.7) * 0.09
      const y = q.y + def.hover + bob
      const pop = Math.min(1, 0.3 + q.t * 4)
      d.position.set(x, y, z)
      d.rotation.set(0, def.spin ? time * def.spin + q.id : 0, 0)
      const s = def.scale * 1.25 * pop * (q.kind === 'funke' ? 1 + Math.min(0.7, Math.log10(1 + q.amount) * 0.15) : 1)
      d.scale.set(s, s, s)
      d.updateMatrix()
      e.mesh.setMatrixAt(e.n++, d.matrix)
      this.billS.put(x, y, z, 0, def.glow, def.glow, 1, 0, 0.3, 0, 0, 0, q.kind === 'truhe' ? GOLD : def.pal, 0.32)
      // seltene Beute funkelt und hat einen Lichtstrahl
      if (q.kind !== 'funke') {
        const tw = (time * 0.8 + q.id * 0.37) % 1
        if (tw < 0.3) this.billS.put(x + 0.2, y + 0.3, z, 0, 0.55, 0.55, 2, 0, tw / 0.3, 0, 0, 0, def.pal, 0.9)
        if (q.kind === 'fragment' || q.kind === 'truhe') {
          // neue Fähigkeit: hohe Säule und pulsierender Ring, weithin sichtbar
          const c = q.kind === 'truhe' ? GOLD_ZAHM : FRAGMENT_ZAHM
          this.pillarS.put(x, 0, z, 0, 0.6, 13, 0, 0.3, 0.2, 0, 0, 0, c, 0.7)
          this.pillarS.put(x, 0, z, 0, 0.2, 16, 0, 0.7, 0.2, 0, 0, 0, c, 1)
          const R = 1.5 + Math.sin(time * 4) * 0.15
          this.fieldB.put(x, 0.066, z, 0, R * 1.3, R * 1.3, 11, 0.3, time, 1, R, 0, c)
        } else if (q.kind === 'waechterherz') this.pillarS.put(x, 0, z, 0, 0.28, 4.5, 0, 0.5, 0.2, 0, 0, 0, def.pal, 0.55)
      }
    }
    for (let i = 0; i < picks.length; i++) {
      const e = picks[i]
      e.mesh.count = e.out.count = e.n
      e.mesh.visible = e.out.visible = e.n > 0
      if (e.n) {
        e.mesh.instanceMatrix.clearUpdateRanges()
        e.mesh.instanceMatrix.addUpdateRange(0, e.n * 16)
        e.mesh.instanceMatrix.needsUpdate = true
      }
    }
  }

  private syncHero(h: Hero, x: number, z: number, dt: number): void {
    if (h.dead) return
    const T = this.t
    this.ghostT -= dt
    if (h.whirl > 0) {
      // nur Bogenklingen am Rand, innen bleibt die Sicht frei
      const c = WIRBEL[this.weapon], fade = Math.min(1, h.whirl / 0.2), g = this.whirlK * (h.avatar > 0 ? 1.35 : 1)
      for (let k = 0; k < 3; k++) {
        this.arcS.put(x, 0.65 + k * 0.35, z, T * 17 + k * 2.1, (k === 1 ? 3.45 : 3.0) * g, k === 1 ? 0.24 : 0.16, 1, k * 0.37, 0.36, 3.6, (k - 1) * 0.4, 0, c, fade * 0.9)
      }
      this.fieldB.put(x, 0.052, z, 0, 4.4 * g, 4.4 * g, 8, 0.2, T, 0.75 * fade, 3.5, 1, c)
      if (Math.random() < dt * 24 * this.dens) {
        const a = Math.random() * TAU
        this.sparks(x + Math.cos(a) * 3 * g, 1, z + Math.sin(a) * 3 * g, 1, 7, 11, c.kern, c.haupt, 0.4, 0.22, 0.1, 6, a + Math.PI / 2, 0.3, TILE.klinge)
      }
      if (Math.random() < dt * 12) this.smoke(x + rnd(-2, 2), 0.15, z + rnd(-2, 2), 1, 1, 0.8, STAUB, 0.45, 0.4, 0, 0.55)
    }
    if (h.thrust > 0) {
      const a = Math.atan2(h.thrustDz, h.thrustDx)
      const fx = x + Math.cos(a) * 1.1, fz = z + Math.sin(a) * 1.1
      // Stoßkeil vor dem Helden
      for (let k = -1; k <= 1; k += 2) this.boltB.put(fx + Math.cos(a) * 0.2, 1.1, fz + Math.sin(a) * 0.2, 0, 1.2, 1.5 + k * 0.15, 4, k, T, Math.cos(a), 0, Math.sin(a), EC.blitz, 0.9)
      if (Math.random() < dt * 45) {
        this.sparks(x, rnd(0.3, 1.6), z, 2, 8, 16, WEISS, EC.blitz.haupt, 0.6, 0.25, 0, 0, a + Math.PI, 0.5)
        this.bandFx(x, rnd(0.4, 1.6), z, x - Math.cos(a) * 3, rnd(0.4, 1.6), z - Math.sin(a) * 3, 0.12, 0.9, 0, EC.blitz, 0.18)
      }
      if (this.ghostT <= 0) { this.ghost(x, z, EC.blitz, 0.25, 0.9); this.smoke(x, 0.15, z, 1, 0.6, 0.9, STAUB, 0.45, 0.4); this.ghostT = 0.035 }
    } else if (h.dodgeT > 0 && this.ghostT <= 0) {
      this.ghost(x, z, EC.frost, 0.28, 0.85)
      this.ghostT = 0.045
    }
    if (h.avatar > 0) {
      const c = EC.klinge, fade = Math.min(1, h.avatar / 0.5)
      for (let k = 0; k < 6; k++) {
        const a = T * 2.6 + (k / 6) * TAU
        this.boltB.put(x + Math.cos(a) * 1.8, 1.5 + Math.sin(T * 3 + k) * 0.2, z + Math.sin(a) * 1.8, 0, 1.15, 0.62, 6, k, T, -Math.sin(a), 0, Math.cos(a), c, fade)
      }
      this.billS.put(x, 1.2, z, 0, 1.8, 2.2, 1, 0, 0.45, 0, 0, 0, GOLD, 0.7 * fade)
      if (Math.random() < dt * 25) this.sparks(x + rnd(-0.6, 0.6), rnd(0.1, 1), z + rnd(-0.4, 0.4), 1, 0, 0.3, GOLD.kern, GOLD.haupt, 0.35, 0.6, 9, -2)
    }
    if (h.shield > 0) this.ballS.put(x, 1.1, z, 0, 1.25, 1.1, 3, 0.4, 0, 0, 0, 0, EC.frost, 0.45)
  }

  // ------------------------------------------------------------ Zeit

  update(dt: number, _time: number): void {
    this.t += dt
    this.uTime.value = this.t
    this.nDeath = this.nHit = 0
    this.last *= Math.exp(-dt * 2.5)
    this.uDeck.value = Math.max(0.24, 1 / (1 + 0.35 * Math.max(0, this.last + this.lastFlaechen - 1)))
    this.particles.setDeck(0.2 + 0.8 * this.uDeck.value)

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]
      m.t += dt
      if (m.t >= m.dur) { this.meteors[i] = this.meteors[this.meteors.length - 1]; this.meteors.pop() }
    }

    this.decal.tick(dt); this.burst.tick(dt); this.ball.tick(dt); this.pillar.tick(dt)
    this.arc.tick(dt); this.ribbon.tick(dt); this.spike.tick(dt)
    this.particles.update(this.t)
  }

  /** Stürzende Sonne mit Schweif und Warnkreis. */
  private drawMeteors(dt: number): void {
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i]
      const u = m.t / m.dur
      const c = EC.feuer
      const k = 1 - u * u * (0.4 + 0.6 * u)    // beschleunigt
      const x = m.x + 11 * k, y = 1 + 8 * k, z = m.z - 2 * k
      const s = 0.9 + m.r * 0.11 + u * 0.5
      this.decalS.put(m.x, 0.064, m.z, 0, m.r * 1.3, m.r * 1.3, 4, 0, u, 0, 0, 0, c)
      this.decalS.put(m.x, 0.05, m.z, 0, m.r * (0.6 + u), m.r * (0.6 + u), 3, 0, 0.3, 0, 0, 0, c, u)
      this.ballS.put(x, y, z, 0, s, 1, 1, 0, 0, 0, 0, 0, c)
      this.billS.put(x, y, z, 0, s * 3.2, s * 3.2, 1, 0, 0.1, 0, 0, 0, c, 0.9)
      const tail = 0.35 + u
      this.ribbonS.put(x + 6 * tail, y + 4.4 * tail, z - 1.1 * tail, 0, s * 1.25, 0, 2, 0.3, 0.2, x, y - 0.3, z, c)
      const p = this.particles
      for (let j = this.count(4); j > 0; j--) {
        const sp = p.reset()
        sp.x = x + rnd(-s, s) * 0.6; sp.y = y + rnd(-s, s) * 0.6; sp.z = z + rnd(-s, s) * 0.6
        sp.vx = rnd(1, 6); sp.vy = rnd(4, 12); sp.vz = rnd(-4, -1); sp.drag = 2
        sp.life = rnd(0.25, 0.55); sp.s0 = s * rnd(0.6, 1.2); sp.s1 = 0.1
        sp.c0 = c.haupt; sp.i0 = 2.6; sp.c1 = c.rand; sp.i1 = 1; sp.tile = TILE.flamme; sp.add = 0.35
        sp.rot = -0.45 + rnd(-0.3, 0.3)
        p.emit()
      }
      if (Math.random() < dt * 30) this.smoke(x, y, z, 1, 0.8, s * 1.4, RAUCH, 0.8, 1, 0, 0.6)
      // Sog der Hitze am Boden
      if (Math.random() < dt * 40) this.vortex(m.x, 0.2, m.z, 1, m.r, GOLD, 3, 0.6, 0.4)
      this.light(x, y, z, c, 2.5, dt * 2)
    }
  }
}
