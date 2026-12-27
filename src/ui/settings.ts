import type { Quality } from '../render/quality'

export interface Settings {
  quality: Quality | 'auto'
  /** Lautstärken 0..1 */
  master: number
  sfx: number
  musik: number
  /** Stärke des Kamerawackelns 0..1 */
  shake: number
  /** Schadenszahlen zeigen */
  zahlen: boolean
  vollbild: boolean
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  quality: 'auto', master: 0.8, sfx: 0.8, musik: 0.6, shake: 0.8, zahlen: true, vollbild: false,
}
