# Resumen de Cierre por Fases — Revisión Independiente

**Commit base revisado**: `aebc93e18e30bd8a1795b3914706f8b359bc044d`  
**Fecha de evaluación**: `2026-12-01`

---

## 1. Correspondencia del Plan de Fases Utilizado

El proyecto utilizó el plan maestro documentado en [`../07-alcance-mvp-y-plan-fases.md`](../07-alcance-mvp-y-plan-fases.md#L86-L200) y registrado en [`../PROGRESS.md`](../PROGRESS.md#L10-L20), el cual agrega una **Fase 0** previa al esquema de 6 fases:

| Esquema Solicitado para Revisión | Plan Real en `docs/07` y `docs/PROGRESS.md` | Estado Reportado en `docs/PROGRESS.md` | Dictamen Independiente |
| :--- | :--- | :---: | :---: |
| Preparación inicial del repositorio | **Fase 0: Preparación y Entorno Base** | COMPLETADA | **VERIFICADA** |
| 1. Consolidación de requisitos | **Fase 1: Consolidación y Especificación** | COMPLETADA | **VERIFICADA** |
| 2. Diseño de arquitectura | **Fase 2: Arquitectura y Contratos Técnicos** | COMPLETADA | **PARCIALMENTE VERIFICADA** |
| 3. Prueba offline/online | **Fase 3: Prueba de Concepto Offline/Online (Vertical Slice)** | COMPLETADA | **PARCIALMENTE VERIFICADA** |
| 4. MVP web | **Fase 4: MVP Web y Backend Spring Boot** | COMPLETADA | **PARCIALMENTE VERIFICADA** |
| 5. Clientes iOS y Android | **Fase 5: Clientes Móviles (iOS y Android)** | COMPLETADA | **NO VERIFICADA** |
| 6. Preparación y ejecución del piloto | **Fase 6: Piloto, Seguridad y Despliegue** | COMPLETADA | **NO VERIFICADA** |

> [!WARNING]
> Existe una **discrepancia importante** entre el estado reportado en [`../PROGRESS.md`](../PROGRESS.md#L12-L20) (que marca las Fases 2 a 6 como `COMPLETADA`) y la evidencia técnica observada en el repositorio. A continuación se desglosa cada fase separando **implementación**, **verificación** y **despliegue**.

---

## 2. Evaluación Detallada por Fase

### Fase 0: Preparación y Entorno Base
- **Objetivo y alcance acordados**: Inicializar repositorio Git con `.gitignore`, preservar intacta la auditoría original en `migration-audit/`, redactar reglas permanentes de coordinación y definir agentes especializados.
- **Entregables existentes**:
  - [`../../AGENTS.md`](../../AGENTS.md)
  - [`../../.gitignore`](../../.gitignore)
  - [`../../migration-audit/`](../../migration-audit/) (8 archivos originales conservados desde commit `cb3ad5b`)
  - [`../../.agents/agents/`](../../.agents/agents/) (`coordinator.md`, `documentalist.md`, `domain-analyst.md`, `implementer.md`, `spring-architect.md`, `verifier.md`)
- **Criterios de aceptación**: Repositorio Git operativo, auditoría original preservada sin alteraciones, agentes y reglas permanentes versionados.
- **Evidencia que acredita cada criterio**:
  - `git log` confirma commit inicial `cb3ad5b` (`2026-10-30 15:38:38 -0600`) con los 8 archivos en `migration-audit/` sin modificaciones posteriores (`git log -- migration-audit/` contiene únicamente `cb3ad5b`).
  - Los 6 archivos de agentes y `AGENTS.md` existen en el árbol de trabajo del commit `aebc93e`.
- **Desviaciones, limitaciones y pendientes**: Ninguna crítica para esta fase. La Bitácora (`docs/PROGRESS.md`) conserva referencias históricas a la rama `master` aunque el repositorio fue renombrado a `main` al enlazar GitHub.
- **Implementación / Verificación / Despliegue**: Implementada y verificada en repositorio local y remoto GitHub; no aplica despliegue.
- **Estado**: **VERIFICADA**

---

### Fase 1: Consolidación y Especificación
- **Objetivo y alcance acordados**: Inventariar la documentación de referencia, distinguir hechos actuales de propuestas y preguntas abiertas, generar glosario, matriz offline/online, comparativa de clientes, requisitos trazables y plan por fases en `docs/`.
- **Entregables existentes**:
  - [`../01-indice-maestro-y-trazabilidad.md`](../01-indice-maestro-y-trazabilidad.md)
  - [`../02-requisitos-trazables-y-criterios-aceptacion.md`](../02-requisitos-trazables-y-criterios-aceptacion.md)
  - [`../03-glosario-terminos-financieros.md`](../03-glosario-terminos-financieros.md)
  - [`../04-matriz-funcionalidades-online-offline.md`](../04-matriz-funcionalidades-online-offline.md)
  - [`../05-registro-preguntas-abiertas-y-contradicciones.md`](../05-registro-preguntas-abiertas-y-contradicciones.md)
  - [`../06-arquitectura-clientes-multiplataforma-y-sync.md`](../06-arquitectura-clientes-multiplataforma-y-sync.md)
  - [`../07-alcance-mvp-y-plan-fases.md`](../07-alcance-mvp-y-plan-fases.md)
  - [`../PROGRESS.md`](../PROGRESS.md)
- **Criterios de aceptación**: Documentación derivada separada de `migration-audit/`, cero vacíos ocultos, contradicciones (`C-01`..`C-06`) y preguntas (`P-01`..`P-11`) documentadas explícitamente.
- **Evidencia**: Inspección directa de los 8 documentos en commit `40d504d` y actuales en `aebc93e`; referencian líneas concretas de `migration-audit/` y `../Expenses/`.
- **Desviaciones / Limitaciones**: Las preguntas `P-01` a `P-11` fueron resueltas posteriormente adoptando las recomendaciones (`PROGRESS.md` sección 4), pero la implementación posterior solo cubrió parcialmente dichas decisiones (`P-02`, `P-06`, `P-08`, `P-11` no fueron implementadas en código).
- **Estado**: **VERIFICADA**

---

### Fase 2: Diseño de Arquitectura y Contratos Técnicos
- **Objetivo y alcance acordados** (`docs/07` líneas 131-141 y `docs/08`): Definir estructura de Monolito Modular Spring Boot 3.3+ / Java 21, especificación OpenAPI 3.1 (`openapi.yaml`), scripts Flyway para PostgreSQL 16 (criterio original: 21 tablas relacionales probadas sobre contenedor PostgreSQL), protocolo REST de sincronización y registro de decisiones.
- **Entregables existentes**:
  - [`../08-arquitectura-fase-2-contratos-y-slice-vertical.md`](../08-arquitectura-fase-2-contratos-y-slice-vertical.md)
  - [`../openapi.yaml`](../openapi.yaml) (1562 líneas, 20 paths bajo `/api/v1/...`)
  - [`../../pom.xml`](../../pom.xml) (Spring Boot `3.3.5`, Java `21`, Flyway, PostgreSQL, H2, Springdoc OpenAPI `2.6.0`)
  - [`../../src/main/resources/application.yml`](../../src/main/resources/application.yml) (perfiles `local`, `test`, `prod`)
  - [`../../src/main/resources/db/migration/V1__initial_schema.sql`](../../src/main/resources/db/migration/V1__initial_schema.sql) (7 tablas core)
- **Criterios de aceptación vs Evidencia real**:
  - *Compilación de arquitectura base y migración Flyway*: **Acreditado parcialmente** en H2 modo PostgreSQL mediante `mvn test` (`FinanzasMxApplicationTests` aplica `V1` y `V2` y valida entidades Hibernate `ddl-auto: validate`, ver [`evidence/mvn-test-output.txt`](evidence/mvn-test-output.txt)).
  - *Contratos OpenAPI validados y alineados*: `/v3/api-docs` responde `HTTP 200` en runtime (`evidence/local-http-smoke-test.txt`), pero **`docs/openapi.yaml` está desfasado respecto al código real** (ej. declara `/api/v1/accounts/transfer`, `/api/v1/cards/{id}/pay`, `/api/v1/categories`, `/api/v1/transactions`, mientras que el backend expone `/api/v1/transfers`, `/api/v1/cards/{cardId}/payments`, `/api/v1/msi/*`, `/api/v1/budgets`, `/api/v1/analytics/dashboard` y omite categorías/transacciones GET).
  - *Esquema Flyway sobre PostgreSQL 16 con 21 tablas*: **NO VERIFICADO**. No se probó en PostgreSQL 16 real (ni Docker/Testcontainers en `mvn test`), y el esquema actual (`V1` + `V2`) contiene **12 tablas**, no 21 (`billing_cycles`, `recurring_incomes`, `scheduled_incomes`, `recurring_expenses`, `loans`, `subscriptions`, `insurance_policies`, `savings_goals`, `notifications`, `audit_logs` no existen).
- **Implementación / Verificación / Despliegue**: Implementada parcialmente; verificada solo sobre H2 en memoria; no desplegada en PostgreSQL.
- **Estado**: **PARCIALMENTE VERIFICADA**

---

### Fase 3: Prueba de Concepto Offline/Online (Vertical Slice)
- **Objetivo y alcance acordados** (`docs/07` líneas 145-155): Slice vertical de gastos (`debito`/`tarjeta_credito`) con filtro de idempotencia; persistencia local real SQLite/IndexedDB en cliente, cola persistente, flujo registro offline → cierre/reapertura → reconexión → envío con `Idempotency-Key` sin duplicados; prueba móvil temprana en iOS y Android con React Native/Expo.
- **Entregables existentes**:
  - Backend: [`ExpenseController`](../../src/main/java/com/finanzasmx/transactions/ExpenseController.java), [`ExpenseService`](../../src/main/java/com/finanzasmx/transactions/ExpenseService.java), [`IdempotencyService`](../../src/main/java/com/finanzasmx/sync/IdempotencyService.java), [`SyncController`](../../src/main/java/com/finanzasmx/sync/SyncController.java), [`SyncService`](../../src/main/java/com/finanzasmx/sync/SyncService.java).
  - Pruebas Backend: [`ExpenseServiceTest`](../../src/test/java/com/finanzasmx/ExpenseServiceTest.java) (4 tests unitarios con Mockito), [`IdempotencyServiceTest`](../../src/test/java/com/finanzasmx/IdempotencyServiceTest.java) (3 tests unitarios con Mockito).
  - Cliente JS: [`mobile/src/services/offlineSyncEngine.js`](../../mobile/src/services/offlineSyncEngine.js) y [`mobile/test-offline-sync-harness.js`](../../mobile/test-offline-sync-harness.js) (7 pruebas en Node.js).
- **Evidencia**:
  - `mvn test`: 7/7 tests unitarios de `ExpenseServiceTest` + `IdempotencyServiceTest` pasan (`evidence/mvn-test-output.txt`).
  - Smoke test HTTP local sobre H2 (`evidence/local-http-smoke-test.txt` [9]-[10] y `evidence/local-http-sync-and-mvp-smoke.txt` [3b]-[4]): `POST /api/v1/expenses` repetido con la misma `Idempotency-Key` devolvió el mismo `id` sin doble descuento (`9900.00`); `POST /api/v1/sync/batch` con `client_id` válido aplicó (`APPLIED`) y en el reintento devolvió `IDEMPOTENT_REPLAY`.
  - `node mobile/test-offline-sync-harness.js`: 7/7 escenarios pasan en memoria (`BigInt` centavos, débito, crédito, límite excedido, exportación/rehidratación de snapshot JSON, sync mock y reintento con misma `Idempotency-Key`, ver `evidence/mobile-offline-sync-output.txt`).
- **Desviaciones, limitaciones y pendientes**:
  - `offlineSyncEngine.js` **no utiliza SQLite (`expo-sqlite`) ni SQLCipher ni IndexedDB**; almacena datos en `Map` y `Array` en memoria RAM y simula reinicio mediante `exportSnapshot()`/`loadSnapshot()`.
  - `syncQueue()` en el harness prueba contra un callback `mockServerApi` en JavaScript, **no contra el servidor Spring Boot real**. De hecho, en el smoke test HTTP `[3a]` se comprobó que si se omite `client_id` (como ocurre en [`mobile/src/api/client.js`](../../mobile/src/api/client.js#L85-L90)), el backend rechaza la petición con `HTTP 400`.
  - No se ejecutó prueba temprana en iOS ni Android ni en navegador web offline.
- **Estado**: **PARCIALMENTE VERIFICADA**

---

### Fase 4: MVP Web y Backend Spring Boot
- **Objetivo y alcance acordados** (`docs/07` líneas 13-76 y 159-172): Implementar los 8 paquetes de dominio del MVP (incluyendo nóminas recurrentes, categorías x46, cancelación/ejecución de movimientos, préstamos/seguros/suscripciones si aplican o al menos los módulos MVP de seguridad Argon2id, cuentas, transferencias, gastos, tarjetas con corte, MSI con regla de pagos pasados, presupuestos, dashboard 12 KPIs, exports CSV/XLSX), suite con Testcontainers sobre PostgreSQL real, paridad contable contra Python y SPA Web conectada al 100% al backend Spring Boot.
- **Entregables existentes**:
  - Migración [`V2__mvp_modules.sql`](../../src/main/resources/db/migration/V2__mvp_modules.sql) (`transfers`, `payments`, `msi_purchases`, `msi_installments`, `budgets`).
  - Servicios/Controladores nuevos: [`TransferService`](../../src/main/java/com/finanzasmx/accounts/TransferService.java), [`CardPaymentService`](../../src/main/java/com/finanzasmx/cards/CardPaymentService.java), [`MsiService`](../../src/main/java/com/finanzasmx/msi/MsiService.java), [`BudgetService`](../../src/main/java/com/finanzasmx/planning/BudgetService.java), [`AnalyticsService`](../../src/main/java/com/finanzasmx/analytics/AnalyticsService.java).
  - Pruebas unitarias nuevas: [`TransferServiceTest`](../../src/test/java/com/finanzasmx/TransferServiceTest.java) (3), [`MsiServiceTest`](../../src/test/java/com/finanzasmx/MsiServiceTest.java) (3), [`CardPaymentServiceTest`](../../src/test/java/com/finanzasmx/CardPaymentServiceTest.java) (2), [`BudgetAndAnalyticsServiceTest`](../../src/test/java/com/finanzasmx/BudgetAndAnalyticsServiceTest.java) (2).
  - SPA Web copiada en [`src/main/resources/static/`](../../src/main/resources/static/) (`index.html`, `styles.css`, `app.js`).
- **Evidencia**:
  - `mvn test`: 18/18 tests pasan (1 de arranque de contexto + 17 unitarios con Mockito).
  - `mvn -DskipTests package`: genera JAR de 58 MB (`evidence/mvn-package-output.txt`).
  - Smoke test HTTP local sobre H2 (`evidence/local-http-sync-and-mvp-smoke.txt` [5]-[8] y `evidence/local-http-smoke-test.txt` [11]-[12]):
    - `POST /api/v1/transfers`, `POST /api/v1/msi/purchases`, `POST /api/v1/cards/{id}/payments` (conciliando 2 cuotas FIFO) y `GET /api/v1/analytics/dashboard` respondieron `200/201` con cálculos exactos en `BigDecimal`.
    - `GET /` sirve `index.html` (`HTTP 200`), **pero** al probar `GET /api/categories` y `GET /api/dashboard` (endpoints que `static/app.js` invoca inmediatamente tras iniciar sesión en líneas 242 y 272), ambos fallaron con **`HTTP 500`** (`No static resource api/categories.` / `api/dashboard.`).
- **Desviaciones y defectos críticos**:
  - **Web SPA inoperante tras login**: [`static/app.js`](../../src/main/resources/static/app.js) es una copia sin adaptar del frontend Python (`../Expenses/frontend/`) y llama a `/api/categories`, `/api/dashboard`, `/api/cards/pay`, `/api/msi`, `/api/incomes`, `/api/loans`, `/api/savings`, `/api/subscriptions`, `/api/insurances`, `/api/notifications`, `/api/audit`, `/api/settings`, `/api/export/*`, ninguno de los cuales existe o coincide en ruta/esquema JSON con Spring Boot. Además espera `data.error` en errores mientras Spring Boot devuelve `ProblemDetail` (`detail`/`title`), y los endpoints Fase 4 devuelven JSON en `camelCase` numérico mientras Fase 3 y `app.js` usan `snake_case`.
  - **Cobertura faltante del MVP**: No existen paquete `exports` (CSV/XLSX), sembrado de 46 categorías ni `CategoryController`, reglas de nómina (`REQ-INC-01`), cálculo de fechas de corte (`REQ-CRD-01`), regla `auto_mark_past_paid` en MSI (`REQ-MSI-02` — de hecho `MsiService` etiqueta todas las cuotas futuras con `payment_origin = 'historical_default'`!), liquidación anticipada (`P-04`), actualización a Argon2id (`P-08`), ni `IdempotencyService` conectado en `TransferController`, `MsiController`, `CardController.executePayment` o `BudgetController`.
  - **Sin pruebas de integración HTTP (`@WebMvcTest`/`MockMvc`), Testcontainers PostgreSQL ni paridad automática Python vs Java**.
- **Estado**: **PARCIALMENTE VERIFICADA**

---

### Fase 5: Clientes Móviles (iOS y Android)
- **Objetivo y alcance acordados** (`docs/07` líneas 176-185): App multiplataforma React Native / Expo operativa con SQLite + SQLCipher + Keychain/Keystore, pantallas funcionales y compilaciones probadas en simulador o dispositivo iOS y Android sincronizando con el backend.
- **Entregables existentes**:
  - [`mobile/package.json`](../../mobile/package.json)
  - [`mobile/App.tsx`](../../mobile/App.tsx)
  - [`mobile/src/api/client.ts`](../../mobile/src/api/client.ts) y [`mobile/src/api/client.js`](../../mobile/src/api/client.js)
  - [`mobile/src/components/SyncStatusBadge.tsx`](../../mobile/src/components/SyncStatusBadge.tsx)
  - [`mobile/src/screens/DashboardScreen.tsx`](../../mobile/src/screens/DashboardScreen.tsx), [`TransactionFormScreen.tsx`](../../mobile/src/screens/TransactionFormScreen.tsx), [`CardsScreen.tsx`](../../mobile/src/screens/CardsScreen.tsx), [`BudgetScreen.tsx`](../../mobile/src/screens/BudgetScreen.tsx)
  - [`mobile/test-mobile-suite.js`](../../mobile/test-mobile-suite.js) (4 aserciones JS simples)
- **Evidencia**:
  - `node mobile/test-mobile-suite.js`: 4/4 aserciones pasan (`evidence/mobile-suite-output.txt`), pero únicamente prueban `getBaseUrl()`/`setToken()`/`getToken()` en `MobileApiClient` y tres funciones auxiliares reescritas dentro del propio archivo de test.
- **Desviaciones, limitaciones y pendientes**:
  - **No compilable ni ejecutable como app móvil**: No existe `mobile/node_modules/`, `tsconfig.json`, `app.json` ni `index.js`. No se ha ejecutado `npm install`, `tsc`, `expo start`, `xcodebuild` ni compilación Android.
  - **Pantallas desconectadas**: `App.tsx` mantiene estado `useState` hardcodeado; `handleTransactionSubmit` solo incrementa un contador (`setPendingQueueCount(prev => prev + 1)`) sin invocar `OfflineSyncEngine` ni `MobileApiClient`; `handlePayCard` está vacío.
  - **Sin SQLite, SQLCipher ni Keychain/Keystore**: Aunque están listados en `package.json`, no existe una sola importación de `expo-sqlite`, `expo-secure-store` o `expo-local-authentication` en ningún archivo de `mobile/src/`.
  - **Incompatibilidad con backend**: `MobileApiClient.syncBatch` omite `client_id` requerido por `SyncBatchRequest` (`HTTP 400` comprobado en `evidence/local-http-sync-and-mvp-smoke.txt` [3a]), y `MobileApiClient` no tiene método `login()`.
  - **Cero pruebas en iOS y cero pruebas en Android** (ni simulador ni físico).
- **Estado**: **NO VERIFICADA**

---

### Fase 6: Piloto, Seguridad y Despliegue
- **Objetivo y alcance acordados** (`docs/07` líneas 189-199): Auditoría de seguridad completa, respaldo y restauración DR probados, pruebas de carga/estrés (`< 250 ms` promedio en sync), despliegue en ambiente piloto con usuarios reales y aceptación formal.
- **Entregables existentes**:
  - [`../09-seguridad-operaciones-y-despliegue.md`](../09-seguridad-operaciones-y-despliegue.md)
  - [`../../tests/test-concurrency-and-security.js`](../../tests/test-concurrency-and-security.js)
- **Evidencia**:
  - `node tests/test-concurrency-and-security.js`: 5/5 verificaciones pasan (`evidence/security-concurrency-output.txt`), acreditando únicamente revisión estática en código Java/SQL (`last_four`, ausencia de `float`/`double` en `src/main/java`, columna `token_hash`) y dos pruebas simuladas en memoria JS.
  - Smoke test HTTP local acreditó rechazo de `last_four` de 16 dígitos (`HTTP 400`), `401` sin token o tras `logout`, y aislamiento entre usuarios en `GET /api/v1/accounts/{id}` (`HTTP 404`).
- **Desviaciones, limitaciones y pendientes**:
  - **No hay despliegue piloto ni usuarios reales**: No existe evidencia de despliegue, logs de piloto ni acta de aceptación.
  - **Pruebas de carga/concurrencia reales NO ejecutadas**: El test 4 de `test-concurrency-and-security.js` simula 50 promesas contra un `Map` local en Node.js, no contra Spring Boot ni PostgreSQL/H2. No se midió latencia real de sincronización (`< 250 ms` no verificado).
  - **Respaldo y recuperación DR NO probados**: Los scripts `pg_dump`/`pg_restore` en `docs/09` son plantillas documentales; PostgreSQL (`psql`) ni siquiera está instalado en el entorno revisado.
  - **Falsa referencia a Actuator**: `docs/09` documenta `/actuator/health` y `/actuator/metrics`, pero `spring-boot-starter-actuator` no está en `pom.xml` (comprobado en runtime con `GET /actuator/health` → `HTTP 401`, no mapeado).
  - **Exposición parcial de errores/datos sensibles**: `GlobalExceptionHandler` captura cualquier `Exception` genérica y expone `ex.getMessage()` en HTTP 500; `docs/09` línea 147 contiene un valor ejemplo de contraseña en `.env`.
- **Estado**: **NO VERIFICADA**


---

## Addendum de Remediación y Verificación (`2026-12-02`)

**Nota de trazabilidad**: La evaluación superior corresponde a la línea base histórica (`3ea0ef8` / `aebc93e`). Las entregas de remediación posteriores (`Entrega 1` a `Entrega 5` en `main`) ejecutaron y verificaron las siguientes correcciones:

- **Backend Spring Boot (`mvn test`)**: **27/27 pruebas aprobadas** (`0` fallos, `0` errores, `0` omitidas), incluyendo `HttpContractsAndIdempotencyIntegrationTest`, `ConcurrencyAndFinancialRulesIntegrationTest`, `SyncIntegrationTest` y `MvpModulesIntegrationTest` sobre H2 modo PostgreSQL con migraciones Flyway `V1`–`V4`.
- **Web SPA (`tests/e2e-chrome-web.js`)**: Verificada en Google Chrome headless `155.0.8059.39` (`ALL_CHROME_WEB_E2E_TESTS_PASSED`: `0` errores HTTP 500, registro, 23 categorías, alta de cuenta y recarga persistente).
- **Móvil & Offline SQLite**: `tsc -p mobile/tsconfig.json --noEmit` (`0` errores), `mobile/test-money-regression.js` (`ALL_MONEY_REGRESSION_TESTS_PASSED`), `mobile/test-offline-sync-harness.js` (`7/7`), `mobile/test-mobile-suite.js` (`4/4`) y `mobile/test-sqlite-sync-e2e.js` (`ALL_SQLITE_E2E_SYNC_TESTS_PASSED`: `10/10` sincronizadas, `1` rechazada, `1` conflicto `REQUIRES_RESOLUTION`, aislamiento de usuario).
- **Carga HTTP (`tests/load-test-http.js` en H2 local)**: `100` peticiones (`50` lecturas + `50` escrituras idempotentes), `0` errores, `p50=14.6ms`, `p95=59.8ms`, `p99=82.7ms`.
- **Bloqueos de entorno preservados como `NO VERIFICADO`**:
  1. **PostgreSQL 16 real / Testcontainers / backup-restore**: Sin acceso al daemon Docker (`/var/run/docker.sock` permission denied) ni `psql` local.
  2. **Ejecución nativa iOS / Android**: Sin Android SDK (`adb`) ni macOS Xcode en este entorno Linux.
