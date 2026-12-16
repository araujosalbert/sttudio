import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db, CLINIC_ID, CLINIC_OWNER_EMAIL, handleFirestoreError } from './firebase.js';

const clinicRef = () => doc(db, 'clinics', CLINIC_ID);
const subColRef = (colName) => collection(db, 'clinics', CLINIC_ID, colName);

export async function loadOrInitClinicWorkspace(defaults = {}) {
  try {
    const cSnap = await getDoc(clinicRef());
    let clinicData = cSnap.exists() ? cSnap.data() : null;

    if (!clinicData) {
      clinicData = {
        clinicName: defaults.clinicName || 'Sttudio',
        clinicEmail: CLINIC_OWNER_EMAIL,
        lgpdAcceptance: defaults.lgpdAcceptance || { accepted: false, acceptedAt: null, acceptedBy: null, version: 'v1.0.0' },
        updatedAt: serverTimestamp()
      };
      await setDoc(clinicRef(), clinicData);
    }

    // Carregar subcoleções em paralelo
    const [
      dentistsSnap,
      usersSnap,
      proceduresSnap,
      patientsSnap,
      appointmentsSnap,
      transactionsSnap,
      fixedCostsSnap,
      templatesSnap
    ] = await Promise.all([
      getDocs(subColRef('dentists')),
      getDocs(subColRef('clinic_users')),
      getDocs(subColRef('procedures')),
      getDocs(subColRef('patients')),
      getDocs(subColRef('appointments')),
      getDocs(subColRef('transactions')),
      getDocs(subColRef('fixed_costs')),
      getDocs(subColRef('document_templates'))
    ]);

    // Seeds se vazio
    let dentists = dentistsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (dentists.length === 0 && defaults.dentists?.length) {
      for (const d of defaults.dentists) {
        await setDoc(doc(subColRef('dentists'), d.id), d);
      }
      dentists = defaults.dentists;
    }

    let users = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (users.length === 0 && defaults.users?.length) {
      for (const u of defaults.users) {
        await setDoc(doc(subColRef('clinic_users'), u.id), u);
      }
      users = defaults.users;
    }
    let accessCodes = users.map(u => ({
      id: `ac-${u.id}`,
      userId: u.id,
      userName: u.name,
      role: u.role || 'Operador',
      code: u.code || '',
      modules: u.modules || ['dashboard'],
      active: u.active !== false,
      lastUsedAt: u.lastUsedAt || null
    }));

    let procedures = proceduresSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (procedures.length === 0 && defaults.procedures?.length) {
      for (const p of defaults.procedures) {
        await setDoc(doc(subColRef('procedures'), p.id), p);
      }
      procedures = defaults.procedures;
    }

    let fixedCosts = fixedCostsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (fixedCosts.length === 0 && defaults.fixedCosts?.length) {
      for (const fc of defaults.fixedCosts) {
        await setDoc(doc(subColRef('fixed_costs'), fc.id), fc);
      }
      fixedCosts = defaults.fixedCosts;
    }

    const patients = patientsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const appointments = appointmentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const transactions = transactionsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const documentTemplates = templatesSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    return {
      clinicId: CLINIC_ID,
      clinicName: clinicData.clinicName || defaults.clinicName,
      lgpdAcceptance: clinicData.lgpdAcceptance || defaults.lgpdAcceptance,
      dentists,
      users,
      accessCodes,
      procedures,
      fixedCosts,
      patients,
      appointments,
      transactions,
      paidCommissions: {},
      documentTemplates
    };
  } catch (err) {
    handleFirestoreError(err, 'get', 'clinics/sttudio');
    return null;
  }
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  try {
    const userDocRef = doc(db, 'clinics', CLINIC_ID, 'clinic_users', userId);
    await updateDoc(userDocRef, { lastUsedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Erro ao marcar código usado:', err);
  }
}

export async function executeFirestoreOp(op) {
  if (!op || !op.type) return;
  const a = Array.isArray(op.args) ? op.args : [];

  try {
    switch (op.type) {
      case 'saveWorkspaceClinicInfo':
        await updateDoc(clinicRef(), { clinicName: a[0] || 'Sttudio', updatedAt: serverTimestamp() });
        break;

      case 'saveWorkspaceLgpd':
        await updateDoc(clinicRef(), { lgpdAcceptance: a[0] || {}, updatedAt: serverTimestamp() });
        break;

      case 'createDentist': {
        const d = a[0] || {};
        await setDoc(doc(subColRef('dentists'), d.id), d);
        break;
      }
      case 'updateDentist': {
        const [id, patch = {}] = a;
        await updateDoc(doc(subColRef('dentists'), id), patch);
        break;
      }
      case 'deleteDentist':
        await deleteDoc(doc(subColRef('dentists'), a[0]));
        break;

      case 'createUser':
      case 'saveUser':
      case 'saveAccessCode': {
        const u = a[0] || {};
        const userId = u.userId || u.id;
        await setDoc(doc(subColRef('clinic_users'), userId), {
          id: userId,
          name: u.userName || u.name || 'Usuário',
          email: u.email || '',
          code: u.code || '',
          role: u.role || 'Operador',
          modules: u.modules || ['dashboard'],
          active: u.active !== false
        }, { merge: true });
        break;
      }
      case 'toggleAccessCodeActive':
        await updateDoc(doc(subColRef('clinic_users'), a[0]), { active: Boolean(a[1]) });
        break;
      case 'deleteUser':
        await deleteDoc(doc(subColRef('clinic_users'), a[0]));
        break;

      case 'createProcedure': {
        const p = a[0] || {};
        await setDoc(doc(subColRef('procedures'), p.id), p);
        break;
      }
      case 'updateProcedure': {
        const [id, patch = {}] = a;
        await updateDoc(doc(subColRef('procedures'), id), patch);
        break;
      }

      case 'createPatient': {
        const pat = a[0] || {};
        await setDoc(doc(subColRef('patients'), pat.id), pat);
        break;
      }
      case 'updatePatientOdontogram':
        await updateDoc(doc(subColRef('patients'), a[0]), { odontogram: a[1] || {} });
        break;
      case 'updatePatientCustomPrices':
        await updateDoc(doc(subColRef('patients'), a[0]), { customPrices: a[1] || {} });
        break;
      case 'updatePatientAnamnesis':
        await updateDoc(doc(subColRef('patients'), a[0]), { anamnesis: a[1] || {}, alerts: a[2] || [] });
        break;
      case 'updatePatientLastVisit':
        await updateDoc(doc(subColRef('patients'), a[0]), { lastVisit: a[1] || '' });
        break;

      case 'createEvolution':
      case 'updateEvolutionSignature':
      case 'createBudget':
      case 'updateBudgetStatus':
      case 'updateBudgetSignature':
      case 'createAttachment': {
        // Patients sub-document updates or main patient doc
        const patientId = a[0];
        if (patientId) {
          const patRef = doc(subColRef('patients'), patientId);
          const pSnap = await getDoc(patRef);
          if (pSnap.exists()) {
            const pData = pSnap.data();
            if (op.type === 'createEvolution') {
              const ev = a[1] || {};
              const evolutions = [...(pData.evolutions || []), ev];
              await updateDoc(patRef, { evolutions });
            } else if (op.type === 'updateEvolutionSignature') {
              const [, evolutionId, sig = {}] = a;
              const evolutions = (pData.evolutions || []).map(ev => ev.id === evolutionId ? { ...ev, ...sig } : ev);
              await updateDoc(patRef, { evolutions });
            } else if (op.type === 'createBudget') {
              const bud = a[1] || {};
              const budgets = [...(pData.budgets || []), bud];
              await updateDoc(patRef, { budgets });
            } else if (op.type === 'updateBudgetStatus') {
              const [, budgetId, status, closedAmount, discount] = a;
              const budgets = (pData.budgets || []).map(b => b.id === budgetId ? { ...b, status, closedAmount, discount } : b);
              await updateDoc(patRef, { budgets });
            } else if (op.type === 'updateBudgetSignature') {
              const [, budgetId, sig = {}] = a;
              const budgets = (pData.budgets || []).map(b => b.id === budgetId ? { ...b, ...sig } : b);
              await updateDoc(patRef, { budgets });
            } else if (op.type === 'createAttachment') {
              const att = a[1] || {};
              const attachments = [...(pData.attachments || []), att];
              await updateDoc(patRef, { attachments });
            }
          }
        }
        break;
      }

      case 'createAppointment': {
        const apt = a[0] || {};
        await setDoc(doc(subColRef('appointments'), apt.id), apt);
        break;
      }
      case 'updateAppointmentStatus':
        await updateDoc(doc(subColRef('appointments'), a[0]), { status: a[1] });
        break;
      case 'updateAppointmentTime': {
        const patch = { time: a[1] };
        if (a[2]) patch.date = a[2];
        await updateDoc(doc(subColRef('appointments'), a[0]), patch);
        break;
      }

      case 'createTransaction': {
        const tr = a[0] || {};
        await setDoc(doc(subColRef('transactions'), tr.id), tr);
        break;
      }
      case 'createTransactionsBatch': {
        for (const tr of (a[0] || [])) {
          await setDoc(doc(subColRef('transactions'), tr.id), tr);
        }
        break;
      }
      case 'updateTransactionStatus':
        await updateDoc(doc(subColRef('transactions'), a[0]), { status: a[1] });
        break;

      case 'createFixedCost': {
        const fc = a[0] || {};
        await setDoc(doc(subColRef('fixed_costs'), fc.id), fc);
        break;
      }
      case 'updateFixedCostAmount':
        await updateDoc(doc(subColRef('fixed_costs'), a[0]), { amount: Number(a[1] ?? 0) });
        break;
      case 'deleteFixedCost':
        await deleteDoc(doc(subColRef('fixed_costs'), a[0]));
        break;

      case 'saveDocumentTemplate': {
        const tpl = a[0] || {};
        await setDoc(doc(subColRef('document_templates'), tpl.id), tpl);
        break;
      }
      case 'deleteDocumentTemplate':
        await deleteDoc(doc(subColRef('document_templates'), a[0]));
        break;

      default:
        break;
    }
  } catch (err) {
    console.error(`Erro na operação Firestore [${op.type}]:`, err);
  }
}
