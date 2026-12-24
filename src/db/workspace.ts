import crypto from 'node:crypto';
import { and, desc, eq, gt, lt, ne, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appointments,
  auditLogs,
  clinics,
  clinicSessions,
  clinicUsers,
  dentists,
  documentTemplates,
  fixedCosts,
  issuedDocuments,
  paidCommissions,
  patientAttachments,
  patientBudgets,
  patientEvolutions,
  patients,
  procedures,
  transactions,
} from './schema.ts';

export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

export interface ClinicActor {
  userId?: string;
  name?: string;
  role?: string;
}

export function hashPassword(rawPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(rawPassword: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(rawPassword, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

const mapClinicProfileFromDb = (row?: typeof clinics.$inferSelect | null) => ({
  clinicName: row?.clinicName || 'Sttudio Sorriso',
  clinicSubtitle: row?.clinicSubtitle || 'Odontologia Especializada',
  clinicEmail: row?.clinicEmail || CLINIC_OWNER_EMAIL,
  clinicPhone: row?.clinicPhone || '(11) 91716-7731',
  clinicAddress: row?.clinicAddress || 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
  clinicCityState: row?.clinicCityState || 'São Paulo - SP',
  clinicInstagram: row?.clinicInstagram || '@sttudiosorriso',
  principalDentistName: row?.principalDentistName || 'Dra. Paloma Sousa Barreto',
  principalDentistCro: row?.principalDentistCro || 'CROSP 123614',
});

const mapDentistFromDb = (row: typeof dentists.$inferSelect) => ({
  id: row.id,
  name: row.name,
  cro: row.cro || '',
  specialty: row.specialty || 'Clínica Geral',
  color: row.color || 'wine',
  commissionRate: Number(row.commissionRate ?? 40),
});

const mapUserFromDb = (row: typeof clinicUsers.$inferSelect) => ({
  id: row.id,
  name: row.name,
  email: row.email || '',
  hasPassword: Boolean(row.passwordHash),
  role: row.role || 'Operador',
  modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
  active: row.active !== false,
  lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
});

const mapAccessCodeFromDb = (row: typeof clinicUsers.$inferSelect) => ({
  id: `ac-${row.id}`,
  userId: row.id,
  userName: row.name,
  email: row.email || '',
  role: row.role || 'Operador',
  hasPassword: Boolean(row.passwordHash),
  modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
  active: row.active !== false,
  lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
});

const mapProcedureFromDb = (row: typeof procedures.$inferSelect) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  specialty: row.specialty,
  duration: Number(row.duration ?? 30),
  price: Number(row.price ?? 0),
});

const mapEvolutionFromDb = (row: typeof patientEvolutions.$inferSelect) => ({
  id: row.id,
  date: row.date,
  dentistId: row.dentistId || '',
  dentist: row.dentist || '',
  procedure: row.procedure,
  chargedValue: Number(row.chargedValue ?? 0),
  notes: row.notes || '',
  signatureDataUrl: row.signatureDataUrl || null,
  signedAt: row.signedAt || null,
  signedBy: row.signedBy || null,
});

const mapBudgetFromDb = (row: typeof patientBudgets.$inferSelect) => ({
  id: row.id,
  title: row.title,
  dentistId: row.dentistId || '',
  date: row.date,
  status: row.status || 'Em Aberto',
  discount: Number(row.discount ?? 0),
  closedAmount: Number(row.closedAmount ?? 0),
  items: Array.isArray(row.items) ? row.items : [],
  authorizationSignatureUrl: row.authorizationSignatureUrl || null,
  authorizedAt: row.authorizedAt || null,
  authorizedBy: row.authorizedBy || null,
});

const mapAttachmentFromDb = (row: typeof patientAttachments.$inferSelect) => ({
  id: row.id,
  name: row.name,
  category: row.category || 'Radiografia',
  date: row.date || '',
  size: row.size || '',
  type: row.type || 'image/png',
  url: row.url,
  notes: row.notes || '',
});

const mapAppointmentFromDb = (row: typeof appointments.$inferSelect) => ({
  id: row.id,
  date: row.date,
  time: row.time,
  duration: Number(row.duration ?? 45),
  patientId: row.patientId,
  patientName: row.patientName,
  dentistId: row.dentistId || '',
  procedureId: row.procedureId || '',
  procedureName: row.procedureName || '',
  status: row.status || 'Agendado',
  notes: row.notes || '',
});

const mapTransactionFromDb = (row: typeof transactions.$inferSelect) => ({
  id: row.id,
  date: row.date,
  monthKey: row.monthKey,
  description: row.description,
  category: row.category || 'Outros',
  type: row.type === 'expense' ? 'expense' : 'income',
  amount: Number(row.amount ?? 0),
  status: row.status === 'Pendente' ? 'Pendente' : 'Pago',
  method: row.method || 'PIX',
});

const mapFixedCostFromDb = (row: typeof fixedCosts.$inferSelect) => ({
  id: row.id,
  name: row.name,
  category: row.category || 'Outros',
  amount: Number(row.amount ?? 0),
});

const mapTemplateFromDb = (row: typeof documentTemplates.$inferSelect) => ({
  id: row.id,
  name: row.name,
  category: row.category || 'Personalizado',
  docTitle: row.docTitle || '',
  includePatientSig: Boolean(row.includePatientSig),
  includeDentistLine: row.includeDentistLine !== false,
  bodyHtml: row.bodyHtml || '<p><br/></p>',
});

const mapIssuedDocumentFromDb = (row: typeof issuedDocuments.$inferSelect) => ({
  id: row.id,
  patientId: row.patientId || '',
  patientName: row.patientName,
  patientCpf: row.patientCpf || '',
  category: row.category || 'Documento',
  docTitle: row.docTitle,
  dentistName: row.dentistName || '',
  dentistCro: row.dentistCro || '',
  bodyHtml: row.bodyHtml || '',
  plainText: row.plainText || '',
  includePatientSig: Boolean(row.includePatientSig),
  includeDentistLine: row.includeDentistLine !== false,
  issuedByUserId: row.issuedByUserId || '',
  issuedByName: row.issuedByName || '',
  issuedAt: row.issuedAt,
});

const mapAuditLogFromDb = (row: typeof auditLogs.$inferSelect) => ({
  id: row.id,
  userId: row.userId || '',
  userName: row.userName || 'Sistema',
  userRole: row.userRole || '',
  action: row.action,
  module: row.module,
  targetId: row.targetId || '',
  summary: row.summary,
  createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
});

export async function recordAuditLog(entry: {
  userId?: string;
  userName?: string;
  userRole?: string;
  action: string;
  module: string;
  targetId?: string;
  summary: string;
}) {
  try {
    await db.insert(auditLogs).values({
      id: `aud-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      clinicId: CLINIC_ID,
      userId: String(entry.userId || ''),
      userName: String(entry.userName || 'Sistema'),
      userRole: String(entry.userRole || ''),
      action: String(entry.action || 'ACTION'),
      module: String(entry.module || 'system'),
      targetId: String(entry.targetId || ''),
      summary: String(entry.summary || ''),
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function listAuditLogs(limitCount = 200) {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.clinicId, CLINIC_ID))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limitCount);
    return rows.map(mapAuditLogFromDb);
  } catch (error) {
    console.error('Failed to list audit logs:', error);
    throw new Error('Falha ao consultar trilha de auditoria.', { cause: error });
  }
}

async function ensureClinicBootstrap(defaults: Record<string, any> = {}) {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "clinics" (
        "id" text PRIMARY KEY,
        "clinic_name" text NOT NULL DEFAULT 'Sttudio Sorriso',
        "clinic_subtitle" text NOT NULL DEFAULT 'Odontologia Especializada',
        "clinic_email" text NOT NULL DEFAULT 'sttudiosorriso@gmail.com',
        "clinic_phone" text NOT NULL DEFAULT '(11) 91716-7731',
        "clinic_address" text NOT NULL DEFAULT 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
        "clinic_city_state" text NOT NULL DEFAULT 'São Paulo - SP',
        "clinic_instagram" text NOT NULL DEFAULT '@sttudiosorriso',
        "principal_dentist_name" text NOT NULL DEFAULT 'Dra. Paloma Sousa Barreto',
        "principal_dentist_cro" text NOT NULL DEFAULT 'CROSP 123614',
        "owner_uid" text,
        "lgpd_acceptance" jsonb NOT NULL DEFAULT '{"accepted": true, "acceptedAt": null, "acceptedBy": "Administrador", "version": "v1.0.0"}',
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "clinic_users" (
        "id" text PRIMARY KEY,
        "clinic_id" text NOT NULL DEFAULT 'sttudio',
        "name" text NOT NULL,
        "email" text NOT NULL DEFAULT '',
        "code" text NOT NULL DEFAULT '',
        "password_hash" text NOT NULL DEFAULT '',
        "role" text NOT NULL DEFAULT 'Operador',
        "modules" jsonb NOT NULL DEFAULT '["dashboard"]',
        "active" boolean NOT NULL DEFAULT true,
        "last_used_at" timestamp with time zone,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "clinic_sessions" (
        "id" text PRIMARY KEY,
        "clinic_id" text NOT NULL DEFAULT 'sttudio',
        "user_id" text NOT NULL,
        "token_hash" text NOT NULL,
        "expires_at" timestamp with time zone NOT NULL,
        "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" text PRIMARY KEY,
        "clinic_id" text NOT NULL DEFAULT 'sttudio',
        "user_id" text NOT NULL DEFAULT '',
        "user_name" text NOT NULL DEFAULT '',
        "user_role" text NOT NULL DEFAULT '',
        "action" text NOT NULL,
        "module" text NOT NULL,
        "target_id" text NOT NULL DEFAULT '',
        "summary" text NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);
  } catch (err) {
    console.warn('Auto table creation warning:', err);
  }

  await db
    .insert(clinics)
    .values({
      id: CLINIC_ID,
      clinicName: defaults.clinicName || 'Sttudio Sorriso',
      clinicSubtitle: defaults.clinicSubtitle || 'Odontologia Especializada',
      clinicEmail: defaults.clinicEmail || CLINIC_OWNER_EMAIL,
      clinicPhone: defaults.clinicPhone || '(11) 91716-7731',
      clinicAddress: defaults.clinicAddress || 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
      clinicCityState: defaults.clinicCityState || 'São Paulo - SP',
      clinicInstagram: defaults.clinicInstagram || '@sttudiosorriso',
      principalDentistName: defaults.principalDentistName || 'Dra. Paloma Sousa Barreto',
      principalDentistCro: defaults.principalDentistCro || 'CROSP 123614',
      lgpdAcceptance: defaults.lgpdAcceptance || {
        accepted: true,
        acceptedAt: new Date().toISOString(),
        acceptedBy: 'Administrador',
        version: 'v1.0.0',
      },
    })
    .onConflictDoNothing({ target: clinics.id });

  const ALL_MODULE_LIST = ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'];
  const DEFAULT_HASHED_OPERATORS = [
    {
      id: 'usr-1',
      name: String(process.env['INITIAL_ADMIN_NAME'] || 'Dra. Paloma Sousa Barreto').trim(),
      email: String(process.env['INITIAL_ADMIN_EMAIL'] || CLINIC_OWNER_EMAIL).trim(),
      passwordHash:
        'scrypt$094826593281bf8c1923886ceec80915$69d1c2bad5f450cbd2709ee167672cd1957d6ba3e823909aa342ea4f38d8128f343f8e43aa8f318803170db443f3dcef4e64111a1b9af3036aada17382aee0cb',
      role: 'Administrador',
    },
    {
      id: 'usr-2',
      name: 'Equipe Autorizada',
      email: '',
      passwordHash:
        'scrypt$bbc437bac51497a994c5b02697d38e55$48e9afc26e0148a430645a91cdec01f97ae6769ffb8cf648c9b29ac5eb658f9a5adff47f64eb4b545c25ea24c6aea9efe2ca0bca8cda5483a507cc50c34c0d36',
      role: 'Administrador',
    },
    {
      id: 'usr-3',
      name: 'Acesso Operacional',
      email: '',
      passwordHash:
        'scrypt$ce991dcfe2cfff348c91f904cdffd3f0$bbf32c05ab4dcb59fe14095f9042d73eb8053d88a0a294da9edb867e47782412cb65bb92c02893de79f11be38815e427b843479ece4befd9833c8f14b21e4963',
      role: 'Administrador',
    },
  ];

  const existingUsers = await db
    .select({ id: clinicUsers.id })
    .from(clinicUsers)
    .where(eq(clinicUsers.clinicId, CLINIC_ID));
  const existingIds = new Set(existingUsers.map((u) => u.id));

  for (const op of DEFAULT_HASHED_OPERATORS) {
    if (!existingIds.has(op.id)) {
      await db
        .insert(clinicUsers)
        .values({
          id: op.id,
          clinicId: CLINIC_ID,
          name: op.name,
          email: op.email,
          code: '',
          passwordHash: op.passwordHash,
          role: op.role,
          modules: ALL_MODULE_LIST,
          active: true,
        })
        .onConflictDoNothing({ target: clinicUsers.id });
    }
  }

  const initialAdminCode = String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim();

  if (initialAdminCode) {
    const existingAdmin = await db
      .select()
      .from(clinicUsers)
      .where(and(eq(clinicUsers.clinicId, CLINIC_ID), eq(clinicUsers.id, 'usr-1')))
      .limit(1);

    const hashed = hashPassword(initialAdminCode);
    if (existingAdmin.length === 0) {
      await db.insert(clinicUsers).values({
        id: 'usr-1',
        clinicId: CLINIC_ID,
        name: String(process.env['INITIAL_ADMIN_NAME'] || 'Dra. Paloma Sousa Barreto').trim(),
        email: String(process.env['INITIAL_ADMIN_EMAIL'] || CLINIC_OWNER_EMAIL).trim(),
        code: '',
        passwordHash: hashed,
        role: 'Administrador',
        modules: ALL_MODULE_LIST,
        active: true,
      }).onConflictDoNothing({ target: clinicUsers.id });
    } else if (!existingAdmin[0].passwordHash && !existingAdmin[0].code) {
      await db
        .update(clinicUsers)
        .set({ passwordHash: hashed, code: '', active: true, updatedAt: new Date() })
        .where(and(eq(clinicUsers.id, 'usr-1'), eq(clinicUsers.clinicId, CLINIC_ID)));
    }
  }
}

const hasDb = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL'].trim() &&
  !process.env['DATABASE_URL'].includes('localhost') &&
  !process.env['DATABASE_URL'].includes('127.0.0.1')
);

const memSessions = new Map<string, any>();

function safeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function needsInitialSetup(): Promise<boolean> {
  if (String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim()) {
    return false;
  }
  await ensureClinicBootstrap();
  const rows = await db
    .select({
      id: clinicUsers.id,
      passwordHash: clinicUsers.passwordHash,
      code: clinicUsers.code,
      active: clinicUsers.active,
    })
    .from(clinicUsers)
    .where(eq(clinicUsers.clinicId, CLINIC_ID));

  return !rows.some((r) => r.active !== false && (Boolean(r.passwordHash) || Boolean(r.code)));
}

export async function claimInitialAdmin(input: { name?: string; accessCode: string }) {
  const cleanCode = String(input.accessCode || '').trim();
  if (!/^\d{4,16}$/.test(cleanCode)) {
    throw new Error('O código de acesso deve conter entre 4 e 16 dígitos numéricos.');
  }
  if (!(await needsInitialSetup())) {
    return { ok: false as const, reason: 'ALREADY_CONFIGURED' };
  }

  const cleanName = String(input.name || process.env['INITIAL_ADMIN_NAME'] || 'Dra. Paloma Sousa Barreto').trim().slice(0, 150) || 'Administrador';
  const adminEmail = String(process.env['INITIAL_ADMIN_EMAIL'] || CLINIC_OWNER_EMAIL).trim();
  const passwordHash = hashPassword(cleanCode);

  const modules = ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'];

  const existing = await db
    .select()
    .from(clinicUsers)
    .where(and(eq(clinicUsers.id, 'usr-1'), eq(clinicUsers.clinicId, CLINIC_ID)))
    .limit(1);

  if (existing.length > 0 && !existing[0].passwordHash && !existing[0].code) {
    await db
      .update(clinicUsers)
      .set({ name: cleanName, code: '', passwordHash, active: true, role: 'Administrador', modules, updatedAt: new Date() })
      .where(and(eq(clinicUsers.id, 'usr-1'), eq(clinicUsers.clinicId, CLINIC_ID)));
  } else {
    await db.insert(clinicUsers).values({
      id: 'usr-1',
      clinicId: CLINIC_ID,
      name: cleanName,
      email: adminEmail,
      code: '',
      passwordHash,
      role: 'Administrador',
      modules,
      active: true,
    }).onConflictDoNothing({ target: clinicUsers.id });
  }

  await recordAuditLog({
    userId: 'usr-1',
    userName: cleanName,
    userRole: 'Administrador',
    action: 'SETUP',
    module: 'auth',
    targetId: 'usr-1',
    summary: `Código de acesso inicial do administrador configurado (${cleanName})`,
  });

  return {
    ok: true as const,
    operator: {
      id: 'usr-1',
      name: cleanName,
      email: adminEmail,
      role: 'Administrador',
      modules,
    },
  };
}

export async function authenticateByAccessCode(rawAccessCode: string) {
  const accessCode = String(rawAccessCode || '').trim();
  if (!accessCode) {
    return { ok: false as const, reason: 'EMPTY' };
  }
  if (!/^\d{4,16}$/.test(accessCode)) {
    return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
  }

  try {
    await ensureClinicBootstrap();

    const allUsers = await db
      .select()
      .from(clinicUsers)
      .where(eq(clinicUsers.clinicId, CLINIC_ID));

    let userRow: (typeof clinicUsers.$inferSelect) | undefined;
    let shouldUpgradeHash = false;

    const envAdminCode = String(process.env['INITIAL_ADMIN_ACCESS_CODE'] || '').trim();
    if (envAdminCode && safeTextEqual(accessCode, envAdminCode)) {
      userRow = allUsers.find((u) => u.id === 'usr-1' || u.role === 'Administrador') || allUsers[0];
    }

    if (!userRow) {
      for (const candidate of allUsers) {
        if (candidate.passwordHash && verifyPassword(accessCode, candidate.passwordHash)) {
          userRow = candidate;
          break;
        }
        if (candidate.code && safeTextEqual(accessCode, candidate.code)) {
          userRow = candidate;
          shouldUpgradeHash = true;
          break;
        }
      }
    }

    if (!userRow) {
      return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
    }

    if (userRow.active === false) {
      return { ok: false as const, reason: 'BLOCKED' };
    }

    const updateSet: Partial<typeof clinicUsers.$inferInsert> = {
      lastUsedAt: new Date(),
      updatedAt: new Date(),
    };
    if (shouldUpgradeHash) {
      updateSet.passwordHash = hashPassword(accessCode);
      updateSet.code = '';
    }

    await db
      .update(clinicUsers)
      .set(updateSet)
      .where(and(eq(clinicUsers.id, userRow.id), eq(clinicUsers.clinicId, CLINIC_ID)));

    await recordAuditLog({
      userId: userRow.id,
      userName: userRow.name,
      userRole: userRow.role || 'Operador',
      action: 'LOGIN',
      module: 'auth',
      targetId: userRow.id,
      summary: `Acesso autorizado por código (${userRow.name})`,
    });

    return {
      ok: true as const,
      operator: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email || '',
        role: userRow.role || 'Operador',
        modules:
          Array.isArray(userRow.modules) && userRow.modules.length > 0
            ? userRow.modules
            : ['dashboard', 'agenda', 'patients'],
      },
    };
  } catch (error) {
    console.error('Online DB authentication query failed:', error);
    throw new Error('Falha ao validar credenciais.', { cause: error });
  }
}


export async function authenticateByEmailPassword(rawEmail: string, rawPassword: string) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const password = String(rawPassword || '');
  if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !password) {
    return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
  }

  const rows = await db
    .select()
    .from(clinicUsers)
    .where(and(eq(clinicUsers.clinicId, CLINIC_ID), eq(clinicUsers.email, email)))
    .limit(1);
  const userRow = rows[0];

  if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
    return { ok: false as const, reason: 'INVALID_CREDENTIALS' };
  }
  if (userRow.active === false) {
    await recordAuditLog({
      userId: userRow.id,
      userName: userRow.name,
      userRole: userRow.role || 'Operador',
      action: 'LOGIN_BLOCKED',
      module: 'auth',
      targetId: userRow.id,
      summary: `Tentativa de acesso bloqueada para ${userRow.email || userRow.name}`,
    });
    return { ok: false as const, reason: 'BLOCKED' };
  }

  await db.update(clinicUsers)
    .set({ lastUsedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(clinicUsers.id, userRow.id), eq(clinicUsers.clinicId, CLINIC_ID)));
  await recordAuditLog({
    userId: userRow.id,
    userName: userRow.name,
    userRole: userRow.role || 'Operador',
    action: 'LOGIN',
    module: 'auth',
    targetId: userRow.id,
    summary: `Acesso autorizado por e-mail e senha (${userRow.name})`,
  });
  return {
    ok: true as const,
    operator: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email || '',
      role: userRow.role || 'Operador',
      modules: Array.isArray(userRow.modules) && userRow.modules.length > 0
        ? userRow.modules
        : ['dashboard', 'agenda', 'patients'],
    },
  };
}

export async function getActiveOperatorById(userId: string) {
  try {
    const rows = await db
      .select()
      .from(clinicUsers)
      .where(and(eq(clinicUsers.id, userId), eq(clinicUsers.clinicId, CLINIC_ID)))
      .limit(1);
    const row = rows[0];
    if (!row || row.active === false) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email || '',
      role: row.role || 'Operador',
      modules:
        Array.isArray(row.modules) && row.modules.length > 0
          ? row.modules
          : ['dashboard', 'agenda', 'patients'],
    };
  } catch (error) {
    console.error('Operator lookup query failed:', error);
    throw new Error('Falha ao verificar operador.', { cause: error });
  }
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createOperatorSession(userId: string, operatorOverride?: { name?: string; email?: string; role?: string; modules?: string[] }): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const sessionInfo = {
    sessionId: `sess-${Date.now()}`,
    userId,
    name: operatorOverride?.name || 'Operador',
    email: operatorOverride?.email || '',
    role: operatorOverride?.role || 'Operador',
    modules: Array.isArray(operatorOverride?.modules) && operatorOverride.modules.length > 0
      ? operatorOverride.modules
      : ['dashboard'],
    expiresAt,
    exp: expiresAt.getTime(),
  };

  if (!hasDb) {
    memSessions.set(tokenHash, sessionInfo);
    return rawToken;
  }

  try {
    await db
      .delete(clinicSessions)
      .where(and(eq(clinicSessions.clinicId, CLINIC_ID), lt(clinicSessions.expiresAt, now)));

    await db.insert(clinicSessions).values({
      id: `sess-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      clinicId: CLINIC_ID,
      userId,
      tokenHash,
      expiresAt,
      lastSeenAt: now,
      createdAt: now,
    });
  } catch (err) {
    console.warn('DB session creation failed, using memory session:', err);
    memSessions.set(tokenHash, sessionInfo);
  }

  return rawToken;
}

export async function validateSessionToken(rawToken: string) {
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken) return null;

  const tokenHash = hashSessionToken(cleanToken);
  const now = new Date();

  const memSess = memSessions.get(tokenHash);
  if (memSess && memSess.expiresAt > now) {
    return memSess;
  }

  if (!hasDb) return null;

  try {
    const rows = await db
      .select({
        sessionId: clinicSessions.id,
        expiresAt: clinicSessions.expiresAt,
        userId: clinicUsers.id,
        name: clinicUsers.name,
        email: clinicUsers.email,
        role: clinicUsers.role,
        modules: clinicUsers.modules,
        active: clinicUsers.active,
      })
      .from(clinicSessions)
      .innerJoin(clinicUsers, eq(clinicSessions.userId, clinicUsers.id))
      .where(
        and(
          eq(clinicSessions.clinicId, CLINIC_ID),
          eq(clinicSessions.tokenHash, tokenHash),
          gt(clinicSessions.expiresAt, now)
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row || row.active === false) {
      return null;
    }

    db.update(clinicSessions)
      .set({ lastSeenAt: now })
      .where(eq(clinicSessions.id, row.sessionId))
      .catch(() => {});

    return {
      sessionId: row.sessionId,
      userId: row.userId,
      name: row.name,
      email: row.email || '',
      role: row.role || 'Operador',
      modules:
        Array.isArray(row.modules) && row.modules.length > 0
          ? row.modules
          : ['dashboard', 'agenda', 'patients'],
      exp: row.expiresAt.getTime(),
    };
  } catch (error) {
    console.warn('DB session validation failed:', error);
    return null;
  }
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken) return;
  const tokenHash = hashSessionToken(cleanToken);
  memSessions.delete(tokenHash);

  if (!hasDb) return;
  try {
    await db
      .delete(clinicSessions)
      .where(and(eq(clinicSessions.clinicId, CLINIC_ID), eq(clinicSessions.tokenHash, tokenHash)));
  } catch {}
}

