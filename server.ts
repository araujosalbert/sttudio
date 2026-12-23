import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  clearSessionCookie,
  extractSessionToken,
  requireAuth,
  resolveOperatorSession,
  setSessionCookie,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  checkNeedsInitialSetup,
  createSession,
  executeClinicOp,
  listClinicAuditLogs,
  loadClinicWorkspace,
  revokeSession,
  setupInitialAdmin,
  verifyAccessCodeLogin,
} from './src/server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', async (_req, res) => {
    try {
      const needsSetup = await checkNeedsInitialSetup();
      res.json({ ok: true, needsSetup });
    } catch (error) {
      console.error('Auth status check failed:', error);
      res.status(500).json({ ok: false, error: 'Não foi possível verificar o status de acesso.' });
    }
  });

  app.post('/api/auth/setup', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const accessCode = String(req.body?.accessCode || '').trim();
      if (!/^\d{4,16}$/.test(accessCode)) {
        res.status(400).json({
          ok: false,
          error: 'O código de acesso deve conter entre 4 e 16 dígitos numéricos.',
        });
        return;
      }

      const result = await setupInitialAdmin({ name, accessCode });
      if (!result.ok) {
        res.status(409).json({
          ok: false,
          error: 'O código de acesso do administrador já foi configurado.',
        });
        return;
      }

      const token = await createSession(result.operator);
      setSessionCookie(req, res, token);
      res.json({ ok: true, token, operator: result.operator });
    } catch (error) {
      console.error('Initial admin setup failed:', error);
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Não foi possível configurar o código de acesso.',
      });
    }
  });

  const loginAttempts = new Map<string, { count: number; resetAt: number }>();
  const LOGIN_WINDOW_MS = 15 * 60 * 1000;
  const LOGIN_MAX_FAILURES = 8;

  app.post('/api/auth/login', async (req, res) => {
    try {
      const clientKey = String(req.ip || req.socket?.remoteAddress || 'unknown');
      const now = Date.now();
      const entry = loginAttempts.get(clientKey);
      if (entry && entry.resetAt <= now) {
        loginAttempts.delete(clientKey);
      } else if (entry && entry.count >= LOGIN_MAX_FAILURES) {
        res.status(429).json({
          ok: false,
          error: 'Muitas tentativas incorretas. Aguarde alguns minutos e tente novamente.',
        });
        return;
      }

      const accessCode = String(req.body?.accessCode || '').trim();
      if (!accessCode) {
        res.status(400).json({ ok: false, error: 'Digite seu código de acesso.' });
        return;
      }

      const result = await verifyAccessCodeLogin(accessCode);
      if (!result.ok) {
        const current = loginAttempts.get(clientKey);
        if (!current || current.resetAt <= now) {
          loginAttempts.set(clientKey, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
        } else {
          current.count += 1;
        }
        if (result.reason === 'BLOCKED') {
          res.status(403).json({ ok: false, error: 'Este código de acesso está bloqueado.' });
          return;
        }
        res.status(401).json({ ok: false, error: 'Código de acesso inválido.' });
        return;
      }

      loginAttempts.delete(clientKey);
      const token = await createSession(result.operator);
      setSessionCookie(req, res, token);
      res.json({ ok: true, token, operator: result.operator });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ ok: false, error: 'Não foi possível validar o código de acesso.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const session = await resolveOperatorSession(req);
      if (!session) {
        res.status(401).json({ ok: false, operator: null });
        return;
      }
      res.json({
        ok: true,
        operator: {
          id: session.userId,
          name: session.name,
          email: session.email,
          role: session.role,
          modules: session.modules,
        },
      });
    } catch (error) {
      console.error('Session check error:', error);
      res.status(401).json({ ok: false, operator: null });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const token = extractSessionToken(req);
      if (token) {
        await revokeSession(token);
      }
    } catch {
      // Ignore revoke errors during logout
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/workspace', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const defaults = req.body?.defaults && typeof req.body.defaults === 'object' ? req.body.defaults : {};
      const workspace = await loadClinicWorkspace(defaults);
      res.json({ ok: true, workspace });
    } catch (error) {
      console.error('Workspace load error:', error);
      res.status(500).json({ ok: false, error: 'Não foi possível carregar os dados da clínica.' });
    }
  });

  const OP_MODULE_MAP: Record<string, string> = {
    saveWorkspaceClinicInfo: 'operations',
    saveClinicProfile: 'operations',
    saveWorkspaceLgpd: 'lgpd',
    createDentist: 'commissions',
    saveDentist: 'commissions',
    updateDentist: 'commissions',
    deleteDentist: 'commissions',
    createUser: 'users',
    saveUser: 'users',
    saveAccessCode: 'users',
    toggleAccessCodeActive: 'users',
    deleteUser: 'users',
    createProcedure: 'prices',
    updateProcedure: 'prices',
    deleteProcedure: 'prices',
    createPatient: 'patients',
    savePatient: 'patients',
    updatePatient: 'patients',
    deletePatient: 'patients',
    updatePatientOdontogram: 'patients',
    updatePatientCustomPrices: 'patients',
    updatePatientAnamnesis: 'patients',
    createEvolution: 'patients',
    updateEvolution: 'patients',
    updateEvolutionSignature: 'patients',
    deleteEvolution: 'patients',
    createBudget: 'patients',
    updateBudgetStatus: 'patients',
    updateBudgetSignature: 'patients',
    deleteBudget: 'patients',
    createAttachment: 'patients',
    deleteAttachment: 'patients',
    createAppointment: 'agenda',
    updateAppointment: 'agenda',
    updateAppointmentStatus: 'agenda',
    updateAppointmentTime: 'agenda',
    deleteAppointment: 'agenda',
    createTransaction: 'finance',
    createTransactionsBatch: 'finance',
    updateTransactionStatus: 'finance',
    deleteTransaction: 'finance',
    createFixedCost: 'finance',
    updateFixedCostAmount: 'finance',
    deleteFixedCost: 'finance',
    createPaidCommission: 'commissions',
    saveDocumentTemplate: 'operations',
    deleteDocumentTemplate: 'operations',
    createIssuedDocument: 'operations',
    deleteIssuedDocument: 'operations',
  };

  app.post('/api/op', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const op = req.body?.op;
      if (!op || typeof op.type !== 'string') {
        res.status(400).json({ ok: false, error: 'Operação inválida.' });
        return;
      }
      const requiredModule = OP_MODULE_MAP[op.type];
      if (!requiredModule) {
        res.status(400).json({ ok: false, error: 'Operação não suportada.' });
        return;
      }
      const isAdmin = String(req.operator?.role || '').includes('Administrador');
      const allowedModules = Array.isArray(req.operator?.modules) ? req.operator.modules : [];
      const hasTransactionAlt =
        (op.type === 'createTransaction' || op.type === 'createTransactionsBatch') &&
        (allowedModules.includes('patients') || allowedModules.includes('commissions'));
      if (!isAdmin && !allowedModules.includes(requiredModule) && !hasTransactionAlt) {
        res.status(403).json({ ok: false, error: 'Sem permissão para realizar esta ação.' });
        return;
      }

      const actor = {
        userId: req.operator?.userId || '',
        name: req.operator?.name || 'Operador',
        role: req.operator?.role || '',
      };
      await executeClinicOp(op, actor);
      res.json({ ok: true });
    } catch (error) {
      console.error('Operation error:', error);
      const message = error instanceof Error ? error.message : 'Não foi possível salvar a alteração.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  app.get('/api/audit-logs', requireAuth, async (req: AuthRequest, res: Response) => {
    const isAdmin = String(req.operator?.role || '').includes('Administrador');
    const canViewLgpd = isAdmin || Boolean(req.operator?.modules?.includes('lgpd'));
    if (!canViewLgpd) {
      res.status(403).json({ ok: false, error: 'Sem permissão para visualizar auditoria.' });
      return;
    }
    try {
      const logs = await listClinicAuditLogs(200);
      res.json({ ok: true, logs });
    } catch (error) {
      console.error('Audit logs error:', error);
      res.status(500).json({ ok: false, error: 'Não foi possível carregar os registros.' });
    }
  });

  app.all('/api/{*splat}', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Endpoint não encontrado.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    const message = err instanceof Error ? err.message : 'Erro interno no servidor.';
    res.status(500).json({ ok: false, error: message });
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

if (process.env['VERCEL'] !== '1') {
  createApp()
    .then((app) => {
      const port = Number(process.env['PORT'] || 3000);
      app.listen(port, '0.0.0.0', () => {
        console.log(`Server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
