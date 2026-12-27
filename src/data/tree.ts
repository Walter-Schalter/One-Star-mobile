import type { SkillId } from '../sim/types'
/** Ast: eine Fähigkeit, der Körper oder ein versiegelter Ast. */
export type BranchId = SkillId | 'koerper' | 'phoenix' | 'leere' | 'schwertgeist'
export type KeyId = 'schluessel_glut' | 'schluessel_leere' | 'schluessel_stahl'
export interface TreeNode {
  id: string; branch: BranchId; name: string; text: string
  /** einer dieser Knoten muss gelernt sein (leer = Anfang des Asts) */
  req: string[]
  /** false = reine Zahlen */
  verhalten: boolean
}
const n = (id: string, branch: BranchId, name: string, text: string, req: string[] = [], verhalten = true): TreeNode => ({ id, branch, name, text, req, verhalten })
export const TREE: TreeNode[] = [
  // Elemente
  n('fb1', 'feuerball', 'Zündkern', 'Der Feuerball explodiert beim Einschlag in einem großen Feuerkreis.'),
  n('fb2', 'feuerball', 'Feuersog', 'Kurz vor der Explosion reißt der Feuerball alle Gegner in seine Mitte.', ['fb1']),
  n('fb3', 'feuerball', 'Mauersprenger', 'Die Explosion sprengt Mauern und Säulen.', ['fb2']),
  n('fb4', 'feuerball', 'Glutregen', 'Brennende Trümmer fliegen in alle Richtungen und setzen den Boden in Brand.', ['fb3']),
  n('fb5', 'feuerball', 'Dreigestirn', 'Du wirfst drei Feuerbälle auf einmal.', ['fb1']),
  n('fb6', 'feuerball', 'Kettenbrand', 'Brennende Gegner explodieren, wenn sie sterben, und stecken die nächsten an.', ['fb5']),
  n('fr1', 'frostwoge', 'Eissplitter', 'Gefrorene zerspringen beim Tod in scharfe Splitter.'),
  n('fr2', 'frostwoge', 'Eisbahn', 'Der Boden bleibt vereist: Gegner rutschen weit, du wirst schneller.', ['fr1']),
  n('fr3', 'frostwoge', 'Nachhall', 'Aus Gefrorenen brechen eigene kleine Frostwellen hervor.', ['fr1']),
  n('fr4', 'frostwoge', 'Eiskegeln', 'Weggestoßene Gefrorene schlittern in andere Gegner und reißen sie um.', ['fr2']),
  n('fr5', 'frostwoge', 'Winterherz', 'Frierst du 12 oder mehr ein, bekommst du einen Eisschild und die halbe Abklingzeit zurück.', ['fr3']),
  n('so1', 'sonnensturz', 'Dreifacher Untergang', 'Zwei weitere Sonnen schlagen neben der ersten ein.'),
  n('so2', 'sonnensturz', 'Lavasee', 'Der Krater wächst langsam zu einem See aus Lava.', ['so1']),
  n('so3', 'sonnensturz', 'Vulkan', 'Der Krater schleudert von selbst Feuerbälle auf Gegner.', ['so1']),
  // Raum
  n('sg1', 'sog', 'Kollaps', 'Am Ende stürzt der Sog in sich zusammen. Je voller, desto härter der Knall.'),
  n('sg2', 'sog', 'Trümmerring', 'Der Sog reißt Mauern heraus. Die Brocken kreisen und zermalmen Gegner.', ['sg1']),
  n('sg3', 'sog', 'Leine', 'Der Sog folgt deiner Maus.', ['sg1']),
  n('sg4', 'sog', 'Zwillingssog', 'Du wirfst zwei Kerne, die sich anziehen und zu einem riesigen verschmelzen.', ['sg3']),
  n('sg5', 'sog', 'Fundgrube', 'Der Sog reißt auch Beute los, sie fliegt zu dir. Wer darin stirbt, lässt mehr Materialien fallen.', ['sg2']),
  n('ph1', 'phasensprung', 'Risslinie', 'Zwischen Start und Ziel bleibt ein Riss, der alles zerschneidet.'),
  n('ph2', 'phasensprung', 'Doppelsprung', 'Nach einem Sprung kannst du sofort ein zweites Mal springen.', ['ph1']),
  n('ph3', 'phasensprung', 'Nachbild', 'Am Start bleibt ein Abbild, das Gegner anlockt und dann zerbirst.', ['ph1']),
  n('ph4', 'phasensprung', 'Wandgänger', 'Du springst durch Mauern und sprengst sie dabei.', ['ph2']),
  n('ph5', 'phasensprung', 'Zeitbruch', 'Nach jedem Sprung läuft die Zeit für Gegner kurz in Zeitlupe.', ['ph3']),
  n('ss1', 'sternenschlund', 'Heißhunger', 'Mit jedem Opfer wird der Schlund größer.'),
  n('ss2', 'sternenschlund', 'Jäger', 'Der Schlund wandert von selbst auf Gegner zu.', ['ss1']),
  n('ss3', 'sternenschlund', 'Auswurf', 'Am Ende speit der Schlund alles als Klingensturm in alle Richtungen.', ['ss1']),
  // Klinge
  n('kw1', 'klingenwirbel', 'Blutrausch', 'Jeder besiegte Gegner verlängert den Wirbel.'),
  n('kw2', 'klingenwirbel', 'Fliegende Klingen', 'Aus dem Wirbel lösen sich Klingen und fliegen davon.', ['kw1']),
  n('kw3', 'klingenwirbel', 'Mahlstrom', 'Der Wirbel zieht Gegner zu dir heran.', ['kw1']),
  n('kw4', 'klingenwirbel', 'Mauerfräse', 'Der Wirbel frisst sich durch Mauern.', ['kw3']),
  n('kw5', 'klingenwirbel', 'Letzter Hieb', 'Am Ende schleudert eine gewaltige Welle alles davon.', ['kw2']),
  n('ds1', 'donnerstoss', 'Wandknall', 'Wer gegen eine Mauer kracht, durchbricht sie und explodiert.'),
  n('ds2', 'donnerstoss', 'Donnerkeil', 'Beim Aufprall springen Blitze von Gegner zu Gegner.', ['ds1']),
  n('ds3', 'donnerstoss', 'Nachsetzen', 'Besiegst du mindestens drei, kannst du sofort erneut zustoßen.', ['ds2']),
  n('ds4', 'donnerstoss', 'Komet', 'Du stößt viel weiter. Je länger der Weg, desto stärker der Aufprall.', ['ds1']),
  n('ds5', 'donnerstoss', 'Erdriss', 'Hinter dir bricht der Boden auf.', ['ds4']),
  n('hs1', 'himmelsschnitt', 'Kreuzschnitt', 'Ein zweiter Schnitt kreuzt den ersten an deiner Maus.'),
  n('hs2', 'himmelsschnitt', 'Offene Wunde', 'Der Riss im Boden bricht immer wieder auf.', ['hs1']),
  n('hs3', 'himmelsschnitt', 'Tausend Schnitte', 'Danach zerteilst du überall im Raum Gegner, schneller als das Auge.', ['hs1']),
  // Körper
  n('kp1', 'koerper', 'Doppelschritt', 'Du kannst zweimal hintereinander ausweichen.'),
  n('kp2', 'koerper', 'Haarscharf', 'Weichst du im letzten Moment aus, läuft alles in Zeitlupe und deine Fähigkeiten laden schneller.', ['kp1']),
  n('kp3', 'koerper', 'Klingenschritt', 'Wer dir beim Ausweichen im Weg steht, wird zerschnitten.', ['kp1']),
  n('kp4', 'koerper', 'Beutegriff', 'Funken und Materialien fliegen dir von weit her zu.'),
  n('kp5', 'koerper', 'Turmstark', '+30 % Leben und +20 % Schaden.', ['kp4'], false),
  n('kp6', 'koerper', 'Zweiter Atem', 'Jede Kombo heilt dich.', ['kp4']),
  // Versiegelte Äste
  n('px1', 'phoenix', 'Aschegeburt', 'Einmal je Etage stehst du in einer riesigen Explosion wieder auf.'),
  n('px2', 'phoenix', 'Flammengeister', 'Feuergeister umkreisen dich und schießen von selbst.', ['px1']),
  n('px3', 'phoenix', 'Elementarsturm', 'Feuer löscht Eis nicht mehr. Jeder Thermoschock schleudert Blitze.', ['px1']),
  n('px4', 'phoenix', 'Weltenbrand', 'Feuer springt von selbst von Gegner zu Gegner.', ['px2', 'px3']),
  n('lw1', 'leere', 'Schwerelos', 'Besiegte hinterlassen manchmal kleine Schwerkraftkerne.'),
  n('lw2', 'leere', 'Echo der Leere', 'Jede dritte Fähigkeit geschieht kurz darauf noch einmal.', ['lw1']),
  n('lw3', 'leere', 'Dünner Boden', 'Wo ein Sog endet, bricht der Boden für einige Sekunden ein.', ['lw1']),
  n('lw4', 'leere', 'Monde', 'Zwei Schwerkraftkerne umkreisen dich und wirbeln Gegner herum.', ['lw2', 'lw3']),
  n('sw1', 'schwertgeist', 'Geisterklingen', 'Unsichtbare Klingen schlagen von selbst auf Gegner in deiner Nähe ein.'),
  n('sw2', 'schwertgeist', 'Avatar', 'Nach 80 Siegen wirst du für kurze Zeit zum Riesen.', ['sw1']),
  n('sw3', 'schwertgeist', 'Klingenregen', 'Jede Ultimate lässt zusätzlich Schwerter regnen.', ['sw1']),
  n('sw4', 'schwertgeist', 'Überschlag', 'Überschüssiger Schaden springt auf den nächsten Gegner über.', ['sw2', 'sw3']),
]
export const NODE: Record<string, TreeNode> = Object.fromEntries(TREE.map((t) => [t.id, t]))
export const SEALED: Record<string, KeyId> = { phoenix: 'schluessel_glut', leere: 'schluessel_leere', schwertgeist: 'schluessel_stahl' }
export const BRANCH_NAMES: Partial<Record<BranchId, string>> = { koerper: 'Körper', phoenix: 'Phönix', leere: 'Leerenwandler', schwertgeist: 'Schwertgeist' }
