# Umsetzung

Stand: 27.12.2026. Noch kein Code, nur der Plan. Keine Wendungen der Geschichte.

## Empfehlung in Kürze

**Weg B: Web-App fürs Handy, feste Geschichte im Code, KI nur für freie Gespräche und Trainingsideen.** Sie kostet nach meiner Rechnung etwa **3 US-Cent pro Spielstunde** mit Claude Haiku 5.5. Zuerst bauen wir eine Probe-Folge ganz ohne KI. So merken wir früh, ob sich das Scrollen gut anfühlt, und zahlen bis dahin nichts.

## Die drei Wege

| | **A: Ohne KI** | **B: Web-App mit KI-Gespräch** ⭐ | **C: Android-App mit KI auf dem Handy** |
| --- | --- | --- | --- |
| Freies Schreiben | Nein, nur feste Antworten | Ja | Ja, aber wohl deutlich schwächer |
| Aufwand | klein: 4 Bausteine | mittel: 6 Bausteine | groß: 7 Bausteine und viel Testen |
| KI-Kosten pro Stunde | 0 | etwa 0,03 $ | 0 |
| Ohne Internet | ja | ja, dann mit festen Antworten | ja |
| iPhone | ja | ja | nein |
| Größtes Risiko | Das Wichtigste fehlt | Kleine laufende Kosten, Schlüssel muss geschützt sein | Langsam, großer Download, unsicheres Deutsch |

Dazu kommen bei jedem Weg das Schreiben der 10 Folgen (groß) und die Bilder (groß, viel Handarbeit von dir). Genaue Tage nenne ich nicht, weil es noch keinen Messwert gibt. Nach der Probe-Folge können wir den Rest ehrlich schätzen.

- **A** ist kein Umweg, sondern der erste Teil von B.
- **C** lohnt sich heute nicht. Chromes eingebaute KI läuft laut Google-Auszug nicht auf Android. [1] Ein Erfahrungsbericht mit einem kleinen Modell im Handybrowser nennt über 75 Sekunden Wartezeit bis zum ersten Wort. [2]

**Die Bausteine**

| Nr. | Baustein | Größe | A | B | C |
| --- | --- | --- | --- | --- | --- |
| 1 | Scroll-Leser mit Panels aus Ebenen | mittel | ✓ | ✓ | ✓ |
| 2 | Entscheidungen, Werte, Speichern | mittel | ✓ | ✓ | ✓ |
| 3 | Kampf in Panels, Losreißen | groß | ✓ | ✓ | ✓ |
| 4 | Training mit Vorschlägen | mittel | ✓ | ✓ | ✓ |
| 5 | Kleiner Server, der den Schlüssel versteckt | klein | | ✓ | |
| 6 | Gespräche mit Gedächtnis, Training als Freitext | groß | | ✓ | ✓ |
| 7 | App-Hülle und Modell-Download | groß | | | ✓ |
| 8 | Tempo und Hitze auf verschiedenen Handys | groß | | | ✓ |

## KI-Kosten pro Spielstunde

**Annahme (geschätzt, noch nicht gemessen):** 40 Nachrichten, 10 Trainingsideen und 4 Zusammenfassungen pro Stunde. Das sind 152.000 Tokens hinein und 23.900 heraus, inklusive Denk-Tokens. Ein Zwischenspeicher ist nicht eingerechnet, damit wird es eher billiger.

| Modell | Preis pro 1 Mio. Tokens (rein / raus) | Pro Stunde | Viel-Schreiber (doppelt) |
| --- | --- | --- | --- |
| **Claude Haiku 5.5** ⭐ | 0,10 $ / 0,50 $ [3] | **0,027 $** | 0,054 $ |
| `gpt-6-luna` | 0,10 $ / 0,50 $ [4] | 0,027 $ | 0,054 $ |
| `gemini-3.1-flash-lite` | 0,25 $ / 1,50 $ [5] | 0,074 $ | 0,148 $ |
| `gemini-3.5-flash-lite` | 0,30 $ / 2,50 $ [6] | 0,105 $ | 0,211 $ |
| Claude Sonnet 5.6 | 2 $ / 10 $ [3] | 0,543 $ | 1,086 $ |

Nur die Claude-Preise wurden auf der offiziellen Seite gelesen. Die anderen stammen aus Suchauszügen und müssen vor dem Bau geprüft werden.

### Wichtig: Die Regel „keine Kosten“

- Bei Claude kauft man mindestens 5 $ Guthaben. [3] Das reicht nach der Rechnung für etwa **180 Spielstunden**.
- Gemini hat eine Gratisstufe. Laut Auszug der Nutzungsbedingungen muss man aber die **bezahlte** Stufe nehmen, wenn man eine App für Nutzer in der EU bereitstellt. Ob das auch für eine rein private App gilt, ist unklar. [7]
- **Meine Empfehlung:** 5 $ Haiku-Guthaben ohne automatisches Nachladen. Teurer kann es dann nicht werden. Wenn du bei 0 bleiben willst, bleiben wir bei Weg A.

