// Verbindet Spielstand und Etage: Beute, Stufen, Freischaltungen. Ohne DOM, daher auch in Simulationen nutzbar.
import { TREE, NODE, SEALED, type TreeNode } from '../data/tree'
import { SKILLS } from '../data/skills'
import { COMPANIONS } from '../data/companions'
import { FOUND_SKILLS, RECIPES, rankCost, type Cost, type Recipe } from '../data/items'
import { LAGER } from '../data/story'
import { computeBuild, xpNeed } from './build'
import type { Save } from './save'
import { makeCamp, makeFloor } from '../sim/floors'
import type { CompanionId, GameEvent, GearId, Input, MaterialId, SkillId, WeaponId } from '../sim/types'
import { World } from '../sim/world'

export type News =
  | { k: 'stufe'; level: number }
  | { k: 'kombo'; id: string }
  | { k: 'skill'; id: SkillId }
  | { k: 'knoten'; id: string }
  | { k: 'waffe' | 'ausruestung' | 'schluessel' | 'companion' | 'rezept' | 'rang' | 'fund' | 'endlos'; id: string }

export class Session {
  world!: World
  floor = 1
  /** Beute dieser Etage */
  gains: { xp: number; levels: number; mats: Partial<Record<MaterialId, number>>; kills: number } = { xp: 0, levels: 0, mats: {}, kills: 0 }
  /** Neuheiten für Meldungen; die Oberfläche leert die Liste */
  news: News[] = []
  /** wichtig: sofort speichern */
  dirty = false
  private seen = 0

  constructor(public save: Save) {}

  startFloor(n: number, seed = (Math.random() * 1e9) | 0): World {
    this.floor = n
    const { grid, spec } = makeFloor(n, seed)
    const gift = FOUND_SKILLS[n]
    spec.gift = !!gift && !this.save.skills[gift]
    if (this.save.flags.includes('fund_' + n)) spec.fund = null
    this.world = new World(grid, computeBuild(this.save), spec, seed)
    this.gains = { xp: 0, levels: 0, mats: {}, kills: 0 }
    this.seen = 0
    return this.world
  }
  /** Das Lager als friedliche Welt ohne Gegner. */
  startCamp(): World {
    this.floor = 0
    const { grid, spec } = makeCamp()
    this.world = new World(grid, computeBuild(this.save), spec, 7)
    this.unlocks()
    this.gains = { xp: 0, levels: 0, mats: {}, kills: 0 }
    this.seen = 0
    return this.world
  }
  refresh(): void { this.world?.setBuild(computeBuild(this.save)) }

  /** Einen Schritt rechnen und neue Ereignisse verbuchen. Der Aufrufer leert world.events über drain(). */
  step(input: Input): void {
    this.world.step(input)
    this.save.spielzeit += 1 / 60
    const ev = this.world.events
    for (; this.seen < ev.length; this.seen++) this.apply(ev[this.seen])
  }
  drain(into: GameEvent[]): void {
    for (const e of this.world.events) into.push(e)
    this.world.events.length = 0
    this.seen = 0
  }

  private apply(ev: GameEvent): void {
    const s = this.save
    switch (ev.e) {
      case 'pickup':
        if (ev.kind === 'fragment') { const id = 'fund_' + ev.amount; if (!s.flags.includes(id)) { s.flags.push(id); this.news.push({ k: 'fund', id: String(ev.amount) }); this.dirty = true } }
        else if (ev.kind === 'truhe') { const id = FOUND_SKILLS[this.floor]; if (id) this.unlockSkill(id) }
        else if (ev.kind === 'funke') this.addXp(ev.amount * Math.pow(1.3, this.floor - 1))
        else if (ev.kind in s.mats) { const m = ev.kind as MaterialId; s.mats[m] += ev.amount; this.gains.mats[m] = (this.gains.mats[m] ?? 0) + ev.amount }
        break
      case 'combo':
        if (!s.combos[ev.id]) { this.news.push({ k: 'kombo', id: ev.id }); this.dirty = true }
        s.combos[ev.id] = (s.combos[ev.id] ?? 0) + 1
        break
      case 'death': case 'fall': s.stats.kills++; this.gains.kills++; break
      case 'wall': s.stats.mauern++; break
      case 'hit': if (ev.dmg > s.stats.maxTreffer) s.stats.maxTreffer = ev.dmg; break
      case 'objective': if (ev.done && this.floor) this.win(); break
      case 'heroDeath': s.stats.tode++; s.next = null; this.dirty = true; break
    }
  }
  addXp(n: number): void {
    const s = this.save
    s.xp += n; this.gains.xp += n
    let up = false
    while (s.xp >= xpNeed(s.level)) {
      s.xp -= xpNeed(s.level); s.level++; this.gains.levels++; up = true
      this.news.push({ k: 'stufe', level: s.level })
    }
    if (up) { this.dirty = true; this.refresh(); this.world.heal(this.world.build.maxHp * 0.35); this.world.emit({ e: 'levelup', level: s.level }) }
  }

