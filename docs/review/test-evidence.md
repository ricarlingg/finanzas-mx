# Inventario de Pruebas y Cobertura de Revisión

**Commit base revisado**: `aebc93e18e30bd8a1795b3914706f8b359bc044d`  
**Fecha de ejecuciones actuales**: `2026-12-01`

> [!NOTE]
> Todas las pruebas ejecutadas durante esta auditoría utilizaron exclusivamente perfiles de prueba/locales en memoria (`H2` modo PostgreSQL o mocks en Java/Node.js) y datos sintéticos ficticios. No se conectó a PostgreSQL productivo ni a datos reales.

---

## 1. Inventario de Pruebas Ejecutadas Ahora (`2026-12-01`)

| ID Prueba | Qué Comprueba | Versión y Entorno | Comando Exacto | Resultado Esperado vs Observado | Conteo (Pass/Fail/Skip) | Reporte Original | Limitaciones de Evidencia |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **EV-01** (`mvn test`) | Arranque de Spring Boot 3.3.5 + Flyway (`V1`, `V2`) + Hibernate validate + 17 tests unitarios de servicios financieros e idempotencia | `aebc93e` / Java 21.0.13.1, Maven 3.9.9, perfil `test` (`jdbc:h2:mem:finanzasmx_test`) | `mvn test` | Esperado: 18 tests sin fallos.<br>Observado: `BUILD SUCCESS`, 18/18 OK en 4.883s | **18 / 0 / 0** | [`evidence/mvn-test-output.txt`](evidence/mvn-test-output.txt) y [`evidence/surefire-reports/`](evidence/surefire-reports/) | 17 de 18 tests usan Mockito (sin controlador HTTP ni BD real); solo `FinanzasMxApplicationTests` toca H2; **no usa PostgreSQL 16**. |
| **EV-02** (`mvn package`) | Compilación completa y empaquetado de artefacto desplegable JAR con SPA estática embebida | `aebc93e` / Java 21, Maven 3.9.9 | `mvn -DskipTests package` | Esperado: JAR generado.<br>Observado: `finanzas-mx-backend-0.0.1-SNAPSHOT.jar` (58 MB), exit `0` | N/A (`BUILD SUCCESS`) | [`evidence/mvn-package-output.txt`](evidence/mvn-package-output.txt) | Solo valida compilación/empaquetado; no acredita ejecución funcional de vistas ni endpoints. |
| **EV-03** (`test-offline-sync-harness`) | Aritmética exacta `BigInt`, gastos débito/crédito offline, límite excedido, serialización de snapshot, sync y reintento idempotente | `aebc93e` / Node.js `v20.18.0` | `node mobile/test-offline-sync-harness.js` | Esperado: 7/7 pasadas.<br>Observado: 7/7 pasadas, exit `0` | **7 / 0 / 0** | [`evidence/mobile-offline-sync-output.txt`](evidence/mobile-offline-sync-output.txt) | Almacenamiento simulado en `Map`/`Array` (no `expo-sqlite` ni `SQLCipher`); servidor simulado con callback JS (no HTTP contra Spring Boot). |
| **EV-04** (`test-mobile-suite`) | `MobileApiClient` token setter/getter y funciones matemáticas de presupuesto, tarjetas y estructura de 12 KPIs | `aebc93e` / Node.js `v20.18.0` | `node mobile/test-mobile-suite.js` | Esperado: 4/4 pasadas.<br>Observado: 4/4 pasadas, exit `0` | **4 / 0 / 0** | [`evidence/mobile-suite-output.txt`](evidence/mobile-suite-output.txt) | **No ejecuta React Native, Expo ni componentes `.tsx`**; no realiza llamadas HTTP reales; lógica UI duplicada inline en el test. |
| **EV-05** (`test-concurrency-and-security`) | Análisis estático SQL (`last_four`, sin `PAN`/`CVV`, `token_hash`), ausencia de `float`/`double` en Java, concurrencia simulada x50 e invariante `RN-08` | `aebc93e` / Node.js `v20.18.0` | `node tests/test-concurrency-and-security.js` | Esperado: 5/5 pasadas.<br>Observado: 5/5 pasadas, exit `0` | **5 / 0 / 0** | [`evidence/security-concurrency-output.txt`](evidence/security-concurrency-output.txt) | La prueba de 50 solicitudes concurrentes y `RN-08` corren contra funciones locales en memoria JS, **no contra Spring Boot ni BD**. |
| **EV-06** (Smoke Test HTTP Auth/Core/SPA) | Ejecución real del JAR en puerto `18089` (H2 `local`): registro, aislamiento entre usuarios, idempotencia de gastos, dashboard KPIs, logout, `/`, `/actuator/health`, `/api/categories`, `/api/dashboard` | `aebc93e` / Java 21 JAR + `curl` (H2 `local`) | Ver script en [`evidence/local-http-smoke-test.txt`](evidence/local-http-smoke-test.txt) | Parcial: Auth, aislamiento (`404`), idempotencia (`9900.00`), dashboard `/api/v1/analytics/dashboard` (`200`) y logout (`204`→`401`) OK; **fallan** `/api/categories` (`500`), `/api/dashboard` (`500`), `/actuator/health` (`401`) | **10 OK / 3 Falla esperada o defecto / 1 info** | [`evidence/local-http-smoke-test.txt`](evidence/local-http-smoke-test.txt) | Ejecutado sobre H2 en memoria (no PostgreSQL); prueba puntual con `curl`, no reemplaza una suite `@WebMvcTest`/Playwright. |
| **EV-07** (Smoke Test HTTP Sync & MVP) | Ejecución real del JAR en puerto `18092` (H2 `local`): `demo-login`, `sync/batch` (con y sin `client_id`), `sync/pull`, `transfers`, `msi/purchases`, `cards/{id}/payments` FIFO, rechazo PAN 16 dígitos | `aebc93e` / Java 21 JAR + `curl` (H2 `local`) | Ver script en [`evidence/local-http-sync-and-mvp-smoke.txt`](evidence/local-http-sync-and-mvp-smoke.txt) | `sync/batch` sin `client_id` → `400`; con `client_id` → `APPLIED` + `IDEMPOTENT_REPLAY`; `transfers`, `msi/purchases`, `payments` FIFO (`2` cuotas) OK; PAN 16 dígitos → `400`; **evidencia de defecto `paymentOrigin: historical_default` en MSI futuras** | **8 escenarios ejecutados** | [`evidence/local-http-sync-and-mvp-smoke.txt`](evidence/local-http-sync-and-mvp-smoke.txt) | H2 en memoria; prueba puntual sin cobertura exhaustiva de todos los casos límite. |

