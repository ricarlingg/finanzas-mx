# Trazabilidad de Documentación, Requisitos y Decisiones

**Commit base revisado**: `aebc93e18e30bd8a1795b3914706f8b359bc044d`  
**Fecha de revisión**: `2026-12-01`

---

## 1. Índice Documental (Originales vs Versiones Finales Derivadas)

Todos los archivos de auditoría original permanecen intactos en `migration-audit/`. Los documentos derivados y contratos viven en `docs/`.

| Tema Solicitado | Documentación Original (`migration-audit/`) | Versiones Derivadas / Finales (`docs/` y código) | Clasificación y Vigencia Real |
| :--- | :--- | :--- | :--- |
| **Arquitectura actual** | [`../../migration-audit/architecture-current.md`](../../migration-audit/architecture-current.md) | [`../01-indice-maestro-y-trazabilidad.md`](../01-indice-maestro-y-trazabilidad.md#L69-L74) | Vigente como referencia del sistema original Python/SQLite en `../Expenses`. |
| **Reglas de negocio** | [`../../migration-audit/business-rules.md`](../../migration-audit/business-rules.md) (`RN-*`) | [`../02-requisitos-trazables-y-criterios-aceptacion.md`](../02-requisitos-trazables-y-criterios-aceptacion.md), [`../05-registro-preguntas-abiertas-y-contradicciones.md`](../05-registro-preguntas-abiertas-y-contradicciones.md) | **Requisitos confirmados** (`RN-ACC-01..03`, `RN-INC-01..02`, `RN-EXP-01..02`, `RN-CRD-01..04`, `RN-MSI-01..03`, `RN-BUD-01`, `RN-PAT-01`, `RN-NUM-01`) + contradicciones detectadas (`RN-MSI-04`). |
| **Diccionario de datos** | [`../../migration-audit/data-dictionary.md`](../../migration-audit/data-dictionary.md) (21 tablas) | [`../../src/main/resources/db/migration/V1__initial_schema.sql`](../../src/main/resources/db/migration/V1__initial_schema.sql) (7 tablas), [`V2__mvp_modules.sql`](../../src/main/resources/db/migration/V2__mvp_modules.sql) (5 tablas) | Parcialmente implementado: solo 12 tablas existen en Flyway (`idempotency_records` es nueva; faltan 10 tablas del diccionario original). |
| **Relaciones entre entidades** | [`../../migration-audit/entity-relationship.mmd`](../../migration-audit/entity-relationship.mmd) | Vistas en `V1` y `V2` + [`../08-arquitectura-fase-2-contratos-y-slice-vertical.md`](../08-arquitectura-fase-2-contratos-y-slice-vertical.md#L147-L230) | Modelo original completo (21 entidades); en Spring Boot solo se modeló el subconjunto MVP de 12 tablas. |
| **Inventario funcional** | [`../../migration-audit/functional-inventory.md`](../../migration-audit/functional-inventory.md) (20 módulos, 50 endpoints) | [`../01-indice-maestro-y-trazabilidad.md`](../01-indice-maestro-y-trazabilidad.md#L108-L134), [`../04-matriz-funcionalidades-online-offline.md`](../04-matriz-funcionalidades-online-offline.md) | Referencia funcional completa; el alcance MVP redujo la primera etapa a 8 paquetes de dominio (`docs/07`). |
| **Plan de migración** | [`../../migration-audit/migration-plan.md`](../../migration-audit/migration-plan.md) (8 fases P0..P7) | [`../07-alcance-mvp-y-plan-fases.md`](../07-alcance-mvp-y-plan-fases.md) (Fase 0 + Fases 1..6), [`../PROGRESS.md`](../PROGRESS.md) | **Sustituido por plan por fases** que añade soporte offline y clientes iOS/Android. |
| **Preguntas abiertas y contradicciones** | [`../../migration-audit/open-questions.md`](../../migration-audit/open-questions.md) (`P-01`..`P-09`) | [`../05-registro-preguntas-abiertas-y-contradicciones.md`](../05-registro-preguntas-abiertas-y-contradicciones.md) (`C-01`..`C-06`, `P-01`..`P-11`), [`../PROGRESS.md`](../PROGRESS.md#L64-L74) | `P-01`..`P-11` fueron marcadas como aprobadas según recomendaciones del agente; varias siguen **sin implementación en código**. |
| **Arquitectura Spring propuesta** | [`../../migration-audit/proposed-spring-architecture.md`](../../migration-audit/proposed-spring-architecture.md) | [`../06-arquitectura-clientes-multiplataforma-y-sync.md`](../06-arquitectura-clientes-multiplataforma-y-sync.md), [`../08-arquitectura-fase-2-contratos-y-slice-vertical.md`](../08-arquitectura-fase-2-contratos-y-slice-vertical.md), [`../openapi.yaml`](../openapi.yaml) | Aprobada como Monolito Modular; `docs/openapi.yaml` presenta desalineación parcial con los controladores finales. |
| **Operación y despliegue** | *(No existía en auditoría original)* | [`../09-seguridad-operaciones-y-despliegue.md`](../09-seguridad-operaciones-y-despliegue.md) | Documento operativo; incluye referencia no implementada a Spring Boot Actuator. |

---

## 2. Distinción de Requisitos Confirmados, Propuestas, Cambios Aprobados y Pendientes

### 2.1 Requisitos Confirmados del Núcleo Financiero
- `RN-NUM-01`: Cero `float`/`double`; `BigDecimal` escala 2 `HALF_UP` en Java y `NUMERIC(14,2)` en SQL.
- `RN-ACC-01`, `RN-ACC-02`, `RN-EXP-01`, `RN-EXP-02`: Determinismo de saldos por estado `completed`, transferencias contablemente neutras, gasto con tarjeta no debita efectivo, detector pasivo de duplicados $\pm 2$ días.
- `RN-CRD-03`, `RN-CRD-04`: Pago de tarjeta sin duplicar gasto y prohibición estricta de PAN (> 4 dígitos), CVV o NIP.
- `RN-MSI-01`, `RN-MSI-02`, `RN-MSI-03`: Gasto único MSI, reparto al centavo con ajuste en cuota $N$, y regla de marcar cuotas pasadas como pagadas por defecto sin flujo bancario.
- `RN-PAT-01`: Patrimonio neto = Activos reales − Pasivos reales (crédito disponible aislado).
- `RN-BUD-01`: Presupuestos por categoría y alertas 70% / 90% / 100%.

### 2.2 Decisiones y Cambios Aprobados (`P-01` a `P-11` y alcance MVP)

| ID | Decisión Aprobada (`docs/PROGRESS.md` / historial) | Estado Real en Código |
| :--- | :--- | :--- |
| **P-01** | Columna `payment_origin` en `msi_installments` | **PARCIAL / DEFECTUOSA**: Columna existe en `V2` y `MsiInstallmentEntity`, pero `MsiService` asigna `'historical_default'` a cuotas futuras nuevas en lugar de `'unpaid'`; `CardPaymentService` asigna `'card_statement_payment'` (no `'app_payment'`). |
| **P-02** | `@Scheduled` mensual para ventana móvil de nómina 12 meses | **NO IMPLEMENTADO**: No existen tablas `recurring_incomes`/`scheduled_incomes` ni jobs `@Scheduled`. |
| **P-03** | Conciliación automática FIFO de cuotas MSI al pagar tarjeta | **IMPLEMENTADO Y PROBADO**: `CardPaymentService` liquida en orden `estimated_date ASC` las cuotas en estado `futura` (aunque no cubre cuotas en estado `facturada` ni usa `billing_cycles`). |
| **P-04** | Liquidación anticipada de MSI exigiendo cuenta bancaria real (Opción A) | **NO IMPLEMENTADO**: No existe endpoint ni servicio de liquidación anticipada (`early_payoff`). |
| **P-05** | Tokens opacos Bearer en BD con hash SHA-256 (Opción A) | **IMPLEMENTADO Y PROBADO**: `user_sessions.token_hash` (64 hex SHA-256). Desviación: TTL de 30 días en código vs 7 días en `REQ-AUTH-02`. |
| **P-06** | `JSONB` para divisiones de gasto (`splits`) | **NO IMPLEMENTADO**: `transactions` en `V1` no tiene `split_details_json`. |
| **P-07** | Web SPA embebida en `src/main/resources/static/` (Opción A) | **PARCIAL / INOPERANTE**: Archivos copiados en `static/`, pero `app.js` llama rutas inexistentes y devuelve HTTP 500 en backend. |
| **P-08** | Migración transparente a Argon2id al iniciar sesión | **NO IMPLEMENTADO**: Solo existe PBKDF2-HMAC-SHA256 en `SecurityUtils`. |
| **P-09** | Cabecera `Idempotency-Key` en operaciones de mutación | **PARCIAL**: Implementado en `ExpenseController` y `SyncService`, pero **ignorado** en `TransferController`, `MsiController`, `CardController.executePayment`, `AccountController` y `BudgetController`. |
| **P-10** | Clientes móviles React Native / Expo con SQLite + SQLCipher | **NO VERIFICADO / INCOMPLETO**: Solo archivos TSX/JS sueltos y simulación en memoria; sin `expo-sqlite` real ni compilación. |
| **P-11** | Política `requiere_resolución` para conflictos críticos | **NO IMPLEMENTADO**: `SyncService` no detecta versiones/conflictos ni retorna `requiere_resolución`; `SyncPullResponse` devuelve `tombstones = emptyList()`. |

### 2.3 Preguntas / Ambigüedades Que Siguen Abiertas en la Práctica
1. **Sobregiros en cuentas (`RN-ACC-03` vs `TransferService`/`ExpenseService`)**: `REQ-ACC-02` indica permitir saldo negativo en transferencias con alerta, pero `TransferService` rechaza transferencias con saldo insuficiente y `ExpenseService` permite saldo negativo en débito sin generar alerta. No hay decisión unificada documentada.
2. **Alineación de formato JSON (`snake_case` + strings vs `camelCase` + números)**: Endpoints de Fase 3 usan `snake_case` y montos como string (`"10000.00"`), mientras endpoints de Fase 4 usan `camelCase` y montos como número JSON (`9900.00`).
3. **Alcance definitivo de Fase 4 para Web SPA**: No está definido si se adaptará `static/app.js` al subconjunto MVP o si se implementarán los 12 módulos faltantes del sistema Python original (`categories`, `incomes`, `loans`, `subscriptions`, `insurances`, `savings`, `exports`, `audit`).

---

## 3. Matriz de Trazabilidad: Requisito → Implementación → Prueba → Resultado

| ID Requisito | Descripción Resumida | Implementación en Repositorio | Evidencia de Prueba | Resultado / Estado |
| :--- | :--- | :--- | :--- | :--- |
| **REQ-AUTH-01** | Registro con PBKDF2 (210k) + normalización email + **siembra 46 categorías** | `AuthService.register()`, `SecurityUtils.hashPassword()` (sí); siembra 46 categorías (**no**) | Smoke test `[4]` (`local-http-smoke-test.txt`) y `sync/pull` muestra `categories: []` | **PARCIAL** (Registro y PBKDF2 OK; falta siembra de 46 categorías y `Argon2id` P-08) |
| **REQ-AUTH-02** | Token Bearer con TTL 7 días y revocación inmediata en `/logout` | `AuthService`, `TokenAuthenticationFilter`, `SecurityConfig` (TTL real = **30 días**) | Smoke test `[2]`, `[4]`, `[13]` (`401` sin token y tras `logout`) | **PARCIAL** (Auth y revocación verificadas; TTL es 30d en vez de 7d; sin test unitario JUnit) |
| **REQ-ACC-01** | Saldo determinado exclusivamente por transacciones `completed` | `AccountService`, `ExpenseService`, `TransferService`, `CardPaymentService` (sin método de recálculo batch) | `ExpenseServiceTest` (mock), Smoke test `[6]`, `[9]`, `[10]` | **PARCIAL** (Mutación incremental funciona; no hay recálculo determinista ni movimientos `scheduled`) |
| **REQ-ACC-02** | Transferencias propias neutras (`transfer_out` / `transfer_in`) | `TransferService.executeTransfer()`, `TransferController`, `V2__mvp_modules.sql` | `TransferServiceTest` (3 mocks) + Smoke test `[5]` (`HTTP 201`) | **VERIFICADA EN BACKEND** (Con desviación frente a `RN-ACC-03`: bloquea saldo negativo; sin idempotencia en controlador) |
| **REQ-INC-01** | Nóminas recurrentes México (`catorcenal`, `quincenal_15_ultimo`) | **SIN IMPLEMENTACIÓN** | Ninguna | **SIN COBERTURA** |
| **REQ-EXP-01** | Gasto tarjeta devenga gasto sin descontar efectivo bancario | `ExpenseService.createExpense()` (con `@Lock PESSIMISTIC_WRITE`) | `ExpenseServiceTest` (4 mocks) + Smoke test `[9]`-`[10]` (débito) | **VERIFICADA EN BACKEND** (Pendiente prueba HTTP para gasto tarjeta) |
| **RN-EXP-02** | Detección pasiva de duplicados $\pm 2$ días | `ExpenseService` + `TransactionRepository.findPotentialDuplicates()` | **NO PROBADA** en `ExpenseServiceTest` (mock retorna `emptyList()`) | **SIN COBERTURA DE PRUEBA** |
| **REQ-CRD-01** | Fechas dinámicas de corte y pago (+20 días) en México | **SIN IMPLEMENTACIÓN** (`CreditCardEntity` solo guarda `cut_day`, sin `billing_cycles` ni `due_date`) | Ninguna | **SIN COBERTURA** |
| **REQ-CRD-02** | Pago de tarjeta descuenta cuenta y reduce deuda sin duplicar gasto | `CardPaymentService.executePayment()`, `CardController` | `CardPaymentServiceTest` (2 mocks) + Smoke test `[7]` (`HTTP 201`, conciliación 2 MSI FIFO) | **VERIFICADA EN BACKEND** (Sin idempotencia ni `PESSIMISTIC_WRITE`) |
| **REQ-CRD-03** | Prohibición estricta de PAN (>4 dígitos), CVV y NIP | `V1__initial_schema.sql` (`last_four VARCHAR(4)`), `CreateCreditCardRequest` (`@Pattern`), `CreditCardService` | `test-concurrency-and-security.js` [1] + Smoke test `[8]` (`HTTP 400` con 16 dígitos) | **PARCIAL** (Rechaza `last_four` > 4; no rechaza explícitamente campos JSON desconocidos `cvv`/`nip` si se envían extra) |
| **REQ-MSI-01** | Compra MSI: gasto único + reparto exacto centavos en cuota $N$ | `MsiService.createMsiPurchase()`, `MsiController` | `MsiServiceTest` (3 mocks: 3 y 6 meses) + Smoke test `[6]` (`33.33, 33.33, 33.34`) | **VERIFICADA EN BACKEND** |
| **REQ-MSI-02** | Cuotas pasadas MSI marcadas por defecto (`historical_default`) | **DEFECTUOSA**: `MsiService` no soporta `auto_mark_past_paid` y asigna `historical_default` a cuotas futuras | Smoke test `[6]` evidencia `"paymentOrigin":"historical_default","status":"futura"` | **NO VERIFICADA / DEFECTUOSA** |
| **RN-BUD-01** | Presupuestos mensuales con alertas 70%, 90%, 100% | `BudgetService`, `BudgetResponse`, `BudgetController` | `BudgetAndAnalyticsServiceTest` (1 mock para 75% `warning_70`; faltan 90% y 100% en JUnit); `test-mobile-suite.js` (inline JS) | **PARCIAL** (Falta prueba HTTP de `/api/v1/budgets` y cobertura de 90%/100% en backend) |
| **REQ-PAT-01** | Patrimonio neto aislando crédito disponible + Dashboard 12 KPIs | `AnalyticsService.calculateDashboardKpis()`, `DashboardKpisResponse` | `BudgetAndAnalyticsServiceTest` (1 mock) + Smoke test `[12]` (`HTTP 200`, `netWorth=9900`, crédito `20000` aislado) | **VERIFICADA EN BACKEND** |
| **REQ-SYNC-01** | `Idempotency-Key` (24h) en mutaciones financieras sin duplicados | `IdempotencyService` + `ExpenseController` + `SyncService` | `IdempotencyServiceTest` (3 mocks) + Smoke test `[9]` (`2x POST /expenses`) y `[3b]` (`sync/batch` `IDEMPOTENT_REPLAY`) | **PARCIAL** (Funciona en `/expenses` y `/sync/batch`; ausente en `/transfers`, `/msi/purchases`, `/cards/{id}/payments`) |
| **REQ-SYNC-02** | Cola offline persistente en clientes (SQLite/IndexedDB) + sync | `mobile/src/services/offlineSyncEngine.js` (solo en memoria, sin SQLite), `SyncController` | `test-offline-sync-harness.js` (7/7 en memoria) + Smoke test `[3a]` muestra incompatibilidad `MobileApiClient` vs backend | **PARCIAL / NO VERIFICADA EN CLIENTES REALES** |
| **Web SPA** | Interfaz web integrada en `/static/` conectada al backend | `src/main/resources/static/{index.html,styles.css,app.js}` | Smoke test `[1]` (`GET /` 200), `[11]` (`/api/categories` 500), `[12]` (`/api/dashboard` 500) | **FALLA EN INTEGRACIÓN** |
| **Apps iOS / Android** | Compilación y ejecución en React Native / Expo con SQLite/SQLCipher | Archivos TSX/JS en `mobile/`; sin `node_modules`, sin SQLite real, sin compilación | `mobile/test-mobile-suite.js` (4/4 JS puro sin UI ni Expo) | **SIN COBERTURA REAL / NO VERIFICADA** |