  /** Aufgabe erfüllt: Der Sieg zählt ab jetzt, egal ob man durchs Tor geht, ins Lager wechselt oder das Fenster schließt. */
  private win(): void {
    const s = this.save
    if (this.floor > s.cleared) { s.cleared = this.floor; for (const c of Object.values(s.companions)) c!.points++ }
    // Wiederholen einer alten Etage nimmt nie eine schon erreichte weg
    s.next = Math.max(s.next ?? 0, this.floor + 1)
    this.dirty = true
  }
  /** Nach dem Sieg gehört alles, was noch am Boden liegt, schon dem Helden. */
  sweep(): void {
    if (!this.floor || !this.world.objective.done) return
    this.world.collectAll()
    const ev = this.world.events
    for (; this.seen < ev.length; this.seen++) this.apply(ev[this.seen])
  }
  /** Etage verlassen: alles einsammeln und Neues freischalten. */
  finishFloor(): void {
    this.sweep()
    this.win()
    this.unlocks()
  }
  /** Alles freischalten, was zu den geschafften Etagen gehört. Holt auch nach, was beim Schließen kurz nach dem Sieg fehlte. */
  private unlocks(): void {
    const s = this.save
    for (const [f, id] of Object.entries(FOUND_SKILLS)) if (Number(f) <= s.cleared) this.unlockSkill(id)
    for (const c of Object.values(COMPANIONS)) if (s.cleared >= c.ab && !s.companions[c.id]) {
      s.companions[c.id] = { points: 1, nodes: {}, aktiv: true }
      this.news.push({ k: 'companion', id: c.id })
    }
    for (const r of RECIPES) if (r.ab <= s.cleared && !s.recipes.includes(r.id)) { s.recipes.push(r.id); this.news.push({ k: 'rezept', id: r.id }) }
    if (s.cleared >= 10 && !s.flags.includes('endlos')) { s.flags.push('endlos'); this.news.push({ k: 'endlos', id: 'endlos' }) }
    this.refresh()
  }

  // ───────────── Etagenwahl ─────────────
  /** Alle wählbaren Etagen, aufsteigend. */
  floors(): number[] {
    const s = this.save, a = new Set<number>([1])
    for (let i = 1; i <= s.cleared; i++) a.add(i)
    a.add(this.checkpoint())
    if (s.next) a.add(s.next)
    return [...a].sort((x, y) => x - y)
  }
  /** Checkpoints: Etage 1 und 6, im Endlos-Modus alle 5 Etagen. */
  checkpoint(): number { return this.save.cleared >= 5 ? Math.floor(this.save.cleared / 5) * 5 + 1 : 1 }
  suggested(): number { return Math.max(this.save.next ?? 0, this.checkpoint()) }

  // ───────────── Schmiede ─────────────
  canPay(c: Cost): boolean { return Object.entries(c).every(([k, v]) => this.save.mats[k as MaterialId] >= v!) }
  private pay(c: Cost): boolean {
    if (!this.canPay(c)) return false
    for (const [k, v] of Object.entries(c)) this.save.mats[k as MaterialId] -= v!
    return true
  }
  owned(r: Recipe): boolean {
    const s = this.save
    return r.kind === 'skill' ? !!s.skills[r.id as SkillId] : r.kind === 'waffe' ? !!s.weapons[r.id as WeaponId] : r.kind === 'schluessel' ? s.keys.includes(r.id) : (r.id as GearId) in s.gear
  }
  craft(id: string): boolean {
    const r = RECIPES.find((q) => q.id === id), s = this.save
    if (!r || this.owned(r) || !s.recipes.includes(id) || !this.pay(r.cost)) return false
    if (r.kind === 'skill') this.unlockSkill(id as SkillId)
    else if (r.kind === 'waffe') { s.weapons[id as WeaponId] = Math.max(1, s.weapons[s.weapon] ?? 1); s.weapon = id as WeaponId; this.news.push({ k: 'waffe', id }) }
    else if (r.kind === 'schluessel') { s.keys.push(id); this.news.push({ k: 'schluessel', id }) }
    else { s.gear[id as GearId] = true; this.news.push({ k: 'ausruestung', id }) }
    this.dirty = true
    this.refresh()
    return true
  }
  skillCost(id: SkillId): Cost { return rankCost(SKILLS[id].kraft, SKILLS[id].ult, this.save.skills[id] ?? 1) }
  weaponCost(id: WeaponId): Cost { return rankCost('klinge', false, (this.save.weapons[id] ?? 1)) }
  rankSkill(id: SkillId): boolean {
    if (!this.save.skills[id] || !this.pay(this.skillCost(id))) return false
    this.save.skills[id]!++
    this.news.push({ k: 'rang', id }); this.dirty = true; this.refresh()
    return true
  }
  rankWeapon(id: WeaponId): boolean {
    if (!this.save.weapons[id] || !this.pay(this.weaponCost(id))) return false
    this.save.weapons[id]!++
    this.news.push({ k: 'rang', id }); this.dirty = true; this.refresh()
    return true
  }
  setWeapon(id: WeaponId): void { if (this.save.weapons[id]) { this.save.weapon = id; this.dirty = true; this.refresh() } }
  toggleGear(id: GearId): void { if (id in this.save.gear) { this.save.gear[id] = !this.save.gear[id]; this.dirty = true; this.refresh() } }

