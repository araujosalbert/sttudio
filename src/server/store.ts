import crypto from 'node:crypto';
import * as pgWorkspace from '../db/workspace.ts';

export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';
const ALL_MODULES = [
  'dashboard',
  'agenda',
  'patients',
  'prices',
  'finance',
  'commissions',
  'operations',
  'users',
  'lgpd',
];

export interface ClinicOperator {
  id: string;
  name: string;
  email: string;
  role: string;
  modules: string[];
}

export interface OperatorSession {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  modules: string[];
  exp: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

function hasPostgresEnv(): boolean {
  const url = String(process.env['DATABASE_URL'] || '').trim();
  return Boolean(url);
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function hashCode(rawCode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawCode, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyCode(rawCode: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(rawCode, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ============================================================================
// AUTOMATIC IN-MEMORY SERVER STORE (used seamlessly when DATABASE_URL is unset)
// ============================================================================

interface MemUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  modules: string[];
  active: boolean;
  lastUsedAt: string | null;
}

interface MemSession extends OperatorSession {
  expiresAt: number;
}

interface MemState {
  clinicName: string;
  clinicProfile: Record<string, string>;
  lgpdAcceptance: { accepted: boolean; acceptedAt: string | null; acceptedBy: string | null; version: string };
  dentists: any[];
  users: MemUser[];
  procedures: any[];
  fixedCosts: any[];
  patients: any[];
  appointments: any[];
  transactions: any[];
  paidCommissions: Record<string, { paidAt: string; amount: number }>;
  documentTemplates: any[];
  issuedDocuments: any[];
  auditLogs: any[];
  sessions: Map<string, MemSession>;
  seeded: boolean;
}

declare global {
  var _sttudioMemState: MemState | undefined;
}

function getMemState(): MemState {
  if (!global._sttudioMemState) {
    global._sttudioMemState = {
      clinicName: 'Sttudio Sorriso',
      clinicProfile: {
        clinicName: 'Sttudio Sorriso',
        clinicSubtitle: 'Odontologia Especializada',
        clinicEmail: CLINIC_OWNER_EMAIL,
        clinicPhone: '(11) 91716-7731',
        clinicAddress: 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
        clinicCityState: 'São Paulo - SP',
        clinicInstagram: '@sttudiosorriso',
        principalDentistName: 'Dra. Paloma Sousa Barreto',
        principalDentistCro: 'CROSP 123614',
      },
      lgpdAcceptance: { accepted: false, acceptedAt: null, acceptedBy: null, version: 'v1.0.0' },
      dentists: [],
      users: [],
      procedures: [],
      fixedCosts: [],
      patients: [],
      appointments: [],
      transactions: [],
      paidCommissions: {},
      documentTemplates: [],
      issuedDocuments: [],
      auditLogs: [],
      sessions: new Map(),
      seeded: false,
    };
  }
  return global._sttudioMemState;
}

// Salted scrypt hashes for the authorized operator access codes (never stored in plaintext or sent to client)
const DEFAULT_OPERATOR_PROFILES: ReadonlyArray<{
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  modules: string[];
}> = [
  {
    id: 'usr-1',
    name: 'Dra. Paloma Sousa Barreto',
    email: CLINIC_OWNER_EMAIL,
    passwordHash:
      'scrypt$094826593281bf8c1923886ceec80915$69d1c2bad5f450cbd2709ee167672cd1957d6ba3e823909aa342ea4f38d8128f343f8e43aa8f318803170db443f3dcef4e64111a1b9af3036aada17382aee0cb',
    role: 'Administrador',
    modules: [...ALL_MODULES],
  },
  {
    id: 'usr-2',
    name: 'Equipe Autorizada',
    email: '',
    passwordHash:
      'scrypt$bbc437bac51497a994c5b02697d38e55$48e9afc26e0148a430645a91cdec01f97ae6769ffb8cf648c9b29ac5eb658f9a5adff47f64eb4b545c25ea24c6aea9efe2ca0bca8cda5483a507cc50c34c0d36',
    role: 'Administrador',
    modules: [...ALL_MODULES],
  },
  {
    id: 'usr-3',
    name: 'Acesso Operacional',
    email: '',
    passwordHash:
      'scrypt$ce991dcfe2cfff348c91f904cdffd3f0$bbf32c05ab4dcb59fe14095f9042d73eb8053d88a0a294da9edb867e47782412cb65bb92c02893de79f11be38815e427b843479ece4befd9833c8f14b21e4963',
    role: 'Administrador',
    modules: [...ALL_MODULES],
  },
];

function ensureMemEnvAdmin() {
  const state = getMemState();
  if (state.users.length === 0) {
    for (const profile of DEFAULT_OPERATOR_PROFILES) {
      state.users.push({
        id: profile.id,
        name: profile.name,
        email: profile.email,
        passwordHash: profile.passwordHash,
        role: profile.role,
        modules: [...profile.modules],
        active: true,
        lastUsedAt: null,
      });
    }
  }
  const envCode = String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim();
  if (envCode) {
    const existing = state.users.find((u) => u.id === 'usr-1');
    if (existing) {
      existing.passwordHash = hashCode(envCode);
      existing.name = String(process.env['INITIAL_ADMIN_NAME'] || existing.name).trim();
      existing.email = String(process.env['INITIAL_ADMIN_EMAIL'] || existing.email).trim();
      existing.active = true;
    } else {
      state.users.push({
        id: 'usr-1',
        name: String(process.env['INITIAL_ADMIN_NAME'] || 'Dra. Paloma Sousa Barreto').trim(),
        email: String(process.env['INITIAL_ADMIN_EMAIL'] || CLINIC_OWNER_EMAIL).trim(),
        passwordHash: hashCode(envCode),
        role: 'Administrador',
        modules: [...ALL_MODULES],
        active: true,
        lastUsedAt: null,
      });
    }
  }
}

function memRecordAudit(entry: {
  userId?: string;
  userName?: string;
  userRole?: string;
  action: string;
  module: string;
  targetId?: string;
  summary: string;
}) {
  const state = getMemState();
  state.auditLogs.unshift({
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    userId: entry.userId || '',
    userName: entry.userName || 'Sistema',
    userRole: entry.userRole || '',
    action: entry.action,
    module: entry.module,
    targetId: entry.targetId || '',
    summary: entry.summary,
    createdAt: new Date().toISOString(),
  });
  if (state.auditLogs.length > 500) {
    state.auditLogs.length = 500;
  }
}

function memToPublicUser(u: MemUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    hasPassword: Boolean(u.passwordHash),
    role: u.role,
    modules: u.modules,
    active: u.active,
    lastUsedAt: u.lastUsedAt,
  };
}

function memToAccessCode(u: MemUser) {
  return {
    id: `ac-${u.id}`,
    userId: u.id,
    userName: u.name,
    email: u.email,
    role: u.role,
    hasPassword: Boolean(u.passwordHash),
    modules: u.modules,
    active: u.active,
    lastUsedAt: u.lastUsedAt,
  };
}

function summarizeOp(op: { type?: string; args?: any[] }) {
  const a = Array.isArray(op.args) ? op.args : [];
  switch (op.type) {
    case 'saveClinicProfile':
      return { action: 'UPDATE', module: 'operations', targetId: CLINIC_ID, summary: 'Dados da clínica atualizados' };
    case 'saveWorkspaceLgpd':
      return { action: 'ACCEPT_LGPD', module: 'lgpd', targetId: CLINIC_ID, summary: `Termo LGPD registrado (${String(a[0]?.acceptedBy || '')})` };
    case 'createDentist':
      return { action: 'CREATE', module: 'commissions', targetId: String(a[0]?.id || ''), summary: `Profissional cadastrado: ${String(a[0]?.name || '')}` };
    case 'updateDentist':
      return { action: 'UPDATE', module: 'commissions', targetId: String(a[0] || ''), summary: `Profissional atualizado (${String(a[1]?.name || a[0] || '')})` };
    case 'deleteDentist':
      return { action: 'DELETE', module: 'commissions', targetId: String(a[0] || ''), summary: `Profissional removido (${String(a[0] || '')})` };
    case 'createUser':
    case 'saveUser':
    case 'saveAccessCode':
      return { action: 'SAVE', module: 'users', targetId: String(a[0]?.userId || a[0]?.id || ''), summary: `Código de acesso configurado para ${String(a[0]?.userName || a[0]?.name || '')}` };
    case 'toggleAccessCodeActive':
      return { action: 'UPDATE', module: 'users', targetId: String(a[0] || ''), summary: `Acesso ${a[1] ? 'reativado' : 'bloqueado'}` };
    case 'deleteUser':
      return { action: 'DELETE', module: 'users', targetId: String(a[0] || ''), summary: `Usuário excluído (${String(a[0] || '')})` };
    case 'createPatient':
      return { action: 'CREATE', module: 'patients', targetId: String(a[0]?.id || ''), summary: `Paciente cadastrado: ${String(a[0]?.name || '')}` };
    case 'deletePatient':
      return { action: 'DELETE', module: 'patients', targetId: String(a[0] || ''), summary: `Paciente removido (${String(a[0] || '')})` };
    case 'createAppointment':
      return { action: 'CREATE', module: 'agenda', targetId: String(a[0]?.id || ''), summary: `Consulta agendada: ${String(a[0]?.patientName || '')}` };
    case 'createTransaction':
      return { action: 'CREATE', module: 'finance', targetId: String(a[0]?.id || ''), summary: `Lançamento financeiro: ${String(a[0]?.description || '')}` };
    case 'createIssuedDocument':
      return { action: 'CREATE', module: 'operations', targetId: String(a[0]?.id || ''), summary: `Documento emitido: ${String(a[0]?.docTitle || '')}` };
    default:
      return null;
  }
}

// ============================================================================
// UNIFIED AUTOMATIC STORE API
// ============================================================================

export async function checkNeedsInitialSetup(): Promise<boolean> {
  if (hasPostgresEnv()) {
    return pgWorkspace.needsInitialSetup();
  }
  ensureMemEnvAdmin();
  if (String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim()) {
    return false;
  }
  const state = getMemState();
  return !state.users.some((u) => u.active && Boolean(u.passwordHash));
}

export async function setupInitialAdmin(input: { name?: string; accessCode: string }) {
  if (hasPostgresEnv()) {
    return pgWorkspace.claimInitialAdmin(input);
  }
  const cleanCode = String(input.accessCode || '').trim();
  if (!/^\d{4,16}$/.test(cleanCode)) {
    throw new Error('O código de acesso deve conter entre 4 e 16 dígitos numéricos.');
  }
  if (!(await checkNeedsInitialSetup())) {
    return { ok: false as const, reason: 'ALREADY_CONFIGURED' };
  }
  const state = getMemState();
  const cleanName = String(input.name || process.env['INITIAL_ADMIN_NAME'] || 'Dra. Paloma Sousa Barreto').trim().slice(0, 150) || 'Administrador';
  const adminEmail = String(process.env['INITIAL_ADMIN_EMAIL'] || CLINIC_OWNER_EMAIL).trim();
  const user: MemUser = {
    id: 'usr-1',
    name: cleanName,
    email: adminEmail,
    passwordHash: hashCode(cleanCode),
    role: 'Administrador',
    modules: [...ALL_MODULES],
    active: true,
    lastUsedAt: new Date().toISOString(),
  };
  state.users.push(user);
  memRecordAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'SETUP',
    module: 'auth',
    targetId: user.id,
    summary: `Código de acesso inicial do administrador configurado (${user.name})`,
  });
  return {
    ok: true as const,
    operator: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      modules: user.modules,
    },
  };
}

