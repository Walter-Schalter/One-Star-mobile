// Kampfanzeige. update() darf jeden Frame laufen: ins DOM geschrieben wird nur bei Änderung.
import './style.css'
import type { CompanionId, MaterialId, SkillId } from '../sim/types'
import { ELEMENT_COLORS, SKILL_ELEMENT } from '../render/palette'
import { SKILLS } from '../data/skills'
import { icon } from './icons'

export interface HudView {
  hp: number; maxHp: number; shield: number
  level: number; xp: number; xpNeed: number; points: number
  slots: { skill: SkillId | null; cd: number; cdMax: number; key: string }[]
  dodge: { charges: number; max: number; cd: number }
  objective: { text: string; have: number; need: number; done: boolean }
  floorName: string
  kills: number
  mats: Partial<Record<MaterialId, number>>
  boss: { name: string; hp: number; maxHp: number; phase: number; phases: number } | null
  /** x/y in CSS-Pixeln relativ zum Fenster, angle = atan2(dy, dx) im Bild */
  markers: { x: number; y: number; angle: number; kind: 'siegel' | 'anfuehrer' | 'ausgang' | 'truhe'; onScreen: boolean }[]
  companions: { id: CompanionId; hp: number; maxHp: number; down: number }[]
  /** x/y = Mitte oben des Balkens, w = Breite, alles CSS-Pixel; f = Lebensanteil 0..1 */
  enemyBars: { x: number; y: number; w: number; f: number; elite: boolean; name: string }[]
  hint: string | null
}

const MATS: Record<MaterialId, string> = {
  splitter: 'Turmsplitter', glutkern: 'Glutkern', leerenstaub: 'Leerenstaub', klingenstahl: 'Klingenstahl', waechterherz: 'Wächterherz',
}
const MAT_IDS = Object.keys(MATS) as MaterialId[]
const NAMES: Record<CompanionId, string> = { runa: 'Runa', brumm: 'Brumm' }
const MARKER_ICON = { siegel: 'stern', anfuehrer: 'krone', ausgang: 'treppe', truhe: 'truhe' } as const

/** Große Zahlen kurz: 12.345 · 1,2 Mio. */
export function zahl(n: number): string {
  n = Math.max(0, Math.round(n))
  if (n < 100000) return n.toLocaleString('de-DE')
  const [d, s] = n < 1e6 ? [1e3, ' Tsd.'] : n < 1e9 ? [1e6, ' Mio.'] : n < 1e12 ? [1e9, ' Mrd.'] : [1e12, ' Bio.']
  return (Math.floor((n / d) * 10) / 10).toLocaleString('de-DE') + s
}

function el(cls: string, parent?: Element, html?: string): HTMLDivElement {
  const e = document.createElement('div')
  e.className = cls
  if (html !== undefined) e.innerHTML = html
  parent?.appendChild(e)
  return e
}

// Zwischenspeicher je Element, damit nur Änderungen ins DOM gehen
type Cached = HTMLElement & { _t?: string | number; _w?: number; _v?: Record<string, number>; _c?: Record<string, boolean> }
function text(e: Cached, v: string | number) { if (e._t !== v) { e._t = v; e.textContent = String(v) } }
function num(e: Cached, v: number) { if (e._t !== v) { e._t = v; e.textContent = zahl(v) } }
function flag(e: Cached, cls: string, on: boolean) {
  const c = (e._c ??= {})
  if (c[cls] !== on) { c[cls] = on; e.classList.toggle(cls, on) }
}
function cssVar(e: Cached, name: string, v: number) {
  const c = (e._v ??= {})
  if (c[name] !== v) { c[name] = v; e.style.setProperty(name, String(v)) }
}
function pos(e: Cached, x: number, y: number) {
  x = Math.round(x); y = Math.round(y)
  const c = (e._v ??= {})
  if (c.x !== x || c.y !== y) { c.x = x; c.y = y; e.style.transform = `translate(${x}px,${y}px)` }
}
const frac = (a: number, b: number) => (b > 0 ? Math.round(Math.min(1, Math.max(0, a / b)) * 500) / 500 : 0)
function restart(e: HTMLElement, cls: string) {
  e.classList.remove(cls)
  void e.offsetWidth
  e.classList.add(cls)
}

