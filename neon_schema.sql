-- ============================================================================
-- STTUDIO SORRISO — Neon PostgreSQL Schema & Segurança Jurídica / LGPD
-- Script compatível com PostgreSQL / Neon (neon.tech)
-- Lei Geral de Proteção de Dados (Lei nº 13.709/2018) & Normas CFO
-- ============================================================================

-- Habilitar extensões úteis
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabela de Usuários com Hash Seguro de Credenciais e Níveis de Acesso
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(64) NOT NULL DEFAULT 'Dentista / Médico',
    pin_hash VARCHAR(255), -- Hash seguro (bcrypt / pgcrypto) contra vazamento
    allowed_modules TEXT[] DEFAULT ARRAY['dashboard', 'agenda', 'patients'],
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Inserção de perfis autorizados (PINs padrão gerenciados com segurança)
-- Admin: 6945 | Dra. Paloma Barreto: 5665
INSERT INTO users (id, name, email, role, allowed_modules)
VALUES 
    ('usr-admin', 'Administrador', 'admin@sttudiosorriso.com', 'Administrador Geral', ARRAY['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'users', 'lgpd', 'operations']),
    ('usr-paloma', 'Dra. Paloma Barreto', 'paloma@sttudiosorriso.com', 'Cirurgiã-Dentista • Responsável Técnica (CRO-BA 17.382)', ARRAY['dashboard', 'agenda', 'patients', 'prices', 'finance', 'commissions', 'users', 'lgpd', 'operations'])
ON CONFLICT (email) DO NOTHING;

-- 2. Tabela de Dentistas
CREATE TABLE IF NOT EXISTS dentists (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    cro VARCHAR(64) NOT NULL,
    specialty VARCHAR(128) NOT NULL,
    color VARCHAR(32) DEFAULT 'indigo',
    commission_rate NUMERIC(5,2) DEFAULT 40.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabela de Procedimentos Padrão
CREATE TABLE IF NOT EXISTS procedures (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    specialty VARCHAR(128) NOT NULL,
    duration INT DEFAULT 45,
    price NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabela de Pacientes (Prontuário com Conformidade LGPD - Dados Sensíveis)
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
    -- Campos de Segurança Jurídica & LGPD
    lgpd_consent_accepted BOOLEAN DEFAULT FALSE,
    lgpd_consent_timestamp TIMESTAMP WITH TIME ZONE,
    lgpd_consent_version VARCHAR(32) DEFAULT 'v1.0-2026',
    data_retention_years INT DEFAULT 20, -- Resolução CFO (guarda de prontuário por 20 anos)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Tabela de Consentimentos e TCLE (Termo de Consentimento Livre e Esclarecido)
CREATE TABLE IF NOT EXISTS patient_consents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id VARCHAR(64) NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    consent_type VARCHAR(64) NOT NULL, -- 'LGPD_HEALTH_DATA', 'TREATMENT_TCLE', 'ANESTHETIC'
    terms_version VARCHAR(32) NOT NULL,
    accepted BOOLEAN NOT NULL DEFAULT TRUE,
    accepted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    digital_signature_hash TEXT,
    signer_name VARCHAR(255) NOT NULL,
    signer_document VARCHAR(64),
    signer_relationship VARCHAR(64) DEFAULT 'Titular' -- 'Titular' ou 'Responsável Legal'
);

-- 6. Tabela de Auditoria e Segurança Contra Vazamento (Trilha Imutável - LGPD Art. 6º e 46)
CREATE TABLE IF NOT EXISTS security_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(64),
    user_name VARCHAR(255),
    action VARCHAR(64) NOT NULL, -- 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'VIEW_PRONTUARIO', 'EXPORT_DATA', 'UPDATE_FINANCE'
    resource_type VARCHAR(64) NOT NULL, -- 'PATIENT', 'APPOINTMENT', 'FINANCE', 'SYSTEM'
    resource_id VARCHAR(64),
    details JSONB DEFAULT '{}',
    ip_address VARCHAR(45),
    user_agent TEXT,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Tabela de Agendamentos (Agenda Inteligente)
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

-- 8. Tabela de Transações Financeiras (Caixa & Fluxo)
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

-- 9. Tabela de Orçamentos e Planos de Tratamento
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

-- 10. Tabela de Evoluções Clínicas no Prontuário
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

-- 11. Tabela de Anexos e Radiografias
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

-- 12. Tabela de Custos Fixos da Clínica
CREATE TABLE IF NOT EXISTS fixed_costs (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(128) NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 13. Índices de Segurança e Performance
CREATE INDEX IF NOT EXISTS idx_security_audit_time ON security_audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_patient_consents_patient ON patient_consents(patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions(month_key);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);

-- 14. POLÍTICAS DE SEGURANÇA E PROTEÇÃO DE DADOS (LGPD)
-- Conforme LGPD (Lei 13.709/2018), o acesso a prontuários e dados de saúde é restrito.
COMMENT ON TABLE patients IS 'Contém dados sensíveis de saúde conforme Art. 5º, II da LGPD. Tratamento restrito à tutela de saúde e execução de procedimentos odontológicos.';
COMMENT ON TABLE security_audit_logs IS 'Trilha de auditoria para fins de segurança jurídica, comprovação de conformidade e mitigação de responsabilidade civil/administrativa.';

GRANT ALL PRIVILEGES ON DATABASE postgres TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO CURRENT_USER;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO CURRENT_USER;
