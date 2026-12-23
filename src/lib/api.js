export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

// Bearer token is held exclusively in JS memory (never localStorage/sessionStorage).
let sessionToken = null;

function buildHeaders(hasJsonBody = false) {
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (sessionToken) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }
  return headers;
}

async function apiRequest(path, options = {}) {
  const hasBody = options.body !== undefined;
  const response = await fetch(path, {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: {
      ...buildHeaders(hasBody),
      ...(options.headers || {}),
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const err = new Error(payload?.error || 'Não foi possível concluir a solicitação.');
    err.status = response.status;
    throw err;
  }

  return payload || { ok: true };
}

export async function getAuthSetupStatus() {
  const data = await apiRequest('/api/auth/status');
  return { needsSetup: Boolean(data.needsSetup) };
}

export async function setupInitialAccessCode({ name, accessCode }) {
  const data = await apiRequest('/api/auth/setup', {
    method: 'POST',
    body: { name, accessCode },
  });
  if (data?.token) {
    sessionToken = data.token;
  }
  return data.operator;
}

export async function loginWithAccessCode(accessCode) {
  const data = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { accessCode },
  });
  if (data?.token) {
    sessionToken = data.token;
  }
  return data.operator;
}

export function subscribeToAuthSession(onResolved) {
  let cancelled = false;

  const checkSession = async () => {
    try {
      const [meRes, statusRes] = await Promise.all([
        fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          headers: buildHeaders(false),
        }),
        fetch('/api/auth/status', {
          method: 'GET',
          credentials: 'same-origin',
          headers: buildHeaders(false),
        }),
      ]);

      let needsSetup = false;
      if (statusRes.ok) {
        const statusData = await statusRes.json().catch(() => null);
        needsSetup = Boolean(statusData?.needsSetup);
      }

      if (meRes.ok) {
        const meData = await meRes.json().catch(() => null);
        if (!cancelled && meData?.operator) {
          onResolved({ operator: meData.operator, needsSetup: false, error: null });
          return;
        }
      }

      if (!cancelled) {
        sessionToken = null;
        onResolved({ operator: null, needsSetup, error: null });
      }
    } catch {
      if (!cancelled) {
        sessionToken = null;
        onResolved({ operator: null, needsSetup: false, error: null });
      }
    }
  };

  checkSession();

  return () => {
    cancelled = true;
  };
}

export async function logoutSession() {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch {
    // Ignore logout network warnings
  } finally {
    sessionToken = null;
  }
}

export async function loadOrInitClinicWorkspace(defaults = {}) {
  const data = await apiRequest('/api/workspace', {
    method: 'POST',
    body: { defaults },
  });
  return data.workspace || null;
}

export async function executeDbOp(op) {
  if (!op || !op.type) return { ok: true };
  return apiRequest('/api/op', {
    method: 'POST',
    body: { op },
  });
}

export async function fetchAuditLogs() {
  const data = await apiRequest('/api/audit-logs', { method: 'GET' });
  return Array.isArray(data.logs) ? data.logs : [];
}
