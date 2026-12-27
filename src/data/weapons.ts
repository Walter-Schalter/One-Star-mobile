import type { WeaponId } from '../sim/types'
export interface WeaponDef {
  id: WeaponId; name: string
  /** Sekunden zwischen Schlägen */
  cd: number
  dmg: number; r: number
  /** Öffnungswinkel des Schlags (rad) */
  arc: number
  knock: number
  text: string; stil: string
}
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  startklinge: { id: 'startklinge', name: 'Schartige Klinge', cd: 0.42, dmg: 1, r: 2.8, arc: 2.3, knock: 3, stil: 'Ausgewogen', text: 'Drei Schläge, der dritte ist weit und stark.' },
  sturmdolche: { id: 'sturmdolche', name: 'Sturmdolche', cd: 0.17, dmg: 0.62, r: 2.5, arc: 1.9, knock: 1, stil: 'Rasend schnell', text: 'Hagel aus Stichen. Jeder fünfte Schlag wirft einen Fächer fliegender Klingen.' },
  turmhammer: { id: 'turmhammer', name: 'Turmhammer', cd: 0.95, dmg: 3.6, r: 3.6, arc: 6.3, knock: 13, stil: 'Langsam und gewaltig', text: 'Schmettert Gegner davon. Jeder dritte Hieb jagt eine Druckwelle über den Boden.' },
  sternbogen: { id: 'sternbogen', name: 'Sternbogen', cd: 0.46, dmg: 1.15, r: 13, arc: 0.3, knock: 2, stil: 'Fernkampf', text: 'Drei Lichtpfeile, die Reihen durchschlagen. Jeder sechste Schuss lässt Sterne regnen.' },
  kettensichel: { id: 'kettensichel', name: 'Kettensichel', cd: 0.72, dmg: 1.7, r: 5, arc: 6.3, knock: -9, stil: 'Weiter Kreis', text: 'Schwingt rundum und reißt Gegner zu dir heran, direkt in deine Fähigkeiten.' },
}
