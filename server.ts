import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  countOperatorCredentials,
  isCloudflareConfigured,
  listOperatorCredentials,
  loadClinicSnapshot,
  logSecurityAudit,
  saveClinicSnapshot,
  upsertOperatorCredential,
  type OperatorCredentialRecord
} from './server/cloudflareD1.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_STORE_DIR = path.join(__dirname, '.sttudio-local');
const LOCAL_CREDS_FILE = path.join(LOCAL_STORE_DIR, 'credentials.json');
const LOCAL_SNAPSHOT_FILE = path.join(LOCAL_STORE_DIR, 'clinic-snapshot.json');

const ALL_MODULES = [
  'dashboard',
  'agenda',
  'patients',
  'prices',
  'finance',
  'commissions',
  'users',
  'lgpd',
  'operations'
];

const SESSION_TTL_SECONDS = 8 * 60 * 60;

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 16) return configured;
  return EPHEMERAL_SESSION_SECRET;
}

interface SessionUser {
  id: string;
  name: string;
  role: string;
  modules: string[];
}

interface SessionClaims extends SessionUser {
  sub: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  sessionUser?: SessionClaims;
}

function sha256Equal(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPin(pin: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPinHash(pin: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signSessionToken(user: SessionUser): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: SessionClaims = {
    ...user,
    sub: user.id,
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(authHeader: string | undefined): SessionClaims | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionClaims;
    const now = Math.floor(Date.now() / 1000);
    if (!claims || typeof claims.exp !== 'number' || claims.exp <= now) return null;
    if (!claims.id || !claims.name || !Array.isArray(claims.modules)) return null;
    return claims;
  } catch {
    return null;
  }
}

async function readLocalCredentials(): Promise<OperatorCredentialRecord[]> {
  try {
    const raw = await fs.readFile(LOCAL_CREDS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalCredentials(records: OperatorCredentialRecord[]): Promise<void> {
  await fs.mkdir(LOCAL_STORE_DIR, { recursive: true });
  await fs.writeFile(LOCAL_CREDS_FILE, JSON.stringify(records, null, 2), { encoding: 'utf8', mode: 0o600 });
}

async function readLocalSnapshot(): Promise<{
  state: Record<string, unknown>;
  updatedAt: string;
  updatedBy: string | null;
} | null> {
  try {
    const raw = await fs.readFile(LOCAL_SNAPSHOT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.state === 'object' && parsed.state !== null) {
      return {
        state: parsed.state,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : null
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function writeLocalSnapshot(state: Record<string, unknown>, updatedBy: string): Promise<{ updatedAt: string }> {
  const updatedAt = new Date().toISOString();
  await fs.mkdir(LOCAL_STORE_DIR, { recursive: true });
  await fs.writeFile(
    LOCAL_SNAPSHOT_FILE,
    JSON.stringify({ state, updatedAt, updatedBy }, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );
  return { updatedAt };
}

function isOriginAllowed(origin: string, req: Request): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const configuredOrigins = [
    process.env.APP_URL || '',
    ...(process.env.CLOUDFLARE_ALLOWED_ORIGINS || '').split(',')
  ]
    .map((item) => item.trim())
    .filter(Boolean);

  if (configuredOrigins.includes(origin)) return true;

  const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  if (forwardedHost && origin === `${forwardedProto}://${forwardedHost}`) {
    return true;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'https:') {
    if (
      hostname.endsWith('.run.app') ||
      hostname.endsWith('.pages.dev') ||
      hostname.endsWith('.workers.dev')
    ) {
      return true;
    }
  }

  if (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (hostname === 'localhost' || hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

const failedLoginBuckets = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = failedLoginBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    return true;
  }
  return bucket.count < 12;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const bucket = failedLoginBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    failedLoginBuckets.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  bucket.count += 1;
}

function clearLoginFailures(ip: string): void {
  failedLoginBuckets.delete(ip);
}

function sanitizeClinicState(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;

  const arrayKeys = [
    'procedures',
    'patients',
    'appointments',
    'transactions',
    'dentists',
    'fixedCosts',
    'users'
  ];

  for (const key of arrayKeys) {
    if (key in input && !Array.isArray(input[key])) {
      return null;
    }
  }

  if ('paidCommissions' in input && (typeof input.paidCommissions !== 'object' || input.paidCommissions === null || Array.isArray(input.paidCommissions))) {
    return null;
  }

  const sanitizedUsers = Array.isArray(input.users)
    ? input.users.map((entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
        const { code: _omitCode, pin: _omitPin, password: _omitPassword, ...safeUser } = entry as Record<string, unknown>;
        return safeUser;
      })
    : undefined;

  const clean: Record<string, unknown> = {
    procedures: input.procedures ?? [],
    patients: input.patients ?? [],
    appointments: input.appointments ?? [],
    transactions: input.transactions ?? [],
    dentists: input.dentists ?? [],
    fixedCosts: input.fixedCosts ?? [],
    paidCommissions: input.paidCommissions ?? {},
    users: sanitizedUsers ?? []
  };

  return clean;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const claims = verifySessionToken(req.headers.authorization);
  if (!claims) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  req.sessionUser = claims;
  next();
}

async function getStoredCredentials(): Promise<OperatorCredentialRecord[]> {
  if (isCloudflareConfigured()) {
    return listOperatorCredentials();
  }
  return readLocalCredentials();
}

async function saveStoredCredential(record: OperatorCredentialRecord): Promise<void> {
  if (isCloudflareConfigured()) {
    await upsertOperatorCredential(record);
    return;
  }
  const existing = await readLocalCredentials();
  const idx = existing.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    existing[idx] = record;
  } else {
    existing.push(record);
  }
  await writeLocalCredentials(existing);
}

async function hasAnyInitializedCredential(): Promise<boolean> {
  if ((process.env.ADMIN_ACCESS_PIN || '').trim().length >= 4) return true;
  if ((process.env.DENTIST_ACCESS_PIN || '').trim().length >= 4) return true;
  if (isCloudflareConfigured()) {
    try {
      const total = await countOperatorCredentials();
      return total > 0;
    } catch {
      return true;
    }
  }
  const local = await readLocalCredentials();
  return local.some((c) => c.isActive);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');

    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(origin, req)) {
        res.status(403).json({ error: 'Origem não autorizada para esta API.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use('/api', express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'sttudio-sorriso-api' });
  });

  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    try {
      const initialized = await hasAnyInitializedCredential();
      res.json({ initialized });
    } catch {
      res.json({ initialized: true });
    }
  });

  app.get('/api/auth/session', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.sessionUser!;
    res.json({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        modules: user.modules
      }
    });
  });

  app.post('/api/auth/session', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      res.status(429).json({ error: 'Muitas tentativas de acesso. Aguarde alguns minutos.' });
      return;
    }

    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (rawPin.length < 4 || rawPin.length > 32) {
      recordFailedLogin(clientIp);
      res.status(400).json({ error: 'Informe um código de acesso válido (mínimo 4 caracteres).' });
      return;
    }

    try {
      const adminPin = (process.env.ADMIN_ACCESS_PIN || '').trim();
      const dentistPin = (process.env.DENTIST_ACCESS_PIN || '').trim();

      let matchedUser: SessionUser | null = null;

      if (adminPin.length >= 4 && sha256Equal(rawPin, adminPin)) {
        matchedUser = {
          id: 'op-admin',
          name: 'Administrador',
          role: 'Administrador Geral',
          modules: ALL_MODULES
        };
      } else if (dentistPin.length >= 4 && sha256Equal(rawPin, dentistPin)) {
        matchedUser = {
          id: 'op-dentist',
          name: 'Dra. Paloma Sousa Barreto',
          role: 'Cirurgiã-Dentista • CRO-BA 17.382 (Principal)',
          modules: ALL_MODULES
        };
      } else {
        const stored = await getStoredCredentials();
        const found = stored.find(
          (cred) => cred.isActive && verifyPinHash(rawPin, cred.pinSalt, cred.pinHash)
        );
        if (found) {
          matchedUser = {
            id: found.id,
            name: found.name,
            role: found.role,
            modules: found.modules.length > 0 ? found.modules : ['dashboard', 'agenda', 'patients']
          };
        } else if (!adminPin && !dentistPin && stored.length === 0) {
          const now = new Date().toISOString();
          const { salt, hash } = hashPin(rawPin);
          const initialCred: OperatorCredentialRecord = {
            id: 'op-admin-initial',
            name: 'Administrador',
            role: 'Administrador Geral',
            modules: ALL_MODULES,
            pinSalt: salt,
            pinHash: hash,
            isActive: true,
            createdAt: now,
            updatedAt: now
          };
          await saveStoredCredential(initialCred);
          matchedUser = {
            id: initialCred.id,
            name: initialCred.name,
            role: initialCred.role,
            modules: initialCred.modules
          };
          await logSecurityAudit('INITIAL_ADMIN_CREDENTIAL_CLAIMED', initialCred.name, 'Primeiro acesso configurado');
        }
      }

      if (!matchedUser) {
        recordFailedLogin(clientIp);
        await logSecurityAudit('AUTH_LOGIN_FAILED', 'anonymous', 'Código de acesso inválido');
        res.status(401).json({ error: 'Código de acesso não reconhecido. Verifique e tente novamente.' });
        return;
      }

      clearLoginFailures(clientIp);
      const token = signSessionToken(matchedUser);
      await logSecurityAudit('AUTH_LOGIN_SUCCESS', matchedUser.name, matchedUser.role);
      res.json({ token, user: matchedUser });
    } catch (err) {
      console.error('Authentication error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Não foi possível validar o acesso no servidor.' });
    }
  });

  app.post('/api/operator-credentials', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const actor = req.sessionUser!;
    if (!actor.modules.includes('users')) {
      res.status(403).json({ error: 'Permissão insuficiente para gerenciar acessos.' });
      return;
    }

    const id = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim().slice(0, 80) : `op-${Date.now()}`;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 120) : 'Operador';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const modules = Array.isArray(req.body?.modules)
      ? req.body.modules.map(String).filter((m: string) => ALL_MODULES.includes(m))
      : ['dashboard', 'agenda', 'patients'];

    if (!name || pin.length < 4 || pin.length > 32) {
      res.status(400).json({ error: 'Informe nome e código pessoal com 4 a 32 caracteres.' });
      return;
    }

    try {
      const now = new Date().toISOString();
      const { salt, hash } = hashPin(pin);
      await saveStoredCredential({
        id,
        name,
        role,
        modules: modules.length > 0 ? modules : ['dashboard', 'agenda', 'patients'],
        pinSalt: salt,
        pinHash: hash,
        isActive: true,
        createdAt: now,
        updatedAt: now
      });
      await logSecurityAudit('OPERATOR_CREDENTIAL_SAVED', actor.name, `Operador atualizado: ${name}`);
      res.json({ ok: true, id });
    } catch (err) {
      console.error('Credential save error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Falha ao salvar credencial no banco.' });
    }
  });

  app.get('/api/clinic-state', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      if (isCloudflareConfigured()) {
        const snapshot = await loadClinicSnapshot();
        res.json({
          state: snapshot?.state ?? null,
          updatedAt: snapshot?.updatedAt ?? null,
          updatedBy: snapshot?.updatedBy ?? null,
          persisted: Boolean(snapshot)
        });
        return;
      }

      const local = await readLocalSnapshot();
      res.json({
        state: local?.state ?? null,
        updatedAt: local?.updatedAt ?? null,
        updatedBy: local?.updatedBy ?? null,
        persisted: Boolean(local)
      });
    } catch (err) {
      console.error('Failed to load clinic state:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Não foi possível carregar os dados clínicos do servidor.' });
    }
  });

  app.put('/api/clinic-state', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cleanState = sanitizeClinicState(req.body?.state);
    if (!cleanState) {
      res.status(400).json({ error: 'Estrutura de dados clínicos inválida.' });
      return;
    }

    const actor = req.sessionUser!;
    try {
      if (isCloudflareConfigured()) {
        const saved = await saveClinicSnapshot(cleanState, actor.name);
        res.json({ ok: true, updatedAt: saved.updatedAt });
        return;
      }

      const saved = await writeLocalSnapshot(cleanState, actor.name);
      res.json({ ok: true, updatedAt: saved.updatedAt });
    } catch (err) {
      console.error('Failed to save clinic state:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Não foi possível sincronizar os dados clínicos.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Sttudio Sorriso server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
