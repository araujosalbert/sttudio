-- ============================================================================
-- Sttudio Sorriso - Schema Cloudflare D1 (SQLite)
-- Execute via Wrangler:
--   npx wrangler d1 execute sttudio_sorriso_db --remote --file=./cloudflare_d1_schema.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS clinic_snapshots (
  id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  payload TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS operator_credentials (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  modules TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  modules TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dentists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cro TEXT NOT NULL,
  specialty TEXT NOT NULL,
  commission_rate REAL NOT NULL DEFAULT 40.0
);

CREATE TABLE IF NOT EXISTS procedures (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  price REAL NOT NULL DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cpf TEXT,
  phone TEXT,
  birth_date TEXT,
  email TEXT,
  odontogram_json TEXT,
  anamnesis_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  patient_id TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  dentist_id TEXT NOT NULL,
  procedure_id TEXT NOT NULL,
  procedure_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Agendado',
  notes TEXT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  title TEXT NOT NULL,
  dentist_id TEXT,
  items_json TEXT NOT NULL,
  total_amount REAL NOT NULL DEFAULT 0.0,
  closed_amount REAL,
  status TEXT NOT NULL DEFAULT 'Pendente',
  signature_data_url TEXT,
  signed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_budgets_patient ON budgets(patient_id);

CREATE TABLE IF NOT EXISTS evolutions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  date TEXT NOT NULL,
  dentist_id TEXT,
  procedure_id TEXT,
  charged_value REAL NOT NULL DEFAULT 0.0,
  notes TEXT,
  signature_data_url TEXT,
  signed_at TEXT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON evolutions(patient_id);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  category TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  data_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attachments_patient ON attachments(patient_id);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  month_key TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0.0,
  status TEXT NOT NULL DEFAULT 'Pago',
  method TEXT NOT NULL DEFAULT 'PIX'
);

CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions(month_key);

CREATE TABLE IF NOT EXISTS fixed_costs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  actor TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON security_audit_logs(created_at);