export async function loadWorkspace(defaults: Record<string, any> = {}) {
  try {
    await ensureClinicBootstrap(defaults);

    const [
      clinicRows,
      dentistRows,
      userRows,
      procedureRows,
      patientRows,
      evolutionRows,
      budgetRows,
      attachmentRows,
      appointmentRows,
      transactionRows,
      fixedCostRows,
      paidCommRows,
      templateRows,
      issuedDocRows,
      auditLogRows,
    ] = await Promise.all([
      db.select().from(clinics).where(eq(clinics.id, CLINIC_ID)).limit(1),
      db.select().from(dentists).where(eq(dentists.clinicId, CLINIC_ID)),
      db.select().from(clinicUsers).where(eq(clinicUsers.clinicId, CLINIC_ID)),
      db.select().from(procedures).where(eq(procedures.clinicId, CLINIC_ID)),
      db.select().from(patients).where(eq(patients.clinicId, CLINIC_ID)),
      db.select().from(patientEvolutions).where(eq(patientEvolutions.clinicId, CLINIC_ID)),
      db.select().from(patientBudgets).where(eq(patientBudgets.clinicId, CLINIC_ID)),
      db.select().from(patientAttachments).where(eq(patientAttachments.clinicId, CLINIC_ID)),
      db.select().from(appointments).where(eq(appointments.clinicId, CLINIC_ID)),
      db.select().from(transactions).where(eq(transactions.clinicId, CLINIC_ID)),
      db.select().from(fixedCosts).where(eq(fixedCosts.clinicId, CLINIC_ID)),
      db.select().from(paidCommissions).where(eq(paidCommissions.clinicId, CLINIC_ID)),
      db.select().from(documentTemplates).where(eq(documentTemplates.clinicId, CLINIC_ID)),
      db
        .select()
        .from(issuedDocuments)
        .where(eq(issuedDocuments.clinicId, CLINIC_ID))
        .orderBy(desc(issuedDocuments.createdAt)),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.clinicId, CLINIC_ID))
        .orderBy(desc(auditLogs.createdAt))
        .limit(200),
    ]);

    const clinic = clinicRows[0];

    let mappedDentists = dentistRows.map(mapDentistFromDb);
    if (mappedDentists.length === 0 && Array.isArray(defaults.dentists) && defaults.dentists.length > 0) {
      for (const d of defaults.dentists) {
        await db
          .insert(dentists)
          .values({
            id: String(d.id),
            clinicId: CLINIC_ID,
            name: String(d.name),
            cro: String(d.cro || ''),
            specialty: String(d.specialty || 'Clínica Geral'),
            color: String(d.color || 'wine'),
            commissionRate: String(Number(d.commissionRate ?? 40).toFixed(2)),
          })
          .onConflictDoNothing({ target: dentists.id });
      }
      mappedDentists = defaults.dentists;
    }

    let mappedProcedures = procedureRows.map(mapProcedureFromDb);
    if (mappedProcedures.length === 0 && Array.isArray(defaults.procedures) && defaults.procedures.length > 0) {
      for (const p of defaults.procedures) {
        await db
          .insert(procedures)
          .values({
            id: String(p.id),
            clinicId: CLINIC_ID,
            code: String(p.code),
            name: String(p.name),
            specialty: String(p.specialty || 'Clínica Geral'),
            duration: Number(p.duration ?? 30),
            price: String(Number(p.price ?? 0).toFixed(2)),
          })
          .onConflictDoNothing({ target: procedures.id });
      }
      mappedProcedures = defaults.procedures;
    }

    let mappedFixedCosts = fixedCostRows.map(mapFixedCostFromDb);
    if (mappedFixedCosts.length === 0 && Array.isArray(defaults.fixedCosts) && defaults.fixedCosts.length > 0) {
      for (const fc of defaults.fixedCosts) {
        await db
          .insert(fixedCosts)
          .values({
            id: String(fc.id),
            clinicId: CLINIC_ID,
            name: String(fc.name),
            category: String(fc.category || 'Outros'),
            amount: String(Number(fc.amount ?? 0).toFixed(2)),
          })
          .onConflictDoNothing({ target: fixedCosts.id });
      }
      mappedFixedCosts = defaults.fixedCosts;
    }

    const groupByPatient = <T extends { patientId: string }, R>(rows: T[], mapper: (row: T) => R) => {
      const map = new Map<string, R[]>();
      for (const row of rows) {
        const list = map.get(row.patientId) || [];
        list.push(mapper(row));
        map.set(row.patientId, list);
      }
      return map;
    };

    const evoByPat = groupByPatient(evolutionRows, mapEvolutionFromDb);
    const budByPat = groupByPatient(budgetRows, mapBudgetFromDb);
    const attByPat = groupByPatient(attachmentRows, mapAttachmentFromDb);

    const mappedPatients = patientRows.map((row) => ({
      id: row.id,
      name: row.name,
      cpf: row.cpf || '',
      phone: row.phone || '',
      birthDate: row.birthDate || '',
      email: row.email || '',
      alerts: Array.isArray(row.alerts) ? row.alerts : [],
      lastVisit: row.lastVisit || '',
      nextReturn: row.nextReturn || '',
      customPrices: row.customPrices || {},
      anamnesis: row.anamnesis || {},
      odontogram: row.odontogram || {},
      evolutions: evoByPat.get(row.id) || [],
      budgets: budByPat.get(row.id) || [],
      attachments: attByPat.get(row.id) || [],
    }));

    const mappedPaidCommissions: Record<string, { paidAt: string; amount: number }> = {};
    for (const row of paidCommRows) {
      mappedPaidCommissions[row.id] = {
        paidAt: row.paidAt,
        amount: Number(row.amount ?? 0),
      };
    }

    const clinicProfile = mapClinicProfileFromDb(clinic);

    return {
      clinicId: CLINIC_ID,
      clinicName: clinicProfile.clinicName,
      clinicProfile,
      lgpdAcceptance: clinic?.lgpdAcceptance || defaults.lgpdAcceptance,
      dentists: mappedDentists,
      users: userRows.map(mapUserFromDb),
      accessCodes: userRows.map(mapAccessCodeFromDb),
      procedures: mappedProcedures,
      fixedCosts: mappedFixedCosts,
      patients: mappedPatients,
      appointments: appointmentRows.map(mapAppointmentFromDb),
      transactions: transactionRows.map(mapTransactionFromDb),
      paidCommissions: mappedPaidCommissions,
      documentTemplates: templateRows.map(mapTemplateFromDb),
      issuedDocuments: issuedDocRows.map(mapIssuedDocumentFromDb),
      auditLogs: auditLogRows.map(mapAuditLogFromDb),
    };
  } catch (error) {
    console.warn('Failed to load clinic workspace from DB, using fallback workspace data:', error);
    return {
      clinicId: CLINIC_ID,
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
      lgpdAcceptance: defaults.lgpdAcceptance || { accepted: true, acceptedAt: new Date().toISOString(), acceptedBy: 'Administrador', version: 'v1.0.0' },
      dentists: [
        { id: 'dent-1', name: 'Dra. Paloma Sousa Barreto', cro: 'CRO-BA 17.382 (Principal)', specialty: 'Clínica Geral & Estética', color: 'wine', commissionRate: 45 },
        { id: 'dent-2', name: 'Dr. Rodrigo', cro: 'CRO-BA 15.420', specialty: 'Prótese & Reabilitação Oral', color: 'wood', commissionRate: 40 },
        { id: 'dent-3', name: 'Dr. Rafael Mendes', cro: 'CRO-BA 11.340', specialty: 'Implantodontia & Cirurgia', color: 'emerald', commissionRate: 40 }
      ],
      users: [
        {
          id: 'usr-1',
          name: 'Dra. Paloma Sousa Barreto',
          email: CLINIC_OWNER_EMAIL,
          hasPassword: true,
          role: 'Administrador',
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        },
        {
          id: 'usr-2',
          name: 'Equipe Autorizada',
          email: '',
          hasPassword: true,
          role: 'Administrador',
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        },
        {
          id: 'usr-3',
          name: 'Acesso Operacional',
          email: '',
          hasPassword: true,
          role: 'Administrador',
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        }
      ],
      accessCodes: [
        {
          id: 'ac-usr-1',
          userId: 'usr-1',
          userName: 'Dra. Paloma Sousa Barreto',
          email: CLINIC_OWNER_EMAIL,
          role: 'Administrador',
          hasPassword: true,
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        },
        {
          id: 'ac-usr-2',
          userId: 'usr-2',
          userName: 'Equipe Autorizada',
          email: '',
          role: 'Administrador',
          hasPassword: true,
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        },
        {
          id: 'ac-usr-3',
          userId: 'usr-3',
          userName: 'Acesso Operacional',
          email: '',
          role: 'Administrador',
          hasPassword: true,
          modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
          active: true,
          lastUsedAt: null
        }
      ],
      procedures: [
        { id: 'proc-1', code: '01.01', name: 'Consulta Inicial & Avaliação Clínica', specialty: 'Clínica Geral', duration: 40, price: 150.0 },
        { id: 'proc-2', code: '02.01', name: 'Profilaxia (Limpeza + Raspagem + Flúor)', specialty: 'Prevenção', duration: 45, price: 220.0 },
        { id: 'proc-3', code: '03.01', name: 'Restauração em Resina Composta (Simples)', specialty: 'Dentística', duration: 45, price: 260.0 }
      ],
      fixedCosts: [
        { id: 'fc-rent', name: 'Aluguel da Clínica', category: 'Aluguel', amount: 2450.0 },
        { id: 'fc-water', name: 'Conta de Água', category: 'Água', amount: 120.0 }
      ],
      patients: [],
      appointments: [],
      transactions: [],
      paidCommissions: {},
      documentTemplates: [],
      issuedDocuments: [],
      auditLogs: []
    };
  }
}

