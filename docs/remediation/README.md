# Plan de Remediación Ejecutable (`docs/remediation/`)

**Versión de partida**: Commit `3ea0ef81c8416940566135fae4631c704942d9c9` (`main`)  
**Fecha de apertura**: `2026-12-01`  
**Coordinador Técnico**: Antigravity Technical Coordinator

---

## 1. Propósito e Índice

Este directorio centraliza el plan ejecutable para corregir los defectos identificados en la auditoría independiente ([`../review/`](../review/)), completar el alcance real del MVP de **Finanzas MX** y producir evidencia verificable sin alterar requisitos ni ocultar bloqueos.

| Archivo | Contenido |
| :--- | :--- |
| [`README.md`](README.md) | Índice, reglas de coordinación por entregas y capacidades reales de agentes. |
| [`remediation-plan.md`](remediation-plan.md) | Catálogo completo de incidencias (`REM-*`), clasificación (defecto / riesgo / faltante), dependencias, responsables, criterios de aceptación y estado. |
| [`architecture-decisions.md`](architecture-decisions.md) | Especificación arquitectónica (`Arquitecto Spring Boot`) y contraste de dominio (`Analista de Dominio`), incluyendo decisiones que requieren confirmación del usuario. |

---

## 2. Esquema de Entregas Progresivas

1. **Entrega 1 — Contratos mínimos, errores HTTP e integridad financiera**:
   - Unificación `snake_case` + decimal strings (`@MoneyDecimal`), `GlobalExceptionHandler` RFC 9457 (`404`, `400`, `409`, `500` opaco), idempotencia atómica con `request_hash` y barrera de concurrencia (`V3`), `PESSIMISTIC_WRITE` sin deadlocks, reglas MSI (`payment_origin`, `auto_mark_past_paid`, `early_payoff` P-04), política de sobregiro y corrección de `toCents()` en `mobile/src/services/offlineSyncEngine.js`.
2. **Entrega 2 — Gasto offline/online completo con persistencia real**:
   - `SyncService.processBatch` con `PROPAGATION_REQUIRES_NEW` por mutación, `version` optimista (`REQUIRES_RESOLUTION`), `deleted_at` tombstones y `since_timestamp` incremental en `sync/pull`; almacenamiento persistente real en Móvil (`expo-sqlite` + adaptador persistente) y Web (`IndexedDB` + Service Worker); pruebas reales contra Spring Boot.
3. **Entrega 3 — Integración Web SPA y funcionalidades MVP pendientes**:
   - Categorías base + `CategoryController`, libro mayor (`GET /transactions`, cancelar/ejecutar), nóminas recurrentes (`quincenal_15_ultimo`/`catorcenal` + `@Scheduled` `P-02`), fechas de corte/pago (`REQ-CRD-01`), recálculo determinista, `Argon2id` transparente (`P-08`), exportaciones MVP (CSV/XLSX), adaptación de `static/app.js` y pruebas E2E en navegador real (Google Chrome).
4. **Entrega 4 — Clientes Móviles (`mobile/`)**:
   - Instalación reproducible (`npm install`, `tsconfig.json`, `app.json`), conexión de pantallas `.tsx` a SQLite + `OfflineSyncEngine` + `MobileApiClient`, login/logout/cambio de usuario con aislamiento local, configuración de URL para emulador/dispositivo, pruebas unitarias/integración y verificación de compilación según SDKs disponibles.
5. **Entrega 5 — Migración, Operación, Rendimiento y Piloto**:
   - `spring-boot-starter-actuator`, migrador SQLite $\rightarrow$ PostgreSQL y prueba de reconciliación sobre copia de datos de prueba, scripts y prueba de backup/restore, pruebas de carga HTTP medidas (`< 250 ms`), pipeline CI reproducible desde clon limpio y cierre de `docs/review/`.

---

## 3. Reglas de Gobernanza y Limitaciones de Agentes

- **Máximo 2 subagentes simultáneos** (`AGENTS.md`). Nunca dos escritores concurrentes sobre el mismo archivo.
- **Limitación técnica de modelos/esfuerzo**: En Antigravity, `invoke_subagent` solo expone `Model` (`inherit`, `flash_lite`, `flash`, `pro`) con modelos Gemini y no permite fijar niveles de esfuerzo (*low/medium/high*) por subagente de forma programática. Se respetan los roles de `.agents/agents/` sin simular configuraciones no comprobables.
- **Bloqueos reales del entorno local**:
  - Docker daemon inaccesible (`permission denied` en `/var/run/docker.sock`) y `psql` no instalado -> bloquean ejecución local directa de Testcontainers / PostgreSQL 16. Se prepararán perfiles, migraciones y pruebas ejecutables, marcando PostgreSQL real como **NO VERIFICADO** hasta disponer del servicio.
  - Ausencia de macOS/Xcode y Android SDK/`adb` -> bloquean compilación nativa iOS/Android en dispositivo/simulador, manteniéndolos como **NO VERIFICADO** si no están disponibles.
