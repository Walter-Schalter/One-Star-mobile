// Spielablauf: Bildschleife, Kamera, Zustände. Verbindet Logik, Grafik, Ton und Oberfläche.
import * as THREE from 'three'
import { GameAudio } from './audio/audio'
import { makeBot, think } from './bot/bot'
import { COMBOS } from './data/combos'
import { SKILLS } from './data/skills'
import { Controls } from './input'
import { xpNeed } from './meta/build'
import { SaveStore, newSave, serialize, parse, type LoadResult } from './meta/save'
import { Session } from './meta/session'
import { EnemyViews } from './render/enemies'
import { Environment } from './render/environment'
import { HeroView } from './render/hero'
import { Overlay } from './render/overlay'
import { Pipeline } from './render/pipeline'
import type { Quality } from './render/quality'
import { Vfx } from './render/vfx'
import type { GameEvent, Input } from './sim/types'
import { DT } from './sim/world'
import { formatZahl } from './ui/format'
import { Hud, type HudView } from './ui/hud'
import { icon, skillIcon } from './ui/icons'
import { Screens } from './ui/screens'
import { DEFAULT_SETTINGS, type Settings } from './ui/settings'

const params = new URLSearchParams(location.search)
const TEMPO = Number(params.get('tempo')) || 1
const SETTINGS_KEY = 'turmbrecher.einstellungen'
const KEYS = ['Q', 'E', 'R', 'F']

