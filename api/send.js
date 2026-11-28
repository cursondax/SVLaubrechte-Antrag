// Vercel Serverless Function — sendet Beitrittserklärung als E-Mail mit PDF- und JSON-Anhang
// Erwartet POST mit { pdfBase64, name, str, plzort, gebdat, tel, mail, copyToApplicant,
//                     vorstandConfirmed, aufnahmeDatum, photoConsent, kontrollfeld, dauerSek }
// Die JSON-Datei kann der Vorstand in die Mitgliederverwaltung importieren.
//
// Schutz (FOREST CHROME, S1–S5, 29.11.2026):
//   S1  keine Personendaten im Vercel-Protokoll, nur Versandnummern und Fehlerarten
//   S2  nur Anfragen von der eigenen Seite (Produktion und eigene Vercel-Vorschauen)
//   S3  Eingaben und PDF werden geprüft (echtes PDF, höchstens 300 KB, Feldlängen, Formate)
//   S4  unsichtbares Kontrollfeld und Mindestzeit gegen Bots
//   S5  Bestätigung an den Antragsteller ohne PDF-Anhang
import { Resend } from 'resend';

const VEREIN_MAIL = 'info@schuetzenverein-lau-brechte.de';
// Verifizierte Vereins-Domain bei Resend (DKIM/SPF gesetzt am 04.06.2026)
const FROM = 'SV Lau-Brechte Beitrittserklärung <antrag@schuetzenverein-lau-brechte.de>';

// S2: erlaubte Herkunft. Eigene Domain dazu nehmen, falls die App einmal unter einer anderen Adresse läuft.
const ERLAUBTE_HERKUNFT = [
  /^https:\/\/sv-laubrechte-antrag\.vercel\.app$/,
  /^https:\/\/sv-laubrechte-antrag-[a-z0-9-]+-cursondaxs-projects\.vercel\.app$/
];

const PDF_MAX_BYTES = 300 * 1024;          // normale Anträge haben etwa 65 KB
const MIN_DAUER_SEK = 15;                   // schneller füllt kein Mensch den Antrag aus
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATUM_RE = /^\d{2}\.\d{2}\.\d{4}$/;
const STEUERZEICHEN = /[\u0000-\u001F\u007F\u2028\u2029]/g;

function herkunftErlaubt(origin) {
  return typeof origin === 'string' && ERLAUBTE_HERKUNFT.some(r => r.test(origin));
}

// Text bereinigen: Steuerzeichen raus, Länge begrenzt. null = ungültig.
function text(v, max) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const t = v.replace(STEUERZEICHEN, ' ').replace(/\s+/g, ' ').trim();
  return t.length > max ? null : t;
}

function ungueltig(res, was) {
  console.warn('[send] abgelehnt:', was);
  return res.status(400).json({ error: 'Ungültige Angaben (' + was + '). Bitte schicke das PDF selbst an ' + VEREIN_MAIL + '.' });
}

