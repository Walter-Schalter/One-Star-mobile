// ACHTUNG SPOILER: komplette Geschichte. Leon bitte nicht lesen.
import type { CompanionId } from '../sim/types'
export type Sprecher = CompanionId | 'turm' | 'du' | 'gaertner' | 'baumeister'
export interface Zeile { wer: Sprecher; t: string; wahl?: { t: string; a: Zeile[] }[] }
export interface Szene { id: string; ort?: string; zeilen: Zeile[] }
const r = (t: string): Zeile => ({ wer: 'runa', t }), b = (t: string): Zeile => ({ wer: 'brumm', t }), e = (t: string): Zeile => ({ wer: 'turm', t })
const g = (t: string): Zeile => ({ wer: 'gaertner', t }), m = (t: string): Zeile => ({ wer: 'baumeister', t })

export const SPRECHER: Record<Sprecher, string> = { runa: 'Runa', brumm: 'Brumm', turm: '', du: 'Du', gaertner: 'Der Erste Gärtner', baumeister: 'Der Baumeister' }

export const VORSPANN: string[] = [
  'Seit hundert Jahren ist Abend.',
  'Die Sonne steht eine Handbreit über dem Horizont und geht nicht unter. Seit damals ragt dort der Turm auf.',
  'Niemand weiß, wer ihn gebaut hat. Wer hinaufstieg, kam nicht zurück.',
  'Du wachst an seinem Fuß auf. In der Hand eine schartige Klinge. Im Kopf: nichts. Kein Name, kein Gestern.',
  'Nur ein einziger Gedanke, so klar, als hätte ihn dir jemand hineingelegt:',
  'Brich den Turm.',
]

