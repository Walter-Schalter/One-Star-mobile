import type { Build } from '../sim/types'
/** Fester Held für den ersten Raum und für Tests. */
export function testBuild(over: Partial<Build> = {}): Build {
  return {
    level: 1, power: 10, maxHp: 100, speed: 7.4, crit: 0.08, critMult: 2, haste: 0,
    slots: ['feuerball', 'klingenwirbel', 'sog', 'sonnensturz'], ranks: {}, weapon: 'startklinge', weaponRank: 1,
    gear: new Set(), nodes: new Set(), companions: [], ...over,
  }
}
