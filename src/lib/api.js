export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

// Keep the bearer token across page reloads. The server also sets an HttpOnly
// cookie; localStorage is a fallback for deployments where cookies are blocked.
const SESSION_STORAGE_KEY = 'sttudio_session_token';
let memorySessionToken = '';

function getSessionToken() {
  if (memorySessionToken) return memorySessionToken;
  try {
    memorySessionToken = window.localStorage.getItem(SESSION_STORAGE_KEY) || '';
  } catch {
    // Storage can be unavailable in private browsing; the HttpOnly cookie remains usable.
  }
  return memorySessionToken;
}

function setSessionToken(token) {
  memorySessionToken = token || '';
  try {
    if (memorySessionToken) window.localStorage.setItem(SESSION_STORAGE_KEY, memorySessionToken);
    else window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // The HttpOnly session cookie remains the primary browser credential.
  }
}

async function performFetchWithRetry(path, fetchOptions, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(path, fetchOptions);
      if (attempt < retries && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function apiRequest(method, path, body = undefined, options = {}) {
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getSessionToken();
  if (token && !options.skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await performFetchWithRetry(
    path,
    {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    options.retries ?? 1
  );

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error(data?.error || `Falha na requisição para ${path} (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }

  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error(`Resposta inválida do servidor em ${path}.`);
    err.status = res.status || 502;
    throw err;
  }
}

export async function checkAuthSession() {
  try {
    const data = await apiRequest('GET', '/api/auth/session', undefined, { retries: 1 });
    if (data?.authenticated && data?.operator) {
      return data.operator;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loginWithEmailPassword(email, password) {
  setSessionToken('');
  const data = await apiRequest(
    'POST',
    '/api/auth/login',
    { email: String(email || '').trim().toLowerCase(), password: String(password || '') },
    { skipAuth: true, retries: 2 }
  );
  if (!data?.operator || !data?.sessionToken) {
    throw new Error('O servidor não retornou uma sessão válida. Tente novamente.');
  }
  setSessionToken(data.sessionToken);
  return data.operator;
}

export async function logoutSession() {
  try {
    await apiRequest('POST', '/api/auth/logout', {}, { retries: 0 });
  } catch {
    // Ignore network failures on logout; local credentials are still cleared.
  } finally {
    setSessionToken('');
  }
}

export async function loadOrInitClinicWorkspace(defaults = {}) {
  return apiRequest('POST', '/api/workspace', { defaults }, { retries: 1 });
}

export async function fetchAuditLogs() {
  const data = await apiRequest('GET', '/api/audit-logs', undefined, { retries: 1 });
  return Array.isArray(data?.auditLogs) ? data.auditLogs : [];
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  try {
    await apiRequest('POST', '/api/mark-used', { userId }, { retries: 0 });
  } catch (err) {
    console.warn('Erro ao registrar uso do código:', err);
  }
}

export async function executeDbOp(op) {
  if (!op || !op.type) return { ok: true };
  return apiRequest('POST', '/api/op', { op }, { retries: 1 });
}
