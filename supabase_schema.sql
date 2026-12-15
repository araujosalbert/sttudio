-- ============================================================================
-- STTUDIO SORRISO · SCHEMA POSTGRESQL PARA SUPABASE SQL EDITOR
-- Cole e execute este script diretamente no SQL Editor do Supabase (supabase.com).
-- Idempotente: seguro para executar e reexecutar sem conflito ou duplicar registros.
-- ============================================================================

BEGIN;

-- Função auxiliar para atualização automática do campo updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Dentistas / Profissionais
CREATE TABLE IF NOT EXISTS public.dentists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cro TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'wine',
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 40.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Usuários e Permissões (Código PIN / Perfil da Recepção e Diretoria)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  access_code TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Dentista / Médico',
  modules JSONB NOT NULL DEFAULT '["dashboard","agenda","patients"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabela de Procedimentos e Valores
CREATE TABLE IF NOT EXISTS public.procedures (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  duration INTEGER NOT NULL DEFAULT 45,
  price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Pacientes
CREATE TABLE IF NOT EXISTS public.patients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cpf TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  birth_date DATE,
  email TEXT NOT NULL DEFAULT '',
  alerts JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_prices JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_visit DATE,
  next_return DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patients_name ON public.patients (name);
CREATE INDEX IF NOT EXISTS idx_patients_cpf ON public.patients (cpf);

-- 5. Anamnese Clínica & Assinatura da Ficha
CREATE TABLE IF NOT EXISTS public.patient_anamnesis (
  patient_id TEXT PRIMARY KEY REFERENCES public.patients(id) ON DELETE CASCADE,
  systemic_diseases TEXT NOT NULL DEFAULT '',
  hypertension BOOLEAN NOT NULL DEFAULT FALSE,
  diabetes BOOLEAN NOT NULL DEFAULT FALSE,
  heart_condition BOOLEAN NOT NULL DEFAULT FALSE,
  allergies TEXT NOT NULL DEFAULT '',
  continuous_medications TEXT NOT NULL DEFAULT '',
  pregnancy_or_lactation BOOLEAN NOT NULL DEFAULT FALSE,
  excessive_bleeding BOOLEAN NOT NULL DEFAULT FALSE,
  bruxism_or_dtm BOOLEAN NOT NULL DEFAULT FALSE,
  surgery_or_anesthesia_history TEXT NOT NULL DEFAULT '',
  general_notes TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT,
  signed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Odontograma FDI (estado por dente do paciente)
CREATE TABLE IF NOT EXISTS public.patient_odontogram (
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'healthy',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (patient_id, tooth_number)
);

-- 7. Evoluções Clínicas & Assinatura de Procedimentos Executados
CREATE TABLE IF NOT EXISTS public.patient_evolutions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  dentist_id TEXT REFERENCES public.dentists(id) ON DELETE SET NULL,
  dentist_name TEXT NOT NULL DEFAULT '',
  procedure_name TEXT NOT NULL,
  charged_value NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT,
  signed_at TIMESTAMPTZ,
  signed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON public.patient_evolutions (patient_id, date DESC);

-- 8. Orçamentos & Autorização do Plano de Tratamento
CREATE TABLE IF NOT EXISTS public.patient_budgets (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  dentist_id TEXT REFERENCES public.dentists(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Em Aberto',
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  closed_amount NUMERIC(12, 2),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  authorization_signature_url TEXT,
  authorized_at TIMESTAMPTZ,
  authorized_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budgets_patient ON public.patient_budgets (patient_id, date DESC);

-- 9. Anexos & Radiografias
CREATE TABLE IF NOT EXISTS public.patient_attachments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Radiografia',
  date DATE NOT NULL,
  size TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Agenda Clínica Inteligente
CREATE TABLE IF NOT EXISTS public.appointments (
  id TEXT PRIMARY KEY,
  date DATE NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  is_all_day BOOLEAN NOT NULL DEFAULT FALSE,
  patient_id TEXT REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL DEFAULT '',
  dentist_id TEXT REFERENCES public.dentists(id) ON DELETE SET NULL,
  procedure_id TEXT REFERENCES public.procedures(id) ON DELETE SET NULL,
  procedure_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Agendado',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON public.appointments (date, time);

-- 11. Custos Fixos Mensais
CREATE TABLE IF NOT EXISTS public.fixed_costs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Fluxo de Caixa / Lançamentos Financeiros
CREATE TABLE IF NOT EXISTS public.transactions (
  id TEXT PRIMARY KEY,
  date DATE NOT NULL,
  month_key TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Atendimento Particular',
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'Pago',
  method TEXT NOT NULL DEFAULT 'PIX',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_month ON public.transactions (month_key, date DESC);

-- 13. Comissões Pagas por Competência
CREATE TABLE IF NOT EXISTS public.paid_commissions (
  dentist_id TEXT NOT NULL REFERENCES public.dentists(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  paid_at DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (dentist_id, month_key)
);

-- 14. Documentos em Papel Timbrado & Receituários
CREATE TABLE IF NOT EXISTS public.clinic_documents (
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL DEFAULT '',
  template_id TEXT NOT NULL DEFAULT 'receituario',
  doc_title TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  dentist_name TEXT NOT NULL DEFAULT '',
  dentist_cro TEXT NOT NULL DEFAULT '',
  patient_signature_url TEXT,
  include_patient_sig BOOLEAN NOT NULL DEFAULT FALSE,
  include_dentist_line BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Aceite TCLE & LGPD
CREATE TABLE IF NOT EXISTS public.lgpd_acceptances (
  id SERIAL PRIMARY KEY,
  accepted BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_by TEXT NOT NULL,
  system_version TEXT NOT NULL DEFAULT 'v2.3.0'
);

-- ============================================================================
-- TRIGGERS DE ATUALIZAÇÃO AUTOMÁTICA (updated_at)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_dentists_updated_at ON public.dentists;
CREATE TRIGGER trg_dentists_updated_at BEFORE UPDATE ON public.dentists
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_procedures_updated_at ON public.procedures;
CREATE TRIGGER trg_procedures_updated_at BEFORE UPDATE ON public.procedures
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_patients_updated_at ON public.patients;
CREATE TRIGGER trg_patients_updated_at BEFORE UPDATE ON public.patients
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_anamnesis_updated_at ON public.patient_anamnesis;
CREATE TRIGGER trg_anamnesis_updated_at BEFORE UPDATE ON public.patient_anamnesis
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS trg_odontogram_updated_at ON public.patient_odontogram;
CREATE TRIGGER trg_odontogram_updated_at BEFORE UPDATE ON public.patient_odontogram
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) PARA SUPABASE
-- Permite leitura e gravação para os clientes autenticados e chave anônima da clínica
-- ============================================================================

ALTER TABLE public.dentists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procedures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_anamnesis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_odontogram ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_evolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fixed_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lgpd_acceptances ENABLE ROW LEVEL SECURITY;

-- Políticas de acesso aberto para os papéis anon e authenticated
DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    AND tablename IN (
      'dentists', 'users', 'procedures', 'patients', 'patient_anamnesis',
      'patient_odontogram', 'patient_evolutions', 'patient_budgets',
      'patient_attachments', 'appointments', 'fixed_costs', 'transactions',
      'paid_commissions', 'clinic_documents', 'lgpd_acceptances'
    )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Permitir operacoes na tabela %I" ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY "Permitir operacoes na tabela %I" ON public.%I FOR ALL TO public USING (true) WITH CHECK (true)', tbl, tbl);
  END LOOP;
END;
$$;

-- ============================================================================
-- DADOS INICIAIS DA CLÍNICA (SEED IDEMPOTENTE)
-- ============================================================================

INSERT INTO public.dentists (id, name, cro, specialty, color, commission_rate) VALUES
  ('dent-1', 'Dra. Paloma Sousa Barreto', 'CRO-BA 17.382 (Principal)', 'Clínica Geral & Estética', 'wine', 45.00),
  ('dent-2', 'Dr. Rodrigo', 'CRO-BA 15.420', 'Prótese & Reabilitação Oral', 'wood', 40.00),
  ('dent-3', 'Dr. Rafael Mendes', 'CRO-BA 11.340', 'Implantodontia & Cirurgia', 'emerald', 40.00)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  cro = EXCLUDED.cro,
  specialty = EXCLUDED.specialty,
  commission_rate = EXCLUDED.commission_rate;

INSERT INTO public.users (id, name, access_code, role, modules) VALUES
  ('usr-1', 'Dra. Paloma Sousa Barreto', '5665', 'Administrador', '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb),
  ('usr-2', 'Dr. Rodrigo', '', 'Dentista / Médico', '["dashboard","agenda","patients","prices"]'::jsonb),
  ('usr-3', 'Recepção', '', 'Recepcionista', '["dashboard","agenda","patients"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  modules = EXCLUDED.modules;

INSERT INTO public.procedures (id, code, name, specialty, duration, price) VALUES
  ('proc-1', '01.01', 'Consulta Inicial & Avaliação Clínica', 'Clínica Geral', 40, 150.00),
  ('proc-2', '02.01', 'Profilaxia (Limpeza + Raspagem + Flúor)', 'Prevenção', 45, 220.00),
  ('proc-3', '03.01', 'Restauração em Resina Composta (Simples)', 'Dentística', 45, 260.00),
  ('proc-4', '03.02', 'Restauração em Resina Composta (Complexa)', 'Dentística', 60, 380.00),
  ('proc-5', '04.01', 'Tratamento Endodôntico Unirradicular (Canal)', 'Endodontia', 60, 650.00),
  ('proc-6', '04.02', 'Tratamento Endodôntico Molar (Canal)', 'Endodontia', 90, 980.00),
  ('proc-7', '05.01', 'Exodontia Simples (Extração)', 'Cirurgia', 45, 280.00),
  ('proc-8', '05.02', 'Exodontia de Terceiro Molar (Siso Incluso)', 'Cirurgia', 75, 680.00),
  ('proc-9', '06.01', 'Clareamento Dental em Consultório (Sessão)', 'Estética', 60, 520.00),
  ('proc-10', '07.01', 'Implante Dentário Titânio (Cirúrgico)', 'Implantodontia', 90, 2300.00),
  ('proc-11', '08.01', 'Coroa Total em Porcelana / Zircônia', 'Prótese', 60, 1850.00),
  ('proc-12', '09.01', 'Manutenção Ortodôntica Mensal', 'Ortodontia', 30, 180.00)
ON CONFLICT (id) DO UPDATE SET
  price = EXCLUDED.price,
  duration = EXCLUDED.duration;

INSERT INTO public.fixed_costs (id, name, category, amount) VALUES
  ('fc-rent', 'Aluguel da Clínica', 'Aluguel', 2450.00),
  ('fc-water', 'Conta de Água', 'Água', 120.00),
  ('fc-energy', 'Energia Elétrica', 'Energia', 400.00),
  ('fc-internet', 'Internet / Fibra Óptica', 'Internet', 60.00),
  ('fc-staff', 'Funcionários / Recepção & ASB', 'Funcionários', 2000.00),
  ('fc-prolabore', 'Pró-labore Diretoria', 'Pró-labore', 6000.00)
ON CONFLICT (id) DO UPDATE SET
  amount = EXCLUDED.amount;

COMMIT;