export async function verifyAccessCodeLogin(rawAccessCode: string) {
  if (hasPostgresEnv()) {
    return pgWorkspace.authenticateByAccessCode(rawAccessCode);
  }
  ensureMemEnvAdmin();
  const accessCode = String(rawAccessCode || '').trim();
  if (!accessCode) {
    return { ok: false as const, reason: 'EMPTY' };
  }
  if (!/^\d{4,16}$/.test(accessCode)) {
    return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
  }

  const state = getMemState();
  const envCode = String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim();
  let matched: MemUser | undefined;

  if (envCode && safeEqual(accessCode, envCode)) {
    matched = state.users.find((u) => u.id === 'usr-1') || state.users[0];
  }
  if (!matched) {
    matched = state.users.find((u) => verifyCode(accessCode, u.passwordHash));
  }

  if (!matched) {
    return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
  }
  if (!matched.active) {
    return { ok: false as const, reason: 'BLOCKED' };
  }

  matched.lastUsedAt = new Date().toISOString();
  memRecordAudit({
    userId: matched.id,
    userName: matched.name,
    userRole: matched.role,
    action: 'LOGIN',
    module: 'auth',
    targetId: matched.id,
    summary: `Acesso autorizado por código (${matched.name})`,
  });

  return {
    ok: true as const,
    operator: {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      role: matched.role,
      modules: matched.modules,
    },
  };
}

