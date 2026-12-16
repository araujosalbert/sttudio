import { getSql } from './db.js';

/**
 * Factory de handlers para as Vercel Functions em /api.
 * Inclui retry automático para lidar com o "cold start" (quando o compute do Neon está SUSPENDED e acorda na primeira requisição).
 */
export function createHandler(method, fn) {
  return async function handler(req, res) {
    if (method && req.method && req.method !== method) {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ error: `Método não permitido. Use ${method}.` }));
    }

    let lastErr = null;
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const sql = getSql();
        const body = req.body ?? {};
        const data = await fn(sql, body, req);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(data ?? { ok: true }));
      } catch (err) {
        lastErr = err;
        if (err.code === 'DATABASE_URL_MISSING') {
          break; // Sem DATABASE_URL não adianta retentar
        }
        if (attempt < maxAttempts) {
          // Aguarda um pouco para o Neon acordar do modo SUSPENDED
          await new Promise((r) => setTimeout(r, 1000 * attempt));
          continue;
        }
      }
    }

    const status = lastErr?.code === 'DATABASE_URL_MISSING' ? 503 : 500;
    console.error('[api]', lastErr);
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: lastErr?.message || 'Erro interno do servidor' }));
  };
}
