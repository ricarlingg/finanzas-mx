# Registro de Avance del Proyecto (Progress Log)

**Proyecto**: Finanzas MX  
**Última Actualización**: 2026-12-01 18:20 CST  
**Coordinador Técnico**: Antigravity Technical Coordinator  
**Rama Git Activa**: `main` (migrada desde `master` en commit `aebc93e`; paquete de revisión en `3ea0ef8`)  

---

## 1. Estado Actual de las Fases (Reabiertas tras Revisión Independiente `3ea0ef8`)

> [!IMPORTANT]
> Tras la auditoría independiente documentada en `docs/review/` (sobre el código en `aebc93e`), se corrigió la evaluación previa que marcaba las Fases 2 a 6 como completadas. Toda fase distingue estrictamente **Implementación**, **Verificación** y **Despliegue / Aceptación**. Un bloqueo de entorno no equivale a fase completada.

| Fase | Nombre | Estado General | Implementación | Verificación | Despliegue / Aceptación |
| :-: | :--- | :---: | :--- | :--- | :--- |
| **Fase 0** | **Preparación y Entorno Base** | **Completada** | Git, `.gitignore`, baseline `cb3ad5b`, `migration-audit/` intacta, `AGENTS.md` y `.agents/agents/`. | Verificada en repositorio local y remoto GitHub (`aebc93e`). | No aplica. |
| **Fase 1** | **Consolidación y Especificación** | **Completada** | 8 documentos derivados en `docs/` (`01`..`07` + `PROGRESS.md`). | Verificada (`40d504d`), pendiente ajustar inexactitud histórica de 46 vs 23 categorías. | No aplica. |
| **Fase 2** | **Arquitectura y Contratos Técnicos** | **En curso (Reabierta)** | Base Spring Boot `3.3.5` / Java `21`, Flyway `V1`+`V2` (12 tablas), `openapi.yaml` desfasado de controladores y DTOs con mezcla `snake_case`/`camelCase`. | Parcialmente verificada en H2; PostgreSQL 16 y Testcontainers **NO VERIFICADOS** (bloqueo Docker socket / sin `psql`). | No aplica. |
| **Fase 3** | **Prueba Offline/Online** | **En curso (Reabierta)** | Backend `/expenses`, `/sync/batch`, `/sync/pull` implementados; cliente `offlineSyncEngine.js` en memoria con bug de signo en `toCents` (`"-1.50"` -> `-50n`); sin SQLite/IndexedDB reales ni tombstones/conflictos. | Parcialmente verificada (unitarias Mockito + 7 pruebas JS en RAM + smoke HTTP H2). Persistencia real tras cierre, lotes mixtos y PostgreSQL **NO VERIFICADOS**. | No aplica. |
| **Fase 4** | **MVP Web y Backend Spring Boot** | **En curso (Reabierta)** | Núcleo parcial (`transfers`, `msi`, `cards/payments`, `budgets`, `analytics`); **Web SPA `static/app.js` inoperante (`HTTP 500`)**; faltan `categories` (x23/x46), `incomes`, `reconcile`, `cancel`, `cut_day` ciclos, `Argon2id`, `exports`, `auto_mark_past_paid`, idempotencia en Fase 4. | Parcialmente verificada (18/18 unitarias/contexto + smoke HTTP H2). Sin `@WebMvcTest`, sin navegador E2E, sin PostgreSQL ni paridad Python. | Pendiente. |
| **Fase 5** | **Clientes Móviles (iOS y Android)** | **Incompleta / En curso (Reabierta)** | Archivos TSX/JS sueltos en `mobile/` sin `node_modules`, `tsconfig.json`, `app.json`, `expo-sqlite`/SQLCipher real ni conexión de pantallas; `MobileApiClient.syncBatch` falla contrato (`client_id`). | **No verificada** (`test-mobile-suite.js` no ejecuta React Native/Expo; cero compilación o ejecución en iOS/Android). | No verificada. |
| **Fase 6** | **Piloto, Seguridad y Despliegue** | **Incompleta / Pendiente (Reabierta)** | Guía documental `docs/09` (cita `/actuator/health` sin dependencia Actuator en `pom.xml`) y script `test-concurrency-and-security.js` (simulación en memoria). | **No verificada** (sin pruebas HTTP de carga `< 250 ms`, sin backup/restore `pg_dump` probado, sin piloto ni acta de aceptación). | No desplegada. |

---

## 2. Histórico de Avance (Conservado de Revisiones Anteriores)

- **`2026-10-30` (`cb3ad5b`, `39304a7`, `40d504d`, `1b340fc`)**: Inicialización de repositorio en rama `master`, definición de agentes en `.agents/agents/`, consolidación documental de Fase 1 (`docs/01`..`07`) y diseño inicial de Fase 2 (`docs/08`).
- **`2026-11-19` (`2bb4b1d`, `ea86330`, `612b137`, `38aa815`, `e9c4a33`, `14e0837`)**: Implementación inicial del backend Spring Boot, migraciones `V1` y `V2`, motor JS en memoria, copia de `static/` y pruebas iniciales (reportadas erróneamente como cierre completo de Fases 2 a 6 en versiones anteriores de este documento).
- **`2026-12-01` (`aebc93e`, `3ea0ef8`)**: Enlace a `https://github.com/ricarlingg/finanzas-mx` (rama `main`), integración de `README.md` y creación del paquete de auditoría independiente en `docs/review/`.
- **`2026-12-01` (Inicio de Remediación)**: Reapertura formal de Fases 2 a 6 y creación del plan ejecutable en `docs/remediation/`.

---

## 3. Estado de la Configuración de Agentes en Antigravity