/** Gespräche nach einer geschafften Etage. */
export const NACH_ETAGE: Record<number, Zeile[]> = {
  1: [
    e('Hinter dir wird es still. In die Stufen vor dir ist etwas eingeritzt.'),
    e('„Wer hier hinaufsteigt, steigt nicht zum ersten Mal.“'),
    e('Von oben leuchtet kurz eine Laterne. Dann ist sie weg.'),
  ],
  2: [
    r('Halt! Stehen bleiben! Ich habe eine Laterne und ich habe keine Angst, sie zu benutzen!'),
    r('… Moment. Du bist gar kein Tuschekerl. Du bist jemand. Hier ist nie jemand!'),
    { wer: 'runa', t: 'Ich bin Runa. Ich zünde im Turm die Laternen an. Und du?', wahl: [
      { t: 'Ich weiß es nicht.', a: [r('Oh. Na gut. Du hast gerade drei Mauern und ein Gartentor zerlegt. Ich nenne dich Turmbrecher.')] },
      { t: 'Ich breche diesen Turm.', a: [r('Sagt es und meint es auch noch. Gut! Dann heißt du ab jetzt Turmbrecher.')] },
    ] },
    r('Ich komme mit. Du machst Lärm, ich mache Licht. Bessere Aufteilung gibt es nicht.'),
  ],
  3: [
    r('Weißt du, was ich sammle? Wörter für Sachen, die ich noch nie gesehen habe.'),
    r('Schnee. Morgen. Mitternacht. Mitternacht klingt wie ein Tier, das unter dem Bett wohnt.'),
    { wer: 'runa', t: 'Hast du auch eins?', wahl: [
      { t: 'Zuhause.', a: [r('…'), r('Das nehme ich. Das kommt ganz oben auf die Liste.')] },
      { t: 'Frühstück.', a: [r('Ha! Hier ist immer Abendessen. Frühstück. Klingt verboten. Gefällt mir.')] },
    ] },
  ],
  4: [
    r('Hier war ich schon tausendmal und trotzdem noch nie. Der Turm stellt die Mauern um, wenn keiner hinsieht.'),
    r('Weiter oben ist der Gärtner. Er ist freundlich. Zu Blumen.'),
    r('Er lässt niemanden vorbei. Mich auch nicht. Er sagt immer: „Dir darf nichts geschehen, Kind.“ Dabei bin ich bestimmt hundert!'),
  ],
  5: [
    g('Halt ein … Es ist genug. Die Blüten … sie fallen. Wie schön. Ich hatte vergessen, dass sie das können.'),
    g('Du hast mich einst selbst vor dieses Tor gestellt. „Lass niemanden hinauf“, hast du gesagt. „Am wenigsten mich.“'),
    r('Was? Was meint er mit „selbst“? Turmbrecher? … He, sieh mich an.'),
    { wer: 'runa', t: 'Kennst du den Turm?', wahl: [
      { t: 'Ich erinnere mich nicht.', a: [r('Dann finden wir es heraus. Zusammen. Aber wenn du mich anlügst, brennt dein Schal.')] },
      { t: 'Vielleicht.', a: [r('Das ist die ehrlichste Antwort, die ich seit hundert Jahren gehört habe.')] },
    ] },
    r('Riechst du das? Ab hier ist die Luft dünn. Über uns liegt die Sternwarte. Da war ich noch nie.'),
  ],
  6: [
    b('Guten Abend. Ich bitte den Zustand des Flures zu entschuldigen. Er war bis eben noch einer.'),
    r('Der Stein redet. DER STEIN REDET.'),
    b('Ich bin kein Stein. Ich bin aus Stein. Das ist ein Unterschied, auf den ich Wert lege. Man nennt mich Brumm.'),
    b('Willkommen zurück, Baumei… Verzeihung. Willkommen, völlig unbekannte Person, die ich noch nie gesehen habe.'),
    { wer: 'brumm', t: 'Ich habe die Anweisung, Ihnen etwas Bestimmtes nicht zu sagen. Ich werde es also nicht sagen.', wahl: [
      { t: 'Was wirst du nicht sagen?', a: [b('Dass Sie schon einmal hier waren. Das werde ich auf keinen Fall sagen.'), r('… Er ist wundervoll. Können wir ihn behalten?')] },
      { t: 'Komm einfach mit.', a: [b('Sehr wohl. „Einfach“ ist meine Lieblingsart mitzukommen.'), r('Können wir ihn behalten? Bitte?')] },
    ] },
    b('Ich gehe voran. Falls etwas auf uns fällt, falle ich dagegen.'),
  ],
  7: [
    r('Schau dir das Fernrohr an! Man sieht die Sonne ganz nah. Da steckt … da steckt etwas drin.'),
    b('Das ist die Spitze des Turms, junge Dame.'),
    r('Die Spitze … steckt in der Sonne?'),
    b('Ein Nagel ist erst dann ein Nagel, wenn er etwas festhält.'),
    r('Darum ist immer Abend. Jemand hat den Abend angenagelt. Wer macht denn so was?'),
    b('Darüber darf ich nicht sprechen. Es ist mir noch nie so schwergefallen.'),
  ],
  8: [
    r('Ich muss dir was zeigen. Die Zeichnung von Etage 3. Der große Mensch mit dem Schal. Und das kleine Mädchen daneben.'),
    r('Sie hat eine Laterne. Und unten in der Ecke steht … da steht mein Name. In meiner Schrift. Mit falschem R.'),
    { wer: 'runa', t: 'Ich war das. Ich war krank, oder? Ich weiß noch, dass Husten wehtut. Ich habe hier nie gehustet.', wahl: [
      { t: 'Ich bin hier.', a: [r('Ja. Warst du damals auch. Ich glaube, das ist das Problem.')] },
      { t: 'Wir müssen nicht weitergehen.', a: [r('Doch. Genau das hat dieser Turm hundert Jahre lang gesagt. Doch, müssen wir.')] },
    ] },
    b('Miss Runa. Falls es hilft: Ich habe hundert Jahre lang gezählt, wie oft Sie gelacht haben. Ich bin nie unter drei am Tag gekommen.'),
    r('Am Tag. Der war gut, Brumm.'),
  ],
  9: [
    e('Auf der letzten Seite steht nur wenig. Du kennst die Schrift. Es ist deine.'),
    e('„Ich habe mir das Vergessen verordnet. Wenn ich zurückkomme, soll ich den Turm brechen, ohne zu zögern.“'),
    e('„Ich kenne mich. Ich würde zögern.“'),
    b('Nun ist es ja heraus. Guten Abend, Baumeister. Sie sehen erholt aus.'),
    { wer: 'runa', t: 'Du hast das alles für mich gebaut. Du riesiger, riesiger Dummkopf.', wahl: [
      { t: 'Es tut mir leid.', a: [r('Mir nicht. Ich hatte hundert Jahre. Aber jetzt … jetzt will ich sehen, was danach kommt.')] },
      { t: 'Ich würde es wieder tun.', a: [r('Ich weiß. Darum gehe ich da jetzt mit dir hoch. Damit du es nicht wieder tust.')] },
    ] },
    r('Oben wartet noch jemand. Ich habe sein Licht gesehen. Es ist genau wie deins.'),
  ],
  10: [
    m('Hör auf … Wenn der Turm fällt, wird es Nacht. Du weißt, was der Arzt gesagt hat. Bis zum Abend. Nur bis zum Abend!'),
    m('Ich bin der Teil von dir, der nicht loslassen konnte. Einer musste es doch bleiben.'),
    r('Du hast auf mich aufgepasst. Die ganze Zeit. Danke.'),
    r('Aber es war immer mein Abend. Und ich will wissen, wie Nacht aussieht.'),
    e('Runa hebt ihre Laterne, holt tief Luft und bläst sie aus.'),
  ],
}

