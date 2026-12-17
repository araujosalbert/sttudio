import React, { useEffect, useRef, useState } from 'react';
import Panel from './modules/clinic-operations/components/Panel.jsx';
import SignaturePadCanvas from './modules/patients/SignaturePadCanvas.jsx';
import PatientSearchSelect from './components/PatientSearchSelect.jsx';
import { formatTodayPtBr } from './modules/clinic-operations/utils.js';
import { openLetterheadDocument, openExternalLinkSafe, escapeHtml } from './utils/letterheadPrint.js';
import { CLINIC_INFO } from './constants/versioning.js';
import {
  FileText,
  MessageCircle,
  Building2,
  History,
  Plus,
  Printer,
  ExternalLink,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Pill,
  PenTool,
  Undo2,
  Redo2,
  Minus,
  Trash2,
  Save,
  RotateCcw,
  Search
} from 'lucide-react';

const QUICK_MEDICATIONS = [
  { name: 'Amoxicilina 500mg', qty: '01 cx', posology: 'Tomar 01 comprimido de 08 em 08 horas por 07 dias.' },
  { name: 'Ibuprofeno 600mg', qty: '01 cx', posology: 'Tomar 01 comprimido de 08 em 08 horas por 03 a 05 dias em caso de dor.' },
  { name: 'Dipirona Sódica 500mg', qty: '01 cx', posology: 'Tomar 01 comprimido de 06 em 06 horas se houver dor ou febre.' },
  { name: 'Nimesulida 100mg', qty: '01 cx', posology: 'Tomar 01 comprimido de 12 em 12 horas após as refeições por 05 dias.' },
  { name: 'Dexametasona 4mg', qty: '01 cx', posology: 'Tomar 01 comprimido por dia por 03 dias.' },
  { name: 'Digluconato de Clorexidina 0,12%', qty: '01 frasco', posology: 'Realizar bochecho suave com 15ml por 1 minuto, 2 vezes ao dia por 07 dias, sem enxaguar com água.' }
];

const DEFAULT_TEMPLATES = [
  {
    id: 'receituario',
    name: 'Receituário Odontológico',
    category: 'Prescrição',
    docTitle: 'RECEITUÁRIO',
    includePatientSig: false,
    includeDentistLine: true,
    bodyHtml:
      '<p><strong>1. Amoxicilina 500mg</strong> — 01 cx</p><p>Tomar 01 comprimido de 08 em 08 horas por 07 dias.</p><p><br/></p><p><strong>2. Dexametasona 4mg</strong> — 01 cx</p><p>Tomar 01 comprimido por dia por 03 dias.</p>'
  },
  {
    id: 'livre',
    name: 'Documento em Branco (Papel Timbrado)',
    category: 'Uso Livre (Word)',
    docTitle: '',
    includePatientSig: true,
    includeDentistLine: true,
    bodyHtml: '<p>Escreva ou cole aqui o conteúdo do documento...</p>'
  },
  {
    id: 'atestado',
    name: 'Atestado Odontológico',
    category: 'Atestado',
    docTitle: 'ATESTADO ODONTOLÓGICO',
    includePatientSig: false,
    includeDentistLine: true,
    bodyHtml:
      '<p>Atesto, para os devidos fins, que o(a) paciente acima identificado(a) esteve sob meus cuidados odontológicos nesta data, necessitando de <strong>01 (um) dia</strong> de afastamento de suas atividades laborais/escolares para repouso e recuperação.</p><p><br/></p><p>CID-10 (opcional mediante autorização do paciente): _____________</p>'
  },
  {
    id: 'comparecimento',
    name: 'Declaração de Comparecimento',
    category: 'Declaração',
    docTitle: 'DECLARAÇÃO DE COMPARECIMENTO',
    includePatientSig: false,
    includeDentistLine: true,
    bodyHtml:
      '<p>Declaramos para os devidos fins que o(a) paciente acima identificado(a) compareceu à clínica <strong>Sttudio Sorriso</strong> na data de hoje para atendimento odontológico.</p><p><br/></p><p>Horário de permanência: _____:_____ às _____:_____.</p>'
  },
  {
    id: 'consentimento',
    name: 'Termo de Consentimento Informado',
    category: 'Consentimento',
    docTitle: 'TERMO DE CONSENTIMENTO INFORMADO',
    includePatientSig: true,
    includeDentistLine: true,
    bodyHtml:
      '<p>Declaro que recebi explicações detalhadas sobre o procedimento odontológico proposto, seus objetivos, benefícios, possíveis riscos, cuidados pós-operatórios e alternativas de tratamento.</p><p><br/></p><p>Tive oportunidade de esclarecer todas as minhas dúvidas e autorizo livremente sua realização pela equipe da clínica <strong>Sttudio Sorriso</strong>.</p>'
  },
  {
    id: 'orientacoes',
    name: 'Orientações Pós-Atendimento',
    category: 'Orientações',
    docTitle: 'ORIENTAÇÕES PÓS-ATENDIMENTO',
    includePatientSig: false,
    includeDentistLine: true,
    bodyHtml:
      '<ul><li>Manter repouso relativo nas primeiras 24 horas e evitar esforços físicos intensos.</li><li>Dar preferência a alimentos pastosos, mornos ou frios nas primeiras 48 horas.</li><li>Não realizar bochechos vigorosos nem utilizar canudos nas primeiras 24 horas.</li><li>Seguir rigorosamente a medicação prescrita no receituário.</li></ul><p><br/></p><p>Em caso de dúvidas ou intercorrências, entre em contato pelo WhatsApp <strong>(75) 98709-1824</strong>.</p>'
  }
];

function sanitizeEditorHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export default function ClinicOperations({
  patients = [],
  dentists = [],
  preselectedPatientId = '',
  remoteTemplates = null,
  remoteClinicName = '',
  remoteClinicProfile = null,
  issuedDocuments = [],
  onSaveRemoteTemplate,
  onDeleteRemoteTemplate,
  onSaveRemoteClinicName,
  onSaveRemoteClinicProfile,
  onSaveIssuedDocument,
  onDeleteIssuedDocument,
}) {
  const [section, setSection] = useState('documents');
  const [templates, setTemplates] = useState(() => {
    const saved = Array.isArray(remoteTemplates) && remoteTemplates.length > 0 ? remoteTemplates : [];
    if (saved.length > 0) {
      const merged = [...saved];
      DEFAULT_TEMPLATES.forEach((def) => {
        if (!merged.some((t) => t.id === def.id)) merged.push(def);
      });
      return merged;
    }
    return DEFAULT_TEMPLATES;
  });

  const buildProfileState = (src, fallbackName) => ({
    clinicName: src?.clinicName || fallbackName || CLINIC_INFO.name,
    clinicSubtitle: src?.clinicSubtitle || CLINIC_INFO.subtitle || 'Odontologia Especializada',
    clinicEmail: src?.clinicEmail || CLINIC_INFO.email,
    clinicPhone: src?.clinicPhone || CLINIC_INFO.phone,
    clinicAddress: src?.clinicAddress || CLINIC_INFO.address,
    clinicCityState: src?.clinicCityState || CLINIC_INFO.cityState || 'São Paulo - SP',
    clinicInstagram: src?.clinicInstagram || CLINIC_INFO.instagram,
    principalDentistName: src?.principalDentistName || CLINIC_INFO.dentistName,
    principalDentistCro: src?.principalDentistCro || CLINIC_INFO.croShort,
  });

  const [clinicProfileForm, setClinicProfileForm] = useState(() =>
    buildProfileState(remoteClinicProfile, remoteClinicName)
  );
  const clinicName = clinicProfileForm.clinicName;
  const [historySearch, setHistorySearch] = useState('');

  const [selectedPatientId, setSelectedPatientId] = useState(preselectedPatientId || patients[0]?.id || '');
  const [customPatientName, setCustomPatientName] = useState('');
  const [customPatientCpf, setCustomPatientCpf] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('receituario');
  const [docTitle, setDocTitle] = useState('RECEITUÁRIO');
  const [professional, setProfessional] = useState(dentists[0]?.name || clinicProfileForm.principalDentistName || CLINIC_INFO.dentistName);
  const [docDate, setDocDate] = useState(formatTodayPtBr());

  // Rich text editor state (DOM ref keeps cursor stable while typing like Word)
  const editorRef = useRef(null);
  const [editorHtml, setEditorHtml] = useState(DEFAULT_TEMPLATES[0].bodyHtml);

  // Medication builder state
  const [medName, setMedName] = useState('');
  const [medQty, setMedQty] = useState('01 cx');
  const [medPosology, setMedPosology] = useState('');

  // Signature block state at the bottom of the letterhead
  const [includePatientSig, setIncludePatientSig] = useState(false);
  const [includeDentistLine, setIncludeDentistLine] = useState(true);
  const [showDigitalSigDrawer, setShowDigitalSigDrawer] = useState(false);
  const [digitalSigUrl, setDigitalSigUrl] = useState(null);

  // Save custom template state
  const [newTemplateName, setNewTemplateName] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // WhatsApp tab state
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState(
    'Olá, {{paciente}}! Aqui é da clínica {{clinica}}. Podemos confirmar sua presença no próximo atendimento?'
  );

  useEffect(() => {
    if (preselectedPatientId) {
      setSelectedPatientId(preselectedPatientId);
      setCustomPatientName('');
      setCustomPatientCpf('');
      setSection('documents');
    }
  }, [preselectedPatientId]);

  useEffect(() => {
    if (Array.isArray(remoteTemplates) && remoteTemplates.length > 0) {
      const merged = [...DEFAULT_TEMPLATES];
      remoteTemplates.forEach((rt) => {
        const idx = merged.findIndex((t) => t.id === rt.id);
        if (idx >= 0) merged[idx] = rt;
        else merged.push(rt);
      });
      setTemplates(merged);
    }
  }, [remoteTemplates]);

  useEffect(() => {
    setClinicProfileForm(buildProfileState(remoteClinicProfile, remoteClinicName));
  }, [remoteClinicProfile, remoteClinicName]);

  // Sync editor DOM only when switching templates or resetting
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== editorHtml) {
      editorRef.current.innerHTML = editorHtml;
    }
  }, [selectedTemplateId]);

  const patient = patients.find((p) => p.id === selectedPatientId);
  const effectivePatientName = customPatientName.trim() || patient?.name || '';
  const effectivePatientCpf = customPatientCpf.trim() || patient?.cpf || '';
  const dentistObj = dentists.find((d) => d.name === professional);

  const showNotice = (msg) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3200);
  };

  const handleSelectTemplate = (tpl) => {
    setSelectedTemplateId(tpl.id);
    setDocTitle(tpl.docTitle ?? '');
    setIncludePatientSig(Boolean(tpl.includePatientSig));
    setIncludeDentistLine(tpl.includeDentistLine !== false);
    const nextHtml = tpl.bodyHtml || '<p><br/></p>';
    setEditorHtml(nextHtml);
    if (editorRef.current) {
      editorRef.current.innerHTML = nextHtml;
    }
  };

  const syncEditorFromDom = () => {
    if (editorRef.current) {
      setEditorHtml(editorRef.current.innerHTML);
    }
  };

  const execWordCommand = (command, value = null) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    try {
      document.execCommand(command, false, value);
      syncEditorFromDom();
    } catch (e) {
      console.warn('Comando de edição indisponível:', command, e);
    }
  };

  const insertSnippetIntoEditor = (snippetHtml) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.anchorNode)) {
      try {
        document.execCommand('insertHTML', false, snippetHtml);
        syncEditorFromDom();
        return;
      } catch (e) {}
    }
    const nextHtml = `${editorRef.current.innerHTML || ''}${snippetHtml}`;
    editorRef.current.innerHTML = nextHtml;
    setEditorHtml(nextHtml);
  };

  const handleInsertMedication = (e) => {
    e.preventDefault();
    if (!medName.trim()) return;
    const currentText = editorRef.current?.innerText || '';
    const existingMatches = currentText.match(/^\s*\d+\./gm);
    const nextNum = existingMatches ? existingMatches.length + 1 : 1;
    const qtyLabel = medQty.trim() ? ` — ${escapeHtml(medQty.trim())}` : '';
    const posLine = medPosology.trim()
      ? `<p>${escapeHtml(medPosology.trim())}</p>`
      : '<p>Tomar conforme orientação odontológica.</p>';

    const blockHtml = `<p><strong>${nextNum}. ${escapeHtml(medName.trim())}</strong>${qtyLabel}</p>${posLine}<p><br/></p>`;
    insertSnippetIntoEditor(blockHtml);
    setMedName('');
    setMedQty('01 cx');
    setMedPosology('');
    showNotice('Medicamento inserido no receituário.');
  };

  const handleClearEditor = () => {
    const emptyHtml = '<p><br/></p>';
    setEditorHtml(emptyHtml);
    if (editorRef.current) {
      editorRef.current.innerHTML = emptyHtml;
      editorRef.current.focus();
    }
  };

  const handleSaveAsTemplate = async (e) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    const cleanBody = sanitizeEditorHtml(editorRef.current?.innerHTML || editorHtml);
    const newTpl = {
      id: `custom-${Date.now()}`,
      name: newTemplateName.trim(),
      category: 'Personalizado',
      docTitle: docTitle.trim().toUpperCase(),
      includePatientSig,
      includeDentistLine,
      bodyHtml: cleanBody
    };
    const next = [...templates, newTpl];
    setTemplates(next);
    setSelectedTemplateId(newTpl.id);
    setNewTemplateName('');
    await onSaveRemoteTemplate?.(newTpl);
    showNotice(`Modelo "${newTpl.name}" salvo no banco de dados!`);
  };

  const handleDeleteTemplate = async (tplId) => {
    const isDefault = DEFAULT_TEMPLATES.some((d) => d.id === tplId);
    if (isDefault) return;
    const next = templates.filter((t) => t.id !== tplId);
    setTemplates(next);
    await onDeleteRemoteTemplate?.(tplId);
    handleSelectTemplate(DEFAULT_TEMPLATES[0]);
    showNotice('Modelo personalizado removido.');
  };

  const resolveVariablesHtml = (rawHtml) => {
    const vars = {
      paciente: escapeHtml(effectivePatientName || '[Nome do Paciente]'),
      cpf: escapeHtml(effectivePatientCpf || '[CPF]'),
      procedimento: 'Atendimento Odontológico',
      profissional: escapeHtml(professional || clinicProfileForm.principalDentistName || CLINIC_INFO.dentistName),
      cro: escapeHtml(dentistObj?.cro || clinicProfileForm.principalDentistCro || CLINIC_INFO.croShort),
      data: escapeHtml(docDate || formatTodayPtBr()),
      clinica: escapeHtml(clinicName || CLINIC_INFO.name)
    };
    return sanitizeEditorHtml(rawHtml).replace(/{{(\w+)}}/g, (_, key) => vars[key] ?? '');
  };

  const handlePrintLetterhead = async () => {
    const currentRawHtml = editorRef.current?.innerHTML || editorHtml;
    const finalHtml = resolveVariablesHtml(currentRawHtml);
    const activeTpl = templates.find((t) => t.id === selectedTemplateId);
    const resolvedDocTitle = docTitle.trim().toUpperCase() || activeTpl?.name?.toUpperCase() || 'DOCUMENTO';
    const resolvedDentistName = professional || clinicProfileForm.principalDentistName || CLINIC_INFO.dentistName;
    const resolvedDentistCro = dentistObj?.cro || clinicProfileForm.principalDentistCro || CLINIC_INFO.croShort;

    openLetterheadDocument({
      documentTitle: resolvedDocTitle,
      patientName: effectivePatientName,
      patientCpf: effectivePatientCpf,
      dateText: docDate || formatTodayPtBr(),
      bodyHtml: finalHtml,
      clinicProfile: clinicProfileForm,
      dentistName: resolvedDentistName,
      dentistCro: resolvedDentistCro,
      patientSignatureUrl: digitalSigUrl,
      patientSignatureLabel: effectivePatientName
        ? `Assinatura — ${effectivePatientName}`
        : 'Assinatura do Paciente / Responsável',
      patientSignedAt: digitalSigUrl ? docDate || formatTodayPtBr() : null,
      includePatientSignatureSpace: includePatientSig,
      includeDentistSignatureSpace: true,
      includeDentistSignatureLine: includeDentistLine
    });

    if (onSaveIssuedDocument) {
      const plainText = (editorRef.current?.innerText || '').trim();
      await onSaveIssuedDocument({
        id: `doc-${Date.now()}`,
        patientId: patient?.id || '',
        patientName: effectivePatientName || 'Paciente não vinculado',
        patientCpf: effectivePatientCpf || '',
        category: activeTpl?.category || 'Documento',
        docTitle: resolvedDocTitle,
        dentistName: resolvedDentistName,
        dentistCro: resolvedDentistCro,
        bodyHtml: finalHtml,
        plainText,
        includePatientSig,
        includeDentistLine,
        issuedAt: `${docDate || formatTodayPtBr()} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      });
    }

    showNotice('Documento salvo no histórico e enviado para impressão.');
  };

  const handleReprintIssuedDoc = (doc) => {
    openLetterheadDocument({
      documentTitle: doc.docTitle || 'DOCUMENTO',
      patientName: doc.patientName === 'Paciente não vinculado' ? '' : doc.patientName,
      patientCpf: doc.patientCpf || '',
      dateText: (doc.issuedAt || '').split(' ')[0] || formatTodayPtBr(),
      bodyHtml: sanitizeEditorHtml(doc.bodyHtml),
      plainText: doc.plainText || '',
      clinicProfile: clinicProfileForm,
      dentistName: doc.dentistName || clinicProfileForm.principalDentistName,
      dentistCro: doc.dentistCro || clinicProfileForm.principalDentistCro,
      includePatientSignatureSpace: Boolean(doc.includePatientSig),
      includeDentistSignatureSpace: true,
      includeDentistSignatureLine: doc.includeDentistLine !== false,
    });
  };

  const sendWhatsAppLink = () => {
    const digits = (waPhone || patient?.phone || '').replace(/\D/g, '');
    if (!digits) {
      showNotice('Informe um número de telefone com DDD.');
      return;
    }
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    const text = waMessage
      .replace(/{{paciente}}/g, effectivePatientName || 'Paciente')
      .replace(/{{clinica}}/g, clinicName || CLINIC_INFO.name);
    openExternalLinkSafe(`https://wa.me/${full}?text=${encodeURIComponent(text)}`);
    showNotice('Conversa do WhatsApp aberta.');
  };

  const filteredIssuedDocs = issuedDocuments.filter((d) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(d.patientName || '').toLowerCase().includes(q) ||
      String(d.docTitle || '').toLowerCase().includes(q) ||
      String(d.category || '').toLowerCase().includes(q) ||
      String(d.dentistName || '').toLowerCase().includes(q)
    );
  });

  const nav = [
    ['documents', FileText, 'Papel Timbrado & Receituário'],
    ['history', History, `Histórico Emitido (${issuedDocuments.length})`],
    ['whatsapp', MessageCircle, 'WhatsApp'],
    ['clinic', Building2, 'Dados da Clínica']
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-wine)]">
            Folha Timbrada Oficial Sttudio Sorriso
          </p>
          <h2 className="mt-1 text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
            Papel Timbrado, Receituário & Comunicação
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
            Todos os documentos da clínica são montados e emitidos exclusivamente sobre o papel timbrado oficial A4, com editor estilo Word, prescrição de medicamentos e espaço de assinatura.
          </p>
        </div>

        {feedbackMsg && (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold shrink-0">
            {feedbackMsg}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {nav.map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={
              'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer min-h-[42px] ' +
              (section === id
                ? 'bg-[#722637] text-white shadow-xs'
                : 'border border-[var(--border-control)] bg-white text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]')
            }
          >
            <Icon size={16} className={section === id ? 'text-[#f3d4d8]' : 'text-[var(--ink-muted)]'} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {section === 'documents' && (
        <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
          {/* COLUNA ESQUERDA: MODELOS, MEDICAMENTOS & ASSINATURAS */}
          <div className="space-y-5">
            <Panel
              title="Modelos em Papel Timbrado"
              subtitle="Selecione o modelo ou use folha em branco"
              icon={FileText}
            >
              <div className="space-y-2">
                {templates.map((t) => {
                  const isCustom = !DEFAULT_TEMPLATES.some((d) => d.id === t.id);
                  const active = selectedTemplateId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={
                        'flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ' +
                        (active
                          ? 'border-[#722637] bg-[#f8eff0]'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]')
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTemplate(t)}
                        className="flex-1 text-left cursor-pointer min-w-0"
                      >
                        <span className="block text-sm font-semibold text-[var(--ink-primary)] truncate">
                          {t.name}
                        </span>
                        <span className="text-[11px] text-[var(--ink-muted)]">{t.category}</span>
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(t.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer shrink-0"
                          title="Excluir modelo personalizado"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSaveAsTemplate} className="mt-4 pt-4 border-t border-[var(--border-row)] space-y-2">
                <p className="text-[11px] font-bold uppercase text-[var(--ink-muted)]">
                  Salvar documento atual como modelo
                </p>
                <div className="flex gap-2">
                  <input
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="Nome do novo modelo..."
                    className="flex-1 min-w-0 rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#261c1a] hover:bg-[#3a2b28] px-3 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
                  >
                    <Save size={13} className="text-[#e6cdd0]" />
                    Salvar
                  </button>
                </div>
              </form>
            </Panel>

            {/* CONSTRUTOR DE MEDICAMENTOS PARA RECEITUÁRIO */}
            <Panel
              title="Inserir Medicamentos"
              subtitle="Adicione medicações diretamente no receituário"
              icon={Pill}
            >
              <form onSubmit={handleInsertMedication} className="space-y-3">
                <div>
                  <span className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1.5">
                    Atalhos Odontológicos
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_MEDICATIONS.map((qm) => (
                      <button
                        key={qm.name}
                        type="button"
                        onClick={() => {
                          setMedName(qm.name);
                          setMedQty(qm.qty);
                          setMedPosology(qm.posology);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#faf4f5] hover:bg-[#f8eff0] border border-[#e6cdd0] text-[11px] font-semibold text-[#722637] cursor-pointer transition-colors"
                      >
                        + {qm.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 text-xs font-semibold text-[var(--ink-secondary)]">
                    Medicamento e Dosagem
                    <input
                      value={medName}
                      onChange={(e) => setMedName(e.target.value)}
                      placeholder="Ex: Amoxicilina 500mg"
                      className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs outline-none focus:border-[#722637]"
                    />
                  </label>
                  <label className="col-span-1 text-xs font-semibold text-[var(--ink-secondary)]">
                    Qtd / Caixa
                    <input
                      value={medQty}
                      onChange={(e) => setMedQty(e.target.value)}
                      placeholder="01 cx"
                      className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs outline-none focus:border-[#722637]"
                    />
                  </label>
                </div>

                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  Posologia / Modo de Uso
                  <textarea
                    rows={2}
                    value={medPosology}
                    onChange={(e) => setMedPosology(e.target.value)}
                    placeholder="Ex: Tomar 01 comprimido de 08 em 08 horas por 07 dias."
                    className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs outline-none focus:border-[#722637]"
                  />
                </label>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] px-4 py-2.5 text-xs font-bold text-white cursor-pointer shadow-xs"
                >
                  <Plus size={14} />
                  Inserir Medicamento no Documento
                </button>
              </form>
            </Panel>

            {/* CONTROLES DE ASSINATURA NO FINAL */}
            <Panel
              title="Assinatura no Final do Documento"
              subtitle="Configure o bloco final de assinatura e carimbo"
              icon={PenTool}
            >
              <div className="space-y-3">
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePatientSig}
                    onChange={(e) => setIncludePatientSig(e.target.checked)}
                    className="w-4 h-4 accent-[#722637] rounded"
                  />
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    Incluir espaço para assinatura do paciente
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDentistLine}
                    onChange={(e) => setIncludeDentistLine(e.target.checked)}
                    className="w-4 h-4 accent-[#722637] rounded"
                  />
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    Incluir linha de assinatura acima do CRO
                  </span>
                </label>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIncludePatientSig(true);
                      setShowDigitalSigDrawer((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#e6cdd0] bg-[#f8eff0] hover:bg-[#f1dfe2] text-[#722637] text-xs font-semibold cursor-pointer"
                  >
                    <PenTool size={13} />
                    {showDigitalSigDrawer ? 'Ocultar Quadro de Assinatura' : 'Assinar Digitalmente na Tela'}
                  </button>
                  {digitalSigUrl && (
                    <button
                      type="button"
                      onClick={() => setDigitalSigUrl(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      Limpar Assinatura
                    </button>
                  )}
                </div>

                {showDigitalSigDrawer && (
                  <div className="pt-2">
                    <SignaturePadCanvas
                      initialDataUrl={digitalSigUrl}
                      onSaveSignature={(url) => setDigitalSigUrl(url)}
                      onClearSignature={() => setDigitalSigUrl(null)}
                    />
                  </div>
                )}
              </div>
            </Panel>
          </div>

          {/* COLUNA DIREITA: EDITOR WORD EM PAPEL TIMBRADO A4 */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-white shadow-2xs p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-row)] pb-3">
                <div>
                  <h3 className="font-display font-bold text-base text-[var(--ink-primary)]">
                    Editor em Papel Timbrado A4
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Edite livremente como no Word diretamente sobre a folha oficial da clínica.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearEditor}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    Limpar Texto
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintLetterhead}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] px-4 py-2.5 text-xs font-bold text-white cursor-pointer shadow-xs"
                  >
                    <Printer size={14} />
                    Imprimir / Salvar PDF Timbrado
                  </button>
                </div>
              </div>

              {/* METADADOS DO DOCUMENTO */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Título no Papel Timbrado
                  <input
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Ex: RECEITUÁRIO (ou vazio)"
                    className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                  />
                </label>

                <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                  <span>Paciente Cadastrado (Nome ou CPF)</span>
                  <PatientSearchSelect
                    className="mt-1 font-normal"
                    patients={patients}
                    value={selectedPatientId}
                    onChange={(nextId) => {
                      setSelectedPatientId(nextId);
                      setCustomPatientName('');
                      setCustomPatientCpf('');
                    }}
                    allowEmpty
                    emptyLabel="Sem vínculo / digitar manual"
                    placeholder="Buscar por nome ou CPF..."
                    inputSize="sm"
                  />
                </div>

                <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Nome do Paciente (opcional)
                  <input
                    value={customPatientName}
                    onChange={(e) => setCustomPatientName(e.target.value)}
                    placeholder={patient?.name || 'Digitar outro nome...'}
                    className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-xs outline-none focus:border-[#722637]"
                  />
                </label>

                <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Profissional / Data
                  <div className="mt-1 flex gap-1.5">
                    <select
                      value={professional}
                      onChange={(e) => setProfessional(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-[var(--border-control)] bg-white px-2.5 py-2 text-xs outline-none focus:border-[#722637]"
                    >
                      {dentists.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <input
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                      className="w-24 rounded-lg border border-[var(--border-control)] px-2 py-2 text-xs font-mono-tabular outline-none focus:border-[#722637]"
                    />
                  </div>
                </label>
              </div>

              {/* BARRA DE FERRAMENTAS ESTILO WORD */}
              <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-[#faf7f7] border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('bold');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Negrito"
                >
                  <Bold size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('italic');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Itálico"
                >
                  <Italic size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('underline');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Sublinhado"
                >
                  <Underline size={15} />
                </button>

                <span className="h-5 w-px bg-[var(--border-control)] mx-1" />

                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('justifyLeft');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Alinhar à esquerda"
                >
                  <AlignLeft size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('justifyCenter');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Centralizar"
                >
                  <AlignCenter size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('justifyRight');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Alinhar à direita"
                >
                  <AlignRight size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('justifyFull');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Justificar"
                >
                  <AlignJustify size={15} />
                </button>

                <span className="h-5 w-px bg-[var(--border-control)] mx-1" />

                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('insertUnorderedList');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Lista com marcadores"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('insertOrderedList');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Lista numerada"
                >
                  <ListOrdered size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('insertHorizontalRule');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Inserir linha divisória"
                >
                  <Minus size={15} />
                </button>

                <span className="h-5 w-px bg-[var(--border-control)] mx-1" />

                <select
                  defaultValue="3"
                  onChange={(e) => execWordCommand('fontSize', e.target.value)}
                  className="rounded-lg border border-[var(--border-control)] bg-white px-2 py-1 text-xs font-medium text-[var(--ink-primary)] outline-none cursor-pointer"
                  title="Tamanho da fonte"
                >
                  <option value="2">Fonte Pequena</option>
                  <option value="3">Fonte Normal</option>
                  <option value="4">Fonte Média</option>
                  <option value="5">Fonte Grande</option>
                </select>

                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('undo');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Desfazer"
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execWordCommand('redo');
                  }}
                  className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-[var(--border-control)] text-[var(--ink-primary)] cursor-pointer"
                  title="Refazer"
                >
                  <Redo2 size={15} />
                </button>

                <div className="ml-auto flex flex-wrap items-center gap-1">
                  {[
                    ['+ Paciente', effectivePatientName || '{{paciente}}'],
                    ['+ Data', docDate || formatTodayPtBr()],
                    ['+ Profissional', professional || CLINIC_INFO.dentistName]
                  ].map(([label, val]) => (
                    <button
                      key={label}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertSnippetIntoEditor(escapeHtml(val));
                      }}
                      className="px-2 py-1 rounded-lg bg-white border border-[var(--border-control)] hover:border-[#722637] text-[11px] font-semibold text-[#722637] cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* FOLHA A4 INTERATIVA DO PAPEL TIMBRADO (WYSIWYG) */}
              <div className="relative rounded-2xl border border-[#e6cdd0] bg-gradient-to-b from-white via-[#fcf7f8] to-[#ebd2d7] p-5 sm:p-10 shadow-sm overflow-hidden min-h-[620px] flex flex-col justify-between">
                {/* Moldura interna branca semelhante ao papel timbrado */}
                <div className="pointer-events-none absolute inset-3 sm:inset-5 border border-white/90 rounded-lg z-0" />

                {/* Marca d'água sutil no canto inferior esquerdo */}
                <img
                  src={CLINIC_INFO.avatarUrl}
                  alt=""
                  className="pointer-events-none absolute -left-8 bottom-12 w-56 sm:w-72 opacity-10 select-none z-0"
                />

                <div className="relative z-10 flex-1 flex flex-col">
                  {/* Cabeçalho oficial do Papel Timbrado */}
                  <div className="flex items-center justify-center gap-3 mb-7">
                    <img src={CLINIC_INFO.avatarUrl} alt={CLINIC_INFO.name} className="w-12 h-12 object-contain" />
                    <div className="leading-none text-[#6b4c39] font-display font-bold text-2xl tracking-tight">
                      <span className="block">Sttudio</span>
                      <span className="block">Sorriso</span>
                    </div>
                  </div>

                  {/* Título editado */}
                  {docTitle.trim() && (
                    <h4 className="text-center text-[#722637] font-display font-extrabold text-lg uppercase tracking-wider mb-6">
                      {docTitle}
                    </h4>
                  )}

                  {/* Linha do paciente */}
                  {effectivePatientName && (
                    <p className="text-sm text-[#1f1716] mb-5">
                      <strong>Nome do paciente:</strong> {effectivePatientName}
                      {effectivePatientCpf ? ` · CPF: ${effectivePatientCpf}` : ''}
                    </p>
                  )}

                  {/* ÁREA EDITÁVEL ESTILO WORD */}
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={syncEditorFromDom}
                    className="flex-1 min-h-[240px] text-sm leading-7 text-[#1f1716] outline-none rounded-xl p-2 -m-2 focus:ring-2 focus:ring-[#722637]/15 focus:bg-white/45 transition-colors [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                  />

                  {/* BLOCO DE ASSINATURA NO FINAL */}
                  <div className="mt-10 pt-4">
                    {includePatientSig || digitalSigUrl ? (
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                        <div className="flex-1 max-w-xs">
                          {digitalSigUrl ? (
                            <img src={digitalSigUrl} alt="Assinatura" className="max-h-14 mb-1 object-contain" />
                          ) : (
                            <div className="h-10" />
                          )}
                          <div className="border-t border-[#3a2b28] pt-1.5 text-xs font-bold text-[#2c201e]">
                            {effectivePatientName
                              ? `Assinatura — ${effectivePatientName}`
                              : 'Assinatura do Paciente / Responsável'}
                          </div>
                        </div>

                        <div className="text-left sm:text-right text-xs text-[#2c201e] leading-relaxed">
                          {includeDentistLine && (
                            <div className="border-t border-[#3a2b28] w-48 sm:ml-auto mb-1.5" />
                          )}
                          <div>Data: {docDate || formatTodayPtBr()}</div>
                          <div className="font-bold">{professional || CLINIC_INFO.dentistName}</div>
                          <div>{dentistObj?.cro || CLINIC_INFO.croShort}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[#2c201e] leading-relaxed">
                        {includeDentistLine && <div className="border-t border-[#3a2b28] w-52 mb-1.5" />}
                        <div>Data: {docDate || formatTodayPtBr()}</div>
                        <div className="font-bold">{professional || CLINIC_INFO.dentistName}</div>
                        <div>{dentistObj?.cro || CLINIC_INFO.croShort}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rodapé oficial do Papel Timbrado */}
                <div className="relative z-10 mt-8 pt-4 border-t border-[#d8bcc1]/60 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#2c201e]">
                  <div>📍 {clinicProfileForm.clinicAddress}</div>
                  <div className="sm:text-right">✆ {clinicProfileForm.clinicPhone}</div>
                  <div>✉ {clinicProfileForm.clinicEmail}</div>
                  <div className="sm:text-right">◎ {clinicProfileForm.clinicInstagram}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'history' && (
        <Panel
          title="Histórico de Documentos Emitidos"
          subtitle="Receituários, atestados, declarações e termos salvos no banco de dados para consulta e reimpressão"
          icon={History}
        >
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar por paciente, título ou categoria..."
                className="w-full rounded-xl border border-[var(--border-control)] bg-white pl-9 pr-3 py-2 text-xs sm:text-sm outline-none focus:border-[#722637]"
              />
            </div>

            {filteredIssuedDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-control)] p-8 text-center text-xs sm:text-sm text-[var(--ink-muted)]">
                Nenhum documento emitido encontrado. Ao imprimir ou salvar PDF na aba Papel Timbrado, o registro aparecerá automaticamente aqui.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-row)] rounded-xl border border-[var(--border-hairline)] bg-white overflow-hidden">
                {filteredIssuedDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-[var(--bg-subtle)]/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-[#722637]">
                          {doc.docTitle}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#f8eff0] text-[#722637] border border-[#e6cdd0]">
                          {doc.category}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                        Paciente: {doc.patientName}
                        {doc.patientCpf ? ` · CPF ${doc.patientCpf}` : ''}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        Emitido em {doc.issuedAt} · Profissional: {doc.dentistName || '-'}
                        {doc.issuedByName ? ` · Operador: ${doc.issuedByName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReprintIssuedDoc(doc)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6cdd0] bg-[#f8eff0] hover:bg-[#f1dfe2] px-3 py-2 text-xs font-semibold text-[#722637] cursor-pointer"
                      >
                        <Printer size={14} />
                        Reimprimir
                      </button>
                      {onDeleteIssuedDocument && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteIssuedDocument(doc.id);
                            showNotice('Registro do histórico excluído.');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-2 text-xs font-semibold text-rose-700 cursor-pointer"
                          title="Excluir do histórico"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}

      {section === 'whatsapp' && (
        <Panel title="Central de comunicação WhatsApp" subtitle="Prepare mensagens e abra uma conversa com o paciente" icon={MessageCircle}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="text-xs font-semibold text-[var(--ink-secondary)]">
              <span>Selecionar paciente (Nome ou CPF)</span>
              <PatientSearchSelect
                className="mt-1 font-normal"
                patients={patients}
                value={selectedPatientId}
                onChange={(nextId, selectedObj) => {
                  setSelectedPatientId(nextId);
                  setWaPhone(selectedObj?.phone || '');
                }}
                allowEmpty
                emptyLabel="Selecionar paciente"
                placeholder="Buscar por nome ou CPF..."
                inputSize="md"
              />
            </div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Telefone com DDD
              <input
                value={waPhone || patient?.phone || ''}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="(75) 98709-1824"
                className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
              />
            </label>
          </div>
          <label className="mt-4 block text-xs font-semibold text-[var(--ink-secondary)]">
            Mensagem
            <textarea
              rows={5}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
            />
          </label>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            Variáveis disponíveis: {'{{paciente}}'} e {'{{clinica}}'}. O WhatsApp abrirá com a mensagem preenchida para confirmação do envio.
          </p>
          <button
            type="button"
            onClick={sendWhatsAppLink}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <ExternalLink size={16} />
            Abrir WhatsApp
          </button>
        </Panel>
      )}

      {section === 'clinic' && (
        <Panel title="Dados da clínica" subtitle="Identificação oficial salva no banco e aplicada no papel timbrado e documentos" icon={Building2}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (onSaveRemoteClinicProfile) {
                await onSaveRemoteClinicProfile(clinicProfileForm);
              } else {
                await onSaveRemoteClinicName?.(clinicProfileForm.clinicName);
              }
              showNotice('Dados institucionais da clínica salvos no banco de dados.');
            }}
            className="max-w-3xl space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Nome da clínica
                <input
                  required
                  value={clinicProfileForm.clinicName}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Subtítulo / Especialidade
                <input
                  value={clinicProfileForm.clinicSubtitle}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicSubtitle: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Responsável Técnico(a)
                <input
                  value={clinicProfileForm.principalDentistName}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, principalDentistName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Registro CRO
                <input
                  value={clinicProfileForm.principalDentistCro}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, principalDentistCro: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] sm:col-span-2">
                Endereço completo
                <input
                  value={clinicProfileForm.clinicAddress}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicAddress: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Cidade / UF
                <input
                  value={clinicProfileForm.clinicCityState}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicCityState: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Telefone / WhatsApp
                <input
                  value={clinicProfileForm.clinicPhone}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicPhone: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                E-mail institucional
                <input
                  type="email"
                  value={clinicProfileForm.clinicEmail}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicEmail: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                Instagram
                <input
                  value={clinicProfileForm.clinicInstagram}
                  onChange={(e) => setClinicProfileForm((p) => ({ ...p, clinicInstagram: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#722637] hover:bg-[#5a1d2b] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Salvar Dados da Clínica
            </button>
          </form>
        </Panel>
      )}
    </div>
  );
}
