# Arquitectura Propuesta en Java con Spring Boot (Monolito Modular)

Este documento define la propuesta de arquitectura técnica para la migración de **Finanzas MX** hacia **Java 21 LTS y Spring Boot 3.3+**, adoptando el patrón de **Monolito Modular** (*Modular Monolith*).

---

## 1. Justificación Arquitectónica: ¿Monolito Modular o Microservicios?

### Conclusión del Análisis
**Se desaconseja terminantemente fragmentar Finanzas MX en microservicios independientes**.
La lógica financiera del sistema presenta una alta cohesión transaccional:
- Un pago de tarjeta (`register_card_payment`) debe actualizar atómicamente la cuenta bancaria de origen, la tarjeta de crédito, las mensualidades MSI y la bitácora de auditoría.
- En una arquitectura de microservicios, esto requeriría transacciones distribuidas (Saga / 2PC), colas Kafka/RabbitMQ y consistencia eventual, introduciendo una complejidad excesiva e innecesaria para una aplicación de finanzas personales.

### El Patrón Elegido: Monolito Modular
Un único artefacto desplegable (`JAR`) organizado internamente en paquetes de dominio estrictamente desacoplados por contratos de servicio (*Domain Services* y *DTOs*), con transacciones atómicas locales gestionadas por Spring (`@Transactional`), una base de datos relacional robusta (**PostgreSQL 16+**) y capacidad futura de extracción si el volumen lo requiriera.

---

## 2. Pila Tecnológica Recomendada

| Componente | Tecnología | Versión | Justificación |
| :--- | :--- | :---: | :--- |
| **Lenguaje** | Java | **21 LTS** | *Records* para DTOs inmutables, *Pattern Matching*, *Sealed Interfaces* y *Virtual Threads* (Project Loom) para concurrencia masiva sin sobrecarga. |
| **Framework Base** | Spring Boot | **3.3.x / 3.4.x** | Soporte nativo de Java 21, Spring Framework 6 y Jakarta EE 10. |
| **Seguridad** | Spring Security | **6.3+** | Filtro de tokens Bearer sin estado (`Stateless`), `SecurityFilterChain`, codificador de contraseñas (`Argon2PasswordEncoder` o `Pbkdf2PasswordEncoder`). |
| **Persistencia** | Spring Data JPA / Hibernate | **6.5+** | Mapeo objeto-relacional, auditoría JPA (`@CreatedDate`), consultas con *Specifications* y *Spring Data Repositories*. |
| **Base de Datos** | PostgreSQL | **16+** | Tipos `NUMERIC(14,2)` nativos para precisión monetaria, soporte JSONB para divisiones de gasto y snapshots de auditoría, e integridad referencial estricta. |
| **Migraciones de BD** | Flyway | **10.x** | Versionado inmutable y trazable del esquema SQL (`V1__initial_schema.sql`, `V2__...`). |
| **Mapeo de Objetos** | MapStruct | **1.5.x** | Generación de mapeadores DTO $\leftrightarrow$ Entidad en tiempo de compilación (cero overhead por reflexión). |
| **Validación** | Jakarta Validation (Hibernate Validator) | **3.0+** | Anotaciones `@NotNull`, `@NotBlank`, `@Positive`, `@DecimalMin`, `@Size`. |
| **Documentación API**| Springdoc OpenAPI | **2.5+** | Swagger UI interactivo generado automáticamente en `/swagger-ui.html`. |
| **Generación de Reportes** | Apache POI / OpenPDF | **5.2+ / 1.3+** | Generación estándar y confiable de archivos Excel `.xlsx` y documentos PDF. |
| **Testing** | JUnit 5 + AssertJ + Testcontainers | **Actual** | Pruebas de integración sobre contenedores reales de PostgreSQL mediante Docker en tiempo de test. |

---

## 3. Módulos de Dominio Propuestos

