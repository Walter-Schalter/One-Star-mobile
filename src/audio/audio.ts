// Ton der Spielwelt: Mischpult, Stimmenbegrenzung, Vertonung der GameEvents.
// Darf nie werfen: ohne (oder mit blockiertem) AudioContext bleibt alles still.
import type { GameEvent } from '../sim/types.ts'
import { MusicPlayer, ROOTS, type Track } from './music.ts'
import { SFX, SR, impulse, instrument, type Instr, type SfxName } from './synth.ts'

export type UiSound = 'klick' | 'hover' | 'kauf' | 'fehler' | 'auf' | 'zu' | 'freischalten' | 'herstellen'
export interface Volumes { master: number; sfx: number; musik: number }

/** Drossel je Klanggruppe: höchstens `max` Stimmen, mindestens `gap` Sekunden Abstand */
const LIMITS: Record<string, [max: number, gap: number]> = {
  hit: [8, 0.028], crit: [4, 0.05], death: [14, 0.019], boom: [6, 0.05], swing: [4, 0.04],
  funke: [6, 0.045], spawn: [2, 0.18], shot: [3, 0.09], wall: [4, 0.07], blocked: [3, 0.08],
  fall: [3, 0.1], ring: [3, 0.08], zap: [3, 0.07], material: [3, 0.07], ready: [2, 0.1], cast: [5, 0.06],
}
const MAX_VOICES = 44
const PENTA = [0, 2, 4, 7, 9]

/** Halbtöne der n-ten Stufe der pentatonischen Funken-Leiter */
export const ladder = (n: number) => 12 * Math.floor(n / 5) + PENTA[n % 5] - 12

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a))
const jitter = (v: number) => 1 + (Math.random() * 2 - 1) * v

interface PlayOpt {
  vol?: number; rate?: number; delay?: number
  x?: number; z?: number
  /** Anteil Nachhall */
  wet?: number
  /** Gruppe für die Drossel; ohne Gruppe immer hörbar */
  g?: string
}

export class GameAudio {
  private ctx: BaseAudioContext | null = null
  private buffers = new Map<string, AudioBuffer>()
  private samples = new Map<string, { buf: AudioBuffer; freq: number }>()
  private master!: GainNode
  private sfxBus!: GainNode
  private sfxVerb!: GainNode
  private musicBus!: GainNode
  private musicIn!: GainNode
  private duckGain!: GainNode
  private player: MusicPlayer | null = null
  private wanted: Track = 'stille'
  private level = 0
  private vol: Volumes = { master: 0.8, sfx: 0.9, musik: 0.6 }
  private voices = new Map<string, number[]>()
  private all: number[] = []
  private last = new Map<string, number>()
  private sparkStep = 0
  private sparkAt = -9
  private heroX = 0
  private heroZ = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private paused = false
  /** erfüllt, sobald alle Klänge gerechnet sind */
  ready: Promise<void> = Promise.resolve()

  /** `external` nur für Tests/Aufnahmen (OfflineAudioContext) */
  constructor(private external?: BaseAudioContext) {}

  unlock(): void {
    try {
      if (!this.ctx) {
        let ctx = this.external
        if (!ctx) {
          const g = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
          const AC = g.AudioContext ?? g.webkitAudioContext
          if (!AC) return
          ctx = new AC()
        }
        this.build(ctx)
        this.ctx = ctx
        this.ready = this.renderAll()
        if (!this.external) this.timer = setInterval(() => this.tick(), 60)
        this.startMusic()
      }
      if (!this.paused) this.wake()
    } catch { this.ctx = null }
  }

  private wake(): void {
    const c = this.ctx as AudioContext | null
    if (c && !this.external && c.state !== 'running') c.resume?.()?.catch(() => {})
  }

  suspend(): void {
    this.paused = true
    try {
      if (!this.external) (this.ctx as AudioContext | null)?.suspend?.()?.catch(() => {})
    } catch { /* egal */ }
  }

