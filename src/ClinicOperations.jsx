import React, { useMemo, useState } from 'react';
import Panel from './modules/clinic-operations/components/Panel.jsx';
import { readOperationsState, saveOperationsState, formatTodayPtBr } from './modules/clinic-operations/utils.js';
import { openLetterheadDocument } from './utils/letterheadPrint.js';
import { CLINIC_INFO } from './constants/versioning.js';
import { FileText, MessageCircle, ShieldCheck, Building2, ClipboardList, Plus, Printer, ExternalLink, Clock3, Bell } from 'lucide-react';

const KEY = 'odontoflow_operations_v1';
const DEFAULT_TEMPLATES = [
  {
    id: 'receituario',
    name: 'Receituário Odontológico',
    category: 'Prescrição',
    docTitle: 'RECEITUÁRIO',
    body: '1. Amoxicilina 500mg --------------------------------------------- 01 cx\nTomar 01 comprimido de 08 em 08 horas por 07 dias.\n\n2. Dexametasona 4mg -------------------------------------------- 01 cx\nTomar 01 comprimido por dia por 03 dias.\n\nObservações: {{observacoes}}'
  },
  {
    id: 'consentimento',
    name: 'Termo de consentimento informado',
    category: 'Consentimento',
    docTitle: 'TERMO DE CONSENTIMENTO INFORMADO',
    body: 'Eu, {{paciente}}, declaro que recebi explicações detalhadas sobre o procedimento {{procedimento}}, seus benefícios, riscos e alternativas. Tive oportunidade de esclarecer todas as dúvidas e autorizo sua realização.\n\nObservações clínicas: {{observacoes}}\n\nData: {{data}}'
  },
  {
    id: 'comparecimento',
    name: 'Declaração de comparecimento',
    category: 'Declaração',
    docTitle: 'DECLARAÇÃO DE COMPARECIMENTO',
    body: 'Declaramos para os devidos fins que {{paciente}} compareceu à clínica {{clinica}} em {{data}}, para atendimento odontológico com {{profissional}}.\n\nHorário do atendimento: {{horario}}.\n\nObservações: {{observacoes}}'
  },
  {
    id: 'plano',
    name: 'Orientações pós-atendimento',
    category: 'Orientações',
    docTitle: 'ORIENTAÇÕES PÓS-ATENDIMENTO',
    body: 'Procedimento realizado: {{procedimento}}\nProfissional responsável: {{profissional}}\n\nOrientações:\n{{observacoes}}\n\nEm caso de dúvidas ou intercorrências, entre em contato com a clínica pelo WhatsApp (75) 98709-1824.'
  }
];

