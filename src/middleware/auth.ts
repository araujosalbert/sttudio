import type { NextFunction, Request, Response } from 'express';
import { validateSession as validateSessionToken } from '../server/store.ts';

export interface OperatorSessionPayload {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  modules: string[];
  exp: number;
}

export interface AuthRequest extends Request {
  operator?: OperatorSessionPayload;
}

const SESSION_COOKIE_NAME = 'sttudio_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionDetails(req: Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | null;
} {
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
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SEC}`,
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

export async function resolveOperatorSession(req: Request): Promise<OperatorSessionPayload | null> {
  const token = extractSessionToken(req);
  if (!token) return null;
  return validateSessionToken(token);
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
    res.status(403).json({
      error: 'Cabeçalho de validação ausente para requisição autenticada por cookie.',
    });
    return;
  }

  try {
    const session = await validateSessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Sessão expirada ou usuário bloqueado. Faça login novamente.' });
      return;
    }
    req.operator = session;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(500).json({ error: 'Erro interno ao verificar autorização no banco de dados.' });
  }
};