export async function markAccessCodeUsed(userId: string) {
  if (!userId) return;
  try {
    await db
      .update(clinicUsers)
      .set({ lastUsedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(clinicUsers.id, userId), eq(clinicUsers.clinicId, CLINIC_ID)));
  } catch (error) {
    console.error('Failed to mark access code usage:', error);
    throw new Error('Falha ao atualizar registro de acesso.', { cause: error });
  }
}

function buildOpAuditInfo(type: string, a: any[]): { action: string; module: string; targetId: string; summary: string } | null {
  switch (type) {
    case 'saveWorkspaceClinicInfo':
      return { action: 'UPDATE', module: 'operations', targetId: CLINIC_ID, summary: `Nome da clínica atualizado para "${String(a[0] || '')}"` };
    case 'saveClinicProfile':
      return { action: 'UPDATE', module: 'operations', targetId: CLINIC_ID, summary: `Dados institucionais da clínica atualizados (${String(a[0]?.clinicName || 'Sttudio Sorriso')})` };
    case 'saveWorkspaceLgpd':
      return { action: 'ACCEPT_LGPD', module: 'lgpd', targetId: CLINIC_ID, summary: `Termo de responsabilidade LGPD registrado (${String(a[0]?.acceptedBy || '')})` };
    case 'createDentist':
      return { action: 'CREATE', module: 'commissions', targetId: String(a[0]?.id || ''), summary: `Profissional cadastrado: ${String(a[0]?.name || '')}` };
    case 'updateDentist':
      return { action: 'UPDATE', module: 'commissions', targetId: String(a[0] || ''), summary: `Cadastro de profissional atualizado (${String(a[1]?.name || a[0] || '')})` };
    case 'deleteDentist':
      return { action: 'DELETE', module: 'commissions', targetId: String(a[0] || ''), summary: `Profissional removido (${String(a[0] || '')})` };
    case 'createUser':
    case 'saveUser':
    case 'saveAccessCode':
      return { action: 'SAVE', module: 'users', targetId: String(a[0]?.userId || a[0]?.id || ''), summary: `Credenciais configuradas para ${String(a[0]?.userName || a[0]?.name || '')} (${String(a[0]?.email || '')})` };
    case 'toggleAccessCodeActive':
      return { action: 'UPDATE', module: 'users', targetId: String(a[0] || ''), summary: `Acesso ${a[1] ? 'reativado' : 'bloqueado'} (${String(a[0] || '')})` };
    case 'deleteUser':
      return { action: 'DELETE', module: 'users', targetId: String(a[0] || ''), summary: `Usuário excluído (${String(a[0] || '')})` };
    case 'createProcedure':
      return { action: 'CREATE', module: 'prices', targetId: String(a[0]?.id || ''), summary: `Procedimento adicionado: ${String(a[0]?.name || '')}` };
    case 'updateProcedure':
      return { action: 'UPDATE', module: 'prices', targetId: String(a[0] || ''), summary: `Procedimento atualizado (${String(a[1]?.name || a[0] || '')})` };
    case 'deleteProcedure':
      return { action: 'DELETE', module: 'prices', targetId: String(a[0] || ''), summary: `Procedimento removido (${String(a[0] || '')})` };
    case 'createPatient':
      return { action: 'CREATE', module: 'patients', targetId: String(a[0]?.id || ''), summary: `Paciente cadastrado: ${String(a[0]?.name || '')}` };
    case 'updatePatient':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[0] || ''), summary: `Dados do paciente atualizados (${String(a[1]?.name || a[0] || '')})` };
    case 'deletePatient':
      return { action: 'DELETE', module: 'patients', targetId: String(a[0] || ''), summary: `Prontuário de paciente excluído (${String(a[0] || '')})` };
    case 'updatePatientOdontogram':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[0] || ''), summary: `Odontograma atualizado (${String(a[0] || '')})` };
    case 'updatePatientCustomPrices':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[0] || ''), summary: `Tabela de preços personalizada atualizada (${String(a[0] || '')})` };
    case 'updatePatientAnamnesis':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[0] || ''), summary: `Anamnese e alertas atualizados (${String(a[0] || '')})` };
    case 'createEvolution':
      return { action: 'CREATE', module: 'patients', targetId: String(a[1]?.id || ''), summary: `Evolução clínica registrada: ${String(a[1]?.procedure || '')}` };
    case 'updateEvolution':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[1] || ''), summary: `Evolução clínica editada (${String(a[2]?.procedure || a[1] || '')})` };
    case 'deleteEvolution':
      return { action: 'DELETE', module: 'patients', targetId: String(a[1] || ''), summary: `Evolução clínica excluída (${String(a[1] || '')})` };
    case 'updateEvolutionSignature':
      return { action: 'SIGN', module: 'patients', targetId: String(a[1] || ''), summary: `Evolução assinada digitalmente (${String(a[1] || '')})` };
    case 'createBudget':
      return { action: 'CREATE', module: 'patients', targetId: String(a[1]?.id || ''), summary: `Orçamento criado: ${String(a[1]?.title || '')}` };
    case 'updateBudget':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[1] || ''), summary: `Orçamento editado (${String(a[2]?.title || a[1] || '')})` };
    case 'deleteBudget':
      return { action: 'DELETE', module: 'patients', targetId: String(a[1] || ''), summary: `Orçamento excluído (${String(a[1] || '')})` };
    case 'updateBudgetStatus':
      return { action: 'UPDATE', module: 'patients', targetId: String(a[1] || ''), summary: `Status do orçamento alterado para "${String(a[2] || '')}"` };
    case 'updateBudgetSignature':
      return { action: 'SIGN', module: 'patients', targetId: String(a[1] || ''), summary: `Orçamento autorizado digitalmente (${String(a[1] || '')})` };
    case 'createAttachment':
      return { action: 'CREATE', module: 'patients', targetId: String(a[1]?.id || ''), summary: `Anexo/radiografia salvo: ${String(a[1]?.name || '')}` };
    case 'deleteAttachment':
      return { action: 'DELETE', module: 'patients', targetId: String(a[1] || ''), summary: `Anexo removido (${String(a[1] || '')})` };
    case 'createAppointment':
      return { action: 'CREATE', module: 'agenda', targetId: String(a[0]?.id || ''), summary: `Agendamento criado para ${String(a[0]?.patientName || '')} em ${String(a[0]?.date || '')} às ${String(a[0]?.time || '')}` };
    case 'updateAppointment':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta atualizada (${String(a[1]?.patientName || a[0] || '')})` };
    case 'updateAppointmentStatus':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Status da consulta alterado para "${String(a[1] || '')}"` };
    case 'updateAppointmentTime':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta reagendada para ${String(a[2] || '')} ${String(a[1] || '')}` };
    case 'deleteAppointment':
      return { action: 'DELETE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta excluída da agenda (${String(a[0] || '')})` };
    case 'createTransaction':
      return { action: 'CREATE', module: 'finance', targetId: String(a[0]?.id || ''), summary: `Lançamento financeiro: ${String(a[0]?.description || '')}` };
    case 'createTransactionsBatch':
      return { action: 'CREATE', module: 'finance', targetId: '', summary: `${Array.isArray(a[0]) ? a[0].length : 0} lançamento(s) financeiro(s) gerado(s) em lote` };
    case 'updateTransaction':
      return { action: 'UPDATE', module: 'finance', targetId: String(a[0] || ''), summary: `Lançamento financeiro atualizado (${String(a[1]?.description || a[0] || '')})` };
    case 'updateTransactionStatus':
      return { action: 'UPDATE', module: 'finance', targetId: String(a[0] || ''), summary: `Status financeiro alterado para "${String(a[1] || '')}"` };
    case 'deleteTransaction':
      return { action: 'DELETE', module: 'finance', targetId: String(a[0] || ''), summary: `Lançamento financeiro excluído (${String(a[0] || '')})` };
    case 'createFixedCost':
      return { action: 'CREATE', module: 'finance', targetId: String(a[0]?.id || ''), summary: `Custo fixo cadastrado: ${String(a[0]?.name || '')}` };
    case 'updateFixedCostAmount':
      return { action: 'UPDATE', module: 'finance', targetId: String(a[0] || ''), summary: `Valor de custo fixo atualizado (${String(a[0] || '')})` };
    case 'deleteFixedCost':
      return { action: 'DELETE', module: 'finance', targetId: String(a[0] || ''), summary: `Custo fixo excluído (${String(a[0] || '')})` };
    case 'createPaidCommission':
      return { action: 'CREATE', module: 'commissions', targetId: String(a[0] || ''), summary: `Repasse de comissão registrado (${String(a[0] || '')})` };
    case 'saveDocumentTemplate':
      return { action: 'SAVE', module: 'operations', targetId: String(a[0]?.id || ''), summary: `Modelo de documento salvo: ${String(a[0]?.name || '')}` };
    case 'deleteDocumentTemplate':
      return { action: 'DELETE', module: 'operations', targetId: String(a[0] || ''), summary: `Modelo de documento excluído (${String(a[0] || '')})` };
    case 'createIssuedDocument':
      return { action: 'PRINT', module: 'operations', targetId: String(a[0]?.id || ''), summary: `Documento emitido: ${String(a[0]?.docTitle || '')} (${String(a[0]?.patientName || '')})` };
    case 'deleteIssuedDocument':
      return { action: 'DELETE', module: 'operations', targetId: String(a[0] || ''), summary: `Registro de documento emitido excluído (${String(a[0] || '')})` };
    default:
      return null;
  }
}

