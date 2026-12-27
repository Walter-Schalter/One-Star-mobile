// Kurzes Tutorial: ein Hinweis nach dem anderen, jeder verschwindet, sobald man ihn befolgt hat.
import type { Session } from '../meta/session'

interface Step { id: string; text: string; /** erst zeigen, wenn … */ when(s: Session): boolean; done(s: Session): boolean }
const slot = (s: Session, id: string) => s.save.slots.indexOf(id as 'sog')
const key = (s: Session, id: string) => 'QERF'[slot(s, id)] ?? '?'
const STEPS: (Step | { id: string; text(s: Session): string; when(s: Session): boolean; done(s: Session): boolean })[] = [
  { id: 'laufen', text: '<b>W A S D</b> laufen. Dein Held schlägt ganz von allein zu.', when: () => true, done: (s) => Math.hypot(s.world.hero.x - s.world.spec.start.x, s.world.hero.z - s.world.spec.start.z) > 5 },
  { id: 'feuer', text: (s) => `<b>${key(s, 'feuerball')}</b> Feuerball. Er fliegt dorthin, wo die <b>Maus</b> zeigt.`, when: (s) => slot(s, 'feuerball') >= 0 && s.world.enemies.length > 2, done: (s) => s.world.hero.cd[slot(s, 'feuerball')] > 0 },
  { id: 'wirbel', text: (s) => `<b>${key(s, 'klingenwirbel')}</b> Klingenwirbel, am besten mitten in der Horde.`, when: (s) => slot(s, 'klingenwirbel') >= 0 && s.world.near(s.world.hero.x, s.world.hero.z, 4).length > 3, done: (s) => s.world.hero.whirl > 0 },
  { id: 'weg', text: '<b>Leertaste</b> weicht aus. Kurz bist du unverwundbar.', when: (s) => s.world.kills > 15, done: (s) => s.world.hero.dodgeT > 0 },
  { id: 'baum', text: '<b>T</b> öffnet den Skilltree. Du hast einen Punkt frei!', when: (s) => s.openPoints() > 0 && s.save.level >= 2, done: (s) => Object.keys(s.save.nodes).length > 0 },
  { id: 'sog', text: (s) => `<b>${key(s, 'sog')}</b> Sog zieht alle zusammen. Wirf dann einen Feuerball hinein!`, when: (s) => slot(s, 'sog') >= 0, done: (s) => !!s.save.combos.implosionsbrand },
  { id: 'ult', text: (s) => `<b>${key(s, 'sonnensturz')}</b> Sonnensturz. Reißt auch Mauern ein.`, when: (s) => slot(s, 'sonnensturz') >= 0 && s.world.enemies.length > 12, done: (s) => s.world.ults > 0 },
  { id: 'kammer', text: 'Rundum zugemauerte Kammern verbergen Truhen. Nur starke Skills öffnen sie.', when: (s) => s.world.chests.some((c) => !c.open && s.world.d2(c.x, c.z, s.world.hero.x, s.world.hero.z) < 90), done: (s) => s.world.walls > 3 },
  { id: 'ausgang', text: 'Der Weg ist frei. Lauf ins <b>leuchtende Tor</b>.', when: (s) => s.world.exit.open && s.floor === 1, done: (s) => s.world.left },
]
export class Tutorial {
  private cur: (typeof STEPS)[number] | null = null
  private shown = 0
  /** Hinweise, die lange unbeachtet blieben: erst kommen die anderen dran */
  private late: string[] = []
  start(_s: Session): void { this.cur = null; this.late = [] }
  hint(s: Session): string | null {
    const seen = (id: string) => s.save.flags.includes('tipp_' + id)
    if (this.cur) {
      if (s.world.time - this.shown > 0.8 && this.cur.done(s)) { s.save.flags.push('tipp_' + this.cur.id); this.cur = null }
      else if (s.world.time - this.shown > 20) { this.late.push(this.cur.id); this.cur = null }
    }
    if (!this.cur) { this.cur = STEPS.find((q) => !seen(q.id) && !this.late.includes(q.id) && q.when(s)) ?? null; this.shown = s.world.time }
    return this.cur ? (typeof this.cur.text === 'string' ? this.cur.text : this.cur.text(s)) : null
  }
}