interface SlotEl { root: HTMLDivElement; art: HTMLDivElement; sec: HTMLDivElement; key: HTMLElement; name: HTMLDivElement; skill: SkillId | null | undefined; cooling: boolean }

export class Hud {
  private root: HTMLDivElement
  private slots: SlotEl[] = []
  private slotBox: HTMLDivElement
  private dodgeBox: HTMLDivElement
  private pips: HTMLDivElement[] = []
  private dodgeMax = 0
  private hp: HTMLDivElement; private hpNum: HTMLElement; private hpMax: HTMLElement; private shieldNum: HTMLElement
  private xp: HTMLDivElement; private lvl: HTMLElement; private points: HTMLElement; private pointsBox: HTMLElement
  private obj: HTMLDivElement; private objText: HTMLElement; private objHave: HTMLElement; private objNeed: HTMLElement; private objBar: HTMLElement
  private boss: HTMLDivElement; private bossName: HTMLElement; private bossBar: HTMLElement; private bossNum: HTMLElement; private bossPips: HTMLElement
  private bossPhases = 0
  private floor: HTMLElement; private kills: HTMLElement
  private mats = new Map<MaterialId, { root: HTMLDivElement; n: HTMLElement }>()
  private markerBox: HTMLDivElement
  private markers: { root: HTMLDivElement; arrow: HTMLDivElement; ic: HTMLDivElement; kind: string }[] = []
  private barBox: HTMLDivElement
  private bars: { root: HTMLDivElement; fill: HTMLDivElement; name: HTMLDivElement; w: number }[] = []
  private compBox: HTMLDivElement
  private comps: { id: CompanionId; root: HTMLDivElement; bar: HTMLElement; down: HTMLElement }[] = []
  private hint: HTMLDivElement
  private toasts: HTMLDivElement
  private bannerBox: HTMLDivElement
  private low: HTMLDivElement
  private flash: HTMLDivElement
  private bannerTimer = 0

  constructor(root: HTMLElement) {
    const r = (this.root = el('hud', root))
    this.low = el('hud-rand', r)
    this.flash = el('hud-blitz', r)
    this.barBox = el('hud-gegner', r)
    this.markerBox = el('hud-marken', r)

    const tl = el('hud-ol tafel', r, `<div class="etage"></div><div class="kills">${icon('schaedel')}<b></b><span>besiegt</span></div><div class="mats"></div>`)
    this.floor = tl.querySelector('.etage')!
    this.kills = tl.querySelector('.kills b')!
    const mats = tl.querySelector('.mats')!
    for (const id of MAT_IDS) {
      const m = el('mat aus', mats, `${icon(id)}<span>${MATS[id]}</span><b></b>`)
      this.mats.set(id, { root: m, n: m.querySelector('b')! })
    }

    this.obj = el('hud-ziel tafel', r, `<div class="kopf">Aufgabe</div><div class="zeile"><span class="t"></span><span class="z"><b></b>/<i></i></span></div><div class="balken gold"><div class="fuellung"></div></div>`)
    this.objText = this.obj.querySelector('.t')!
    this.objHave = this.obj.querySelector('b')!
    this.objNeed = this.obj.querySelector('i')!
    this.objBar = this.obj.querySelector('.balken')!

    this.boss = el('hud-boss aus', r, `<div class="name">${icon('boss')}<span></span></div><div class="balken boss"><div class="nach"></div><div class="fuellung"></div><div class="zahl"></div></div><div class="phasen"></div>`)
    this.bossName = this.boss.querySelector('.name span')!
    this.bossBar = this.boss.querySelector('.balken')!
    this.bossNum = this.boss.querySelector('.zahl')!
    this.bossPips = this.boss.querySelector('.phasen')!

    this.compBox = el('hud-gefaehrten', r)

    const bottom = el('hud-unten', r)
    this.hint = el('hud-hinweis aus', bottom)
    this.hp = el('hud-leben', bottom, `<div class="stufe"><small>Stufe</small><b></b></div>
      <div class="balken leben"><div class="nach"></div><div class="fuellung"></div><div class="schild"></div><div class="zahl"><b></b> / <i></i><em></em></div></div>`)
    this.hpNum = this.hp.querySelector('.zahl b')!
    this.hpMax = this.hp.querySelector('.zahl i')!
    this.shieldNum = this.hp.querySelector('.zahl em')!
    this.lvl = this.hp.querySelector('.stufe b')!
    this.xp = el('hud-funken', bottom, `${icon('funke')}<div class="balken xp"><div class="fuellung"></div></div><div class="punkte aus">${icon('plus')}<b></b><span></span></div>`)
    this.pointsBox = this.xp.querySelector('.punkte')!
    this.points = this.pointsBox.querySelector('b')!
    const row = el('hud-reihe', bottom)
    this.dodgeBox = el('hud-ausweichen', row, `<div class="pips"></div><kbd>Leertaste</kbd><small>Ausweichen</small>`)
    this.slotBox = el('hud-slots', row)

    this.toasts = el('hud-meldungen', r)
    this.bannerBox = el('hud-banner aus', r)
  }

