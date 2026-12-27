# PLAN: Turmbrecher

Umsetzung von `BAUPLAN.md` (verbindlich). Spoilerfrei: Boss-Namen, Auflösung und Ende stehen nur in `STORY-NICHT-LESEN.md` und in den Spieldaten. Commits, `FORTSCHRITT.md`, `MORGEN-LESEN.md`, Bilder und Nachrichten nennen nur „Boss Etage 5/10“. Das gilt auch für Unteragenten.

## 1. Aufbau

| Ordner | Inhalt | Regel |
|---|---|---|
| `src/data/` | Fähigkeiten, Skillknoten, Gegner, Etagen, Waffen, Ausrüstung, Schlüssel, Materialien, Rezepte, Kombos, Companions, Texte | nur Daten, keine Logik |
| `src/sim/` | komplette Spiellogik, fester Takt 60/s, eigener Zufallsgenerator | kein Three.js, kein DOM, läuft auch in Node |
| `src/render/` | Three.js: Umgebung, Figuren, Effekte, Bildnachbearbeitung | liest den Zustand, ändert ihn nie |
| `src/ui/` | HUD und Menüs als HTML/CSS | alles Deutsch |
| `src/audio/` | Klänge und Musik mit WebAudio erzeugt | keine Dateien |
| `src/meta/` | Spielstand, Fortschritt, Berechnung des Helden aus dem Spielstand | |
| `src/bot/` | Bot-Verstand: Spielzustand rein, normale Eingaben raus | gleiche Eingaben wie ein Mensch |
| `tests/` | Vitest: Logik, Daten, Spielstand, ganze Bot-Durchläufe | |
| `e2e/` | Playwright: echter Browser, Tastatur und Maus, Screenshots, Messung | |

TypeScript, Vite, Three.js. Komplett offline, keine fremden Assets (auch keine Schriften), keine Dienste. Alle Texte Deutsch.
**Steuerung:** WASD laufen, Maus zielen, Leertaste ausweichen, Q/E/R/F Fähigkeiten, Esc Pause. Normale Schläge automatisch.
**`START.bat`:** Doppelklick installiert beim ersten Mal, baut, startet auf festem Port (sonst wäre der Spielstand scheinbar weg) und öffnet den Browser. Ohne Node.js deutscher Hinweis. Kann hier nicht unter Windows getestet werden, das wird vermerkt.

Die Logik meldet Ereignisse (Treffer, Explosion, Wandbruch, Kombo …). Grafik, Ton und HUD reagieren nur darauf. So lässt sich alles ohne Browser schnell simulieren.

## 2. Spielidee im Detail

**Ablauf:** Lager → Etage wählen → Etage (3 bis 5 Min.) → Beute-Übersicht: „Weiter hoch“ oder „Ins Lager“ → …

**Etage:** Zusammenhängende Karte aus einem Raster (Zelle 2 m) mit Kammern, Säulen und Außenmauer über dem Abgrund. Mauern brechen nur durch Ultimates und ausdrücklich markierte Fähigkeiten/Knoten (Liste in den Daten). Automatische Schläge, Waffen, Gegner und Companions brechen nie Mauern. Turmsplitter kommen vor allem von Gegnern, damit sich „Abbauen“ nicht lohnt.
- Aufgaben: *Horde* (Anzahl besiegen), *Siegel* (3 bewachte Siegel brechen), *Jagd* (3 Elite-Anführer), *Boss*. Alle Aufgaben hängen von der eigenen Stärke ab, nie von einer Wartezeit.
- Geheimkammern sind rundum zugemauert und nur mit wandbrechenden Skills erreichbar. Darin liegt eine Schatztruhe.
- Ist die Außenmauer weg, kann man Gegner vom Turm stoßen. Der Held selbst kann nicht hinunterfallen: Löcher und Risse schwebt er hinüber, den Turmrand hält eine Barriere. Beute und Zählung Gestürzter gehen an den Helden, Bosse und Anführer stürzen nicht. Test: Nach beliebigen Ultimates bleibt jedes Ziel erreichbar.
- Wer schnell tötet, bekommt sofort mehr Gegner nach. Ein starker Held rast deshalb durch alte Etagen.
- Etagen: 1 Horde, 2 Siegel, 3 Jagd, 4 Siegel mit Horde, 5 Boss, 6 Horde, 7 Siegel, 8 Jagd, 9 großer Sturm (Siegel und Jagd), 10 Boss.
- Bereich 1 (Etage 1–5): Abendgärten: warmes Abendlicht, Kirschbäume, Laternen, Wasser, Ziegeldächer. Bereich 2 (6–10): Sternwarte: über den Wolken, kühles Violett, polierter Stein, Messing, Kristalle.