export const ENDE: string[] = [
  'Zum ersten Mal seit hundert Jahren bewegt sich das Licht.',
  'Die Sonne sinkt. Sie braucht keine Minute, als hätte sie es eilig, nach so langer Zeit nach Hause zu kommen.',
  'Es wird dunkel. Und dann, einer nach dem anderen, gehen die Sterne an.',
  '„Oh“, sagt Runa. Sonst nichts. Ihr fällt zum ersten Mal kein Wort ein.',
  'Sie atmet. Sie hustet nicht. Hundert Jahre hat sie das Licht getragen. Jetzt trägt es sie.',
  'Wie lange, weiß niemand. Das weiß man nie. Genau darum fängt morgen etwas an.',
  '„Gute Nacht“, sagt Brumm und horcht den Worten nach. „Das habe ich noch nie gesagt. Es ist ausgezeichnet.“',
]
export const NACH_ENDE: Zeile[] = [
  r('Turmbrecher? Du hast den Turm doch gebrochen. Ganz oben.'),
  r('Warum geht er dann da weiter?'),
  e('Im Dunkeln siehst du es auch. Zwischen den Sternen stehen Etagen, schwarz auf schwarz. Sie waren immer da. Es war nur nie dunkel genug.'),
  b('Ein Nagel hält manchmal zwei Dinge. Eines fest. Und eines draußen.'),
  r('Dann sehen wir nach. Und morgen … MORGEN! … gibt es Frühstück.'),
]