El backend se estructura en **8 paquetes de dominio modulares**:

```
com.finanzasmx/
├── auth/           # Autenticación, Usuarios, Sesiones y Seguridad
├── accounts/       # Cuentas Bancarias, Efectivo y Transferencias
├── transactions/   # Movimientos, Gastos, Libro Mayor y Categorías
├── cards/          # Tarjetas de Crédito y Ciclos de Facturación
├── msi/            # Compras MSI, Calendario y Regla de Pagos por Defecto
├── planning/       # Presupuestos, Préstamos, Seguros y Suscripciones
├── analytics/      # Calendario, Proyecciones de Flujo y Dashboard
└── exports/        # Reportes Contables, CSV, Excel, PDF y Respaldos
```

---

## 4. Detalle y Responsabilidad de Cada Módulo

### 4.1 Módulo `auth` (Seguridad y Usuarios)
- **Responsabilidad**: Gestión de cuentas de usuario, registro, inicio de sesión, generación y validación de tokens Bearer y contexto de seguridad.
- **Endpoints REST**:
  - `POST /api/auth/register` (DTO `RegisterRequest` $\rightarrow$ `AuthResponse`)
  - `POST /api/auth/login` (DTO `LoginRequest` $\rightarrow$ `AuthResponse`)
  - `POST /api/auth/demo-login` (Inicializa o devuelve perfil demo)
  - `POST /api/auth/logout` (Invalida sesión actual)
  - `GET /api/auth/me` (Devuelve `UserProfileResponse`)
  - `POST /api/settings` (Actualiza preferencias de tema y notificaciones)
- **Entidades**: `UserEntity`, `UserSessionEntity`.
- **Servicios**: `AuthService`, `TokenService`, `UserContextService`.
- **Transaccionalidad**: `@Transactional` en registro y revocación de sesión.
- **Validaciones**: `@Email`, `@Size(min = 8)` en contraseñas.

---

### 4.2 Módulo `accounts` (Cuentas y Transferencias)
- **Responsabilidad**: Gestión de cuentas bancarias de débito, nómina, ahorro y efectivo; transferencias entre cuentas y conciliación bancaria.
- **Endpoints REST**:
  - `GET /api/accounts` (Query param `includeArchived`)
  - `POST /api/accounts` (DTO `CreateAccountRequest`)
  - `POST /api/accounts/update` (DTO `UpdateAccountRequest`)
  - `POST /api/accounts/transfer` (DTO `TransferRequest`)
  - `POST /api/accounts/reconcile` (DTO `ReconcileRequest`)
- **Entidades**: `AccountEntity`, `TransferEntity`.
- **Servicios**: `AccountService`, `AccountBalanceRecalculator`.
- **Dependencias**: Invoca a `TransactionService` para registrar los asientos `transfer_out` y `transfer_in`.
- **Transaccionalidad**:
  - `@Transactional` obligatorio en `transfer()` (debe debitar cuenta A, acreditar cuenta B y registrar ambas transacciones de forma atómica).
  - `@Transactional` en `reconcile()` (ajusta saldo y registra transacción de tipo `adjustment`).

---

### 4.3 Módulo `transactions` (Libro Mayor y Categorías)
- **Responsabilidad**: Registro y consulta del libro mayor unificado; catálogo de categorías jerárquicas; detección de gastos duplicados.
- **Endpoints REST**:
  - `GET /api/categories` (Filtro por `type`)
  - `POST /api/categories` (DTO `CreateCategoryRequest`)
  - `GET /api/transactions` (Filtros por fecha, categoría, cuenta, tarjeta, búsqueda)
  - `POST /api/expenses` (DTO `CreateExpenseRequest`)
  - `POST /api/transactions/execute` (Ejecuta gasto programado)
  - `POST /api/transactions/cancel` (Cancela movimiento)