**Gegner (6):** *Huscher* (Schwarm, rennt an), *Schildträger* (blockt von vorn), *Werfer* (hält Abstand, wirft mit Bodenwarnung), *Rammer* (stürmt in angekündigter Linie, betäubt sich an Wänden), *Sprenger* (zündet, reißt auch andere Gegner mit), *Rufer* (heilt, schützt, ruft Nachschub, flieht). Elite-Zusätze: *Riesig*, *Brennend*, *Flink*, *Spaltend*. Bis 300 gleichzeitig, mindestens 150 müssen flüssig laufen.

**Fähigkeiten (9), Tasten Q/E/R/F frei belegbar:**

| Kraft | Fähigkeit | Fähigkeit | Ultimate |
|---|---|---|---|
| Elemente | Feuerball | Frostwoge | Sonnensturz: Krater mit bleibender Lava |
| Raum | Sog | Phasensprung | Sternenschlund: bleibendes Loch im Boden, Gegner stürzen hinein |
| Klinge/Körper | Klingenwirbel | Donnerstoß | Himmelsschnitt: bleibender Riss quer durch den Raum |

Alle drei Ultimates reißen Wände ein. Zu Beginn: Feuerball und Klingenwirbel. Sog und Sonnensturz findet man in den ersten Etagen. Die übrigen fünf werden gecraftet. Fähigkeiten haben Ränge (Materialien): stärker und sichtbar größer.

**Kombos (8):** Implosionsbrand (Sog + Feuer), Zersplittern (Eis + Klinge), Thermoschock (Feuer + Eis), Klingensturm (Sog + Wirbel), Mauerknall (Wucht + Wand), Raumfaltung (Sog + Phasensprung), Eiskern (Sog + Frost), Supernova (Sonnensturz + Sternenschlund). Der Name erscheint groß im Bild, entdeckte Kombos landen im Kombobuch.

**Skilltree (Held, 58 Knoten, mindestens 45 davon Verhalten, per Datentest gesichert):**
- Feuerball 6: explodiert → Explosion saugt an → sprengt Mauern → Trümmer brennen weiter; dazu drei Kugeln, Kettenbrand.
- Frostwoge 5: Splitter aus Gefrorenen, Eisbahn, Nachhall-Wellen, Gefrorene als Kegel-Geschosse, Winterschild.
- Sog 5: Kollaps am Ende, Trümmerring (bricht Mauern), folgt der Maus, Zwillingssog, Fundgrube.
- Phasensprung 5: Risslinie, zwei Sprünge, explodierendes Nachbild, Wandgänger (bricht Mauern), Zeitlupe.
- Klingenwirbel 5: Töten verlängert, fliegende Klingen, zieht an, Mauerfräse (bricht Mauern), Schlusswelle.
- Donnerstoß 5: Wandknall (bricht Mauern), Kettenblitz, Nachsetzen, Kometenfaust, Erdriss.
- Je Ultimate 3 (= 9): zusätzliche Einschläge/Schnitte, wachsende und wandernde Wirkung, Nachbeben.
- Körper 6: doppeltes Ausweichen, Haarscharf-Zeitlupe, Klingenschritt, Beutering, dazu 2 Zahlenknoten.
- Versiegelt 3 × 4 (= 12): Phönix, Leerenwandler, Schwertgeist. Öffnen nur mit gecrafteten Schlüsseln.
- 1 Punkt je Heldenstufe, dauerhaft, jederzeit auch in der Pause vergebbar. Knoten können kostenlos an- und ausgeschaltet werden, gehen aber nie verloren.

**Materialien (5):** Turmsplitter (Mauern und alle Gegner), Glutkern (Elemente), Leerenstaub (Raum), Klingenstahl (Klinge), Wächterherz (Elite, Boss, Schatztruhe). Jeder Fundort steht im Menü.