  resume(): void {
    this.paused = false
    try { this.wake() } catch { /* egal */ }
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    try { (this.ctx as AudioContext | null)?.close?.()?.catch(() => {}) } catch { /* egal */ }
    this.ctx = null
  }

  private build(ctx: BaseAudioContext): void {
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g }
    // Weiche Begrenzung am Ende: linear bis 0,7, danach gebogen, nie über 0,97
    const clip = ctx.createWaveShaper()
    const curve = new Float32Array(2049)
    for (let i = 0; i < curve.length; i++) {
      const x = ((i - 1024) / 1024) * 2, a = Math.abs(x)
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27))
    }
    clip.curve = curve
    clip.connect(ctx.destination)
    const half = gain(0.5, clip)
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 8
    comp.attack.value = 0.003; comp.release.value = 0.22
    comp.connect(half)
    this.master = gain(this.vol.master * 0.75, comp)
    // Nachhall-Antwort direkt in der Kontextrate (Convolver verlangt das)
    const ir = impulse(2.2)
    const n = Math.floor((ir[0].length * ctx.sampleRate) / SR)
    const irBuf = ctx.createBuffer(2, n, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = irBuf.getChannelData(ch)
      for (let i = 0; i < n; i++) d[i] = ir[ch][Math.floor((i * SR) / ctx.sampleRate)] ?? 0
    }
    const verb = (to: AudioNode, v: number) => {
      const c = ctx.createConvolver()
      c.buffer = irBuf
      c.connect(to)
      return gain(v, c)
    }
    this.sfxBus = gain(this.vol.sfx, this.master)
    this.sfxVerb = verb(this.sfxBus, 1)
    this.musicBus = gain(this.vol.musik, this.master)
    this.duckGain = gain(1, this.musicBus)
    this.musicIn = gain(1.4, this.duckGain)
    this.musicIn.connect(verb(this.duckGain, 0.28))
  }

  /** Klänge gestaffelt vorrechnen: je Häppchen nur wenige Millisekunden */
  private renderAll(): Promise<void> {
    const jobs: (() => void)[] = []
    const make = (data: Float32Array) => {
      const b = this.ctx!.createBuffer(1, data.length, SR)
      b.getChannelData(0).set(data)
      return b
    }
    const sfx = (n: SfxName) => () => { this.buffers.set(n, make(SFX[n]())) }
    const names = Object.keys(SFX) as SfxName[]
    for (const n of names) if (n.startsWith('ui_')) jobs.push(sfx(n))
    for (const [i, roots] of Object.entries(ROOTS) as [Instr, number[]][]) {
      for (const r of roots) jobs.push(() => {
        const s = instrument(i, r)
        this.samples.set(i + r, { buf: make(s.data), freq: s.freq })
      })
    }
    for (const n of names) if (!n.startsWith('ui_')) jobs.push(sfx(n))
    return new Promise(done => {
      let k = 0
      const step = () => {
        const t0 = performance.now()
        while (k < jobs.length && (this.external || performance.now() - t0 < 6)) {
          try { if (this.ctx) jobs[k]() } catch { /* dieser Klang bleibt stumm */ }
          k++
        }
        if (k < jobs.length) setTimeout(step, 8)
        else done()
      }
      setTimeout(step, 0)
    })
  }

  private play(name: SfxName, o: PlayOpt = {}): void {
    const ctx = this.ctx, buf = this.buffers.get(name)
    if (!ctx || !buf) return
    const now = ctx.currentTime
    let vol = o.vol ?? 1, pan = 0
    if (o.x !== undefined && o.z !== undefined) {
      const dx = o.x - this.heroX, d = Math.hypot(dx, o.z - this.heroZ)
      pan = clamp(dx / 20, -0.75, 0.75)
      vol *= 1 / (1 + Math.max(0, d - 7) / 16)
    }
    const rate = clamp(o.rate ?? 1, 0.25, 4)
    const at = now + (o.delay ?? 0)
    if (o.g) {
      const [max, gap] = LIMITS[o.g] ?? [4, 0.05]
      let list = this.voices.get(o.g)
      if (!list) this.voices.set(o.g, (list = []))
      prune(list, now); prune(this.all, now)
      if (list.length >= max || this.all.length >= MAX_VOICES || now - (this.last.get(o.g) ?? -9) < gap) return
      this.last.set(o.g, now)
      // viele gleichzeitig: jede einzelne etwas leiser
      vol /= 1 + list.length * 0.07
      list.push(at + buf.duration / rate)
    }
    this.all.push(at + buf.duration / rate)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = rate
    const g = ctx.createGain()
    g.gain.value = vol
    src.connect(g)
    let tail: AudioNode = g
    if (pan) {
      const p = ctx.createStereoPanner()
      p.pan.value = pan
      g.connect(p)
      tail = p
    }
    tail.connect(this.sfxBus)
    if (o.wet) {
      const w = ctx.createGain()
      w.gain.value = o.wet
      tail.connect(w)
      w.connect(this.sfxVerb)
    }
    src.start(at)
  }

  /** Musik kurz absenken */
  private duck(depth: number, sec: number): void {
    if (!this.ctx) return
    const p = this.duckGain.gain, t = this.ctx.currentTime
    p.cancelScheduledValues(t)
    p.setTargetAtTime(1 - depth, t, 0.02)
    p.setTargetAtTime(1, t + sec, 0.4)
  }

  handle(ev: GameEvent, heroX: number, heroZ: number): void {
    if (!this.ctx || this.paused) return
    this.heroX = heroX
    this.heroZ = heroZ
    try { this.sound(ev) } catch { /* Ton darf das Spiel nie anhalten */ }
  }

  private sound(ev: GameEvent): void {
    const at = 'x' in ev ? { x: ev.x, z: ev.z } : {}
    switch (ev.e) {
      case 'hit':
        this.play(`hit_${ev.element}`, { ...at, g: 'hit', vol: ev.big ? 0.6 : 0.38, rate: jitter(0.14) * (ev.big ? 0.8 : 1) })
        if (ev.crit) this.play('crit', { ...at, g: 'crit', vol: 0.55, rate: jitter(0.08) })
        break
      case 'death': {
        const size = clamp(1 / Math.sqrt(ev.scale || 1), 0.6, 1.4)
        if (ev.elite) this.play('death_elite', { ...at, vol: 0.8, rate: jitter(0.08) * size, wet: 0.2 })
        else {
          const name: SfxName = ev.frozen ? 'death_frost' : (['death1', 'death2', 'death3'] as const)[Math.floor(Math.random() * 3)]
          this.play(name, { ...at, g: 'death', vol: 0.5, rate: jitter(0.25) * size, delay: Math.random() * 0.045 })
        }
        break
      }
      case 'swing': {
        const step = [1, 1.09, 0.93][ev.step % 3]
        this.play(`swing_${ev.weapon}`, { ...at, g: 'swing', vol: 0.34, rate: step * jitter(0.05) })
        break
      }
      case 'cast': {
        const ult = ev.skill === 'sonnensturz' || ev.skill === 'sternenschlund' || ev.skill === 'himmelsschnitt'
        const r = Number.isFinite(ev.rank) ? ev.rank : 1
        this.play(`cast_${ev.skill}`, { ...at, g: ult ? undefined : 'cast', vol: ult ? 0.9 : 0.6, rate: jitter(0.05) * clamp(1.03 - r * 0.02, 0.85, 1), wet: ult ? 0.45 : 0.12 })
        if (ult) this.duck(0.55, 1)
        break
      }
      case 'explosion': {
        const b = ev.big
        this.play(`boom${b}`, { ...at, g: b < 2 ? 'boom' : undefined, vol: [0.4, 0.6, 0.8, 1][b], rate: jitter(0.1), wet: [0, 0.08, 0.3, 0.7][b] })
        if (ev.element !== 'stein') this.play(`hit_${ev.element}`, { ...at, g: 'hit', vol: 0.3, rate: 0.55 })
        if (b >= 2) this.duck(b === 3 ? 0.75 : 0.45, b === 3 ? 1.2 : 0.4)
        break
      }
      case 'ring': this.play('ring', { ...at, g: 'ring', vol: 0.4, rate: jitter(0.1) * clamp(4 / (ev.r || 4), 0.7, 1.4) }); break
      case 'beam': this.play(ev.element === 'blitz' ? 'zap' : `hit_${ev.element}`, { ...at, g: 'zap', vol: 0.45, rate: jitter(0.12) }); break
      case 'slash': this.play(ev.big ? 'cast_himmelsschnitt' : 'swing_startklinge', { ...at, g: 'ring', vol: ev.big ? 0.6 : 0.4, rate: jitter(0.1) * 1.2, wet: ev.big ? 0.3 : 0 }); break
      case 'meteor': this.play('meteor', { ...at, vol: 0.7, rate: clamp(1 / (ev.t || 1), 0.5, 2.5), wet: 0.3 }); break
      case 'wall': this.play('wall', { x: ev.cx * 2, z: ev.cz * 2, g: 'wall', vol: 0.65, rate: jitter(0.2), wet: 0.12 }); break
      case 'combo':
        this.play('combo', { ...at, vol: 0.7, rate: 2 ** (PENTA[clamp(ev.n - 1, 0, 4)] / 12), wet: 0.35 })
        this.duck(0.3, 0.5)
        break
      case 'streak': this.play('streak', { vol: 0.45, rate: 2 ** (PENTA[Math.abs(Math.floor(ev.n / 25)) % 5] / 12), wet: 0.2 }); break
      case 'pickup':
        if (ev.kind === 'funke') this.spark(ev.x, ev.z)
        else if (ev.kind === 'herz') this.play('herz', { vol: 0.6 })
        else if (ev.kind === 'truhe' || ev.kind === 'fragment') this.play('chest', { vol: 0.6, wet: 0.3 })
        else this.play('material', { g: 'material', vol: 0.55, rate: { splitter: 1, glutkern: 0.89, leerenstaub: 1.122, klingenstahl: 1.335, waechterherz: 0.667 }[ev.kind] })
        break
      case 'levelup': this.play('levelup', { vol: 0.8, wet: 0.3 }); this.duck(0.45, 1.1); break
      case 'dodge': this.play('dodge', { ...at, vol: 0.45, rate: jitter(0.08) }); break
      case 'perfect': this.play('perfect', { vol: 0.8, wet: 0.35 }); this.duck(0.6, 0.7); break
      case 'blink': this.play('blink', { vol: 0.6, rate: jitter(0.08) }); break
      case 'heroHit': this.play('heroHit', { vol: 0.75, rate: jitter(0.08) }); this.duck(0.25, 0.15); break
      case 'heroDeath': this.play('heroDeath', { vol: 0.9, wet: 0.5 }); this.duck(0.85, 2.2); break
      case 'revive': this.play('revive', { vol: 0.8, wet: 0.4 }); this.duck(0.4, 1); break
      case 'heal': this.play('herz', { vol: 0.35, rate: 1.122, g: 'material' }); break
      case 'spawn': this.play('spawn', { ...at, g: 'spawn', vol: ev.elite ? 0.5 : 0.18, rate: jitter(0.2) * (ev.elite ? 0.65 : 1) }); break
      case 'enemyShot': this.play('shot', { ...at, g: 'shot', vol: 0.4, rate: jitter(0.12) }); break
      case 'blocked': this.play('blocked', { ...at, g: 'blocked', vol: 0.45, rate: jitter(0.1) }); break
      case 'fall': this.play('fall', { ...at, g: 'fall', vol: 0.4, rate: jitter(0.2) }); break
      case 'seal': this.play(ev.broken ? 'sealBreak' : 'seal', { ...at, g: ev.broken ? undefined : 'blocked', vol: ev.broken ? 0.85 : 0.4, wet: ev.broken ? 0.4 : 0 }); break
      case 'chest': this.play('chest', { ...at, vol: 0.75, wet: 0.3 }); break
      case 'bossPhase': this.play('bossPhase', { vol: 0.9, wet: 0.6 }); this.duck(0.7, 1.4); break
      case 'bossAttack': this.play('bossAttack', { ...at, vol: 0.65, rate: jitter(0.08), wet: 0.2 }); break
      case 'companion': this.play('companion', { ...at, g: 'ring', vol: 0.35, rate: jitter(0.06) * (ev.id === 'brumm' ? 0.6 : 1.1) }); break
      case 'say': this.play('say', { g: 'ready', vol: 0.5, rate: ev.who === 'runa' ? 1.2 : ev.who === 'brumm' ? 0.65 : 0.45 }); break
      case 'objective':
        if (ev.done) { this.play('objective', { vol: 0.75, wet: 0.35 }); this.duck(0.35, 0.9) }
        else this.play('ready', { g: 'ready', vol: 0.6, rate: 0.75 })
        break
      case 'exit': this.play('exit', { ...at, vol: 0.7, wet: 0.4 }); break
      case 'ready': this.play('ready', { g: 'ready', vol: 0.55, rate: 2 ** (PENTA[ev.slot % 5] / 12) }); break
    }
  }

  /** Funken: bei schneller Folge die pentatonische Leiter hinauf */
  private spark(x: number, z: number): void {
    const now = this.ctx!.currentTime
    if (now - this.sparkAt < 0.045) return
    if (now - this.sparkAt > 0.7) this.sparkStep = 0
    // oben angekommen: in der letzten Oktave kreisen
    else this.sparkStep = this.sparkStep >= 14 ? 10 : this.sparkStep + 1
    this.sparkAt = now
    this.play('funke', { x, z, g: 'funke', vol: 0.4, rate: 2 ** (ladder(this.sparkStep) / 12) })
  }

  ui(name: UiSound): void {
    try {
      if (!this.ctx) return
      this.play(`ui_${name}`, { vol: 0.8, wet: name === 'freischalten' || name === 'herstellen' ? 0.25 : 0 })
    } catch { /* egal */ }
  }

  music(track: Track): void {
    this.wanted = track
    try { this.startMusic() } catch { /* egal */ }
  }

  private startMusic(): void {
    if (!this.ctx || (this.player?.track ?? 'stille') === this.wanted) return
    this.player?.stop()
    const old = this.player
    if (old) setTimeout(() => old.out.disconnect(), 4000)
    this.player = this.wanted === 'stille' ? null
      : new MusicPlayer(this.ctx, this.wanted, (i, r) => this.samples.get(i + r), this.musicIn, this.level)
    this.tick()
  }

  /** Taktplaner; bei Aufnahmen von außen mit Zielzeit aufrufen */
  tick(until?: number): void {
    const ctx = this.ctx
    if (!ctx || !this.player) return
    // erst beginnen, wenn die Instrumente da sind (der Intervall versucht es wieder)
    if (this.samples.size < Object.values(ROOTS).flat().length) return
    try { this.player.scheduleUntil(until ?? ctx.currentTime + 0.35) } catch { /* egal */ }
  }

  intensity(v: number): void {
    const n = clamp(v, 0, 1)
    if (Math.abs(n - this.level) < 0.02 && n !== 0 && n !== 1) return
    this.level = n
    try { this.player?.setIntensity(n) } catch { /* egal */ }
  }

  setVolumes(v: Partial<Volumes>): void {
    for (const k of ['master', 'sfx', 'musik'] as const) if (v[k] !== undefined) this.vol[k] = clamp(v[k], 0, 1)
    if (!this.ctx) return
    try {
      const t = this.ctx.currentTime
      this.master.gain.setTargetAtTime(this.vol.master * 0.75, t, 0.03)
      this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.03)
      this.musicBus.gain.setTargetAtTime(this.vol.musik, t, 0.03)
    } catch { /* egal */ }
  }
}

/** abgelaufene Stimmen aus der Liste nehmen (ohne neue Liste) */
function prune(list: number[], now: number): void {
  let n = 0
  for (const end of list) if (end > now) list[n++] = end
  list.length = n
}
