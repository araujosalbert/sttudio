import { q, qOne } from './db.js';

export const CLINIC_ID = 'sttudio-sorriso';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

// ---------------------------------------------------------------------------
// Whitelist de colunas por tabela (proteção contra SQL injection via nomes
// de coluna) e colunas JSONB (serializadas com cast ::jsonb).
// ---------------------------------------------------------------------------
const COLUMNS = {
  clinics: ['id', 'clinic_name', 'clinic_email', 'lgpd_acceptance'],
  dentists: ['id', 'clinic_id', 'name', 'cro', 'specialty', 'color', 'commission_rate'],
  clinic_users: ['id', 'clinic_id', 'name', 'email', 'code', 'role', 'modules', 'active', 'last_used_at'],
  procedures: ['id', 'clinic_id', 'code', 'name', 'specialty', 'duration', 'price'],
  patients: ['id', 'clinic_id', 'name', 'cpf', 'phone', 'birth_date', 'email', 'alerts', 'last_visit', 'next_return', 'custom_prices', 'anamnesis', 'odontogram'],
  patient_evolutions: ['id', 'clinic_id', 'patient_id', 'date', 'dentist_id', 'dentist', 'procedure', 'charged_value', 'notes', 'signature_data_url', 'signed_at', 'signed_by'],
  patient_budgets: ['id', 'clinic_id', 'patient_id', 'title', 'dentist_id', 'date', 'status', 'discount', 'closed_amount', 'items', 'authorization_signature_url', 'authorized_at', 'authorized_by'],
  patient_attachments: ['id', 'clinic_id', 'patient_id', 'name', 'category', 'date', 'size', 'type', 'url', 'notes'],
  appointments: ['id', 'clinic_id', 'date', 'time', 'duration', 'patient_id', 'patient_name', 'dentist_id', 'procedure_id', 'procedure_name', 'status', 'notes'],
  transactions: ['id', 'clinic_id', 'date', 'month_key', 'description', 'category', 'type', 'amount', 'status', 'method'],
  fixed_costs: ['id', 'clinic_id', 'name', 'category', 'amount'],
  paid_commissions: ['id', 'clinic_id', 'dentist_id', 'month_key', 'paid_at', 'amount'],
  document_templates: ['id', 'clinic_id', 'name', 'category', 'doc_title', 'include_patient_sig', 'include_dentist_line', 'body_html']
};

const JSON_COLS = new Set([
  'clinics.lgpd_acceptance',
  'clinic_users.modules',
  'patients.alerts',
  'patients.custom_prices',
  'patients.anamnesis',
  'patients.odontogram',
  'patient_budgets.items'
]);

function pickColumns(table, obj) {
  const allowed = COLUMNS[table];
  if (!allowed) throw new Error(`Tabela não permitida: ${table}`);
  const cols = allowed.filter((c) => obj && Object.prototype.hasOwnProperty.call(obj, c));
  if (cols.length === 0) throw new Error(`Nenhuma coluna válida para ${table}`);
  return cols;
}

function paramValue(table, col, value) {
  if (JSON_COLS.has(`${table}.${col}`)) {
    return JSON.stringify(value ?? (col === 'items' || col === 'alerts' || col === 'modules' ? [] : {}));
  }
  return value;
}

async function upsert(sql, table, obj) {
  const cols = pickColumns(table, obj);
  const params = cols.map((c) => paramValue(table, c, obj[c]));
  const placeholders = cols.map((c, i) => (JSON_COLS.has(`${table}.${c}`) ? `$${i + 1}::jsonb` : `$${i + 1}`));
  const updates = cols
    .filter((c) => c !== 'id')
    .map((c) => `${c} = EXCLUDED.${c}`);
  const conflict = updates.length
    ? `ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')}`
    : 'ON CONFLICT (id) DO NOTHING';
  await q(sql, `INSERT INTO public.${table} (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) ${conflict}`, params);
}

async function upsertMany(sql, table, rows) {
  for (const row of rows || []) {
    await upsert(sql, table, row);
  }
}

