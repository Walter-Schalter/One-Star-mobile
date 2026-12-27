// Lager- und Pausenmenü: Skilltree, Fähigkeiten, Schmiede, Gefährten, Buch, Turm.
import './style.css'
import './menu.css'
import { TREE, NODE, SEALED, type TreeNode } from '../data/tree'
import { SKILLS, SKILL_IDS, WALL_NODES, RANK_DMG, rankSize, type Kraft } from '../data/skills'
import { MATERIALS, GEAR, KEYS, RECIPES, FOUND_SKILLS, type Cost, type Recipe } from '../data/items'
import { WEAPONS } from '../data/weapons'
import { COMPANIONS } from '../data/companions'
import { COMBOS } from '../data/combos'
import { ENEMIES, ELITE } from '../data/enemies'
import { floorDef } from '../data/floors'
import { FUNDE, VORSPANN, NACH_ETAGE, BOSSE, ENDE, NACH_ENDE, SPRECHER, type Zeile } from '../data/story'
import type { Session } from '../meta/session'
import type { ComboId, CompanionId, Element as Kraftart, EnemyKind, GearId, MaterialId, SkillId, WeaponId } from '../sim/types'
import { ELEMENT_COLORS, SKILL_ELEMENT } from '../render/palette'
import { icon, skillIcon, nodeIcon } from './icons'
import { portrait } from './portraits'
import { TreeView, nodeState, branchColor, branchName } from './treeview'
import { formatZahl } from './format'

export type TabId = 'baum' | 'faehigkeiten' | 'schmiede' | 'gefaehrten' | 'buch' | 'turm'
export interface MenuOptions { tab?: TabId; where: 'lager' | 'pause'; onClose(): void; onFloor?(n: number): void; onTalk?(c: CompanionId): void; onChange(): void }

const TABS: { id: TabId; name: string; icon: string; lagerOnly?: boolean }[] = [
  { id: 'baum', name: 'Skilltree', icon: 'baum' },
  { id: 'faehigkeiten', name: 'Fähigkeiten', icon: 'stern' },
  { id: 'schmiede', name: 'Schmiede', icon: 'amboss', lagerOnly: true },
  { id: 'gefaehrten', name: 'Gefährten', icon: 'runa' },
  { id: 'buch', name: 'Buch', icon: 'buch' },
  { id: 'turm', name: 'Turm', icon: 'treppe', lagerOnly: true },
]
const KRAFT: Record<Kraft, string> = { elemente: 'Elemente', raum: 'Raum', klinge: 'Klinge' }
const EL_NAME: Record<Kraftart, string> = { feuer: 'Feuer', frost: 'Frost', raum: 'Raum', klinge: 'Klinge', blitz: 'Blitz', stein: 'Mauer' }
const MAT_IDS = Object.keys(MATERIALS) as MaterialId[]
const KEY_SLOTS = ['Q', 'E', 'R', 'F']
const ENEMY_KINDS: EnemyKind[] = ['huscher', 'schild', 'werfer', 'rammer', 'sprenger', 'rufer']
const COMPANION_IDS = Object.keys(COMPANIONS) as CompanionId[]

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const btn = (k: string, label: string, cls = '', off = false) =>
  `<button type="button" class="knopf ${cls}" data-k="${k}"${off ? ' disabled' : ''}><span class="innen">${label}</span></button>`
const num1 = (n: number) => (n < 100 ? (Math.round(n * 10) / 10).toLocaleString('de-DE') : formatZahl(n))

export class Menu {
  private layer: HTMLDivElement
  private session!: Session
  private o!: MenuOptions
  private tab: TabId = 'baum'
  private opened = false
  private tree: TreeView | null = null
  private nodeSel: string | null = null
  private nodeHover: string | null = null
  private skillSel: SkillId = 'feuerball'
  private forgeSel = 'sturmdolche'
  private compSel: Record<CompanionId, string> = { runa: 'ru1', brumm: 'br1' }
  private bookSel = 'kombos'
  private chapter = ''
  private floorSel = 1

  constructor(root: HTMLElement, private onUi: (sound: string) => void) {
    this.layer = document.createElement('div')
    this.layer.className = 'schirm menue aus'
    root.appendChild(this.layer)
    window.addEventListener('keydown', this.key, true)
    this.layer.addEventListener('click', this.click)
    this.layer.addEventListener('contextmenu', e => e.preventDefault())
    this.layer.addEventListener('pointerover', e => {
      const b = (e.target as Element).closest<HTMLElement>('button')
      if (b && !b.contains(e.relatedTarget as Node)) this.onUi('hover')
    })
  }

  get isOpen(): boolean { return this.opened }

