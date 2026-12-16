export const CLINIC_ID = 'sttudio-sorriso';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

/**
 * O banco (Neon/PostgreSQL) é acessado SOMENTE pelo servidor,
 * através das funções em /api (Vercel Functions em produção,
 * middleware do Vite em desenvolvimento). O navegador nunca
 * recebe DATABASE_URL — por isso não há URL/chave do banco aqui.
 *
 * Defina VITE_NEON_API_ENABLED=false apenas para rodar 100% offline
 * (localStorage), sem tentar sincronizar com o Neon.
 */
export const isNeonConfigured = () => import.meta.env.VITE_NEON_API_ENABLED !== 'false';

export async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {})
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Falha na requisição para ${path} (HTTP ${res.status})`);
  }
  return data;
}
