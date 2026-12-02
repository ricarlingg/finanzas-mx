# Plan de Corrección Ejecutable (`remediation-plan.md`)

**Versión base**: `3ea0ef81c8416940566135fae4631c704942d9c9` (`main`)  
**Última actualización**: `2026-12-02`

Estados válidos por incidencia: `Pendiente`, `Bloqueada (Decisión)`, `En curso`, `Implementada (Pendiente verificación)`, `Cerrada (Verificada)`, `Bloqueada (Entorno)`.

---

## 1. Inventario de Incidencias, Riesgos y Funciones Faltantes

### Bloque 1 — Defectos Confirmados (Evidencia directa en `docs/review/`)

| ID | Prioridad | Tipo | Resumen e Incidencia Origen | Agente Responsable | Estado | Commit |
| :--- | :-: | :--- | :--- | :--- | :---: | :---: |
| **REM-01** | **P0 (Crítica)** | Defecto confirmado | **Error de signo en `toCents()`**: `"-1.50"` se convierte en `-50n` y `"-0.50"` en `+50n`; falta validación de precisión (>2 decimales) y entradas inválidas. (`mobile/src/utils/money.js`, `offlineSyncEngine.js`) | Implementador + Verificador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-02** | **P0 (Crítica)** | Defecto confirmado | **Inconsistencia de contratos JSON y OpenAPI**: Fase 4 unificada a `snake_case` + `@MoneyDecimal` strings; `JacksonConfig` rechaza flotantes JSON también en DTOs `String`; `docs/openapi.yaml` alineado (`KI-01`, `KI-07`). | Arquitecto + Implementador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-03** | **P0 (Crítica)** | Defecto confirmado | **Web SPA embebida inoperante tras login**: `static/app.js` llama `/api/categories`, `/api/dashboard`, `/api/cards/pay`, `/api/msi`, lee `data.error` en vez de `ProblemDetail`, y expone módulos inexistentes (`KI-01`). | Implementador + Verificador | `Pendiente (Entrega 3 — alcance MVP confirmado)` | - |
| **REM-04** | **P0 (Crítica)** | Defecto confirmado | **Idempotencia incompleta y no atómica**: `V3` PK compuesta `(user_id, endpoint, idempotency_key)` + `request_hash`; `IdempotentExecutionService` con barrera `IN_PROGRESS` ACID y `409` ante payload distinto (`KI-05`). | Arquitecto + Implementador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-05** | **P0 (Crítica)** | Defecto confirmado | **Concurrencia sin bloqueo uniforme**: `PESSIMISTIC_WRITE` (`FOR UPDATE`) en `TransferService` (orden lexicográfico), `CardPaymentService` (`Account`->`Card`), `MsiService` y `ExpenseService`, verificado multi-hilo (`KI-05`). | Arquitecto + Implementador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-06** | **P1 (Alta)** | Defecto confirmado | **Reglas MSI defectuosas (`KI-03`)**: `payment_origin` (`'unpaid'`, `'historical_default'`, `'app_payment'`, `'early_settlement'`), `payment_id` en `V3`, `auto_mark_past_paid`, y `POST /api/v1/msi/purchases/{id}/early-payoff` (`P-04`). | Analista + Implementador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-07** | **P1 (Alta)** | Defecto confirmado | **Errores HTTP y fugas en `GlobalExceptionHandler` (`KI-02`, `KI-09`)**: RFC 9457 `404`/`400`/`403`/`405`/`409` y `500` opaco con `trace_id`; rechazo `cvv`/`nip`/`pan` y PAN embebido (`FIN_SEC_CRD_004`). | Arquitecto + Implementador | `Cerrada (Verificada)` | Entrega 1 |
| **REM-08** | **P0 (Crítica)** | Defecto confirmado | **Desalineación de contrato y falta de persistencia real en `mobile/` (`KI-04`)**: `MobileApiClient` alineado (`client_id`, `snake_case`, `ProblemDetail`), `sqliteStore.js` con SQLite real + aislamiento por usuario verificado E2E (`10/10`); pendiente integración de pantallas `.tsx` en Entrega 4. | Arquitecto + Implementador | `En curso (Entrega 4: UI TSX)` | Entrega 2 |
| **REM-09** | **P1 (Alta)** | Defecto confirmado | **Semántica transaccional de `SyncService.processBatch()` (`KI-08`)**: `PROPAGATION_REQUIRES_NEW`, resolución intra-lote de IDs, `IDEMPOTENT_REPLAY` con `server_version`, conflictos `P-11` (`REQUIRES_RESOLUTION`), `sync/pull` incremental con `tombstones` y `/sync/status` verificados. | Arquitecto + Implementador | `Cerrada (Verificada)` | Entrega 2 |
| **REM-10** | **P1 (Alta)** | Contradicción confirmada | **Política de sobregiros y límite de crédito**: resuelta por usuario -> saldo negativo permitido en cuentas con `low_balance_alert` (`< $500.00`), y bloqueo estricto `422` en tarjetas de crédito. | Analista + Implementador | `Cerrada (Verificada)` | Entrega 1 |