**Bevor wir uns festlegen:** 20 Testgespräche auf Deutsch mit Haiku. Klingen alle Figuren gleich oder hölzern, testen wir das nächste Modell. Das Modell steht an genau einer Stelle und ist austauschbar.

## Aufbau von Weg B

```
Handy (Web-App auf dem Startbildschirm)
  ├─ Geschichte, Regeln, Panels, Bilder, Spielstand  → läuft offline
  └─ Freitext ──► kleiner Server (Cloudflare Worker) ──► KI
                   versteckt den Schlüssel, zählt mit
```

- **Web-App:** kein App-Store, läuft auf Android und iPhone. HTML, CSS und JavaScript ohne großes Framework.
- **Server:** Cloudflare Workers ist laut Auszug bis 100.000 Anfragen pro Tag gratis. [8]
- **Speichern:** auf dem Handy, plus Knopf „Spielstand sichern“ als Datei. Safari kann Daten von Webseiten nach 7 Tagen ohne Nutzung löschen. Apps auf dem Startbildschirm sind laut Auszug ausgenommen. [9]
- **Sicherheit:** Das Repo ist **öffentlich**. Der KI-Schlüssel liegt nur im Server, nie im Code. Der Server verlangt ein eigenes Passwort und hat ein Tageslimit, sonst kann jeder dein Guthaben verbrauchen.
- **Privatsphäre:** Deine Nachrichten gehen an den KI-Anbieter. Das steht vor dem ersten Gespräch im Spiel.

## Wie die Gespräche funktionieren

**Die wichtigste Regel: Die KI spielt nur die Figur. Der Code bestimmt, was wahr ist.**

1. **Die Figur bekommt mit:** ihr Blatt aus [figuren.md](figuren.md), wo ihr gerade seid, was sie an diesem Punkt wissen darf, die letzten 12 Nachrichten und eine kurze Merkliste.
2. **Die KI schickt zurück:** Antwort (höchstens 2 Sätze pro Blase, höchstens 3 Blasen), Gesichtsausdruck, Vorschlag für Vertrauen und Angst, eine Sache zum Merken.
3. **Der Code prüft:** Vertrauen ändert sich pro Nachricht höchstens um 2, pro Gespräch höchstens um 8. Unbekannte Werte werden verworfen.
4. **Kein Verplappern:** Geheimnisse kommen erst in den Text an die KI, wenn sie freigeschaltet sind. Was nicht drinsteht, kann keine Figur verraten.
5. **Keine erfundenen Folgen:** Sagt Bram „Ich komme mit“, gilt das erst, wenn der Code es erlaubt. Schlüsselszenen, Tode und Etagen sind fest geschrieben.
6. **Gedächtnis:** Nach jedem Gespräch werden 1 bis 3 Merksätze gespeichert, höchstens 30 pro Figur. Tote Figuren antworten nicht mehr, man kann ihre alten Nachrichten aber lesen.
7. **Fällt die KI aus:** Es erscheinen 3 feste Antworten. Das Spiel bleibt nie stehen.

## Panels aus wiederverwendbaren Bildern

Kein Panel wird während des Spielens von einer KI gemalt. Jedes Panel ist ein **Rezept aus Ebenen**:

1. Hintergrund (Ausschnitt, Zoom, Farbstimmung)
2. Figur oder Detail
3. Effekt (Regen, Rauch, Tempolinien, Glut)
4. Licht des Auges
5. Rahmen, Sprechblasen, Geräusche als Schrift

Dasselbe Bild vom Trockendock ist morgens blau, abends dunkel, im Alarm rot und als enger Ausschnitt ein neues Panel. Farbe, Effekte, Rahmen und Schrift macht der Code.

### Bilderliste für die erste Version

| Bilder | Anzahl |
| --- | --- |
| 6 Figuren × 6 Gesichter (neutral, froh, wütend, ängstlich, traurig, typisch) | 36 |
| 6 Figuren × 2 Ganzkörper (Alltag, Kampf) | 12 |
| Hände und Gegenstände (Seil, Becher, Logbuch, Knoten …) | 8 |
| Du: Rücken, Schatten, Hände, Spiegelung, liegend | 5 |
| Hintergründe: 8 in der Basis, 5 Etagen, die Stille | 14 |
| Das Auge: zu, halb offen, offen, nah | 4 |
| Der Mensch am Handy: Daumen, Busfenster, dunkles Zimmer | 3 |
| Stumme (3) und Zöllner (2) | 5 |
| Große Einzelbilder für besondere Momente, 1 pro Folge | 10 |
| **Summe** | **97** |

Damit bauen wir etwa **10 Folgen mit je rund 40 Panels**. Weil du alles aus deiner Sicht erlebst, brauchen wir dein Gesicht nie. Das spart Bilder, und du kannst dir dich selbst vorstellen.

### Damit Wiederholung nicht auffällt

