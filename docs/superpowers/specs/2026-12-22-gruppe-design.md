# Gruppe: Live-Standort und Rangliste

**Zweck:** 5 bis 6 Kollegen sehen sich am Berg und vergleichen den Tag und die Saison. Kosten: keine.

## Ansätze
- **Firebase Realtime Database über REST und EventSource (gewählt).** Keine Bibliothek, kostenloser Spark-Tarif ohne Zahlungsmittel. Grenzen: 100 Verbindungen, 1 GB Speicher, 360 MB Download am Tag.
- Firebase-SDK mit Anmeldung: rund 100 KB mehr und ein Login je Person, für eine feste Gruppe ohne Nutzen.
- Direkt von Handy zu Handy (WebRTC): bricht im Mobilfunknetz oft ab und braucht trotzdem einen Server.

## Entscheidungen
- **Einladung = Link** `#gruppe/<Schlüssel>/<Name>`. Wer den Link hat, gehört dazu. Kein Konto.
- **Ende-zu-Ende verschlüsselt** (AES-GCM). Der Schlüssel steht nur im Link hinter `#` und erreicht keinen Server. In der Datenbank liegen Gruppen-Kennung (Hash), Geräte-Kennung, Zeit und Geheimtext.
- **Standort nur während einer Aufnahme** und abschaltbar. Nach dem Beenden wird er überschrieben.
- Senden alle 15 s, Empfang nur bei sichtbarer App und nicht in „In die Tasche“ (Akku, Datenmenge).
- Das Alter jedes Standorts ist immer sichtbar. Ab 5 min wird er grau, nach 12 h verschwindet er.
- Rangliste: heute oder Saison, nach Abfahrt, Tempo, Strecke oder Aufstieg. Vorgabe ist Abfahrt, nicht Tempo.
- iPhone: Safari und die App auf dem Home-Bildschirm haben getrennte Speicher. Darum lässt sich der Link auch in Skeet einfügen.
- Ohne eingetragene Datenbank (`DB` in `js/group.js`) bleibt der Knopf verborgen.

## Nicht dabei
Mehrere Gruppen gleichzeitig, Chat, Push, Rangliste über Fremde.

## Dateien
`js/crew.js` (Rechnung und Verschlüsselung, mit Tests), `js/group.js` (Netz und Ansicht), `tools/fake-db.mjs` (Datenbank für die Entwicklung), `database.rules.json` (Regeln für Firebase).
