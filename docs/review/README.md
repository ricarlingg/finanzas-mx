# Paquete de Cierre y Evidencia Independiente — `finanzas-mx`

**Propósito**: Proporcionar a un revisor independiente evidencia objetiva, verificable y sin afirmaciones no comprobadas sobre el estado real de las seis fases del proyecto **Finanzas MX** (más la Fase 0 de preparación).

> [!IMPORTANT]
> Este paquete se elaboró inspeccionando directamente el código fuente, migraciones SQL, contratos OpenAPI, pruebas automatizadas, bitácoras de Git y ejecuciones locales sobre perfil `test`/`local` (H2 en memoria). Ninguna fase se da por verificada únicamente porque `docs/PROGRESS.md` o reportes previos la declaren completada.

---

## 1. Identificación de la Versión Revisada

| Atributo | Valor Verificado |
| :--- | :--- |
| **Repositorio de referencia** | `https://github.com/ricarlingg/finanzas-mx` (`origin`: `https://github.com/ricarlingg/finanzas-mx.git`) |
| **Rama actual** | `main` (sincronizada con `origin/main` antes de agregar este paquete de revisión) |
| **Commit completo revisado (código y docs base)** | `aebc93e18e30bd8a1795b3914706f8b359bc044d` (`aebc93e` — *chore: integrate initial GitHub README.md*, fecha `2026-12-01 16:59:32 -0600`) |
| **Último commit de código funcional** | `14e0837230a2b9768461e70cc288c13428c779b8` (`14e0837` — *feat: complete phase 6 security audit, concurrency validation, and operations manual*, fecha `2026-11-19 13:36:13 -0600`) |
| **Cambios locales sin registrar** | Este paquete de auditoría se generó localmente bajo `docs/review/` (archivos sin commit ni push en GitHub para respetar el límite de no publicar cambios). Ningún archivo de código fuente, configuración ni prueba existente fue modificado respecto al commit `aebc93e`. |
| **Fecha de revisión** | `2026-12-01` (`2026-12-01T17:10:46-06:00` a `17:20` CST) |

> [!NOTE]
> El código bajo revisión corresponde exactamente al commit `aebc93e18e30bd8a1795b3914706f8b359bc044d`. Los artefactos locales adicionales corresponden únicamente a la compilación en `target/` (ignorado por `.gitignore`) y al presente paquete documental/evidencia en `docs/review/`.

---

## 2. Versiones de Herramientas, Dependencias y Entornos Disponibles

### 2.1 Herramientas del Entorno Local de Revisión
- **Sistema Operativo**: Linux `7.0.0-42-generic` (`#42~24.04.1-Ubuntu SMP PREEMPT_DYNAMIC`, arquitectura `x86_64` / `amd64`).
- **Java JDK**: OpenJDK `21.0.13.1+2-LTS` (Eclipse Adoptium Temurin, `/home/rick/.local/jdk-21`).
- **Apache Maven**: `3.9.9` (`/home/rick/.local/maven`).
- **Node.js / npm**: `v20.18.0` / `10.8.2` (`/home/rick/.local/node`).
- **Docker**: `29.9.0, build f415da8` (disponible en CLI; no utilizado en suites locales).
- **PostgreSQL CLI (`psql`)**: **No instalado**.
- **Toolchains móviles (`adb`, `xcodebuild`, `expo`, `eas`)**: **No instalados**.

### 2.2 Dependencias Principales Declaradas
- **Backend (`pom.xml`)**:
  - `spring-boot-starter-parent`: `3.3.5`
  - `java.version`: `21`
  - `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`, `spring-boot-starter-validation`
  - `postgresql` (runtime), `com.h2database:h2` (runtime — usado en perfiles `local` y `test`)
  - `flyway-core`, `flyway-database-postgresql`
  - `springdoc-openapi-starter-webmvc-ui`: `2.6.0`
  - `lombok` (optional)
  - `spring-boot-starter-test`, `spring-security-test`
  - **Nota sobre ausencias**: No están declarados `spring-boot-starter-actuator`, `testcontainers`, `argon2-jvm` / `bouncycastle`, `apache-poi` ni `openpdf`.
- **Cliente Móvil (`mobile/package.json`)**:
  - Declarados: `expo` `~51.0.0`, `expo-sqlite` `~14.0.0`, `expo-local-authentication` `~14.0.0`, `expo-secure-store` `~13.0.0`, `typescript` `^5.3.0`.
  - **Estado real en disco**: `mobile/node_modules/` **no existe**; las dependencias declaradas no están instaladas ni compiladas.

### 2.3 Entornos y Plataformas Disponibles para Verificar
- **Disponible y verificado**:
  - Ejecución local JVM (Java 21 / Maven 3.9.9) con base de datos **H2 en modo de compatibilidad PostgreSQL** (`jdbc:h2:mem:finanzasmx_test` y `jdbc:h2:mem:finanzasmx`).
  - Ejecución local de scripts Node.js (`v20.18.0`).
  - Empaquetado de JAR ejecutable Spring Boot y pruebas HTTP locales con `curl`.
- **No disponible / No verificado**:
  - Instancia real de PostgreSQL 16+ ni Testcontainers.
  - Simulador o dispositivo físico **iOS** (requiere macOS + Xcode).
  - Emulador o dispositivo físico **Android** (requiere Android SDK / `adb` / Expo).
  - Navegador automatizado E2E (Playwright/Cypress/Selenium) sobre la SPA Web, aunque se verificó por HTTP la falla de endpoints requeridos por `app.js`.
  - Ambiente piloto / producción con usuarios reales.

---

## 3. Índice del Paquete de Revisión (`docs/review/`)

| Documento | Contenido Principal |
| :--- | :--- |
| [`README.md`](README.md) | Identificación de versión revisada, inventario de herramientas/entornos e índice del paquete. |
| [`closure-summary.md`](closure-summary.md) | Evaluación independiente fase por fase (Fase 0 + Fases 1 a 6), criterios, evidencias, desviaciones y dictamen. |
| [`requirements-traceability.md`](requirements-traceability.md) | Inventario documental original y derivado, clasificación de decisiones (`P-01`..`P-11`) y matriz requisito → código → prueba → resultado. |
| [`test-evidence.md`](test-evidence.md) | Inventario de pruebas ejecutadas e históricas, reporte por bloques de cobertura (Backend, Auth, Offline/Sync, Clientes, Operación/Piloto). |
| [`reproduction-guide.md`](reproduction-guide.md) | Pasos reproducibles y seguros (sin secretos) para compilar, levantar entorno local, ejecutar pruebas y restablecer datos. |
| [`known-issues.md`](known-issues.md) | Registro detallado de defectos críticos/altos/medios, discrepancias entre documentos y código, y brechas pendientes. |
| [`evidence/`](evidence/) | Salidas literales depuradas de las ejecuciones locales (`mvn test`, `mvn package`, Node.js suites, smoke tests HTTP y Surefire). |
