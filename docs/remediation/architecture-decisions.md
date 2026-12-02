# Decisiones Arquitectónicas y Análisis de Dominio para Remediación

**Autores**: Arquitecto Spring Boot & Analista de Dominio  
**Fecha**: `2026-12-01`  
**Base verificada**: Commit `3ea0ef81c8416940566135fae4631c704942d9c9` y referencia Python `../Expenses/`

---

## 1. Decisiones Arquitectónicas (Especificación de Remediación)

### ADR-REM-01: Contrato JSON Unificado (`snake_case` + Decimal String)
- **Problema**: DTOs de Fase 3 serializan en `snake_case` con montos string (`"9900.00"`), mientras DTOs de Fase 4 serializan en `camelCase` con números JSON (`9900.00`, `0`), provocando conversión temprana a `double` IEEE-754 en clientes JS/TS e incompatibilidad con `static/app.js` y `docs/openapi.yaml`.
- **Decisión**:
  1. Configurar `spring.jackson.property-naming-strategy: SNAKE_CASE` global en `application.yml` y estandarizar todos los `@RequestParam` a `snake_case` (`month_year`, `card_id`, `include_archived`, `since_timestamp`).
  2. Crear serializador y deserializador Jackson (`@MoneyDecimal` / módulo Jackson global para `BigDecimal` monetario) que emita siempre strings decimales exactos de 2 decimales (`"0.00"`) vía `MoneyUtils.format()` y **rechace tokens numéricos flotantes JSON (`VALUE_NUMBER_FLOAT`)** para impedir que los clientes envíen flotantes binarios.
  3. Alinear `docs/openapi.yaml` con todas las rutas reales y añadir pruebas automáticas de contrato HTTP (`MockMvc`).

### ADR-REM-02: Idempotencia Atómica con `request_hash` y Alcance Compuesto
- **Problema**: `idempotency_records` tiene PK global `idempotency_key` sin `user_id` ni `endpoint`, carece de `request_hash`, commitea en transacción separada en `ExpenseController` y se ignora en Fase 4.
- **Decisión**:
  1. Migración `V3`: recrear `idempotency_records` con PK compuesta `(user_id, endpoint, idempotency_key)`, columna `request_hash VARCHAR(64)` (SHA-256 de payload canonizado + parámetros de ruta) y `status VARCHAR(20)`.
  2. `IdempotentExecutionService`: ejecutar dentro de `TransactionTemplate` (`PROPAGATION_REQUIRES_NEW`, `READ_COMMITTED`): `INSERT IN_PROGRESS` inmediato (barrera exclusiva por PK) $\rightarrow$ operación financiera (`FOR UPDATE`) $\rightarrow$ `UPDATE COMPLETED` con respuesta serializada, todo en un único `COMMIT`.
  3. Reutilizar clave con payload diferente (`request_hash` distinto) retorna **`HTTP 409 Conflict`** RFC 9457 (`FIN_IDEMP_PAYLOAD_MISMATCH`).
  4. TTL de **24 horas** (`expires_at = created_at + 24h`) con limpieza programada `@Scheduled`.

