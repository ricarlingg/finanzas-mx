# Inventario Funcional Completo de Finanzas MX

Este documento contiene el inventario exhaustivo de todas las capacidades, operaciones y módulos implementados en **Finanzas MX** (Python 3.12 / SQLite 3.45), como base técnica y funcional para la migración a **Java con Spring Boot**.

Cada funcionalidad ha sido auditada directamente sobre el código fuente, documentando los componentes de interfaz, endpoints REST, métodos de backend, tablas SQL afectadas, fórmulas matemáticas, dependencias, ambigüedades detectadas y pruebas existentes.

---

## Índice de Módulos

1. [Módulo 01: Autenticación, Sesiones y Perfil de Usuario](#módulo-01-autenticación-sesiones-y-perfil-de-usuario)
2. [Módulo 02: Catálogo de Categorías y Subcategorías](#módulo-02-catálogo-de-categorías-y-subcategorías)
3. [Módulo 03: Cuentas Bancarias, Efectivo y Conciliación](#módulo-03-cuentas-bancarias-efectivo-y-conciliación)
4. [Módulo 04: Ingresos y Reglas de Nómina Recurrente](#módulo-04-ingresos-y-reglas-de-nómina-recurrente)
5. [Módulo 05: Gastos y Movimientos Consolidados (Libro Mayor)](#módulo-05-gastos-y-movimientos-consolidados-libro-mayor)
6. [Módulo 06: Tarjetas de Crédito y Ciclos de Facturación](#módulo-06-tarjetas-de-crédito-y-ciclos-de-facturación)
7. [Módulo 07: Compras a Meses Sin Intereses (MSI)](#módulo-07-compras-a-meses-sin-intereses-msi)
8. [Módulo 08: Presupuestos y Control de Límites de Gasto](#módulo-08-presupuestos-y-control-de-límites-de-gasto)
9. [Módulo 09: Deudas y Préstamos](#módulo-09-deudas-y-préstamos)
10. [Módulo 10: Suscripciones y Gastos Fijos Domiciliados](#módulo-10-suscripciones-y-gastos-fijos-domiciliados)
11. [Módulo 11: Pólizas de Seguros (Auto, Hogar, Salud, Dispositivos, Mascotas)](#módulo-11-pólizas-de-seguros-auto-hogar-salud-dispositivos-mascotas)
12. [Módulo 12: Metas de Ahorro y Patrimonio Neto](#módulo-12-metas-de-ahorro-y-patrimonio-neto)
13. [Módulo 13: Calendario Financiero Multi-Mes](#módulo-13-calendario-financiero-multi-mes)
14. [Módulo 14: Proyección de Flujo de Efectivo (3, 6 y 12 Meses)](#módulo-14-proyección-de-flujo-de-efectivo-3-6-y-12-meses)
15. [Módulo 15: Dashboard Principal y Avanzado](#módulo-15-dashboard-principal-y-avanzado)
16. [Módulo 16: Reportes Contables, Estadísticas y Conciliación Tripartita](#módulo-16-reportes-contables-estadísticas-y-conciliación-tripartita)
17. [Módulo 17: Motor de Notificaciones y Alertas Reactivas](#módulo-17-motor-de-notificaciones-y-alertas-reactivas)
18. [Módulo 18: Exportaciones (CSV, XLSX, PDF) y Respaldo Lógico JSON](#módulo-18-exportaciones-csv-xlsx-pdf-y-respaldo-lógico-json)
19. [Módulo 19: Auditoría del Sistema (Audit Log Inmutable)](#módulo-19-auditoría-del-sistema-audit-log-inmutable)
20. [Módulo 20: Salud y Monitoreo del Sistema](#módulo-20-salud-y-monitoreo-del-sistema)

---

## Módulo 01: Autenticación, Sesiones y Perfil de Usuario

### 1.1 Registro de Usuario
- **Descripción**: Alta de nuevos usuarios con contraseña cifrada mediante PBKDF2-HMAC-SHA256 y siembra automática de 46 categorías estándar de México.
- **Pantalla / Componente**: Modal de Registro (`openRegisterModal()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2678-L2725)).
- **Acciones Disponibles**: Ingresar nombre, email, contraseña y confirmar contraseña; conmutar visibilidad de contraseña.
- **Implementación Backend**:
  - Endpoint: `POST /api/auth/register` ([backend/server.py#L253-L260](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L253-L260)).
  - Servicio: [`AuthService.register_user()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L34-L78).
  - Semilla: [`Database.seed_user_categories()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L154-L245).
- **Tablas y Columnas**:
  - `users` (INSERT: `id`, `email`, `name`, `password_hash`, `salt`, `currency`, `locale`, `theme`, `notification_config_json`, `created_at`).
  - `user_sessions` (INSERT: `token`, `user_id`, `created_at`, `expires_at`).
  - `categories` (INSERT masivo de 46 categorías).
- **Validaciones y Reglas**:
  - Email no vacío, normalizado a minúsculas (`email.strip().lower()`). Formato con `@` y `.`.
  - Contraseña obligatoria mínimo 8 caracteres ([backend/auth.py#L42](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L42)).
  - Nombre mínimo 2 caracteres.
  - Verificación de unicidad de email: rechaza duplicados con `ValueError("El correo electrónico ya está registrado.")`.
  - Derivación de clave: `hashlib.pbkdf2_hmac("sha256", password.encode(), salt_bytes, 210000)`. Sal de 16 bytes generada con `secrets.token_hex(16)`.
- **Cálculos**: Generación de token criptográfico de 32 bytes (`secrets.token_hex(32)`). Cálculo de expiración `expires_at = now + 168 horas` (7 días).
- **Dependencias**: `Database.seed_user_categories()` requiere conexión SQLite activa.
- **Errores Conocidos / Ambigüedades**: La sesión almacena el token en texto plano en `user_sessions.token`. No existe verificación por correo electrónico.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L27-L30](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L27-L30).

### 1.2 Inicio de Sesión (Login) y Demo Login
- **Descripción**: Autenticación de credenciales por email y contraseña o acceso con 1 clic al perfil demo `demo@finanzasmx.com`.
- **Pantalla / Componente**: Modal de Login (`openLoginModal()`) y botón en cabecera "Perfil Demo México" ([frontend/app.js#L2630-L2676](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2630-L2676)).
- **Acciones**: Enviar credenciales, iniciar sesión demo con resiembra controlada.
- **Implementación Backend**:
  - Endpoints: `POST /api/auth/login` ([backend/server.py#L262-L265](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L262-L265)), `POST /api/auth/demo-login` ([backend/server.py#L266-L270](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L266-L270)).
  - Métodos: [`AuthService.login()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L80-L95), [`seed_demo.ensure_demo_user()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/seed_demo.py#L38-L120).
- **Tablas y Columnas**:
  - Consulta `users` por `email`.
  - Inserta en `user_sessions` (`token`, `user_id`, `created_at`, `expires_at`).
  - Registra evento en `audit_logs` (`entity_type='user'`, `action='login'`).
- **Validaciones**: Comparación en tiempo constante con `hmac.compare_digest(stored_hash, computed_hash)`. Rechazo de contraseña inválida o usuario inexistente con mensaje genérico `"Credenciales inválidas."`.
- **Cálculos**: Cómputo de PBKDF2 a 210,000 iteraciones.
- **Dependencias**: Módulo `backend/seed_demo.py` para la creación de 4 cuentas, 4 tarjetas, 4 MSI, seguros, suscripciones y transacciones de demostración.
- **Errores Conocidos**: No existe bloqueo por intentos fallidos ni rate limiting en el login.
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L59-L63](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L59-L63).

### 1.3 Cierre de Sesión (Logout) y Consulta de Usuario Actual
- **Descripción**: Revocación de sesión activa y obtención de datos del usuario autenticado.
- **Pantalla / Componente**: Menú de usuario en barra lateral y cabecera móvil ([frontend/app.js#L2730-L2760](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2730-L2760)).
- **Acciones**: Cerrar sesión, actualizar datos en pantalla.
- **Implementación Backend**:
  - Endpoints: `POST /api/auth/logout` ([backend/server.py#L271-L275](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L271-L275)), `GET /api/auth/me` ([backend/server.py#L104-L106](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L104-L106)).
  - Métodos: [`AuthService.logout()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L107-L110), [`AuthService.get_user_by_token()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L111-L125).
- **Tablas**: `user_sessions` (`DELETE WHERE token = ?`), `users` (`SELECT * WHERE id = ?`).
- **Validaciones**: Comprueba que `expires_at > now_iso()`. Si expiró, elimina la sesión y retorna `None`.
- **Pruebas Existentes**: [tests/test_http_api_e2e.py](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py).

### 1.4 Configuración y Ajustes de Usuario
- **Descripción**: Actualización de nombre, tema visual (`dark`/`light`), moneda predeterminada y preferencias de notificaciones.
- **Pantalla / Componente**: Vista de Configuración (`renderSettingsView()` en [frontend/app.js#L2540-L2620](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2540-L2620)).
- **Acciones**: Cambiar tema, guardar límites de alertas de presupuesto y notificaciones de corte.
- **Implementación Backend**:
  - Endpoint: `POST /api/settings` ([backend/server.py#L279-L282](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L279-L282)).
  - Método: [`AuthService.update_user_settings()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L132-L153).
- **Tablas**: `users` (`UPDATE name, theme, notification_config_json WHERE id = ?`).

---

## Módulo 02: Catálogo de Categorías y Subcategorías

### 2.1 Consulta y Creación de Categorías
- **Descripción**: Gestión de categorías jerárquicas tipadas (`income` o `expense`), con iconos Lucide y paleta de colores.
- **Pantalla / Componente**: Dropdowns de selección en modales de Gasto, Ingreso, Presupuesto y MSI (`renderCategorySelect()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Acciones**: Filtrar por tipo (`?type=income` o `?type=expense`), crear nueva categoría personalizada.
- **Implementación Backend**:
  - Endpoints: `GET /api/categories` ([backend/server.py#L118-L120](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L118-L120)), `POST /api/categories` ([backend/server.py#L283-L286](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L283-L286)).
  - Métodos: [`FinancialEngine.list_categories()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L168-L180), [`FinancialEngine.create_category()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L181-L206).
- **Tablas**: `categories` (`id`, `user_id`, `name`, `type`, `parent_id`, `icon`, `color`, `is_system`, `created_at`).
- **Validaciones**:
  - `name` obligatorio no vacío.
  - `type` debe ser `'income'` o `'expense'`.
  - Verificación de duplicados para el mismo `user_id` y `type` (insensible a mayúsculas/minúsculas).
- **Ambigüedades**: Al registrar gastos o ingresos, el motor no valida explícitamente que el `category_id` pertenezca al `user_id` autenticado.
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L43-L45](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L43-L45).

---

## Módulo 03: Cuentas Bancarias, Efectivo y Conciliación

### 3.1 Listado y Creación de Cuentas
- **Descripción**: Administración de cuentas bancarias (débito, nómina, cheques), ahorro, inversión y efectivo líquido.
- **Pantalla / Componente**: Sección "Cuentas y Efectivo" (`renderAccountsView()` y `openAccountModal()` en [frontend/app.js#L2950-L3120](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2950-L3120)).
- **Acciones**: Ver saldos individuales y consolidado, crear cuenta, editar datos, archivar cuenta.
- **Implementación Backend**:
  - Endpoints: `GET /api/accounts` ([backend/server.py#L121-L124](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L121-L124)), `POST /api/accounts` ([backend/server.py#L287-L290](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L287-L290)), `POST /api/accounts/update` ([backend/server.py#L291-L294](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L291-L294)).
  - Métodos: [`FinancialEngine.list_accounts()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L279-L287), [`FinancialEngine.create_account()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L208-L233), [`FinancialEngine.update_account()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L289-L311).
- **Tablas**: `accounts` (`id`, `user_id`, `name`, `institution`, `account_type`, `initial_balance`, `initial_date`, `current_balance`, `currency`, `status`, `notes`, `created_at`).
- **Validaciones**:
  - `account_type` restringido a: `'debito'`, `'nomina'`, `'ahorro'`, `'inversion'`, `'efectivo'`, `'cheques'`, `'otro'`.
  - `initial_balance` normalizado con `to_decimal()` a 2 decimales.
  - Al crearse, `current_balance` se inicializa exactamente igual a `initial_balance`.
- **Cálculos**: `total_cash_and_bank = sum(a.current_balance)` excluyendo cuentas archivadas.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L38-L41](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L38-L41).

### 3.2 Recálculo Automático de Saldo de Cuenta
- **Descripción**: Algoritmo central de recálculo determinista de saldo de cualquier cuenta a partir de sus movimientos confirmados.
- **Implementación Backend**: [`FinancialEngine.recalculate_account_balance()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L235-L269).
- **Fórmula Contable**:
  $$\text{Saldo Actual} = \text{Saldo Inicial} + \sum \text{Ingresos Comprobados} - \sum \text{Gastos Débito/Efectivo} + \sum \text{Transferencias Entrantes} - \sum \text{Transferencias Salientes} - \sum \text{Pagos a Tarjetas} - \sum \text{Abonos a Préstamos}$$
- **Detalle SQL**:
  - Suma transacciones con `status = 'completed'` asociadas a `account_id`:
    - `type = 'income'` (+)
    - `type = 'expense'` (-)
    - `type = 'transfer_in'` (+)
    - `type = 'transfer_out'` (-)
    - `type = 'card_payment'` (-)
    - `type = 'loan_payment'` (-)
    - `type = 'adjustment'` (+/- según monto)
- **Garantía**: Los movimientos programados (`scheduled`, `pending`, `delayed`) **no se suman ni restan** de `current_balance`.

### 3.3 Transferencias entre Cuentas Propias
- **Descripción**: Traspaso de fondos entre dos cuentas del mismo usuario sin alterar el balance de ingresos ni de gastos.
- **Pantalla / Componente**: Modal "Transferir entre cuentas" (`openTransferModal()` en [frontend/app.js#L3125-L3170](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3125-L3170)).
- **Implementación Backend**:
  - Endpoint: `POST /api/accounts/transfer` ([backend/server.py#L295-L298](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L295-L298)).
  - Método: [`FinancialEngine.transfer_between_accounts()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L313-L380).
- **Tablas**:
  - `transfers` (registro maestro de enlace).
  - `transactions` (inserta 2 movimientos vinculados: uno `transfer_out` en cuenta origen y uno `transfer_in` en cuenta destino).
- **Validaciones**:
  - `from_account_id != to_account_id`.
  - Ambas cuentas deben pertenecer al `user_id`.
  - `amount > 0.00`.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L202-L211](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L202-L211).

### 3.4 Conciliación Bancaria Auditable
- **Descripción**: Ajuste formal del saldo de la cuenta contra el estado de cuenta bancario real, registrando la discrepancia como movimiento contable de ajuste.
- **Pantalla / Componente**: Modal "Conciliar Saldo" (`openReconcileModal()` en [frontend/app.js#L3175-L3220](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3175-L3220)).
- **Implementación Backend**:
  - Endpoint: `POST /api/accounts/reconcile` ([backend/server.py#L299-L302](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L299-L302)).
  - Método: [`FinancialEngine.reconcile_account()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L382-L421).
- **Tablas**: `transactions` (inserta `type = 'adjustment'`), `audit_logs`.
- **Cálculo**: $\text{Diferencia} = \text{Saldo Real Reportado} - \text{Saldo en Sistema}$. Si diferencia $\neq 0$, crea ajuste.

---

## Módulo 04: Ingresos y Reglas de Nómina Recurrente

### 4.1 Creación de Ingreso (Único o Recurrente con Generación de Nómina)
- **Descripción**: Registro de ingresos individuales o reglas automáticas de nómina (quincenal 15 y último día del mes, catorcenal estricto cada 14 días, mensual o personalizado).
- **Pantalla / Componente**: Modal "Nuevo Ingreso" (`openIncomeModal()` en [frontend/app.js#L3225-L3300](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3225-L3300)).
- **Acciones**: Registrar sueldo, bono, honorarios; configurar deducciones, cuenta de depósito y frecuencia de recurrencia.
- **Implementación Backend**:
  - Endpoint: `POST /api/incomes` ([backend/server.py#L303-L306](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L303-L306)).
  - Métodos: [`FinancialEngine.create_income()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L423-L571), [`FinancialEngine._populate_recurring_income_schedule()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L573-L621).
  - Utilidad: [`generate_recurrence_dates()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L86-L160).
- **Tablas**:
  - `scheduled_incomes` (cuotas esperadas).
  - `recurring_incomes` (regla maestra si frecuencia $\neq$ `'unico'`).
  - `transactions` (si el ingreso es recibido hoy con `status = 'recibido'`, crea transacción `completed`).
- **Reglas de Frecuencia y Fechas en México**:
  - `catorcenal`: Suma estrictamente $14 \times k$ días naturales a partir de la fecha base.
  - `quincenal_15_ultimo`: Genera el día 15 de cada mes y el último día calendario (`calendar.monthrange(year, month)[1]`), manejando correctamente febrero (28 o 29 días).
  - `quincenal_fechas`: Días configurables por el usuario (ej. día 10 y día 25).
  - `mensual`: Mismo día de cada mes (con ajuste a fin de mes si el mes tiene menos días).
- **Validaciones**: `net_amount > 0.00`. `account_id` debe pertenecer al usuario.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L212-L252](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L212-L252).

### 4.2 Recepción / Cobro de Ingreso Programado
- **Descripción**: Confirmación del depósito de una nómina o ingreso esperado, actualizando su estado a completado y reflejando el efectivo real en la cuenta bancaria.
- **Pantalla / Componente**: Botón "Confirmar Recepción" en lista de ingresos y calendario ([frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoint: `POST /api/incomes/receive` ([backend/server.py#L307-L315](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L307-L315)).
  - Método: [`FinancialEngine.receive_scheduled_income()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L623-L693).
- **Tablas**:
  - `scheduled_incomes` (`UPDATE status = 'recibido', actual_date = ?`).
  - `transactions` (inserta o actualiza a `status = 'completed'`).
  - `accounts` (ejecuta `recalculate_account_balance()`).
- **Idempotencia**: Si el `scheduled_income` ya tenía `status = 'recibido'`, rechaza con error para evitar doble ingreso de saldo.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L56-L59](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L56-L59).

---

## Módulo 05: Gastos y Movimientos Consolidados (Libro Mayor)

### 5.1 Registro de Gasto Económico
- **Descripción**: Registro de compras y gastos con débito, efectivo, transferencia o tarjeta de crédito revolvente, con categorización, división de gastos (splits), etiquetas y detección de duplicados.
- **Pantalla / Componente**: Modal "Registrar Gasto" (`openExpenseModal()` en [frontend/app.js#L3400-L3520](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3400-L3520)).
- **Implementación Backend**:
  - Endpoint: `POST /api/expenses` ([backend/server.py#L320-L323](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L320-L323)).
  - Método: [`FinancialEngine.create_expense()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L812-L968).
  - Detección de Duplicados: [`FinancialEngine.detect_duplicate_expenses()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L788-L810).
- **Tablas**: `transactions` (`id`, `user_id`, `account_id`, `card_id`, `category_id`, `type='expense'`, `amount`, `payment_method`, `date`, `status`, ...).
- **Lógica de Afectación de Saldos según Método de Pago**:
  - Si `payment_method IN ('debito', 'efectivo', 'transferencia')` y `status = 'completed'`: reduce inmediatamente el saldo de `accounts` ([#L958](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L958)).
  - Si `payment_method == 'tarjeta_credito'`: **no reduce el saldo bancario**; incrementa la deuda actual de la tarjeta y reduce su crédito disponible vía `recalculate_card_balances()` ([#L960](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L960)).
  - Si `status == 'scheduled'`: no altera cuentas ni tarjetas hasta su ejecución ([#L956](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L956)).
- **Detección de Duplicados**: Busca transacciones del mismo usuario con idéntico monto y comercio en una ventana de $\pm 2$ días.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L60-L95](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L60-L95).

### 5.2 Consulta y Filtrado del Libro Mayor
- **Descripción**: Listado unificado de todos los movimientos con filtros por tipo, categoría, cuenta, tarjeta, rango de fechas y búsqueda textual.
- **Pantalla / Componente**: Pestaña "Movimientos" (`renderTransactionsView()` en [frontend/app.js#L1400-L1540](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L1400-L1540)).
- **Implementación Backend**:
  - Endpoint: `GET /api/transactions` ([backend/server.py#L136-L143](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L136-L143)).
  - Método: [`FinancialEngine.list_transactions()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1028-L1093).
- **Tablas**: `transactions` con `LEFT JOIN` a `categories`, `accounts` y `credit_cards`.

---

## Módulo 06: Tarjetas de Crédito y Ciclos de Facturación

### 6.1 Gestión de Tarjetas y Métricas
- **Descripción**: Administración de tarjetas bancarias mexicanas (BBVA, Citibanamex, Santander, etc.), configuración de día de corte y días para pago, límite de crédito y cálculo de crédito disponible.
- **Pantalla / Componente**: Sección "Tarjetas de Crédito" (`renderCardsView()` y modal `openCardModal()` en [frontend/app.js#L1980-L2150](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L1980-L2150)).
- **Implementación Backend**:
  - Endpoints: `GET /api/cards` ([backend/server.py#L144-L146](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L144-L146)), `GET /api/cards/{id}` ([backend/server.py#L147-L157](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L147-L157)), `POST /api/cards` ([backend/server.py#L332-L335](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L332-L335)).
  - Métodos: [`FinancialEngine.create_credit_card()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1095-L1139), [`FinancialEngine.get_credit_card()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1216-L1292), [`FinancialEngine.recalculate_card_balances()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1141-L1214).
  - Cálculo de Fechas: [`compute_next_cut_and_due_dates()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L30-L84).
- **Tablas**: `credit_cards`, `billing_cycles`.
- **Cálculo de Deuda y Crédito Disponible**:
  $$\text{Deuda Total (current\_balance)} = \text{Saldo Inicial} + \text{Compras Normales} + \text{Total MSI Financiado} - \text{Pagos Tarjeta} - \text{MSI Pagadas sin Vincular}$$
  $$\text{Crédito Disponible} = \max(0, \text{Límite de Crédito} - \text{Deuda Total})$$
  $$\text{\% Utilización} = \left(\frac{\text{Deuda Total}}{\text{Límite de Crédito}}\right) \times 100$$
- **Validación de Seguridad Bancaria**: Bloquea terminantemente números de tarjeta completos (PAN > 4 dígitos), CVV o NIP arrojando `ValueError`. Solo admite `last_four`.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L96-L128](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L96-L128).

### 6.2 Registro de Pago a Tarjeta de Crédito
- **Descripción**: Pago del saldo de la tarjeta desde una cuenta bancaria con tipo de asignación (`estado_de_cuenta`, `saldo_actual`, `msi_especifico` u `otro`), reduciendo el efectivo y el pasivo sin duplicar el gasto económico.
- **Pantalla / Componente**: Modal "Pagar Tarjeta" (`openCardPaymentModal()` en [frontend/app.js#L2160-L2230](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2160-L2230)).
- **Implementación Backend**:
  - Endpoint: `POST /api/cards/pay` ([backend/server.py#L340-L343](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L340-L343)).
  - Método: [`FinancialEngine.register_card_payment()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1780-L1896).
- **Tablas Afectadas**:
  - `payments` (registro maestro del pago).
  - `transactions` (inserta movimiento `type = 'card_payment'`).
  - `accounts` (descuenta saldo bancario vía `recalculate_account_balance()`).
  - `credit_cards` (reduce saldo deudor vía `recalculate_card_balances()`).
  - `msi_installments` (si `allocation_type == 'msi_especifico'`, actualiza `status = 'pagada'` y vincula `payment_id`).
- **Garantía Contable**: **No crea ningún registro `type = 'expense'`**. El gasto económico ya fue contabilizado en el momento del consumo.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L129-L148](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L129-L148).

---

## Módulo 07: Compras a Meses Sin Intereses (MSI)

### 7.1 Registro de Compra MSI y Calendario de Mensualidades
- **Descripción**: Alta de compra a plazos (3, 6, 9, 12, 18, 24 MSI) con distribución centavo a centavo y opción preferente de considerar mensualidades pasadas como pagadas por defecto.
- **Pantalla / Componente**: Modal "Registrar Compra MSI" (`openMsiModal()` en [frontend/app.js#L3300-L3370](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3300-L3370)).
- **Implementación Backend**:
  - Endpoints: `GET /api/msi` ([backend/server.py#L158-L160](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L158-L160)), `POST /api/msi` ([backend/server.py#L344-L347](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L344-L347)).
  - Método: [`FinancialEngine.create_msi_purchase()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1394-L1575).
- **Tablas**:
  - `transactions` (inserta un único movimiento `type = 'msi_purchase'` en la fecha de compra por el total financiado).
  - `msi_purchases` (registro maestro).
  - `msi_installments` (inserta exactamente $N$ registros con `installment_number`, `amount`, `estimated_date`, `status`).
- **Algoritmo de Precisión de Redondeo en Mensualidades**:
  - Mensualidad base: $\text{base} = \text{quantize}(\text{total} / N, \text{0.01})$.
  - Cuotas 1 a $N-1$: reciben $\text{base}$.
  - Cuota final $N$: recibe $\text{total} - \sum_{i=1}^{N-1} \text{cuota}_i$, garantizando suma idéntica al centavo.
- **Regla de Pagos Anteriores**:
  - Controlado por `auto_mark_past_paid` (booleano, `true` por defecto).
  - Si `est_date < today_iso`: se establece `status = 'pagada'`, `payment_date = est_date`, `payment_id = NULL` y `notes = 'Pago anterior registrado como pagado por defecto'`.
- **Pruebas Existentes**: [tests/test_phases_1_to_3.py#L149-L201](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L149-L201).

### 7.2 Acciones MSI: Liquidación Anticipada, Cancelación y Devolución
- **Descripción**: Operaciones sobre planes MSI activos.
- **Implementación Backend**:
  - Endpoint: `POST /api/msi/action` ([backend/server.py#L352-L360](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L352-L360)).
  - Método: [`FinancialEngine.early_payoff_Or_cancel_msi()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1630-L1688).
- **Acciones**:
  - `'early_payoff'`: marca cuotas futuras como pagadas y cambia compra a `'paid_early'`.
  - `'cancel'` / `'return'`: cancela cuotas pendientes (`status = 'cancelada'`) y cancela la transacción económica original.

---

## Módulo 08: Presupuestos y Control de Límites de Gasto

### 8.1 Creación y Seguimiento Presupuestal
- **Descripción**: Presupuestos por categoría y periodo (mensual, quincenal, anual) con alertas de umbral al 70%, 90% y 100%.
- **Pantalla / Componente**: Pestaña "Presupuestos" (`renderBudgetsView()` y modal `openBudgetModal()` en [frontend/app.js#L2390-L2480](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L2390-L2480)).
- **Implementación Backend**:
  - Endpoints: `GET /api/budgets` ([backend/server.py#L186-L188](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L186-L188)), `POST /api/budgets` ([backend/server.py#L361-L364](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L361-L364)).
  - Métodos: [`PlanningAndAnalyticsService.create_budget()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L55-L100), [`PlanningAndAnalyticsService.get_budget()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L130-L195).
- **Tablas**: `budgets`, `transactions`.
- **Regla Contable de Consumo Presupuestal**:
  - Suma gastos con `status = 'completed'` cuya categoría coincida y cuya fecha caiga en la ventana activa.
  - **No incluye pagos de tarjetas ni transferencias entre cuentas**.
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L42-L90](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L42-L90).

---

## Módulo 09: Deudas y Préstamos

### 9.1 Registro de Préstamos y Abonos
- **Descripción**: Control de pasivos (préstamos personales, automotrices, hipotecarios) y abonos con decremento de saldo pendiente y salida de efectivo bancario.
- **Pantalla / Componente**: Pestaña "Deudas y Préstamos" (`renderLoansView()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoints: `GET /api/loans` ([backend/server.py#L189-L194](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L189-L194)), `POST /api/loans` ([backend/server.py#L365-L368](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L365-L368)), `POST /api/loans/pay` ([backend/server.py#L369-L372](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L369-L372)).
  - Métodos: [`PlanningAndAnalyticsService.create_loan()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L216-L263), [`PlanningAndAnalyticsService.register_loan_payment()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L265-L316).
- **Tablas**: `loans`, `payments`, `transactions`, `accounts`.
- **Cálculo**: $\text{remaining\_balance}_{\text{nuevo}} = \text{remaining\_balance} - \text{monto\_abono}$. Si llega a $0.00$, marca `status = 'paid'`.
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L97-L107](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L97-L107), [#L131-L136](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L131-L136).

---

## Módulo 10: Suscripciones y Gastos Fijos Domiciliados

### 10.1 Gestión de Suscripciones
- **Descripción**: Registro de servicios recurrentes (streaming, internet, gimnasio) con día de cargo y método de pago (débito o tarjeta de crédito).
- **Pantalla / Componente**: Sección Suscripciones en módulo de préstamos y configuración ([frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoint: `POST /api/subscriptions` ([backend/server.py#L373-L376](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L373-L376)).
  - Método: [`PlanningAndAnalyticsService.create_subscription()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L356-L382).
- **Tablas**: `subscriptions`, `recurring_expenses`.

---

## Módulo 11: Pólizas de Seguros (Auto, Hogar, Salud, Dispositivos, Mascotas)

### 11.1 Registro y Pago de Pólizas Mensuales
- **Descripción**: Control especializado de pólizas de seguro con tipo de cobertura, suma asegurada, número de póliza, aseguradora, deducible y pagos periódicos.
- **Pantalla / Componente**: Sección "Seguros Mensuales" (`renderInsurancesView()` y modal `openInsuranceModal()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoints: `GET /api/insurances` ([backend/server.py#L195-L197](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L195-L197)), `POST /api/insurances` ([backend/server.py#L377-L380](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L377-L380)), `POST /api/insurances/pay` ([backend/server.py#L381-L384](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L381-L384)), `POST /api/insurances/status` ([backend/server.py#L385-L388](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L385-L388)).
  - Métodos: [`PlanningAndAnalyticsService.create_insurance_policy()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L424-L511), [`PlanningAndAnalyticsService.pay_insurance_policy()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L566-L645).
- **Tablas**: `insurance_policies`, `transactions`, `accounts`, `credit_cards`.
- **Cálculo al Pagar Póliza**:
  - Genera transacción de gasto `completed`.
  - Avanza `next_billing_date` sumando exactamente 1 mes (o según frecuencia).
  - Recalcula saldo de la cuenta o tarjeta utilizada.
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L93-L125](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L93-L125).

---

## Módulo 12: Metas de Ahorro y Patrimonio Neto

### 12.1 Metas de Ahorro y Cálculo de Aportación Periódica
- **Descripción**: Metas de ahorro e inversión (CETES, fondos, ahorro bancario) con cálculo de aportación sugerida por periodo y cálculo de patrimonio neto.
- **Pantalla / Componente**: Pestaña "Metas de Ahorro" (`renderSavingsView()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoints: `GET /api/savings` ([backend/server.py#L198-L200](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L198-L200)), `POST /api/savings` ([backend/server.py#L389-L392](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L389-L392)), `POST /api/savings/contribute` ([backend/server.py#L393-L396](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L393-L396)).
  - Métodos: [`PlanningAndAnalyticsService.create_savings_goal()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L664-L705), [`PlanningAndAnalyticsService.contribute_to_goal()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L707-L744), [`PlanningAndAnalyticsService.get_savings_and_net_worth()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L782-L832).
- **Fórmula de Aportación Sugerida**:
  $$\text{Aportación Requerida} = \frac{\text{target\_amount} - \text{current\_amount}}{\text{periodos\_restantes}}$$
- **Fórmula de Patrimonio Neto (Regla de Oro)**:
  $$\text{Activos} = \sum \text{Cuentas y Efectivo} + \sum \text{Metas de Inversión (CETES/Fondos)}$$
  $$\text{Pasivos} = \sum \text{Deuda de Tarjetas (current\_balance)} + \sum \text{Saldo Restante de Préstamos}$$
  $$\text{Patrimonio Neto} = \text{Activos} - \text{Pasivos}$$
  **Garantía obligatoria**: El límite de crédito ni el crédito disponible se suman jamás a los activos.
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L91-L137](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L91-L137).

---

## Módulo 13: Calendario Financiero Multi-Mes

### 13.1 Consulta de Calendario y Resumen Lateral
- **Descripción**: Calendario mensual interactivo con navegación a meses anteriores y futuros, mostrando ingresos, gastos programados, cortes y pagos de tarjeta, mensualidades MSI y resumen mensual lateral.
- **Pantalla / Componente**: Pestaña "Calendario" (`renderCalendarView()` en [frontend/app.js#L1548-L1975](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L1548-L1975)).
- **Implementación Backend**:
  - Endpoint: `GET /api/calendar` ([backend/server.py#L161-L169](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L161-L169)).
  - Método: [`PlanningAndAnalyticsService.get_financial_calendar()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L834-L1234).
- **Datos Consolidados en el Resumen Lateral**:
  - `total_incomes`: Suma de nóminas e ingresos esperados del mes consultado.
  - `total_msi_installments`: Suma de mensualidades MSI exigibles en ese mes.
  - `total_fixed_expenses`: Suma de suscripciones y seguros programados.
  - `total_due_payments`: Suma de pagos estimados a tarjetas y cuotas de préstamos.
  - `net_monthly_flow`: $\text{Ingresos} - (\text{MSI} + \text{Fijos} + \text{Pagos Tarjeta/Préstamo})$.
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L78](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L78).

---

## Módulo 14: Proyección de Flujo de Efectivo (3, 6 y 12 Meses)

### 14.1 Simulación Diaria y Detección de Iliquidez
- **Descripción**: Motor de simulación financiera que proyecta día a día el saldo de efectivo real del usuario a 3, 6 y 12 meses bajo 3 escenarios (`optimista`, `esperado`, `conservador`), alertando sobre la fecha exacta del primer saldo insuficiente.
- **Pantalla / Componente**: Pestaña "Proyecciones" (`renderProjectionsView()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoint: `GET /api/projections` ([backend/server.py#L170-L185](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L170-L185)).
  - Método: [`PlanningAndAnalyticsService.get_cashflow_projection()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L1236-L1493).
- **Lógica de Simulación**:
  - Saldo inicial = saldo real consolidado de cuentas al día de referencia.
  - Itera día por día acumulando ingresos programados y deduciendo compromisos fijos, cuotas de préstamos, mensualidades MSI y gastos variables promedio.
  - En cuanto el saldo proyectado es $< 0.00$, captura `first_insufficient_balance_date`.
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L138-L157](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L138-L157).

---

## Módulo 15: Dashboard Principal y Avanzado

### 15.1 KPIs Financieros y Visualizaciones
- **Descripción**: Panel de control con 12 KPIs consolidados, selector de periodo, gráficos interactivos SVG (Ingresos vs Gastos, Categorías, Deuda, Evolución) y modo simple vs avanzado.
- **Pantalla / Componente**: Vista Dashboard (`renderDashboardView()` en [frontend/app.js#L1050-L1390](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L1050-L1390)).
- **Implementación Backend**:
  - Endpoint: `GET /api/dashboard` ([backend/server.py#L107-L117](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L107-L117)).
  - Método: [`PlanningAndAnalyticsService.get_dashboard_data()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L1495-L1679).
- **Métricas Consolidadas**:
  - `consolidated_cash_balance`: Efectivo líquido real.
  - `received_income` vs `scheduled_income`.
  - `month_expenses` vs `pending_expenses`.
  - `total_card_debt` y `total_available_credit`.
  - `upcoming_card_payment` y `monthly_msi_installments`.
  - `safe_to_spend` (Dinero seguro para gastar libremente):
    $$\text{Safe to Spend} = \max(0, \text{Saldo Real} - \text{Obligaciones Inmediatas})$$
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L65-L70](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L65-L70).

---

## Módulo 16: Reportes Contables, Estadísticas y Conciliación Tripartita

### 16.1 Reporte de Conciliación Contable Tripartita
- **Descripción**: Reporte analítico que desglosa con precisión matemática la diferencia entre:
  1. **Gasto Económico** (consumo devengado, compras MSI, compras de tarjeta).
  2. **Movimiento de Efectivo** (salidas reales de dinero de cuentas bancarias).
  3. **Pago de Deuda** (liquidación de pasivos sin generar nuevo gasto).
- **Pantalla / Componente**: Pestaña "Reportes" (`renderReportsView()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoint: `GET /api/reports` ([backend/server.py#L201-L203](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L201-L203)).
  - Método: [`PlanningAndAnalyticsService.get_comprehensive_reports()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L1681-L1764).
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L158-L183](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L158-L183).

---

## Módulo 17: Motor de Notificaciones y Alertas Reactivas

### 17.1 Evaluación Reactiva de Alertas
- **Descripción**: Generación automática de notificaciones ante eventos financieros críticos: presupuestos consumidos al 70%, 90% o 100%, fechas límite de pago de tarjetas próximas en $\le 5$ días, cuotas MSI exigibles, pólizas por renovar y saldo bajo.
- **Pantalla / Componente**: Campana de notificaciones y banner de alertas (`renderNotificationsModal()` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoint: `GET /api/notifications` ([backend/server.py#L204-L206](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L204-L206)).
  - Método: [`NotificationAndExportService.evaluate_and_list_notifications()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L46-L230).
- **Tablas**: `notifications`.
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L85](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L85).

---

## Módulo 18: Exportaciones (CSV, XLSX, PDF) y Respaldo Lógico JSON

### 18.1 Generador Nativo de CSV, Excel OpenXML y PDF
- **Descripción**: Generación binaria y textual de reportes para descarga inmediata sin dependencias de terceros (motor OpenXML ZIP y motor PDF 1.4 implementados desde cero).
- **Pantalla / Componente**: Botones de Exportación en cabecera y en vista de reportes ([frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)).
- **Implementación Backend**:
  - Endpoints:
    - `GET /api/export/csv` ([backend/server.py#L214-L217](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L214-L217))
    - `GET /api/export/xlsx` ([backend/server.py#L218-L226](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L218-L226))
    - `GET /api/export/pdf` ([backend/server.py#L227-L230](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L227-L230))
    - `GET /api/export/backup` ([backend/server.py#L231-L234](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L231-L234))
  - Métodos en [`NotificationAndExportService`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py):
    - [`export_csv()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L231-L270)
    - [`export_xlsx()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L271-L364)
    - [`export_pdf()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L365-L421)
    - [`export_backup_json()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L422-L451)
- **Pruebas Existentes**: [tests/test_phases_4_to_6.py#L184-L194](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L184-L194), [tests/test_http_api_e2e.py#L126-L138](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L126-L138).

---

## Módulo 19: Auditoría del Sistema (Audit Log Inmutable)

### 19.1 Registro de Trazabilidad Transaccional
- **Descripción**: Bitácora inmutable de eventos críticos (creación de cuentas, pagos, ajustes, cambios de estado MSI) con estado anterior (`before_json`) y posterior (`after_json`).
- **Implementación Backend**:
  - Endpoint: `GET /api/audit` ([backend/server.py#L207-L213](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L207-L213)).
  - Método: [`Database.log_audit()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L124-L152).
- **Tablas**: `audit_logs`.

---

## Módulo 20: Salud y Monitoreo del Sistema

### 20.1 Health Check
- **Descripción**: Endpoint público de diagnóstico que verifica conectividad de la base de datos, estado de SQLite WAL, configuración regional (`MXN`, `es-MX`) y estado de integración externa.
- **Implementación Backend**:
  - Endpoint: `GET /api/health` ([backend/server.py#L88-L100](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L88-L100)).
- **Pruebas Existentes**: [tests/test_http_api_e2e.py#L50-L53](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py#L50-L53).
