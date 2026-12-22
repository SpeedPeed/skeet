# Skeet

Kostenlose Ski-App für Vorarlberg. Läuft im Browser auf iPhone und Android: https://speedpeed.github.io/skeet/

**iPhone:** Link in Safari öffnen, auf Teilen tippen, „Zum Home-Bildschirm“ wählen.
**Android:** Link in Chrome öffnen, im Menü „App installieren“ wählen.

Aufnahmen bleiben auf dem Gerät. Das Handy darf während der Aufnahme nicht gesperrt werden. Dafür gibt es „In die Tasche“.

## Touren und beste Hänge
- **Lawine im Gelände:** färbt Hänge ab 30 Grad, die in Höhe und Richtung zum Bericht passen.
- **Beste Hänge:** Rechnung aus Schneehöhe, Neuschnee, Temperatur, Wind und Sonne. Nur 15 bis unter 30 Grad, über 1700 m, mit gültigem Bericht und bis Gefahrenstufe 3.
- **Tour-Modus:** Resthöhe, Ankunft, Umkehrzeit, Warnung abseits der Route und vor Stellen ab 35 Grad.

Das Geländemodell hat etwa 13 m Auflösung. Kleine Steilhänge fehlen. Keine Farbe heißt nicht sicher.

## Entwicklung
- `node tools/serve.mjs` startet http://localhost:5177 (mit `?nosw` ohne Offline-Speicher)
- `npm test` prüft Auswertung, Bewertung und Versionsstempel
- `npm run stamp` nach jeder Änderung, sonst laden Geräte die neue Version nicht
- `npm run data` holt Pisten, Lifte und Touren neu und berechnet Höhen und Hangrichtungen

## Quellen
Pisten, Lifte, Touren und Hütten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap, OpenMapTiles. Gelände: Mapzen Terrain Tiles. Schnee und Messwerte: GeoSphere Austria (CC BY 4.0), LWD Tirol. Wetter: Open-Meteo.com (CC BY 4.0, nicht kommerziell). Lawinenbericht: LWD Vorarlberg. Schrift: Schibsted Grotesk (OFL). Kartenbibliothek: MapLibre GL JS (BSD).

Skeet ersetzt weder den Lawinenbericht noch die eigene Beurteilung im Gelände.
