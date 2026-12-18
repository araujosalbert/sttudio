import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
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
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from './firebase.js';

export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';
const BOOTSTRAPPED_ADMIN_EMAILS = ['albertaraujo4@gmail.com', 'sttudiosorriso@gmail.com'];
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

const clinicRef = () => doc(db, 'clinics', CLINIC_ID);
const colPath = (name) => `clinics/${CLINIC_ID}/${name}`;
const colRef = (name) => collection(db, 'clinics', CLINIC_ID, name);
const itemRef = (name, id) => doc(db, 'clinics', CLINIC_ID, name, sanitizeId(id));

function sanitizeId(raw, fallbackPrefix = 'item') {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  if (cleaned.length >= 1 && cleaned.length <= 128) return cleaned;
  if (cleaned.length > 128) return cleaned.slice(0, 128);
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampStr(val, maxLen) {
  return String(val ?? '').slice(0, maxLen);
}

function clampOptNullStr(val, maxLen) {
  if (val === null || val === undefined || val === '') return null;
  return String(val).slice(0, maxLen);
}

function clampNum(val, min = 0, max = 10000000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function clampModules(list) {
  const arr = Array.isArray(list)
    ? list.map((m) => String(m)).filter((m) => ALL_MODULES.includes(m))
    : [];
  return arr.length > 0 ? arr.slice(0, 15) : ['dashboard'];
}

function clampStringList(list, maxLen = 30, itemMax = 120) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => clampStr(item, itemMax))
    .filter((item) => item.length > 0)
    .slice(0, maxLen);
}

function isBootstrappedEmail(email) {
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase());
}

export function normalizePhoneE164(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
  }
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  // Strip international prefix 00
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Brazilian local numbers (10 or 11 digits) default to +55
  if (digits.length === 10 || digits.length === 11) {
    return `+55${digits}`;
  }
  // Leading 55 with 12-13 digits
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return `+${digits}`;
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
}

