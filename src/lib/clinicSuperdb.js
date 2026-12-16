import { superdb, isSuperdbConfigured, CLINIC_ID, CLINIC_OWNER_EMAIL } from './superdb.js';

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

export async function loadOrInitClinicWorkspace(defaults = {}) {
  if (!isSuperdbConfigured() || !superdb) {
    throw new Error('SuperDB não configurado. Defina VITE_SUPERDB_URL e VITE_SUPERDB_ANON_KEY.');
  }

  try {
    const { data: clinicRow, error: clinicErr } = await superdb
      .from('clinics')
      .select('*')
      .eq('id', CLINIC_ID)
      .maybeSingle();

    if (clinicErr) throw clinicErr;

    let clinicData = clinicRow;
    if (!clinicData) {
      const initialClinic = {
        id: CLINIC_ID,
        clinic_name: defaults.clinicName || 'Sttudio',
        clinic_email: CLINIC_OWNER_EMAIL,
        lgpd_acceptance: defaults.lgpdAcceptance || { accepted: false, acceptedAt: null, acceptedBy: null, version: 'v1.0.0' }
      };
      const { data: inserted, error: insertErr } = await superdb
        .from('clinics')
        .upsert(initialClinic)
        .select()
        .single();
      if (!insertErr && inserted) clinicData = inserted;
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
      paidCommissionsRes,
      templatesRes
    ] = await Promise.all([
      superdb.from('dentists').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('clinic_users').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('procedures').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('patients').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('patient_evolutions').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('patient_budgets').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('patient_attachments').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('appointments').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('transactions').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('fixed_costs').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('paid_commissions').select('*').eq('clinic_id', CLINIC_ID),
      superdb.from('document_templates').select('*').eq('clinic_id', CLINIC_ID)
    ]);

    let dentists = (dentistsRes.data || []).map(mapDentistFromDb);
    if (dentists.length === 0 && defaults.dentists?.length) {
      const seedRows = defaults.dentists.map((d) => ({
        id: d.id,
        clinic_id: CLINIC_ID,
        name: d.name,
        cro: d.cro || '',
        specialty: d.specialty || 'Clínica Geral',
        color: d.color || 'wine',
        commission_rate: Number(d.commissionRate ?? 40)
      }));
      await superdb.from('dentists').upsert(seedRows);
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
      await superdb.from('clinic_users').upsert(seedUsers);
      users = defaults.users;
      accessCodes = seedUsers.map(mapAccessCodeFromDb);
    }

    let procedures = (proceduresRes.data || []).map(mapProcedureFromDb);
    if (procedures.length === 0 && defaults.procedures?.length) {
      const seedProc = defaults.procedures.map((p) => ({
        id: p.id,
        clinic_id: CLINIC_ID,
        code: p.code,
        name: p.name,
        specialty: p.specialty || 'Clínica Geral',
        duration: Number(p.duration ?? 30),
        price: Number(p.price ?? 0)
      }));
      await superdb.from('procedures').upsert(seedProc);
      procedures = defaults.procedures;
    }

    let fixedCosts = (fixedCostsRes.data || []).map(mapFixedCostFromDb);
    if (fixedCosts.length === 0 && defaults.fixedCosts?.length) {
      const seedFixed = defaults.fixedCosts.map((fc) => ({
        id: fc.id,
        clinic_id: CLINIC_ID,
        name: fc.name,
        category: fc.category || 'Outros',
        amount: Number(fc.amount ?? 0)
      }));
      await superdb.from('fixed_costs').upsert(seedFixed);
      fixedCosts = defaults.fixedCosts;
    }

    const evolutionsByPatient = new Map();
    for (const ev of evolutionsRes.data || []) {
      const list = evolutionsByPatient.get(ev.patient_id) || [];
      list.push(mapEvolutionFromDb(ev));
      evolutionsByPatient.set(ev.patient_id, list);
    }

    const budgetsByPatient = new Map();
    for (const bud of budgetsRes.data || []) {
      const list = budgetsByPatient.get(bud.patient_id) || [];
      list.push(mapBudgetFromDb(bud));
      budgetsByPatient.set(bud.patient_id, list);
    }

    const attachmentsByPatient = new Map();
    for (const att of attachmentsRes.data || []) {
      const list = attachmentsByPatient.get(att.patient_id) || [];
      list.push(mapAttachmentFromDb(att));
      attachmentsByPatient.set(att.patient_id, list);
    }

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
      evolutions: evolutionsByPatient.get(row.id) || [],
      budgets: budgetsByPatient.get(row.id) || [],
      attachments: attachmentsByPatient.get(row.id) || []
    }));

    const appointments = (appointmentsRes.data || []).map(mapAppointmentFromDb);
    const transactions = (transactionsRes.data || []).map(mapTransactionFromDb);

    const paidCommissions = {};
    for (const pc of paidCommissionsRes.data || []) {
      paidCommissions[pc.id] = {
        paidAt: pc.paid_at,
        amount: Number(pc.amount ?? 0)
      };
    }

    const documentTemplates = (templatesRes.data || []).map(mapTemplateFromDb);

    return {
      clinicId: CLINIC_ID,
      clinicName: clinicData?.clinic_name || defaults.clinicName,
      lgpdAcceptance: clinicData?.lgpd_acceptance || defaults.lgpdAcceptance,
      dentists,
      users,
      accessCodes,
      procedures,
      fixedCosts,
      patients,
      appointments,
      transactions,
      paidCommissions,
      documentTemplates
    };
  } catch (err) {
    console.error('[SuperDB] Falha ao carregar o workspace:', err);
    throw err;
  }
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  if (!isSuperdbConfigured() || !superdb) {
    throw new Error('SuperDB não configurado para registrar o acesso.');
  }
  try {
    await superdb
      .from('clinic_users')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', userId)
      .eq('clinic_id', CLINIC_ID);
  } catch (err) {
    console.error('Erro ao atualizar last_used_at no SuperDB:', err);
    throw err;
  }
}

