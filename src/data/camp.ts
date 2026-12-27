// Das Lager am Fuß des Turms: Plätze der Stationen. Zelle = 2 m, Karte 20 × 16 Zellen.
export type StationId = 'baum' | 'schmiede' | 'feuer' | 'buch' | 'tor'
export interface Station { id: StationId; x: number; z: number; r: number; name: string; tat: string }
export const CAMP_W = 20, CAMP_H = 16
export const STATIONS: Station[] = [
  { id: 'tor', x: 20, z: 8.2, r: 3.6, name: 'Turmtor', tat: 'Etage wählen' },
  { id: 'baum', x: 9.5, z: 12.5, r: 3.2, name: 'Sternenbaum', tat: 'Skillpunkte vergeben' },
  { id: 'schmiede', x: 30.5, z: 12.5, r: 3.2, name: 'Schmiede', tat: 'Herstellen und verstärken' },
  { id: 'buch', x: 31, z: 21.5, r: 2.8, name: 'Lesepult', tat: 'Kombos, Fundstücke, Zahlen' },
  { id: 'feuer', x: 13.5, z: 21.5, r: 3.4, name: 'Lagerfeuer', tat: 'Bei den Gefährten sitzen' },
]
/** Startplatz des Helden und Sitzplätze der Gefährten am Feuer (Blick zum Feuer) */
export const CAMP_START = { x: 20, z: 19.5 }
export const SEATS = { runa: { x: 11.2, z: 20.4 }, brumm: { x: 12, z: 24 } }
