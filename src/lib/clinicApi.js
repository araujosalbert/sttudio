import { isNeonConfigured, apiPost } from './neon.js';

/**
 * Cliente do workspace da clínica.
 * Toda a leitura/escrita vai para a API serverless (/api/*), que por sua
 * vez acessa o PostgreSQL do Neon com DATABASE_URL (somente servidor).
 * Os nomes das funções foram mantidos para não alterar o App.jsx além
 * da troca de importações.
 */

export async function loadOrInitClinicWorkspace(defaults) {
  if (!isNeonConfigured()) return null;
  // O servidor cria a clínica e faz o seed inicial (dentistas, usuários,
  // procedimentos e custos fixos) quando as tabelas estão vazias.
  return apiPost('/api/workspace', { defaults });
}

export async function markAccessCodeUsed(userId) {
  if (!isNeonConfigured() || !userId) return;
  await apiPost('/api/mark-used', { userId });
}

export async function executeDbOp(op) {
  if (!isNeonConfigured() || !op || !op.type) return;
  await apiPost('/api/op', { op });
}
