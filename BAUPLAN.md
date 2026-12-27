# BAUPLAN: Turmbrecher

Der Name des Spiels ist „Turmbrecher“. Das Spiel ist nur für Leon privat, ohne Shop, Werbung oder Online-Zwang.
Leon programmiert nicht und schläft, während du baust. Entscheide offene Kleinigkeiten selbst und notiere sie in `FORTSCHRITT.md`.

## 1. Was Leon will (nicht verhandelbar)

- PC-Spiel, Sicht schräg von oben, Anime-Look.
- Spielspaß steht über allem. Die Rundenlänge ist frei: 5 Minuten, 20 Minuten oder länger, alles muss sich lohnen.
- Ein einzelner Held kämpft sich einen Turm hoch.
- Leon läuft selbst und löst Fähigkeiten selbst aus. Normale Schläge gehen automatisch.
- Permanenter Skilltree. Nichts Freigeschaltetes geht je verloren, auch nicht beim Tod.
- Skills verändern, wie sich das Spiel spielt. Reine Prozent-Knoten sind die Ausnahme.
- Man spürt ständig, dass man stärker wird: alte Gegner zerplatzen, Skills werden gewaltiger, Skills verbinden sich, Zahlen werden riesig.
- Der Raum wird nur durch starke Skills zerstört. Es gibt kein eigenes Abbauen.
- Materialien sammeln und daraus Fähigkeiten, Waffen/Ausrüstung und Skilltree-Schlüssel craften.
- Kräfte: Elemente, Raum/Schwerkraft, Klinge/Körper.
- Companions sind starke, selbstständige Mitkämpfer und echte Charaktere mit eigenem Skilltree.
- Geschichte: das Geheimnis des Turms, Stück für Stück entdeckt.

**Vorbilder fürs Gefühl:** Warframe (Fähigkeiten, Build-Basteln, Langzeitziel) und Vampire Survivors (große Horden, automatische Angriffe, Einsammeln, voller Bildschirm). Nur das Gefühl übernehmen, keine Namen, Figuren, Grafiken oder Musik.

## 2. Technik

- TypeScript, Vite, Three.js. Läuft im Browser am PC, komplett offline.
- 3D mit schräger Kamera von oben, Grafik nach Abschnitt 2a.
- Figuren, Räume und Effekte im Code erzeugen, Sounds mit WebAudio. Keine kostenpflichtigen Dienste, keine fremden Assets.
- Steuerung: WASD laufen, Maus zielen, Leertaste ausweichen, Q/E/R/F Fähigkeiten, Esc Pause.
- Spielwerte (Skills, Gegner, Rezepte) als Daten, getrennt von der Spiellogik.
- Spielstand automatisch in localStorage speichern, mit Versionsnummer und Sicherungskopie. Dazu Export und Import als Datei. Ein kaputter Spielstand darf nie still überschrieben werden.
- `START.bat`: Doppelklick installiert beim ersten Mal alles Nötige, startet das Spiel und öffnet den Browser. Fehlt Node.js, erscheint ein verständlicher Hinweis auf Deutsch.
- Alle Texte im Spiel auf Deutsch.

## 2a. Grafik

Leons Wunschbild ist ein Video, in dem eine schlichte Low-Poly-Szene Schritt für Schritt zu einer stimmungsvollen Anime-Landschaft wird: warmes Abendlicht, rosa Himmel, leuchtende Laternen, Kirschblüten, spiegelndes Wasser, Dunst in der Ferne. Diese Stimmung treffen, die Szene selbst nicht nachbauen.

**Grundregel:** Umgebung detailreich und stimmungsvoll, Figuren und Gegner im Toon-Look mit Umrisslinien. So bleibt in der Horde alles lesbar. Nackte Grundformen (Kugelbaum, einfarbiger Quader) gelten als Platzhalter.

Die 13 Techniken aus dem Video, angepasst an ein Spiel mit Horden:

