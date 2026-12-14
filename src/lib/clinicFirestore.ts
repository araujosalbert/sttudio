import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const VALID_MODULES = new Set([
  'dashboard',
  'agenda',
  'patients',
  'operations',
  'prices',
  'finance',
  'commissions',
  'users',
  'lgpd'
]);

const BUDGET_STATUSES = new Set(['Em Aberto', 'Fechado', 'Recusado', 'Aprovado', 'Cancelado']);
const APPOINTMENT_STATUSES = new Set([
  'Agendado',
  'Confirmado',
  'Em Atendimento',
  'Concluído',
  'Faltou',
  'Cancelado'
]);

export function sanitizeDocId(rawId: unknown, fallbackPrefix = 'doc'): string {
  const cleaned = String(rawId || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

function clampNum(val: unknown, min = 0, max = 10000000, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampStrList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((v) => clampStr(v, maxItemLen).trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeModules(val: unknown): string[] {
  const list = Array.isArray(val)
    ? val.map((m) => String(m)).filter((m) => VALID_MODULES.has(m))
    : [];
  const deduped = Array.from(new Set(list)).slice(0, 12);
  return deduped.length > 0 ? deduped : ['dashboard'];
}

function sanitizeCustomPrices(val: unknown): Record<string, number> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const out: Record<string, number> = {};
  Object.entries(val as Record<string, unknown>)
    .slice(0, 200)
    .forEach(([k, v]) => {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        out[sanitizeDocId(k, 'proc')] = Math.min(1000000, n);
      }
    });
  return out;
}

function sanitizeOdontogram(val: unknown): Record<string, string> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const out: Record<string, string> = {};
  Object.entries(val as Record<string, unknown>)
    .slice(0, 40)
    .forEach(([k, v]) => {
      const key = clampStr(k, 8);
      const status = clampStr(v, 40);
      if (key && status) out[key] = status;
    });
  return out;
}

function sanitizeAnamnesis(val: unknown): Record<string, unknown> {
  const src = (val && typeof val === 'object' && !Array.isArray(val) ? val : {}) as Record<string, unknown>;
  const sig =
    typeof src.signatureDataUrl === 'string' && src.signatureDataUrl.length <= 500000
      ? src.signatureDataUrl
      : null;
  return {
    systemicDiseases: clampStr(src.systemicDiseases, 500),
    hypertension: Boolean(src.hypertension),
    diabetes: Boolean(src.diabetes),
    heartCondition: Boolean(src.heartCondition),
    allergies: clampStr(src.allergies, 500),
    continuousMedications: clampStr(src.continuousMedications, 500),
    pregnancyOrLactation: Boolean(src.pregnancyOrLactation),
    excessiveBleeding: Boolean(src.excessiveBleeding),
    bruxismOrDtm: Boolean(src.bruxismOrDtm),
    surgeryOrAnesthesiaHistory: clampStr(src.surgeryOrAnesthesiaHistory, 500),
    generalNotes: clampStr(src.generalNotes, 2000),
    signatureDataUrl: sig,
    signedAt: src.signedAt ? clampStr(src.signedAt, 64) : null
  };
}

function sanitizeBudgetItems(items: unknown): Record<string, unknown>[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [
      {
        id: 'bi-1',
        procedureId: 'proc-1',
        name: 'Procedimento Odontológico',
        tooth: 'Geral',
        qty: 1,
        unitPrice: 0
      }
    ];
  }
  return items.slice(0, 50).map((it, idx) => {
    const obj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
    return {
      id: clampStr(obj.id || `bi-${idx + 1}`, 64),
      procedureId: clampStr(obj.procedureId || 'proc-1', 128),
      name: clampStr(obj.name || 'Procedimento', 240),
      tooth: clampStr(obj.tooth || 'Geral', 40),
      qty: clampNum(obj.qty, 1, 999, 1),
      unitPrice: clampNum(obj.unitPrice, 0, 1000000, 0)
    };
  });
}