### Bloque 2 — Funciones No Implementadas del Alcance Acordado

| ID | Prioridad | Tipo | Resumen e Incidencia Origen | Agente Responsable | Estado | Commit |
| :--- | :-: | :--- | :--- | :--- | :---: | :---: |
| **REM-11** | **P1 (Alta)** | No implementada | **Catálogo de 23 categorías reales y siembra al registrar (`KI-06`)**: falta `CategoryController` (`/api/v1/categories`) y siembra de las 23 categorías de `db.py` en `AuthService.register()` (confirmado por usuario). | Analista + Implementador | `Pendiente (Entrega 3)` | - |
| **REM-12** | **P1 (Alta)** | No implementada | **Reglas de autenticación**: alinear TTL de sesión a **7 días** (confirmado por usuario), implementar migración transparente a `Argon2id` (`P-08`), compatibilidad PBKDF2 `120k`/`210k`, y restringir `/demo-login` para piloto. | Analista + Implementador | `En curso (Entrega 1/3)` | - |
| **REM-13** | **P1 (Alta)** | No implementada | **Módulos MVP faltantes (`docs/07`)**: `GET /transactions`, `cancel`/`execute`, `reconcile` + recálculo determinista `RN-ACC-01`, `billing_cycles`/fechas de corte `REQ-CRD-01`, nóminas recurrentes (`REQ-INC-01` + `P-02`), `splits` JSONB (`P-06`), `budgets` periodos/global si aplica, exportaciones CSV/XLSX. | Implementador | `Pendiente (Entrega 3)` | - |
| **REM-14** | **P2 (Media)** | No implementada | **Observabilidad, migración SQLite→PG y operación (`docs/09`, `KI-07`)**: agregar `spring-boot-starter-actuator` (`/actuator/health`), migrador desde `finanzas_mx.sqlite3` con reconciliación, guía/prueba de backup-restore, CI reproducible y pruebas de carga `< 250 ms`. | Arquitecto + Implementador | `Pendiente (Entrega 5)` | - |

### Bloque 3 — Riesgos Pendientes de Reproducción

| ID | Prioridad | Tipo | Resumen y Motivo | Agente Responsable | Estado | Commit |
| :--- | :-: | :--- | :--- | :--- | :---: | :---: |
| **REM-15** | **P1 (Alta)** | Riesgo sin reproducir | **Comportamiento real contra PostgreSQL 16+**: bloqueos `PESSIMISTIC_WRITE`, índices compuestos, migraciones `V1`..`V3`, `JSONB` y concurrencia HTTP multi-hilo nunca probados fuera de H2. | Verificador | `Bloqueada (Entorno: sin Docker/psql)` | - |
| **REM-16** | **P1 (Alta)** | Riesgo sin reproducir | **Compilación y flujo real iOS / Android**: `mobile/` carece de `node_modules`, pruebas en emulador Android o simulador/dispositivo iOS con SQLite cifrado. | Implementador + Verificador | `Bloqueada (Entorno iOS/Android)` | - |
| **REM-17** | **P2 (Media)** | Riesgo sin reproducir | **Flujo E2E en navegador Web y rendimiento `< 250 ms`**: nunca probado en Chrome/Firefox real tras login ni bajo carga HTTP sostenida. | Verificador | `Pendiente (Entrega 3/5)` | - |

---

## 2. Ficha Detallada por Incidencia (Causa Raíz, Corrección y Aceptación)

### `REM-01` — Error de signo y validación en `toCents()` (`mobile/src/services/offlineSyncEngine.js`)
- **Evidencia actual**: `toCents("-1.50")` retorna `-50n` (`-1n * 100n + 50n`); `toCents("-0.50")` retorna `+50n`.
- **Requisitos afectados**: `RN-NUM-01`, `AGENTS.md` §1.
- **Causa raíz**: `split('.')` parsea `whole = BigInt("-1")` con signo negativo mientras `fraction = BigInt("50")` permanece positivo, y la suma `whole * 100n + fraction` resta la fracción al valor negativo en vez de aplicar el signo al total absoluto. Tampoco rechaza más de 2 decimales ni cadenas malformadas (`"abc"`, `""`, `"1.2.3"`, NaN, números binarios).
- **Corrección propuesta**: Extraer helper compartido `mobile/src/utils/money.js` (reexportado por `offlineSyncEngine.js`): validar estrictamente con regex `/^([+-])?(\d+)(?:\.(\d+))?$/` sobre `String`, rechazar `typeof !== 'string'` (o flotantes binarios), rechazar `> 2` decimales (o definir política explícita de rechazo estricto con error claro), calcular `absCents = BigInt(intPart) * 100n + BigInt(fracPadded)`, aplicar signo negativo solo si `sign === '-' && absCents > 0n`, y validar rango compatible con `NUMERIC(14,2)` (`[-99999999999999n, 99999999999999n]`, es decir $\pm 999,999,999,999.99$).
- **Pruebas de aceptación**: Pruebas automatizadas importando directamente `toCents`/`fromCents` del módulo real cubriendo `"0.00"`, `"100.50"`, `"-0.50"` (`-50n`), `"-1.50"` (`-150n`), saldo negativo tras operación, `> 2` decimales (`"1.234"`), entradas inválidas (`""`, `"abc"`, `"1..2"`, `1.5`, `null`), y límites `999999999999.99` / desbordamiento.

