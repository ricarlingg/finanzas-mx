-- ==============================================================================
-- V4: Reglas de Ingresos / Nómina Recurrentes (REQ-INC-01 / P-02)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS income_rules (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id VARCHAR(32) NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    category_id VARCHAR(32) REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(120) NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    frequency VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    next_generation_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_income_rules_user ON income_rules(user_id);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS income_rule_id VARCHAR(32);
