import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.readonly'
];

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Pre-aquece o Firebase Auth para manter ativação síncrona do gesto do usuário no signInWithPopup
if (typeof auth.authStateReady === 'function') {
  auth.authStateReady().catch(() => {});
}

const provider = new GoogleAuthProvider();
CALENDAR_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account consent'
});

let isSigningIn = false;
// Token cached strictly in memory (never in localStorage or sessionStorage)
let cachedAccessToken = null;

export const initGoogleCalendarAuth = (onAuthSuccess, onAuthFailure) => {
  let checkingRedirect = true;

  getRedirectResult(auth)
    .then((result) => {
      if (result?.user) {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const accessToken = credential?.accessToken || result?._tokenResponse?.oauthAccessToken || null;
        if (accessToken) {
          cachedAccessToken = accessToken;
          if (onAuthSuccess) onAuthSuccess(result.user, cachedAccessToken);
        }
      }
    })
    .catch(() => {})
    .finally(() => {
      checkingRedirect = false;
    });

  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn && !checkingRedirect) {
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
    const accessToken = credential?.accessToken || result?._tokenResponse?.oauthAccessToken || null;
    if (!accessToken) {
      throw new Error(
        'Não foi possível obter o token de acesso do Google Agenda. Autorize as permissões na janela do Google.'
      );
    }
    cachedAccessToken = accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    const code = err?.code || '';
    const msg = err?.message || '';

    if (code === 'auth/popup-blocked' || /popup-blocked/i.test(msg)) {
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      if (!inIframe) {
        // Em aba normal (fora de iframe), redireciona sem precisar de pop-up
        await signInWithRedirect(auth, provider);
        return { redirected: true, user: null, accessToken: null };
      }
      const friendly = new Error(
        'O navegador bloqueou o pop-up do Google nesta janela. Libere pop-ups na barra de endereço ou abra o sistema em uma nova aba.'
      );
      friendly.isPopupBlocked = true;
      throw friendly;
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      /popup-closed-by-user|cancelled-popup-request/i.test(msg)
    ) {
      throw new Error('Login com o Google cancelado antes da conclusão.');
    }
    if (code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(msg)) {
      throw new Error('Domínio atual não autorizado no Firebase Auth para login Google.');
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleCalendarToken = () => cachedAccessToken;

export const signOutGoogleCalendar = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};

const pad2 = (n) => String(n).padStart(2, '0');

export const parseGoogleEventDateTime = (ev) => {
  if (!ev?.start) return null;

  if (ev.start.date && !ev.start.dateTime) {
    return {
      date: ev.start.date.slice(0, 10),
      time: '08:00',
      duration: 480,
      isAllDay: true
    };
  }

  const rawStart = ev.start.dateTime || '';
  if (!rawStart) return null;

  const startDateObj = new Date(rawStart);
  if (Number.isNaN(startDateObj.getTime())) {
    return {
      date: rawStart.slice(0, 10),
      time: rawStart.slice(11, 16) || '08:00',
      duration: 45,
      isAllDay: false
    };
  }

  const date = `${startDateObj.getFullYear()}-${pad2(startDateObj.getMonth() + 1)}-${pad2(startDateObj.getDate())}`;
  const time = `${pad2(startDateObj.getHours())}:${pad2(startDateObj.getMinutes())}`;

  let duration = 45;
  if (ev.end?.dateTime) {
    const endDateObj = new Date(ev.end.dateTime);
    if (!Number.isNaN(endDateObj.getTime())) {
      const diffMins = Math.round((endDateObj.getTime() - startDateObj.getTime()) / 60000);
      if (diffMins > 0 && diffMins <= 720) {
        duration = diffMins;
      }
    }
  }

  return { date, time, duration, isAllDay: false };
};

async function fetchEventsPage(token, paramsObj) {
  const params = new URLSearchParams(paramsObj);
  return fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );
}

async function buildGoogleCalendarError(res) {
  let reason = '';
  let apiMessage = '';

  try {
    const data = await res.json();
    apiMessage = data?.error?.message || '';
    reason = data?.error?.errors?.[0]?.reason || '';
  } catch {
    apiMessage = await res.text().catch(() => '');
  }

  const error = new Error();
  error.status = res.status;
  error.reason = reason;

  if (res.status === 401) {
    cachedAccessToken = null;
    error.isAuthError = true;
    error.message = 'Sessão do Google expirada. Clique em "Conectar Google Agenda" novamente.';
    return error;
  }

  if (res.status === 403) {
    if (reason === 'insufficientPermissions' || /insufficient/i.test(apiMessage)) {
      cachedAccessToken = null;
      error.isAuthError = true;
      error.message =
        'Permissão do Google Agenda não concedida. Reconecte e marque a caixa de acesso ao Google Agenda.';
      return error;
    }
    if (reason === 'accessNotConfigured' || /has not been used|disabled/i.test(apiMessage)) {
      error.message =
        'A API Google Calendar (calendar-json.googleapis.com) não está ativada no projeto Google Cloud.';
      return error;
    }
    error.message = `Acesso negado pelo Google Agenda (403): ${apiMessage || reason || 'verifique as permissões.'}`;
    return error;
  }

  error.message = `Erro ao consultar Google Agenda (${res.status}): ${apiMessage || 'tente reconectar.'}`;
  return error;
}

async function runPaginatedQuery(token, baseQuery, maxPages = 40) {
  const items = [];
  let pageToken = '';
  let pageCount = 0;

  do {
    const query = { ...baseQuery };
    if (pageToken) {
      query.pageToken = pageToken;
    }

    const res = await fetchEventsPage(token, query);
    if (!res.ok) {
      throw await buildGoogleCalendarError(res);
    }

    const data = await res.json();
    if (Array.isArray(data.items)) {
      items.push(...data.items);
    }

    pageToken = data.nextPageToken || '';
    pageCount += 1;
  } while (pageToken && pageCount < maxPages);

  return {
    items,
    isComplete: !pageToken
  };
}

/**
 * Busca todos os eventos ativos da agenda principal do usuário sem restrição de período na UI,
 * paginando automaticamente e recuperando caso existam recorrências infinitas.
 */
export const fetchAllGoogleCalendarEvents = async (accessToken) => {
  const token = accessToken || cachedAccessToken;
  if (!token) {
    const err = new Error('Conecte sua conta Google para sincronizar a agenda.');
    err.isAuthError = true;
    throw err;
  }

  let result;

  try {
    result = await runPaginatedQuery(token, {
      maxResults: '2500',
      singleEvents: 'true',
      orderBy: 'startTime'
    });
  } catch (err) {
    if (err?.status === 400) {
      // Fallback caso recorrências infinitas ultrapassem o limite sem timeMax
      try {
        const fiveYearsAhead = new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString();
        result = await runPaginatedQuery(token, {
          maxResults: '2500',
          singleEvents: 'true',
          orderBy: 'startTime',
          timeMin: '2000-01-01T00:00:00Z',
          timeMax: fiveYearsAhead
        });
      } catch (boundedErr) {
        if (boundedErr?.status === 400) {
          result = await runPaginatedQuery(token, {
            maxResults: '2500'
          });
        } else {
          throw boundedErr;
        }
      }
    } else {
      throw err;
    }
  }

  const dedupedMap = new Map();
  result.items.forEach((ev) => {
    if (!ev?.id || ev.status === 'cancelled') return;
    dedupedMap.set(ev.id, ev);
  });

  return {
    items: Array.from(dedupedMap.values()),
    isComplete: result.isComplete
  };
};