---

## 2. Resultados Históricos Registrados en el Repositorio

| Fecha / Hora | Commit | Alcance Histórico Reportado | Nota de Auditoría |
| :--- | :--- | :--- | :--- |
| `2026-11-19 13:18:52 -0600` | `ea86330` | Primeras 8 pruebas Spring Boot (`FinanzasMxApplicationTests`, `ExpenseServiceTest`, `IdempotencyServiceTest`) | No dejó reporte guardado en Git; re-verificado dentro de `EV-01`. |
| `2026-11-19 13:20:50 -0600` | `612b137` | `mobile/test-offline-sync-harness.js` (7/7) | Re-verificado en `EV-03`. |
| `2026-11-19 13:30:29 -0600` | `38aa815` | Expansión a 18 pruebas Spring Boot (`mvn test`) | Re-verificado en `EV-01`. |
| `2026-11-19 13:34:08 -0600` | `e9c4a33` | `mobile/test-mobile-suite.js` (4/4) | Re-verificado en `EV-04`. |
| `2026-11-19 13:36:13 -0600` | `14e0837` | `tests/test-concurrency-and-security.js` (5/5) + consolidación `34/34` en `docs/PROGRESS.md` | No existían logs originales en `docs/`; todos fueron re-ejecutados en `EV-01`..`EV-05` y complementados con `EV-06` y `EV-07`. |

---

## 3. Cobertura de Revisión por Dominio Técnico

### 3.1 Backend y Reglas Financieras