  show(b: boolean): void { flag(this.root, 'aus', !b) }

  hurt(strength: number): void {
    this.flash.style.setProperty('--s', String(Math.min(1, Math.max(0.15, strength))))
    restart(this.flash, 'an')
  }

  toast(html: string, kind: 'neu' | 'info' | 'warn' | 'stufe' = 'info'): void {
    const ic = { neu: 'stern', info: 'buch', warn: 'schaedel', stufe: 'funke' }[kind]
    const t = el(`meldung ${kind}`, this.toasts, `${icon(ic)}<div>${html}</div>`)
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove()
    setTimeout(() => { t.classList.add('weg'); setTimeout(() => t.remove(), 400) }, kind === 'info' ? 3200 : 4500)
  }

  banner(title: string, sub = ''): void {
    const b = this.bannerBox
    b.innerHTML = '<div class="band"><div class="titel"></div><div class="unter"></div></div>'
    b.querySelector('.titel')!.textContent = title
    b.querySelector('.unter')!.textContent = sub
    b.classList.remove('aus')
    clearTimeout(this.bannerTimer)
    this.bannerTimer = window.setTimeout(() => b.classList.add('aus'), 2600)
  }

  update(v: HudView): void {
    // Leben
    num(this.hpNum, Math.ceil(v.hp))
    num(this.hpMax, Math.ceil(v.maxHp))
    const sh = Math.ceil(v.shield)
    const em = this.shieldNum as Cached
    if (em._w !== sh) { em._w = sh; em.textContent = sh > 0 ? ` +${zahl(sh)}` : '' }
    cssVar(this.hp, '--f', frac(v.hp, v.maxHp))
    cssVar(this.hp, '--s', frac(v.shield, v.maxHp))
    const low = v.hp > 0 && v.hp < v.maxHp * 0.3
    flag(this.hp, 'knapp', low)
    flag(this.low, 'an', low)
    // Stufe
    text(this.lvl, v.level)
    cssVar(this.xp, '--f', frac(v.xp, v.xpNeed))
    flag(this.pointsBox, 'aus', v.points <= 0)
    if (v.points > 0 && (this.points as Cached)._t !== v.points) {
      text(this.points, v.points)
      this.pointsBox.querySelector('span')!.textContent = v.points === 1 ? 'Punkt frei' : 'Punkte frei'
    }
    this.updateSlots(v)
    this.updateDodge(v)
    // Aufgabe oder Boss
    const b = v.boss
    flag(this.boss, 'aus', !b)
    flag(this.obj, 'aus', !!b || !v.objective.text)
    if (b) {
      text(this.bossName, b.name)
      cssVar(this.boss, '--f', frac(b.hp, b.maxHp))
      num(this.bossNum, Math.ceil(b.hp))
      if (b.phases !== this.bossPhases) {
        this.bossPhases = b.phases
        this.bossPips.innerHTML = '<i></i>'.repeat(b.phases)
        this.bossBar.style.setProperty('--teile', String(b.phases))
      }
      for (let i = 0; i < this.bossPips.children.length; i++) {
        const c = this.bossPips.children[i] as HTMLElement
        flag(c, 'an', i < b.phase)
      }
    } else {
      const o = v.objective
      text(this.objText, o.text)
      num(this.objHave, Math.min(o.have, o.need))
      num(this.objNeed, o.need)
      cssVar(this.objBar, '--f', frac(o.have, o.need))
      flag(this.obj, 'fertig', o.done)
    }
    // Etage und Beute
    text(this.floor, v.floorName)
    num(this.kills, v.kills)
    for (let i = 0; i < MAT_IDS.length; i++) {
      const id = MAT_IDS[i], m = this.mats.get(id)!, n = v.mats[id] ?? 0
      flag(m.root, 'aus', n <= 0)
      if ((m.n as Cached)._t !== n) {
        const grow = n > Number((m.n as Cached)._t ?? n)
        num(m.n, n)
        if (grow) restart(m.root, 'plus')
      }
    }
    const h = this.hint as Cached
    if (h._t !== (v.hint ?? '')) { h._t = v.hint ?? ''; h.innerHTML = v.hint ?? '' }
    flag(h, 'aus', !v.hint)
    this.updateMarkers(v)
    this.updateBars(v)
    this.updateCompanions(v)
  }