- **Entidades**: `TransactionEntity`, `CategoryEntity`.
- **Servicios**: `TransactionService`, `CategoryService`, `DuplicateExpenseDetector`.
- **Transaccionalidad**:
  - `@Transactional` en `createExpense()`: si el pago es débito/efectivo, invoca a `AccountService.recalculateBalance()`; si es tarjeta, invoca a `CardService.recalculateBalances()`.

---

### 4.4 Módulo `cards` (Tarjetas de Crédito y Ciclos)
- **Responsabilidad**: Administración de tarjetas bancarias, cálculo de corte y pago, deuda acumulada, crédito disponible y registro de pagos.
- **Endpoints REST**:
  - `GET /api/cards`
  - `GET /api/cards/{id}` (Incluye detalle de corte, transacciones y ciclos)
  - `POST /api/cards` (DTO `CreateCreditCardRequest`)
  - `POST /api/cards/statement` (DTO `UpdateCardStatementRequest`)
  - `POST /api/cards/pay` (DTO `CardPaymentRequest`)
- **Entidades**: `CreditCardEntity`, `BillingCycleEntity`, `PaymentEntity`.
- **Servicios**: `CreditCardService`, `BillingCycleService`, `CardBalanceCalculator`.
- **Validaciones Bancarias**: Validador `@Pattern(regexp = "^[0-9]{0,4}$")` para `lastFour`; rechazo estricto de campos PAN o CVV.
- **Transaccionalidad**:
  - `@Transactional` en `registerCardPayment()`: registra el pago en `PaymentEntity`, crea asiento `card_payment` en `TransactionEntity`, descuenta el saldo de `AccountEntity` y recalcula la deuda de la tarjeta.

---

### 4.5 Módulo `msi` (Compras a Meses Sin Intereses)
- **Responsabilidad**: Generación y seguimiento de calendarios MSI; **preservación estricta de la regla de pagos anteriores por defecto**; liquidación anticipada y cancelación.
- **Endpoints REST**:
  - `GET /api/msi` (Filtro por `cardId`)
  - `POST /api/msi` (DTO `CreateMsiPurchaseRequest` con campo `autoMarkPastPaid: boolean`)
  - `POST /api/msi/installment-status` (DTO `UpdateInstallmentStatusRequest`)
  - `POST /api/msi/action` (DTO `MsiActionRequest` con acciones `early_payoff`, `cancel`, `return`)
- **Entidades**: `MsiPurchaseEntity`, `MsiInstallmentEntity`.
- **Servicios**: `MsiService`, `MsiInstallmentDistributor`.
- **Lógica de Dominio Central**:
  - Al recibir `autoMarkPastPaid = true` (por defecto), las cuotas con fecha $< \text{hoy}$ se registran con `status = InstallmentStatus.PAGADA`, `paymentOrigin = PaymentOrigin.HISTORICAL_DEFAULT` y `paymentId = null`.
  - La tarjeta calcula la deuda viva únicamente como la suma de las cuotas restantes (`InstallmentStatus.FUTURA` o `FACTURADA`).
- **Transaccionalidad**: `@Transactional` en creación de compra MSI (crea gasto económico maestro + $N$ cuotas exactas + recálculo de tarjeta).

---

### 4.6 Módulo `planning` (Presupuestos, Deudas, Seguros, Metas)
- **Responsabilidad**: Planes de presupuesto, pasivos de préstamos, suscripciones periódicas, pólizas de seguro mensuales y metas de ahorro.
- **Endpoints REST**:
  - `GET /api/budgets`, `POST /api/budgets`
  - `GET /api/loans`, `POST /api/loans`, `POST /api/loans/pay`
  - `POST /api/subscriptions`
  - `GET /api/insurances`, `POST /api/insurances`, `POST /api/insurances/pay`, `POST /api/insurances/status`
  - `GET /api/savings`, `POST /api/savings`, `POST /api/savings/contribute`
