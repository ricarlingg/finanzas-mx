-- ==============================================================================
-- V2__mvp_modules.sql: Módulos MVP (Transferencias, Pagos, MSI y Presupuestos)
-- Base de datos: PostgreSQL 16+ / H2 (Modo PostgreSQL)
-- Cumple con: REQ-02, REQ-03, REQ-04, REQ-05, REQ-06, RN-01..08, P-01, P-03, P-04
-- ==============================================================================

-- 1. Transferencias entre cuentas propias (Neutras contablemente)
CREATE TABLE transfers (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    from_account_id VARCHAR(32) NOT NULL REFERENCES accounts(id),
    to_account_id VARCHAR(32) NOT NULL REFERENCES accounts(id),
    amount NUMERIC(14,2) NOT NULL,
    transfer_date DATE NOT NULL,
    notes VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 2. Pagos de tarjeta de crédito (Reducción de pasivo sin duplicar gasto)
CREATE TABLE payments (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    from_account_id VARCHAR(32) NOT NULL REFERENCES accounts(id),
    card_id VARCHAR(32) NOT NULL REFERENCES credit_cards(id),
    amount NUMERIC(14,2) NOT NULL,
    payment_date DATE NOT NULL,
    allocation_type VARCHAR(30) NOT NULL DEFAULT 'saldo_actual',
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 3. Compras a Meses Sin Intereses (MSI)
CREATE TABLE msi_purchases (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id VARCHAR(32) NOT NULL REFERENCES credit_cards(id),
    category_id VARCHAR(32) REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    merchant VARCHAR(150) NOT NULL DEFAULT '',
    total_amount NUMERIC(14,2) NOT NULL,
    purchase_date DATE NOT NULL,
    total_months INT NOT NULL CHECK (total_months > 0),
    first_installment_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 4. Cuotas individuales de Compras MSI (Con absorción exacta en la N-ésima cuota)
CREATE TABLE msi_installments (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    msi_purchase_id VARCHAR(32) NOT NULL REFERENCES msi_purchases(id) ON DELETE CASCADE,
    card_id VARCHAR(32) NOT NULL REFERENCES credit_cards(id),
    installment_number INT NOT NULL,
    total_installments INT NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    estimated_date DATE NOT NULL,
    payment_date DATE,
    payment_origin VARCHAR(30) NOT NULL DEFAULT 'historical_default',
    status VARCHAR(20) NOT NULL DEFAULT 'futura',
    notes VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 5. Presupuestos mensuales por categoría
CREATE TABLE budgets (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    category_id VARCHAR(32) NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    limit_amount NUMERIC(14,2) NOT NULL,
    period VARCHAR(20) NOT NULL DEFAULT 'mensual',
    month_year VARCHAR(7) NOT NULL, -- Formato 'YYYY-MM'
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Índices para optimización de consultas
CREATE INDEX idx_transfers_user ON transfers(user_id);
CREATE INDEX idx_transfers_from_account ON transfers(from_account_id);
CREATE INDEX idx_transfers_to_account ON transfers(to_account_id);

CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_payments_card ON payments(card_id);

CREATE INDEX idx_msi_purchases_user ON msi_purchases(user_id);
CREATE INDEX idx_msi_purchases_card ON msi_purchases(card_id);

CREATE INDEX idx_msi_installments_purchase ON msi_installments(msi_purchase_id);
CREATE INDEX idx_msi_installments_card_status ON msi_installments(card_id, status);

CREATE INDEX idx_budgets_user_month ON budgets(user_id, month_year);
CREATE INDEX idx_budgets_category ON budgets(category_id);