  open(session: Session, o: MenuOptions): void {
    this.session = session
    this.o = o
    this.opened = true
    const tabs = this.tabs()
    this.tab = tabs.find(t => t.id === o.tab)?.id ?? (tabs.find(t => t.id === this.tab)?.id ?? 'baum')
    this.floorSel = session.suggested()
    this.nodeSel = null
    this.layer.className = 'schirm menue'
    this.layer.innerHTML = `<div class="tafel blatt">
      <header><div class="reiter" role="tablist">${tabs.map((t, i) => `<button type="button" role="tab" class="tab" data-k="tab-${t.id}"><kbd>${i + 1}</kbd>${icon(t.icon)}<span>${t.name}</span><i></i></button>`).join('')}</div>
      <div class="stufe-info"></div><button type="button" class="schliessen" data-k="zu"><kbd>Esc</kbd><span>${o.where === 'lager' ? 'Schließen' : 'Zurück'}</span></button></header>
      <main></main></div>`
    this.onUi('auf')
    this.showTab(this.tab)
  }

  close(): void {
    this.opened = false
    this.tree?.destroy()
    this.tree = null
    this.layer.className = 'schirm menue aus'
    this.layer.innerHTML = ''
  }

  private leave(): void { this.onUi('zu'); const cb = this.o.onClose; this.close(); cb() }

  private tabs() { return TABS.filter(t => this.o.where === 'lager' || !t.lagerOnly) }

  private showTab(id: TabId): void {
    this.tab = id
    this.tree?.destroy()
    this.tree = null
    const main = this.layer.querySelector('main')!
    main.className = 't-' + id
    main.innerHTML = ''
    if (id === 'baum') {
      this.tree = new TreeView(this.session, {
        select: n => { if (this.nodeSel !== n) this.onUi('klick'); this.nodeSel = n; this.nodeHover = null; this.refresh() },
        hover: n => { this.nodeHover = n; this.paintNode() },
        learn: n => this.learn(n),
      })
      main.appendChild(this.tree.el)
      main.insertAdjacentHTML('beforeend', '<aside class="detail"></aside>')
      this.nodeSel ??= this.session.learnable()[0]?.id ?? 'fb1'
    }
    this.refresh()
    this.layer.querySelector<HTMLElement>(`[data-k="tab-${id}"]`)?.focus({ preventScroll: true })
  }

  refresh(): void {
    if (!this.opened) return
    const s = this.session.save
    for (const t of this.tabs()) {
      const b = this.layer.querySelector<HTMLElement>(`[data-k="tab-${t.id}"]`)!
      b.classList.toggle('an', t.id === this.tab)
      b.setAttribute('aria-selected', String(t.id === this.tab))
      const n = t.id === 'baum' ? this.session.openPoints() : t.id === 'gefaehrten' ? COMPANION_IDS.reduce((a, c) => a + this.session.openBond(c), 0) : 0
      const badge = b.querySelector('i')!
      badge.textContent = n ? String(n) : ''
    }
    this.layer.querySelector('.stufe-info')!.innerHTML = `Stufe <b>${s.level}</b>`
    const main = this.layer.querySelector<HTMLElement>('main')!
    if (this.tab === 'baum') { this.tree!.update(this.nodeSel); this.paintNode(); return }
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.k
    const scroll = main.querySelector('[data-scroll]')?.scrollTop
    main.innerHTML = this.tab === 'faehigkeiten' ? this.viewSkills() : this.tab === 'schmiede' ? this.viewForge()
      : this.tab === 'gefaehrten' ? this.viewCompanions() : this.tab === 'buch' ? this.viewBook() : this.viewTower()
    const sc = main.querySelector('[data-scroll]')
    if (sc) {
      if (scroll !== undefined) sc.scrollTop = scroll
      else main.querySelector('.stock.wahl')?.scrollIntoView({ block: 'center' })
    }
    if (this.tab === 'faehigkeiten') this.dragSkills(main)
    if (focus) this.layer.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.focus({ preventScroll: true })
  }

  private changed(sound = 'klick'): void {
    this.onUi(sound)
    this.o.onChange()
    this.refresh()
  }

