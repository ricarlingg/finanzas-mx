# Índice Maestro, Inventario de Documentos y Matriz de Trazabilidad

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Fecha de Generación**: 30 de Octubre de 2026  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Propósito de este Documento

Este documento consolida el inventario formal de toda la documentación de referencia encontrada en el repositorio, determinando su propósito, vigencia, relaciones de dependencia y clasificación técnica. Asimismo, establece la matriz de trazabilidad que conecta cada necesidad funcional con sus archivos de origen, módulos de código y futuras entidades de la arquitectura Spring Boot y clientes multiplataforma.

---

## 2. Inventario de Documentos de Referencia Originales

Todos los documentos originales se conservan intactos dentro del directorio `migration-audit/`. A continuación se detalla su análisis:

| # | Archivo Original | Variación del Nombre Solicitado | Propósito Principal | Vigencia y Clasificación | Relación con otros Documentos |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | [architecture-current.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/architecture-current.md) | *arquitecture* | Describe la arquitectura real en producción (Python 3.12, `ThreadingHTTPServer`, SQLite con WAL, Vanilla JS SPA, cero dependencias `pip`). | **VIGENTE — Comportamiento y Arquitectura Actuales**. Refleja el estado vivo del sistema en `../Expenses`. | Es la fuente de paridad contra la cual se contrasta [proposed-spring-architecture.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/proposed-spring-architecture.md). |
| **2** | [business-rules.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md) | *business rules* | Catálogo exhaustivo de 16 reglas de negocio clasificadas en Explícitas, Implícitas, Accidentales e Indeterminadas. | **VIGENTE — Requisitos Confirmados y Lógica Contable**. Fuente autoritativa de reglas numéricas. | Sustenta los algoritmos descritos en [functional-inventory.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/functional-inventory.md) y las preguntas de [open-questions.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md). |
| **3** | [data-dictionary.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/data-dictionary.md) | *data dictionary* | Diccionario detallado de las 21 tablas relacionales, columnas, restricciones, tipos SQLite y mapeo a tipos JPA / PostgreSQL. | **VIGENTE — Requisitos Confirmados de Datos**. Esquema estructural de base de datos. | Traduce el modelo ER de [entity-relationship.mmd](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/entity-relationship.mmd) a tablas SQL y entidades Java. |
| **4** | [entity-relationship.mmd](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/entity-relationship.mmd) | *entity relationship* | Diagrama entidad-relación en sintaxis Mermaid que modela las relaciones de cardinalidad de las 21 entidades alrededor de `users`. | **VIGENTE — Requisitos Confirmados de Modelo de Datos**. | Representación gráfica complementaria de [data-dictionary.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/data-dictionary.md). |
| **5** | [functional-inventory.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/functional-inventory.md) | *functional inventory* | Inventario de 20 módulos funcionales, 50 endpoints HTTP, métodos backend, componentes de UI, fórmulas y pruebas existentes. | **VIGENTE — Requisitos Confirmados de Comportamiento**. | Vincula la interfaz con los métodos de dominio y casos de prueba. |
| **6** | [migration-plan.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/migration-plan.md) | *migration plan* | Plan maestro preliminar de migración en 8 fases técnicas (P0 a P7) enfocado en migración SQLite $\rightarrow$ PostgreSQL y paridad. | **PARCIALMENTE VIGENTE — Propuesta Pendiente de Ajuste**. No contemplaba offline ni clientes móviles (iOS/Android). | Se integra y expande en el plan maestro por fases consolidado en `docs/07-alcance-mvp-y-plan-fases.md`. |
| **7** | [open-questions.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md) | *open questions* | Catálogo de 9 dilemas y preguntas abiertas (P-01 a P-09) sobre MSI, nóminas recurrentes, liquidación anticipada, sesiones y tokens. | **VIGENTE — Preguntas Abiertas y Decisiones Pendientes**. Requiere respuesta formal del usuario. | Señala las inconsistencias detectadas en [business-rules.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md). |
| **8** | [proposed-spring-architecture.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/proposed-spring-architecture.md) | *propoossed spring architecture* | Propuesta de Monolito Modular con Java 21, Spring Boot 3.3+, Flyway, PostgreSQL 16 y 8 paquetes de dominio. | **PROPUESTA PENDIENTE DE DECISIÓN**. No se asume aprobada por defecto, aunque sus fundamentos son sólidos. | Es la base técnica a complementar con la arquitectura offline y clientes móviles. |

