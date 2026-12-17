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

function getSessionSecret(): string {
  const explicit = process.env['SESSION_SECRET'];
  if (explicit) return explicit;
  const seed = process.env['SQL_PASSWORD'] || process.env['SQL_ADMIN_PASSWORD'] || 'sttudio-local-dev-secret';
  return crypto.createHmac('sha256', seed).update('sttudio-access-code-v1').digest('hex');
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

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: Boolean(isHttps),
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: Boolean(isHttps),
    path: '/',
  });
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Acesso não autorizado. Informe seu código de acesso.' });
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
