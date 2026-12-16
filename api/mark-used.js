import { createHandler } from './_lib/handler.js';
import { markAccessCodeUsed } from './_lib/workspace.js';

export default createHandler('POST', async (sql, body) => {
  await markAccessCodeUsed(sql, body?.userId);
  return { ok: true };
});
