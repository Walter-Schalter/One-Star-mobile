// Simulierter Spieler für ganze Aufstiege: spielt Etagen, gibt Punkte und Materialien aus wie ein normaler Mensch.
import { COMPANIONS } from '../data/companions'
import { RECIPES } from '../data/items'
import { SKILLS } from '../data/skills'
import { NODE, TREE } from '../data/tree'
import { newSave, parse, serialize, type Save } from '../meta/save'
import { Session, type News } from '../meta/session'
import type { CompanionId, SkillId, WeaponId } from '../sim/types'
import { DT } from '../sim/world'
import { makeBot, think } from './bot'

/** Grobe Vorliebe beim Lernen; der Rest folgt nach Verfügbarkeit. */
const WISH = ['fb1', 'kp1', 'fb2', 'kw1', 'sg1', 'kp4', 'fb5', 'so1', 'kw3', 'kp5', 'fb3', 'sg2', 'px1', 'px2', 'px3', 'fr1', 'kw2', 'kp3', 'fb6', 'lw1', 'lw2', 'so2', 'sg4', 'lw3', 'kw5', 'kp6', 'sw1', 'sw2', 'sw3', 'ds1', 'ph1', 'fr3']

/** Gibt alles Sinnvolle aus. Liefert, was neu dazukam. */
export function spend(s: Session): void {
  const v = s.save
  for (let guard = 0; guard < 300; guard++) {
    if (s.points() < 1) break
    const can = s.learnable()
    if (!can.length) break
    const w = WISH.map((id) => NODE[id]).find((t) => t && can.includes(t)) ?? can.find((t) => v.slots.includes(t.branch as SkillId)) ?? can[0]
    if (!s.learn(w.id)) break
  }
  for (const r of RECIPES) if (v.recipes.includes(r.id)) s.craft(r.id)
  // Ränge erst, wenn kein bezahlbares Rezept wartet: ein offenes Rezept darf angespart werden
  const open = RECIPES.filter((r) => v.recipes.includes(r.id) && !s.owned(r))
  for (let guard = 0; guard < 200; guard++) {
    const keep = open.length ? open[0].cost : {}
    const spare = (c: Partial<Record<string, number>>) => Object.entries(c).every(([k, n]) => v.mats[k as 'splitter'] - n! >= (keep[k as 'splitter'] ?? 0) * 0.6)
    const opts: { cost: number; go: () => boolean }[] = []
    for (const id of v.slots) if (id && spare(s.skillCost(id))) opts.push({ cost: s.skillCost(id).splitter! * (SKILLS[id].ult ? 1.3 : 1), go: () => s.rankSkill(id) })
    if (spare(s.weaponCost(v.weapon))) opts.push({ cost: s.weaponCost(v.weapon).splitter! * 0.8, go: () => s.rankWeapon(v.weapon) })
    opts.sort((a, b) => a.cost - b.cost)
    if (!opts.length || !opts[0].go()) break
  }
  for (const c of Object.keys(v.companions) as CompanionId[]) {
    for (let t = s.talk(c); t; t = s.talk(c)) s.heard(t.id)
    for (const n of COMPANIONS[c].nodes) while (!s.companionBlock(c, n.id) && s.learnCompanion(c, n.id));
  }
  // Belegung: zwei normale, Sog, eine Ultimate
  const ult: SkillId = v.skills.himmelsschnitt && v.skills.himmelsschnitt > (v.skills.sonnensturz ?? 0) ? 'himmelsschnitt' : 'sonnensturz'
  const want: (SkillId | null)[] = ['feuerball', 'klingenwirbel', 'sog', ult]
  want.forEach((id, i) => { if (id && v.skills[id] && v.slots[i] !== id) s.equip(i, id) })
}

export interface FloorRun { floor: number; won: boolean; time: number; kills: number; level: number; maxAlive: number; maxHit: number; hpMin: number; news: News[] }
/** Eine Etage bis zum Ende spielen (höchstens maxT Sekunden). */
export function playFloor(s: Session, floor: number, seed: number, skill = 0.5, maxT = 900): FloorRun {
  const w = s.startFloor(floor, seed)
  const bot = makeBot(skill), rnd = () => w.rng.next()
  s.news.length = 0
  let maxAlive = 0, maxHit = 0, hpMin = 1
  for (let t = 0; t < maxT / DT && !w.left && !w.hero.dead; t++) {
    s.step(think(bot, w, DT, rnd))
    if (w.enemies.length > maxAlive) maxAlive = w.enemies.length
    hpMin = Math.min(hpMin, w.hero.hp / w.build.maxHp)
    for (const e of w.events) if (e.e === 'hit' && e.dmg > maxHit) maxHit = e.dmg
    // Punkte sofort vergeben, wie man es in der Pause täte
    if (t % 600 === 0 && s.points() > 0) for (let i = 0; i < 9 && s.points() > 0; i++) { const can = s.learnable(); const q = WISH.map((id) => NODE[id]).find((n) => n && can.includes(n)) ?? can[0]; if (!q || !s.learn(q.id)) break }
    w.events.length = 0
    s.drain([])
  }
  const won = w.objective.done
  if (won) { s.finishFloor(); s.save.flags.push('nach_' + floor) }
  return { floor, won, time: w.time, kills: w.kills, level: s.save.level, maxAlive, maxHit, hpMin, news: s.news.slice() }
}

export interface ClimbLog { runs: FloorRun[]; save: Save; time: number; deaths: number; newsTimes: number[] }
/** Ganzer Aufstieg mit Speichern und Laden zwischen allen Etagen. */
export function climb(seed: number, o: { skill?: number; to?: number; save?: Save; maxRuns?: number; onRun?: (r: FloorRun, s: Session) => void } = {}): ClimbLog {
  let s = new Session(o.save ?? newSave(0))
  const runs: FloorRun[] = [], newsTimes: number[] = []
  let time = 0, deaths = 0
  const to = o.to ?? 10
  while (s.save.cleared < to && runs.length < (o.maxRuns ?? 60)) {
    const r = playFloor(s, s.suggested(), seed + runs.length * 101, o.skill ?? 0.5)
    runs.push(r)
    s.news.length = 0
    time += r.time
    if (!r.won) deaths++
    spend(s)
    for (const n of [...r.news, ...s.news]) if (n.k !== 'stufe' && n.k !== 'rang') newsTimes.push(time)
    o.onRun?.(r, s)
    // Speichern und Laden wie im echten Spiel
    const back = parse(serialize(s.save))
    if (!back.ok) throw new Error('Spielstand ließ sich nicht laden')
    s = new Session(back.save)
  }
  return { runs, save: s.save, time, deaths, newsTimes }
}
export const ALL_NODES = TREE.length
export type { WeaponId }