  private updateSlots(v: HudView): void {
    while (this.slots.length < v.slots.length) {
      const root = el('slot', this.slotBox, '<div class="flaeche"><div class="art"></div><div class="abkling"></div></div><div class="sek"></div><div class="name"></div><kbd></kbd>')
      this.slots.push({
        root, art: root.querySelector('.art')!, sec: root.querySelector('.sek')!, key: root.querySelector('kbd')!,
        name: root.querySelector('.name')!, skill: undefined, cooling: false,
      })
    }
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i], d = v.slots[i]
      flag(s.root, 'aus', !d)
      if (!d) continue
      if (s.skill !== d.skill) {
        s.skill = d.skill
        s.cooling = false
        const def = d.skill ? SKILLS[d.skill] : null
        s.root.className = 'slot' + (def ? (def.ult ? ' ult' : '') : ' leer')
        ;(s.root as Cached)._c = {}
        s.root.style.setProperty('--kraft', d.skill ? ELEMENT_COLORS[SKILL_ELEMENT[d.skill]].css : '#6d6478')
        s.art.innerHTML = d.skill ? icon(d.skill) : icon('schloss')
        s.name.textContent = def?.name ?? 'Leer'
      }
      text(s.key, d.key)
      const cd = d.skill ? d.cd : 0
      cssVar(s.root, '--cd', cd > 0 ? Math.max(0.01, frac(cd, d.cdMax)) : 0)
      flag(s.root, 'laedt', cd > 0)
      const show = cd <= 0 ? 0 : cd < 3 ? Math.ceil(cd * 10) / 10 : Math.ceil(cd)
      const sec = s.sec as Cached
      if (sec._w !== show) { sec._w = show; sec.textContent = show ? (cd < 3 ? show.toFixed(1).replace('.', ',') : String(show)) : '' }
      if (s.cooling && cd <= 0) restart(s.root, 'bereit')
      s.cooling = cd > 0
    }
  }

  private updateDodge(v: HudView): void {
    const d = v.dodge
    const box = this.dodgeBox.firstElementChild as HTMLElement
    while (this.pips.length < d.max) this.pips.push(el('pip', box, '<i></i>'))
    if (d.cd > this.dodgeMax) this.dodgeMax = d.cd
    for (let i = 0; i < this.pips.length; i++) {
      const p = this.pips[i]
      flag(p, 'aus', i >= d.max)
      flag(p, 'voll', i < d.charges)
      cssVar(p, '--f', i < d.charges ? 1 : i === d.charges && d.cd > 0 ? 1 - frac(d.cd, this.dodgeMax) : 0)
    }
  }

  private updateMarkers(v: HudView): void {
    const W = window.innerWidth, H = window.innerHeight, u = Math.min(W / 1280, H / 720)
    while (this.markers.length < v.markers.length) {
      const root = el('marke', this.markerBox, '<div class="pf"></div><div class="mi"></div>')
      this.markers.push({ root, arrow: root.querySelector('.pf')!, ic: root.querySelector('.mi')!, kind: '' })
    }
    for (let i = 0; i < this.markers.length; i++) {
      const m = this.markers[i], d = v.markers[i]
      flag(m.root, 'aus', !d)
      if (!d) continue
      if (m.kind !== d.kind) {
        if (m.kind) m.root.classList.remove(m.kind)
        m.kind = d.kind
        m.root.classList.add(d.kind)
        m.ic.innerHTML = icon(MARKER_ICON[d.kind])
      }
      flag(m.root, 'drin', d.onScreen)
      let x = d.x, y = d.y
      if (!d.onScreen) {
        // am Rand halten, unten über den Fähigkeiten
        x = Math.min(W - 46 * u, Math.max(46 * u, x))
        y = Math.min(H - 220 * u, Math.max(130 * u, y))
      }
      pos(m.root, x, y)
      cssVar(m.arrow, '--a', d.onScreen ? 1.571 : Math.round(d.angle * 50) / 50)
    }
  }

  private updateBars(v: HudView): void {
    while (this.bars.length < v.enemyBars.length) {
      const root = el('gb', this.barBox, '<div class="n"></div><div class="b"><i></i></div>')
      this.bars.push({ root, fill: root.querySelector('i') as unknown as HTMLDivElement, name: root.querySelector('.n')!, w: 0 })
    }
    for (let i = 0; i < this.bars.length; i++) {
      const b = this.bars[i], d = v.enemyBars[i]
      flag(b.root, 'aus', !d)
      if (!d) continue
      pos(b.root, d.x, d.y)
      const w = Math.round(d.w)
      if (b.w !== w) { b.w = w; b.root.style.setProperty('--w', w + 'px') }
      cssVar(b.fill, '--f', frac(d.f, 1))
      flag(b.root, 'elite', d.elite)
      text(b.name, d.elite ? d.name : '')
    }
  }

  private updateCompanions(v: HudView): void {
    for (let i = 0; i < v.companions.length; i++) {
      const d = v.companions[i]
      let c = this.comps[i]
      if (!c || c.id !== d.id) {
        const root = el('gefaehrte tafel', undefined, `${icon(d.id)}<div><b>${NAMES[d.id]}</b><div class="balken mini"><div class="fuellung"></div></div><small></small></div>`)
        if (c) c.root.replaceWith(root)
        else this.compBox.appendChild(root)
        c = this.comps[i] = { id: d.id, root, bar: root.querySelector('.balken')!, down: root.querySelector('small')! }
      }
      cssVar(c.bar, '--f', frac(d.hp, d.maxHp))
      const down = Math.ceil(d.down)
      flag(c.root, 'ko', down > 0)
      const s = c.down as Cached
      if (s._w !== down) { s._w = down; s.textContent = down > 0 ? `K.o. · ${down} s` : '' }
    }
    while (this.comps.length > v.companions.length) this.comps.pop()!.root.remove()
  }
}