**Waffen (4, automatische Schläge, dazu eine einfache Startklinge):** Sturmdolche (sehr schnell, jeder 5. Treffer Klingenfächer), Turmhammer (langsam, Druckwelle, schleudert), Sternbogen (Fernkampf, durchschlägt), Kettensichel (weiter Kreis, zieht heran). Ränge wie bei Fähigkeiten.

**Ausrüstung (4 Plätze):** Glutmantel (Ausweichen legt Feuer), Rissstiefel (Ausweichen durch Gegner reißt sie mit), Echohandschuhe (jede 4. Fähigkeit wiederholt sich), Turmherz (überlebt einmal je Etage einen tödlichen Treffer).

**Companions (2):** *Runa* (Laternenträgerin, frech, neugierig, Fernkampf mit Blitzen und Laternengeistern) und *Brumm* (alter Steinwächter, höflich, nimmt alles wörtlich, zieht Gegner auf sich, schleudert, schützt). Runa trifft man nach Etage 2, Brumm nach Etage 6. Beide kämpfen selbstständig, beide können gleichzeitig mit. Je 10 Skillknoten über Bindungspunkte, Gespräche nach jeder Etage und im Lager. Sie gehen nie dauerhaft verloren (K.o., stehen nach kurzer Zeit wieder auf).

**Stärke:** Gegner und Held wachsen beide exponentiell. Schaden startet zweistellig und erreicht im Verlauf Hunderttausende, im Endlos-Modus Milliarden (Anzeige „1,2 Mio.“). Überschüssige Stärke zeigt sich: Gegner zerplatzen, Trefferketten, größere Effekte.

**Tod:** Alles behalten. Wählbar sind immer alle geschafften Etagen und der letzte Checkpoint (1 oder 6), dieser ist nach einem Tod vorausgewählt. Die nächste ungeschaffte Etage erreicht man nach einem Tod wieder durch Weitersteigen. Endlos genauso: geschaffte Endlos-Etagen bleiben wählbar.
**Aufhören:** Freiwillig ins Lager oder mitten in der Etage schließen: nächste/aktuelle Etage bleibt direkt wählbar, alles Gesammelte bleibt.
**Speichern:** sofort bei wichtigen Funden, Stufe und Käufen, sonst alle 5 Sekunden und beim Schließen/Verbergen der Seite. Test: Neuladen mitten in der Etage.

**Verlauf (erster Aufstieg, rund 35 bis 50 Minuten plus Wiederholungen):**

| Etage | Neu (zusätzlich zu Heldenstufen, Knoten und Rängen) |
|---|---|
| 1 | Sog (Fund), erste Kombos |
| 2 | Sonnensturz (Fund), Runa, Rezepte Sturmdolche und Frostwoge |
| 3 | Rezepte Donnerstoß, Glutmantel, Turmhammer |
| 4 | Rezepte Phasensprung, Rissstiefel, Schlüssel 1 |
| 5 | Rezepte Sternbogen, Himmelsschnitt |
| 6 | Brumm, Rezept Echohandschuhe |
| 7 | Rezepte Sternenschlund, Schlüssel 2 |
| 8 | Rezepte Kettensichel, Turmherz |
| 9 | Rezept Schlüssel 3 |
| 10 | Endlos-Modus |

Erwartet rund 30 Heldenstufen nach Etage 10. Restliche Knoten, höhere Ränge und Kombos bleiben für Wiederholungen und Endlos. Die Simulation weist Schnitt und längste Lücke zwischen Neuheiten aus.

## 3. Grafik (Bauplan 2a)

Umgebung mit PBR-Materialien und Details, Figuren und Gegner im Toon-Look mit Umrisslinien. Lesbarkeit vor Leistung vor Schönheit.