async function computeSha256Hex(value) {
  const normalized = String(value || '').trim();
  const encoded = new globalThis.TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeEmailHash(email) {
  return computeSha256Hex(String(email || '').trim().toLowerCase());
}

async function computePhoneHash(phone) {
  return computeSha256Hex(normalizePhoneE164(phone));
}

function timestampToIso(ts) {
  if (!ts) return null;
  if (typeof ts === 'string') return ts;
  if (typeof ts.toDate === 'function') {
    try {
      return ts.toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (ts instanceof Date) return ts.toISOString();
  return null;
}

function sortByCreatedAtDesc(items) {
  return [...items].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });
}

async function recordAuditLog(entry, actor) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const logId = sanitizeId(`aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 'aud');
  const path = `${colPath('auditLogs')}/${logId}`;
  try {
    await setDoc(doc(db, 'clinics', CLINIC_ID, 'auditLogs', logId), {
      id: logId,
      clinicId: CLINIC_ID,
      actorUid: uid,
      userId: clampStr(actor?.id || actor?.userId || uid, 128),
      userName: clampStr(actor?.name || auth.currentUser?.displayName || auth.currentUser?.email || 'Operador', 160),
      userRole: clampStr(actor?.role || '', 60),
      action: clampStr(entry.action || 'ACTION', 40),
      module: clampStr(entry.module || 'system', 60),
      targetId: clampStr(entry.targetId || '', 128),
      summary: clampStr(entry.summary || 'Ação registrada', 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if audit log fails for an unauthorized module action, but log cleanly.
    console.warn('Audit log write skipped:', path, error?.message || error);
  }
}

const inFlightProvision = new Map();
let inFlightWorkspace = null;

function mapMemberDocToOperator(data, uid, fallbackName, fallbackEmail, fallbackPhone = '') {
  return {
    id: data.userId || uid,
    uid,
    name: data.name || fallbackName,
    email: data.email || fallbackEmail,
    phone: data.phone || fallbackPhone,
    role: data.role || 'Operador',
    modules: clampModules(data.modules),
  };
}

async function resolveOrProvisionOperatorInner(fbUser) {
  if (!fbUser) return null;

  const uid = fbUser.uid;
  const email = String(fbUser.email || '').trim().toLowerCase();
  const phone = normalizePhoneE164(fbUser.phoneNumber || '');

  if (!phone && !fbUser.emailVerified) {
    const err = new Error(
      'Confirme seu e-mail pelo link enviado para sua caixa de entrada antes de acessar o sistema.'
    );
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }

  const displayName = clampStr(
    String(fbUser.displayName || '').trim() ||
      (email ? email.split('@')[0] : '') ||
      phone ||
      'Operador',
    150
  );
  const memberRef = doc(db, 'clinics', CLINIC_ID, 'members', uid);
  const memberPath = `${colPath('members')}/${uid}`;

  let memberSnap;
  try {
    memberSnap = await getDoc(memberRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (memberSnap.exists()) {
    const data = memberSnap.data();
    if (data.active === false) {
      const err = new Error('Este usuário está bloqueado pelo administrador.');
      err.code = 'USER_BLOCKED';
      throw err;
    }
    try {
      await updateDoc(memberRef, {
        lastUsedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('Failed to update lastUsedAt:', error);
    }
    return mapMemberDocToOperator(data, uid, displayName, email, phone);
  }

  // Bootstrapped clinic administrators auto-initialize their member record online (verified email only).
  if (email && fbUser.emailVerified && isBootstrappedEmail(email)) {
    const operatorDoc = {
      uid,
      userId: uid,
      clinicId: CLINIC_ID,
      name: displayName,
      email,
      ...(phone ? { phone } : {}),
      role: 'Administrador',
      modules: ALL_MODULES,
      active: true,
      lastUsedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(memberRef, operatorDoc);
    } catch (error) {
      // Handle race where another tab/listener created the doc between getDoc and setDoc.
      if (error?.code === 'permission-denied') {
        try {
          const retrySnap = await getDoc(memberRef);
          if (retrySnap.exists()) {
            const retryData = retrySnap.data();
            if (retryData.active !== false) {
              return mapMemberDocToOperator(retryData, uid, displayName, email, phone);
            }
          }
        } catch {
          // Fall through to structured error reporting below.
        }
      }
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
    return {
      id: uid,
      uid,
      name: displayName,
      email,
      phone,
      role: 'Administrador',
      modules: ALL_MODULES,
    };
  }

  // Check for an active admin-issued invite keyed by SHA-256 hex digest of lowercased email or E.164 phone.
  let inviteSnap = null;
  if (email && fbUser.emailVerified) {
    const hash = await computeEmailHash(email);
    const inviteRef = doc(db, 'clinics', CLINIC_ID, 'invites', hash);
    const invitePath = `${colPath('invites')}/${hash}`;
    try {
      const snap = await getDoc(inviteRef);
      if (snap.exists()) inviteSnap = snap;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, invitePath);
    }
  }

  if (!inviteSnap && phone) {
    const pHash = await computePhoneHash(phone);
    const pInviteRef = doc(db, 'clinics', CLINIC_ID, 'invites', pHash);
    const pInvitePath = `${colPath('invites')}/${pHash}`;
    try {
      const snap = await getDoc(pInviteRef);
      if (snap.exists()) inviteSnap = snap;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, pInvitePath);
    }
  }

  if (!inviteSnap || !inviteSnap.exists()) {
    const identityLabel = email || phone || 'sua conta';
    const err = new Error(
      `A credencial ${identityLabel} ainda não está autorizada neste consultório. Solicite liberação ao administrador em Usuários & Acessos.`
    );
    err.code = 'NOT_AUTHORIZED';
    throw err;
  }

  const invite = inviteSnap.data();
  if (invite.active === false) {
    const err = new Error('Este convite de acesso está bloqueado pelo administrador.');
    err.code = 'USER_BLOCKED';
    throw err;
  }

  const memberPayload = {
    uid,
    userId: clampStr(invite.userId || uid, 128),
    clinicId: CLINIC_ID,
    name: clampStr(invite.name || displayName, 150),
    email: clampStr(email || invite.email || '', 160),
    ...(phone || invite.phone ? { phone: clampStr(phone || invite.phone, 40) } : {}),
    role: clampStr(invite.role || 'Operador', 60),
    modules: clampModules(invite.modules),
    active: true,
    lastUsedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(memberRef, memberPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  return {
    id: memberPayload.userId,
    uid,
    name: memberPayload.name,
    email: memberPayload.email,
    phone: memberPayload.phone || '',
    role: memberPayload.role,
    modules: memberPayload.modules,
  };
}

function resolveOrProvisionOperator(fbUser) {
  if (!fbUser) return Promise.resolve(null);
  const uid = fbUser.uid;
  const existing = inFlightProvision.get(uid);
  if (existing) return existing;
  const promise = resolveOrProvisionOperatorInner(fbUser).finally(() => {
    inFlightProvision.delete(uid);
  });
  inFlightProvision.set(uid, promise);
  return promise;
}

export function subscribeToAuthSession(onResolved) {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      onResolved({ operator: null, error: null });
      return;
    }
    try {
      const operator = await resolveOrProvisionOperator(fbUser);
      onResolved({ operator, error: null });
    } catch (err) {
      await signOut(auth).catch(() => {});
      onResolved({
        operator: null,
        error: err instanceof Error ? err.message : 'Não foi possível validar sua conta.',
      });
    }
  });
}

export async function checkAuthSession() {
  await auth.authStateReady();
  const fbUser = auth.currentUser;
  if (!fbUser) return null;
  try {
    return await resolveOrProvisionOperator(fbUser);
  } catch {
    await signOut(auth).catch(() => {});
    return null;
  }
}

async function finalizeOperatorSignIn(fbUser, methodLabel) {
  try {
    const operator = await resolveOrProvisionOperator(fbUser);
    if (!operator) {
      throw new Error('Não foi possível identificar o usuário autenticado.');
    }
    const identity = operator.email || operator.phone || operator.uid;
    await recordAuditLog(
      {
        action: 'LOGIN',
        module: 'auth',
        targetId: operator.uid,
        summary: `Acesso online autorizado via ${methodLabel} (${operator.name} - ${identity})`,
      },
      operator
    );
    return operator;
  } catch (error) {
    await signOut(auth).catch(() => {});
    throw error;
  }
}

export async function loginWithGoogle() {
  const credential = await signInWithPopup(auth, googleAuthProvider);
  return finalizeOperatorSignIn(credential.user, 'Google');
}

export async function loginWithEmailPassword(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');
  const credential = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
  if (!credential.user.emailVerified) {
    await sendEmailVerification(credential.user).catch(() => {});
    await signOut(auth).catch(() => {});
    const err = new Error(
      'Seu e-mail ainda não foi confirmado. Reenviamos o link de confirmação para sua caixa de entrada; confirme e tente entrar novamente.'
    );
    err.code = 'EMAIL_NOT_VERIFIED_SENT';
    throw err;
  }
  return finalizeOperatorSignIn(credential.user, 'E-mail/Senha');
}

export async function registerWithEmailPassword(name, email, password) {
  const cleanName = clampStr(String(name || '').trim(), 150);
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');
  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
  }
  await sendEmailVerification(credential.user).catch(() => {});
  await signOut(auth).catch(() => {});
  return {
    verificationSent: true,
    email: cleanEmail,
  };
}

export async function resetPasswordByEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await sendPasswordResetEmail(auth, cleanEmail);
  return { ok: true, email: cleanEmail };
}

let activeRecaptchaVerifier = null;

export function clearPhoneRecaptcha() {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup warnings
    }
    activeRecaptchaVerifier = null;
  }
}

export async function sendPhoneVerificationCode(rawPhone, recaptchaContainerId = 'recaptcha-container') {
  const normalizedPhone = normalizePhoneE164(rawPhone);
  if (!normalizedPhone) {
    const err = new Error('Informe um número de telefone válido com DDD (ex: (11) 99999-9999).');
    err.code = 'INVALID_PHONE';
    throw err;
  }

  clearPhoneRecaptcha();
  const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
    size: 'invisible',
  });
  activeRecaptchaVerifier = verifier;

  try {
    const confirmationResult = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
    return { confirmationResult, phone: normalizedPhone };
  } catch (error) {
    clearPhoneRecaptcha();
    throw error;
  }
}

export async function confirmPhoneVerificationCode(confirmationResult, rawCode) {
  const cleanCode = String(rawCode || '').replace(/\D/g, '').trim();
  if (!confirmationResult) {
    throw new Error('Solicite o código SMS antes de confirmar.');
  }
  if (cleanCode.length < 6) {
    throw new Error('Digite o código SMS de 6 dígitos.');
  }
  const credential = await confirmationResult.confirm(cleanCode);
  clearPhoneRecaptcha();
  return finalizeOperatorSignIn(credential.user, 'Telefone SMS');
}

export async function logoutSession() {
  clearPhoneRecaptcha();
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out network warnings
  }
}

async function fetchBoundedCollection(name, maxItems = 500) {
  const path = colPath(name);
  try {
    const q = query(colRef(name), where('clinicId', '==', CLINIC_ID), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function loadOrInitClinicWorkspace(defaults = {}) {
  if (inFlightWorkspace) return inFlightWorkspace;
  const promise = loadOrInitClinicWorkspaceInner(defaults).finally(() => {
    inFlightWorkspace = null;
  });
  inFlightWorkspace = promise;
  return promise;
}

async function loadOrInitClinicWorkspaceInner(defaults = {}) {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Usuário não autenticado.');
  }

  let clinicSnap;
  try {
    clinicSnap = await getDoc(clinicRef());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `clinics/${CLINIC_ID}`);
  }

  // First-time clinic initialization (runs once when root clinic document does not exist yet).
  if (!clinicSnap.exists() && isBootstrappedEmail(fbUser.email)) {
    const initBatch = writeBatch(db);
    initBatch.set(clinicRef(), {
      clinicName: clampStr(defaults.clinicName || 'Sttudio Sorriso', 150),
      clinicSubtitle: clampStr(defaults.clinicSubtitle || 'Odontologia Especializada', 200),
      clinicEmail: clampStr(defaults.clinicEmail || CLINIC_OWNER_EMAIL, 160),
      clinicPhone: clampStr(defaults.clinicPhone || '(11) 91716-7731', 60),
      clinicAddress: clampStr(
        defaults.clinicAddress || 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
        300
      ),
      clinicCityState: clampStr(defaults.clinicCityState || 'São Paulo - SP', 120),
      clinicInstagram: clampStr(defaults.clinicInstagram || '@sttudiosorriso', 120),
      principalDentistName: clampStr(
        defaults.principalDentistName || 'Dra. Paloma Sousa Barreto',
        150
      ),
      principalDentistCro: clampStr(defaults.principalDentistCro || 'CROSP 123614', 80),
      ownerUid: fbUser.uid,
      lgpdAcceptance: {
        accepted: false,
        acceptedAt: null,
        acceptedBy: null,
        version: 'v1.0.0',
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ownerUserId = sanitizeId(fbUser.uid, 'usr');
    initBatch.set(doc(db, 'clinics', CLINIC_ID, 'users', ownerUserId), {
      id: ownerUserId,
      clinicId: CLINIC_ID,
      name: clampStr(fbUser.displayName || 'Administrador', 150),
      email: clampStr(String(fbUser.email || '').toLowerCase(), 160),
      role: 'Administrador',
      modules: ALL_MODULES,
      active: true,
      lastUsedAt: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const d of (defaults.dentists || []).slice(0, 10)) {
      const id = sanitizeId(d.id, 'dent');
      initBatch.set(doc(db, 'clinics', CLINIC_ID, 'dentists', id), {
        id,
        clinicId: CLINIC_ID,
        name: clampStr(d.name, 150),
        cro: clampStr(d.cro, 80),
        specialty: clampStr(d.specialty || 'Clínica Geral', 120),
        color: clampStr(d.color || 'wine', 40),
        commissionRate: clampNum(d.commissionRate ?? 40, 0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const p of (defaults.procedures || []).slice(0, 20)) {
      const id = sanitizeId(p.id, 'proc');
      initBatch.set(doc(db, 'clinics', CLINIC_ID, 'procedures', id), {
        id,
        clinicId: CLINIC_ID,
        code: clampStr(p.code, 40),
        name: clampStr(p.name, 200),
        specialty: clampStr(p.specialty || 'Clínica Geral', 120),
        duration: clampNum(p.duration ?? 30, 1, 600),
        price: clampNum(p.price ?? 0, 0, 1000000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const fc of (defaults.fixedCosts || []).slice(0, 10)) {
      const id = sanitizeId(fc.id, 'fc');
      initBatch.set(doc(db, 'clinics', CLINIC_ID, 'fixedCosts', id), {
        id,
        clinicId: CLINIC_ID,
        name: clampStr(fc.name, 160),
        category: clampStr(fc.category || 'Outros', 100),
        amount: clampNum(fc.amount ?? 0, 0, 10000000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await initBatch.commit();
      clinicSnap = await getDoc(clinicRef());
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `clinics/${CLINIC_ID}`);
    }
  }

  const [
    dentistDocs,
    userDocs,
    procedureDocs,
    patientDocs,
    evolutionDocs,
    budgetDocs,
    attachmentDocs,
    appointmentDocs,
    transactionDocs,
    fixedCostDocs,
    paidCommDocs,
    templateDocs,
    issuedDocDocs,
  ] = await Promise.all([
    fetchBoundedCollection('dentists', 100),
    fetchBoundedCollection('users', 100),
    fetchBoundedCollection('procedures', 300),
    fetchBoundedCollection('patients', 500),
    fetchBoundedCollection('evolutions', 1000),
    fetchBoundedCollection('budgets', 500),
    fetchBoundedCollection('attachments', 300),
    fetchBoundedCollection('appointments', 500),
    fetchBoundedCollection('transactions', 1000),
    fetchBoundedCollection('fixedCosts', 100),
    fetchBoundedCollection('paidCommissions', 300),
    fetchBoundedCollection('documentTemplates', 100),
    fetchBoundedCollection('issuedDocuments', 300),
  ]);

  let auditLogs = [];
  try {
    auditLogs = await fetchAuditLogs();
  } catch {
    auditLogs = [];
  }

  const groupByPatient = (rows, mapper) => {
    const map = new Map();
    for (const row of rows) {
      const list = map.get(row.patientId) || [];
      list.push(mapper(row));
      map.set(row.patientId, list);
    }
    return map;
  };

  const evoByPat = groupByPatient(evolutionDocs, (row) => ({
    id: row.id,
    date: row.date || '',
    dentistId: row.dentistId || '',
    dentist: row.dentist || '',
    procedure: row.procedure || '',
    chargedValue: Number(row.chargedValue ?? 0),
    notes: row.notes || '',
    signatureDataUrl: row.signatureDataUrl || null,
    signedAt: row.signedAt || null,
    signedBy: row.signedBy || null,
  }));

  const budByPat = groupByPatient(budgetDocs, (row) => ({
    id: row.id,
    title: row.title || '',
    dentistId: row.dentistId || '',
    date: row.date || '',
    status: row.status || 'Em Aberto',
    discount: Number(row.discount ?? 0),
    closedAmount: Number(row.closedAmount ?? 0),
    items: Array.isArray(row.items) ? row.items : [],
    authorizationSignatureUrl: row.authorizationSignatureUrl || null,
    authorizedAt: row.authorizedAt || null,
    authorizedBy: row.authorizedBy || null,
  }));

  const attByPat = groupByPatient(attachmentDocs, (row) => ({
    id: row.id,
    name: row.name || '',
    category: row.category || 'Radiografia',
    date: row.date || '',
    size: row.size || '',
    type: row.type || 'image/png',
    url: row.url || '',
    notes: row.notes || '',
  }));

  const clinicData = clinicSnap.exists() ? clinicSnap.data() : {};
  const clinicProfile = {
    clinicName: clinicData.clinicName || 'Sttudio Sorriso',
    clinicSubtitle: clinicData.clinicSubtitle || 'Odontologia Especializada',
    clinicEmail: clinicData.clinicEmail || CLINIC_OWNER_EMAIL,
    clinicPhone: clinicData.clinicPhone || '(11) 91716-7731',
    clinicAddress:
      clinicData.clinicAddress || 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
    clinicCityState: clinicData.clinicCityState || 'São Paulo - SP',
    clinicInstagram: clinicData.clinicInstagram || '@sttudiosorriso',
    principalDentistName: clinicData.principalDentistName || 'Dra. Paloma Sousa Barreto',
    principalDentistCro: clinicData.principalDentistCro || 'CROSP 123614',
  };

  const mappedPaidCommissions = {};
  for (const row of paidCommDocs) {
    mappedPaidCommissions[row.id] = {
      paidAt: row.paidAt || '',
      amount: Number(row.amount ?? 0),
    };
  }

  const mappedUsers = userDocs.map((row) => ({
    id: row.id,
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    hasPassword: true,
    role: row.role || 'Operador',
    modules: clampModules(row.modules),
    active: row.active !== false,
    lastUsedAt: row.lastUsedAt || null,
  }));

  const mappedAccessCodes = mappedUsers.map((u) => ({
    id: `ac-${u.id}`,
    userId: u.id,
    userName: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    hasPassword: true,
    modules: u.modules,
    active: u.active,
    lastUsedAt: u.lastUsedAt,
  }));

  return {
    clinicId: CLINIC_ID,
    clinicName: clinicProfile.clinicName,
    clinicProfile,
    lgpdAcceptance: clinicData.lgpdAcceptance || defaults.lgpdAcceptance,
    dentists: dentistDocs.map((row) => ({
      id: row.id,
      name: row.name || '',
      cro: row.cro || '',
      specialty: row.specialty || 'Clínica Geral',
      color: row.color || 'wine',
      commissionRate: Number(row.commissionRate ?? 40),
    })),
    users: mappedUsers,
    accessCodes: mappedAccessCodes,
    procedures: procedureDocs.map((row) => ({
      id: row.id,
      code: row.code || '',
      name: row.name || '',
      specialty: row.specialty || 'Clínica Geral',
      duration: Number(row.duration ?? 30),
      price: Number(row.price ?? 0),
    })),
    fixedCosts: fixedCostDocs.map((row) => ({
      id: row.id,
      name: row.name || '',
      category: row.category || 'Outros',
      amount: Number(row.amount ?? 0),
    })),
    patients: patientDocs.map((row) => ({
      id: row.id,
      name: row.name || '',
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
    })),
    appointments: appointmentDocs.map((row) => ({
      id: row.id,
      date: row.date || '',
      time: row.time || '',
      duration: Number(row.duration ?? 45),
      patientId: row.patientId || '',
      patientName: row.patientName || '',
      dentistId: row.dentistId || '',
      procedureId: row.procedureId || '',
      procedureName: row.procedureName || '',
      status: row.status || 'Agendado',
      notes: row.notes || '',
    })),
    transactions: transactionDocs.map((row) => ({
      id: row.id,
      date: row.date || '',
      monthKey: row.monthKey || '',
      description: row.description || '',
      category: row.category || 'Outros',
      type: row.type === 'expense' ? 'expense' : 'income',
      amount: Number(row.amount ?? 0),
      status: row.status === 'Pendente' ? 'Pendente' : 'Pago',
      method: row.method || 'PIX',
    })),
    paidCommissions: mappedPaidCommissions,
    documentTemplates: templateDocs.map((row) => ({
      id: row.id,
      name: row.name || '',
      category: row.category || 'Personalizado',
      docTitle: row.docTitle || '',
      includePatientSig: Boolean(row.includePatientSig),
      includeDentistLine: row.includeDentistLine !== false,
      bodyHtml: row.bodyHtml || '<p><br/></p>',
    })),
    issuedDocuments: sortByCreatedAtDesc(
      issuedDocDocs.map((row) => ({
        id: row.id,
        patientId: row.patientId || '',
        patientName: row.patientName || '',
        patientCpf: row.patientCpf || '',
        category: row.category || 'Documento',
        docTitle: row.docTitle || '',
        dentistName: row.dentistName || '',
        dentistCro: row.dentistCro || '',
        bodyHtml: row.bodyHtml || '',
        plainText: row.plainText || '',
        includePatientSig: Boolean(row.includePatientSig),
        includeDentistLine: row.includeDentistLine !== false,
        issuedByUserId: row.issuedByUserId || '',
        issuedByName: row.issuedByName || '',
        issuedAt: row.issuedAt || '',
        createdAt: timestampToIso(row.createdAt),
      }))
    ),
    auditLogs,
  };
}

export async function fetchAuditLogs() {
  const path = colPath('auditLogs');
  try {
    const q = query(colRef('auditLogs'), where('clinicId', '==', CLINIC_ID), limit(200));
    const snap = await getDocs(q);
    const logs = snap.docs.map((d) => {
      const row = d.data();
      return {
        id: row.id || d.id,
        userId: row.userId || '',
        userName: row.userName || 'Sistema',
        userRole: row.userRole || '',
        action: row.action || '',
        module: row.module || '',
        targetId: row.targetId || '',
        summary: row.summary || '',
        createdAt: timestampToIso(row.createdAt) || new Date().toISOString(),
      };
    });
    return sortByCreatedAtDesc(logs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function syncMemberDocsForUser(userId, patch) {
  try {
    const q = query(colRef('members'), where('clinicId', '==', CLINIC_ID), limit(100));
    const snap = await getDocs(q);
    const targets = snap.docs.filter((d) => d.data()?.userId === userId || d.id === userId);
    for (const d of targets) {
      if (patch === null) {
        await deleteDoc(d.ref);
      } else {
        await updateDoc(d.ref, { ...patch, updatedAt: serverTimestamp() });
      }
    }
  } catch (error) {
    console.warn('Member sync warning:', error?.message || error);
  }
}

function buildOpAuditInfo(type, a) {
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
      return { action: 'SAVE', module: 'users', targetId: String(a[0]?.userId || a[0]?.id || ''), summary: `Acesso autorizado para ${String(a[0]?.userName || a[0]?.name || '')} (${String(a[0]?.email || '')})` };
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
      return { action: 'CREATE', module: 'agenda', targetId: String(a[0]?.id || ''), summary: `Agendamento criado para ${String(a[0]?.patientName || '')}` };
    case 'updateAppointment':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta atualizada (${String(a[1]?.patientName || a[0] || '')})` };
    case 'updateAppointmentStatus':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Status da consulta alterado para "${String(a[1] || '')}"` };
    case 'updateAppointmentTime':
      return { action: 'UPDATE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta reagendada (${String(a[0] || '')})` };
    case 'deleteAppointment':
      return { action: 'DELETE', module: 'agenda', targetId: String(a[0] || ''), summary: `Consulta excluída da agenda (${String(a[0] || '')})` };
    case 'createTransaction':
      return { action: 'CREATE', module: 'finance', targetId: String(a[0]?.id || ''), summary: `Lançamento financeiro: ${String(a[0]?.description || '')}` };
    case 'createTransactionsBatch':
      return { action: 'CREATE', module: 'finance', targetId: '', summary: `${Array.isArray(a[0]) ? a[0].length : 0} lançamento(s) financeiro(s) em lote` };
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
      return { action: 'PRINT', module: 'operations', targetId: String(a[0]?.id || ''), summary: `Documento emitido: ${String(a[0]?.docTitle || '')}` };
    case 'deleteIssuedDocument':
      return { action: 'DELETE', module: 'operations', targetId: String(a[0] || ''), summary: `Documento emitido excluído (${String(a[0] || '')})` };
    default:
      return null;
  }
}

