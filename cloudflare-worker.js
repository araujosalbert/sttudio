// ============================================================================
// Sttudio Sorriso - Cloudflare Worker D1 Gateway
// Deployed via Wrangler with D1 binding `DB` and secret `WORKER_SECRET`
// ============================================================================

const ALLOWED_SQL_PREFIXES = [
  'SELECT ',
  'INSERT ',
  'UPDATE ',
  'DELETE ',
  'CREATE TABLE IF NOT EXISTS ',
  'CREATE INDEX IF NOT EXISTS '
];

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const configured = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configured.includes(origin)) return true;

  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'https:') {
    if (
      host.endsWith('.pages.dev') ||
      host.endsWith('.workers.dev') ||
      host.endsWith('.run.app')
    ) {
      return true;
    }
  }

  if (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const headers = new Headers({
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });

  if (origin && isAllowedOrigin(origin, env)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '600');
  }

  return headers;
}

function jsonResponse(data, status, request, env) {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

async function sha256Bytes(value) {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return new Uint8Array(digest);
}

async function constantTimeEqual(a, b) {
  const bytesA = await sha256Bytes(a);
  const bytesB = await sha256Bytes(b);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function verifyWorkerAuth(request, env) {
  const expectedSecret = typeof env.WORKER_SECRET === 'string' ? env.WORKER_SECRET.trim() : '';
  if (!expectedSecret) {
    return { ok: false, status: 503, error: 'WORKER_SECRET is not configured on Worker.' };
  }

  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Bearer token.' };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Empty Bearer token.' };
  }

  const valid = await constantTimeEqual(token, expectedSecret);
  if (!valid) {
    return { ok: false, status: 403, error: 'Invalid Bearer token.' };
  }

  return { ok: true };
}

function validateParameterizedSql(sql, params) {
  if (typeof sql !== 'string' || !sql.trim()) {
    return 'SQL query must be a non-empty string.';
  }
  if (!Array.isArray(params)) {
    return 'SQL params must be an array.';
  }

  const normalized = sql.trim().replace(/\s+/g, ' ');
  const withoutTrailingSemicolon = normalized.endsWith(';')
    ? normalized.slice(0, -1).trim()
    : normalized;

  if (withoutTrailingSemicolon.includes(';')) {
    return 'Multi-statement SQL payloads are rejected.';
  }

  const upper = withoutTrailingSemicolon.toUpperCase();
  const allowed = ALLOWED_SQL_PREFIXES.some((prefix) => upper.startsWith(prefix));
  if (!allowed) {
    return 'SQL command not allowed on gateway.';
  }

  return null;
}

async function ensureSnapshotsTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS clinic_snapshots (
        id TEXT PRIMARY KEY,
        schema_version INTEGER NOT NULL DEFAULT 1,
        payload TEXT NOT NULL,
        updated_by TEXT,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (origin && !isAllowedOrigin(origin, env)) {
      return new Response(JSON.stringify({ error: 'Origin not allowed.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' }
      });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          service: 'sttudio-sorriso-d1-gateway',
          d1Bound: Boolean(env.DB)
        },
        200,
        request,
        env
      );
    }

    if (!env.DB) {
      return jsonResponse({ error: 'D1 binding DB is not configured.' }, 503, request, env);
    }

    const auth = await verifyWorkerAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ error: auth.error }, auth.status, request, env);
    }

    try {
      if (url.pathname === '/clinic-state' && request.method === 'GET') {
        await ensureSnapshotsTable(env.DB);
        const row = await env.DB.prepare(
          'SELECT id, schema_version, payload, updated_by, updated_at FROM clinic_snapshots WHERE id = ?'
        )
          .bind('primary')
          .first();

        if (!row) {
          return jsonResponse({ state: null, updatedAt: null, updatedBy: null }, 200, request, env);
        }

        return jsonResponse(
          {
            state: JSON.parse(row.payload),
            updatedAt: row.updated_at,
            updatedBy: row.updated_by
          },
          200,
          request,
          env
        );
      }

      if (url.pathname === '/clinic-state' && request.method === 'PUT') {
        await ensureSnapshotsTable(env.DB);
        const body = await request.json();
        if (!body || typeof body !== 'object' || Array.isArray(body) || !body.state || typeof body.state !== 'object') {
          return jsonResponse({ error: 'Invalid clinic state payload.' }, 400, request, env);
        }

        const now = new Date().toISOString();
        const updatedBy = typeof body.updatedBy === 'string' ? body.updatedBy.slice(0, 120) : 'operator';
        const serialized = JSON.stringify(body.state);

        await env.DB.prepare(
          `INSERT INTO clinic_snapshots (id, schema_version, payload, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             schema_version = excluded.schema_version,
             payload = excluded.payload,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`
        )
          .bind('primary', 1, serialized, updatedBy, now)
          .run();

        return jsonResponse({ ok: true, updatedAt: now }, 200, request, env);
      }

      if (url.pathname === '/query' && request.method === 'POST') {
        const body = await request.json();
        const sql = body?.sql;
        const params = Array.isArray(body?.params) ? body.params : [];
        const validationError = validateParameterizedSql(sql, params);
        if (validationError) {
          return jsonResponse({ error: validationError }, 400, request, env);
        }

        const stmt = env.DB.prepare(sql).bind(...params);
        const upper = sql.trim().toUpperCase();
        if (upper.startsWith('SELECT ')) {
          const result = await stmt.all();
          return jsonResponse(
            {
              success: true,
              results: result.results || [],
              meta: result.meta || {}
            },
            200,
            request,
            env
          );
        }

        const result = await stmt.run();
        return jsonResponse(
          {
            success: true,
            results: result.results || [],
            meta: result.meta || {}
          },
          200,
          request,
          env
        );
      }

      return jsonResponse({ error: 'Endpoint not found.' }, 404, request, env);
    } catch (err) {
      console.error('Worker D1 gateway failure:', err instanceof Error ? err.message : String(err));
      return jsonResponse({ error: 'Database operation failed.' }, 500, request, env);
    }
  }
};
