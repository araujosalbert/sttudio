import { createHandler } from './_lib/handler.js';
import { executeOp } from './_lib/workspace.js';

// POST /api/op  { op: { type, args } }
export default createHandler('POST', async (sql, body) => {
  await executeOp(sql, body?.op);
  return { ok: true };
});
