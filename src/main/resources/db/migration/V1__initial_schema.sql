-- ==============================================================================
-- V1__initial_schema.sql: Esquema inicial de Finanzas MX
-- Base de datos: PostgreSQL 16+ / Compatible H2 (modo PostgreSQL)
-- Cumple con: REQ-ACC-01, REQ-CRD-01..04, REQ-EXP-01..03, RN-NUM-01, RN-CRD-04
-- ==============================================================================

-- 1. Usuarios del sistema
CREATE TABLE users (
    id VARCHAR(32) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    salt VARCHAR(64) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'MXN',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 2. Sesiones activas e historial de tokens opacos (SHA-256)
CREATE TABLE user_sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- 3. Cuentas bancarias, efectivo, nómina y ahorro
CREATE TABLE accounts (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    current_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 4. Tarjetas de crédito bancarias (Sin almacenamiento de PAN ni CVV)
CREATE TABLE credit_cards (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bank VARCHAR(100) NOT NULL,
    name VARCHAR(100) NOT NULL,
    last_four VARCHAR(4) NOT NULL DEFAULT '',
    credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    current_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    cut_day INT NOT NULL CHECK (cut_day BETWEEN 1 AND 31),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 5. Categorías de ingresos y gastos
CREATE TABLE categories (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL,
    icon VARCHAR(50) NOT NULL DEFAULT 'tag',
    color VARCHAR(7) NOT NULL DEFAULT '#10b981',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 6. Transacciones del libro mayor (Gastos, Ingresos, Ajustes)
CREATE TABLE transactions (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id VARCHAR(32) REFERENCES accounts(id) ON DELETE SET NULL,
    card_id VARCHAR(32) REFERENCES credit_cards(id) ON DELETE SET NULL,
    category_id VARCHAR(32) REFERENCES categories(id) ON DELETE SET NULL,
    type VARCHAR(30) NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    description VARCHAR(255) NOT NULL,
    merchant VARCHAR(255) NOT NULL DEFAULT '',
    payment_method VARCHAR(30) NOT NULL,
    date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 7. Registro de idempotencia para mutaciones offline/online
CREATE TABLE idempotency_records (
    idempotency_key UUID PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint VARCHAR(100) NOT NULL,
    response_status INT NOT NULL,
    response_body TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Índices de consulta frecuente y desempeño contable
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_expires_at ON user_sessions(expires_at);

CREATE INDEX idx_accounts_user_id ON accounts(user_id);

CREATE INDEX idx_credit_cards_user_id ON credit_cards(user_id);

CREATE INDEX idx_categories_user_id ON categories(user_id);

CREATE INDEX idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX idx_transactions_account ON transactions(account_id);
CREATE INDEX idx_transactions_card ON transactions(card_id);
CREATE INDEX idx_transactions_category ON transactions(category_id);

CREATE INDEX idx_idempotency_lookup ON idempotency_records(user_id, idempotency_key);
CREATE INDEX idx_idempotency_expires_at ON idempotency_records(expires_at);
