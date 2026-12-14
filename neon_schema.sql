-- ============================================================================
-- STTUDIO SORRISO · SCHEMA POSTGRESQL PARA NEON SQL EDITOR (v2.2.0)
-- Execute este script diretamente no SQL Editor do console Neon (neon.tech).
-- Idempotente: seguro para reexecutar sem duplicar dados iniciais.
-- ============================================================================

BEGIN;

-- 1. Dentistas / Profissionais
CREATE TABLE IF NOT EXISTS dentists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cro TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'wine',
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 40.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Usuários e Permissões de Acesso (autenticação por Código PIN, sem e-mail obrigatório)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  access_code TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Dentista / Médico',
  modules JSONB NOT NULL DEFAULT '["dashboard","agenda","patients"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabela de Procedimentos e Preços Base
CREATE TABLE IF NOT EXISTS procedures (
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
CREATE TABLE IF NOT EXISTS patients (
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

CREATE INDEX IF NOT EXISTS idx_patients_name ON patients (name);
CREATE INDEX IF NOT EXISTS idx_patients_cpf ON patients (cpf);

-- 5. Anamnese Clínica & Assinatura da Ficha
CREATE TABLE IF NOT EXISTS patient_anamnesis (
  patient_id TEXT PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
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

-- 6. Odontograma FDI (estado por dente)
CREATE TABLE IF NOT EXISTS patient_odontogram (
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'healthy',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (patient_id, tooth_number)
);

-- 7. Evoluções Clínicas & Assinatura de Execução
CREATE TABLE IF NOT EXISTS patient_evolutions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  dentist_id TEXT REFERENCES dentists(id) ON DELETE SET NULL,
  dentist_name TEXT NOT NULL DEFAULT '',
  procedure_name TEXT NOT NULL,
  charged_value NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT,
  signed_at TIMESTAMPTZ,
  signed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON patient_evolutions (patient_id, date DESC);

-- 8. Orçamentos & Autorização Assinada
CREATE TABLE IF NOT EXISTS patient_budgets (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  dentist_id TEXT REFERENCES dentists(id) ON DELETE SET NULL,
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

CREATE INDEX IF NOT EXISTS idx_budgets_patient ON patient_budgets (patient_id, date DESC);

-- 9. Anexos e Radiografias do Prontuário
CREATE TABLE IF NOT EXISTS patient_attachments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Radiografia',
  date DATE NOT NULL,
  size TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Agenda Clínica Local
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  date DATE NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  is_all_day BOOLEAN NOT NULL DEFAULT FALSE,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL DEFAULT '',
  dentist_id TEXT REFERENCES dentists(id) ON DELETE SET NULL,
  procedure_id TEXT REFERENCES procedures(id) ON DELETE SET NULL,
  procedure_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Agendado',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments (date, time);

-- 11. Custos Fixos Mensais
CREATE TABLE IF NOT EXISTS fixed_costs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Outros',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Fluxo de Caixa / Lançamentos Financeiros
CREATE TABLE IF NOT EXISTS transactions (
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

CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions (month_key, date DESC);

-- 13. Comissões Pagas por Competência
CREATE TABLE IF NOT EXISTS paid_commissions (
  dentist_id TEXT NOT NULL REFERENCES dentists(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  paid_at DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (dentist_id, month_key)
);

-- 14. Documentos em Papel Timbrado & Receituários
CREATE TABLE IF NOT EXISTS clinic_documents (
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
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

-- 15. Aceite TCLE & Sigilo LGPD do Sistema
CREATE TABLE IF NOT EXISTS lgpd_acceptances (
  id SERIAL PRIMARY KEY,
  accepted BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_by TEXT NOT NULL,
  system_version TEXT NOT NULL DEFAULT 'v2.2.0'
);

-- ============================================================================
-- DADOS INICIAIS (SEED IDEMPOTENTE)
-- ============================================================================

INSERT INTO dentists (id, name, cro, specialty, color, commission_rate) VALUES
  ('dent-1', 'Dra. Paloma Sousa Barreto', 'CRO-BA 17.382 (Principal)', 'Clínica Geral & Estética', 'wine', 45.00),
  ('dent-2', 'Dr. Rodrigo', 'CRO-BA 15.420', 'Prótese & Reabilitação Oral', 'wood', 40.00),
  ('dent-3', 'Dr. Rafael Mendes', 'CRO-BA 11.340', 'Implantodontia & Cirurgia', 'emerald', 40.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, name, access_code, role, modules) VALUES
  ('usr-1', 'Dra. Paloma Sousa Barreto', '5665', 'Administrador', '["dashboard","agenda","patients","prices","finance","commissions","operations","users","lgpd"]'::jsonb),
  ('usr-2', 'Dr. Rodrigo', '', 'Dentista / Médico', '["dashboard","agenda","patients","prices"]'::jsonb),
  ('usr-3', 'Recepção', '', 'Recepcionista', '["dashboard","agenda","patients"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO procedures (id, code, name, specialty, duration, price) VALUES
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
ON CONFLICT (id) DO NOTHING;

INSERT INTO fixed_costs (id, name, category, amount) VALUES
  ('fc-rent', 'Aluguel da Clínica', 'Aluguel', 2450.00),
  ('fc-water', 'Conta de Água', 'Água', 120.00),
  ('fc-energy', 'Energia Elétrica', 'Energia', 400.00),
  ('fc-internet', 'Internet / Fibra Óptica', 'Internet', 60.00),
  ('fc-staff', 'Funcionários / Recepção & ASB', 'Funcionários', 2000.00),
  ('fc-prolabore', 'Pró-labore Diretoria', 'Pró-labore', 6000.00)
ON CONFLICT (id) DO NOTHING;

COMMIT;
