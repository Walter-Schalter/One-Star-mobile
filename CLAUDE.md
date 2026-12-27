# Turmbrecher

- **Das fertige Spiel liegt auf dem Branch `claude/beautiful-noether-c0v77d`, nicht auf dem Standard-Branch.** Auf dem Standard-Branch liegen nur Bauplan und diese Datei. Nichts neu anfangen, sondern zuerst wechseln: `git fetch origin claude/beautiful-noether-c0v77d && git switch -c claude/beautiful-noether-c0v77d FETCH_HEAD`. Dort arbeiten und dorthin pushen (`git push -u origin claude/beautiful-noether-c0v77d`).
- `BAUPLAN.md` ist die verbindliche Vorgabe. Vor jeder Arbeit lesen, danach `FORTSCHRITT.md` (auf dem Spiel-Branch).
- „Mach weiter“ heißt: beim nächsten offenen Schritt in `FORTSCHRITT.md` weitermachen.
- Vor jedem Push muss `npm run check` grün sein (Typprüfung, Tests, Build).
- Leon programmiert nicht. Antworte ihm kurz, einfach und auf Deutsch, ohne Story-Spoiler. Inhalte aus `STORY-NICHT-LESEN.md` nie nennen.
