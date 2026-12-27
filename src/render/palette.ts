import type { Element, SkillId, EnemyKind } from '../sim/types'
/** Farben je Kraft: kern = heller Mittelpunkt, haupt = Fläche, rand = dunkle Kontur. Magie darf > 1 leuchten (Bloom). */
export const ELEMENT_COLORS: Record<Element, { kern: number; haupt: number; rand: number; css: string }> = {
  feuer: { kern: 0xfff2b0, haupt: 0xff7a1f, rand: 0xc21d12, css: '#ff9a3d' },
  frost: { kern: 0xf2fdff, haupt: 0x6fd8ff, rand: 0x2563c9, css: '#8be4ff' },
  raum: { kern: 0xf6dcff, haupt: 0xa04dff, rand: 0x2c0f6b, css: '#c48bff' },
  klinge: { kern: 0xffffff, haupt: 0xffe9b8, rand: 0xe8455a, css: '#ffeccb' },
  blitz: { kern: 0xffffff, haupt: 0xffe14a, rand: 0xe08a00, css: '#ffe768' },
  stein: { kern: 0xfff6e0, haupt: 0xe0b070, rand: 0x7a4a24, css: '#ebc48c' },
}
export const SKILL_ELEMENT: Record<SkillId, Element> = {
  feuerball: 'feuer', frostwoge: 'frost', sonnensturz: 'feuer',
  sog: 'raum', phasensprung: 'raum', sternenschlund: 'raum',
  klingenwirbel: 'klinge', donnerstoss: 'klinge', himmelsschnitt: 'klinge',
}
/** Gegnerfarben: kalt und dunkel gegen die warme Umgebung, damit die Horde lesbar bleibt. */
export const ENEMY_COLORS: Record<EnemyKind, number> = {
  huscher: 0x3b2f63, schild: 0x2f5d73, werfer: 0x7a2f6b, rammer: 0x8f2f3a, sprenger: 0xd8541f, rufer: 0x2f8f6a,
  waechter: 0x3f6b4a, spiegel: 0x2a2450,
}
/** Feindliche Angriffe sind immer in diesem Farbton, eigene nie. */
export const HOSTILE = 0xff2d55
