import { createHandler } from './_lib/handler.js';
import { loadWorkspace } from './_lib/workspace.js';

// POST /api/workspace  { defaults: { clinicName, lgpdAcceptance, dentists, users, procedures, fixedCosts } }
export default createHandler('POST', async (sql, body) => {
  const defaults = body?.defaults ?? {};
  return loadWorkspace(sql, defaults);
});
