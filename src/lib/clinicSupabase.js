import { supabase, isSupabaseConfigured, CLINIC_ID, CLINIC_OWNER_EMAIL } from './supabase.js';

function mapDentistFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    cro: row.cro || '',
    specialty: row.specialty || 'Clínica Geral',
    color: row.color || 'wine',
    commissionRate: Number(row.commission_rate ?? 40)
  };
}

function mapUserFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email || '',
    code: row.code || '',
    role: row.role || 'Operador',
    modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
    active: row.active !== false,
    lastUsedAt: row.last_used_at || null
  };
}

function mapAccessCodeFromDb(row) {
  return {
    id: `ac-${row.id}`,
    userId: row.id,
    userName: row.name,
    role: row.role || 'Operador',
    code: row.code || '',
    modules: Array.isArray(row.modules) && row.modules.length > 0 ? row.modules : ['dashboard'],
    active: row.active !== false,
    lastUsedAt: row.last_used_at || null
  };
}

function mapProcedureFromDb(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    specialty: row.specialty,
    duration: Number(row.duration ?? 30),
    price: Number(row.price ?? 0)
  };
}

function mapEvolutionFromDb(row) {
  return {
    id: row.id,
    date: row.date,
    dentistId: row.dentist_id || '',
    dentist: row.dentist || '',
    procedure: row.procedure,
    chargedValue: Number(row.charged_value ?? 0),
    notes: row.notes || '',
    signatureDataUrl: row.signature_data_url || null,
    signedAt: row.signed_at || null,
    signedBy: row.signed_by || null
  };
}

function mapBudgetFromDb(row) {
  return {
    id: row.id,
    title: row.title,
    dentistId: row.dentist_id || '',
    date: row.date,
    status: row.status || 'Em Aberto',
    discount: Number(row.discount ?? 0),
    closedAmount: Number(row.closed_amount ?? 0),
    items: Array.isArray(row.items) ? row.items : [],
    authorizationSignatureUrl: row.authorization_signature_url || null,
    authorizedAt: row.authorized_at || null,
    authorizedBy: row.authorized_by || null
  };
}

function mapAttachmentFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category || 'Radiografia',
    date: row.date || '',
    size: row.size || '',
    type: row.type || 'image/png',
    url: row.url,
    notes: row.notes || ''
  };
}

function mapAppointmentFromDb(row) {
  return {
    id: row.id,
    date: row.date,
    time: row.time,
    duration: Number(row.duration ?? 45),
    patientId: row.patient_id,
    patientName: row.patient_name,
    dentistId: row.dentist_id || '',
    procedureId: row.procedure_id || '',
    procedureName: row.procedure_name || '',
    status: row.status || 'Agendado',
    notes: row.notes || ''
  };
}

function mapTransactionFromDb(row) {
  return {
    id: row.id,
    date: row.date,
    monthKey: row.month_key,
    description: row.description,
    category: row.category || 'Outros',
    type: row.type === 'expense' ? 'expense' : 'income',
    amount: Number(row.amount ?? 0),
    status: row.status === 'Pendente' ? 'Pendente' : 'Pago',
    method: row.method || 'PIX'
  };
}

function mapFixedCostFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category || 'Outros',
    amount: Number(row.amount ?? 0)
  };
}

function mapTemplateFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category || 'Personalizado',
    docTitle: row.doc_title || '',
    includePatientSig: Boolean(row.include_patient_sig),
    includeDentistLine: row.include_dentist_line !== false,
    bodyHtml: row.body_html || '<p><br/></p>'
  };
}

function assertOk(res, context) {
  if (res?.error) {
    throw new Error(`[Supabase ${context}] ${res.error.message}`);
  }
}