  // ───────────── Klicks ─────────────
  private click = (e: MouseEvent): void => {
    const el = (e.target as Element).closest<HTMLElement>('[data-k]')
    if (!el || (el as HTMLButtonElement).disabled || el.classList.contains('kn') || el.classList.contains('baum-alles')) return
    const [cmd, a, b] = el.dataset.k!.split(/-(.*?)(?:-|$)/).filter(Boolean)
    const s = this.session
    if (cmd === 'zu') return this.leave()
    if (cmd === 'tab') { this.onUi('klick'); return this.showTab(a as TabId) }
    if (cmd === 'lern') return this.learn(a)
    if (cmd === 'schalt') { s.toggle(a); return this.changed() }
    if (cmd === 'skill') { this.skillSel = a as SkillId; this.onUi('klick'); return this.refresh() }
    if (cmd === 'slot') {
      const i = Number(a)
      if (s.save.slots[i] === this.skillSel) s.equip(i, null)
      else if (s.save.skills[this.skillSel]) s.equip(i, this.skillSel)
      else return this.onUi('fehler')
      return this.changed()
    }
    if (cmd === 'rang') return s.rankSkill(a as SkillId) ? this.changed('kauf') : this.onUi('fehler')
    if (cmd === 'item') { this.forgeSel = a; this.onUi('klick'); return this.refresh() }
    if (cmd === 'bau') return s.craft(a) ? this.changed('herstellen') : this.onUi('fehler')
    if (cmd === 'wrang') return s.rankWeapon(a as WeaponId) ? this.changed('kauf') : this.onUi('fehler')
    if (cmd === 'nimm') { s.setWeapon(a as WeaponId); return this.changed() }
    if (cmd === 'trag') { s.toggleGear(a as GearId); return this.changed() }
    if (cmd === 'cn') { this.compSel[a as CompanionId] = b; this.onUi('klick'); return this.refresh() }
    if (cmd === 'clern') return s.learnCompanion(a as CompanionId, b) ? this.changed('freischalten') : this.onUi('fehler')
    if (cmd === 'mit') { s.toggleCompanion(a as CompanionId); return this.changed() }
    if (cmd === 'rede') { this.onUi('klick'); return this.o.onTalk?.(a as CompanionId) }
    if (cmd === 'buch') { this.bookSel = a; this.onUi('klick'); return this.refresh() }
    if (cmd === 'kap') {
      this.chapter = el.dataset.k!.slice(4)
      this.onUi('klick')
      this.layer.querySelector('.blattseite')!.scrollTop = 0
      return this.refresh()
    }
    if (cmd === 'etage') { this.floorSel = Number(a); this.onUi('klick'); return this.refresh() }
    if (cmd === 'start') { this.onUi('klick'); const n = this.floorSel, f = this.o.onFloor; this.close(); f?.(n) }
  }

  private learn(id: string): void {
    this.nodeSel = id
    if (this.session.learn(id)) {
      this.changed('freischalten')
      this.tree?.flash(id)
    } else {
      if (!(id in this.session.save.nodes)) this.onUi('fehler')
      this.refresh()
    }
  }

  // ───────────── Skilltree: Detailtafel ─────────────
  private paintNode(): void {
    const box = this.layer.querySelector<HTMLElement>('.detail')
    if (!box) return
    const id = this.nodeHover ?? this.nodeSel ?? 'fb1'
    const t: TreeNode = NODE[id], st = nodeState(this.session, t), pts = Math.max(0, this.session.points())
    const sealed = SEALED[t.branch] && !this.session.save.keys.includes(SEALED[t.branch])
    const total = TREE.length, got = Object.keys(this.session.save.nodes).length
    box.innerHTML = `<div class="punkte-frei ${pts ? 'da' : ''}"><b>${pts}</b><span>${pts === 1 ? 'Skillpunkt' : 'Skillpunkte'}<br>frei</span><small>${got} / ${total} gelernt</small></div>
      <div class="knoten-info" style="--c:${branchColor(t.branch)}">
        <div class="sinnbild ${st}">${icon(nodeIcon(id), 58)}</div>
        <div class="ast">${branchName(t.branch)}</div><h3>${t.name}</h3>
        <p>${t.text}</p>
        <div class="art ${t.verhalten ? 'verhalten' : ''}">${t.verhalten ? 'Verändert das Verhalten' : 'Reine Zahlen'}</div>
        ${st === 'zu' ? `<div class="sperre">${icon('schloss', 22)}<span>${sealed ? `Versiegelt. Dafür brauchst du den ${KEYS[SEALED[t.branch]].name}.` : this.session.nodeBlock(t)}</span></div>` : ''}
      </div>
      <div class="tun">${st === 'frei' ? btn('lern-' + id, `${icon('plus')}Lernen`, 'gross haupt') + '<small>oder Doppelklick</small>'
        : st === 'zu' ? btn('lern-' + id, `${icon('schloss')}Gesperrt`, 'gross', true)
          : btn('schalt-' + id, `${icon(st === 'an' ? 'haken' : 'schloss')}${st === 'an' ? 'Eingeschaltet' : 'Ausgeschaltet'}`, 'gross ' + (st === 'an' ? 'ein' : 'leise')) + `<small>Klicken zum ${st === 'an' ? 'Aus' : 'Ein'}schalten, kostet nichts</small>`}</div>`
    if (st === 'ab') box.querySelector('.tun .ic')!.remove()
  }

  // ───────────── Fähigkeiten ─────────────
  private skillHint(id: SkillId): string {
    const found = Object.entries(FOUND_SKILLS).find(([, v]) => v === id)
    if (found) return `Wartet in Etage ${found[0]}`
    const r = RECIPES.find(q => q.id === id)
    if (!r) return 'Unbekannt'
    return this.session.save.recipes.includes(id) ? 'In der Schmiede herstellbar' : `Herstellbar ab Etage ${r.ab}`
  }