1. Procedural modeling: Säulen, Dächer, Treppen, Geländer, Tore und Trümmer mit echten Details aus Code.
2. Hydraulic erosion: verwitterte Felsen und Gelände, einmal beim Laden berechnet. Nur wo es Gelände gibt.
3. Instanced foliage: Gras, Blätter, Blüten und Ranken als Instanzen.
4. PBR materials: Stein, Holz, Metall und Dachziegel unterscheiden sich sichtbar, Texturen aus Code.
5. Surface imperfections: Risse, Moos, Flecken, abgenutzte Kanten.
6. Golden hour lighting: tiefes, warmes Hauptlicht mit kühlen Schatten. Jeder Turmbereich bekommt eine eigene Lichtstimmung.
7. Global illumination: günstig nachgeahmt mit Umgebungslicht und farbigem Aufhelllicht, keine Echtzeitberechnung.
8. Ambient occlusion: vorberechnet oder als günstiger Bildeffekt in halber Auflösung.
9. Subsurface scattering: nachgeahmtes Durchscheinen bei Blättern, Papierlaternen und Kristallen.
10. Fresnel reflections: Wasser, polierter Stein und magische Oberflächen.
11. Volumetric light: Lichtstrahlen und Dunst mit günstigen Tricks. Sie dürfen Gegner nie verdecken.
12. Wind animation: Blätter, Stoff und Blüten bewegen sich im Shader. Starke Skills drücken sie sichtbar weg.
13. Aerial perspective: Tiefe durch Dunst. Man sieht nach draußen, und mit jeder Etage wirkt die Welt weiter unten.

- Dazu Bloom auf Magie und Lichtquellen und eine Farbabstimmung pro Bereich.
- Reihenfolge der Wichtigkeit: Lesbarkeit im Kampf, flüssiges Spiel, dann Schönheit.
- Grafikstufen Niedrig, Mittel, Hoch. Niedrig schaltet teure Effekte ab.
- **In Phase 1** nur Punkte 1, 3, 4, 6, 8, 12 und Bloom, bis dieser eine Raum richtig gut aussieht. Die übrigen kommen mit den passenden Bereichen in Phase 3 und 7.
- Im Prüftor vergleicht der frische Unteragent die Screenshots mit diesem Abschnitt und nennt die drei schwächsten Stellen. Diese verbessern.

## 3. Umfang der ersten fertigen Version

- **Turm:** 10 Etagen in 2 optisch verschiedenen Bereichen, Boss auf Etage 5 und 10. Danach ein Endlos-Modus mit steigender Stärke.
- **Rundenlänge:** Eine Etage dauert etwa 3 bis 5 Minuten. Nach jeder Etage frei wählen: weiter hoch oder mit allem Gesammelten ins Lager. Aufhören wird nie bestraft. Wer das Spiel mitten in einer Etage schließt, behält alles Gesammelte und startet diese Etage neu.
- **Tod:** alles behalten, Neustart am letzten Checkpoint (Etage 1 und 6). Geschaffte Etagen sind jederzeit frei wählbar.
- **Gegner:** 6 Arten mit klar verschiedenem Verhalten, dazu Elite-Varianten. Horden mit mindestens 150 Gegnern gleichzeitig.
- **Fähigkeiten:** 9 Stück, 3 pro Kraft, 4 davon gleichzeitig ausgerüstet. Pro Kraft eine Ultimate, die Wände einreißt und den Raum bleibend verändert.
- **Kombos:** mindestens 6 echte Wechselwirkungen, zum Beispiel ansaugen und dann alles auf einmal entzünden.
- **Skilltree:** mindestens 45 Knoten für den Helden. Mindestens 30 davon ändern das Verhalten statt nur Zahlen. 3 Äste öffnen sich erst mit gecrafteten Schlüsseln.
- **Craften:** 5 Materialien, 4 Waffen mit eigenem Kampfstil, 4 Ausrüstungsteile, 3 Schlüssel. Ein Teil der Fähigkeiten wird gecraftet. Keine Bezahl- oder Gacha-Mechanik.
- **Companions:** 2 Charaktere mit eigener Persönlichkeit, eigenem Kampfstil, je 10 Skillknoten und Gesprächen zwischen den Etagen.
- **Lager:** ein Ort zwischen den Läufen für Skilltree, Craften, Companions und Etagenwahl.

### Beispiel für einen guten Skill-Ast
Feuerball → explodiert → die Explosion saugt Gegner an → sprengt Wände → die Trümmer brennen weiter.

## 4. Spoiler-Regel

Leon will die Auflösung selbst erspielen. Geschichte, Boss-Enthüllungen und Ende stehen nur in `STORY-NICHT-LESEN.md` und in den Spieldaten. Sie erscheinen niemals im Plan, in `FORTSCHRITT.md`, in Commit-Texten oder in Nachrichten an ihn.

## 5. Reihenfolge

