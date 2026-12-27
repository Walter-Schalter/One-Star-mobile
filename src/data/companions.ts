import type { CompanionId } from '../sim/types'
export interface CompanionNode { id: string; name: string; text: string; req: string[] }
export interface CompanionDef { id: CompanionId; name: string; titel: string; ab: number; stil: string; wesen: string; css: string; nodes: CompanionNode[] }
const n = (id: string, name: string, text: string, req: string[] = []): CompanionNode => ({ id, name, text, req })
export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  runa: {
    id: 'runa', name: 'Runa', titel: 'Laternenträgerin', ab: 2, css: '#ffd76a',
    stil: 'Fernkampf. Schleudert Blitze aus ihrer Laterne, die von Gegner zu Gegner springen.',
    wesen: 'Frech, neugierig, redet gegen die Stille an. Sammelt Wörter für Dinge, die sie nie gesehen hat.',
    nodes: [
      n('ru1', 'Kettenlicht', 'Runas Blitze springen auf vier Gegner mehr über.'),
      n('ru2', 'Laternengeister', 'Zwei kleine Laternen kreisen um sie und schießen mit.', ['ru1']),
      n('ru3', 'Blendlicht', 'Wird es eng, blitzt ihre Laterne auf und betäubt alles um euch.', ['ru1']),
      n('ru4', 'Zündeln', 'Ihre Blitze setzen Gegner in Brand. Perfekt für deine Feuer- und Eiskombos.', ['ru2']),
      n('ru5', 'Gewitterkugel', 'Liegt ein Sog auf dem Feld, jagt sie ein ganzes Gewitter hinein.', ['ru4']),
      n('ru6', 'Warmes Licht', 'Hast du wenig Leben, stellt sie dir eine heilende Laterne vor die Füße.', ['ru3']),
      n('ru7', 'Große Laterne', 'Alle 15 Sekunden kracht eine riesige Laterne mitten in die Horde.', ['ru2']),
      n('ru8', 'Überspannung', 'Trifft sie Betäubte oder Gefrorene, entladen sie sich in alle Richtungen.', ['ru3']),
      n('ru9', 'Steh auf!', 'Geht sie zu Boden, steht sie sofort mit einem Blitzschlag wieder auf. Einmal je Etage.', ['ru6']),
      n('ru10', 'Zwei Sterne', 'Wirkst du eine Ultimate, lässt Runa gleichzeitig ein Gewitter über dem ganzen Feld los.', ['ru5', 'ru7']),
    ],
  },
  brumm: {
    id: 'brumm', name: 'Brumm', titel: 'Steinwächter außer Dienst', ab: 6, css: '#8fd0c0',
    stil: 'Nahkampf. Stellt sich in die Horde, zieht Blicke auf sich und stampft alles in den Boden.',
    wesen: 'Höflich, wörtlich, unerschütterlich. Nimmt Redensarten als Arbeitsanweisung.',
    nodes: [
      n('br1', 'Felswurf', 'Brumm wirft große Felsen in weit entfernte Gruppen.'),
      n('br2', 'Dornenstein', 'Wer Brumm schlägt, verletzt sich selbst.'),
      n('br3', 'Hinter mich', 'Bei wenig Leben bekommst du von ihm einen Steinschild.', ['br2']),
      n('br4', 'Steinstacheln', 'Aus seinem Stampfer wachsen Stacheln in alle Richtungen.', ['br1']),
      n('br5', 'Rauswurf', 'Er packt Gegner und schleudert sie weg, gern über die Turmkante.', ['br1']),
      n('br6', 'Lawine', 'Brumm rollt sich zusammen und walzt quer durch die Horde.', ['br4']),
      n('br7', 'Schwerer Gang', 'Sein Stampfer zieht Gegner zuerst heran. Eine Einladung für deine Fähigkeiten.', ['br5']),
      n('br8', 'Geröll', 'Geht er zu Boden, explodiert er und steht doppelt so schnell wieder auf.', ['br3']),
      n('br9', 'Das übernehme ich', 'Er fängt einen Teil des Schadens ab, der dich treffen würde.', ['br3']),
      n('br10', 'Berg', 'Wirkst du eine Ultimate, wächst Brumm für zehn Sekunden zu einem Riesen.', ['br6', 'br7']),
    ],
  },
}
