import { createClient } from '@supabase/supabase-js';

export const CLINIC_ID = 'sttudio';
export const CLINIC_OWNER_EMAIL = 'sttudiosorriso@gmail.com';

const superdbUrl = (
  import.meta.env.VITE_SUPERDB_URL ||
  import.meta.env.VITE_SUPABASE_URL ||
  ''
).trim();

const superdbAnonKey = (
  import.meta.env.VITE_SUPERDB_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const isSuperdbConfigured = () =>
  Boolean(
    superdbUrl &&
      superdbAnonKey &&
      superdbUrl.startsWith('http') &&
      !superdbUrl.includes('seu-projeto')
  );

// Fail the request on PostgREST errors. supabase-js otherwise returns many
// database errors as { error } values; the workspace sync queue relies on
// rejected promises so it can retain and retry failed writes.
const checkedFetch = async (...args) => {
  const response = await fetch(...args);
  if (!response.ok) {
    const payload = await response.clone().json().catch(() => null);
    const message = payload?.message || payload?.error_description || payload?.hint ||
      `SuperDB respondeu HTTP ${response.status}`;
    throw new Error(message);
  }
  return response;
};

export const superdb = isSuperdbConfigured()
  ? createClient(superdbUrl, superdbAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      },
      global: { fetch: checkedFetch }
    })
  : null;