### ADR-REM-03: Estrategia Selectiva de Concurrencia (`PESSIMISTIC_WRITE` vs `@Version`)
- **Invariantes monetarios acumulativos (`AccountEntity`, `CreditCardEntity`)**: `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) en toda mutación de saldo o deuda (`ExpenseService`, `TransferService`, `CardPaymentService`, `MsiService`, cancelaciones y conciliaciones).
  - Prevención de deadlocks: en `TransferService`, ordenar adquisición de locks por ID lexicográfico (`min(fromId, toId)` antes que `max(fromId, toId)`). En `CardPaymentService`, bloquear siempre `AccountEntity` antes que `CreditCardEntity`.
- **Entidades editables multi-dispositivo (`CategoryEntity`, `BudgetEntity`, `AccountEntity`, `CreditCardEntity`, `TransactionEntity`)**: columna `version BIGINT NOT NULL DEFAULT 1` con `@Version` optimista. `ExpenseService` no adquiere `FOR UPDATE` sobre `categories` ni `budgets`.

### ADR-REM-04: Semántica Transaccional de `SyncService.processBatch()` e Incremental `sync/pull`
- **Aislamiento por mutación**: Eliminar `@Transactional` de `SyncService.processBatch()`. Cada mutación del lote (máximo 100 por lote) corre en su propia transacción `PROPAGATION_REQUIRES_NEW` vía `TransactionTemplate`, evitando que una mutación rechazada provoque `UnexpectedRollbackException` sobre las válidas.
- **Estados de salida**: `APPLIED`, `IDEMPOTENT_REPLAY` (preservando `temporary_id`, `canonical_id` y `server_version`), `REJECTED`, `REQUIRES_RESOLUTION` (cuando `base_version != entity.version` según `P-11`, retornando `server_state`), y `RETRYABLE_ERROR`.
- **Incremental `sync/pull` y Tombstones**: Añadir `updated_at` y `deleted_at` en `V3`; `GET /api/v1/sync/pull?since_timestamp=` filtra por `updated_at >= sinceTimestamp` y retorna bajas lógicas en `tombstones` bajo transacción `@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)`.

### ADR-REM-05: Manejo de Errores RFC 9457 y Protección de Datos Sensibles
- Mapear en `GlobalExceptionHandler`: `NoResourceFoundException` / `NoHandlerFoundException` $\rightarrow$ `404`; `HttpMessageNotReadableException` / `MissingRequestHeaderException` / `MethodArgumentTypeMismatchException` $\rightarrow$ `400` con mensajes saneados; `AccessDeniedException` $\rightarrow$ `403`; `HttpRequestMethodNotSupportedException` $\rightarrow$ `405`; conflictos de idempotencia/locks/integridad $\rightarrow$ `409`; fallback `Exception` $\rightarrow$ **`500` opaco con `trace_id` UUID sin exponer `ex.getMessage()`**.
- Bloquear explícitamente campos JSON prohibidos (`cvv`, `cvc`, `nip`, `pin`, `pan`, `card_number`, `numero_tarjeta`) y patrones de 15-16 dígitos en peticiones de tarjetas (`RN-CRD-04`).

---

## 2. Hallazgos del Analista de Dominio (`../Expenses` vs `docs/`)

1. **Categorías base (`db.py` vs `docs/02`)**: [`../Expenses/backend/db.py#L16-L43`](../../../Expenses/backend/db.py) siembra **23 categorías** (`14` de gasto + `9` de ingreso), no 46. El número 46 en `migration-audit/` provino de un error histórico de conteo.
2. **PBKDF2 y TTL en Python (`auth.py`)**: [`../Expenses/backend/auth.py#L26`](../../../Expenses/backend/auth.py) usa `120_000` iteraciones PBKDF2 y `14` días de sesión (`timedelta(days=14)`), mientras `docs/02` documentó `210_000` iteraciones y `7` días, y `AuthService.java` usa `210_000` iteraciones y `30` días.
3. **Sobregiros (`RN-ACC-03`)**: Python permite saldo negativo en gastos, transferencias y pagos de tarjeta, y no valida límite en tarjetas; `docs/02#L49` exige permitir saldo negativo en transferencias con alerta; Spring Boot actual permite sobregiro en `ExpenseService` (débito) pero lo bloquea en `TransferService`, `CardPaymentService` y tarjetas de crédito. Adicionalmente, la alerta `"Saldo Bajo o Crítico"` (`< $500.00`) descrita en `business-rules.md#L41` no existe en `../Expenses/backend/exports_and_notifications.py` (donde solo existe alerta de saldo negativo en proyecciones futuras).
4. **Reglas MSI pendientes de afinar**: `P-01`, `P-03` y `P-04` están aprobadas en `PROGRESS.md`, pero falta confirmar si el pago general de tarjeta concilia solo cuotas `facturada`/`vencida` o también `futura`, el orden frente a compras revolventes ante pagos parciales, y la prohibición/permiso del cambio manual de estado de cuota (`C-02`).

---

## 3. Decisiones Confirmadas por el Usuario (`2026-12-01`)

El usuario resolvió explícitamente las contradicciones detectadas antes de iniciar la remediación:

1. **Política de sobregiros (`REM-10` / `RN-ACC-03`)**:
   - **Permitir saldo negativo** en cuentas (`debito`, `efectivo`, `nomina`, `ahorro`) para gastos, transferencias y pagos a tarjeta, emitiendo bandera/alerta de saldo bajo cuando el saldo resultante sea `< $500.00` (o negativo).
   - **Mantener bloqueo estricto** en gastos y compras MSI con **tarjeta de crédito** cuando el importe supere `available_credit` (`HTTP 422`).
2. **Catálogo base de categorías (`REM-11` / `REQ-AUTH-01`)**:
   - Sembrar las **23 categorías reales** de `../Expenses/backend/db.py` (`14` de gasto + `9` de ingreso) al registrar cada usuario y corregir la errata histórica de `"46"` en `docs/`.
3. **Duración (TTL) oficial de sesión Bearer (`REM-12` / `REQ-AUTH-02`)**:
   - **7 días** (`SESSION_EXPIRATION_DAYS = 7`), con revocación en `/logout` y persistencia offline local si vence sin red.
4. **Alcance Web SPA (`REM-03` / `REM-13`)**:
   - Ceñirse estrictamente al alcance MVP de `docs/07` (`cuentas`, `transferencias`, `ingresos/nómina`, `gastos`, `categorías`, `tarjetas`, `MSI`, `presupuestos`, `dashboard`, `offline/sync` y `CSV/XLSX`), **ocultando** en el menú Web los módulos diferidos y los intermedios (`calendario`, `ahorro`, `suscripciones`, `reportes`, `seguros`, `deudas`, `proyecciones`, `PDF`) hasta Post-MVP.

