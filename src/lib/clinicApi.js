import { isNeonConfigured, apiPost } from './neon.js';

/**
 * Cliente do workspace da clínica.
 * Toda a leitura/escrita vai para a API serverless (/api/*), que por sua
 * vez acessa o PostgreSQL do Neon com DATABASE_URL (somente servidor).
 */

export async function loadOrInitClinicWorkspace(defaults) {
  if (!isNeonConfigured()) return null;
  try {
    return await apiPost('/api/workspace', { defaults });
  } catch (err) {
    console.warn('Neon API não configurada ou indisponível (operando em modo local):', err.message);
    return null;
  }
}

export async function markAccessCodeUsed(userId) {
  if (!isNeonConfigured() || !userId) return;
  try {
    await apiPost('/api/mark-used', { userId });
  } catch (err) {
    console.warn('Erro ao marcar código como usado no Neon:', err.message);
  }
}

export async function executeDbOp(op) {
  if (!isNeonConfigured() || !op || !op.type) return;
  try {
    await apiPost('/api/op', { op });
  } catch (err) {
    console.warn('Erro ao executar operação no Neon:', err.message);
  }
}
