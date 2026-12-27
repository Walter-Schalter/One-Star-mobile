import type { Element, SkillId } from '../sim/types'
export type Kraft = 'elemente' | 'raum' | 'klinge'
export interface SkillDef {
  id: SkillId; name: string; kraft: Kraft; element: Element; ult: boolean
  /** Abklingzeit in Sekunden */
  cd: number
  /** Schaden als Vielfaches der Grundstärke (je Treffer bzw. je Tick) */
  dmg: number
  /** Wirkradius in Metern */
  r: number
  /** Bricht die Fähigkeit schon ohne Knoten Mauern? */
  brichtWand: boolean
  kurz: string; text: string
}
export const SKILLS: Record<SkillId, SkillDef> = {
  feuerball: { id: 'feuerball', name: 'Feuerball', kraft: 'elemente', element: 'feuer', ult: false, cd: 2.2, dmg: 3.4, r: 2.1, brichtWand: false,
    kurz: 'Glühendes Geschoss, setzt Gegner in Brand.', text: 'Schleudert eine Feuerkugel zur Maus. Der Einschlag trifft alles im Umkreis und lässt es brennen.' },
  frostwoge: { id: 'frostwoge', name: 'Frostwoge', kraft: 'elemente', element: 'frost', ult: false, cd: 8.5, dmg: 1.6, r: 6.5, brichtWand: false,
    kurz: 'Eisring um dich, friert alles ein.', text: 'Eine Eiswelle rast von dir weg und friert Gegner fest. Gefrorene zersplittern unter Klingen.' },
  sonnensturz: { id: 'sonnensturz', name: 'Sonnensturz', kraft: 'elemente', element: 'feuer', ult: true, cd: 34, dmg: 24, r: 8, brichtWand: true,
    kurz: 'ULTIMATE. Eine kleine Sonne stürzt herab.', text: 'Lässt an der Maus eine Sonne einschlagen. Reißt Mauern ein und hinterlässt einen Krater voller Lava, der bleibt.' },
  sog: { id: 'sog', name: 'Sog', kraft: 'raum', element: 'raum', ult: false, cd: 8, dmg: 0.35, r: 6.2, brichtWand: false,
    kurz: 'Schwerkraftkugel, zieht alles zusammen.', text: 'Wirft einen Schwerkraftkern zur Maus, der Gegner zu einem Knäuel zusammenzieht. Grundlage vieler Kombos.' },
  phasensprung: { id: 'phasensprung', name: 'Phasensprung', kraft: 'raum', element: 'raum', ult: false, cd: 5.5, dmg: 3.2, r: 3, brichtWand: false,
    kurz: 'Springt zur Maus, Risse an Start und Ziel.', text: 'Versetzt dich zur Maus. Wo du verschwindest und auftauchst, reißt der Raum auf und trifft alles in der Nähe.' },
  sternenschlund: { id: 'sternenschlund', name: 'Sternenschlund', kraft: 'raum', element: 'raum', ult: true, cd: 40, dmg: 1.5, r: 10, brichtWand: true,
    kurz: 'ULTIMATE. Ein Loch, das alles verschlingt.', text: 'Öffnet an der Maus einen Schlund, der Gegner und Mauern verschlingt. Zurück bleibt ein Loch im Boden, in das Gegner stürzen.' },
  klingenwirbel: { id: 'klingenwirbel', name: 'Klingenwirbel', kraft: 'klinge', element: 'klinge', ult: false, cd: 6.5, dmg: 0.85, r: 3.4, brichtWand: false,
    kurz: 'Du wirst zum Wirbel aus Klingen.', text: 'Du drehst dich mit ausgestreckter Waffe und kannst dabei laufen. Trifft alles um dich sehr schnell.' },
  donnerstoss: { id: 'donnerstoss', name: 'Donnerstoß', kraft: 'klinge', element: 'klinge', ult: false, cd: 5.5, dmg: 4.2, r: 2.6, brichtWand: false,
    kurz: 'Rammt Gegner vor dir her.', text: 'Stürmt zur Maus und schiebt alles vor dir her. Gegner, die gegen Mauern krachen, nehmen gewaltigen Schaden.' },
  himmelsschnitt: { id: 'himmelsschnitt', name: 'Himmelsschnitt', kraft: 'klinge', element: 'klinge', ult: true, cd: 36, dmg: 28, r: 2.2, brichtWand: true,
    kurz: 'ULTIMATE. Ein Schnitt durch die ganze Etage.', text: 'Zerteilt die Etage in Blickrichtung, samt Mauern. Zurück bleibt ein glühender Riss, der jeden verbrennt, der ihn überquert.' },
}
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[]
/** Schaden je Rang (multiplikativ) und sichtbare Größe je Rang. */
export const RANK_DMG = 1.35
export const rankSize = (rank: number) => 1 + Math.min(0.9, 0.05 * (rank - 1))
/** Knoten, mit denen eine Fähigkeit Mauern bricht (zusätzlich zu den Ultimates). */
export const WALL_NODES = ['fb3', 'sg2', 'ph4', 'kw4', 'ds1'] as const
