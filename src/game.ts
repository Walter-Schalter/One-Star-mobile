// Spielablauf: Bildschleife, Kamera, Zustände. Verbindet Logik, Grafik, Ton und Oberfläche.
import * as THREE from 'three'
import { GameAudio } from './audio/audio'
import { makeBot, think } from './bot/bot'
import { COMBOS } from './data/combos'
import { SKILLS } from './data/skills'
import { Controls } from './input'
import { STATIONS, SEATS, type StationId } from './data/camp'
import { COMPANIONS } from './data/companions'
import { GEAR, KEYS as KEY_ITEMS, RECIPES } from './data/items'
import { WEAPONS } from './data/weapons'
import { floorDef, themeOf } from './data/floors'
import { BOSSE, ENDE, FUNDE, NACH_ENDE, NACH_ETAGE, RUFE, VORSPANN, type Zeile } from './data/story'
import { xpNeed } from './meta/build'
import { BACKUP, KEY, SaveStore, newSave, serialize, parse, type LoadResult } from './meta/save'
import { Session } from './meta/session'
import { BossViews } from './render/bosses'
import { CampView } from './render/camp'
import { CompanionViews } from './render/companions'
import { EnemyViews } from './render/enemies'
import { Environment } from './render/environment'
import { HeroView } from './render/hero'
import { Overlay } from './render/overlay'
import { Pipeline } from './render/pipeline'
import { Props } from './render/props'
import type { Quality } from './render/quality'
import { SICHT } from './render/particles'
import { Vfx } from './render/vfx'
import type { CompanionId, GameEvent, Input } from './sim/types'
import { DT } from './sim/world'
import { Dialog } from './ui/dialog'
import { formatZahl } from './ui/format'
import { Hud, type HudView } from './ui/hud'
import { icon, skillIcon } from './ui/icons'
import { Menu, type TabId } from './ui/menu'
import { Screens } from './ui/screens'
import { DEFAULT_SETTINGS, type Settings } from './ui/settings'
import { Speech } from './ui/speech'
import { Tutorial } from './ui/tutorial'

const params = new URLSearchParams(location.search)
const TEMPO = Number(params.get('tempo')) || 1
/** Nur jedes N-te Bild zeichnen (für lange Testläufe ohne Grafikkarte) */
const SKIP = Number(params.get('bild')) || 1
const SETTINGS_KEY = 'turmbrecher.einstellungen'
const KEYS = ['Q', 'E', 'R', 'F']

export class Game {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(36, 1, 0.5, 400)
  settings: Settings
  store = new SaveStore(localStorage)
  session!: Session
  /** 'szene' = Gespräch oder Vorspann, die Welt steht */
  state: 'titel' | 'spiel' | 'pause' | 'ergebnis' | 'lager' | 'szene' = 'titel'
  readonly errors: string[] = []
  /** für den Browsertest (e2e): Bot-Verstand, der über echte Tasten spielt */
  readonly botKit = { makeBot, think, RECIPES }

