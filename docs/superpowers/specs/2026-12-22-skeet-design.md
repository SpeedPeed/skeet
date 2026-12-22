# Skeet: Design (freigegeben am 22.12.2026)

**Zweck.** Eine kostenlose Ski-App für eine Gruppe von 5 bis 6 Leuten in Vorarlberg, auf iPhone und Android. Auch für Skitouren.

**Ziele.** Aufnahme (Tempo, Höhenmeter, Lift/Abfahrt/Aufstieg), 3D-Karte mit Pisten, Touren und Schnee, Rangliste der Gebiete mit Filter nach Saisonkarte, Lawinenlagebericht, Tagebuch, GPX-Import und -Export, Betrieb ohne Netz.

**Nicht-Ziele.** Laufende Kosten, Konten, eigene Lawinenbewertung, Status einzelner Lifte.

**Grenzen.** Web-Apps verlieren das GPS bei gesperrtem Bildschirm. Darum gibt es den Taschenmodus. Aufnahmen bleiben auf dem Gerät.

## Wege
- A: nur Web-App.
- **B (gewählt): Web-App, danach Android-APK aus demselben Code.**
- C: iPhone-App per Sideload, Erneuerung alle 7 Tage.

## Aufbau
Statische Seite ohne Build-Schritt, ES-Module, MapLibre lokal eingebunden, GitHub Pages.
- `js/track.js`: reine Auswertung einer Spur, mit Test
- `js/snow.js`: Bewertung der Gebiete, mit Test
- `data/`: Pisten, Lifte und Touren aus OpenStreetMap, erzeugt mit `tools/build-data.mjs`
- Schnee: GeoSphere SNOWGRID (1 km, täglich), TAWES-Stationen, Open-Meteo-Prognose
- Lawinen: Bericht des LWD Vorarlberg im Format CAAMLv6

## Danach
1. Gruppe mit Live-Standort und Rangliste (Firebase).
2. Android-APK mit Aufnahme bei gesperrtem Bildschirm.
