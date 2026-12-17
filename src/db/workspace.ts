import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appointments,
  clinics,
  clinicUsers,
  dentists,
  documentTemplates,
  fixedCosts,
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

const DEFAULT_BUILT_IN_USERS = [
  {
    id: 'usr-admin',
    clinicId: CLINIC_ID,
    name: 'Administrador',
    email: '',
    code: '6945',
    role: 'Administrador Geral',
    modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
    active: true,
  },
  {
    id: 'usr-1',
    clinicId: CLINIC_ID,
    name: 'Dra. Paloma Sousa Barreto',
    email: CLINIC_OWNER_EMAIL,
    code: '5665',
    role: 'Administrador',
    modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
    active: true,
  },
];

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
  code: row.code || '',
  role: row.role || 'Operador',
  modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
  active: row.active !== false,
  lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
});

const mapAccessCodeFromDb = (row: typeof clinicUsers.$inferSelect) => ({
  id: `ac-${row.id}`,
  userId: row.id,
  userName: row.name,
  role: row.role || 'Operador',
  code: row.code || '',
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

async function ensureClinicBootstrap(defaults: Record<string, any> = {}) {
  await db
    .insert(clinics)
    .values({
      id: CLINIC_ID,
      clinicName: defaults.clinicName || 'Sttudio Sorriso',
      clinicEmail: CLINIC_OWNER_EMAIL,
      lgpdAcceptance: defaults.lgpdAcceptance || {
        accepted: false,
        acceptedAt: null,
        acceptedBy: null,
        version: 'v1.0.0',
      },
    })
    .onConflictDoNothing({ target: clinics.id });

  const existingUsers = await db
    .select()
    .from(clinicUsers)
    .where(eq(clinicUsers.clinicId, CLINIC_ID));

  if (existingUsers.length === 0) {
    const seedUsers =
      Array.isArray(defaults.users) && defaults.users.length > 0
        ? defaults.users.map((u: any) => ({
            id: String(u.id),
            clinicId: CLINIC_ID,
            name: String(u.name || 'Usuário'),
            email: String(u.email || ''),
            code: String(u.code || ''),
            role: String(u.role || 'Operador'),
            modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
            active: u.active !== false,
          }))
        : DEFAULT_BUILT_IN_USERS;

    for (const u of seedUsers) {
      await db.insert(clinicUsers).values(u).onConflictDoNothing({ target: clinicUsers.id });
    }
  }
}

export async function authenticateByAccessCode(rawCode: string) {
  const cleanCode = String(rawCode || '').trim();
  if (!cleanCode) return { ok: false as const, reason: 'EMPTY' };

  try {
    await ensureClinicBootstrap();

    const matched = await db
      .select()
      .from(clinicUsers)
      .where(and(eq(clinicUsers.clinicId, CLINIC_ID), eq(clinicUsers.code, cleanCode)))
      .limit(1);

    const userRow = matched[0];
    if (!userRow) {
      return { ok: false as const, reason: 'NOT_FOUND' };
    }
    if (userRow.active === false) {
      return { ok: false as const, reason: 'BLOCKED' };
    }

    await db
      .update(clinicUsers)
      .set({ lastUsedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(clinicUsers.id, userRow.id), eq(clinicUsers.clinicId, CLINIC_ID)));

    return {
      ok: true as const,
      operator: {
        id: userRow.id,
        name: userRow.name,
        role: userRow.role || 'Operador',
        modules:
          Array.isArray(userRow.modules) && userRow.modules.length > 0
            ? userRow.modules
            : ['dashboard', 'agenda', 'patients'],
      },
    };
  } catch (error) {
    console.error('Access code authentication query failed:', error);
    throw new Error('Falha ao validar código de acesso no banco.', { cause: error });
  }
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

    return {
      clinicId: CLINIC_ID,
      clinicName: clinic?.clinicName || defaults.clinicName || 'Sttudio Sorriso',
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
    };
  } catch (error) {
    console.error('Failed to load clinic workspace:', error);
    throw new Error('Falha ao carregar dados da clínica.', { cause: error });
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

export async function executeOp(op: { type?: string; args?: any[] } | null | undefined) {
  if (!op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];

  try {
    switch (op.type) {
      case 'saveWorkspaceClinicInfo':
        await db
          .update(clinics)
          .set({ clinicName: String(a[0] || 'Sttudio Sorriso'), updatedAt: new Date() })
          .where(eq(clinics.id, CLINIC_ID));
        return;

      case 'saveWorkspaceLgpd':
        await db
          .update(clinics)
          .set({ lgpdAcceptance: a[0] || {}, updatedAt: new Date() })
          .where(eq(clinics.id, CLINIC_ID));
        return;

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
        return;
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
        return;
      }

      case 'deleteDentist':
        await db
          .delete(dentists)
          .where(and(eq(dentists.id, String(a[0])), eq(dentists.clinicId, CLINIC_ID)));
        return;

      case 'createUser':
      case 'saveUser':
      case 'saveAccessCode': {
        const u = a[0] || {};
        const id = String(u.userId || u.id);
        const values = {
          id,
          clinicId: CLINIC_ID,
          name: String(u.userName || u.name || 'Usuário'),
          email: String(u.email || ''),
          code: String(u.code || ''),
          role: String(u.role || 'Operador'),
          modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
          active: u.active !== false,
          updatedAt: new Date(),
        };
        await db
          .insert(clinicUsers)
          .values(values)
          .onConflictDoUpdate({ target: clinicUsers.id, set: values });
        return;
      }

      case 'toggleAccessCodeActive':
        await db
          .update(clinicUsers)
          .set({ active: Boolean(a[1]), updatedAt: new Date() })
          .where(and(eq(clinicUsers.id, String(a[0])), eq(clinicUsers.clinicId, CLINIC_ID)));
        return;

      case 'deleteUser':
        await db
          .delete(clinicUsers)
          .where(and(eq(clinicUsers.id, String(a[0])), eq(clinicUsers.clinicId, CLINIC_ID)));
        return;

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
        return;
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
        return;
      }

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
        return;
      }

      case 'updatePatientOdontogram':
        await db
          .update(patients)
          .set({ odontogram: a[1] || {}, updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        return;

      case 'updatePatientCustomPrices':
        await db
          .update(patients)
          .set({ customPrices: a[1] || {}, updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        return;

      case 'updatePatientAnamnesis':
        await db
          .update(patients)
          .set({
            anamnesis: a[1] || {},
            alerts: Array.isArray(a[2]) ? a[2] : [],
            updatedAt: new Date(),
          })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        return;

      case 'updatePatientLastVisit':
        await db
          .update(patients)
          .set({ lastVisit: String(a[1] || ''), updatedAt: new Date() })
          .where(and(eq(patients.id, String(a[0])), eq(patients.clinicId, CLINIC_ID)));
        return;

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
        return;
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
        return;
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
        return;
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
        return;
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
        return;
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
        return;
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
        return;
      }

      case 'updateAppointmentStatus':
        await db
          .update(appointments)
          .set({ status: String(a[1] || 'Agendado'), updatedAt: new Date() })
          .where(and(eq(appointments.id, String(a[0])), eq(appointments.clinicId, CLINIC_ID)));
        return;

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
        return;
      }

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
        return;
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
        return;
      }

      case 'updateTransactionStatus':
        await db
          .update(transactions)
          .set({ status: a[1] === 'Pendente' ? 'Pendente' : 'Pago', updatedAt: new Date() })
          .where(and(eq(transactions.id, String(a[0])), eq(transactions.clinicId, CLINIC_ID)));
        return;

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
        return;
      }

      case 'updateFixedCostAmount':
        await db
          .update(fixedCosts)
          .set({ amount: String(Number(a[1] ?? 0).toFixed(2)), updatedAt: new Date() })
          .where(and(eq(fixedCosts.id, String(a[0])), eq(fixedCosts.clinicId, CLINIC_ID)));
        return;

      case 'deleteFixedCost':
        await db
          .delete(fixedCosts)
          .where(and(eq(fixedCosts.id, String(a[0])), eq(fixedCosts.clinicId, CLINIC_ID)));
        return;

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
        return;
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
        return;
      }

      case 'deleteDocumentTemplate':
        await db
          .delete(documentTemplates)
          .where(and(eq(documentTemplates.id, String(a[0])), eq(documentTemplates.clinicId, CLINIC_ID)));
        return;

      default:
        return;
    }
  } catch (error) {
    console.error(`Database operation failed [${op.type}]:`, error);
    throw new Error('Falha ao salvar alteração no banco de dados.', { cause: error });
  }
}