| Aspecto Evaluado | Estado | Evidencia / Hallazgo |
| :--- | :---: | :--- |
| Compilación y pruebas unitarias | **VERIFICADO** | `mvn test` (18/18) y `mvn package` (`EV-01`, `EV-02`). |
| Pruebas de integración HTTP / BD | **PARCIAL / DEFICIENTE** | En JUnit solo existe `contextLoads()` (`FinanzasMxApplicationTests`). No hay pruebas `@WebMvcTest` / `MockMvc` ni Testcontainers PostgreSQL. Compensado parcialmente por smoke tests `EV-06` y `EV-07` sobre H2. |
| Precisión decimal, moneda y redondeo | **VERIFICADO** | `BigDecimal` escala 2 `RoundingMode.HALF_UP` (`MoneyUtils`), `NUMERIC(14,2)` en `V1`/`V2`, `BigInt` en `offlineSyncEngine.js`, 0 usos de `float`/`double` (`EV-05`). *Observación*: Fase 4 serializa `BigDecimal` como número JSON (`9900.00`) mientras Fase 3 lo serializa como string (`"9900.00"`). |
| Consistencia entre movimientos y saldos | **PARCIAL** | Verificado en `ExpenseService`, `TransferService`, `CardPaymentService` y `MsiService` (unitarias + `EV-06`/`EV-07`). No existe algoritmo de recálculo determinista global (`recalculate_account_balance` / `recalculate_card_balances`) como en Python. |
| Atomicidad y recuperación ante fallos parciales | **PARCIAL** | Uso de `@Transactional`, pero en `SyncService.processBatch()` se usa una sola transacción exterior capturando `Exception` dentro del `for` — si ocurre una excepción de persistencia Hibernate/JPA que marque `rollback-only`, fallará el commit completo del lote en lugar de aislar cada mutación en `REQUIRES_NEW`. |
| Idempotencia y solicitudes duplicadas | **PARCIAL** | Verificada vía HTTP en `POST /api/v1/expenses` (`EV-06` [9]) y `POST /api/v1/sync/batch` (`EV-07` [3b]). **Falta** integrar `IdempotencyService` en `TransferController`, `MsiController` y `CardController.executePayment`. |
| Operaciones concurrentes | **NO VERIFICADO EN RUNTIME** | `AccountRepository` y `CreditCardRepository` tienen `@Lock(PESSIMISTIC_WRITE)` y solo los usa `ExpenseService`; `TransferService`, `CardPaymentService` y `MsiService` usan lecturas sin lock pesimista. La prueba de 50 hilos en `EV-05` es una simulación JS en memoria, no contra Spring Boot/BD. |
| Validación de entradas y errores | **PARCIAL / CON DEFECTO** | Bean Validation funciona (`400` en PAN 16 dígitos `EV-07` [8], `400` en `client_id` faltante `EV-07` [3a]), pero `GlobalExceptionHandler` captura `NoResourceFoundException` y `HttpMessageNotReadableException` bajo `@ExceptionHandler(Exception.class)`, devolviendo **`HTTP 500`** en rutas inexistentes o JSON malformado. |

### 3.2 Autenticación y Autorización

| Aspecto Evaluado | Estado | Evidencia / Hallazgo |
| :--- | :---: | :--- |
| Acceso con y sin sesión | **VERIFICADO** | `EV-06` [2] (`GET /api/v1/accounts` sin token → `401 ProblemDetail`); acceso con Bearer token válido → `200/201`. |
| Acceso a recursos de otro usuario | **VERIFICADO EN CUENTAS** | `EV-06` [7]: Usuario 2 consultando cuenta de Usuario 1 recibe `404 Cuenta no encontrada`. Consultas en servicios filtran por `userId`. Falta prueba automatizada sistemática por cada endpoint. |
| Sesiones vencidas y renovación | **NO VERIFICADO EN RUNTIME** | `AuthService.validateToken()` filtra `expiresAt.isAfter(OffsetDateTime.now())`, pero no hay ninguna prueba que valide token expirado. Además `SESSION_EXPIRATION_DAYS = 30` contradice `REQ-AUTH-02` (7 días). |
| Cierre de sesión y cambio de usuario | **PARCIAL** | `POST /api/v1/auth/logout` borra `token_hash` y el siguiente request retorna `401` (`EV-06` [13]). **No existe** aislamiento multiusuario en almacenamiento local de Web SPA o Mobile (`REQ-SYNC` / `docs/04` sección 7). |
| Ausencia de secretos/datos sensibles | **PARCIAL** | `token_hash` SHA-256 en `user_sessions`; no hay PAN/CVV (`EV-05`, `EV-07` [8]). Sin embargo, `GlobalExceptionHandler` retorna `ex.getMessage()` en `HTTP 500` y `AuthService` usa PBKDF2 sin `Argon2id`. |

### 3.3 Offline y Sincronización