- **Entidades**: `BudgetEntity`, `LoanEntity`, `SubscriptionEntity`, `InsurancePolicyEntity`, `SavingsGoalEntity`.
- **Servicios**: `BudgetService`, `LoanService`, `InsuranceService`, `SavingsGoalService`.
- **Transaccionalidad**:
  - `@Transactional` en `payInsurancePolicy()`: descuenta fondos de la cuenta o tarjeta y avanza la fecha de cobro sumando 1 mes.
  - `@Transactional` en `registerLoanPayment()`: descuenta cuenta y reduce saldo insoluto del préstamo.

---

### 4.7 Módulo `analytics` (Calendario, Proyecciones y Dashboard)
- **Responsabilidad**: Motor analítico de solo lectura. Consulta y consolida métricas transversales de todos los dominios.
- **Endpoints REST**:
  - `GET /api/calendar` (DTO `CalendarResponse` con eventos y resumen lateral)
  - `GET /api/projections` (DTO `CashflowProjectionResponse` con simulación día a día a 3, 6 y 12 meses)
  - `GET /api/dashboard` (DTO `DashboardResponse` con KPIs consolidados y datos de gráficas)
- **Servicios**: `FinancialCalendarService`, `CashflowProjectionService`, `DashboardService`.
- **Características**: Métodos marcados con `@Transactional(readOnly = true)` para optimizar lecturas concurrentes sin bloqueos en PostgreSQL.

---

### 4.8 Módulo `exports` (Reportes, Notificaciones y Respaldos)
- **Responsabilidad**: Auditoría contable tripartita, notificaciones de vencimiento, generadores de archivos descargables y respaldo lógico JSON.
- **Endpoints REST**:
  - `GET /api/reports`
  - `GET /api/notifications`
  - `GET /api/audit`
  - `GET /api/export/csv`
  - `GET /api/export/xlsx`
  - `GET /api/export/pdf`
  - `GET /api/export/backup`
  - `POST /api/backup/restore` (Candidato para restauración)
- **Servicios**: `ReportService`, `NotificationService`, `CsvExportService`, `ExcelExportService`, `PdfExportService`, `BackupRestoreService`.

---

## 5. Diseño de Transaccionalidad y Concurrencia en Spring Boot

```mermaid
flowchart TD
    subgraph Controller ["Capa Web (Spring MVC)"]
        C1["MsiController\n@PostMapping('/api/msi')\n@Valid CreateMsiRequest"]
    end

    subgraph Service ["Capa de Dominio (@Transactional)"]
        S1["MsiService.createPurchase()"]
        S2["TransactionService.recordEconomicExpense()"]
        S3["CardService.recalculateBalances()"]
        S4["AuditService.logEvent()"]
        
        S1 --> S2
        S1 --> S3
        S1 --> S4
    end

    subgraph Repositories ["Capa de Datos (Spring Data JPA)"]
        R1["MsiPurchaseRepository.save()"]
        R2["MsiInstallmentRepository.saveAll()"]
        R3["CreditCardRepository.save()"]
        R4["AuditLogRepository.save()"]
    end

    C1 -->|Inicia Tx Atómica| S1
    S1 --> R1
    S1 --> R2
    S3 --> R3
    S4 --> R4
```

1. **Aislamiento Transaccional**: Uso del nivel de aislamiento predeterminado de PostgreSQL (`READ COMMITTED`), que previene lecturas sucias sin degradar el throughput.
2. **Bloqueo Pesimista Controlado**: En operaciones críticas de saldo concurrentes (como el pago simultáneo de una tarjeta o retiro de cuenta), uso de `@Lock(LockModeType.PESSIMISTIC_WRITE)` sobre la fila de la cuenta o tarjeta para evitar condiciones de carrera (*Race Conditions*).
3. **Manejo de Moneda**: Todos los cálculos monetarios se ejecutan mediante `BigDecimal` con escala 2 y `RoundingMode.HALF_UP`.
