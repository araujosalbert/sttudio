import React, { useState, useEffect, useMemo, Suspense, useRef } from 'react';
import SignaturePadCanvas from './modules/patients/SignaturePadCanvas.jsx';
import {
  LayoutDashboard,
  Calendar as CalendarIcon,
  Users,
  DollarSign,
  Stethoscope,
  Search,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  ChevronRight,
  ChevronLeft,
  Phone,
  MessageSquare,
  Trash2,
  Edit3,
  Check,
  X,
  RotateCcw,
  Upload,
  Eye,
  Paperclip,
  Image as ImageIcon,
  FileCheck,
  Sparkles,
  UserPlus,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ShieldAlert,
  Download,
  Percent,
  TrendingDown,
  Building2,
  Layers,
  Award,
  CreditCard,
  ClipboardList,
  Smile,
  RefreshCw,
  Info,
  Printer,
  Menu,
  PenTool
} from 'lucide-react';

const ClinicOperations = React.lazy(() => import('./modules/clinic-operations/index.jsx'));


// ============================================================================
// DADOS INICIAIS & CONSTANTES
// ============================================================================

const STORAGE_KEY = 'odontoflow_pro_v4_data';

const DEFAULT_FIXED_COSTS = [
  { id: 'fc-rent', name: 'Aluguel da Clínica', category: 'Aluguel', amount: 2450.0 },
  { id: 'fc-water', name: 'Conta de Água', category: 'Água', amount: 120.0 },
  { id: 'fc-energy', name: 'Energia Elétrica', category: 'Energia', amount: 400.0 },
  { id: 'fc-internet', name: 'Internet / Fibra Óptica', category: 'Internet', amount: 60.0 },
  { id: 'fc-staff', name: 'Funcionários / Recepção & ASB', category: 'Funcionários', amount: 2000.0 },
  { id: 'fc-prolabore', name: 'Pró-labore Diretoria', category: 'Pró-labore', amount: 6000.0 }
];

const DEFAULT_PROCEDURES = [
  { id: 'proc-1', code: '01.01', name: 'Consulta Inicial & Avaliação Clínica', specialty: 'Clínica Geral', duration: 40, price: 150.0 },
  { id: 'proc-2', code: '02.01', name: 'Profilaxia (Limpeza + Raspagem + Flúor)', specialty: 'Prevenção', duration: 45, price: 220.0 },
  { id: 'proc-3', code: '03.01', name: 'Restauração em Resina Composta (Simples)', specialty: 'Dentística', duration: 45, price: 260.0 },
  { id: 'proc-4', code: '03.02', name: 'Restauração em Resina Composta (Complexa)', specialty: 'Dentística', duration: 60, price: 380.0 },
  { id: 'proc-5', code: '04.01', name: 'Tratamento Endodôntico Unirradicular (Canal)', specialty: 'Endodontia', duration: 60, price: 650.0 },
  { id: 'proc-6', code: '04.02', name: 'Tratamento Endodôntico Molar (Canal)', specialty: 'Endodontia', duration: 90, price: 980.0 },
  { id: 'proc-7', code: '05.01', name: 'Exodontia Simples (Extração)', specialty: 'Cirurgia', duration: 45, price: 280.0 },
  { id: 'proc-8', code: '05.02', name: 'Exodontia de Terceiro Molar (Siso Incluso)', specialty: 'Cirurgia', duration: 75, price: 680.0 },
  { id: 'proc-9', code: '06.01', name: 'Clareamento Dental em Consultório (Sessão)', specialty: 'Estética', duration: 60, price: 520.0 },
  { id: 'proc-10', code: '07.01', name: 'Implante Dentário Titânio (Cirúrgico)', specialty: 'Implantodontia', duration: 90, price: 2300.0 },
  { id: 'proc-11', code: '08.01', name: 'Coroa Total em Porcelana / Zircônia', specialty: 'Prótese', duration: 60, price: 1850.0 },
  { id: 'proc-12', code: '09.01', name: 'Manutenção Ortodôntica Mensal', specialty: 'Ortodontia', duration: 30, price: 180.0 }
];

const INITIAL_DENTISTS = [
  { id: 'dent-1', name: 'Dra. Paloma Barreto', cro: 'CRO-BA 17.382 (Principal)', specialty: 'Clínica Geral & Estética', color: 'indigo', commissionRate: 45 },
  { id: 'dent-2', name: 'Dr. Rodrigo', cro: 'CRO-BA 15.420', specialty: 'Prótese & Reabilitação Oral', color: 'slate', commissionRate: 40 },
  { id: 'dent-3', name: 'Dr. Rafael Mendes', cro: 'CRO-BA 11.340', specialty: 'Implantodontia & Cirurgia', color: 'emerald', commissionRate: 40 }
];

const DEFAULT_ANAMNESIS = {
  systemicDiseases: '',
  hypertension: false,
  diabetes: false,
  heartCondition: false,
  allergies: '',
  continuousMedications: '',
  pregnancyOrLactation: false,
  excessiveBleeding: false,
  bruxismOrDtm: false,
  surgeryOrAnesthesiaHistory: '',
  generalNotes: '',
  signatureDataUrl: null,
  signedAt: null
};