/** UPDATE ... WHERE id = $ AND (demais filtros). Filtros: {coluna: valor}. */
async function updateWhere(sql, table, patch, where) {
  const cols = pickColumns(table, patch);
  const params = [];
  const sets = cols.map((c) => {
    params.push(paramValue(table, c, patch[c]));
    return `${c} = $${params.length}${JSON_COLS.has(`${table}.${c}`) ? '::jsonb' : ''}`;
  });
  const conds = [];
  for (const [col, val] of Object.entries(where || {})) {
    if (!COLUMNS[table]?.includes(col) && col !== 'id') continue;
    params.push(val);
    conds.push(`${col} = $${params.length}`);
  }
  if (!conds.length) throw new Error(`UPDATE sem filtro em ${table}`);
  await q(sql, `UPDATE public.${table} SET ${sets.join(', ')} WHERE ${conds.join(' AND ')}`, params);
}

async function deleteWhere(sql, table, where) {
  const params = [];
  const conds = [];
  for (const [col, val] of Object.entries(where || {})) {
    if (!COLUMNS[table]?.includes(col) && col !== 'id') continue;
    params.push(val);
    conds.push(`${col} = $${params.length}`);
  }
  if (!conds.length) throw new Error(`DELETE sem filtro em ${table}`);
  await q(sql, `DELETE FROM public.${table} WHERE ${conds.join(' AND ')}`, params);
}

async function listClinic(sql, table) {
  return q(sql, `SELECT * FROM public.${table} WHERE clinic_id = $1`, [CLINIC_ID]);
}

// ---------------------------------------------------------------------------
// Mapeamentos DB (snake_case) -> formato usado pelo frontend (camelCase)
// (mesma tradução que existia em src/lib/clinicSupabase.js)
// ---------------------------------------------------------------------------
const mapDentistFromDb = (row) => ({
  id: row.id, name: row.name, cro: row.cro || '', specialty: row.specialty || 'Clínica Geral',
  color: row.color || 'wine', commissionRate: Number(row.commission_rate ?? 40)
});
const mapUserFromDb = (row) => ({
  id: row.id, name: row.name, email: row.email || '', code: row.code || '',
  role: row.role || 'Operador',
  modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
  active: row.active !== false, lastUsedAt: row.last_used_at || null
});
const mapAccessCodeFromDb = (row) => ({
  id: `ac-${row.id}`, userId: row.id, userName: row.name, role: row.role || 'Operador',
  code: row.code || '',
  modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
  active: row.active !== false, lastUsedAt: row.last_used_at || null
});
const mapProcedureFromDb = (row) => ({
  id: row.id, code: row.code, name: row.name, specialty: row.specialty,
  duration: Number(row.duration ?? 30), price: Number(row.price ?? 0)
});
const mapEvolutionFromDb = (row) => ({
  id: row.id, date: row.date, dentistId: row.dentist_id || '', dentist: row.dentist || '',
  procedure: row.procedure, chargedValue: Number(row.charged_value ?? 0), notes: row.notes || '',
  signatureDataUrl: row.signature_data_url || null, signedAt: row.signed_at || null, signedBy: row.signed_by || null
});
const mapBudgetFromDb = (row) => ({
  id: row.id, title: row.title, dentistId: row.dentist_id || '', date: row.date,
  status: row.status || 'Em Aberto', discount: Number(row.discount ?? 0),
  closedAmount: Number(row.closed_amount ?? 0), items: Array.isArray(row.items) ? row.items : [],
  authorizationSignatureUrl: row.authorization_signature_url || null,
  authorizedAt: row.authorized_at || null, authorizedBy: row.authorized_by || null
});
const mapAttachmentFromDb = (row) => ({
  id: row.id, name: row.name, category: row.category || 'Radiografia', date: row.date || '',
  size: row.size || '', type: row.type || 'image/png', url: row.url, notes: row.notes || ''
});
const mapAppointmentFromDb = (row) => ({
  id: row.id, date: row.date, time: row.time, duration: Number(row.duration ?? 45),
  patientId: row.patient_id, patientName: row.patient_name, dentistId: row.dentist_id || '',
  procedureId: row.procedure_id || '', procedureName: row.procedure_name || '',
  status: row.status || 'Agendado', notes: row.notes || ''
});
const mapTransactionFromDb = (row) => ({
  id: row.id, date: row.date, monthKey: row.month_key, description: row.description,
  category: row.category || 'Outros', type: row.type === 'expense' ? 'expense' : 'income',
  amount: Number(row.amount ?? 0), status: row.status === 'Pendente' ? 'Pendente' : 'Pago',
  method: row.method || 'PIX'
});
const mapFixedCostFromDb = (row) => ({
  id: row.id, name: row.name, category: row.category || 'Outros', amount: Number(row.amount ?? 0)
});
const mapTemplateFromDb = (row) => ({
  id: row.id, name: row.name, category: row.category || 'Personalizado', docTitle: row.doc_title || '',
  includePatientSig: Boolean(row.include_patient_sig),
  includeDentistLine: row.include_dentist_line !== false, bodyHtml: row.body_html || '<p><br/></p>'
});

