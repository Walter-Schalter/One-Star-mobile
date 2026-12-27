import type { ComboId, Element } from '../sim/types'
export const COMBOS: Record<ComboId, { name: string; desc: string; elements: [Element, Element]; /** eigener Hinweis, solange unentdeckt */ hinweis?: string }> = {
  implosionsbrand: { name: 'Implosionsbrand', desc: 'Feuer trifft einen Sog: Das ganze Knäuel geht auf einmal hoch. Je mehr Gegner darin hängen, desto stärker.', elements: ['raum', 'feuer'] },
  zersplittern: { name: 'Zersplittern', desc: 'Klingen treffen Gefrorene: dreifacher Schaden, Eissplitter fliegen in die Umstehenden.', elements: ['frost', 'klinge'] },
  thermoschock: { name: 'Thermoschock', desc: 'Feuer und Eis auf demselben Gegner: Eine Dampfexplosion verbrüht alles im Umkreis.', elements: ['feuer', 'frost'] },
  klingensturm: { name: 'Klingensturm', desc: 'Klingenwirbel in einem Sog: Der Sog wird zum Wirbelsturm aus Klingen und jagt selbst weiter.', elements: ['raum', 'klinge'] },
  mauerknall: { name: 'Mauerknall', desc: 'Schleudere Gegner gegen Mauern: Der Aufprall zerschmettert die Gegner.', elements: ['klinge', 'stein'] },
  raumfaltung: { name: 'Raumfaltung', desc: 'Phasensprung durch einen Sog: Das ganze Knäuel reist mit und zerbirst am Ziel.', elements: ['raum', 'raum'] },
  eiskern: { name: 'Eiskern', desc: 'Frostwoge trifft einen Sog: Alles im Sog gefriert und birst am Ende in Splittern.', elements: ['raum', 'frost'] },
  supernova: { name: 'Supernova', desc: 'Sonnensturz in einen Sternenschlund: Von der Etage bleibt nicht viel übrig.', hinweis: 'Noch nicht entdeckt. Lass zwei Ultimates aufeinandertreffen.', elements: ['raum', 'feuer'] },
}
