# Skeet

Kostenlose Ski-App für Vorarlberg. Läuft im Browser auf iPhone und Android: https://speedpeed.github.io/skeet/

**iPhone:** [App am Computer installieren](#iphone-app), kostenlos. Ohne App: Link in Safari öffnen, auf Teilen tippen, „Zum Home-Bildschirm“ wählen.
**Android:** [Skeet.apk](https://github.com/SpeedPeed/skeet/releases/latest/download/Skeet.apk) herunterladen, öffnen und die Installation erlauben. Ohne APK: Link in Chrome öffnen, im Menü „App installieren“ wählen.

Aufnahmen bleiben auf dem Gerät. Nur wer einer Gruppe beitritt, teilt Skiwerte und Standort mit ihr. Die Apps für Android und iPhone nehmen auch bei gesperrtem Handy auf. Im Browser darf das Handy nicht gesperrt werden. Dafür gibt es „In die Tasche“.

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

## iPhone-App
Kostenlos mit einer normalen Apple-ID und einem Computer. Das iPhone braucht iOS 15 oder neuer und einen Code. SideStore ist nicht nötig: Apple hat die dafür nötige App LocalDevVPN im Dezember 2026 aus dem App Store entfernt.

**Vorher:** Skitage aus dem Browser als GPX-Datei sichern. Die App hat einen eigenen Speicher.

1. Auf dem Computer [iloader](https://iloader.app) installieren. Windows braucht zusätzlich [iTunes](https://www.apple.com/itunes/download/win64).
2. [Skeet.ipa](https://github.com/SpeedPeed/skeet/releases/download/ios/Skeet.ipa) auf den Computer laden.
3. iPhone mit dem Kabel anschließen, entsperren und dem Computer vertrauen. Unter Windows muss iTunes das iPhone mit Seriennummer zeigen.
4. In iloader mit der eigenen Apple-ID anmelden, das iPhone wählen, eine IPA-Datei importieren und `Skeet.ipa` auswählen.
5. Auf dem iPhone unter Einstellungen > Allgemein > VPN und Geräteverwaltung der eigenen Apple-ID vertrauen. Ab iOS 16 unter Datenschutz & Sicherheit den Entwicklermodus einschalten.

**Alle 7 Tage, am besten am Abend vor dem Skitag:** Schritte 3 und 4 mit derselben Apple-ID wiederholen, ohne Skeet vorher zu löschen. Sonst startet Skeet nicht mehr. Wer Skeet löscht, verliert die Skitage darin.

`ios/` ist eine Hülle um die Webseite wie bei Android. GitHub Actions baut und testet sie im Simulator und legt vom Zweig `main` aus `Skeet.ipa` unter dem festen Release `ios` ab. Signiert wird erst bei der Installation.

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