/** Fundstücke, eines je Etage (glänzt in der Etage und zählt fürs Buch). */
export const FUNDE: Record<number, { name: string; text: string }> = {
  1: { name: 'Schartiger Splitter', text: 'Ein Stück deiner eigenen Klinge. Es steckte tief in einer Mauer auf Etage 1. Du warst noch nie hier. Oder?' },
  2: { name: 'Wandkritzelei', text: 'Striche, zu Fünfergruppen gebündelt, die ganze Mauer entlang. Darunter: „Tag 1. Tag 1. Tag 1. Tag 1.“ Die Handschrift gleicht der Gravur auf deiner Klinge.' },
  3: { name: 'Kinderzeichnung', text: 'Ein Turm, krumm wie eine Karotte. Daneben eine große Figur mit langem Schal und ein kleines Mädchen. Durch die Sonne hat jemand einen dicken Nagel gemalt.' },
  4: { name: 'Tagebuch, erste Seite', text: '„Bis zum Abend, sagte der Arzt, länger nicht. Er hat dabei auf den Boden gesehen. Gut. Dann soll es eben nicht Abend werden.“ Das letzte Wort ist durchgestrichen und neu geschrieben: „Nacht“.' },
  5: { name: 'Welke Blüte', text: 'Braun, trocken, vollkommen. Die erste verwelkte Blume seit hundert Jahren. Der Gärtner hat sie dir wie einen Schatz hingehalten.' },
  6: { name: 'Dienstanweisung', text: '„An alle Wächter. 1. Niemand kommt hinauf. 2. Besonders nicht ich. 3. Falls ich frage: Ihr kennt mich nicht. 4. Brumm, bitte üben.“' },
  7: { name: 'Sternkarte ohne Sterne', text: 'Ein leeres Blatt mit feinem Raster. Am Rand steht: „Kommt später.“ Und viel kleiner: „Hoffentlich.“' },
  8: { name: 'Fläschchen', text: 'Hustensaft, noch halb voll, Geschmack Kirsche. Auf dem Etikett: „Runa, drei Löffel vor dem Schlafen.“ Es wurde nie geschlafen.' },
  9: { name: 'Tagebuch, letzte Seite', text: '„Nichts reift hier. Niemand wird älter, auch die Fröhlichkeit nicht. Sie lacht noch immer über dieselben drei Witze. Ich habe ihr keine Zeit geschenkt. Ich habe sie ihr weggenommen.“' },
  10: { name: 'Erloschene Laterne', text: 'Noch warm. Im Glas dreht sich langsam ein einzelner Funke und hat es überhaupt nicht eilig.' },
}

