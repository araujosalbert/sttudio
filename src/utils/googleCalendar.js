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
      throw new Error('Não foi possível obter o token de acesso do Google Agenda.');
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

async function fetchEventsPage(token, paramsObj) {
  const params = new URLSearchParams(paramsObj);
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );
  return res;
}

/**
 * Busca TODOS os eventos da agenda principal do usuário sem restrição de período,
 * paginando automaticamente via nextPageToken.
 */
export const fetchAllGoogleCalendarEvents = async (accessToken) => {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    throw new Error('Conecte sua conta Google para sincronizar a agenda.');
  }

  const allItems = [];
  let pageToken = '';
  let useSingleEvents = true;
  let safetyCounter = 0;

  do {
    const query = {
      maxResults: '2500',
      showDeleted: 'true'
    };
    if (useSingleEvents) {
      query.singleEvents = 'true';
      query.orderBy = 'startTime';
    }
    if (pageToken) {
      query.pageToken = pageToken;
    }

    let res = await fetchEventsPage(token, query);

    // Fallback caso alguma recorrência infinita rejeite singleEvents sem timeMax
    if (res.status === 400 && useSingleEvents && !pageToken) {
      useSingleEvents = false;
      res = await fetchEventsPage(token, { maxResults: '2500', showDeleted: 'true' });
    }

    if (!res.ok) {
      if (res.status === 401) {
        cachedAccessToken = null;
      }
      const errText = await res.text().catch(() => '');
      throw new Error(`Erro ao consultar Google Agenda (${res.status}): ${errText || 'tente reconectar.'}`);
    }

    const data = await res.json();
    if (Array.isArray(data.items)) {
      allItems.push(...data.items);
    }
    pageToken = data.nextPageToken || '';
    safetyCounter += 1;
  } while (pageToken && safetyCounter < 20);

  return allItems;
};
