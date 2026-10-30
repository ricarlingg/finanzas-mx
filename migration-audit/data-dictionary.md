# Diccionario de Datos de Finanzas MX

Este diccionario detalla las **21 tablas relacionales** de la base de datos de **Finanzas MX** (SQLite 3.45 con WAL y Foreign Keys activas), sus tipos de datos, restricciones de integridad, claves foráneas, índices, propósitos financieros y la correspondencia recomendada para entidades JPA/Hibernate en **PostgreSQL / Spring Boot**.

---

## Resumen Global del Esquema

| # | Tabla | Propósito Funcional | Total Columnas | Claves Foráneas | Índices Adicionales |
| :-: | :--- | :--- | :-: | :-: | :-: |
| 1 | `users` | Cuentas de usuario y credenciales | 10 | 0 | 1 (`email` UNIQUE) |
| 2 | `user_sessions` | Sesiones activas y tokens Bearer | 4 | 1 (`users`) | 1 (`user_id`) |
| 3 | `categories` | Catálogo de categorías y subcategorías | 9 | 2 (`users`, `categories`) | 1 (`user_id, type`) |
| 4 | `accounts` | Cuentas bancarias, ahorro y efectivo | 12 | 1 (`users`) | 1 (`user_id, status`) |
| 5 | `credit_cards` | Tarjetas de crédito, límites y cortes | 20 | 1 (`users`) | 1 (`user_id, status`) |
| 6 | `billing_cycles` | Ciclos de facturación y estados de cuenta | 16 | 2 (`users`, `credit_cards`) | 1 (`user_id, card_id, cut_date`) |
| 7 | `transactions` | Libro mayor consolidado (ingresos, gastos, transferencias) | 28 | 5 (`users`, `accounts`, `credit_cards`, `categories`) | 3 (`user_id, date`, `user_id, account_id`, `user_id, card_id`) |
| 8 | `recurring_incomes` | Reglas maestras de ingresos recurrentes y nómina | 18 | 3 (`users`, `categories`, `accounts`) | 1 (`user_id, status`) |
| 9 | `scheduled_incomes` | Cuotas y parcialidades de ingresos esperados | 17 | 5 (`users`, `recurring_incomes`, `categories`, `accounts`, `transactions`) | 1 (`user_id, expected_date, status`) |
| 10 | `recurring_expenses` | Plantillas de gastos fijos y suscripciones recurrentes | 17 | 4 (`users`, `categories`, `accounts`, `credit_cards`) | 1 (`user_id, is_template, status`) |
| 11 | `msi_purchases` | Maestro de compras a Meses Sin Intereses | 16 | 4 (`users`, `credit_cards`, `categories`, `transactions`) | 1 (`user_id, card_id, status`) |
| 12 | `msi_installments` | Cuotas individuales de planes MSI | 16 | 4 (`users`, `msi_purchases`, `credit_cards`, `billing_cycles`) | 2 (`user_id, estimated_date, status`, `msi_purchase_id, installment_number`) |
| 13 | `payments` | Registro de pagos aplicados a tarjetas y préstamos | 13 | 6 (`users`, `accounts`, `credit_cards`, `billing_cycles`, `msi_installments`, `transactions`) | 1 (`user_id, card_id, payment_date`) |
| 14 | `transfers` | Maestro de transferencias entre cuentas propias | 12 | 5 (`users`, `accounts` x2, `transactions` x2) | 1 (`user_id, transfer_date`) |
| 15 | `budgets` | Presupuestos por categoría y periodo | 16 | 2 (`users`, `categories`) | 1 (`user_id, status`) |
| 16 | `loans` | Control de pasivos y préstamos personales/bancarios | 16 | 1 (`users`) | 1 (`user_id, status`) |
| 17 | `subscriptions` | Suscripciones a servicios periódicos | 15 | 4 (`users`, `categories`, `accounts`, `credit_cards`) | 1 (`user_id, status`) |
| 18 | `savings_goals` | Metas de ahorro e inversiones para patrimonio | 14 | 2 (`users`, `accounts`) | 1 (`user_id, status`) |
| 19 | `notifications` | Alertas in-app y recordatorios financieros | 12 | 1 (`users`) | 1 (`user_id, is_read, is_dismissed`) |
| 20 | `audit_logs` | Bitácora inmutable de auditoría transaccional | 9 | 1 (`users`) | 1 (`user_id, entity_type, created_at`) |
| 21 | `insurance_policies` | Pólizas de seguros y calendario de cobro | 22 | 4 (`users`, `accounts`, `credit_cards`, `categories`) | 1 (`user_id, status`) |