- Nie zweimal hintereinander derselbe Ausschnitt.
- Nach 3 Gesichts-Panels kommt ein Detail, ein Ort oder eine leere Fläche.
- Jede Folge hat ein großes Bild, das es nur dort gibt.
- Wichtige Gefühle zeigen wir über Hände, Gegenstände und Abstand, nicht nur über Gesichter.

### Woher die Bilder kommen

- **Kostenlos:** von Hand in der Gemini-App, wie im Bauplan vorgesehen. Das ist deine größte Handarbeit. Ein festes Tageslimit konnten wir nicht prüfen.
- **Mit Schnittstelle:** ab 0,0336 $ pro Bild [5]. 97 Bilder mit je 4 Versuchen wären etwa **13 $** einmalig. Eine Gratisstufe gibt es dafür laut Auszug nicht.
- **Ablauf:** zuerst pro Figur ein Musterblatt, danach alle weiteren Bilder mit diesem Blatt als Vorlage. Figuren vor einfarbigem Grund, der Hintergrund wird entfernt.
- Erst alles mit grauen Platzhaltern bauen, dann Bilder tauschen.
- Keine Bilder der Vorlage als Muster hochladen und ihren Titel nicht in Bildbefehlen nennen.

### Unser Stil in Worten

- Dicke, leicht raue schwarze Linien, große Schattenflächen, wenig Verläufe.
- **Unterlicht:** kaltes Blau und Türkis, nasser Stein, Moos, eine einzelne warme Lampe.
- **Pegel:** Orange und Ruß, bei Gefahr Rot und Schwarz.
- **Die Stille:** fast leere graue Flächen. Hier gibt es auch keine Geräusch-Schrift.
- **Das Auge:** einziges glattes, helles, fast digitales Element im Bild. Es soll fremd wirken.
- **Der Mensch am Handy:** schmale, blasse Zwischenpanels, nur Hände, Daumen, Busfenster, nie ein ganzes Gesicht.

### Scroll-Regeln

| Moment | Abstand (bei 800 px Bildbreite) |
| --- | --- |
| Schneller Kampf | etwa 100 px |
| Gespräch | 150 bis 300 px |
| Ortswechsel | 600 bis 1000 px, Farbe wechselt langsam |
| Enthüllung | 600 bis 800 px dunkle Fläche davor |

- Bei einer Entscheidung hält der Streifen an. Die Antworten sind groß und mit dem Daumen erreichbar.
- Nach der Wahl wächst der Streifen nach unten weiter. Hochscrollen und nachlesen geht, umentscheiden nicht.
- Für Barrierefreiheit: Schrift vergrößerbar, Bewegung abschaltbar, Losreißen auch ohne schnelles Tippen.

## Reihenfolge

| Schritt | Ergebnis | Woran wir merken, dass es gut ist |
| --- | --- | --- |
| **1. Probe-Folge** | Ankunft am Steg, 40 Panels, 3 Entscheidungen, Platzhalter | Du willst am Ende weiterscrollen |
| **2. Gesprächsprobe** | Schreiben mit Bram und Mira, Server und Schutz | Du erkennst beide ohne Namen, gemessene Kosten passen |
| **3. Kreislauf** | Basis, Training, Etage 1, Speichern | Dein Training verändert den Kampf sichtbar |
| **4. Geschichte** | Etagen 2 bis 5, Varo, Losreißen, alle Schlüsse | Zwei Durchläufe fühlen sich verschieden an |
| **5. Bilder** | 97 Bilder ersetzen Platzhalter | Figuren sehen überall gleich aus |

Nach Schritt 1 und 2 entscheiden wir neu. Macht das Lesen oder Schreiben keinen Spaß, ändern wir das, bevor mehr entsteht.

## Größte Risiken

| Risiko | Gegenmittel |
| --- | --- |
| Figuren klingen alle gleich | Eigene Sprechweisen, Beispielsätze, Test ohne Namen |
| Zu viele Verzweigungen | Wege laufen an Etagen zusammen, aber mit veränderten Szenen |
| Bilder passen nicht zueinander | Musterblätter, wenige Posen, viel Schatten |
| Zu nah an der Vorlage | Sperrliste in recherche.md, Prüfung vor Veröffentlichung |
| Preise und Regeln ändern sich | Modell an einer Stelle austauschbar, vor dem Bau neu prüfen |

## Quellen

[3] wurde gelesen, alles andere nur als Suchauszug, weil das Netzwerk die Seiten sperrt.

1. https://developer.chrome.com/docs/ai/prompt-api
2. https://wpnews.pro/news/webgpu-feature-detection-was-not-enough-to-run-small-llms-on-phones
3. https://platform.claude.com/docs/en/about-claude/pricing
4. https://developers.openai.com/api/docs/models/gpt-6-luna
5. https://ai.google.dev/gemini-api/docs/pricing
6. https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
7. https://ai.google.dev/gemini-api/terms
8. https://developers.cloudflare.com/workers/platform/limits/
9. https://webkit.org/tracking-prevention/
