import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import {
  db,
  OperationType,
  handleFirestoreError,
  resolveClinicId,
  ensureValidFirebaseUser
} from './firebase';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw, prefix = 'id') {
  const s = String(raw ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (s && VALID_ID_RE.test(s)) return s;
  return `${prefix}-${Date.now()}`;
}

function clampStr(raw, maxLen, fallback = '') {
  const str = String(raw ?? fallback);
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function clampNonEmptyStr(raw, maxLen, fallback) {
  const trimmed = clampStr(raw, maxLen, fallback).trim();
  return trimmed.length > 0 ? trimmed : fallback.slice(0, maxLen);
}

function clampNum(raw, min, max, fallback = 0) {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function sanitizeDentistPayload(uid, d, includeCreatedAt = true) {
  const id = sanitizeId(d.id, 'dent');
  const payload = {
    ownerUid: uid,
    id,
    name: clampNonEmptyStr(d.name, 160, 'Profissional'),
    cro: clampStr(d.cro, 80, ''),
    specialty: clampStr(d.specialty, 120, 'Clínica Geral'),
    color: clampStr(d.color, 40, 'wine'),
    commissionRate: clampNum(d.commissionRate, 0, 100, 40),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeUserPayload(uid, u, includeCreatedAt = true) {
  const id = sanitizeId(u.id, 'usr');
  const rawModules = Array.isArray(u.modules)
    ? u.modules.filter((m) => typeof m === 'string' && m.trim().length > 0).slice(0, 15)
    : [];
  const modules = rawModules.length > 0 ? rawModules : ['dashboard'];
  const payload = {
    ownerUid: uid,
    id,
    name: clampNonEmptyStr(u.name, 160, 'Usuário'),
    email: clampStr(u.email, 160, ''),
    code: clampStr(u.code, 32, ''),
    role: clampNonEmptyStr(u.role, 100, 'Operador'),
    modules,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeProcedurePayload(uid, p, includeCreatedAt = true) {
  const id = sanitizeId(p.id, 'proc');
  const payload = {
    ownerUid: uid,
    id,
    code: clampNonEmptyStr(p.code, 30, '00.00'),
    name: clampNonEmptyStr(p.name, 200, 'Procedimento'),
    specialty: clampNonEmptyStr(p.specialty, 100, 'Clínica Geral'),
    duration: clampNum(p.duration, 5, 600, 30),
    price: clampNum(p.price, 0, 1000000, 0),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeMapLimit(obj, maxEntries) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const entries = Object.entries(obj).slice(0, maxEntries);
  return Object.fromEntries(entries);
}

function sanitizePatientPayload(uid, p, includeCreatedAt = true) {
  const id = sanitizeId(p.id, 'pat');
  const alerts = Array.isArray(p.alerts)
    ? p.alerts.filter((a) => typeof a === 'string').slice(0, 30).map((a) => clampStr(a, 120))
    : [];
  const payload = {
    ownerUid: uid,
    id,
    name: clampNonEmptyStr(p.name, 160, 'Paciente'),
    cpf: clampStr(p.cpf, 24, ''),
    phone: clampStr(p.phone, 32, ''),
    birthDate: clampStr(p.birthDate, 20, ''),
    email: clampStr(p.email, 160, ''),
    alerts,
    lastVisit: clampStr(p.lastVisit, 20, ''),
    nextReturn: clampStr(p.nextReturn, 20, ''),
    customPrices: sanitizeMapLimit(p.customPrices, 200),
    anamnesis: sanitizeMapLimit(p.anamnesis, 30),
    odontogram: sanitizeMapLimit(p.odontogram, 64),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeEvolutionPayload(uid, patientId, ev, includeCreatedAt = true) {
  const id = sanitizeId(ev.id, 'ev');
  const pId = sanitizeId(patientId, 'pat');
  const payload = {
    ownerUid: uid,
    patientId: pId,
    id,
    date: clampNonEmptyStr(ev.date, 20, new Date().toISOString().slice(0, 10)),
    dentistId: clampStr(ev.dentistId, 128, ''),
    dentist: clampStr(ev.dentist, 160, ''),
    procedure: clampNonEmptyStr(ev.procedure, 220, 'Atendimento Clínico'),
    chargedValue: clampNum(ev.chargedValue, 0, 1000000, 0),
    notes: clampStr(ev.notes, 4000, ''),
    signatureDataUrl: ev.signatureDataUrl ? clampStr(ev.signatureDataUrl, 350000) : null,
    signedAt: ev.signedAt ? clampStr(ev.signedAt, 40) : null,
    signedBy: ev.signedBy ? clampStr(ev.signedBy, 160) : null,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeBudgetPayload(uid, patientId, bud, includeCreatedAt = true) {
  const id = sanitizeId(bud.id, 'bud');
  const pId = sanitizeId(patientId, 'pat');
  const validStatuses = ['Em Aberto', 'Fechado', 'Recusado'];
  const status = validStatuses.includes(bud.status) ? bud.status : 'Em Aberto';
  const rawItems = Array.isArray(bud.items) ? bud.items.slice(0, 50) : [];
  const items = rawItems.length > 0
    ? rawItems.map((it, idx) => ({
        id: clampNonEmptyStr(it?.id, 80, `bi-${idx}`),
        procedureId: clampStr(it?.procedureId, 128, ''),
        name: clampNonEmptyStr(it?.name, 200, 'Procedimento'),
        tooth: clampStr(it?.tooth, 40, 'Geral'),
        qty: clampNum(it?.qty, 1, 1000, 1),
        unitPrice: clampNum(it?.unitPrice, 0, 1000000, 0),
      }))
    : [{ id: 'bi-0', procedureId: '', name: 'Atendimento', tooth: 'Geral', qty: 1, unitPrice: 0 }];

  const payload = {
    ownerUid: uid,
    patientId: pId,
    id,
    title: clampNonEmptyStr(bud.title, 200, 'Plano de Tratamento'),
    dentistId: clampStr(bud.dentistId, 128, ''),
    date: clampNonEmptyStr(bud.date, 20, new Date().toISOString().slice(0, 10)),
    status,
    discount: clampNum(bud.discount, 0, 1000000, 0),
    closedAmount: clampNum(bud.closedAmount, 0, 1000000, 0),
    items,
    authorizationSignatureUrl: bud.authorizationSignatureUrl
      ? clampStr(bud.authorizationSignatureUrl, 350000)
      : null,
    authorizedAt: bud.authorizedAt ? clampStr(bud.authorizedAt, 40) : null,
    authorizedBy: bud.authorizedBy ? clampStr(bud.authorizedBy, 160) : null,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeAttachmentPayload(uid, patientId, att) {
  const id = sanitizeId(att.id, 'att');
  const pId = sanitizeId(patientId, 'pat');
  return {
    ownerUid: uid,
    patientId: pId,
    id,
    name: clampNonEmptyStr(att.name, 220, 'Arquivo'),
    category: clampStr(att.category, 80, 'Radiografia'),
    date: clampStr(att.date, 20, new Date().toISOString().slice(0, 10)),
    size: clampStr(att.size, 40, ''),
    type: clampStr(att.type, 100, 'image/png'),
    url: clampNonEmptyStr(att.url, 850000, 'data:,'),
    notes: clampStr(att.notes, 2000, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeAppointmentPayload(uid, apt, includeCreatedAt = true) {
  const id = sanitizeId(apt.id, 'apt');
  const validStatuses = ['Agendado', 'Confirmado', 'Em Atendimento', 'Concluído', 'Faltou'];
  const status = validStatuses.includes(apt.status) ? apt.status : 'Agendado';
  const payload = {
    ownerUid: uid,
    id,
    date: clampNonEmptyStr(apt.date, 20, new Date().toISOString().slice(0, 10)),
    time: clampNonEmptyStr(apt.time, 10, '09:00'),
    duration: clampNum(apt.duration, 5, 600, 45),
    patientId: clampNonEmptyStr(apt.patientId, 128, 'pat'),
    patientName: clampNonEmptyStr(apt.patientName, 160, 'Paciente'),
    dentistId: clampStr(apt.dentistId, 128, ''),
    procedureId: clampStr(apt.procedureId, 128, ''),
    procedureName: clampStr(apt.procedureName, 200, ''),
    status,
    notes: clampStr(apt.notes, 1500, ''),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeTransactionPayload(uid, tr, includeCreatedAt = true) {
  const id = sanitizeId(tr.id, 'tr');
  const dateStr = clampNonEmptyStr(tr.date, 20, new Date().toISOString().slice(0, 10));
  const payload = {
    ownerUid: uid,
    id,
    date: dateStr,
    monthKey: clampNonEmptyStr(tr.monthKey || dateStr.slice(0, 7), 10, dateStr.slice(0, 7)),
    description: clampNonEmptyStr(tr.description, 250, 'Lançamento'),
    category: clampStr(tr.category, 80, 'Outros'),
    type: tr.type === 'expense' ? 'expense' : 'income',
    amount: clampNum(tr.amount, 0, 10000000, 0),
    status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
    method: clampStr(tr.method, 80, 'PIX'),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeFixedCostPayload(uid, fc, includeCreatedAt = true) {
  const id = sanitizeId(fc.id, 'fc');
  const payload = {
    ownerUid: uid,
    id,
    name: clampNonEmptyStr(fc.name, 160, 'Custo Fixo'),
    category: clampStr(fc.category, 80, 'Outros'),
    amount: clampNum(fc.amount, 0, 10000000, 0),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizePaidCommissionPayload(uid, key, pc) {
  const id = sanitizeId(key, 'comm');
  return {
    ownerUid: uid,
    id,
    dentistId: clampNonEmptyStr(pc.dentistId, 128, 'dent'),
    monthKey: clampNonEmptyStr(pc.monthKey, 10, new Date().toISOString().slice(0, 7)),
    paidAt: clampNonEmptyStr(pc.paidAt, 20, new Date().toISOString().slice(0, 10)),
    amount: clampNum(pc.amount, 0, 10000000, 0),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeTemplatePayload(uid, tpl, includeCreatedAt = true) {
  const id = sanitizeId(tpl.id, 'tpl');
  const payload = {
    ownerUid: uid,
    id,
    name: clampNonEmptyStr(tpl.name, 160, 'Modelo'),
    category: clampStr(tpl.category, 80, 'Personalizado'),
    docTitle: clampStr(tpl.docTitle, 160, ''),
    includePatientSig: Boolean(tpl.includePatientSig),
    includeDentistLine: tpl.includeDentistLine !== false,
    bodyHtml: clampNonEmptyStr(tpl.bodyHtml, 60000, '<p><br/></p>'),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeAccessCodePayload(uid, u, includeCreatedAt = true) {
  const userId = sanitizeId(u.userId || u.id, 'usr');
  const id = sanitizeId(u.accessCodeId || `ac-${userId}`, 'ac');
  const rawModules = Array.isArray(u.modules)
    ? u.modules.filter((m) => typeof m === 'string' && m.trim().length > 0).slice(0, 15)
    : [];
  const modules = rawModules.length > 0 ? rawModules : ['dashboard'];
  const payload = {
    ownerUid: uid,
    id,
    userId,
    userName: clampNonEmptyStr(u.userName || u.name, 160, 'Usuário'),
    role: clampNonEmptyStr(u.role, 100, 'Operador'),
    code: clampStr(u.code, 32, ''),
    modules,
    active: u.active !== false,
    updatedAt: serverTimestamp(),
  };
  if (u.lastUsedAt) payload.lastUsedAt = clampStr(u.lastUsedAt, 40);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

async function listScopedCollection(clinicId, uid, subcol, maxDocs = 200) {
  const path = `clinics/${clinicId}/${subcol}`;
  try {
    const q = query(collection(db, 'clinics', clinicId, subcol), where('ownerUid', '==', uid), limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function listPatientSubcollection(clinicId, uid, patientId, subcol, maxDocs = 100) {
  const path = `clinics/${clinicId}/patients/${patientId}/${subcol}`;
  try {
    const q = query(
      collection(db, 'clinics', clinicId, 'patients', patientId, subcol),
      where('ownerUid', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadOrInitClinicWorkspace(user, defaults) {
  if (!ensureValidFirebaseUser(user)) {
    throw new Error('Usuário Google não verificado.');
  }
  const clinicId = resolveClinicId(user);
  const uid = user.uid;
  const clinicPath = `clinics/${clinicId}`;
  const clinicRef = doc(db, 'clinics', clinicId);

  let clinicSnap;
  try {
    clinicSnap = await getDoc(clinicRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, clinicPath);
  }

  if (!clinicSnap.exists()) {
    try {
      await setDoc(clinicRef, {
        ownerUid: uid,
        clinicName: clampNonEmptyStr(defaults.clinicName, 160, 'Sttudio Sorriso'),
        clinicEmail: clampStr(user.email, 160, ''),
        lgpdAcceptance: {
          accepted: Boolean(defaults.lgpdAcceptance?.accepted),
          acceptedAt: defaults.lgpdAcceptance?.acceptedAt ?? null,
          acceptedBy: defaults.lgpdAcceptance?.acceptedBy ?? null,
          version: clampStr(defaults.lgpdAcceptance?.version, 40, 'v1.0.0'),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, clinicPath);
    }

    const seedOps = [];
    (defaults.dentists || []).slice(0, 20).forEach((d) => {
      const id = sanitizeId(d.id, 'dent');
      seedOps.push({
        ref: doc(db, 'clinics', clinicId, 'dentists', id),
        data: sanitizeDentistPayload(uid, { ...d, id }, true),
      });
    });
    (defaults.users || []).slice(0, 20).forEach((u) => {
      const id = sanitizeId(u.id, 'usr');
      seedOps.push({
        ref: doc(db, 'clinics', clinicId, 'users', id),
        data: sanitizeUserPayload(uid, { ...u, id }, true),
      });
      const acPayload = sanitizeAccessCodePayload(uid, { ...u, userId: id, active: u.active !== false }, true);
      seedOps.push({
        ref: doc(db, 'clinics', clinicId, 'accessCodes', acPayload.id),
        data: acPayload,
      });
    });
    (defaults.procedures || []).slice(0, 50).forEach((p) => {
      const id = sanitizeId(p.id, 'proc');
      seedOps.push({
        ref: doc(db, 'clinics', clinicId, 'procedures', id),
        data: sanitizeProcedurePayload(uid, { ...p, id }, true),
      });
    });
    (defaults.fixedCosts || []).slice(0, 30).forEach((fc) => {
      const id = sanitizeId(fc.id, 'fc');
      seedOps.push({
        ref: doc(db, 'clinics', clinicId, 'fixedCosts', id),
        data: sanitizeFixedCostPayload(uid, { ...fc, id }, true),
      });
    });

    try {
      const batch = writeBatch(db);
      seedOps.forEach((op) => batch.set(op.ref, op.data));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, clinicPath);
    }

    const seededAccessCodes = (defaults.users || []).slice(0, 20).map((u) => {
      const id = sanitizeId(u.id, 'usr');
      return {
        id: `ac-${id}`,
        userId: id,
        userName: u.name,
        role: u.role,
        code: u.code || '',
        modules: u.modules || ['dashboard'],
        active: u.active !== false,
        lastUsedAt: null,
      };
    });

    return {
      clinicId,
      clinicName: defaults.clinicName,
      lgpdAcceptance: defaults.lgpdAcceptance,
      dentists: defaults.dentists,
      users: defaults.users,
      accessCodes: seededAccessCodes,
      procedures: defaults.procedures,
      fixedCosts: defaults.fixedCosts,
      patients: [],
      appointments: [],
      transactions: [],
      paidCommissions: {},
      documentTemplates: [],
    };
  }

  const workspaceData = clinicSnap.data() || {};
  const [
    dentists,
    users,
    rawAccessCodes,
    procedures,
    rawPatients,
    appointments,
    transactions,
    fixedCosts,
    paidCommList,
    documentTemplates,
  ] = await Promise.all([
    listScopedCollection(clinicId, uid, 'dentists', 50),
    listScopedCollection(clinicId, uid, 'users', 50),
    listScopedCollection(clinicId, uid, 'accessCodes', 50),
    listScopedCollection(clinicId, uid, 'procedures', 200),
    listScopedCollection(clinicId, uid, 'patients', 200),
    listScopedCollection(clinicId, uid, 'appointments', 300),
    listScopedCollection(clinicId, uid, 'transactions', 300),
    listScopedCollection(clinicId, uid, 'fixedCosts', 100),
    listScopedCollection(clinicId, uid, 'paidCommissions', 100),
    listScopedCollection(clinicId, uid, 'documentTemplates', 50),
  ]);

  let accessCodes = rawAccessCodes;
  if (users.length > 0) {
    const existingUserIds = new Set(rawAccessCodes.map((ac) => ac.userId));
    const missingUsers = users.filter((u) => !existingUserIds.has(u.id)).slice(0, 50);
    if (missingUsers.length > 0) {
      const migrated = [];
      for (const u of missingUsers) {
        const uId = sanitizeId(u.id, 'usr');
        await fsSaveAccessCode(user, { ...u, id: uId, userId: uId, active: true });
        migrated.push({
          id: sanitizeId(`ac-${uId}`, 'ac'),
          userId: uId,
          userName: clampNonEmptyStr(u.name, 160, 'Usuário'),
          role: clampNonEmptyStr(u.role, 100, 'Operador'),
          code: clampStr(u.code, 32, ''),
          modules: Array.isArray(u.modules) && u.modules.length > 0 ? u.modules : ['dashboard'],
          active: true,
          lastUsedAt: null,
        });
      }
      accessCodes = [...rawAccessCodes, ...migrated];
    }
  }

  const patientsWithSubs = await Promise.all(
    rawPatients.map(async (pat) => {
      const [evolutions, budgets, attachments] = await Promise.all([
        listPatientSubcollection(clinicId, uid, pat.id, 'evolutions', 50),
        listPatientSubcollection(clinicId, uid, pat.id, 'budgets', 50),
        listPatientSubcollection(clinicId, uid, pat.id, 'attachments', 30),
      ]);
      return {
        ...pat,
        evolutions,
        budgets,
        attachments,
      };
    })
  );

  const paidCommissions = {};
  paidCommList.forEach((pc) => {
    paidCommissions[pc.id] = { paidAt: pc.paidAt, amount: pc.amount };
  });

  return {
    clinicId,
    clinicName: workspaceData.clinicName || defaults.clinicName,
    lgpdAcceptance: workspaceData.lgpdAcceptance || defaults.lgpdAcceptance,
    dentists,
    users,
    accessCodes,
    procedures,
    fixedCosts,
    patients: patientsWithSubs,
    appointments,
    transactions,
    paidCommissions,
    documentTemplates,
  };
}

export function subscribeClinicCollections(user, callbacks) {
  const clinicId = resolveClinicId(user);
  const uid = user.uid;
  const unsubs = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'clinics', clinicId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          callbacks.onWorkspace({
            clinicName: data.clinicName,
            lgpdAcceptance: data.lgpdAcceptance,
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `clinics/${clinicId}`)
    )
  );

  const bindCol = (subcol, maxDocs, handler) => {
    const path = `clinics/${clinicId}/${subcol}`;
    const q = query(collection(db, 'clinics', clinicId, subcol), where('ownerUid', '==', uid), limit(maxDocs));
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          handler(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, path)
      )
    );
  };

  bindCol('dentists', 50, callbacks.onDentists);
  bindCol('users', 50, callbacks.onUsers);
  if (typeof callbacks.onAccessCodes === 'function') {
    bindCol('accessCodes', 50, callbacks.onAccessCodes);
  }
  bindCol('procedures', 200, callbacks.onProcedures);
  bindCol('patients', 200, callbacks.onPatients);
  bindCol('appointments', 300, callbacks.onAppointments);
  bindCol('transactions', 300, callbacks.onTransactions);
  bindCol('fixedCosts', 100, callbacks.onFixedCosts);
  bindCol('documentTemplates', 50, callbacks.onDocumentTemplates);
  bindCol('paidCommissions', 100, (items) => {
    const map = {};
    items.forEach((pc) => {
      map[pc.id] = { paidAt: pc.paidAt, amount: pc.amount };
    });
    callbacks.onPaidCommissions(map);
  });

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
}

export function subscribePatientSubcollections(user, patientId, callbacks) {
  const clinicId = resolveClinicId(user);
  const uid = user.uid;
  const pId = sanitizeId(patientId, 'pat');
  const unsubs = [];

  const bindSub = (subcol, maxDocs, handler) => {
    const path = `clinics/${clinicId}/patients/${pId}/${subcol}`;
    const q = query(
      collection(db, 'clinics', clinicId, 'patients', pId, subcol),
      where('ownerUid', '==', uid),
      limit(maxDocs)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => handler(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
        (error) => handleFirestoreError(error, OperationType.LIST, path)
      )
    );
  };

  bindSub('evolutions', 100, callbacks.onEvolutions);
  bindSub('budgets', 100, callbacks.onBudgets);
  bindSub('attachments', 50, callbacks.onAttachments);

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
}

export async function fsSaveWorkspaceClinicInfo(user, clinicName) {
  const clinicId = resolveClinicId(user);
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      clinicName: clampNonEmptyStr(clinicName, 160, 'Sttudio Sorriso'),
      clinicEmail: clampStr(user.email, 160, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSaveWorkspaceLgpd(user, lgpdAcceptance) {
  const clinicId = resolveClinicId(user);
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      lgpdAcceptance: {
        accepted: Boolean(lgpdAcceptance?.accepted),
        acceptedAt: lgpdAcceptance?.acceptedAt ?? null,
        acceptedBy: lgpdAcceptance?.acceptedBy ?? null,
        version: clampStr(lgpdAcceptance?.version, 40, 'v1.0.0'),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateDentist(user, dentist) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeDentistPayload(user.uid, dentist, true);
  const path = `clinics/${clinicId}/dentists/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'dentists', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateDentist(user, dentistId, patch) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(dentistId, 'dent');
  const path = `clinics/${clinicId}/dentists/${id}`;
  const updateData = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) updateData.name = clampNonEmptyStr(patch.name, 160, 'Profissional');
  if (patch.cro !== undefined) updateData.cro = clampStr(patch.cro, 80, '');
  if (patch.specialty !== undefined) updateData.specialty = clampStr(patch.specialty, 120, 'Clínica Geral');
  if (patch.color !== undefined) updateData.color = clampStr(patch.color, 40, 'wine');
  if (patch.commissionRate !== undefined) updateData.commissionRate = clampNum(patch.commissionRate, 0, 100, 40);
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'dentists', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteDentist(user, dentistId) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(dentistId, 'dent');
  const path = `clinics/${clinicId}/dentists/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'dentists', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsSaveAccessCode(user, targetUser) {
  const clinicId = resolveClinicId(user);
  const userId = sanitizeId(targetUser.userId || targetUser.id, 'usr');
  const accessCodeId = sanitizeId(`ac-${userId}`, 'ac');
  const path = `clinics/${clinicId}/accessCodes/${accessCodeId}`;
  const ref = doc(db, 'clinics', clinicId, 'accessCodes', accessCodeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeAccessCodePayload(user.uid, { ...targetUser, userId, accessCodeId }, true));
    } else {
      const full = sanitizeAccessCodePayload(user.uid, { ...targetUser, userId, accessCodeId }, false);
      await updateDoc(ref, {
        userName: full.userName,
        role: full.role,
        code: full.code,
        modules: full.modules,
        active: full.active,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsToggleAccessCodeActive(user, userId, active) {
  const clinicId = resolveClinicId(user);
  const uId = sanitizeId(userId, 'usr');
  const accessCodeId = sanitizeId(`ac-${uId}`, 'ac');
  const path = `clinics/${clinicId}/accessCodes/${accessCodeId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'accessCodes', accessCodeId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsMarkAccessCodeUsed(user, userId) {
  const clinicId = resolveClinicId(user);
  const uId = sanitizeId(userId, 'usr');
  const accessCodeId = sanitizeId(`ac-${uId}`, 'ac');
  const path = `clinics/${clinicId}/accessCodes/${accessCodeId}`;
  const ref = doc(db, 'clinics', clinicId, 'accessCodes', accessCodeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      lastUsedAt: clampStr(new Date().toISOString(), 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteAccessCode(user, userId) {
  const clinicId = resolveClinicId(user);
  const uId = sanitizeId(userId, 'usr');
  const accessCodeId = sanitizeId(`ac-${uId}`, 'ac');
  const path = `clinics/${clinicId}/accessCodes/${accessCodeId}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'accessCodes', accessCodeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreateUser(user, targetUser) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeUserPayload(user.uid, targetUser, true);
  const path = `clinics/${clinicId}/users/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'users', payload.id), payload);
    await fsSaveAccessCode(user, { ...targetUser, id: payload.id, userId: payload.id });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsSaveUser(user, targetUser) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(targetUser.id, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  const ref = doc(db, 'clinics', clinicId, 'users', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeUserPayload(user.uid, { ...targetUser, id }, true));
    } else {
      const full = sanitizeUserPayload(user.uid, { ...targetUser, id }, false);
      await updateDoc(ref, {
        name: full.name,
        email: full.email,
        code: full.code,
        role: full.role,
        modules: full.modules,
        updatedAt: serverTimestamp(),
      });
    }
    await fsSaveAccessCode(user, { ...targetUser, id, userId: id });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsDeleteUser(user, userId) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(userId, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'users', id));
    await fsDeleteAccessCode(user, id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreateProcedure(user, proc) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeProcedurePayload(user.uid, proc, true);
  const path = `clinics/${clinicId}/procedures/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'procedures', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateProcedure(user, procId, patch) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(procId, 'proc');
  const path = `clinics/${clinicId}/procedures/${id}`;
  const updateData = { updatedAt: serverTimestamp() };
  if (patch.code !== undefined) updateData.code = clampNonEmptyStr(patch.code, 30, '00.00');
  if (patch.name !== undefined) updateData.name = clampNonEmptyStr(patch.name, 200, 'Procedimento');
  if (patch.specialty !== undefined) updateData.specialty = clampNonEmptyStr(patch.specialty, 100, 'Clínica Geral');
  if (patch.duration !== undefined) updateData.duration = clampNum(patch.duration, 5, 600, 30);
  if (patch.price !== undefined) updateData.price = clampNum(patch.price, 0, 1000000, 0);
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'procedures', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreatePatient(user, patient) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizePatientPayload(user.uid, patient, true);
  const path = `clinics/${clinicId}/patients/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'patients', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdatePatientOdontogram(user, patientId, odontogram) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      odontogram: sanitizeMapLimit(odontogram, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdatePatientCustomPrices(user, patientId, customPrices) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      customPrices: sanitizeMapLimit(customPrices, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdatePatientAnamnesis(user, patientId, anamnesis, alerts) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  const safeAlerts = (Array.isArray(alerts) ? alerts : [])
    .filter((a) => typeof a === 'string')
    .slice(0, 30)
    .map((a) => clampStr(a, 120));
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      anamnesis: sanitizeMapLimit(anamnesis, 30),
      alerts: safeAlerts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdatePatientLastVisit(user, patientId, lastVisit) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      lastVisit: clampStr(lastVisit, 20, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateEvolution(user, patientId, evolution) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeEvolutionPayload(user.uid, patientId, evolution, true);
  const path = `clinics/${clinicId}/patients/${payload.patientId}/evolutions/${payload.id}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', payload.patientId, 'evolutions', payload.id),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateEvolutionSignature(user, patientId, evolutionId, sig) {
  const clinicId = resolveClinicId(user);
  const pId = sanitizeId(patientId, 'pat');
  const eId = sanitizeId(evolutionId, 'ev');
  const path = `clinics/${clinicId}/patients/${pId}/evolutions/${eId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', pId, 'evolutions', eId), {
      signatureDataUrl: sig.signatureDataUrl ? clampStr(sig.signatureDataUrl, 350000) : null,
      signedAt: sig.signedAt ? clampStr(sig.signedAt, 40) : null,
      signedBy: sig.signedBy ? clampStr(sig.signedBy, 160) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateBudget(user, patientId, budget) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeBudgetPayload(user.uid, patientId, budget, true);
  const path = `clinics/${clinicId}/patients/${payload.patientId}/budgets/${payload.id}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', payload.patientId, 'budgets', payload.id),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateBudgetStatus(user, patientId, budgetId, status, closedAmount, discount) {
  const clinicId = resolveClinicId(user);
  const pId = sanitizeId(patientId, 'pat');
  const bId = sanitizeId(budgetId, 'bud');
  const path = `clinics/${clinicId}/patients/${pId}/budgets/${bId}`;
  const validStatuses = ['Em Aberto', 'Fechado', 'Recusado'];
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', pId, 'budgets', bId), {
      status: validStatuses.includes(status) ? status : 'Em Aberto',
      closedAmount: clampNum(closedAmount, 0, 1000000, 0),
      discount: clampNum(discount, 0, 1000000, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdateBudgetSignature(user, patientId, budgetId, sig) {
  const clinicId = resolveClinicId(user);
  const pId = sanitizeId(patientId, 'pat');
  const bId = sanitizeId(budgetId, 'bud');
  const path = `clinics/${clinicId}/patients/${pId}/budgets/${bId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', pId, 'budgets', bId), {
      authorizationSignatureUrl: sig.authorizationSignatureUrl
        ? clampStr(sig.authorizationSignatureUrl, 350000)
        : null,
      authorizedAt: sig.authorizedAt ? clampStr(sig.authorizedAt, 40) : null,
      authorizedBy: sig.authorizedBy ? clampStr(sig.authorizedBy, 160) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateAttachment(user, patientId, attachment) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeAttachmentPayload(user.uid, patientId, attachment);
  const path = `clinics/${clinicId}/patients/${payload.patientId}/attachments/${payload.id}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', payload.patientId, 'attachments', payload.id),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsCreateAppointment(user, appointment) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeAppointmentPayload(user.uid, appointment, true);
  const path = `clinics/${clinicId}/appointments/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'appointments', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateAppointmentStatus(user, appointmentId, status) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(appointmentId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  const validStatuses = ['Agendado', 'Confirmado', 'Em Atendimento', 'Concluído', 'Faltou'];
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), {
      status: validStatuses.includes(status) ? status : 'Agendado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdateAppointmentTime(user, appointmentId, time, date) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(appointmentId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  const updateData = {
    time: clampNonEmptyStr(time, 10, '09:00'),
    updatedAt: serverTimestamp(),
  };
  if (date) updateData.date = clampNonEmptyStr(date, 20, new Date().toISOString().slice(0, 10));
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateTransaction(user, transaction) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeTransactionPayload(user.uid, transaction, true);
  const path = `clinics/${clinicId}/transactions/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'transactions', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsCreateTransactionsBatch(user, transactions) {
  const clinicId = resolveClinicId(user);
  const path = `clinics/${clinicId}/transactions`;
  try {
    const batch = writeBatch(db);
    (transactions || []).slice(0, 100).forEach((tr) => {
      const payload = sanitizeTransactionPayload(user.uid, tr, true);
      batch.set(doc(db, 'clinics', clinicId, 'transactions', payload.id), payload);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsUpdateTransactionStatus(user, transactionId, status) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(transactionId, 'tr');
  const path = `clinics/${clinicId}/transactions/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'transactions', id), {
      status: status === 'Pendente' ? 'Pendente' : 'Pago',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateFixedCost(user, fixedCost) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizeFixedCostPayload(user.uid, fixedCost, true);
  const path = `clinics/${clinicId}/fixedCosts/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'fixedCosts', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateFixedCostAmount(user, fixedCostId, amount) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(fixedCostId, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id), {
      amount: clampNum(amount, 0, 10000000, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteFixedCost(user, fixedCostId) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(fixedCostId, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreatePaidCommission(user, key, paidCommission) {
  const clinicId = resolveClinicId(user);
  const payload = sanitizePaidCommissionPayload(user.uid, key, paidCommission);
  const path = `clinics/${clinicId}/paidCommissions/${payload.id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'paidCommissions', payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsSaveDocumentTemplate(user, template) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(template.id, 'tpl');
  const path = `clinics/${clinicId}/documentTemplates/${id}`;
  const ref = doc(db, 'clinics', clinicId, 'documentTemplates', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeTemplatePayload(user.uid, { ...template, id }, true));
    } else {
      const full = sanitizeTemplatePayload(user.uid, { ...template, id }, false);
      await updateDoc(ref, {
        name: full.name,
        category: full.category,
        docTitle: full.docTitle,
        includePatientSig: full.includePatientSig,
        includeDentistLine: full.includeDentistLine,
        bodyHtml: full.bodyHtml,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsDeleteDocumentTemplate(user, templateId) {
  const clinicId = resolveClinicId(user);
  const id = sanitizeId(templateId, 'tpl');
  const path = `clinics/${clinicId}/documentTemplates/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'documentTemplates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function executeQueuedSyncOp(user, op) {
  if (!op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];
  switch (op.type) {
    case 'saveWorkspaceClinicInfo':
      return fsSaveWorkspaceClinicInfo(user, a[0]);
    case 'saveWorkspaceLgpd':
      return fsSaveWorkspaceLgpd(user, a[0]);
    case 'createDentist':
      return fsCreateDentist(user, a[0]);
    case 'updateDentist':
      return fsUpdateDentist(user, a[0], a[1]);
    case 'deleteDentist':
      return fsDeleteDentist(user, a[0]);
    case 'createUser':
      return fsCreateUser(user, a[0]);
    case 'saveUser':
      return fsSaveUser(user, a[0]);
    case 'deleteUser':
      return fsDeleteUser(user, a[0]);
    case 'saveAccessCode':
      return fsSaveAccessCode(user, a[0]);
    case 'toggleAccessCodeActive':
      return fsToggleAccessCodeActive(user, a[0], a[1]);
    case 'createProcedure':
      return fsCreateProcedure(user, a[0]);
    case 'updateProcedure':
      return fsUpdateProcedure(user, a[0], a[1]);
    case 'createPatient':
      return fsCreatePatient(user, a[0]);
    case 'updatePatientOdontogram':
      return fsUpdatePatientOdontogram(user, a[0], a[1]);
    case 'updatePatientCustomPrices':
      return fsUpdatePatientCustomPrices(user, a[0], a[1]);
    case 'updatePatientAnamnesis':
      return fsUpdatePatientAnamnesis(user, a[0], a[1], a[2]);
    case 'updatePatientLastVisit':
      return fsUpdatePatientLastVisit(user, a[0], a[1]);
    case 'createEvolution':
      return fsCreateEvolution(user, a[0], a[1]);
    case 'updateEvolutionSignature':
      return fsUpdateEvolutionSignature(user, a[0], a[1], a[2]);
    case 'createBudget':
      return fsCreateBudget(user, a[0], a[1]);
    case 'updateBudgetStatus':
      return fsUpdateBudgetStatus(user, a[0], a[1], a[2], a[3], a[4]);
    case 'updateBudgetSignature':
      return fsUpdateBudgetSignature(user, a[0], a[1], a[2]);
    case 'createAttachment':
      return fsCreateAttachment(user, a[0], a[1]);
    case 'createAppointment':
      return fsCreateAppointment(user, a[0]);
    case 'updateAppointmentStatus':
      return fsUpdateAppointmentStatus(user, a[0], a[1]);
    case 'updateAppointmentTime':
      return fsUpdateAppointmentTime(user, a[0], a[1], a[2]);
    case 'createTransaction':
      return fsCreateTransaction(user, a[0]);
    case 'createTransactionsBatch':
      return fsCreateTransactionsBatch(user, a[0]);
    case 'updateTransactionStatus':
      return fsUpdateTransactionStatus(user, a[0], a[1]);
    case 'createFixedCost':
      return fsCreateFixedCost(user, a[0]);
    case 'updateFixedCostAmount':
      return fsUpdateFixedCostAmount(user, a[0], a[1]);
    case 'deleteFixedCost':
      return fsDeleteFixedCost(user, a[0]);
    case 'createPaidCommission':
      return fsCreatePaidCommission(user, a[0], a[1]);
    case 'saveDocumentTemplate':
      return fsSaveDocumentTemplate(user, a[0]);
    case 'deleteDocumentTemplate':
      return fsDeleteDocumentTemplate(user, a[0]);
    default:
      return undefined;
  }
}
