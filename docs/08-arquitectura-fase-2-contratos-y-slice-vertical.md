# Especificación Arquitectónica de Fase 2: Contratos de API, Entidades y Slice Vertical

**Proyecto**: Finanzas MX  
**Fase**: Fase 2 — Arquitectura y Contratos Técnicos  
**Fecha**: 30 de Octubre de 2026  
**Especialistas**: Arquitecto Spring Boot & Analista de Dominio  

---

## 1. Decisiones de Arquitectura: Definidas vs Propuestas

| Decisión Arquitectónica | Estado | Fundamento / Fuente de Referencia |
| :--- | :---: | :--- |
| **Estilo Arquitectónico**: Monolito Modular en Spring Boot 3.3+ (Java 21) | **DEFINIDA** | [proposed-spring-architecture.md#L9-L17](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/proposed-spring-architecture.md#L9-L17). Alta cohesión transaccional contable; se descartan microservicios. |
| **Precisión Numérica**: Cero `float`/`double`. `BigDecimal(14,2)` `HALF_UP` en Java y `NUMERIC(14,2)` en PostgreSQL | **DEFINIDA** | [AGENTS.md#L6-L8](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/AGENTS.md#L6-L8), [business-rules.md#RN-NUM-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L186-L191). |
| **Backend Autoritativo**: Servidor única fuente de verdad para reglas, saldos y conciliación | **DEFINIDA** | [AGENTS.md#L9](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/AGENTS.md#L9). Clientes ejecutan cálculo optimista local para UX offline. |
| **Aislamiento de Crédito**: Crédito disponible y límite no computan en patrimonio neto | **DEFINIDA** | [business-rules.md#RN-PAT-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L175-L181). |
| **Seguridad de Tarjetas**: Prohibición de PAN (> 4 dígitos), CVV o NIP | **DEFINIDA** | [business-rules.md#RN-CRD-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L101-L107). |
| **Determinismo de Saldos**: Solo movimientos `completed` alteran saldo bancario | **DEFINIDA** | [business-rules.md#RN-ACC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L19-L33). |
| **Gasto devengado con tarjeta sin débito bancario**: Tarjeta aumenta deuda; cuenta intacta | **DEFINIDA** | [business-rules.md#RN-EXP-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L66-L70). |
| **Reparto exacto de centavos en MSI**: Cuota $N$ absorbe residuo | **DEFINIDA** | [business-rules.md#RN-MSI-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L118-L126). |
| **Regla de Cuotas Pasadas por Defecto en MSI**: Marcadas pagadas para compras históricas | **DEFINIDA** | [business-rules.md#RN-MSI-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L127-L151). |
| **Bloqueo Pesimista en Saldos**: `@Lock(PESSIMISTIC_WRITE)` en cuentas/tarjetas | **DEFINIDA** | [proposed-spring-architecture.md#L215](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/proposed-spring-architecture.md#L215). Evita condiciones de carrera concurrentes. |
| **Despliegue Web**: SPA embebida en `resources/static` de Spring Boot vs Separado | *Propuesta* | Se recomienda embebida (Opción A) para simplicidad operativa del MVP. |
| **Modelo de Sesiones**: Tokens opacos con hash en BD vs JWTs | *Propuesta* | Se recomienda Tokens Opacos con Hash SHA-256 (Opción A) por revocación inmediata. |
| **Tecnología Móvil**: React Native con Expo vs Nativas puras vs Híbrida Capacitor | *Propuesta* | Se recomienda React Native + Expo + SQLite (Opción 1). |

---

## 2. Contratos de API para la Primera Entrega (Slice Vertical Offline/Online)

### 2.1 Especificación OpenAPI 3.1 del Endpoint de Gastos e Idempotencia

```yaml
openapi: 3.1.0
info:
  title: Finanzas MX Core API - Slice Vertical
  version: 1.0.0
paths:
  /api/v1/expenses:
    post:
      summary: Registro de gasto económico (Débito o Tarjeta) con idempotencia
      parameters:
        - name: Idempotency-Key
          in: header
          required: true
          schema:
            type: string
            format: uuid
          description: Clave UUIDv4 única de idempotencia generada por el cliente.
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateExpenseRequest'
      responses:
        '201':
          description: Gasto registrado exitosamente
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ExpenseResponse'
        '400':
          description: Error de validación de negocio (crédito insuficiente, cuenta inexistente)
        '401':
          description: Token no provisto o expirado

components:
  schemas:
    CreateExpenseRequest:
      type: object
      required:
        - client_tx_id
        - amount
        - description
        - payment_method
        - date
      properties:
        client_tx_id:
          type: string
          example: "tx_loc_550e8400-e29b-41d4-a716-446655440000"
        account_id:
          type: string
          nullable: true
          example: "acc_01"
        card_id:
          type: string
          nullable: true
          example: "crd_01"
        category_id:
          type: string
          nullable: true
          example: "cat_supermercado"
        amount:
          type: string
          pattern: '^[0-9]+\.[0-9]{2}$'
          example: "450.50"
        description:
          type: string
          example: "Despensa semanal"
        merchant:
          type: string
          example: "Walmart Supercenter"
        payment_method:
          type: string
          enum: [debito, efectivo, tarjeta_credito]
          example: "debito"
        date:
          type: string
          format: date
          example: "2026-10-30"

    ExpenseResponse:
      type: object
      properties:
        id:
          type: string
          example: "tx_a1b2c3d4e5f60718"
        client_tx_id:
          type: string
          example: "tx_loc_550e8400-e29b-41d4-a716-446655440000"
        status:
          type: string
          example: "completed"
        updated_account_balance:
          type: string
          nullable: true
          example: "9549.50"
        updated_card_debt:
          type: string
          nullable: true
          example: "3200.00"
        updated_available_credit:
          type: string
          nullable: true
          example: "46800.00"
        potential_duplicates:
          type: array
          items:
            type: string
          example: []
```

---

## 3. Esquema DDL Mínimo para la Primera Entrega

```sql
-- V1_0__core_slice.sql (PostgreSQL 16)

CREATE TABLE users (
    id VARCHAR(32) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    salt VARCHAR(64) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'MXN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE accounts (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    current_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE categories (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL,
    icon VARCHAR(50) NOT NULL DEFAULT 'tag',
    color VARCHAR(7) NOT NULL DEFAULT '#10b981',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE idempotency_records (
    idempotency_key UUID PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint VARCHAR(100) NOT NULL,
    response_status INT NOT NULL,
    response_body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX idx_idempotency_lookup ON idempotency_records(user_id, idempotency_key);
```

---

## 4. Diseño del Flujo de Sincronización e Idempotencia en la Primera Entrega

```mermaid
sequenceDiagram
    autonumber
    actor Usuario
    participant App as Cliente (Web / Móvil)
    participant LocalDB as SQLite / IndexedDB
    participant Server as Spring Boot API
    participant PG as PostgreSQL (ACID)

    Note over App,LocalDB: Modo Offline (Sin Red)
    Usuario->>App: Registra gasto $450.50 (Débito)
    App->>App: Genera UUID mutación y client_tx_id
    App->>LocalDB: INSERT transactions (id='tx_loc_1', status='pending')
    App->>LocalDB: INSERT sync_mutation_queue (mutation_id, idempotency_key, payload)
    App->>LocalDB: UPDATE accounts SET current_balance = current_balance - 450.50 (optimista)
    App-->>Usuario: Muestra gasto inmediatamente con badge "Pendiente de sincronizar"

    Note over App,Server: Reconexión de Red (Online)
    App->>Server: POST /api/v1/expenses [Bearer Token, Idempotency-Key: UUID]
    
    rect rgb(25, 40, 55)
        Note over Server,PG: Transacción Atómica en Servidor
        Server->>PG: SELECT * FROM idempotency_records WHERE key = UUID
        alt Clave ya procesada previamente (reintento)
            PG-->>Server: Registro encontrado
            Server-->>App: Retorna respuesta almacenada (201 Created)
        else Nueva petición
            Server->>PG: SELECT * FROM accounts WHERE id = acc_01 FOR UPDATE
            Server->>PG: INSERT INTO transactions (id='tx_canonical', ...)
            Server->>PG: UPDATE accounts SET current_balance = current_balance - 450.50
            Server->>PG: INSERT INTO idempotency_records (key, response_body, expires_at=24h)
            PG-->>Server: Commit exitoso
            Server-->>App: HTTP 201 Created {id: 'tx_canonical', updated_balance: '9549.50'}
        end
    end

    App->>LocalDB: UPDATE transactions SET id='tx_canonical', status='synchronized'
    App->>LocalDB: DELETE FROM sync_mutation_queue WHERE mutation_id = ...
    App-->>Usuario: Actualiza badge a "Sincronizado" (Check verde)
```
