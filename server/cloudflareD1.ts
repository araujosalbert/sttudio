import net from 'node:net';

export type CloudflareConnectionMode = 'worker' | 'd1-api' | 'unconfigured';

export interface D1QueryResult<T = Record<string, unknown>> {
  results: T[];
  meta?: Record<string, unknown>;
}

export interface ClinicSnapshotRecord {
  state: Record<string, unknown>;
  updatedAt: string;
  updatedBy: string | null;
}

export interface OperatorCredentialRecord {
  id: string;
  name: string;
  role: string;
  modules: string[];
  pinSalt: string;
  pinHash: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const CLOUDFLARE_ID_PATTERN = /^[a-f0-9-]{16,64}$/i;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipType === 6) {
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    return false;
  }

  return false;
}

export function validateWorkerUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    throw new Error('Invalid CLOUDFLARE_WORKER_URL format.', { cause: err });
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('CLOUDFLARE_WORKER_URL must use HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('CLOUDFLARE_WORKER_URL must not embed credentials.');
  }

  if (!parsed.hostname || isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('CLOUDFLARE_WORKER_URL points to a disallowed or private host.');
  }

  return parsed;
}

function getD1Config() {
  const workerUrl = (process.env.CLOUDFLARE_WORKER_URL || '').trim();
  const workerSecret = (process.env.CLOUDFLARE_WORKER_SECRET || '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const databaseId = (process.env.CLOUDFLARE_D1_DATABASE_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();

  if (workerUrl && workerSecret) {
    return {
      mode: 'worker' as const,
      workerUrl: validateWorkerUrl(workerUrl).toString().replace(/\/+$/, ''),
      workerSecret
    };
  }

  if (accountId && databaseId && apiToken) {
    if (!CLOUDFLARE_ID_PATTERN.test(accountId) || !CLOUDFLARE_ID_PATTERN.test(databaseId)) {
      throw new Error('Invalid CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_D1_DATABASE_ID format.');
    }
    return {
      mode: 'd1-api' as const,
      accountId,
      databaseId,
      apiToken
    };
  }

  return { mode: 'unconfigured' as const };
}

export function getCloudflareMode(): CloudflareConnectionMode {
  try {
    return getD1Config().mode;
  } catch {
    return 'unconfigured';
  }
}

export function isCloudflareConfigured(): boolean {
  return getCloudflareMode() !== 'unconfigured';
}

export async function executeD1Query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<D1QueryResult<T>> {
  const cfg = getD1Config();
  if (cfg.mode === 'unconfigured') {
    throw new Error('Cloudflare D1 is not configured.');
  }

  if (cfg.mode === 'worker') {
    const endpoint = `${cfg.workerUrl}/query`;
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.workerSecret}`
        },
        body: JSON.stringify({ sql, params }),
        signal: AbortSignal.timeout(12000)
      });
    } catch (err) {
      throw new Error('Failed to reach Cloudflare Worker gateway.', { cause: err });
    }

    const body = (await res.json().catch(() => null)) as
      | { success?: boolean; results?: T[]; meta?: Record<string, unknown>; error?: string }
      | null;

    if (!res.ok || !body?.success) {
      throw new Error(`Cloudflare Worker D1 query failed (${res.status}).`);
    }

    return {
      results: Array.isArray(body.results) ? body.results : [],
      meta: body.meta
    };
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    cfg.accountId
  )}/d1/database/${encodeURIComponent(cfg.databaseId)}/query`;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiToken}`
      },
      body: JSON.stringify({ sql, params }),
      signal: AbortSignal.timeout(12000)
    });
  } catch (err) {
    throw new Error('Failed to reach Cloudflare D1 HTTP API.', { cause: err });
  }

  const body = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: Array<{ success?: boolean; results?: T[]; meta?: Record<string, unknown> }>;
  } | null;

  if (!res.ok || !body?.success || !Array.isArray(body.result) || body.result.length === 0) {
    throw new Error(`Cloudflare D1 HTTP API query failed (${res.status}).`);
  }

  const first = body.result[0];
  if (first.success === false) {
    throw new Error('Cloudflare D1 query execution returned unsuccessful status.');
  }

  return {
    results: Array.isArray(first.results) ? first.results : [],
    meta: first.meta
  };
}

let schemaPromise: Promise<void> | null = null;

export async function ensureD1Schema(): Promise<void> {
  if (!isCloudflareConfigured()) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await executeD1Query(
        `CREATE TABLE IF NOT EXISTS clinic_snapshots (
          id TEXT PRIMARY KEY,
          schema_version INTEGER NOT NULL DEFAULT 1,
          payload TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL
        )`
      );
      await executeD1Query(
        `CREATE TABLE IF NOT EXISTS operator_credentials (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          role TEXT NOT NULL,
          modules TEXT NOT NULL,
          pin_salt TEXT NOT NULL,
          pin_hash TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      );
      await executeD1Query(
        `CREATE TABLE IF NOT EXISTS security_audit_logs (
          id TEXT PRIMARY KEY,
          event TEXT NOT NULL,
          actor TEXT,
          detail TEXT,
          created_at TEXT NOT NULL
        )`
      );
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export async function loadClinicSnapshot(): Promise<ClinicSnapshotRecord | null> {
  if (!isCloudflareConfigured()) return null;
  await ensureD1Schema();

  const { results } = await executeD1Query<{
    id: string;
    payload: string;
    updated_by: string | null;
    updated_at: string;
  }>('SELECT id, payload, updated_by, updated_at FROM clinic_snapshots WHERE id = ? LIMIT 1', ['primary']);

  const row = results[0];
  if (!row || !row.payload) return null;

  const parsed = JSON.parse(row.payload) as Record<string, unknown>;
  return {
    state: parsed,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by
  };
}

export async function saveClinicSnapshot(
  state: Record<string, unknown>,
  updatedBy: string
): Promise<{ updatedAt: string }> {
  await ensureD1Schema();
  const now = new Date().toISOString();
  const serialized = JSON.stringify(state);

  await executeD1Query(
    `INSERT INTO clinic_snapshots (id, schema_version, payload, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       schema_version = excluded.schema_version,
       payload = excluded.payload,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`,
    ['primary', 1, serialized, updatedBy.slice(0, 120), now]
  );

  return { updatedAt: now };
}

export async function countOperatorCredentials(): Promise<number> {
  if (!isCloudflareConfigured()) return 0;
  await ensureD1Schema();
  const { results } = await executeD1Query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM operator_credentials WHERE is_active = 1'
  );
  return Number(results[0]?.total || 0);
}

