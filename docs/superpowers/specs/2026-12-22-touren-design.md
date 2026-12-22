# Skeet: Touren-Ausbau, beste Hänge, Extras (Entwurf)

Freigabe: Nutzer am 22.12.2026 („bau es so“, dazu eine Anzeige der besten Hänge nach Schnee).

## Ziel
Der Lawinenbericht liegt auf dem Gelände. Tourengeher planen, prüfen und gehen eine Tour in einer App. Alles läuft auf dem Handy, ohne Server und ohne Kosten.

## Regeln
- Skeet zeigt nie „sicher“ und benutzt kein Grün für Gelände.
- „Beste Hänge“ färbt nur 15 bis unter 30 Grad, nur über 1700 m, nur mit gültigem Bericht und nur bis Gefahrenstufe 3. (Entscheidung von Claude.)
- `js/rec.js` und `js/track.js` bleiben unverändert, denn die Gruppe nutzt die Aufnahme am 23.12.2026.
- Unten bleiben 5 Knöpfe. „Lawine“ wird „Touren“, der Bericht steht dort oben.

## Ansätze
1. Rechnen im Browser aus Höhenkacheln (gewählt): kostenlos, aktuell, auch offline.
2. Fertige Bilder täglich mit GitHub Actions: schneller am Handy, aber mehr Technik und keine freie Uhrzeit für die Sonne.
3. Fremde Tourendatenbank: keine bekannt, die frei nutzbar ist.

## Teile
- `js/terrain.js`: reine Mathematik (Sonne, Hang, Bericht-Abgleich, Hang-Bewertung, Route). Getestet.
- `js/relief.js`: Höhenkacheln laden, Ebenen `slope`, `danger`, `best`, Sonnenbild.
- `js/ui.js`: gemeinsame Helfer aus `app.js`.
- `js/touren.js`: Liste, Detail, Planer, Checkliste, Tour-Modus.
- `js/extras.js`: Punkt und Treffpunkt, Rückflug, Saison.
- `tools/build-terrain.mjs`: erzeugt `data/tours.json` und `data/pistes.json`.