Zuerst `PLAN.md` mit allen Phasen schreiben. Ein frischer Unteragent prüft ihn gegen diesen Bauplan auf Lücken und Widersprüche. Funde einarbeiten, dann ohne Freigabe von Leon mit Phase 1 beginnen.

Erst wenn eine Phase ihr Prüftor besteht, beginnt die nächste.

1. **Ein perfekter Raum:** Held, Horde, 3 Fähigkeiten, eine Ultimate, zerstörbare Wände, Trefferstopp, Kamerawackeln, Schadenszahlen, Sounds.
2. **Stärker werden:** Skilltree, Speichern, Kombos.
3. **Der Turm:** Etagen, Gegnerarten, Checkpoints, Bosse.
4. **Craften und Ausrüstung.**
5. **Companions.**
6. **Geschichte, Lager, Menüs, kurzes Tutorial.**
7. **Balance und Feinschliff,** danach Endlos-Modus.

Wird das Limit knapp, gilt: lieber weniger Phasen, die sich gut anfühlen, als alle halb fertig. Nach jeder Phase muss das Spiel startbar und spielbar sein.

## 6. Prüftor nach jeder Phase

1. Typprüfung, Tests und Build laufen fehlerfrei.
2. Das Spiel startet in einem echten Browser (Playwright) ohne Fehler in der Konsole. Ist der Browser-Download von Playwright gesperrt, einen vorinstallierten Browser oder das npm-Paket `@sparticuz/chromium` nutzen. Den Browsertest nicht weglassen.
3. Ein Test-Bot spielt mit normalen Eingaben. Ab Phase 3 schafft er den ganzen bisher gebauten Inhalt, stirbt auch mal und lädt den Spielstand neu.
4. Screenshots von Kampf, Ultimate und jedem neuen Menü machen **und wirklich ansehen**. Ist etwas unlesbar, abgeschnitten, leer oder sieht billig aus: beheben und neu ansehen.
5. Leistung mit 150 Gegnern messen und den Wert samt Testumgebung notieren. Ziel sind 60 Bilder pro Sekunde auf einem normalen PC. Ohne Grafikkarte in der Testumgebung ist der Wert nicht aussagekräftig, dann das so hinschreiben.
6. Ein frischer Unteragent vergleicht Code und Spiel mit diesem Bauplan und sucht gezielt nach Fehlern und fehlenden Punkten. Er bekommt nur Bauplan und Projekt, nicht deine Einschätzung. Echte Funde beheben, dann die betroffenen Prüfungen wiederholen.
7. `FORTSCHRITT.md` aktualisieren, committen und pushen. Je Phase 2 bis 3 Screenshots in `screenshots/` ablegen, damit Leon sie am Handy ansehen kann.

Tests niemals löschen, abschwächen oder überspringen, damit sie grün werden. Nichts als fertig melden, das nur ein Platzhalter ist.

### Prüfung fürs Stärkerwerden
Per Simulation belegen: Mit dem Stand nach Etage 10 ist Etage 1 mindestens zehnmal schneller geschafft als beim ersten Mal. Ein durchschnittlicher Spieler bekommt etwa alle 2 bis 4 Minuten etwas Neues.

## 7. Arbeiten über Nacht

- Nicht auf Leon warten und keine Rückfragen stellen. Bei Unklarheit die Lösung wählen, die am besten zu Abschnitt 1 passt.
- Leon ist nur am Handy und kann nichts testen. Alle Prüfungen machst du selbst.
- Nur in diesem Repo arbeiten. Nach jedem bestandenen Teilschritt committen und pushen, spätestens alle 30 Minuten, denn nicht gepushte Arbeit kann in der Cloud verloren gehen. Die Sichtbarkeit des Repos nicht ändern, nichts woanders veröffentlichen, keine Konten anlegen.
- In `MORGEN-LESEN.md` auch nennen, auf welchem Branch das Spiel liegt.
- Scheitert derselbe Lösungsweg zweimal, die Ursache suchen und einen anderen Weg nehmen.
- `FORTSCHRITT.md` so führen, dass eine neue Sitzung sofort weitermachen kann: erledigt, offen, nächster Schritt, bekannte Fehler.
- Zum Schluss `MORGEN-LESEN.md` schreiben, höchstens eine Bildschirmseite: wie man startet, was fertig ist, was fehlt oder unsicher ist, und 3 Dinge, die Leon zuerst ausprobieren soll.