---

## Catálogo Detallado de Tablas

### 1. `users`
- **Propósito**: Almacena las cuentas de usuario, credenciales criptográficas y preferencias de entorno.
- **Dependencia Financiera**: Raíz de partición multitenant (`user_id`).

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito / Formato |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` (o `UUID`) | Prefijo `usr_` + 16 hex |
| `email` | `TEXT` | `NOT NULL UNIQUE` | `String` | Correo en minúsculas |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre completo del usuario |
| `password_hash` | `TEXT` | `NOT NULL` | `String` | Hash PBKDF2-SHA256 (64 hex) |
| `salt` | `TEXT` | `NOT NULL` | `String` | Sal criptográfica (32 hex) |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'MXN'` | `String` | Moneda ISO 4217 |
| `locale` | `TEXT` | `NOT NULL DEFAULT 'es-MX'` | `String` | Localización regional |
| `theme` | `TEXT` | `NOT NULL DEFAULT 'dark'` | `String` | Tema `'dark'` o `'light'` |
| `notification_config_json`| `TEXT` | `NOT NULL DEFAULT '{}'` | `String` (JSONB) | Configuración de alertas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp ISO-8601 UTC |

---

### 2. `user_sessions`
- **Propósito**: Sesiones activas autorizadas mediante tokens Bearer.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `token` | `TEXT` | `PRIMARY KEY` | `String` | Token de sesión (64 hex) |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` (ManyToOne) | Propietario de la sesión |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Fecha de creación |
| `expires_at` | `TEXT` | `NOT NULL` | `Instant` | Expiración (7 días) |

---

### 3. `categories`
- **Propósito**: Categorías y subcategorías para presupuestos, gastos e ingresos.
- **Catálogo Inicial**: 46 categorías sembradas automáticamente por usuario.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `cat_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre de la categoría |
| `type` | `TEXT` | `NOT NULL CHECK (type IN ('income', 'expense'))` | `CategoryType` (Enum) | Tipo de flujo |
| `parent_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría padre |
| `icon` | `TEXT` | `NOT NULL DEFAULT 'tag'` | `String` | Identificador de icono |
| `color` | `TEXT` | `NOT NULL DEFAULT '#10b981'` | `String` | Color hexadecimal |
| `is_system` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si es del catálogo base |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de alta |

---

### 4. `accounts`
- **Propósito**: Cuentas bancarias de débito, nómina, cheques, efectivo y ahorro.
- **Dependencia Financiera**: Es la fuente de la verdad para el saldo de efectivo real.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `acc_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre identificador |
| `institution` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Banco o entidad emisora |
| `account_type` | `TEXT` | `NOT NULL CHECK (account_type IN ('debito', 'nomina', 'ahorro', 'inversion', 'efectivo', 'cheques', 'otro'))` | `AccountType` (Enum) | Tipo de cuenta |
| `initial_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo inicial registrado |
| `initial_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de apertura/registro |
| `current_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo disponible actual |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'MXN'` | `String` | Moneda de la cuenta |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'))` | `AccountStatus` (Enum) | Estado de la cuenta |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de creación |

---