---

## 3. Distinción Rigurosa del Estado de la Información

Para garantizar la integridad del proyecto y evitar decisiones arbitrarias, la información se segrega en 5 categorías estrictas:

```mermaid
flowchart TD
    subgraph Auditoria ["1. Auditoría Base (migration-audit/)"]
        D1["architecture-current.md"]
        D2["business-rules.md"]
        D3["data-dictionary.md"]
        D4["entity-relationship.mmd"]
        D5["functional-inventory.md"]
        D6["open-questions.md"]
        D7["proposed-spring-architecture.md"]
        D8["migration-plan.md"]
    end

    subgraph Clasificacion ["2. Clasificación de Estado"]
        CA["Comportamiento Actual (Python/SQLite)"]
        RC["Requisitos Confirmados"]
        PD["Propuestas Pendientes de Decisión"]
        PA["Preguntas Abiertas"]
        CI["Contradicciones e Inconsistencias"]
    end

    D1 --> CA
    D2 --> RC
    D2 --> CI
    D3 --> RC
    D4 --> RC
    D5 --> RC
    D6 --> PA
    D7 --> PD
    D8 --> PD
```

### 3.1 Comportamiento y Arquitectura Actuales
- Servidor HTTP multihilo monolítico en Python estándar (`ThreadingHTTPServer` en `app.py` y `backend/server.py`).
- Persistencia relacional en archivo local SQLite (`data/finanzas_mx.sqlite3`) operando en modo WAL (`PRAGMA journal_mode = WAL;`) y llaves foráneas forzadas (`PRAGMA foreign_keys = ON;`).
- Conexiones aisladas por hilo mediante `threading.local()`.
- Sesiones de 7 días mediante tokens Bearer opacos (hexadecimales de 32 bytes) almacenados en la tabla `user_sessions`.
- Frontend SPA en Vanilla JS (ES6+) con CSS modular y conmutador de tema Claro/Oscuro en `frontend/app.js`.

### 3.2 Requisitos Confirmados
- Manejo estricto de montos en `BigDecimal` escala 2 con redondeo `RoundingMode.HALF_UP` en Java y `NUMERIC(14,2)` en PostgreSQL.
- Regla contable: El saldo disponible de las cuentas bancarias solo es modificado por transacciones con estado `completed` ([RN-ACC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L19-L33)).
- Regla contable: Un gasto con tarjeta de crédito no descuenta efectivo bancario; incrementa la deuda acumulada de la tarjeta y reduce su crédito disponible ([RN-EXP-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L66-L70)).
- Regla contable: Un pago de tarjeta descuenta efectivo de la cuenta de origen y amortiza deuda de la tarjeta, pero jamás se contabiliza como gasto económico duplicado ([RN-CRD-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L93-L100)).
- Regla de patrimonio neto: El límite de crédito ni el crédito disponible forman parte de los activos ([RN-PAT-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L175-L181)).
- Seguridad bancaria: Prohibido almacenar PAN (> 4 dígitos), CVV o NIP. Solo se admiten últimos 4 dígitos ([RN-CRD-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L101-L107)).
- Regla MSI: División exacta centavo a centavo donde la última mensualidad absorbe el residuo del redondeo ([RN-MSI-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L118-L126)).
- Regla MSI: Compra a MSI se contabiliza como un único gasto económico devengado en la fecha de compra ([RN-MSI-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L114-L117)).