  // ───────────── Companions ─────────────
  companionPoints(c: CompanionId): number { const q = this.save.companions[c]; return q ? q.points - Object.keys(q.nodes).length : 0 }
  companionBlock(c: CompanionId, id: string): string | null {
    const q = this.save.companions[c], t = COMPANIONS[c].nodes.find((x) => x.id === id)
    if (!q || !t) return 'unbekannt'
    if (id in q.nodes) return 'gelernt'
    if (t.req.length && !t.req.some((r) => r in q.nodes)) return `Lerne zuerst ${t.req.map((r) => COMPANIONS[c].nodes.find((x) => x.id === r)!.name).join(' oder ')}.`
    if (this.companionPoints(c) < 1) return 'Kein Bindungspunkt frei. Schafft gemeinsam neue Etagen oder redet im Lager miteinander.'
    return null
  }
  learnCompanion(c: CompanionId, id: string): boolean {
    if (this.companionBlock(c, id)) return false
    this.save.companions[c]!.nodes[id] = true
    this.news.push({ k: 'knoten', id }); this.dirty = true; this.refresh()
    return true
  }
  toggleCompanion(c: CompanionId): void { const q = this.save.companions[c]; if (q) { q.aktiv = !q.aktiv; this.dirty = true; this.refresh() } }
  /** Nächstes ungehörtes Lagergespräch. */
  talk(c: CompanionId): (typeof LAGER)[number] | null { return this.save.companions[c] ? LAGER.find((l) => l.mit === c && l.ab <= this.save.cleared && !this.save.flags.includes(l.id)) ?? null : null }
  heard(id: string): void {
    const l = LAGER.find((q) => q.id === id)
    if (!l || this.save.flags.includes(id)) return
    this.save.flags.push(id)
    this.save.companions[l.mit]!.points++
    this.dirty = true
  }

  // ───────────── Skilltree ─────────────
  points(): number { return this.save.level - 1 - Object.keys(this.save.nodes).length }
  /** Warum ein Knoten (noch) nicht lernbar ist, sonst null. */
  nodeBlock(t: TreeNode): string | null {
    const s = this.save
    if (t.id in s.nodes) return 'gelernt'
    if (SEALED[t.branch] && !s.keys.includes(SEALED[t.branch])) return 'Versiegelt. Dafür brauchst du einen Schlüssel.'
    if (t.branch in SKILLS && !s.skills[t.branch as SkillId]) return `Dafür brauchst du die Fähigkeit ${SKILLS[t.branch as SkillId].name}.`
    if (t.req.length && !t.req.some((r) => r in s.nodes)) return `Lerne zuerst ${t.req.map((r) => NODE[r].name).join(' oder ')}.`
    if (this.points() < 1) return 'Kein Skillpunkt frei. Sammle Funken für die nächste Stufe.'
    return null
  }
  learn(id: string): boolean {
    const t = NODE[id]
    if (!t || this.nodeBlock(t)) return false
    this.save.nodes[id] = true
    this.news.push({ k: 'knoten', id })
    this.dirty = true
    this.refresh()
    return true
  }
  toggle(id: string): void { if (id in this.save.nodes) { this.save.nodes[id] = !this.save.nodes[id]; this.dirty = true; this.refresh() } }
  equip(slot: number, id: SkillId | null): void {
    const s = this.save
    if (id && !s.skills[id]) return
    const old = id ? s.slots.indexOf(id) : -1
    if (old >= 0) s.slots[old] = s.slots[slot]
    s.slots[slot] = id
    this.dirty = true
    this.refresh()
  }
  unlockSkill(id: SkillId): void {
    if (this.save.skills[id]) return
    // Neues ist sofort brauchbar: zwei Ränge unter der besten Fähigkeit
    this.save.skills[id] = Math.max(1, ...Object.values(this.save.skills).map((r) => r! - 2))
    const free = this.save.slots.indexOf(null)
    if (free >= 0) this.save.slots[free] = id
    this.news.push({ k: 'skill', id })
    this.dirty = true
    this.refresh()
  }
  /** Punkte, für die es gerade auch etwas zu lernen gibt (für Hinweise und Abzeichen). */
  openPoints(): number { const p = this.points(); return p > 0 && TREE.some((t) => !this.nodeBlock(t)) ? p : 0 }
  openBond(c: CompanionId): number { const p = this.companionPoints(c); return p > 0 && COMPANIONS[c].nodes.some((n) => !this.companionBlock(c, n.id)) ? p : 0 }
  learnable(): TreeNode[] { return TREE.filter((t) => !this.nodeBlock(t)) }
}
