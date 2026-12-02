-- ==============================================================================
-- V3__idempotency_and_sync_hardening.sql
-- Endurecimiento de idempotencia (PK compuesta + request_hash), trazabilidad MSI
-- (payment_id / default 'unpaid') y metadatos de sincronización/concurrencia.
-- Compatible con PostgreSQL 16+ y H2 (modo PostgreSQL).
-- ==============================================================================

-- 1. Idempotencia con alcance por usuario, endpoint y clave + hash de payload
DROP TABLE IF EXISTS idempotency_records;

CREATE TABLE idempotency_records (
    user_id         VARCHAR(32)  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint        VARCHAR(120) NOT NULL,
    idempotency_key UUID         NOT NULL,
    request_hash    VARCHAR(64)  NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'COMPLETED',
    response_status INT          NOT NULL,
    response_body   TEXT         NOT NULL,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (user_id, endpoint, idempotency_key)
);

CREATE INDEX idx_idempotency_expires_at ON idempotency_records(expires_at);

-- 2. Trazabilidad real de pagos en cuotas MSI (P-01, P-03, P-04)
ALTER TABLE msi_installments ADD COLUMN payment_id VARCHAR(32);
ALTER TABLE msi_installments ALTER COLUMN payment_origin SET DEFAULT 'unpaid';

-- 3. Metadatos de concurrencia optimista (version), sincronización incremental y tombstones
ALTER TABLE accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE accounts ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE accounts ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE credit_cards ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE credit_cards ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE credit_cards ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE categories ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE categories ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE categories ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE transactions ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE transactions ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE transactions ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE budgets ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE budgets ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE budgets ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE transfers ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE transfers ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE transfers ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE payments ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE payments ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE payments ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE msi_purchases ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE msi_purchases ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE msi_purchases ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE msi_installments ADD COLUMN version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE msi_installments ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW();
ALTER TABLE msi_installments ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX idx_accounts_user_updated ON accounts(user_id, updated_at);
CREATE INDEX idx_credit_cards_user_updated ON credit_cards(user_id, updated_at);
CREATE INDEX idx_categories_user_updated ON categories(user_id, updated_at);
CREATE INDEX idx_transactions_user_updated ON transactions(user_id, updated_at);
CREATE INDEX idx_budgets_user_updated ON budgets(user_id, updated_at);
CREATE INDEX idx_msi_installments_payment ON msi_installments(payment_id);
