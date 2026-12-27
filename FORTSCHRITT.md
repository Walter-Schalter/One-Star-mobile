# FORTSCHRITT

Spoilerfrei. Eine neue Sitzung macht beim ersten offenen Punkt weiter.

## Stand
Alle Inhalte der Phasen 1 bis 7 sind gebaut und spielbar: 10 Etagen, 2 Bosse, Lager, Skilltree, Fähigkeiten,
Kombos, Schmiede, Gefährten, Geschichte, Turmflüche ab Etage 11, Speichern, Export/Import, Ton und Musik.

| Phase | Gebaut | Prüftor |
|---|---|---|
| 1 Ein perfekter Raum | ja | Funde der ersten Prüfung behoben, Gesamtprüfung läuft |
| 2 Skilltree und Kombos | ja | Gesamtprüfung läuft |
| 3 Aufstieg, Etagen, Horde | ja | Gesamtprüfung läuft |
| 4 Bosse | ja | Gesamtprüfung läuft |
| 5 Lager, Schmiede, Gefährten | ja | Gesamtprüfung läuft |
| 6 Geschichte und Endlos | ja | Gesamtprüfung läuft |
| 7 Feinschliff | in Arbeit | offen |

## Offen
- [ ] Browser-Lauf Etage 1 bis 10 mit echten Tasten (`npx tsx e2e/aufstieg.ts`)
- [ ] Funde der Gesamtprüfung beheben, danach neue Prüfung durch einen frischen Unteragenten
- [ ] `MORGEN-LESEN.md`

## So wird geprüft
- `npm run check`: Typprüfung, alle Tests, Build
- `npx tsx e2e/aufstieg.ts`: Bot spielt im Browser mit echten Tasten, Neuladen nach jeder Etage und einmal mitten im Kampf
- `npx tsx e2e/galerie.ts titel,lager,menue,1,5,10`: Bilder nach `.tmp/bilder/galerie`
- `npx tsx e2e/smoke.ts`: Menüs, Pause, Einstellungen, Spielstand

## Entscheidungen
- 9 Fähigkeiten = je Kraft 2 normale + 1 Ultimate. Jede Taste frei belegbar.
- Zusätzlich zu den 4 craftbaren Waffen gibt es eine einfache Startklinge.
- Start mit zwei Fähigkeiten, die dritte und die erste Ultimate findet man in Etage 1 und 2.
- Speichern in einem zweiten Fenster: Das ältere Fenster hält an, damit nie ein neuerer Stand überschrieben wird.
