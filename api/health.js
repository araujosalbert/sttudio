import { createHandler } from './_lib/handler.js';
import { healthCheck } from './_lib/workspace.js';

export default createHandler('GET', async (sql) => {
  return healthCheck(sql);
});
