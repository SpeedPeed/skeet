# Skeet

Kostenlose Ski-App für Vorarlberg. Läuft im Browser auf iPhone und Android: https://speedpeed.github.io/skeet/

**iPhone:** [App mit SideStore installieren](#iphone-app), kostenlos. Ohne App: Link in Safari öffnen, auf Teilen tippen, „Zum Home-Bildschirm“ wählen.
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
Kostenlos mit [SideStore](https://docs.sidestore.io/docs/installation/prerequisites) und einer normalen Apple-ID. Das iPhone braucht iOS 15 oder neuer und einen Code. Einen Computer brauchst du nur für die Einrichtung.

**Vorher:** Skitage aus dem Browser als GPX-Datei sichern. Die App hat einen eigenen Speicher.

1. Auf dem iPhone [LocalDevVPN](https://apps.apple.com/app/localdevvpn/id6755608044) aus dem App Store laden, öffnen und verbinden.
2. Auf dem Computer [iloader](https://iloader.app) installieren. Windows braucht zusätzlich [iTunes](https://www.apple.com/itunes/download/win64).
3. iPhone mit dem Kabel anschließen und dem Computer vertrauen. In iloader mit der Apple-ID anmelden und „Install SideStore (Stable)“ wählen.
4. Auf dem iPhone unter Einstellungen > Allgemein > VPN und Geräteverwaltung der eigenen Apple-ID vertrauen. Ab iOS 16 unter Datenschutz & Sicherheit den Entwicklermodus einschalten.
5. SideStore öffnen, mit derselben Apple-ID anmelden und unter „My Apps“ auf „7 DAYS“ tippen.
6. [Skeet.ipa](https://github.com/SpeedPeed/skeet/releases/download/ios/Skeet.ipa) in Safari laden. In SideStore unter „My Apps“ auf + tippen und die Datei wählen.

**Alle 7 Tage, am besten am Abend vor dem Skitag:** WLAN und LocalDevVPN einschalten, SideStore öffnen, unter „My Apps“ alles erneuern. Sonst startet Skeet nicht mehr. Die Skitage bleiben erhalten. Skeet dann nicht löschen, nur erneuern.

`ios/` ist eine Hülle um die Webseite wie bei Android. GitHub Actions baut und testet sie im Simulator und legt vom Zweig `main` aus `Skeet.ipa` unter dem festen Release `ios` ab. Signiert wird erst auf dem iPhone durch SideStore.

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
