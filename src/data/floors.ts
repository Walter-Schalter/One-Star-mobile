import type { EliteAffix, EnemyKind, Objective } from '../sim/types'
export type ThemeId = 'abendgarten' | 'sternwarte' | 'nacht'
export interface FloorDef {
  name: string
  kind: Objective['kind']
  text: string
  need: number
  mix: { kind: EnemyKind; w: number }[]
  alive: [number, number]
  elite: number
  /** > 1: Nachschub kommt gemächlicher (ruhiger Einstieg) */
  pace?: number
  size: [number, number]
  leaders?: { kind: EnemyKind; elite: EliteAffix }[]
  seals?: number
  /** Wächter je Siegel */
  guard?: number
  vaults: number
  boss?: EnemyKind
}
export const FLOORS: Record<number, FloorDef> = {
  1: { name: 'Das Gartentor', kind: 'horde', text: 'Besiege die Horde', need: 880, pace: 1.8, mix: [{ kind: 'huscher', w: 1 }], alive: [8, 34], elite: 0.05, size: [32, 26], vaults: 0 },
  2: { name: 'Hof der Laternen', kind: 'siegel', text: 'Zerbrich die drei Siegel', need: 3, seals: 3, guard: 130, pace: 1.3, mix: [{ kind: 'huscher', w: 12 }, { kind: 'sprenger', w: 1.2 }], alive: [14, 60], elite: 0.08, size: [38, 30], vaults: 1 },
  3: { name: 'Wandelgang', kind: 'jagd', text: 'Bring die fünf Anführer zu Fall', need: 5, leaders: [{ kind: 'schild', elite: 'riesig' }, { kind: 'werfer', elite: 'flink' }, { kind: 'huscher', elite: 'spaltend' }, { kind: 'huscher', elite: 'riesig' }, { kind: 'schild', elite: 'spaltend' }], mix: [{ kind: 'huscher', w: 12 }, { kind: 'schild', w: 1.1 }, { kind: 'werfer', w: 1.1 }, { kind: 'sprenger', w: 0.6 }], alive: [18, 70], elite: 0.1, size: [40, 30], vaults: 1 },
  4: { name: 'Hängende Gärten', kind: 'siegel', text: 'Zerbrich die vier Siegel', need: 4, seals: 4, guard: 440, mix: [{ kind: 'huscher', w: 12 }, { kind: 'schild', w: 1.1 }, { kind: 'werfer', w: 0.8 }, { kind: 'rammer', w: 0.9 }, { kind: 'sprenger', w: 1 }], alive: [22, 85], elite: 0.12, size: [40, 32], vaults: 2 },
  5: { name: 'Der ewige Garten', kind: 'boss', text: 'Besiege den Wächter', need: 1, boss: 'waechter', mix: [{ kind: 'huscher', w: 1 }], alive: [0, 0], elite: 0, size: [30, 28], vaults: 0 },
  6: { name: 'Über den Wolken', kind: 'horde', text: 'Besiege die Horde', need: 15000, mix: [{ kind: 'huscher', w: 14 }, { kind: 'rufer', w: 0.8 }, { kind: 'sprenger', w: 1.2 }, { kind: 'schild', w: 1 }], alive: [40, 165], elite: 0.14, size: [38, 30], vaults: 1 },
  7: { name: 'Saal der Linsen', kind: 'siegel', text: 'Zerbrich die vier Siegel', need: 4, seals: 4, guard: 960, mix: [{ kind: 'huscher', w: 12 }, { kind: 'rufer', w: 0.6 }, { kind: 'werfer', w: 1.4 }, { kind: 'rammer', w: 1 }, { kind: 'schild', w: 0.8 }], alive: [38, 160], elite: 0.16, size: [42, 32], vaults: 2 },
  8: { name: 'Stille Umlaufbahn', kind: 'jagd', text: 'Bring die acht Anführer zu Fall', need: 8, leaders: [{ kind: 'werfer', elite: 'riesig' }, { kind: 'huscher', elite: 'spaltend' }, { kind: 'rufer', elite: 'riesig' }, { kind: 'rammer', elite: 'brennend' }, { kind: 'werfer', elite: 'flink' }, { kind: 'schild', elite: 'riesig' }, { kind: 'huscher', elite: 'brennend' }, { kind: 'rammer', elite: 'spaltend' }], mix: [{ kind: 'huscher', w: 12 }, { kind: 'schild', w: 1.4 }, { kind: 'rammer', w: 1 }, { kind: 'rufer', w: 0.5 }, { kind: 'sprenger', w: 1.4 }], alive: [40, 165], elite: 0.18, size: [42, 32], vaults: 2 },
  9: { name: 'Die letzte Treppe', kind: 'sturm', text: 'Brich zwei Siegel und drei Anführer', need: 5, seals: 2, guard: 540, leaders: [{ kind: 'schild', elite: 'brennend' }, { kind: 'rammer', elite: 'riesig' }, { kind: 'rufer', elite: 'riesig' }], mix: [{ kind: 'huscher', w: 12 }, { kind: 'schild', w: 1 }, { kind: 'werfer', w: 1.2 }, { kind: 'rammer', w: 1 }, { kind: 'sprenger', w: 1.4 }, { kind: 'rufer', w: 0.6 }], alive: [44, 175], elite: 0.2, size: [42, 34], vaults: 1 },
  10: { name: 'Die Spitze', kind: 'boss', text: 'Stelle dich dem Wächter', need: 1, boss: 'spiegel', mix: [{ kind: 'huscher', w: 1 }], alive: [0, 0], elite: 0, size: [32, 30], vaults: 0 },
}
export const themeOf = (floor: number): ThemeId => (floor > 10 ? 'nacht' : floor > 5 ? 'sternwarte' : 'abendgarten')