export async function executeSuperdbOp(op) {
  if (!op || !op.type) return;
  if (!isSuperdbConfigured() || !superdb) {
    throw new Error('SuperDB não configurado. A operação não foi gravada.');
  }
  const a = Array.isArray(op.args) ? op.args : [];

  try {
    switch (op.type) {
      case 'saveWorkspaceClinicInfo':
        await superdb.from('clinics').update({ clinic_name: a[0] || 'Sttudio' }).eq('id', CLINIC_ID);
        break;

      case 'saveWorkspaceLgpd':
        await superdb.from('clinics').update({ lgpd_acceptance: a[0] || {} }).eq('id', CLINIC_ID);
        break;

      case 'createDentist': {
        const d = a[0] || {};
        await superdb.from('dentists').upsert({
          id: d.id,
          clinic_id: CLINIC_ID,
          name: d.name,
          cro: d.cro || '',
          specialty: d.specialty || 'Clínica Geral',
          color: d.color || 'wine',
          commission_rate: Number(d.commissionRate ?? 40)
        });
        break;
      }
      case 'updateDentist': {
        const [id, patch = {}] = a;
        const update = {};
        if (patch.name !== undefined) update.name = patch.name;
        if (patch.cro !== undefined) update.cro = patch.cro;
        if (patch.specialty !== undefined) update.specialty = patch.specialty;
        if (patch.color !== undefined) update.color = patch.color;
        if (patch.commissionRate !== undefined) update.commission_rate = Number(patch.commissionRate);
        if (Object.keys(update).length) {
          await superdb.from('dentists').update(update).eq('id', id).eq('clinic_id', CLINIC_ID);
        }
        break;
      }
      case 'deleteDentist':
        await superdb.from('dentists').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      case 'createUser':
      case 'saveUser':
      case 'saveAccessCode': {
        const u = a[0] || {};
        const userId = u.userId || u.id;
        await superdb.from('clinic_users').upsert({
          id: userId,
          clinic_id: CLINIC_ID,
          name: u.userName || u.name || 'Usuário',
          email: u.email || '',
          code: u.code || '',
          role: u.role || 'Operador',
          modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
          active: u.active !== false
        });
        break;
      }
      case 'toggleAccessCodeActive':
        await superdb.from('clinic_users').update({ active: Boolean(a[1]) }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'deleteUser':
        await superdb.from('clinic_users').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      case 'createProcedure': {
        const p = a[0] || {};
        await superdb.from('procedures').upsert({
          id: p.id,
          clinic_id: CLINIC_ID,
          code: p.code,
          name: p.name,
          specialty: p.specialty || 'Clínica Geral',
          duration: Number(p.duration ?? 30),
          price: Number(p.price ?? 0)
        });
        break;
      }
      case 'updateProcedure': {
        const [id, patch = {}] = a;
        const update = {};
        if (patch.code !== undefined) update.code = patch.code;
        if (patch.name !== undefined) update.name = patch.name;
        if (patch.specialty !== undefined) update.specialty = patch.specialty;
        if (patch.duration !== undefined) update.duration = Number(patch.duration);
        if (patch.price !== undefined) update.price = Number(patch.price);
        if (Object.keys(update).length) {
          await superdb.from('procedures').update(update).eq('id', id).eq('clinic_id', CLINIC_ID);
        }
        break;
      }

      case 'createPatient': {
        const pat = a[0] || {};
        await superdb.from('patients').upsert({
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
        break;
      }
      case 'updatePatientOdontogram':
        await superdb.from('patients').update({ odontogram: a[1] || {} }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'updatePatientCustomPrices':
        await superdb.from('patients').update({ custom_prices: a[1] || {} }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'updatePatientAnamnesis':
        await superdb.from('patients').update({ anamnesis: a[1] || {}, alerts: a[2] || [] }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'updatePatientLastVisit':
        await superdb.from('patients').update({ last_visit: a[1] || '' }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      case 'createEvolution': {
        const [patientId, ev = {}] = a;
        await superdb.from('patient_evolutions').upsert({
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
        break;
      }
      case 'updateEvolutionSignature': {
        const [patientId, evolutionId, sig = {}] = a;
        await superdb.from('patient_evolutions').update({
          signature_data_url: sig.signatureDataUrl || null,
          signed_at: sig.signedAt || null,
          signed_by: sig.signedBy || null
        }).eq('id', evolutionId).eq('patient_id', patientId).eq('clinic_id', CLINIC_ID);
        break;
      }

      case 'createBudget': {
        const [patientId, bud = {}] = a;
        await superdb.from('patient_budgets').upsert({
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
        break;
      }
      case 'updateBudgetStatus': {
        const [patientId, budgetId, status, closedAmount, discount] = a;
        await superdb.from('patient_budgets').update({
          status,
          closed_amount: Number(closedAmount ?? 0),
          discount: Number(discount ?? 0)
        }).eq('id', budgetId).eq('patient_id', patientId).eq('clinic_id', CLINIC_ID);
        break;
      }
      case 'updateBudgetSignature': {
        const [patientId, budgetId, sig = {}] = a;
        await superdb.from('patient_budgets').update({
          authorization_signature_url: sig.authorizationSignatureUrl || null,
          authorized_at: sig.authorizedAt || null,
          authorized_by: sig.authorizedBy || null
        }).eq('id', budgetId).eq('patient_id', patientId).eq('clinic_id', CLINIC_ID);
        break;
      }

      case 'createAttachment': {
        const [patientId, att = {}] = a;
        await superdb.from('patient_attachments').upsert({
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
        break;
      }

      case 'createAppointment': {
        const apt = a[0] || {};
        await superdb.from('appointments').upsert({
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
        break;
      }
      case 'updateAppointmentStatus':
        await superdb.from('appointments').update({ status: a[1] }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'updateAppointmentTime': {
        const update = { time: a[1] };
        if (a[2]) update.date = a[2];
        await superdb.from('appointments').update(update).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      }

      case 'createTransaction': {
        const tr = a[0] || {};
        await superdb.from('transactions').upsert({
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
        break;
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
        await superdb.from('transactions').upsert(rows);
        break;
      }
      case 'updateTransactionStatus':
        await superdb.from('transactions').update({ status: a[1] === 'Pendente' ? 'Pendente' : 'Pago' }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      case 'createPaidCommission': {
        const [key, pc = {}] = a;
        await superdb.from('paid_commissions').upsert({
          id: key,
          clinic_id: CLINIC_ID,
          dentist_id: pc.dentistId,
          month_key: pc.monthKey,
          paid_at: pc.paidAt,
          amount: Number(pc.amount ?? 0)
        });
        break;
      }

      case 'createFixedCost': {
        const fc = a[0] || {};
        await superdb.from('fixed_costs').upsert({
          id: fc.id,
          clinic_id: CLINIC_ID,
          name: fc.name,
          category: fc.category || 'Outros',
          amount: Number(fc.amount ?? 0)
        });
        break;
      }
      case 'updateFixedCostAmount':
        await superdb.from('fixed_costs').update({ amount: Number(a[1] ?? 0) }).eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;
      case 'deleteFixedCost':
        await superdb.from('fixed_costs').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      case 'saveDocumentTemplate': {
        const tpl = a[0] || {};
        await superdb.from('document_templates').upsert({
          id: tpl.id,
          clinic_id: CLINIC_ID,
          name: tpl.name,
          category: tpl.category || 'Personalizado',
          doc_title: tpl.docTitle || '',
          include_patient_sig: Boolean(tpl.includePatientSig),
          include_dentist_line: tpl.includeDentistLine !== false,
          body_html: tpl.bodyHtml || '<p><br/></p>'
        });
        break;
      }
      case 'deleteDocumentTemplate':
        await superdb.from('document_templates').delete().eq('id', a[0]).eq('clinic_id', CLINIC_ID);
        break;

      default:
        break;
    }
  } catch (err) {
    console.error(`Erro na operação SuperDB [${op.type}]:`, err);
    throw err;
  }
}
