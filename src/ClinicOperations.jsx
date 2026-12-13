import React, { useMemo, useState } from 'react';
import Panel from './modules/clinic-operations/components/Panel.jsx';
import { readOperationsState, saveOperationsState, formatTodayPtBr } from './modules/clinic-operations/utils.js';
import { FileText, MessageCircle, ShieldCheck, Building2, ClipboardList, Plus, Search, Printer, ExternalLink, Copy, Check, Clock3, Users, Settings2, Bell } from 'lucide-react';

const KEY = 'odontoflow_operations_v1';
const DEFAULT_TEMPLATES = [
  { id: 'consentimento', name: 'Termo de consentimento informado', category: 'Consentimento', body: 'Eu, {{paciente}}, declaro que recebi explicações sobre o procedimento {{procedimento}}, seus benefícios, riscos e alternativas. Tive oportunidade de esclarecer dúvidas e autorizo sua realização.\n\nObservações: {{observacoes}}\n\nData: {{data}}' },
  { id: 'comparecimento', name: 'Declaração de comparecimento', category: 'Declaração', body: 'Declaramos para os devidos fins que {{paciente}} compareceu à clínica odontológica em {{data}}, para atendimento com {{profissional}}.\n\nHorário: {{horario}}.\n\nAssinatura e carimbo: __________________________________' },
  { id: 'plano', name: 'Orientações pós-atendimento', category: 'Orientações', body: 'Paciente: {{paciente}}\nProcedimento: {{procedimento}}\n\nOrientações: {{observacoes}}\n\nEm caso de dúvidas ou intercorrências, entre em contato com a clínica.' }
];