/** Turmflüche: ab Etage 11 hat jede Etage einen. */
export interface Curse { id: string; name: string; text: string }
export const CURSES: Curse[] = [
  { id: 'flut', name: 'Flut', text: 'Viel mehr Gegner, aber schwächer.' },
  { id: 'riesen', name: 'Riesen', text: 'Viel mehr Elite-Gegner führen die Gruppen an.' },
  { id: 'hast', name: 'Hast', text: 'Gegner sind schneller. Du auch.' },
  { id: 'glut', name: 'Glutnacht', text: 'Überall Glutkessel.' },
  { id: 'glocken', name: 'Glockenläuten', text: 'Viele Glockenrufer schützen die Horde.' },
  { id: 'duenn', name: 'Dünne Mauern', text: 'Kaum Außenmauern. Stoß sie hinunter!' },
]
/** Etage 11 und höher aus den Bausteinen der ersten zehn. */
export function floorDef(floor: number): FloorDef & { curse?: Curse } {
  if (floor <= 10) return FLOORS[floor]
  if (floor % 5 === 0) return { ...FLOORS[floor % 10 === 0 ? 10 : 5], name: `Nacht ${floor - 10}`, text: 'Besiege den Wächter der Nacht' }
  const base = FLOORS[[6, 7, 8, 9][(floor - 11 - Math.floor((floor - 11) / 5)) % 4]]
  const curse = CURSES[(floor * 7 + 3) % CURSES.length]
  const d: FloorDef & { curse?: Curse } = { ...base, name: `Nacht ${floor - 10}`, curse, elite: Math.min(0.45, 0.2 + (floor - 10) * 0.01), alive: [40, 160] }
  // Nachts sind die Gegner zäher, dafür braucht es weniger davon
  if (d.kind === 'horde') d.need = 9000
  if (d.kind === 'jagd') { d.leaders = d.leaders!.slice(2); d.need = 6; d.text = 'Bring die sechs Anführer zu Fall' }
  if (d.guard) d.guard = Math.min(d.guard, 360)
  if (curse.id === 'flut') { d.alive = [90, 240]; if (d.kind === 'horde') d.need = 7000 }
  if (curse.id === 'riesen') d.elite = 0.8
  if (curse.id === 'glut') d.mix = [{ kind: 'huscher', w: 6 }, { kind: 'sprenger', w: 5 }, { kind: 'rammer', w: 0.8 }]
  // Rufer heilen und schützen, dafür sind alle schwächer (sim/floors.ts) und die Siegel schlechter bewacht
  if (curse.id === 'glocken' && d.guard) d.guard = 180
  if (curse.id === 'glocken') d.mix = [{ kind: 'huscher', w: 12 }, { kind: 'rufer', w: 1.8 }, { kind: 'schild', w: 1 }, { kind: 'werfer', w: 1 }]
  return d
}