export async function loadOrInitClinicWorkspace(defaults) {
  if (!isSupabaseConfigured() || !supabase) return null;

  const clinicRes = await supabase
    .from('clinics')
    .select('*')
    .eq('id', CLINIC_ID)
    .maybeSingle();
  assertOk(clinicRes, 'clinics.select');

  if (!clinicRes.data) {
    const insertClinic = await supabase.from('clinics').upsert({
      id: CLINIC_ID,
      clinic_name: defaults.clinicName || 'Sttudio Sorriso',
      clinic_email: CLINIC_OWNER_EMAIL,
      lgpd_acceptance: defaults.lgpdAcceptance || {
        accepted: false,
        acceptedAt: null,
        acceptedBy: null,
        version: 'v1.0.0'
      }
    });
    assertOk(insertClinic, 'clinics.upsert');
  }

  const [
    dentistsRes,
    usersRes,
    proceduresRes,
    patientsRes,
    evolutionsRes,
    budgetsRes,
    attachmentsRes,
    appointmentsRes,
    transactionsRes,
    fixedCostsRes,
    paidCommRes,
    templatesRes
  ] = await Promise.all([
    supabase.from('dentists').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('clinic_users').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('procedures').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('patients').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('patient_evolutions').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('patient_budgets').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('patient_attachments').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('appointments').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('transactions').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('fixed_costs').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('paid_commissions').select('*').eq('clinic_id', CLINIC_ID),
    supabase.from('document_templates').select('*').eq('clinic_id', CLINIC_ID)
  ]);

  assertOk(dentistsRes, 'dentists.select');
  assertOk(usersRes, 'clinic_users.select');
  assertOk(proceduresRes, 'procedures.select');
  assertOk(patientsRes, 'patients.select');
  assertOk(evolutionsRes, 'patient_evolutions.select');
  assertOk(budgetsRes, 'patient_budgets.select');
  assertOk(attachmentsRes, 'patient_attachments.select');
  assertOk(appointmentsRes, 'appointments.select');
  assertOk(transactionsRes, 'transactions.select');
  assertOk(fixedCostsRes, 'fixed_costs.select');
  assertOk(paidCommRes, 'paid_commissions.select');
  assertOk(templatesRes, 'document_templates.select');

  let dentists = (dentistsRes.data || []).map(mapDentistFromDb);
  if (dentists.length === 0 && defaults.dentists?.length) {
    const seedDentists = defaults.dentists.map((d) => ({
      id: d.id,
      clinic_id: CLINIC_ID,
      name: d.name,
      cro: d.cro || '',
      specialty: d.specialty || 'Clínica Geral',
      color: d.color || 'wine',
      commission_rate: Number(d.commissionRate ?? 40)
    }));
    await supabase.from('dentists').upsert(seedDentists);
    dentists = defaults.dentists;
  }

  let users = (usersRes.data || []).map(mapUserFromDb);
  let accessCodes = (usersRes.data || []).map(mapAccessCodeFromDb);
  if (users.length === 0 && defaults.users?.length) {
    const seedUsers = defaults.users.map((u) => ({
      id: u.id,
      clinic_id: CLINIC_ID,
      name: u.name,
      email: u.email || '',
      code: u.code || '',
      role: u.role || 'Operador',
      modules: u.modules || ['dashboard'],
      active: u.active !== false
    }));
    await supabase.from('clinic_users').upsert(seedUsers);
    users = defaults.users;
    accessCodes = seedUsers.map(mapAccessCodeFromDb);
  }

  let procedures = (proceduresRes.data || []).map(mapProcedureFromDb);
  if (procedures.length === 0 && defaults.procedures?.length) {
    const seedProcs = defaults.procedures.map((p) => ({
      id: p.id,
      clinic_id: CLINIC_ID,
      code: p.code,
      name: p.name,
      specialty: p.specialty || 'Clínica Geral',
      duration: Number(p.duration ?? 30),
      price: Number(p.price ?? 0)
    }));
    await supabase.from('procedures').upsert(seedProcs);
    procedures = defaults.procedures;
  }

  let fixedCosts = (fixedCostsRes.data || []).map(mapFixedCostFromDb);
  if (fixedCosts.length === 0 && defaults.fixedCosts?.length) {
    const seedFc = defaults.fixedCosts.map((fc) => ({
      id: fc.id,
      clinic_id: CLINIC_ID,
      name: fc.name,
      category: fc.category || 'Outros',
      amount: Number(fc.amount ?? 0)
    }));
    await supabase.from('fixed_costs').upsert(seedFc);
    fixedCosts = defaults.fixedCosts;
  }

  const evoByPat = new Map();
  (evolutionsRes.data || []).forEach((row) => {
    const list = evoByPat.get(row.patient_id) || [];
    list.push(mapEvolutionFromDb(row));
    evoByPat.set(row.patient_id, list);
  });

  const budByPat = new Map();
  (budgetsRes.data || []).forEach((row) => {
    const list = budByPat.get(row.patient_id) || [];
    list.push(mapBudgetFromDb(row));
    budByPat.set(row.patient_id, list);
  });

  const attByPat = new Map();
  (attachmentsRes.data || []).forEach((row) => {
    const list = attByPat.get(row.patient_id) || [];
    list.push(mapAttachmentFromDb(row));
    attByPat.set(row.patient_id, list);
  });

  const patients = (patientsRes.data || []).map((row) => ({
    id: row.id,
    name: row.name,
    cpf: row.cpf || '',
    phone: row.phone || '',
    birthDate: row.birth_date || '',
    email: row.email || '',
    alerts: Array.isArray(row.alerts) ? row.alerts : [],
    lastVisit: row.last_visit || '',
    nextReturn: row.next_return || '',
    customPrices: row.custom_prices || {},
    anamnesis: row.anamnesis || {},
    odontogram: row.odontogram || {},
    evolutions: evoByPat.get(row.id) || [],
    budgets: budByPat.get(row.id) || [],
    attachments: attByPat.get(row.id) || []
  }));

  const paidCommissions = {};
  (paidCommRes.data || []).forEach((row) => {
    paidCommissions[row.id] = { paidAt: row.paid_at, amount: Number(row.amount ?? 0) };
  });

  return {
    clinicId: CLINIC_ID,
    clinicName: clinicRes.data?.clinic_name || defaults.clinicName,
    lgpdAcceptance: clinicRes.data?.lgpd_acceptance || defaults.lgpdAcceptance,
    dentists,
    users,
    accessCodes,
    procedures,
    fixedCosts,
    patients,
    appointments: (appointmentsRes.data || []).map(mapAppointmentFromDb),
    transactions: (transactionsRes.data || []).map(mapTransactionFromDb),
    paidCommissions,
    documentTemplates: (templatesRes.data || []).map(mapTemplateFromDb)
  };
}

