export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

let memorySessionToken = '';

function getSessionToken() {
  return memorySessionToken || '';
}

function setSessionToken(token) {
  memorySessionToken = token || '';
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

  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error(data?.error || `Falha na requisição para ${path} (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function checkAuthSession() {
  try {
    const data = await apiRequest('GET', '/api/auth/me');
    if (data?.authenticated && data?.operator) {
      return data.operator;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loginWithAccessCode(code) {
  const data = await apiRequest('POST', '/api/auth/login', { code }, { skipAuth: true });
  if (data?.sessionToken) {
    setSessionToken(data.sessionToken);
  }
  return data?.operator;
}

export async function logoutSession() {
  setSessionToken('');
  try {
    await apiRequest('POST', '/api/auth/logout', {});
  } catch {
    // Ignore network failures on logout
  }
}

export async function loadOrInitClinicWorkspace(defaults = {}) {
  return apiRequest('POST', '/api/workspace', { defaults });
}

export async function fetchAuditLogs() {
  const data = await apiRequest('GET', '/api/audit-logs');
  return Array.isArray(data?.auditLogs) ? data.auditLogs : [];
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  try {
    await apiRequest('POST', '/api/mark-used', { userId });
  } catch (err) {
    console.warn('Erro ao registrar uso do código:', err);
  }
}

export async function executeDbOp(op) {
  if (!op || !op.type) return { ok: true };
  return apiRequest('POST', '/api/op', { op });
}
