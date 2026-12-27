# FORTSCHRITT

Spoilerfrei. Eine neue Sitzung macht beim ersten offenen Punkt weiter.

## Stand
Alle Inhalte der Phasen 1 bis 7 sind gebaut und spielbar.

| Phase | Gebaut | Prüftor |
|---|---|---|
| 1 Ein perfekter Raum | ja | bestanden |
| 2 Stärker werden: Skilltree, Speichern, Kombos | ja | bestanden |
| 3 Der Turm: Etagen, Gegner, Checkpoints, Bosse | ja | bestanden |
| 4 Craften und Ausrüstung | ja | bestanden |
| 5 Companions | ja | bestanden |
| 6 Geschichte, Lager, Menüs, Tutorial | ja | bestanden |
| 7 Balance, Feinschliff, Endlos | ja | bestanden |

## Offen
Nichts Pflichtiges. Ideen für später, falls Leon weitermachen will:
- Einzelne Endlos-Etagen (19, dazu 30 und höher) dauern beim ersten Mal 6 bis 14 Minuten statt der geplanten 3 bis 5.
- Boden im Kampf und im Lager noch abwechslungsreicher machen.

## Prüfungen durch frische Unteragenten
1. Prüfung: Fehler beim Speichern, bei Sieg und Tod, Etagendauer, Grafik. Alles behoben.
2. Prüfung: Boss-Sieg ging vor dem Tor verloren, drei schwache Grafikstellen. Alles behoben.
3. Prüfung: keine schweren Fehler, keine fehlenden Punkte, alle 7 Phasen bestanden.
4. Prüfung der letzten Änderungen: fand ein mögliches Einfrieren nach dem Neuladen in Etage 1. Behoben, mit eigenem Test, danach 80 von 80 Starts in Ordnung. Urteil: bestanden.
5. Prüfung durch einen neuen Agenten: keine schweren Fehler, keine fehlenden Pflichtpunkte. Urteil: bestanden. Seine Hinweise (Fluch „Glockenläuten“ zu schwach, Etage 30 zu zäh, Vollbild-Schalter bei Ablehnung) sind danach umgesetzt.

## Messwerte
Testumgebung: Cloud-Rechner mit 4 Kernen, Chromium ohne Grafikkarte (Software-Grafik). Die Bildrate ist dort nicht aussagekräftig,
deshalb zählen Rechenzeit der Spiellogik und Menge der gezeichneten Dinge (`npx tsx e2e/leistung.ts`).

| Grafik „Hoch“ | Logik je Schritt | Zeichenaufrufe | Dreiecke |
|---|---|---|---|
| 150 Gegner | 0,06 ms | 156 | 0,87 Mio. |
| 300 Gegner | 0,07 ms | 157 | 1,04 Mio. |

Für 60 Bilder pro Sekunde stehen je Bild 16,7 ms zur Verfügung, die Logik braucht also fast nichts davon.

- **Stärker werden:** Etage 1 dauert beim ersten Mal 187 s, mit dem Stand nach Etage 10 noch 9,4 s, also rund 20-mal schneller.
- **Etwas Neues** gibt es im Schnitt alle 0,4 Minuten.
- **Browser-Lauf** mit echten Tasten: Etage 1 bis 10 geschafft, 29 Läufe, 4 Tode, nach jeder Etage und einmal mitten im Kampf neu geladen, keine Fehler. Danach änderten sich nur noch Endlos-Etagen und der Vollbild-Schalter.

## So wird geprüft
- `npm run check`: Typprüfung, alle Tests, Build
- `npx tsx e2e/aufstieg.ts`: Bot spielt im Browser mit echten Tasten samt Neuladen
- `npx tsx e2e/galerie.ts titel,lager,menue,1,5,10`: Bilder nach `.tmp/bilder/galerie`
- `npx tsx e2e/smoke.ts`: Menüs, Pause, Einstellungen, Spielstand
- `npx tsx e2e/leistung.ts`: Leistung mit 150 und 300 Gegnern

## Bekannte Schwächen
- `START.bat` ist unter Windows ungetestet, der Teil dahinter läuft unter Linux.
- „Automatisch“ stellt die Grafik nur herunter, nie wieder herauf (absichtlich, damit nichts hin und her springt).
- Die Zeiten je Etage kommen vom Test-Bot. Ein Mensch braucht vermutlich etwas länger.

## Entscheidungen
- 9 Fähigkeiten = je Kraft 2 normale + 1 Ultimate. Jede Taste frei belegbar.
- Zusätzlich zu den 4 craftbaren Waffen gibt es eine einfache Startklinge.
- Start mit zwei Fähigkeiten, die dritte und die erste Ultimate findet man in Etage 1 und 2.
- Ein Sieg zählt, sobald die Aufgabe erfüllt ist, auch wenn man nicht mehr durchs Tor geht.
- Speichern in einem zweiten Fenster: Das ältere Fenster hält an, damit nie ein neuerer Stand überschrieben wird.
