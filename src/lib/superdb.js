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

export const superdb = isSuperdbConfigured()
  ? createClient(superdbUrl, superdbAnonKey, {
      auth: { persistSession: false }
    })
  : null;