### `REM-02` — Unificación de Contratos JSON (`snake_case` + Decimal String) y OpenAPI
- **Evidencia actual**: `local-http-smoke-test.txt` L40 muestra `{"totalAssets":9900.00,...,"savingsRate":0}` (camelCase + número JSON) frente a `AccountResponse` (`"current_balance":"9900.00"`). `docs/openapi.yaml` no coincide con rutas reales.
- **Requisitos afectados**: `AGENTS.md` §1, `docs/06`, `docs/review/known-issues.md` `KI-01`/`KI-07`.
- **Causa raíz**: DTOs de Fase 4 omitieron `@JsonNaming(SnakeCaseStrategy)` y formateo string de `BigDecimal`; OpenAPI quedó congelado tras Fase 2.
- **Corrección propuesta**: Configurar `spring.jackson.property-naming-strategy: SNAKE_CASE`, introducir serializador/deserializador `@MoneyDecimal` que emita `"0.00"` exacto y rechace floats binarios JSON (`VALUE_NUMBER_FLOAT`), alinear `@RequestParam` a `snake_case`, actualizar `docs/openapi.yaml` contra los controladores reales y añadir pruebas de contrato HTTP (`MockMvc`) que comparen respuestas reales contra el esquema esperado.
- **Dependencias**: Ninguna (base para `REM-03` y `REM-08`).

### `REM-03` — Integración Web SPA (`src/main/resources/static/app.js`)
- **Evidencia actual**: `GET /api/categories` y `GET /api/dashboard` devuelven `HTTP 500` (`local-http-smoke-test.txt` [11]-[12]).
- **Causa raíz**: Copia sin adaptar de `../Expenses/frontend/app.js` con endpoints, wrappers JSON, manejo de errores (`data.error` vs `ProblemDetail.detail`) y 16 módulos incluyendo secciones Post-MVP o sin backend.
- **Corrección propuesta**: Adaptar `app.js` al contrato unificado `/api/v1/*`, reemplazar `Number()` por formateo string/BigInt para dinero, enviar `Idempotency-Key` + `client_tx_id`, implementar almacenamiento offline `IndexedDB` + caché de recursos estáticos (`Service Worker`) y adaptar la navegación para ocultar/marcar funciones diferidas fuera del MVP sin rutas rotas.
- **Dependencias**: `REM-02`, `REM-11`, `REM-13` y decisión de alcance intermedio.

### `REM-04` y `REM-05` — Idempotencia Atómica + Concurrencia Segura
- **Evidencia actual**: `V1` PK solo `idempotency_key`; sin `request_hash`; commits separados en `ExpenseController`; `TransferController`, `MsiController`, `CardController.executePayment` ignoran `Idempotency-Key`; falta `FOR UPDATE` en Fase 4.
- **Requisitos afectados**: `REQ-SYNC-01`, `P-09`, `REQ-ACC-02`, `REQ-CRD-02`, `REQ-MSI-01`.
- **Corrección propuesta**: Migración `V3` con PK compuesta `(user_id, endpoint, idempotency_key)` + `request_hash` + `status`; `IdempotentExecutionService` con barrera `INSERT IN_PROGRESS` en la misma transacción ACID que el efecto financiero y retorno `409 Conflict` ante payload distinto; `FOR UPDATE` ordenado lexicográficamente en `TransferService` y jerárquicamente (`Account` -> `Card`) en `CardPaymentService`; `@Version` optimista en entidades editables sin locks sobre `categories`/`budgets` durante gastos.
- **Pruebas de aceptación**: Pruebas HTTP reales multi-hilo contra Spring Boot (`ExecutorService` + `CountDownLatch`) con reenvíos simultáneos con igual clave, distinta carga útil (`409`), transferencias opuestas `A->B` y `B->A` sin deadlocks, y pérdida simulada de respuesta post-commit.

