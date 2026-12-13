-- ============================================================================
-- STTUDIO SORRISO — Neon PostgreSQL Schema & SQL Editor Script
-- Cole este script no SQL Editor do Neon (neon.tech) para criar todas as tabelas
-- ============================================================================

-- Habilitar extensões úteis
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabela de Dentistas
CREATE TABLE IF NOT EXISTS dentists (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    cro VARCHAR(64) NOT NULL,
    specialty VARCHAR(128) NOT NULL,
    color VARCHAR(32) DEFAULT 'indigo',
    commission_rate NUMERIC(5,2) DEFAULT 40.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabela de Procedimentos Padrão
CREATE TABLE IF NOT EXISTS procedures (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    specialty VARCHAR(128) NOT NULL,
    duration INT DEFAULT 45,
    price NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabela de Pacientes (com Prontuário, Odontograma e Anamnese em JSONB)
CREATE TABLE IF NOT EXISTS patients (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    cpf VARCHAR(32),
    phone VARCHAR(64),
    birth_date DATE,
    email VARCHAR(255),
    alerts TEXT[],
    custom_prices JSONB DEFAULT '{}',
    anamnesis JSONB DEFAULT '{}',
    odontogram JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabela de Agendamentos (Agenda Inteligente)
CREATE TABLE IF NOT EXISTS appointments (
    id VARCHAR(64) PRIMARY KEY,
    date DATE NOT NULL,
    time VARCHAR(16) NOT NULL,
    duration INT DEFAULT 45,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    dentist_id VARCHAR(64) REFERENCES dentists(id) ON DELETE SET NULL,
    procedure_id VARCHAR(64) REFERENCES procedures(id) ON DELETE SET NULL,
    status VARCHAR(64) DEFAULT 'Agendado',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Tabela de Transações Financeiras (Caixa & Fluxo)
CREATE TABLE IF NOT EXISTS transactions (
    id VARCHAR(64) PRIMARY KEY,
    date DATE NOT NULL,
    month_key VARCHAR(16) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(128) NOT NULL,
    type VARCHAR(32) NOT NULL, -- 'income' ou 'expense'
    amount NUMERIC(10,2) NOT NULL,
    status VARCHAR(32) DEFAULT 'Pago',
    method VARCHAR(64) DEFAULT 'PIX',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabela de Orçamentos e Planos de Tratamento
CREATE TABLE IF NOT EXISTS budgets (
    id VARCHAR(64) PRIMARY KEY,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    dentist_id VARCHAR(64) REFERENCES dentists(id) ON DELETE SET NULL,
    date DATE NOT NULL,
    status VARCHAR(32) DEFAULT 'Em Aberto',
    discount NUMERIC(10,2) DEFAULT 0,
    closed_amount NUMERIC(10,2) DEFAULT 0,
    items JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Tabela de Evoluções Clínicas no Prontuário
CREATE TABLE IF NOT EXISTS evolutions (
    id VARCHAR(64) PRIMARY KEY,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    dentist_id VARCHAR(64),
    dentist_name VARCHAR(255),
    procedure_name VARCHAR(255),
    charged_value NUMERIC(10,2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Tabela de Anexos e Radiografias
CREATE TABLE IF NOT EXISTS attachments (
    id VARCHAR(64) PRIMARY KEY,
    patient_id VARCHAR(64) REFERENCES patients(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(64) DEFAULT 'Radiografia',
    date DATE NOT NULL,
    size VARCHAR(32),
    file_type VARCHAR(64),
    url TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 9. Tabela de Custos Fixos da Clínica
CREATE TABLE IF NOT EXISTS fixed_costs (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(128) NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. Índices para Otimização de Performance
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions(month_key);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);
CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON evolutions(patient_id);

-- 11. Concessão de Privilégios para criação de novas tabelas
GRANT ALL PRIVILEGES ON DATABASE postgres TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO CURRENT_USER;
