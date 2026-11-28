# pdf.js (nur für die Bildvorschau in Schritt 5)

- Paket: `pdfjs-dist` 3.11.174, Legacy-Build (läuft auch auf älteren iPhones)
- Herkunft: npm, geladen am 28.11.2026 über cdn.jsdelivr.net und unpkg.com, beide Dateien identisch
- Lizenz: Apache-2.0, Mozilla Foundation (siehe `LICENSE`)
- SHA-256 `pdf.min.js`: `978fd1b2d134a98e…`, `pdf.worker.min.js`: `38cde5311957b86b…`

Wird ab Schritt 4 im Hintergrund nachgeladen und zeichnet in Schritt 5 das fertige PDF als Bild.
Das PDF selbst erzeugt weiterhin pdf-lib (`vendor/pdf-lib/`), daran ändert pdf.js nichts.
