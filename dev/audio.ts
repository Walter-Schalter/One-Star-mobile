// Testseite: Knöpfe zum Anhören, window.analyse() für die automatische Messung.
import { GameAudio, type UiSound } from '../src/audio/audio.ts'
import type { Track } from '../src/audio/music.ts'
import type { GameEvent, SkillId, WeaponId, Element } from '../src/sim/types.ts'

const p = { x: 3, z: 1 }
const events: [string, GameEvent][] = []
const add = (name: string, ev: GameEvent) => events.push([name, ev])
for (const element of ['feuer', 'frost', 'raum', 'klinge', 'blitz', 'stein'] as Element[]) add('hit ' + element, { e: 'hit', ...p, y: 1, dmg: 10, crit: element === 'klinge', element, kill: false, big: false, id: 1 })
const death = { e: 'death', ...p, y: 0, kind: 'huscher', scale: 1, dx: 1, dz: 0, overkill: 1, element: 'feuer', frozen: false, elite: false } as const
add('death', death); add('death frost', { ...death, frozen: true }); add('death elite', { ...death, elite: true, scale: 1.6 })
for (const weapon of ['startklinge', 'sturmdolche', 'turmhammer', 'sternbogen', 'kettensichel'] as WeaponId[]) add(weapon, { e: 'swing', weapon, ...p, dir: 0, arc: 2, r: 3, step: 0 })
for (const skill of ['feuerball', 'frostwoge', 'sonnensturz', 'sog', 'phasensprung', 'sternenschlund', 'klingenwirbel', 'donnerstoss', 'himmelsschnitt'] as SkillId[]) add(skill, { e: 'cast', skill, ...p, tx: 6, tz: 2, rank: 1 })
for (const big of [0, 1, 2, 3] as const) add('explosion ' + big, { e: 'explosion', ...p, r: 3 + big * 2, element: 'feuer', big })
add('ring', { e: 'ring', ...p, r: 4, element: 'frost' })
add('beam', { e: 'beam', ...p, x2: 8, z2: 1, element: 'blitz', w: 1 })
add('slash', { e: 'slash', ...p, x2: 9, z2: 1, w: 1, big: false })
add('meteor', { e: 'meteor', ...p, r: 5, t: 1 })
add('wall', { e: 'wall', cx: 2, cz: 1, type: 1, dx: 1, dz: 0, element: 'stein' })
add('combo', { e: 'combo', id: 'thermoschock', ...p, n: 2 })
add('streak', { e: 'streak', n: 50 })
for (const kind of ['funke', 'herz', 'splitter', 'waechterherz', 'truhe'] as const) add('pickup ' + kind, { e: 'pickup', kind, amount: 1, ...p })
add('levelup', { e: 'levelup', level: 2 })
add('dodge', { e: 'dodge', ...p, dx: 1, dz: 0 })
add('perfect', { e: 'perfect', ...p })
add('blink', { e: 'blink', ...p, x2: 7, z2: 1 })
add('heroHit', { e: 'heroHit', dmg: 5, dx: 1, dz: 0 })
add('heroDeath', { e: 'heroDeath' })
add('revive', { e: 'revive', how: 'turmherz' })
add('heal', { e: 'heal', amount: 5 })
add('spawn', { e: 'spawn', ...p, kind: 'huscher', elite: false })
add('enemyShot', { e: 'enemyShot', ...p, kind: 'werfer' })
add('blocked', { e: 'blocked', ...p, dir: 0 })
add('fall', { e: 'fall', ...p, kind: 'huscher' })
add('seal', { e: 'seal', ...p, broken: false }); add('seal broken', { e: 'seal', ...p, broken: true })
add('chest', { e: 'chest', ...p })
add('bossPhase', { e: 'bossPhase', phase: 2, ...p })
add('bossAttack', { e: 'bossAttack', name: 'x', ...p })
add('companion', { e: 'companion', id: 'runa', what: 'blitz', ...p, tx: 0, tz: 0 })
add('say', { e: 'say', who: 'brumm', key: 'x' })
add('objective offen', { e: 'objective', done: false }); add('objective', { e: 'objective', done: true })
add('exit', { e: 'exit', ...p })
add('ready', { e: 'ready', slot: 1 })
const uis: UiSound[] = ['klick', 'hover', 'kauf', 'fehler', 'auf', 'zu', 'freischalten', 'herstellen']
const tracks: Track[] = ['titel', 'lager', 'garten', 'sternwarte', 'boss', 'nacht', 'stille']

const live = new GameAudio()
const box = document.getElementById('b')!
const button = (label: string, fn: () => void) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = () => { live.unlock(); fn() }
  box.append(b)
}
for (const t of tracks) button('Musik ' + t, () => live.music(t))
for (const v of [0, 0.4, 1]) button('Gefecht ' + v, () => live.intensity(v))
for (const [n, ev] of events) button(n, () => live.handle(ev, 0, 0))
for (const u of uis) button(u, () => live.ui(u))

