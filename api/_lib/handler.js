import { getSql } from './db.js';

/**
 * Factory de handlers para as Vercel Functions em /api.
 * Uso: export default createHandler('POST', async (sql, body) => ({...}))
 * Em produção (Vercel) o body JSON já vem parseado em req.body;
 * no dev local (middleware do Vite) ele também é parseado antes da chamada.
 */
export function createHandler(method, fn) {
  return async function handler(req, res) {
    if (method && req.method && req.method !== method) {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ error: `Método não permitido. Use ${method}.` }));
    }
    try {
      const sql = getSql();
      const body = req.body ?? {};
      const data = await fn(sql, body, req);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(data ?? { ok: true }));
    } catch (err) {
      const status = err.code === 'DATABASE_URL_MISSING' ? 503 : 500;
      console.error('[api]', err);
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ error: err.message || 'Erro interno do servidor' }));
    }
  };
}
