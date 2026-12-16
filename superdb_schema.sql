-- ============================================================================
-- STTUDIO — SCRIPT CORRIGIDO PARA O SUPERDB (POSTGRESQL)
-- Projeto: sttudio (https://app.superdb.com.br/projects)
--
-- Correção: Removido prefixo 'public.' e funções plpgsql restritas.
-- O SuperDB isola cada projeto em seu próprio schema (ex: proj_sttudio).
-- ============================================================================

-- 1. Tabela raiz da clínica (configurações gerais & LGPD)
CREATE TABLE IF NOT EXISTS clinics (
  id TEXT PRIMARY KEY,
  clinic_name TEXT NOT NULL DEFAULT 'Sttudio',
  clinic_email TEXT NOT NULL DEFAULT 'sttudiosorriso@gmail.com',
  lgpd_acceptance JSONB NOT NULL DEFAULT '{"accepted":false,"acceptedAt":null,"acceptedBy":null,"version":"v1.0.0"}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Profissionais / Dentistas
CREATE TABLE IF NOT EXISTS dentists (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  name TEXT NOT NULL,
  cro TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  color TEXT NOT NULL DEFAULT 'wine',
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 40.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Usuários & Códigos de Acesso PIN
CREATE TABLE IF NOT EXISTS clinic_users (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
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

-- 4. Tabela de Procedimentos e Preços
CREATE TABLE IF NOT EXISTS procedures (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT 'Clínica Geral',
  duration INTEGER NOT NULL DEFAULT 30 CHECK (duration >= 5 AND duration <= 600),
  price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Pacientes & Prontuário Base
CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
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

-- 6. Evoluções Clínicas do Paciente
CREATE TABLE IF NOT EXISTS patient_evolutions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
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

-- 7. Orçamentos / Planos de Tratamento
CREATE TABLE IF NOT EXISTS patient_budgets (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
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

-- 8. Anexos e Radiografias do Paciente
CREATE TABLE IF NOT EXISTS patient_attachments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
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

-- 9. Agenda de Consultas
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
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

-- 10. Movimentações Financeiras
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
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

-- 11. Custos Fixos Mensais
CREATE TABLE IF NOT EXISTS fixed_costs (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Comissões Pagas
CREATE TABLE IF NOT EXISTS paid_commissions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  dentist_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  paid_at TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Modelos de Documentos (Papel Timbrado)
CREATE TABLE IF NOT EXISTS document_templates (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE DEFAULT 'sttudio',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Personalizado',
  doc_title TEXT NOT NULL DEFAULT '',
  include_patient_sig BOOLEAN NOT NULL DEFAULT FALSE,
  include_dentist_line BOOLEAN NOT NULL DEFAULT TRUE,
  body_html TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Índices para consultas de alta performance
CREATE INDEX IF NOT EXISTS idx_dentists_clinic ON dentists (clinic_id);
CREATE INDEX IF NOT EXISTS idx_clinic_users_clinic_code ON clinic_users (clinic_id, code);
CREATE INDEX IF NOT EXISTS idx_procedures_clinic ON procedures (clinic_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic ON patients (clinic_id);
CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON patient_evolutions (patient_id);
CREATE INDEX IF NOT EXISTS idx_budgets_patient ON patient_budgets (patient_id);
CREATE INDEX IF NOT EXISTS idx_attachments_patient ON patient_attachments (patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON appointments (clinic_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_clinic_month ON transactions (clinic_id, month_key);
CREATE INDEX IF NOT EXISTS idx_fixed_costs_clinic ON fixed_costs (clinic_id);
CREATE INDEX IF NOT EXISTS idx_paid_commissions_clinic ON paid_commissions (clinic_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_clinic ON document_templates (clinic_id);

-- 15. Permissões de Leitura e Escrita (RLS)
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE dentists ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE procedures ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_evolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE paid_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clinic_all_policy ON clinics;
CREATE POLICY clinic_all_policy ON clinics FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS dentists_all_policy ON dentists;
CREATE POLICY dentists_all_policy ON dentists FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS users_all_policy ON clinic_users;
CREATE POLICY users_all_policy ON clinic_users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS procedures_all_policy ON procedures;
CREATE POLICY procedures_all_policy ON procedures FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS patients_all_policy ON patients;
CREATE POLICY patients_all_policy ON patients FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS evolutions_all_policy ON patient_evolutions;
CREATE POLICY evolutions_all_policy ON patient_evolutions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS budgets_all_policy ON patient_budgets;
CREATE POLICY budgets_all_policy ON patient_budgets FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS attachments_all_policy ON patient_attachments;
CREATE POLICY attachments_all_policy ON patient_attachments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS appointments_all_policy ON appointments;
CREATE POLICY appointments_all_policy ON appointments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS transactions_all_policy ON transactions;
CREATE POLICY transactions_all_policy ON transactions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS fixed_costs_all_policy ON fixed_costs;
CREATE POLICY fixed_costs_all_policy ON fixed_costs FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS paid_commissions_all_policy ON paid_commissions;
CREATE POLICY paid_commissions_all_policy ON paid_commissions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS templates_all_policy ON document_templates;
CREATE POLICY templates_all_policy ON document_templates FOR ALL USING (true) WITH CHECK (true);

-- 16. Dados Iniciais (Clínica 'sttudio')
INSERT INTO clinics (id, clinic_name, clinic_email)
VALUES ('sttudio', 'Sttudio', 'sttudiosorriso@gmail.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO clinic_users (id, clinic_id, name, email, code, role, modules, active)
VALUES
  (
    'usr-admin',
    'sttudio',
    'Administrador',
    '',
    '6945',
    'Administrador Geral',
    '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb,
    TRUE
  ),
  (
    'usr-1',
    'sttudio',
    'Dra. Fernanda',
    'sttudiosorriso@gmail.com',
    '5665',
    'Administrador',
    '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO fixed_costs (id, clinic_id, name, category, amount)
VALUES
  ('fc-rent', 'sttudio', 'Aluguel da Clínica', 'Aluguel', 2450.00),
  ('fc-water', 'sttudio', 'Conta de Água', 'Água', 120.00),
  ('fc-energy', 'sttudio', 'Energia Elétrica', 'Energia', 400.00),
  ('fc-internet', 'sttudio', 'Internet / Fibra Óptica', 'Internet', 60.00),
  ('fc-staff', 'sttudio', 'Funcionários / Recepção & ASB', 'Funcionários', 2000.00),
  ('fc-prolabore', 'sttudio', 'Pró-labore Diretoria', 'Pró-labore', 6000.00)
ON CONFLICT (id) DO NOTHING;
