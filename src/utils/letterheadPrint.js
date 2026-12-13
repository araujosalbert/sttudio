import { CLINIC_INFO } from '../constants/versioning.js';

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Gera e abre a folha de rosto oficial da Sttudio Sorriso (baseada no Receituário oficial)
 * para qualquer documento do sistema (Receituário, Orçamento, Comprovante, Declaração, TCLE/LGPD).
 */
export function openLetterheadDocument({
  documentTitle = 'DOCUMENTO CLÍNICO',
  patientName = '',
  patientCpf = '',
  dateText = '',
  bodyHtml = '',
  plainText = '',
  dentistName = CLINIC_INFO.dentistName,
  dentistCro = CLINIC_INFO.croShort,
  patientSignatureUrl = null,
  patientSignatureLabel = 'Assinatura do Paciente / Responsável',
  patientSignedAt = null
}) {
  const w = window.open('', '_blank');
  if (!w) return false;

  const formattedDate =
    dateText || new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const resolvedOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const avatarSrc = `${resolvedOrigin}${CLINIC_INFO.avatarUrl}`;

  const contentSection = bodyHtml
    ? bodyHtml
    : `<div class="plain-body">${escapeHtml(plainText).replace(/\n/g, '<br/>')}</div>`;

  const signatureSection = patientSignatureUrl
    ? `<div class="sig-row">
         <div class="sig-box">
           <img src="${patientSignatureUrl}" alt="Assinatura do paciente" class="sig-img" />
           <div class="sig-line"></div>
           <div class="sig-caption">${escapeHtml(patientSignatureLabel)}</div>
           ${patientSignedAt ? `<div class="sig-date">Assinado digitalmente em ${escapeHtml(patientSignedAt)}</div>` : ''}
         </div>
         <div class="sig-box">
           <div class="dentist-stamp">
             <div>Data: ${escapeHtml(formattedDate)}</div>
             <div><strong>${escapeHtml(dentistName)}</strong></div>
             <div>${escapeHtml(dentistCro)}</div>
           </div>
         </div>
       </div>`
    : `<div class="dentist-block">
         <div>Data: ${escapeHtml(formattedDate)}</div>
         <div><strong>${escapeHtml(dentistName)}</strong></div>
         <div>${escapeHtml(dentistCro)}</div>
       </div>`;

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(documentTitle)} — ${escapeHtml(CLINIC_INFO.name)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: 'DM Sans', 'Segoe UI', Arial, sans-serif;
      color: #1f1716;
      background: #f7eef0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-sheet {
      position: relative;
      width: 210mm;
      min-height: 297mm;
      margin: 0 auto;
      background: linear-gradient(180deg, #ffffff 0%, #fcf7f8 46%, #eed8dc 82%, #e3c4ca 100%);
      padding: 18mm 18mm 34mm 18mm;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .inner-frame {
      position: absolute;
      top: 12mm;
      left: 12mm;
      right: 12mm;
      bottom: 28mm;
      border: 1.5px solid rgba(255, 255, 255, 0.92);
      pointer-events: none;
      z-index: 1;
    }
    .watermark {
      position: absolute;
      left: -18mm;
      bottom: 18mm;
      width: 118mm;
      opacity: 0.14;
      pointer-events: none;
      z-index: 0;
      filter: sepia(0.25) saturate(0.7);
    }
    .content-layer {
      position: relative;
      z-index: 2;
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .brand-header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-bottom: 14mm;
    }
    .brand-avatar {
      width: 56px;
      height: 56px;
      object-fit: contain;
    }
    .brand-wordmark {
      display: flex;
      flex-direction: column;
      line-height: 0.96;
      color: #6b4c39;
      font-weight: 700;
      font-size: 27px;
      letter-spacing: -0.02em;
    }
    .doc-title {
      text-align: center;
      color: #722637;
      font-size: 19px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin: 0 0 12mm 0;
    }
    .patient-line {
      font-size: 14px;
      margin-bottom: 8mm;
      color: #1f1716;
    }
    .patient-line strong {
      font-weight: 700;
    }
    .doc-body {
      font-size: 13.5px;
      line-height: 1.7;
      color: #1f1716;
      flex: 1;
    }
    .plain-body {
      white-space: normal;
      line-height: 1.75;
    }
    table.doc-table {
      width: 100%;
      border-collapse: collapse;
      margin: 12px 0;
      font-size: 12.5px;
    }
    table.doc-table th {
      text-align: left;
      padding: 8px 6px;
      border-bottom: 1.5px solid #722637;
      color: #722637;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 11px;
    }
    table.doc-table td {
      padding: 8px 6px;
      border-bottom: 1px solid rgba(114, 38, 55, 0.14);
    }
    .dentist-block {
      margin-top: 16mm;
      font-size: 13.5px;
      line-height: 1.55;
      color: #2c201e;
    }
    .sig-row {
      margin-top: 16mm;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
    }
    .sig-box {
      flex: 1;
    }
    .sig-img {
      max-height: 64px;
      max-width: 220px;
      display: block;
      margin-bottom: 4px;
    }
    .sig-line {
      border-top: 1px solid #3a2b28;
      width: 100%;
      margin-bottom: 4px;
    }
    .sig-caption {
      font-size: 11.5px;
      font-weight: 700;
      color: #2c201e;
    }
    .sig-date {
      font-size: 10px;
      color: #6b5653;
      margin-top: 2px;
    }
    .dentist-stamp {
      text-align: right;
      font-size: 13px;
      line-height: 1.5;
      color: #2c201e;
    }
    .letterhead-footer {
      position: relative;
      z-index: 2;
      margin-top: 12mm;
      padding-top: 8px;
      display: grid;
      grid-template-columns: 1.35fr 0.85fr;
      gap: 8px 18px;
      font-size: 11.5px;
      color: #2c201e;
    }
    .footer-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .footer-icon {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 700;
      color: #ffffff;
      flex-shrink: 0;
    }
    .icon-dark { background: #1c1412; }
    .icon-whats { background: #22c55e; }
    .icon-ig { background: #261c1a; }
    @media print {
      body { background: #ffffff; }
      .page-sheet { margin: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="page-sheet">
    <div class="inner-frame"></div>
    <img src="${avatarSrc}" alt="" class="watermark" />

    <div class="content-layer">
      <header class="brand-header">
        <img src="${avatarSrc}" alt="Sttudio Sorriso" class="brand-avatar" />
        <div class="brand-wordmark">
          <span>Sttudio</span>
          <span>Sorriso</span>
        </div>
      </header>

      <h1 class="doc-title">${escapeHtml(documentTitle)}</h1>

      ${
        patientName
          ? `<div class="patient-line"><strong>Nome do paciente:</strong> ${escapeHtml(patientName)}${
              patientCpf ? ` &nbsp;·&nbsp; <strong>CPF:</strong> ${escapeHtml(patientCpf)}` : ''
            }</div>`
          : ''
      }

      <div class="doc-body">
        ${contentSection}
      </div>

      ${signatureSection}
    </div>

    <footer class="letterhead-footer">
      <div class="footer-item">
        <span class="footer-icon icon-dark">📍</span>
        <span>${escapeHtml(CLINIC_INFO.address)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-whats">✆</span>
        <span>${escapeHtml(CLINIC_INFO.phone)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-dark">✉</span>
        <span>${escapeHtml(CLINIC_INFO.email)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-ig">◎</span>
        <span>${escapeHtml(CLINIC_INFO.instagram)}</span>
      </div>
    </footer>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  w.document.write(html);
  w.document.close();
  return true;
}