### 5. `credit_cards`
- **Propósito**: Tarjetas de crédito bancarias, parámetros de corte, pago, límites y saldos.
- **Dependencia Financiera**: Cálculo de pasivos de corto plazo, crédito disponible y fechas de corte.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `crd_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `bank` | `TEXT` | `NOT NULL` | `String` | Banco (BBVA, Banamex, etc.) |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre de tarjeta (Oro, Azul) |
| `last_four` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Últimos 4 dígitos |
| `credit_limit` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Línea de crédito total |
| `initial_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo previo al alta |
| `cut_day` | `INTEGER` | `NOT NULL CHECK (cut_day BETWEEN 1 AND 31)` | `int` | Día calendario de corte |
| `payment_due_days` | `INTEGER` | `NOT NULL DEFAULT 20 CHECK (payment_due_days BETWEEN 1 AND 60)` | `int` | Días naturales para pagar |
| `payment_due_day` | `INTEGER` | `CHECK (payment_due_day IS NULL OR (payment_due_day BETWEEN 1 AND 31))` | `Integer` | Día fijo opcional de pago |
| `current_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Deuda total acumulada |
| `statement_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo al corte |
| `minimum_payment_manual` | `TEXT` | Opcional | `BigDecimal` | Pago mínimo manual |
| `no_interest_payment_manual` | `TEXT` | Opcional | `BigDecimal` | Pago para no generar intereses |
| `statement_data_origin` | `TEXT` | `NOT NULL DEFAULT 'calculado' CHECK (...)` | `StatementOrigin` (Enum) | Origen de datos de corte |
| `custom_next_cut_date` | `TEXT` | Opcional | `LocalDate` | Override manual de corte |
| `custom_next_due_date` | `TEXT` | Opcional | `LocalDate` | Override manual de pago |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (...)` | `CardStatus` (Enum) | Estado `'active'/'archived'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de creación |

---

### 6. `billing_cycles`
- **Propósito**: Historial de estados de cuenta mensuales generados o cerrados por tarjeta.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `cycle_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `card_id` | `TEXT` | `NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE`| `String` | Tarjeta asociada |
| `period_label` | `TEXT` | `NOT NULL` | `String` | Ej. `'Octubre 2026'` |
| `cut_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de corte |
| `due_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha límite de pago |
| `normal_purchases_amount`| `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Compras revolventes del mes |
| `msi_installments_amount`| `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Cuotas MSI facturadas |
| `statement_balance` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo total al corte |
| `minimum_payment` | `TEXT` | Opcional | `BigDecimal` | Pago mínimo exigido |
| `no_interest_payment` | `TEXT` | Opcional | `BigDecimal` | Pago para no generar intereses |
| `paid_amount` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Monto pagado acumulado |
| `data_origin` | `TEXT` | `NOT NULL DEFAULT 'calculado'` | `StatementOrigin` (Enum) | Origen del corte |
| `status` | `TEXT` | `NOT NULL DEFAULT 'open' CHECK (...)` | `CycleStatus` (Enum) | `'open'/'closed'/'paid'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 7. `transactions` (Libro Mayor)
- **Propósito**: Registro unificado e inmutable de todas las operaciones económicas, pagos y movimientos de fondos.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `tx_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `account_id` | `TEXT` | `REFERENCES accounts(id) ON DELETE SET NULL` | `String` | Cuenta bancaria afectada |
| `card_id` | `TEXT` | `REFERENCES credit_cards(id) ON DELETE SET NULL` | `String` | Tarjeta de crédito afectada |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría principal |
| `subcategory_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Subcategoría |
| `subcategory_name` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Texto de subcategoría libre |
| `type` | `TEXT` | `NOT NULL CHECK (type IN ('income', 'expense', 'transfer_out', 'transfer_in', 'card_payment', 'adjustment', 'msi_purchase', 'loan_payment', 'savings_contribution'))` | `TransactionType` (Enum) | Tipo contable |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe neto |
| `gross_amount` | `TEXT` | Opcional | `BigDecimal` | Importe bruto |
| `deductions` | `TEXT` | Opcional | `BigDecimal` | Deducciones/impuestos |
| `income_source` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Fuente de ingreso |
| `description` | `TEXT` | `NOT NULL` | `String` | Concepto del movimiento |
| `merchant` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comercio / Establecimiento |
| `payment_method` | `TEXT` | `NOT NULL DEFAULT 'debito' CHECK (...)` | `PaymentMethod` (Enum) | `'debito'/'efectivo'/'tarjeta_credito'/'msi'` |
| `expense_type` | `TEXT` | `NOT NULL DEFAULT 'variable' CHECK (...)` | `ExpenseType` (Enum) | `'fijo'/'variable'/'extraordinario'` |
| `date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha contable del movimiento |
| `registered_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de alta |
| `status` | `TEXT` | `NOT NULL DEFAULT 'completed' CHECK (...)` | `TransactionStatus` (Enum) | `'completed'/'scheduled'/'delayed'/'cancelled'` |
| `is_recurring` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si proviene de recurrencia |
| `is_ant_expense` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si es "gasto hormiga" |
| `split_details_json`| `TEXT` | `NOT NULL DEFAULT '[]'` | `String` (JSONB) | Desglose de división de gasto |
| `tags` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Etiquetas separadas por coma |
| `receipt_ref` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Folio de ticket / factura |
| `reference_type` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Tabla de origen vinculada |
| `reference_id` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | ID de entidad vinculada |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de inserción |

