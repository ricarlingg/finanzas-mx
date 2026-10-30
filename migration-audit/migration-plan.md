# Plan de Migración de Finanzas MX a Spring Boot

Este documento establece la estrategia, fases de ejecución, mecanismos de conservación de datos, criterios de aceptación y plan de reversión para migrar **Finanzas MX** desde **Python 3.12 / SQLite 3.45** hacia **Java 21 / Spring Boot 3.3+ / PostgreSQL 16+**.

La migración está diseñada para ejecutarse **sin pérdida de datos, sin tiempos de indisponibilidad prolongados y manteniendo la aplicación original en Python como fuente de verdad y referencia de paridad contable**.

---

## 1. Principios Rectores de la Migración

1. **Paridad Financiera al Centavo**: Ningún saldo de cuenta, deuda de tarjeta, proyección ni presupuesto puede diferir en $\$0.01$ entre el motor Python y el motor Spring Boot.
2. **Preservación Estricta de Reglas de Negocio**: La preferencia del usuario de marcar mensualidades MSI pasadas como pagadas por defecto se preserva íntegramente.
3. **No Regresión de Interfaz**: El frontend SPA existente ([frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)) debe funcionar de manera transparente con el nuevo backend sin requerir reescritura de vistas.
4. **Respaldo y Reversibilidad Continua**: En cada fase se cuenta con un procedimiento probado de reversión (*rollback*).

---

## 2. Cronograma de Fases de Migración

```mermaid
flowchart TD
    P0["Fase 0: Preparación y Entorno Base\n(PostgreSQL, Flyway, Testcontainers)"]
    P1["Fase 1: Esquema, Entidades y Migración de Datos\n(SQLite -> PostgreSQL con Verificación SHA-256)"]
    P2["Fase 2: Autenticación y Seguridad\n(Spring Security, Tokens, PBKDF2)"]
    P3["Fase 3: Motor Financiero Central\n(Cuentas, Gastos, Tarjetas, Compras MSI)"]
    P4["Fase 4: Planeación y Analítica\n(Presupuestos, Seguros, Calendario, Proyecciones)"]
    P5["Fase 5: Reportes, Exportaciones y Respaldos\n(CSV, Excel, PDF, JSON Restore)"]
    P6["Fase 6: Ejecución en Sombra y Paridad Contable\n(Pruebas de Comparación 1 a 1 Python vs Java)"]
    P7["Fase 7: Despliegue y Conmutación Controlada\n(Cutover a Spring Boot con Plan de Reversión)"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
```

---

## 3. Detalle por Fase de Migración

### Fase 0: Preparación, Entorno Base y Control de Versiones
- **Objetivo**: Inicializar el proyecto Spring Boot y definir el esquema base versionado con Flyway.
- **Acciones**:
  1. Crear proyecto con Spring Initializr: Java 21, Spring Boot 3.3.x, Gradle o Maven.
  2. Configurar dependencias: `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`, `flyway-core`, `postgresql`, `mapstruct`, `springdoc-openapi`.
  3. Crear script `V1__initial_schema.sql` en Flyway traduciendo el DDL de [backend/schema.sql](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/schema.sql) a PostgreSQL:
     - Reemplazar tipos `TEXT` monetarios por `NUMERIC(14,2)`.
     - Reemplazar booleanos `INTEGER` (0/1) por `BOOLEAN`.
     - Reemplazar timestamps `TEXT` por `TIMESTAMPTZ`.
  4. Configurar Testcontainers con PostgreSQL para la suite de integración.
- **Criterio de Aceptación**: Flyway ejecuta la migración limpia en PostgreSQL y las 21 tablas se crean con claves foráneas e índices correctos.

---

