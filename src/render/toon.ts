// Gemeinsames Toon-Material mit Umriss: harte Lichtstufen, violette Schatten, Kantenlicht,
// Leuchten über aGlow, Statuseffekte und Verformung im Vertexshader (auch für InstancedMesh).
//
// Je Figur/Instanz: aAnim = (Laufphase, Zustand, Zeit im Zustand, Einblendung 0..1)
//                   aFx   = (Aufblitzen, gefroren, brennt, betäubt), aSeed = Zufallsversatz.
// Instanziert sind das Attribute, sonst Uniforms gleichen Namens.
import * as THREE from 'three'

export interface ToonShared {
  uTime: { value: number }
  /** nur ohne Instancing */
  aAnim: { value: THREE.Vector4 }
  aFx: { value: THREE.Vector4 }
  aSeed: { value: number }
  uGlowMul: { value: number }
  /** rgb = Farbe, w = Anteil (z.B. Avatar) */
  uTint: { value: THREE.Vector4 }
}

export interface ToonSet {
  mat: THREE.MeshLambertMaterial
  outline: THREE.MeshBasicMaterial
  depth: THREE.MeshDepthMaterial
  uniforms: ToonShared
  dispose(): void
}

export interface ToonOpts {
  instanced?: boolean
  /** eindeutiger Schlüssel je anim-Code */
  key?: string
  /** GLSL: void tbAnim(inout vec3 p, inout vec3 n, int bone, float ph, float st, float stT, float t, inout float glow) */
  anim?: string
}

const COMMON_V = /* glsl */`
#ifdef TB_INST
attribute vec4 aAnim; attribute vec4 aFx; attribute float aSeed;
#else
uniform vec4 aAnim; uniform vec4 aFx; uniform float aSeed;
#endif
attribute float aGlow; attribute float aBone;
uniform float uTime;
varying float vGlow; varying vec4 vFx; varying float vSpawn; varying float vH;

void tbRot(inout vec3 p, inout vec3 n, vec3 pv, int ax, float a) {
  float c = cos(a), s = sin(a);
  mat3 m = ax == 0 ? mat3(1,0,0, 0,c,s, 0,-s,c) : ax == 1 ? mat3(c,0,-s, 0,1,0, s,0,c) : mat3(c,s,0, -s,c,0, 0,0,1);
  p = m * (p - pv) + pv; n = m * n;
}
`

const DEFORM = /* glsl */`
void tbDeform(inout vec3 p, inout vec3 n, inout float glow) {
  float frozen = step(0.001, aFx.y);
  float t = frozen > 0.5 ? aSeed : uTime + aSeed;
  tbAnim(p, n, int(aBone + 0.5), aAnim.x, aAnim.y, frozen > 0.5 ? 0.0 : aAnim.z, t, glow);
  // Treffer: kurz quetschen
  float q = aFx.x * (1.0 - frozen);
  p.y *= 1.0 - 0.2 * q; p.xz *= 1.0 + 0.16 * q;
  // betäubt: Taumeln um die Füße
  if (aFx.w > 0.001 && frozen < 0.5) {
    tbRot(p, n, vec3(0.0), 2, sin(uTime * 7.0 + aSeed) * 0.2);
    tbRot(p, n, vec3(0.0), 0, cos(uTime * 5.3 + aSeed) * 0.14);
  }
  // Erscheinen: aus dem Boden wachsen
  float sp = aAnim.w;
  if (sp < 0.999) {
    float k = sp * sp * (3.0 - 2.0 * sp);
    p.y = p.y * (0.55 + 0.45 * k) - (1.0 - k) * 0.9;
    p.xz *= 1.25 - 0.25 * k;
  }
}
`

const NO_ANIM = 'void tbAnim(inout vec3 p, inout vec3 n, int bone, float ph, float st, float stT, float t, inout float glow) {}'

const HASH = /* glsl */`
float tbHash(vec2 c) { return fract(sin(dot(floor(c * 0.5), vec2(12.9898, 78.233))) * 43758.5453); }
`