const TOOTH_STATUS_META = {
  healthy: { label: 'Saudável', bg: 'bg-white', border: 'border-slate-300', text: 'text-slate-700', badge: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  caries: { label: 'Cárie', bg: 'bg-rose-50', border: 'border-rose-500', text: 'text-rose-700', badge: 'bg-rose-100 text-rose-700', dot: 'bg-rose-500' },
  restoration: { label: 'Restauração', bg: 'bg-sky-50', border: 'border-sky-500', text: 'text-sky-700', badge: 'bg-sky-100 text-sky-700', dot: 'bg-sky-500' },
  canal: { label: 'Canal / Endodontia', bg: 'bg-amber-50', border: 'border-amber-500', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  crown: { label: 'Coroa / Prótese', bg: 'bg-purple-50', border: 'border-purple-500', text: 'text-purple-700', badge: 'bg-purple-100 text-purple-700', dot: 'bg-purple-500' },
  implant: { label: 'Implante', bg: 'bg-teal-50', border: 'border-teal-600', text: 'text-teal-800', badge: 'bg-teal-100 text-teal-800', dot: 'bg-teal-600' },
  extraction: { label: 'Extração Indicada', bg: 'bg-slate-800', border: 'border-slate-900', text: 'text-white', badge: 'bg-slate-800 text-white', dot: 'bg-slate-900' }
};

// Numeração FDI - Dentes Permanentes
const UPPER_RIGHT_TEETH = ['18', '17', '16', '15', '14', '13', '12', '11'];
const UPPER_LEFT_TEETH = ['21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_RIGHT_TEETH = ['48', '47', '46', '45', '44', '43', '42', '41'];
const LOWER_LEFT_TEETH = ['31', '32', '33', '34', '35', '36', '37', '38'];

// SVG simples em DataURL para radiografia demonstrativa
const SAMPLE_XRAY_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
    <rect width="800" height="450" fill="#0f172a"/>
    <ellipse cx="400" cy="230" rx="310" ry="150" fill="none" stroke="#334155" stroke-width="28"/>
    <ellipse cx="400" cy="230" rx="250" ry="110" fill="none" stroke="#475569" stroke-width="14"/>
    <g fill="#cbd5e1" opacity="0.85">
      <rect x="210" y="165" width="22" height="42" rx="8"/>
      <rect x="242" y="160" width="22" height="46" rx="8"/>
      <rect x="274" y="156" width="20" height="50" rx="8"/>
      <rect x="304" y="152" width="18" height="52" rx="7"/>
      <rect x="332" y="150" width="16" height="54" rx="6"/>
      <rect x="358" y="148" width="16" height="55" rx="6"/>
      <rect x="384" y="148" width="16" height="55" rx="6"/>
      <rect x="410" y="148" width="16" height="55" rx="6"/>
      <rect x="436" y="150" width="16" height="54" rx="6"/>
      <rect x="462" y="152" width="18" height="52" rx="7"/>
      <rect x="490" y="156" width="20" height="50" rx="8"/>
      <rect x="520" y="160" width="22" height="46" rx="8"/>
      <rect x="552" y="165" width="22" height="42" rx="8"/>
      <rect x="215" y="235" width="22" height="44" rx="8"/>
      <rect x="247" y="238" width="22" height="46" rx="8"/>
      <rect x="279" y="242" width="20" height="48" rx="8"/>
      <rect x="309" y="244" width="18" height="50" rx="7"/>
      <rect x="337" y="246" width="16" height="50" rx="6"/>
      <rect x="363" y="248" width="15" height="50" rx="6"/>
      <rect x="388" y="248" width="15" height="50" rx="6"/>
      <rect x="413" y="248" width="15" height="50" rx="6"/>
      <rect x="438" y="246" width="16" height="50" rx="6"/>
      <rect x="464" y="244" width="18" height="50" rx="7"/>
      <rect x="492" y="242" width="20" height="48" rx="8"/>
      <rect x="522" y="238" width="22" height="46" rx="8"/>
      <rect x="554" y="235" width="22" height="44" rx="8"/>
    </g>
    <circle cx="531" cy="175" r="9" fill="#f43f5e" opacity="0.85"/>
    <text x="24" y="36" fill="#94a3b8" font-family="monospace" font-size="16">PANORAMICA DIGITAL - PACIENTE: MARIANA C. OLIVEIRA - DATA: 28/11/2026</text>
    <text x="550" y="179" fill="#fda4af" font-family="sans-serif" font-size="13" font-weight="bold">Lesão Elemento 26</text>
  </svg>`
)}`;

const INITIAL_PATIENTS = [
  {
    id: 'pat-1',
    name: 'Mariana Costa Oliveira',
    cpf: '124.890.332-19',
    phone: '(75) 99812-4410',
    birthDate: '1991-05-14',
    email: 'mariana.oliveira@email.com',
    alerts: ['Alergia: Penicilina e derivados', 'Bruxismo / DTM'],
    lastVisit: '2026-11-28',
    nextReturn: '2027-05-28',
    customPrices: {
      'proc-3': 240.0,
      'proc-9': 480.0
    },
    anamnesis: {
      ...DEFAULT_ANAMNESIS,
      allergies: 'Penicilina e derivados',
      bruxismOrDtm: true,
      generalNotes: 'Sensibilidade ao frio no quadrante superior esquerdo.',
      signedAt: '2026-11-28T09:15:00.000Z'
    },
    odontogram: {
      '16': 'restoration',
      '26': 'caries',
      '36': 'canal'
    },
    evolutions: [
      {
        id: 'ev-1',
        date: '2026-11-28',
        dentistId: 'dent-3',
        dentist: 'Dra. Beatriz Vasconcelos',
        procedure: 'Consulta Inicial & Avaliação Clínica',
        chargedValue: 150.0,
        notes: 'Paciente relata sensibilidade ao frio no quadrante superior esquerdo. Solicitada radiografia panorâmica. Identificada cárie profunda no elemento 26.'
      },
      {
        id: 'ev-2',
        date: '2026-12-05',
        dentistId: 'dent-1',
        dentist: 'Dra. Camila Nogueira',
        procedure: 'Profilaxia (Limpeza + Raspagem + Flúor)',
        chargedValue: 220.0,
        notes: 'Raspagem supragengival realizada sem intercorrências. Orientação de higiene oral.'
      }
    ],
    budgets: [
      {
        id: 'bud-101',
        title: 'Plano Reabilitador Superior',
        dentistId: 'dent-1',
        date: '2026-12-06',
        status: 'Fechado',
        discount: 70,
        closedAmount: 1270.0,
        items: [
          { id: 'bi-1', procedureId: 'proc-4', name: 'Restauração em Resina Composta (Complexa)', tooth: '26', qty: 1, unitPrice: 380.0 },
          { id: 'bi-2', procedureId: 'proc-9', name: 'Clareamento Dental em Consultório (Sessão)', tooth: 'Arcadas', qty: 2, unitPrice: 480.0 }
        ]
      }
    ],
    attachments: [
      {
        id: 'att-1',
        name: 'Panoramica_Digital_2026.svg',
        category: 'Radiografia',
        date: '2026-11-28',
        size: '420 KB',
        type: 'image/svg+xml',
        url: SAMPLE_XRAY_SVG,
        notes: 'Radiografia panorâmica inicial evidenciando cárie ocluso-distal no 26 e tratamento endodôntico satisfatório no 36.'
      }
    ]
  },
  {
    id: 'pat-2',
    name: 'Carlos Eduardo Santana',
    cpf: '089.441.720-05',
    phone: '(75) 99104-8821',
    birthDate: '1983-12-15',
    email: 'carlos.santana@empresa.com.br',
    alerts: ['Hipertensão', 'Medicação: Losartana 50mg'],
    lastVisit: '2026-12-02',
    nextReturn: '2027-06-02',
    customPrices: {
      'proc-10': 2150.0
    },
    anamnesis: {
      ...DEFAULT_ANAMNESIS,
      hypertension: true,
      continuousMedications: 'Losartana 50mg pela manhã',
      generalNotes: 'PA aferida antes de procedimentos cirúrgicos.'
    },
    odontogram: {
      '46': 'implant',
      '48': 'extraction',
      '11': 'crown'
    },
    evolutions: [
      {
        id: 'ev-201',
        date: '2026-12-02',
        dentistId: 'dent-2',
        dentist: 'Dr. Rafael Mendes',
        procedure: 'Implante Dentário Titânio (Cirúrgico)',
        chargedValue: 2150.0,
        notes: 'PA aferida antes do procedimento: 120x80 mmHg. Instalação de implante cone morse região do 46 com estabilidade primária de 45N.'
      }
    ],
    budgets: [
      {
        id: 'bud-102',
        title: 'Cirurgia de Siso & Prótese',
        dentistId: 'dent-2',
        date: '2026-12-10',
        status: 'Em Aberto',
        discount: 0,
        closedAmount: 2530.0,
        items: [
          { id: 'bi-3', procedureId: 'proc-8', name: 'Exodontia de Terceiro Molar (Siso Incluso)', tooth: '48', qty: 1, unitPrice: 680.0 },
          { id: 'bi-4', procedureId: 'proc-11', name: 'Coroa Total em Porcelana / Zircônia', tooth: '11', qty: 1, unitPrice: 1850.0 }
        ]
      }
    ],
    attachments: []
  },
  {
    id: 'pat-3',
    name: 'Fernanda Lima Barreto',
    cpf: '451.229.908-77',
    phone: '(75) 98833-1904',
    birthDate: '1998-08-22',
    email: 'fernanda.barreto@email.com',
    alerts: [],
    lastVisit: '2026-06-10',
    nextReturn: '2026-12-10',
    customPrices: {},
    anamnesis: { ...DEFAULT_ANAMNESIS },
    odontogram: {
      '14': 'restoration',
      '24': 'restoration'
    },
    evolutions: [
      {
        id: 'ev-301',
        date: '2026-06-10',
        dentistId: 'dent-1',
        dentist: 'Dra. Camila Nogueira',
        procedure: 'Manutenção Ortodôntica Mensal',
        chargedValue: 180.0,
        notes: 'Troca de arco NiTi 0.16 superior e inferior. Boa evolução no alinhamento.'
      }
    ],
    budgets: [],
    attachments: []
  }
];

const INITIAL_APPOINTMENTS = [
  {
    id: 'apt-1',
    date: '2026-12-12',
    time: '08:30',
    duration: 60,
    patientId: 'pat-1',
    patientName: 'Mariana Costa Oliveira',
    dentistId: 'dent-1',
    procedureId: 'proc-4',
    procedureName: 'Restauração em Resina Composta (Complexa)',
    status: 'Concluído',
    notes: 'Elemento 26 - Anestesia infiltrativa'
  },
  {
    id: 'apt-2',
    date: '2026-12-12',
    time: '10:00',
    duration: 45,
    patientId: 'pat-2',
    patientName: 'Carlos Eduardo Santana',
    dentistId: 'dent-2',
    procedureId: 'proc-1',
    procedureName: 'Retorno Pós-Operatório Implante 46',
    status: 'Em Atendimento',
    notes: 'Remoção de sutura e avaliação cicatricial'
  },
  {
    id: 'apt-3',
    date: '2026-12-12',
    time: '14:00',
    duration: 30,
    patientId: 'pat-3',
    patientName: 'Fernanda Lima Barreto',
    dentistId: 'dent-1',
    procedureId: 'proc-12',
    procedureName: 'Manutenção Ortodôntica Mensal',
    status: 'Confirmado',
    notes: 'Confirmado via WhatsApp'
  },
  {
    id: 'apt-4',
    date: '2026-12-12',
    time: '15:30',
    duration: 45,
    patientId: 'pat-1',
    patientName: 'Mariana Costa Oliveira',
    dentistId: 'dent-3',
    procedureId: 'proc-2',
    procedureName: 'Profilaxia (Limpeza + Raspagem + Flúor)',
    status: 'Agendado',
    notes: 'Sessão complementar'
  },
  {
    id: 'apt-5',
    date: '2026-12-13',
    time: '09:00',
    duration: 75,
    patientId: 'pat-2',
    patientName: 'Carlos Eduardo Santana',
    dentistId: 'dent-2',
    procedureId: 'proc-8',
    procedureName: 'Exodontia de Terceiro Molar (Siso Incluso)',
    status: 'Confirmado',
    notes: 'Jejum leve recomendado'
  }
];

const INITIAL_TRANSACTIONS = [
  { id: 'tr-1', date: '2026-12-12', monthKey: '2026-12', description: 'Plano Reabilitador Superior (Fechado) - Mariana Costa Oliveira', category: 'Orçamento Fechado', type: 'income', amount: 1270.0, status: 'Pago', method: 'Cartão Crédito' },
  { id: 'tr-2', date: '2026-12-11', monthKey: '2026-12', description: 'Implante Região 46 - Carlos Eduardo Santana', category: 'Implantodontia', type: 'income', amount: 2150.0, status: 'Pago', method: 'PIX' },
  { id: 'tr-3', date: '2026-12-10', monthKey: '2026-12', description: 'Dental Cremer - Resinas, Anestésicos e Luvas', category: 'Compra de Materiais', type: 'expense', amount: 840.5, status: 'Pago', method: 'Boleto' },
  { id: 'tr-4', date: '2026-12-15', monthKey: '2026-12', description: 'Manutenção Ortodôntica - Fernanda Lima Barreto', category: 'Ortodontia', type: 'income', amount: 180.0, status: 'Pendente', method: 'PIX' }
];

const STATUS_FLOW = ['Agendado', 'Confirmado', 'Em Atendimento', 'Concluído', 'Faltou'];

const STATUS_STYLES = {
  Agendado: 'bg-slate-100 text-slate-700 border-slate-300',
  Confirmado: 'bg-sky-100 text-sky-800 border-sky-300',
  'Em Atendimento': 'bg-amber-100 text-amber-800 border-amber-300',
  Concluído: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Faltou: 'bg-rose-100 text-rose-800 border-rose-300'
};

// ============================================================================
// UTILITÁRIOS DE FORMATAÇÃO
// ============================================================================

const formatBRL = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const formatDateBR = (isoDate) => {
  if (!isoDate) return '-';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
};

const getNextMonthKeys = (count, startMonth = '2027-01') => {
  const [startY, startM] = startMonth.split('-').map(Number);
  const months = [];
  const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  for (let i = 0; i < count; i++) {
    const totalMonths = startY * 12 + (startM - 1) + i;
    const y = Math.floor(totalMonths / 12);
    const mIdx = totalMonths % 12;
    const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
    months.push({
      key,
      label: `${monthNames[mIdx]}/${String(y).slice(-2)}`
    });
  }
  return months;
};

// ============================================================================
// SUBCOMPONENTE: CANVAS DE ASSINATURA DIGITAL (MOUSE + TOUCH / IPAD)
// ============================================================================

// ============================================================================
// COMPONENTE PRINCIPAL: ODONTOFLOW PRO
// ============================================================================

export default function App() {
  const loadInitialState = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Erro ao ler dados salvos:', e);
    }
    return {
      procedures: DEFAULT_PROCEDURES,
      patients: [],
      appointments: [],
      transactions: [],
      dentists: INITIAL_DENTISTS,
      fixedCosts: DEFAULT_FIXED_COSTS,
      paidCommissions: {},
      users: [
        { id: 'usr-1', name: 'Dra. Paloma Barreto', email: 'paloma@sttudiosorriso.com', role: 'Administrador', modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users'] },
        { id: 'usr-2', name: 'Dr. Rodrigo', email: 'rodrigo@sttudiosorriso.com', role: 'Dentista / Médico', modules: ['dashboard', 'agenda', 'patients', 'prices'] },
        { id: 'usr-3', name: 'Recepção', email: 'recepcao@sttudiosorriso.com', role: 'Recepcionista', modules: ['dashboard', 'agenda', 'patients'] }
      ]
    };
  };

  const initial = useMemo(() => loadInitialState(), []);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [procedures, setProcedures] = useState(initial.procedures);
  const [patients, setPatients] = useState(initial.patients);
  const [appointments, setAppointments] = useState(initial.appointments);
  const [transactions, setTransactions] = useState(initial.transactions);
  const [dentists, setDentists] = useState(initial.dentists || INITIAL_DENTISTS);
  const [fixedCosts, setFixedCosts] = useState(initial.fixedCosts || DEFAULT_FIXED_COSTS);
  const [paidCommissions, setPaidCommissions] = useState(initial.paidCommissions || {});
  const [users, setUsers] = useState(initial.users || [
    { id: 'usr-1', name: 'Dra. Paloma Barreto', email: 'paloma@sttudiosorriso.com', role: 'Administrador', modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users'] },
    { id: 'usr-2', name: 'Dr. Rodrigo', email: 'rodrigo@sttudiosorriso.com', role: 'Dentista / Médico', modules: ['dashboard', 'agenda', 'patients', 'prices'] },
    { id: 'usr-3', name: 'Recepção', email: 'recepcao@sttudiosorriso.com', role: 'Recepcionista', modules: ['dashboard', 'agenda', 'patients'] }
  ]);
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    role: 'Dentista / Médico',
    modules: ['dashboard', 'agenda', 'patients']
  });

  const handleCreateUser = (e) => {
    e.preventDefault();
    if (!newUserForm.name.trim() || !newUserForm.email.trim()) {
      triggerToast('Preencha nome e e-mail do usuário.', 'error');
      return;
    }
    const created = {
      id: `usr-${Date.now()}`,
      name: newUserForm.name.trim(),
      email: newUserForm.email.trim(),
      role: newUserForm.role,
      modules: newUserForm.modules
    };
    setUsers((prev) => [...prev, created]);
    setShowNewUserModal(false);
    setNewUserForm({ name: '', email: '', role: 'Dentista / Médico', modules: ['dashboard', 'agenda', 'patients'] });
    triggerToast(`Usuário ${created.name} cadastrado com sucesso!`);
  };

  const handleDeleteUser = (userId) => {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    triggerToast('Usuário removido.', 'info');
  };

  // Busca global & Toast
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState(null);

  // Estados da Agenda
  const [selectedDate, setSelectedDate] = useState('2026-12-12');
  const [selectedDentistFilter, setSelectedDentistFilter] = useState('all');
  const [showNewAptModal, setShowNewAptModal] = useState(false);
  const [newAptForm, setNewAptForm] = useState({
    patientId: initial.patients[0]?.id || '',
    dentistId: initial.dentists[0]?.id || 'dent-1',
    procedureId: initial.procedures[0]?.id || 'proc-1',
    date: '2026-12-12',
    time: '11:00',
    notes: ''
  });

  // Estados de Pacientes & Prontuário
  const [selectedPatientId, setSelectedPatientId] = useState(initial.patients[0]?.id || null);
  const [patientListSearch, setPatientListSearch] = useState('');
  const [patientSubTab, setPatientSubTab] = useState('odontogram'); // odontogram | budgets | anamnesis | prices | attachments | evolution
  const [selectedTooth, setSelectedTooth] = useState(null);

  // Modais de Pacientes
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [newPatientForm, setNewPatientForm] = useState({
    name: '',
    cpf: '',
    phone: '',
    birthDate: '1990-01-01',
    email: ''
  });

  const [showNewBudgetModal, setShowNewBudgetModal] = useState(false);
  const [newBudgetTitle, setNewBudgetTitle] = useState('');
  const [newBudgetDentistId, setNewBudgetDentistId] = useState('dent-1');
  const [newBudgetItems, setNewBudgetItems] = useState([]);
  const [budgetItemPicker, setBudgetItemPicker] = useState({
    procedureId: 'proc-3',
    tooth: '16',
    qty: 1
  });

  const [showNewEvolutionModal, setShowNewEvolutionModal] = useState(false);
  const [newEvolutionForm, setNewEvolutionForm] = useState({
    date: '2026-12-12',
    dentistId: 'dent-1',
    procedureId: 'proc-3',
    chargedValue: 260,
    notes: ''
  });

  // Fechamento de orçamento com digitação livre do valor fechado
  const [closingBudgetModal, setClosingBudgetModal] = useState(null);
  const [closedAmountInput, setClosedAmountInput] = useState('');

  // Anamnese local draft sincronizada com paciente selecionado
  const [anamnesisDraft, setAnamnesisDraft] = useState(DEFAULT_ANAMNESIS);

  // Visualizador de Anexos
  const [viewerAttachment, setViewerAttachment] = useState(null);
  const [attachmentNotesInput, setAttachmentNotesInput] = useState('');
  const [attachmentCategoryInput, setAttachmentCategoryInput] = useState('Radiografia');
  const fileInputRef = useRef(null);

  // Estados da Tabela de Preços
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [inlinePriceValue, setInlinePriceValue] = useState('');
  const [procedureSearch, setProcedureSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('Todas');
  const [editingProcedureModal, setEditingProcedureModal] = useState(null);

  // Estados do Financeiro & Previsão de Custos
  const [financeSubTab, setFinanceSubTab] = useState('ledger'); // ledger | forecast
  const [financeFilter, setFinanceFilter] = useState('all');
  const [showNewTransactionModal, setShowNewTransactionModal] = useState(false);
  const [newTransactionForm, setNewTransactionForm] = useState({
    date: '2026-12-12',
    description: '',
    category: 'Atendimento Particular',
    type: 'income',
    amount: '',
    status: 'Pago',
    method: 'PIX'
  });
  const [forecastMonthsCount, setForecastMonthsCount] = useState(6);
  const [estimatedMonthlyMaterials, setEstimatedMonthlyMaterials] = useState(1200);
  const [newFixedCostForm, setNewFixedCostForm] = useState({ name: '', category: 'Outros', amount: '' });

  // Estados de Comissões
  const [commissionMonth, setCommissionMonth] = useState('2026-12');

  // Persistência em localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          procedures,
          patients,
          appointments,
          transactions,
          dentists,
          fixedCosts,
          paidCommissions
        })
      );
    } catch (e) {
      console.warn('Espaço no localStorage próximo do limite.', e);
    }
  }, [procedures, patients, appointments, transactions, dentists, fixedCosts, paidCommissions]);

  const triggerToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleResetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setProcedures(DEFAULT_PROCEDURES);
    setPatients(INITIAL_PATIENTS);
    setAppointments(INITIAL_APPOINTMENTS);
    setTransactions(INITIAL_TRANSACTIONS);
    setDentists(INITIAL_DENTISTS);
    setFixedCosts(DEFAULT_FIXED_COSTS);
    setPaidCommissions({});
    setSelectedPatientId(INITIAL_PATIENTS[0].id);
    triggerToast('Dados de demonstração restaurados com sucesso!', 'info');
  };

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || patients[0],
    [patients, selectedPatientId]
  );

  // Sincroniza rascunho da anamnese quando o paciente muda
  useEffect(() => {
    if (selectedPatient) {
      setAnamnesisDraft({
        ...DEFAULT_ANAMNESIS,
        ...(selectedPatient.anamnesis || {})
      });
      setSelectedTooth(null);
    }
  }, [selectedPatient?.id]);

  const getPatientProcedurePrice = (patient, procedureId) => {
    const baseProc = procedures.find((p) => p.id === procedureId);
    if (!baseProc) return 0;
    if (patient && patient.customPrices && patient.customPrices[procedureId] !== undefined) {
      return Number(patient.customPrices[procedureId]);
    }
    return Number(baseProc.price);
  };

  // ============================================================================
  // BUSCA GLOBAL (PACIENTES & PROCEDIMENTOS)
  // ============================================================================

  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { patients: [], procedures: [] };
    return {
      patients: patients
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.cpf && p.cpf.includes(q)) ||
            (p.phone && p.phone.includes(q))
        )
        .slice(0, 5),
      procedures: procedures
        .filter(
          (pr) =>
            pr.name.toLowerCase().includes(q) ||
            pr.code.toLowerCase().includes(q) ||
            pr.specialty.toLowerCase().includes(q)
        )
        .slice(0, 5)
    };
  }, [globalSearch, patients, procedures]);

  // ============================================================================
  // 1. CÁLCULO DE COMISSÕES POR DENTISTA
  // ============================================================================

  const commissionsByDentist = useMemo(() => {
    return dentists.map((dentist) => {
      let productionFromEvolutions = 0;
      let budgetClosedProduction = 0;
      const details = [];

      patients.forEach((pat) => {
        (pat.evolutions || []).forEach((ev) => {
          const evMonth = (ev.date || '').slice(0, 7);
          const matchesDentist = ev.dentistId === dentist.id || ev.dentist === dentist.name;
          if (matchesDentist && evMonth === commissionMonth && (ev.chargedValue || 0) > 0) {
            const val = Number(ev.chargedValue);
            const comm = (val * dentist.commissionRate) / 100;
            productionFromEvolutions += val;
            details.push({
              id: ev.id,
              date: ev.date,
              patientName: pat.name,
              description: ev.procedure,
              source: 'Atendimento Clínico',
              baseAmount: val,
              rate: dentist.commissionRate,
              commissionAmount: comm
            });
          }
        });

        (pat.budgets || []).forEach((bud) => {
          const budMonth = (bud.date || '').slice(0, 7);
          if (bud.dentistId === dentist.id && bud.status === 'Fechado' && budMonth === commissionMonth) {
            const gross = bud.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
            const finalVal =
              bud.closedAmount !== undefined
                ? Number(bud.closedAmount)
                : Math.max(0, gross - (bud.discount || 0));
            const comm = (finalVal * dentist.commissionRate) / 100;
            budgetClosedProduction += finalVal;
            details.push({
              id: bud.id,
              date: bud.date,
              patientName: pat.name,
              description: `Orçamento Fechado: ${bud.title}`,
              source: 'Orçamento Fechado',
              baseAmount: finalVal,
              rate: dentist.commissionRate,
              commissionAmount: comm
            });
          }
        });
      });

      const totalProduction = productionFromEvolutions + budgetClosedProduction;
      const totalCommission = (totalProduction * dentist.commissionRate) / 100;
      const paymentKey = `${dentist.id}_${commissionMonth}`;
      const isPaid = Boolean(paidCommissions[paymentKey]);

      return {
        dentist,
        totalProduction,
        totalCommission,
        isPaid,
        paidInfo: paidCommissions[paymentKey] || null,
        details
      };
    });
  }, [dentists, patients, commissionMonth, paidCommissions]);

  const handleUpdateDentistRate = (dentistId, newRate) => {
    const num = Math.max(0, Math.min(100, Number(newRate) || 0));
    setDentists((prev) =>
      prev.map((d) => (d.id === dentistId ? { ...d, commissionRate: num } : d))
    );
    triggerToast(`Percentual de comissão atualizado para ${num}%.`);
  };

  const handlePayCommission = (item) => {
    const key = `${item.dentist.id}_${commissionMonth}`;
    if (paidCommissions[key]) return;

    setPaidCommissions((prev) => ({
      ...prev,
      [key]: {
        paidAt: new Date().toISOString().slice(0, 10),
        amount: item.totalCommission
      }
    }));

    setTransactions((prev) => [
      {
        id: `tr-comm-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        monthKey: commissionMonth,
        description: `Comissão (${item.dentist.commissionRate}%) - ${item.dentist.name} (${commissionMonth})`,
        category: 'Comissões Dentistas',
        type: 'expense',
        amount: item.totalCommission,
        status: 'Pago',
        method: 'Transferência / PIX'
      },
      ...prev
    ]);

    triggerToast(`Comissão de ${formatBRL(item.totalCommission)} paga e lançada como saída no caixa!`);
  };

  // ============================================================================
  // 2. ANAMNESE COMPLETA & ASSINATURA DIGITAL
  // ============================================================================

  const handleSaveAnamnesis = (patientId, updatedAnamnesis) => {
    const derivedAlerts = [];
    if (updatedAnamnesis.hypertension) derivedAlerts.push('Hipertensão');
    if (updatedAnamnesis.diabetes) derivedAlerts.push('Diabetes');
    if (updatedAnamnesis.heartCondition) derivedAlerts.push('Cardiopatia');
    if (updatedAnamnesis.pregnancyOrLactation) derivedAlerts.push('Gestante / Lactante');
    if (updatedAnamnesis.excessiveBleeding) derivedAlerts.push('Risco de Sangramento');
    if (updatedAnamnesis.bruxismOrDtm) derivedAlerts.push('Bruxismo / DTM');
    if (updatedAnamnesis.allergies?.trim()) {
      derivedAlerts.push(`Alergia: ${updatedAnamnesis.allergies.trim()}`);
    }
    if (updatedAnamnesis.continuousMedications?.trim()) {
      derivedAlerts.push(`Medicação: ${updatedAnamnesis.continuousMedications.trim()}`);
    }

    setPatients((prev) =>
      prev.map((pat) => {
        if (pat.id !== patientId) return pat;
        return {
          ...pat,
          alerts: derivedAlerts,
          anamnesis: {
            ...updatedAnamnesis,
            signedAt: updatedAnamnesis.signatureDataUrl
              ? updatedAnamnesis.signedAt || new Date().toISOString()
              : null
          }
        };
      })
    );
    triggerToast('Anamnese clínica e assinatura digital salvas no prontuário!');
  };

  // ============================================================================
  // 3. FECHAMENTO DE ORÇAMENTO COM VALOR DIGITADO & CUSTOS FIXOS
  // ============================================================================

  const handleConfirmBudgetStatus = (patientId, budget, newStatus, typedClosedAmount) => {
    const grossTotal = budget.items.reduce((acc, it) => acc + it.qty * it.unitPrice, 0);
    const finalClosed =
      newStatus === 'Fechado'
        ? Math.max(0, parseFloat(String(typedClosedAmount).replace(',', '.')) || 0)
        : grossTotal;
    const computedDiscount = Math.max(0, grossTotal - finalClosed);

    const wasAlreadyClosed = budget.status === 'Fechado';

    setPatients((prev) =>
      prev.map((pat) => {
        if (pat.id !== patientId) return pat;
        return {
          ...pat,
          budgets: (pat.budgets || []).map((b) =>
            b.id === budget.id
              ? {
                  ...b,
                  status: newStatus,
                  closedAmount: finalClosed,
                  discount: computedDiscount
                }
              : b
          )
        };
      })
    );

    if (newStatus === 'Fechado' && !wasAlreadyClosed) {
      const today = '2026-12-12';
      setTransactions((prev) => [
        {
          id: `tr-bud-${Date.now()}`,
          date: today,
          monthKey: today.slice(0, 7),
          description: `Orçamento Fechado: ${budget.title} - ${selectedPatient?.name || ''}`,
          category: 'Orçamento Fechado',
          type: 'income',
          amount: finalClosed,
          status: 'Pago',
          method: 'PIX / Cartão'
        },
        ...prev
      ]);
      triggerToast(`Orçamento marcado como FECHADO por ${formatBRL(finalClosed)} e lançado no caixa!`);
    } else {
      triggerToast(`Status do orçamento alterado para "${newStatus}".`);
    }

    setClosingBudgetModal(null);
  };

  const totalMonthlyFixedCosts = useMemo(
    () => fixedCosts.reduce((s, item) => s + Number(item.amount || 0), 0),
    [fixedCosts]
  );

  const handleUpdateFixedCostAmount = (id, rawVal) => {
    const num = Math.max(0, parseFloat(String(rawVal).replace(',', '.')) || 0);
    setFixedCosts((prev) =>
      prev.map((fc) => (fc.id === id ? { ...fc, amount: num } : fc))
    );
  };

  const handleAddFixedCost = (e) => {
    e.preventDefault();
    if (!newFixedCostForm.name.trim()) return;
    const amt = Math.max(0, parseFloat(String(newFixedCostForm.amount).replace(',', '.')) || 0);
    setFixedCosts((prev) => [
      ...prev,
      {
        id: `fc-${Date.now()}`,
        name: newFixedCostForm.name.trim(),
        category: newFixedCostForm.category || 'Outros',
        amount: amt
      }
    ]);
    setNewFixedCostForm({ name: '', category: 'Outros', amount: '' });
    triggerToast('Custo fixo adicionado à estrutura mensal!');
  };

  const handleDeleteFixedCost = (id) => {
    setFixedCosts((prev) => prev.filter((fc) => fc.id !== id));
    triggerToast('Custo fixo removido.', 'info');
  };

  const handleLaunchFixedCostsMonth = (targetMonth = '2026-12') => {
    const dateStr = `${targetMonth}-05`;
    const newEntries = fixedCosts.map((fc, idx) => ({
      id: `tr-fc-${targetMonth}-${fc.id}-${Date.now()}-${idx}`,
      date: dateStr,
      monthKey: targetMonth,
      description: `${fc.name} (${targetMonth})`,
      category: fc.category,
      type: 'expense',
      amount: Number(fc.amount),
      status: 'Pago',
      method: 'Débito / Transferência'
    }));

    setTransactions((prev) => [...newEntries, ...prev]);
    triggerToast(
      `Custos fixos mensais (${formatBRL(totalMonthlyFixedCosts)}) lançados no fluxo de caixa!`
    );
  };

  const forecastRows = useMemo(() => {
    const months = getNextMonthKeys(forecastMonthsCount, '2027-01');
    const avgMonthlyCommissions = commissionsByDentist.reduce(
      (s, item) => s + item.totalCommission,
      0
    );
    const baselineProjectedIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);

    return months.map((m) => {
      const fixedTotal = totalMonthlyFixedCosts;
      const materialsEst = Number(estimatedMonthlyMaterials) || 0;
      const commissionsEst = avgMonthlyCommissions;
      const totalEstimatedCosts = fixedTotal + materialsEst + commissionsEst;
      const projectedBalance = baselineProjectedIncome - totalEstimatedCosts;

      return {
        ...m,
        fixedCosts: fixedTotal,
        materialsEst,
        commissionsEst,
        totalEstimatedCosts,
        projectedIncome: baselineProjectedIncome,
        projectedBalance
      };
    });
  }, [
    forecastMonthsCount,
    totalMonthlyFixedCosts,
    estimatedMonthlyMaterials,
    commissionsByDentist,
    transactions
  ]);

  // ============================================================================
  // AÇÕES DE TABELA DE PREÇOS, ODONTOGRAMA, ANEXOS, EVOLUÇÃO & AGENDA
  // ============================================================================

  const handleSaveInlinePrice = (procId) => {
    const parsed = parseFloat(String(inlinePriceValue).replace(',', '.'));
    if (isNaN(parsed) || parsed < 0) {
      triggerToast('Informe um valor numérico válido.', 'error');
      return;
    }
    setProcedures((prev) =>
      prev.map((p) => (p.id === procId ? { ...p, price: parsed } : p))
    );
    setEditingPriceId(null);
    triggerToast('Preço padrão atualizado com sucesso!');
  };

  const handleSavePatientCustomPrice = (patientId, procedureId, rawVal) => {
    setPatients((prev) =>
      prev.map((pat) => {
        if (pat.id !== patientId) return pat;
        const nextCustom = { ...(pat.customPrices || {}) };
        if (rawVal === '' || rawVal === null) {
          delete nextCustom[procedureId];
        } else {
          const parsed = parseFloat(String(rawVal).replace(',', '.'));
          if (!isNaN(parsed) && parsed >= 0) {
            nextCustom[procedureId] = parsed;
          }
        }
        return { ...pat, customPrices: nextCustom };
      })
    );
    triggerToast('Tabela personalizada do paciente atualizada!');
  };

  const handleSetToothStatus = (toothNumber, statusKey) => {
    if (!selectedPatient) return;
    setPatients((prev) =>
      prev.map((pat) => {
        if (pat.id !== selectedPatient.id) return pat;
        const nextOdonto = { ...(pat.odontogram || {}) };
        if (statusKey === 'healthy') {
          delete nextOdonto[toothNumber];
        } else {
          nextOdonto[toothNumber] = statusKey;
        }
        return { ...pat, odontogram: nextOdonto };
      })
    );
    triggerToast(`Elemento ${toothNumber} marcado como "${TOOTH_STATUS_META[statusKey].label}".`);
  };

  const handleCreatePatient = (e) => {
    e.preventDefault();
    if (!newPatientForm.name.trim()) {
      triggerToast('Informe o nome completo do paciente.', 'error');
      return;
    }
    const newPat = {
      id: `pat-${Date.now()}`,
      name: newPatientForm.name.trim(),
      cpf: newPatientForm.cpf || '000.000.000-00',
      phone: newPatientForm.phone || '(75) 99999-0000',
      birthDate: newPatientForm.birthDate || '1990-01-01',
      email: newPatientForm.email || '',
      alerts: [],
      lastVisit: '2026-12-12',
      nextReturn: '2027-06-12',
      customPrices: {},
      anamnesis: { ...DEFAULT_ANAMNESIS },
      odontogram: {},
      evolutions: [],
      budgets: [],
      attachments: []
    };
    setPatients((prev) => [newPat, ...prev]);
    setSelectedPatientId(newPat.id);
    setShowNewPatientModal(false);
    setNewPatientForm({ name: '', cpf: '', phone: '', birthDate: '1990-01-01', email: '' });
    triggerToast(`Paciente ${newPat.name} cadastrado com sucesso!`);
  };

  const handleAddBudgetItemToDraft = () => {
    const proc = procedures.find((p) => p.id === budgetItemPicker.procedureId);
    if (!proc || !selectedPatient) return;
    const effectivePrice = getPatientProcedurePrice(selectedPatient, proc.id);
    const qty = Math.max(1, Number(budgetItemPicker.qty) || 1);

    setNewBudgetItems((prev) => [
      ...prev,
      {
        id: `bi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        procedureId: proc.id,
        name: proc.name,
        tooth: budgetItemPicker.tooth || 'Geral',
        qty,
        unitPrice: effectivePrice
      }
    ]);
  };

  const handleSaveNewBudget = (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (!newBudgetTitle.trim() || newBudgetItems.length === 0) {
      triggerToast('Informe um título e adicione ao menos 1 procedimento.', 'error');
      return;
    }
    const gross = newBudgetItems.reduce((s, it) => s + it.qty * it.unitPrice, 0);
    const createdBudget = {
      id: `bud-${Date.now()}`,
      title: newBudgetTitle.trim(),
      dentistId: newBudgetDentistId,
      date: '2026-12-12',
      status: 'Em Aberto',
      discount: 0,
      closedAmount: gross,
      items: newBudgetItems
    };

    setPatients((prev) =>
      prev.map((pat) =>
        pat.id === selectedPatient.id
          ? { ...pat, budgets: [createdBudget, ...(pat.budgets || [])] }
          : pat
      )
    );
    setShowNewBudgetModal(false);
    setNewBudgetTitle('');
    setNewBudgetItems([]);
    triggerToast('Plano de tratamento / orçamento criado!');
  };

  const handleSaveNewEvolution = (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    const proc = procedures.find((p) => p.id === newEvolutionForm.procedureId);
    const dent = dentists.find((d) => d.id === newEvolutionForm.dentistId);

    const createdEvo = {
      id: `ev-${Date.now()}`,
      date: newEvolutionForm.date || '2026-12-12',
      dentistId: dent?.id || 'dent-1',
      dentist: dent?.name || 'Profissional',
      procedure: proc?.name || 'Atendimento Clínico',
      chargedValue: Math.max(0, Number(newEvolutionForm.chargedValue) || 0),
      notes: newEvolutionForm.notes.trim() || 'Procedimento realizado conforme planejamento clínico.'
    };

    setPatients((prev) =>
      prev.map((pat) =>
        pat.id === selectedPatient.id
          ? {
              ...pat,
              lastVisit: createdEvo.date,
              evolutions: [createdEvo, ...(pat.evolutions || [])]
            }
          : pat
      )
    );
    setShowNewEvolutionModal(false);
    setNewEvolutionForm({
      date: '2026-12-12',
      dentistId: 'dent-1',
      procedureId: 'proc-3',
      chargedValue: 260,
      notes: ''
    });
    triggerToast('Evolução clínica registrada no prontuário!');
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPatient) return;

    const reader = new FileReader();
    reader.onload = () => {
      const newAttachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        category: attachmentCategoryInput,
        date: '2026-12-12',
        size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        type: file.type || 'image/png',
        url: reader.result,
        notes: attachmentNotesInput.trim() || 'Arquivo anexado ao prontuário digital.'
      };

      setPatients((prev) =>
        prev.map((pat) =>
          pat.id === selectedPatient.id
            ? { ...pat, attachments: [newAttachment, ...(pat.attachments || [])] }
            : pat
        )
      );
      setAttachmentNotesInput('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      triggerToast(`Arquivo "${file.name}" anexado com sucesso!`);
    };
    reader.readAsDataURL(file);
  };

  const handleAdvanceAppointmentStatus = (aptId) => {
    setAppointments((prev) =>
      prev.map((apt) => {
        if (apt.id !== aptId) return apt;
        const idx = STATUS_FLOW.indexOf(apt.status);
        const nextStatus = STATUS_FLOW[(idx + 1) % STATUS_FLOW.length];
        triggerToast(`Consulta de ${apt.patientName}: ${nextStatus}`);
        return { ...apt, status: nextStatus };
      })
    );
  };

  const handleRescheduleAppointment = (aptId, newTime) => {
    setAppointments((prev) =>
      prev.map((apt) => (apt.id === aptId ? { ...apt, time: newTime } : apt))
    );
    triggerToast(`Agendamento reagendado com sucesso para as ${newTime}!`);
  };

  const handleCreateAppointment = (e) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === newAptForm.patientId);
    const proc = procedures.find((p) => p.id === newAptForm.procedureId);
    if (!pat || !proc) return;

    const created = {
      id: `apt-${Date.now()}`,
      date: newAptForm.date,
      time: newAptForm.time,
      duration: proc.duration || 45,
      patientId: pat.id,
      patientName: pat.name,
      dentistId: newAptForm.dentistId,
      procedureId: proc.id,
      procedureName: proc.name,
      status: 'Agendado',
      notes: newAptForm.notes
    };

    setAppointments((prev) => [...prev, created]);
    setShowNewAptModal(false);
    triggerToast(`Agendamento criado para ${pat.name} às ${created.time}!`);
  };

  const handleCreateTransaction = (e) => {
    e.preventDefault();
    const amt = parseFloat(String(newTransactionForm.amount).replace(',', '.'));
    if (!newTransactionForm.description.trim() || isNaN(amt) || amt <= 0) {
      triggerToast('Preencha descrição e valor válido.', 'error');
      return;
    }

    const created = {
      id: `tr-${Date.now()}`,
      date: newTransactionForm.date,
      monthKey: newTransactionForm.date.slice(0, 7),
      description: newTransactionForm.description.trim(),
      category: newTransactionForm.category,
      type: newTransactionForm.type,
      amount: amt,
      status: newTransactionForm.status,
      method: newTransactionForm.method
    };

    setTransactions((prev) => [created, ...prev]);
    setShowNewTransactionModal(false);
    setNewTransactionForm({
      date: '2026-12-12',
      description: '',
      category: 'Atendimento Particular',
      type: 'income',
      amount: '',
      status: 'Pago',
      method: 'PIX'
    });
    triggerToast('Lançamento financeiro registrado!');
  };

  const handleSaveProcedureModal = (e) => {
    e.preventDefault();
    if (!editingProcedureModal) return;
    const priceNum = Math.max(0, parseFloat(String(editingProcedureModal.price).replace(',', '.')) || 0);
    const durationNum = Math.max(10, Number(editingProcedureModal.duration) || 30);

    if (editingProcedureModal.isNew) {
      const created = {
        id: `proc-${Date.now()}`,
        code: editingProcedureModal.code || '10.01',
        name: editingProcedureModal.name.trim(),
        specialty: editingProcedureModal.specialty || 'Clínica Geral',
        duration: durationNum,
        price: priceNum
      };
      setProcedures((prev) => [...prev, created]);
      triggerToast('Novo procedimento adicionado à tabela!');
    } else {
      setProcedures((prev) =>
        prev.map((p) =>
          p.id === editingProcedureModal.id
            ? {
                ...p,
                code: editingProcedureModal.code,
                name: editingProcedureModal.name.trim(),
                specialty: editingProcedureModal.specialty,
                duration: durationNum,
                price: priceNum
              }
            : p
        )
      );
      triggerToast('Procedimento atualizado!');
    }
    setEditingProcedureModal(null);
  };

  // ============================================================================
  // MÉTRICAS AGREGADAS PARA DASHBOARD & FINANCEIRO
  // ============================================================================

  const financialMetrics = useMemo(() => {
    const paidIncomes = transactions
      .filter((t) => t.type === 'income' && t.status === 'Pago')
      .reduce((s, t) => s + t.amount, 0);
    const pendingIncomes = transactions
      .filter((t) => t.type === 'income' && t.status === 'Pendente')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const netBalance = paidIncomes - totalExpenses;

    const openBudgetsTotal = patients.reduce((sum, pat) => {
      const patOpen = (pat.budgets || [])
        .filter((b) => b.status === 'Em Aberto')
        .reduce(
          (bSum, b) =>
            bSum + b.items.reduce((iSum, it) => iSum + it.qty * it.unitPrice, 0),
          0
        );
      return sum + patOpen;
    }, 0);

    return {
      paidIncomes,
      pendingIncomes,
      totalExpenses,
      netBalance,
      openBudgetsTotal
    };
  }, [transactions, patients]);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((apt) => apt.date === selectedDate)
      .filter((apt) => selectedDentistFilter === 'all' || apt.dentistId === selectedDentistFilter)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, selectedDate, selectedDentistFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tr) => {
      if (financeFilter === 'income') return tr.type === 'income';
      if (financeFilter === 'expense') return tr.type === 'expense';
      if (financeFilter === 'pending') return tr.status === 'Pendente';
      return true;
    });
  }, [transactions, financeFilter]);

  const specialties = useMemo(() => {
    const set = new Set(procedures.map((p) => p.specialty));
    return ['Todas', ...Array.from(set)];
  }, [procedures]);

  const filteredProcedures = useMemo(() => {
    return procedures.filter((p) => {
      const matchesSpec = specialtyFilter === 'Todas' || p.specialty === specialtyFilter;
      const q = procedureSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.specialty.toLowerCase().includes(q);
      return matchesSpec && matchesQuery;
    });
  }, [procedures, specialtyFilter, procedureSearch]);

  const filteredPatientsList = useMemo(() => {
    const q = patientListSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.cpf.includes(q) ||
        p.phone.includes(q)
    );
  }, [patients, patientListSearch]);

  // ============================================================================
  // RENDERIZAÇÃO DE DENTE INDIVIDUAL NO ODONTOGRAMA
  // ============================================================================

  const renderToothCard = (toothNumber) => {
    const statusKey = selectedPatient?.odontogram?.[toothNumber] || 'healthy';
    const meta = TOOTH_STATUS_META[statusKey] || TOOTH_STATUS_META.healthy;
    const isSelected = selectedTooth === toothNumber;

    return (
      <button
        key={toothNumber}
        type="button"
        onClick={() => setSelectedTooth(toothNumber)}
        className={`group flex flex-col items-center justify-between p-1.5 sm:p-2 rounded-xl border-2 transition-all ${meta.bg} ${meta.border} ${
          isSelected ? 'ring-2 ring-teal-500 ring-offset-2 scale-105 shadow-md' : 'hover:scale-105'
        }`}
        title={`Dente ${toothNumber} - ${meta.label}`}
      >
        <span className={`text-[11px] font-bold ${meta.text}`}>{toothNumber}</span>
        {/* Silhueta Anatômica Estilizada do Dente */}
        <svg viewBox="0 0 32 36" className="w-6 h-7 my-1">
          <path
            d="M8 6 C8 3, 24 3, 24 6 C26 11, 25 18, 22 23 L19 32 C18 34, 16 32, 16 27 C16 32, 14 34, 13 32 L10 23 C7 18, 6 11, 8 6 Z"
            fill={statusKey === 'extraction' ? '#334155' : '#ffffff'}
            stroke={statusKey === 'extraction' ? '#f8fafc' : '#64748b'}
            strokeWidth="2"
          />
          {statusKey !== 'healthy' && (
            <circle
              cx="16"
              cy="13"
              r="4.5"
              className={
                statusKey === 'caries'
                  ? 'fill-rose-500'
                  : statusKey === 'restoration'
                  ? 'fill-sky-500'
                  : statusKey === 'canal'
                  ? 'fill-amber-500'
                  : statusKey === 'crown'
                  ? 'fill-purple-500'
                  : statusKey === 'implant'
                  ? 'fill-teal-600'
                  : 'fill-rose-500'
              }
            />
          )}
        </svg>
        <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
      </button>
    );
  };

  // ============================================================================
  // ITENS DE NAVEGAÇÃO LATERAL
  // ============================================================================

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'agenda', label: 'Agenda Inteligente', icon: CalendarIcon },
    { id: 'patients', label: 'Pacientes & Prontuário', icon: Users },
    { id: 'prices', label: 'Tabela de Preços', icon: Stethoscope },
    { id: 'finance', label: 'Financeiro & Custos', icon: DollarSign },
    { id: 'commissions', label: 'Comissões & Equipe', icon: Percent },
    { id: 'users', label: 'Usuários & Acessos', icon: UserPlus },
    { id: 'operations', label: 'Operações da Clínica', icon: ClipboardList }
  ];

  const totalPatientsCount = patients.length;
  const todayAptsCount = appointments.filter((a) => a.date === '2026-12-12').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col lg:flex-row font-sans">
      {/* TOAST FLUTUANTE */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border bg-slate-900 text-white border-slate-700 animate-bounce">
          {toast.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{toast.msg}</span>
        </div>
      )}

      {/* SIDEBAR DESKTOP & MOBILE */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-slate-700 flex items-center justify-center shadow-lg shadow-indigo-950/50">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Sttudio <span className="text-indigo-400">Sorriso</span>
              </h1>
              <p className="text-xs text-slate-400 mt-1">Gestão Clínica Integrada</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* QUICK STATS IN SIDEBAR */}
        <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800 grid grid-cols-2 gap-2 text-center">
          <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
            <span className="block text-[10px] text-slate-400 uppercase tracking-wider">Pacientes</span>
            <span className="text-base font-bold text-white font-mono tabular-nums">{totalPatientsCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
            <span className="block text-[10px] text-slate-400 uppercase tracking-wider">Hoje</span>
            <span className="text-base font-bold text-indigo-400 font-mono tabular-nums">{todayAptsCount} agend.</span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-slate-700 text-white shadow-md shadow-indigo-950/40'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-indigo-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">

          <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700/70">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>Clínica Odontológica</span>
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Online
              </span>
            </div>
            <p className="text-sm font-semibold text-white">Sttudio Sorriso • Valença-BA</p>
            <p className="text-xs text-slate-400 mt-0.5">{patients.length} pacientes ativos</p>
          </div>

          <button
            type="button"
            onClick={handleResetDemoData}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar Dados Demo
          </button>
        </div>
      </aside>

      {/* OVERLAY MOBILE SIDEBAR */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* CONTEÚDO PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOPBAR GLOBAL */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Buscar paciente (nome, CPF, telefone) ou procedimento..."
                className="w-full pl-10 pr-8 py-2 rounded-xl bg-slate-100 border border-transparent focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 text-sm outline-none transition-all"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* DROPDOWN RESULTADOS DA BUSCA GLOBAL */}
              {globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3 z-50 space-y-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1">
                      Pacientes ({globalSearchResults.patients.length})
                    </p>
                    {globalSearchResults.patients.length === 0 ? (
                      <p className="text-xs text-slate-500 px-2 py-1">Nenhum paciente encontrado.</p>
                    ) : (
                      globalSearchResults.patients.map((pat) => (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => {
                            setSelectedPatientId(pat.id);
                            setActiveTab('patients');
                            setGlobalSearch('');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-teal-50 text-left transition-colors"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{pat.name}</p>
                            <p className="text-xs text-slate-500">
                              {pat.phone} • CPF: {pat.cpf}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-teal-600" />
                        </button>
                      ))
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1">
                      Procedimentos ({globalSearchResults.procedures.length})
                    </p>
                    {globalSearchResults.procedures.length === 0 ? (
                      <p className="text-xs text-slate-500 px-2 py-1">Nenhum procedimento encontrado.</p>
                    ) : (
                      globalSearchResults.procedures.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            setProcedureSearch(pr.name);
                            setActiveTab('prices');
                            setGlobalSearch('');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-teal-50 text-left transition-colors"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-800">
                              <span className="text-teal-600 font-mono mr-1.5">{pr.code}</span>
                              {pr.name}
                            </p>
                            <p className="text-xs text-slate-500">{pr.specialty}</p>
                          </div>
                          <span className="text-sm font-bold text-emerald-700">
                            {formatBRL(pr.price)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
              <CalendarIcon className="w-3.5 h-3.5 text-teal-600" />
              <span>Hoje: 12/12/2026</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('agenda');
                setShowNewAptModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Agendar Consulta</span>
            </button>
          </div>
        </header>

        {/* ÁREA DE CONTEÚDO DAS ABAS */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'operations' && (
            <Suspense fallback={<div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Carregando operações da clínica...</div>}>
              <ClinicOperations patients={patients} dentists={dentists} appointments={appointments} />
            </Suspense>
          )}
          {/* ================================================================
              MÓDULO 1: DASHBOARD (VISÃO GERAL)
          ================================================================ */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Visão Geral da Clínica</h2>
                  <p className="text-sm text-slate-500">
                    Indicadores financeiros, agenda diária e produtividade da equipe em tempo real.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('patients');
                      setShowNewPatientModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold shadow-2xs"
                  >
                    <UserPlus className="w-4 h-4 text-teal-600" />
                    Novo Paciente
                  </button>
                </div>
              </div>

              {/* KPI CARDS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Faturamento Recebido
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-3">
                    {formatBRL(financialMetrics.paidIncomes)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    + {formatBRL(financialMetrics.pendingIncomes)} a receber
                  </p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Despesas & Custos
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                      <ArrowDownRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-3">
                    {formatBRL(financialMetrics.totalExpenses)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Custo fixo base: {formatBRL(totalMonthlyFixedCosts)}/mês
                  </p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Saldo Líquido em Caixa
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                      <DollarSign className="w-5 h-5" />
                    </div>
                  </div>
                  <p
                    className={`text-2xl font-bold mt-3 ${
                      financialMetrics.netBalance >= 0 ? 'text-teal-700' : 'text-rose-600'
                    }`}
                  >
                    {formatBRL(financialMetrics.netBalance)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Competência Dezembro/2026</p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Orçamentos em Aberto
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-3">
                    {formatBRL(financialMetrics.openBudgetsTotal)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Aguardando aprovação do paciente</p>
                </div>
              </div>

              {/* GRID PRINCIPAL DO DASHBOARD */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* AGENDA DE HOJE */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">Agenda de Hoje (12/12/2026)</h3>
                      <p className="text-xs text-slate-500">
                        Clique no status para avançar o fluxo de atendimento na recepção
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('agenda')}
                      className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                    >
                      Ver agenda completa <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {appointments
                      .filter((a) => a.date === '2026-12-12')
                      .sort((a, b) => a.time.localeCompare(b.time))
                      .map((apt) => {
                        const dentist = dentists.find((d) => d.id === apt.dentistId);
                        return (
                          <div
                            key={apt.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="flex items-start sm:items-center gap-3.5">
                              <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-800 font-bold text-sm text-center min-w-[68px]">
                                {apt.time}
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientId(apt.patientId);
                                    setActiveTab('patients');
                                  }}
                                  className="font-semibold text-slate-900 hover:text-teal-600 text-left"
                                >
                                  {apt.patientName}
                                </button>
                                <p className="text-xs text-slate-500">
                                  {apt.procedureName} •{' '}
                                  <span className="font-medium text-slate-700">
                                    {dentist?.name}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleAdvanceAppointmentStatus(apt.id)}
                              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-transform active:scale-95 self-start sm:self-center ${
                                STATUS_STYLES[apt.status] || STATUS_STYLES.Agendado
                              }`}
                            >
                              {apt.status}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* COLUNA DIREITA: ALERTAS DE RETORNO & EQUIPE */}
                <div className="space-y-6">
                  {/* PRODUTIVIDADE DA EQUIPE */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900">Produção da Equipe (Dez/26)</h3>
                      <Award className="w-5 h-5 text-teal-600" />
                    </div>
                    <div className="space-y-3">
                      {commissionsByDentist.map((item) => (
                        <div
                          key={item.dentist.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-slate-800">
                              {item.dentist.name}
                            </span>
                            <span className="text-xs font-bold text-teal-700">
                              {formatBRL(item.totalProduction)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-slate-500 mt-1">
                            <span>Comissão ({item.dentist.commissionRate}%)</span>
                            <span className="font-semibold text-slate-700">
                              {formatBRL(item.totalCommission)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ALERTAS DE RETORNO PREVENTIVO */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900">Retornos Preventivos</h3>
                      <Clock className="w-5 h-5 text-amber-500" />
                    </div>
                    {patients.map((pat) => (
                      <div
                        key={pat.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-100 hover:border-teal-200 transition-colors"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-800">{pat.name}</p>
                          <p className="text-xs text-slate-500">
                            Próximo retorno: {formatDateBR(pat.nextReturn)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            triggerToast(`Lembrete de retorno enviado via WhatsApp para ${pat.name}!`)
                          }
                          className="p-2 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                          title="Enviar lembrete WhatsApp"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MÓDULO 2: AGENDA INTELIGENTE
          ================================================================ */}
          {activeTab === 'agenda' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Agenda Inteligente</h2>
                  <p className="text-sm text-slate-500">
                    Controle de horários por profissional, confirmação rápida e fluxo de recepção.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 outline-none focus:border-teal-500"
                  />

                  <select
                    value={selectedDentistFilter}
                    onChange={(e) => setSelectedDentistFilter(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 outline-none focus:border-teal-500"
                  >
                    <option value="all">Todos os Dentistas</option>
                    {dentists.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowNewAptModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Novo Agendamento
                  </button>
                </div>
              </div>

              {/* BARRA DE LEGENDA DO FLUXO */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-500 mr-1">Fluxo de Status:</span>
                  {STATUS_FLOW.map((st, idx) => (
                    <React.Fragment key={st}>
                      <span className={`px-2.5 py-1 rounded-full font-semibold border ${STATUS_STYLES[st]}`}>
                        {st}
                      </span>
                      {idx < STATUS_FLOW.length - 1 && (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <span className="text-xs text-slate-500">
                  {filteredAppointments.length} agendamento(s) em {formatDateBR(selectedDate)}
                </span>
              </div>

              {/* AGENDA INTELIGENTE ESTILO DENTISTA ORGANIZADO / CAPIM (COM DRAG & DROP) */}
              <div className="space-y-4">
                <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDentistFilter('all')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                      selectedDentistFilter === 'all'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Todas Agendas
                  </button>
                  {dentists.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDentistFilter(d.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                        selectedDentistFilter === d.id
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {d.name}
                    </button>
                  ))}
                </div>

                <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-3.5 text-xs text-indigo-900 flex items-center justify-between">
                  <span>💡 <strong>Agenda Interativa:</strong> Arraste os blocos de horário para qualquer linha de hora abaixo para reagendar instantaneamente.</span>
                  <span className="font-semibold">{formatDateBR(selectedDate)}</span>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="divide-y divide-slate-100">
                    {['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'].map((hour) => {
                      const hourApts = filteredAppointments.filter((a) => (a.time || '').startsWith(hour.slice(0, 2)));

                      return (
                        <div
                          key={hour}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const aptId = e.dataTransfer.getData('text/plain');
                            if (aptId) handleRescheduleAppointment(aptId, hour);
                          }}
                          className="flex items-stretch min-h-[76px] hover:bg-slate-50/50 transition-colors group"
                        >
                          <div className="w-24 p-3 bg-slate-50 border-r border-slate-200 flex items-center justify-center font-mono text-xs font-bold text-slate-500">
                            {hour}
                          </div>

                          <div className="flex-1 p-2 flex flex-wrap items-center gap-3">
                            {hourApts.length === 0 ? (
                              <span className="text-xs text-slate-400 italic group-hover:text-slate-500">
                                Arraste um agendamento para cá ou clique em Novo Agendamento...
                              </span>
                            ) : (
                              hourApts.map((apt) => {
                                const dentist = dentists.find((d) => d.id === apt.dentistId);
                                const pat = patients.find((p) => p.id === apt.patientId);

                                return (
                                  <div
                                    key={apt.id}
                                    draggable="true"
                                    onDragStart={(e) => e.dataTransfer.setData('text/plain', apt.id)}
                                    className="flex items-center justify-between gap-4 p-3 rounded-xl bg-white border-2 border-indigo-100 shadow-sm hover:shadow-md cursor-grab active:cursor-grabbing transition-all min-w-[320px] max-w-md"
                                  >
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                          {apt.time} ({apt.duration}m)
                                        </span>
                                        <span className="text-xs font-bold text-slate-900">{apt.patientName}</span>
                                      </div>
                                      <p className="text-xs text-slate-600 font-medium">{apt.procedureName}</p>
                                      <p className="text-[11px] text-indigo-600 font-semibold">{dentist?.name}</p>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleAdvanceAppointmentStatus(apt.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${STATUS_STYLES[apt.status] || STATUS_STYLES.Agendado}`}
                                        title="Alterar status"
                                      >
                                        {apt.status}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          triggerToast(`Lembrete WhatsApp enviado para ${apt.patientName}!`)
                                        }
                                        className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        title="Enviar WhatsApp"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MÓDULO 3: PACIENTES & PRONTUÁRIO ELETRÔNICO
          ================================================================ */}
          {activeTab === 'patients' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LISTA LATERAL DE PACIENTES */}
              <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col overflow-hidden h-fit">
                <div className="p-4 border-b border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">Pacientes ({patients.length})</h3>
                    <button
                      type="button"
                      onClick={() => setShowNewPatientModal(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Novo
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={patientListSearch}
                      onChange={(e) => setPatientListSearch(e.target.value)}
                      placeholder="Filtrar paciente..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 text-xs outline-none focus:bg-white focus:ring-2 focus:ring-teal-500/30"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                  {filteredPatientsList.map((pat) => {
                    const isSelected = pat.id === selectedPatient?.id;
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => setSelectedPatientId(pat.id)}
                        className={`w-full p-4 text-left transition-colors flex items-start justify-between gap-2 ${
                          isSelected ? 'bg-teal-50/80 border-l-4 border-teal-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 truncate">{pat.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{pat.phone}</p>
                          {pat.alerts?.length > 0 && (
                            <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" />
                              {pat.alerts.length} alerta(s) clínico(s)
                            </span>
                          )}
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 mt-1 ${
                            isSelected ? 'text-teal-600' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PRONTUÁRIO COMPLETO DO PACIENTE SELECIONADO */}
              {selectedPatient && (
                <div className="lg:col-span-8 xl:col-span-9 space-y-5">
                  {/* CABEÇALHO DO PACIENTE */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white font-bold text-xl flex items-center justify-center shrink-0">
                          {selectedPatient.name
                            .split(' ')
                            .slice(0, 2)
                            .map((n) => n[0])
                            .join('')}
                        </div>
                        <div>
                          <h2 className="text-xl font-bold text-slate-900">{selectedPatient.name}</h2>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                            <span>CPF: {selectedPatient.cpf}</span>
                            <span>Tel: {selectedPatient.phone}</span>
                            <span>Nasc: {formatDateBR(selectedPatient.birthDate)}</span>
                            <span>Última visita: {formatDateBR(selectedPatient.lastVisit)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNewAptForm((prev) => ({ ...prev, patientId: selectedPatient.id }));
                            setActiveTab('agenda');
                            setShowNewAptModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                          Agendar Retorno
                        </button>
                      </div>
                    </div>

                    {/* ALERTAS CLÍNICOS EM DESTAQUE */}
                    {selectedPatient.alerts?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-rose-800 font-bold text-xs mr-2">
                          <ShieldAlert className="w-4 h-4 text-rose-600" />
                          ALERTA CLÍNICO:
                        </div>
                        {selectedPatient.alerts.map((al, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                          >
                            {al}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* SUB-ABAS DO PRONTUÁRIO (6 ABAS COMPLETAS) */}
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                      {[
                        { id: 'odontogram', label: 'Odontograma', icon: Smile },
                        { id: 'budgets', label: 'Orçamentos', icon: FileText },
                        { id: 'anamnesis', label: 'Anamnese & Assinatura', icon: PenTool },
                        { id: 'prices', label: 'Tabela Personalizada', icon: DollarSign },
                        { id: 'attachments', label: 'Anexos & Exames', icon: Paperclip },
                        { id: 'evolution', label: 'Evolução Clínica', icon: Activity }
                      ].map((tab) => {
                        const Icon = tab.icon;
                        const active = patientSubTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPatientSubTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                              active
                                ? 'bg-slate-900 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SUB-ABA 1: ODONTOGRAMA INTERATIVO */}
                  {patientSubTab === 'odontogram' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-bold text-slate-900">
                            Odontograma Digital Permanente (Notação FDI)
                          </h3>
                          <p className="text-xs text-slate-500">
                            Clique em qualquer elemento dentário para registrar cáries, restaurações, canais ou implantes.
                          </p>
                        </div>
                        {/* LEGENDA */}
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(TOOTH_STATUS_META).map(([key, meta]) => (
                            <span
                              key={key}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${meta.badge}`}
                            >
                              <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                              {meta.label}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* ARCADA SUPERIOR */}
                      <div className="space-y-2">
                        <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400">
                          Arcada Superior
                        </p>
                        <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
                          {UPPER_RIGHT_TEETH.map((t) => renderToothCard(t))}
                          {UPPER_LEFT_TEETH.map((t) => renderToothCard(t))}
                        </div>
                      </div>

                      {/* ARCADA INFERIOR */}
                      <div className="space-y-2 pt-2 border-t border-dashed border-slate-200">
                        <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
                          {LOWER_RIGHT_TEETH.map((t) => renderToothCard(t))}
                          {LOWER_LEFT_TEETH.map((t) => renderToothCard(t))}
                        </div>
                        <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400">
                          Arcada Inferior
                        </p>
                      </div>

                      {/* PAINEL DE EDIÇÃO DO DENTE SELECIONADO */}
                      {selectedTooth ? (
                        <div className="p-4 rounded-2xl bg-slate-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              Elemento Dentário {selectedTooth} Selecionado
                            </p>
                            <p className="text-xs text-slate-500">
                              Estado atual:{' '}
                              <span className="font-semibold text-teal-700">
                                {
                                  TOOTH_STATUS_META[
                                    selectedPatient.odontogram?.[selectedTooth] || 'healthy'
                                  ].label
                                }
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {Object.entries(TOOTH_STATUS_META).map(([key, meta]) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => handleSetToothStatus(selectedTooth, key)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${meta.bg} ${meta.border} ${meta.text} hover:opacity-90`}
                              >
                                {meta.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                          Selecione um dente acima para alterar sua condição clínica.
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-ABA 2: ORÇAMENTOS & PLANOS DE TRATAMENTO */}
                  {patientSubTab === 'budgets' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-slate-900">Orçamentos & Planos de Tratamento</h3>
                          <p className="text-xs text-slate-500">
                            Ao marcar um orçamento como "Fechado", digite o valor negociado para lançar automaticamente no caixa.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowNewBudgetModal(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                        >
                          <Plus className="w-4 h-4" />
                          Novo Orçamento
                        </button>
                      </div>

                      {(selectedPatient.budgets || []).length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                          Nenhum orçamento cadastrado para este paciente ainda.
                        </div>
                      ) : (
                        selectedPatient.budgets.map((bud) => {
                          const grossTotal = bud.items.reduce(
                            (acc, it) => acc + it.qty * it.unitPrice,
                            0
                          );
                          const finalValue =
                            bud.closedAmount !== undefined
                              ? Number(bud.closedAmount)
                              : Math.max(0, grossTotal - (bud.discount || 0));
                          const dentist = dentists.find((d) => d.id === bud.dentistId);

                          return (
                            <div
                              key={bud.id}
                              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                                <div>
                                  <div className="flex items-center gap-2.5">
                                    <h4 className="font-bold text-slate-900">{bud.title}</h4>
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        bud.status === 'Fechado'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : bud.status === 'Recusado'
                                          ? 'bg-rose-100 text-rose-700'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}
                                    >
                                      {bud.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    Data: {formatDateBR(bud.date)} • Responsável:{' '}
                                    {dentist?.name || 'Equipe Clínica'}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {bud.status !== 'Fechado' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setClosingBudgetModal({
                                          patientId: selectedPatient.id,
                                          budget: bud
                                        });
                                        setClosedAmountInput(String(grossTotal.toFixed(2)));
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                      Fechar Orçamento (Digitar Valor)
                                    </button>
                                  )}
                                  {bud.status === 'Em Aberto' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleConfirmBudgetStatus(
                                          selectedPatient.id,
                                          bud,
                                          'Recusado',
                                          0
                                        )
                                      }
                                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 text-xs font-semibold"
                                    >
                                      Recusar
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="text-slate-400 border-b border-slate-100">
                                      <th className="py-2 font-semibold">Procedimento</th>
                                      <th className="py-2 font-semibold">Dente/Região</th>
                                      <th className="py-2 font-semibold text-center">Qtd</th>
                                      <th className="py-2 font-semibold text-right">Unitário</th>
                                      <th className="py-2 font-semibold text-right">Subtotal</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-50">
                                    {bud.items.map((it) => (
                                      <tr key={it.id}>
                                        <td className="py-2.5 font-medium text-slate-800">{it.name}</td>
                                        <td className="py-2.5 text-slate-500">{it.tooth}</td>
                                        <td className="py-2.5 text-center">{it.qty}</td>
                                        <td className="py-2.5 text-right">{formatBRL(it.unitPrice)}</td>
                                        <td className="py-2.5 text-right font-semibold">
                                          {formatBRL(it.qty * it.unitPrice)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-6 pt-3 border-t border-slate-100 text-sm">
                                <div className="text-slate-500">
                                  Valor Tabela: <span className="font-semibold">{formatBRL(grossTotal)}</span>
                                </div>
                                {bud.discount > 0 && (
                                  <div className="text-amber-600">
                                    Desconto: <span className="font-semibold">-{formatBRL(bud.discount)}</span>
                                  </div>
                                )}
                                <div className="text-base font-bold text-teal-700">
                                  {bud.status === 'Fechado' ? 'Valor Fechado:' : 'Total Previsto:'}{' '}
                                  {formatBRL(finalValue)}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* SUB-ABA 3: ANAMNESE & ASSINATURA DIGITAL */}
                  {patientSubTab === 'anamnesis' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                        <div>
                          <h3 className="font-bold text-slate-900">
                            Ficha de Anamnese Clínica & Termo de Ciência
                          </h3>
                          <p className="text-xs text-slate-500">
                            As condições marcadas geram automaticamente alertas vermelhos no topo do prontuário.
                          </p>
                        </div>
                        {selectedPatient.anamnesis?.signedAt && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                            <FileCheck className="w-4 h-4" />
                            Assinado em {formatDateBR(selectedPatient.anamnesis.signedAt)}
                          </span>
                        )}
                      </div>

                      {/* CHECKBOXES DE CONDIÇÕES SISTÊMICAS */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {[
                          { key: 'hypertension', label: 'Hipertensão Arterial' },
                          { key: 'diabetes', label: 'Diabetes Mellitus' },
                          { key: 'heartCondition', label: 'Cardiopatia / Sopro' },
                          { key: 'pregnancyOrLactation', label: 'Gestante ou Lactante' },
                          { key: 'excessiveBleeding', label: 'Hemorragia / Sangramento Excessivo' },
                          { key: 'bruxismOrDtm', label: 'Bruxismo ou Dor na ATM / DTM' }
                        ].map((item) => (
                          <label
                            key={item.key}
                            className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                              anamnesisDraft[item.key]
                                ? 'bg-rose-50/70 border-rose-300 text-rose-900 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(anamnesisDraft[item.key])}
                              onChange={(e) =>
                                setAnamnesisDraft((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.checked
                                }))
                              }
                              className="w-4 h-4 accent-rose-600 rounded"
                            />
                            <span className="text-xs sm:text-sm">{item.label}</span>
                          </label>
                        ))}
                      </div>

                      {/* CAMPOS DE TEXTO DA ANAMNESE */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Alergias (Medicamentos, Látex, Anestésicos)
                          </label>
                          <input
                            type="text"
                            value={anamnesisDraft.allergies || ''}
                            onChange={(e) =>
                              setAnamnesisDraft((prev) => ({ ...prev, allergies: e.target.value }))
                            }
                            placeholder="Ex: Penicilina, Dipirona, Iodo..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Medicamentos de Uso Contínuo
                          </label>
                          <input
                            type="text"
                            value={anamnesisDraft.continuousMedications || ''}
                            onChange={(e) =>
                              setAnamnesisDraft((prev) => ({
                                ...prev,
                                continuousMedications: e.target.value
                              }))
                            }
                            placeholder="Ex: Losartana 50mg, AAS, Anticoncepcional..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Histórico Cirúrgico ou Reação à Anestesia
                          </label>
                          <input
                            type="text"
                            value={anamnesisDraft.surgeryOrAnesthesiaHistory || ''}
                            onChange={(e) =>
                              setAnamnesisDraft((prev) => ({
                                ...prev,
                                surgeryOrAnesthesiaHistory: e.target.value
                              }))
                            }
                            placeholder="Descreva cirurgias prévias ou intercorrências..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Outras Doenças Sistêmicas
                          </label>
                          <input
                            type="text"
                            value={anamnesisDraft.systemicDiseases || ''}
                            onChange={(e) =>
                              setAnamnesisDraft((prev) => ({
                                ...prev,
                                systemicDiseases: e.target.value
                              }))
                            }
                            placeholder="Ex: Gastrite, Asma, Alterações renais..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Observações Clínicas Gerais & Queixa Principal
                        </label>
                        <textarea
                          rows={3}
                          value={anamnesisDraft.generalNotes || ''}
                          onChange={(e) =>
                            setAnamnesisDraft((prev) => ({ ...prev, generalNotes: e.target.value }))
                          }
                          placeholder="Anotações detalhadas do cirurgião-dentista..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* CANVAS DE ASSINATURA DIGITAL */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                          Assinatura Digital do Paciente / Responsável Legal
                        </label>
                        <SignaturePadCanvas
                          initialDataUrl={anamnesisDraft.signatureDataUrl}
                          onSaveSignature={(dataUrl) =>
                            setAnamnesisDraft((prev) => ({
                              ...prev,
                              signatureDataUrl: dataUrl,
                              signedAt: new Date().toISOString()
                            }))
                          }
                          onClearSignature={() =>
                            setAnamnesisDraft((prev) => ({
                              ...prev,
                              signatureDataUrl: null,
                              signedAt: null
                            }))
                          }
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleSaveAnamnesis(selectedPatient.id, anamnesisDraft)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold shadow-sm"
                        >
                          <Check className="w-4 h-4" />
                          Salvar Anamnese & Assinatura
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SUB-ABA 4: TABELA DE PREÇOS PERSONALIZADA DO PACIENTE */}
                  {patientSubTab === 'prices' && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                      <div>
                        <h3 className="font-bold text-slate-900">
                          Tabela de Valores Personalizada — {selectedPatient.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          Defina valores diferenciados (convênio, pacote ou desconto especial) aplicados automaticamente aos orçamentos deste paciente.
                        </p>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                              <th className="py-3 px-2">Código</th>
                              <th className="py-3 px-2">Procedimento</th>
                              <th className="py-3 px-2 text-right">Preço Padrão</th>
                              <th className="py-3 px-2 text-right">Valor Personalizado (R$)</th>
                              <th className="py-3 px-2 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {procedures.map((proc) => {
                              const customVal = selectedPatient.customPrices?.[proc.id];
                              const hasCustom = customVal !== undefined;
                              return (
                                <tr key={proc.id} className="hover:bg-slate-50">
                                  <td className="py-3 px-2 font-mono text-xs text-slate-500">
                                    {proc.code}
                                  </td>
                                  <td className="py-3 px-2 font-medium text-slate-800">{proc.name}</td>
                                  <td className="py-3 px-2 text-right text-slate-500">
                                    {formatBRL(proc.price)}
                                  </td>
                                  <td className="py-3 px-2 text-right">
                                    <input
                                      type="number"
                                      step="0.01"
                                      placeholder={String(proc.price)}
                                      value={hasCustom ? customVal : ''}
                                      onChange={(e) =>
                                        handleSavePatientCustomPrice(
                                          selectedPatient.id,
                                          proc.id,
                                          e.target.value
                                        )
                                      }
                                      className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-200 text-right text-sm font-semibold focus:border-teal-500 outline-none"
                                    />
                                  </td>
                                  <td className="py-3 px-2 text-center">
                                    {hasCustom ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSavePatientCustomPrice(
                                            selectedPatient.id,
                                            proc.id,
                                            null
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-100 text-teal-800 text-xs font-semibold hover:bg-rose-100 hover:text-rose-700"
                                        title="Clique para voltar ao preço padrão"
                                      >
                                        Personalizado <X className="w-3 h-3" />
                                      </button>
                                    ) : (
                                      <span className="text-xs text-slate-400">Padrão</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* SUB-ABA 5: ANEXOS & EXAMES */}
                  {patientSubTab === 'attachments' && (
                    <div className="space-y-4">
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                        <h3 className="font-bold text-slate-900">
                          Upload de Radiografias, Fotos Clínicas e Exames
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <select
                            value={attachmentCategoryInput}
                            onChange={(e) => setAttachmentCategoryInput(e.target.value)}
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          >
                            <option value="Radiografia">Radiografia</option>
                            <option value="Foto Clínica">Foto Clínica</option>
                            <option value="Exame Laboratorial">Exame Laboratorial</option>
                            <option value="Documento">Documento / Termo</option>
                          </select>

                          <input
                            type="text"
                            value={attachmentNotesInput}
                            onChange={(e) => setAttachmentNotesInput(e.target.value)}
                            placeholder="Descrição ou laudo breve do exame..."
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                          />

                          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer transition-colors">
                            <Upload className="w-4 h-4" />
                            Selecionar Arquivo
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*,.pdf"
                              onChange={handleFileUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {(selectedPatient.attachments || []).length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                          Nenhum exame ou imagem anexada para este paciente.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {selectedPatient.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs flex flex-col"
                            >
                              <div className="h-40 bg-slate-900 relative flex items-center justify-center overflow-hidden">
                                {att.type?.startsWith('image/') ? (
                                  <img
                                    src={att.url}
                                    alt={att.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <FileText className="w-12 h-12 text-slate-400" />
                                )}
                                <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-semibold">
                                  {att.category}
                                </span>
                              </div>
                              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                                <div>
                                  <p className="font-bold text-sm text-slate-900 truncate">
                                    {att.name}
                                  </p>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    {formatDateBR(att.date)} • {att.size}
                                  </p>
                                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                                    {att.notes}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setViewerAttachment(att)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 text-xs font-semibold transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Visualizar Exame
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-ABA 6: EVOLUÇÃO CLÍNICA */}
                  {patientSubTab === 'evolution' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-slate-900">Histórico de Evolução Clínica</h3>
                          <p className="text-xs text-slate-500">
                            Registros cronológicos dos atendimentos realizados (alimentam automaticamente o cálculo de comissões).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowNewEvolutionModal(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                        >
                          <Plus className="w-4 h-4" />
                          Registrar Evolução
                        </button>
                      </div>

                      {(selectedPatient.evolutions || []).length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                          Nenhuma evolução clínica registrada até o momento.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {selectedPatient.evolutions.map((ev) => (
                            <div
                              key={ev.id}
                              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-bold">
                                    {formatDateBR(ev.date)}
                                  </span>
                                  <h4 className="font-bold text-sm text-slate-900">{ev.procedure}</h4>
                                </div>
                                <div className="flex items-center gap-3 text-xs">
                                  <span className="font-semibold text-indigo-700">{ev.dentist}</span>
                                  {ev.chargedValue > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                                      {formatBRL(ev.chargedValue)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className="text-sm text-slate-600 leading-relaxed">{ev.notes}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              MÓDULO 4: TABELA DE PREÇOS (PROCEDIMENTOS)
          ================================================================ */}
          {activeTab === 'prices' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    Tabela de Preços & Procedimentos
                  </h2>
                  <p className="text-sm text-slate-500">
                    Clique sobre qualquer valor para edição rápida inline ou gerencie especialidades.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setEditingProcedureModal({
                      isNew: true,
                      code: `10.0${procedures.length + 1}`,
                      name: '',
                      specialty: 'Clínica Geral',
                      duration: 45,
                      price: 200
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm self-start"
                >
                  <Plus className="w-4 h-4" />
                  Novo Procedimento
                </button>
              </div>

              {/* FILTROS DA TABELA */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={procedureSearch}
                    onChange={(e) => setProcedureSearch(e.target.value)}
                    placeholder="Buscar por código, procedimento ou especialidade..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-100 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-teal-500/30"
                  />
                </div>
                <select
                  value={specialtyFilter}
                  onChange={(e) => setSpecialtyFilter(e.target.value)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  {specialties.map((sp) => (
                    <option key={sp} value={sp}>
                      Especialidade: {sp}
                    </option>
                  ))}
                </select>
              </div>

              {/* TABELA DE PROCEDIMENTOS */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-3.5 px-4">Código</th>
                        <th className="py-3.5 px-4">Procedimento Odontológico</th>
                        <th className="py-3.5 px-4">Especialidade</th>
                        <th className="py-3.5 px-4 text-center">Duração</th>
                        <th className="py-3.5 px-4 text-right">Valor Padrão</th>
                        <th className="py-3.5 px-4 text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProcedures.map((proc) => {
                        const isEditing = editingPriceId === proc.id;
                        return (
                          <tr key={proc.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4 font-mono text-xs font-semibold text-teal-700">
                              {proc.code}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{proc.name}</td>
                            <td className="py-3.5 px-4">
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                                {proc.specialty}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center text-xs text-slate-500">
                              {proc.duration} min
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={inlinePriceValue}
                                    onChange={(e) => setInlinePriceValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveInlinePrice(proc.id);
                                      if (e.key === 'Escape') setEditingPriceId(null);
                                    }}
                                    autoFocus
                                    className="w-28 px-2.5 py-1 rounded-lg border border-teal-500 text-right font-bold text-slate-900 outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlinePrice(proc.id)}
                                    className="p-1.5 rounded-lg bg-emerald-600 text-white"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPriceId(null)}
                                    className="p-1.5 rounded-lg bg-slate-200 text-slate-700"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPriceId(proc.id);
                                    setInlinePriceValue(String(proc.price));
                                  }}
                                  className="font-bold text-emerald-700 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors"
                                  title="Clique para editar preço rapidamente"
                                >
                                  {formatBRL(proc.price)}
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProcedureModal({ ...proc, isNew: false })
                                }
                                className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors"
                                title="Editar procedimento"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MÓDULO 5: FINANCEIRO & PREVISÃO DE CUSTOS
          ================================================================ */}
          {activeTab === 'finance' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    Financeiro, Custos Fixos & Previsão
                  </h2>
                  <p className="text-sm text-slate-500">
                    Fluxo de caixa detalhado, lançamento automático de custos fixos e simulação futura.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFinanceSubTab('ledger')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                      financeSubTab === 'ledger'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Fluxo de Caixa
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinanceSubTab('forecast')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                      financeSubTab === 'forecast'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Custos Fixos & Previsão
                  </button>
                </div>
              </div>

              {/* SUB-ABA 5A: FLUXO DE CAIXA */}
              {financeSubTab === 'ledger' && (
                <div className="space-y-6">
                  {/* KPIs FINANCEIROS */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                      <span className="text-xs font-bold uppercase text-slate-400">
                        Entradas Confirmadas
                      </span>
                      <p className="text-2xl font-bold text-emerald-600 mt-2">
                        {formatBRL(financialMetrics.paidIncomes)}
                      </p>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                      <span className="text-xs font-bold uppercase text-slate-400">
                        Saídas & Despesas
                      </span>
                      <p className="text-2xl font-bold text-rose-600 mt-2">
                        {formatBRL(financialMetrics.totalExpenses)}
                      </p>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                      <span className="text-xs font-bold uppercase text-slate-400">
                        Saldo Líquido Atual
                      </span>
                      <p
                        className={`text-2xl font-bold mt-2 ${
                          financialMetrics.netBalance >= 0 ? 'text-teal-700' : 'text-rose-600'
                        }`}
                      >
                        {formatBRL(financialMetrics.netBalance)}
                      </p>
                    </div>
                  </div>

                  {/* BARRA DE AÇÕES & FILTROS */}
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: 'Todos' },
                        { id: 'income', label: 'Entradas' },
                        { id: 'expense', label: 'Saídas' },
                        { id: 'pending', label: 'Pendentes' }
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFinanceFilter(f.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            financeFilter === f.id
                              ? 'bg-teal-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLaunchFixedCostsMonth('2026-12')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Lançar Custos Fixos ({formatBRL(totalMonthlyFixedCosts)})
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowNewTransactionModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
                      >
                        <Plus className="w-4 h-4" />
                        Novo Lançamento
                      </button>
                    </div>
                  </div>

                  {/* TABELA DE TRANSAÇÕES */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="py-3.5 px-4">Data</th>
                            <th className="py-3.5 px-4">Descrição</th>
                            <th className="py-3.5 px-4">Categoria</th>
                            <th className="py-3.5 px-4">Forma</th>
                            <th className="py-3.5 px-4 text-center">Status</th>
                            <th className="py-3.5 px-4 text-right">Valor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredTransactions.map((tr) => (
                            <tr key={tr.id} className="hover:bg-slate-50/70">
                              <td className="py-3.5 px-4 text-xs text-slate-500">
                                {formatDateBR(tr.date)}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-800">
                                {tr.description}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                                  {tr.category}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-500">{tr.method}</td>
                              <td className="py-3.5 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransactions((prev) =>
                                      prev.map((item) =>
                                        item.id === tr.id
                                          ? {
                                              ...item,
                                              status: item.status === 'Pago' ? 'Pendente' : 'Pago'
                                            }
                                          : item
                                      )
                                    );
                                    triggerToast('Status de pagamento atualizado!');
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                    tr.status === 'Pago'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {tr.status}
                                </button>
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-bold ${
                                  tr.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {tr.type === 'income' ? '+' : '-'} {formatBRL(tr.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-ABA 5B: CUSTOS FIXOS & PREVISÃO FINANCEIRA */}
              {financeSubTab === 'forecast' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* EDITOR DE CUSTOS FIXOS MENSAIS */}
                    <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-slate-900">Estrutura de Custos Fixos</h3>
                          <p className="text-xs text-slate-500">
                            Valores mensais recorrentes da clínica
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">
                          Total: {formatBRL(totalMonthlyFixedCosts)}/mês
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {fixedCosts.map((fc) => (
                          <div
                            key={fc.id}
                            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">{fc.name}</p>
                              <p className="text-[11px] text-slate-400">{fc.category}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                step="10"
                                value={fc.amount}
                                onChange={(e) =>
                                  handleUpdateFixedCostAmount(fc.id, e.target.value)
                                }
                                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-right text-sm font-bold text-slate-800 outline-none focus:border-teal-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleDeleteFixedCost(fc.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* ADICIONAR NOVO CUSTO FIXO */}
                      <form onSubmit={handleAddFixedCost} className="pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-bold text-slate-600">Adicionar Custo Fixo</p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newFixedCostForm.name}
                            onChange={(e) =>
                              setNewFixedCostForm((p) => ({ ...p, name: e.target.value }))
                            }
                            placeholder="Ex: Software / Contabilidade"
                            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-teal-500"
                          />
                          <input
                            type="number"
                            value={newFixedCostForm.amount}
                            onChange={(e) =>
                              setNewFixedCostForm((p) => ({ ...p, amount: e.target.value }))
                            }
                            placeholder="Valor R$"
                            className="w-24 px-3 py-2 rounded-xl border border-slate-200 text-xs text-right outline-none focus:border-teal-500"
                          />
                          <button
                            type="submit"
                            className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* SIMULADOR DE PROJEÇÃO FUTURA */}
                    <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-bold text-slate-900">
                            Simulador de Projeção Financeira
                          </h3>
                          <p className="text-xs text-slate-500">
                            Projeção de custos totais vs. receita recorrente para os próximos meses
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                          {[3, 6, 12].map((mCount) => (
                            <button
                              key={mCount}
                              type="button"
                              onClick={() => setForecastMonthsCount(mCount)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                forecastMonthsCount === mCount
                                  ? 'bg-white text-teal-700 shadow-2xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              {mCount} meses
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Estimativa Mensal de Materiais / Dental (R$)
                          </label>
                          <input
                            type="number"
                            value={estimatedMonthlyMaterials}
                            onChange={(e) => setEstimatedMonthlyMaterials(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-800 outline-none focus:border-teal-500"
                          />
                        </div>
                        <div className="flex flex-col justify-center">
                          <span className="text-xs text-slate-500">
                            Média Mensal de Comissões Calculada:
                          </span>
                          <span className="text-lg font-bold text-indigo-700 mt-0.5">
                            {formatBRL(
                              commissionsByDentist.reduce((s, c) => s + c.totalCommission, 0)
                            )}{' '}
                            / mês
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                            <tr>
                              <th className="py-3 px-3">Mês</th>
                              <th className="py-3 px-3 text-right">Custos Fixos</th>
                              <th className="py-3 px-3 text-right">Materiais + Comissões</th>
                              <th className="py-3 px-3 text-right">Custo Total Est.</th>
                              <th className="py-3 px-3 text-right">Saldo Projetado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {forecastRows.map((row) => (
                              <tr key={row.key} className="hover:bg-slate-50">
                                <td className="py-3 px-3 font-bold text-slate-800">{row.label}</td>
                                <td className="py-3 px-3 text-right text-slate-600">
                                  {formatBRL(row.fixedCosts)}
                                </td>
                                <td className="py-3 px-3 text-right text-slate-600">
                                  {formatBRL(row.materialsEst + row.commissionsEst)}
                                </td>
                                <td className="py-3 px-3 text-right font-semibold text-rose-600">
                                  {formatBRL(row.totalEstimatedCosts)}
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-bold ${
                                    row.projectedBalance >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  {formatBRL(row.projectedBalance)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              MÓDULO 6: COMISSÕES & EQUIPE
          ================================================================ */}
          {activeTab === 'commissions' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    Comissões & Produtividade da Equipe
                  </h2>
                  <p className="text-sm text-slate-500">
                    Cálculo automático sobre atendimentos clínicos e orçamentos fechados no mês de competência.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">Competência:</label>
                  <input
                    type="month"
                    value={commissionMonth}
                    onChange={(e) => setCommissionMonth(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-800 outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* CARDS DOS DENTISTAS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {commissionsByDentist.map((item) => (
                  <div
                    key={item.dentist.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-base text-slate-900">
                            {item.dentist.name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {item.dentist.cro} • {item.dentist.specialty}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-teal-50 text-teal-800 text-xs font-bold">
                          {item.dentist.commissionRate}%
                        </span>
                      </div>

                      {/* AJUSTE DE PERCENTUAL */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">
                          Percentual de Repasse (%):
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.dentist.commissionRate}
                          onChange={(e) =>
                            handleUpdateDentistRate(item.dentist.id, e.target.value)
                          }
                          className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-right text-sm font-bold text-slate-800 outline-none focus:border-teal-500"
                        />
                      </div>

                      {/* RESUMO DE VALORES */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50">
                          <span className="text-[11px] text-slate-500 block">Produção Bruta</span>
                          <span className="text-sm font-bold text-slate-900">
                            {formatBRL(item.totalProduction)}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50">
                          <span className="text-[11px] text-emerald-700 block">Comissão a Pagar</span>
                          <span className="text-sm font-bold text-emerald-800">
                            {formatBRL(item.totalCommission)}
                          </span>
                        </div>
                      </div>

                      {/* DETALHAMENTO DOS PROCEDIMENTOS DO MÊS */}
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Detalhamento ({item.details.length})
                        </p>
                        {item.details.length === 0 ? (
                          <p className="text-xs text-slate-400 py-2">
                            Nenhuma produção registrada nesta competência.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                            {item.details.map((det) => (
                              <div
                                key={det.id}
                                className="p-2.5 rounded-xl border border-slate-100 text-xs flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-800 truncate">
                                    {det.patientName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {det.description}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-bold text-teal-700">
                                    {formatBRL(det.commissionAmount)}
                                  </p>
                                  <p className="text-[10px] text-slate-400">
                                    base {formatBRL(det.baseAmount)}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* BOTÃO PAGAR & LANÇAR NO CAIXA */}
                    <div className="pt-3 border-t border-slate-100">
                      {item.isPaid ? (
                        <div className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Pago em {formatDateBR(item.paidInfo?.paidAt)}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={item.totalCommission <= 0}
                          onClick={() => handlePayCommission(item)}
                          className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2"
                        >
                          <CreditCard className="w-4 h-4" />
                          Pagar & Lançar no Caixa ({formatBRL(item.totalCommission)})
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================================================================
              MÓDULO 7: USUÁRIOS & PERMISSÕES DE ACESSO
          ================================================================ */}
          {activeTab === 'users' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">Gerenciamento de Usuários e Permissões</h2>
                  <p className="text-sm text-slate-500">
                    Cadastre novos colaboradores e defina quais módulos cada perfil pode acessar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewUserModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  Novo Usuário
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase bg-slate-50">
                      <th className="p-4">Colaborador</th>
                      <th className="p-4">Função / Perfil</th>
                      <th className="p-4">Módulos com Acesso Autorizado</th>
                      <th className="p-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {users.map((usr) => (
                      <tr key={usr.id} className="hover:bg-slate-50/70">
                        <td className="p-4 font-semibold text-slate-900">
                          <div>{usr.name}</div>
                          <div className="text-xs text-slate-400 font-normal">{usr.email}</div>
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                            {usr.role}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap gap-1.5">
                            {(usr.modules || []).map((mod) => (
                              <span key={mod} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                                {mod === 'dashboard' ? 'Dashboard' : mod === 'agenda' ? 'Agenda' : mod === 'patients' ? 'Pacientes' : mod === 'prices' ? 'Preços' : mod === 'finance' ? 'Financeiro' : mod === 'commissions' ? 'Comissões' : mod === 'operations' ? 'Operações' : 'Usuários'}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(usr.id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="Remover usuário"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* MODAL NOVO USUÁRIO */}
              {showNewUserModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                  <form onSubmit={handleCreateUser} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-lg text-slate-900">Cadastrar Novo Usuário</h3>
                      <button type="button" onClick={() => setShowNewUserModal(false)} className="text-slate-400 hover:text-slate-600">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Nome Completo *</label>
                        <input
                          type="text"
                          required
                          value={newUserForm.name}
                          onChange={(e) => setNewUserForm(p => ({ ...p, name: e.target.value }))}
                          placeholder="Ex: Dr. Carlos Silva"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">E-mail de Acesso *</label>
                        <input
                          type="email"
                          required
                          value={newUserForm.email}
                          onChange={(e) => setNewUserForm(p => ({ ...p, email: e.target.value }))}
                          placeholder="carlos@sttudiosorriso.com"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Perfil / Função</label>
                        <select
                          value={newUserForm.role}
                          onChange={(e) => setNewUserForm(p => ({ ...p, role: e.target.value }))}
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                        >
                          <option value="Administrador">Administrador</option>
                          <option value="Dentista / Médico">Dentista / Médico</option>
                          <option value="Recepcionista">Recepcionista</option>
                          <option value="Financeiro">Financeiro</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-2">Permissões de Acesso aos Módulos</label>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {[
                            { id: 'dashboard', label: 'Dashboard' },
                            { id: 'agenda', label: 'Agenda Inteligente' },
                            { id: 'patients', label: 'Pacientes & Prontuário' },
                            { id: 'prices', label: 'Tabela de Preços' },
                            { id: 'finance', label: 'Financeiro & Custos' },
                            { id: 'commissions', label: 'Comissões & Equipe' },
                            { id: 'operations', label: 'Operações da Clínica' },
                            { id: 'users', label: 'Usuários & Acessos' }
                          ].map((mod) => {
                            const checked = newUserForm.modules.includes(mod.id);
                            return (
                              <label key={mod.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...newUserForm.modules, mod.id]
                                      : newUserForm.modules.filter(m => m !== mod.id);
                                    setNewUserForm(p => ({ ...p, modules: next }));
                                  }}
                                  className="rounded text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="font-medium text-slate-700">{mod.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowNewUserModal(false)}
                        className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
                      >
                        Salvar Usuário
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ====================================================================
          MODAIS INTERATIVOS
      ==================================================================== */}

      {/* MODAL 1: FECHAR ORÇAMENTO COM VALOR DIGITADO */}
      {closingBudgetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Fechar Orçamento</h3>
              <button
                type="button"
                onClick={() => setClosingBudgetModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Plano: <strong className="text-slate-800">{closingBudgetModal.budget.title}</strong>.
              Informe o valor final negociado com o paciente. Este valor será lançado automaticamente como entrada no fluxo de caixa.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Valor Final Fechado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={closedAmountInput}
                onChange={(e) => setClosedAmountInput(e.target.value)}
                autoFocus
                className="w-full px-4 py-3 rounded-xl border-2 border-teal-500 text-lg font-bold text-slate-900 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingBudgetModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() =>
                  handleConfirmBudgetStatus(
                    closingBudgetModal.patientId,
                    closingBudgetModal.budget,
                    'Fechado',
                    closedAmountInput
                  )
                }
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                Confirmar & Lançar no Caixa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: NOVO PACIENTE */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePatient}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Cadastrar Novo Paciente</h3>
              <button
                type="button"
                onClick={() => setShowNewPatientModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={newPatientForm.name}
                  onChange={(e) => setNewPatientForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Juliana Andrade Silva"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">CPF</label>
                  <input
                    type="text"
                    value={newPatientForm.cpf}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, cpf: e.target.value }))}
                    placeholder="000.000.000-00"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={newPatientForm.phone}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="(75) 99999-9999"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Data de Nascimento</label>
                  <input
                    type="date"
                    value={newPatientForm.birthDate}
                    onChange={(e) =>
                      setNewPatientForm((p) => ({ ...p, birthDate: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={newPatientForm.email}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="paciente@email.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewPatientModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Salvar Paciente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: NOVO ORÇAMENTO */}
      {showNewBudgetModal && selectedPatient && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewBudget}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">
                Novo Plano de Tratamento — {selectedPatient.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewBudgetModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Título do Orçamento *
                </label>
                <input
                  type="text"
                  required
                  value={newBudgetTitle}
                  onChange={(e) => setNewBudgetTitle(e.target.value)}
                  placeholder="Ex: Reabilitação Estética Superior"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dentista Responsável
                </label>
                <select
                  value={newBudgetDentistId}
                  onChange={(e) => setNewBudgetDentistId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
                >
                  {dentists.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* SELETOR DE PROCEDIMENTO PARA ADICIONAR AO ORÇAMENTO */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs font-bold text-slate-700">Adicionar Procedimento ao Plano</p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={budgetItemPicker.procedureId}
                  onChange={(e) =>
                    setBudgetItemPicker((p) => ({ ...p, procedureId: e.target.value }))
                  }
                  className="sm:col-span-6 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                >
                  {procedures.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.code} - {pr.name} (
                      {formatBRL(getPatientProcedurePrice(selectedPatient, pr.id))})
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={budgetItemPicker.tooth}
                  onChange={(e) => setBudgetItemPicker((p) => ({ ...p, tooth: e.target.value }))}
                  placeholder="Dente (ex: 26)"
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none"
                />

                <input
                  type="number"
                  min="1"
                  value={budgetItemPicker.qty}
                  onChange={(e) => setBudgetItemPicker((p) => ({ ...p, qty: e.target.value }))}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-center outline-none"
                />

                <button
                  type="button"
                  onClick={handleAddBudgetItemToDraft}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
                >
                  + Incluir
                </button>
              </div>
            </div>

            {/* LISTA DE ITENS INCLUÍDOS */}
            {newBudgetItems.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Procedimento</th>
                      <th className="py-2 px-3">Dente</th>
                      <th className="py-2 px-3 text-center">Qtd</th>
                      <th className="py-2 px-3 text-right">Subtotal</th>
                      <th className="py-2 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {newBudgetItems.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 px-3 font-medium">{it.name}</td>
                        <td className="py-2 px-3">{it.tooth}</td>
                        <td className="py-2 px-3 text-center">{it.qty}</td>
                        <td className="py-2 px-3 text-right font-bold">
                          {formatBRL(it.qty * it.unitPrice)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setNewBudgetItems((prev) => prev.filter((x) => x.id !== it.id))
                            }
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="p-3 bg-slate-50 text-right text-sm font-bold text-teal-800">
                  Total do Orçamento:{' '}
                  {formatBRL(newBudgetItems.reduce((s, i) => s + i.qty * i.unitPrice, 0))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewBudgetModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Salvar Orçamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: NOVA EVOLUÇÃO CLÍNICA */}
      {showNewEvolutionModal && selectedPatient && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewEvolution}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Registrar Evolução Clínica</h3>
              <button
                type="button"
                onClick={() => setShowNewEvolutionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Data</label>
                <input
                  type="date"
                  value={newEvolutionForm.date}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, date: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Profissional</label>
                <select
                  value={newEvolutionForm.dentistId}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, dentistId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {dentists.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Procedimento Realizado
                </label>
                <select
                  value={newEvolutionForm.procedureId}
                  onChange={(e) => {
                    const procId = e.target.value;
                    const price = getPatientProcedurePrice(selectedPatient, procId);
                    setNewEvolutionForm((p) => ({
                      ...p,
                      procedureId: procId,
                      chargedValue: price
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {procedures.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Valor Produção (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newEvolutionForm.chargedValue}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, chargedValue: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-right"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Descrição Técnica / Prontuário *
              </label>
              <textarea
                rows={4}
                required
                value={newEvolutionForm.notes}
                onChange={(e) => setNewEvolutionForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Descreva técnica anestésica, materiais utilizados, elemento tratado e orientações..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewEvolutionModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Salvar Evolução
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 5: NOVO AGENDAMENTO */}
      {showNewAptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAppointment}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Novo Agendamento</h3>
              <button
                type="button"
                onClick={() => setShowNewAptModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Paciente</label>
                <select
                  value={newAptForm.patientId}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, patientId: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {patients.map((pat) => (
                    <option key={pat.id} value={pat.id}>
                      {pat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dentista</label>
                <select
                  value={newAptForm.dentistId}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, dentistId: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {dentists.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Procedimento</label>
                <select
                  value={newAptForm.procedureId}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, procedureId: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {procedures.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name} ({pr.duration} min)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    value={newAptForm.date}
                    onChange={(e) => setNewAptForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Horário</label>
                  <input
                    type="time"
                    value={newAptForm.time}
                    onChange={(e) => setNewAptForm((p) => ({ ...p, time: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Observações</label>
                <input
                  type="text"
                  value={newAptForm.notes}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Ex: Confirmar 1 dia antes..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewAptModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Agendar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 6: NOVO LANÇAMENTO FINANCEIRO */}
      {showNewTransactionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTransaction}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Novo Lançamento Financeiro</h3>
              <button
                type="button"
                onClick={() => setShowNewTransactionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewTransactionForm((p) => ({ ...p, type: 'income' }))}
                className={`py-2.5 rounded-xl text-xs font-bold border ${
                  newTransactionForm.type === 'income'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                + Entrada (Receita)
              </button>
              <button
                type="button"
                onClick={() => setNewTransactionForm((p) => ({ ...p, type: 'expense' }))}
                className={`py-2.5 rounded-xl text-xs font-bold border ${
                  newTransactionForm.type === 'expense'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                - Saída (Despesa)
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={newTransactionForm.description}
                  onChange={(e) =>
                    setNewTransactionForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Ex: Consulta Particular ou Compra Dental"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newTransactionForm.amount}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    value={newTransactionForm.date}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, date: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Categoria</label>
                  <input
                    type="text"
                    value={newTransactionForm.category}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Forma / Status</label>
                  <select
                    value={newTransactionForm.status}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="Pago">Pago</option>
                    <option value="Pendente">Pendente</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewTransactionModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Lançar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 7: EDITAR / CRIAR PROCEDIMENTO */}
      {editingProcedureModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProcedureModal}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">
                {editingProcedureModal.isNew ? 'Novo Procedimento' : 'Editar Procedimento'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProcedureModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Código</label>
                  <input
                    type="text"
                    required
                    value={editingProcedureModal.code}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Especialidade</label>
                  <input
                    type="text"
                    required
                    value={editingProcedureModal.specialty}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, specialty: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nome do Procedimento *
                </label>
                <input
                  type="text"
                  required
                  value={editingProcedureModal.name}
                  onChange={(e) =>
                    setEditingProcedureModal((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Duração (minutos)
                  </label>
                  <input
                    type="number"
                    value={editingProcedureModal.duration}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, duration: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Valor Padrão (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingProcedureModal.price}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, price: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProcedureModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 8: VISUALIZADOR DE ANEXO / RADIOGRAFIA */}
      {viewerAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between text-white">
              <div>
                <h3 className="font-bold text-base">{viewerAttachment.name}</h3>
                <p className="text-xs text-slate-400">
                  {viewerAttachment.category} • {formatDateBR(viewerAttachment.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewerAttachment(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 bg-slate-950 flex items-center justify-center max-h-[65vh] overflow-auto">
              {viewerAttachment.type?.startsWith('image/') ? (
                <img
                  src={viewerAttachment.url}
                  alt={viewerAttachment.name}
                  className="max-h-[58vh] rounded-xl object-contain"
                />
              ) : (
                <div className="text-center text-slate-300 py-12">
                  <FileText className="w-16 h-16 mx-auto mb-3 text-teal-400" />
                  <p className="font-semibold">{viewerAttachment.name}</p>
                </div>
              )}
            </div>
            {viewerAttachment.notes && (
              <div className="p-4 bg-slate-900 border-t border-slate-800 text-xs text-slate-300">
                <strong className="text-teal-400">Laudo / Anotação Clínica:</strong>{' '}
                {viewerAttachment.notes}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