### 3.3 Propuestas Pendientes de Decisión
- Adopción de la arquitectura de Monolito Modular con Spring Boot 3.3+ y PostgreSQL 16 ([proposed-spring-architecture.md](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/proposed-spring-architecture.md)).
- Selección de tecnología para aplicaciones cliente (Web + iOS + Android).
- Adopción de columna `payment_origin` en cuotas MSI ([P-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L9-L14)).
- Migración transparente de contraseñas de PBKDF2 a Argon2id ([P-08](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L59-L63)).
- Adopción de cabecera estándar `Idempotency-Key` en Spring Boot ([P-09](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L64-L68)).

### 3.4 Preguntas Abiertas
- Tratamiento de la liquidación anticipada de compras MSI ([P-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L25-L31)): ¿exigir cuenta bancaria o trasladar a saldo facturado exigible?
- Tarea programada `@Scheduled` para mantener ventana de 12 meses de nómina recurrente ([P-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L15-L19)).
- Conciliación FIFO automática de cuotas MSI ante pagos globales de estado de cuenta ([P-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L20-L24)).
- Modelo de sesiones en Spring Boot: tokens opacos con revocación centralizada en BD vs JWTs sin estado ([P-05](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L36-L42)).
- Persistencia de divisiones de gasto (`splits`): columna `JSONB` vs tabla normalizada `transaction_splits` ([P-06](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/open-questions.md#L43-L47)).

### 3.5 Contradicciones e Inconsistencias Detectadas en el Código Original
1. **Reducción de pasivo sin salida de efectivo en MSI históricas**: Las cuotas pasadas marcadas como pagadas por defecto se restan de la deuda de la tarjeta en `recalculate_card_balances()`, pero no existe registro en `payments` ni asiento bancario de salida de efectivo ([RN-MSI-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L127-L151)).
2. **Cambio manual de estado de cuota MSI**: Si el usuario cambia manualmente una cuota a `pagada` mediante `POST /api/msi/installment-status`, la deuda de la tarjeta disminuye sin salida de fondos bancarios ([RN-MSI-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L152-L157)).
3. **Falta de sincronización entre pagos globales y cuotas MSI**: Un pago con `allocation_type = 'estado_de_cuenta'` cubre el saldo total del mes pero deja las cuotas MSI facturadas en estado `facturada` a menos que se registre explícitamente como `msi_especifico`.
4. **Desconexión entre fechas calendario y automatizaciones**: No existen workers en segundo plano; el avance de estados y las alertas dependen exclusivamente de que el usuario abra la interfaz.

---

## 4. Matriz de Trazabilidad de Módulos Funcionales

La siguiente matriz conecta los 20 módulos identificados en el inventario con sus entidades de datos, reglas contables y futura ubicación en la arquitectura Spring Boot:

| Módulo Funcional | Endpoints HTTP Clave | Entidades SQL / JPA | Reglas de Negocio Asociadas | Módulo Spring Boot Propuesto | Viabilidad Offline |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **01. Autenticación y Perfil** | `/api/auth/register`, `/login`, `/me`, `/settings` | `users`, `user_sessions` | Hash PBKDF2/Argon2, TTL 7 días | `com.finanzasmx.auth` | Exclusivamente Online (Login/Registro) / Offline (Sesión local en Keychain/Keystore) |
| **02. Categorías** | `/api/categories` (GET, POST) | `categories` | Catálogo de 46 sembradas, jerarquía padre-hijo | `com.finanzasmx.transactions` | Disponible Offline (Copia local sincronizable) |
| **03. Cuentas y Efectivo** | `/api/accounts`, `/transfer`, `/reconcile` | `accounts`, `transfers`, `transactions` | [RN-ACC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L19), [RN-ACC-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L34), [RN-ACC-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L40) | `com.finanzasmx.accounts` | Disponible Offline (Lectura y transferencias en cola) / Conciliación: Online |
| **04. Ingresos y Nómina** | `/api/incomes`, `/incomes/receive` | `recurring_incomes`, `scheduled_incomes`, `transactions` | [RN-INC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L48) (Quincenal 15/último, catorcenal), [RN-INC-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L57) | `com.finanzasmx.planning` | Disponible Offline con limitaciones (Recepción en cola) |
| **05. Gastos y Libro Mayor** | `/api/expenses`, `/api/transactions` | `transactions` | [RN-EXP-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L66), [RN-EXP-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L71) (Detección pasiva duplicados) | `com.finanzasmx.transactions` | **Disponible Offline Pleno** (Alta rápida en cola local con UUID) |
| **06. Tarjetas de Crédito** | `/api/cards`, `/cards/pay`, `/cards/statement` | `credit_cards`, `billing_cycles`, `payments` | [RN-CRD-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L79), [RN-CRD-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L86), [RN-CRD-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L93), [RN-CRD-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L101) | `com.finanzasmx.cards` | Lectura Offline / Pago manual: En cola (sin certificar banco) |
| **07. Compras a MSI** | `/api/msi`, `/msi/installment-status`, `/action` | `msi_purchases`, `msi_installments`, `transactions` | [RN-MSI-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L114), [RN-MSI-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L118), [RN-MSI-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L127), [RN-MSI-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L152) | `com.finanzasmx.msi` | **Disponible Offline Pleno** (Registro de compra y cálculo de cuotas) |
| **08. Presupuestos** | `/api/budgets` (GET, POST) | `budgets`, `transactions` | [RN-BUD-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L161) (Alertas escalonadas 70/90/100%) | `com.finanzasmx.planning` | Disponible Offline (Consumo calculado contra transacciones locales) |
| **09. Deudas y Préstamos** | `/api/loans`, `/loans/pay` | `loans`, `payments`, `transactions` | Amortización de pasivos, decremento atómico | `com.finanzasmx.planning` | Lectura Offline / Abono en cola |
| **10. Suscripciones** | `/api/subscriptions` | `subscriptions`, `recurring_expenses` | Gastos periódicos domiciliados | `com.finanzasmx.planning` | Disponible Offline |
| **11. Pólizas de Seguros** | `/api/insurances`, `/insurances/pay` | `insurance_policies`, `transactions` | Pólizas especializadas (auto, hogar, etc.) | `com.finanzasmx.planning` | Disponible Offline / Pago en cola |
| **12. Metas y Patrimonio** | `/api/savings`, `/savings/contribute` | `savings_goals`, `accounts` | [RN-PAT-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L175) (Aislamiento de crédito en patrimonio) | `com.finanzasmx.planning` | Disponible Offline |
| **13. Calendario Multi-Mes**| `/api/calendar` | Consolidación multi-entidad | Resumen lateral mensual de liquidez | `com.finanzasmx.analytics` | Disponible Offline con datos locales en caché |
| **14. Proyección Flujo** | `/api/projections` | Simulación diaria a 3, 6, 12 meses | Detección de iliquidez (`saldo < $0.00`) | `com.finanzasmx.analytics` | Offline con limitaciones (Cálculo intensivo en cliente) |
| **15. Dashboard Principal** | `/api/dashboard` | 12 KPIs consolidados | Safe to Spend, liquidez consolidada | `com.finanzasmx.analytics` | Disponible Offline con banner "Datos locales" |
| **16. Reportes Contables** | `/api/reports` | Conciliación tripartita | Gasto devengado vs Flujo vs Deuda | `com.finanzasmx.exports` | Exclusivamente Online / Caché de último reporte generado |
| **17. Notificaciones** | `/api/notifications` | `notifications` | Alertas reactivas de corte, presupuesto y saldo | `com.finanzasmx.exports` | Notificaciones locales offline generadas por el cliente |
| **18. Exportaciones** | `/api/export/csv`, `/xlsx`, `/pdf`, `/backup` | Archivos binarios / JSON | Sanitización de inyección de fórmulas | `com.finanzasmx.exports` | Exclusivamente Online (Generación centralizada en servidor) |
| **19. Auditoría del Sistema**| `/api/audit` | `audit_logs` | Snapshots inmutables `before_json` y `after_json` | `com.finanzasmx.exports` | Servidor autoritativo (Los clientes no alteran bitácora) |
| **20. Monitoreo y Salud** | `/api/health` | Estado del sistema | Conectividad DB, estado de migraciones | `com.finanzasmx.core` | Exclusivamente Online |
