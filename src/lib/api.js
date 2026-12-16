export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Falha na requisição para ${path} (HTTP ${res.status})`);
  }
  return res.json();
}

export async function loadOrInitClinicWorkspace(defaults = {}) {
  try {
    return await apiPost('/api/workspace', { defaults });
  } catch (err) {
    console.error('[Online DB] Erro ao carregar workspace:', err);
    throw err;
  }
}

export async function markAccessCodeUsed(userId) {
  if (!userId) return;
  try {
    await apiPost('/api/mark-used', { userId });
  } catch (err) {
    console.warn('[Online DB] Erro ao registrar uso do código:', err);
  }
}

export async function executeDbOp(op) {
  if (!op || !op.type) return;
  return apiPost('/api/op', { op });
}