export async function listOperatorCredentials(): Promise<OperatorCredentialRecord[]> {
  if (!isCloudflareConfigured()) return [];
  await ensureD1Schema();

  const { results } = await executeD1Query<{
    id: string;
    name: string;
    role: string;
    modules: string;
    pin_salt: string;
    pin_hash: string;
    is_active: number;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT id, name, role, modules, pin_salt, pin_hash, is_active, created_at, updated_at FROM operator_credentials WHERE is_active = 1'
  );

  return results.map((row) => {
    let parsedModules: string[] = [];
    try {
      const m = JSON.parse(row.modules);
      if (Array.isArray(m)) parsedModules = m.map(String);
    } catch {
      parsedModules = [];
    }
    return {
      id: row.id,
      name: row.name,
      role: row.role,
      modules: parsedModules,
      pinSalt: row.pin_salt,
      pinHash: row.pin_hash,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  });
}

export async function upsertOperatorCredential(record: OperatorCredentialRecord): Promise<void> {
  await ensureD1Schema();
  await executeD1Query(
    `INSERT INTO operator_credentials (id, name, role, modules, pin_salt, pin_hash, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       role = excluded.role,
       modules = excluded.modules,
       pin_salt = excluded.pin_salt,
       pin_hash = excluded.pin_hash,
       is_active = excluded.is_active,
       updated_at = excluded.updated_at`,
    [
      record.id,
      record.name,
      record.role,
      JSON.stringify(record.modules),
      record.pinSalt,
      record.pinHash,
      record.isActive ? 1 : 0,
      record.createdAt,
      record.updatedAt
    ]
  );
}

export async function logSecurityAudit(event: string, actor: string, detail: string): Promise<void> {
  if (!isCloudflareConfigured()) return;
  try {
    await ensureD1Schema();
    const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await executeD1Query(
      'INSERT INTO security_audit_logs (id, event, actor, detail, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, event.slice(0, 80), actor.slice(0, 120), detail.slice(0, 400), new Date().toISOString()]
    );
  } catch (err) {
    console.warn('Audit log write skipped:', err instanceof Error ? err.message : String(err));
  }
}