  private viewSkills(): string {
    const s = this.session.save, id = this.skillSel, def = SKILLS[id], rank = s.skills[id] ?? 0
    const col = (k: Kraft) => `<div class="kraft"><h3 style="color:${ELEMENT_COLORS[k === 'elemente' ? 'feuer' : k === 'raum' ? 'raum' : 'klinge'].css}">${KRAFT[k]}</h3>${SKILL_IDS.filter(i => SKILLS[i].kraft === k).map(i => {
      const r = s.skills[i], d = SKILLS[i], slot = s.slots.indexOf(i)
      return `<button type="button" class="karte ${i === id ? 'wahl' : ''} ${r ? '' : 'schatten'} ${d.ult ? 'ult' : ''}" data-k="skill-${i}" ${r ? 'draggable="true"' : ''}>${skillIcon(i, 52)}
        <span><b>${r ? d.name : '???'}</b><small>${r ? `Rang ${r}${d.ult ? ' · Ultimate' : ''}` : this.skillHint(i)}</small></span>${slot >= 0 ? `<kbd>${KEY_SLOTS[slot]}</kbd>` : ''}</button>`
    }).join('')}</div>`
    const wall = def.brichtWand || WALL_NODES.some(n => NODE[n].branch === id && s.nodes[n])
    const cost = this.session.skillCost(id), dmg = def.dmg * Math.pow(RANK_DMG, Math.max(0, rank - 1))
    const detail = rank
      ? `<div class="kopfzeile">${skillIcon(id, 76)}<div><h3>${def.name}</h3><div class="ast">${KRAFT[def.kraft]}${def.ult ? ' · Ultimate' : ''} · Rang ${rank}</div></div></div>
        <p>${def.text}</p>
        <dl><div><dt>${icon('uhr', 20)}Abklingzeit</dt><dd>${num1(def.cd)} s</dd></div><div><dt>${icon('explosion', 20)}Schaden</dt><dd>× ${num1(dmg)}</dd></div></dl>
        ${wall ? `<div class="art verhalten">${icon('mauer', 20)}Bricht Mauern</div>` : ''}
        <div class="tun"><div class="rangzeile">Rang ${rank + 1}: +${Math.round((RANK_DMG - 1) * 100)} % Schaden${rankSize(rank + 1) > rankSize(rank) ? ', größer' : ''}</div>${this.costs(cost)}${btn('rang-' + id, `${icon('plus')}Rang erhöhen`, 'haupt', !this.session.canPay(cost))}</div>`
      : `<div class="kopfzeile"><span class="schatten">${skillIcon(id, 76)}</span><div><h3>???</h3><div class="ast">${KRAFT[def.kraft]}${def.ult ? ' · Ultimate' : ''}</div></div></div>
        <p>Noch unbekannt.</p><div class="sperre">${icon('schloss', 22)}<span>${this.skillHint(id)}</span></div>`
    const slots = KEY_SLOTS.map((k, i) => {
      const q = s.slots[i]
      return `<button type="button" class="platz ${q ? '' : 'leer'}" data-k="slot-${i}" data-slot="${i}" ${q ? 'draggable="true" data-skill="' + q + '"' : ''}>${q ? skillIcon(q, 58) : '<span class="leer-feld"></span>'}<kbd>${k}</kbd><small>${q ? SKILLS[q].name : 'frei'}</small></button>`
    }).join('')
    return `<div class="links"><div class="kraefte">${(['elemente', 'raum', 'klinge'] as Kraft[]).map(col).join('')}</div>
      <div class="belegung"><span>Belegung<small>Taste anklicken oder Karte hineinziehen</small></span>${slots}</div></div><aside class="detail">${detail}</aside>`
  }

  private dragSkills(main: HTMLElement): void {
    for (const c of main.querySelectorAll<HTMLElement>('[draggable]')) c.ondragstart = e => e.dataTransfer!.setData('text/plain', c.dataset.skill ?? c.dataset.k!.slice(6))
    for (const p of main.querySelectorAll<HTMLElement>('.platz')) {
      p.ondragover = e => { e.preventDefault(); p.classList.add('ziel') }
      p.ondragleave = () => p.classList.remove('ziel')
      p.ondrop = e => {
        e.preventDefault()
        const id = e.dataTransfer!.getData('text/plain') as SkillId
        if (!this.session.save.skills[id]) return
        this.session.equip(Number(p.dataset.slot), id)
        this.skillSel = id
        this.changed()
      }
    }
  }

  // ───────────── Schmiede ─────────────
  private costs(c: Cost): string {
    return `<div class="kosten">${(Object.entries(c) as [MaterialId, number][]).map(([m, n]) => {
      const have = this.session.save.mats[m]
      return `<span class="${have >= n ? 'genug' : 'fehlt'}" title="${MATERIALS[m].name} · ${MATERIALS[m].quelle}">${icon(m, 22)}<b>${formatZahl(have)}</b>/${formatZahl(n)}</span>`
    }).join('')}</div>`
  }