| Aspecto Evaluado | Estado | Evidencia / Hallazgo |
| :--- | :---: | :--- |
| Inicio offline tras sync previa | **NO VERIFICADO** | No implementado en cliente Web ni en React Native con SQLite real. |
| Consulta de datos descargados | **PARCIAL** | Backend `GET /api/v1/sync/pull` devuelve cuentas, tarjetas, categorías y transacciones (`EV-07` [4]); clientes no lo consumen ni persisten en SQLite/IndexedDB. |
| Registro y edición offline | **PARCIAL** | `offlineSyncEngine.js` solo soporta `createOfflineExpense` en memoria (`EV-03`); no soporta edición, transferencias, MSI ni otros módulos en cliente. |
| Persistencia tras cerrar y reabrir | **NO VERIFICADO EN DISPOSITIVO/BD** | Simulado solo con `exportSnapshot()` / `loadSnapshot()` en RAM (`EV-03`); sin SQLite/IndexedDB reales. |
| Recuperación de conexión y reenvío sin duplicados | **PARCIAL** | Probado contra callback mock en `EV-03` y contra endpoint HTTP `/api/v1/sync/batch` con `curl` en `EV-07` [3b]. `MobileApiClient.syncBatch` tiene fallo de contrato (`client_id` faltante). |
| Sincronización parcial y recuperación | **NO VERIFICADO** | No hay prueba de lote mixto (`APPLIED` + `REJECTED`) en runtime y el uso de `@Transactional` único en `SyncService.processBatch` conlleva riesgo de rollback completo. |
| Conflictos multi-dispositivo | **NO IMPLEMENTADO / NO VERIFICADO** | Sin `version` por entidad ni estado `requiere_resolución` (`P-11`). |
| Propagación de eliminaciones (tombstones) | **NO IMPLEMENTADO / NO VERIFICADO** | `SyncPullResponse.tombstones` siempre devuelve `Collections.emptyList()`; no hay `deleted_at` ni endpoints `DELETE`. |
| Operaciones rechazadas y recuperación UI | **NO VERIFICADO** | Solo rechazo local de sobregiro de tarjeta en `EV-03`; no hay manejo UI tras rechazo del servidor `400/422`. |
| Separación confirmados vs pendientes | **PARCIAL** | `offlineSyncEngine.js` distingue `pending` vs `synchronized` en JS; no integrado en `App.tsx` ni Web SPA. |
| Aislamiento local al cambiar de usuario | **NO VERIFICADO** | Sin base SQLite/IndexedDB por usuario implementada en clientes. |

### 3.4 Web, iOS y Android

| Plataforma | Estado de Compilación/Ejecución | Estado Offline/Sync | Evidencia / Limitación |
| :--- | :--- | :--- | :--- |
| **Web SPA (`src/main/resources/static/`)** | `GET /` sirve HTML `HTTP 200` (`EV-06`), **pero inoperante tras login**: `GET /api/categories` y `/api/dashboard` devuelven **`HTTP 500`**. Sin prueba en navegador (Playwright/Selenium). | **No implementado**: Copia directa de `../Expenses/frontend/app.js` sin IndexedDB ni Service Worker. | `EV-06` [1], [11], [12] e inspección de `app.js`. |
| **iOS (React Native / Expo)** | **NO VERIFICADO**: Sin macOS, Xcode, simulador iOS, dispositivo físico ni `node_modules`. | **NO VERIFICADO** (`expo-sqlite` / SQLCipher / Keychain sin implementar). | Toolchains ausentes; `EV-04` es solo Node.js puro. |
| **Android (React Native / Expo)** | **NO VERIFICADO**: Sin Android SDK, `adb`, emulador, dispositivo físico ni `node_modules`. | **NO VERIFICADO** (`expo-sqlite` / SQLCipher / Keystore sin implementar). | Toolchains ausentes; `EV-04` es solo Node.js puro. |

### 3.5 Migración, Operación y Piloto

| Aspecto Evaluado | Estado | Evidencia / Hallazgo |
| :--- | :---: | :--- |
| Migraciones de esquema y datos | **PARCIAL / NO VERIFICADO EN PROD** | Flyway `V1` y `V2` (12 tablas) validan en H2 (`EV-01`). No probadas en PostgreSQL 16. **No existe** migrador de datos desde `finanzas_mx.sqlite3` ni respaldo lógico JSON original. |
| Reconciliación antes y después | **NO VERIFICADO** | No ejecutada (sin datos migrados desde SQLite Python). |
| Copias de seguridad y prueba de restauración | **NO VERIFICADO** | Solo script documental `pg_dump`/`pg_restore` en `docs/09`; `psql` no instalado y sin prueba de restauración. |
| Procedimiento de recuperación | **DOCUMENTADO / NO PROBADO** | Pasos escritos en `docs/09`, sin ejecución verificada. |
| Registros y diagnóstico de errores | **PARCIAL / CON DEFECTO** | Actuator (`/actuator/health`, `/actuator/metrics`) documentado en `docs/09` **no existe en `pom.xml`** (`HTTP 401` en `EV-06` [3]). |
| Pruebas de rendimiento (`< 250 ms`) | **NO VERIFICADO** | Ninguna prueba de carga/estrés (JMeter, k6, Gatling) ejecutada. |
| Evidencia del piloto | **NO VERIFICADO** | Sin despliegue piloto, sin incidencias registradas ni aceptación de usuarios. |
