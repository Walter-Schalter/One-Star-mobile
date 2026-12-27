import { describe, expect, it } from 'vitest'
import { BACKUP, BROKEN, KEY, SaveStore, newSave, parse, serialize } from '../src/meta/save'

class Mem {
  m = new Map<string, string>()
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
  removeItem(k: string) { this.m.delete(k) }
}
const sample = () => { const s = newSave(1); s.level = 7; s.nodes = { fb1: true, fb2: false }; s.mats.splitter = 42; s.cleared = 3; s.next = 4; return s }

describe('Spielstand', () => {
  it('Speichern und Laden ergibt dasselbe', () => {
    const r = parse(serialize(sample()))
    expect(r.ok && r.save).toEqual(sample())
  })
  it('kaputter Stand: Sicherung wird geladen, Original bleibt liegen', () => {
    const st = new Mem(), a = new SaveStore(st)
    a.write(sample(), 1e6)
    const s2 = sample(); s2.level = 9
    a.write(s2, 2e6)
    const half = st.getItem(KEY)!.slice(0, 80)
    st.setItem(KEY, half)
    const r = new SaveStore(st).load(5e6)
    expect(r.status).toBe('sicherung')
    expect(r.save.level).toBe(7)
    expect([...st.m.entries()].some(([k, v]) => k.startsWith(BROKEN) && v === half)).toBe(true)
  })
  it('alles kaputt: nichts wird überschrieben, bis der Spieler entscheidet', () => {
    const st = new Mem()
    st.setItem(KEY, '{kaputt'); st.setItem(BACKUP, 'auch kaputt')
    const s = new SaveStore(st), r = s.load()
    expect(r.status).toBe('defekt')
    expect(s.write(newSave())).toBe(false)
    expect(st.getItem(KEY)).toBe('{kaputt')
    s.unlock()
    expect(s.write(newSave())).toBe(true)
    expect([...st.m.values()]).toContain('{kaputt')
  })
  it('zwei offene Fenster: das ältere überschreibt den neueren Stand nie', () => {
    const st = new Mem(), a = new SaveStore(st), b = new SaveStore(st)
    a.load(); b.load()
    const neu = sample(); neu.level = 9
    expect(b.write(neu)).toBe(true)
    expect(a.write(sample())).toBe(false)
    expect(a.foreign).toBe(true)
    const r = parse(st.getItem(KEY)!)
    expect(r.ok && r.save.level).toBe(9)
  })
  it('manipulierte Daten fallen über die Prüfsumme auf', () => {
    expect(parse(serialize(sample()).replace('\\"level\\":7', '\\"level\\":9')).ok).toBe(false)
  })
  it('Stand aus neuerer Version wird nicht angefasst', () => {
    const st = new Mem(), neu = JSON.stringify({ spiel: 'turmbrecher', version: 99, summe: 'x', daten: '{}' })
    st.setItem(KEY, neu)
    const s = new SaveStore(st), r = s.load()
    expect(r).toMatchObject({ status: 'defekt', grund: 'zuNeu' })
    s.write(newSave())
    expect(st.getItem(KEY)).toBe(neu)
  })
  it('voller oder gesperrter Speicher wirft keinen Fehler', () => {
    const s = new SaveStore({ getItem: () => null, setItem: () => { throw new Error('voll') }, removeItem: () => {} })
    expect(s.load().status).toBe('neu')
    expect(s.write(newSave())).toBe(false)
    expect(s.failed).toBe(true)
  })
  it('Freigeschaltetes bleibt auch bei älteren Ständen ohne neue Felder erhalten', () => {
    const alt: any = sample(); delete alt.recipes; delete alt.flags; delete alt.companions; alt.skills = { feuerball: 3, klingenwirbel: 1, sog: 2, sonnensturz: 1, frostwoge: 1 }
    const r = parse(serialize(alt))
    expect(r.ok && r.save.skills).toEqual(alt.skills)
    expect(r.ok && r.save.companions).toEqual({})
  })
})