| # | Technik | Umsetzung | Phase |
|---|---|---|---|
| 1 | Procedural modeling | Bausatz aus Code: Mauern mit Ziegelkappe, Dächer, Säulen, Tore, Geländer, Treppe, Laternen, Trümmer | 1 |
| 2 | Hydraulic erosion | Landschaft unter dem Turm, Tropfen-Erosion einmal beim Laden | 3 |
| 3 | Instanced foliage | Gras, Kirschblüten, Blätter, Ranken als Instanzen | 1 |
| 4 | PBR materials | Stein, Holz, Metall, Ziegel: Farbe, Normalen, Rauheit aus Code | 1 |
| 5 | Surface imperfections | Risse, Moos, Flecken, Kantenabnutzung in den Texturen und im Shader | 3 |
| 6 | Golden hour | tiefes warmes Hauptlicht mit Schatten, kühles Fülllicht, eigene Stimmung je Bereich | 1, Bereich 2 in 3 |
| 7 | Global illumination | Halbkugel-Licht plus farbiges Aufhelllicht vom Boden | 3 |
| 8 | Ambient occlusion | Bildeffekt in halber Auflösung plus Kontaktschatten | 1 |
| 9 | Subsurface scattering | Gegenlicht-Schein bei Blättern, Papierlaternen, Kristallen | 3 |
| 10 | Fresnel | Wasser, polierter Stein, magische Schilde | 3 |
| 11 | Volumetric light | Lichtstrahlen und Dunst werden vor den Figuren gezeichnet, Figuren und Bodenwarnungen liegen ungetrübt darüber, im Spielbereich gedeckelte Stärke, Prüfung per Screenshot mit Horde | 3, Feinschliff 7 |
| 12 | Wind | Shader für Blätter, Stoff, Gras; Explosionen drücken sie weg | 1 |
| 13 | Aerial perspective | Welt unter dem Turm im Dunst, je Etage tiefer | 3 |

Dazu Bloom (Phase 1), Farbabstimmung je Bereich (Phase 3), Grafikstufen (Schalter ab Phase 1 im Code, im Menü ab Phase 2): *Niedrig* ohne Umgebungsverdeckung, Kantenglättung, Lichtstrahlen, Wasserspiegelung und Zusatzlichter, kleine Schatten, wenig Gras und Partikel; *Mittel* mit halbem Umfang; *Hoch* alles. Keine nackten Grundformen.

## 4. Phasen

Jede Phase endet mit dem vollen Prüftor (Abschnitt 5) und einem spielbaren Stand. Erst wenn das Prüftor bestanden ist, beginnt die nächste.

**Phase 1: Ein perfekter Raum.** Projekt, `START.bat`, Spiellogik-Kern, Held mit Startklinge und Ausweichen, Horde aus Huschern (bis 300), Feuerball, Sog, Klingenwirbel, Ultimate Sonnensturz, zerstörbare Mauern mit bleibenden Trümmern und Lava, Trefferstopp, Kamerawackeln, Schadenszahlen, Klänge, einfacher Startbildschirm und Pause. Grafikpunkte 1, 3, 4, 6, 8, 12 und Bloom. Der Raum ist nach Tod oder Sieg sofort neu spielbar.
**Phase 2: Stärker werden.** Stufen und Funken, Skilltree-Daten und Menü (Knoten der vorhandenen Fähigkeiten wirken), Frostwoge, Phasensprung, Donnerstoß, die zwei weiteren Ultimates, alle 8 Kombos samt Kombobuch, Spielstand mit Version, Sicherungskopie, Reparaturdialog, Export/Import, Grafik- und Tonoptionen. Die versiegelten Äste sind sichtbar, aber bis Phase 4 zu.
**Phase 3: Der Turm.** Beginnt mit `STORY-NICHT-LESEN.md` (Geheimnis, Bosse, Ende, Verteilung). Etagen-Erzeuger, 4 Aufgabenarten, 6 Gegnerarten, Elite, 2 Bosse, Checkpoints, freie Etagenwahl, Beute-Übersicht, einfaches Lager-Menü (Etagenwahl, Skilltree; Phase 4/5 erweitern es), Geheimkammern, Bereich 2, Grafikpunkte 2, 5, 7, 9, 10, 11, 13.
**Phase 4: Craften und Ausrüstung.** 5 Materialien, 4 Waffen, 4 Ausrüstungsteile, 3 Schlüssel mit den 3 versiegelten Ästen, 5 craftbare Fähigkeiten, Ränge. Rezepte und Fundorte gelten nur für neue Spielstände: Die Migration lässt alles frei, was schon freigeschaltet war (Test).
**Phase 5: Companions.** Runa und Brumm mit KI, je 10 Knoten, Verbund-Angriffen mit dem Helden, Menü, Zurufen und Gesprächen nach den Etagen.
**Phase 6: Geschichte, Lager, Menüs, Tutorial.** Lager als begehbarer, stimmungsvoller 3D-Ort mit Stationen, Lager- und Story-Gespräche, Fundstücke, Vorspann und Schluss, Titelbild, kurzes Tutorial in Etage 1, Tastenhilfe.
**Phase 7: Balance, Feinschliff, dann Endlos-Modus.** Simulationen fürs Stärkerwerden, Etagendauer, Grafik-Feinschliff aller 13 Punkte, Musik je Bereich, danach Endlos-Modus ab Etage 11 mit steigender Stärke und wechselnden Turmflüchen, Boss alle 5 Etagen. `MORGEN-LESEN.md` (wird ab Phase 1 nach jeder Phase aktualisiert: höchstens eine Bildschirmseite, Start, Branch, fertig, fehlt/unsicher, 3 Dinge zum Ausprobieren).