/**
 * Carrega (e inicializa, se necessário) o workspace da clínica.
 * `defaults` vem do frontend com os dados iniciais (dentistas, usuários,
 * procedimentos e custos padrão) — mesmo comportamento do cliente antigo.
 */
export async function loadWorkspace(sql, defaults = {}) {
  let clinic = await qOne(sql, 'SELECT * FROM public.clinics WHERE id = $1', [CLINIC_ID]);

  if (!clinic) {
    await upsert(sql, 'clinics', {
      id: CLINIC_ID,
      clinic_name: defaults.clinicName || 'Sttudio Sorriso',
      clinic_email: CLINIC_OWNER_EMAIL,
      lgpd_acceptance: defaults.lgpdAcceptance || { accepted: false, acceptedAt: null, acceptedBy: null, version: 'v1.0.0' }
    });
    clinic = await qOne(sql, 'SELECT * FROM public.clinics WHERE id = $1', [CLINIC_ID]);
  }

  const [dentistRows, userRows, procedureRows, patientRows, evolutionRows, budgetRows,
    attachmentRows, appointmentRows, transactionRows, fixedCostRows, paidCommRows, templateRows] =
    await Promise.all([
      listClinic(sql, 'dentists'),
      listClinic(sql, 'clinic_users'),
      listClinic(sql, 'procedures'),
      listClinic(sql, 'patients'),
      listClinic(sql, 'patient_evolutions'),
      listClinic(sql, 'patient_budgets'),
      listClinic(sql, 'patient_attachments'),
      listClinic(sql, 'appointments'),
      listClinic(sql, 'transactions'),
      listClinic(sql, 'fixed_costs'),
      listClinic(sql, 'paid_commissions'),
      listClinic(sql, 'document_templates')
    ]);

  // Seeds (somente quando as tabelas estão vazias)
  let dentists = dentistRows.map(mapDentistFromDb);
  if (dentists.length === 0 && defaults.dentists?.length) {
    await upsertMany(sql, 'dentists', defaults.dentists.map((d) => ({
      id: d.id, clinic_id: CLINIC_ID, name: d.name, cro: d.cro || '',
      specialty: d.specialty || 'Clínica Geral', color: d.color || 'wine',
      commission_rate: Number(d.commissionRate ?? 40)
    })));
    dentists = defaults.dentists;
  }

  let users = userRows.map(mapUserFromDb);
  let accessCodes = userRows.map(mapAccessCodeFromDb);
  if (users.length === 0 && defaults.users?.length) {
    const seedUsers = defaults.users.map((u) => ({
      id: u.id, clinic_id: CLINIC_ID, name: u.name, email: u.email || '', code: u.code || '',
      role: u.role || 'Operador', modules: u.modules || ['dashboard'], active: u.active !== false
    }));
    await upsertMany(sql, 'clinic_users', seedUsers);
    users = defaults.users;
    accessCodes = seedUsers.map(mapAccessCodeFromDb);
  }

  let procedures = procedureRows.map(mapProcedureFromDb);
  if (procedures.length === 0 && defaults.procedures?.length) {
    await upsertMany(sql, 'procedures', defaults.procedures.map((p) => ({
      id: p.id, clinic_id: CLINIC_ID, code: p.code, name: p.name,
      specialty: p.specialty || 'Clínica Geral', duration: Number(p.duration ?? 30), price: Number(p.price ?? 0)
    })));
    procedures = defaults.procedures;
  }

  let fixedCosts = fixedCostRows.map(mapFixedCostFromDb);
  if (fixedCosts.length === 0 && defaults.fixedCosts?.length) {
    await upsertMany(sql, 'fixed_costs', defaults.fixedCosts.map((fc) => ({
      id: fc.id, clinic_id: CLINIC_ID, name: fc.name, category: fc.category || 'Outros',
      amount: Number(fc.amount ?? 0)
    })));
    fixedCosts = defaults.fixedCosts;
  }

  const groupByPatient = (rows, mapper) => {
    const map = new Map();
    for (const row of rows) {
      const list = map.get(row.patient_id) || [];
      list.push(mapper(row));
      map.set(row.patient_id, list);
    }
    return map;
  };
  const evoByPat = groupByPatient(evolutionRows, mapEvolutionFromDb);
  const budByPat = groupByPatient(budgetRows, mapBudgetFromDb);
  const attByPat = groupByPatient(attachmentRows, mapAttachmentFromDb);

  const patients = patientRows.map((row) => ({
    id: row.id, name: row.name, cpf: row.cpf || '', phone: row.phone || '',
    birthDate: row.birth_date || '', email: row.email || '',
    alerts: Array.isArray(row.alerts) ? row.alerts : [], lastVisit: row.last_visit || '',
    nextReturn: row.next_return || '', customPrices: row.custom_prices || {},
    anamnesis: row.anamnesis || {}, odontogram: row.odontogram || {},
    evolutions: evoByPat.get(row.id) || [], budgets: budByPat.get(row.id) || [],
    attachments: attByPat.get(row.id) || []
  }));

  const paidCommissions = {};
  for (const row of paidCommRows) {
    paidCommissions[row.id] = { paidAt: row.paid_at, amount: Number(row.amount ?? 0) };
  }

  return {
    clinicId: CLINIC_ID,
    clinicName: clinic?.clinic_name || defaults.clinicName,
    lgpdAcceptance: clinic?.lgpd_acceptance || defaults.lgpdAcceptance,
    dentists, users, accessCodes, procedures, fixedCosts, patients,
    appointments: appointmentRows.map(mapAppointmentFromDb),
    transactions: transactionRows.map(mapTransactionFromDb),
    paidCommissions,
    documentTemplates: templateRows.map(mapTemplateFromDb)
  };
}

