# Registro de Defectos, Limitaciones y Pendientes (`known-issues.md`)

**Commit base revisado**: `aebc93e18e30bd8a1795b3914706f8b359bc044d`  
**Fecha de corte**: `2026-12-01`

---

## 1. Defectos Funcionales y de Contrato (Código Actual)

### KI-01: Web SPA embebida incompatible con el backend Spring Boot (`HTTP 500` tras login)
- **Gravedad**: **Crítica** (Bloquea Fase 4 Web MVP)
- **Impacto**: La interfaz web servida en `/` no puede cargar datos de usuario ni renderizar el Dashboard, categorías, tarjetas, MSI ni presupuestos tras iniciar sesión.
- **Ubicación**: [`../../src/main/resources/static/app.js`](../../src/main/resources/static/app.js#L241-L272) vs controladores en `src/main/java/com/finanzasmx/`.
- **Causa raíz**:
  1. `static/app.js` es una copia sin adaptar de `../Expenses/frontend/app.js` que invoca rutas inexistentes en Spring Boot: `/api/categories`, `/api/dashboard` (Spring Boot expone `/api/analytics/dashboard`), `/api/cards/pay` (Spring Boot expone `/api/cards/{cardId}/payments`), `/api/msi` (Spring Boot expone `/api/msi/purchases`), más `/api/incomes`, `/api/loans`, `/api/savings`, `/api/subscriptions`, `/api/insurances`, `/api/notifications`, `/api/audit`, `/api/settings`, `/api/export/*`.
  2. `app.js` lee errores desde `data.error`, pero Spring Boot retorna RFC 9457 `ProblemDetail` (`detail`/`title`).
  3. Los DTOs de Fase 4 (`DashboardKpisResponse`, `BudgetResponse`, `TransferResponse`, `MsiPurchaseResponse`, `PaymentResponse`) serializan en `camelCase` y montos numéricos, mientras `app.js` y los DTOs de Fase 3 usan `snake_case` y strings.
- **Pasos de reproducción**:
  1. Iniciar backend (`local` profile).
  2. Autenticarse vía `POST /api/auth/demo-login`.
  3. Ejecutar `GET /api/categories` y `GET /api/dashboard` con el Bearer token (ver [`evidence/local-http-smoke-test.txt`](evidence/local-http-smoke-test.txt) [11]-[12]).
  4. Resultado observado: Ambos devuelven `HTTP 500` con `"No static resource api/categories."` y `"No static resource api/dashboard."`.
- **Estado**: **Abierto (Sin resolver)**.

---

### KI-02: `GlobalExceptionHandler` convierte rutas inexistentes (`404`) y JSON malformado (`400`) en `HTTP 500` y expone `ex.getMessage()`
- **Gravedad**: **Alta**
- **Impacto**: Cualquier endpoint API no mapeado o JSON inválido (por ejemplo un UUID con formato incorrecto en `sync/batch`) devuelve `HTTP 500 Error Interno del Servidor` exponiendo detalles internos de Spring/Jackson en `detail`.
- **Ubicación**: [`../../src/main/java/com/finanzasmx/common/GlobalExceptionHandler.java`](../../src/main/java/com/finanzasmx/common/GlobalExceptionHandler.java#L50-L56).
- **Pasos de reproducción**:
  1. Enviar `GET /api/categories` autenticado (`evidence/local-http-smoke-test.txt` [11]) → `HTTP 500`.
  2. Enviar `POST /api/v1/sync/batch` con `"mutation_id":"mut_1"` (`java.util.UUID` inválido) → `HTTP 500` con mensaje interno de Jackson.
- **Estado**: **Abierto**.

---

### KI-03: `MsiService` asigna `payment_origin = 'historical_default'` a cuotas futuras nuevas y omite regla `RN-MSI-03`
- **Gravedad**: **Alta** (Integridad contable / Trazabilidad `P-01` / `REQ-MSI-02`)
- **Impacto**:
  1. Todas las cuotas futuras recién creadas se guardan con `payment_origin = "historical_default"` en lugar de `"unpaid"`, contaminando la distinción aprobada en `P-01`.
  2. No existe el parámetro `auto_mark_past_paid` ni el marcado automático de cuotas anteriores a la fecha actual como `pagada` (`REQ-MSI-02`).
  3. `CardPaymentService` marca cuotas pagadas con `payment_origin = "card_statement_payment"` en lugar de `"app_payment"` definido en `P-01`.
- **Ubicación**: [`../../src/main/java/com/finanzasmx/msi/MsiService.java`](../../src/main/java/com/finanzasmx/msi/MsiService.java#L117-L118), [`../../src/main/java/com/finanzasmx/cards/CardPaymentService.java`](../../src/main/java/com/finanzasmx/cards/CardPaymentService.java#L115).
- **Pasos de reproducción**:
  1. Ejecutar `POST /api/v1/msi/purchases` con fecha futura (`evidence/local-http-sync-and-mvp-smoke.txt` [6]).
  2. Observar en la respuesta JSON de cada cuota: `"paymentOrigin":"historical_default","status":"futura"`.
- **Estado**: **Abierto**.

---

### KI-04: Cliente móvil `mobile/` no es compilable ni usa SQLite/SQLCipher, e incumple contrato de `/api/v1/sync/batch`
- **Gravedad**: **Crítica** (Bloquea Fases 3 y 5)
- **Impacto**: La app móvil iOS/Android es solo código suelto sin dependencias instaladas, sin persistencia real en disco (`expo-sqlite` / `SQLCipher`), sin integración en `App.tsx`, y su cliente HTTP fallaría al sincronizar contra el servidor Spring Boot.
- **Ubicación**: [`../../mobile/src/api/client.ts`](../../mobile/src/api/client.ts#L93-L98), [`../../mobile/src/api/client.js`](../../mobile/src/api/client.js#L85-L90), [`../../mobile/src/services/offlineSyncEngine.js`](../../mobile/src/services/offlineSyncEngine.js), [`../../mobile/App.tsx`](../../mobile/App.tsx#L73-L86).
- **Pasos de reproducción**:
  1. Verificar ausencia de `mobile/node_modules`, `mobile/tsconfig.json` y `mobile/app.json`.
  2. Enviar al backend el cuerpo generado por `MobileApiClient.syncBatch(mutations)` (`{ "mutations": [...] }` sin `client_id`), como en `evidence/local-http-sync-and-mvp-smoke.txt` [3a].
  3. Resultado observado: Backend rechaza con `HTTP 400 {"errors":{"clientId":"client_id es obligatorio"}}`.
- **Estado**: **Abierto**.

---

### KI-05: Cabecera `Idempotency-Key` ignorada en controladores de Fase 4 y ausencia de `@Lock(PESSIMISTIC_WRITE)`
- **Gravedad**: **Alta** (Riesgo de doble cargo/abono ante reintentos de red o concurrencia)
- **Impacto**:
  - `TransferController.executeTransfer` y `MsiController.createMsiPurchase` reciben `@RequestHeader("Idempotency-Key")` pero **no lo pasan a `IdempotencyService`**. `CardController.executePayment` ni siquiera declara el header.
  - `TransferService`, `CardPaymentService` y `MsiService` consultan cuentas/tarjetas con `findByIdAndUserId` (sin bloqueo pesimista `FOR UPDATE`), a diferencia de `ExpenseService` que sí usa `findByIdAndUserIdForUpdate`.
- **Ubicación**: [`../../src/main/java/com/finanzasmx/accounts/TransferController.java`](../../src/main/java/com/finanzasmx/accounts/TransferController.java#L24-L28), [`../../src/main/java/com/finanzasmx/msi/MsiController.java`](../../src/main/java/com/finanzasmx/msi/MsiController.java#L24-L28), [`../../src/main/java/com/finanzasmx/cards/CardController.java`](../../src/main/java/com/finanzasmx/cards/CardController.java#L50-L57).
- **Pasos de reproducción**: Enviar dos `POST /api/v1/transfers` idénticos con el mismo `Idempotency-Key` → ambos se ejecutan y transfieren dinero dos veces.
- **Estado**: **Abierto**.

---

### KI-06: Falta de siembra de 46 categorías al registrar usuario y ausencia de `CategoryController`
- **Gravedad**: **Alta** (Incumple `REQ-AUTH-01` y bloquea flujos de categorización)
- **Impacto**: Al registrar un usuario (`POST /api/v1/auth/register`), la tabla `categories` queda vacía (`categories: []` en `sync/pull`). No existen endpoints `/api/v1/categories` para listar o crear categorías.
- **Ubicación**: [`../../src/main/java/com/finanzasmx/auth/AuthService.java`](../../src/main/java/com/finanzasmx/auth/AuthService.java#L24-L45).
- **Pasos de reproducción**: Registrar usuario, invocar `GET /api/v1/sync/pull` (`evidence/local-http-sync-and-mvp-smoke.txt` [4]) → `"categories":[]`.
- **Estado**: **Abierto**.

---

### KI-07: Documentación operativa y contratos desalineados respecto al código real
- **Gravedad**: **Media-Alta**
- **Impacto**: Un revisor o integrador que siga `docs/openapi.yaml`, `docs/09` o `docs/PROGRESS.md` encontrará rutas inexistentes o comportamiento distinto:
  1. `docs/09` documenta `/actuator/health` y `/actuator/metrics`, pero `spring-boot-starter-actuator` **no está en `pom.xml`** (`EV-06` [3] devuelve `401`, no mapeado).
  2. `docs/openapi.yaml` documenta `/api/v1/accounts/transfer`, `/api/v1/cards/{id}/pay`, `/api/v1/categories`, `/api/v1/transactions`, `/api/v1/sync/status` (inexistentes o con otra ruta) y omite `/api/v1/msi/*`, `/api/v1/budgets`, `/api/v1/analytics/dashboard`.
  3. `AuthService.SESSION_EXPIRATION_DAYS = 30` contradice `REQ-AUTH-02` (7 días).
  4. `docs/09` línea 147 incluye un valor ejemplo de contraseña en `.env` (`DB_PASSWORD=CAMBIAR_EN_PRODUCCION_...`).
  5. `docs/PROGRESS.md` declara Fases 4, 5 y 6 como `COMPLETADA` y el sistema como *"Listo para empaquetado de producción y despliegue piloto"*, lo cual no coincide con la evidencia.
- **Estado**: **Abierto**.

---

### KI-08: Riesgo de rollback total en `SyncService.processBatch()` y ausencia de manejo de conflictos/tombstones
- **Gravedad**: **Media**
- **Impacto**:
  - `SyncService.processBatch` anota el método completo con `@Transactional`; si una mutación falla tras lanzar una excepción de persistencia JPA que marque `rollback-only`, el lote completo fallará en el commit aunque el `catch (Exception e)` intente registrar `"REJECTED"`.
  - No existe versionado de entidades, `deleted_at` (tombstones siempre vacíos) ni estado `requiere_resolución` (`P-11`).
- **Ubicación**: [`../../src/main/java/com/finanzasmx/sync/SyncService.java`](../../src/main/java/com/finanzasmx/sync/SyncService.java#L39-L105).
- **Estado**: **Abierto**.

---

### KI-09: Validación `RN-CRD-04` parcial ante campos JSON extra (`cvv` / `nip`) y expiración de sesión sin pruebas
- **Gravedad**: **Media**
- **Impacto**: Jackson por defecto ignora propiedades desconocidas (`FAIL_ON_UNKNOWN_PROPERTIES=false`), por lo que si un cliente envía `"cvv":"123"` en `POST /api/v1/cards`, no se rechaza con `HTTP 400` (aunque tampoco se persiste). Adicionalmente, no existe rechazo explícito de `cvv`/`nip` ni prueba unitaria de token expirado en `AuthService`.
- **Ubicación**: [`../../src/main/java/com/finanzasmx/cards/CreateCreditCardRequest.java`](../../src/main/java/com/finanzasmx/cards/CreateCreditCardRequest.java).
- **Estado**: **Abierto**.

---

## 2. Limitaciones de Verificación y Pendientes por Entorno

| Brecha / Limitación | Fases Afectadas | Motivo / Qué Falta |
| :--- | :---: | :--- |
| **PostgreSQL 16+ no verificado** | Fases 2, 4, 6 | Todas las pruebas corrieron en H2 en memoria. Faltan Testcontainers / PostgreSQL real (`psql` no instalado). |
| **Sin pruebas `@WebMvcTest` / `MockMvc` en JUnit** | Fases 3, 4 | 17 de 18 tests JUnit usan mocks Mockito sin levantar capa HTTP, filtros de seguridad ni deserialización JSON real. |
| **Sin pruebas de paridad Python vs Spring Boot** | Fase 4 | No se ejecutó la comparación 1 a 1 contra `../Expenses` ni la migración desde `finanzas_mx.sqlite3`. |
| **Sin módulos secundarios del inventario original** | Fase 4 | No implementados: nóminas recurrentes (`REQ-INC-01`, `P-02`), fechas de corte/pago (`REQ-CRD-01`), préstamos, suscripciones, seguros, metas de ahorro, exportaciones CSV/XLSX/PDF, notificaciones, auditoría `audit_logs`, ni `Argon2id` (`P-08`). |
| **iOS y Android sin compilar ni probar** | Fases 3, 5 | Sin `node_modules`, sin Xcode/macOS, sin Android SDK/`adb`, sin `expo-sqlite`/`SQLCipher` real. |
| **Rendimiento (`< 250 ms`), DR y Piloto sin ejecutar** | Fase 6 | Sin pruebas de estrés HTTP, sin pruebas de `pg_dump`/`pg_restore`, y sin despliegue piloto con usuarios. |