### `REM-06` — Corrección de Reglas MSI (`P-01`, `P-03`, `P-04`, `REQ-MSI-01`, `REQ-MSI-02`)
- **Evidencia actual**: `MsiService` asigna `payment_origin = "historical_default"` a cuotas futuras; `CardPaymentService` asigna `"card_statement_payment"`; falta `auto_mark_past_paid`, columna `payment_id` y `early_payoff`.
- **Corrección propuesta**: Corregir valores canónicos `'unpaid'`, `'historical_default'`, `'app_payment'`, `'early_settlement'`; añadir columna `payment_id` en `V3`; soportar `auto_mark_past_paid` al crear compra MSI descontando cuotas pasadas de la deuda viva (`unlinked_paid_msi_total`); implementar `POST /api/v1/msi/purchases/{id}/early-payoff` exigiendo `from_account_id` (Opción A `P-04`) y ajuste exacto en pago FIFO.
- **Pruebas de aceptación**: Compra retroactiva Banamex Costco ($14,000 a 12 MSI con 8 pasadas -> deuda viva $4,666.64, `payment_origin='historical_default'`), compra nueva con cuotas futuras `'unpaid'`, pago normal con conciliación FIFO -> `'app_payment'`, y liquidación anticipada debitando cuenta real -> `'early_settlement'`.

### `REM-07` — Corrección de Errores HTTP RFC 9457 y Protección de Datos Sensibles
- **Evidencia actual**: `NoResourceFoundException` y `HttpMessageNotReadableException` devuelven `500` con `ex.getMessage()`; `CreateCreditCardRequest` no rechaza campos JSON extra `cvv`/`nip`/`pan`.
- **Corrección propuesta**: Handlers explícitos en `GlobalExceptionHandler` para `404`, `400`, `403`, `405`, `409` y `500` opaco con `trace_id`; rechazo de propiedades sensibles (`cvv`, `cvc`, `nip`, `pin`, `pan`, `card_number`, `numero_tarjeta`) y detección de patrones de 15-16 dígitos en `cards`.
- **Pruebas de aceptación**: `MockMvc` verificando status HTTP, `application/problem+json`, ausencia de stacktraces/clases Java en respuestas y rechazo `400` con payload `{ "cvv": "123" }`.

### `REM-08` y `REM-09` — Persistencia Offline Real y Sincronización Completa
- **Evidencia actual**: `mobile/` en memoria, sin SQLite real, sin `client_id` en `MobileApiClient`, `SyncService.processBatch` con `@Transactional` único y `sync/pull` sin deltas ni tombstones.
- **Corrección propuesta**:
  - Backend: `SyncService.processBatch` con `PROPAGATION_REQUIRES_NEW` por mutación, soporte completo de `APPLIED`, `IDEMPOTENT_REPLAY` (conservando IDs), `REJECTED`, `REQUIRES_RESOLUTION` (`P-11` usando `@Version`), `RETRYABLE_ERROR`; `V3` añadiendo `version`, `updated_at`, `deleted_at` y `sync/pull` filtrando por `since_timestamp` + devolviendo `tombstones`.
  - Móvil (`mobile/`): Instalar dependencias reproducibles, implementar capa de persistencia real con `expo-sqlite` (+ wrapper compatible Node/test sobre SQLite o adaptador inyectable SQLite real, sin `Map` en memoria como prueba de persistencia), almacenamiento seguro por usuario (`expo-secure-store` / limpieza/aislamiento al cambiar usuario, retención con advertencia si hay cola pendiente al cerrar sesión), estados `pending`/`synchronized`/`rejected`/`conflict`, pantallas conectadas sin datos mock, URL configurable para emulador (`10.0.2.2` / `localhost` / env).
  - Web: Capa IndexedDB (`finanzas_mx_offline_db`) + Service Worker para apertura y captura offline + cola de mutaciones sincronizable con `/api/v1/sync/batch`.

### `REM-10`, `REM-11`, `REM-12` — Incidencias Pendientes de Confirmación Explícita de Negocio
Antes de implementar código definitivo para estas reglas contradictorias, se solicita confirmación al usuario sobre:
1. **Política de sobregiros y límite de crédito (`REM-10`)**: Permitir vs bloquear saldo negativo en cuentas (`debito`, `efectivo`) y en tarjeta de crédito (`availableCredit`), y umbral de alerta de saldo bajo.
2. **Conteo de categorías base (`REM-11`)**: Usar las 23 categorías reales de `../Expenses/backend/db.py` o definir 46.
3. **TTL oficial de sesión (`REM-12`)**: `7` días (`REQ-AUTH-02`), `14` días (`auth.py`) o `30` días (`AuthService.java`).
4. **Módulos intermedios de `app.js` (`REM-03` / `REM-13`)**: Confirmar si `calendario`, `ahorro`, `suscripciones`, `reportes` quedan fuera del MVP (ocultos junto con `seguros`, `deudas`, `proyecciones`, `PDF`) o si alguno debe incluirse en Entrega 3.