export default async function handler(req, res) {
  const origin = req.headers && req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (herkunftErlaubt(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(herkunftErlaubt(origin) ? 204 : 403).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // S2: nur von der eigenen Seite
  if (!herkunftErlaubt(origin)) {
    console.warn('[send] fremde Herkunft abgelehnt');
    return res.status(403).json({ error: 'Versand nur über die Antrags-Seite des Vereins möglich.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'RESEND_API_KEY ist nicht konfiguriert. Bitte in Vercel Environment Variables setzen.' });
  }

  let body = req.body;
  // Vercel parsed JSON nur wenn Content-Type passt — sonst manuell
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Body ist kein gültiges JSON' }); }
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Body fehlt' });

  // S4: Kontrollfeld ist für Menschen unsichtbar. Gefüllt = Bot, still verwerfen.
  if (typeof body.kontrollfeld === 'string' && body.kontrollfeld.trim() !== '') {
    console.warn('[send] Kontrollfeld gefüllt, verworfen');
    return res.status(200).json({ ok: true });
  }
  // S4: Mindestzeit. Ältere App-Stände senden keine Zeit, dann wird nicht geprüft.
  if (typeof body.dauerSek === 'number' && body.dauerSek < MIN_DAUER_SEK) {
    console.warn('[send] zu schnell ausgefüllt:', body.dauerSek, 's');
    return res.status(400).json({ error: 'Das ging zu schnell. Bitte versuche es in einem Moment noch einmal oder schicke das PDF selbst an ' + VEREIN_MAIL + '.' });
  }

  // S3: Eingaben prüfen
  const name = text(body.name, 120);
  const str = text(body.str, 120);
  const plzort = text(body.plzort, 80);
  const gebdat = text(body.gebdat, 10);
  const tel = text(body.tel, 40);
  const mail = text(body.mail, 120);
  const aufnahmeDatum = text(body.aufnahmeDatum, 10);
  const photoConsent = body.photoConsent === 'ja' || body.photoConsent === 'nein' ? body.photoConsent : null;
  const copyToApplicant = body.copyToApplicant === true;
  const vorstandConfirmed = body.vorstandConfirmed === true;
  const pdfBase64 = body.pdfBase64;

  if (!name || name.length < 2) return ungueltig(res, 'Name');
  if (!str) return ungueltig(res, 'Straße');
  if (!plzort) return ungueltig(res, 'PLZ und Ort');
  if (!gebdat || !DATUM_RE.test(gebdat)) return ungueltig(res, 'Geburtsdatum');
  if (tel === null) return ungueltig(res, 'Telefon');
  if (mail === null || (mail && !MAIL_RE.test(mail))) return ungueltig(res, 'E-Mail');
  if (aufnahmeDatum === null || (aufnahmeDatum && !DATUM_RE.test(aufnahmeDatum))) return ungueltig(res, 'Aufnahmedatum');
  if (body.photoConsent !== undefined && body.photoConsent !== null && photoConsent === null) return ungueltig(res, 'Foto-Einwilligung');

  if (typeof pdfBase64 !== 'string' || !pdfBase64) return ungueltig(res, 'PDF fehlt');
  // PDF-Größe begrenzen, bevor dekodiert wird (Base64 ist rund 4/3 so groß)
  if (pdfBase64.length > Math.ceil(PDF_MAX_BYTES * 4 / 3) + 4) return res.status(413).json({ error: 'PDF zu groß' });
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(pdfBase64)) return ungueltig(res, 'PDF');
  const buffer = Buffer.from(pdfBase64, 'base64');
  const istPdf = buffer.length > 100
    && buffer.subarray(0, 5).toString('latin1') === '%PDF-'
    && buffer.subarray(Math.max(0, buffer.length - 1024)).toString('latin1').includes('%%EOF');
  if (!istPdf) return ungueltig(res, 'PDF');

  try {
    const resend = new Resend(apiKey);
    const cleanName = String(name).replace(/[^a-zA-Z0-9äöüÄÖÜß _-]/g, '').replace(/\s+/g, '_');
    const filename = `Beitrittserklaerung_${cleanName || 'Antrag'}.pdf`;

    // JSON mit Rohdaten — für Import in die Mitgliederverwaltung (Format unverändert).
    const antragData = {
      type: 'svlb-antrag',
      version: 1,
      submittedAt: new Date().toISOString(),
      name: name || '',
      str: str || '',
      plzort: plzort || '',
      gebdat: gebdat || '',
      tel: tel || '',
      mail: mail || '',
      photoConsent: photoConsent || null,
      vorstandConfirmed: !!vorstandConfirmed,
      aufnahmeDatum: aufnahmeDatum || ''
    };
    const jsonFilename = `antrag_${cleanName || 'Antrag'}.json`;
    const jsonBuffer = Buffer.from(JSON.stringify(antragData, null, 2), 'utf-8');

    const wantsCopy = copyToApplicant && !!mail;
    // S1: keine Namen oder Adressen ins Protokoll
    console.log('[send] Antrag angenommen | Bestätigung an Antragsteller:', wantsCopy);

    // Gemeinsamer HTML-Header (Logo + Banner)
    const header = `<tr><td style="background:linear-gradient(135deg,#1e4d2b 0%,#143820 100%);background-color:#1e4d2b;padding:28px 20px 22px;text-align:center;color:#fff">
      <img src="https://sv-laubrechte-antrag.vercel.app/logo-white.png" alt="Schützenverein Lau-Brechte e.V." width="140" style="display:block;margin:0 auto 8px;max-width:140px;height:auto;border:0;outline:none">
      <div style="font-size:.8rem;letter-spacing:2px;opacity:.85;margin-top:2px;font-style:italic">seit 1645</div>
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid rgba(255,255,255,.22);font-size:.98rem;font-weight:600">__TITLE__</div>
    </td></tr>`;

    const eckdaten = `<h3 style="color:#1e4d2b;margin-top:24px;margin-bottom:8px;font-size:1rem">Eckdaten</h3>
        <table style="width:100%;border-collapse:collapse;font-size:.95rem">
          <tr><td style="padding:6px 0;width:140px;color:#666">Name, Vorname</td><td style="padding:6px 0;font-weight:600">${esc(name)}</td></tr>
          <tr><td style="padding:6px 0;color:#666">Straße, Nr.</td><td style="padding:6px 0">${esc(str)}</td></tr>
          <tr><td style="padding:6px 0;color:#666">PLZ, Ort</td><td style="padding:6px 0">${esc(plzort)}</td></tr>
          <tr><td style="padding:6px 0;color:#666">Geburtsdatum</td><td style="padding:6px 0">${esc(gebdat)}</td></tr>
          ${tel ? `<tr><td style="padding:6px 0;color:#666">Telefon</td><td style="padding:6px 0">${esc(tel)}</td></tr>` : ''}
          ${mail ? `<tr><td style="padding:6px 0;color:#666">E-Mail</td><td style="padding:6px 0">${esc(mail)}</td></tr>` : ''}
        </table>`;

    function wrap(bodyInner, title){
      return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="margin:0;padding:0;background:#eceae3;font-family:Arial,Helvetica,sans-serif;color:#222;line-height:1.5">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="max-width:600px;width:100%;margin:0 auto;background:#fff;border-collapse:collapse">
          ${header.replace('__TITLE__', '📋 ' + esc(title))}
          <tr><td style="background:#f7f7f4;padding:22px 24px">${bodyInner}</td></tr>
        </table>
      </body></html>`;
    }

    // 1) Mail an den Vorstand — mit PDF + JSON-Import-Datei.
    const vorstandHtml = wrap(
      `<p>Eine neue Beitrittserklärung wurde online eingereicht. Das ausgefüllte und unterschriebene PDF findet ihr im Anhang.</p>
       ${eckdaten}
       <p style="margin-top:20px;font-size:.9rem;background:#fff;padding:10px 12px;border-left:3px solid #5a8c3e;color:#444"><strong>Tipp:</strong> Die mitgeschickte Datei <code>${esc(jsonFilename)}</code> kann direkt in der Mitgliederverwaltung über &bdquo;Antrag importieren&ldquo; geladen werden — dann wird der Interessent als neuer Eintrag (Bezirk noch offen) angelegt.</p>
       <p style="margin-top:20px;font-size:.85rem;color:#888">— Automatisch generiert vom Online-Antrag unter <a href="https://sv-laubrechte-antrag.vercel.app/" style="color:#1e4d2b">sv-laubrechte-antrag.vercel.app</a></p>`,
      'Neue Beitrittserklärung'
    );

    const vorstandResult = await resend.emails.send({
      from: FROM,
      to: [VEREIN_MAIL],
      subject: `Neue Beitrittserklärung — ${name}`,
      html: vorstandHtml,
      attachments: [
        { filename, content: buffer },
        { filename: jsonFilename, content: jsonBuffer }
      ]
    });
    console.log('[send] Vorstand-Mail:', vorstandResult.data?.id || '-');
    if (vorstandResult.error) {
      console.error('[send] Resend-Fehler Vorstand:', vorstandResult.error.name || 'unbekannt');
      return res.status(500).json({ error: vorstandResult.error.message || 'Mail an Vorstand fehlgeschlagen' });
    }

    // 2) Optional: Bestätigung an den Antragsteller — S5: ohne PDF-Anhang.
    let applicantResult = null;
    if (wantsCopy){
      const applicantHtml = wrap(
        `<p>Hallo${name ? ' ' + esc(name.split(',')[1] ? name.split(',')[1].trim() : name) : ''},</p>
         <p>vielen Dank für deinen Beitrittsantrag beim Schützenverein Lau-Brechte e.V. — wir freuen uns auf dich!</p>
         <p>Deine unterschriebene Beitrittserklärung ist beim Vorstand angekommen. Für deine Unterlagen kannst du sie in der Antrags-App mit &bdquo;PDF herunterladen&ldquo; speichern.</p>
         <p>Der Vorstand meldet sich in den nächsten Tagen bei dir, um die Aufnahme zu bestätigen und die weiteren Schritte abzustimmen.</p>
         ${eckdaten}
         <p style="margin-top:24px">Schützengrüße<br><strong>Der Vorstand</strong><br>Schützenverein Lau-Brechte e.V., Ochtrup</p>
         <p style="margin-top:20px;font-size:.85rem;color:#888">— Diese E-Mail wurde automatisch versendet als Bestätigung deiner Online-Beitrittserklärung.</p>`,
        'Deine Beitrittserklärung'
      );
      applicantResult = await resend.emails.send({
        from: FROM,
        to: [mail],
        subject: `Deine Beitrittserklärung — Schützenverein Lau-Brechte e.V.`,
        html: applicantHtml
      });
      console.log('[send] Bestätigung:', applicantResult.data?.id || '-');
      if (applicantResult.error){
        // Fehler bei der Bestätigung ist nicht schlimm — die Vorstand-Mail ist schon raus.
        console.error('[send] Resend-Fehler Bestätigung:', applicantResult.error.name || 'unbekannt');
      }
    }

    return res.status(200).json({
      ok: true,
      vorstandId: vorstandResult.data?.id,
      applicantId: applicantResult?.data?.id || null,
      applicantError: applicantResult?.error?.message || null,
      wantsCopy
    });
  } catch (e) {
    console.error('[send] Fehler:', (e && e.name) || 'unbekannt');
    return res.status(500).json({ error: e.message || 'Unbekannter Fehler' });
  }
}

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
