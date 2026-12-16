import { neon } from '@neondatabase/serverless';

/**
 * Cliente Neon (driver serverless, via HTTP).
 * DATABASE_URL é lida SOMENTE no servidor (variável de ambiente da Vercel
 * ou arquivo .env local) — nunca com prefixo VITE_, pois o navegador
 * não pode acessar o banco diretamente.
 */
export function getSql() {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    const err = new Error('DATABASE_URL não configurada no servidor. Defina a conexão do Neon nas variáveis de ambiente (Vercel) ou no .env local.');
    err.code = 'DATABASE_URL_MISSING';
    throw err;
  }
  return neon(url);
}

/** Executa uma query parametrizada e retorna as linhas (array). */
export async function q(sql, text, params = []) {
  const res = await sql.query(text, params);
  if (Array.isArray(res)) return res;
  return res?.rows ?? [];
}

export async function qOne(sql, text, params = []) {
  const rows = await q(sql, text, params);
  return rows[0] ?? null;
}