  private itemName(id: string): { name: string; icon: string; text: string; art: string } {
    if (id in WEAPONS) return { name: WEAPONS[id as WeaponId].name, icon: id, text: WEAPONS[id as WeaponId].text, art: 'Waffe · ' + WEAPONS[id as WeaponId].stil }
    if (id in GEAR) return { name: GEAR[id as GearId].name, icon: id, text: GEAR[id as GearId].text, art: 'Ausrüstung · ' + GEAR[id as GearId].platz }
    if (id in KEYS) return { name: KEYS[id as keyof typeof KEYS].name, icon: id, text: KEYS[id as keyof typeof KEYS].text, art: 'Schlüssel für den Skilltree' }
    return { name: SKILLS[id as SkillId].name, icon: id, text: SKILLS[id as SkillId].text, art: 'Fähigkeit · ' + KRAFT[SKILLS[id as SkillId].kraft] }
  }

  private viewForge(): string {
    const ses = this.session, s = ses.save
    const recipe = (id: string): Recipe | undefined => RECIPES.find(r => r.id === id)
    const status = (id: string): [string, string] => {
      if (id in WEAPONS && s.weapons[id as WeaponId]) return s.weapon === id ? ['an', 'Angelegt'] : ['habe', `Rang ${s.weapons[id as WeaponId]}`]
      const r = recipe(id)!
      if (ses.owned(r)) return r.kind === 'ausruestung' ? (s.gear[id as GearId] ? ['an', 'Angelegt'] : ['habe', 'Abgelegt']) : ['habe', 'Hergestellt']
      if (!s.recipes.includes(id)) return ['unbekannt', `ab Etage ${r.ab}`]
      return ses.canPay(r.cost) ? ['bereit', 'Herstellbar!'] : ['offen', 'Material fehlt']
    }
    const group = (title: string, ids: string[]) => `<div class="gruppe"><h3>${title}</h3>${ids.map(id => {
      const [cls, label] = status(id), it = this.itemName(id), unknown = cls === 'unbekannt'
      return `<button type="button" class="ware ${cls} ${id === this.forgeSel ? 'wahl' : ''}" data-k="item-${id}">${icon(it.icon, 40)}<span><b>${unknown ? '???' : it.name}</b><small>${label}</small></span></button>`
    }).join('')}</div>`
    const id = this.forgeSel, r = recipe(id), it = this.itemName(id), [cls] = status(id)
    let action = ''
    if (cls === 'unbekannt') action = `<div class="sperre">${icon('schloss', 22)}<span>Das Rezept zeigt sich, wenn du Etage ${r!.ab} geschafft hast.</span></div>`
    else if (cls === 'offen' || cls === 'bereit') action = `<div class="tun">${this.costs(r!.cost)}${btn('bau-' + id, `${icon('amboss')}Herstellen`, 'gross haupt', cls === 'offen')}</div>`
    else if (id in WEAPONS) {
      const w = id as WeaponId, c = ses.weaponCost(w)
      action = `<div class="tun">${s.weapon === w ? '<div class="art verhalten">Angelegt</div>' : btn('nimm-' + w, `${icon(w)}Anlegen`, 'haupt')}
        <div class="rangzeile">Rang ${s.weapons[w]} → ${s.weapons[w]! + 1}</div>${this.costs(c)}${btn('wrang-' + w, `${icon('plus')}Rang erhöhen`, '', !ses.canPay(c))}</div>`
    } else if (id in GEAR) action = `<div class="tun">${btn('trag-' + id, s.gear[id as GearId] ? `${icon('haken')}Angelegt – ablegen` : `${icon(id)}Anlegen`, 'gross ' + (s.gear[id as GearId] ? 'ein' : 'haupt'))}</div>`
    else action = `<div class="art verhalten">${icon('haken', 20)}Hergestellt</div>`
    const unknown = cls === 'unbekannt'
    const ids = (k: Recipe['kind']) => RECIPES.filter(q => q.kind === k).map(q => q.id)
    return `<div class="vorrat">${MAT_IDS.map(m => `<div data-tipp="${esc(MATERIALS[m].quelle)}">${icon(m, 28)}<span>${MATERIALS[m].name}</span><b style="color:${MATERIALS[m].css}">${formatZahl(s.mats[m])}</b></div>`).join('')}</div>
      <div class="regale">${group('Waffen', ['startklinge', ...ids('waffe')])}${group('Ausrüstung', ids('ausruestung'))}${group('Fähigkeiten', ids('skill'))}${group('Schlüssel', ids('schluessel'))}</div>
      <aside class="detail"><div class="grossbild ${unknown ? 'schatten' : ''}">${icon(it.icon, 84)}</div><h3>${unknown ? '???' : it.name}</h3><div class="ast">${it.art}</div>${unknown ? '' : `<p>${it.text}</p>`}${action}</aside>`
  }

