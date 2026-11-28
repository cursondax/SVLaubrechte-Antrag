# SV Lau-Brechte – Online-Beitrittserklärung

Mobile-first Web-App für den **Schützenverein Lau-Brechte e.V., Ochtrup** zur digitalen Aufnahme von Mitgliedsanträgen.

## Features

- Startschirm: Antrag ausfüllen oder Einladungs-Link verschicken
- 5-Schritt-Wizard (Daten → Datenschutz → Foto/Film → Unterschrift → Versand)
- Unterschrift per Finger oder Stylus (Touch + Maus, retina-fähig), Vorstand fest vorab unterzeichnet
- PDF-Generierung clientseitig (pdf-lib, vendored, kein CDN)
- Pixelnah zur Vereins-Vorlage (Logo, Layout, Datenschutztext)
- Versand über die Vercel-Funktion `api/send.js` (Resend) an `info@schuetzenverein-lau-brechte.de`,
  mit PDF und JSON-Datei für „Antrag importieren“ in der Mitgliederverwaltung; Bestätigung (ohne PDF) an den Antragsteller auf Wunsch
- Pflichtfelder: Name, Straße, PLZ/Ort, Geburtsdatum, Telefon (mindestens 6 Ziffern); E-Mail freiwillig
- PDF-Vorschau als Bild der ganzen Seite, Antippen öffnet ein Vollbild mit Zoom
- Versand fehlgeschlagen oder ohne Internet: Hinweis mit Vereinsadresse zum Kopieren und „PDF teilen“
  (Handy: Teilen-Menü mit PDF-Anhang, sonst Download)
- PDF-Download als Rückfallweg
- Einladungs-Links mit Vorbelegung (`?vorname=…&nachname=…&einlader=…`), Generator (`?gen=1`) und Knopf „Einladen“
- PWA — installierbar, offline-fähig
- Hell und dunkel nach Systemeinstellung
- Keine externen Tracker, keine Bankverbindungs-Erhebung

## Design FOREST CHROME (seit 28.11.2026)

Gleiches Designsystem wie die Mitgliederverwaltung: Variablen `--fc-tanne`, `--fill`, `--accent` usw. im Stilteil,
Glas-Ebenen für Karten, Kopfzeile, Leiste und Blatt, Chrom nur auf Kanten (Hauptknopf, Medaille, aktiver Schritt,
PDF-Rahmen). Systemschrift, Linien-Symbole als SVG-Block, keine Emoji.

- Startschirm mit großem Original-Logo (`logo-orig.png`, im Dunkeln `logo-white.png`), in den Schritten kompakte Kopfzeile
  mit Adler-Medaille (`logo-vogel-pdf.png`) und „Schritt n von 5 · Name“
- Hinweise erscheinen am Feld statt als Popup, Zurück/Weiter bleiben am Handy unten stehen
- Nach dem Absenden eine Erfolgsansicht, ein zweites Absenden ist gesperrt
- Ab 1024 px: Schrittliste links, Inhalt Mitte, in Schritt 5 das PDF rechts
- Das Unterschriftsfeld bleibt in beiden Modi weißes Papier (Puffer 600 × 180, Strich `#1a1a1a`)

Unverändert geblieben: PDF-Code und Anker, `api/send.js`, `padd.js`, Rechtstexte, Element-IDs, Adress-Parameter, JSON-Format.

## Schutz der Versandfunktion (seit 29.11.2026)

- Nur Anfragen von `https://sv-laubrechte-antrag.vercel.app` und den eigenen Vercel-Vorschauen
  (`…-cursondaxs-projects.vercel.app`). **Kommt eine eigene Domain dazu, in `ERLAUBTE_HERKUNFT` eintragen.**
- Server prüft: echtes PDF bis 300 KB, Feldlängen und Formate; Steuerzeichen werden entfernt.
- Unsichtbares Kontrollfeld (`f-hp`) und Mindestzeit 15 s gegen Bots.
- Keine Personendaten im Vercel-Protokoll.
- Die Bestätigung an den Antragsteller hat keinen PDF-Anhang mehr.

## Stack

- Single-File-HTML + `vendor/`
- pdf-lib 1.17.1 (lokal) erzeugt das PDF
- pdf.js 3.11.174 Legacy (lokal, `vendor/pdfjs/`, Apache-2.0) zeichnet nur die Vorschau; wird ab Schritt 4 im Hintergrund
  geladen, die Seite wird direkt als Zeichenfläche gezeigt (kein JPEG-Umweg)
- Vercel-Funktion `api/send.js` mit Resend (`RESEND_API_KEY` in Vercel)
- Service Worker (network-first HTML, cache-first Assets)
- Deploy: Vercel (Auto-Deploy bei Push auf `main`)

## Version

Unten in der Fußzeile steht „Version N · Stand TT.MM.JJJJ“. N ist dieselbe Nummer wie `CACHE_VERSION`
in `sw.js` (`svlb-antrag-vN`). Bei jedem Release beide zusammen hochzählen und das Datum anpassen.

## Lokal entwickeln

```bash
python -m http.server 8765
# http://localhost:8765
```

Lokal gibt es kein `/api/send`: „Antrag absenden“ schlägt dort mit HTTP 501 fehl, es geht keine Mail raus.

## PDF-Koordinaten

In `index.html` → `COORDS`-Objekt — bei Bedarf nachjustieren.
A4 = 595×842 pt, Origin unten-links.

## Verein

Schützenverein Lau-Brechte e.V., Ochtrup · seit 1645

## PADD-Modus (Aufruf über die Enterprise)

`padd.js` zeigt die App im Tablet-Gehäuse der USS Enterprise, aber nur beim Aufruf mit `?padd=1`
(so öffnet sie die Enterprise-App unter https://ncc1701d.vercel.app). Ein normaler Aufruf bleibt
unverändert. Die App läuft dabei in einem Rahmen von derselben Adresse und nutzt deshalb dieselben
Daten und dieselbe Anmeldung. Die Datei ist in allen Apps identisch; Änderungen überall gleich übernehmen.