---

### 8. `recurring_incomes`
- **Propósito**: Reglas maestras de generación de ingresos recurrentes y nómina.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `recinc_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Concepto de nómina |
| `net_amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe neto recurrente |
| `gross_amount` | `TEXT` | Opcional | `BigDecimal` | Sueldo bruto |
| `deductions` | `TEXT` | Opcional | `BigDecimal` | Retenciones (ISR, IMSS) |
| `source` | `TEXT` | `NOT NULL DEFAULT 'Sueldo'` | `String` | Tipo de fuente |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría de ingreso |
| `account_id` | `TEXT` | `NOT NULL REFERENCES accounts(id) ON DELETE CASCADE` | `String` | Cuenta de depósito |
| `frequency` | `TEXT` | `NOT NULL CHECK (frequency IN ('unico', 'semanal', 'catorcenal', 'quincenal_fechas', 'quincenal_15_ultimo', 'mensual', 'anual', 'personalizada'))` | `FrequencyType` (Enum) | Regla de frecuencia |
| `start_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha base de inicio |
| `end_date` | `TEXT` | Opcional | `LocalDate` | Fecha límite |
| `quincena_day_1` | `INTEGER` | `NOT NULL DEFAULT 15` | `int` | Primer día de quincena |
| `quincena_day_2` | `INTEGER` | `NOT NULL DEFAULT 30` | `int` | Segundo día de quincena |
| `custom_interval_days`| `INTEGER` | `NOT NULL DEFAULT 30` | `int` | Intervalo personalizado |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (...)` | `RecurringStatus` (Enum) | `'active'/'paused'/'cancelled'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 9. `scheduled_incomes`
- **Propósito**: Cuotas programadas de ingresos y nóminas en el calendario.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `schedinc_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `recurring_income_id`| `TEXT`| `REFERENCES recurring_incomes(id) ON DELETE SET NULL` | `String` | Regla maestra |
| `name` | `TEXT` | `NOT NULL` | `String` | Concepto |
| `net_amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe neto esperado |
| `gross_amount` | `TEXT` | Opcional | `BigDecimal` | Importe bruto |
| `deductions` | `TEXT` | Opcional | `BigDecimal` | Deducciones |
| `source` | `TEXT` | `NOT NULL DEFAULT 'Sueldo'` | `String` | Fuente |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría |
| `account_id` | `TEXT` | `NOT NULL REFERENCES accounts(id) ON DELETE CASCADE` | `String` | Cuenta de depósito |
| `expected_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha programada |
| `actual_date` | `TEXT` | Opcional | `LocalDate` | Fecha real de cobro |
| `frequency` | `TEXT` | `NOT NULL DEFAULT 'unico'` | `String` | Frecuencia |
| `status` | `TEXT` | `NOT NULL DEFAULT 'esperado' CHECK (...)` | `IncomeStatus` (Enum) | `'esperado'/'recibido'/'retrasado'/'cancelado'` |
| `transaction_id` | `TEXT` | `REFERENCES transactions(id) ON DELETE SET NULL` | `String` | Movimiento contable generado |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 10. `recurring_expenses`
- **Propósito**: Gastos periódicos fijos, domiciliaciones y plantillas.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `recexp_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `description` | `TEXT` | `NOT NULL` | `String` | Concepto del gasto |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe periódico |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría |
| `subcategory_name`| `TEXT` | `NOT NULL DEFAULT ''` | `String` | Subcategoría |
| `merchant` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Proveedor |
| `payment_method` | `TEXT` | `NOT NULL DEFAULT 'debito'` | `PaymentMethod` (Enum) | `'debito'/'tarjeta_credito'` |
| `account_id` | `TEXT` | `REFERENCES accounts(id) ON DELETE SET NULL` | `String` | Cuenta bancaria |
| `card_id` | `TEXT` | `REFERENCES credit_cards(id) ON DELETE SET NULL` | `String` | Tarjeta domiciliada |
| `expense_type` | `TEXT` | `NOT NULL DEFAULT 'fijo'` | `ExpenseType` (Enum) | Tipo de gasto |
| `frequency` | `TEXT` | `NOT NULL DEFAULT 'mensual'` | `FrequencyType` (Enum) | Periodicidad |
| `next_date` | `TEXT` | Opcional | `LocalDate` | Próxima fecha |
| `is_template` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si es plantilla rápida |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `String` | Estado |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 11. `msi_purchases`
- **Propósito**: Maestro de compras a Meses Sin Intereses.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `msi_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `card_id` | `TEXT` | `NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE` | `String` | Tarjeta utilizada |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría de gasto |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre de la compra |
| `merchant` | `TEXT` | `NOT NULL` | `String` | Comercio |
| `total_amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe total financiado |
| `purchase_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de la compra |
| `total_months` | `INTEGER` | `NOT NULL CHECK (total_months >= 1)` | `int` | Plazo (3, 6, 12, etc.) |
| `first_installment_date`| `TEXT` | `NOT NULL` | `LocalDate` | Fecha 1ª mensualidad |
| `related_cut_date` | `TEXT` | Opcional | `LocalDate` | Corte bancario relacionado |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (...)` | `MsiStatus` (Enum) | `'active'/'completed'/'paid_early'/'cancelled'/'returned'` |
| `receipt_ref` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Folio de ticket |
| `transaction_id` | `TEXT` | `REFERENCES transactions(id) ON DELETE SET NULL` | `String` | Gasto económico maestro |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp de alta |

---

### 12. `msi_installments`
- **Propósito**: Calendario y seguimiento de cuotas de compras MSI.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `msii_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `msi_purchase_id`| `TEXT` | `NOT NULL REFERENCES msi_purchases(id) ON DELETE CASCADE` | `String` | Compra MSI padre |
| `card_id` | `TEXT` | `NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE` | `String` | Tarjeta asociada |
| `installment_number`| `INTEGER` | `NOT NULL` | `int` | Número de cuota (1 a $N$) |
| `total_installments`| `INTEGER` | `NOT NULL` | `int` | Total de cuotas ($N$) |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe exacto de la cuota |
| `estimated_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha estimada de cargo/corte |
| `actual_charge_date`| `TEXT` | Opcional | `LocalDate` | Fecha real de cargo en tarjeta |
| `payment_date` | `TEXT` | Opcional | `LocalDate` | Fecha de liquidación |
| `remaining_balance_after`| `TEXT` | `NOT NULL` | `BigDecimal` | Saldo pendiente posterior |
| `status` | `TEXT` | `NOT NULL DEFAULT 'futura' CHECK (...)` | `InstallmentStatus` (Enum) | `'futura'/'facturada'/'pagada'/'vencida'/'cancelada'` |
| `billing_cycle_id`| `TEXT` | `REFERENCES billing_cycles(id) ON DELETE SET NULL` | `String` | Estado de cuenta asociado |
| `payment_id` | `TEXT` | Opcional | `String` | ID de pago bancario |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 13. `payments`
- **Propósito**: Pagos registrados a tarjetas de crédito y abonos a préstamos.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `pay_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `from_account_id`| `TEXT` | `NOT NULL REFERENCES accounts(id) ON DELETE CASCADE` | `String` | Cuenta bancaria origen |
| `card_id` | `TEXT` | `REFERENCES credit_cards(id) ON DELETE SET NULL` | `String` | Tarjeta de crédito destino |
| `loan_id` | `TEXT` | Opcional | `String` | Préstamo destino |
| `billing_cycle_id`| `TEXT` | `REFERENCES billing_cycles(id) ON DELETE SET NULL` | `String` | Corte pagado |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe pagado |
| `payment_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha del pago |
| `allocation_type`| `TEXT` | `NOT NULL DEFAULT 'estado_de_cuenta' CHECK (...)` | `PaymentAllocation` (Enum) | `'estado_de_cuenta'/'saldo_actual'/'msi_especifico'/'prestamo'` |
| `target_msi_installment_id`| `TEXT`| `REFERENCES msi_installments(id) ON DELETE SET NULL` | `String` | Cuota MSI específica |
| `transaction_id` | `TEXT` | `REFERENCES transactions(id) ON DELETE SET NULL` | `String` | Movimiento contable |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 14. `transfers`
- **Propósito**: Bitácora de transferencias entre cuentas propias.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `trf_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `from_account_id`| `TEXT` | `NOT NULL REFERENCES accounts(id) ON DELETE CASCADE` | `String` | Cuenta origen |
| `to_account_id` | `TEXT` | `NOT NULL REFERENCES accounts(id) ON DELETE CASCADE` | `String` | Cuenta destino |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Importe traspasado |
| `transfer_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de operación |
| `description` | `TEXT` | `NOT NULL DEFAULT '...'` | `String` | Concepto |
| `out_transaction_id`| `TEXT`| `REFERENCES transactions(id) ON DELETE SET NULL` | `String` | Tx de salida |
| `in_transaction_id`| `TEXT` | `REFERENCES transactions(id) ON DELETE SET NULL` | `String` | Tx de entrada |
| `status` | `TEXT` | `NOT NULL DEFAULT 'completed'` | `String` | Estado |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 15. `budgets`
- **Propósito**: Presupuestos por categoría y límites de gasto con alertas.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `bdg_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre del presupuesto |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría asignada |
| `limit_amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Límite máximo de gasto |
| `period` | `TEXT` | `NOT NULL DEFAULT 'mensual'` | `BudgetPeriod` (Enum) | `'mensual'/'quincenal'/'anual'` |
| `start_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha inicial |
| `end_date` | `TEXT` | Opcional | `LocalDate` | Fecha final |
| `auto_renew` | `INTEGER` | `NOT NULL DEFAULT 1` | `boolean` | Renovación automática |
| `alert_70` | `INTEGER` | `NOT NULL DEFAULT 1` | `boolean` | Alerta al 70% |
| `alert_90` | `INTEGER` | `NOT NULL DEFAULT 1` | `boolean` | Alerta al 90% |
| `alert_100` | `INTEGER` | `NOT NULL DEFAULT 1` | `boolean` | Alerta al 100% |
| `custom_alert_pct`| `INTEGER`| Opcional | `Integer` | Umbral personalizado |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `BudgetStatus` (Enum) | `'active'/'paused'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 16. `loans`
- **Propósito**: Registro y amortización de pasivos / préstamos personales o bancarios.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `loan_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre del préstamo |
| `creditor` | `TEXT` | `NOT NULL` | `String` | Prestamista / Acreedor |
| `loan_type` | `TEXT` | `NOT NULL DEFAULT 'personal'` | `LoanType` (Enum) | `'personal'/'auto'/'hipoteca'` |
| `initial_balance` | `TEXT` | `NOT NULL` | `BigDecimal` | Monto prestado inicial |
| `remaining_balance`| `TEXT` | `NOT NULL` | `BigDecimal` | Saldo insoluto restante |
| `interest_rate` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Tasa de interés anual |
| `scheduled_payment`| `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Mensualidad / cuota fija |
| `payment_frequency`| `TEXT` | `NOT NULL DEFAULT 'mensual'` | `String` | Frecuencia de abono |
| `start_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de desembolso |
| `due_date` | `TEXT` | Opcional | `LocalDate` | Fecha de vencimiento final |
| `next_payment_date`| `TEXT` | Opcional | `LocalDate` | Próximo pago exigible |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (...)` | `LoanStatus` (Enum) | `'active'/'paid'/'default'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 17. `subscriptions`
- **Propósito**: Suscripciones y servicios periódicos domiciliados.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `sub_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre del servicio |
| `merchant` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Empresa / Plataforma |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Cargo periódico |
| `frequency` | `TEXT` | `NOT NULL DEFAULT 'mensual'` | `String` | Periodicidad |
| `billing_day` | `INTEGER` | `NOT NULL DEFAULT 1` | `int` | Día de cobro |
| `next_billing_date`| `TEXT` | `NOT NULL` | `LocalDate` | Próxima fecha de cargo |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría |
| `payment_method` | `TEXT` | `NOT NULL DEFAULT 'tarjeta_credito'` | `PaymentMethod` (Enum) | Método de cargo |
| `account_id` | `TEXT` | `REFERENCES accounts(id) ON DELETE SET NULL` | `String` | Cuenta débito |
| `card_id` | `TEXT` | `REFERENCES credit_cards(id) ON DELETE SET NULL` | `String` | Tarjeta de crédito |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `String` | Estado |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Comentarios |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 18. `savings_goals`
- **Propósito**: Metas de ahorro e inversión que computan para el cálculo de patrimonio neto.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `goal_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre de la meta |
| `target_amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Meta monetaria final |
| `current_amount` | `TEXT` | `NOT NULL DEFAULT '0.00'` | `BigDecimal` | Saldo ahorrado actual |
| `start_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha de inicio |
| `target_date` | `TEXT` | `NOT NULL` | `LocalDate` | Fecha objetivo |
| `linked_account_id`| `TEXT` | `REFERENCES accounts(id) ON DELETE SET NULL` | `String` | Cuenta vinculada |
| `contribution_frequency`| `TEXT`| `NOT NULL DEFAULT 'mensual'` | `String` | Frecuencia de aporte |
| `asset_type` | `TEXT` | `NOT NULL DEFAULT 'meta_ahorro'` | `AssetType` (Enum) | `'cetes_bonos'/'fondo'/'ahorro'` |
| `include_in_net_worth`| `INTEGER`| `NOT NULL DEFAULT 1` | `boolean` | 1 si suma al patrimonio |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `String` | Estado |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 19. `notifications`
- **Propósito**: Sistema in-app de notificaciones financieras y alertas de vencimiento.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `notif_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `notification_type`| `TEXT` | `NOT NULL` | `NotificationType` (Enum)| `'card_cut'/'budget_alert'/etc.` |
| `priority` | `TEXT` | `NOT NULL DEFAULT 'high'` | `NotificationPriority` (Enum)| `'info'/'warning'/'high'` |
| `title` | `TEXT` | `NOT NULL` | `String` | Título de la notificación |
| `message` | `TEXT` | `NOT NULL` | `String` | Mensaje descriptivo |
| `related_date` | `TEXT` | Opcional | `LocalDate` | Fecha asociada al evento |
| `reference_type` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Entidad relacionada |
| `reference_id` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | ID de entidad relacionada |
| `is_read` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si fue leída |
| `is_dismissed` | `INTEGER` | `NOT NULL DEFAULT 0` | `boolean` | 1 si fue descartada |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |

---

### 20. `audit_logs`
- **Propósito**: Registro histórico inmutable de trazabilidad y cambios de estado en entidades financieras.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `aud_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Usuario responsable |
| `entity_type` | `TEXT` | `NOT NULL` | `String` | Ej. `'msi_purchase'/'payment'` |
| `entity_id` | `TEXT` | `NOT NULL` | `String` | ID de la entidad afectada |
| `action` | `TEXT` | `NOT NULL` | `String` | Ej. `'create'/'status_change'` |
| `before_json` | `TEXT` | `NOT NULL DEFAULT '{}'` | `String` (JSONB) | Snapshot previo |
| `after_json` | `TEXT` | `NOT NULL DEFAULT '{}'` | `String` (JSONB) | Snapshot posterior |
| `reason` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Motivo de la acción |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp inmutable |

