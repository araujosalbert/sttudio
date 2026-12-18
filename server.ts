import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  authenticateByAccessCode,
  createOperatorSession,
  executeOp,
  listAuditLogs,
  loadWorkspace,
  markAccessCodeUsed,
  revokeSessionToken,
} from './src/db/workspace.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  requireAuth,
  resolveOperatorSession,
  setSessionCookie,
  type AuthRequest,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OP_REQUIRED_MODULE: Record<string, string> = {
  saveWorkspaceClinicInfo: 'operations',
  saveClinicProfile: 'operations',
  saveWorkspaceLgpd: 'lgpd',
  createDentist: 'commissions',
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
  updatePatient: 'patients',
  deletePatient: 'patients',
  updatePatientOdontogram: 'patients',
  updatePatientCustomPrices: 'patients',
  updatePatientAnamnesis: 'patients',
  updatePatientLastVisit: 'patients',
  createEvolution: 'patients',
  updateEvolution: 'patients',
  deleteEvolution: 'patients',
  updateEvolutionSignature: 'patients',
  createBudget: 'patients',
  updateBudget: 'patients',
  deleteBudget: 'patients',
  updateBudgetStatus: 'patients',
  updateBudgetSignature: 'patients',
  createAttachment: 'patients',
  deleteAttachment: 'patients',
  createAppointment: 'agenda',
  updateAppointment: 'agenda',
  updateAppointmentStatus: 'agenda',
  updateAppointmentTime: 'agenda',
  deleteAppointment: 'agenda',
  createTransaction: 'finance',
  createTransactionsBatch: 'finance',
  updateTransaction: 'finance',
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

export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute(sql`SELECT 1`);
      res.json({ ok: true });
    } catch (error) {
      console.error('Healthcheck DB error:', error);
      res.status(500).json({ ok: false, error: 'Banco de dados indisponível.' });
    }
  });

  // Access-code login (PostgreSQL clinic_users + persistent clinic_sessions)
  const handleAccessCodeLogin = async (req: Request, res: Response) => {
    try {
      const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';
      if (!/^\d{4,16}$/.test(accessCode)) {
        res.status(400).json({ ok: false, error: 'Informe um código numérico válido.' });
        return;
      }

      const authResult = await authenticateByAccessCode(accessCode);
      if (!authResult.ok) {
        if (authResult.reason === 'BLOCKED') {
          res.status(403).json({ ok: false, error: 'Este usuário está bloqueado pelo administrador.' });
          return;
        }
        res.status(401).json({ ok: false, error: 'Código de acesso incorreto.' });
        return;
      }

      const sessionToken = await createOperatorSession(authResult.operator.id);
      setSessionCookie(req, res, sessionToken);
      res.json({
        ok: true,
        operator: {
          id: authResult.operator.id,
          name: authResult.operator.name,
          email: authResult.operator.email,
          role: authResult.operator.role,
          modules: authResult.operator.modules,
        },
        sessionToken,
      });
    } catch (error) {
      console.error('Access-code login error:', error);
      const message = error instanceof Error ? error.message : 'Erro interno ao validar o código.';
      res.status(500).json({ ok: false, error: message });
    }
  };

  app.post('/api/auth/login', handleAccessCodeLogin);

  const handleSessionCheck = async (req: Request, res: Response) => {
    try {
      const session = await resolveOperatorSession(req);
      if (!session) {
        res.status(401).json({ authenticated: false });
        return;
      }
      res.json({
        authenticated: true,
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
      res.status(500).json({ authenticated: false, error: 'Erro ao verificar sessão.' });
    }
  };

  app.get('/api/auth/session', handleSessionCheck);
  app.get('/api/auth/me', handleSessionCheck);

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const token = extractSessionToken(req);
      if (token) {
        await revokeSessionToken(token);
      }
    } catch (error) {
      console.warn('Session revocation warning:', error);
    } finally {
      clearSessionCookie(req, res);
      res.json({ ok: true });
    }
  });

  // Protected workspace routes
  app.post('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const defaults = req.body?.defaults ?? {};
      const workspace = await loadWorkspace(defaults);
      res.json(workspace);
    } catch (error) {
      console.error('Workspace load error:', error);
      const message = error instanceof Error ? error.message : 'Erro ao carregar workspace.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/audit-logs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const allowedModules = req.operator?.modules || [];
      if (!allowedModules.includes('lgpd')) {
        res.status(403).json({
          error: 'Seu usuário não tem permissão para consultar a auditoria.',
        });
        return;
      }
      const logs = await listAuditLogs(200);
      res.json({ auditLogs: logs });
    } catch (error) {
      console.error('Audit logs load error:', error);
      const message = error instanceof Error ? error.message : 'Erro ao carregar auditoria.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/op', requireAuth, async (req: AuthRequest, res) => {
    try {
      const op = req.body?.op;
      if (!op || typeof op.type !== 'string') {
        res.status(400).json({ error: 'Operação inválida.' });
        return;
      }

      const requiredModule = OP_REQUIRED_MODULE[op.type];
      const allowedModules = req.operator?.modules || [];
      if (requiredModule && !allowedModules.includes(requiredModule)) {
        const isBudgetIncome = op.type === 'createTransaction' && allowedModules.includes('patients');
        const isCommissionExpense =
          op.type === 'createTransaction' && allowedModules.includes('commissions');
        if (!isBudgetIncome && !isCommissionExpense) {
          res.status(403).json({
            error: 'Seu usuário não tem permissão para esta operação.',
          });
          return;
        }
      }

      await executeOp(op, req.operator);
      res.json({ ok: true });
    } catch (error) {
      console.error('Operation error:', error);
      const message = error instanceof Error ? error.message : 'Erro ao executar operação.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/mark-used', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId =
        req.operator?.userId || (typeof req.body?.userId === 'string' ? req.body.userId : '');
      await markAccessCodeUsed(userId);
      res.json({ ok: true });
    } catch (error) {
      console.error('Mark used error:', error);
      const message = error instanceof Error ? error.message : 'Erro ao registrar acesso.';
      res.status(500).json({ error: message });
    }
  });

  // Always return structured JSON for unknown or errored /api/* requests
  app.all('/api/{*splat}', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Endpoint da API não encontrado.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    const message = err instanceof Error ? err.message : 'Erro interno na API.';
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

// Local development keeps the Express/Vite server; Vercel imports createApp()
// and runs the same application as a serverless function.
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
