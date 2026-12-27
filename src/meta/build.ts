import type { Build, CompanionId, GearId } from '../sim/types'
import { RANK_DMG } from '../data/skills'
import type { Save } from './save'

export const BASE_POWER = 10
/** Grundwerte des Helden aus Stufe und Knoten. */
export function computeBuild(s: Save): Build {
  const nodes = new Set(Object.keys(s.nodes).filter((k) => s.nodes[k]))
  const l = s.level - 1
  return {
    level: s.level,
    power: BASE_POWER * Math.pow(1.075, l) * (nodes.has('kp5') ? 1.2 : 1),
    maxHp: 100 * Math.pow(1.055, l) * (nodes.has('kp5') ? 1.3 : 1),
    speed: 7.4, crit: 0.08 + Math.min(0.12, l * 0.003), critMult: 2, haste: Math.min(0.3, l * 0.006),
    slots: s.slots.slice(), ranks: { ...s.skills }, weapon: s.weapon, weaponRank: s.weapons[s.weapon] ?? 1,
    gear: new Set((Object.keys(s.gear) as GearId[]).filter((g) => s.gear[g])), nodes,
    companions: (Object.keys(s.companions) as CompanionId[]).filter((c) => s.companions[c]!.aktiv)
      .map((id) => ({ id, nodes: new Set(Object.keys(s.companions[id]!.nodes).filter((k) => s.companions[id]!.nodes[k])), level: s.level })),
  }
}
/** Funken bis zur nächsten Stufe. */
export const xpNeed = (level: number): number => Math.round(40 * Math.pow(level, 1.25) * Math.pow(1.11, level - 1))
export { RANK_DMG }

/** Fester Held für den ersten Raum und für Tests. */
export function testBuild(over: Partial<Build> = {}): Build {
  return {
    level: 1, power: BASE_POWER, maxHp: 100, speed: 7.4, crit: 0.08, critMult: 2, haste: 0,
    slots: ['feuerball', 'klingenwirbel', 'sog', 'sonnensturz'], ranks: {}, weapon: 'startklinge', weaponRank: 1,
    gear: new Set(), nodes: new Set(), companions: [], ...over,
  }
}