/** Kurze Gespräche im Lager, der Reihe nach, frei ab der angegebenen geschafften Etage. Jedes bringt einen Bindungspunkt. */
export const LAGER: { id: string; mit: CompanionId; ab: number; titel: string; zeilen: Zeile[] }[] = [
  { id: 'lr1', mit: 'runa', ab: 2, titel: 'Feuer machen', zeilen: [r('Ich zeig dir einen Trick. Man bläst ein Feuer nicht an. Man erzählt ihm was Gutes.'), r('„Du bist sehr orange heute.“ Siehst du? Klappt immer.')] },
  { id: 'lr2', mit: 'runa', ab: 3, titel: 'Die Liste', zeilen: [r('Meine Liste hat jetzt vierzehn Wörter. „Gewitter“ ist neu. Kennst du das?'), { wer: 'runa', t: 'Ist es gefährlich?', wahl: [{ t: 'Laut, aber schön.', a: [r('Also wie du. Gut, aufgeschrieben.')] }, { t: 'Es riecht gut.', a: [r('Ein Geräusch, das riecht? Du denkst dir das aus! … Oder?')] }] }] },
  { id: 'lr3', mit: 'runa', ab: 4, titel: 'Schlafen', zeilen: [r('Schläfst du eigentlich? Ich mache nur so die Augen zu. Dann warte ich ein bisschen und mache sie wieder auf.'), r('Du träumst, oder? Du redest dabei. Du sagst immer dasselbe: „Noch nicht.“')] },
  { id: 'lr4', mit: 'runa', ab: 5, titel: 'Nach dem Garten', zeilen: [r('Der Gärtner hat mir jeden Abend eine Blume gebracht. Also, jeden … na ja. Einen sehr langen Abend.'), r('Ich bin nicht böse auf dich. Ich will nur, dass du es mir sagst, wenn es dir wieder einfällt. Auch wenn es blöd ist.')] },
  { id: 'lr5', mit: 'runa', ab: 6, titel: 'Brumm ärgern', zeilen: [r('Ich habe Brumm gesagt, er soll mal alle fünfe gerade sein lassen.'), r('Er sitzt seit einer Stunde da und drückt gegen eine Fünf, die er in den Boden geritzt hat.')] },
  { id: 'lr6', mit: 'runa', ab: 8, titel: 'Hustensaft', zeilen: [r('Kirsche. Ich erinnere mich an Kirsche. Und an jemanden, der den Löffel wie ein Schiff fahren lässt.'), r('Du hast dabei Möwengeräusche gemacht. Schlechte. Mach sie noch mal.')] },
  { id: 'lr7', mit: 'runa', ab: 9, titel: 'Vor dem Ende', zeilen: [r('Wenn es Nacht wird und ich … also falls. Dann ist das nicht deine Schuld, klar? Sprich mir nach.'), { wer: 'runa', t: '„Es ist nicht meine Schuld.“', wahl: [{ t: 'Es ist nicht meine Schuld.', a: [r('Noch mal, und diesmal so, als würdest du es glauben. … Na gut. Reicht für heute.')] }, { t: '(schweigen)', a: [r('Hab ich mir gedacht. Dann sag ich es für dich: Es ist nicht deine Schuld. Fertig. Gilt.')] }] }] },
  { id: 'lr8', mit: 'runa', ab: 10, titel: 'Der erste Morgen', zeilen: [r('Es ist hell geworden. Von der ANDEREN Seite! Hat dir das keiner gesagt? Die kommt auf der anderen Seite wieder raus!'), r('Ich habe „Morgen“ von der Liste gestrichen. Nicht weil es weg ist. Weil ich es jetzt habe.')] },
  { id: 'lb1', mit: 'brumm', ab: 6, titel: 'Vorstellung', zeilen: [b('Ich bin 412 Jahre alt, wenn man die Zeit als Steinbruch mitzählt. Ich zähle sie mit. Es war eine gute Zeit.'), b('Bewegte Teile: elf. Unbewegte: alle übrigen. Hobbys: stehen.')] },
  { id: 'lb2', mit: 'brumm', ab: 6, titel: 'Alle fünfe', zeilen: [b('Ich melde Vollzug. Die Fünf ist nun gerade. Miss Runa hat sehr gelacht. Ich vermute einen Zusammenhang.'), b('Ich habe den Fehler übrigens nach vier Minuten bemerkt. Aber sie hat so gelacht.')] },
  { id: 'lb3', mit: 'brumm', ab: 7, titel: 'Über Befehle', zeilen: [b('Man fragt mich, warum ich gegen meinesgleichen kämpfe. Ich habe nachgelesen. In meiner Anweisung steht „bewachen“. Es steht nicht da, was.'), b('Ich habe mich für Sie beide entschieden.')] },
  { id: 'lb4', mit: 'brumm', ab: 8, titel: 'Die Zählung', zeilen: [b('Miss Runa hat heute einmal gelacht. Das ist unter dem Sollwert.'), { wer: 'brumm', t: 'Kennen Sie einen Witz? Ich kenne drei. Sie kennt sie alle.', wahl: [{ t: 'Warum können Türme nicht lügen?', a: [b('Ich weiß es nicht.'), b('… Weil man bei ihnen immer hinter die Fassade sieht, wenn Sie da waren. Ich verstehe. Ha. Ich trage das vor.')] }, { t: 'Setz dich einfach zu ihr.', a: [b('Setzen. Das ist kein Witz. Aber ich glaube, Sie haben recht.')] }] }] },
  { id: 'lb5', mit: 'brumm', ab: 9, titel: 'Der Baumeister', zeilen: [b('Darf ich offen sprechen? Der alte Baumeister hat nie mit uns am Feuer gesessen. Er hatte keine Zeit. Er hatte den ganzen Abend, aber keine Zeit.'), b('Sie gefallen mir besser. Das ist keine Beleidigung. Oder doch, aber nur zur Hälfte.')] },
  { id: 'lb6', mit: 'brumm', ab: 10, titel: 'Gute Nacht', zeilen: [b('Ich habe es heute vierzig Mal gesagt. „Gute Nacht.“ Auch zu einem Busch.'), b('Man sagt es, und danach ist etwas zu Ende, und es ist trotzdem nicht schlimm. Ein bemerkenswertes Wort. Zwei Wörter. Ich zähle nach.')] },
]