  // ───────────── Gefährten ─────────────
  private viewCompanions(): string {
    return COMPANION_IDS.map(c => {
      const def = COMPANIONS[c], q = this.session.save.companions[c]
      if (!q) return `<section class="gef fremd"><div class="bild">${portrait(c)}</div><p>Jemand wartet im Turm …</p></section>`
      const sel = this.compSel[c], node = def.nodes.find(n => n.id === sel)!, block = this.session.companionBlock(c, sel)
      const depth: Record<string, number> = {}
      for (const n of def.nodes) depth[n.id] = n.req.length ? Math.max(...n.req.map(r => depth[r])) + 1 : 0
      // je Ebene nach der Lage der Vorgänger ordnen, damit sich wenig kreuzt
      const at: Record<string, [number, number]> = {}
      const mean = (req: string[]) => (req.length ? req.reduce((a, r) => a + at[r][1], 0) / req.length : 50)
      for (let d = 0; d <= Math.max(...Object.values(depth)); d++) {
        const row = def.nodes.filter(n => depth[n.id] === d)
        row.sort((a, b) => mean(a.req) - mean(b.req))
        row.forEach((n, i) => (at[n.id] = [9 + d * 20.5, ((i + 0.5) / row.length) * 100]))
      }
      const edges = def.nodes.flatMap(n => n.req.map(r => `<line x1="${at[r][0]}%" y1="${at[r][1]}%" x2="${at[n.id][0]}%" y2="${at[n.id][1]}%" class="${n.id in q.nodes && r in q.nodes ? 'hell' : ''}"/>`)).join('')
      const nodes = def.nodes.map(n => {
        const st = n.id in q.nodes ? 'an' : this.session.companionBlock(c, n.id) ? 'zu' : 'frei'
        return `<button type="button" class="cknoten ${st} ${n.id === sel ? 'wahl' : ''}" style="left:${at[n.id][0]}%;top:${at[n.id][1]}%" data-k="cn-${c}-${n.id}" aria-label="${esc(n.name)}" data-tipp="${esc(n.name)}">${icon(nodeIcon(n.id), 26)}</button>`
      }).join('')
      const pts = this.session.openBond(c), talk = this.o.onTalk && this.o.where === 'lager' && this.session.talk(c)
      return `<section class="gef" style="--c:${def.css}">
        <div class="kopfzeile"><div class="bild">${portrait(c, q.aktiv ? 'froh' : 'normal')}</div>
          <div class="wer"><h3>${def.name}</h3><div class="ast">${def.titel}</div><p>${def.wesen}</p><p class="stil">${def.stil}</p>
          <div class="reihe"><button type="button" class="schalter" role="switch" aria-checked="${q.aktiv}" data-k="mit-${c}"><i></i><span>${q.aktiv ? 'Kommt mit' : 'Bleibt im Lager'}</span></button>
          ${talk ? btn('rede-' + c, `${icon('buch')}Reden`, 'haupt') : ''}</div></div></div>
        <div class="bindung"><span>Bindungspunkte frei</span><b class="${pts ? 'da' : ''}">${pts}</b></div>
        <div class="kleinbaum"><svg>${edges}</svg>${nodes}</div>
        <div class="kinfo"><div><b>${node.name}</b><p>${node.text}</p>${block && block !== 'gelernt' ? `<small>${block}</small>` : ''}</div>
          ${block === 'gelernt' ? `<span class="art verhalten">${icon('haken', 18)}Gelernt</span>` : btn(`clern-${c}-${sel}`, 'Lernen', 'haupt', !!block)}</div></section>`
    }).join('')
  }

  // ───────────── Buch ─────────────
  private viewBook(): string {
    const s = this.session.save
    const pages: [string, string, string][] = [['kombos', 'Kombos', 'explosion'], ['geschichte', 'Geschichte', 'buch'], ['funde', 'Fundstücke', 'truhe'], ['gegner', 'Gegner', 'schaedel'], ['zahlen', 'Zahlen', 'uhr']]
    const chip = (e: Kraftart, ult: boolean) => `<i style="--c:${ELEMENT_COLORS[e].css}">${EL_NAME[e]}${ult ? '-Ultimate' : ''}</i>`
    let body = ''
    if (this.bookSel === 'kombos') {
      const ids = Object.keys(COMBOS) as ComboId[]
      body = `<div class="seite kombos">${ids.map(id => {
        const c = COMBOS[id], n = s.combos[id]
        return `<article class="${n ? '' : 'unbekannt'}"><h3>${n ? c.name : '???'}</h3><div class="elemente">${chip(c.elements[0], !!c.hinweis)}<em>+</em>${chip(c.elements[1], !!c.hinweis)}</div>
          <p>${n ? c.desc : c.hinweis ?? 'Noch nicht entdeckt. Bring diese beiden Kräfte zusammen.'}</p>${n ? `<small>${formatZahl(n)}-mal ausgelöst</small>` : ''}</article>`
      }).join('')}</div>`
    } else if (this.bookSel === 'geschichte') {
      body = this.viewStory()
    } else if (this.bookSel === 'funde') {
      body = `<div class="seite funde" data-scroll>${Object.entries(FUNDE).map(([n, f]) => s.flags.includes('fund_' + n)
        ? `<article><div class="nr">Etage ${n}</div><h3>${f.name}</h3><p>${f.text}</p></article>`
        : `<article class="unbekannt"><div class="nr">Etage ${n}</div>${icon('truhe', 40)}<p>Noch nichts gefunden.</p></article>`).join('')}</div>`
    } else if (this.bookSel === 'gegner') {
      body = `<div class="seite gegner">${ENEMY_KINDS.map(k => `<article>${icon(k, 52)}<div><h3>${ENEMIES[k].name}</h3><p>${ENEMIES[k].text}</p></div></article>`).join('')}
        <div class="elite"><h3>${icon('krone', 26)}Elite</h3>${Object.values(ELITE).map(e => `<div><b>${e.name}</b><span>${e.text}</span></div>`).join('')}</div></div>`
    } else {
      const t = Math.floor(s.spielzeit), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60
      const rows: [string, string, string][] = [['uhr', 'Spielzeit', h ? `${h} Std. ${m} Min.` : `${m} Min.`], ['schaedel', 'Besiegte Gegner', formatZahl(s.stats.kills)],
        ['stern', 'Größter Treffer', formatZahl(s.stats.maxTreffer)], ['mauer', 'Gebrochene Mauern', formatZahl(s.stats.mauern)], ['herz', 'Gestorben', formatZahl(s.stats.tode)], ['treppe', 'Höchste Etage', formatZahl(s.cleared)]]
      body = `<div class="seite zahlen">${rows.map(([i, l, v]) => `<article>${icon(i, 46)}<span>${l}</span><b>${v}</b></article>`).join('')}</div>`
    }
    return `<nav class="lesezeichen">${pages.map(([id, name, ic]) => `<button type="button" class="tab ${id === this.bookSel ? 'an' : ''}" data-k="buch-${id}">${icon(ic, 22)}${name}</button>`).join('')}</nav>${body}`
  }