export async function markAccessCodeUsed(userId) {
  if (!isSupabaseConfigured() || !supabase || !userId) return;
  await supabase
    .from('clinic_users')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', userId)
    .eq('clinic_id', CLINIC_ID);
}

export async function executeSupabaseOp(op) {
  if (!isSupabaseConfigured() || !supabase || !op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];

  switch (op.type) {
    case 'saveWorkspaceClinicInfo': {
      const res = await supabase
        .from('clinics')
        .update({ clinic_name: a[0] || 'Sttudio Sorriso' })
        .eq('id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'saveWorkspaceLgpd': {
      const res = await supabase
        .from('clinics')
        .update({ lgpd_acceptance: a[0] || {} })
        .eq('id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createDentist': {
      const d = a[0] || {};
      const res = await supabase.from('dentists').upsert({
        id: d.id,
        clinic_id: CLINIC_ID,
        name: d.name,
        cro: d.cro || '',
        specialty: d.specialty || 'Clínica Geral',
        color: d.color || 'wine',
        commission_rate: Number(d.commissionRate ?? 40)
      });
      assertOk(res, op.type);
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
      const res = await supabase.from('dentists').update(update).eq('id', id).eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'deleteDentist': {
      const res = await supabase.from('dentists').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createUser':
    case 'saveUser':
    case 'saveAccessCode': {
      const u = a[0] || {};
      const res = await supabase.from('clinic_users').upsert({
        id: u.userId || u.id,
        clinic_id: CLINIC_ID,
        name: u.userName || u.name || 'Usuário',
        email: u.email || '',
        code: u.code || '',
        role: u.role || 'Operador',
        modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
        active: u.active !== false
      });
      assertOk(res, op.type);
      return;
    }
    case 'toggleAccessCodeActive': {
      const res = await supabase
        .from('clinic_users')
        .update({ active: Boolean(a[1]) })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'deleteUser': {
      const res = await supabase.from('clinic_users').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createProcedure': {
      const p = a[0] || {};
      const res = await supabase.from('procedures').upsert({
        id: p.id,
        clinic_id: CLINIC_ID,
        code: p.code,
        name: p.name,
        specialty: p.specialty || 'Clínica Geral',
        duration: Number(p.duration ?? 30),
        price: Number(p.price ?? 0)
      });
      assertOk(res, op.type);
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
      const res = await supabase.from('procedures').update(update).eq('id', id).eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createPatient': {
      const pat = a[0] || {};
      const res = await supabase.from('patients').upsert({
        id: pat.id,
        clinic_id: CLINIC_ID,
        name: pat.name,
        cpf: pat.cpf || '',
        phone: pat.phone || '',
        birth_date: pat.birthDate || '',
        email: pat.email || '',
        alerts: pat.alerts || [],
        last_visit: pat.lastVisit || '',
        next_return: pat.nextReturn || '',
        custom_prices: pat.customPrices || {},
        anamnesis: pat.anamnesis || {},
        odontogram: pat.odontogram || {}
      });
      assertOk(res, op.type);
      return;
    }
    case 'updatePatientOdontogram': {
      const res = await supabase
        .from('patients')
        .update({ odontogram: a[1] || {} })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'updatePatientCustomPrices': {
      const res = await supabase
        .from('patients')
        .update({ custom_prices: a[1] || {} })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'updatePatientAnamnesis': {
      const res = await supabase
        .from('patients')
        .update({ anamnesis: a[1] || {}, alerts: a[2] || [] })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'updatePatientLastVisit': {
      const res = await supabase
        .from('patients')
        .update({ last_visit: a[1] || '' })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createEvolution': {
      const [patientId, ev = {}] = a;
      const res = await supabase.from('patient_evolutions').upsert({
        id: ev.id,
        clinic_id: CLINIC_ID,
        patient_id: patientId,
        date: ev.date,
        dentist_id: ev.dentistId || '',
        dentist: ev.dentist || '',
        procedure: ev.procedure || 'Atendimento Clínico',
        charged_value: Number(ev.chargedValue ?? 0),
        notes: ev.notes || '',
        signature_data_url: ev.signatureDataUrl || null,
        signed_at: ev.signedAt || null,
        signed_by: ev.signedBy || null
      });
      assertOk(res, op.type);
      return;
    }
    case 'updateEvolutionSignature': {
      const [patientId, evolutionId, sig = {}] = a;
      const res = await supabase
        .from('patient_evolutions')
        .update({
          signature_data_url: sig.signatureDataUrl || null,
          signed_at: sig.signedAt || null,
          signed_by: sig.signedBy || null
        })
        .eq('id', evolutionId)
        .eq('patient_id', patientId)
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createBudget': {
      const [patientId, bud = {}] = a;
      const res = await supabase.from('patient_budgets').upsert({
        id: bud.id,
        clinic_id: CLINIC_ID,
        patient_id: patientId,
        title: bud.title,
        dentist_id: bud.dentistId || '',
        date: bud.date,
        status: bud.status || 'Em Aberto',
        discount: Number(bud.discount ?? 0),
        closed_amount: Number(bud.closedAmount ?? 0),
        items: bud.items || []
      });
      assertOk(res, op.type);
      return;
    }
    case 'updateBudgetStatus': {
      const [patientId, budgetId, status, closedAmount, discount] = a;
      const res = await supabase
        .from('patient_budgets')
        .update({
          status,
          closed_amount: Number(closedAmount ?? 0),
          discount: Number(discount ?? 0)
        })
        .eq('id', budgetId)
        .eq('patient_id', patientId)
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'updateBudgetSignature': {
      const [patientId, budgetId, sig = {}] = a;
      const res = await supabase
        .from('patient_budgets')
        .update({
          authorization_signature_url: sig.authorizationSignatureUrl || null,
          authorized_at: sig.authorizedAt || null,
          authorized_by: sig.authorizedBy || null
        })
        .eq('id', budgetId)
        .eq('patient_id', patientId)
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createAttachment': {
      const [patientId, att = {}] = a;
      const res = await supabase.from('patient_attachments').upsert({
        id: att.id,
        clinic_id: CLINIC_ID,
        patient_id: patientId,
        name: att.name,
        category: att.category || 'Radiografia',
        date: att.date || '',
        size: att.size || '',
        type: att.type || 'image/png',
        url: att.url,
        notes: att.notes || ''
      });
      assertOk(res, op.type);
      return;
    }
    case 'createAppointment': {
      const apt = a[0] || {};
      const res = await supabase.from('appointments').upsert({
        id: apt.id,
        clinic_id: CLINIC_ID,
        date: apt.date,
        time: apt.time,
        duration: Number(apt.duration ?? 45),
        patient_id: apt.patientId,
        patient_name: apt.patientName,
        dentist_id: apt.dentistId || '',
        procedure_id: apt.procedureId || '',
        procedure_name: apt.procedureName || '',
        status: apt.status || 'Agendado',
        notes: apt.notes || ''
      });
      assertOk(res, op.type);
      return;
    }
    case 'updateAppointmentStatus': {
      const res = await supabase
        .from('appointments')
        .update({ status: a[1] })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'updateAppointmentTime': {
      const update = { time: a[1] };
      if (a[2]) update.date = a[2];
      const res = await supabase
        .from('appointments')
        .update(update)
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createTransaction': {
      const tr = a[0] || {};
      const res = await supabase.from('transactions').upsert({
        id: tr.id,
        clinic_id: CLINIC_ID,
        date: tr.date,
        month_key: tr.monthKey,
        description: tr.description,
        category: tr.category || 'Outros',
        type: tr.type === 'expense' ? 'expense' : 'income',
        amount: Number(tr.amount ?? 0),
        status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
        method: tr.method || 'PIX'
      });
      assertOk(res, op.type);
      return;
    }
    case 'createTransactionsBatch': {
      const rows = (a[0] || []).map((tr) => ({
        id: tr.id,
        clinic_id: CLINIC_ID,
        date: tr.date,
        month_key: tr.monthKey,
        description: tr.description,
        category: tr.category || 'Outros',
        type: tr.type === 'expense' ? 'expense' : 'income',
        amount: Number(tr.amount ?? 0),
        status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
        method: tr.method || 'PIX'
      }));
      if (rows.length > 0) {
        const res = await supabase.from('transactions').upsert(rows);
        assertOk(res, op.type);
      }
      return;
    }
    case 'updateTransactionStatus': {
      const res = await supabase
        .from('transactions')
        .update({ status: a[1] === 'Pendente' ? 'Pendente' : 'Pago' })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createFixedCost': {
      const fc = a[0] || {};
      const res = await supabase.from('fixed_costs').upsert({
        id: fc.id,
        clinic_id: CLINIC_ID,
        name: fc.name,
        category: fc.category || 'Outros',
        amount: Number(fc.amount ?? 0)
      });
      assertOk(res, op.type);
      return;
    }
    case 'updateFixedCostAmount': {
      const res = await supabase
        .from('fixed_costs')
        .update({ amount: Number(a[1] ?? 0) })
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'deleteFixedCost': {
      const res = await supabase.from('fixed_costs').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    case 'createPaidCommission': {
      const [key, pc = {}] = a;
      const res = await supabase.from('paid_commissions').upsert({
        id: key,
        clinic_id: CLINIC_ID,
        dentist_id: pc.dentistId,
        month_key: pc.monthKey,
        paid_at: pc.paidAt,
        amount: Number(pc.amount ?? 0)
      });
      assertOk(res, op.type);
      return;
    }
    case 'saveDocumentTemplate': {
      const tpl = a[0] || {};
      const res = await supabase.from('document_templates').upsert({
        id: tpl.id,
        clinic_id: CLINIC_ID,
        name: tpl.name,
        category: tpl.category || 'Personalizado',
        doc_title: tpl.docTitle || '',
        include_patient_sig: Boolean(tpl.includePatientSig),
        include_dentist_line: tpl.includeDentistLine !== false,
        body_html: tpl.bodyHtml || '<p><br/></p>'
      });
      assertOk(res, op.type);
      return;
    }
    case 'deleteDocumentTemplate': {
      const res = await supabase
        .from('document_templates')
        .delete()
        .eq('id', a[0])
        .eq('clinic_id', CLINIC_ID);
      assertOk(res, op.type);
      return;
    }
    default:
      return;
  }
}
