import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.readonly'
];

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
CALENDAR_SCOPES.forEach((scope) => provider.addScope(scope));

let isSigningIn = false;
// Token cached strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken = null;

export const initGoogleCalendarAuth = (onAuthSuccess, onAuthFailure) => {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const signInGoogleCalendar = async () => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso do Google Calendar.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleCalendarToken = () => cachedAccessToken;

export const signOutGoogleCalendar = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};

export const fetchGoogleCalendarWeekDec14To20 = async (accessToken) => {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    throw new Error('Conecte sua conta Google antes de importar a agenda.');
  }

  const params = new URLSearchParams({
    timeMin: '2026-12-14T00:00:00-03:00',
    timeMax: '2026-12-20T23:59:59-03:00',
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250'
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro ao consultar Google Calendar (${res.status}): ${errText || 'tente reconectar.'}`);
  }

  const data = await res.json();
  return data.items || [];
};
