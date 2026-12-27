import type { EliteAffix, EnemyKind, MaterialId } from '../sim/types'
export interface EnemyDef {
  id: EnemyKind; name: string
  hp: number; dmg: number; speed: number; r: number
  xp: number
  /** Widerstand gegen Rückstoß, 0 = fliegt weit, 1 = steht fest */
  mass: number
  drop: MaterialId | null; dropChance: number
  text: string
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  huscher: { id: 'huscher', name: 'Huscher', hp: 54, dmg: 8, speed: 4.3, r: 0.45, xp: 1, mass: 0, drop: 'splitter', dropChance: 0.1, text: 'Kommt nie allein.' },
  schild: { id: 'schild', name: 'Torwächter', hp: 210, dmg: 15, speed: 2.5, r: 0.75, xp: 4, mass: 0.45, drop: 'klingenstahl', dropChance: 0.3, text: 'Blockt von vorn. Zieh ihn, umlauf ihn oder friere ihn ein.' },
  werfer: { id: 'werfer', name: 'Laternenpriester', hp: 90, dmg: 14, speed: 3, r: 0.55, xp: 3, mass: 0.1, drop: 'leerenstaub', dropChance: 0.3, text: 'Hält Abstand und wirft Glut auf deine Füße.' },
  rammer: { id: 'rammer', name: 'Rammbulle', hp: 300, dmg: 22, speed: 3.2, r: 0.95, xp: 5, mass: 0.6, drop: 'klingenstahl', dropChance: 0.4, text: 'Stürmt in gerader Linie. Lock ihn gegen eine Mauer.' },
  sprenger: { id: 'sprenger', name: 'Glutkessel', hp: 65, dmg: 24, speed: 5, r: 0.55, xp: 3, mass: 0, drop: 'glutkern', dropChance: 0.35, text: 'Explodiert. Auch mitten unter seinen Freunden.' },
  rufer: { id: 'rufer', name: 'Glockenrufer', hp: 190, dmg: 0, speed: 2.8, r: 0.6, xp: 6, mass: 0.2, drop: 'leerenstaub', dropChance: 0.45, text: 'Schützt andere und ruft Nachschub. Zuerst ausschalten.' },
  waechter: { id: 'waechter', name: 'Wächter', hp: 140000, dmg: 18, speed: 3, r: 2.2, xp: 150, mass: 1, drop: null, dropChance: 0, text: '' },
  spiegel: { id: 'spiegel', name: 'Wächter', hp: 55000, dmg: 17, speed: 6, r: 1.1, xp: 300, mass: 1, drop: null, dropChance: 0, text: '' },
}
export const ELITE: Record<EliteAffix, { name: string; hp: number; dmg: number; speed: number; scale: number; text: string }> = {
  riesig: { name: 'Riesig', hp: 11, dmg: 1.5, speed: 0.85, scale: 1.9, text: 'Zäh und kaum zu bewegen.' },
  brennend: { name: 'Brennend', hp: 7, dmg: 1.2, speed: 1.05, scale: 1.5, text: 'Hinterlässt eine Glutspur.' },
  flink: { name: 'Flink', hp: 5, dmg: 1.2, speed: 1.6, scale: 1.35, text: 'Rennt und schlägt viel schneller.' },
  spaltend: { name: 'Spaltend', hp: 7, dmg: 1.1, speed: 1, scale: 1.6, text: 'Zerfällt beim Tod in viele kleine.' },
}
/** Wachstum je Etage */
export const HP_GROWTH = 1.85
export const DMG_GROWTH = 1.24
/** Im Endlos-Modus wachsen die Gegner langsamer: Der Held findet dort keine neuen Fähigkeiten mehr, nur noch Stufen und Ränge. */
export const ENDLOS_HP = 1.5, ENDLOS_DMG = 1.12
export const hpAt = (floor: number): number => HP_GROWTH ** (Math.min(floor, 11) - 1) * ENDLOS_HP ** Math.max(0, floor - 11)
export const dmgAt = (floor: number): number => DMG_GROWTH ** (Math.min(floor, 11) - 1) * ENDLOS_DMG ** Math.max(0, floor - 11)