const RATE = 44100
function stats(d: Float32Array, from = 0, to = d.length) {
  let peak = 0, sq = 0
  for (let i = from; i < to; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sq += d[i] * d[i] }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sq / (to - from)).toFixed(4) }
}
/** Mittleres Spektrum: Energieanteile je Band und Zahl deutlicher Spitzen */
function spectrum(d: Float32Array) {
  const N = 8192, acc = new Float64Array(N / 2)
  for (let s = 0; s + N < d.length; s += N) {
    const re = new Float64Array(N), im = new Float64Array(N)
    for (let i = 0; i < N; i++) {
      let r = 0
      for (let b = 0; b < 13; b++) r |= ((i >> b) & 1) << (12 - b)
      re[r] = d[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
    }
    for (let m = 2; m <= N; m *= 2) for (let k = 0; k < m / 2; k++) {
      const wr = Math.cos((-2 * Math.PI * k) / m), wi = Math.sin((-2 * Math.PI * k) / m)
      for (let i = k; i < N; i += m) {
        const j = i + m / 2, tr = wr * re[j] - wi * im[j], ti = wr * im[j] + wi * re[j]
        re[j] = re[i] - tr; im[j] = im[i] - ti; re[i] += tr; im[i] += ti
      }
    }
    for (let i = 0; i < N / 2; i++) acc[i] += re[i] * re[i] + im[i] * im[i]
  }
  const total = acc.reduce((a, b) => a + b, 0) || 1
  const band = (lo: number, hi: number) => {
    let s = 0
    for (let i = Math.floor((lo * N) / RATE); i < Math.min(N / 2, (hi * N) / RATE); i++) s += acc[i]
    return +(s / total).toFixed(3)
  }
  const max = Math.max(...acc)
  let peaks = 0
  for (let i = 2; i < N / 2 - 2; i++) if (acc[i] > max * 0.01 && acc[i] > acc[i - 1] && acc[i] >= acc[i + 1]) peaks++
  return { sub150: band(0, 150), tief: band(150, 600), mitte: band(600, 2500), hoch: band(2500, 22050), peaks, top: +(max / total).toFixed(3) }
}

async function offline(sec: number) {
  const ctx = new OfflineAudioContext(2, sec * RATE, RATE)
  const a = new GameAudio(ctx)
  a.unlock()
  await a.ready
  return { ctx, a }
}
const mix = (b: AudioBuffer) => {
  const l = b.getChannelData(0), r = b.getChannelData(1)
  return { l, r, m: l.map((v, i) => (v + r[i]) / 2) }
}
const full = (b: AudioBuffer) => {
  const { l, r, m } = mix(b)
  return { peak: Math.max(stats(l).peak, stats(r).peak), rms: stats(m).rms, ...spectrum(m) }
}

async function analyse() {
  const res: Record<string, unknown> = {}
  // jedes Ereignis einzeln, alle 3 s
  const all = [...events.map(([n]) => n), ...uis]
  const { ctx, a } = await offline(all.length * 3)
  all.forEach((_, i) => {
    void ctx.suspend(i * 3 + 0.01).then(() => {
      if (i < events.length) a.handle(events[i][1], 0, 0); else a.ui(uis[i - events.length])
      void ctx.resume()
    })
  })
  const m = mix(await ctx.startRendering()).m
  res.events = all.map((n, i) => { const s = stats(m, i * 3 * RATE, (i * 3 + 1.5) * RATE); return `${n} ${s.peak}/${s.rms}` }).join(' | ')
  for (const t of tracks.slice(0, 6)) {
    const o = await offline(20)
    o.a.intensity(1); o.a.music(t); o.a.tick(20)
    res['musik ' + t] = full(await o.ctx.startRendering())
  }
  // Belastung: 150 Tode + Treffer je Welle, Explosionen, Ultimate, Boss-Musik
  const s = await offline(6)
  s.a.setVolumes({ master: 1, sfx: 1, musik: 1 })
  s.a.intensity(1); s.a.music('boss'); s.a.tick(6)
  for (let w = 0; w < 40; w++) void s.ctx.suspend(0.5 + w * 0.1).then(() => {
    const n = w % 10 === 0 ? 150 : 8
    for (let i = 0; i < n; i++) {
      s.a.handle({ ...death, x: Math.random() * 16 - 8 }, 0, 0)
      s.a.handle(events[0][1], 0, 0)
      s.a.handle({ e: 'pickup', kind: 'funke', amount: 1, x: 0, z: 0 }, 0, 0)
    }
    if (w % 10 === 0) for (const k of ['explosion 3', 'explosion 2', 'sonnensturz', 'levelup', 'combo']) s.a.handle(events.find(e => e[0] === k)![1], 0, 0)
    void s.ctx.resume()
  })
  res.belastung = full(await s.ctx.startRendering())
  return res
}
Object.assign(window, { analyse, live })