/** Zurufe im Kampf. */
export const RUFE: Record<string, Partial<Record<CompanionId | 'turm' | 'boss', string[]>>> = {
  start: { runa: ['Licht an, los geht’s!', 'Wer zuerst oben ist!', 'Ich halte dir den Rücken hell.'], brumm: ['Ich gehe voran. Bitte dahinter bleiben.', 'Der Flur war aufgeräumt. War.', 'Zu Diensten.'] },
  kombo: { runa: ['Was war DAS denn?!', 'Noch mal! Noch mal!', 'Das hat bis unten geleuchtet!'], brumm: ['Beeindruckend. Und laut.', 'Ich notiere: Nicht im Weg stehen.', 'Physik. Faszinierend.'] },
  tief: { runa: ['Du blutest! Weg da!', 'Herzen! Sammel Herzen ein!', 'Nicht umfallen, ja?'], brumm: ['Darf ich vorschlagen, nicht getroffen zu werden?', 'Hinter mich, bitte.', 'Ihr Zustand ist unbefriedigend.'] },
  elite: { runa: ['Der Große da trägt eine Krone. Frech.', 'Dicker Brocken von vorn!'], brumm: ['Ein größeres Exemplar. Ich übernehme die Beine.', 'Vorsicht, gehobene Klasse.'] },
  ko: { runa: ['Bin gleich wieder … kurz … hinlegen …', 'Autsch. Laterne noch heil?'], brumm: ['Ich lege mich kurz hin. Es ist Absicht.', 'Vorübergehend Geröll.'] },
  auf: { runa: ['Da bin ich wieder! Habt ihr mich vermisst?', 'Zweite Runde!'], brumm: ['Wiederaufbau abgeschlossen.', 'Ich stehe. Meine Stärke.'] },
  wand: { runa: ['Die Tür war daneben, aber gut.', 'Durchzug!'], brumm: ['Die Wand war tragend. Offenbar nicht sehr.', 'Ich trage es ins Schadensbuch ein.'] },
  ult: { runa: ['Augen zu! Nein, auf! Das ist schön!', 'WUMMS!'], brumm: ['Ich gehe in Deckung. Ich bin Deckung.', 'Das wird man unten gehört haben.'] },
  sieg: { runa: ['Und oben sind wir. Fast.', 'Alle weg! Hallo Echo!'], brumm: ['Etage gesichert. Teile davon.', 'Erledigt. Ich fege später.'] },
  boss: { runa: ['Das ist er. Bleib in Bewegung!', 'Seine Kreise am Boden! Raus da!'], brumm: ['Ein Vorgesetzter. Wie unangenehm.', 'Ich ziehe seinen Blick auf mich.'] },
}
/** Bosse: Name, Auftritt, Zwischenrufe je Abschnitt */
export const BOSSE: Record<'waechter' | 'spiegel', { name: string; vor: Zeile[]; phase: Record<number, string> }> = {
  waechter: {
    name: 'Der Erste Gärtner',
    vor: [g('Keinen Schritt weiter. Hier verblüht nichts. Hier fällt kein Blatt. Das ist mein Versprechen.'), r('Er meint es ernst. Wenn der Boden rot wird: raus da!'), g('Du … Ich kenne deinen Schritt. Geh. Bitte. Du hast es mir selbst befohlen.')],
    phase: { 2: 'Dann werde ich dich beschneiden müssen!', 3: 'Meine Gärten! Steht auf! Steht alle auf!' },
  },
  spiegel: {
    name: 'Der Baumeister',
    vor: [m('Da bist du ja. Ich habe auf dich gewartet. Auf mich.'), r('Er hat dein Gesicht …'), m('Leg die Klinge hin. Noch ein Abend. Nur noch dieser eine. Das hast du jedes Mal gesagt.'), b('Mit Verlaub, Baumeister: nein.')],
    phase: { 2: 'Ich kenne jede deiner Bewegungen. Ich habe sie erfunden!', 3: 'Sie stirbt, wenn es Nacht wird! WILLST DU DAS?!' },
  },
}