  /** Gesehene Szenen zum Nachlesen; Ungesehenes verrät nichts. */
  private viewStory(): string {
    const flags = this.session.save.flags
    const prosa = (ps: string[]) => ps.map(t => `<p class="prosa">${esc(t)}</p>`).join('')
    const zeilen = (zs: Zeile[]): string => zs.map(z => {
      const name = SPRECHER[z.wer]
      const wahl = z.wahl?.map(w => `<div class="antwort"><p class="du">${esc(w.t)}</p>${zeilen(w.a)}</div>`).join('') ?? ''
      return (name ? `<p class="rede w-${z.wer}"><b>${name}</b>${esc(z.t)}</p>` : `<p class="prosa">${esc(z.t)}</p>`) + wahl
    }).join('')
    const chapters: { title: string; flag: string; body: () => string }[] = [{ title: 'Der Anfang', flag: 'vorspann', body: () => prosa(VORSPANN) }]
    for (let n = 1; n <= 10; n++) {
      const boss = n === 5 ? 'waechter' : n === 10 ? 'spiegel' : null
      if (boss) chapters.push({ title: `Etage ${n}: Begegnung`, flag: 'vor_' + n, body: () => zeilen(BOSSE[boss].vor) })
      if (NACH_ETAGE[n] || n === 10) chapters.push({ title: n === 10 ? 'Das Ende' : `Nach Etage ${n}`, flag: 'nach_' + n, body: () => zeilen(NACH_ETAGE[n] ?? []) + (n === 10 ? '<hr>' + prosa(ENDE) + '<hr>' + zeilen(NACH_ENDE) : '') })
    }
    const seen = chapters.filter(c => flags.includes(c.flag))
    const cur = seen.find(c => c.flag === this.chapter) ?? seen[seen.length - 1]
    const list = chapters.map(c => flags.includes(c.flag)
      ? `<button type="button" class="kapitel ${c === cur ? 'an' : ''}" data-k="kap-${c.flag}">${c.title}</button>`
      : '<span class="kapitel">???</span>').join('')
    return `<div class="geschichte"><nav class="inhalt">${list}</nav><div class="blattseite" data-scroll tabindex="0">${cur
      ? `<h3>${cur.title}</h3>${cur.body()}<div class="ende">❦</div>`
      : '<h3>???</h3><p class="prosa">Noch ist diese Seite leer.</p>'}</div></div>`
  }

