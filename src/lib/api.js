export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

const SESSION_TOKEN_KEY = 'sttudio_session_token';
let memorySessionToken = '';

function getSessionToken() {
  if (memorySessionToken) return memorySessionToken;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
      if (stored) {
        memorySessionToken = stored;
        return stored;
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return '';
}

function setSessionToken(token) {
  memorySessionToken = token || '';
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (token) {
        sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
      }
    }
  } catch {
    // Ignore storage write failures
  }
}

async function apiPost(path, body = {}, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getSessionToken();
  if (token && !options.skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error(data?.error || `Falha na requisição para ${path} (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function loginWithAccessCode(code) {
  const data = await apiPost('/api/auth/login', { code }, { skipAuth: true });
  if (data?.sessionToken) {
    setSessionToken(data.sessionToken);
  }
  return data?.operator;
}

export async function logoutSession() {
  setSessionToken('');
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include'
    });
  } catch {
    // Ignore network failures on logout
  }
}

export async function loadOrInitClinicWorkspace(defaults = {}) {
  try {
    return await apiPost('/api/workspace', { defaults });
  } catch (err) {
    console.error('Erro ao carregar workspace:', err);
    throw err;
  }
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  try {
    await apiPost('/api/mark-used', { userId });
  } catch (err) {
    console.warn('Erro ao registrar uso do código:', err);
  }
}

export async function executeDbOp(op) {
  if (!op || !op.type) return;
  return apiPost('/api/op', { op });
}
