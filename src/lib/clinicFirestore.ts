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
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const ALLOWED_MODULES = new Set([
  'dashboard',
  'agenda',
  'patients',
  'prices',
  'finance',
  'commissions',
  'operations',
  'users',
  'lgpd'
]);

const clampStr = (val: unknown, max: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val.trim() : val == null ? fallback : String(val).trim();
  return s.slice(0, max);
};

const clampNum = (val: unknown, min = 0, max = 10000000, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export const sanitizeDocId = (raw: unknown, prefix = 'id'): string => {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}`;
};

const sanitizeModules = (mods: unknown): string[] => {
  const list = Array.isArray(mods)
    ? mods.map((m) => String(m)).filter((m) => ALLOWED_MODULES.has(m))
    : [];
  return list.length > 0 ? list.slice(0, 12) : ['dashboard', 'agenda', 'patients'];
};

const sanitizeAlerts = (alerts: unknown): string[] => {
  if (!Array.isArray(alerts)) return [];
  return alerts
    .map((a) => clampStr(a, 200))
    .filter(Boolean)
    .slice(0, 25);
};

const sanitizeStringNumberMap = (obj: unknown): Record<string, number> => {
  if (!obj || typeof obj !== 'object') return {};
  const entries = Object.entries(obj as Record<string, unknown>).slice(0, 200);
  const out: Record<string, number> = {};
  for (const [k, v] of entries) {
    const num = Number(v);
    if (k && Number.isFinite(num) && num >= 0) {
      out[clampStr(k, 80)] = num;
    }
  }
  return out;
};

const sanitizeOdontogram = (obj: unknown): Record<string, string> => {
  if (!obj || typeof obj !== 'object') return {};
  const entries = Object.entries(obj as Record<string, unknown>).slice(0, 40);
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (k && typeof v === 'string') {
      out[clampStr(k, 16)] = clampStr(v, 40);
    }
  }
  return out;
};

const sanitizeAnamnesis = (obj: unknown): Record<string, unknown> => {
  if (!obj || typeof obj !== 'object') return {};
  const src = obj as Record<string, unknown>;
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
    generalNotes: clampStr(src.generalNotes, 1000)
  };
};

function buildDentistPayload(uid: string, dentist: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(dentist.name, 200, 'Profissional'),
    cro: clampStr(dentist.cro, 100, 'CRO-BA 00.000'),
    specialty: clampStr(dentist.specialty, 150, 'Clínica Geral'),
    color: clampStr(dentist.color, 40, 'wine'),
    commissionRate: clampNum(dentist.commissionRate, 0, 100, 40),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildUserPayload(uid: string, user: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(user.name, 200, 'Usuário'),
    email: clampStr(user.email, 200),
    code: clampStr(user.code, 32),
    role: clampStr(user.role, 80, 'Recepcionista'),
    modules: sanitizeModules(user.modules),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildProcedurePayload(uid: string, proc: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    code: clampStr(proc.code, 40, '00.00'),
    name: clampStr(proc.name, 250, 'Procedimento'),
    specialty: clampStr(proc.specialty, 100, 'Clínica Geral'),
    duration: clampNum(proc.duration, 5, 600, 40),
    price: clampNum(proc.price, 0, 1000000, 0),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildFixedCostPayload(uid: string, cost: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(cost.name, 200, 'Custo'),
    category: clampStr(cost.category, 100, 'Outros'),
    amount: clampNum(cost.amount, 0, 10000000, 0),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPatientPayload(uid: string, patient: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(patient.name, 200, 'Paciente'),
    cpf: clampStr(patient.cpf, 32),
    phone: clampStr(patient.phone, 40),
    birthDate: clampStr(patient.birthDate, 32),
    email: clampStr(patient.email, 200),
    alerts: sanitizeAlerts(patient.alerts),
    lastVisit: clampStr(patient.lastVisit, 32),
    nextReturn: clampStr(patient.nextReturn, 32),
    customPrices: sanitizeStringNumberMap(patient.customPrices),
    anamnesis: sanitizeAnamnesis(patient.anamnesis),
    odontogram: sanitizeOdontogram(patient.odontogram),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildEvolutionPayload(
  uid: string,
  patientId: string,
  ev: Record<string, unknown>,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    date: clampStr(ev.date, 32),
    dentistId: clampStr(ev.dentistId, 128),
    dentist: clampStr(ev.dentist, 200, 'Profissional'),
    procedure: clampStr(ev.procedure, 300, 'Atendimento'),
    chargedValue: clampNum(ev.chargedValue, 0, 1000000, 0),
    notes: clampStr(ev.notes, 4000),
    updatedAt: serverTimestamp()
  };
  if (ev.signatureDataUrl) {
    payload.signatureDataUrl = clampStr(ev.signatureDataUrl, 120000);
    payload.signedAt = clampStr(ev.signedAt, 64);
    payload.signedBy = clampStr(ev.signedBy, 200);
  }
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildBudgetPayload(
  uid: string,
  patientId: string,
  bud: Record<string, unknown>,
  isCreate: boolean
) {
  const rawItems = Array.isArray(bud.items) ? bud.items.slice(0, 50) : [];
  const items = rawItems.map((it: Record<string, unknown>) => ({
    id: clampStr(it.id, 80, `bi-${Date.now()}`),
    procedureId: clampStr(it.procedureId, 80),
    name: clampStr(it.name, 250, 'Procedimento'),
    tooth: clampStr(it.tooth, 40, 'Geral'),
    qty: clampNum(it.qty, 1, 100, 1),
    unitPrice: clampNum(it.unitPrice, 0, 1000000, 0)
  }));
  const status =
    bud.status === 'Fechado' || bud.status === 'Cancelado' ? bud.status : 'Em Aberto';

  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    title: clampStr(bud.title, 250, 'Plano de Tratamento'),
    dentistId: clampStr(bud.dentistId, 128),
    date: clampStr(bud.date, 32),
    status,
    discount: clampNum(bud.discount, 0, 1000000, 0),
    closedAmount: clampNum(bud.closedAmount, 0, 1000000, 0),
    items: items.length > 0 ? items : [{ id: 'bi-1', procedureId: '', name: 'Procedimento', tooth: 'Geral', qty: 1, unitPrice: 0 }],
    updatedAt: serverTimestamp()
  };
  if (bud.authorizationSignatureUrl) {
    payload.authorizationSignatureUrl = clampStr(bud.authorizationSignatureUrl, 120000);
    payload.authorizedAt = clampStr(bud.authorizedAt, 64);
    payload.authorizedBy = clampStr(bud.authorizedBy, 200);
  }
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildAttachmentPayload(
  uid: string,
  patientId: string,
  att: Record<string, unknown>,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    patientId,
    name: clampStr(att.name, 250, 'anexo'),
    category: clampStr(att.category, 100, 'Outros'),
    date: clampStr(att.date, 32),
    size: clampStr(att.size, 40),
    type: clampStr(att.type, 120),
    url: clampStr(att.url, 850000),
    notes: clampStr(att.notes, 1000),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildAppointmentPayload(uid: string, apt: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    date: clampStr(apt.date, 32),
    time: clampStr(apt.time, 16),
    duration: clampNum(apt.duration, 5, 600, 45),
    patientId: clampStr(apt.patientId, 128),
    patientName: clampStr(apt.patientName, 200, 'Paciente'),
    dentistId: clampStr(apt.dentistId, 128),
    procedureId: clampStr(apt.procedureId, 128),
    procedureName: clampStr(apt.procedureName, 250),
    status: clampStr(apt.status, 40, 'Agendado'),
    notes: clampStr(apt.notes, 2000),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildTransactionPayload(uid: string, tr: Record<string, unknown>, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    date: clampStr(tr.date, 32),
    monthKey: clampStr(tr.monthKey, 16),
    description: clampStr(tr.description, 300, 'Lançamento'),
    category: clampStr(tr.category, 120, 'Outros'),
    type: tr.type === 'expense' ? 'expense' : 'income',
    amount: clampNum(tr.amount, 0, 10000000, 0),
    status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
    method: clampStr(tr.method, 80, 'PIX'),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPaidCommissionPayload(
  uid: string,
  dentistId: string,
  monthKey: string,
  info: Record<string, unknown>,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    dentistId: clampStr(dentistId, 128),
    monthKey: clampStr(monthKey, 16),
    paidAt: clampStr(info.paidAt, 32),
    amount: clampNum(info.amount, 0, 10000000, 0),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

function buildDocumentTemplatePayload(
  uid: string,
  tpl: Record<string, unknown>,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    ownerUid: uid,
    name: clampStr(tpl.name, 200, 'Modelo'),
    category: clampStr(tpl.category, 80, 'Personalizado'),
    docTitle: clampStr(tpl.docTitle, 200),
    includePatientSig: Boolean(tpl.includePatientSig),
    includeDentistLine: tpl.includeDentistLine !== false,
    bodyHtml: clampStr(tpl.bodyHtml, 100000, '<p></p>'),
    updatedAt: serverTimestamp()
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

async function listClinicCollection(
  clinicId: string,
  uid: string,
  subcollection: string,
  maxItems = 500
) {
  const path = `clinics/${clinicId}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'clinics', clinicId, subcollection),
      where('ownerUid', '==', uid),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function listPatientSubcollection(
  clinicId: string,
  patientId: string,
  uid: string,
  subcollection: string,
  maxItems = 200
) {
  const path = `clinics/${clinicId}/patients/${patientId}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'clinics', clinicId, 'patients', patientId, subcollection),
      where('ownerUid', '==', uid),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ClinicSeedPayload {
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
  paidCommissions: Record<string, { paidAt: string; amount: number }>;
  users: Record<string, unknown>[];
  documentTemplates: Record<string, unknown>[];
}

export async function loadOrInitClinicWorkspace(
  clinicId: string,
  uid: string,
  seed: ClinicSeedPayload
) {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    return null;
  }
  try {
    await currentUser.getIdToken();
  } catch {
    return null;
  }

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
        clinicName: clampStr(seed.clinicName, 200, 'Sttudio Sorriso'),
        clinicEmail: clampStr(seed.clinicEmail, 200),
        lgpdAccepted: Boolean(seed.lgpdAcceptance?.accepted),
        lgpdAcceptedAt: seed.lgpdAcceptance?.acceptedAt ? clampStr(seed.lgpdAcceptance.acceptedAt, 64) : null,
        lgpdAcceptedBy: seed.lgpdAcceptance?.acceptedBy ? clampStr(seed.lgpdAcceptance.acceptedBy, 200) : null,
        lgpdVersion: clampStr(seed.lgpdAcceptance?.version, 40, 'v2.4.0'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      const batchOps: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];

      for (const d of seed.dentists || []) {
        const id = sanitizeDocId(d.id, 'dent');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'dentists', id),
          data: buildDentistPayload(uid, d, true)
        });
      }
      for (const u of seed.users || []) {
        const id = sanitizeDocId(u.id, 'usr');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'users', id),
          data: buildUserPayload(uid, u, true)
        });
      }
      for (const p of seed.procedures || []) {
        const id = sanitizeDocId(p.id, 'proc');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'procedures', id),
          data: buildProcedurePayload(uid, p, true)
        });
      }
      for (const fc of seed.fixedCosts || []) {
        const id = sanitizeDocId(fc.id, 'fc');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'fixedCosts', id),
          data: buildFixedCostPayload(uid, fc, true)
        });
      }
      for (const pat of seed.patients || []) {
        const patId = sanitizeDocId(pat.id, 'pat');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'patients', patId),
          data: buildPatientPayload(uid, pat, true)
        });
        const evs = Array.isArray(pat.evolutions) ? pat.evolutions : [];
        for (const ev of evs as Record<string, unknown>[]) {
          const evId = sanitizeDocId(ev.id, 'ev');
          batchOps.push({
            ref: doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId),
            data: buildEvolutionPayload(uid, patId, ev, true)
          });
        }
        const buds = Array.isArray(pat.budgets) ? pat.budgets : [];
        for (const bud of buds as Record<string, unknown>[]) {
          const budId = sanitizeDocId(bud.id, 'bud');
          batchOps.push({
            ref: doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId),
            data: buildBudgetPayload(uid, patId, bud, true)
          });
        }
        const atts = Array.isArray(pat.attachments) ? pat.attachments : [];
        for (const att of atts as Record<string, unknown>[]) {
          const attId = sanitizeDocId(att.id, 'att');
          batchOps.push({
            ref: doc(db, 'clinics', clinicId, 'patients', patId, 'attachments', attId),
            data: buildAttachmentPayload(uid, patId, att, true)
          });
        }
      }
      for (const apt of seed.appointments || []) {
        const id = sanitizeDocId(apt.id, 'apt');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'appointments', id),
          data: buildAppointmentPayload(uid, apt, true)
        });
      }
      for (const tr of seed.transactions || []) {
        const id = sanitizeDocId(tr.id, 'tr');
        batchOps.push({
          ref: doc(db, 'clinics', clinicId, 'transactions', id),
          data: buildTransactionPayload(uid, tr, true)
        });
      }
      for (const [key, info] of Object.entries(seed.paidCommissions || {})) {
        const [dentistId, monthKey] = key.split('_');
        if (dentistId && monthKey && info) {
          const docId = sanitizeDocId(key, 'pc');
          batchOps.push({
            ref: doc(db, 'clinics', clinicId, 'paidCommissions', docId),
            data: buildPaidCommissionPayload(uid, dentistId, monthKey, info, true)
          });
        }
      }
      for (const tpl of seed.documentTemplates || []) {
        const id = sanitizeDocId(tpl.id, 'tpl');
        if (id.startsWith('custom-')) {
          batchOps.push({
            ref: doc(db, 'clinics', clinicId, 'documentTemplates', id),
            data: buildDocumentTemplatePayload(uid, tpl, true)
          });
        }
      }

      for (let i = 0; i < batchOps.length; i += 400) {
        const chunk = batchOps.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((op) => batch.set(op.ref, op.data));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, clinicPath);
    }
  }

  const [
    freshClinicSnap,
    dentists,
    users,
    procedures,
    fixedCosts,
    rawPatients,
    appointments,
    transactions,
    paidCommissionDocs,
    documentTemplates
  ] = await Promise.all([
    getDoc(clinicRef).catch((e) => handleFirestoreError(e, OperationType.GET, clinicPath)),
    listClinicCollection(clinicId, uid, 'dentists', 100),
    listClinicCollection(clinicId, uid, 'users', 100),
    listClinicCollection(clinicId, uid, 'procedures', 300),
    listClinicCollection(clinicId, uid, 'fixedCosts', 100),
    listClinicCollection(clinicId, uid, 'patients', 500),
    listClinicCollection(clinicId, uid, 'appointments', 500),
    listClinicCollection(clinicId, uid, 'transactions', 500),
    listClinicCollection(clinicId, uid, 'paidCommissions', 300),
    listClinicCollection(clinicId, uid, 'documentTemplates', 100)
  ]);

  const patients = await Promise.all(
    rawPatients.map(async (pat) => {
      const [evolutions, budgets, attachments] = await Promise.all([
        listPatientSubcollection(clinicId, pat.id, uid, 'evolutions', 200),
        listPatientSubcollection(clinicId, pat.id, uid, 'budgets', 200),
        listPatientSubcollection(clinicId, pat.id, uid, 'attachments', 200)
      ]);
      return {
        ...pat,
        evolutions: evolutions.sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
          String(b.date || '').localeCompare(String(a.date || ''))
        ),
        budgets: budgets.sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
          String(b.date || '').localeCompare(String(a.date || ''))
        ),
        attachments
      };
    })
  );

  const paidCommissions: Record<string, { paidAt: string; amount: number }> = {};
  for (const pc of paidCommissionDocs as Record<string, unknown>[]) {
    const key = `${pc.dentistId}_${pc.monthKey}`;
    paidCommissions[key] = {
      paidAt: String(pc.paidAt || ''),
      amount: Number(pc.amount || 0)
    };
  }

  const clinicData = freshClinicSnap.data() || {};

  return {
    clinicName: clinicData.clinicName || seed.clinicName,
    lgpdAcceptance: {
      accepted: Boolean(clinicData.lgpdAccepted),
      acceptedAt: clinicData.lgpdAcceptedAt || null,
      acceptedBy: clinicData.lgpdAcceptedBy || null,
      version: clinicData.lgpdVersion || seed.lgpdAcceptance.version
    },
    dentists,
    users,
    procedures,
    fixedCosts,
    patients,
    appointments,
    transactions: (transactions as Record<string, unknown>[]).sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    ),
    paidCommissions,
    documentTemplates
  };
}

export function subscribeClinicCollections(
  clinicId: string,
  uid: string,
  handlers: {
    onDentists?: (rows: Record<string, unknown>[]) => void;
    onUsers?: (rows: Record<string, unknown>[]) => void;
    onProcedures?: (rows: Record<string, unknown>[]) => void;
    onFixedCosts?: (rows: Record<string, unknown>[]) => void;
    onAppointments?: (rows: Record<string, unknown>[]) => void;
    onTransactions?: (rows: Record<string, unknown>[]) => void;
    onPaidCommissions?: (map: Record<string, { paidAt: string; amount: number }>) => void;
    onDocumentTemplates?: (rows: Record<string, unknown>[]) => void;
    onPatients?: (rows: Record<string, unknown>[]) => void;
    onWorkspaceMeta?: (meta: {
      clinicName?: string;
      lgpdAcceptance?: {
        accepted: boolean;
        acceptedAt: string | null;
        acceptedBy: string | null;
        version: string;
      };
    }) => void;
  },
  onError?: (error: Error) => void
): () => void {
  const unsubscribers: (() => void)[] = [];

  const handleErr = (op: OperationType, path: string) => (error: unknown) => {
    try {
      handleFirestoreError(error, op, path);
    } catch (wrapped) {
      if (onError && wrapped instanceof Error) {
        onError(wrapped);
      }
    }
  };

  const watchCol = (
    sub: string,
    maxItems: number,
    cb?: (docs: Record<string, unknown>[]) => void
  ) => {
    if (!cb) return;
    const path = `clinics/${clinicId}/${sub}`;
    const q = query(
      collection(db, 'clinics', clinicId, sub),
      where('ownerUid', '==', uid),
      limit(maxItems)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      handleErr(OperationType.LIST, path)
    );
    unsubscribers.push(unsub);
  };

  if (handlers.onWorkspaceMeta) {
    const clinicPath = `clinics/${clinicId}`;
    const unsubDoc = onSnapshot(
      doc(db, 'clinics', clinicId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() || {};
        handlers.onWorkspaceMeta?.({
          clinicName: data.clinicName,
          lgpdAcceptance: {
            accepted: Boolean(data.lgpdAccepted),
            acceptedAt: data.lgpdAcceptedAt || null,
            acceptedBy: data.lgpdAcceptedBy || null,
            version: data.lgpdVersion || 'v2.4.0'
          }
        });
      },
      handleErr(OperationType.GET, clinicPath)
    );
    unsubscribers.push(unsubDoc);
  }

  watchCol('dentists', 100, handlers.onDentists);
  watchCol('users', 100, handlers.onUsers);
  watchCol('procedures', 300, handlers.onProcedures);
  watchCol('fixedCosts', 100, handlers.onFixedCosts);
  watchCol('appointments', 500, handlers.onAppointments);
  watchCol('documentTemplates', 100, handlers.onDocumentTemplates);
  watchCol('patients', 500, handlers.onPatients);

  if (handlers.onTransactions) {
    watchCol('transactions', 500, (rows) => {
      handlers.onTransactions?.(
        [...rows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      );
    });
  }

  if (handlers.onPaidCommissions) {
    watchCol('paidCommissions', 300, (rows) => {
      const map: Record<string, { paidAt: string; amount: number }> = {};
      for (const pc of rows) {
        const key = `${pc.dentistId}_${pc.monthKey}`;
        map[key] = {
          paidAt: String(pc.paidAt || ''),
          amount: Number(pc.amount || 0)
        };
      }
      handlers.onPaidCommissions?.(map);
    });
  }

  return () => {
    unsubscribers.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
}

export function subscribePatientSubcollections(
  clinicId: string,
  patientId: string,
  uid: string,
  handlers: {
    onEvolutions?: (rows: Record<string, unknown>[]) => void;
    onBudgets?: (rows: Record<string, unknown>[]) => void;
    onAttachments?: (rows: Record<string, unknown>[]) => void;
  },
  onError?: (error: Error) => void
): () => void {
  const unsubscribers: (() => void)[] = [];
  const safePatientId = sanitizeDocId(patientId, 'pat');

  const handleErr = (path: string) => (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      if (onError && wrapped instanceof Error) {
        onError(wrapped);
      }
    }
  };

  const watchSub = (
    sub: string,
    cb?: (rows: Record<string, unknown>[]) => void,
    sortByDateDesc = false
  ) => {
    if (!cb) return;
    const path = `clinics/${clinicId}/patients/${safePatientId}/${sub}`;
    const q = query(
      collection(db, 'clinics', clinicId, 'patients', safePatientId, sub),
      where('ownerUid', '==', uid),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Record<string, unknown>[];
        if (sortByDateDesc) {
          rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        }
        cb(rows);
      },
      handleErr(path)
    );
    unsubscribers.push(unsub);
  };

  watchSub('evolutions', handlers.onEvolutions, true);
  watchSub('budgets', handlers.onBudgets, true);
  watchSub('attachments', handlers.onAttachments, false);

  return () => {
    unsubscribers.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
}

export async function fsSaveWorkspaceClinicInfo(
  clinicId: string,
  clinicName: string,
  clinicEmail = ''
) {
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      clinicName: clampStr(clinicName, 200, 'Sttudio Sorriso'),
      clinicEmail: clampStr(clinicEmail, 200),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSaveWorkspaceLgpd(
  clinicId: string,
  lgpd: {
    accepted: boolean;
    acceptedAt: string | null;
    acceptedBy: string | null;
    version: string;
  }
) {
  const path = `clinics/${clinicId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      lgpdAccepted: Boolean(lgpd.accepted),
      lgpdAcceptedAt: lgpd.acceptedAt ? clampStr(lgpd.acceptedAt, 64) : null,
      lgpdAcceptedBy: lgpd.acceptedBy ? clampStr(lgpd.acceptedBy, 200) : null,
      lgpdVersion: clampStr(lgpd.version, 40, 'v2.4.0'),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCreateDentist(
  clinicId: string,
  uid: string,
  dentist: Record<string, unknown>
) {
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
  try {
    const updatePayload: Record<string, unknown> = {
      commissionRate: clampNum(fields.commissionRate, 0, 100, 40),
      updatedAt: serverTimestamp()
    };
    if (fields.name !== undefined) {
      updatePayload.name = clampStr(fields.name, 200, 'Profissional');
      updatePayload.cro = clampStr(fields.cro, 100, 'CRO-BA 00.000');
      updatePayload.specialty = clampStr(fields.specialty, 150, 'Clínica Geral');
      if (fields.color !== undefined) {
        updatePayload.color = clampStr(fields.color, 40, 'wine');
      }
    }
    await updateDoc(doc(db, 'clinics', clinicId, 'dentists', id), updatePayload);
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
  try {
    const updatePayload: Record<string, unknown> = {
      price: clampNum(fields.price, 0, 1000000, 0),
      updatedAt: serverTimestamp()
    };
    if (fields.name !== undefined) {
      updatePayload.code = clampStr(fields.code, 40, '00.00');
      updatePayload.name = clampStr(fields.name, 250, 'Procedimento');
      updatePayload.specialty = clampStr(fields.specialty, 100, 'Clínica Geral');
      updatePayload.duration = clampNum(fields.duration, 5, 600, 40);
    }
    await updateDoc(doc(db, 'clinics', clinicId, 'procedures', id), updatePayload);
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
  odontogram: Record<string, unknown>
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
  customPrices: Record<string, unknown>
) {
  const id = sanitizeDocId(patientId, 'pat');
  const path = `clinics/${clinicId}/patients/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', id), {
      customPrices: sanitizeStringNumberMap(customPrices),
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
      alerts: sanitizeAlerts(alerts),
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
  ev: Record<string, unknown>
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const evId = sanitizeDocId(ev.id, 'ev');
  const path = `clinics/${clinicId}/patients/${patId}/evolutions/${evId}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId),
      buildEvolutionPayload(uid, patId, ev, true)
    );
    batch.update(doc(db, 'clinics', clinicId, 'patients', patId), {
      lastVisit: clampStr(ev.date, 32),
      nextReturn: clampStr(ev.date, 32),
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
  signatureDataUrl: string,
  signedAt: string,
  signedBy: string
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const evId = sanitizeDocId(evolutionId, 'ev');
  const path = `clinics/${clinicId}/patients/${patId}/evolutions/${evId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'evolutions', evId), {
      signatureDataUrl: clampStr(signatureDataUrl, 120000),
      signedAt: clampStr(signedAt, 64),
      signedBy: clampStr(signedBy, 200),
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
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId), {
      status: status === 'Fechado' || status === 'Cancelado' ? status : 'Em Aberto',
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
  authorizationSignatureUrl: string,
  authorizedAt: string,
  authorizedBy: string
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const budId = sanitizeDocId(budgetId, 'bud');
  const path = `clinics/${clinicId}/patients/${patId}/budgets/${budId}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'patients', patId, 'budgets', budId), {
      authorizationSignatureUrl: clampStr(authorizationSignatureUrl, 120000),
      authorizedAt: clampStr(authorizedAt, 64),
      authorizedBy: clampStr(authorizedBy, 200),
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
  att: Record<string, unknown>
) {
  const patId = sanitizeDocId(patientId, 'pat');
  const attId = sanitizeDocId(att.id, 'att');
  const path = `clinics/${clinicId}/patients/${patId}/attachments/${attId}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'patients', patId, 'attachments', attId),
      buildAttachmentPayload(uid, patId, att, true)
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

export async function fsUpdateAppointmentStatus(
  clinicId: string,
  aptId: string,
  status: string
) {
  const id = sanitizeDocId(aptId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), {
      status: clampStr(status, 40, 'Agendado'),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsUpdateAppointmentTime(
  clinicId: string,
  aptId: string,
  time: string,
  date?: string
) {
  const id = sanitizeDocId(aptId, 'apt');
  const path = `clinics/${clinicId}/appointments/${id}`;
  try {
    const payload: Record<string, unknown> = {
      time: clampStr(time, 16),
      updatedAt: serverTimestamp()
    };
    if (date) payload.date = clampStr(date, 32);
    await updateDoc(doc(db, 'clinics', clinicId, 'appointments', id), payload);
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
    const batch = writeBatch(db);
    for (const tr of list) {
      const id = sanitizeDocId(tr.id, 'tr');
      batch.set(
        doc(db, 'clinics', clinicId, 'transactions', id),
        buildTransactionPayload(uid, tr, true)
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateTransactionStatus(
  clinicId: string,
  trId: string,
  status: 'Pago' | 'Pendente'
) {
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
  cost: Record<string, unknown>
) {
  const id = sanitizeDocId(cost.id, 'fc');
  const path = `clinics/${clinicId}/fixedCosts/${id}`;
  try {
    await setDoc(doc(db, 'clinics', clinicId, 'fixedCosts', id), buildFixedCostPayload(uid, cost, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsUpdateFixedCostAmount(
  clinicId: string,
  costId: string,
  amount: number
) {
  const id = sanitizeDocId(costId, 'fc');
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

export async function fsDeleteFixedCost(clinicId: string, costId: string) {
  const id = sanitizeDocId(costId, 'fc');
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
  const docId = sanitizeDocId(`${dentistId}_${monthKey}`, 'pc');
  const path = `clinics/${clinicId}/paidCommissions/${docId}`;
  try {
    await setDoc(
      doc(db, 'clinics', clinicId, 'paidCommissions', docId),
      buildPaidCommissionPayload(uid, dentistId, monthKey, info, true)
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
      buildDocumentTemplatePayload(uid, tpl, true)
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
