-- ============================================================================
-- STTUDIO SORRISO — SCRIPT PARA O SQL EDITOR DO SUPABASE (POSTGRESQL)
-- Copie todo este script, cole no SQL Editor do Supabase e clique em RUN.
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

-- 2. Tabela raiz da clínica (configurações gerais & LGPD)
CREATE TABLE IF NOT EXISTS public.clinics (
  id TEXT PRIMARY KEY,
  clinic_name TEXT NOT NULL DEFAULT 'Sttudio Sorriso',
  clinic_email TEXT NOT NULL DEFAULT 'sttudiosorriso@gmail.com',
  lgpd_acceptance JSONB NOT NULL DEFAULT '{"accepted":false,"acceptedAt":null,"acceptedBy":null,"version":"v1.0.0"}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Profissionais / Dentistas
CREATE TABLE IF NOT EXISTS public.dentists (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  name TEXT NOT NULL,
  cro TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  color TEXT NOT NULL DEFAULT 'wine',
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 40.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Usuários & Códigos de Acesso
CREATE TABLE IF NOT EXISTS public.clinic_users (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Operador',
  modules JSONB NOT NULL DEFAULT '["dashboard"]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela de Procedimentos e Preços Padrão
CREATE TABLE IF NOT EXISTS public.procedures (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  duration INTEGER NOT NULL DEFAULT 30 CHECK (duration >= 5 AND duration <= 600),
  price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Pacientes & Prontuário Base
CREATE TABLE IF NOT EXISTS public.patients (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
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

-- 7. Evoluções Clínicas do Paciente
CREATE TABLE IF NOT EXISTS public.patient_evolutions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  dentist TEXT NOT NULL DEFAULT '',
  procedure TEXT NOT NULL,
  charged_value NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (charged_value >= 0),
  notes TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT,
  signed_at TEXT,
  signed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Orçamentos / Planos de Tratamento
CREATE TABLE IF NOT EXISTS public.patient_budgets (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Em Aberto' CHECK (status IN ('Em Aberto', 'Fechado', 'Recusado')),
  discount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (discount >= 0),
  closed_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (closed_amount >= 0),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  authorization_signature_url TEXT,
  authorized_at TEXT,
  authorized_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Anexos e Radiografias do Paciente
CREATE TABLE IF NOT EXISTS public.patient_attachments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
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

-- 10. Agenda de Consultas
CREATE TABLE IF NOT EXISTS public.appointments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45 CHECK (duration >= 5 AND duration <= 600),
  patient_id TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  dentist_id TEXT NOT NULL DEFAULT '',
  procedure_id TEXT NOT NULL DEFAULT '',
  procedure_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Agendado' CHECK (status IN ('Agendado', 'Confirmado', 'Em Atendimento', 'Concluído', 'Faltou')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Movimentações Financeiras
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  date TEXT NOT NULL,
  month_key TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  status TEXT NOT NULL DEFAULT 'Pago' CHECK (status IN ('Pago', 'Pendente')),
  method TEXT NOT NULL DEFAULT 'PIX',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Custos Fixos Mensais
CREATE TABLE IF NOT EXISTS public.fixed_costs (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Comissões Pagas
CREATE TABLE IF NOT EXISTS public.paid_commissions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  dentist_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  paid_at TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Modelos de Documentos (Papel Timbrado)
CREATE TABLE IF NOT EXISTS public.document_templates (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE DEFAULT 'sttudio-sorriso',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Personalizado',
  doc_title TEXT NOT NULL DEFAULT '',
  include_patient_sig BOOLEAN NOT NULL DEFAULT FALSE,
  include_dentist_line BOOLEAN NOT NULL DEFAULT TRUE,
  body_html TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Índices para consultas rápidas
CREATE INDEX IF NOT EXISTS idx_dentists_clinic ON public.dentists (clinic_id);
CREATE INDEX IF NOT EXISTS idx_clinic_users_clinic_code ON public.clinic_users (clinic_id, code);
CREATE INDEX IF NOT EXISTS idx_procedures_clinic ON public.procedures (clinic_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic ON public.patients (clinic_id);
CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON public.patient_evolutions (patient_id);
CREATE INDEX IF NOT EXISTS idx_budgets_patient ON public.patient_budgets (patient_id);
CREATE INDEX IF NOT EXISTS idx_attachments_patient ON public.patient_attachments (patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON public.appointments (clinic_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_clinic_month ON public.transactions (clinic_id, month_key);
CREATE INDEX IF NOT EXISTS idx_fixed_costs_clinic ON public.fixed_costs (clinic_id);
CREATE INDEX IF NOT EXISTS idx_paid_commissions_clinic ON public.paid_commissions (clinic_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_clinic ON public.document_templates (clinic_id);

-- 16. Triggers de updated_at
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
    'document_templates'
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

-- 17. Row Level Security (RLS)
-- Mantém RLS ativo para acesso da clínica 'sttudio-sorriso' via Supabase client (anon/authenticated).
-- Caso habilite Supabase Auth por usuário no futuro, restrinja para auth.role() = 'authenticated'.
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
    'document_templates'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS clinic_access_policy ON public.%I;', tbl);
    IF tbl = 'clinics' THEN
      EXECUTE format(
        'CREATE POLICY clinic_access_policy ON public.%I FOR ALL USING (id = ''sttudio-sorriso'') WITH CHECK (id = ''sttudio-sorriso'');',
        tbl
      );
    ELSE
      EXECUTE format(
        'CREATE POLICY clinic_access_policy ON public.%I FOR ALL USING (clinic_id = ''sttudio-sorriso'') WITH CHECK (clinic_id = ''sttudio-sorriso'');',
        tbl
      );
    END IF;
  END LOOP;
END
$$;

-- 18. Realtime (atualizações em tempo real entre dispositivos)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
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
      'document_templates'
    ]
    LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END LOOP;
  END IF;
END
$$;

-- 19. Dados iniciais da clínica Sttudio Sorriso
INSERT INTO public.clinics (id, clinic_name, clinic_email)
VALUES ('sttudio-sorriso', 'Sttudio Sorriso', 'sttudiosorriso@gmail.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.clinic_users (id, clinic_id, name, email, code, role, modules, active)
VALUES
  (
    'usr-admin',
    'sttudio-sorriso',
    'Administrador',
    '',
    '6945',
    'Administrador Geral',
    '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb,
    TRUE
  ),
  (
    'usr-1',
    'sttudio-sorriso',
    'Dra. Fernanda',
    'sttudiosorriso@gmail.com',
    '5665',
    'Administrador',
    '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.fixed_costs (id, clinic_id, name, category, amount)
VALUES
  ('fc-rent', 'sttudio-sorriso', 'Aluguel da Clínica', 'Aluguel', 2450.00),
  ('fc-water', 'sttudio-sorriso', 'Conta de Água', 'Água', 120.00),
  ('fc-energy', 'sttudio-sorriso', 'Energia Elétrica', 'Energia', 400.00),
  ('fc-internet', 'sttudio-sorriso', 'Internet / Fibra Óptica', 'Internet', 60.00),
  ('fc-staff', 'sttudio-sorriso', 'Funcionários / Recepção & ASB', 'Funcionários', 2000.00),
  ('fc-prolabore', 'sttudio-sorriso', 'Pró-labore Diretoria', 'Pró-labore', 6000.00)
ON CONFLICT (id) DO NOTHING;
