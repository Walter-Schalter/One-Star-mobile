// Spielstand: Version, Prüfsumme, Sicherungskopie. Kaputtes wird nie still überschrieben.
import { NODE } from '../data/tree'
import { SKILLS } from '../data/skills'
import { WEAPONS } from '../data/weapons'
import type { ComboId, CompanionId, GearId, MaterialId, SkillId, WeaponId } from '../sim/types'

export const SAVE_VERSION = 1
export const KEY = 'turmbrecher.spielstand', BACKUP = 'turmbrecher.sicherung', BROKEN = 'turmbrecher.defekt.'

export interface CompanionSave { points: number; nodes: Record<string, boolean>; aktiv: boolean }
export interface Save {
  version: number
  erstellt: number
  /** Spielzeit in Sekunden */
  spielzeit: number
  level: number; xp: number
  /** gelernte Knoten, Wert = eingeschaltet */
  nodes: Record<string, boolean>
  /** freigeschaltete Fähigkeiten mit Rang */
  skills: Partial<Record<SkillId, number>>
  slots: (SkillId | null)[]
  mats: Record<MaterialId, number>
  weapons: Partial<Record<WeaponId, number>>
  weapon: WeaponId
  /** hergestellte Ausrüstung, Wert = angelegt */
  gear: Partial<Record<GearId, boolean>>
  keys: string[]
  companions: Partial<Record<CompanionId, CompanionSave>>
  /** höchste geschaffte Etage; nächste direkt wählbare Etage (nach einem Tod null) */
  cleared: number; next: number | null
  recipes: string[]
  combos: Partial<Record<ComboId, number>>
  /** gesehene Geschichten, Hinweise, Fundstücke */
  flags: string[]
  stats: { kills: number; tode: number; mauern: number; maxTreffer: number }
}

export function newSave(now = Date.now()): Save {
  return {
    version: SAVE_VERSION, erstellt: now, spielzeit: 0, level: 1, xp: 0, nodes: {}, skills: { feuerball: 1, klingenwirbel: 1 },
    slots: ['feuerball', 'klingenwirbel', null, null], mats: { splitter: 0, glutkern: 0, leerenstaub: 0, klingenstahl: 0, waechterherz: 0 },
    weapons: { startklinge: 1 }, weapon: 'startklinge', gear: {}, keys: [], companions: {}, cleared: 0, next: 1,
    recipes: [], combos: {}, flags: [], stats: { kills: 0, tode: 0, mauern: 0, maxTreffer: 0 },
  }
}

function sum(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}
export function serialize(s: Save): string {
  const daten = JSON.stringify(s)
  return JSON.stringify({ spiel: 'turmbrecher', version: s.version, summe: sum(daten), daten })
}

export type ParseResult = { ok: true; save: Save } | { ok: false; grund: 'kaputt' | 'zuNeu' }
export function parse(raw: string): ParseResult {
  try {
    const o = JSON.parse(raw)
    if (!o || o.spiel !== 'turmbrecher' || typeof o.daten !== 'string') return { ok: false, grund: 'kaputt' }
    if (typeof o.version !== 'number' || o.version > SAVE_VERSION) return { ok: false, grund: typeof o.version === 'number' ? 'zuNeu' : 'kaputt' }
    if (sum(o.daten) !== o.summe) return { ok: false, grund: 'kaputt' }
    const save = clean(JSON.parse(o.daten))
    return save ? { ok: true, save } : { ok: false, grund: 'kaputt' }
  } catch { return { ok: false, grund: 'kaputt' } }
}