### Fase 1: Migración y Verificación de Datos (SQLite $\rightarrow$ PostgreSQL)
- **Objetivo**: Extraer los datos existentes en `data/finanzas_mx.sqlite3` y cargarlos en PostgreSQL sin pérdida de información ni alteración de saldos.
- **Estrategia de Carga**:
  1. Utilizar el respaldo lógico estructurado [data/backups/finanzas_mx_logical_backup_20261012_215916.json](file:///home/rick/Escritorio/AntigravityProjects/Expenses/data/backups/finanzas_mx_logical_backup_20261012_215916.json) como fuente de datos canónica.
  2. Diseñar script de carga `DataMigrationService.java` que inserte las filas en orden de dependencia topológica respetando las claves foráneas:
     `users` $\rightarrow$ `categories` $\rightarrow$ `accounts` $\rightarrow$ `credit_cards` $\rightarrow$ `msi_purchases` $\rightarrow$ `msi_installments` $\rightarrow$ `transactions` $\rightarrow$ ...
  3. Realizar conversión de tipos:
     - `amount: "1166.67"` $\rightarrow$ `new BigDecimal("1166.67")`.
     - `is_system: 1` $\rightarrow$ `true`.
- **Criterio de Aceptación**:
  - Conteo de filas en PostgreSQL exactamente igual al de SQLite en las 21 tablas.
  - Suma de saldos bancarios y deudas de tarjeta idénticos al centavo:
    - Banamex Costco: Deuda deudor exacto $\$16,466.64$.
    - BBVA Oro: Deuda deudor exacto $\$5,900.00$.
  - Cero violaciones de claves foráneas.

---

### Fase 2: Módulo de Autenticación y Seguridad
- **Objetivo**: Implementar `auth` con Spring Security manteniendo compatibilidad de contraseñas y sesiones existentes.
- **Acciones**:
  1. Configurar `SecurityFilterChain` con política `SessionCreationPolicy.STATELESS`.
  2. Implementar `Pbkdf2PasswordEncoder` configurado con 210,000 iteraciones y algoritmo SHA-256 para que las contraseñas existentes de los usuarios sigan funcionando sin requerir reseteo.
  3. Implementar `BearerTokenAuthenticationFilter` que extraiga el header `Authorization: Bearer <token>` y verifique `user_sessions`.
  4. Implementar endpoints: `/api/auth/register`, `/api/auth/login`, `/api/auth/demo-login`, `/api/auth/logout`, `/api/auth/me`.
- **Criterio de Aceptación**: El usuario `demo@finanzasmx.com` inicia sesión con su contraseña existente (`DemoMX2026!`) y recibe un token Bearer funcional.

---

### Fase 3: Motor Financiero (Cuentas, Gastos, Tarjetas y MSI)
- **Objetivo**: Portar la lógica contable central de [`FinancialEngine`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py).
- **Acciones**:
  1. Implementar `AccountService` con el algoritmo determinista de `recalculateBalance()`.
  2. Implementar `TransactionService` con soporte para transacciones débito, efectivo, transferencias y gastos con tarjeta.
  3. Implementar `CreditCardService` con cálculo de fechas de corte mexicanas y crédito disponible.
  4. Implementar `MsiService` con la distribución exacta de centavos y la **regla de negocio de pagos pasados por defecto (`autoMarkPastPaid = true`)**, clasificándolos formalmente como `PaymentOrigin.HISTORICAL_DEFAULT`.
  5. Implementar pagos a tarjeta (`/api/cards/pay`) sin duplicar gastos.
- **Criterio de Aceptación**: La suite de pruebas de Fase B (`tests/test_financial_engine_audit.py`) ejecutada contra el backend de Spring Boot pasa al 100%.

---

### Fase 4: Planeación, Analítica y Calendario
- **Objetivo**: Portar presupuestos, deudas, seguros, metas, proyecciones y calendario.
- **Acciones**:
  1. Implementar `BudgetService` con cálculo de ventana temporal y alertas 70/90/100%.
  2. Implementar `InsuranceService` con cobro mensual de pólizas y avance de fecha de facturación.
  3. Implementar `SavingsService` con cálculo de patrimonio neto aislando el límite de crédito.
  4. Implementar `CalendarService` con vista mensual y resumen lateral consolidado.
  5. Implementar `CashflowProjectionService` con simulación día a día a 3, 6 y 12 meses y detección de iliquidez.
  6. Implementar `DashboardService` con los 12 KPIs financieros.
- **Criterio de Aceptación**: Los cálculos del Dashboard y Proyecciones coinciden exactamente con los de Python.

---

### Fase 5: Reportes, Exportaciones y Respaldos
- **Objetivo**: Portar generadores de archivos y auditoría.
- **Acciones**:
  1. Implementar `ReportService` con la conciliación tripartita (Gasto Económico vs Flujo de Efectivo vs Pago de Deuda).
  2. Implementar exportadores con Apache POI (`.xlsx`) y OpenPDF (`.pdf`), y exportador CSV con neutralización de inyección de fórmulas (`[=+\-@]`).
  3. Implementar `BackupRestoreService` con endpoints `/api/export/backup` y `/api/backup/restore` transaccional.
- **Criterio de Aceptación**: Los archivos CSV, Excel y PDF generados se abren correctamente y coinciden con las cifras del sistema.

---

### Fase 6: Ejecución en Sombra y Pruebas de Paridad Contable
- **Objetivo**: Ejecutar simultáneamente ambos backends y certificar la paridad total antes del corte final.
- **Estrategia**:
  1. Levantar el backend de Python en el puerto `8080` y el backend de Spring Boot en el puerto `8081`.
  2. Ejecutar un script de pruebas de paridad (`parity_test_runner.py`) que envíe las mismas solicitudes HTTP a ambos servidores y compare las respuestas JSON campo por campo:
     - `/api/dashboard`
     - `/api/accounts`
     - `/api/cards`
     - `/api/msi`
     - `/api/calendar`
     - `/api/projections`
     - `/api/reports`
- **Criterio de Aceptación**: 0 diferencias en montos numéricos, fechas o estructuras JSON.

---

### Fase 7: Conmutación Controlada (Cutover) y Estrategia de Reversión
- **Procedimiento de Cutover**:
  1. Generar respaldo final de SQLite (`data/finanzas_mx.sqlite3`).
  2. Ejecutar sincronización final de datos hacia PostgreSQL.
  3. Cambiar el puerto del servidor Spring Boot a `8080` para que el frontend SPA apunte directamente a él.
  4. Iniciar servicio Spring Boot con `java -jar finanzas-mx.jar`.
- **Estrategia de Reversión (Rollback)**:
  - Si se detecta cualquier anomalía o inconsistencia financiera en producción durante las primeras 48 horas:
    1. Detener el proceso Java.
    2. Reactivar el servidor original Python con `python3 app.py`.
    3. Ningún dato previo de SQLite habrá sido alterado ni eliminado durante la migración.