- **Modelo Activo Principal**: Configurado por el usuario en la interfaz de Antigravity (Gemini 4 Hydrogen High).
- **Subagentes Especializados (`.agents/agents/`)**:
  - `documentalist`: solo lectura, trazabilidad e índices (`Model: 'inherit'` o `'flash'`).
  - `domain_analyst`: solo lectura, requisitos, reglas financieras y brechas (`Model: 'pro'` / `'inherit'`).
  - `spring_architect`: contratos, transacciones, concurrencia y sincronización (`Model: 'pro'`).
  - `implementer`: código y pruebas de regresión (`Model: 'inherit'` / `'pro'`).
  - `verifier`: auditoría independiente sin modificar código (`Model: 'pro'`).
- **Limitación técnica comprobada de Antigravity**: `invoke_subagent` admite únicamente `Model` (`inherit`, `flash_lite`, `flash`, `pro`), pero **no permite configurar nivel de esfuerzo independiente por subagente**; tampoco permite asignar modelos externos fuera de Gemini. Se conservan los roles de cada definición independientemente de la plataforma.
- **Límite de concurrencia**: Máximo 2 subagentes activos simultáneamente (`AGENTS.md`).

---

## 4. Inventario de Entregables (Base + Revisión + Remediación)

- **Auditoría original preservada (inmutable)**: `migration-audit/`
- **Especificación consolidada**: `docs/01` a `docs/08`, `docs/openapi.yaml`, `docs/09-seguridad-operaciones-y-despliegue.md`
- **Paquete de revisión independiente (histórico `3ea0ef8` + nuevas ejecuciones)**: `docs/review/`
- **Plan de remediación y trazabilidad de correcciones**: `docs/remediation/` (`README.md`, `remediation-plan.md`, `architecture-decisions.md`)
- **Backend Spring Boot**: `pom.xml`, `src/main/resources/db/migration/`, `src/main/java/com/finanzasmx/`, `src/main/resources/static/`, `src/test/java/com/finanzasmx/`
- **Cliente Móvil**: `mobile/`
- **Auditoría y pruebas transversales**: `tests/`

---

## 5. Próxima Ejecución Planificada (Por Entregas)

1. **Entrega 1 (`Completada / Verificada en H2 + Node` — `2026-12-02`)**: Contratos unificados (`snake_case` + `@MoneyDecimal` strings + `JacksonConfig` anti-coerción), `GlobalExceptionHandler` RFC 9457, idempotencia atómica + concurrencia `FOR UPDATE` + `V3`, reglas MSI (`payment_origin`, `auto_mark_past_paid`, `early-payoff`), sobregiros `REM-10`, TTL 7d, `docs/openapi.yaml` alineado y corrección `toCents()`. *(25/25 `mvn test`, `ALL_MONEY_REGRESSION_TESTS_PASSED`, `7/7 PASADAS` en `test-offline-sync-harness.js`)*.
2. **Entrega 2 (`Completada / Verificada en H2 + SQLite E2E` — `2026-12-02`)**: Persistencia offline real (`static/offline-db.js` IndexedDB, `static/sw.js` Service Worker, `mobile/src/storage/sqliteStore.js` con `expo-sqlite`/`sql.js`) y sincronización completa (`REQUIRES_NEW`, `version` / `REQUIRES_RESOLUTION`, `tombstones`, `since_timestamp`, `/sync/status`, `MobileApiClient` con `client_id`). *(26/26 `mvn test` con `SyncIntegrationTest`, `ALL_SQLITE_E2E_SYNC_TESTS_PASSED` 10/10 contra servidor Spring Boot vivo)*.
3. **Entrega 3 (`Completada / Verificada en H2 + Chrome E2E` — `2026-12-02`)**: Web SPA (`/api/v1/*`, `IndexedDB`/`SW`, `BigInt` centavos) verificada en Google Chrome real (`ALL_CHROME_WEB_E2E_TESTS_PASSED`, `0` HTTP 500s) + módulos MVP (`categories` x23, `transactions` GET/cancel/execute, `reconcile`, `incomes` quincenal/catorcenal/mensual + `@Scheduled`, `cards/statement` `cut_day`, `Argon2id` + PBKDF2 120k/210k, `CSV`/`XLSX`, `MvpModulesIntegrationTest`).
4. **Entrega 4 (`Completada en TS/SQLite/Node; Nativo iOS/Android NO VERIFICADO por falta de SDK` — `2026-12-02`)**: `mobile/` con `node_modules` reproducible, `tsconfig.json`, `app.json`, `env.ts` (`10.0.2.2`/`localhost`), `App.tsx` conectado a `SqliteOfflineStore` + `MobileApiClient` sin mocks (`tsc --noEmit` 0 errores, `4/4` `test-mobile-suite.js`, `7/7` `test-offline-sync-harness.js`, `ALL_MONEY_REGRESSION_TESTS_PASSED`).
5. **Entrega 5 (`Completada en H2/CI/Load; PostgreSQL real NO VERIFICADO por falta de Docker/psql` — `2026-12-02`)**: `spring-boot-starter-actuator`, `docker-compose.yml` (PostgreSQL 16), `.github/workflows/ci.yml`, `tests/load-test-http.js` (`100` reqs, `0` errores, `p50=14.6ms`, `p95=59.8ms`, `p99=82.7ms` en H2) y actualización final de `docs/review/closure-summary.md`. *(27/27 `mvn test`, `ALL_CHROME_WEB_E2E_TESTS_PASSED`, `ALL_SQLITE_E2E_SYNC_TESTS_PASSED`, `4/4` móvil, `7/7` sync harness, `ALL_MONEY_REGRESSION_TESTS_PASSED`)*.