export async function createSession(operator: ClinicOperator): Promise<string> {
  if (hasPostgresEnv()) {
    return pgWorkspace.createOperatorSession(operator.id, operator);
  }
  const state = getMemState();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  state.sessions.set(tokenHash, {
    sessionId: `sess-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    userId: operator.id,
    name: operator.name,
    email: operator.email,
    role: operator.role,
    modules: operator.modules,
    expiresAt,
    exp: expiresAt,
  });
  return rawToken;
}

export async function validateSession(rawToken: string): Promise<OperatorSession | null> {
  if (hasPostgresEnv()) {
    return pgWorkspace.validateSessionToken(rawToken);
  }
  const clean = String(rawToken || '').trim();
  if (!clean) return null;
  const state = getMemState();
  const tokenHash = hashToken(clean);
  const sess = state.sessions.get(tokenHash);
  if (!sess) return null;
  if (sess.expiresAt <= Date.now()) {
    state.sessions.delete(tokenHash);
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId);
  if (!user || !user.active) {
    state.sessions.delete(tokenHash);
    return null;
  }
  return {
    sessionId: sess.sessionId,
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    modules: user.modules,
    exp: sess.expiresAt,
  };
}

export async function revokeSession(rawToken: string): Promise<void> {
  if (hasPostgresEnv()) {
    return pgWorkspace.revokeSessionToken(rawToken);
  }
  const clean = String(rawToken || '').trim();
  if (!clean) return;
  getMemState().sessions.delete(hashToken(clean));
}

export async function loadClinicWorkspace(defaults: Record<string, any> = {}) {
  if (hasPostgresEnv()) {
    return pgWorkspace.loadWorkspace(defaults);
  }
  const state = getMemState();
  if (!state.seeded) {
    state.dentists = Array.isArray(defaults.dentists) ? structuredClone(defaults.dentists) : [];
    state.procedures = Array.isArray(defaults.procedures) ? structuredClone(defaults.procedures) : [];
    state.fixedCosts = Array.isArray(defaults.fixedCosts) ? structuredClone(defaults.fixedCosts) : [];
    if (defaults.clinicName) {
      state.clinicName = String(defaults.clinicName);
      state.clinicProfile.clinicName = state.clinicName;
    }
    state.seeded = true;
  }
  return {
    clinicId: CLINIC_ID,
    clinicName: state.clinicName,
    clinicProfile: state.clinicProfile,
    lgpdAcceptance: state.lgpdAcceptance,
    dentists: state.dentists,
    users: state.users.map(memToPublicUser),
    accessCodes: state.users.map(memToAccessCode),
    procedures: state.procedures,
    fixedCosts: state.fixedCosts,
    patients: state.patients,
    appointments: state.appointments,
    transactions: state.transactions,
    paidCommissions: state.paidCommissions,
    documentTemplates: state.documentTemplates,
    issuedDocuments: state.issuedDocuments,
    auditLogs: state.auditLogs.slice(0, 200),
  };
}

export async function listClinicAuditLogs(limitCount = 200) {
  if (hasPostgresEnv()) {
    return pgWorkspace.listAuditLogs(limitCount);
  }
  return getMemState().auditLogs.slice(0, limitCount);
}

export async function executeClinicOp(
  op: { type?: string; args?: any[] } | null | undefined,
  actor?: pgWorkspace.ClinicActor
) {
  if (!op || !op.type) return;
  if (hasPostgresEnv()) {
    return pgWorkspace.executeOp(op, actor);
  }

  const state = getMemState();
  const a = Array.isArray(op.args) ? op.args : [];

  switch (op.type) {
    case 'saveWorkspaceClinicInfo':
      state.clinicName = String(a[0] || 'Sttudio Sorriso');
      state.clinicProfile.clinicName = state.clinicName;
      break;
    case 'saveClinicProfile': {
      const p = a[0] || {};
      state.clinicProfile = { ...state.clinicProfile, ...p };
      if (p.clinicName) state.clinicName = String(p.clinicName);
      break;
    }
    case 'saveWorkspaceLgpd':
      state.lgpdAcceptance = {
        accepted: Boolean(a[0]?.accepted),
        acceptedAt: a[0]?.acceptedAt || new Date().toISOString(),
        acceptedBy: a[0]?.acceptedBy || actor?.name || 'Administrador',
        version: String(a[0]?.version || 'v1.0.0'),
      };
      break;
    case 'createDentist':
    case 'saveDentist': {
      const d = a[0] || {};
      const idx = state.dentists.findIndex((x) => x.id === d.id);
      if (idx >= 0) state.dentists[idx] = { ...state.dentists[idx], ...d };
      else state.dentists.push({ ...d });
      break;
    }
    case 'updateDentist': {
      const [id, patch = {}] = a;
      state.dentists = state.dentists.map((d) => (d.id === id ? { ...d, ...patch } : d));
      break;
    }
    case 'deleteDentist':
      state.dentists = state.dentists.filter((d) => d.id !== a[0]);
      break;
    case 'createUser':
    case 'saveUser':
    case 'saveAccessCode': {
      const u = a[0] || {};
      const id = String(u.userId || u.id || '');
      if (!id) throw new Error('Identificador de usuário inválido.');
      const existing = state.users.find((x) => x.id === id);
      const rawCode = String(u.accessCode ?? u.code ?? u.password ?? '').trim();
      let nextHash = existing?.passwordHash || '';
      if (rawCode) {
        if (!/^\d{4,16}$/.test(rawCode)) {
          throw new Error('O código de acesso deve conter entre 4 e 16 dígitos numéricos.');
        }
        const conflict = state.users.find((x) => x.id !== id && verifyCode(rawCode, x.passwordHash));
        if (conflict) {
          throw new Error('Este código de acesso já está em uso por outro colaborador.');
        }
        nextHash = hashCode(rawCode);
      } else if (!existing || !nextHash) {
        throw new Error('Informe um código de acesso numérico de 4 a 16 dígitos.');
      }
      const nextUser: MemUser = {
        id,
        name: String(u.userName || u.name || existing?.name || 'Usuário').trim(),
        email: String(u.email ?? existing?.email ?? '').trim().toLowerCase(),
        passwordHash: nextHash,
        role: String(u.role || existing?.role || 'Operador'),
        modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : existing?.modules || ['dashboard'],
        active: u.active !== undefined ? u.active !== false : existing?.active !== false,
        lastUsedAt: existing?.lastUsedAt || null,
      };
      if (existing) {
        Object.assign(existing, nextUser);
      } else {
        state.users.push(nextUser);
      }
      break;
    }
    case 'toggleAccessCodeActive': {
      const targetId = String(a[0]);
      const nextActive = Boolean(a[1]);
      const user = state.users.find((x) => x.id === targetId);
      if (user) user.active = nextActive;
      if (!nextActive) {
        for (const [k, s] of state.sessions.entries()) {
          if (s.userId === targetId) state.sessions.delete(k);
        }
      }
      break;
    }
    case 'deleteUser': {
      const targetId = String(a[0]);
      state.users = state.users.filter((x) => x.id !== targetId);
      for (const [k, s] of state.sessions.entries()) {
        if (s.userId === targetId) state.sessions.delete(k);
      }
      break;
    }
    case 'createProcedure': {
      const p = a[0] || {};
      const idx = state.procedures.findIndex((x) => x.id === p.id);
      if (idx >= 0) state.procedures[idx] = { ...state.procedures[idx], ...p };
      else state.procedures.push({ ...p });
      break;
    }
    case 'updateProcedure': {
      const [id, patch = {}] = a;
      state.procedures = state.procedures.map((p) => (p.id === id ? { ...p, ...patch } : p));
      break;
    }
    case 'deleteProcedure':
      state.procedures = state.procedures.filter((p) => p.id !== a[0]);
      break;
    case 'createPatient':
    case 'savePatient': {
      const p = a[0] || {};
      const idx = state.patients.findIndex((x) => x.id === p.id);
      if (idx >= 0) state.patients[idx] = { ...state.patients[idx], ...p };
      else state.patients.push({ evolutions: [], budgets: [], attachments: [], odontogram: {}, anamnesis: {}, alerts: [], customPrices: {}, ...p });
      break;
    }
    case 'updatePatient': {
      const [id, patch = {}] = a;
      state.patients = state.patients.map((p) => (p.id === id ? { ...p, ...patch } : p));
      break;
    }
    case 'deletePatient':
      state.patients = state.patients.filter((p) => p.id !== a[0]);
      break;
    case 'updatePatientOdontogram':
      state.patients = state.patients.map((p) => (p.id === a[0] ? { ...p, odontogram: a[1] || {} } : p));
      break;
    case 'updatePatientCustomPrices':
      state.patients = state.patients.map((p) => (p.id === a[0] ? { ...p, customPrices: a[1] || {} } : p));
      break;
    case 'updatePatientAnamnesis':
      state.patients = state.patients.map((p) => (p.id === a[0] ? { ...p, anamnesis: a[1] || {}, alerts: a[2] || p.alerts || [] } : p));
      break;
    case 'createEvolution': {
      const [patId, ev] = a;
      state.patients = state.patients.map((p) =>
        p.id === patId ? { ...p, lastVisit: ev?.date || p.lastVisit, evolutions: [ev, ...(p.evolutions || [])] } : p
      );
      break;
    }
    case 'updateEvolution': {
      const [patId, evId, patch = {}] = a;
      state.patients = state.patients.map((p) =>
        p.id === patId ? { ...p, evolutions: (p.evolutions || []).map((e: any) => (e.id === evId ? { ...e, ...patch } : e)) } : p
      );
      break;
    }
    case 'updateEvolutionSignature': {
      const [patId, evId, sig = {}] = a;
      state.patients = state.patients.map((p) =>
        p.id === patId ? { ...p, evolutions: (p.evolutions || []).map((e: any) => (e.id === evId ? { ...e, ...sig } : e)) } : p
      );
      break;
    }
    case 'deleteEvolution': {
      const [patId, evId] = a.length >= 2 ? a : [null, a[0]];
      state.patients = state.patients.map((p) =>
        !patId || p.id === patId ? { ...p, evolutions: (p.evolutions || []).filter((e: any) => e.id !== evId) } : p
      );
      break;
    }
    case 'createBudget': {
      const [patId, b] = a;
      state.patients = state.patients.map((p) =>
        p.id === patId ? { ...p, budgets: [b, ...(p.budgets || [])] } : p
      );
      break;
    }
    case 'updateBudgetStatus': {
      const [arg0, arg1, arg2, arg3, arg4] = a;
      const isPatFirst = a.length >= 4;
      const budId = isPatFirst ? arg1 : arg0;
      const status = isPatFirst ? arg2 : arg1;
      const closedAmount = isPatFirst ? arg3 : arg2;
      const discount = isPatFirst ? arg4 : arg3;
      state.patients = state.patients.map((p) => ({
        ...p,
        budgets: (p.budgets || []).map((b: any) =>
          b.id === budId
            ? {
                ...b,
                status: status ?? b.status,
                ...(closedAmount !== undefined ? { closedAmount } : {}),
                ...(discount !== undefined ? { discount } : {}),
              }
            : b
        ),
      }));
      break;
    }
    case 'updateBudgetSignature': {
      const isPatFirst = a.length >= 3;
      const budId = isPatFirst ? a[1] : a[0];
      const sig = isPatFirst ? a[2] : a[1];
      state.patients = state.patients.map((p) => ({
        ...p,
        budgets: (p.budgets || []).map((b: any) => (b.id === budId ? { ...b, ...(sig || {}) } : b)),
      }));
      break;
    }
    case 'deleteBudget': {
      const budId = a.length >= 2 ? a[1] : a[0];
      state.patients = state.patients.map((p) => ({
        ...p,
        budgets: (p.budgets || []).filter((b: any) => b.id !== budId),
      }));
      break;
    }
    case 'createAttachment': {
      const [patId, att] = a;
      state.patients = state.patients.map((p) =>
        p.id === patId ? { ...p, attachments: [att, ...(p.attachments || [])] } : p
      );
      break;
    }
    case 'deleteAttachment': {
      const attId = a.length >= 2 ? a[1] : a[0];
      state.patients = state.patients.map((p) => ({
        ...p,
        attachments: (p.attachments || []).filter((x: any) => x.id !== attId),
      }));
      break;
    }
    case 'createAppointment': {
      const apt = a[0] || {};
      const idx = state.appointments.findIndex((x) => x.id === apt.id);
      if (idx >= 0) state.appointments[idx] = { ...state.appointments[idx], ...apt };
      else state.appointments.push({ ...apt });
      break;
    }
    case 'updateAppointment': {
      const [id, patch = {}] = a;
      state.appointments = state.appointments.map((x) => (x.id === id ? { ...x, ...patch } : x));
      break;
    }
    case 'updateAppointmentStatus':
      state.appointments = state.appointments.map((x) => (x.id === a[0] ? { ...x, status: a[1] } : x));
      break;
    case 'updateAppointmentTime':
      state.appointments = state.appointments.map((x) => (x.id === a[0] ? { ...x, time: a[1] } : x));
      break;
    case 'deleteAppointment':
      state.appointments = state.appointments.filter((x) => x.id !== a[0]);
      break;
    case 'createTransaction': {
      const tr = a[0] || {};
      state.transactions.unshift({ ...tr });
      break;
    }
    case 'createTransactionsBatch': {
      const list = Array.isArray(a[0]) ? a[0] : [];
      state.transactions = [...list, ...state.transactions];
      break;
    }
    case 'updateTransactionStatus':
      state.transactions = state.transactions.map((t) => (t.id === a[0] ? { ...t, status: a[1] } : t));
      break;
    case 'deleteTransaction':
      state.transactions = state.transactions.filter((t) => t.id !== a[0]);
      break;
    case 'createFixedCost':
      state.fixedCosts.push({ ...(a[0] || {}) });
      break;
    case 'updateFixedCostAmount':
      state.fixedCosts = state.fixedCosts.map((fc) => (fc.id === a[0] ? { ...fc, amount: Number(a[1] ?? 0) } : fc));
      break;
    case 'deleteFixedCost':
      state.fixedCosts = state.fixedCosts.filter((fc) => fc.id !== a[0]);
      break;
    case 'createPaidCommission': {
      const [dentistId, monthKey, info = {}] = a;
      state.paidCommissions[`${dentistId}_${monthKey}`] = {
        paidAt: info.paidAt || new Date().toISOString(),
        amount: Number(info.amount ?? 0),
      };
      break;
    }
    case 'saveDocumentTemplate': {
      const tpl = a[0] || {};
      const idx = state.documentTemplates.findIndex((t) => t.id === tpl.id);
      if (idx >= 0) state.documentTemplates[idx] = { ...state.documentTemplates[idx], ...tpl };
      else state.documentTemplates.push({ ...tpl });
      break;
    }
    case 'deleteDocumentTemplate':
      state.documentTemplates = state.documentTemplates.filter((t) => t.id !== a[0]);
      break;
    case 'createIssuedDocument':
      state.issuedDocuments.unshift({ ...(a[0] || {}) });
      break;
    case 'deleteIssuedDocument':
      state.issuedDocuments = state.issuedDocuments.filter((d) => d.id !== a[0]);
      break;
    default:
      break;
  }

  const audit = summarizeOp(op);
  if (audit) {
    memRecordAudit({
      userId: actor?.userId || '',
      userName: actor?.name || 'Operador',
      userRole: actor?.role || '',
      ...audit,
    });
  }
}