  private pipeline: Pipeline
  private env: Environment
  private hero: HeroView
  private enemies: EnemyViews
  private vfx: Vfx
  private overlay: Overlay
  private bosses: BossViews
  private mates: CompanionViews
  private props: Props
  private camp: CampView
  private menu: Menu
  private dialog: Dialog
  private speech: Speech
  private tutorial = new Tutorial()
  private near: StationId | null = null
  private touched = false
  private audio = new GameAudio()
  private controls = new Controls()
  private hud: Hud
  private screens: Screens
  private input: Input = { mx: 0, mz: 0, ax: 0, az: 0, dodge: false, cast: [false, false, false, false] }
  private events: GameEvent[] = []
  private last = 0
  private frames = 0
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
    this.bosses = new BossViews(this.scene)
    this.mates = new CompanionViews(this.scene)
    this.props = new Props(this.scene)
    this.camp = new CampView(this.scene)
    this.overlay = new Overlay(document.getElementById('zahlen') as HTMLCanvasElement)
    const ui = document.getElementById('ui')!
    this.hud = new Hud(ui)
    const click = (s: string) => this.audio.ui(s as 'klick')
    this.screens = new Screens(ui, click)
    this.menu = new Menu(ui, click)
    this.dialog = new Dialog(ui, click)
    this.speech = new Speech(ui)
    this.vfx.onLight = (x, y, z, c, i, d) => this.env.lights.flashLight(x, y, z, c, i, d)
    this.vfx.onPush = (x, z, r, s) => this.env.push(x, z, r, s)
    this.vfx.onShake = (a) => { this.trauma = Math.min(1, this.trauma + a * this.settings.shake) }
    this.vfx.onImpulse = (s) => this.pipeline.impulse(s)
    this.vfx.onScorch = (x, z, r, e) => this.env.scorch(x, z, r, e)
    // Ton und Vollbild erlaubt der Browser erst nach der ersten Eingabe
    this.controls.onFirst = () => { this.audio.unlock(); if (!this.touched) { this.touched = true; this.applySettings() } }
    document.addEventListener('fullscreenchange', () => {
      const an = !!document.fullscreenElement
      if (an === this.settings.vollbild) return
      // Esc verlässt im Browser zuerst das Vollbild: Das gilt hier als Pause
      this.settings.vollbild = an; this.storeSettings()
      if (!an && this.state === 'spiel') this.pause()
    })
    this.controls.onKey = (c) => this.onKey(c)
    addEventListener('resize', () => this.resize())
    addEventListener('error', (e) => this.errors.push(String(e.message)))
    const save = () => { if (this.state !== 'titel') this.saveNow() }
    addEventListener('storage', (e) => { if (e.key === KEY && this.state !== 'titel') this.saveNow() })
    addEventListener('pagehide', () => { this.session.sweep(); save() })
    // Ein Klick in ein anderes Fenster soll niemanden umbringen
    addEventListener('blur', () => { if (this.state === 'spiel' && TEMPO === 1) this.pause() })
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (this.state === 'spiel' && TEMPO === 1) this.pause(); this.audio.suspend() } else this.audio.resume() })
  }

  boot(): void {
    const r = this.store.load()
    this.session = new Session(r.save)
    this.applySettings()
    this.resize()
    this.prepareFloor(Math.min(10, this.session.suggested()))
    if (r.status === 'defekt') this.showBroken(r)
    else this.showTitle(r)
    requestAnimationFrame((t) => { this.last = t; this.frame(t) })
  }

  // ───────────── Zustände ─────────────
  private showTitle(r?: LoadResult): void {
    this.state = 'titel'
    this.controls.capture = false
    this.hud.show(false); this.speech.clear()
    this.audio.music('titel')
    const s = this.session.save
    const begun = s.spielzeit > 5
    this.screens.title({
      canContinue: begun, continueText: begun ? `Etage ${this.session.suggested()} · Stufe ${s.level}` : '',
      notice: r?.status === 'sicherung' ? 'Dein letzter Spielstand war beschädigt. Die Sicherungskopie wurde geladen, das Original liegt noch bereit.' : undefined,
      onStart: () => this.begin(),
      onSettings: () => this.showSettings(() => this.showTitle()),
      onTransfer: () => this.showTransfer(() => this.showTitle()),
    })
  }
  /** Neues Spiel: Vorspann und direkt in Etage 1. Sonst ins Lager. */
  private begin(): void {
    const s = this.session.save
    if (s.cleared > 0 || s.stats.tode > 0) { this.enterCamp(); return }
    if (s.flags.includes('vorspann')) { this.play(1); return }
    this.screens.close()
    this.state = 'szene'
    this.dialog.text(VORSPANN, () => { this.flag('vorspann'); this.play(1) })
  }
  private showBroken(r: LoadResult): void {
    this.state = 'titel'
    this.hud.show(false)
    this.screens.broken({
      tooNew: r.status === 'defekt' && r.grund === 'zuNeu',
      onDownload: () => this.download(localStorage.getItem(KEY) ?? localStorage.getItem(BACKUP) ?? '', 'turmbrecher-defekt.txt'),
      onImport: (f) => this.importFile(f),
      onNew: () => { this.newGame(); this.showTitle() },
    })
  }
  /** Das Spiel läuft in einem anderen Fenster weiter: hier anhalten, damit kein Fortschritt verloren geht. */
  private showForeign(): void {
    this.state = 'titel'
    this.controls.capture = false
    this.menu.close(); this.dialog.close(); this.speech.clear(); this.hud.show(false)
    this.screens.result({ kind: 'tod', title: 'In einem anderen Fenster offen', sub: 'Turmbrecher läuft schon in einem zweiten Fenster und hat dort weitergespeichert. Hier geht es erst weiter, wenn du neu lädst.', rows: [], buttons: [{ text: 'Hier weiterspielen', primary: true, onClick: () => location.reload() }] })
  }
  private showTransfer(back: () => void): void {
    this.screens.transfer({
      onExport: () => this.download(this.exportSave(), `turmbrecher-stufe-${this.session.save.level}.json`),
      onImport: (f) => this.importFile(f, back),
      onNew: () => { this.newGame(); this.showTitle() }, onBack: back,
    })
  }
  private download(text: string, name: string): void {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  private async importFile(f: File, back?: () => void): Promise<string | null> {
    const raw = await f.text(), r = parse(raw)
    if (!r.ok && r.grund === 'zuNeu') return 'Dieser Spielstand stammt aus einer neueren Version von Turmbrecher. Bitte hole dir zuerst das neueste Spiel.'
    if (!r.ok) return 'Diese Datei ist kein lesbarer Turmbrecher-Spielstand.'
    const load = () => { this.importSave(raw); this.showTitle() }
    const own = this.session.save
    // Ein weit gespielter Stand wird nie ohne Rückfrage ersetzt
    if (!back || own.spielzeit < 30) load()
    else this.screens.confirm(`Der geladene Stand hat Stufe ${r.save.level} und ${r.save.cleared} geschaffte Etagen. Dein jetziger Stand (Stufe ${own.level}, ${own.cleared} Etagen) wird dadurch ersetzt.`, 'Ja, ersetzen', 'Abbrechen', (ok) => ok ? load() : this.showTransfer(back))
    return null
  }
  private flag(id: string): void { const f = this.session.save.flags; if (!f.includes(id)) { f.push(id); this.session.dirty = true } }
  private storeSettings(): void { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)) } catch { /* nur Einstellungen */ } }
  private showSettings(back: () => void): void {
    this.screens.settings(this.settings, (s) => { this.settings = s; this.applySettings(); this.storeSettings() }, back)
  }

  private setWorld(theme: ReturnType<typeof themeOf>, seed: number, floor: number, camp: boolean): void {
    const w = this.session.world
    this.env.build(w.grid, theme, seed, floor)
    this.pipeline.setGrade(this.env.grade)
    this.vfx.clear(); this.vfx.setGrid(w.grid); this.overlay.clear(); this.bosses.clear(); this.speech.clear()
    this.props.build(w)
    this.camp.show(camp, { cleared: this.session.save.cleared })
    this.events.length = 0
    this.focus.set(w.hero.x, 0, w.hero.z)
    this.acc = 0; this.endT = 0; this.zoom = 1; this.near = null
  }
  private prepareFloor(n: number): void {
    const seed = Number(params.get('seed')) || undefined
    const w = this.session.startFloor(n, seed)
    this.setWorld(themeOf(n), w.grid.w * 31 + n, n, false)
  }
  play(n: number): void {
    this.menu.close(); this.screens.close()
    this.prepareFloor(n)
    this.hud.show(true)
    this.zoom = 0.72
    const def = floorDef(n), boss = this.session.world.spec.boss as 'waechter' | 'spiegel' | null
    this.tutorial.start(this.session)
    const go = () => {
      this.state = 'spiel'
      this.controls.capture = true
      this.controls.reset()
      this.hud.banner(`Etage ${n}`, def.curse ? `${def.name} · Turmfluch: ${def.curse.name}` : `${def.name} · ${def.text}`)
      if (def.curse) this.hud.toast(`${icon('schaedel')} <b>${def.curse.name}</b>: ${def.curse.text}`, 'warn')
      this.audio.music(boss ? 'boss' : n > 10 ? 'nacht' : n > 5 ? 'sternwarte' : 'garten')
    }
    if (boss && n <= 10 && !this.session.save.flags.includes('vor_' + n)) this.talk(this.cast(BOSSE[boss].vor), () => { this.flag('vor_' + n); go() })
    else go()
  }
  /** Zeilen von Gefährten weglassen, die (noch) nicht dabei sind. */
  private cast(z: Zeile[]): Zeile[] { const c = this.session.save.companions; return z.filter((q) => (q.wer !== 'runa' && q.wer !== 'brumm') || c[q.wer]) }
  /** Gespräch abspielen, die Welt steht so lange. */
  private talk(z: Zeile[], done: () => void): void {
    this.state = 'szene'
    this.controls.capture = false
    this.speech.clear()
    this.dialog.play(z, { skippable: true, onDone: done })
  }

  // ───────────── Lager ─────────────
  enterCamp(tab?: TabId): void {
    this.screens.close(); this.menu.close()
    const w = this.session.startCamp()
    this.setWorld('abendgarten', 4242, 0, true)
    for (const c of w.companions) { const p = SEATS[c.id]; c.x = c.px = p.x; c.z = c.pz = p.z; c.dir = Math.atan2(21.5 - p.z, 13.5 - p.x); (c as { pose?: string }).pose = 'sitzt' }
    this.state = 'lager'
    this.controls.capture = true
    this.controls.reset()
    this.hud.show(false)
    this.audio.music('lager')
    this.saveNow()
    // Wurde das Spiel mitten in einer Szene geschlossen, wird sie hier nachgeholt
    const n = this.session.save.cleared
    if (NACH_ETAGE[n] && !this.session.save.flags.includes('nach_' + n)) this.afterFloor(n, () => this.enterCamp(tab))
    else if (tab) this.openMenu(tab)
  }
  private openMenu(tab?: TabId): void {
    const camp = this.state === 'lager'
    if (!camp && this.state !== 'spiel' && this.state !== 'pause') return
    if (!camp) { this.state = 'pause'; this.screens.close() }
    this.controls.capture = false
    this.audio.ui('auf')
    this.speech.signs([])
    this.menu.open(this.session, {
      tab, where: camp ? 'lager' : 'pause',
      onClose: () => { if (camp) { this.controls.capture = true; this.controls.reset() } else this.resume() },
      onFloor: (n) => this.play(n),
      onTalk: (c) => this.talkTo(c),
      onChange: () => { this.saveNow(); this.showNews() },
    })
  }
  private talkTo(c: CompanionId): void {
    const t = this.session.talk(c)
    if (!t) return
    const was = this.state
    this.talk(t.zeilen, () => {
      this.session.heard(t.id); this.saveNow()
      this.state = was
      if (this.menu.isOpen) this.menu.refresh()
      else { this.controls.capture = true; this.controls.reset() }
      this.hud.toast(`${icon('herz')} Bindung mit <b>${COMPANIONS[c].name}</b> gestiegen: +1 Punkt`, 'neu')
    })
  }
  private interact(): void {
    if (this.state !== 'lager' || this.menu.isOpen || !this.near) return
    if (this.near === 'feuer') {
      const c = (['runa', 'brumm'] as const).find((q) => this.session.talk(q))
      if (c) this.talkTo(c)
      else this.openMenu('gefaehrten')
      return
    }
    this.openMenu(({ tor: 'turm', baum: 'baum', schmiede: 'schmiede', buch: 'buch' } as const)[this.near])
  }

  pause(): void {
    if (this.state !== 'spiel' && this.state !== 'lager') return
    const camp = this.state === 'lager'
    this.state = 'pause'
    this.controls.capture = false
    this.audio.ui('auf')
    this.saveNow()
    const again = () => { this.state = camp ? 'lager' : 'spiel'; this.pause() }
    this.inCamp = camp
    this.screens.pause({
      onResume: () => this.resume(), onSettings: () => this.showSettings(again),
      onQuit: () => { if (camp) { this.prepareFloor(Math.min(10, this.session.suggested())); this.showTitle() } else if (this.session.world.objective.done) this.finish(true); else this.enterCamp() }, quitText: camp ? 'Zum Titelbild' : 'Ins Lager', resumeText: camp ? 'Weiter' : undefined,
      extra: [
        ...(camp ? [] : [{ text: 'Skilltree und Fähigkeiten', icon: 'stern', onClick: () => this.openMenu('baum') }]),
        { text: 'Spielstand', icon: 'buch', onClick: () => this.showTransfer(again) },
      ],
      info: camp ? undefined : 'Du behältst alles Gesammelte, auch wenn du mitten in der Etage aufhörst.',
    })
  }
  private inCamp = false
  resume(): void {
    this.screens.close()
    this.state = this.inCamp && this.session.floor === 0 ? 'lager' : 'spiel'
    this.controls.capture = true
    this.controls.reset()
    this.audio.ui('zu')
  }
  private finish(won: boolean): void {
    const g = this.session.gains, w = this.session.world, n = this.session.floor
    this.state = 'ergebnis'
    this.screens.close()
    this.controls.capture = false
    this.speech.clear()
    if (won) this.session.finishFloor()
    this.saveNow()
    const show = () => {
      this.state = 'ergebnis'
      this.saveNow()
      this.audio.music(won ? 'stille' : 'lager')
      const news = this.session.news.map((q) => this.newsText(q)).filter(Boolean) as { html: string }[]
      this.session.news.length = 0
      const mats = Object.values(g.mats).reduce((a, b) => a + b, 0)
      this.screens.result({
        kind: won ? 'sieg' : 'tod', title: won ? `Etage ${n} geschafft` : 'Du bist gefallen',
        sub: won ? (n === 10 ? 'Und darüber geht es weiter.' : w.hero.dead ? 'Du bist gefallen, aber dein letzter Schlag hat gereicht.' : 'Der Turm hält kurz den Atem an.') : 'Nichts ist verloren. Alles Gesammelte bleibt bei dir.',
        rows: [
          { label: 'Zeit', value: `${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, '0')}`, icon: 'uhr' },
          { label: 'Besiegt', value: formatZahl(g.kills), icon: 'schaedel' },
          { label: 'Funken', value: formatZahl(g.xp), icon: 'funke' },
          { label: 'Heldenstufen', value: `+${g.levels}`, icon: 'stern' },
          { label: 'Materialien', value: `+${formatZahl(mats)}`, icon: 'splitter' },
        ],
        buttons: won
          ? [{ text: 'Weiter hoch', primary: true, onClick: () => this.play(n + 1) }, { text: 'Ins Lager', onClick: () => this.enterCamp() }]
          : [{ text: 'Ins Lager', primary: true, onClick: () => this.enterCamp() }, { text: `Etage ${this.session.suggested()} von vorn`, onClick: () => this.play(this.session.suggested()) }],
      })
      for (const q of news.slice(-6)) this.hud.toast(q.html, 'neu')
    }
    if (won && NACH_ETAGE[n] && !this.session.save.flags.includes('nach_' + n)) this.afterFloor(n, show)
    else show()
  }
  /** Szene nach einer Etage. Als gesehen gilt sie erst, wenn sie ganz durch ist. */
  private afterFloor(n: number, done: () => void): void {
    const end = () => { this.flag('nach_' + n); this.saveNow(); done() }
    this.talk(NACH_ETAGE[n], () => {
      if (n !== 10) { end(); return }
      this.audio.music('titel')
      this.dialog.text(ENDE, () => { this.audio.music('nacht'); this.talk(NACH_ENDE, end) })
    })
  }
  private onKey(code: string): void {
    if (this.dialog.isOpen || this.menu.isOpen) return
    if (code === 'Escape') { if (this.state === 'spiel' || this.state === 'lager') this.pause(); else if (this.state === 'pause' && this.screens.open) this.resume() }
    else if ((code === 'Tab' || code === 'KeyT') && (this.state === 'spiel' || this.state === 'lager')) this.openMenu('baum')
    else if ((code === 'KeyE' || code === 'Enter') && this.state === 'lager') this.interact()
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
    else if (this.state === 'lager' && !this.menu.isOpen) this.walkCamp(dt)
    else this.controls.read(this.input, this.aim.x, this.aim.z)
    const live = this.state === 'spiel' || (this.state === 'lager' && !this.menu.isOpen)
    const alpha = live ? this.acc / DT : 1
    this.updateCamera(dt, alpha)
    for (const ev of this.events) this.present(ev)
    this.events.length = 0
    const pt = this.state === 'pause' || (this.state === 'szene' && w.time > 0.1 && !w.left) ? 0 : dt
    this.hero.sync(w.hero, w.build.weapon, alpha, pt, this.time)
    this.enemies.sync(w.enemies, alpha, this.time, pt)
    this.bosses.sync(w.enemies, alpha, this.time, pt)
    this.mates.sync(w.companions, alpha, this.time, pt)
    this.props.sync(w, this.time, pt)
    this.camp.sync(this.time, pt, this.near)
    this.vfx.update(pt, this.time)
    this.vfx.sync(w, alpha, this.time)
    this.sightZones(alpha)
    this.env.update(pt, this.time, this.focus.x, this.focus.z, this.camera)
    if (this.frames++ % SKIP === 0) this.pipeline.render(this.scene, this.camera, dt)
    const info = this.pipeline.renderer.info.render
    this.perf.calls = info.calls; this.perf.tris = info.triangles
    this.overlay.setHero(w.hero.x, w.hero.z)
    this.overlay.draw(pt, this.project, innerWidth, innerHeight, Math.min(2, devicePixelRatio))
    if (this.session.floor && (this.state === 'spiel' || this.state === 'pause' || this.state === 'szene')) this.hud.update(this.hudView())
    this.speech.update(this.state === 'spiel' ? dt : 0)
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
    // Fällt der Boss, nachdem der Held gefallen ist (Brand, Gefährten), zählt das als Sieg
    if (w.hero.dead) { this.endT += dt; if (this.endT > 1.8) this.finish(w.objective.done) }
    else if (w.left) this.finish(true)
    this.saveT += dt
    if (s.dirty || this.saveT > 5) this.saveNow()
    this.showNews()
  }

  /** Im Lager: laufen ja, kämpfen nein. */
  private walkCamp(dt: number): void {
    const s = this.session, w = s.world
    this.acc += dt * TEMPO
    this.updateAim()
    this.controls.read(this.input, this.aim.x, this.aim.z)
    this.input.cast.fill(false)
    while (this.acc >= DT) {
      this.acc -= DT
      const seat = w.companions.map((c) => [c.x, c.z, c.dir])
      s.step(this.input)
      // Die Gefährten bleiben am Feuer sitzen
      w.companions.forEach((c, i) => { c.x = c.px = seat[i][0]; c.z = c.pz = seat[i][1]; c.dir = seat[i][2]; c.moving = false; c.attackT = c.skillT = 0 })
      this.input.dodge = false
    }
    s.drain(this.events)
    let best: StationId | null = null, bd = 1e9
    for (const q of STATIONS) { const d = Math.hypot(q.x - w.hero.x, q.z - w.hero.z); if (d < q.r && d < bd) { bd = d; best = q.id } }
    if (best !== this.near) { this.near = best; const q = STATIONS.find((x) => x.id === best); this.speech.prompt(q ? `<b>${q.name}</b> ${q.tat}` : null) }
    if (this.near) { const q = STATIONS.find((x) => x.id === this.near)!; this.project(q.x, 0, q.z, this.p); this.speech.promptAt(this.p.x, this.p.y) }
    // Schilder über den Stationen; am Bildrand bleiben sie stehen und zeigen so die Richtung
    this.speech.signs(STATIONS.map((q) => {
      this.project(q.x, 3.4, q.z, this.p)
      return { name: q.name, tat: q.tat, x: Math.min(innerWidth - 110, Math.max(110, this.p.x)), y: Math.min(innerHeight - 20, Math.max(64, this.p.y)), on: q.id !== this.near && !this.menu.isOpen }
    }))
    this.showNews()
  }

  private present(ev: GameEvent): void {
    if (ev.e === 'say') { const l = RUFE[ev.key]?.[ev.who]; if (l) this.speech.say(ev.who as CompanionId, l[Math.floor(Math.random() * l.length)]); return }
    this.vfx.handle(ev)
    this.overlay.handle(ev)
    this.audio.handle(ev, this.focus.x, this.focus.z)
    switch (ev.e) {
      case 'wall': this.env.breakWall(ev.cx, ev.cz, ev.dx, ev.dz, ev.element); break
      case 'heroHit': this.hud.hurt(Math.min(1, (ev.dmg / this.session.world.build.maxHp) * 4)); this.trauma = Math.min(1, this.trauma + 0.3 * this.settings.shake); break
      case 'objective': this.hud.banner('Geschafft!', 'Der Weg ist frei.'); break
      case 'bossPhase': { const b = this.session.world.spec.boss as 'waechter' | 'spiegel'; const t = this.session.floor <= 10 ? BOSSE[b]?.phase[ev.phase] : null; if (t) this.speech.say(b === 'waechter' ? 'gaertner' : 'baumeister', t, 5); break }
      case 'seal': if (ev.broken) this.hud.banner('Siegel gebrochen', ''); else this.hud.toast(`${icon('stern')} Der Schutz ist gefallen. <b>Zerschlag das Siegel!</b>`, 'warn'); break
      case 'chest': this.hud.banner('Geheimkammer!', 'Die Truhe ist voll.'); break
      case 'revive': if (ev.how !== 'avatar') this.hud.banner('Noch nicht!', ''); break
    }
  }
  private newsText(n: Session['news'][number]): { html: string; art: 'stufe' | 'neu' } | null {
    const neu = (html: string) => ({ html, art: 'neu' as const })
    switch (n.k) {
      case 'stufe': return { html: `<b>Stufe ${n.level}</b> · Taste T: Skilltree`, art: 'stufe' }
      case 'kombo': return neu(`${icon('buch')} Neue Kombo: <b>${COMBOS[n.id as keyof typeof COMBOS].name}</b>`)
      case 'skill': return neu(`${skillIcon(n.id)} Neue Fähigkeit: <b>${SKILLS[n.id].name}</b>`)
      case 'waffe': return neu(`${icon('amboss')} Neue Waffe: <b>${WEAPONS[n.id as keyof typeof WEAPONS].name}</b>`)
      case 'ausruestung': return neu(`${icon('amboss')} Angelegt: <b>${GEAR[n.id as keyof typeof GEAR].name}</b>`)
      case 'schluessel': return neu(`${icon('schloss')} <b>${KEY_ITEMS[n.id as keyof typeof KEY_ITEMS].name}</b>: Ein versiegelter Ast ist offen!`)
      case 'companion': return neu(`${icon('herz')} <b>${COMPANIONS[n.id as CompanionId].name}</b> begleitet dich ab jetzt!`)
      case 'rezept': {
        const r = RECIPES.find((q) => q.id === n.id)!
        const name = r.kind === 'skill' ? SKILLS[n.id as keyof typeof SKILLS].name : r.kind === 'waffe' ? WEAPONS[n.id as keyof typeof WEAPONS].name : r.kind === 'schluessel' ? KEY_ITEMS[n.id as keyof typeof KEY_ITEMS].name : GEAR[n.id as keyof typeof GEAR].name
        return neu(`${icon('amboss')} Neues Rezept: <b>${name}</b>`)
      }
      case 'fund': return neu(`${icon('buch')} Fundstück: <b>${FUNDE[Number(n.id)]?.name ?? 'Altes Zeichen'}</b> · im Buch nachlesen`)
      case 'endlos': return neu(`${icon('krone')} <b>Endlos-Modus</b> freigeschaltet`)
      default: return null
    }
  }
  private showNews(): void {
    for (const n of this.session.news) { const t = this.newsText(n); if (t) this.hud.toast(t.html, t.art) }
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
    if (this.session.floor === 0) {
      const k = 1 - Math.exp(-dt * 6)
      this.focus.x += (hx - this.focus.x) * k; this.focus.z += (hz - this.focus.z) * k
      this.camera.position.set(this.focus.x, 15.5, this.focus.z + 14.5)
      this.camera.lookAt(this.focus.x, 0.8, this.focus.z - 1.5)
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

  /** Held und Boss bleiben auch mitten in den eigenen Effekten erkennbar. */
  private sightZones(alpha: number): void {
    const w = this.session.world, k = this.pipeline.renderer.getPixelRatio()
    this.camera.updateMatrixWorld()
    const zone = (e: { x: number; z: number; px: number; pz: number }, high: number, out: THREE.Vector3) => {
      const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha
      this.project(x, 0, z, this.p); const x0 = this.p.x, y0 = this.p.y
      this.project(x, high, z, this.p)
      out.set((x0 + this.p.x) / 2 * k, (innerHeight - (y0 + this.p.y) / 2) * k, Math.max(1, (y0 - this.p.y) * 0.75 * k))
    }
    zone(w.hero, 2, SICHT.uSichtH.value)
    const b = w.spec.boss && w.enemies.find((e) => e.id === w.dir.bossId && !e.dead)
    if (b) zone(b, b.kind === 'waechter' ? 6 : 3, SICHT.uSichtB.value)
    else SICHT.uSichtB.value.set(-1e4, -1e4, 1)
  }

  private view: HudView = {
    hp: 1, maxHp: 1, shield: 0, level: 1, xp: 0, xpNeed: 1, points: 0, slots: KEYS.map((key) => ({ skill: null, cd: 0, cdMax: 1, key })),
    dodge: { charges: 1, max: 1, cd: 0 }, objective: { text: '', have: 0, need: 1, done: false }, floorName: '', kills: 0, mats: {}, boss: null, markers: [], companions: [], enemyBars: [], hint: null,
  }
  private p = { x: 0, y: 0, visible: false }
  private hudView(): HudView {
    const s = this.session, w = s.world, h = w.hero, v = this.view
    v.hp = h.hp; v.maxHp = w.build.maxHp; v.shield = h.shield
    v.level = s.save.level; v.xp = s.save.xp; v.xpNeed = xpNeed(s.save.level); v.points = s.openPoints()
    for (let i = 0; i < 4; i++) { v.slots[i].skill = w.build.slots[i]; v.slots[i].cd = Math.max(0, h.cd[i]); v.slots[i].cdMax = h.cdMax[i] }
    v.dodge.max = w.has('kp1') ? 2 : 1; v.dodge.charges = h.dodgeCharges; v.dodge.cd = Math.max(0, h.dodgeCd)
    v.objective = w.objective; v.floorName = `Etage ${s.floor}`; v.kills = w.kills; v.mats = s.gains.mats
    v.companions.length = 0
    for (const c of w.companions) v.companions.push({ id: c.id, hp: Math.max(0, c.hp), maxHp: c.maxHp, down: c.down })
    const bo = w.spec.boss && w.enemies.find((e) => e.id === w.dir.bossId && !e.dead)
    v.boss = bo ? { name: (s.floor > 10 ? 'Nachhall: ' : '') + BOSSE[bo.kind as 'waechter' | 'spiegel'].name, hp: bo.hp, maxHp: bo.maxHp, phase: bo.bossPhase, phases: 3 } : null
    v.hint = this.state === 'spiel' ? this.tutorial.hint(s) : null
    v.enemyBars.length = 0; v.markers.length = 0
    for (const e of w.enemies) if (e.elite && !e.dead && e.kind !== 'waechter' && e.kind !== 'spiegel' && v.enemyBars.length < 12) {
      this.project(e.x, 2.3 * e.scale, e.z, this.p)
      if (this.p.visible) v.enemyBars.push({ x: this.p.x, y: this.p.y, w: 60 + e.scale * 20, f: e.hp / e.maxHp, elite: true, name: '' })
    }
    for (const q of w.seals) if (!q.dead && w.d2(q.x, q.z, w.hero.x, w.hero.z) < 400) {
      this.project(q.x, 4.2, q.z, this.p)
      if (this.p.visible) v.enemyBars.push({ x: this.p.x, y: this.p.y, w: 110, f: q.guard > 0 ? q.guard / q.guardMax : q.hp / q.maxHp, elite: q.guard <= 0, name: q.guard > 0 ? `Schutz: noch ${q.guard} Gegner` : 'Verwundbar!' })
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
    for (const q of w.pickups) if (q.kind === 'truhe') mark(q.x, q.z, 'truhe')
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
    if (!this.touched) return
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
    if (this.store.foreign) return
    const was = this.store.failed
    this.session.dirty = false
    const ok = this.store.write(this.session.save)
    if (this.store.foreign) { this.showForeign(); return }
    if (!ok && this.store.failed && !was) this.hud.toast('Speichern klappt gerade nicht. Exportiere deinen Spielstand in der Pause.', 'warn')
  }
  exportSave(): string { return serialize(this.session.save) }
  importSave(raw: string): boolean { const r = parse(raw); if (r.ok) { this.store.unlock(); this.session = new Session(r.save); this.saveNow(); this.prepareFloor(Math.min(10, this.session.suggested())) } return r.ok }
  newGame(): void { this.store.unlock(); this.session = new Session(newSave()); this.saveNow(); this.prepareFloor(1) }
}