---

### 21. `insurance_policies`
- **Propósito**: Pólizas de seguros especializadas con tipo de cobertura, suma asegurada y deducible.

| Columna | Tipo SQLite | Restricciones | Tipo Java / JPA | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | `String` | Prefijo `ins_` |
| `user_id` | `TEXT` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | `String` | Propietario |
| `name` | `TEXT` | `NOT NULL` | `String` | Nombre de la póliza |
| `insurer` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Compañía aseguradora |
| `insurance_type` | `TEXT` | `NOT NULL DEFAULT 'auto' CHECK (...)` | `InsuranceType` (Enum) | `'auto'/'gastos_medicos'/'vida'/'hogar'/'dispositivos'/'mascotas'/'otro'` |
| `policy_number` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Número de póliza |
| `covered_item` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Bien o persona asegurada |
| `amount` | `TEXT` | `NOT NULL` | `BigDecimal` | Prima mensual o periódica |
| `frequency` | `TEXT` | `NOT NULL DEFAULT 'mensual'` | `FrequencyType` (Enum) | Periodicidad de cobro |
| `billing_day` | `INTEGER` | `NOT NULL DEFAULT 1` | `int` | Día de cargo |
| `start_date` | `TEXT` | `NOT NULL` | `LocalDate` | Inicio de vigencia |
| `end_date` | `TEXT` | Opcional | `LocalDate` | Fin de vigencia |
| `next_billing_date`| `TEXT` | `NOT NULL` | `LocalDate` | Próxima fecha de cobro |
| `payment_method` | `TEXT` | `NOT NULL DEFAULT 'tarjeta_credito'` | `PaymentMethod` (Enum) | Método de pago |
| `account_id` | `TEXT` | `REFERENCES accounts(id) ON DELETE SET NULL` | `String` | Cuenta débito |
| `card_id` | `TEXT` | `REFERENCES credit_cards(id) ON DELETE SET NULL` | `String` | Tarjeta crédito |
| `category_id` | `TEXT` | `REFERENCES categories(id) ON DELETE SET NULL` | `String` | Categoría asignada |
| `deductible_info` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Información de deducible |
| `auto_renew` | `INTEGER` | `NOT NULL DEFAULT 1` | `boolean` | Renovación automática |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `InsuranceStatus` (Enum)| `'active'/'cancelled'/'expired'` |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | `String` | Notas |
| `created_at` | `TEXT` | `NOT NULL` | `Instant` | Timestamp |