const num = (v: unknown, min: number, max = Number.MAX_VALUE) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Prüft alle Felder. Grundlegend Falsches = null, fehlende neue Felder werden ergänzt. */
function clean(d: unknown): Save | null {
  if (!obj(d) || !num(d.level, 1) || !num(d.xp, 0) || !obj(d.nodes) || !obj(d.skills) || !obj(d.mats) || !Array.isArray(d.slots)) return null
  const b = newSave(0), s = { ...b, ...d } as unknown as Save
  s.version = SAVE_VERSION
  s.level = Math.floor(s.level)
  s.nodes = Object.fromEntries(Object.entries(d.nodes).filter(([k]) => NODE[k]).map(([k, v]) => [k, v !== false]))
  s.skills = Object.fromEntries(Object.entries(d.skills).filter(([k, v]) => k in SKILLS && num(v, 1)))
  for (const k of ['feuerball', 'klingenwirbel'] as SkillId[]) s.skills[k] ??= 1
  s.slots = [0, 1, 2, 3].map((i) => { const q = (d.slots as SkillId[])[i]; return q && s.skills[q] ? q : null })
  for (const k in b.mats) { const v = (d.mats as Record<string, unknown>)[k]; s.mats = { ...s.mats, [k]: num(v, 0) ? Math.floor(v as number) : 0 } }
  s.weapons = obj(d.weapons) ? Object.fromEntries(Object.entries(d.weapons).filter(([k, v]) => k in WEAPONS && num(v, 1))) : {}
  s.weapons.startklinge ??= 1
  if (!s.weapons[s.weapon]) s.weapon = 'startklinge'
  if (!obj(s.gear)) s.gear = {}
  if (!obj(s.companions)) s.companions = {}
  for (const c of Object.values(s.companions)) if (!obj(c) || !num(c.points, 0) || !obj(c.nodes)) return null
  for (const k of ['keys', 'recipes', 'flags'] as const) s[k] = Array.isArray(s[k]) ? s[k].filter((x) => typeof x === 'string') : []
  if (!obj(s.combos)) s.combos = {}
  s.stats = { ...b.stats, ...(obj(s.stats) ? s.stats : {}) }
  if (!num(s.cleared, 0)) s.cleared = 0
  if (s.next !== null && !num(s.next, 1)) s.next = null
  if (!num(s.spielzeit, 0)) s.spielzeit = 0
  return s
}

export type LoadStatus = 'neu' | 'ok' | 'sicherung' | 'defekt'
export interface LoadResult { status: LoadStatus; save: Save; raw?: string; grund?: 'kaputt' | 'zuNeu' }

/** Speicherzugriff. Solange `locked` gesetzt ist, wird nichts geschrieben (defekter Stand, Spieler muss entscheiden). */
export class SaveStore {
  locked = false
  /** letzter Schreibfehler, für einen Hinweis im Spiel */
  failed = false
  /** Ein anderes Fenster hat inzwischen gespeichert: dieses hier darf nichts mehr überschreiben */
  foreign = false
  private lastBackup = 0
  private known: string | null = null
  constructor(private st: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {}

  load(now = Date.now()): LoadResult {
    let raw: string | null = null, back: string | null = null
    try { raw = this.st.getItem(KEY); back = this.st.getItem(BACKUP); this.known = raw } catch { this.failed = true; return { status: 'neu', save: newSave(now) } }
    if (raw === null && back === null) return { status: 'neu', save: newSave(now) }
    const a = raw !== null ? parse(raw) : null
    if (a?.ok) return { status: 'ok', save: a.save }
    // Hauptstand kaputt oder weg: Original beiseitelegen, nie überschreiben
    if (raw !== null && !this.keepBroken(raw, now)) this.locked = true
    const b = back !== null ? parse(back) : null
    if (b?.ok && !(a && !a.ok && a.grund === 'zuNeu')) return { status: 'sicherung', save: b.save, raw: raw ?? undefined }
    if (back !== null && !b?.ok && !this.keepBroken(back, now + 1)) this.locked = true
    this.locked = true
    return { status: 'defekt', save: newSave(now), raw: raw ?? back ?? undefined, grund: a && !a.ok ? a.grund : 'kaputt' }
  }
  private keepBroken(raw: string, now: number): boolean {
    try {
      for (let i = 0; i < 20; i++) { const k = BROKEN + (now + i); const v = this.st.getItem(k); if (v === raw) return true; if (v === null) { this.st.setItem(k, raw); return true } }
    } catch { /* unten */ }
    return false
  }
  /** Spieler hat entschieden (neu beginnen oder Datei geladen): ab jetzt wieder schreiben. */
  unlock(): void { this.locked = false; this.foreign = false; try { this.known = this.st.getItem(KEY) } catch { /* Schreiben meldet den Fehler */ } }

  write(s: Save, now = Date.now()): boolean {
    if (this.locked || this.foreign) return false
    try {
      const cur = this.st.getItem(KEY)
      if (cur !== this.known) { this.foreign = true; return false }
      if (cur !== null && now - this.lastBackup > 60000 && parse(cur).ok) { this.st.setItem(BACKUP, cur); this.lastBackup = now }
      const raw = serialize(s)
      this.st.setItem(KEY, raw)
      this.known = raw
      this.failed = false
      return true
    } catch { this.failed = true; return false }
  }
}
