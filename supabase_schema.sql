-- ============================================================================
-- STTUDIO SORRISO — SCHEMA PARA O SQL EDITOR DO SUPABASE (POSTGRESQL)
-- Copie todo este script, cole no SQL Editor do Supabase e clique em RUN.
--
-- Compatível com o schema Drizzle em src/db/schema.ts (17 tabelas).
-- O sistema acessa o banco SOMENTE pelo servidor (DATABASE_URL), então a RLS
-- fica habilitada sem políticas públicas (anon/authenticated não acessam).
-- ============================================================================

-- 1. Função automática para atualizar updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Contas autenticadas (mapeamento de UID)
CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabela raiz da clínica (configurações gerais & LGPD)
CREATE TABLE IF NOT EXISTS public.clinics (
  id TEXT PRIMARY KEY,
  clinic_name TEXT NOT NULL DEFAULT 'Sttudio Sorriso',
  clinic_subtitle TEXT NOT NULL DEFAULT 'Odontologia Especializada',
  clinic_email TEXT NOT NULL DEFAULT 'sttudiosorriso@gmail.com',
  clinic_phone TEXT NOT NULL DEFAULT '(11) 91716-7731',
  clinic_address TEXT NOT NULL DEFAULT 'R. Dr. Zuquim, 449 - Sala 09 · Santana · São Paulo - SP',
  clinic_city_state TEXT NOT NULL DEFAULT 'São Paulo - SP',
  clinic_instagram TEXT NOT NULL DEFAULT '@sttudiosorriso',
  principal_dentist_name TEXT NOT NULL DEFAULT 'Dra. Paloma Sousa Barreto',
  principal_dentist_cro TEXT NOT NULL DEFAULT 'CROSP 123614',
  owner_uid TEXT REFERENCES public.users(uid) ON DELETE SET NULL,
  lgpd_acceptance JSONB NOT NULL DEFAULT '{"accepted":false,"acceptedAt":null,"acceptedBy":null,"version":"v1.0.0"}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Profissionais / Dentistas
CREATE TABLE IF NOT EXISTS public.dentists (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cro TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  color TEXT NOT NULL DEFAULT 'wine',
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 40.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Usuários da clínica & credenciais (e-mail + senha)
CREATE TABLE IF NOT EXISTS public.clinic_users (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Operador',
  modules JSONB NOT NULL DEFAULT '["dashboard"]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Procedimentos e preços padrão
CREATE TABLE IF NOT EXISTS public.procedures (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  duration INTEGER NOT NULL DEFAULT 30,
  price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Pacientes & prontuário base
CREATE TABLE IF NOT EXISTS public.patients (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cpf TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  alerts JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_visit TEXT NOT NULL DEFAULT '',
  next_return TEXT NOT NULL DEFAULT '',
  custom_prices JSONB NOT NULL DEFAULT '{}'::jsonb,
  anamnesis JSONB NOT NULL DEFAULT '{}'::jsonb,
  odontogram JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Evoluções clínicas do paciente
CREATE TABLE IF NOT EXISTS public.patient_evolutions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  dentist TEXT NOT NULL DEFAULT '',
  procedure TEXT NOT NULL,
  charged_value NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT,
  signed_at TEXT,
  signed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Orçamentos / planos de tratamento
CREATE TABLE IF NOT EXISTS public.patient_budgets (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Em Aberto',
  discount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  closed_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  authorization_signature_url TEXT,
  authorized_at TEXT,
  authorized_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Anexos e radiografias do paciente
CREATE TABLE IF NOT EXISTS public.patient_attachments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Radiografia',
  date TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'image/png',
  url TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Agenda de consultas
CREATE TABLE IF NOT EXISTS public.appointments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  patient_id TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  procedure_id TEXT NOT NULL DEFAULT '',
  procedure_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Agendado',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Movimentações financeiras
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  month_key TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  type TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'Pago',
  method TEXT NOT NULL DEFAULT 'PIX',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Custos fixos mensais
CREATE TABLE IF NOT EXISTS public.fixed_costs (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Comissões pagas
CREATE TABLE IF NOT EXISTS public.paid_commissions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  dentist_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  paid_at TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Modelos de documentos (papel timbrado)
CREATE TABLE IF NOT EXISTS public.document_templates (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Personalizado',
  doc_title TEXT NOT NULL DEFAULT '',
  include_patient_sig BOOLEAN NOT NULL DEFAULT FALSE,
  include_dentist_line BOOLEAN NOT NULL DEFAULT TRUE,
  body_html TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Histórico de documentos emitidos
CREATE TABLE IF NOT EXISTS public.issued_documents (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL DEFAULT '',
  patient_name TEXT NOT NULL,
  patient_cpf TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Documento',
  doc_title TEXT NOT NULL,
  dentist_name TEXT NOT NULL DEFAULT '',
  dentist_cro TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  plain_text TEXT NOT NULL DEFAULT '',
  include_patient_sig BOOLEAN NOT NULL DEFAULT FALSE,
  include_dentist_line BOOLEAN NOT NULL DEFAULT TRUE,
  issued_by_user_id TEXT NOT NULL DEFAULT '',
  issued_by_name TEXT NOT NULL DEFAULT '',
  issued_at TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Logs de auditoria
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL DEFAULT '',
  user_name TEXT NOT NULL DEFAULT '',
  user_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Sessões persistentes de usuários
CREATE TABLE IF NOT EXISTS public.clinic_sessions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL DEFAULT 'sttudio' REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.clinic_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Índices
CREATE INDEX IF NOT EXISTS idx_dentists_clinic ON public.dentists (clinic_id);
CREATE INDEX IF NOT EXISTS idx_clinic_users_clinic_code ON public.clinic_users (clinic_id, code);
CREATE INDEX IF NOT EXISTS idx_clinic_users_clinic_email ON public.clinic_users (clinic_id, email);
CREATE INDEX IF NOT EXISTS idx_procedures_clinic ON public.procedures (clinic_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic ON public.patients (clinic_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic_cpf ON public.patients (clinic_id, cpf);
CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON public.patient_evolutions (patient_id);
CREATE INDEX IF NOT EXISTS idx_budgets_patient ON public.patient_budgets (patient_id);
CREATE INDEX IF NOT EXISTS idx_attachments_patient ON public.patient_attachments (patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON public.appointments (clinic_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_clinic_month ON public.transactions (clinic_id, month_key);
CREATE INDEX IF NOT EXISTS idx_fixed_costs_clinic ON public.fixed_costs (clinic_id);
CREATE INDEX IF NOT EXISTS idx_paid_commissions_clinic ON public.paid_commissions (clinic_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_clinic ON public.document_templates (clinic_id);
CREATE INDEX IF NOT EXISTS idx_issued_documents_clinic ON public.issued_documents (clinic_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_clinic_created ON public.audit_logs (clinic_id, created_at);
CREATE INDEX IF NOT EXISTS idx_clinic_sessions_token_hash ON public.clinic_sessions (token_hash);
CREATE INDEX IF NOT EXISTS idx_clinic_sessions_user ON public.clinic_sessions (user_id);

-- 20. Triggers de updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'clinics',
    'dentists',
    'clinic_users',
    'procedures',
    'patients',
    'patient_evolutions',
    'patient_budgets',
    'patient_attachments',
    'appointments',
    'transactions',
    'fixed_costs',
    'paid_commissions',
    'document_templates',
    'issued_documents'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END
$$;

-- 21. Row Level Security
-- O app acessa via servidor (role postgres/owner, que ignora RLS).
-- Sem políticas públicas: anon/authenticated não conseguem ler/escrever via API Supabase.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'clinics',
    'dentists',
    'clinic_users',
    'procedures',
    'patients',
    'patient_evolutions',
    'patient_budgets',
    'patient_attachments',
    'appointments',
    'transactions',
    'fixed_costs',
    'paid_commissions',
    'document_templates',
    'issued_documents',
    'audit_logs',
    'clinic_sessions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END
$$;

-- 22. Dados iniciais da clínica Sttudio Sorriso e usuários (códigos 6945 e 5665)
INSERT INTO public.clinics (id, clinic_name, clinic_email)
VALUES ('sttudio', 'Sttudio Sorriso', 'sttudiosorriso@gmail.com')
ON CONFLICT (id) DO NOTHING;

-- Usuários padrão com os códigos de acesso 6945 e 5665
INSERT INTO public.clinic_users (id, clinic_id, name, email, code, password_hash, role, modules, active)
VALUES 
  ('usr-1', 'sttudio', 'Dra. Paloma Sousa Barreto', 'sttudiosorriso@gmail.com', '6945', 'scrypt$16bytes$mockhash', 'Administrador', '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb, TRUE),
  ('usr-2', 'sttudio', 'Equipe Sttudio', 'equipe@sttudiosorriso.com', '5665', 'scrypt$16bytes$mockhash', 'Operador', '["dashboard","agenda","patients","prices","finance","commissions"]'::jsonb, TRUE)
ON CONFLICT (id) DO NOTHING;
