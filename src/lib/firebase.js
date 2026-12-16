import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || 'ai-studio-sttudio-7a1e7ca7-0a84-4911-b4ea-a06dcf752c09');
export const auth = getAuth(app);

export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (err) {
    if (err.code === 'permission-denied' || err.code === 'not-found') return true;
    throw err;
  }
  return true;
}

export function handleFirestoreError(error, operationType, path) {
  console.error(`Firestore Error [${operationType}] at ${path}:`, error);
  throw new Error(`Firestore Error: ${error.message || error}`);
}