function buildDentistPayload(uid: string, d: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(d.name, 200, 'Profissional') || 'Profissional',
    cro: clampStr(d.cro, 80, 'CRO-BA'),
    specialty: clampStr(d.specialty, 160, 'Clínica Geral'),
    color: clampStr(d.color, 32, 'wine'),
    commissionRate: clampNum(d.commissionRate, 0, 100, 40),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildUserPayload(uid: string, u: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(u.name, 200, 'Usuário') || 'Usuário',
    role: clampStr(u.role, 80, 'Recepcionista') || 'Recepcionista',
    modules: sanitizeModules(u.modules),
    updatedAt: serverTimestamp()
  };
  if (typeof u.email === 'string' && u.email.trim()) {
    payload.email = clampStr(u.email.trim(), 200);
  }
  if (typeof u.code === 'string' && u.code.trim()) {
    payload.code = clampStr(u.code.trim(), 32);
  } else {
    payload.code = '';
  }
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildProcedurePayload(uid: string, p: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    code: clampStr(p.code, 32, '01.01'),
    name: clampStr(p.name, 240, 'Procedimento') || 'Procedimento',
    specialty: clampStr(p.specialty, 120, 'Clínica Geral'),
    duration: clampNum(p.duration, 1, 600, 30),
    price: clampNum(p.price, 0, 1000000, 0),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPatientPayload(uid: string, pat: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(pat.name, 200, 'Paciente') || 'Paciente',
    cpf: clampStr(pat.cpf, 32, ''),
    phone: clampStr(pat.phone, 40, ''),
    birthDate: clampStr(pat.birthDate, 32, ''),
    email: clampStr(pat.email, 200, ''),
    alerts: clampStrList(pat.alerts, 30, 200),
    lastVisit: clampStr(pat.lastVisit, 32, ''),
    nextReturn: clampStr(pat.nextReturn, 32, ''),
    customPrices: sanitizeCustomPrices(pat.customPrices),
    anamnesis: sanitizeAnamnesis(pat.anamnesis),
    odontogram: sanitizeOdontogram(pat.odontogram),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildEvolutionPayload(
  uid: string,
  patientId: string,
  ev: Record<string, unknown>,
  includeCreatedAt = false
) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    date: clampStr(ev.date, 32, ''),
    dentistId: clampStr(ev.dentistId, 128, 'dent-1'),
    dentist: clampStr(ev.dentist, 200, 'Profissional'),
    procedure: clampStr(ev.procedure, 240, 'Atendimento'),
    chargedValue: clampNum(ev.chargedValue, 0, 1000000, 0),
    notes: clampStr(ev.notes, 5000, ''),
    updatedAt: serverTimestamp()
  };
  if (typeof ev.signatureDataUrl === 'string' && ev.signatureDataUrl.length <= 500000) {
    payload.signatureDataUrl = ev.signatureDataUrl;
  }
  if (typeof ev.signedAt === 'string') payload.signedAt = clampStr(ev.signedAt, 64);
  if (typeof ev.signedBy === 'string') payload.signedBy = clampStr(ev.signedBy, 200);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildBudgetPayload(
  uid: string,
  patientId: string,
  bud: Record<string, unknown>,
  includeCreatedAt = false
) {
  const rawStatus = clampStr(bud.status, 32, 'Em Aberto');
  const status = BUDGET_STATUSES.has(rawStatus) ? rawStatus : 'Em Aberto';
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    title: clampStr(bud.title, 240, 'Plano de Tratamento') || 'Plano de Tratamento',
    dentistId: clampStr(bud.dentistId, 128, 'dent-1'),
    date: clampStr(bud.date, 32, ''),
    status,
    discount: clampNum(bud.discount, 0, 1000000, 0),
    closedAmount: clampNum(bud.closedAmount, 0, 1000000, 0),
    items: sanitizeBudgetItems(bud.items),
    updatedAt: serverTimestamp()
  };
  if (
    typeof bud.authorizationSignatureUrl === 'string' &&
    bud.authorizationSignatureUrl.length <= 500000
  ) {
    payload.authorizationSignatureUrl = bud.authorizationSignatureUrl;
  }
  if (typeof bud.authorizedAt === 'string') payload.authorizedAt = clampStr(bud.authorizedAt, 64);
  if (typeof bud.authorizedBy === 'string') payload.authorizedBy = clampStr(bud.authorizedBy, 200);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildAttachmentPayload(
  uid: string,
  patientId: string,
  att: Record<string, unknown>,
  includeCreatedAt = false
) {
  const url = clampStr(att.url, 850000, '');
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    name: clampStr(att.name, 240, 'arquivo') || 'arquivo',
    category: clampStr(att.category, 80, 'Outros'),
    date: clampStr(att.date, 32, ''),
    size: clampStr(att.size, 40, '0 KB'),
    type: clampStr(att.type, 120, 'application/octet-stream'),
    url,
    notes: clampStr(att.notes, 2000, ''),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildAppointmentPayload(uid: string, apt: Record<string, unknown>, includeCreatedAt = false) {
  const rawStatus = clampStr(apt.status, 40, 'Agendado');
  const status = APPOINTMENT_STATUSES.has(rawStatus) ? rawStatus : 'Agendado';
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    date: clampStr(apt.date, 32, ''),
    time: clampStr(apt.time, 16, '08:00'),
    duration: clampNum(apt.duration, 5, 600, 45),
    patientId: clampStr(apt.patientId, 128, ''),
    patientName: clampStr(apt.patientName, 200, ''),
    dentistId: clampStr(apt.dentistId, 128, 'dent-1'),
    procedureId: clampStr(apt.procedureId, 128, 'proc-1'),
    procedureName: clampStr(apt.procedureName, 240, ''),
    status,
    notes: clampStr(apt.notes, 2000, ''),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildTransactionPayload(uid: string, tr: Record<string, unknown>, includeCreatedAt = false) {
  const type = tr.type === 'expense' ? 'expense' : 'income';
  const status = tr.status === 'Pendente' ? 'Pendente' : 'Pago';
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    date: clampStr(tr.date, 32, ''),
    monthKey: clampStr(tr.monthKey || String(tr.date || '').slice(0, 7), 16, ''),
    description: clampStr(tr.description, 300, 'Movimentação') || 'Movimentação',
    category: clampStr(tr.category, 120, 'Geral'),
    type,
    amount: clampNum(tr.amount, 0, 10000000, 0),
    status,
    method: clampStr(tr.method, 80, 'PIX'),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildFixedCostPayload(uid: string, fc: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(fc.name, 200, 'Custo Fixo') || 'Custo Fixo',
    category: clampStr(fc.category, 120, 'Outros'),
    amount: clampNum(fc.amount, 0, 10000000, 0),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPaidCommissionPayload(
  uid: string,
  dentistId: string,
  monthKey: string,
  info: Record<string, unknown>
) {
  return {
    ownerUid: uid,
    dentistId: sanitizeDocId(dentistId, 'dent'),
    monthKey: clampStr(monthKey, 16, ''),
    paidAt: clampStr(info.paidAt, 32, ''),
    amount: clampNum(info.amount, 0, 10000000, 0),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };
}

function buildTemplatePayload(uid: string, tpl: Record<string, unknown>, includeCreatedAt = false) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(tpl.name, 200, 'Modelo') || 'Modelo',
    category: clampStr(tpl.category, 80, 'Personalizado'),
    docTitle: clampStr(tpl.docTitle, 200, ''),
    includePatientSig: Boolean(tpl.includePatientSig),
    includeDentistLine: tpl.includeDentistLine !== false,
    bodyHtml: clampStr(tpl.bodyHtml, 50000, '<p><br/></p>'),
    updatedAt: serverTimestamp()
  };
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

async function fetchScopedCollection(path: string, uid: string, maxDocs = 250) {
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function commitBatchOps(ops: Array<(batch: ReturnType<typeof writeBatch>) => void>) {
  for (let i = 0; i < ops.length; i += 350) {
    const batch = writeBatch(db);
    ops.slice(i, i + 350).forEach((fn) => fn(batch));
    await batch.commit();
  }
}

export interface LocalClinicSeed {
  clinicName: string;
  clinicEmail: string;
  lgpdAcceptance: {
    accepted: boolean;
    acceptedAt: string | null;
    acceptedBy: string | null;
    version: string;
  };
  procedures: Record<string, unknown>[];
  patients: Record<string, unknown>[];
  appointments: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  dentists: Record<string, unknown>[];
  fixedCosts: Record<string, unknown>[];
  paidCommissions: Record<string, Record<string, unknown>>;
  users: Record<string, unknown>[];
  documentTemplates?: Record<string, unknown>[];
}

export async function loadOrInitClinicWorkspace(
  clinicId: string,
  uid: string,
  seed: LocalClinicSeed
) {
  await auth.authStateReady();
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }
  try {
    await auth.currentUser.getIdToken();
  } catch {
    return null;
  }

  const clinicPath = `clinics/${clinicId}`;
  const clinicRef = doc(db, 'clinics', clinicId);

  let clinicSnap;
  try {
    clinicSnap = await getDoc(clinicRef);
  } catch (error) {
    if (!auth.currentUser) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, clinicPath);
  }

  if (!clinicSnap.exists()) {
    try {
      await setDoc(clinicRef, {
        ownerUid: uid,
        clinicName: clampStr(seed.clinicName, 200, 'Sttudio Sorriso'),
        clinicEmail: clampStr(seed.clinicEmail, 200, ''),
        lgpdAccepted: Boolean(seed.lgpdAcceptance?.accepted),
        lgpdAcceptedAt: clampStr(seed.lgpdAcceptance?.acceptedAt || '', 64),
        lgpdAcceptedBy: clampStr(seed.lgpdAcceptance?.acceptedBy || '', 200),
        lgpdVersion: clampStr(seed.lgpdAcceptance?.version || 'v2.2.0', 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, clinicPath);
    }

    const batchOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    (seed.dentists || []).forEach((d) => {
      const id = sanitizeDocId(d.id, 'dent');
      const ref = doc(db, 'clinics', clinicId, 'dentists', id);
      batchOps.push((b) => b.set(ref, buildDentistPayload(uid, d, true)));
    });

    (seed.users || []).forEach((u) => {
      const id = sanitizeDocId(u.id, 'usr');
      const ref = doc(db, 'clinics', clinicId, 'users', id);
      batchOps.push((b) => b.set(ref, buildUserPayload(uid, u, true)));
    });

    (seed.procedures || []).forEach((p) => {
      const id = sanitizeDocId(p.id, 'proc');
      const ref = doc(db, 'clinics', clinicId, 'procedures', id);
      batchOps.push((b) => b.set(ref, buildProcedurePayload(uid, p, true)));
    });

    (seed.fixedCosts || []).forEach((fc) => {
      const id = sanitizeDocId(fc.id, 'fc');
      const ref = doc(db, 'clinics', clinicId, 'fixedCosts', id);
      batchOps.push((b) => b.set(ref, buildFixedCostPayload(uid, fc, true)));
    });

    (seed.appointments || []).forEach((apt) => {
      const id = sanitizeDocId(apt.id, 'apt');
      const ref = doc(db, 'clinics', clinicId, 'appointments', id);
      batchOps.push((b) => b.set(ref, buildAppointmentPayload(uid, apt, true)));
    });

    (seed.transactions || []).forEach((tr) => {
      const id = sanitizeDocId(tr.id, 'tr');
      const ref = doc(db, 'clinics', clinicId, 'transactions', id);
      batchOps.push((b) => b.set(ref, buildTransactionPayload(uid, tr, true)));
    });

    Object.entries(seed.paidCommissions || {}).forEach(([key, info]) => {
      const id = sanitizeDocId(key, 'comm');
      const [dentistId = 'dent-1', monthKey = ''] = key.split('_');
      const ref = doc(db, 'clinics', clinicId, 'paidCommissions', id);
      batchOps.push((b) => b.set(ref, buildPaidCommissionPayload(uid, dentistId, monthKey, info)));
    });

    (seed.documentTemplates || []).forEach((tpl) => {
      if (String(tpl.id || '').startsWith('custom-')) {
        const id = sanitizeDocId(tpl.id, 'tpl');
        const ref = doc(db, 'clinics', clinicId, 'documentTemplates', id);
        batchOps.push((b) => b.set(ref, buildTemplatePayload(uid, tpl, true)));
      }
    });

    // Patients + subcollections (create parents in first commit pass, subcollections in second pass for Master Gate exists())
    const subcollectionOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    (seed.patients || []).forEach((pat) => {
      const patId = sanitizeDocId(pat.id, 'pat');
      const patRef = doc(db, 'clinics', clinicId, 'patients', patId);
      batchOps.push((b) => b.set(patRef, buildPatientPayload(uid, pat, true)));

      const evolutions = Array.isArray(pat.evolutions) ? pat.evolutions : [];
      evolutions.forEach((ev: Record<string, unknown>) => {
        const evId = sanitizeDocId(ev.id, 'ev');
        const evRef = doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId);
        subcollectionOps.push((b) => b.set(evRef, buildEvolutionPayload(uid, patId, ev, true)));
      });

      const budgets = Array.isArray(pat.budgets) ? pat.budgets : [];
      budgets.forEach((bud: Record<string, unknown>) => {
        const budId = sanitizeDocId(bud.id, 'bud');
        const budRef = doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId);
        subcollectionOps.push((b) => b.set(budRef, buildBudgetPayload(uid, patId, bud, true)));
      });

      const attachments = Array.isArray(pat.attachments) ? pat.attachments : [];
      attachments.forEach((att: Record<string, unknown>) => {
        if (typeof att.url === 'string' && att.url.length <= 850000) {
          const attId = sanitizeDocId(att.id, 'att');
          const attRef = doc(db, 'clinics', clinicId, 'patients', patId, 'attachments', attId);
          subcollectionOps.push((b) => b.set(attRef, buildAttachmentPayload(uid, patId, att, true)));
        }
      });
    });

    try {
      if (batchOps.length > 0) await commitBatchOps(batchOps);
      if (subcollectionOps.length > 0) await commitBatchOps(subcollectionOps);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, clinicPath);
    }
  }

  // Hydrate full clinic workspace from Firestore
  const [
    dentists,
    users,
    procedures,
    rawPatients,
    appointments,
    transactions,
    fixedCosts,
    paidCommDocs,
    documentTemplates
  ] = await Promise.all([
    fetchScopedCollection(`${clinicPath}/dentists`, uid, 100),
    fetchScopedCollection(`${clinicPath}/users`, uid, 100),
    fetchScopedCollection(`${clinicPath}/procedures`, uid, 250),
    fetchScopedCollection(`${clinicPath}/patients`, uid, 250),
    fetchScopedCollection(`${clinicPath}/appointments`, uid, 250),
    fetchScopedCollection(`${clinicPath}/transactions`, uid, 250),
    fetchScopedCollection(`${clinicPath}/fixedCosts`, uid, 100),
    fetchScopedCollection(`${clinicPath}/paidCommissions`, uid, 250),
    fetchScopedCollection(`${clinicPath}/documentTemplates`, uid, 100)
  ]);

  const patients = await Promise.all(
    rawPatients.map(async (pat) => {
      const patPath = `${clinicPath}/patients/${pat.id}`;
      const [evolutions, budgets, attachments] = await Promise.all([
        fetchScopedCollection(`${patPath}/evolutions`, uid, 100),
        fetchScopedCollection(`${patPath}/budgets`, uid, 100),
        fetchScopedCollection(`${patPath}/attachments`, uid, 50)
      ]);
      return {
        ...pat,
        evolutions: evolutions.sort((a, b) => String((b as { date?: string }).date || '').localeCompare(String((a as { date?: string }).date || ''))),
        budgets: budgets.sort((a, b) => String((b as { date?: string }).date || '').localeCompare(String((a as { date?: string }).date || ''))),
        attachments
      };
    })
  );

  const paidCommissions: Record<string, { paidAt: string; amount: number }> = {};
  paidCommDocs.forEach((docItem) => {
    const item = docItem as { id: string; dentistId?: string; monthKey?: string; paidAt?: string; amount?: number };
    const key = item.dentistId && item.monthKey ? `${item.dentistId}_${item.monthKey}` : item.id;
    paidCommissions[key] = {
      paidAt: item.paidAt || '',
      amount: Number(item.amount || 0)
    };
  });

  const clinicData = clinicSnap.exists() ? clinicSnap.data() : null;

  return {
    clinicName: clinicData?.clinicName || seed.clinicName,
    lgpdAcceptance: clinicData
      ? {
          accepted: Boolean(clinicData.lgpdAccepted),
          acceptedAt: clinicData.lgpdAcceptedAt || null,
          acceptedBy: clinicData.lgpdAcceptedBy || null,
          version: clinicData.lgpdVersion || seed.lgpdAcceptance.version
        }
      : seed.lgpdAcceptance,
    dentists,
    users,
    procedures,
    patients,
    appointments,
    transactions: transactions.sort((a, b) =>
      String((b as { date?: string }).date || '').localeCompare(String((a as { date?: string }).date || ''))
    ),
    fixedCosts,
    paidCommissions,
    documentTemplates
  };
}

// ============================================================================
// TARGETED MUTATION HELPERS
// ============================================================================

export async function fsSaveWorkspaceClinicInfo(
  clinicId: string,
  clinicName: string,
  clinicEmail: string
) {
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      clinicName: clampStr(clinicName, 200, 'Sttudio Sorriso'),
      clinicEmail: clampStr(clinicEmail, 200, ''),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSaveWorkspaceLgpd(
  clinicId: string,
  payload: { accepted: boolean; acceptedAt: string; acceptedBy: string; version: string }
) {
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      lgpdAccepted: Boolean(payload.accepted),
      lgpdAcceptedAt: clampStr(payload.acceptedAt, 64),
      lgpdAcceptedBy: clampStr(payload.acceptedBy, 200),
      lgpdVersion: clampStr(payload.version, 32),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateDentist(clinicId: string, uid: string, dentist: Record<string, unknown>) {
  const id = sanitizeDocId(dentist.id, 'dent');
  const path = `clinics/${clinicId}/dentists/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'dentists', id), buildDentistPayload(uid, dentist, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateDentist(
  clinicId: string,
  dentistId: string,
  fields: Record<string, unknown>
) {
  const id = sanitizeDocId(dentistId, 'dent');
  const path = `clinics/${clinicId}/dentists/${id}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.commissionRate !== undefined) {
    updateData.commissionRate = clampNum(fields.commissionRate, 0, 100, 40);
  }
  if (fields.name !== undefined) updateData.name = clampStr(fields.name, 200, 'Profissional');
  if (fields.cro !== undefined) updateData.cro = clampStr(fields.cro, 80, '');
  if (fields.specialty !== undefined) updateData.specialty = clampStr(fields.specialty, 160, '');
  if (fields.color !== undefined) updateData.color = clampStr(fields.color, 32, 'wine');
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'dentists', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteDentist(clinicId: string, dentistId: string) {
  const id = sanitizeDocId(dentistId, 'dent');
  const path = `clinics/${clinicId}/dentists/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'dentists', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreateUser(clinicId: string, uid: string, user: Record<string, unknown>) {
  const id = sanitizeDocId(user.id, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'users', id), buildUserPayload(uid, user, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateUser(
  clinicId: string,
  userId: string,
  fields: Record<string, unknown>
) {
  const id = sanitizeDocId(userId, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'users', id), {
      name: clampStr(fields.name, 200, 'Usuário'),
      code: clampStr(fields.code || '', 32),
      role: clampStr(fields.role, 80, 'Recepcionista'),
      modules: sanitizeModules(fields.modules),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSaveUser(
  clinicId: string,
  uid: string,
  user: Record<string, unknown>
) {
  const id = sanitizeDocId(user.id, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  const ref = doc(db, 'clinics', clinicId, 'users', id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampStr(user.name, 200, 'Usuário'),
        code: clampStr(user.code || '', 32),
        role: clampStr(user.role, 80, 'Recepcionista'),
        modules: sanitizeModules(user.modules),
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, buildUserPayload(uid, user, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsDeleteUser(clinicId: string, userId: string) {
  const id = sanitizeDocId(userId, 'usr');
  const path = `clinics/${clinicId}/users/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'users', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreateProcedure(
  clinicId: string,
  uid: string,
  proc: Record<string, unknown>
) {
  const id = sanitizeDocId(proc.id, 'proc');
  const path = `clinics/${clinicId}/procedures/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'procedures', id), buildProcedurePayload(uid, proc, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateProcedure(
  clinicId: string,
  procId: string,
  fields: Record<string, unknown>
) {
  const id = sanitizeDocId(procId, 'proc');
  const path = `clinics/${clinicId}/procedures/${id}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.price !== undefined) updateData.price = clampNum(fields.price, 0, 1000000, 0);
  if (fields.code !== undefined) updateData.code = clampStr(fields.code, 32, '01.01');
  if (fields.name !== undefined) updateData.name = clampStr(fields.name, 240, 'Procedimento');
  if (fields.specialty !== undefined) updateData.specialty = clampStr(fields.specialty, 120, 'Clínica Geral');
  if (fields.duration !== undefined) updateData.duration = clampNum(fields.duration, 1, 600, 30);
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'procedures', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreatePatient(
  clinicId: string,
  uid: string,
  patient: Record<string, unknown>
) {
  const id = sanitizeDocId(patient.id, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'patients', id), buildPatientPayload(uid, patient, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdatePatientOdontogram(
  clinicId: string,
  patientId: string,
  odontogram: Record<string, string>
) {
  const id = sanitizeDocId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      odontogram: sanitizeOdontogram(odontogram),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdatePatientCustomPrices(
  clinicId: string,
  patientId: string,
  customPrices: Record<string, number>
) {
  const id = sanitizeDocId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      customPrices: sanitizeCustomPrices(customPrices),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdatePatientAnamnesis(
  clinicId: string,
  patientId: string,
  anamnesis: Record<string, unknown>,
  alerts: string[]
) {
  const id = sanitizeDocId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      anamnesis: sanitizeAnamnesis(anamnesis),
      alerts: clampStrList(alerts, 30, 200),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateEvolution(
  clinicId: string,
  uid: string,
  patientId: string,
  evolution: Record<string, unknown>
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const evId = sanitizeDocId(evolution.id, 'ev');
  const path = `clinics/${clinicId}/patients/${patId}/evolutions/${evId}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId),
      buildEvolutionPayload(uid, patId, evolution, true)
    );
    batch.update(doc(db, 'clinics', clinicId, 'patients', patId), {
      lastVisit: clampStr(evolution.date, 32, ''),
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateEvolutionSignature(
  clinicId: string,
  patientId: string,
  evolutionId: string,
  sig: { signatureDataUrl: string; signedAt: string; signedBy: string }
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const evId = sanitizeDocId(evolutionId, 'ev');
  const path = `clinics/${clinicId}/patients/${patId}/evolutions/${evId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId), {
      signatureDataUrl: clampStr(sig.signatureDataUrl, 500000),
      signedAt: clampStr(sig.signedAt, 64),
      signedBy: clampStr(sig.signedBy, 200),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateBudget(
  clinicId: string,
  uid: string,
  patientId: string,
  budget: Record<string, unknown>
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const budId = sanitizeDocId(budget.id, 'bud');
  const path = `clinics/${clinicId}/patients/${patId}/budgets/${budId}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId),
      buildBudgetPayload(uid, patId, budget, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateBudgetStatus(
  clinicId: string,
  patientId: string,
  budgetId: string,
  status: string,
  closedAmount: number,
  discount: number
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const budId = sanitizeDocId(budgetId, 'bud');
  const path = `clinics/${clinicId}/patients/${patId}/budgets/${budId}`;
  const validStatus = BUDGET_STATUSES.has(status) ? status : 'Em Aberto';
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId), {
      status: validStatus,
      closedAmount: clampNum(closedAmount, 0, 1000000, 0),
      discount: clampNum(discount, 0, 1000000, 0),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdateBudgetSignature(
  clinicId: string,
  patientId: string,
  budgetId: string,
  sig: { authorizationSignatureUrl: string; authorizedAt: string; authorizedBy: string }
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const budId = sanitizeDocId(budgetId, 'bud');
  const path = `clinics/${clinicId}/patients/${patId}/budgets/${budId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId), {
      authorizationSignatureUrl: clampStr(sig.authorizationSignatureUrl, 500000),
      authorizedAt: clampStr(sig.authorizedAt, 64),
      authorizedBy: clampStr(sig.authorizedBy, 200),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateAttachment(
  clinicId: string,
  uid: string,
  patientId: string,
  attachment: Record<string, unknown>
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const attId = sanitizeDocId(attachment.id, 'att');
  const path = `clinics/${clinicId}/patients/${patId}/attachments/${attId}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', patId, 'attachments', attId),
      buildAttachmentPayload(uid, patId, attachment, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsCreateAppointment(
  clinicId: string,
  uid: string,
  apt: Record<string, unknown>
) {
  const id = sanitizeDocId(apt.id, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'appointments', id), buildAppointmentPayload(uid, apt, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateAppointmentStatus(clinicId: string, aptId: string, status: string) {
  const id = sanitizeDocId(aptId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  const validStatus = APPOINTMENT_STATUSES.has(status) ? status : 'Agendado';
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), {
      status: validStatus,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdateAppointmentTime(clinicId: string, aptId: string, time: string) {
  const id = sanitizeDocId(aptId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), {
      time: clampStr(time, 16, '08:00'),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateTransaction(
  clinicId: string,
  uid: string,
  tr: Record<string, unknown>
) {
  const id = sanitizeDocId(tr.id, 'tr');
  const path = `clinics/${clinicId}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'transactions', id), buildTransactionPayload(uid, tr, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsCreateTransactionsBatch(
  clinicId: string,
  uid: string,
  list: Record<string, unknown>[]
) {
  const path = `clinics/${clinicId}/transactions`;
  try {
    await commitBatchOps(
      list.map((tr) => {
        const id = sanitizeDocId(tr.id, 'tr');
        const ref = doc(db, 'clinics', clinicId, 'transactions', id);
        return (b) => b.set(ref, buildTransactionPayload(uid, tr, true));
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsUpdateTransactionStatus(clinicId: string, trId: string, status: string) {
  const id = sanitizeDocId(trId, 'tr');
  const path = `clinics/${clinicId}/transactions/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'transactions', id), {
      status: status === 'Pendente' ? 'Pendente' : 'Pago',
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateFixedCost(
  clinicId: string,
  uid: string,
  fc: Record<string, unknown>
) {
  const id = sanitizeDocId(fc.id, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id), buildFixedCostPayload(uid, fc, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateFixedCostAmount(clinicId: string, fcId: string, amount: number) {
  const id = sanitizeDocId(fcId, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id), {
      amount: clampNum(amount, 0, 10000000, 0),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteFixedCost(clinicId: string, fcId: string) {
  const id = sanitizeDocId(fcId, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsCreatePaidCommission(
  clinicId: string,
  uid: string,
  dentistId: string,
  monthKey: string,
  info: { paidAt: string; amount: number }
) {
  const id = sanitizeDocId(`${dentistId}_${monthKey}`, 'comm');
  const path = `clinics/${clinicId}/paidCommissions/${id}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'paidCommissions', id),
      buildPaidCommissionPayload(uid, dentistId, monthKey, info)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsSaveDocumentTemplate(
  clinicId: string,
  uid: string,
  tpl: Record<string, unknown>
) {
  const id = sanitizeDocId(tpl.id, 'tpl');
  const path = `clinics/${clinicId}/documentTemplates/${id}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'documentTemplates', id),
      buildTemplatePayload(uid, tpl, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsDeleteDocumentTemplate(clinicId: string, tplId: string) {
  const id = sanitizeDocId(tplId, 'tpl');
  const path = `clinics/${clinicId}/documentTemplates/${id}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'documentTemplates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
