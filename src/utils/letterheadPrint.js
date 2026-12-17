import { CLINIC_INFO } from '../constants/versioning.js';

export const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Gera o HTML completo A4 do Papel Timbrado oficial da Sttudio Sorriso.
 * Utilizado como modelo único e universal para todos os documentos da clínica.
 */
export function buildLetterheadHtml({
  documentTitle = '',
  patientName = '',
  patientCpf = '',
  dateText = '',
  bodyHtml = '',
  plainText = '',
  clinicProfile = null,
  dentistName = '',
  dentistCro = '',
  patientSignatureUrl = null,
  patientSignatureLabel = 'Assinatura do Paciente / Responsável',
  patientSignedAt = null,
  includePatientSignatureSpace = false,
  includeDentistSignatureSpace = true,
  includeDentistSignatureLine = false
}) {
  const resolvedClinicName = clinicProfile?.clinicName || CLINIC_INFO.name;
  const resolvedAddress = clinicProfile?.clinicAddress || CLINIC_INFO.address;
  const resolvedPhone = clinicProfile?.clinicPhone || CLINIC_INFO.phone;
  const resolvedEmail = clinicProfile?.clinicEmail || CLINIC_INFO.email;
  const resolvedInstagram = clinicProfile?.clinicInstagram || CLINIC_INFO.instagram;
  const resolvedDentistName = dentistName || clinicProfile?.principalDentistName || CLINIC_INFO.dentistName;
  const resolvedDentistCro = dentistCro || clinicProfile?.principalDentistCro || CLINIC_INFO.croShort;

  const formattedDate =
    dateText || new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const resolvedOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const avatarSrc = `${resolvedOrigin}${CLINIC_INFO.avatarUrl}`;

  const contentSection = bodyHtml
    ? bodyHtml
    : `<div class="plain-body">${escapeHtml(plainText).replace(/\n/g, '<br/>')}</div>`;

  const hasPatientBox = Boolean(patientSignatureUrl || includePatientSignatureSpace);

  const dentistBlockHtml = includeDentistSignatureSpace
    ? `<div class="dentist-stamp">
         ${includeDentistSignatureLine ? '<div class="sig-line sig-line-dentist"></div>' : ''}
         <div>Data: ${escapeHtml(formattedDate)}</div>
         <div><strong>${escapeHtml(resolvedDentistName)}</strong></div>
         <div>${escapeHtml(resolvedDentistCro)}</div>
       </div>`
    : '';

  const signatureSection = hasPatientBox
    ? `<div class="sig-row">
         <div class="sig-box">
           ${patientSignatureUrl ? `<img src="${patientSignatureUrl}" alt="Assinatura" class="sig-img" />` : '<div class="sig-spacer"></div>'}
           <div class="sig-line"></div>
           <div class="sig-caption">${escapeHtml(patientSignatureLabel)}</div>
           ${patientSignedAt ? `<div class="sig-date">Assinado digitalmente em ${escapeHtml(patientSignedAt)}</div>` : ''}
         </div>
         ${includeDentistSignatureSpace ? `<div class="sig-box">${dentistBlockHtml}</div>` : ''}
       </div>`
    : includeDentistSignatureSpace
      ? `<div class="dentist-block">
           ${includeDentistSignatureLine ? '<div class="sig-line sig-line-left"></div>' : ''}
           <div>Data: ${escapeHtml(formattedDate)}</div>
           <div><strong>${escapeHtml(resolvedDentistName)}</strong></div>
           <div>${escapeHtml(resolvedDentistCro)}</div>
         </div>`
      : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(documentTitle || 'DOCUMENTO')} — ${escapeHtml(resolvedClinicName)}</title>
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
      padding: 18mm 18mm 32mm 18mm;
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
      margin-bottom: 13mm;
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
      margin: 0 0 11mm 0;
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
      word-break: break-word;
    }
    .doc-body p { margin: 0 0 8px 0; }
    .doc-body ul, .doc-body ol { margin: 6px 0 10px 0; padding-left: 22px; }
    .doc-body hr { border: 0; border-top: 1px solid rgba(114, 38, 55, 0.25); margin: 12px 0; }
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
      gap: 28px;
    }
    .sig-box {
      flex: 1;
    }
    .sig-spacer {
      height: 44px;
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
      margin-bottom: 5px;
    }
    .sig-line-left {
      width: 240px;
      margin-bottom: 8px;
    }
    .sig-line-dentist {
      width: 220px;
      margin-left: auto;
      margin-bottom: 8px;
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

      ${documentTitle ? `<h1 class="doc-title">${escapeHtml(documentTitle)}</h1>` : ''}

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
        <span>${escapeHtml(resolvedAddress)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-whats">✆</span>
        <span>${escapeHtml(resolvedPhone)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-dark">✉</span>
        <span>${escapeHtml(resolvedEmail)}</span>
      </div>
      <div class="footer-item">
        <span class="footer-icon icon-ig">◎</span>
        <span>${escapeHtml(resolvedInstagram)}</span>
      </div>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Imprime qualquer documento da empresa diretamente na folha de rosto oficial (Papel Timbrado A4)
 * usando um iframe oculto para funcionar sem bloqueio de pop-up dentro de iframes e navegadores.
 */
export function openLetterheadDocument(options) {
  if (typeof document === 'undefined') return false;
  const html = buildLetterheadHtml(options);

  const existing = document.getElementById('sttudio-letterhead-print-frame');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'sttudio-letterhead-print-frame';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!frameDoc) return false;

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Erro ao acionar impressão do papel timbrado:', e);
    }
  };

  setTimeout(triggerPrint, 320);
  return true;
}

/**
 * Abre um link externo (ex: WhatsApp) usando ancora HTML sem depender de window.open.
 */
export function openExternalLinkSafe(url) {
  if (typeof document === 'undefined' || !url) return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
