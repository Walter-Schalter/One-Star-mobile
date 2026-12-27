import type { GearId, MaterialId, SkillId, WeaponId } from '../sim/types'
import type { KeyId } from './tree'

export const MATERIALS: Record<MaterialId, { name: string; text: string; quelle: string; css: string }> = {
  splitter: { name: 'Turmsplitter', text: 'Warm wie ein Stein in der Abendsonne.', quelle: 'Alle Gegner, Geheimkammern, gebrochene Siegel', css: '#e9b978' },
  glutkern: { name: 'Glutkern', text: 'Glimmt weiter, auch ohne Luft.', quelle: 'Glutkessel, brennende Elite, Geheimkammern', css: '#ff8a3d' },
  leerenstaub: { name: 'Leerenstaub', text: 'Rieselt nach oben, wenn man nicht hinsieht.', quelle: 'Laternenpriester, Glockenrufer, Geheimkammern', css: '#b58bff' },
  klingenstahl: { name: 'Klingenstahl', text: 'Summt leise, wenn Gefahr naht.', quelle: 'Torwächter, Rammbullen, Geheimkammern', css: '#bfd6e6' },
  waechterherz: { name: 'Wächterherz', text: 'Schlägt noch. Sehr langsam.', quelle: 'Elite-Gegner mit Krone, Siegel, Bosse, Geheimkammern', css: '#ff5d7a' },
}
export const GEAR: Record<GearId, { name: string; platz: string; text: string }> = {
  glutmantel: { name: 'Glutmantel', platz: 'Umhang', text: 'Beim Ausweichen ziehst du eine Spur aus Feuer hinter dir her.' },
  rissstiefel: { name: 'Rissstiefel', platz: 'Stiefel', text: 'Weichst du durch Gegner aus, reißt du sie mit dir. Perfekt, um sie zu einem Knäuel zu sammeln.' },
  echohandschuhe: { name: 'Echohandschuhe', platz: 'Handschuhe', text: 'Jede vierte Fähigkeit geschieht kurz darauf noch einmal.' },
  turmherz: { name: 'Turmherz', platz: 'Amulett', text: 'Einmal je Etage überlebst du einen tödlichen Treffer. Die Wucht schleudert alles von dir weg.' },
}
export const KEYS: Record<KeyId, { name: string; ast: string; text: string }> = {
  schluessel_glut: { name: 'Glutschlüssel', ast: 'phoenix', text: 'Öffnet den Ast Phönix: Wiedergeburt, Flammengeister, Weltenbrand.' },
  schluessel_leere: { name: 'Leerenschlüssel', ast: 'leere', text: 'Öffnet den Ast Leerenwandler: Echos, einbrechender Boden, kreisende Monde.' },
  schluessel_stahl: { name: 'Stahlschlüssel', ast: 'schwertgeist', text: 'Öffnet den Ast Schwertgeist: Geisterklingen, Klingenregen, Riesengestalt.' },
}

export type RecipeKind = 'skill' | 'waffe' | 'ausruestung' | 'schluessel'
export type Cost = Partial<Record<MaterialId, number>>
export interface Recipe { id: string; kind: RecipeKind; /** ab dieser geschafften Etage bekannt */ ab: number; cost: Cost }
export const RECIPES: Recipe[] = [
  { id: 'frostwoge' satisfies SkillId, kind: 'skill', ab: 2, cost: { splitter: 40, glutkern: 6 } },
  { id: 'sturmdolche' satisfies WeaponId, kind: 'waffe', ab: 2, cost: { splitter: 45, klingenstahl: 8 } },
  { id: 'donnerstoss' satisfies SkillId, kind: 'skill', ab: 3, cost: { splitter: 50, klingenstahl: 12 } },
  { id: 'glutmantel' satisfies GearId, kind: 'ausruestung', ab: 3, cost: { splitter: 45, glutkern: 14, waechterherz: 3 } },
  { id: 'turmhammer' satisfies WeaponId, kind: 'waffe', ab: 3, cost: { splitter: 70, klingenstahl: 16, waechterherz: 4 } },
  { id: 'phasensprung' satisfies SkillId, kind: 'skill', ab: 4, cost: { splitter: 60, leerenstaub: 16 } },
  { id: 'rissstiefel' satisfies GearId, kind: 'ausruestung', ab: 4, cost: { splitter: 60, leerenstaub: 14, waechterherz: 4 } },
  { id: 'schluessel_glut' satisfies KeyId, kind: 'schluessel', ab: 4, cost: { splitter: 100, glutkern: 28, waechterherz: 8 } },
  { id: 'sternbogen' satisfies WeaponId, kind: 'waffe', ab: 5, cost: { splitter: 90, leerenstaub: 18, klingenstahl: 16, waechterherz: 6 } },
  { id: 'himmelsschnitt' satisfies SkillId, kind: 'skill', ab: 5, cost: { splitter: 110, klingenstahl: 28, waechterherz: 10 } },
  { id: 'echohandschuhe' satisfies GearId, kind: 'ausruestung', ab: 6, cost: { splitter: 110, leerenstaub: 24, waechterherz: 9 } },
  { id: 'sternenschlund' satisfies SkillId, kind: 'skill', ab: 7, cost: { splitter: 140, leerenstaub: 40, waechterherz: 14 } },
  { id: 'schluessel_leere' satisfies KeyId, kind: 'schluessel', ab: 7, cost: { splitter: 150, leerenstaub: 44, waechterherz: 14 } },
  { id: 'kettensichel' satisfies WeaponId, kind: 'waffe', ab: 8, cost: { splitter: 170, klingenstahl: 44, waechterherz: 14 } },
  { id: 'turmherz' satisfies GearId, kind: 'ausruestung', ab: 8, cost: { splitter: 170, glutkern: 26, leerenstaub: 26, klingenstahl: 26, waechterherz: 18 } },
  { id: 'schluessel_stahl' satisfies KeyId, kind: 'schluessel', ab: 9, cost: { splitter: 200, klingenstahl: 56, waechterherz: 18 } },
]
/** Fähigkeiten, die man in einer Etage findet statt sie herzustellen: Etage → Fähigkeit. */
export const FOUND_SKILLS: Record<number, SkillId> = { 1: 'sog', 2: 'sonnensturz' }

const KRAFT_MAT = { elemente: 'glutkern', raum: 'leerenstaub', klinge: 'klingenstahl' } as const
/** Kosten für den nächsten Rang. */
export function rankCost(kraft: keyof typeof KRAFT_MAT, ult: boolean, rank: number): Cost {
  const k = Math.pow(1.42, rank - 1)
  const c: Cost = { splitter: Math.round(16 * k), [KRAFT_MAT[kraft]]: Math.round(4 * k) }
  if (ult || rank >= 4) c.waechterherz = Math.max(1, Math.round((ult ? 2 : 1) * Math.pow(1.42, rank - (ult ? 1 : 4))))
  return c
}