  // ───────────── Turm ─────────────
  private viewTower(): string {
    const ses = this.session, s = ses.save, open = new Set(ses.floors())
    if (!open.has(this.floorSel)) this.floorSel = ses.suggested()
    const top = s.cleared >= 10 ? Math.max(s.cleared + 1, s.next ?? 0) : 10
    const area = (n: number) => (n <= 5 ? 'Abendgärten' : n <= 10 ? 'Sternwarte' : 'Endlos')
    const boss = (n: number) => (n <= 10 ? n % 5 === 0 : n % 5 === 0)
    const cp = (n: number) => n === 1 || n === 6 || (n > 10 && n % 5 === 1)
    let floors = ''
    for (let n = top; n >= 1; n--) {
      const cls = [n <= 5 ? 'a' : n <= 10 ? 'b' : 'c', open.has(n) ? '' : 'zu', n <= s.cleared ? 'fertig' : '', n === this.floorSel ? 'wahl' : ''].join(' ')
      // unten breiter als oben
      const w = n > 10 ? 62 : 100 - (n - 1) * 3.4
      floors += `<div class="ebene">${cp(n) ? `<span class="fahne">Checkpoint</span>` : ''}<button type="button" class="stock ${cls}" style="width:${w}%" data-k="etage-${n}" ${open.has(n) ? '' : 'disabled'}>
        <span class="fenster-r"><i></i><i></i></span><b>${n}</b><span class="fenster-r"><i></i><i></i></span></button>
        <span class="marken">${boss(n) ? icon('krone', 24) + '<small>Boss</small>' : ''}${n <= s.cleared ? icon('haken', 16) : !open.has(n) && !boss(n) ? icon('schloss', 18) : ''}</span></div>`
    }
    const dach = top === 10 ? '<div class="dach"><svg viewBox="0 0 200 40"><path d="M0 40Q60 34 100 2q40 32 100 38z" fill="#4a3560" stroke="#e5b552" stroke-width="2"/></svg></div>' : ''
    const n = this.floorSel, def = floorDef(n), done = n <= s.cleared
    const note = n !== ses.suggested() ? (done ? 'Noch einmal: Material und Funken sammeln.' : '')
      : done ? 'Von hier geht dein Aufstieg weiter.' : 'Hier geht es weiter.'
    return `<div class="turm"><div class="stapel" data-scroll>${dach}${floors}</div></div>
      <aside class="detail etagenwahl"><div class="ast">${area(n)}</div><h2>Etage ${n}</h2><div class="etagenname">${def.name}</div>
        <div class="aufgabe"><small>Aufgabe</small>${def.text}</div>
        ${def.curse ? `<div class="fluch">${icon('schaedel', 26)}<span><b>Turmfluch: ${def.curse.name}</b>${def.curse.text}</span></div>` : ''}
        <ul>${boss(n) ? `<li>${icon('krone', 22)}Boss</li>` : ''}${cp(n) ? `<li>${icon('lagerfeuer', 22)}Checkpoint</li>` : ''}<li>${icon(done ? 'haken' : 'stern', 22)}${done ? 'Schon geschafft' : 'Noch nicht geschafft'}</li></ul>
        <p>${note}</p>
        ${s.next === null ? '<p class="gefallen">Dein Aufstieg beginnt wieder am Checkpoint. Alles Gesammelte bleibt.</p>' : ''}
        <div class="tun">${btn('start', `${icon('treppe')}Etage ${n} betreten`, 'gross haupt')}</div></aside>`
  }

  // ───────────── Tastatur ─────────────
  private key = (e: KeyboardEvent): void => {
    if (!this.opened || document.querySelector('.dialog:not(.aus)')) return
    const done = () => { e.preventDefault(); e.stopImmediatePropagation() }
    if (e.code === 'Escape') { done(); if (!e.repeat) this.leave(); return }
    if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) return done()
    const tabs = this.tabs(), digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
    if (digit) {
      const t = tabs[Number(digit[1]) - 1]
      if (t) { done(); this.onUi('klick'); this.showTab(t.id) }
      return
    }
    const cur = document.activeElement as HTMLElement | SVGElement
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.code]
    const kn = cur?.classList.contains('kn') ? (cur as SVGElement).dataset.id! : null
    if (kn && (e.code === 'Enter' || e.code === 'Space')) { done(); return this.learn(kn) }
    if (!arrow && e.code !== 'Tab') return
    done()
    const [dx, dy] = arrow ?? [0, 0]
    if (arrow && cur?.getAttribute('role') === 'tab' && dx) {
      const i = tabs.findIndex(t => t.id === this.tab)
      this.onUi('klick')
      return this.showTab(tabs[(i + dx + tabs.length) % tabs.length].id)
    }
    if (arrow && kn) return this.tree!.step(kn, dx, dy)
    if (dy && cur?.classList.contains('blattseite')) return void (cur as HTMLElement).scrollBy({ top: dy * 90 })
    if (arrow && this.tab === 'baum' && cur?.getAttribute('role') === 'tab' && dy > 0) return this.tree!.focus(this.nodeSel ?? 'fb1')
    const list = [...this.layer.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex]')]
    if (!list.length) return
    this.onUi('hover')
    const i = list.indexOf(cur as HTMLElement)
    if (!arrow || i < 0) return list[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus({ preventScroll: true })
    // räumlich nächstes Ziel in Pfeilrichtung
    const a = list[i].getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2
    let best: HTMLElement | null = null, score = Infinity
    for (const el of list) {
      const b = el.getBoundingClientRect(), x = b.x + b.width / 2 - ax, y = b.y + b.height / 2 - ay
      const along = x * dx + y * dy, side = Math.abs(x * dy - y * dx)
      if (along > 4 && along + side * 3 < score) { score = along + side * 3; best = el }
    }
    best?.focus()
  }
}
