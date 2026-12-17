import React, { Suspense, lazy, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import SignaturePadCanvas from './modules/patients/SignaturePadCanvas.jsx';
import PatientSearchSelect from './components/PatientSearchSelect.jsx';
import { PWAInstallButton } from './components/PWAInstallButton.jsx';
import { OfflineIndicator } from './components/OfflineIndicator.jsx';
import { matchesPatientByNameOrCpf } from './utils/patientSearch.js';
import {
  CLINIC_OWNER_EMAIL,
  checkAuthSession,
  fetchAuditLogs,
  loadOrInitClinicWorkspace,
  loginWithEmailPassword,
  logoutSession,
  executeDbOp
} from './lib/api';
import { syncGoogleCalendarEvents } from './lib/googleCalendar';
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
  MessageSquare,
  Trash2,
  Edit3,
  Check,
  X,
  Upload,
  Eye,
  Paperclip,
  FileCheck,
  UserPlus,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ShieldAlert,
  Download,
  Percent,
  Building2,
  Award,
  CreditCard,
  ClipboardList,
  Smile,
  Printer,
  Menu,
  PenTool,
  ShieldCheck,
  Lock,
  LogOut,
  Key,
  Mail,
  EyeOff,
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import {
  SYSTEM_VERSION,
  SYSTEM_BRANCH,
  SYSTEM_BUILD_DATE,
  CLINIC_INFO
} from './constants/versioning.js';
import {
  getRoutePath,
  resolveRouteFromLocation,
  resolveSafeTab,
  syncDocumentTitle
} from './constants/routes.js';
import { openLetterheadDocument, openExternalLinkSafe } from './utils/letterheadPrint.js';

const ClinicOperations = lazy(() => import('./ClinicOperations.jsx'));


// ============================================================================
// DADOS INICIAIS & CONSTANTES
// ============================================================================

const DEFAULT_FIXED_COSTS = [
  { id: 'fc-rent', name: 'Aluguel da Clínica', category: 'Aluguel', amount: 2450.0 },
  { id: 'fc-water', name: 'Conta de Água', category: 'Água', amount: 120.0 },
  { id: 'fc-energy', name: 'Energia Elétrica', category: 'Energia', amount: 400.0 },
  { id: 'fc-internet', name: 'Internet / Fibra Óptica', category: 'Internet', amount: 60.0 },
  { id: 'fc-staff', name: 'Funcionários / Recepção & ASB', category: 'Funcionários', amount: 2000.0 },
  { id: 'fc-prolabore', name: 'Pró-labore Diretoria', category: 'Pró-labore', amount: 6000.0 }
];

const ALL_MODULE_IDS = [
  'dashboard',
  'agenda',
  'patients',
  'prices',
  'finance',
  'commissions',
  'operations',
  'users',
  'lgpd'
];

const DEFAULT_USERS_LIST = [
  {
    id: 'usr-1',
    name: CLINIC_INFO.dentistName,
    email: CLINIC_INFO.email,
    hasPassword: true,
    role: 'Administrador',
    modules: ALL_MODULE_IDS
  }
];

const ensureBuiltInUsers = (list) => {
  const source = Array.isArray(list) ? list : [];
  if (source.length === 0) return DEFAULT_USERS_LIST;
  return source;
};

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
  { id: 'dent-1', name: 'Dra. Paloma Sousa Barreto', cro: 'CRO-BA 17.382 (Principal)', specialty: 'Clínica Geral & Estética', color: 'wine', commissionRate: 45 },
  { id: 'dent-2', name: 'Dr. Rodrigo', cro: 'CRO-BA 15.420', specialty: 'Prótese & Reabilitação Oral', color: 'wood', commissionRate: 40 },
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
  healthy: { label: 'Saudável', bg: 'bg-white', border: 'border-[#dcc8cc]', text: 'text-[#5e4b49]', badge: 'bg-[#f4eaec] text-[#5e4b49]', dot: 'bg-[#846f6c]' },
  caries: { label: 'Cárie', bg: 'bg-rose-50', border: 'border-rose-500', text: 'text-rose-800', badge: 'bg-rose-100 text-rose-800', dot: 'bg-rose-500' },
  restoration: { label: 'Restauração', bg: 'bg-[#f8eff0]', border: 'border-[#9e5364]', text: 'text-[#722637]', badge: 'bg-[#f4e4e7] text-[#722637]', dot: 'bg-[#722637]' },
  canal: { label: 'Canal / Endodontia', bg: 'bg-amber-50', border: 'border-amber-500', text: 'text-amber-800', badge: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  crown: { label: 'Coroa / Prótese', bg: 'bg-purple-50', border: 'border-purple-500', text: 'text-purple-800', badge: 'bg-purple-100 text-purple-800', dot: 'bg-purple-500' },
  implant: { label: 'Implante', bg: 'bg-[#f5efe9]', border: 'border-[#6f5039]', text: 'text-[#4e3726]', badge: 'bg-[#efe4da] text-[#4e3726]', dot: 'bg-[#6f5039]' },
  extraction: { label: 'Extração Indicada', bg: 'bg-[#261c1a]', border: 'border-[#1b1312]', text: 'text-white', badge: 'bg-[#261c1a] text-white', dot: 'bg-[#e6cdd0]' }
};

// Numeração FDI - Dentes Permanentes
const UPPER_RIGHT_TEETH = ['18', '17', '16', '15', '14', '13', '12', '11'];
const UPPER_LEFT_TEETH = ['21', '22', '23', '24', '25', '26', '27', '28'];
const LOWER_RIGHT_TEETH = ['48', '47', '46', '45', '44', '43', '42', '41'];
const LOWER_LEFT_TEETH = ['31', '32', '33', '34', '35', '36', '37', '38'];

const STATUS_FLOW = ['Agendado', 'Confirmado', 'Em Atendimento', 'Concluído', 'Faltou'];

const STATUS_STYLES = {
  Agendado: 'bg-[#f4eaec] text-[#5e4b49] border-[#dcc8cc]',
  Confirmado: 'bg-[#f8eff0] text-[#722637] border-[#d8b4bc]',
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

const exportToCSV = (filename, rows, headers) => {
  const csvContent = [
    headers.join(';'),
    ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
  ].join('\r\n');

  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const sendAutomatedWhatsAppReminder = (appointment, patient, dentist) => {
  const phoneClean = (patient?.phone || appointment?.phone || '').replace(/\D/g, '');
  const dateFormatted = formatDateBR(appointment.date);
  const msg = encodeURIComponent(
    `Olá, ${patient?.name || appointment?.patientName || 'Paciente'}! Aqui é da Sttudio Sorriso. Lembramos da sua consulta agendada para ${dateFormatted} às ${appointment.time} com ${dentist?.name || 'nossa equipe'}. Procedimento: ${appointment.procedureName || 'Atendimento'}. Por favor, confirme sua presença respondendo esta mensagem. Obrigado!`
  );
  if (phoneClean) {
    openExternalLinkSafe(`https://wa.me/55${phoneClean}?text=${msg}`);
  } else {
    openExternalLinkSafe(`https://wa.me/?text=${msg}`);
  }
};

const getTodayIso = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

const shiftIsoDate = (isoDate, deltaDays) => {
  const base = new Date(`${isoDate}T12:00:00`);
  base.setDate(base.getDate() + deltaDays);
  return base.toISOString().slice(0, 10);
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
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Estado integralmente conectado ao PostgreSQL (Cloud SQL)
  const [clinicNameRemote, setClinicNameRemote] = useState(CLINIC_INFO.name);
  const [clinicProfile, setClinicProfile] = useState({
    clinicName: CLINIC_INFO.name,
    clinicSubtitle: CLINIC_INFO.subtitle,
    clinicEmail: CLINIC_INFO.email,
    clinicPhone: CLINIC_INFO.phone,
    clinicAddress: CLINIC_INFO.address,
    clinicCityState: CLINIC_INFO.cityState,
    clinicInstagram: CLINIC_INFO.instagram,
    principalDentistName: CLINIC_INFO.dentistName,
    principalDentistCro: CLINIC_INFO.croShort
  });
  const [remoteTemplates, setRemoteTemplates] = useState([]);
  const [issuedDocuments, setIssuedDocuments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [accessCodes, setAccessCodes] = useState([]);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(null);

  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    let active = true;
    checkAuthSession()
      .then((operator) => {
        if (!active) return;
        if (operator) {
          setAuthenticatedUser(operator);
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    if (isLoggingIn) return;
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPassword = loginPassword;
    if (!cleanEmail || !cleanPassword) {
      setLoginError('Informe seu e-mail e sua senha de acesso.');
      return;
    }

    setLoginError('');
    setIsLoggingIn(true);
    try {
      const serverOperator = await loginWithEmailPassword(cleanEmail, cleanPassword);
      if (serverOperator) {
        setAuthenticatedUser(serverOperator);
        triggerToast(`Acesso autorizado: ${serverOperator.name}`, 'success');
        setLoginPassword('');
        setLoginError('');
        return;
      }
      setLoginError('E-mail ou senha incorretos.');
      triggerToast('E-mail ou senha incorretos.', 'error');
    } catch (err) {
      if (err?.status === 403) {
        setLoginError('Este usuário está bloqueado pelo administrador.');
        triggerToast('Usuário bloqueado pelo administrador.', 'error');
      } else if (err?.status === 401) {
        setLoginError('E-mail ou senha incorretos. Verifique e tente novamente.');
        triggerToast('E-mail ou senha incorretos.', 'error');
      } else {
        setLoginError(
          err?.message || 'Não foi possível validar suas credenciais no banco de dados.'
        );
        triggerToast(err?.message || 'Erro ao conectar ao servidor.', 'error');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    logoutSession();
    setAuthenticatedUser(null);
    setLoginPassword('');
    setLoginError('');
    triggerToast('Sessão encerrada com segurança.', 'info');
  };


  const loadInitialState = () => ({
    procedures: DEFAULT_PROCEDURES,
    patients: [],
    appointments: [],
    transactions: [],
    dentists: INITIAL_DENTISTS,
    fixedCosts: DEFAULT_FIXED_COSTS,
    paidCommissions: {},
    users: DEFAULT_USERS_LIST
  });

  const initial = useMemo(() => loadInitialState(), []);
  const todayIso = useMemo(() => getTodayIso(), []);

  const initialRoute = useMemo(
    () =>
      resolveRouteFromLocation(
        typeof window !== 'undefined' ? window.location.pathname : '/dashboard',
        authenticatedUser?.modules
      ),
    []
  );

  const [activeTab, setActiveTabState] = useState(initialRoute.tab);
  const [preselectedDocPatientId, setPreselectedDocPatientId] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const setActiveTab = (nextTab, options = {}) => {
    const safeTab = resolveSafeTab(nextTab, authenticatedUser?.modules);
    setActiveTabState(safeTab);
    if (typeof window !== 'undefined') {
      const targetPatientId =
        options.patientId !== undefined
          ? options.patientId
          : safeTab === 'patients'
            ? selectedPatientId
            : null;
      const targetPath = getRoutePath(safeTab, targetPatientId);
      if (window.location.pathname !== targetPath) {
        const method = options.replace ? 'replaceState' : 'pushState';
        window.history[method]({ tab: safeTab, patientId: targetPatientId }, '', targetPath);
      }
    }
  };

  const [procedures, setProcedures] = useState(initial.procedures);
  const [patients, setPatients] = useState(initial.patients);
  const [appointments, setAppointments] = useState(initial.appointments);
  const [transactions, setTransactions] = useState(initial.transactions);
  const [dentists, setDentists] = useState(initial.dentists || INITIAL_DENTISTS);
  const [fixedCosts, setFixedCosts] = useState(initial.fixedCosts || DEFAULT_FIXED_COSTS);
  const [paidCommissions, setPaidCommissions] = useState(initial.paidCommissions || {});
  const [users, setUsers] = useState(() => ensureBuiltInUsers(initial.users || DEFAULT_USERS_LIST));
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [showUserModalCode, setShowUserModalCode] = useState(false);
  const [userModalError, setUserModalError] = useState('');
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Dentista / Médico',
    modules: ['dashboard', 'agenda', 'patients']
  });
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    userId: '',
    newCode: '',
    confirmCode: ''
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState('');
  const [lgpdSubTab, setLgpdSubTab] = useState('policy');
  const [systemLgpdAcceptance, setSystemLgpdAcceptance] = useState({
    accepted: false,
    acceptedAt: null,
    acceptedBy: null,
    version: SYSTEM_VERSION
  });

  const handleCreateUser = (e) => {
    e.preventDefault();
    const cleanName = (newUserForm.name || '').trim();
    const cleanEmail = (newUserForm.email || '').trim().toLowerCase();
    if (!cleanName) {
      setUserModalError('Preencha o nome completo do usuário.');
      triggerToast('Preencha o nome do usuário.', 'error');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setUserModalError('Informe um e-mail válido para acesso.');
      triggerToast('Informe um e-mail válido.', 'error');
      return;
    }
    if (!Array.isArray(newUserForm.modules) || newUserForm.modules.length === 0) {
      setUserModalError('Selecione pelo menos um módulo de acesso.');
      triggerToast('Selecione pelo menos um módulo.', 'error');
      return;
    }

    const cleanPassword = (newUserForm.password || '').trim();
    if (!editingUserId && !cleanPassword) {
      setUserModalError('Defina uma senha de acesso (mínimo de 4 caracteres).');
      triggerToast('Defina uma senha para o novo usuário.', 'error');
      return;
    }
    if (cleanPassword && cleanPassword.length < 4) {
      setUserModalError('A senha deve ter pelo menos 4 caracteres.');
      triggerToast('Senha muito curta (mínimo 4 caracteres).', 'error');
      return;
    }
    if (cleanPassword && cleanPassword.length > 64) {
      setUserModalError('A senha deve ter no máximo 64 caracteres.');
      triggerToast('Senha muito longa (máximo 64 caracteres).', 'error');
      return;
    }

    const duplicateEmail = users.find(
      (u) => u.id !== editingUserId && (u.email || '').trim().toLowerCase() === cleanEmail
    );
    if (duplicateEmail) {
      setUserModalError(`Este e-mail já está em uso por ${duplicateEmail.name}.`);
      triggerToast('E-mail já cadastrado para outro usuário.', 'error');
      return;
    }

    const existingUser = editingUserId ? users.find((u) => u.id === editingUserId) : null;
    setUserModalError('');

    if (editingUserId) {
      const updatedUserState = {
        ...existingUser,
        id: editingUserId,
        name: cleanName,
        email: cleanEmail,
        hasPassword: Boolean(cleanPassword || existingUser?.hasPassword),
        role: newUserForm.role,
        modules: newUserForm.modules
      };
      setUsers((prev) =>
        prev.map((u) => (u.id === editingUserId ? { ...u, ...updatedUserState } : u))
      );
      setAccessCodes((prev) => {
        const exists = prev.some((ac) => ac.userId === editingUserId);
        if (!exists) return prev;
        return prev.map((ac) =>
          ac.userId === editingUserId
            ? {
                ...ac,
                userName: cleanName,
                email: cleanEmail,
                role: newUserForm.role,
                hasPassword: Boolean(cleanPassword || existingUser?.hasPassword),
                modules: newUserForm.modules
              }
            : ac
        );
      });
      queueCloudOps([
        {
          type: 'saveUser',
          label: 'Salvar usuário',
          args: [
            {
              id: editingUserId,
              name: cleanName,
              email: cleanEmail,
              ...(cleanPassword ? { password: cleanPassword } : {}),
              role: newUserForm.role,
              modules: newUserForm.modules
            }
          ]
        }
      ]);
      if (
        authenticatedUser &&
        (authenticatedUser.id === editingUserId ||
          (!authenticatedUser.id && authenticatedUser.name === existingUser?.name))
      ) {
        setAuthenticatedUser({
          ...authenticatedUser,
          id: editingUserId,
          name: cleanName,
          email: cleanEmail,
          role: newUserForm.role,
          modules: newUserForm.modules
        });
      }
      setEditingUserId(null);
      setShowNewUserModal(false);
      setShowUserModalCode(false);
      setNewUserForm({
        name: '',
        email: '',
        password: '',
        role: 'Dentista / Médico',
        modules: ['dashboard', 'agenda', 'patients']
      });
      triggerToast('Usuário, credenciais e permissões atualizados com sucesso!');
    } else {
      const createdId = `usr-${Date.now()}`;
      const createdState = {
        id: createdId,
        name: cleanName,
        email: cleanEmail,
        hasPassword: true,
        role: newUserForm.role,
        modules: newUserForm.modules
      };
      setUsers((prev) => [...prev, createdState]);
      setAccessCodes((prev) => [
        ...prev,
        {
          id: `ac-${createdId}`,
          userId: createdId,
          userName: cleanName,
          email: cleanEmail,
          role: newUserForm.role,
          hasPassword: true,
          modules: newUserForm.modules,
          active: true,
          lastUsedAt: null
        }
      ]);
      queueCloudOps([
        {
          type: 'createUser',
          label: 'Criar usuário',
          args: [
            {
              id: createdId,
              name: cleanName,
              email: cleanEmail,
              password: cleanPassword,
              role: newUserForm.role,
              modules: newUserForm.modules
            }
          ]
        }
      ]);
      setShowNewUserModal(false);
      setShowUserModalCode(false);
      setNewUserForm({
        name: '',
        email: '',
        password: '',
        role: 'Dentista / Médico',
        modules: ['dashboard', 'agenda', 'patients']
      });
      triggerToast(`Usuário ${cleanName} (${cleanEmail}) liberado para acesso!`);
    }
  };

  const openPasswordModal = (targetUserId = '') => {
    const matchedCurrent =
      users.find((u) => u.id === targetUserId) ||
      users.find((u) => authenticatedUser?.id && u.id === authenticatedUser.id) ||
      users.find((u) => authenticatedUser?.name && u.name === authenticatedUser.name) ||
      users[0];
    setPasswordForm({
      userId: matchedCurrent?.id || '',
      newCode: '',
      confirmCode: ''
    });
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordModalError('');
    setShowPasswordModal(true);
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    const targetUser = users.find((u) => u.id === passwordForm.userId);
    if (!targetUser) {
      setPasswordModalError('Selecione o usuário que terá a senha alterada.');
      return;
    }
    const nextPassword = (passwordForm.newCode || '').trim();
    const confirmPassword = (passwordForm.confirmCode || '').trim();
    if (nextPassword.length < 4 || nextPassword.length > 64) {
      setPasswordModalError('A nova senha deve ter entre 4 e 64 caracteres.');
      return;
    }
    if (nextPassword !== confirmPassword) {
      setPasswordModalError('A confirmação da senha não confere.');
      return;
    }

    setUsers((prev) =>
      prev.map((u) => (u.id === targetUser.id ? { ...u, hasPassword: true } : u))
    );
    setAccessCodes((prev) =>
      prev.map((ac) => (ac.userId === targetUser.id ? { ...ac, hasPassword: true } : ac))
    );
    queueCloudOps([
      {
        type: 'saveUser',
        label: 'Alterar senha',
        args: [
          {
            id: targetUser.id,
            name: targetUser.name,
            email: targetUser.email,
            password: nextPassword,
            role: targetUser.role,
            modules: targetUser.modules
          }
        ]
      }
    ]);

    setShowPasswordModal(false);
    setPasswordForm({ userId: '', newCode: '', confirmCode: '' });
    setPasswordModalError('');
    triggerToast(`Senha de acesso de ${targetUser.name} alterada com sucesso!`, 'success');
  };

  const handleToggleAccessCodeActive = (usr) => {
    if (!usr || usr.id === 'usr-admin' || usr.id === 'usr-1') {
      triggerToast('O acesso do Administrador principal não pode ser bloqueado.', 'error');
      return;
    }
    if (
      authenticatedUser &&
      (authenticatedUser.id === usr.id ||
        (!authenticatedUser.id && authenticatedUser.name === usr.name))
    ) {
      triggerToast('Não é possível bloquear o usuário conectado agora.', 'error');
      return;
    }
    const existingCode = accessCodes.find((ac) => ac.userId === usr.id);
    const nextActive = existingCode ? existingCode.active === false : false;

    setAccessCodes((prev) => {
      if (prev.some((ac) => ac.userId === usr.id)) {
        return prev.map((ac) => (ac.userId === usr.id ? { ...ac, active: nextActive } : ac));
      }
      return [
        ...prev,
        {
          id: `ac-${usr.id}`,
          userId: usr.id,
          userName: usr.name,
          email: usr.email || '',
          role: usr.role,
          hasPassword: Boolean(usr.hasPassword),
          modules: usr.modules || ['dashboard'],
          active: nextActive,
          lastUsedAt: null
        }
      ];
    });

    queueCloudOps([
      {
        type: 'toggleAccessCodeActive',
        label: 'Alterar status de acesso do usuário',
        args: [usr.id, nextActive]
      }
    ]);
    triggerToast(
      nextActive
        ? `Acesso de ${usr.name} reativado no banco.`
        : `Acesso de ${usr.name} bloqueado no banco.`,
      'info'
    );
  };

  const handleDeleteUser = (userId) => {
    const target = users.find((u) => u.id === userId);
    if (userId === 'usr-admin' || userId === 'usr-1') {
      triggerToast('O acesso principal Administrador não pode ser removido.', 'error');
      return;
    }
    if (
      authenticatedUser &&
      (authenticatedUser.id === userId ||
        (!authenticatedUser.id && target && authenticatedUser.name === target.name))
    ) {
      triggerToast('Não é possível remover o usuário que está conectado agora.', 'error');
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    setAccessCodes((prev) => prev.filter((ac) => ac.userId !== userId));
    queueCloudOps([{ type: 'deleteUser', label: 'Remover usuário', args: [userId] }]);
    triggerToast('Usuário removido.', 'info');
  };

  // Busca global & Toast
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState(null);

  // Estados da Agenda
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [selectedDentistFilter, setSelectedDentistFilter] = useState('all');
  const [showNewAptModal, setShowNewAptModal] = useState(false);
  const [editingAptId, setEditingAptId] = useState(null);
  const [newAptForm, setNewAptForm] = useState({
    patientId: initial.patients[0]?.id || '',
    dentistId: initial.dentists[0]?.id || 'dent-1',
    procedureId: initial.procedures[0]?.id || 'proc-1',
    date: todayIso,
    time: '11:00',
    notes: ''
  });

  // Estados de Pacientes & Prontuário
  const [selectedPatientId, setSelectedPatientId] = useState(
    initialRoute.patientId || initial.patients[0]?.id || null
  );
  const [patientListSearch, setPatientListSearch] = useState('');
  const [patientSubTab, setPatientSubTab] = useState('odontogram'); // odontogram | budgets | anamnesis | signatures | prices | attachments | evolution
  const [selectedTooth, setSelectedTooth] = useState(null);

  // Seção Única de Assinaturas no Prontuário
  const [signatureMode, setSignatureMode] = useState('procedure'); // procedure | budget
  const [signatureTargetId, setSignatureTargetId] = useState('');
  const [signatureDraftUrl, setSignatureDraftUrl] = useState(null);

  // Estados de Profissionais (Dentistas)
  const [showProfessionalModal, setShowProfessionalModal] = useState(false);
  const [editingProfessionalId, setEditingProfessionalId] = useState(null);
  const [professionalForm, setProfessionalForm] = useState({
    name: '',
    cro: '',
    specialty: '',
    commissionRate: 40
  });

  // Modais de Pacientes
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [editingPatientId, setEditingPatientId] = useState(null);
  const [newPatientForm, setNewPatientForm] = useState({
    name: '',
    cpf: '',
    phone: '',
    birthDate: '1990-01-01',
    email: ''
  });

  const [showNewBudgetModal, setShowNewBudgetModal] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState(null);
  const [newBudgetTitle, setNewBudgetTitle] = useState('');
  const [newBudgetDentistId, setNewBudgetDentistId] = useState('dent-1');
  const [newBudgetItems, setNewBudgetItems] = useState([]);
  const [budgetItemPicker, setBudgetItemPicker] = useState({
    procedureId: 'proc-3',
    tooth: '16',
    qty: 1
  });

  const [showNewEvolutionModal, setShowNewEvolutionModal] = useState(false);
  const [editingEvolutionId, setEditingEvolutionId] = useState(null);
  const [newEvolutionForm, setNewEvolutionForm] = useState({
    date: todayIso,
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
  const [editingTransactionId, setEditingTransactionId] = useState(null);
  const [newTransactionForm, setNewTransactionForm] = useState({
    date: todayIso,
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
  const [commissionMonth, setCommissionMonth] = useState(todayIso.slice(0, 7));


  const triggerToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const queueCloudOps = useCallback(
    async (opsList) => {
      const list = (Array.isArray(opsList) ? opsList : [opsList]).filter((op) => op && op.type);
      if (list.length === 0) return true;

      for (const op of list) {
        try {
          await executeDbOp({
            type: op.type,
            args: Array.isArray(op.args) ? op.args : []
          });
        } catch (err) {
          console.error('Erro ao gravar no banco de dados:', err);
          if (err?.status === 401) {
            logoutSession();
            setAuthenticatedUser(null);
          }
          triggerToast(
            err?.message || `Não foi possível salvar "${op.label || 'alteração'}" no banco de dados.`,
            'error'
          );
          return false;
        }
      }
      return true;
    },
    [triggerToast]
  );

  const refreshAuditLogs = useCallback(async () => {
    if (!authenticatedUser?.modules?.includes('lgpd')) return;
    setLoadingAuditLogs(true);
    try {
      const logs = await fetchAuditLogs();
      setAuditLogs(logs);
    } catch (err) {
      console.error('Erro ao atualizar auditoria:', err);
    } finally {
      setLoadingAuditLogs(false);
    }
  }, [authenticatedUser?.modules]);

  // Hidratação integral a partir do banco de dados após autenticação por código de acesso
  useEffect(() => {
    if (!authenticatedUser?.id) return;
    let cancelled = false;

    const initWorkspace = async () => {
      try {
        const workspace = await loadOrInitClinicWorkspace({
          clinicName: clinicNameRemote || CLINIC_INFO.name,
          lgpdAcceptance: systemLgpdAcceptance,
          dentists: INITIAL_DENTISTS,
          users: DEFAULT_USERS_LIST,
          procedures: DEFAULT_PROCEDURES,
          fixedCosts: DEFAULT_FIXED_COSTS
        });
        if (cancelled || !workspace) return;

        if (workspace.clinicName) setClinicNameRemote(workspace.clinicName);
        if (workspace.clinicProfile) setClinicProfile(workspace.clinicProfile);
        if (workspace.lgpdAcceptance) setSystemLgpdAcceptance(workspace.lgpdAcceptance);
        if (workspace.dentists?.length) setDentists(workspace.dentists);
        if (workspace.users?.length) setUsers(ensureBuiltInUsers(workspace.users));
        if (Array.isArray(workspace.accessCodes)) setAccessCodes(workspace.accessCodes);
        if (workspace.procedures?.length) setProcedures(workspace.procedures);
        if (workspace.fixedCosts?.length) setFixedCosts(workspace.fixedCosts);
        setPatients(workspace.patients || []);
        setAppointments(workspace.appointments || []);
        setTransactions(workspace.transactions || []);
        setPaidCommissions(workspace.paidCommissions || {});
        setRemoteTemplates(workspace.documentTemplates || []);
        setIssuedDocuments(workspace.issuedDocuments || []);
        setAuditLogs(workspace.auditLogs || []);
      } catch (err) {
        if (!cancelled) {
          if (err?.status === 401) {
            logoutSession();
            setAuthenticatedUser(null);
            return;
          }
          console.error('Erro ao sincronizar com banco de dados:', err);
          triggerToast('Erro ao carregar dados do banco de dados. Verifique a conexão.', 'error');
        }
      }
    };

    initWorkspace();

    return () => {
      cancelled = true;
    };
  }, [authenticatedUser?.id]);

  useEffect(() => {
    if (authenticatedUser?.id && activeTab === 'lgpd' && lgpdSubTab === 'audit') {
      refreshAuditLogs();
    }
  }, [authenticatedUser?.id, activeTab, lgpdSubTab, refreshAuditLogs]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || patients[0],
    [patients, selectedPatientId]
  );

  // Sincroniza rascunho da anamnese e seleção padrão da aba de assinaturas quando o paciente muda
  useEffect(() => {
    if (selectedPatient) {
      setAnamnesisDraft({
        ...DEFAULT_ANAMNESIS,
        ...(selectedPatient.anamnesis || {})
      });
      setSelectedTooth(null);
      const firstEvo = selectedPatient.evolutions?.[0];
      const firstBud = selectedPatient.budgets?.[0];
      if (firstEvo) {
        setSignatureMode('procedure');
        setSignatureTargetId(firstEvo.id);
        setSignatureDraftUrl(firstEvo.signatureDataUrl || null);
      } else if (firstBud) {
        setSignatureMode('budget');
        setSignatureTargetId(firstBud.id);
        setSignatureDraftUrl(firstBud.authorizationSignatureUrl || null);
      } else {
        setSignatureTargetId('');
        setSignatureDraftUrl(null);
      }
    }
  }, [selectedPatient?.id]);

  // Sincronização de rotas com URL, histórico do navegador (Voltar/Avançar) e título da aba
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => {
      const resolved = resolveRouteFromLocation(
        window.location.pathname,
        authenticatedUser?.modules
      );
      setActiveTabState(resolved.tab);
      if (resolved.patientId) {
        setSelectedPatientId(resolved.patientId);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authenticatedUser]);

  useEffect(() => {
    const safeTab = resolveSafeTab(activeTab, authenticatedUser?.modules);
    if (safeTab !== activeTab) {
      setActiveTabState(safeTab);
    }
    if (authenticatedUser && typeof window !== 'undefined') {
      const expectedPath = getRoutePath(
        safeTab,
        safeTab === 'patients' ? selectedPatientId : null
      );
      if (window.location.pathname !== expectedPath) {
        window.history.replaceState(
          { tab: safeTab, patientId: safeTab === 'patients' ? selectedPatientId : null },
          '',
          expectedPath
        );
      }
    }
    syncDocumentTitle(safeTab, Boolean(authenticatedUser));
  }, [activeTab, authenticatedUser, selectedPatientId]);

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
    const trimmed = globalSearch.trim();
    if (!trimmed) return { patients: [], procedures: [] };
    const q = trimmed.toLowerCase();
    return {
      patients: patients
        .filter((p) => matchesPatientByNameOrCpf(p, trimmed))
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

  const handleUpdateDentistRate = (dentistId, newRate, persist = true) => {
    const num = Math.max(0, Math.min(100, Number(newRate) || 0));
    setDentists((prev) =>
      prev.map((d) => (d.id === dentistId ? { ...d, commissionRate: num } : d))
    );
    if (persist) {
      queueCloudOps([
        {
          type: 'updateDentist',
          label: 'Atualizar comissão do profissional',
          args: [dentistId, { commissionRate: num }]
        }
      ]);
      triggerToast(`Percentual de comissão atualizado para ${num}%.`);
    }
  };

  const handlePayCommission = (item) => {
    const key = `${item.dentist.id}_${commissionMonth}`;
    if (paidCommissions[key]) return;

    const paidInfo = {
      paidAt: new Date().toISOString().slice(0, 10),
      amount: item.totalCommission
    };

    const commissionTx = {
      id: `tr-comm-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      monthKey: commissionMonth,
      description: `Comissão (${item.dentist.commissionRate}%) - ${item.dentist.name} (${commissionMonth})`,
      category: 'Comissões Dentistas',
      type: 'expense',
      amount: item.totalCommission,
      status: 'Pago',
      method: 'Transferência / PIX'
    };

    setPaidCommissions((prev) => ({
      ...prev,
      [key]: paidInfo
    }));

    setTransactions((prev) => [commissionTx, ...prev]);

    queueCloudOps([
      {
        type: 'createPaidCommission',
        label: 'Registrar comissão paga',
        args: [
          key,
          {
            ...paidInfo,
            dentistId: item.dentist.id,
            monthKey: commissionMonth
          }
        ]
      },
      {
        type: 'createTransaction',
        label: 'Lançar saída da comissão no caixa',
        args: [commissionTx]
      }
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
            ...updatedAnamnesis
          }
        };
      })
    );
    queueCloudOps([
      {
        type: 'updatePatientAnamnesis',
        label: 'Salvar anamnese do paciente',
        args: [patientId, updatedAnamnesis, derivedAlerts]
      }
    ]);
    triggerToast('Ficha clínica de anamnese e alertas salvos no prontuário!');
  };

  // ============================================================================
  // 2B. SEÇÃO ÚNICA DE ASSINATURAS & FOLHA DE ROSTO
  // ============================================================================

  const handleSaveItemSignature = (patientId, mode, itemId, dataUrl) => {
    if (!patientId || !itemId || !dataUrl) {
      triggerToast('Selecione um registro e desenhe a assinatura do paciente.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const targetPatient = patients.find((p) => p.id === patientId);
    const signerName = targetPatient?.name || 'Paciente';

    setPatients((prev) =>
      prev.map((pat) => {
        if (pat.id !== patientId) return pat;
        if (mode === 'budget') {
          return {
            ...pat,
            budgets: (pat.budgets || []).map((b) =>
              b.id === itemId
                ? {
                    ...b,
                    authorizationSignatureUrl: dataUrl,
                    authorizedAt: nowIso,
                    authorizedBy: pat.name
                  }
                : b
            )
          };
        }
        return {
          ...pat,
          evolutions: (pat.evolutions || []).map((ev) =>
            ev.id === itemId
              ? {
                  ...ev,
                  signatureDataUrl: dataUrl,
                  signedAt: nowIso,
                  signedBy: pat.name
                }
              : ev
          )
        };
      })
    );

    if (mode === 'budget') {
      queueCloudOps([
        {
          type: 'updateBudgetSignature',
          label: 'Salvar assinatura do orçamento',
          args: [
            patientId,
            itemId,
            {
              authorizationSignatureUrl: dataUrl,
              authorizedAt: nowIso,
              authorizedBy: signerName
            }
          ]
        }
      ]);
    } else {
      queueCloudOps([
        {
          type: 'updateEvolutionSignature',
          label: 'Salvar assinatura do procedimento',
          args: [
            patientId,
            itemId,
            {
              signatureDataUrl: dataUrl,
              signedAt: nowIso,
              signedBy: signerName
            }
          ]
        }
      ]);
    }

    triggerToast(
      mode === 'budget'
        ? `Autorização de orçamento assinada por ${targetPatient?.name || 'paciente'}!`
        : `Execução do procedimento confirmada com assinatura de ${targetPatient?.name || 'paciente'}!`
    );
  };

  const handleAcceptSystemLgpd = () => {
    const payload = {
      accepted: true,
      acceptedAt: new Date().toISOString(),
      acceptedBy: authenticatedUser?.name || clinicProfile.principalDentistName || CLINIC_INFO.dentistName,
      version: SYSTEM_VERSION
    };
    setSystemLgpdAcceptance(payload);
    queueCloudOps([
      {
        type: 'saveWorkspaceLgpd',
        label: 'Salvar aceite LGPD',
        args: [payload]
      }
    ]);
    triggerToast('Termo de Sigilo & LGPD do sistema aceito e registrado no banco de dados.');
  };

  const handlePrintBudgetLetterhead = (pat, bud) => {
    const dentist = dentists.find((d) => d.id === bud.dentistId);
    const grossTotal = bud.items.reduce((acc, it) => acc + it.qty * it.unitPrice, 0);
    const finalValue =
      bud.closedAmount !== undefined
        ? Number(bud.closedAmount)
        : Math.max(0, grossTotal - (bud.discount || 0));

    const rowsHtml = bud.items
      .map(
        (it) => `<tr>
          <td>${it.name}</td>
          <td>${it.tooth || 'Geral'}</td>
          <td style="text-align:center;">${it.qty}</td>
          <td style="text-align:right;">${formatBRL(it.unitPrice)}</td>
          <td style="text-align:right;"><strong>${formatBRL(it.qty * it.unitPrice)}</strong></td>
        </tr>`
      )
      .join('');

    const clinicTitle = clinicProfile.clinicName || CLINIC_INFO.name;
    const bodyHtml = `
      <p style="margin-top:0;"><strong>Plano de Tratamento:</strong> ${bud.title} &nbsp;·&nbsp; <strong>Status:</strong> ${bud.status}</p>
      <table class="doc-table">
        <thead>
          <tr>
            <th>Procedimento</th>
            <th>Elemento</th>
            <th style="text-align:center;">Qtd</th>
            <th style="text-align:right;">Unitário</th>
            <th style="text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top:12px;text-align:right;font-size:13.5px;line-height:1.7;">
        <div>Valor de Tabela: <strong>${formatBRL(grossTotal)}</strong></div>
        ${bud.discount > 0 ? `<div>Desconto Negociado: <strong>-${formatBRL(bud.discount)}</strong></div>` : ''}
        <div style="font-size:15px;color:#722637;"><strong>Total Autorizado: ${formatBRL(finalValue)}</strong></div>
      </div>
      <p style="margin-top:16px;font-size:12px;color:#5e4b49;">
        Declaro estar ciente dos procedimentos planejados, prazos clínicos e condições financeiras descritas neste orçamento, autorizando sua execução na clínica ${clinicTitle}.
      </p>
    `;

    openLetterheadDocument({
      documentTitle: 'ORÇAMENTO E AUTORIZAÇÃO DE TRATAMENTO',
      patientName: pat.name,
      patientCpf: pat.cpf,
      dateText: formatDateBR(bud.date),
      bodyHtml,
      dentistName: dentist?.name || clinicProfile.principalDentistName || CLINIC_INFO.dentistName,
      dentistCro: dentist?.cro || clinicProfile.principalDentistCro || CLINIC_INFO.croShort,
      patientSignatureUrl: bud.authorizationSignatureUrl || null,
      patientSignatureLabel: `Autorização do Paciente — ${pat.name}`,
      patientSignedAt: bud.authorizedAt ? formatDateBR(bud.authorizedAt) : null,
      includePatientSignatureSpace: true,
      includeDentistSignatureSpace: true,
      includeDentistSignatureLine: true,
      clinicProfile
    });
  };

  const handlePrintEvolutionLetterhead = (pat, ev) => {
    const dentist = dentists.find((d) => d.id === ev.dentistId || d.name === ev.dentist);
    const clinicTitle = clinicProfile.clinicName || CLINIC_INFO.name;
    const bodyHtml = `
      <p style="margin-top:0;"><strong>Procedimento Executado:</strong> ${ev.procedure}</p>
      <p><strong>Data da Execução:</strong> ${formatDateBR(ev.date)} &nbsp;·&nbsp; <strong>Profissional:</strong> ${ev.dentist}</p>
      ${ev.chargedValue > 0 ? `<p><strong>Valor do Atendimento:</strong> ${formatBRL(ev.chargedValue)}</p>` : ''}
      <div style="margin-top:14px;padding:12px 14px;border:1px solid rgba(114,38,55,0.2);border-radius:8px;background:rgba(255,255,255,0.65);">
        <div style="font-size:11px;font-weight:700;color:#722637;text-transform:uppercase;margin-bottom:4px;">Descrição Clínica & Conduta</div>
        <div>${ev.notes || 'Procedimento executado conforme planejamento clínico.'}</div>
      </div>
      <p style="margin-top:16px;font-size:12px;color:#5e4b49;">
        Confirmo que o procedimento odontológico acima descrito foi devidamente executado e orientado pela equipe da ${clinicTitle}.
      </p>
    `;

    openLetterheadDocument({
      documentTitle: 'COMPROVANTE DE PROCEDIMENTO EXECUTADO',
      patientName: pat.name,
      patientCpf: pat.cpf,
      dateText: formatDateBR(ev.date),
      bodyHtml,
      dentistName: ev.dentist || clinicProfile.principalDentistName || CLINIC_INFO.dentistName,
      dentistCro: dentist?.cro || clinicProfile.principalDentistCro || CLINIC_INFO.croShort,
      patientSignatureUrl: ev.signatureDataUrl || null,
      patientSignatureLabel: `Confirmação de Execução — ${pat.name}`,
      patientSignedAt: ev.signedAt ? formatDateBR(ev.signedAt) : null,
      includePatientSignatureSpace: true,
      includeDentistSignatureSpace: true,
      includeDentistSignatureLine: true,
      clinicProfile
    });
  };

  const handlePrintSystemLgpdLetterhead = () => {
    const clinicTitle = clinicProfile.clinicName || CLINIC_INFO.name;
    const clinicAddress = clinicProfile.clinicAddress || CLINIC_INFO.address;
    const principalName = clinicProfile.principalDentistName || CLINIC_INFO.dentistName;
    const principalCro = clinicProfile.principalDentistCro || CLINIC_INFO.dentistCro;
    const bodyHtml = `
      <p style="margin-top:0;"><strong>Sistema:</strong> ${clinicTitle} — ${SYSTEM_VERSION} (Branch ${SYSTEM_BRANCH})</p>
      <p><strong>Unidade Clínica:</strong> ${clinicAddress} &nbsp;·&nbsp; <strong>Responsável Técnica:</strong> ${principalName} (${principalCro})</p>
      <p><strong>1. Política de Sigilo & Banco Central Protegido:</strong> Este sistema opera com banco de dados institucional dedicado (PostgreSQL) como fonte única de verdade, sem retenção de prontuários em armazenamento local desprotegido do navegador e com autenticação exclusiva por código de acesso pessoal e trilha de auditoria.</p>
      <p><strong>2. Resguardo Jurídico em Caso de Exportação Manual:</strong> Caso o operador ou administrador utilize recursos de exportação manual (arquivos CSV ou impressão em PDF timbrado), o tratamento e a guarda do arquivo gerado passam a observar integralmente a Lei Federal nº 13.709/2018 (LGPD), o sigilo odontológico (CFO) e a Lei nº 13.787/2018, resguardando juridicamente o sistema e a clínica contra uso indevido por terceiros.</p>
      <p><strong>3. Registro de Aceite do Operador:</strong> ${
        systemLgpdAcceptance.accepted
          ? `Aceito e validado por <strong>${systemLgpdAcceptance.acceptedBy}</strong> em ${formatDateBR(systemLgpdAcceptance.acceptedAt)} (${systemLgpdAcceptance.version}).`
          : 'Aguardando confirmação eletrônica do operador na aba LGPD & Privacidade.'
      }</p>
    `;

    openLetterheadDocument({
      documentTitle: 'TCLE DO SISTEMA & TERMO DE SIGILO LGPD',
      dateText: SYSTEM_BUILD_DATE,
      bodyHtml,
      dentistName: principalName,
      dentistCro: principalCro,
      includePatientSignatureSpace: true,
      patientSignatureLabel: 'Assinatura do Operador / Responsável',
      includeDentistSignatureSpace: true,
      includeDentistSignatureLine: true,
      clinicProfile
    });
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
      const today = getTodayIso();
      const closedTx = {
        id: `tr-bud-${Date.now()}`,
        date: today,
        monthKey: today.slice(0, 7),
        description: `Orçamento Fechado: ${budget.title} - ${selectedPatient?.name || ''}`,
        category: 'Orçamento Fechado',
        type: 'income',
        amount: finalClosed,
        status: 'Pago',
        method: 'PIX / Cartão'
      };
      setTransactions((prev) => [closedTx, ...prev]);
      queueCloudOps([
        {
          type: 'updateBudgetStatus',
          label: 'Fechar orçamento',
          args: [patientId, budget.id, newStatus, finalClosed, computedDiscount]
        },
        {
          type: 'createTransaction',
          label: 'Lançar orçamento no caixa',
          args: [closedTx]
        }
      ]);
      triggerToast(`Orçamento marcado como FECHADO por ${formatBRL(finalClosed)} e lançado no caixa!`);
    } else {
      queueCloudOps([
        {
          type: 'updateBudgetStatus',
          label: 'Atualizar status do orçamento',
          args: [patientId, budget.id, newStatus, finalClosed, computedDiscount]
        }
      ]);
      triggerToast(`Status do orçamento alterado para "${newStatus}".`);
    }

    setClosingBudgetModal(null);
  };

  const totalMonthlyFixedCosts = useMemo(
    () => fixedCosts.reduce((s, item) => s + Number(item.amount || 0), 0),
    [fixedCosts]
  );

  const handleUpdateFixedCostAmount = (id, rawVal, persist = true) => {
    const num = Math.max(0, parseFloat(String(rawVal).replace(',', '.')) || 0);
    setFixedCosts((prev) =>
      prev.map((fc) => (fc.id === id ? { ...fc, amount: num } : fc))
    );
    if (persist) {
      queueCloudOps([
        {
          type: 'updateFixedCostAmount',
          label: 'Atualizar custo fixo',
          args: [id, num]
        }
      ]);
    }
  };

  const handleAddFixedCost = (e) => {
    e.preventDefault();
    if (!newFixedCostForm.name.trim()) return;
    const amt = Math.max(0, parseFloat(String(newFixedCostForm.amount).replace(',', '.')) || 0);
    const createdCost = {
      id: `fc-${Date.now()}`,
      name: newFixedCostForm.name.trim(),
      category: newFixedCostForm.category || 'Outros',
      amount: amt
    };
    setFixedCosts((prev) => [...prev, createdCost]);
    queueCloudOps([
      {
        type: 'createFixedCost',
        label: 'Adicionar custo fixo',
        args: [createdCost]
      }
    ]);
    setNewFixedCostForm({ name: '', category: 'Outros', amount: '' });
    triggerToast('Custo fixo adicionado à estrutura mensal!');
  };

  const handleDeleteFixedCost = (id) => {
    setFixedCosts((prev) => prev.filter((fc) => fc.id !== id));
    queueCloudOps([
      {
        type: 'deleteFixedCost',
        label: 'Remover custo fixo',
        args: [id]
      }
    ]);
    triggerToast('Custo fixo removido.', 'info');
  };

  const handleLaunchFixedCostsMonth = (targetMonth = todayIso.slice(0, 7)) => {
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
    queueCloudOps([
      {
        type: 'createTransactionsBatch',
        label: 'Lançar custos fixos do mês',
        args: [newEntries]
      }
    ]);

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
    queueCloudOps([
      {
        type: 'updateProcedure',
        label: 'Atualizar preço do procedimento',
        args: [procId, { price: parsed }]
      }
    ]);
    setEditingPriceId(null);
    triggerToast('Preço padrão atualizado com sucesso!');
  };

  const handleSavePatientCustomPrice = (patientId, procedureId, rawVal, persist = true) => {
    const targetPatient = patients.find((pat) => pat.id === patientId);
    if (!targetPatient) return;
    const nextCustom = { ...(targetPatient.customPrices || {}) };
    if (rawVal === '' || rawVal === null) {
      delete nextCustom[procedureId];
    } else {
      const parsed = parseFloat(String(rawVal).replace(',', '.'));
      if (!isNaN(parsed) && parsed >= 0) {
        nextCustom[procedureId] = parsed;
      }
    }
    setPatients((prev) =>
      prev.map((pat) =>
        pat.id === patientId ? { ...pat, customPrices: nextCustom } : pat
      )
    );
    if (persist) {
      queueCloudOps([
        {
          type: 'updatePatientCustomPrices',
          label: 'Atualizar tabela personalizada do paciente',
          args: [patientId, nextCustom]
        }
      ]);
      triggerToast('Tabela personalizada do paciente atualizada!');
    }
  };

  const handleSetToothStatus = (toothNumber, statusKey) => {
    if (!selectedPatient) return;
    const nextOdonto = { ...(selectedPatient.odontogram || {}) };
    if (statusKey === 'healthy') {
      delete nextOdonto[toothNumber];
    } else {
      nextOdonto[toothNumber] = statusKey;
    }
    setPatients((prev) =>
      prev.map((pat) =>
        pat.id === selectedPatient.id ? { ...pat, odontogram: nextOdonto } : pat
      )
    );
    queueCloudOps([
      {
        type: 'updatePatientOdontogram',
        label: 'Atualizar odontograma',
        args: [selectedPatient.id, nextOdonto]
      }
    ]);
    triggerToast(`Elemento ${toothNumber} marcado como "${TOOTH_STATUS_META[statusKey].label}".`);
  };

  const handleCreatePatient = (e) => {
    e.preventDefault();
    if (!newPatientForm.name.trim()) {
      triggerToast('Informe o nome completo do paciente.', 'error');
      return;
    }
    if (editingPatientId) {
      const updatedFields = {
        name: newPatientForm.name.trim(),
        cpf: newPatientForm.cpf.trim(),
        phone: newPatientForm.phone.trim(),
        birthDate: newPatientForm.birthDate || '1990-01-01',
        email: newPatientForm.email.trim()
      };
      setPatients((prev) =>
        prev.map((pat) => (pat.id === editingPatientId ? { ...pat, ...updatedFields } : pat))
      );
      queueCloudOps([
        {
          type: 'updatePatient',
          label: `Atualizar paciente ${updatedFields.name}`,
          args: [editingPatientId, updatedFields]
        }
      ]);
      setEditingPatientId(null);
      setShowNewPatientModal(false);
      setNewPatientForm({ name: '', cpf: '', phone: '', birthDate: '1990-01-01', email: '' });
      triggerToast(`Cadastro de ${updatedFields.name} atualizado com sucesso!`);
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
      lastVisit: todayIso,
      nextReturn: shiftIsoDate(todayIso, 180),
      customPrices: {},
      anamnesis: { ...DEFAULT_ANAMNESIS },
      odontogram: {},
      evolutions: [],
      budgets: [],
      attachments: []
    };
    setPatients((prev) => [newPat, ...prev]);
    queueCloudOps([
      {
        type: 'createPatient',
        label: `Cadastrar paciente ${newPat.name}`,
        args: [newPat]
      }
    ]);
    setSelectedPatientId(newPat.id);
    setShowNewPatientModal(false);
    setNewPatientForm({ name: '', cpf: '', phone: '', birthDate: '1990-01-01', email: '' });
    triggerToast(`Paciente ${newPat.name} cadastrado com sucesso!`);
  };

  const handleDeletePatient = (patientId) => {
    const target = patients.find((p) => p.id === patientId);
    if (!target) return;
    setConfirmDeleteModal({
      title: 'Excluir Prontuário do Paciente',
      message: `Tem certeza que deseja excluir permanentemente o paciente "${target.name}" e todos os seus orçamentos, evoluções e anexos do banco de dados?`,
      onConfirm: () => {
        const remaining = patients.filter((p) => p.id !== patientId);
        setPatients(remaining);
        if (selectedPatientId === patientId) {
          setSelectedPatientId(remaining[0]?.id || null);
        }
        queueCloudOps([
          {
            type: 'deletePatient',
            label: `Excluir paciente ${target.name}`,
            args: [patientId]
          }
        ]);
        triggerToast(`Paciente ${target.name} excluído do banco de dados.`, 'info');
      }
    });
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

    if (editingBudgetId) {
      const existingBud = (selectedPatient.budgets || []).find((b) => b.id === editingBudgetId);
      const updatedFields = {
        title: newBudgetTitle.trim(),
        dentistId: newBudgetDentistId,
        items: newBudgetItems,
        closedAmount:
          existingBud?.status === 'Fechado' ? existingBud.closedAmount : gross
      };
      setPatients((prev) =>
        prev.map((pat) =>
          pat.id === selectedPatient.id
            ? {
                ...pat,
                budgets: (pat.budgets || []).map((b) =>
                  b.id === editingBudgetId ? { ...b, ...updatedFields } : b
                )
              }
            : pat
        )
      );
      queueCloudOps([
        {
          type: 'updateBudget',
          label: 'Atualizar orçamento',
          args: [selectedPatient.id, editingBudgetId, updatedFields]
        }
      ]);
      setEditingBudgetId(null);
      setShowNewBudgetModal(false);
      setNewBudgetTitle('');
      setNewBudgetItems([]);
      triggerToast('Orçamento atualizado com sucesso!');
      return;
    }

    const createdBudget = {
      id: `bud-${Date.now()}`,
      title: newBudgetTitle.trim(),
      dentistId: newBudgetDentistId,
      date: todayIso,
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
    queueCloudOps([
      {
        type: 'createBudget',
        label: 'Criar orçamento',
        args: [selectedPatient.id, createdBudget]
      }
    ]);
    setShowNewBudgetModal(false);
    setNewBudgetTitle('');
    setNewBudgetItems([]);
    triggerToast('Plano de tratamento / orçamento criado!');
  };

  const handleDeleteBudget = (patientId, budget) => {
    setConfirmDeleteModal({
      title: 'Excluir Orçamento',
      message: `Deseja excluir o orçamento "${budget.title}" do prontuário?`,
      onConfirm: () => {
        setPatients((prev) =>
          prev.map((pat) =>
            pat.id === patientId
              ? { ...pat, budgets: (pat.budgets || []).filter((b) => b.id !== budget.id) }
              : pat
          )
        );
        queueCloudOps([
          {
            type: 'deleteBudget',
            label: 'Excluir orçamento',
            args: [patientId, budget.id]
          }
        ]);
        triggerToast('Orçamento excluído do prontuário.', 'info');
      }
    });
  };

  const handleSaveNewEvolution = (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    const proc = procedures.find((p) => p.id === newEvolutionForm.procedureId);
    const dent = dentists.find((d) => d.id === newEvolutionForm.dentistId);

    if (editingEvolutionId) {
      const updatedFields = {
        date: newEvolutionForm.date || todayIso,
        dentistId: dent?.id || newEvolutionForm.dentistId || 'dent-1',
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
                evolutions: (pat.evolutions || []).map((ev) =>
                  ev.id === editingEvolutionId ? { ...ev, ...updatedFields } : ev
                )
              }
            : pat
        )
      );
      queueCloudOps([
        {
          type: 'updateEvolution',
          label: 'Atualizar evolução clínica',
          args: [selectedPatient.id, editingEvolutionId, updatedFields]
        }
      ]);
      setEditingEvolutionId(null);
      setShowNewEvolutionModal(false);
      setNewEvolutionForm({
        date: todayIso,
        dentistId: 'dent-1',
        procedureId: 'proc-3',
        chargedValue: 260,
        notes: ''
      });
      triggerToast('Evolução clínica atualizada com sucesso!');
      return;
    }

    const createdEvo = {
      id: `ev-${Date.now()}`,
      date: newEvolutionForm.date || todayIso,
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
    queueCloudOps([
      {
        type: 'createEvolution',
        label: 'Registrar evolução clínica',
        args: [selectedPatient.id, createdEvo]
      },
      {
        type: 'updatePatientLastVisit',
        label: 'Atualizar última consulta do paciente',
        args: [selectedPatient.id, createdEvo.date]
      }
    ]);
    setShowNewEvolutionModal(false);
    setNewEvolutionForm({
      date: todayIso,
      dentistId: 'dent-1',
      procedureId: 'proc-3',
      chargedValue: 260,
      notes: ''
    });
    triggerToast('Evolução clínica registrada no prontuário!');
  };

  const handleDeleteEvolution = (patientId, ev) => {
    setConfirmDeleteModal({
      title: 'Excluir Evolução Clínica',
      message: `Deseja excluir o registro de "${ev.procedure}" (${formatDateBR(ev.date)})?`,
      onConfirm: () => {
        setPatients((prev) =>
          prev.map((pat) =>
            pat.id === patientId
              ? { ...pat, evolutions: (pat.evolutions || []).filter((item) => item.id !== ev.id) }
              : pat
          )
        );
        queueCloudOps([
          {
            type: 'deleteEvolution',
            label: 'Excluir evolução clínica',
            args: [patientId, ev.id]
          }
        ]);
        triggerToast('Evolução clínica removida.', 'info');
      }
    });
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPatient) return;

    const finalizeAttachment = (dataUrl) => {
      if (typeof dataUrl === 'string' && dataUrl.length > 840000) {
        triggerToast('Arquivo muito grande para armazenamento online (limite ~600 KB). Reduza a imagem e tente novamente.', 'error');
        return;
      }
      const newAttachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        category: attachmentCategoryInput,
        date: todayIso,
        size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        type: file.type || 'image/png',
        url: dataUrl,
        notes: attachmentNotesInput.trim() || 'Arquivo anexado ao prontuário digital.'
      };

      setPatients((prev) =>
        prev.map((pat) =>
          pat.id === selectedPatient.id
            ? { ...pat, attachments: [newAttachment, ...(pat.attachments || [])] }
            : pat
        )
      );
      queueCloudOps([
        {
          type: 'createAttachment',
          label: `Anexar arquivo ${file.name}`,
          args: [selectedPatient.id, newAttachment]
        }
      ]);
      setAttachmentNotesInput('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      triggerToast(`Arquivo "${file.name}" anexado com sucesso!`);
    };

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (rawUrl.length > 800000 && file.type.startsWith('image/')) {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            finalizeAttachment(canvas.toDataURL('image/jpeg', 0.78));
          } else {
            finalizeAttachment(rawUrl);
          }
        };
        img.onerror = () => finalizeAttachment(rawUrl);
        img.src = rawUrl;
      } else {
        finalizeAttachment(rawUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAttachment = (patientId, att) => {
    setConfirmDeleteModal({
      title: 'Excluir Anexo / Exame',
      message: `Deseja remover o anexo "${att.name}" do prontuário?`,
      onConfirm: () => {
        setPatients((prev) =>
          prev.map((pat) =>
            pat.id === patientId
              ? { ...pat, attachments: (pat.attachments || []).filter((item) => item.id !== att.id) }
              : pat
          )
        );
        queueCloudOps([
          {
            type: 'deleteAttachment',
            label: `Excluir anexo ${att.name}`,
            args: [patientId, att.id]
          }
        ]);
        triggerToast('Anexo excluído com sucesso.', 'info');
      }
    });
  };

  const handleAdvanceAppointmentStatus = (aptId) => {
    const target = appointments.find((a) => a.id === aptId);
    if (!target) return;
    const idx = STATUS_FLOW.indexOf(target.status);
    const nextStatus = STATUS_FLOW[(idx + 1) % STATUS_FLOW.length];

    setAppointments((prev) =>
      prev.map((apt) => (apt.id === aptId ? { ...apt, status: nextStatus } : apt))
    );
    queueCloudOps([
      {
        type: 'updateAppointmentStatus',
        label: 'Atualizar status do agendamento',
        args: [aptId, nextStatus]
      }
    ]);
    triggerToast(`Consulta de ${target.patientName}: ${nextStatus}`);
  };

  const handleRescheduleAppointment = (aptId, newTime) => {
    setAppointments((prev) =>
      prev.map((apt) => (apt.id === aptId ? { ...apt, time: newTime } : apt))
    );
    queueCloudOps([
      {
        type: 'updateAppointmentTime',
        label: 'Reagendar horário da consulta',
        args: [aptId, newTime]
      }
    ]);
    triggerToast(`Agendamento reagendado com sucesso para as ${newTime}!`);
  };

  const handleCreateAppointment = (e) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === newAptForm.patientId);
    const proc = procedures.find((p) => p.id === newAptForm.procedureId);
    if (!pat || !proc) return;

    if (editingAptId) {
      const updatedFields = {
        date: newAptForm.date,
        time: newAptForm.time,
        duration: proc.duration || 45,
        patientId: pat.id,
        patientName: pat.name,
        dentistId: newAptForm.dentistId,
        procedureId: proc.id,
        procedureName: proc.name,
        notes: newAptForm.notes
      };
      setAppointments((prev) =>
        prev.map((apt) => (apt.id === editingAptId ? { ...apt, ...updatedFields } : apt))
      );
      queueCloudOps([
        {
          type: 'updateAppointment',
          label: `Atualizar agendamento de ${pat.name}`,
          args: [editingAptId, updatedFields]
        }
      ]);
      setEditingAptId(null);
      setShowNewAptModal(false);
      triggerToast(`Agendamento de ${pat.name} atualizado com sucesso!`);
      return;
    }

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
    queueCloudOps([
      {
        type: 'createAppointment',
        label: `Agendar consulta de ${pat.name}`,
        args: [created]
      }
    ]);
    setShowNewAptModal(false);
    triggerToast(`Agendamento criado para ${pat.name} às ${created.time}!`);
  };

  const handleDeleteAppointment = (apt) => {
    setConfirmDeleteModal({
      title: 'Excluir Agendamento',
      message: `Deseja cancelar e excluir o agendamento de "${apt.patientName}" em ${formatDateBR(apt.date)} às ${apt.time}?`,
      onConfirm: () => {
        setAppointments((prev) => prev.filter((a) => a.id !== apt.id));
        queueCloudOps([
          {
            type: 'deleteAppointment',
            label: `Excluir agendamento de ${apt.patientName}`,
            args: [apt.id]
          }
        ]);
        triggerToast('Agendamento removido da agenda.', 'info');
      }
    });
  };

  const handleSyncGoogleCalendar = async () => {
    try {
      triggerToast('Conectando ao Google Calendar...', 'info');
      const items = await syncGoogleCalendarEvents();
      let importedCount = 0;

      for (const ev of items) {
        if (!ev.start?.dateTime && !ev.start?.date) continue;
        const startDateTime = ev.start.dateTime || ev.start.date;
        const dateStr = startDateTime.slice(0, 10);
        const timeStr = startDateTime.includes('T') ? startDateTime.split('T')[1].slice(0, 5) : '09:00';
        const title = ev.summary || 'Evento do Google Calendar';

        const exists = appointments.some(a => a.date === dateStr && a.patientName === title);
        if (!exists) {
          const created = {
            id: `apt-gcal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: dateStr,
            time: timeStr,
            duration: 45,
            patientId: 'pat-gcal',
            patientName: title,
            dentistId: dentists[0]?.id || '',
            procedureId: procedures[0]?.id || '',
            procedureName: procedures[0]?.name || 'Consulta',
            status: 'Agendado',
            notes: ev.description || 'Importado do Google Calendar'
          };
          setAppointments(prev => [...prev, created]);
          await queueCloudOps([
            {
              type: 'createAppointment',
              label: `Importar ${title} do Google Calendar`,
              args: [created]
            }
          ]);
          importedCount++;
        }
      }

      triggerToast(`Sincronização concluída! ${importedCount} evento(s) importado(s) do Google Calendar.`, 'success');
    } catch (err) {
      console.error('Erro ao sincronizar Google Calendar:', err);
      triggerToast('Erro ao sincronizar com o Google Calendar. Verifique as permissões.', 'error');
    }
  };

  const handleCreateTransaction = (e) => {
    e.preventDefault();
    const amt = parseFloat(String(newTransactionForm.amount).replace(',', '.'));
    if (!newTransactionForm.description.trim() || isNaN(amt) || amt <= 0) {
      triggerToast('Preencha descrição e valor válido.', 'error');
      return;
    }

    if (editingTransactionId) {
      const updatedFields = {
        date: newTransactionForm.date,
        monthKey: newTransactionForm.date.slice(0, 7),
        description: newTransactionForm.description.trim(),
        category: newTransactionForm.category,
        type: newTransactionForm.type,
        amount: amt,
        status: newTransactionForm.status,
        method: newTransactionForm.method
      };
      setTransactions((prev) =>
        prev.map((tr) => (tr.id === editingTransactionId ? { ...tr, ...updatedFields } : tr))
      );
      queueCloudOps([
        {
          type: 'updateTransaction',
          label: 'Atualizar lançamento financeiro',
          args: [editingTransactionId, updatedFields]
        }
      ]);
      setEditingTransactionId(null);
      setShowNewTransactionModal(false);
      setNewTransactionForm({
        date: todayIso,
        description: '',
        category: 'Atendimento Particular',
        type: 'income',
        amount: '',
        status: 'Pago',
        method: 'PIX'
      });
      triggerToast('Lançamento financeiro atualizado!');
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
    queueCloudOps([
      {
        type: 'createTransaction',
        label: 'Registrar lançamento financeiro',
        args: [created]
      }
    ]);
    setShowNewTransactionModal(false);
    setNewTransactionForm({
      date: todayIso,
      description: '',
      category: 'Atendimento Particular',
      type: 'income',
      amount: '',
      status: 'Pago',
      method: 'PIX'
    });
    triggerToast('Lançamento financeiro registrado!');
  };

  const handleDeleteTransaction = (tr) => {
    setConfirmDeleteModal({
      title: 'Excluir Lançamento Financeiro',
      message: `Deseja excluir permanentemente o lançamento "${tr.description}" (${formatBRL(tr.amount)})?`,
      onConfirm: () => {
        setTransactions((prev) => prev.filter((item) => item.id !== tr.id));
        queueCloudOps([
          {
            type: 'deleteTransaction',
            label: 'Excluir lançamento financeiro',
            args: [tr.id]
          }
        ]);
        triggerToast('Lançamento financeiro removido.', 'info');
      }
    });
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
      queueCloudOps([
        {
          type: 'createProcedure',
          label: 'Criar procedimento',
          args: [created]
        }
      ]);
      triggerToast('Novo procedimento adicionado à tabela!');
    } else {
      const updatedFields = {
        code: editingProcedureModal.code,
        name: editingProcedureModal.name.trim(),
        specialty: editingProcedureModal.specialty,
        duration: durationNum,
        price: priceNum
      };
      setProcedures((prev) =>
        prev.map((p) => (p.id === editingProcedureModal.id ? { ...p, ...updatedFields } : p))
      );
      queueCloudOps([
        {
          type: 'updateProcedure',
          label: 'Atualizar procedimento',
          args: [editingProcedureModal.id, updatedFields]
        }
      ]);
      triggerToast('Procedimento atualizado!');
    }
    setEditingProcedureModal(null);
  };

  const handleDeleteProcedure = (proc) => {
    setConfirmDeleteModal({
      title: 'Excluir Procedimento',
      message: `Deseja excluir o procedimento "${proc.code} - ${proc.name}" da tabela de preços?`,
      onConfirm: () => {
        setProcedures((prev) => prev.filter((p) => p.id !== proc.id));
        queueCloudOps([
          {
            type: 'deleteProcedure',
            label: `Excluir procedimento ${proc.name}`,
            args: [proc.id]
          }
        ]);
        triggerToast('Procedimento removido da tabela.', 'info');
      }
    });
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
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [appointments, selectedDate, selectedDentistFilter]);

  const agendaHours = useMemo(() => {
    const base = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
    const hourSet = new Set(base);
    filteredAppointments.forEach((apt) => {
      const hh = (apt.time || '08:00').slice(0, 2);
      if (/^\d{2}$/.test(hh)) {
        hourSet.add(`${hh}:00`);
      }
    });
    return Array.from(hourSet).sort();
  }, [filteredAppointments]);

  const smartQuickDates = useMemo(() => {
    const unique = Array.from(new Set(appointments.map((a) => a.date).filter(Boolean)));
    const upcoming = unique.filter((d) => d > todayIso).sort();
    const recentPast = unique.filter((d) => d < todayIso).sort().reverse();
    return [...upcoming.slice(0, 8), ...recentPast.slice(0, 4)];
  }, [appointments, todayIso]);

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
    if (!patientListSearch.trim()) return patients;
    return patients.filter((p) => matchesPatientByNameOrCpf(p, patientListSearch));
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
          isSelected ? 'ring-2 ring-[#722637] ring-offset-2 scale-105 shadow-md' : 'hover:scale-105'
        }`}
        title={`Dente ${toothNumber} - ${meta.label}`}
      >
        <span className={`text-[11px] font-bold ${meta.text}`}>{toothNumber}</span>
        {/* Silhueta Anatômica Estilizada do Dente */}
        <svg viewBox="0 0 32 36" className="w-6 h-7 my-1">
          <path
            d="M8 6 C8 3, 24 3, 24 6 C26 11, 25 18, 22 23 L19 32 C18 34, 16 32, 16 27 C16 32, 14 34, 13 32 L10 23 C7 18, 6 11, 8 6 Z"
            fill={statusKey === 'extraction' ? '#261c1a' : '#ffffff'}
            stroke={statusKey === 'extraction' ? '#f4eaec' : '#6f5039'}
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
                  ? 'fill-[#722637]'
                  : statusKey === 'canal'
                  ? 'fill-amber-500'
                  : statusKey === 'crown'
                  ? 'fill-purple-500'
                  : statusKey === 'implant'
                  ? 'fill-[#6f5039]'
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

  const allNavItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'agenda', label: 'Agenda Inteligente', icon: CalendarIcon },
    { id: 'patients', label: 'Pacientes & Prontuário', icon: Users },
    { id: 'operations', label: 'Papel Timbrado & Docs', icon: ClipboardList },
    { id: 'prices', label: 'Tabela de Preços', icon: Stethoscope },
    { id: 'finance', label: 'Financeiro & Custos', icon: DollarSign },
    { id: 'commissions', label: 'Comissões & Equipe', icon: Percent },
    { id: 'users', label: 'Usuários & Acessos', icon: UserPlus },
    { id: 'lgpd', label: 'LGPD & Privacidade', icon: ShieldCheck }
  ];

  const navItems =
    Array.isArray(authenticatedUser?.modules) && authenticatedUser.modules.length > 0
      ? allNavItems.filter((item) => authenticatedUser.modules.includes(item.id))
      : allNavItems;

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sttudio-rose-gradient p-6">
        <div className="bg-white rounded-2xl border border-[var(--border-hairline)] shadow-md px-8 py-6 flex items-center gap-3 text-sm font-semibold text-[var(--ink-primary)]">
          <RefreshCw className="w-4 h-4 text-[#722637] animate-spin" />
          <span>Verificando sessão segura no banco de dados...</span>
        </div>
      </div>
    );
  }

  if (!authenticatedUser) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row font-sans text-[var(--ink-primary)] bg-sttudio-rose-gradient">
        {/* PAINEL ESQUERDO ESCURO COM GRID TÉCNICO (DESKTOP) */}
        <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] bg-[#1b1312] bg-technical-grid text-[#f4eaec] flex-col justify-between p-10 xl:p-12 border-r border-[#3a2b28] relative overflow-hidden">
          {/* Topo: Avatar oficial + Nome + Versão */}
          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#faf7f7] border border-[#e6cdd0]/40 flex items-center justify-center p-1.5 shadow-sm shrink-0">
                <img
                  src={CLINIC_INFO.avatarUrl}
                  alt={CLINIC_INFO.name}
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="font-display font-bold text-base text-white leading-tight">
                  {CLINIC_INFO.name}
                </p>
                <p className="text-xs text-[#cbb5b8]">{CLINIC_INFO.subtitle}</p>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#e6cdd0] bg-[#261c1a] border border-[#3a2b28] px-2.5 py-1 rounded-lg">
              {SYSTEM_VERSION}
            </span>
          </div>

          {/* Bloco central editorial */}
          <div className="space-y-6 my-auto py-10 relative z-10 max-w-lg">
            <div className="w-9 h-[3px] rounded-full bg-[#e6cdd0]" />
            <div className="space-y-3">
              <h1 className="text-4xl xl:text-[42px] font-display font-bold text-white tracking-tight leading-[1.1]">
                Clínica Odontológica
              </h1>
              <p className="text-sm text-[#cbb5b8] leading-relaxed">
                Ambiente integrado para atendimento clínico com {CLINIC_INFO.dentistName} ({CLINIC_INFO.dentistCro}), prontuário com odontograma digital, orçamentos, assinaturas e emissão de documentos em folha timbrada A4.
              </p>
            </div>

            <div className="pt-6 border-t border-[#3a2b28] grid grid-cols-3 gap-5">
              <div>
                <p className="text-[11px] text-[#9e8487] font-medium">Prontuário</p>
                <p className="text-xs font-bold text-white mt-1">Odontograma & Assinaturas</p>
              </div>
              <div>
                <p className="text-[11px] text-[#9e8487] font-medium">Agenda</p>
                <p className="text-xs font-bold text-white mt-1">WhatsApp & Retornos</p>
              </div>
              <div>
                <p className="text-[11px] text-[#9e8487] font-medium">Documentos</p>
                <p className="text-xs font-bold text-white mt-1">Folha de Rosto A4</p>
              </div>
            </div>
          </div>

          {/* Marca d'água geométrica sutil no canto inferior direito */}
          <div className="pointer-events-none absolute right-10 bottom-20 w-44 h-44 border border-[#e6cdd0]/10 hidden xl:flex items-center justify-center">
            <div className="w-24 h-24 rounded-full border border-[#e6cdd0]/10" />
          </div>

          {/* Rodapé técnico */}
          <div className="pt-5 border-t border-[#3a2b28] flex items-center justify-between text-xs text-[#9e8487] relative z-10">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#e6cdd0]" />
              <span>Sigilo Local · Lei 13.709/2018</span>
            </div>
            <span className="font-mono-tabular text-[11px] text-[#cbb5b8]">
              {CLINIC_INFO.cityState} · {CLINIC_INFO.phone}
            </span>
          </div>
        </aside>

        {/* PAINEL DIREITO ROSÉ COM CARD CENTRAL DE ACESSO */}
        <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 relative">
          {/* Cabeçalho compacto no Mobile com Avatar */}
          <div className="lg:hidden flex items-center justify-between w-full max-w-[430px] mb-5 px-1">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[var(--border-hairline)] p-1.5 shadow-xs flex items-center justify-center">
                <img
                  src={CLINIC_INFO.avatarUrl}
                  alt={CLINIC_INFO.name}
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-[var(--ink-primary)] leading-tight">
                  {CLINIC_INFO.name}
                </h2>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  {CLINIC_INFO.dentistName}
                </p>
              </div>
            </div>
            <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/80 border border-[var(--border-control)] text-[var(--accent-wine)]">
              {SYSTEM_VERSION}
            </span>
          </div>

          <div className="w-full max-w-[430px] bg-white rounded-2xl border border-[var(--border-hairline)] shadow-md p-6 sm:p-9 relative">
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-wine)]">
                  ACESSO RESTRITO
                </span>
                <h2 className="text-2xl sm:text-[26px] font-display font-bold text-[var(--ink-primary)] tracking-tight mt-1 mb-2">
                  Entrar no sistema
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                  Informe seu e-mail e sua senha cadastrados para acessar prontuários, orçamentos, financeiro e agenda da clínica.
                </p>
              </div>
              <div className="hidden sm:flex w-12 h-12 rounded-xl bg-[#faf7f7] border border-[var(--border-hairline)] p-1.5 items-center justify-center shrink-0">
                <img
                  src={CLINIC_INFO.avatarUrl}
                  alt={CLINIC_INFO.name}
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-[13px] font-semibold text-[var(--ink-primary)] mb-1.5">
                  E-mail de acesso
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none">
                    <Mail className="w-4 h-4 text-[var(--ink-muted)]" />
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    autoFocus
                    required
                    value={loginEmail}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="seu@email.com"
                    className={`w-full pl-10 pr-4 py-3 min-h-[46px] rounded-xl border text-[var(--ink-primary)] text-sm font-medium placeholder:text-[var(--ink-muted)] outline-none transition-all ${
                      loginError
                        ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500'
                        : 'border-[var(--border-control)] focus:border-[var(--accent-wine)] focus:ring-2 focus:ring-[#722637]/15'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-[13px] font-semibold text-[var(--ink-primary)] mb-1.5">
                  Senha pessoal
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none">
                    <Lock className="w-4 h-4 text-[var(--ink-muted)]" />
                  </span>
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={64}
                    required
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="Digite sua senha"
                    className={`w-full pl-10 pr-11 py-3 min-h-[46px] rounded-xl border text-[var(--ink-primary)] text-sm font-medium placeholder:text-[var(--ink-muted)] outline-none transition-all ${
                      loginError
                        ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500'
                        : 'border-[var(--border-control)] focus:border-[var(--accent-wine)] focus:ring-2 focus:ring-[#722637]/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-2 p-2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                    title={showLoginPassword ? 'Ocultar senha' : 'Visualizar senha digitada'}
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {loginError && <p className="text-xs text-rose-600 mt-2 font-medium">{loginError}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full mt-2 py-3.5 px-4 min-h-[46px] rounded-xl bg-[#261c1a] hover:bg-[#722637] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs active:scale-[0.99]"
              >
                <Key className="w-4 h-4 text-[#e6cdd0] -rotate-45" />
                <span>{isLoggingIn ? 'Validando acesso...' : 'Entrar no sistema'}</span>
                <ArrowRight className="w-4 h-4 text-[#e6cdd0]" />
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[var(--border-row)] space-y-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] pt-1">
                <span>Autenticação por e-mail e senha</span>
                <span className="font-semibold text-[var(--accent-wine)] tracking-wide">
                  {CLINIC_INFO.name}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-row)] flex justify-center">
              <PWAInstallButton variant="header" className="w-full justify-center" />
            </div>
          </div>

          <p className="mt-5 text-[11px] text-[var(--ink-secondary)] text-center">
            {CLINIC_INFO.address} · {CLINIC_INFO.email}
          </p>
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  const totalPatientsCount = patients.length;
  const todayAptsCount = appointments.filter((a) => a.date === todayIso).length;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col lg:flex-row font-sans">
      {/* TOAST FLUTUANTE */}
      {toast && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border bg-[#261c1a] text-white border-[#6f5039]">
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
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#261c1a] text-[#f4eaec] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 border-r border-[#3a2b28] ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-[#3a2b28] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#faf7f7] border border-[#e6cdd0]/50 p-1 flex items-center justify-center shadow-xs shrink-0">
              <img
                src={CLINIC_INFO.avatarUrl}
                alt={CLINIC_INFO.name}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-display font-bold tracking-tight text-white truncate">
                Sttudio <span className="text-[#e6cdd0]">Sorriso</span>
              </h1>
              <p className="text-[11px] text-[#cbb5b8] font-sans truncate">{CLINIC_INFO.cityState}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-2 rounded-lg text-[#cbb5b8] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* QUICK STATS IN SIDEBAR */}
        <div className="px-4 py-3 bg-[#1b1312]/80 border-b border-[#3a2b28] grid grid-cols-2 gap-2 text-center">
          <div className="p-2 rounded-xl bg-[#261c1a] border border-[#3a2b28]">
            <span className="block text-[10px] text-[#cbb5b8] uppercase tracking-wider font-semibold">Pacientes</span>
            <span className="text-base font-bold text-white font-mono-tabular">{totalPatientsCount}</span>
          </div>
          <div className="p-2 rounded-xl bg-[#261c1a] border border-[#3a2b28]">
            <span className="block text-[10px] text-[#cbb5b8] uppercase tracking-wider font-semibold">Hoje</span>
            <span className="text-base font-bold text-[#e6cdd0] font-mono-tabular">{todayAptsCount} agend.</span>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const href = getRoutePath(item.id, item.id === 'patients' ? selectedPatientId : null);
            return (
              <a
                key={item.id}
                href={href}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#722637] text-white shadow-xs font-semibold'
                    : 'text-[#e2d4d6] hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#f4e4e7]' : 'text-[#cbb5b8]'}`} />
                <span className="truncate">{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#3a2b28] space-y-3">
          {/* PERFIL DO USUÁRIO LOGADO COM LOGOUT */}
          <div className="p-3.5 rounded-xl bg-[#1b1312]/90 border border-[#3a2b28] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#cbb5b8] uppercase font-semibold">Sessão Autenticada</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-[#f4e4e7] font-bold bg-[#722637]/60 px-2 py-0.5 rounded-full border border-[#9e5364]/60 font-mono-tabular">
                <ShieldCheck className="w-3 h-3" /> LGPD
              </span>
            </div>
            <div>
              <p className="text-sm font-display font-bold text-white truncate">{authenticatedUser?.name}</p>
              <p className="text-xs text-[#cbb5b8] truncate">{authenticatedUser?.role}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 min-h-[38px] rounded-lg bg-[#261c1a] hover:bg-[#722637] text-[#e2d4d6] hover:text-white text-xs font-semibold transition-colors border border-[#3a2b28] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Encerrar Sessão
            </button>
          </div>

          <div>
            <PWAInstallButton variant="sidebar" />
          </div>
        </div>
      </aside>

      {/* OVERLAY MOBILE SIDEBAR */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-[#1b1312]/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* CONTEÚDO PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOPBAR GLOBAL */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[var(--border-hairline)] px-3 sm:px-8 py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--border-control)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Buscar paciente (nome ou CPF) ou procedimento..."
                className="w-full pl-9 pr-8 py-2 min-h-[40px] rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-control)] focus:bg-white focus:border-[var(--accent-wine)] focus:ring-1 focus:ring-[#722637]/15 text-sm outline-none transition-all text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* DROPDOWN RESULTADOS DA BUSCA GLOBAL */}
              {globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-[var(--border-hairline)] p-3 z-50 space-y-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-2 mb-1">
                      Pacientes ({globalSearchResults.patients.length})
                    </p>
                    {globalSearchResults.patients.length === 0 ? (
                      <p className="text-xs text-[var(--ink-muted)] px-2 py-1">Nenhum paciente encontrado.</p>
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
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--bg-subtle)] text-left transition-colors cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[var(--ink-primary)]">{pat.name}</p>
                            <p className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                              {pat.phone} • CPF: {pat.cpf}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--accent-amber-ink)]" />
                        </button>
                      ))
                    )}
                  </div>

                  <div className="border-t border-[var(--border-row)] pt-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-2 mb-1">
                      Procedimentos ({globalSearchResults.procedures.length})
                    </p>
                    {globalSearchResults.procedures.length === 0 ? (
                      <p className="text-xs text-[var(--ink-muted)] px-2 py-1">Nenhum procedimento encontrado.</p>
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
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--bg-subtle)] text-left transition-colors cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[var(--ink-primary)]">
                              <span className="text-[var(--accent-amber-ink)] font-mono-tabular mr-1.5">{pr.code}</span>
                              {pr.name}
                            </p>
                            <p className="text-xs text-[var(--ink-muted)]">{pr.specialty}</p>
                          </div>
                          <span className="text-sm font-bold text-[var(--ink-primary)] font-mono-tabular">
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

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#faf7f7] border border-[var(--border-control)] text-[var(--ink-secondary)] text-xs font-semibold font-mono-tabular">
              <CalendarIcon className="w-3.5 h-3.5 text-[var(--accent-wine)]" />
              <span>{formatDateBR(todayIso)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAptId(null);
                setActiveTab('agenda');
                setShowNewAptModal(true);
              }}
              className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 min-h-[40px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#f4e4e7]" />
              <span className="hidden sm:inline">Agendar Consulta</span>
            </button>
          </div>
        </header>

        {/* ÁREA DE CONTEÚDO DAS ABAS */}
        <main className="flex-1 p-3 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'operations' && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-[var(--border-hairline)] bg-white p-8 text-center text-sm text-[var(--ink-secondary)]">
                  Carregando Papel Timbrado & Documentos...
                </div>
              }
            >
              <ClinicOperations
                patients={patients}
                dentists={dentists}
                preselectedPatientId={preselectedDocPatientId}
                remoteTemplates={remoteTemplates}
                remoteClinicName={clinicNameRemote}
                remoteClinicProfile={clinicProfile}
                issuedDocuments={issuedDocuments}
                onSaveRemoteTemplate={(tpl) => {
                  setRemoteTemplates((prev) => {
                    const exists = prev.some((t) => t.id === tpl.id);
                    return exists ? prev.map((t) => (t.id === tpl.id ? tpl : t)) : [...prev, tpl];
                  });
                  queueCloudOps([
                    {
                      type: 'saveDocumentTemplate',
                      label: 'Salvar modelo de documento',
                      args: [tpl]
                    }
                  ]);
                }}
                onDeleteRemoteTemplate={(tplId) => {
                  setRemoteTemplates((prev) => prev.filter((t) => t.id !== tplId));
                  queueCloudOps([
                    {
                      type: 'deleteDocumentTemplate',
                      label: 'Excluir modelo de documento',
                      args: [tplId]
                    }
                  ]);
                }}
                onSaveRemoteClinicName={(nextName) => {
                  setClinicNameRemote(nextName);
                  setClinicProfile((prev) => ({ ...prev, clinicName: nextName }));
                  queueCloudOps([
                    {
                      type: 'saveWorkspaceClinicInfo',
                      label: 'Atualizar nome da clínica',
                      args: [nextName]
                    }
                  ]);
                }}
                onSaveRemoteClinicProfile={(nextProfile) => {
                  setClinicProfile(nextProfile);
                  if (nextProfile?.clinicName) setClinicNameRemote(nextProfile.clinicName);
                  queueCloudOps([
                    {
                      type: 'saveClinicProfile',
                      label: 'Salvar dados institucionais da clínica',
                      args: [nextProfile]
                    }
                  ]);
                }}
                onSaveIssuedDocument={(doc) => {
                  const enrichedDoc = {
                    ...doc,
                    issuedByUserId: authenticatedUser?.id || '',
                    issuedByName: authenticatedUser?.name || doc.dentistName || ''
                  };
                  setIssuedDocuments((prev) => [enrichedDoc, ...prev]);
                  queueCloudOps([
                    {
                      type: 'createIssuedDocument',
                      label: 'Registrar documento emitido',
                      args: [enrichedDoc]
                    }
                  ]);
                }}
                onDeleteIssuedDocument={(docId) => {
                  setIssuedDocuments((prev) => prev.filter((d) => d.id !== docId));
                  queueCloudOps([
                    {
                      type: 'deleteIssuedDocument',
                      label: 'Excluir registro de documento emitido',
                      args: [docId]
                    }
                  ]);
                }}
              />
            </Suspense>
          )}
          {/* ================================================================
              MÓDULO 1: DASHBOARD (VISÃO GERAL)
          ================================================================ */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">Visão Geral da Clínica</h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                    Indicadores financeiros, agenda diária e produtividade da equipe em tempo real. Clique nos cards para abrir os detalhes.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPatientId(null);
                      setNewPatientForm({ name: '', cpf: '', phone: '', birthDate: '1990-01-01', email: '' });
                      setActiveTab('patients');
                      setShowNewPatientModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-white border border-[var(--border-control)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[var(--accent-wine)]" />
                    Novo Paciente
                  </button>
                </div>
              </div>

              {/* KPI CARDS CLICÁVEIS (ABREM TELAS E FILTROS CORRESPONDENTES) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setFinanceSubTab('ledger');
                    setFinanceFilter('income');
                    setActiveTab('finance');
                  }}
                  className="text-left bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs hover:border-[#722637] hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] group-hover:text-[#722637] transition-colors">
                      Faturamento Recebido
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60 flex items-center justify-center">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-display font-bold text-[var(--ink-primary)] font-mono-tabular mt-3">
                    {formatBRL(financialMetrics.paidIncomes)}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] font-mono-tabular mt-1 flex items-center justify-between">
                    <span>+ {formatBRL(financialMetrics.pendingIncomes)} a receber</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#722637] transition-opacity" />
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFinanceSubTab('ledger');
                    setFinanceFilter('expense');
                    setActiveTab('finance');
                  }}
                  className="text-left bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs hover:border-[#722637] hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] group-hover:text-[#722637] transition-colors">
                      Despesas & Custos
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/60 flex items-center justify-center">
                      <ArrowDownRight className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-display font-bold text-[var(--ink-primary)] font-mono-tabular mt-3">
                    {formatBRL(financialMetrics.totalExpenses)}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] font-mono-tabular mt-1 flex items-center justify-between">
                    <span>Custo fixo base: {formatBRL(totalMonthlyFixedCosts)}/mês</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#722637] transition-opacity" />
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFinanceSubTab('ledger');
                    setFinanceFilter('all');
                    setActiveTab('finance');
                  }}
                  className="text-left bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs hover:border-[#722637] hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] group-hover:text-[#722637] transition-colors">
                      Saldo Líquido em Caixa
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#f8eff0] text-[var(--accent-wine)] border border-[#e6cdd0] flex items-center justify-center">
                      <DollarSign className="w-5 h-5" />
                    </div>
                  </div>
                  <p
                    className={`text-2xl font-display font-bold font-mono-tabular mt-3 ${
                      financialMetrics.netBalance >= 0 ? 'text-[var(--ink-primary)]' : 'text-rose-600'
                    }`}
                  >
                    {formatBRL(financialMetrics.netBalance)}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 font-mono-tabular flex items-center justify-between">
                    <span>Competência Dezembro/2026</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#722637] transition-opacity" />
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const patWithOpenBudget = patients.find((p) =>
                      (p.budgets || []).some((b) => b.status === 'Em Aberto')
                    );
                    if (patWithOpenBudget) {
                      setSelectedPatientId(patWithOpenBudget.id);
                    }
                    setPatientSubTab('budgets');
                    setActiveTab('patients');
                  }}
                  className="text-left bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs hover:border-[#722637] hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] group-hover:text-[#722637] transition-colors">
                      Orçamentos em Aberto
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#f5efe9] text-[#6f5039] border border-[#e0d0c1] flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-2xl font-display font-bold text-[var(--ink-primary)] font-mono-tabular mt-3">
                    {formatBRL(financialMetrics.openBudgetsTotal)}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] mt-1 flex items-center justify-between">
                    <span>Aguardando aprovação do paciente</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[#722637] transition-opacity" />
                  </p>
                </button>
              </div>

              {/* GRID PRINCIPAL DO DASHBOARD */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* AGENDA DE HOJE */}
                <div className="lg:col-span-2 bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs overflow-hidden">
                  <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-between">
                    <div>
                      <h3 className="font-display font-bold text-[var(--ink-primary)]">
                        Agenda de Hoje ({formatDateBR(todayIso)})
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Clique no status para avançar o fluxo de atendimento na recepção
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('agenda')}
                      className="text-xs font-semibold text-[var(--accent-amber-ink)] hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                    >
                      Ver agenda completa <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--border-row)]">
                    {appointments.filter((a) => a.date === todayIso).length === 0 ? (
                      <div className="p-6 text-center space-y-2.5">
                        <p className="text-sm font-medium text-[var(--ink-secondary)]">
                          Nenhum agendamento para hoje ({formatDateBR(todayIso)}).
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('agenda')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f8eff0] text-[#722637] border border-[#e6cdd0] text-xs font-semibold hover:bg-[#f0dde0] cursor-pointer"
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                          Abrir Agenda
                        </button>
                      </div>
                    ) : (
                      appointments
                        .filter((a) => a.date === todayIso)
                        .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
                        .map((apt) => {
                          const dentist = dentists.find((d) => d.id === apt.dentistId);
                          return (
                            <div
                              key={apt.id}
                              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-subtle)] transition-colors"
                            >
                              <div className="flex items-start sm:items-center gap-3.5">
                                <div className="px-3 py-2 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-hairline)] text-[var(--ink-primary)] font-bold font-mono-tabular text-sm text-center min-w-[68px]">
                                  {apt.isAllDay ? 'Dia' : apt.time}
                                </div>
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (apt.patientId) setSelectedPatientId(apt.patientId);
                                      setActiveTab('patients');
                                    }}
                                    className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-amber-ink)] text-left cursor-pointer"
                                  >
                                    {apt.patientName}
                                  </button>
                                  <p className="text-xs text-[var(--ink-muted)]">
                                    {apt.procedureName} •{' '}
                                    <span className="font-medium text-[var(--ink-secondary)]">
                                      {dentist?.name}
                                    </span>
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleAdvanceAppointmentStatus(apt.id)}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-transform active:scale-95 self-start sm:self-center cursor-pointer ${
                                  STATUS_STYLES[apt.status] || STATUS_STYLES.Agendado
                                }`}
                              >
                                {apt.status}
                              </button>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>

                {/* COLUNA DIREITA: ALERTAS DE RETORNO & EQUIPE */}
                <div className="space-y-6">
                  {/* PRODUTIVIDADE DA EQUIPE */}
                  <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--border-row)]">
                      <h3 className="font-display font-bold text-[var(--ink-primary)]">Produção da Equipe (Dez/26)</h3>
                      <Award className="w-5 h-5 text-[var(--accent-amber)]" />
                    </div>
                    <div className="space-y-3">
                      {commissionsByDentist.map((item) => (
                        <div
                          key={item.dentist.id}
                          className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[var(--ink-primary)]">
                              {item.dentist.name}
                            </span>
                            <span className="text-xs font-bold text-[var(--ink-primary)] font-mono-tabular">
                              {formatBRL(item.totalProduction)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] mt-1 font-mono-tabular">
                            <span>Comissão ({item.dentist.commissionRate}%)</span>
                            <span className="font-semibold text-[var(--accent-amber-ink)]">
                              {formatBRL(item.totalCommission)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ALERTAS DE RETORNO PREVENTIVO */}
                  <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--border-row)]">
                      <h3 className="font-display font-bold text-[var(--ink-primary)]">Retornos Preventivos</h3>
                      <Clock className="w-5 h-5 text-[var(--accent-amber)]" />
                    </div>
                    {patients.map((pat) => (
                      <div
                        key={pat.id}
                        className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-hairline)] hover:border-[var(--border-control)] bg-white transition-colors"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[var(--ink-primary)]">{pat.name}</p>
                          <p className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                            Próximo retorno: {formatDateBR(pat.nextReturn)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            triggerToast(`Lembrete de retorno enviado via WhatsApp para ${pat.name}!`)
                          }
                          className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/60 transition-colors cursor-pointer"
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
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)]">Agenda Inteligente</h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                    Controle de horários por profissional, reagendamento rápido e confirmação via WhatsApp.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl bg-white border border-[var(--border-control)] text-sm font-medium text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                  />

                  <select
                    value={selectedDentistFilter}
                    onChange={(e) => setSelectedDentistFilter(e.target.value)}
                    className="px-3.5 py-2 min-h-[42px] rounded-xl bg-white border border-[var(--border-control)] text-sm font-medium text-[var(--ink-primary)] outline-none focus:border-[#722637]"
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
                    onClick={handleSyncGoogleCalendar}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-white border border-[#722637] text-[#722637] hover:bg-[#f4eaec] text-sm font-semibold shadow-xs cursor-pointer"
                    title="Importar eventos do Google Calendar"
                  >
                    <CalendarIcon className="w-4 h-4 text-[#722637]" />
                    Sincronizar Google Agenda
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingAptId(null);
                      setNewAptForm({
                        patientId: patients[0]?.id || '',
                        dentistId: dentists[0]?.id || 'dent-1',
                        procedureId: procedures[0]?.id || 'proc-1',
                        date: selectedDate || todayIso,
                        time: '11:00',
                        notes: ''
                      });
                      setShowNewAptModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold shadow-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Novo Agendamento
                  </button>
                </div>
              </div>

              {/* NAVEGAÇÃO RÁPIDA DE DATAS & DIAS COM AGENDAMENTOS */}
              <div className="bg-white p-4 rounded-xl border border-[var(--border-hairline)] shadow-2xs space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, -1))}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                    title="Dia anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayIso)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border transition-all cursor-pointer font-mono-tabular ${
                      selectedDate === todayIso
                        ? 'bg-[#261c1a] text-white border-[#261c1a]'
                        : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    Hoje ({formatDateBR(todayIso).slice(0, 5)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, 1))}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                    title="Próximo dia"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  {smartQuickDates.map((iso) => {
                    const countDay = appointments.filter((a) => a.date === iso).length;
                    const activeDay = selectedDate === iso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedDate(iso)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border transition-all cursor-pointer font-mono-tabular ${
                          activeDay
                            ? 'bg-[#261c1a] text-white border-[#261c1a]'
                            : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        <span>{formatDateBR(iso)}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                            activeDay ? 'bg-[#722637] text-white' : 'bg-[#e6cdd0] text-[#722637]'
                          }`}
                        >
                          {countDay}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BARRA DE LEGENDA DO FLUXO */}
              <div className="bg-white p-4 rounded-xl border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink-muted)] mr-1">Fluxo de Status:</span>
                  {STATUS_FLOW.map((st, idx) => (
                    <React.Fragment key={st}>
                      <span className={`px-2.5 py-1 rounded-full font-semibold border ${STATUS_STYLES[st]}`}>
                        {st}
                      </span>
                      {idx < STATUS_FLOW.length - 1 && (
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <span className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                  {filteredAppointments.length} agendamento(s) em {formatDateBR(selectedDate)}
                </span>
              </div>

              {/* AGENDA INTERATIVA COM DRAG & DROP */}
              <div className="space-y-4">
                <div className="bg-white p-3 rounded-xl border border-[var(--border-hairline)] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDentistFilter('all')}
                    className={`px-4 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      selectedDentistFilter === 'all'
                        ? 'bg-[#722637] text-white shadow-xs'
                        : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)] hover:bg-[#e6cdd0]'
                    }`}
                  >
                    Todas Agendas
                  </button>
                  {dentists.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDentistFilter(d.id)}
                      className={`px-4 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        selectedDentistFilter === d.id
                          ? 'bg-[#722637] text-white shadow-xs'
                          : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)] hover:bg-[#e6cdd0]'
                      }`}
                    >
                      {d.name}
                    </button>
                  ))}
                </div>

                <div className="bg-[#f8eff0] border border-[#e6cdd0] rounded-xl p-3.5 text-xs text-[#261c1a] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    <strong className="text-[#722637]">Agenda Interativa:</strong> Arraste os blocos de horário para qualquer linha de hora abaixo para reagendar instantaneamente.
                  </span>
                  <span className="font-semibold font-mono-tabular text-[#722637]">{formatDateBR(selectedDate)}</span>
                </div>

                <div className="bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs overflow-hidden">
                  <div className="divide-y divide-[var(--border-row)]">
                    {agendaHours.map((hour) => {
                      const hourPrefix = hour.slice(0, 2);
                      const hourApts = filteredAppointments.filter(
                        (a) => (a.time || '08:00').slice(0, 2) === hourPrefix
                      );

                      return (
                        <div
                          key={hour}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const aptId = e.dataTransfer.getData('text/plain');
                            if (aptId) handleRescheduleAppointment(aptId, hour);
                          }}
                          className="flex items-stretch min-h-[76px] hover:bg-[var(--bg-subtle)] transition-colors group"
                        >
                          <div className="w-16 sm:w-24 shrink-0 p-2 sm:p-3 bg-[var(--bg-subtle)] border-r border-[var(--border-hairline)] flex items-center justify-center font-mono-tabular text-xs font-bold text-[var(--ink-muted)]">
                            {hour}
                          </div>

                          <div className="flex-1 min-w-0 p-2 flex flex-wrap items-center gap-3">
                            {hourApts.length === 0 ? (
                              <span className="text-xs text-[var(--ink-muted)] italic">
                                Sem agendamentos neste horário...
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
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#dcc8cc] shadow-xs hover:shadow-md cursor-grab active:cursor-grabbing transition-all w-full sm:w-auto sm:min-w-[300px] sm:max-w-md"
                                  >
                                    <div className="space-y-0.5 min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold font-mono-tabular px-2 py-0.5 rounded bg-[#f8eff0] text-[#722637]">
                                          {apt.isAllDay ? 'Dia inteiro' : `${apt.time} (${apt.duration}m)`}
                                        </span>
                                        <span className="text-xs font-bold text-[var(--ink-primary)] truncate">
                                          {apt.patientName}
                                        </span>
                                      </div>
                                      <p className="text-xs text-[var(--ink-secondary)] font-medium truncate">
                                        {apt.procedureName}
                                      </p>
                                      <p className="text-[11px] text-[#6f5039] font-semibold truncate">
                                        {dentist?.name || CLINIC_INFO.dentistName}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleAdvanceAppointmentStatus(apt.id)}
                                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${STATUS_STYLES[apt.status] || STATUS_STYLES.Agendado}`}
                                        title="Alterar status"
                                      >
                                        {apt.status}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sendAutomatedWhatsAppReminder(apt, pat, dentist);
                                          triggerToast(`Lembrete automático preparado no WhatsApp para ${apt.patientName}!`);
                                        }}
                                        className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/70 cursor-pointer"
                                        title="Enviar lembrete automático via WhatsApp"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAptId(apt.id);
                                          setNewAptForm({
                                            patientId: apt.patientId || patients[0]?.id || '',
                                            dentistId: apt.dentistId || dentists[0]?.id || 'dent-1',
                                            procedureId: apt.procedureId || procedures[0]?.id || 'proc-1',
                                            date: apt.date || selectedDate,
                                            time: apt.time || '11:00',
                                            notes: apt.notes || ''
                                          });
                                          setShowNewAptModal(true);
                                        }}
                                        className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[#722637] hover:bg-[#f8eff0] border border-[var(--border-control)] cursor-pointer"
                                        title="Editar agendamento"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAppointment(apt)}
                                        className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200/70 cursor-pointer"
                                        title="Excluir agendamento"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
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
              <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs flex flex-col overflow-hidden h-fit">
                <div className="p-4 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-[var(--ink-primary)]">Pacientes ({patients.length})</h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          exportToCSV(
                            'pacientes_sttudio.csv',
                            patients.map((p) => [p.name, p.cpf, p.phone, p.birthDate, p.email, p.lastVisit]),
                            ['Nome', 'CPF', 'Telefone', 'Data Nascimento', 'E-mail', 'Última Visita']
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                        title="Exportar lista de pacientes em CSV"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPatientId(null);
                          setNewPatientForm({ name: '', cpf: '', phone: '', birthDate: '1990-01-01', email: '' });
                          setShowNewPatientModal(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-[#f4e4e7]" />
                        Novo
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={patientListSearch}
                      onChange={(e) => setPatientListSearch(e.target.value)}
                      placeholder="Pesquisar nome ou CPF..."
                      className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-xl bg-white border border-[var(--border-control)] text-xs text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-row)] max-h-[280px] lg:max-h-[620px] overflow-y-auto">
                  {filteredPatientsList.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                      Nenhum paciente cadastrado ou encontrado.
                    </div>
                  ) : (
                    filteredPatientsList.map((pat) => {
                      const isSelected = pat.id === selectedPatient?.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => setSelectedPatientId(pat.id)}
                          className={`w-full p-4 text-left transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                            isSelected ? 'bg-[#f8eff0] ring-1 ring-inset ring-[#722637]/30' : 'hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className={`font-semibold text-sm truncate ${isSelected ? 'text-[#722637]' : 'text-[var(--ink-primary)]'}`}>
                              {pat.name}
                            </p>
                            <p className="text-xs text-[var(--ink-muted)] font-mono-tabular mt-0.5 truncate">
                              {pat.phone}
                              {pat.cpf ? ` • CPF: ${pat.cpf}` : ''}
                            </p>
                            {pat.alerts?.length > 0 && (
                              <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                {pat.alerts.length} alerta(s)
                              </span>
                            )}
                          </div>
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 mt-1 ${
                              isSelected ? 'text-[#722637]' : 'text-[#dcc8cc]'
                            }`}
                          />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* PRONTUÁRIO COMPLETO DO PACIENTE SELECIONADO */}
              {!selectedPatient ? (
                <div className="lg:col-span-8 xl:col-span-9 bg-white rounded-xl border border-[var(--border-hairline)] p-8 text-center space-y-3 h-fit">
                  <Users className="w-10 h-10 mx-auto text-[#cbb5b8]" />
                  <h3 className="font-display font-bold text-base text-[var(--ink-primary)]">Nenhum paciente selecionado</h3>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Cadastre um novo paciente ao lado para abrir o odontograma, orçamentos, assinaturas e evolução clínica.
                  </p>
                </div>
              ) : (
                <div className="lg:col-span-8 xl:col-span-9 space-y-5">
                  {/* CABEÇALHO DO PACIENTE */}
                  <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#261c1a] text-[#e6cdd0] border border-[#6f5039] font-display font-bold text-lg sm:text-xl flex items-center justify-center shrink-0">
                          {selectedPatient.name
                            .split(' ')
                            .slice(0, 2)
                            .map((n) => n[0])
                            .join('')}
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-lg sm:text-xl font-display font-bold text-[var(--ink-primary)] truncate">{selectedPatient.name}</h2>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)] font-mono-tabular mt-1">
                            <span>CPF: {selectedPatient.cpf}</span>
                            <span>Tel: {selectedPatient.phone}</span>
                            <span>Nasc: {formatDateBR(selectedPatient.birthDate)}</span>
                            <span>Última visita: {formatDateBR(selectedPatient.lastVisit)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPatientId(selectedPatient.id);
                            setNewPatientForm({
                              name: selectedPatient.name || '',
                              cpf: selectedPatient.cpf || '',
                              phone: selectedPatient.phone || '',
                              birthDate: selectedPatient.birthDate || '1990-01-01',
                              email: selectedPatient.email || ''
                            });
                            setShowNewPatientModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold transition-colors cursor-pointer"
                          title="Editar cadastro do paciente"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#722637]" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePatient(selectedPatient.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                          title="Excluir prontuário do paciente"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreselectedDocPatientId(selectedPatient.id);
                            setActiveTab('operations');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#e6cdd0] bg-[#f8eff0] hover:bg-[#efdde0] text-[#722637] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Papel Timbrado / Receita
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAptId(null);
                            setNewAptForm((prev) => ({ ...prev, patientId: selectedPatient.id }));
                            setActiveTab('agenda');
                            setShowNewAptModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                        >
                          <CalendarIcon className="w-3.5 h-3.5 text-[#f4e4e7]" />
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

                    {/* SUB-ABAS DO PRONTUÁRIO */}
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border-row)]">
                      {[
                        { id: 'odontogram', label: 'Odontograma', icon: Smile },
                        { id: 'budgets', label: 'Orçamentos', icon: FileText },
                        { id: 'anamnesis', label: 'Anamnese', icon: ClipboardList },
                        { id: 'signatures', label: 'Assinaturas', icon: PenTool },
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
                            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                              active
                                ? 'bg-[#722637] text-white shadow-xs'
                                : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]'
                            }`}
                          >
                            <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#f4e4e7]' : 'text-[var(--ink-muted)]'}`} />
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SUB-ABA 1: ODONTOGRAMA INTERATIVO */}
                  {patientSubTab === 'odontogram' && (
                    <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">
                            Odontograma Digital Permanente (Notação FDI)
                          </h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Clique em qualquer elemento dentário para registrar cáries, restaurações, canais ou implantes.
                          </p>
                        </div>
                        {/* LEGENDA */}
                        <div className="flex flex-wrap gap-1.5">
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
                        <p className="text-center text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Arcada Superior
                        </p>
                        <div className="grid grid-cols-4 sm:grid-cols-8 xl:grid-cols-16 gap-1.5">
                          {UPPER_RIGHT_TEETH.map((t) => renderToothCard(t))}
                          {UPPER_LEFT_TEETH.map((t) => renderToothCard(t))}
                        </div>
                      </div>

                      {/* ARCADA INFERIOR */}
                      <div className="space-y-2 pt-2 border-t border-dashed border-[var(--border-control)]">
                        <div className="grid grid-cols-4 sm:grid-cols-8 xl:grid-cols-16 gap-1.5">
                          {LOWER_RIGHT_TEETH.map((t) => renderToothCard(t))}
                          {LOWER_LEFT_TEETH.map((t) => renderToothCard(t))}
                        </div>
                        <p className="text-center text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Arcada Inferior
                        </p>
                      </div>

                      {/* PAINEL DE EDIÇÃO DO DENTE SELECIONADO */}
                      {selectedTooth ? (
                        <div className="p-4 rounded-xl bg-[#f8eff0] border border-[#d8b4bc] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold text-[var(--ink-primary)]">
                              Elemento Dentário {selectedTooth} Selecionado
                            </p>
                            <p className="text-xs text-[var(--ink-secondary)]">
                              Estado atual:{' '}
                              <span className="font-semibold text-[#722637]">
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
                                className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border transition-all cursor-pointer ${meta.bg} ${meta.border} ${meta.text} hover:opacity-90`}
                              >
                                {meta.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-[var(--bg-subtle)] text-center text-xs text-[var(--ink-muted)]">
                          Selecione um dente acima para alterar sua condição clínica.
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-ABA 2: ORÇAMENTOS & PLANOS DE TRATAMENTO */}
                  {patientSubTab === 'budgets' && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">Orçamentos & Planos de Tratamento</h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Autorize, feche valores negociados e imprima na folha de rosto oficial da clínica.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBudgetId(null);
                            setNewBudgetTitle('');
                            setNewBudgetDentistId(dentists[0]?.id || 'dent-1');
                            setNewBudgetItems([]);
                            setShowNewBudgetModal(true);
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-semibold self-start sm:self-auto cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Novo Orçamento
                        </button>
                      </div>

                      {(selectedPatient.budgets || []).length === 0 ? (
                        <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-10 text-center text-sm text-[var(--ink-muted)]">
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
                              className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-4"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-row)] pb-3">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="font-display font-bold text-[var(--ink-primary)]">{bud.title}</h4>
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
                                    {bud.authorizationSignatureUrl && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                        <FileCheck className="w-3 h-3" /> Autorizado pelo cliente
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                                    Data: {formatDateBR(bud.date)} • Responsável:{' '}
                                    {dentist?.name || CLINIC_INFO.dentistName}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handlePrintBudgetLetterhead(selectedPatient, bud)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5 text-[#722637]" />
                                    Imprimir Orçamento
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSignatureMode('budget');
                                      setSignatureTargetId(bud.id);
                                      setSignatureDraftUrl(bud.authorizationSignatureUrl || null);
                                      setPatientSubTab('signatures');
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#f8eff0] hover:bg-[#e6cdd0] text-[#722637] text-xs font-semibold cursor-pointer"
                                  >
                                    <PenTool className="w-3.5 h-3.5" />
                                    {bud.authorizationSignatureUrl ? 'Ver Assinatura' : 'Assinar Autorização'}
                                  </button>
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
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                      Fechar Orçamento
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
                                      className="px-3 py-2 min-h-[38px] rounded-xl bg-[var(--bg-muted)] hover:bg-rose-50 text-[var(--ink-secondary)] hover:text-rose-700 text-xs font-semibold cursor-pointer"
                                    >
                                      Recusar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBudgetId(bud.id);
                                      setNewBudgetTitle(bud.title || '');
                                      setNewBudgetDentistId(bud.dentistId || dentists[0]?.id || 'dent-1');
                                      setNewBudgetItems(Array.isArray(bud.items) ? bud.items : []);
                                      setShowNewBudgetModal(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[#722637] text-xs font-semibold cursor-pointer"
                                    title="Editar orçamento"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBudget(selectedPatient.id, bud)}
                                    className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                                    title="Excluir orçamento"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Excluir
                                  </button>
                                </div>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="text-[var(--ink-muted)] border-b border-[var(--border-row)]">
                                      <th className="py-2 font-semibold">Procedimento</th>
                                      <th className="py-2 font-semibold">Dente/Região</th>
                                      <th className="py-2 font-semibold text-center">Qtd</th>
                                      <th className="py-2 font-semibold text-right">Unitário</th>
                                      <th className="py-2 font-semibold text-right">Subtotal</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--border-row)]">
                                    {bud.items.map((it) => (
                                      <tr key={it.id}>
                                        <td className="py-2.5 font-medium text-[var(--ink-primary)]">{it.name}</td>
                                        <td className="py-2.5 text-[var(--ink-secondary)]">{it.tooth}</td>
                                        <td className="py-2.5 text-center font-mono-tabular">{it.qty}</td>
                                        <td className="py-2.5 text-right font-mono-tabular">{formatBRL(it.unitPrice)}</td>
                                        <td className="py-2.5 text-right font-semibold font-mono-tabular">
                                          {formatBRL(it.qty * it.unitPrice)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-4 sm:gap-6 pt-3 border-t border-[var(--border-row)] text-sm">
                                <div className="text-[var(--ink-secondary)] font-mono-tabular">
                                  Valor Tabela: <span className="font-semibold">{formatBRL(grossTotal)}</span>
                                </div>
                                {bud.discount > 0 && (
                                  <div className="text-[#6f5039] font-mono-tabular">
                                    Desconto: <span className="font-semibold">-{formatBRL(bud.discount)}</span>
                                  </div>
                                )}
                                <div className="text-base font-bold text-[#722637] font-mono-tabular">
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

                  {/* SUB-ABA 3: ANAMNESE CLÍNICA */}
                  {patientSubTab === 'anamnesis' && (
                    <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 sm:p-6 shadow-2xs space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-row)] pb-4">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">
                            Ficha de Anamnese Clínica
                          </h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            As condições marcadas geram automaticamente alertas vermelhos no topo do prontuário. Para assinaturas de procedimentos e orçamentos, acesse a aba <strong>Assinaturas</strong>.
                          </p>
                        </div>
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
                                : 'bg-[var(--bg-subtle)] border-[var(--border-control)] text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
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
                          <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
                            Alergias (Medicamentos, Látex, Anestésicos)
                          </label>
                          <input
                            type="text"
                            value={anamnesisDraft.allergies || ''}
                            onChange={(e) =>
                              setAnamnesisDraft((prev) => ({ ...prev, allergies: e.target.value }))
                            }
                            placeholder="Ex: Penicilina, Dipirona, Iodo..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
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
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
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
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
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
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
                          Observações Clínicas Gerais & Queixa Principal
                        </label>
                        <textarea
                          rows={3}
                          value={anamnesisDraft.generalNotes || ''}
                          onChange={(e) =>
                            setAnamnesisDraft((prev) => ({ ...prev, generalNotes: e.target.value }))
                          }
                          placeholder="Anotações detalhadas do cirurgião-dentista..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-row)]">
                        <button
                          type="button"
                          onClick={() => setPatientSubTab('signatures')}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#722637] hover:underline cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          Ir para Seção Única de Assinaturas
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveAnamnesis(selectedPatient.id, anamnesisDraft)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold shadow-xs cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          Salvar Ficha Clínica
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SUB-ABA 4: SEÇÃO ÚNICA DE ASSINATURAS DO CLIENTE */}
                  {patientSubTab === 'signatures' && (() => {
                    const evList = selectedPatient.evolutions || [];
                    const budList = selectedPatient.budgets || [];
                    const currentList = signatureMode === 'procedure' ? evList : budList;
                    const activeItem = currentList.find((x) => x.id === signatureTargetId) || currentList[0] || null;
                    const existingSigUrl = activeItem
                      ? signatureMode === 'procedure'
                        ? activeItem.signatureDataUrl
                        : activeItem.authorizationSignatureUrl
                      : null;
                    const effectiveSig = signatureDraftUrl || existingSigUrl || null;

                    return (
                      <div className="space-y-5">
                        <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 sm:p-6 shadow-2xs space-y-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-row)] pb-4">
                            <div>
                              <h3 className="font-display font-bold text-[var(--ink-primary)]">
                                Central Única de Assinaturas do Cliente
                              </h3>
                              <p className="text-xs text-[var(--ink-secondary)]">
                                Confirme com a assinatura digital do paciente a execução de procedimentos realizados e a autorização de orçamentos.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 bg-[var(--bg-muted)] p-1 rounded-xl self-start">
                              <button
                                type="button"
                                onClick={() => {
                                  setSignatureMode('procedure');
                                  const first = evList[0];
                                  setSignatureTargetId(first?.id || '');
                                  setSignatureDraftUrl(first?.signatureDataUrl || null);
                                }}
                                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                  signatureMode === 'procedure'
                                    ? 'bg-[#722637] text-white shadow-2xs'
                                    : 'text-[var(--ink-secondary)]'
                                }`}
                              >
                                Procedimento Executado ({evList.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSignatureMode('budget');
                                  const first = budList[0];
                                  setSignatureTargetId(first?.id || '');
                                  setSignatureDraftUrl(first?.authorizationSignatureUrl || null);
                                }}
                                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                  signatureMode === 'budget'
                                    ? 'bg-[#722637] text-white shadow-2xs'
                                    : 'text-[var(--ink-secondary)]'
                                }`}
                              >
                                Autorização de Orçamento ({budList.length})
                              </button>
                            </div>
                          </div>

                          {currentList.length === 0 ? (
                            <div className="p-6 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-center space-y-2">
                              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                                {signatureMode === 'procedure'
                                  ? 'Nenhum procedimento registrado na Evolução Clínica ainda.'
                                  : 'Nenhum orçamento cadastrado para este paciente ainda.'}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  if (signatureMode === 'procedure') {
                                    setEditingEvolutionId(null);
                                    setShowNewEvolutionModal(true);
                                  } else {
                                    setEditingBudgetId(null);
                                    setNewBudgetTitle('');
                                    setNewBudgetItems([]);
                                    setShowNewBudgetModal(true);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#722637] text-white text-xs font-semibold cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                                {signatureMode === 'procedure' ? 'Registrar Procedimento' : 'Criar Orçamento'}
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div>
                                <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1.5">
                                  {signatureMode === 'procedure'
                                    ? 'Selecione o procedimento executado para confirmar:'
                                    : 'Selecione o orçamento para autorizar:'}
                                </label>
                                <select
                                  value={activeItem?.id || ''}
                                  onChange={(e) => {
                                    const nextId = e.target.value;
                                    setSignatureTargetId(nextId);
                                    const found = currentList.find((x) => x.id === nextId);
                                    setSignatureDraftUrl(
                                      signatureMode === 'procedure'
                                        ? found?.signatureDataUrl || null
                                        : found?.authorizationSignatureUrl || null
                                    );
                                  }}
                                  className="w-full px-3.5 py-2.5 min-h-[42px] rounded-xl border border-[var(--border-control)] bg-white text-sm font-medium text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                                >
                                  {currentList.map((item) => {
                                    const signed =
                                      signatureMode === 'procedure'
                                        ? Boolean(item.signatureDataUrl)
                                        : Boolean(item.authorizationSignatureUrl);
                                    const label =
                                      signatureMode === 'procedure'
                                        ? `${formatDateBR(item.date)} — ${item.procedure} (${item.dentist})`
                                        : `${formatDateBR(item.date)} — ${item.title} (${item.status})`;
                                    return (
                                      <option key={item.id} value={item.id}>
                                        {signed ? '✓ [ASSINADO] ' : '○ [PENDENTE] '}
                                        {label}
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>

                              {activeItem && (
                                <div className="p-4 rounded-xl bg-[#f8eff0] border border-[#e6cdd0] text-xs space-y-1">
                                  <p className="font-bold text-[#722637] uppercase tracking-wider text-[11px]">
                                    {signatureMode === 'procedure'
                                      ? 'Declaração de Execução de Procedimento'
                                      : 'Declaração de Autorização de Orçamento'}
                                  </p>
                                  <p className="text-[var(--ink-primary)] leading-relaxed">
                                    {signatureMode === 'procedure'
                                      ? `Eu, ${selectedPatient.name}, confirmo que o procedimento "${activeItem.procedure}" foi devidamente executado em ${formatDateBR(activeItem.date)} na clínica ${CLINIC_INFO.name}.`
                                      : `Eu, ${selectedPatient.name}, autorizo a realização do plano de tratamento "${activeItem.title}" conforme os valores e condições apresentadas pela clínica ${CLINIC_INFO.name}.`}
                                  </p>
                                </div>
                              )}

                              <div className="space-y-2">
                                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                                  Assinatura Digital do Paciente / Responsável
                                </label>
                                <SignaturePadCanvas
                                  initialDataUrl={effectiveSig}
                                  onSaveSignature={(dataUrl) => setSignatureDraftUrl(dataUrl)}
                                  onClearSignature={() => setSignatureDraftUrl(null)}
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-row)]">
                                {activeItem && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      signatureMode === 'procedure'
                                        ? handlePrintEvolutionLetterhead(selectedPatient, activeItem)
                                        : handlePrintBudgetLetterhead(selectedPatient, activeItem)
                                    }
                                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer"
                                  >
                                    <Printer className="w-4 h-4 text-[#722637]" />
                                    Imprimir com Folha de Rosto
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveItemSignature(
                                      selectedPatient.id,
                                      signatureMode,
                                      activeItem?.id,
                                      effectiveSig
                                    )
                                  }
                                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold shadow-xs cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                  {signatureMode === 'procedure'
                                    ? 'Confirmar Procedimento Executado'
                                    : 'Autorizar Orçamento com Assinatura'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* RESUMO DAS ASSINATURAS REGISTRADAS NO PRONTUÁRIO */}
                        <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs space-y-3">
                          <h4 className="font-display font-bold text-sm text-[var(--ink-primary)]">
                            Registros Assinados deste Paciente
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {evList.map((ev) => (
                              <div key={ev.id} className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[var(--ink-primary)] truncate">{ev.procedure}</p>
                                  <p className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
                                    Execução: {formatDateBR(ev.date)}
                                  </p>
                                </div>
                                {ev.signatureDataUrl ? (
                                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                    Confirmado
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSignatureMode('procedure');
                                      setSignatureTargetId(ev.id);
                                      setSignatureDraftUrl(null);
                                    }}
                                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#f8eff0] text-[#722637] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Assinar
                                  </button>
                                )}
                              </div>
                            ))}
                            {budList.map((bud) => (
                              <div key={bud.id} className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[var(--ink-primary)] truncate">Orçamento: {bud.title}</p>
                                  <p className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
                                    Criado: {formatDateBR(bud.date)} · {bud.status}
                                  </p>
                                </div>
                                {bud.authorizationSignatureUrl ? (
                                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                    Autorizado
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSignatureMode('budget');
                                      setSignatureTargetId(bud.id);
                                      setSignatureDraftUrl(null);
                                    }}
                                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#f8eff0] text-[#722637] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Assinar
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* SUB-ABA 5: TABELA DE PREÇOS PERSONALIZADA DO PACIENTE */}
                  {patientSubTab === 'prices' && (
                    <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-4">
                      <div>
                        <h3 className="font-display font-bold text-[var(--ink-primary)]">
                          Tabela de Valores Personalizada — {selectedPatient.name}
                        </h3>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          Defina valores diferenciados aplicados automaticamente aos orçamentos deste paciente.
                        </p>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm min-w-[540px]">
                          <thead>
                            <tr className="border-b border-[var(--border-hairline)] text-xs uppercase text-[var(--ink-muted)]">
                              <th className="py-3 px-2">Código</th>
                              <th className="py-3 px-2">Procedimento</th>
                              <th className="py-3 px-2 text-right">Preço Padrão</th>
                              <th className="py-3 px-2 text-right">Valor Personalizado (R$)</th>
                              <th className="py-3 px-2 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-row)]">
                            {procedures.map((proc) => {
                              const customVal = selectedPatient.customPrices?.[proc.id];
                              const hasCustom = customVal !== undefined;
                              return (
                                <tr key={proc.id} className="hover:bg-[var(--bg-subtle)]">
                                  <td className="py-3 px-2 font-mono-tabular text-xs text-[var(--ink-muted)]">
                                    {proc.code}
                                  </td>
                                  <td className="py-3 px-2 font-medium text-[var(--ink-primary)]">{proc.name}</td>
                                  <td className="py-3 px-2 text-right text-[var(--ink-secondary)] font-mono-tabular">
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
                                          e.target.value,
                                          false
                                        )
                                      }
                                      onBlur={(e) =>
                                        handleSavePatientCustomPrice(
                                          selectedPatient.id,
                                          proc.id,
                                          e.target.value,
                                          true
                                        )
                                      }
                                      className="w-28 sm:w-32 px-2.5 py-1.5 rounded-lg border border-[var(--border-control)] text-right text-sm font-semibold focus:border-[#722637] outline-none"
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
                                            null,
                                            true
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f8eff0] text-[#722637] text-xs font-semibold hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
                                        title="Clique para voltar ao preço padrão"
                                      >
                                        Personalizado <X className="w-3 h-3" />
                                      </button>
                                    ) : (
                                      <span className="text-xs text-[var(--ink-muted)]">Padrão</span>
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

                  {/* SUB-ABA 6: ANEXOS & EXAMES */}
                  {patientSubTab === 'attachments' && (
                    <div className="space-y-4">
                      <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-4">
                        <h3 className="font-display font-bold text-[var(--ink-primary)]">
                          Upload de Radiografias, Fotos Clínicas e Exames
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <select
                            value={attachmentCategoryInput}
                            onChange={(e) => setAttachmentCategoryInput(e.target.value)}
                            className="px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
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
                            className="px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />

                          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold cursor-pointer transition-colors">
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
                        <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-10 text-center text-sm text-[var(--ink-muted)]">
                          Nenhum exame ou imagem anexada para este paciente.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {selectedPatient.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="bg-white rounded-xl border border-[var(--border-hairline)] overflow-hidden shadow-2xs flex flex-col"
                            >
                              <div className="h-40 bg-[#1b1312] relative flex items-center justify-center overflow-hidden">
                                {att.type?.startsWith('image/') ? (
                                  <img
                                    src={att.url}
                                    alt={att.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <FileText className="w-12 h-12 text-[#cbb5b8]" />
                                )}
                                <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-[#261c1a]/85 text-white text-[11px] font-semibold">
                                  {att.category}
                                </span>
                              </div>
                              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                                <div>
                                  <p className="font-bold text-sm text-[var(--ink-primary)] truncate">
                                    {att.name}
                                  </p>
                                  <p className="text-xs text-[var(--ink-muted)] font-mono-tabular mt-0.5">
                                    {formatDateBR(att.date)} • {att.size}
                                  </p>
                                  <p className="text-xs text-[var(--ink-secondary)] mt-2 line-clamp-2">
                                    {att.notes}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setViewerAttachment(att)}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[var(--bg-muted)] hover:bg-[#f8eff0] text-[var(--ink-primary)] hover:text-[#722637] text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Visualizar Exame
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttachment(selectedPatient.id, att)}
                                    className="px-3 py-2 min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                                    title="Excluir anexo"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-ABA 7: EVOLUÇÃO CLÍNICA */}
                  {patientSubTab === 'evolution' && (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">Histórico de Evolução Clínica</h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Registros cronológicos dos atendimentos realizados (alimentam automaticamente o cálculo de comissões).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvolutionId(null);
                            setNewEvolutionForm({
                              date: todayIso,
                              dentistId: dentists[0]?.id || 'dent-1',
                              procedureId: procedures[0]?.id || 'proc-3',
                              chargedValue: procedures[0]?.price || 260,
                              notes: ''
                            });
                            setShowNewEvolutionModal(true);
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-semibold self-start sm:self-auto cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Registrar Evolução
                        </button>
                      </div>

                      {(selectedPatient.evolutions || []).length === 0 ? (
                        <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-10 text-center text-sm text-[var(--ink-muted)]">
                          Nenhuma evolução clínica registrada até o momento.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {selectedPatient.evolutions.map((ev) => (
                            <div
                              key={ev.id}
                              className="bg-white rounded-xl border border-[var(--border-hairline)] p-4 sm:p-5 shadow-2xs space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2.5 py-1 rounded-lg bg-[#f8eff0] text-[#722637] font-mono-tabular text-xs font-bold">
                                    {formatDateBR(ev.date)}
                                  </span>
                                  <h4 className="font-bold text-sm text-[var(--ink-primary)]">{ev.procedure}</h4>
                                  {ev.signatureDataUrl && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                      <FileCheck className="w-3 h-3" /> Executado & Assinado
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-semibold text-[#6f5039]">{ev.dentist}</span>
                                  {ev.chargedValue > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold font-mono-tabular">
                                      {formatBRL(ev.chargedValue)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{ev.notes}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-row)]">
                                <button
                                  type="button"
                                  onClick={() => handlePrintEvolutionLetterhead(selectedPatient, ev)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5 text-[#722637]" />
                                  Imprimir Comprovante
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSignatureMode('procedure');
                                    setSignatureTargetId(ev.id);
                                    setSignatureDraftUrl(ev.signatureDataUrl || null);
                                    setPatientSubTab('signatures');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-[#f8eff0] hover:bg-[#e6cdd0] text-[#722637] text-xs font-semibold cursor-pointer"
                                >
                                  <PenTool className="w-3.5 h-3.5" />
                                  {ev.signatureDataUrl ? 'Ver Assinatura' : 'Coletar Assinatura'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const matchedProc = procedures.find((p) => p.name === ev.procedure) || procedures[0];
                                    const matchedDent = dentists.find((d) => d.id === ev.dentistId || d.name === ev.dentist) || dentists[0];
                                    setEditingEvolutionId(ev.id);
                                    setNewEvolutionForm({
                                      date: ev.date || todayIso,
                                      dentistId: matchedDent?.id || 'dent-1',
                                      procedureId: matchedProc?.id || 'proc-3',
                                      chargedValue: ev.chargedValue ?? matchedProc?.price ?? 0,
                                      notes: ev.notes || ''
                                    });
                                    setShowNewEvolutionModal(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[#722637] text-xs font-semibold cursor-pointer"
                                  title="Editar evolução clínica"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEvolution(selectedPatient.id, ev)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                                  title="Excluir evolução clínica"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Excluir
                                </button>
                              </div>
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
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
                    Tabela de Preços & Procedimentos
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold shadow-sm self-start cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Novo Procedimento
                </button>
              </div>

              {/* FILTROS DA TABELA */}
              <div className="bg-white p-4 rounded-xl border border-[var(--border-hairline)] flex flex-col sm:flex-row gap-3 shadow-2xs">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={procedureSearch}
                    onChange={(e) => setProcedureSearch(e.target.value)}
                    placeholder="Buscar por código, procedimento ou especialidade..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-sm text-[var(--ink-primary)] outline-none focus:bg-white focus:border-[#722637]"
                  />
                </div>
                <select
                  value={specialtyFilter}
                  onChange={(e) => setSpecialtyFilter(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                >
                  {specialties.map((sp) => (
                    <option key={sp} value={sp}>
                      Especialidade: {sp}
                    </option>
                  ))}
                </select>
              </div>

              {/* TABELA DE PROCEDIMENTOS */}
              <div className="bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      <tr>
                        <th className="py-3.5 px-4">Código</th>
                        <th className="py-3.5 px-4">Procedimento Odontológico</th>
                        <th className="py-3.5 px-4">Especialidade</th>
                        <th className="py-3.5 px-4 text-center">Duração</th>
                        <th className="py-3.5 px-4 text-right">Valor Padrão</th>
                        <th className="py-3.5 px-4 text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-row)]">
                      {filteredProcedures.map((proc) => {
                        const isEditing = editingPriceId === proc.id;
                        return (
                          <tr key={proc.id} className="hover:bg-[var(--bg-subtle)] transition-colors">
                            <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-[#722637]">
                              {proc.code}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-[var(--ink-primary)]">{proc.name}</td>
                            <td className="py-3.5 px-4">
                              <span className="px-2.5 py-1 rounded-lg bg-[#f8eff0] text-[#6f5039] text-xs font-medium whitespace-nowrap">
                                {proc.specialty}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center text-xs text-[var(--ink-muted)] font-mono-tabular whitespace-nowrap">
                              {proc.duration} min
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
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
                                    className="w-28 px-2.5 py-1 rounded-lg border border-[#722637] text-right font-bold font-mono-tabular text-[var(--ink-primary)] outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlinePrice(proc.id)}
                                    className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPriceId(null)}
                                    className="p-1.5 rounded-lg bg-[var(--bg-muted)] text-[var(--ink-secondary)] cursor-pointer"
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
                                  className="font-bold font-mono-tabular text-emerald-700 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                  title="Clique para editar preço rapidamente"
                                >
                                  {formatBRL(proc.price)}
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProcedureModal({ ...proc, isNew: false })
                                }
                                className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[#722637] hover:bg-[#f8eff0] transition-colors cursor-pointer mr-1"
                                title="Editar procedimento"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProcedure(proc)}
                                className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Excluir procedimento"
                              >
                                <Trash2 className="w-4 h-4" />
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
                  <h2 className="text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
                    Financeiro, Custos Fixos & Previsão
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    Fluxo de caixa detalhado, lançamento automático de custos fixos e simulação futura.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportToCSV('financeiro_sttudio.csv', filteredTransactions.map(t => [t.date, t.description, t.category, t.type === 'income' ? 'Entrada' : 'Saída', t.amount, t.status, t.method]), ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)', 'Status', 'Método'])}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                    title="Exportar Financeiro para CSV"
                  >
                    <Download className="w-4 h-4" />
                    Exportar CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinanceSubTab('ledger')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      financeSubTab === 'ledger'
                        ? 'bg-[var(--ink-primary)] text-white shadow-xs'
                        : 'bg-white border border-[var(--border-control)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    Fluxo de Caixa
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinanceSubTab('forecast')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      financeSubTab === 'forecast'
                        ? 'bg-[var(--ink-primary)] text-white shadow-xs'
                        : 'bg-white border border-[var(--border-control)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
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
                    <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Entradas Confirmadas
                      </span>
                      <p className="text-2xl font-display font-bold text-emerald-700 font-mono-tabular mt-2">
                        {formatBRL(financialMetrics.paidIncomes)}
                      </p>
                    </div>
                    <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Saídas & Despesas
                      </span>
                      <p className="text-2xl font-display font-bold text-rose-700 font-mono-tabular mt-2">
                        {formatBRL(financialMetrics.totalExpenses)}
                      </p>
                    </div>
                    <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Saldo Líquido Atual
                      </span>
                      <p
                        className={`text-2xl font-display font-bold font-mono-tabular mt-2 ${
                          financialMetrics.netBalance >= 0 ? 'text-[var(--ink-primary)]' : 'text-rose-600'
                        }`}
                      >
                        {formatBRL(financialMetrics.netBalance)}
                      </p>
                    </div>
                  </div>

                  {/* BARRA DE AÇÕES & FILTROS */}
                  <div className="bg-white p-4 rounded-xl border border-[var(--border-hairline)] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                            financeFilter === f.id
                              ? 'bg-[var(--ink-primary)] text-white shadow-xs'
                              : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]'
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-[var(--accent-amber-ink)] border border-amber-200/80 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Lançar Custos Fixos ({formatBRL(totalMonthlyFixedCosts)})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingTransactionId(null);
                          setNewTransactionForm({
                            date: todayIso,
                            description: '',
                            category: 'Atendimento Particular',
                            type: 'income',
                            amount: '',
                            status: 'Pago',
                            method: 'PIX'
                          });
                          setShowNewTransactionModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Novo Lançamento
                      </button>
                    </div>
                  </div>

                  {/* TABELA DE TRANSAÇÕES */}
                  <div className="bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                          <tr>
                            <th className="py-3.5 px-4">Data</th>
                            <th className="py-3.5 px-4">Descrição</th>
                            <th className="py-3.5 px-4">Categoria</th>
                            <th className="py-3.5 px-4">Forma</th>
                            <th className="py-3.5 px-4 text-center">Status</th>
                            <th className="py-3.5 px-4 text-right">Valor</th>
                            <th className="py-3.5 px-4 text-center">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-row)]">
                          {filteredTransactions.map((tr) => (
                            <tr key={tr.id} className="hover:bg-[var(--bg-subtle)] transition-colors">
                              <td className="py-3.5 px-4 text-xs text-[var(--ink-muted)] font-mono-tabular whitespace-nowrap">
                                {formatDateBR(tr.date)}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[var(--ink-primary)]">
                                {tr.description}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-1 rounded-lg bg-[#f8eff0] text-[#6f5039] text-xs font-medium whitespace-nowrap">
                                  {tr.category}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[var(--ink-muted)] whitespace-nowrap">{tr.method}</td>
                              <td className="py-3.5 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextStatus = tr.status === 'Pago' ? 'Pendente' : 'Pago';
                                    setTransactions((prev) =>
                                      prev.map((item) =>
                                        item.id === tr.id ? { ...item, status: nextStatus } : item
                                      )
                                    );
                                    queueCloudOps([
                                      {
                                        type: 'updateTransactionStatus',
                                        label: 'Atualizar status do lançamento',
                                        args: [tr.id, nextStatus]
                                      }
                                    ]);
                                    triggerToast('Status de pagamento atualizado!');
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                                    tr.status === 'Pago'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {tr.status}
                                </button>
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-bold font-mono-tabular whitespace-nowrap ${
                                  tr.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {tr.type === 'income' ? '+' : '-'} {formatBRL(tr.amount)}
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTransactionId(tr.id);
                                    setNewTransactionForm({
                                      date: tr.date || todayIso,
                                      description: tr.description || '',
                                      category: tr.category || 'Atendimento Particular',
                                      type: tr.type || 'income',
                                      amount: String(tr.amount ?? ''),
                                      status: tr.status || 'Pago',
                                      method: tr.method || 'PIX'
                                    });
                                    setShowNewTransactionModal(true);
                                  }}
                                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[#722637] hover:bg-[#f8eff0] transition-colors cursor-pointer mr-1"
                                  title="Editar lançamento"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTransaction(tr)}
                                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Excluir lançamento"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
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
                    <div className="lg:col-span-5 bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-row)]">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">Estrutura de Custos Fixos</h3>
                          <p className="text-xs text-[var(--ink-muted)]">
                            Valores mensais recorrentes da clínica
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold font-mono-tabular">
                          Total: {formatBRL(totalMonthlyFixedCosts)}/mês
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {fixedCosts.map((fc) => (
                          <div
                            key={fc.id}
                            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--ink-primary)] truncate">{fc.name}</p>
                              <p className="text-[11px] text-[var(--ink-muted)]">{fc.category}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                step="10"
                                value={fc.amount}
                                onChange={(e) =>
                                  handleUpdateFixedCostAmount(fc.id, e.target.value, false)
                                }
                                onBlur={(e) =>
                                  handleUpdateFixedCostAmount(fc.id, e.target.value, true)
                                }
                                className="w-24 sm:w-28 px-2.5 py-1.5 rounded-lg border border-[var(--border-control)] bg-white text-right text-sm font-bold font-mono-tabular text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                              />
                              <button
                                type="button"
                                onClick={() => handleDeleteFixedCost(fc.id)}
                                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* ADICIONAR NOVO CUSTO FIXO */}
                      <form onSubmit={handleAddFixedCost} className="pt-3 border-t border-[var(--border-row)] space-y-2">
                        <p className="text-xs font-bold text-[var(--ink-secondary)]">Adicionar Custo Fixo</p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newFixedCostForm.name}
                            onChange={(e) =>
                              setNewFixedCostForm((p) => ({ ...p, name: e.target.value }))
                            }
                            placeholder="Ex: Software / Contabilidade"
                            className="flex-1 px-3 py-2 rounded-xl border border-[var(--border-control)] text-xs outline-none focus:border-[#722637]"
                          />
                          <div className="flex gap-2">
                            <input
                              type="number"
                              value={newFixedCostForm.amount}
                              onChange={(e) =>
                                setNewFixedCostForm((p) => ({ ...p, amount: e.target.value }))
                              }
                              placeholder="Valor R$"
                              className="flex-1 sm:w-24 px-3 py-2 rounded-xl border border-[var(--border-control)] text-xs text-right font-mono-tabular outline-none focus:border-[#722637]"
                            />
                            <button
                              type="submit"
                              className="px-3.5 py-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </form>
                    </div>

                    {/* SIMULADOR DE PROJEÇÃO FUTURA */}
                    <div className="lg:col-span-7 bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display font-bold text-[var(--ink-primary)]">
                            Simulador de Projeção Financeira
                          </h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Projeção de custos totais vs. receita recorrente para os próximos meses
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 bg-[var(--bg-subtle)] p-1 rounded-xl border border-[var(--border-hairline)] self-start">
                          {[3, 6, 12].map((mCount) => (
                            <button
                              key={mCount}
                              type="button"
                              onClick={() => setForecastMonthsCount(mCount)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                forecastMonthsCount === mCount
                                  ? 'bg-[#722637] text-white shadow-2xs'
                                  : 'text-[var(--ink-secondary)]'
                              }`}
                            >
                              {mCount} meses
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                        <div>
                          <label className="block text-xs font-bold text-[var(--ink-primary)] mb-1">
                            Estimativa Mensal de Materiais / Dental (R$)
                          </label>
                          <input
                            type="number"
                            value={estimatedMonthlyMaterials}
                            onChange={(e) => setEstimatedMonthlyMaterials(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[var(--border-control)] bg-white text-sm font-bold font-mono-tabular text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                          />
                        </div>
                        <div className="flex flex-col justify-center">
                          <span className="text-xs text-[var(--ink-secondary)]">
                            Média Mensal de Comissões Calculada:
                          </span>
                          <span className="text-lg font-display font-bold font-mono-tabular text-[#722637] mt-0.5">
                            {formatBRL(
                              commissionsByDentist.reduce((s, c) => s + c.totalCommission, 0)
                            )}{' '}
                            / mês
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-xs">
                          <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[var(--ink-muted)] uppercase">
                            <tr>
                              <th className="py-3 px-3">Mês</th>
                              <th className="py-3 px-3 text-right">Custos Fixos</th>
                              <th className="py-3 px-3 text-right">Materiais + Comissões</th>
                              <th className="py-3 px-3 text-right">Custo Total Est.</th>
                              <th className="py-3 px-3 text-right">Saldo Projetado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-row)]">
                            {forecastRows.map((row) => (
                              <tr key={row.key} className="hover:bg-[var(--bg-subtle)]">
                                <td className="py-3 px-3 font-bold text-[var(--ink-primary)]">{row.label}</td>
                                <td className="py-3 px-3 text-right font-mono-tabular text-[var(--ink-secondary)]">
                                  {formatBRL(row.fixedCosts)}
                                </td>
                                <td className="py-3 px-3 text-right font-mono-tabular text-[var(--ink-secondary)]">
                                  {formatBRL(row.materialsEst + row.commissionsEst)}
                                </td>
                                <td className="py-3 px-3 text-right font-semibold font-mono-tabular text-rose-600">
                                  {formatBRL(row.totalEstimatedCosts)}
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-bold font-mono-tabular ${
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
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
                    Comissões & Produtividade da Equipe
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                    Cálculo automático sobre atendimentos clínicos e orçamentos fechados no mês de competência.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfessionalId(null);
                      setProfessionalForm({ name: '', cro: '', specialty: 'Clínica Geral', commissionRate: 40 });
                      setShowProfessionalModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Novo Profissional
                  </button>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-[var(--ink-secondary)]">Competência:</label>
                    <input
                      type="month"
                      value={commissionMonth}
                      onChange={(e) => setCommissionMonth(e.target.value)}
                      className="px-3.5 py-2 rounded-xl bg-white border border-[var(--border-control)] text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                    />
                  </div>
                </div>
              </div>

              {/* CARDS DOS DENTISTAS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {commissionsByDentist.map((item) => (
                  <div
                    key={item.dentist.id}
                    className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 shadow-2xs flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base text-[var(--ink-primary)] truncate">
                            {item.dentist.name}
                          </h3>
                          <p className="text-xs text-[var(--ink-muted)]">
                            {item.dentist.cro} • {item.dentist.specialty}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProfessionalId(item.dentist.id);
                              setProfessionalForm({
                                name: item.dentist.name,
                                cro: item.dentist.cro,
                                specialty: item.dentist.specialty,
                                commissionRate: item.dentist.commissionRate
                              });
                              setShowProfessionalModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-muted)] text-[var(--ink-secondary)] transition-colors cursor-pointer"
                            title="Editar profissional"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (dentists.length <= 1) {
                                triggerToast('A clínica deve manter ao menos um profissional cadastrado.', 'error');
                                return;
                              }
                              setConfirmDeleteModal({
                                title: 'Excluir Profissional',
                                message: `Deseja excluir o profissional "${item.dentist.name}"?`,
                                onConfirm: () => {
                                  setDentists((prev) => prev.filter((d) => d.id !== item.dentist.id));
                                  queueCloudOps([
                                    {
                                      type: 'deleteDentist',
                                      label: 'Excluir profissional',
                                      args: [item.dentist.id]
                                    }
                                  ]);
                                  triggerToast('Profissional removido com sucesso.', 'info');
                                }
                              });
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                            title="Excluir profissional"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 py-1 rounded-xl bg-[#f8eff0] text-[#722637] text-xs font-bold font-mono-tabular ml-1">
                            {item.dentist.commissionRate}%
                          </span>
                        </div>
                      </div>

                      {/* AJUSTE DE PERCENTUAL */}
                      <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                          Percentual de Repasse (%):
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.dentist.commissionRate}
                          onChange={(e) =>
                            handleUpdateDentistRate(item.dentist.id, e.target.value, false)
                          }
                          onBlur={(e) =>
                            handleUpdateDentistRate(item.dentist.id, e.target.value, true)
                          }
                          className="w-20 px-2.5 py-1 rounded-lg border border-[var(--border-control)] bg-white text-right text-sm font-bold font-mono-tabular text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                        />
                      </div>

                      {/* RESUMO DE VALORES */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-[var(--bg-subtle)]">
                          <span className="text-[11px] text-[var(--ink-muted)] block">Produção Bruta</span>
                          <span className="text-sm font-bold font-mono-tabular text-[var(--ink-primary)]">
                            {formatBRL(item.totalProduction)}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50">
                          <span className="text-[11px] text-emerald-700 block">Comissão a Pagar</span>
                          <span className="text-sm font-bold font-mono-tabular text-emerald-800">
                            {formatBRL(item.totalCommission)}
                          </span>
                        </div>
                      </div>

                      {/* DETALHAMENTO DOS PROCEDIMENTOS DO MÊS */}
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Detalhamento ({item.details.length})
                        </p>
                        {item.details.length === 0 ? (
                          <p className="text-xs text-[var(--ink-muted)] py-2">
                            Nenhuma produção registrada nesta competência.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                            {item.details.map((det) => (
                              <div
                                key={det.id}
                                className="p-2.5 rounded-xl border border-[var(--border-hairline)] text-xs flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-[var(--ink-primary)] truncate">
                                    {det.patientName}
                                  </p>
                                  <p className="text-[11px] text-[var(--ink-muted)] truncate">
                                    {det.description}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-bold font-mono-tabular text-[#722637]">
                                    {formatBRL(det.commissionAmount)}
                                  </p>
                                  <p className="text-[10px] font-mono-tabular text-[var(--ink-muted)]">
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
                    <div className="pt-3 border-t border-[var(--border-row)]">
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
                          className="w-full py-2.5 px-4 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] disabled:bg-[var(--bg-muted)] disabled:text-[var(--ink-muted)] text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
                    Gerenciamento de Usuários e Permissões
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                    Cadastre colaboradores com e-mail e senha de acesso, defina permissões e atualize senhas no banco de dados.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 self-start">
                  <button
                    type="button"
                    onClick={() => openPasswordModal()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-white border border-[var(--border-control)] hover:border-[#722637] text-[var(--ink-primary)] hover:text-[#722637] text-sm font-semibold shadow-2xs cursor-pointer transition-colors"
                  >
                    <Key className="w-4 h-4" />
                    Trocar Senha
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(null);
                      setUserModalError('');
                      setShowUserModalCode(false);
                      setNewUserForm({
                        name: '',
                        email: '',
                        password: '',
                        role: 'Dentista / Médico',
                        modules: ['dashboard', 'agenda', 'patients']
                      });
                      setShowNewUserModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold shadow-sm cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    Novo Usuário
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[var(--border-hairline)] shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-wider bg-[var(--bg-subtle)]">
                        <th className="p-4">Colaborador / E-mail</th>
                        <th className="p-4">Função / Perfil</th>
                        <th className="p-4">Credencial de Acesso</th>
                        <th className="p-4">Módulos com Acesso Autorizado</th>
                        <th className="p-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-row)] text-sm">
                      {users.map((usr) => {
                        const hasPassword = Boolean(usr.hasPassword);
                        const isProtectedAdmin = usr.id === 'usr-admin' || usr.id === 'usr-1';
                        const isCurrentOperator = Boolean(
                          authenticatedUser &&
                            (authenticatedUser.id === usr.id ||
                              (!authenticatedUser.id && authenticatedUser.name === usr.name))
                        );
                        const accessRecord = accessCodes.find((ac) => ac.userId === usr.id);
                        const isCodeActive = accessRecord ? accessRecord.active !== false : true;
                        let lastUsedLabel = '';
                        if (accessRecord?.lastUsedAt || usr.lastUsedAt) {
                          try {
                            lastUsedLabel = new Date(
                              accessRecord?.lastUsedAt || usr.lastUsedAt
                            ).toLocaleString('pt-BR', {
                              dateStyle: 'short',
                              timeStyle: 'short'
                            });
                          } catch {}
                        }
                        return (
                          <tr key={usr.id} className="hover:bg-[var(--bg-subtle)]">
                            <td className="p-4 font-semibold text-[var(--ink-primary)]">
                              <div className="flex items-center gap-2">
                                <span>{usr.name}</span>
                                {isCurrentOperator && (
                                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Você
                                  </span>
                                )}
                              </div>
                              {usr.email && (
                                <p className="text-xs font-normal text-[var(--ink-muted)] mt-0.5">
                                  {usr.email}
                                </p>
                              )}
                            </td>
                            <td className="p-4">
                              <span className="px-2.5 py-1 rounded-full bg-[#f8eff0] text-[#722637] text-xs font-bold whitespace-nowrap">
                                {usr.role}
                              </span>
                            </td>
                            <td className="p-4 whitespace-nowrap">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                      !isCodeActive
                                        ? 'text-rose-700'
                                        : hasPassword
                                          ? 'text-emerald-700'
                                          : 'text-amber-700'
                                    }`}
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                    {!isCodeActive
                                      ? 'Acesso bloqueado'
                                      : hasPassword
                                        ? 'Senha cadastrada no banco'
                                        : 'Sem senha'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openPasswordModal(usr.id)}
                                    className="text-xs font-bold text-[#722637] hover:underline cursor-pointer"
                                  >
                                    {hasPassword ? 'Trocar senha' : 'Definir senha'}
                                  </button>
                                  {!isProtectedAdmin && !isCurrentOperator && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAccessCodeActive(usr)}
                                      className={`text-[11px] font-bold px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                                        isCodeActive
                                          ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                          : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                      }`}
                                    >
                                      {isCodeActive ? 'Bloquear' : 'Ativar'}
                                    </button>
                                  )}
                                </div>
                                {lastUsedLabel && (
                                  <p className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
                                    Último acesso: {lastUsedLabel}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="p-4">
                              <div className="flex flex-wrap gap-1.5">
                                {(usr.modules || []).map((mod) => (
                                  <span key={mod} className="px-2 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-[11px] font-medium">
                                    {mod === 'dashboard'
                                      ? 'Dashboard'
                                      : mod === 'agenda'
                                        ? 'Agenda'
                                        : mod === 'patients'
                                          ? 'Pacientes'
                                          : mod === 'prices'
                                            ? 'Preços'
                                            : mod === 'finance'
                                              ? 'Financeiro'
                                              : mod === 'commissions'
                                                ? 'Comissões'
                                                : mod === 'operations'
                                                  ? 'Papel Timbrado'
                                                  : mod === 'lgpd'
                                                    ? 'LGPD & Privacidade'
                                                    : 'Usuários'}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openPasswordModal(usr.id)}
                                className="p-2 rounded-lg text-[var(--ink-secondary)] hover:text-[#722637] hover:bg-[#f8eff0] mr-1 cursor-pointer"
                                title="Trocar senha de acesso"
                              >
                                <Key className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUserId(usr.id);
                                  setUserModalError('');
                                  setShowUserModalCode(false);
                                  setNewUserForm({
                                    name: usr.name,
                                    email: usr.email || '',
                                    password: '',
                                    role: usr.role,
                                    modules: usr.modules || []
                                  });
                                  setShowNewUserModal(true);
                                }}
                                className="p-2 rounded-lg text-[#722637] hover:bg-[#f8eff0] mr-1 cursor-pointer"
                                title="Editar usuário e permissões"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {!isProtectedAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(usr.id)}
                                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                  title="Remover usuário"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* MODAL NOVO/EDITAR USUÁRIO */}
              {showNewUserModal && (
                <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
                  <form onSubmit={handleCreateUser} className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                        {editingUserId ? 'Editar Usuário e Permissões' : 'Cadastrar Novo Usuário'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewUserModal(false);
                          setUserModalError('');
                        }}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Nome Completo *</label>
                        <input
                          type="text"
                          required
                          value={newUserForm.name}
                          onChange={(e) => {
                            setNewUserForm(p => ({ ...p, name: e.target.value }));
                            setUserModalError('');
                          }}
                          placeholder="Ex: Dr. Carlos Silva"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">E-mail de Acesso *</label>
                        <input
                          type="email"
                          required
                          value={newUserForm.email || ''}
                          onChange={(e) => {
                            setNewUserForm(p => ({ ...p, email: e.target.value }));
                            setUserModalError('');
                          }}
                          placeholder="colaborador@sttudiosorriso.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                          {editingUserId ? (
                            <>Nova Senha <span className="font-normal text-[var(--ink-muted)]">(opcional — deixe vazio para manter atual)</span></>
                          ) : (
                            <>Senha de Acesso *</>
                          )}
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type={showUserModalCode ? 'text' : 'password'}
                            required={!editingUserId}
                            maxLength={64}
                            value={newUserForm.password || ''}
                            onChange={(e) => {
                              setNewUserForm(p => ({ ...p, password: e.target.value }));
                              setUserModalError('');
                            }}
                            placeholder={editingUserId ? 'Digite uma nova senha se desejar alterar' : 'Mínimo 4 caracteres para login'}
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowUserModalCode((v) => !v)}
                            className="absolute right-2.5 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                            title={showUserModalCode ? 'Ocultar senha' : 'Mostrar senha'}
                          >
                            {showUserModalCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Perfil / Função</label>
                        <select
                          value={newUserForm.role}
                          onChange={(e) => setNewUserForm(p => ({ ...p, role: e.target.value }))}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
                        >
                          <option value="Administrador">Administrador</option>
                          <option value="Administrador Geral">Administrador Geral</option>
                          <option value="Dentista / Médico">Dentista / Médico</option>
                          <option value="Recepcionista">Recepcionista</option>
                          <option value="Financeiro">Financeiro</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-2">Permissões de Acesso aos Módulos</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {[
                            { id: 'dashboard', label: 'Dashboard' },
                            { id: 'agenda', label: 'Agenda Inteligente' },
                            { id: 'patients', label: 'Pacientes & Prontuário' },
                            { id: 'prices', label: 'Tabela de Preços' },
                            { id: 'finance', label: 'Financeiro & Custos' },
                            { id: 'commissions', label: 'Comissões & Equipe' },
                            { id: 'operations', label: 'Papel Timbrado & Docs' },
                            { id: 'users', label: 'Usuários & Acessos' },
                            { id: 'lgpd', label: 'LGPD & Privacidade' }
                          ].map((mod) => {
                            const checked = newUserForm.modules.includes(mod.id);
                            return (
                              <label key={mod.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...newUserForm.modules, mod.id]
                                      : newUserForm.modules.filter(m => m !== mod.id);
                                    setNewUserForm(p => ({ ...p, modules: next }));
                                    setUserModalError('');
                                  }}
                                  className="rounded accent-[#722637]"
                                />
                                <span className="font-medium text-[var(--ink-primary)]">{mod.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {userModalError && (
                        <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                          {userModalError}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewUserModal(false);
                          setUserModalError('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
                      >
                        {editingUserId ? 'Salvar Alterações' : 'Liberar Acesso'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* MODAL TROCAR SENHA DE ACESSO */}
              {showPasswordModal && (
                <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
                  <form onSubmit={handleChangePassword} className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 border border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#f8eff0] text-[#722637] flex items-center justify-center">
                          <Key className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                            Trocar Senha de Acesso
                          </h3>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Atualize a senha utilizada para entrar com e-mail no sistema.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPasswordModal(false);
                          setPasswordModalError('');
                        }}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Usuário *</label>
                        <select
                          value={passwordForm.userId}
                          onChange={(e) => {
                            setPasswordForm(p => ({ ...p, userId: e.target.value }));
                            setPasswordModalError('');
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
                        >
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} {u.email ? `(${u.email})` : `(${u.role})`}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Nova Senha *</label>
                        <div className="relative flex items-center">
                          <input
                            type={showNewPassword ? 'text' : 'password'}
                            required
                            maxLength={64}
                            autoFocus
                            value={passwordForm.newCode}
                            onChange={(e) => {
                              setPasswordForm(p => ({ ...p, newCode: e.target.value }));
                              setPasswordModalError('');
                            }}
                            placeholder="Mínimo 4 caracteres"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((v) => !v)}
                            className="absolute right-2.5 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                            title={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          >
                            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Confirmar Nova Senha *</label>
                        <div className="relative flex items-center">
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            required
                            maxLength={64}
                            value={passwordForm.confirmCode}
                            onChange={(e) => {
                              setPasswordForm(p => ({ ...p, confirmCode: e.target.value }));
                              setPasswordModalError('');
                            }}
                            placeholder="Repita a nova senha"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((v) => !v)}
                            className="absolute right-2.5 p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                            title={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          >
                            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {passwordModalError && (
                        <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                          {passwordModalError}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPasswordModal(false);
                          setPasswordModalError('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
                      >
                        Salvar Senha
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* ====================================================================
              ABA: SEGURANÇA JURÍDICA DO SISTEMA & SIGILO LOCAL (LGPD)
          ==================================================================== */}
          {activeTab === 'lgpd' && (
            <div className="space-y-6">
              {/* CABEÇALHO */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-xl border border-[var(--border-hairline)] shadow-2xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200/80">
                      Banco Integrado & Sigilo Clínico
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f8eff0] text-[#722637] text-xs font-bold border border-[#e6cdd0]">
                      Lei nº 13.709/2018 (LGPD)
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ink-primary)] tracking-tight">
                    TCLE do Sistema & Proteção de Dados (LGPD)
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-1">
                    Governança de dados em banco dedicado com acesso exclusivo por código de operador, trilha de auditoria e responsabilidade sobre exportações manuais.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrintSystemLgpdLetterhead}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#722637]" />
                    <span>Imprimir Termo em Folha de Rosto</span>
                  </button>
                </div>
              </div>

              {/* ACEITE ELETRÔNICO DO OPERADOR / SISTEMA */}
              <div
                className={`p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs ${
                  systemLgpdAcceptance.accepted
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-sttudio-rose-gradient border-[#e6cdd0]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      systemLgpdAcceptance.accepted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#722637] text-white'
                    }`}
                  >
                    {systemLgpdAcceptance.accepted ? (
                      <FileCheck className="w-5 h-5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--ink-primary)]">
                      {systemLgpdAcceptance.accepted
                        ? 'Termo Jurídico do Sistema & Sigilo Clínico Aceito'
                        : 'Aceite de Uso e Sigilo Clínico do Sistema Pendente'}
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      {systemLgpdAcceptance.accepted
                        ? `Validado por ${systemLgpdAcceptance.acceptedBy} em ${formatDateBR(systemLgpdAcceptance.acceptedAt)} · Versão ${systemLgpdAcceptance.version}`
                        : 'Ao aceitar, o operador confirma o uso restrito em banco dedicado com acesso por código e guarda responsável de impressões ou exportações manuais.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAcceptSystemLgpd}
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    systemLgpdAcceptance.accepted
                      ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100/50'
                      : 'bg-[#722637] hover:bg-[#5a1d2b] text-white shadow-sm'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {systemLgpdAcceptance.accepted ? 'Revalidar Aceite' : 'Aceitar Termo & Registrar Sigilo'}
                </button>
              </div>

              {/* 4 CARDS DE INDICADORES DE CONFORMIDADE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs flex items-center gap-4 hover:border-[var(--border-control)] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wider">Acesso Seguro</p>
                    <p className="text-lg font-display font-bold text-[var(--ink-primary)] font-mono-tabular">E-mail & Senha</p>
                    <p className="text-[11px] text-emerald-700 font-medium">Sessão validada no servidor</p>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs flex items-center gap-4 hover:border-[var(--border-control)] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-[#f8eff0] text-[#722637] border border-[#e6cdd0] flex items-center justify-center shrink-0">
                    <FileCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wider">Fonte Única</p>
                    <p className="text-lg font-display font-bold text-[var(--ink-primary)]">Banco Dedicado</p>
                    <p className="text-[11px] text-[#6f5039] font-medium">Sem cache local no navegador</p>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs flex items-center gap-4 hover:border-[var(--border-control)] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-[var(--bg-subtle)] text-[#6f5039] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wider">Guarda Legal (CFO)</p>
                    <p className="text-lg font-display font-bold text-[var(--ink-primary)] font-mono-tabular">20 Anos Mínimos</p>
                    <p className="text-[11px] text-[var(--ink-muted)] font-medium font-mono-tabular">Lei nº 13.787/2018</p>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[var(--border-hairline)] shadow-2xs flex items-center gap-4 hover:border-[var(--border-control)] transition-all">
                  <div className="w-12 h-12 rounded-xl bg-[#f8eff0] text-[#722637] border border-[#e6cdd0] flex items-center justify-center shrink-0">
                    <Lock className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink-muted)] uppercase tracking-wider">Cláusula de Risco</p>
                    <p className="text-lg font-display font-bold text-[var(--ink-primary)]">Exportação Manual</p>
                    <p className="text-[11px] text-[#6f5039] font-medium">Responsabilidade do operador</p>
                  </div>
                </div>
              </div>

              {/* SELEÇÃO DE ABAS */}
              <div className="flex border-b border-[var(--border-hairline)] gap-2 overflow-x-auto no-scrollbar">
                {[
                  { id: 'policy', label: 'TCLE do Sistema & Política LGPD' },
                  { id: 'security', label: 'Arquitetura & Segurança de Acesso' },
                  { id: 'audit', label: 'Trilha de Auditoria & Segurança' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLgpdSubTab(tab.id)}
                    className={`pb-3 px-4 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                      lgpdSubTab === tab.id
                        ? 'border-[#722637] text-[#722637]'
                        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* CONTEÚDO SUB-ABA 1: POLÍTICA LGPD DO SISTEMA */}
              {lgpdSubTab === 'policy' && (
                <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 sm:p-8 space-y-6 shadow-2xs">
                  <div className="border-b border-[var(--border-row)] pb-4">
                    <h3 className="text-base sm:text-lg font-display font-bold text-[var(--ink-primary)]">
                      Termo de Consentimento de Uso do Sistema & Governança de Dados
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1">
                      Instrumento jurídico interno da plataforma {clinicProfile.clinicName || CLINIC_INFO.name} ({SYSTEM_VERSION}) em conformidade com a Lei nº 13.709/2018 (LGPD).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
                        <h4 className="font-bold text-[var(--ink-primary)] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          1. Banco Dedicado como Fonte Única
                        </h4>
                        <p className="text-[var(--ink-secondary)] text-xs">
                          Este software opera com <strong>banco de dados dedicado como fonte única de verdade</strong>: cadastros clínicos, prontuários, evoluções, documentos emitidos e movimentações financeiras não ficam expostos no armazenamento do navegador e exigem sessão autenticada para leitura ou gravação.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
                        <h4 className="font-bold text-[var(--ink-primary)] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          2. Resguardo Jurídico em Eventual Exportação
                        </h4>
                        <p className="text-[var(--ink-secondary)] text-xs">
                          O compartilhamento externo não ocorre automaticamente. Caso o operador autorizado acione ferramentas manuais de extração (download CSV ou impressão em papel timbrado), a responsabilidade pela guarda, transporte e descarte seguro do arquivo passa integralmente ao operador.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2">
                        <h4 className="font-bold text-[var(--ink-primary)] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          3. Guarda Legal & Tutela da Saúde (CFO / LGPD)
                        </h4>
                        <p className="text-[var(--ink-secondary)] text-xs">
                          Quando utilizados dados clínicos na operação da clínica, aplicam-se a tutela da saúde (<strong>Art. 11, II, 'f'</strong> da LGPD) e o prazo mínimo de guarda de prontuários de <strong>20 anos</strong> previsto na Lei nº 13.787/2018 e nas normas do Conselho Federal de Odontologia.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl bg-[#f8eff0]/60 border border-[#e6cdd0] space-y-2">
                        <h4 className="font-bold text-[#722637] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#722637] shrink-0" />
                          4. Controladora & Encarregada de Dados (DPO)
                        </h4>
                        <p className="text-[var(--ink-secondary)] text-xs leading-relaxed">
                          Responsável Técnica & DPO: <strong>{clinicProfile.principalDentistName || CLINIC_INFO.dentistName}</strong> ({clinicProfile.principalDentistCro || CLINIC_INFO.dentistCro}).<br />
                          Endereço: {clinicProfile.clinicAddress || CLINIC_INFO.address} ({clinicProfile.clinicCityState || CLINIC_INFO.cityState}).<br />
                          Canal Oficial: <span className="font-mono-tabular text-[#722637] font-semibold">{clinicProfile.clinicEmail || CLINIC_INFO.email}</span> • {clinicProfile.clinicPhone || CLINIC_INFO.phone}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* CONTEÚDO SUB-ABA 2: MEDIDAS DE SEGURANÇA */}
              {lgpdSubTab === 'security' && (
                <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 sm:p-8 space-y-6 shadow-2xs">
                  <div className="border-b border-[var(--border-row)] pb-4">
                    <h3 className="text-base sm:text-lg font-display font-bold text-[var(--ink-primary)]">
                      Arquitetura de Segurança Técnica & Prevenção Contra Vazamento
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1">
                      Medidas preventivas técnicas e operacionais aplicadas no servidor e na interface clínica para resguardar integridade e confidencialidade.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-5 rounded-xl border border-[var(--border-hairline)] space-y-2 bg-gradient-to-b from-white to-[#faf4f5]">
                      <div className="w-10 h-10 rounded-xl bg-[#f8eff0] text-[#722637] flex items-center justify-center mb-3">
                        <Lock className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-[var(--ink-primary)] text-sm">Autenticação por E-mail e Senha</h4>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        Acesso condicionado a e-mail e senha criptografada validados exclusivamente no servidor, com permissões por perfil e bloqueio imediato de sessões não autorizadas.
                      </p>
                    </div>

                    <div className="p-5 rounded-xl border border-[var(--border-hairline)] space-y-2 bg-gradient-to-b from-white to-[#faf4f5]">
                      <div className="w-10 h-10 rounded-xl bg-[#f5efe9] text-[#6f5039] flex items-center justify-center mb-3">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-[var(--ink-primary)] text-sm">Sessão Protegida & Zero Cache Local</h4>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        Sessão assinada com cookie HttpOnly e zero gravação de dados clínicos em armazenamento persistente do navegador.
                      </p>
                    </div>

                    <div className="p-5 rounded-xl border border-[var(--border-hairline)] space-y-2 bg-gradient-to-b from-white to-[#faf4f5]">
                      <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mb-3">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-[var(--ink-primary)] text-sm">Auditoria & Cadeia de Custódia</h4>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        Cada autenticação, criação, edição e exclusão é registrada automaticamente na trilha de auditoria vinculada ao usuário responsável.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* CONTEÚDO SUB-ABA 3: TRILHA DE AUDITORIA */}
              {lgpdSubTab === 'audit' && (
                <div className="bg-white rounded-xl border border-[var(--border-hairline)] p-5 sm:p-8 space-y-5 shadow-2xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--border-row)] pb-4">
                    <div>
                      <h3 className="text-base sm:text-lg font-display font-bold text-[var(--ink-primary)]">
                        Registro de Atividades & Auditoria de Acesso
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        Histórico real de autenticações e operações gravadas no banco conforme Art. 6º e 46 da LGPD.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {auditLogs.length} registro(s)
                      </span>
                      <button
                        type="button"
                        onClick={refreshAuditLogs}
                        disabled={loadingAuditLogs}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-control)] bg-white hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-[#722637] ${loadingAuditLogs ? 'animate-spin' : ''}`} />
                        <span>{loadingAuditLogs ? 'Atualizando...' : 'Atualizar'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative max-w-md">
                    <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filtrar por operador, ação, módulo ou resumo..."
                      className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border-control)] text-xs sm:text-sm outline-none focus:border-[#722637]"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-hairline)] text-xs uppercase text-[var(--ink-muted)]">
                          <th className="py-3 px-3">Data / Hora</th>
                          <th className="py-3 px-3">Operador</th>
                          <th className="py-3 px-3">Ação</th>
                          <th className="py-3 px-3">Módulo</th>
                          <th className="py-3 px-3">Detalhamento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-row)]">
                        {(() => {
                          const q = auditSearch.trim().toLowerCase();
                          const filteredLogs = !q
                            ? auditLogs
                            : auditLogs.filter((log) =>
                                [log.userName, log.userRole, log.action, log.module, log.summary]
                                  .filter(Boolean)
                                  .some((v) => String(v).toLowerCase().includes(q))
                              );

                          if (filteredLogs.length === 0) {
                            return (
                              <tr>
                                <td colSpan={5} className="py-8 px-4 text-center text-xs text-[var(--ink-muted)]">
                                  {loadingAuditLogs
                                    ? 'Carregando trilha de auditoria do banco de dados...'
                                    : 'Nenhum registro de auditoria encontrado para o filtro informado.'}
                                </td>
                              </tr>
                            );
                          }

                          return filteredLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-[var(--bg-subtle)]">
                              <td className="py-3 px-3 font-mono-tabular text-[var(--ink-muted)] text-xs whitespace-nowrap">
                                {log.createdAt ? new Date(log.createdAt).toLocaleString('pt-BR') : '-'}
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-medium text-[var(--ink-primary)]">{log.userName || 'Sistema'}</div>
                                {log.userRole && (
                                  <div className="text-[11px] text-[var(--ink-muted)]">{log.userRole}</div>
                                )}
                              </td>
                              <td className="py-3 px-3 font-mono-tabular text-xs font-semibold text-[#722637] whitespace-nowrap">
                                {log.action}
                              </td>
                              <td className="py-3 px-3">
                                <span className="px-2 py-0.5 rounded-lg bg-[#f8eff0] text-[#6f5039] text-xs font-medium whitespace-nowrap">
                                  {log.module}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-[var(--ink-secondary)] text-xs">
                                {log.summary}
                              </td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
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
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">Fechar Orçamento</h3>
              <button
                type="button"
                onClick={() => setClosingBudgetModal(null)}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Plano: <strong className="text-[var(--ink-primary)]">{closingBudgetModal.budget.title}</strong>.
              Informe o valor final negociado com o paciente. Este valor será lançado automaticamente como entrada no fluxo de caixa.
            </p>
            <div>
              <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                Valor Final Fechado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={closedAmountInput}
                onChange={(e) => setClosedAmountInput(e.target.value)}
                autoFocus
                className="w-full px-4 py-3 rounded-xl border-2 border-[#722637] text-lg font-bold font-mono-tabular text-[var(--ink-primary)] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingBudgetModal(null)}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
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
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
              >
                Confirmar & Lançar no Caixa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: NOVO / EDITAR PACIENTE */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePatient}
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingPatientId ? 'Editar Dados do Paciente' : 'Cadastrar Novo Paciente'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewPatientModal(false);
                  setEditingPatientId(null);
                }}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={newPatientForm.name}
                  onChange={(e) => setNewPatientForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Juliana Andrade Silva"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">CPF</label>
                  <input
                    type="text"
                    value={newPatientForm.cpf}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, cpf: e.target.value }))}
                    placeholder="000.000.000-00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={newPatientForm.phone}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="(75) 99999-9999"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Data de Nascimento</label>
                  <input
                    type="date"
                    value={newPatientForm.birthDate}
                    onChange={(e) =>
                      setNewPatientForm((p) => ({ ...p, birthDate: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">E-mail</label>
                  <input
                    type="email"
                    value={newPatientForm.email}
                    onChange={(e) => setNewPatientForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="paciente@email.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewPatientModal(false);
                  setEditingPatientId(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                {editingPatientId ? 'Salvar Alterações' : 'Salvar Paciente'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: NOVO / EDITAR ORÇAMENTO */}
      {showNewBudgetModal && selectedPatient && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewBudget}
            className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingBudgetId
                  ? `Editar Orçamento — ${selectedPatient.name}`
                  : `Novo Plano de Tratamento — ${selectedPatient.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewBudgetModal(false);
                  setEditingBudgetId(null);
                }}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Título do Orçamento *
                </label>
                <input
                  type="text"
                  required
                  value={newBudgetTitle}
                  onChange={(e) => setNewBudgetTitle(e.target.value)}
                  placeholder="Ex: Reabilitação Estética Superior"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Dentista Responsável
                </label>
                <select
                  value={newBudgetDentistId}
                  onChange={(e) => setNewBudgetDentistId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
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
            <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-3">
              <p className="text-xs font-bold text-[var(--ink-primary)]">Adicionar Procedimento ao Plano</p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={budgetItemPicker.procedureId}
                  onChange={(e) =>
                    setBudgetItemPicker((p) => ({ ...p, procedureId: e.target.value }))
                  }
                  className="sm:col-span-6 px-3 py-2.5 rounded-xl border border-[var(--border-control)] bg-white text-xs outline-none focus:border-[#722637]"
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
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[var(--border-control)] bg-white text-xs outline-none focus:border-[#722637]"
                />

                <input
                  type="number"
                  min="1"
                  value={budgetItemPicker.qty}
                  onChange={(e) => setBudgetItemPicker((p) => ({ ...p, qty: e.target.value }))}
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[var(--border-control)] bg-white text-xs text-center font-mono-tabular outline-none focus:border-[#722637]"
                />

                <button
                  type="button"
                  onClick={handleAddBudgetItemToDraft}
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-bold cursor-pointer"
                >
                  + Incluir
                </button>
              </div>
            </div>

            {/* LISTA DE ITENS INCLUÍDOS */}
            {newBudgetItems.length > 0 && (
              <div className="border border-[var(--border-hairline)] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-xs">
                    <thead className="bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                      <tr>
                        <th className="py-2 px-3">Procedimento</th>
                        <th className="py-2 px-3">Dente</th>
                        <th className="py-2 px-3 text-center">Qtd</th>
                        <th className="py-2 px-3 text-right">Subtotal</th>
                        <th className="py-2 px-3"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-row)]">
                      {newBudgetItems.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 px-3 font-medium">{it.name}</td>
                          <td className="py-2 px-3">{it.tooth}</td>
                          <td className="py-2 px-3 text-center font-mono-tabular">{it.qty}</td>
                          <td className="py-2 px-3 text-right font-bold font-mono-tabular">
                            {formatBRL(it.qty * it.unitPrice)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setNewBudgetItems((prev) => prev.filter((x) => x.id !== it.id))
                              }
                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="p-3 bg-[var(--bg-subtle)] text-right text-sm font-bold font-mono-tabular text-[#722637]">
                  Total do Orçamento:{' '}
                  {formatBRL(newBudgetItems.reduce((s, i) => s + i.qty * i.unitPrice, 0))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewBudgetModal(false);
                  setEditingBudgetId(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                {editingBudgetId ? 'Salvar Alterações' : 'Salvar Orçamento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: NOVA / EDITAR EVOLUÇÃO CLÍNICA */}
      {showNewEvolutionModal && selectedPatient && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewEvolution}
            className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingEvolutionId ? 'Editar Evolução Clínica' : 'Registrar Evolução Clínica'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewEvolutionModal(false);
                  setEditingEvolutionId(null);
                }}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Data</label>
                <input
                  type="date"
                  value={newEvolutionForm.date}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, date: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Profissional</label>
                <select
                  value={newEvolutionForm.dentistId}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, dentistId: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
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
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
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
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
                >
                  {procedures.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Valor Produção (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newEvolutionForm.chargedValue}
                  onChange={(e) =>
                    setNewEvolutionForm((p) => ({ ...p, chargedValue: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-bold font-mono-tabular text-right outline-none focus:border-[#722637]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                Descrição Técnica / Prontuário *
              </label>
              <textarea
                rows={4}
                required
                value={newEvolutionForm.notes}
                onChange={(e) => setNewEvolutionForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Descreva técnica anestésica, materiais utilizados, elemento tratado e orientações..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewEvolutionModal(false);
                  setEditingEvolutionId(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                {editingEvolutionId ? 'Salvar Alterações' : 'Salvar Evolução'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 5: NOVO / EDITAR AGENDAMENTO */}
      {showNewAptModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAppointment}
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingAptId ? 'Editar Agendamento' : 'Novo Agendamento'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewAptModal(false);
                  setEditingAptId(null);
                }}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Paciente (Nome ou CPF)</label>
                <PatientSearchSelect
                  patients={patients}
                  value={newAptForm.patientId}
                  onChange={(nextId) => setNewAptForm((p) => ({ ...p, patientId: nextId }))}
                  allowEmpty={false}
                  placeholder="Buscar paciente por nome ou CPF..."
                  inputSize="md"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Dentista</label>
                <select
                  value={newAptForm.dentistId}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, dentistId: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
                >
                  {dentists.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Procedimento</label>
                <select
                  value={newAptForm.procedureId}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, procedureId: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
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
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Data</label>
                  <input
                    type="date"
                    value={newAptForm.date}
                    onChange={(e) => setNewAptForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Horário</label>
                  <input
                    type="time"
                    value={newAptForm.time}
                    onChange={(e) => setNewAptForm((p) => ({ ...p, time: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Observações</label>
                <input
                  type="text"
                  value={newAptForm.notes}
                  onChange={(e) => setNewAptForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Ex: Confirmar 1 dia antes..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewAptModal(false);
                  setEditingAptId(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                {editingAptId ? 'Salvar Alterações' : 'Agendar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 6: NOVO / EDITAR LANÇAMENTO FINANCEIRO */}
      {showNewTransactionModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTransaction}
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingTransactionId ? 'Editar Lançamento Financeiro' : 'Novo Lançamento Financeiro'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowNewTransactionModal(false);
                  setEditingTransactionId(null);
                }}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewTransactionForm((p) => ({ ...p, type: 'income' }))}
                className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  newTransactionForm.type === 'income'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-control)]'
                }`}
              >
                + Entrada (Receita)
              </button>
              <button
                type="button"
                onClick={() => setNewTransactionForm((p) => ({ ...p, type: 'expense' }))}
                className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  newTransactionForm.type === 'expense'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-control)]'
                }`}
              >
                - Saída (Despesa)
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={newTransactionForm.description}
                  onChange={(e) =>
                    setNewTransactionForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Ex: Consulta Particular ou Compra Dental"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newTransactionForm.amount}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, amount: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-bold font-mono-tabular outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Data</label>
                  <input
                    type="date"
                    value={newTransactionForm.date}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, date: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Categoria</label>
                  <input
                    type="text"
                    value={newTransactionForm.category}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Forma / Status</label>
                  <select
                    value={newTransactionForm.status}
                    onChange={(e) =>
                      setNewTransactionForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm bg-white outline-none focus:border-[#722637]"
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
                onClick={() => {
                  setShowNewTransactionModal(false);
                  setEditingTransactionId(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                {editingTransactionId ? 'Salvar Alterações' : 'Lançar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 7: EDITAR / CRIAR PROCEDIMENTO */}
      {editingProcedureModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProcedureModal}
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[var(--ink-primary)]">
                {editingProcedureModal.isNew ? 'Novo Procedimento' : 'Editar Procedimento'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProcedureModal(null)}
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Código</label>
                  <input
                    type="text"
                    required
                    value={editingProcedureModal.code}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, code: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-mono-tabular outline-none focus:border-[#722637]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">Especialidade</label>
                  <input
                    type="text"
                    required
                    value={editingProcedureModal.specialty}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, specialty: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                  Nome do Procedimento *
                </label>
                <input
                  type="text"
                  required
                  value={editingProcedureModal.name}
                  onChange={(e) =>
                    setEditingProcedureModal((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm outline-none focus:border-[#722637]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                    Duração (minutos)
                  </label>
                  <input
                    type="number"
                    value={editingProcedureModal.duration}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, duration: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-mono-tabular outline-none focus:border-[#722637]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-1">
                    Valor Padrão (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingProcedureModal.price}
                    onChange={(e) =>
                      setEditingProcedureModal((p) => ({ ...p, price: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-bold font-mono-tabular outline-none focus:border-[#722637]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProcedureModal(null)}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-bold cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 8: VISUALIZADOR DE ANEXO / RADIOGRAFIA */}
      {viewerAttachment && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#261c1a] border border-white/10 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-white/10 flex items-center justify-between text-white">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base truncate">{viewerAttachment.name}</h3>
                <p className="text-xs text-[#e6cdd0]/80">
                  {viewerAttachment.category} • {formatDateBR(viewerAttachment.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewerAttachment(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 bg-[#1b1312] flex items-center justify-center max-h-[65vh] overflow-auto">
              {viewerAttachment.type?.startsWith('image/') ? (
                <img
                  src={viewerAttachment.url}
                  alt={viewerAttachment.name}
                  className="max-h-[58vh] rounded-xl object-contain"
                />
              ) : (
                <div className="text-center text-[#f8eff0] py-12">
                  <FileText className="w-16 h-16 mx-auto mb-3 text-[#e6cdd0]" />
                  <p className="font-semibold">{viewerAttachment.name}</p>
                </div>
              )}
            </div>
            {viewerAttachment.notes && (
              <div className="p-4 bg-[#261c1a] border-t border-white/10 text-xs text-[#f8eff0]">
                <strong className="text-[#e6cdd0]">Laudo / Anotação Clínica:</strong>{' '}
                {viewerAttachment.notes}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 9: NOVO / EDITAR PROFISSIONAL */}
      {showProfessionalModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-[var(--ink-primary)]">
                {editingProfessionalId ? 'Editar Profissional / Dentista' : 'Cadastrar Novo Profissional'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProfessionalModal(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!professionalForm.name.trim()) {
                  triggerToast('Informe o nome do profissional.', 'error');
                  return;
                }
                const rate = Math.max(0, Math.min(100, Number(professionalForm.commissionRate) || 0));
                if (editingProfessionalId) {
                  const updatedDentist = {
                    name: professionalForm.name.trim(),
                    cro: professionalForm.cro.trim() || 'CRO-BA 00.000',
                    specialty: professionalForm.specialty.trim() || 'Clínica Geral',
                    commissionRate: rate
                  };
                  setDentists((prev) =>
                    prev.map((d) =>
                      d.id === editingProfessionalId ? { ...d, ...updatedDentist } : d
                    )
                  );
                  queueCloudOps([
                    {
                      type: 'updateDentist',
                      label: 'Atualizar profissional',
                      args: [editingProfessionalId, updatedDentist]
                    }
                  ]);
                  triggerToast('Profissional atualizado com sucesso!');
                } else {
                  const newDentist = {
                    id: `dent-${Date.now()}`,
                    name: professionalForm.name.trim(),
                    cro: professionalForm.cro.trim() || 'CRO-BA 00.000',
                    specialty: professionalForm.specialty.trim() || 'Clínica Geral',
                    color: 'wine',
                    commissionRate: rate
                  };
                  setDentists((prev) => [...prev, newDentist]);
                  queueCloudOps([
                    {
                      type: 'createDentist',
                      label: 'Cadastrar profissional',
                      args: [newDentist]
                    }
                  ]);
                  triggerToast(`Profissional ${newDentist.name} cadastrado com sucesso!`);
                }
                setShowProfessionalModal(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={professionalForm.name}
                  onChange={(e) => setProfessionalForm({ ...professionalForm, name: e.target.value })}
                  placeholder="Ex: Dr. Carlos Eduardo"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">Registro / CRO</label>
                <input
                  type="text"
                  value={professionalForm.cro}
                  onChange={(e) => setProfessionalForm({ ...professionalForm, cro: e.target.value })}
                  placeholder="Ex: CRO-BA 19.821"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">Especialidade Principal</label>
                <input
                  type="text"
                  value={professionalForm.specialty}
                  onChange={(e) => setProfessionalForm({ ...professionalForm, specialty: e.target.value })}
                  placeholder="Ex: Ortodontia & Implantes"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">Percentual de Comissão (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={professionalForm.commissionRate}
                  onChange={(e) => setProfessionalForm({ ...professionalForm, commissionRate: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-control)] text-sm font-semibold font-mono-tabular text-[var(--ink-primary)] outline-none focus:border-[#722637]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProfessionalModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[var(--border-control)] text-[var(--ink-secondary)] text-sm font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold shadow-sm cursor-pointer"
                >
                  Salvar Profissional
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 10: CONFIRMAÇÃO DE EXCLUSÃO NO BANCO DE DADOS */}
      {confirmDeleteModal && (
        <div className="fixed inset-0 z-50 bg-[#1b1312]/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 border border-[var(--border-hairline)]">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display font-bold text-base sm:text-lg text-[var(--ink-primary)]">
                  {confirmDeleteModal.title || 'Confirmar Exclusão'}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-1 leading-relaxed">
                  {confirmDeleteModal.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteModal(null)}
                className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const handler = confirmDeleteModal.onConfirm;
                  setConfirmDeleteModal(null);
                  if (typeof handler === 'function') handler();
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
              >
                Excluir do Banco
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

