// Verbindet Spielstand und Etage: Beute, Stufen, Freischaltungen. Ohne DOM, daher auch in Simulationen nutzbar.
import { TREE, NODE, SEALED, type TreeNode } from '../data/tree'
import { SKILLS } from '../data/skills'
import { computeBuild, xpNeed } from './build'
import type { Save } from './save'
import { makeFloor } from '../sim/floors'
import type { GameEvent, Input, MaterialId, SkillId } from '../sim/types'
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
    this.world = new World(grid, computeBuild(this.save), spec, seed)
    this.gains = { xp: 0, levels: 0, mats: {}, kills: 0 }
    this.seen = 0
    if (n <= this.save.cleared + 1) this.save.next = Math.max(n, this.save.next ?? 0) || n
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
        if (ev.kind === 'funke') this.addXp(ev.amount * Math.pow(1.3, this.floor - 1))
        else if (ev.kind in s.mats) { const m = ev.kind as MaterialId; s.mats[m] += ev.amount; this.gains.mats[m] = (this.gains.mats[m] ?? 0) + ev.amount }
        break
      case 'combo':
        if (!s.combos[ev.id]) { this.news.push({ k: 'kombo', id: ev.id }); this.dirty = true }
        s.combos[ev.id] = (s.combos[ev.id] ?? 0) + 1
        break
      case 'death': case 'fall': s.stats.kills++; this.gains.kills++; break
      case 'wall': s.stats.mauern++; break
      case 'hit': if (ev.dmg > s.stats.maxTreffer) s.stats.maxTreffer = ev.dmg; break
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

  /** Etage geschafft: alles einsammeln und Fortschritt festhalten. */
  finishFloor(): void {
    const s = this.save
    this.world.collectAll()
    const ev = this.world.events
    for (; this.seen < ev.length; this.seen++) this.apply(ev[this.seen])
    s.cleared = Math.max(s.cleared, this.floor)
    s.next = this.floor + 1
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
    this.save.skills[id] = 1
    const free = this.save.slots.indexOf(null)
    if (free >= 0) this.save.slots[free] = id
    this.news.push({ k: 'skill', id })
    this.dirty = true
    this.refresh()
  }
  learnable(): TreeNode[] { return TREE.filter((t) => !this.nodeBlock(t)) }
}