export async function markAccessCodeUsed(sql, userId) {
  if (!userId) return;
  await q(sql, 'UPDATE public.clinic_users SET last_used_at = NOW() WHERE id = $1 AND clinic_id = $2', [userId, CLINIC_ID]);
}

export async function healthCheck(sql) {
  const row = await qOne(sql, `SELECT
    (SELECT count(*)::text FROM public.clinics WHERE id = $1) AS clinics,
    (SELECT count(*)::text FROM public.patients WHERE clinic_id = $1) AS patients,
    (SELECT count(*)::text FROM public.appointments WHERE clinic_id = $1) AS appointments`, [CLINIC_ID]);
  return { ok: true, database: 'neon', clinicId: CLINIC_ID, counts: row };
}

/**
 * Executa uma operação de escrita solicitada pelo frontend.
 * Mesma lista de operações que existia em clinicSupabase.js (executeSupabaseOp),
 * agora traduzida para SQL parametrizado no servidor.
 */
export async function executeOp(sql, op) {
  if (!op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];

  switch (op.type) {
    case 'saveWorkspaceClinicInfo':
      await updateWhere(sql, 'clinics', { clinic_name: a[0] || 'Sttudio Sorriso' }, { id: CLINIC_ID });
      return;

    case 'saveWorkspaceLgpd':
      await updateWhere(sql, 'clinics', { lgpd_acceptance: a[0] || {} }, { id: CLINIC_ID });
      return;

    case 'createDentist': {
      const d = a[0] || {};
      await upsert(sql, 'dentists', {
        id: d.id, clinic_id: CLINIC_ID, name: d.name, cro: d.cro || '',
        specialty: d.specialty || 'Clínica Geral', color: d.color || 'wine',
        commission_rate: Number(d.commissionRate ?? 40)
      });
      return;
    }

    case 'updateDentist': {
      const [id, patch = {}] = a;
      const update = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.cro !== undefined) update.cro = patch.cro;
      if (patch.specialty !== undefined) update.specialty = patch.specialty;
      if (patch.color !== undefined) update.color = patch.color;
      if (patch.commissionRate !== undefined) update.commission_rate = Number(patch.commissionRate);
      if (Object.keys(update).length) await updateWhere(sql, 'dentists', update, { id, clinic_id: CLINIC_ID });
      return;
    }

    case 'deleteDentist':
      await deleteWhere(sql, 'dentists', { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'createUser':
    case 'saveUser':
    case 'saveAccessCode': {
      const u = a[0] || {};
      await upsert(sql, 'clinic_users', {
        id: u.userId || u.id, clinic_id: CLINIC_ID, name: u.userName || u.name || 'Usuário',
        email: u.email || '', code: u.code || '', role: u.role || 'Operador',
        modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
        active: u.active !== false
      });
      return;
    }

    case 'toggleAccessCodeActive':
      await updateWhere(sql, 'clinic_users', { active: Boolean(a[1]) }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'deleteUser':
      await deleteWhere(sql, 'clinic_users', { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'createProcedure': {
      const p = a[0] || {};
      await upsert(sql, 'procedures', {
        id: p.id, clinic_id: CLINIC_ID, code: p.code, name: p.name,
        specialty: p.specialty || 'Clínica Geral', duration: Number(p.duration ?? 30), price: Number(p.price ?? 0)
      });
      return;
    }

    case 'updateProcedure': {
      const [id, patch = {}] = a;
      const update = {};
      if (patch.code !== undefined) update.code = patch.code;
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.specialty !== undefined) update.specialty = patch.specialty;
      if (patch.duration !== undefined) update.duration = Number(patch.duration);
      if (patch.price !== undefined) update.price = Number(patch.price);
      if (Object.keys(update).length) await updateWhere(sql, 'procedures', update, { id, clinic_id: CLINIC_ID });
      return;
    }

    case 'createPatient': {
      const pat = a[0] || {};
      await upsert(sql, 'patients', {
        id: pat.id, clinic_id: CLINIC_ID, name: pat.name, cpf: pat.cpf || '', phone: pat.phone || '',
        birth_date: pat.birthDate || '', email: pat.email || '', alerts: pat.alerts || [],
        last_visit: pat.lastVisit || '', next_return: pat.nextReturn || '',
        custom_prices: pat.customPrices || {}, anamnesis: pat.anamnesis || {}, odontogram: pat.odontogram || {}
      });
      return;
    }

    case 'updatePatientOdontogram':
      await updateWhere(sql, 'patients', { odontogram: a[1] || {} }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'updatePatientCustomPrices':
      await updateWhere(sql, 'patients', { custom_prices: a[1] || {} }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'updatePatientAnamnesis':
      await updateWhere(sql, 'patients', { anamnesis: a[1] || {}, alerts: a[2] || [] }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'updatePatientLastVisit':
      await updateWhere(sql, 'patients', { last_visit: a[1] || '' }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'createEvolution': {
      const [patientId, ev = {}] = a;
      await upsert(sql, 'patient_evolutions', {
        id: ev.id, clinic_id: CLINIC_ID, patient_id: patientId, date: ev.date,
        dentist_id: ev.dentistId || '', dentist: ev.dentist || '',
        procedure: ev.procedure || 'Atendimento Clínico', charged_value: Number(ev.chargedValue ?? 0),
        notes: ev.notes || '', signature_data_url: ev.signatureDataUrl || null,
        signed_at: ev.signedAt || null, signed_by: ev.signedBy || null
      });
      return;
    }

    case 'updateEvolutionSignature': {
      const [patientId, evolutionId, sig = {}] = a;
      await updateWhere(sql, 'patient_evolutions', {
        signature_data_url: sig.signatureDataUrl || null,
        signed_at: sig.signedAt || null,
        signed_by: sig.signedBy || null
      }, { id: evolutionId, patient_id: patientId, clinic_id: CLINIC_ID });
      return;
    }

    case 'createBudget': {
      const [patientId, bud = {}] = a;
      await upsert(sql, 'patient_budgets', {
        id: bud.id, clinic_id: CLINIC_ID, patient_id: patientId, title: bud.title,
        dentist_id: bud.dentistId || '', date: bud.date, status: bud.status || 'Em Aberto',
        discount: Number(bud.discount ?? 0), closed_amount: Number(bud.closedAmount ?? 0),
        items: bud.items || []
      });
      return;
    }

    case 'updateBudgetStatus': {
      const [patientId, budgetId, status, closedAmount, discount] = a;
      await updateWhere(sql, 'patient_budgets', {
        status, closed_amount: Number(closedAmount ?? 0), discount: Number(discount ?? 0)
      }, { id: budgetId, patient_id: patientId, clinic_id: CLINIC_ID });
      return;
    }

    case 'updateBudgetSignature': {
      const [patientId, budgetId, sig = {}] = a;
      await updateWhere(sql, 'patient_budgets', {
        authorization_signature_url: sig.authorizationSignatureUrl || null,
        authorized_at: sig.authorizedAt || null,
        authorized_by: sig.authorizedBy || null
      }, { id: budgetId, patient_id: patientId, clinic_id: CLINIC_ID });
      return;
    }

    case 'createAttachment': {
      const [patientId, att = {}] = a;
      await upsert(sql, 'patient_attachments', {
        id: att.id, clinic_id: CLINIC_ID, patient_id: patientId, name: att.name,
        category: att.category || 'Radiografia', date: att.date || '', size: att.size || '',
        type: att.type || 'image/png', url: att.url, notes: att.notes || ''
      });
      return;
    }

    case 'createAppointment': {
      const apt = a[0] || {};
      await upsert(sql, 'appointments', {
        id: apt.id, clinic_id: CLINIC_ID, date: apt.date, time: apt.time,
        duration: Number(apt.duration ?? 45), patient_id: apt.patientId, patient_name: apt.patientName,
        dentist_id: apt.dentistId || '', procedure_id: apt.procedureId || '',
        procedure_name: apt.procedureName || '', status: apt.status || 'Agendado', notes: apt.notes || ''
      });
      return;
    }

    case 'updateAppointmentStatus':
      await updateWhere(sql, 'appointments', { status: a[1] }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'updateAppointmentTime': {
      const update = { time: a[1] };
      if (a[2]) update.date = a[2];
      await updateWhere(sql, 'appointments', update, { id: a[0], clinic_id: CLINIC_ID });
      return;
    }

    case 'createTransaction': {
      const tr = a[0] || {};
      await upsert(sql, 'transactions', {
        id: tr.id, clinic_id: CLINIC_ID, date: tr.date, month_key: tr.monthKey,
        description: tr.description, category: tr.category || 'Outros',
        type: tr.type === 'expense' ? 'expense' : 'income', amount: Number(tr.amount ?? 0),
        status: tr.status === 'Pendente' ? 'Pendente' : 'Pago', method: tr.method || 'PIX'
      });
      return;
    }

    case 'createTransactionsBatch': {
      const rows = (a[0] || []).map((tr) => ({
        id: tr.id, clinic_id: CLINIC_ID, date: tr.date, month_key: tr.monthKey,
        description: tr.description, category: tr.category || 'Outros',
        type: tr.type === 'expense' ? 'expense' : 'income', amount: Number(tr.amount ?? 0),
        status: tr.status === 'Pendente' ? 'Pendente' : 'Pago', method: tr.method || 'PIX'
      }));
      await upsertMany(sql, 'transactions', rows);
      return;
    }

    case 'updateTransactionStatus':
      await updateWhere(sql, 'transactions', { status: a[1] === 'Pendente' ? 'Pendente' : 'Pago' }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'createFixedCost': {
      const fc = a[0] || {};
      await upsert(sql, 'fixed_costs', {
        id: fc.id, clinic_id: CLINIC_ID, name: fc.name, category: fc.category || 'Outros',
        amount: Number(fc.amount ?? 0)
      });
      return;
    }

    case 'updateFixedCostAmount':
      await updateWhere(sql, 'fixed_costs', { amount: Number(a[1] ?? 0) }, { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'deleteFixedCost':
      await deleteWhere(sql, 'fixed_costs', { id: a[0], clinic_id: CLINIC_ID });
      return;

    case 'createPaidCommission': {
      const [key, pc = {}] = a;
      await upsert(sql, 'paid_commissions', {
        id: key, clinic_id: CLINIC_ID, dentist_id: pc.dentistId, month_key: pc.monthKey,
        paid_at: pc.paidAt, amount: Number(pc.amount ?? 0)
      });
      return;
    }

    case 'saveDocumentTemplate': {
      const tpl = a[0] || {};
      await upsert(sql, 'document_templates', {
        id: tpl.id, clinic_id: CLINIC_ID, name: tpl.name, category: tpl.category || 'Personalizado',
        doc_title: tpl.docTitle || '', include_patient_sig: Boolean(tpl.includePatientSig),
        include_dentist_line: tpl.includeDentistLine !== false, body_html: tpl.bodyHtml || '<p><br/></p>'
      });
      return;
    }

    case 'deleteDocumentTemplate':
      await deleteWhere(sql, 'document_templates', { id: a[0], clinic_id: CLINIC_ID });
      return;

    default:
      return;
  }
}