export function makeToon(o: ToonOpts = {}): ToonSet {
  const uniforms: ToonShared = {
    uTime: { value: 0 },
    aAnim: { value: new THREE.Vector4(0, 0, 0, 1) },
    aFx: { value: new THREE.Vector4(0, 0, 0, 0) },
    aSeed: { value: 0 },
    uGlowMul: { value: 1 },
    uTint: { value: new THREE.Vector4(1, 0.8, 0.3, 0) },
  }
  const anim = o.anim ?? NO_ANIM
  const key = `tb-${o.key ?? 'plain'}-${o.instanced ? 'i' : 's'}`
  const head = (o.instanced ? '#define TB_INST\n' : '') + COMMON_V + anim + DEFORM

  const vertex = (shader: THREE.WebGLProgramParametersWithUniforms, extra: string) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + head + extra)
      .replace('#include <begin_vertex>', /* glsl */`
        vec3 transformed = vec3(position); vec3 tbN = vec3(0.0, 1.0, 0.0); float tbG = aGlow;
        tbDeform(transformed, tbN, tbG);
        vGlow = tbG; vFx = aFx; vSpawn = aAnim.w; vH = position.y;`)
  }

  // ---------- Fläche ----------
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = shader => {
    vertex(shader, '')
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */`
      vec3 objectNormal = vec3(normal);
      { vec3 tbP = vec3(position); float tbG0 = aGlow; tbDeform(tbP, objectNormal, tbG0); }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec4 vFx; varying float vSpawn; varying float vH;\nuniform float uTime; uniform float uGlowMul; uniform vec4 uTint;' + HASH)
      .replace('#include <lights_lambert_pars_fragment>', /* glsl */`
        varying vec3 vViewPosition;
        struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
        void RE_Direct_Toon(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in LambertMaterial m, inout ReflectedLight rl) {
          float d = dot(gn, dl.direction);
          float band = 0.55 * smoothstep(-0.06, 0.0, d) + 0.45 * smoothstep(0.46, 0.52, d);
          rl.directDiffuse += dl.color * band * BRDF_Lambert(m.diffuseColor);
        }
        void RE_Indirect_Toon(const in vec3 irr, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in LambertMaterial m, inout ReflectedLight rl) {
          rl.indirectDiffuse += irr * vec3(0.9, 0.88, 1.12) * BRDF_Lambert(m.diffuseColor);
        }
        #define RE_Direct RE_Direct_Toon
        #define RE_IndirectDiffuse RE_Indirect_Toon`)
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        if (vSpawn < 0.999 && tbHash(gl_FragCoord.xy) > vSpawn * 1.35) discard;
        float tbGlow = max(vGlow, 0.0) * uGlowMul;
        vec3 tbBase = mix(diffuseColor.rgb, uTint.rgb, uTint.w * 0.45);
        float tbIce = step(0.001, vFx.y);
        tbBase = mix(tbBase, vec3(0.30, 0.62, 0.95) * (0.55 + dot(tbBase, vec3(0.5))), tbIce * 0.78);
        tbGlow *= 1.0 - tbIce * 0.7;
        diffuseColor.rgb = tbBase * (1.0 - clamp(tbGlow, 0.0, 1.0));`)
      .replace('#include <aomap_fragment>', /* glsl */`
        #include <aomap_fragment>
        // Schatten bleiben farbig, nie schwarz
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.13, 0.09, 0.25);
        {
          float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
          float rim = smoothstep(0.5, 0.78, fr) * saturate(0.45 + normal.y * 0.8);
          totalEmissiveRadiance += rim * (vec3(0.16, 0.19, 0.36) + tbBase * 0.9);
          totalEmissiveRadiance += tbBase * tbGlow;
          totalEmissiveRadiance += uTint.rgb * uTint.w * (0.12 + smoothstep(0.3, 0.9, fr) * 2.2);
          if (tbIce > 0.5) {
            float gl = pow(saturate(dot(normal, normalize(vec3(0.3, 0.7, 0.6)))), 18.0);
            totalEmissiveRadiance += vec3(0.6, 0.85, 1.0) * (gl * 1.6 + smoothstep(0.45, 0.9, fr) * 0.9);
          }
          if (vFx.z > 0.001) {
            float fl = 0.7 + 0.3 * sin(uTime * 17.0 + vH * 14.0);
            totalEmissiveRadiance += vec3(3.0, 0.9, 0.08) * fl * (smoothstep(0.35, 0.85, fr) + 0.07);
          }
          if (vFx.w > 0.001) totalEmissiveRadiance += vec3(0.7, 0.55, 0.1) * (0.5 + 0.5 * sin(uTime * 12.0)) * 0.35;
          if (vSpawn < 0.999) totalEmissiveRadiance += vec3(0.9, 0.35, 1.6) * (1.0 - vSpawn);
        }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        // Nahe Feuer und Lampen dürfen Figuren nicht überbelichten
        outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.5 + totalEmissiveRadiance);
        outgoingLight = mix(outgoingLight, vec3(1.25, 1.18, 1.05), clamp(vFx.x, 0.0, 1.0) * 0.68 * (1.0 - step(0.8, vGlow))); // Augen bleiben
        #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => key + '-m'

  // ---------- Umriss (umgedrehte Hülle, ungefähr gleich dick auf dem Bildschirm) ----------
  const outline = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide })
  outline.onBeforeCompile = shader => {
    vertex(shader, 'attribute vec3 aSmooth;\n')
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', /* glsl */`
      #include <project_vertex>
      {
        vec3 sn = aSmooth; vec3 tbP = vec3(position); float tbG0 = aGlow;
        tbDeform(tbP, sn, tbG0);
        #ifdef USE_INSTANCING
          sn = mat3(instanceMatrix) * sn;
        #endif
        vec3 cn = mat3(projectionMatrix) * (mat3(modelViewMatrix) * sn);
        float asp = projectionMatrix[0][0] / projectionMatrix[1][1];
        vec2 d = vec2(cn.x / asp, cn.y);
        d /= max(length(d), 1e-5);
        float w = clamp(0.03 * projectionMatrix[1][1] / gl_Position.w, 0.0032, 0.008);
        // Leuchtteile (Augen, Flammen) bekommen keinen Rand
        if (aGlow > 0.8) w = 0.0;
        gl_Position.xy += d * vec2(asp, 1.0) * w * gl_Position.w;
      }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec4 vFx; varying float vSpawn; varying float vH;\nuniform float uTime; uniform vec4 uTint;' + HASH)
      .replace('#include <opaque_fragment>', /* glsl */`
        if (vSpawn < 0.999 && tbHash(gl_FragCoord.xy) > vSpawn * 1.35) discard;
        outgoingLight = vec3(0.012, 0.006, 0.026);
        outgoingLight = mix(outgoingLight, uTint.rgb * 2.2, uTint.w);
        if (vFx.y > 0.001) outgoingLight = vec3(0.35, 0.75, 1.15);
        if (vFx.z > 0.001) outgoingLight = vec3(3.2, 0.95, 0.06) * (0.75 + 0.25 * sin(uTime * 15.0 + vH * 11.0));
        if (vFx.w > 0.001) outgoingLight = mix(outgoingLight, vec3(1.6, 1.2, 0.2), 0.5 + 0.5 * sin(uTime * 12.0));
        outgoingLight = mix(outgoingLight, vec3(0.9, 0.5, 0.3), clamp(vFx.x, 0.0, 1.0) * 0.5); // Umriss bleibt: Form erkennbar
        #include <opaque_fragment>`)
  }
  outline.customProgramCacheKey = () => key + '-o'

  // ---------- Schattenwurf mit gleicher Verformung ----------
  const depth = new THREE.MeshDepthMaterial()
  depth.onBeforeCompile = shader => vertex(shader, '')
  depth.customProgramCacheKey = () => key + '-d'

  return { mat, outline, depth, uniforms, dispose() { mat.dispose(); outline.dispose(); depth.dispose() } }
}

/** Einzelfigur: Mesh mit Umriss als Kind, wirft und empfängt Schatten. */
export function toonMesh(g: THREE.BufferGeometry, t: ToonSet): THREE.Mesh {
  const m = new THREE.Mesh(g, t.mat)
  m.castShadow = true; m.receiveShadow = true
  m.customDepthMaterial = t.depth
  m.add(new THREE.Mesh(g, t.outline))
  return m
}