export async function executeDbOp(op, actor = null) {
  if (!op || !op.type) return { ok: true };
  if (!auth.currentUser) {
    throw new Error('Sessão expirada. Faça login novamente para salvar.');
  }

  const a = Array.isArray(op.args) ? op.args : [];
  let targetPath = `clinics/${CLINIC_ID}`;
  let operationType = OperationType.WRITE;

  try {
    switch (op.type) {
      case 'saveWorkspaceClinicInfo':
        targetPath = `clinics/${CLINIC_ID}`;
        operationType = OperationType.UPDATE;
        await updateDoc(clinicRef(), {
          clinicName: clampStr(a[0] || 'Sttudio Sorriso', 150),
          updatedAt: serverTimestamp(),
        });
        break;

      case 'saveClinicProfile': {
        const p = a[0] || {};
        targetPath = `clinics/${CLINIC_ID}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.clinicName !== undefined) patch.clinicName = clampStr(p.clinicName || 'Sttudio Sorriso', 150);
        if (p.clinicSubtitle !== undefined) patch.clinicSubtitle = clampStr(p.clinicSubtitle, 200);
        if (p.clinicEmail !== undefined) patch.clinicEmail = clampStr(p.clinicEmail, 160);
        if (p.clinicPhone !== undefined) patch.clinicPhone = clampStr(p.clinicPhone, 60);
        if (p.clinicAddress !== undefined) patch.clinicAddress = clampStr(p.clinicAddress, 300);
        if (p.clinicCityState !== undefined) patch.clinicCityState = clampStr(p.clinicCityState, 120);
        if (p.clinicInstagram !== undefined) patch.clinicInstagram = clampStr(p.clinicInstagram, 120);
        if (p.principalDentistName !== undefined) patch.principalDentistName = clampStr(p.principalDentistName, 150);
        if (p.principalDentistCro !== undefined) patch.principalDentistCro = clampStr(p.principalDentistCro, 80);
        await updateDoc(clinicRef(), patch);
        break;
      }

      case 'saveWorkspaceLgpd':
        targetPath = `clinics/${CLINIC_ID}`;
        operationType = OperationType.UPDATE;
        await updateDoc(clinicRef(), {
          lgpdAcceptance: {
            accepted: Boolean(a[0]?.accepted),
            acceptedAt: a[0]?.acceptedAt || null,
            acceptedBy: a[0]?.acceptedBy ? clampStr(a[0].acceptedBy, 150) : null,
            version: clampStr(a[0]?.version || 'v1.0.0', 40),
          },
          updatedAt: serverTimestamp(),
        });
        break;

      case 'createDentist': {
        const d = a[0] || {};
        const id = sanitizeId(d.id, 'dent');
        targetPath = `${colPath('dentists')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('dentists', id), {
          id,
          clinicId: CLINIC_ID,
          name: clampStr(d.name || 'Profissional', 150),
          cro: clampStr(d.cro, 80),
          specialty: clampStr(d.specialty || 'Clínica Geral', 120),
          color: clampStr(d.color || 'wine', 40),
          commissionRate: clampNum(d.commissionRate ?? 40, 0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateDentist': {
        const id = sanitizeId(a[0], 'dent');
        const p = a[1] || {};
        targetPath = `${colPath('dentists')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.name !== undefined) patch.name = clampStr(p.name, 150);
        if (p.cro !== undefined) patch.cro = clampStr(p.cro, 80);
        if (p.specialty !== undefined) patch.specialty = clampStr(p.specialty, 120);
        if (p.color !== undefined) patch.color = clampStr(p.color, 40);
        if (p.commissionRate !== undefined) patch.commissionRate = clampNum(p.commissionRate, 0, 100);
        await updateDoc(itemRef('dentists', id), patch);
        break;
      }

      case 'deleteDentist': {
        const id = sanitizeId(a[0], 'dent');
        targetPath = `${colPath('dentists')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('dentists', id));
        break;
      }

      case 'createUser':
      case 'saveUser':
      case 'saveAccessCode': {
        const u = a[0] || {};
        const id = sanitizeId(u.userId || u.id, 'usr');
        const cleanEmail = clampStr(String(u.email || '').trim().toLowerCase(), 160);
        const cleanPhone = clampStr(normalizePhoneE164(u.phone || ''), 40);
        if ((!cleanEmail || !cleanEmail.includes('@')) && !cleanPhone) {
          throw new Error('Informe um e-mail ou telefone válido para autorizar o usuário.');
        }
        const cleanName = clampStr(u.userName || u.name || 'Operador', 150);
        const cleanRole = clampStr(u.role || 'Operador', 60);
        const cleanModules = clampModules(u.modules);
        const cleanActive = u.active !== false;

        targetPath = `${colPath('users')}/${id}`;
        const uRef = itemRef('users', id);
        const existingUser = await getDoc(uRef);
        const oldEmail = existingUser.exists() ? String(existingUser.data()?.email || '').toLowerCase() : '';
        const oldPhone = existingUser.exists() ? normalizePhoneE164(existingUser.data()?.phone || '') : '';

        if (existingUser.exists()) {
          operationType = OperationType.UPDATE;
          await updateDoc(uRef, {
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            role: cleanRole,
            modules: cleanModules,
            active: cleanActive,
            updatedAt: serverTimestamp(),
          });
        } else {
          operationType = OperationType.CREATE;
          await setDoc(uRef, {
            id,
            clinicId: CLINIC_ID,
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            role: cleanRole,
            modules: cleanModules,
            active: cleanActive,
            lastUsedAt: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Remove stale email or phone invites if changed or cleared.
        if (oldEmail && oldEmail !== cleanEmail) {
          const oldHash = await computeEmailHash(oldEmail);
          await deleteDoc(itemRef('invites', oldHash)).catch(() => {});
        }
        if (oldPhone && oldPhone !== cleanPhone) {
          const oldPHash = await computePhoneHash(oldPhone);
          await deleteDoc(itemRef('invites', oldPHash)).catch(() => {});
        }

        const upsertInvite = async (hash) => {
          const iRef = itemRef('invites', hash);
          const iSnap = await getDoc(iRef);
          if (iSnap.exists()) {
            await updateDoc(iRef, {
              userId: id,
              name: cleanName,
              email: cleanEmail,
              phone: cleanPhone,
              role: cleanRole,
              modules: cleanModules,
              active: cleanActive,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(iRef, {
              userId: id,
              clinicId: CLINIC_ID,
              name: cleanName,
              email: cleanEmail,
              phone: cleanPhone,
              role: cleanRole,
              modules: cleanModules,
              active: cleanActive,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        };

        if (cleanEmail && cleanEmail.includes('@')) {
          await upsertInvite(await computeEmailHash(cleanEmail));
        }
        if (cleanPhone) {
          await upsertInvite(await computePhoneHash(cleanPhone));
        }

        await syncMemberDocsForUser(id, {
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          role: cleanRole,
          modules: cleanModules,
          active: cleanActive,
        });
        break;
      }

      case 'toggleAccessCodeActive': {
        const id = sanitizeId(a[0], 'usr');
        const nextActive = Boolean(a[1]);
        targetPath = `${colPath('users')}/${id}`;
        operationType = OperationType.UPDATE;
        const uRef = itemRef('users', id);
        const uSnap = await getDoc(uRef);
        if (uSnap.exists()) {
          await updateDoc(uRef, { active: nextActive, updatedAt: serverTimestamp() });
          const email = String(uSnap.data()?.email || '').toLowerCase();
          const phone = normalizePhoneE164(uSnap.data()?.phone || '');
          if (email) {
            const hash = await computeEmailHash(email);
            await updateDoc(itemRef('invites', hash), {
              active: nextActive,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          if (phone) {
            const pHash = await computePhoneHash(phone);
            await updateDoc(itemRef('invites', pHash), {
              active: nextActive,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
        await syncMemberDocsForUser(id, { active: nextActive });
        break;
      }

      case 'deleteUser': {
        const id = sanitizeId(a[0], 'usr');
        targetPath = `${colPath('users')}/${id}`;
        operationType = OperationType.DELETE;
        const uRef = itemRef('users', id);
        const uSnap = await getDoc(uRef);
        if (uSnap.exists()) {
          const email = String(uSnap.data()?.email || '').toLowerCase();
          const phone = normalizePhoneE164(uSnap.data()?.phone || '');
          if (email) {
            const hash = await computeEmailHash(email);
            await deleteDoc(itemRef('invites', hash)).catch(() => {});
          }
          if (phone) {
            const pHash = await computePhoneHash(phone);
            await deleteDoc(itemRef('invites', pHash)).catch(() => {});
          }
          await deleteDoc(uRef);
        }
        await syncMemberDocsForUser(id, null);
        break;
      }

      case 'createProcedure': {
        const p = a[0] || {};
        const id = sanitizeId(p.id, 'proc');
        targetPath = `${colPath('procedures')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('procedures', id), {
          id,
          clinicId: CLINIC_ID,
          code: clampStr(p.code, 40),
          name: clampStr(p.name || 'Procedimento', 200),
          specialty: clampStr(p.specialty || 'Clínica Geral', 120),
          duration: clampNum(p.duration ?? 30, 1, 600),
          price: clampNum(p.price ?? 0, 0, 1000000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateProcedure': {
        const id = sanitizeId(a[0], 'proc');
        const p = a[1] || {};
        targetPath = `${colPath('procedures')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.code !== undefined) patch.code = clampStr(p.code, 40);
        if (p.name !== undefined) patch.name = clampStr(p.name, 200);
        if (p.specialty !== undefined) patch.specialty = clampStr(p.specialty, 120);
        if (p.duration !== undefined) patch.duration = clampNum(p.duration, 1, 600);
        if (p.price !== undefined) patch.price = clampNum(p.price, 0, 1000000);
        await updateDoc(itemRef('procedures', id), patch);
        break;
      }

      case 'deleteProcedure': {
        const id = sanitizeId(a[0], 'proc');
        targetPath = `${colPath('procedures')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('procedures', id));
        break;
      }

      case 'createPatient': {
        const pat = a[0] || {};
        const id = sanitizeId(pat.id, 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('patients', id), {
          id,
          clinicId: CLINIC_ID,
          name: clampStr(pat.name || 'Paciente', 160),
          cpf: clampStr(pat.cpf, 30),
          phone: clampStr(pat.phone, 40),
          birthDate: clampStr(pat.birthDate, 30),
          email: clampStr(pat.email, 160),
          alerts: clampStringList(pat.alerts, 30, 120),
          lastVisit: clampStr(pat.lastVisit, 40),
          nextReturn: clampStr(pat.nextReturn, 40),
          customPrices: pat.customPrices && typeof pat.customPrices === 'object' ? pat.customPrices : {},
          anamnesis: pat.anamnesis && typeof pat.anamnesis === 'object' ? pat.anamnesis : {},
          odontogram: pat.odontogram && typeof pat.odontogram === 'object' ? pat.odontogram : {},
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updatePatient': {
        const id = sanitizeId(a[0], 'pat');
        const p = a[1] || {};
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.name !== undefined) patch.name = clampStr(p.name, 160);
        if (p.cpf !== undefined) patch.cpf = clampStr(p.cpf, 30);
        if (p.phone !== undefined) patch.phone = clampStr(p.phone, 40);
        if (p.birthDate !== undefined) patch.birthDate = clampStr(p.birthDate, 30);
        if (p.email !== undefined) patch.email = clampStr(p.email, 160);
        if (p.alerts !== undefined) patch.alerts = clampStringList(p.alerts, 30, 120);
        if (p.lastVisit !== undefined) patch.lastVisit = clampStr(p.lastVisit, 40);
        if (p.nextReturn !== undefined) patch.nextReturn = clampStr(p.nextReturn, 40);
        await updateDoc(itemRef('patients', id), patch);
        break;
      }

      case 'deletePatient': {
        const id = sanitizeId(a[0], 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('patients', id));
        break;
      }

      case 'updatePatientOdontogram': {
        const id = sanitizeId(a[0], 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('patients', id), {
          odontogram: a[1] && typeof a[1] === 'object' ? a[1] : {},
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updatePatientCustomPrices': {
        const id = sanitizeId(a[0], 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('patients', id), {
          customPrices: a[1] && typeof a[1] === 'object' ? a[1] : {},
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updatePatientAnamnesis': {
        const id = sanitizeId(a[0], 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('patients', id), {
          anamnesis: a[1] && typeof a[1] === 'object' ? a[1] : {},
          alerts: clampStringList(a[2], 30, 120),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updatePatientLastVisit': {
        const id = sanitizeId(a[0], 'pat');
        targetPath = `${colPath('patients')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('patients', id), {
          lastVisit: clampStr(a[1], 40),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'createEvolution': {
        const patientId = sanitizeId(a[0], 'pat');
        const ev = a[1] || {};
        const id = sanitizeId(ev.id, 'evo');
        targetPath = `${colPath('evolutions')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('evolutions', id), {
          id,
          clinicId: CLINIC_ID,
          patientId,
          date: clampStr(ev.date, 40),
          dentistId: clampStr(ev.dentistId, 128),
          dentist: clampStr(ev.dentist, 160),
          procedure: clampStr(ev.procedure || 'Atendimento Clínico', 240),
          chargedValue: clampNum(ev.chargedValue ?? 0, 0, 1000000),
          notes: clampStr(ev.notes, 10000),
          signatureDataUrl: clampOptNullStr(ev.signatureDataUrl, 300000),
          signedAt: clampOptNullStr(ev.signedAt, 60),
          signedBy: clampOptNullStr(ev.signedBy, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateEvolution': {
        const id = sanitizeId(a[1], 'evo');
        const p = a[2] || {};
        targetPath = `${colPath('evolutions')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.date !== undefined) patch.date = clampStr(p.date, 40);
        if (p.dentistId !== undefined) patch.dentistId = clampStr(p.dentistId, 128);
        if (p.dentist !== undefined) patch.dentist = clampStr(p.dentist, 160);
        if (p.procedure !== undefined) patch.procedure = clampStr(p.procedure, 240);
        if (p.chargedValue !== undefined) patch.chargedValue = clampNum(p.chargedValue, 0, 1000000);
        if (p.notes !== undefined) patch.notes = clampStr(p.notes, 10000);
        await updateDoc(itemRef('evolutions', id), patch);
        break;
      }

      case 'deleteEvolution': {
        const id = sanitizeId(a[1], 'evo');
        targetPath = `${colPath('evolutions')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('evolutions', id));
        break;
      }

      case 'updateEvolutionSignature': {
        const id = sanitizeId(a[1], 'evo');
        const sig = a[2] || {};
        targetPath = `${colPath('evolutions')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('evolutions', id), {
          signatureDataUrl: clampOptNullStr(sig.signatureDataUrl, 300000),
          signedAt: clampOptNullStr(sig.signedAt, 60),
          signedBy: clampOptNullStr(sig.signedBy, 160),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'createBudget': {
        const patientId = sanitizeId(a[0], 'pat');
        const bud = a[1] || {};
        const id = sanitizeId(bud.id, 'bud');
        targetPath = `${colPath('budgets')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('budgets', id), {
          id,
          clinicId: CLINIC_ID,
          patientId,
          title: clampStr(bud.title || 'Orçamento', 200),
          dentistId: clampStr(bud.dentistId, 128),
          date: clampStr(bud.date, 40),
          status: clampStr(bud.status || 'Em Aberto', 40),
          discount: clampNum(bud.discount ?? 0, 0, 1000000),
          closedAmount: clampNum(bud.closedAmount ?? 0, 0, 1000000),
          items: Array.isArray(bud.items) ? bud.items.slice(0, 50) : [],
          authorizationSignatureUrl: clampOptNullStr(bud.authorizationSignatureUrl, 300000),
          authorizedAt: clampOptNullStr(bud.authorizedAt, 60),
          authorizedBy: clampOptNullStr(bud.authorizedBy, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateBudget': {
        const id = sanitizeId(a[1], 'bud');
        const p = a[2] || {};
        targetPath = `${colPath('budgets')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.title !== undefined) patch.title = clampStr(p.title, 200);
        if (p.dentistId !== undefined) patch.dentistId = clampStr(p.dentistId, 128);
        if (p.date !== undefined) patch.date = clampStr(p.date, 40);
        if (p.status !== undefined) patch.status = clampStr(p.status, 40);
        if (p.discount !== undefined) patch.discount = clampNum(p.discount, 0, 1000000);
        if (p.closedAmount !== undefined) patch.closedAmount = clampNum(p.closedAmount, 0, 1000000);
        if (p.items !== undefined) patch.items = Array.isArray(p.items) ? p.items.slice(0, 50) : [];
        await updateDoc(itemRef('budgets', id), patch);
        break;
      }

      case 'deleteBudget': {
        const id = sanitizeId(a[1], 'bud');
        targetPath = `${colPath('budgets')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('budgets', id));
        break;
      }

      case 'updateBudgetStatus': {
        const id = sanitizeId(a[1], 'bud');
        targetPath = `${colPath('budgets')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('budgets', id), {
          status: clampStr(a[2] || 'Em Aberto', 40),
          closedAmount: clampNum(a[3] ?? 0, 0, 1000000),
          discount: clampNum(a[4] ?? 0, 0, 1000000),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateBudgetSignature': {
        const id = sanitizeId(a[1], 'bud');
        const sig = a[2] || {};
        targetPath = `${colPath('budgets')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('budgets', id), {
          authorizationSignatureUrl: clampOptNullStr(sig.authorizationSignatureUrl, 300000),
          authorizedAt: clampOptNullStr(sig.authorizedAt, 60),
          authorizedBy: clampOptNullStr(sig.authorizedBy, 160),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'createAttachment': {
        const patientId = sanitizeId(a[0], 'pat');
        const att = a[1] || {};
        const id = sanitizeId(att.id, 'att');
        targetPath = `${colPath('attachments')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('attachments', id), {
          id,
          clinicId: CLINIC_ID,
          patientId,
          name: clampStr(att.name || 'anexo', 240),
          category: clampStr(att.category || 'Radiografia', 80),
          date: clampStr(att.date, 40),
          size: clampStr(att.size, 40),
          type: clampStr(att.type || 'image/png', 120),
          url: clampStr(att.url, 900000),
          notes: clampStr(att.notes, 2000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'deleteAttachment': {
        const id = sanitizeId(a[1], 'att');
        targetPath = `${colPath('attachments')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('attachments', id));
        break;
      }

      case 'createAppointment': {
        const apt = a[0] || {};
        const id = sanitizeId(apt.id, 'apt');
        targetPath = `${colPath('appointments')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('appointments', id), {
          id,
          clinicId: CLINIC_ID,
          date: clampStr(apt.date, 40),
          time: clampStr(apt.time, 20),
          duration: clampNum(apt.duration ?? 45, 5, 600),
          patientId: clampStr(apt.patientId, 128),
          patientName: clampStr(apt.patientName || 'Paciente', 160),
          dentistId: clampStr(apt.dentistId, 128),
          procedureId: clampStr(apt.procedureId, 128),
          procedureName: clampStr(apt.procedureName, 200),
          status: clampStr(apt.status || 'Agendado', 40),
          notes: clampStr(apt.notes, 2000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateAppointment': {
        const id = sanitizeId(a[0], 'apt');
        const p = a[1] || {};
        targetPath = `${colPath('appointments')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.date !== undefined) patch.date = clampStr(p.date, 40);
        if (p.time !== undefined) patch.time = clampStr(p.time, 20);
        if (p.duration !== undefined) patch.duration = clampNum(p.duration, 5, 600);
        if (p.patientId !== undefined) patch.patientId = clampStr(p.patientId, 128);
        if (p.patientName !== undefined) patch.patientName = clampStr(p.patientName, 160);
        if (p.dentistId !== undefined) patch.dentistId = clampStr(p.dentistId, 128);
        if (p.procedureId !== undefined) patch.procedureId = clampStr(p.procedureId, 128);
        if (p.procedureName !== undefined) patch.procedureName = clampStr(p.procedureName, 200);
        if (p.status !== undefined) patch.status = clampStr(p.status, 40);
        if (p.notes !== undefined) patch.notes = clampStr(p.notes, 2000);
        await updateDoc(itemRef('appointments', id), patch);
        break;
      }

      case 'updateAppointmentStatus': {
        const id = sanitizeId(a[0], 'apt');
        targetPath = `${colPath('appointments')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('appointments', id), {
          status: clampStr(a[1] || 'Agendado', 40),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateAppointmentTime': {
        const id = sanitizeId(a[0], 'apt');
        targetPath = `${colPath('appointments')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = {
          time: clampStr(a[1], 20),
          updatedAt: serverTimestamp(),
        };
        if (a[2]) patch.date = clampStr(a[2], 40);
        await updateDoc(itemRef('appointments', id), patch);
        break;
      }

      case 'deleteAppointment': {
        const id = sanitizeId(a[0], 'apt');
        targetPath = `${colPath('appointments')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('appointments', id));
        break;
      }

      case 'createTransaction': {
        const tr = a[0] || {};
        const id = sanitizeId(tr.id, 'tr');
        targetPath = `${colPath('transactions')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('transactions', id), {
          id,
          clinicId: CLINIC_ID,
          date: clampStr(tr.date, 40),
          monthKey: clampStr(tr.monthKey, 20),
          description: clampStr(tr.description || 'Lançamento', 300),
          category: clampStr(tr.category || 'Outros', 120),
          type: tr.type === 'expense' ? 'expense' : 'income',
          amount: clampNum(tr.amount ?? 0, 0, 10000000),
          status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
          method: clampStr(tr.method || 'PIX', 80),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'createTransactionsBatch': {
        targetPath = colPath('transactions');
        operationType = OperationType.WRITE;
        const batch = writeBatch(db);
        for (const tr of (a[0] || []).slice(0, 100)) {
          const id = sanitizeId(tr.id, 'tr');
          batch.set(itemRef('transactions', id), {
            id,
            clinicId: CLINIC_ID,
            date: clampStr(tr.date, 40),
            monthKey: clampStr(tr.monthKey, 20),
            description: clampStr(tr.description || 'Lançamento', 300),
            category: clampStr(tr.category || 'Outros', 120),
            type: tr.type === 'expense' ? 'expense' : 'income',
            amount: clampNum(tr.amount ?? 0, 0, 10000000),
            status: tr.status === 'Pendente' ? 'Pendente' : 'Pago',
            method: clampStr(tr.method || 'PIX', 80),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        break;
      }

      case 'updateTransaction': {
        const id = sanitizeId(a[0], 'tr');
        const p = a[1] || {};
        targetPath = `${colPath('transactions')}/${id}`;
        operationType = OperationType.UPDATE;
        const patch = { updatedAt: serverTimestamp() };
        if (p.date !== undefined) patch.date = clampStr(p.date, 40);
        if (p.monthKey !== undefined) patch.monthKey = clampStr(p.monthKey, 20);
        if (p.description !== undefined) patch.description = clampStr(p.description, 300);
        if (p.category !== undefined) patch.category = clampStr(p.category, 120);
        if (p.type !== undefined) patch.type = p.type === 'expense' ? 'expense' : 'income';
        if (p.amount !== undefined) patch.amount = clampNum(p.amount, 0, 10000000);
        if (p.status !== undefined) patch.status = p.status === 'Pendente' ? 'Pendente' : 'Pago';
        if (p.method !== undefined) patch.method = clampStr(p.method, 80);
        await updateDoc(itemRef('transactions', id), patch);
        break;
      }

      case 'updateTransactionStatus': {
        const id = sanitizeId(a[0], 'tr');
        targetPath = `${colPath('transactions')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('transactions', id), {
          status: a[1] === 'Pendente' ? 'Pendente' : 'Pago',
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'deleteTransaction': {
        const id = sanitizeId(a[0], 'tr');
        targetPath = `${colPath('transactions')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('transactions', id));
        break;
      }

      case 'createFixedCost': {
        const fc = a[0] || {};
        const id = sanitizeId(fc.id, 'fc');
        targetPath = `${colPath('fixedCosts')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('fixedCosts', id), {
          id,
          clinicId: CLINIC_ID,
          name: clampStr(fc.name || 'Custo fixo', 160),
          category: clampStr(fc.category || 'Outros', 100),
          amount: clampNum(fc.amount ?? 0, 0, 10000000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'updateFixedCostAmount': {
        const id = sanitizeId(a[0], 'fc');
        targetPath = `${colPath('fixedCosts')}/${id}`;
        operationType = OperationType.UPDATE;
        await updateDoc(itemRef('fixedCosts', id), {
          amount: clampNum(a[1] ?? 0, 0, 10000000),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'deleteFixedCost': {
        const id = sanitizeId(a[0], 'fc');
        targetPath = `${colPath('fixedCosts')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('fixedCosts', id));
        break;
      }

      case 'createPaidCommission': {
        const id = sanitizeId(a[0], 'pc');
        const pc = a[1] || {};
        targetPath = `${colPath('paidCommissions')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('paidCommissions', id), {
          id,
          clinicId: CLINIC_ID,
          dentistId: clampStr(pc.dentistId, 128),
          monthKey: clampStr(pc.monthKey, 20),
          paidAt: clampStr(pc.paidAt, 40),
          amount: clampNum(pc.amount ?? 0, 0, 10000000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'saveDocumentTemplate': {
        const tpl = a[0] || {};
        const id = sanitizeId(tpl.id, 'tpl');
        targetPath = `${colPath('documentTemplates')}/${id}`;
        const tRef = itemRef('documentTemplates', id);
        const snap = await getDoc(tRef);
        const payload = {
          name: clampStr(tpl.name || 'Modelo', 160),
          category: clampStr(tpl.category || 'Personalizado', 80),
          docTitle: clampStr(tpl.docTitle, 200),
          includePatientSig: Boolean(tpl.includePatientSig),
          includeDentistLine: tpl.includeDentistLine !== false,
          bodyHtml: clampStr(tpl.bodyHtml || '<p><br/></p>', 200000),
          updatedAt: serverTimestamp(),
        };
        if (snap.exists()) {
          operationType = OperationType.UPDATE;
          await updateDoc(tRef, payload);
        } else {
          operationType = OperationType.CREATE;
          await setDoc(tRef, {
            id,
            clinicId: CLINIC_ID,
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
        break;
      }

      case 'deleteDocumentTemplate': {
        const id = sanitizeId(a[0], 'tpl');
        targetPath = `${colPath('documentTemplates')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('documentTemplates', id));
        break;
      }

      case 'createIssuedDocument': {
        const d = a[0] || {};
        const id = sanitizeId(d.id, 'doc');
        targetPath = `${colPath('issuedDocuments')}/${id}`;
        operationType = OperationType.CREATE;
        await setDoc(itemRef('issuedDocuments', id), {
          id,
          clinicId: CLINIC_ID,
          patientId: clampStr(d.patientId, 128),
          patientName: clampStr(d.patientName || 'Paciente', 160),
          patientCpf: clampStr(d.patientCpf, 30),
          category: clampStr(d.category || 'Documento', 80),
          docTitle: clampStr(d.docTitle || 'DOCUMENTO', 200),
          dentistName: clampStr(d.dentistName, 160),
          dentistCro: clampStr(d.dentistCro, 80),
          bodyHtml: clampStr(d.bodyHtml, 200000),
          plainText: clampStr(d.plainText, 100000),
          includePatientSig: Boolean(d.includePatientSig),
          includeDentistLine: d.includeDentistLine !== false,
          issuedByUserId: clampStr(d.issuedByUserId || actor?.id || auth.currentUser.uid, 128),
          issuedByName: clampStr(d.issuedByName || actor?.name || auth.currentUser.displayName || '', 160),
          issuedAt: clampStr(d.issuedAt || new Date().toLocaleString('pt-BR'), 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        break;
      }

      case 'deleteIssuedDocument': {
        const id = sanitizeId(a[0], 'doc');
        targetPath = `${colPath('issuedDocuments')}/${id}`;
        operationType = OperationType.DELETE;
        await deleteDoc(itemRef('issuedDocuments', id));
        break;
      }

      default:
        return { ok: true };
    }

    const auditInfo = buildOpAuditInfo(op.type, a);
    if (auditInfo) {
      await recordAuditLog(auditInfo, actor);
    }
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, operationType, targetPath);
  }
}

export async function loginWithAccessCode() {
  throw new Error('O acesso por código local foi substituído por login online com Google.');
}

export async function markAccessCodeUsed() {
  return { ok: true };
}