export class Game {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400)
  settings: Settings
  store = new SaveStore(localStorage)
  session!: Session
  state: 'titel' | 'spiel' | 'pause' | 'ergebnis' = 'titel'
  readonly errors: string[] = []
  /** für den Browsertest (e2e): Bot-Verstand, der über echte Tasten spielt */
  readonly botKit = { makeBot, think }

  private pipeline: Pipeline
  private env: Environment
  private hero: HeroView
  private enemies: EnemyViews
  private vfx: Vfx
  private overlay: Overlay
  private audio = new GameAudio()
  private controls = new Controls()
  private hud: Hud
  private screens: Screens
  private input: Input = { mx: 0, mz: 0, ax: 0, az: 0, dodge: false, cast: [false, false, false, false] }
  private events: GameEvent[] = []
  private last = 0
  private acc = 0
  private time = 0
  private focus = new THREE.Vector3()
  private aim = new THREE.Vector3()
  private trauma = 0
  private zoom = 1
  private saveT = 0
  private endT = 0
  private fpsT = 0; private fpsN = 0; private autoQ: Quality = 'hoch'
  /** gemessene Werte für die Leistungsprüfung */
  readonly perf = { frame: 0, sim: 0, calls: 0, tris: 0 }
  private ray = new THREE.Raycaster()
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private v = new THREE.Vector3()
  private v2 = new THREE.Vector2()

  constructor() {
    this.settings = this.loadSettings()
    const q = this.quality()
    this.pipeline = new Pipeline(document.getElementById('bild') as HTMLCanvasElement, q)
    this.env = new Environment(this.scene, q)
    this.hero = new HeroView(this.scene)
    this.enemies = new EnemyViews(this.scene)
    this.vfx = new Vfx(this.scene, q)
    this.overlay = new Overlay(document.getElementById('zahlen') as HTMLCanvasElement)
    const ui = document.getElementById('ui')!
    this.hud = new Hud(ui)
    this.screens = new Screens(ui, (s) => this.audio.ui(s as 'klick'))
    this.vfx.onLight = (x, y, z, c, i, d) => this.env.lights.flashLight(x, y, z, c, i, d)
    this.vfx.onPush = (x, z, r, s) => this.env.push(x, z, r, s)
    this.vfx.onShake = (a) => { this.trauma = Math.min(1, this.trauma + a * this.settings.shake) }
    this.vfx.onImpulse = (s) => this.pipeline.impulse(s)
    this.vfx.onScorch = (x, z, r, e) => this.env.scorch(x, z, r, e)
    this.controls.onFirst = () => this.audio.unlock()
    this.controls.onKey = (c) => this.onKey(c)
    addEventListener('resize', () => this.resize())
    addEventListener('error', (e) => this.errors.push(String(e.message)))
    const save = () => this.saveNow()
    addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (this.state === 'spiel' && TEMPO === 1) this.pause(); this.audio.suspend() } else this.audio.resume() })
  }

  boot(): void {
    const r = this.store.load()
    this.session = new Session(r.save)
    this.applySettings()
    this.resize()
    this.prepareFloor(this.session.save.next ?? 1)
    this.showTitle(r)
    requestAnimationFrame((t) => { this.last = t; this.frame(t) })
  }

  // ───────────── Zustände ─────────────
  private showTitle(r?: LoadResult): void {
    this.state = 'titel'
    this.hud.show(false)
    this.audio.music('titel')
    const s = this.session.save
    const begun = s.spielzeit > 5
    this.screens.title({
      canContinue: begun, continueText: begun ? `Etage ${s.next ?? 1} · Stufe ${s.level}` : '',
      notice: r?.status === 'sicherung' ? 'Dein letzter Spielstand war beschädigt. Die Sicherungskopie wurde geladen, das Original liegt noch bereit.' : undefined,
      onStart: () => this.play(s.next ?? 1),
      onSettings: () => this.showSettings(() => this.showTitle()),
    })
  }
  private showSettings(back: () => void): void {
    this.screens.settings(this.settings, (s) => { this.settings = s; this.applySettings(); try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* nur Einstellungen */ } }, back)
  }
  private prepareFloor(n: number): void {
    const seed = Number(params.get('seed')) || undefined
    const w = this.session.startFloor(n, seed)
    this.env.build(w.grid, 'abendgarten', w.grid.w * 31 + n)
    this.pipeline.setGrade(this.env.grade)
    this.vfx.clear(); this.overlay.clear()
    this.events.length = 0
    this.focus.set(w.hero.x, 0, w.hero.z)
    this.acc = 0; this.endT = 0; this.zoom = 1
  }
  play(n: number): void {
    this.prepareFloor(n)
    this.screens.close()
    this.state = 'spiel'
    this.controls.capture = true
    this.controls.reset()
    this.hud.show(true)
    this.hud.banner(`Etage ${n}`, this.session.world.objective.text)
    this.audio.music('garten')
    this.zoom = 0.72
  }
  pause(): void {
    if (this.state !== 'spiel') return
    this.state = 'pause'
    this.controls.capture = false
    this.audio.ui('auf')
    this.saveNow()
    this.screens.pause({
      onResume: () => this.resume(), onSettings: () => this.showSettings(() => { this.state = 'spiel'; this.pause() }),
      onQuit: () => { this.prepareFloor(this.session.save.next ?? 1); this.showTitle() }, quitText: 'Zum Titelbild',
    })
  }
  resume(): void {
    this.screens.close()
    this.state = 'spiel'
    this.controls.capture = true
    this.controls.reset()
    this.audio.ui('zu')
  }
  private finish(won: boolean): void {
    const g = this.session.gains, w = this.session.world
    this.state = 'ergebnis'
    this.controls.capture = false
    if (won) this.session.finishFloor()
    this.saveNow()
    const again = () => this.play(this.session.save.next ?? 1)
    this.screens.result({
      kind: won ? 'sieg' : 'tod', title: won ? 'Raum befreit' : 'Du bist gefallen',
      sub: won ? 'Der Turm hält kurz den Atem an.' : 'Nichts ist verloren. Alles Gesammelte bleibt bei dir.',
      rows: [
        { label: 'Zeit', value: `${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}`, icon: 'uhr' },
        { label: 'Besiegt', value: formatZahl(g.kills), icon: 'schaedel' },
        { label: 'Funken', value: formatZahl(g.xp), icon: 'funke' },
        { label: 'Stufen', value: `+${g.levels}`, icon: 'stern' },
      ],
      buttons: [{ text: won ? 'Noch einmal' : 'Wieder aufstehen', primary: true, onClick: again }, { text: 'Zum Titelbild', onClick: () => { this.prepareFloor(this.session.save.next ?? 1); this.showTitle() } }],
    })
  }
  private onKey(code: string): void {
    if (code === 'Escape') { if (this.state === 'spiel') this.pause(); else if (this.state === 'pause' && this.screens.open) this.resume() }
  }

  // ───────────── Bildschleife ─────────────
  private frame = (now: number): void => {
    requestAnimationFrame(this.frame)
    const raw = (now - this.last) / 1000
    this.last = now
    const dt = Math.min(0.1, Math.max(0.0001, raw))
    this.time += dt
    this.perf.frame += (raw * 1000 - this.perf.frame) * 0.05
    const w = this.session.world
    if (this.state === 'spiel') this.simulate(dt)
    else this.controls.read(this.input, this.aim.x, this.aim.z)
    const alpha = this.state === 'spiel' ? this.acc / DT : 1
    this.updateCamera(dt, alpha)
    for (const ev of this.events) this.present(ev)
    this.events.length = 0
    const pt = this.state === 'pause' ? 0 : dt
    this.hero.sync(w.hero, w.build.weapon, alpha, pt, this.time)
    this.enemies.sync(w.enemies, alpha, this.time, pt)
    this.vfx.update(pt, this.time)
    this.vfx.sync(w, alpha, this.time)
    this.env.update(pt, this.time, this.focus.x, this.focus.z, this.camera)
    this.pipeline.render(this.scene, this.camera, dt)
    const info = this.pipeline.renderer.info.render
    this.perf.calls = info.calls; this.perf.tris = info.triangles
    this.overlay.draw(pt, this.project, innerWidth, innerHeight, Math.min(2, devicePixelRatio))
    if (this.state === 'spiel' || this.state === 'pause') this.hud.update(this.hudView())
    this.autoQuality(raw)
  }

  private simulate(dt: number): void {
    const s = this.session, w = s.world
    this.acc += dt * TEMPO
    this.updateAim()
    this.controls.read(this.input, this.aim.x, this.aim.z)
    const t0 = performance.now()
    let n = 0
    while (this.acc >= DT) {
      this.acc -= DT
      s.step(this.input)
      this.input.dodge = false
      n++
      if (w.left) break
    }
    if (n) this.perf.sim += ((performance.now() - t0) / n - this.perf.sim) * 0.05
    s.drain(this.events)
    let near = 0
    for (const e of w.enemies) if (w.d2(e.x, e.z, w.hero.x, w.hero.z) < 196) near++
    this.audio.intensity(Math.min(1, near / 60))
    if (w.hero.dead) { this.endT += dt; if (this.endT > 1.8) this.finish(false) }
    else if (w.left) this.finish(true)
    this.saveT += dt
    if (s.dirty || this.saveT > 5) this.saveNow()
    this.showNews()
  }

  private present(ev: GameEvent): void {
    this.vfx.handle(ev)
    this.overlay.handle(ev)
    this.audio.handle(ev, this.focus.x, this.focus.z)
    switch (ev.e) {
      case 'wall': this.env.breakWall(ev.cx, ev.cz, ev.dx, ev.dz, ev.element); break
      case 'heroHit': this.hud.hurt(Math.min(1, (ev.dmg / this.session.world.build.maxHp) * 4)); this.trauma = Math.min(1, this.trauma + 0.3 * this.settings.shake); break
      case 'objective': this.hud.banner('Geschafft!', 'Der Weg ist frei.'); break
      case 'revive': if (ev.how !== 'avatar') this.hud.banner('Noch nicht!', ''); break
    }
  }
  private showNews(): void {
    for (const n of this.session.news) {
      if (n.k === 'stufe') this.hud.toast(`${icon('stern')} <b>Stufe ${n.level}</b>`, 'stufe')
      else if (n.k === 'kombo') this.hud.toast(`${icon('buch')} Neue Kombo: <b>${COMBOS[n.id as keyof typeof COMBOS].name}</b>`, 'neu')
      else if (n.k === 'skill') this.hud.toast(`${skillIcon(n.id)} Neue Fähigkeit: <b>${SKILLS[n.id].name}</b>`, 'neu')
    }
    this.session.news.length = 0
  }

  private updateAim(): void {
    this.v2.set((this.controls.mouseX / innerWidth) * 2 - 1, -(this.controls.mouseY / innerHeight) * 2 + 1)
    this.ray.setFromCamera(this.v2, this.camera)
    this.ray.ray.intersectPlane(this.plane, this.aim)
  }
  private updateCamera(dt: number, alpha: number): void {
    const h = this.session.world.hero
    const hx = h.px + (h.x - h.px) * alpha, hz = h.pz + (h.z - h.pz) * alpha
    this.trauma = Math.max(0, this.trauma - dt * 1.7)
    if (this.state === 'titel') {
      // Ruhige Kamerafahrt knapp über den Mauern
      const a = 0.7 + Math.sin(this.time * 0.05) * 0.5
      this.focus.x += (hx - this.focus.x) * Math.min(1, dt * 2); this.focus.z += (hz - this.focus.z) * Math.min(1, dt * 2)
      this.camera.position.set(this.focus.x + Math.cos(a) * 15, 5.6 + Math.sin(this.time * 0.07), this.focus.z + Math.sin(a) * 15)
      this.camera.lookAt(this.focus.x, 3.4, this.focus.z)
      return
    }
    // Leicht zur Maus vorausschauen
    const lx = THREE.MathUtils.clamp((this.aim.x - hx) * 0.14, -2.6, 2.6), lz = THREE.MathUtils.clamp((this.aim.z - hz) * 0.14, -2, 2)
    const k = 1 - Math.exp(-dt * 7)
    this.focus.x += (hx + lx - this.focus.x) * k; this.focus.z += (hz + lz - this.focus.z) * k
    const want = h.dead ? 0.6 : h.avatar > 0 ? 1.15 : 1
    this.zoom += (want - this.zoom) * (1 - Math.exp(-dt * 2.5))
    const s = this.trauma * this.trauma, t = this.time * 31
    this.camera.position.set(
      this.focus.x + Math.sin(t * 1.13) * s * 0.9, 21 * this.zoom + Math.sin(t * 1.71 + 2) * s * 0.5, this.focus.z + 16.5 * this.zoom + Math.cos(t * 1.37) * s * 0.9)
    this.camera.lookAt(this.focus.x + Math.sin(t * 0.9) * s * 0.4, 0.8, this.focus.z + Math.cos(t * 1.07) * s * 0.4)
  }

  readonly project = (x: number, y: number, z: number, out: { x: number; y: number; visible: boolean }): void => {
    this.v.set(x, y, z).project(this.camera)
    out.x = (this.v.x * 0.5 + 0.5) * innerWidth; out.y = (-this.v.y * 0.5 + 0.5) * innerHeight
    out.visible = this.v.z < 1 && out.x > -60 && out.y > -60 && out.x < innerWidth + 60 && out.y < innerHeight + 60
  }

  private view: HudView = {
    hp: 1, maxHp: 1, shield: 0, level: 1, xp: 0, xpNeed: 1, points: 0, slots: KEYS.map((key) => ({ skill: null, cd: 0, cdMax: 1, key })),
    dodge: { charges: 1, max: 1, cd: 0 }, objective: { text: '', have: 0, need: 1, done: false }, floorName: '', kills: 0, mats: {}, boss: null, markers: [], companions: [], enemyBars: [], hint: null,
  }
  private p = { x: 0, y: 0, visible: false }
  private hudView(): HudView {
    const s = this.session, w = s.world, h = w.hero, v = this.view
    v.hp = h.hp; v.maxHp = w.build.maxHp; v.shield = h.shield
    v.level = s.save.level; v.xp = s.save.xp; v.xpNeed = xpNeed(s.save.level); v.points = s.points()
    for (let i = 0; i < 4; i++) { v.slots[i].skill = w.build.slots[i]; v.slots[i].cd = Math.max(0, h.cd[i]); v.slots[i].cdMax = h.cdMax[i] }
    v.dodge.max = w.has('kp1') ? 2 : 1; v.dodge.charges = h.dodgeCharges; v.dodge.cd = Math.max(0, h.dodgeCd)
    v.objective = w.objective; v.floorName = `Etage ${s.floor}`; v.kills = w.kills; v.mats = s.gains.mats
    v.enemyBars.length = 0; v.markers.length = 0
    for (const e of w.enemies) if (e.elite && !e.dead && v.enemyBars.length < 12) {
      this.project(e.x, 2.3 * e.scale, e.z, this.p)
      if (this.p.visible) v.enemyBars.push({ x: this.p.x, y: this.p.y, w: 60 + e.scale * 20, f: e.hp / e.maxHp, elite: true, name: '' })
    }
    const mark = (x: number, z: number, kind: HudView['markers'][number]['kind']) => {
      this.project(x, 1, z, this.p)
      const cx = innerWidth / 2, cy = innerHeight / 2
      const dx = x - this.focus.x, dz = z - this.focus.z, on = this.p.visible && this.p.x > 40 && this.p.y > 40 && this.p.x < innerWidth - 40 && this.p.y < innerHeight - 140
      const a = Math.atan2(dz * 0.8, dx), k = Math.min((cx - 70) / Math.abs(Math.cos(a) || 1e-6), (cy - 120) / Math.abs(Math.sin(a) || 1e-6))
      v.markers.push({ x: on ? this.p.x : cx + Math.cos(a) * k, y: on ? this.p.y : cy + Math.sin(a) * k, angle: a, kind, onScreen: on })
    }
    if (w.exit.open) mark(w.exit.x, w.exit.z, 'ausgang')
    for (const q of w.seals) if (!q.dead) mark(q.x, q.z, 'siegel')
    for (const e of w.enemies) if (e.leader && !e.dead) mark(e.x, e.z, 'anfuehrer')
    return v
  }

  // ───────────── Einstellungen, Speichern ─────────────
  private loadSettings(): Settings {
    try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') } } catch { return { ...DEFAULT_SETTINGS } }
  }
  private quality(): Quality {
    const q = params.get('q') as Quality | null
    return q ?? (this.settings.quality === 'auto' ? this.autoQ : this.settings.quality)
  }
  private curQ: Quality | null = null
  private applySettings(): void {
    const s = this.settings, q = this.quality()
    if (this.curQ !== q) { this.curQ = q; this.pipeline.setQuality(q); this.env.setQuality(q); this.vfx.setQuality(q); this.resize() }
    this.audio.setVolumes({ master: s.master, sfx: s.sfx, musik: s.musik })
    this.overlay.setOptions({ numbers: s.zahlen })
    if (s.vollbild && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (!s.vollbild && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  }
  /** Bei „Automatisch“ die Grafikstufe senken, wenn das Bild dauerhaft ruckelt. */
  private autoQuality(raw: number): void {
    if (this.settings.quality !== 'auto' || params.has('q') || this.state !== 'spiel' || document.hidden || raw > 0.5) return
    this.fpsT += raw
    if (++this.fpsN < 180) return
    const ms = (this.fpsT / this.fpsN) * 1000
    this.fpsT = 0; this.fpsN = 0
    if (ms > 21 && this.autoQ !== 'niedrig') { this.autoQ = this.autoQ === 'hoch' ? 'mittel' : 'niedrig'; this.applySettings() }
  }
  private resize(): void {
    const q = this.quality()
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.pipeline.resize(innerWidth, innerHeight, q === 'niedrig' ? 1 : Math.min(devicePixelRatio, q === 'hoch' ? 2 : 1.25))
  }
  saveNow(): void {
    this.saveT = 0
    const was = this.store.failed
    this.session.dirty = false
    if (!this.store.write(this.session.save) && this.store.failed && !was) this.hud.toast('Speichern klappt gerade nicht. Exportiere deinen Spielstand in der Pause.', 'warn')
  }
  exportSave(): string { return serialize(this.session.save) }
  importSave(raw: string): boolean { const r = parse(raw); if (r.ok) { this.store.unlock(); this.session = new Session(r.save); this.saveNow() } return r.ok }
  newGame(): void { this.store.unlock(); this.session = new Session(newSave()); this.saveNow() }
}
