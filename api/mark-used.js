import { createHandler } from './_lib/handler.js';
import { markAccessCodeUsed } from './_lib/workspace.js';

// POST /api/mark-used  { userId }
export default createHandler('POST', async (sql, body) => {
  await markAccessCodeUsed(sql, body?.userId);
  return { ok: true };
});