## 5. Prüftor (nach jeder Phase)

1. `npm run check` = Typprüfung, Vitest, Build.
2. `npm run e2e`: Spiel startet im vorinstallierten Chromium (Ersatz: `@sparticuz/chromium`), Konsole ohne Fehler. Wird nie weggelassen.
3. Bot: `src/bot` steuert über echte Tasten und Maus im Browser. Ab Phase 3 schafft er allen gebauten Inhalt, stirbt mindestens einmal und lädt den Spielstand nach einem Seiten-Neuladen. Weil hier keine Grafikkarte ist, rechnet ein Testmodus mehrere Logikschritte je Bild auf Stufe Niedrig, die Eingaben bleiben echt. Zusätzlich läuft derselbe Bot in Node über viele Zufallswerte und misst ab Phase 3 die Dauer jeder Etage (Ziel 3 bis 5 Min. beim ersten Mal).
4. Screenshots von Kampf, Ultimate, jedem neuen Menü: ansehen, nachbessern, neu ansehen.
5. Leistung mit 150+ Gegnern (Ziel 60 Bilder/s auf normalem PC; Ersatzmaße: Logik < 4 ms je Schritt, < 250 Zeichenaufrufe, < 1,5 Mio. Dreiecke): Bildzeit und reine Logikzeit messen, Testumgebung dazuschreiben (hier keine Grafikkarte, daher Bildrate nicht aussagekräftig; Zeichenaufrufe und Dreiecke zusätzlich notieren).
6. Frischer Unteragent nur mit Bauplan und Projekt sucht Fehler und Lücken, vergleicht Screenshots mit 2a und nennt die drei schwächsten Stellen. Beheben, betroffene Prüfungen wiederholen.
7. `FORTSCHRITT.md`, 2 bis 3 spoilerfreie Bilder in `screenshots/`, committen, pushen. `FORTSCHRITT.md` nennt immer: erledigt, offen, nächster Schritt, bekannte Fehler.

Tests werden nie gelöscht, abgeschwächt oder übersprungen. Kein Platzhalter wird als fertig gemeldet.

**Stärkerwerden (Phase 7, erste Messung ab Phase 3):** Simulation belegt: Etage 1 mit Stand nach Etage 10 mindestens zehnmal schneller. Ein absichtlich mittelmäßiger Bot bekommt im Schnitt alle 2 bis 4 Minuten etwas Neues (Fähigkeit, Knoten, Waffe, Ausrüstung, Companion, Kombo, Rezept).

## 6. Arbeitsweise

- Ich lege Schnittstellen, Spiellogik und Balance fest, prüfe Bilder und füge zusammen. Sonnet-Unteragenten schreiben abgegrenzte Module (Umgebung, Figuren, Effekte, Ton, Menüs) in getrennten Dateien. Prüfungen machen frische Unteragenten.
- Commit und Push nach jedem Teilschritt, spätestens alle 30 Minuten, auf `claude/beautiful-noether-c0v77d`.
- Wird es knapp: fertige Phase sauber abschließen statt mehrere halb.
