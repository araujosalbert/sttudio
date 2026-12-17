import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getActiveOperatorById } from '../db/workspace.ts';

export interface OperatorSessionPayload {
  userId: string;
  name: string;
  role: string;
  modules: string[];
  exp: number;
}

export interface AuthRequest extends Request {
  operator?: OperatorSessionPayload;
}

const SESSION_COOKIE_NAME = 'sttudio_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const EPHEMERAL_RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const explicit = process.env['SESSION_SECRET'];
  if (explicit && explicit.trim().length >= 16) return explicit.trim();
  return EPHEMERAL_RUNTIME_SECRET;
}

export function signOperatorSession(operator: {
  id: string;
  name: string;
  role: string;
  modules: string[];
}): string {
  const payload: OperatorSessionPayload = {
    userId: operator.id,
    name: operator.name,
    role: operator.role,
    modules: operator.modules,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOperatorSession(token: string): OperatorSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.', 2);
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as OperatorSessionPayload;
    if (!parsed?.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function extractSessionDetails(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: null, source: null };
}

export function extractSessionToken(req: Request): string | null {
  return extractSessionDetails(req).token;
}

function hasValidCsrfGuard(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const xrw = req.headers['x-requested-with'];
  if (typeof xrw === 'string' && xrw.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { token, source } = extractSessionDetails(req);
  if (!token) {
    res.status(401).json({ error: 'Acesso não autorizado. Informe seu código de acesso.' });
    return;
  }

  if (source === 'cookie' && !hasValidCsrfGuard(req)) {
    res.status(403).json({ error: 'Cabeçalho de validação ausente para requisição autenticada por cookie.' });
    return;
  }

  const session = verifyOperatorSession(token);
  if (!session) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Informe seu código de acesso.' });
    return;
  }

  try {
    const activeOp = await getActiveOperatorById(session.userId);
    if (!activeOp) {
      res.status(401).json({ error: 'Código de acesso bloqueado ou removido.' });
      return;
    }
    req.operator = {
      ...session,
      name: activeOp.name,
      role: activeOp.role,
      modules: activeOp.modules,
    };
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(500).json({ error: 'Erro interno ao verificar autorização.' });
  }
};
