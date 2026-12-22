# Skeet

Kostenlose Ski-App für Vorarlberg. Läuft im Browser auf iPhone und Android: https://speedpeed.github.io/skeet/

**iPhone:** Link in Safari öffnen, auf Teilen tippen, „Zum Home-Bildschirm“ wählen.
**Android:** [Skeet.apk](https://github.com/SpeedPeed/skeet/releases/latest/download/Skeet.apk) herunterladen, öffnen und die Installation erlauben. Ohne APK: Link in Chrome öffnen, im Menü „App installieren“ wählen.

Aufnahmen bleiben auf dem Gerät. Nur wer einer Gruppe beitritt, teilt Skiwerte und Standort mit ihr. Die Android-App nimmt auch bei gesperrtem Handy auf. Im Browser und auf dem iPhone darf das Handy nicht gesperrt werden. Dafür gibt es „In die Tasche“.

## Touren und beste Hänge
- **Lawine im Gelände:** färbt Hänge ab 30 Grad, die in Höhe und Richtung zum Bericht passen.
- **Beste Hänge:** Rechnung aus Schneehöhe, Neuschnee, Temperatur, Wind und Sonne. Nur 15 bis unter 30 Grad, über 1700 m, mit gültigem Bericht und bis Gefahrenstufe 3.
- **Tour-Modus:** Resthöhe, Ankunft, Umkehrzeit, Warnung abseits der Route und vor Stellen ab 35 Grad.

Das Geländemodell hat etwa 13 m Auflösung. Kleine Steilhänge fehlen. Keine Farbe heißt nicht sicher.

## Gruppe
Live-Standort und Rangliste über eine Firebase Realtime Database im kostenlosen Spark-Tarif. Alle Inhalte sind Ende-zu-Ende verschlüsselt. Der Schlüssel steht nur im Einladungslink. Wer den Link hat, gehört dazu: nicht öffentlich posten.

Einrichten:
1. https://console.firebase.google.com öffnen und ein Projekt anlegen. Google Analytics ausschalten. Im Tarif „Spark“ bleiben.
2. Realtime Database öffnen, „Datenbank erstellen“, Standort Belgien (europe-west1), gesperrter Modus.
3. Im Reiter „Regeln“ den Inhalt von `database.rules.json` einfügen und veröffentlichen.
4. Die Adresse der Datenbank in `js/group.js` bei `DB` eintragen, ohne `/` am Ende. Danach `npm run stamp`.

## Android-App
`android/` ist eine Hülle um die Webseite mit einem GPS-Dienst (`TrackService`). Neue Versionen der Webseite erscheinen in der App von selbst. Nur Änderungen in `android/` brauchen eine neue APK: GitHub Actions baut und testet sie bei jedem Push auf einem Emulator und veröffentlicht sie vom Zweig `main` aus. Der Schlüssel zum Signieren liegt als Secret im Repo.

## Entwicklung
- `node tools/fake-db.mjs` ersetzt Firebase auf localhost, `node test/fake-crew.js <Schlüssel>` lässt 4 erfundene Kollegen fahren
- `node tools/serve.mjs` startet http://localhost:5177 (mit `?nosw` ohne Offline-Speicher)
- `npm test` prüft Auswertung, Bewertung und Versionsstempel
- `npm run stamp` nach jeder Änderung, sonst laden Geräte die neue Version nicht
- `npm run data` holt Pisten, Lifte und Touren neu und berechnet Höhen und Hangrichtungen

## Quellen
Pisten, Lifte, Touren und Hütten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap, OpenMapTiles. Gelände: Mapzen Terrain Tiles. Schnee und Messwerte: GeoSphere Austria (CC BY 4.0), LWD Tirol. Wetter: Open-Meteo.com (CC BY 4.0, nicht kommerziell). Lawinenbericht: LWD Vorarlberg. Schrift: Schibsted Grotesk (OFL). Kartenbibliothek: MapLibre GL JS (BSD).

Skeet ersetzt weder den Lawinenbericht noch die eigene Beurteilung im Gelände.