export default function ClinicOperations({ patients = [], dentists = [], appointments = [] }) {
  const stored = useMemo(() => readOperationsState(KEY), []);
  const [section, setSection] = useState('documents');
  const [templates, setTemplates] = useState(() => {
    const saved = stored.templates || [];
    const hasReceituario = saved.some((t) => t.id === 'receituario');
    if (saved.length > 0) {
      return hasReceituario ? saved : [DEFAULT_TEMPLATES[0], ...saved];
    }
    return DEFAULT_TEMPLATES;
  });
  const [logs, setLogs] = useState(stored.logs || [{ id: 1, action: 'Área de operações inicializada', actor: 'Administrador', date: new Date().toISOString() }]);
  const [clinicName, setClinicName] = useState(stored.clinicName || CLINIC_INFO.name);
  const [selectedPatient, setSelectedPatient] = useState(patients[0]?.id || '');
  const [selectedTemplate, setSelectedTemplate] = useState('receituario');
  const [procedure, setProcedure] = useState('Consulta odontológica');
  const [professional, setProfessional] = useState(dentists[0]?.name || CLINIC_INFO.dentistName);
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('Olá, {{paciente}}! Lembramos do seu atendimento na {{clinica}}. Podemos confirmar sua presença?');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateBody, setNewTemplateBody] = useState('');

  const patient = patients.find((p) => p.id === selectedPatient);
  const dentistObj = dentists.find((d) => d.name === professional);

  const persist = (nextTemplates = templates, nextLogs = logs, nextClinic = clinicName) =>
    saveOperationsState(KEY, { templates: nextTemplates, logs: nextLogs, clinicName: nextClinic });

  const log = (action) => {
    const next = [{ id: Date.now(), action, actor: 'Administrador local', date: new Date().toISOString() }, ...logs].slice(0, 100);
    setLogs(next);
    persist(templates, next);
  };

  const vars = {
    paciente: patient?.name || '[Nome do paciente]',
    procedimento: procedure,
    profissional: professional,
    observacoes: notes || 'Conforme orientação clínica',
    data: formatTodayPtBr(),
    horario: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    clinica: clinicName
  };

  const render = (text) => text.replace(/{{(\w+)}}/g, (_, key) => vars[key] ?? '');
  const currentTemplate = templates.find((t) => t.id === selectedTemplate) || templates[0];
  const generated = currentTemplate ? render(currentTemplate.body) : '';
  const upcomingAppointments = appointments
    .filter((a) => a.date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const openAppointmentReminder = (appointment) => {
    const linkedPatient = patients.find((p) => p.id === appointment.patientId);
    const digits = (linkedPatient?.phone || '').replace(/\D/g, '');
    if (!digits) return;
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    const date = new Date(`${appointment.date}T12:00:00`).toLocaleDateString('pt-BR');
    const reminder = `Olá, ${linkedPatient.name}! Lembramos do seu atendimento na ${clinicName}, agendado para ${date} às ${appointment.time}. Podemos confirmar sua presença?`;
    window.open(`https://wa.me/${full}?text=${encodeURIComponent(reminder)}`, '_blank', 'noopener,noreferrer');
    log(`Lembrete de consulta aberto para ${linkedPatient.name}`);
  };

  const sendLink = () => {
    const digits = (phone || patient?.phone || '').replace(/\D/g, '');
    if (!digits) return;
    const full = digits.startsWith('55') ? digits : '55' + digits;
    const text = render(message);
    window.open('https://wa.me/' + full + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
    log('Link de conversa WhatsApp aberto para ' + (patient?.name || digits));
  };

  const printDocument = () => {
    const docTitle = (currentTemplate?.docTitle || currentTemplate?.name || 'DOCUMENTO CLÍNICO').toUpperCase();
    openLetterheadDocument({
      documentTitle: docTitle,
      patientName: patient?.name || '',
      patientCpf: patient?.cpf || '',
      dateText: formatTodayPtBr(),
      plainText: generated,
      dentistName: professional || CLINIC_INFO.dentistName,
      dentistCro: dentistObj?.cro || CLINIC_INFO.croShort
    });
    log('Documento gerado na folha de rosto padrão: ' + (currentTemplate?.name || 'Documento'));
  };

  const addTemplate = (e) => {
    e.preventDefault();
    if (!newTemplateName.trim() || !newTemplateBody.trim()) return;
    const next = [
      ...templates,
      {
        id: 'custom-' + Date.now(),
        name: newTemplateName.trim(),
        category: 'Personalizado',
        docTitle: newTemplateName.trim().toUpperCase(),
        body: newTemplateBody
      }
    ];
    const nextLogs = [
      { id: Date.now(), action: 'Modelo de documento criado', actor: 'Administrador local', date: new Date().toISOString() },
      ...logs
    ].slice(0, 100);
    setTemplates(next);
    setLogs(nextLogs);
    setSelectedTemplate(next[next.length - 1].id);
    setNewTemplateName('');
    setNewTemplateBody('');
    persist(next, nextLogs);
  };

  const nav = [
    ['documents', FileText, 'Documentos e Receituário'],
    ['whatsapp', MessageCircle, 'WhatsApp'],
    ['reminders', Bell, 'Agenda e lembretes'],
    ['access', ShieldCheck, 'Acessos e auditoria'],
    ['clinic', Building2, 'Dados da Clínica']
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-wine)]">Gestão integrada</p>
        <h2 className="mt-1 text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">Operações da clínica</h2>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Documentos com papel timbrado oficial, receituário, comunicação e configurações operacionais.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {nav.map(([id, Icon, label]) => (
          <button
            key={id}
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
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <Panel title="Biblioteca de documentos" subtitle="Modelos com papel timbrado padrão da clínica" icon={FileText}>
            <div className="space-y-2">
              {templates.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTemplate(t.id)}
                  className={
                    'w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ' +
                    (selectedTemplate === t.id
                      ? 'border-[#722637] bg-[#f8eff0]'
                      : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]')
                  }
                >
                  <span className="block text-sm font-semibold text-[var(--ink-primary)]">{t.name}</span>
                  <span className="text-xs text-[var(--ink-muted)]">{t.category}</span>
                </button>
              ))}
            </div>
            <form onSubmit={addTemplate} className="mt-5 space-y-2 border-t border-[var(--border-row)] pt-4">
              <p className="text-xs font-bold uppercase text-[var(--ink-muted)]">Novo modelo personalizado</p>
              <input
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Nome do modelo"
                className="w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[#722637]"
              />
              <textarea
                value={newTemplateBody}
                onChange={(e) => setNewTemplateBody(e.target.value)}
                placeholder="Texto. Variáveis: {{paciente}}, {{procedimento}}, {{data}}, {{profissional}}, {{observacoes}}"
                rows={4}
                className="w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[#722637]"
              />
              <button className="inline-flex items-center gap-2 rounded-lg bg-[#261c1a] hover:bg-[#3a2b28] px-3.5 py-2.5 text-sm font-semibold text-white cursor-pointer">
                <Plus size={15} className="text-[#e6cdd0]" />
                Salvar modelo
              </button>
            </form>
          </Panel>

          <Panel
            title="Gerar documento timbrado"
            subtitle="Folha de rosto Sttudio Sorriso aplicada automaticamente na impressão/PDF"
            icon={ClipboardList}
            action={
              <button
                onClick={printDocument}
                className="inline-flex items-center gap-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] px-4 py-2.5 text-xs font-semibold text-white cursor-pointer shadow-xs"
              >
                <Printer size={14} />
                Imprimir / PDF Timbrado
              </button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Paciente
                <select
                  value={selectedPatient}
                  onChange={(e) => setSelectedPatient(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] bg-white px-3 py-2 text-sm outline-none focus:border-[#722637]"
                >
                  <option value="">Selecionar paciente</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Modelo
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] bg-white px-3 py-2 text-sm outline-none focus:border-[#722637]"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Procedimento
                <input
                  value={procedure}
                  onChange={(e) => setProcedure(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Profissional
                <select
                  value={professional}
                  onChange={(e) => setProfessional(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-control)] bg-white px-3 py-2 text-sm outline-none focus:border-[#722637]"
                >
                  {dentists.map((d) => (
                    <option key={d.id}>{d.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="mt-3 block text-xs font-semibold text-[var(--ink-secondary)]">
              Observações / prescrição adicional
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
              />
            </label>
            <div className="mt-4 rounded-xl border border-[#e6cdd0] bg-sttudio-rose-gradient p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-[#dcc8cc] pb-2">
                <div className="flex items-center gap-2">
                  <img src={CLINIC_INFO.avatarUrl} alt="Sttudio Sorriso" className="w-6 h-6 object-contain" />
                  <span className="text-xs font-bold uppercase tracking-wide text-[#722637]">
                    Pré-visualização — {currentTemplate?.docTitle || currentTemplate?.name}
                  </span>
                </div>
                <span className="text-[11px] text-[#6f5039] font-medium">Folha de Rosto A4</span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#261c1a]">{generated}</pre>
            </div>
          </Panel>
        </div>
      )}

      {section === 'whatsapp' && (
        <Panel title="Central de comunicação WhatsApp" subtitle="Prepare mensagens e abra uma conversa com o paciente" icon={MessageCircle}>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Selecionar paciente
              <select
                value={selectedPatient}
                onChange={(e) => {
                  setSelectedPatient(e.target.value);
                  const p = patients.find((x) => x.id === e.target.value);
                  setPhone(p?.phone || '');
                }}
                className="mt-1 w-full rounded-lg border border-[var(--border-control)] bg-white px-3 py-2 text-sm outline-none focus:border-[#722637]"
              >
                <option value="">Selecionar paciente</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Telefone com DDD
              <input
                value={phone || patient?.phone || ''}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(75) 98709-1824"
                className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
              />
            </label>
          </div>
          <label className="mt-4 block text-xs font-semibold text-[var(--ink-secondary)]">
            Mensagem
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
            />
          </label>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            Variáveis disponíveis: {'{{paciente}}'} e {'{{clinica}}'}. O WhatsApp abrirá com a mensagem preenchida; o envio precisa ser confirmado pelo operador.
          </p>
          <button
            onClick={sendLink}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <ExternalLink size={16} />
            Abrir WhatsApp
          </button>
        </Panel>
      )}

      {section === 'reminders' && (
        <Panel title="Agenda e lembretes" subtitle="Próximos atendimentos e confirmação pelo WhatsApp" icon={Bell}>
          <div className="space-y-3">
            {upcomingAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-control)] p-8 text-center text-sm text-[var(--ink-muted)]">
                Nenhum atendimento futuro cadastrado.
              </div>
            ) : (
              upcomingAppointments.map((appointment) => {
                const linkedPatient = patients.find((p) => p.id === appointment.patientId);
                const dentist = dentists.find((d) => d.id === appointment.dentistId);
                const date = new Date(`${appointment.date}T12:00:00`).toLocaleDateString('pt-BR');
                return (
                  <div
                    key={appointment.id}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--ink-primary)]">
                        {linkedPatient?.name || appointment.patientName || 'Paciente'}
                      </p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {date} às {appointment.time} · {appointment.procedureName || 'Atendimento'} · {dentist?.name || 'Equipe clínica'}
                      </p>
                      <span className="mt-2 inline-flex text-[11px] font-semibold text-[#722637]">
                        {appointment.status || 'Agendado'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!linkedPatient?.phone}
                      onClick={() => openAppointmentReminder(appointment)}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#261c1a] hover:bg-[#3a2b28] px-3.5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      <MessageCircle size={15} />
                      Preparar lembrete
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      )}

      {section === 'access' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Perfis e permissões" subtitle="Matriz de referência para configurar usuários" icon={ShieldCheck}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                    <th className="py-2">Perfil</th>
                    <th>Prontuário</th>
                    <th>Financeiro</th>
                    <th>Config.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-row)]">
                  {[
                    ['Administrador', 'Total', 'Total', 'Total'],
                    ['Dentista', 'Próprios / autorizados', 'Leitura', 'Não'],
                    ['Recepção', 'Cadastro / agenda', 'Recebimentos', 'Não'],
                    ['Financeiro', 'Leitura', 'Total', 'Não']
                  ].map((row) => (
                    <tr key={row[0]}>
                      <td className="py-3 font-semibold text-[var(--ink-primary)]">{row[0]}</td>
                      {row.slice(1).map((v, i) => (
                        <td key={i} className="text-[var(--ink-secondary)]">
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Registro de atividades" subtitle="Eventos registrados localmente neste navegador" icon={Clock3}>
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {logs.map((item) => (
                <div key={item.id} className="border-b border-[var(--border-row)] pb-3">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">{item.action}</p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {item.actor} · {new Date(item.date).toLocaleString('pt-BR')}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {section === 'clinic' && (
        <Panel title="Dados da clínica" subtitle="Identificação oficial exibida na folha de rosto e documentos" icon={Building2}>
          <div className="max-w-xl space-y-4">
            <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
              Nome da clínica
              <input
                value={clinicName}
                onChange={(e) => {
                  setClinicName(e.target.value);
                  persist(templates, logs, e.target.value);
                }}
                className="mt-1 w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm outline-none focus:border-[#722637]"
              />
            </label>
            <div className="rounded-xl bg-[#faf4f5] border border-[#eadce0] p-4 text-xs text-[var(--ink-secondary)] space-y-1.5">
              <p className="font-bold text-[var(--ink-primary)]">Cadastro Oficial Aplicado nos Documentos:</p>
              <p><strong>Responsável Técnica:</strong> {CLINIC_INFO.dentistName} • {CLINIC_INFO.dentistCro}</p>
              <p><strong>Endereço:</strong> {CLINIC_INFO.address}</p>
              <p><strong>WhatsApp:</strong> {CLINIC_INFO.phone} • <strong>E-mail:</strong> {CLINIC_INFO.email} • <strong>Instagram:</strong> {CLINIC_INFO.instagram}</p>
            </div>
            <button
              onClick={() => {
                persist();
                log('Configurações da clínica salvas');
              }}
              className="rounded-xl bg-[#722637] hover:bg-[#5a1d2b] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Salvar configurações
            </button>
          </div>
        </Panel>
      )}
    </div>
  );
}
