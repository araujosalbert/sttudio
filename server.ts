import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  authenticateByAccessCode,
  executeOp,
  listAuditLogs,
  loadWorkspace,
  markAccessCodeUsed,
} from './src/db/workspace.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  requireAuth,
  setSessionCookie,
  signOperatorSession,
  verifyOperatorSession,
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

async function startServer() {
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

  // Access-code login (only login method)
  app.post('/api/auth/login', async (req, res) => {
    try {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      if (!code) {
        res.status(400).json({ error: 'Digite sua senha ou código de acesso.' });
        return;
      }

      const authResult = await authenticateByAccessCode(code);
      if (!authResult.ok) {
        if (authResult.reason === 'BLOCKED') {
          res.status(403).json({ error: 'Este código de acesso está bloqueado pelo administrador.' });
          return;
        }
        res.status(401).json({ error: 'Senha ou código de acesso não reconhecido.' });
        return;
      }

      const token = signOperatorSession(authResult.operator);
      setSessionCookie(req, res, token);
      res.json({
        operator: {
          ...authResult.operator,
          code,
        },
        sessionToken: token,
      });
    } catch (error) {
      console.error('Login error:', error);
      const message = error instanceof Error ? error.message : 'Erro interno ao autenticar.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractSessionToken(req);
    const session = token ? verifyOperatorSession(token) : null;
    if (!session) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      operator: {
        id: session.userId,
        name: session.name,
        role: session.role,
        modules: session.modules,
      },
    });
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
        res.status(403).json({ error: 'Seu código de acesso não tem permissão para consultar a auditoria.' });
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
        // Allow patient budget payment to also post income transaction when user has patients access,
        // and allow commission payment to post expense transaction when user has commissions access.
        const isBudgetIncome = op.type === 'createTransaction' && allowedModules.includes('patients');
        const isCommissionExpense = op.type === 'createTransaction' && allowedModules.includes('commissions');
        if (!isBudgetIncome && !isCommissionExpense) {
          res.status(403).json({ error: 'Seu código de acesso não tem permissão para esta operação.' });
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
      const userId = req.operator?.userId || (typeof req.body?.userId === 'string' ? req.body.userId : '');
      await markAccessCodeUsed(userId);
      res.json({ ok: true });
    } catch (error) {
      console.error('Mark used error:', error);
      const message = error instanceof Error ? error.message : 'Erro ao registrar acesso.';
      res.status(500).json({ error: message });
    }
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

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
