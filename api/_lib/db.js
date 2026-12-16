import { neon } from '@neondatabase/serverless';

export function getSql() {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    const err = new Error('DATABASE_URL não configurada no servidor.');
    err.code = 'DATABASE_URL_MISSING';
    throw err;
  }
  return neon(url);
}

export async function q(sql, text, params = []) {
  const res = await sql.query(text, params);
  if (Array.isArray(res)) return res;
  return res?.rows ?? [];
}

export async function qOne(sql, text, params = []) {
  const rows = await q(sql, text, params);
  return rows[0] ?? null;
}
