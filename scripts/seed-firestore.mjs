import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, collection } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
const app = initializeApp(config);
const db = getFirestore(app, config.firestoreDatabaseId);

const CLINIC_ID = 'sttudio';

console.log(`Conectando ao Firestore (Database: ${config.firestoreDatabaseId})...`);

const clinicRef = doc(db, 'clinics', CLINIC_ID);
await setDoc(clinicRef, {
  clinicName: 'Sttudio',
  clinicEmail: 'sttudiosorriso@gmail.com',
  lgpdAcceptance: {
    accepted: true,
    acceptedAt: new Date().toISOString(),
    acceptedBy: 'Administrador',
    version: 'v1.0.0'
  },
  updatedAt: new Date().toISOString()
});
console.log('✔ Documento clinics/sttudio criado.');

// Usuários iniciais com código PIN
const users = [
  {
    id: 'usr-admin',
    name: 'Administrador',
    email: '',
    code: '6945',
    role: 'Administrador Geral',
    modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
    active: true
  },
  {
    id: 'usr-1',
    name: 'Dra. Fernanda',
    email: 'sttudiosorriso@gmail.com',
    code: '5665',
    role: 'Administrador',
    modules: ['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'operations', 'users', 'lgpd'],
    active: true
  }
];

for (const u of users) {
  await setDoc(doc(db, 'clinics', CLINIC_ID, 'clinic_users', u.id), u);
  console.log(`✔ Usuário ${u.name} (código: ${u.code}) criado.`);
}

// Dentistas
const dentists = [
  {
    id: 'dentist-1',
    name: 'Dra. Fernanda',
    cro: 'CRO-BA 12345',
    specialty: 'Ortodontia & Harmonização',
    color: 'wine',
    commissionRate: 50
  }
];

for (const d of dentists) {
  await setDoc(doc(db, 'clinics', CLINIC_ID, 'dentists', d.id), d);
  console.log(`✔ Dentista ${d.name} criado.`);
}

// Procedimentos padrão
const procedures = [
  { id: 'proc-1', code: 'CONS', name: 'Consulta / Avaliação', specialty: 'Clínica Geral', duration: 30, price: 150 },
  { id: 'proc-2', code: 'LIMPEZA', name: 'Profilaxia / Limpeza', specialty: 'Prevenção', duration: 45, price: 200 },
  { id: 'proc-3', code: 'REST', name: 'Restauração em Resina', specialty: 'Dentística', duration: 45, price: 250 },
  { id: 'proc-4', code: 'EXT', name: 'Extração Simples', specialty: 'Cirurgia', duration: 60, price: 300 },
  { id: 'proc-5', code: 'CLARE', name: 'Clareamento Dental', specialty: 'Estética', duration: 60, price: 800 }
];

for (const p of procedures) {
  await setDoc(doc(db, 'clinics', CLINIC_ID, 'procedures', p.id), p);
}
console.log(`✔ ${procedures.length} procedimentos criados.`);

// Custos fixos
const fixedCosts = [
  { id: 'fc-rent', name: 'Aluguel da Clínica', category: 'Aluguel', amount: 2450.00 },
  { id: 'fc-water', name: 'Conta de Água', category: 'Água', amount: 120.00 },
  { id: 'fc-energy', name: 'Energia Elétrica', category: 'Energia', amount: 400.00 },
  { id: 'fc-internet', name: 'Internet / Fibra', category: 'Internet', amount: 60.00 },
  { id: 'fc-staff', name: 'Funcionários / Recepção', category: 'Funcionários', amount: 2000.00 },
  { id: 'fc-prolabore', name: 'Pró-labore', category: 'Pró-labore', amount: 6000.00 }
];

for (const fc of fixedCosts) {
  await setDoc(doc(db, 'clinics', CLINIC_ID, 'fixed_costs', fc.id), fc);
}
console.log(`✔ ${fixedCosts.length} custos fixos criados.`);

console.log('🎉 Todas as coleções do Firebase Firestore foram povoadas com sucesso!');
process.exit(0);