export default function ClinicOperations({ patients = [], dentists = [], appointments = [] }) {
  const stored = useMemo(() => readOperationsState(KEY), []);
  const [section, setSection] = useState('documents');
  const [templates, setTemplates] = useState(stored.templates || DEFAULT_TEMPLATES);
  const [logs, setLogs] = useState(stored.logs || [{ id: 1, action: 'Área de operações inicializada', actor: 'Administrador', date: new Date().toISOString() }]);
  const [clinicName, setClinicName] = useState(stored.clinicName || 'Sttudio Sorriso');
  const [selectedPatient, setSelectedPatient] = useState(patients[0]?.id || '');
  const [selectedTemplate, setSelectedTemplate] = useState('consentimento');
  const [procedure, setProcedure] = useState('Consulta odontológica');
  const [professional, setProfessional] = useState(dentists[0]?.name || 'Cirurgião-dentista');
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('Olá, {{paciente}}! Lembramos do seu atendimento na {{clinica}}. Podemos confirmar sua presença?');
  const [search, setSearch] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateBody, setNewTemplateBody] = useState('');
  const [copied, setCopied] = useState(false);
  const patient = patients.find(p => p.id === selectedPatient);
  const persist = (nextTemplates = templates, nextLogs = logs, nextClinic = clinicName) => saveOperationsState(KEY, { templates: nextTemplates, logs: nextLogs, clinicName: nextClinic });
  const log = (action) => {
    const next = [{ id: Date.now(), action, actor: 'Administrador local', date: new Date().toISOString() }, ...logs].slice(0, 100);
    setLogs(next); persist(templates, next);
  };
  const vars = { paciente: patient?.name || '[Nome do paciente]', procedimento: procedure, profissional: professional, observacoes: notes || 'Não informado', data: formatTodayPtBr(), horario: new Date().toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}), clinica: clinicName };
  const render = (text) => text.replace(/{{(\w+)}}/g, (_, key) => vars[key] ?? '');
  const currentTemplate = templates.find(t => t.id === selectedTemplate) || templates[0];
  const generated = currentTemplate ? render(currentTemplate.body) : '';
  const filteredPatients = patients.filter(p => p.name?.toLowerCase().includes(search.toLowerCase()));
  const upcomingAppointments = appointments.filter(a => a.date >= new Date().toISOString().slice(0, 10)).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const openAppointmentReminder = (appointment) => {
    const linkedPatient = patients.find(p => p.id === appointment.patientId);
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
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Documento clínico</title><style>body{font:14px Arial,sans-serif;max-width:780px;margin:60px auto;line-height:1.7;color:#172033}h1{font-size:20px;border-bottom:1px solid #ddd;padding-bottom:16px}pre{font:14px Arial,sans-serif;white-space:pre-wrap}footer{margin-top:70px}</style></head><body><h1>' + clinicName.replace(/[<>]/g,'') + '</h1><pre>' + generated.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])) + '</pre><footer>__________________________________<br>Assinatura / carimbo</footer><script>window.onload=()=>window.print()</script></body></html>');
    w.document.close(); log('Documento preparado para impressão: ' + (currentTemplate?.name || 'Documento'));
  };
  const addTemplate = (e) => {
    e.preventDefault(); if (!newTemplateName.trim() || !newTemplateBody.trim()) return;
    const next = [...templates, { id: 'custom-' + Date.now(), name: newTemplateName.trim(), category: 'Personalizado', body: newTemplateBody }];
    const nextLogs = [{ id: Date.now(), action: 'Modelo de documento criado', actor: 'Administrador local', date: new Date().toISOString() }, ...logs].slice(0, 100); setTemplates(next); setLogs(nextLogs); setSelectedTemplate(next[next.length - 1].id); setNewTemplateName(''); setNewTemplateBody(''); persist(next, nextLogs);
  };
  const nav = [
    ['documents', FileText, 'Documentos e termos'],
    ['whatsapp', MessageCircle, 'WhatsApp'],
    ['reminders', Bell, 'Agenda e lembretes'],
    ['access', ShieldCheck, 'Acessos e auditoria'],
    ['clinic', Building2, 'Clínica']
  ];
  return <div className="space-y-6">
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-amber-ink)]">Gestão integrada</p>
      <h2 className="mt-1 text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">Operações da clínica</h2>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">Documentos, comunicação, governança e configurações operacionais.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {nav.map(([id, Icon, label]) => (
        <button
          key={id}
          onClick={() => setSection(id)}
          className={'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ' + (section === id ? 'bg-[var(--ink-primary)] text-white shadow-xs' : 'border border-[var(--border-control)] bg-white text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]')}
        >
          <Icon size={16} className={section === id ? 'text-[var(--accent-amber)]' : 'text-[var(--ink-muted)]'} />
          {label}
        </button>
      ))}
    </div>
    {section === 'documents' && <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
      <Panel title="Biblioteca de documentos" subtitle="Modelos com preenchimento automático de dados" icon={FileText}>
        <div className="space-y-2">{templates.map(t => <button key={t.id} onClick={() => setSelectedTemplate(t.id)} className={'w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ' + (selectedTemplate === t.id ? 'border-[var(--accent-amber)] bg-amber-50/50' : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]')}><span className="block text-sm font-semibold text-[var(--ink-primary)]">{t.name}</span><span className="text-xs text-[var(--ink-muted)]">{t.category}</span></button>)}</div>
        <form onSubmit={addTemplate} className="mt-5 space-y-2 border-t border-[var(--border-row)] pt-4"><p className="text-xs font-bold uppercase text-[var(--ink-muted)]">Novo modelo personalizado</p><input value={newTemplateName} onChange={e=>setNewTemplateName(e.target.value)} placeholder="Nome do modelo" className="w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"/><textarea value={newTemplateBody} onChange={e=>setNewTemplateBody(e.target.value)} placeholder="Texto. Variáveis: {{paciente}}, {{procedimento}}, {{data}}, {{profissional}}, {{observacoes}}" rows={4} className="w-full rounded-lg border border-[var(--border-control)] px-3 py-2 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"/><button className="inline-flex items-center gap-2 rounded-lg bg-[var(--ink-primary)] hover:bg-[#1f2937] px-3.5 py-2 text-sm font-semibold text-white cursor-pointer"><Plus size={15} className="text-[var(--accent-amber)]"/>Salvar modelo</button></form>
      </Panel>
      <Panel title="Gerar documento" subtitle="Revise os dados antes de imprimir ou salvar em PDF" icon={ClipboardList} action={<button onClick={printDocument} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white"><Printer size={14}/>Imprimir / PDF</button>}>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Paciente<select value={selectedPatient} onChange={e=>setSelectedPatient(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="">Selecionar paciente</option>{patients.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Modelo<select value={selectedTemplate} onChange={e=>setSelectedTemplate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">{templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Procedimento<input value={procedure} onChange={e=>setProcedure(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label><label className="text-xs font-semibold text-slate-600">Profissional<select value={professional} onChange={e=>setProfessional(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">{dentists.map(d=><option key={d.id}>{d.name}</option>)}</select></label></div>
        <label className="mt-3 block text-xs font-semibold text-slate-600">Observações / orientações<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Pré-visualização</span><span className="text-xs text-slate-400">{currentTemplate?.name}</span></div><pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-slate-700">{generated}</pre></div>
      </Panel>
    </div>}
    {section === 'whatsapp' && <Panel title="Central de comunicação WhatsApp" subtitle="Prepare mensagens e abra uma conversa com o paciente" icon={MessageCircle}><div className="grid gap-4 md:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Selecionar paciente<select value={selectedPatient} onChange={e=>{setSelectedPatient(e.target.value);const p=patients.find(x=>x.id===e.target.value);setPhone(p?.phone||'')}} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="">Selecionar paciente</option>{patients.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Telefone com DDD<input value={phone || patient?.phone || ''} onChange={e=>setPhone(e.target.value)} placeholder="(75) 99999-9999" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label></div><label className="mt-4 block text-xs font-semibold text-slate-600">Mensagem<textarea rows={5} value={message} onChange={e=>setMessage(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label><p className="mt-2 text-xs text-slate-500">Variáveis disponíveis: {'{{paciente}}'} e {'{{clinica}}'}. O WhatsApp abrirá com a mensagem preenchida; o envio precisa ser confirmado pelo operador.</p><button onClick={sendLink} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white"><ExternalLink size={16}/>Abrir WhatsApp</button></Panel>}
    {section === 'reminders' && <Panel title="Agenda e lembretes" subtitle="Próximos atendimentos e confirmação manual pelo WhatsApp" icon={Bell}><div className="space-y-3">{upcomingAppointments.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">Nenhum atendimento futuro cadastrado.</div> : upcomingAppointments.map(appointment => { const linkedPatient = patients.find(p => p.id === appointment.patientId); const dentist = dentists.find(d => d.id === appointment.dentistId); const date = new Date(`${appointment.date}T12:00:00`).toLocaleDateString('pt-BR'); return <div key={appointment.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-semibold text-slate-800">{linkedPatient?.name || appointment.patientName || 'Paciente'}</p><p className="mt-1 text-xs text-slate-500">{date} às {appointment.time} · {appointment.procedureName || 'Atendimento'} · {dentist?.name || 'Equipe clínica'}</p><span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{appointment.status || 'Agendado'}</span></div><button type="button" disabled={!linkedPatient?.phone} onClick={() => openAppointmentReminder(appointment)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"><MessageCircle size={15}/>Preparar lembrete</button></div>; })}</div><p className="mt-4 text-xs text-slate-400">O sistema abre o WhatsApp com a mensagem pronta. O envio é feito somente após confirmação do operador.</p></Panel>}
    {section === 'access' && <div className="grid gap-5 lg:grid-cols-2"><Panel title="Perfis e permissões" subtitle="Matriz de referência para configurar usuários" icon={ShieldCheck}><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="py-2">Perfil</th><th>Prontuário</th><th>Financeiro</th><th>Config.</th></tr></thead><tbody className="divide-y">{[['Administrador','Total','Total','Total'],['Dentista','Próprios / autorizados','Leitura','Não'],['Recepção','Cadastro / agenda','Recebimentos','Não'],['Financeiro','Leitura','Total','Não']].map(row=><tr key={row[0]}><td className="py-3 font-semibold text-slate-800">{row[0]}</td>{row.slice(1).map((v,i)=><td key={i} className="text-slate-600">{v}</td>)}</tr>)}</tbody></table></div><div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">A matriz é demonstrativa. A aplicação atual ainda não possui autenticação nem autorização no servidor; não use esta tela como controle real de acesso a dados clínicos.</div></Panel><Panel title="Registro de atividades" subtitle="Eventos registrados neste navegador" icon={Clock3}><div className="max-h-80 space-y-3 overflow-y-auto">{logs.map(item=><div key={item.id} className="border-b border-slate-100 pb-3"><p className="text-sm font-medium text-slate-800">{item.action}</p><p className="mt-1 text-xs text-slate-400">{item.actor} · {new Date(item.date).toLocaleString('pt-BR')}</p></div>)}</div></Panel></div>}
    {section === 'clinic' && <Panel title="Dados da clínica" subtitle="Identificação usada nos documentos e mensagens" icon={Building2}><div className="max-w-xl"><label className="block text-xs font-semibold text-slate-600">Nome da clínica<input value={clinicName} onChange={e=>{setClinicName(e.target.value);persist(templates,logs,e.target.value)}} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label><div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><p className="font-semibold text-slate-800">Configurações operacionais</p><p className="mt-1 text-xs">O nome é armazenado localmente neste navegador e aplicado aos documentos e mensagens gerados.</p></div><button onClick={()=>{persist();log('Configurações da clínica salvas')}} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">Salvar configurações</button></div></Panel>}
  </div>;
}
