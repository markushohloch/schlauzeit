# Schlauzeit

Lern-App für das Handy. Statische Webseite ohne Build-Schritt und ohne Server. Profile und Lernstand liegen nur im Browser des Geräts.

## Testen

`python -m http.server 8080` in diesem Ordner starten, dann http://localhost:8080 öffnen.

## Neues Thema anlegen

1. Ordner `themen/<id>/` mit einer `thema.json` anlegen (Vorlage: `themen/bio-organe/thema.json`).
2. Das Thema in `themen/index.json` eintragen. `stufe` ist die Klasse, für die es zuerst angezeigt wird.
3. `node pruefen.mjs` ausführen.

`id` einer Aufgabe nach der Veröffentlichung nicht mehr ändern, daran hängt der Lernstand.

| Typ | Angaben |
|---|---|
| `wf` | `text`, `richtig` (true/false) |
| `mc` | `frage`, `antworten` (die erste ist richtig, die App mischt) |
| `eingabe` | `frage`, `loesung` (Liste); ein Tippfehler zählt als „fast“, mit `"genau": true` nicht |
| `luecke` | `text` mit `{Lösung}`, `extra` (falsche Wörter) |
| `paare` | `paare`: Liste aus `[links, rechts]` |
| `reihe` | `frage`, `schritte` in richtiger Reihenfolge |
| `bild` | `bild` (SVG), `teile`: `[Name, x, y]` oder `[Name, x, y, x2, y2]` |
| `offen` | `frage`, `muster` (Stichpunkte zum Selbstvergleich) |

**Vokabeln** stehen im Kapitel statt `fakten`: `"vokabeln": [["word", "Übersetzung", "Example with {}.", ["weitere gültige Antwort"]]]`. Die App macht daraus selbst Aufgaben: erst auswählen, dann schreiben. `sprache` im Thema (z. B. `en-US`) steuert die Aussprache. Beispielsätze selbst formulieren.

**Aufnahmen:** Mit `"audio": true` spielt die App `themen/<id>/audio/<wort>.mp3` (Kleinbuchstaben, alles andere wird zu `-`). Geänderte Aufnahmen brauchen einen neuen Dateinamen, weil Geräte sie dauerhaft speichern.

**Version:** Einmalig `git config core.hooksPath .githooks` ausführen. Dann prüft jeder Commit die Themen und setzt einen neuen Versionsstempel. Geöffnete Apps zeigen danach auf den Startseiten „Aktualisieren“ an.

Überall möglich: `erkl` (Erklärung nach der Antwort), `zusatz: true` (steht nicht auf den Arbeitsblättern).
Optional je Thema: `karte` (SVG mit `<g data-k="kapitel">` als Navigation), `loesungswoerter`.

Der Ordner ist öffentlich, sobald er veröffentlicht ist: keine Scans, Namen oder abgeschriebenen Arbeitsblatt-Texte ablegen.