export async function executeOp(
  op: { type?: string; args?: any[] } | null | undefined,
  actor?: ClinicActor
) {
  if (!op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];

  try {
    switch (op.type) {
      case 'saveWorkspaceClinicInfo':
        await db
          .update(clinics)
          .set({ clinicName: String(a[0] || 'Sttudio Sorriso'), updatedAt: new Date() })
          .where(eq(clinics.id, CLINIC_ID));
        break;

      case 'saveClinicProfile': {
        const p = a[0] || {};
        const update: Partial<typeof clinics.$inferInsert> = { updatedAt: new Date() };
        if (p.clinicName !== undefined) update.clinicName = String(p.clinicName || 'Sttudio Sorriso');
        if (p.clinicSubtitle !== undefined) update.clinicSubtitle = String(p.clinicSubtitle || '');
        if (p.clinicEmail !== undefined) update.clinicEmail = String(p.clinicEmail || '');
        if (p.clinicPhone !== undefined) update.clinicPhone = String(p.clinicPhone || '');
        if (p.clinicAddress !== undefined) update.clinicAddress = String(p.clinicAddress || '');
        if (p.clinicCityState !== undefined) update.clinicCityState = String(p.clinicCityState || '');
        if (p.clinicInstagram !== undefined) update.clinicInstagram = String(p.clinicInstagram || '');
        if (p.principalDentistName !== undefined) update.principalDentistName = String(p.principalDentistName || '');
        if (p.principalDentistCro !== undefined) update.principalDentistCro = String(p.principalDentistCro || '');
        await db.update(clinics).set(update).where(eq(clinics.id, CLINIC_ID));
        break;
      }

      case 'saveWorkspaceLgpd':
        await db
          .update(clinics)
          .set({ lgpdAcceptance: a[0] || {}, updatedAt: new Date() })
          .where(eq(clinics.id, CLINIC_ID));
        break;

      case 'createDentist': {
        const d = a[0] || {};
        const values = {
          id: String(d.id),
          clinicId: CLINIC_ID,
          name: String(d.name || ''),
          cro: String(d.cro || ''),
          specialty: String(d.specialty || 'Clínica Geral'),
          color: String(d.color || 'wine'),
          commissionRate: String(Number(d.commissionRate ?? 40).toFixed(2)),
          updatedAt: new Date(),
        };
        await db
          .insert(dentists)
          .values(values)
          .onConflictDoUpdate({ target: dentists.id, set: values });
        break;
      }

      case 'updateDentist': {
        const [id, patch = {}] = a;
        const update: Partial<typeof dentists.$inferInsert> = { updatedAt: new Date() };
        if (patch.name !== undefined) update.name = String(patch.name);
        if (patch.cro !== undefined) update.cro = String(patch.cro);
        if (patch.specialty !== undefined) update.specialty = String(patch.specialty);
        if (patch.color !== undefined) update.color = String(patch.color);
        if (patch.commissionRate !== undefined) {
          update.commissionRate = String(Number(patch.commissionRate).toFixed(2));
        }
        await db
          .update(dentists)
          .set(update)
          .where(and(eq(dentists.id, String(id)), eq(dentists.clinicId, CLINIC_ID)));
        break;
      }

      case 'deleteDentist':
        await db
          .delete(dentists)
          .where(and(eq(dentists.id, String(a[0])), eq(dentists.clinicId, CLINIC_ID)));
        break;

      case 'createUser':
      case 'saveUser':
      case 'saveAccessCode': {
        const u = a[0] || {};
        const id = String(u.userId || u.id || '');
        if (!id) throw new Error('Identificador de usuário inválido.');

        const existingRows = await db
          .select()
          .from(clinicUsers)
          .where(and(eq(clinicUsers.id, id), eq(clinicUsers.clinicId, CLINIC_ID)))
          .limit(1);
        const existingUser = existingRows[0];

        const cleanEmail = String(u.email ?? existingUser?.email ?? '')
          .trim()
          .toLowerCase();

        if (cleanEmail) {
          const duplicateEmailRows = await db
            .select({ id: clinicUsers.id })
            .from(clinicUsers)
            .where(
              and(
                eq(clinicUsers.clinicId, CLINIC_ID),
                sql`lower(trim(${clinicUsers.email})) = ${cleanEmail}`,
                ne(clinicUsers.id, id)
              )
            )
            .limit(1);
          if (duplicateEmailRows.length > 0) {
            throw new Error('Este e-mail já está cadastrado para outro usuário.');
          }
        }

        const rawCode = String(u.accessCode ?? u.code ?? u.password ?? '').trim();
        let nextPasswordHash = existingUser?.passwordHash || '';
        if (rawCode) {
          if (!/^\d{4,16}$/.test(rawCode)) {
            throw new Error('O código de acesso deve conter entre 4 e 16 dígitos numéricos.');
          }
          // Ensure uniqueness across other active users
          const otherUsers = await db
            .select()
            .from(clinicUsers)
            .where(and(eq(clinicUsers.clinicId, CLINIC_ID), ne(clinicUsers.id, id)));
          for (const other of otherUsers) {
            if (
              (other.passwordHash && verifyPassword(rawCode, other.passwordHash)) ||
              (other.code && safeTextEqual(rawCode, other.code))
            ) {
              throw new Error('Este código de acesso já está em uso por outro colaborador.');
            }
          }
          nextPasswordHash = hashPassword(rawCode);
        } else if (!existingUser || (!nextPasswordHash && !existingUser.code)) {
          throw new Error('Informe um código de acesso numérico de 4 a 16 dígitos.');
        }

        const values = {
          id,
          clinicId: CLINIC_ID,
          name: String(u.userName || u.name || existingUser?.name || 'Usuário').trim(),
          email: cleanEmail,
          code: '',
          passwordHash: nextPasswordHash,
          role: String(u.role || existingUser?.role || 'Operador'),
          modules:
            Array.isArray(u.modules) && u.modules.length > 0
              ? u.modules
              : existingUser?.modules || ['dashboard'],
          active: u.active !== undefined ? u.active !== false : existingUser?.active !== false,
          updatedAt: new Date(),
        };
        await db
          .insert(clinicUsers)
          .values(values)
          .onConflictDoUpdate({ target: clinicUsers.id, set: values });
        break;
      }

      case 'toggleAccessCodeActive': {
        const targetId = String(a[0]);
        const nextActive = Boolean(a[1]);
        await db
          .update(clinicUsers)
          .set({ active: nextActive, updatedAt: new Date() })
          .where(and(eq(clinicUsers.id, targetId), eq(clinicUsers.clinicId, CLINIC_ID)));
        if (!nextActive) {
          await db
            .delete(clinicSessions)
            .where(and(eq(clinicSessions.clinicId, CLINIC_ID), eq(clinicSessions.userId, targetId)));
        }
        break;
      }

      case 'deleteUser': {
        const targetId = String(a[0]);
        await db
          .delete(clinicSessions)
          .where(and(eq(clinicSessions.clinicId, CLINIC_ID), eq(clinicSessions.userId, targetId)));
        await db
          .delete(clinicUsers)
          .where(and(eq(clinicUsers.id, targetId), eq(clinicUsers.clinicId, CLINIC_ID)));
        break;
      }

      case 'createProcedure': {
        const p = a[0] || {};
        const values = {
          id: String(p.id),
          clinicId: CLINIC_ID,
          code: String(p.code || ''),
          name: String(p.name || ''),
          specialty: String(p.specialty || 'Clínica Geral'),
          duration: Number(p.duration ?? 30),
          price: String(Number(p.price ?? 0).toFixed(2)),
          updatedAt: new Date(),
        };
        await db
          .insert(procedures)
          .values(values)
          .onConflictDoUpdate({ target: procedures.id, set: values });
        break;
      }

      case 'updateProcedure': {
        const [id, patch = {}] = a;
        const update: Partial<typeof procedures.$inferInsert> = { updatedAt: new Date() };
        if (patch.code !== undefined) update.code = String(patch.code);
        if (patch.name !== undefined) update.name = String(patch.name);
        if (patch.specialty !== undefined) update.specialty = String(patch.specialty);
        if (patch.duration !== undefined) update.duration = Number(patch.duration);
        if (patch.price !== undefined) update.price = String(Number(patch.price).toFixed(2));
        await db
          .update(procedures)
          .set(update)
          .where(and(eq(procedures.id, String(id)), eq(procedures.clinicId, CLINIC_ID)));
        break;
      }

      case 'deleteProcedure':
        await db
          .delete(procedures)
          .where(and(eq(procedures.id, String(a[0])), eq(procedures.clinicId, CLINIC_ID)));
        break;

      case 'createPatient': {
        const pat = a[0] || {};
        const values = {
          id: String(pat.id),
          clinicId: CLINIC_ID,
          name: String(pat.name || ''),
          cpf: String(pat.cpf || ''),
          phone: String(pat.phone || ''),
          birthDate: String(pat.birthDate || ''),
          email: String(pat.email || ''),
          alerts: Array.isArray(pat.alerts) ? pat.alerts : [],
          lastVisit: String(pat.lastVisit || ''),
          nextReturn: String(pat.nextReturn || ''),
          customPrices: pat.customPrices || {},
          anamnesis: pat.anamnesis || {},
          odontogram: pat.odontogram || {},
          updatedAt: new Date(),
        };
        await db
          .insert(patients)
          .values(values)
          .onConflictDoUpdate({ target: patients.id, set: values });
        break;
      }

      case 'updatePatient': {
        const [id, patch = {}] = a;
        const update: Partial<typeof patients.$inferInsert> = { updatedAt: new Date() };
        if (patch.name !== undefined) update.name = String(patch.name);
        if (patch.cpf !== undefined) update.cpf = String(patch.cpf);
        if (patch.phone !== undefined) update.phone = String(patch.phone);
        if (patch.birthDate !== undefined) update.birthDate = String(patch.birthDate);
        if (patch.email !== undefined) update.email = String(patch.email);
        if (patch.alerts !== undefined) update.alerts = Array.isArray(patch.alerts) ? patch.alerts : [];
        if (patch.lastVisit !== undefined) update.lastVisit = String(patch.lastVisit);
        if (patch.nextReturn !== undefined) update.nextReturn = String(patch.nextReturn);
        await db
          .update(patients)
          .set(update)
          .where(and(eq(patients.id, String(id)), eq(patients.clinicId, CLINIC_ID)));
        break;
      }

      case 'deletePatient':
        await db
          .delete(patients)
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        break;

      case 'updatePatientOdontogram':
        await db
          .update(patients)
          .set({ odontogram: a[1] || {}, updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        break;

      case 'updatePatientCustomPrices':
        await db
          .update(patients)
          .set({ customPrices: a[1] || {}, updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        break;

      case 'updatePatientAnamnesis':
        await db
          .update(patients)
          .set({
            anamnesis: a[1] || {},
            alerts: Array.isArray(a[2]) ? a[2] : [],
            updatedAt: new Date(),
          })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        break;

      case 'updatePatientLastVisit':
        await db
          .update(patients)
          .set({ lastVisit: String(a[1] || ''), updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        break;

      case 'createEvolution': {
        const [patientId, ev = {}] = a;
        const values = {
          id: String(ev.id),
          clinicId: CLINIC_ID,
          patientId: String(patientId),
          date: String(ev.date || ''),
          dentistId: String(ev.dentistId || ''),
          dentist: String(ev.dentist || ''),
          procedure: String(ev.procedure || 'Atendimento Clínico'),
          chargedValue: String(Number(ev.chargedValue ?? 0).toFixed(2)),
          notes: String(ev.notes || ''),
          signatureDataUrl: ev.signatureDataUrl || null,
          signedAt: ev.signedAt || null,
          signedBy: ev.signedBy || null,
          updatedAt: new Date(),
        };
        await db
          .insert(patientEvolutions)
          .values(values)
          .onConflictDoUpdate({ target: patientEvolutions.id, set: values });
        break;
      }

      case 'updateEvolution': {
        const [patientId, evolutionId, patch = {}] = a;
        const update: Partial<typeof patientEvolutions.$inferInsert> = { updatedAt: new Date() };
        if (patch.date !== undefined) update.date = String(patch.date);
        if (patch.dentistId !== undefined) update.dentistId = String(patch.dentistId);
        if (patch.dentist !== undefined) update.dentist = String(patch.dentist);
        if (patch.procedure !== undefined) update.procedure = String(patch.procedure);
        if (patch.chargedValue !== undefined) {
          update.chargedValue = String(Number(patch.chargedValue ?? 0).toFixed(2));
        }
        if (patch.notes !== undefined) update.notes = String(patch.notes);
        await db
          .update(patientEvolutions)
          .set(update)
          .where(
            and(
              eq(patientEvolutions.id, String(evolutionId)),
              eq(patientEvolutions.patientId, String(patientId)),
              eq(patientEvolutions.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'deleteEvolution': {
        const [patientId, evolutionId] = a;
        await db
          .delete(patientEvolutions)
          .where(
            and(
              eq(patientEvolutions.id, String(evolutionId)),
              eq(patientEvolutions.patientId, String(patientId)),
              eq(patientEvolutions.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'updateEvolutionSignature': {
        const [patientId, evolutionId, sig = {}] = a;
        await db
          .update(patientEvolutions)
          .set({
            signatureDataUrl: sig.signatureDataUrl || null,
            signedAt: sig.signedAt || null,
            signedBy: sig.signedBy || null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(patientEvolutions.id, String(evolutionId)),
              eq(patientEvolutions.patientId, String(patientId)),
              eq(patientEvolutions.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'createBudget': {
        const [patientId, bud = {}] = a;
        const values = {
          id: String(bud.id),
          clinicId: CLINIC_ID,
          patientId: String(patientId),
          title: String(bud.title || ''),
          dentistId: String(bud.dentistId || ''),
          date: String(bud.date || ''),
          status: String(bud.status || 'Em Aberto'),
          discount: String(Number(bud.discount ?? 0).toFixed(2)),
          closedAmount: String(Number(bud.closedAmount ?? 0).toFixed(2)),
          items: Array.isArray(bud.items) ? bud.items : [],
          updatedAt: new Date(),
        };
        await db
          .insert(patientBudgets)
          .values(values)
          .onConflictDoUpdate({ target: patientBudgets.id, set: values });
        break;
      }

      case 'updateBudget': {
        const [patientId, budgetId, patch = {}] = a;
        const update: Partial<typeof patientBudgets.$inferInsert> = { updatedAt: new Date() };
        if (patch.title !== undefined) update.title = String(patch.title);
        if (patch.dentistId !== undefined) update.dentistId = String(patch.dentistId);
        if (patch.date !== undefined) update.date = String(patch.date);
        if (patch.status !== undefined) update.status = String(patch.status);
        if (patch.discount !== undefined) update.discount = String(Number(patch.discount ?? 0).toFixed(2));
        if (patch.closedAmount !== undefined) update.closedAmount = String(Number(patch.closedAmount ?? 0).toFixed(2));
        if (patch.items !== undefined) update.items = Array.isArray(patch.items) ? patch.items : [];
        await db
          .update(patientBudgets)
          .set(update)
          .where(
            and(
              eq(patientBudgets.id, String(budgetId)),
              eq(patientBudgets.patientId, String(patientId)),
              eq(patientBudgets.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'deleteBudget': {
        const [patientId, budgetId] = a;
        await db
          .delete(patientBudgets)
          .where(
            and(
              eq(patientBudgets.id, String(budgetId)),
              eq(patientBudgets.patientId, String(patientId)),
              eq(patientBudgets.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'updateBudgetStatus': {
        const [patientId, budgetId, status, closedAmount, discount] = a;
        await db
          .update(patientBudgets)
          .set({
            status: String(status),
            closedAmount: String(Number(closedAmount ?? 0).toFixed(2)),
            discount: String(Number(discount ?? 0).toFixed(2)),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(patientBudgets.id, String(budgetId)),
              eq(patientBudgets.patientId, String(patientId)),
              eq(patientBudgets.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'updateBudgetSignature': {
        const [patientId, budgetId, sig = {}] = a;
        await db
          .update(patientBudgets)
          .set({
            authorizationSignatureUrl: sig.authorizationSignatureUrl || null,
            authorizedAt: sig.authorizedAt || null,
            authorizedBy: sig.authorizedBy || null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(patientBudgets.id, String(budgetId)),
              eq(patientBudgets.patientId, String(patientId)),
              eq(patientBudgets.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'createAttachment': {
        const [patientId, att = {}] = a;
        const values = {
          id: String(att.id),
          clinicId: CLINIC_ID,
          patientId: String(patientId),
          name: String(att.name || ''),
          category: String(att.category || 'Radiografia'),
          date: String(att.date || ''),
          size: String(att.size || ''),
          type: String(att.type || 'image/png'),
          url: String(att.url || ''),
          notes: String(att.notes || ''),
          updatedAt: new Date(),
        };
        await db
          .insert(patientAttachments)
          .values(values)
          .onConflictDoUpdate({ target: patientAttachments.id, set: values });
        break;
      }

      case 'deleteAttachment': {
        const [patientId, attachmentId] = a;
        await db
          .delete(patientAttachments)
          .where(
            and(
              eq(patientAttachments.id, String(attachmentId)),
              eq(patientAttachments.patientId, String(patientId)),
              eq(patientAttachments.clinicId, CLINIC_ID)
            )
          );
        break;
      }

      case 'createAppointment': {
        const apt = a[0] || {};
        const values = {
          id: String(apt.id),
          clinicId: CLINIC_ID,
          date: String(apt.date || ''),
          time: String(apt.time || ''),
          duration: Number(apt.duration ?? 45),
          patientId: String(apt.patientId || ''),
          patientName: String(apt.patientName || ''),
          dentistId: String(apt.dentistId || ''),
          procedureId: String(apt.procedureId || ''),
          procedureName: String(apt.procedureName || ''),
          status: String(apt.status || 'Agendado'),
          notes: String(apt.notes || ''),
          updatedAt: new Date(),
        };
        await db
          .insert(appointments)
          .values(values)
          .onConflictDoUpdate({ target: appointments.id, set: values });
        break;
      }

      case 'updateAppointment': {
        const [id, patch = {}] = a;
        const update: Partial<typeof appointments.$inferInsert> = { updatedAt: new Date() };
        if (patch.date !== undefined) update.date = String(patch.date);
        if (patch.time !== undefined) update.time = String(patch.time);
        if (patch.duration !== undefined) update.duration = Number(patch.duration);
        if (patch.patientId !== undefined) update.patientId = String(patch.patientId);
        if (patch.patientName !== undefined) update.patientName = String(patch.patientName);
        if (patch.dentistId !== undefined) update.dentistId = String(patch.dentistId);
        if (patch.procedureId !== undefined) update.procedureId = String(patch.procedureId);
        if (patch.procedureName !== undefined) update.procedureName = String(patch.procedureName);
        if (patch.status !== undefined) update.status = String(patch.status);
        if (patch.notes !== undefined) update.notes = String(patch.notes);
        await db
          .update(appointments)
          .set(update)
          .where(and(eq(appointments.id, String(id)), eq(appointments.clinicId, CLINIC_ID)));
        break;
      }

      case 'updateAppointmentStatus':
        await db
          .update(appointments)
          .set({ status: String(a[1] || 'Agendado'), updatedAt: new Date() })
          .where(and(eq(appointments.id, String(a[0])), eq(appointments.clinicId, CLINIC_ID)));
        break;

      case 'updateAppointmentTime': {
        const update: Partial<typeof appointments.$inferInsert> = {
          time: String(a[1] || ''),
          updatedAt: new Date(),
        };
        if (a[2]) update.date = String(a[2]);
        await db
          .update(appointments)
          .set(update)
          .where(and(eq(appointments.id, String(a[0])), eq(appointments.clinicId, CLINIC_ID)));
        break;
      }

      case 'deleteAppointment':
        await db
          .delete(appointments)
          .where(and(eq(appointments.id, String(a[0])), eq(appointments.clinicId, CLINIC_ID)));
        break;

      case 'createTransaction': {
        const tr = a[0] || {};
        const values = {
          id: String(tr.id),
          clinicId: CLINIC_ID,
          date: String(tr.date || ''),
          monthKey: String(tr.monthKey || ''),
          description: String(tr.description || ''),
          category: String(tr.category || 'Outros'),
          type: tr.type === 'expense' ? 'expense' : 'income',
          amount: String(Number(tr.amount ?? 0).toFixed(2)),
          status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
          method: String(tr.method || 'PIX'),
          updatedAt: new Date(),
        };
        await db
          .insert(transactions)
          .values(values)
          .onConflictDoUpdate({ target: transactions.id, set: values });
        break;
      }

      case 'createTransactionsBatch': {
        for (const tr of a[0] || []) {
          const values = {
            id: String(tr.id),
            clinicId: CLINIC_ID,
            date: String(tr.date || ''),
            monthKey: String(tr.monthKey || ''),
            description: String(tr.description || ''),
            category: String(tr.category || 'Outros'),
            type: tr.type === 'expense' ? 'expense' : 'income',
            amount: String(Number(tr.amount ?? 0).toFixed(2)),
            status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
            method: String(tr.method || 'PIX'),
            updatedAt: new Date(),
          };
          await db
            .insert(transactions)
            .values(values)
            .onConflictDoUpdate({ target: transactions.id, set: values });
        }
        break;
      }

      case 'updateTransaction': {
        const [id, patch = {}] = a;
        const update: Partial<typeof transactions.$inferInsert> = { updatedAt: new Date() };
        if (patch.date !== undefined) update.date = String(patch.date);
        if (patch.monthKey !== undefined) update.monthKey = String(patch.monthKey);
        if (patch.description !== undefined) update.description = String(patch.description);
        if (patch.category !== undefined) update.category = String(patch.category);
        if (patch.type !== undefined) update.type = patch.type === 'expense' ? 'expense' : 'income';
        if (patch.amount !== undefined) update.amount = String(Number(patch.amount ?? 0).toFixed(2));
        if (patch.status !== undefined) update.status = patch.status === 'Pendente' ? 'Pendente' : 'Pago';
        if (patch.method !== undefined) update.method = String(patch.method);
        await db
          .update(transactions)
          .set(update)
          .where(and(eq(transactions.id, String(id)), eq(transactions.clinicId, CLINIC_ID)));
        break;
      }

      case 'updateTransactionStatus':
        await db
          .update(transactions)
          .set({ status: a[1] === 'Pendente' ? 'Pendente' : 'Pago', updatedAt: new Date() })
          .where(and(eq(transactions.id, String(a[0])), eq(transactions.clinicId, CLINIC_ID)));
        break;

      case 'deleteTransaction':
        await db
          .delete(transactions)
          .where(and(eq(transactions.id, String(a[0])), eq(transactions.clinicId, CLINIC_ID)));
        break;

      case 'createFixedCost': {
        const fc = a[0] || {};
        const values = {
          id: String(fc.id),
          clinicId: CLINIC_ID,
          name: String(fc.name || ''),
          category: String(fc.category || 'Outros'),
          amount: String(Number(fc.amount ?? 0).toFixed(2)),
          updatedAt: new Date(),
        };
        await db
          .insert(fixedCosts)
          .values(values)
          .onConflictDoUpdate({ target: fixedCosts.id, set: values });
        break;
      }

      case 'updateFixedCostAmount':
        await db
          .update(fixedCosts)
          .set({ amount: String(Number(a[1] ?? 0).toFixed(2)), updatedAt: new Date() })
          .where(and(eq(fixedCosts.id, String(a[0])), eq(fixedCosts.clinicId, CLINIC_ID)));
        break;

      case 'deleteFixedCost':
        await db
          .delete(fixedCosts)
          .where(and(eq(fixedCosts.id, String(a[0])), eq(fixedCosts.clinicId, CLINIC_ID)));
        break;

      case 'createPaidCommission': {
        const [key, pc = {}] = a;
        const values = {
          id: String(key),
          clinicId: CLINIC_ID,
          dentistId: String(pc.dentistId || ''),
          monthKey: String(pc.monthKey || ''),
          paidAt: String(pc.paidAt || ''),
          amount: String(Number(pc.amount ?? 0).toFixed(2)),
          updatedAt: new Date(),
        };
        await db
          .insert(paidCommissions)
          .values(values)
          .onConflictDoUpdate({ target: paidCommissions.id, set: values });
        break;
      }

      case 'saveDocumentTemplate': {
        const tpl = a[0] || {};
        const values = {
          id: String(tpl.id),
          clinicId: CLINIC_ID,
          name: String(tpl.name || ''),
          category: String(tpl.category || 'Personalizado'),
          docTitle: String(tpl.docTitle || ''),
          includePatientSig: Boolean(tpl.includePatientSig),
          includeDentistLine: tpl.includeDentistLine !== false,
          bodyHtml: String(tpl.bodyHtml || '<p><br/></p>'),
          updatedAt: new Date(),
        };
        await db
          .insert(documentTemplates)
          .values(values)
          .onConflictDoUpdate({ target: documentTemplates.id, set: values });
        break;
      }

      case 'deleteDocumentTemplate':
        await db
          .delete(documentTemplates)
          .where(and(eq(documentTemplates.id, String(a[0])), eq(documentTemplates.clinicId, CLINIC_ID)));
        break;

      case 'createIssuedDocument': {
        const doc = a[0] || {};
        const values = {
          id: String(doc.id),
          clinicId: CLINIC_ID,
          patientId: String(doc.patientId || ''),
          patientName: String(doc.patientName || ''),
          patientCpf: String(doc.patientCpf || ''),
          category: String(doc.category || 'Documento'),
          docTitle: String(doc.docTitle || 'DOCUMENTO'),
          dentistName: String(doc.dentistName || ''),
          dentistCro: String(doc.dentistCro || ''),
          bodyHtml: String(doc.bodyHtml || ''),
          plainText: String(doc.plainText || ''),
          includePatientSig: Boolean(doc.includePatientSig),
          includeDentistLine: doc.includeDentistLine !== false,
          issuedByUserId: String(doc.issuedByUserId || actor?.userId || ''),
          issuedByName: String(doc.issuedByName || actor?.name || ''),
          issuedAt: String(doc.issuedAt || new Date().toLocaleString('pt-BR')),
          updatedAt: new Date(),
        };
        await db
          .insert(issuedDocuments)
          .values(values)
          .onConflictDoUpdate({ target: issuedDocuments.id, set: values });
        break;
      }

      case 'deleteIssuedDocument':
        await db
          .delete(issuedDocuments)
          .where(and(eq(issuedDocuments.id, String(a[0])), eq(issuedDocuments.clinicId, CLINIC_ID)));
        break;

      default:
        return;
    }

    const auditInfo = buildOpAuditInfo(op.type, a);
    if (auditInfo) {
      await recordAuditLog({
        userId: actor?.userId || '',
        userName: actor?.name || 'Operador',
        userRole: actor?.role || '',
        ...auditInfo,
      });
    }
  } catch (error) {
    console.error(`Database operation failed [${op.type}]:`, error);
    throw new Error('Falha ao salvar alteração no banco de dados.', { cause: error });
  }
}
