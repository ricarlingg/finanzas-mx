# Catálogo de Requisitos Trazables y Criterios de Aceptación

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Fecha de Generación**: 30 de Octubre de 2026  
**Especialista Responsable**: Analista de Dominio Financiero  

---

## 1. Módulo de Autenticación, Sesiones y Seguridad

### REQ-AUTH-01: Registro de Usuarios con Derivación Criptográfica y Sembrado Inicial
- **Descripción**: El sistema debe registrar nuevos usuarios recibiendo nombre, correo electrónico y contraseña en texto plano, validando que el correo no esté duplicado, derivando el hash de la contraseña mediante PBKDF2-HMAC-SHA256 (210,000 iteraciones) y sembrando automáticamente las 46 categorías estándar de México.
- **Fuente Original**: [functional-inventory.md#L36-L58](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/functional-inventory.md#L36-L58), [AuthService.register_user()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/auth.py#L34-L78).
- **Criterios de Aceptación**:
  - *Dado* un payload con correo en mayúsculas o espacios (ej. `" Usuario@Finanzas.MX "`), *cuando* se procesa el registro, *entonces* el correo se persiste normalizado en minúsculas y sin espacios (`"usuario@finanzasmx.com"`).
  - *Dado* una contraseña de menos de 8 caracteres, *cuando* se solicita el registro, *entonces* el sistema rechaza la petición con código HTTP `400 Bad Request` indicando la longitud mínima requerida.
  - *Dado* un registro exitoso, *cuando* se consulta la tabla `categories` para el nuevo `user_id`, *entonces* deben existir exactamente 46 categorías asignadas (tanto de tipo `income` como `expense`).
- **Verificación**: Prueba unitaria en Spring Boot validando inserción en base de datos PostgreSQL y generación de token de sesión inicial.

### REQ-AUTH-02: Autenticación por Token Bearer con Expiración a 7 Días
- **Descripción**: Toda solicitud a endpoints protegidos `/api/*` debe incluir una cabecera `Authorization: Bearer <token>`. El token debe ser validado contra la tabla de sesiones activas (`user_sessions`), comprobando que `expires_at` sea estrictamente mayor al timestamp UTC actual.
- **Fuente Original**: [architecture-current.md#L89-L92](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/architecture-current.md#L89-L92), [data-dictionary.md#L56-L66](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/data-dictionary.md#L56-L66).
- **Criterios de Aceptación**:
  - *Dado* un token inexistente, modificado o con `expires_at < now_iso()`, *cuando* se invoca cualquier endpoint protegido, *entonces* el servidor responde inmediatamente con `401 Unauthorized` sin consultar la lógica de dominio.
  - *Dado* un cierre de sesión explícito (`POST /api/auth/logout`), *cuando* se ejecuta, *entonces* el registro en `user_sessions` es eliminado inmediatamente de la base de datos, revocando el acceso en subsecuentes llamadas.
- **Verificación**: Prueba de filtro de seguridad `SecurityFilterChain` de Spring Security comprobando token válido, inválido y expirado.

---

## 2. Módulo de Cuentas Bancarias, Efectivo y Conciliación

### REQ-ACC-01: Determinismo de Saldo Disponible Exclusivo por Movimientos Confirmados
- **Descripción**: El saldo disponible de una cuenta bancaria (`accounts.current_balance`) debe ser calculado de manera determinista considerando únicamente transacciones con estado `completed`. Movimientos con estado `scheduled`, `pending` o `delayed` no modifican el saldo.
- **Regla de Negocio**: [RN-ACC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L19-L33).
- **Fuente Original**: [FinancialEngine.recalculate_account_balance()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L235-L269).
- **Criterios de Aceptación**:
  - *Dado* una cuenta con saldo inicial de $\$10,000.00$ y un ingreso programado de $\$5,000.00$ con `status = 'scheduled'`, *cuando* se consulta el saldo, *entonces* `current_balance` permanece estrictamente en $\$10,000.00$.
  - *Dado* que el ingreso programado se marca como recibido (`status = 'completed'`), *cuando* se recalcula el saldo, *entonces* `current_balance` pasa exactamente a $\$15,000.00$.
  - *Dado* gastos registrados con débito y transferencias salientes confirmadas, *entonces* se restan con precisión de 2 decimales.
- **Verificación**: Prueba de integración verificando la fórmula contable: $\text{Saldo Inicial} + \sum \text{Ingresos} - \sum \text{Gastos Débito} + \sum \text{Traspasos Entrantes} - \sum \text{Traspasos Salientes} - \sum \text{Pagos Tarjeta/Préstamo}$.

### REQ-ACC-02: Neutralidad Contable de Transferencias entre Cuentas Propias
- **Descripción**: Una transferencia de fondos entre dos cuentas del mismo usuario debe mover saldo de la cuenta origen a la cuenta destino mediante un par de transacciones vinculadas (`transfer_out` y `transfer_in`), sin contabilizarse como ingreso ni como gasto en ningún reporte o presupuesto.
- **Regla de Negocio**: [RN-ACC-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L34-L39).
- **Fuente Original**: [FinancialEngine.transfer_between_accounts()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L313-L380).
- **Criterios de Aceptación**:
  - *Dado* una transferencia de $\$2,000.00$ de Cuenta Débito a Cuenta Ahorro, *cuando* se genera el reporte mensual de ingresos y gastos, *entonces* la suma de ingresos totales y gastos totales permanece inalterada.
  - *Dado* que la cuenta origen no tiene fondos suficientes, *cuando* se realiza la transferencia, *entonces* la operación procede registrando saldo negativo pero disparando una notificación de alerta in-app ([RN-ACC-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L40-L43)).
- **Verificación**: Ejecución atómica en `@Transactional` asegurando la inserción de la fila maestra en `transfers` y las 2 transacciones asociadas.

---

## 3. Módulo de Ingresos y Reglas de Nómina Recurrente

### REQ-INC-01: Generación de Nóminas Estándar en México (Quincenal y Catorcenal)
- **Descripción**: El generador de calendarios de ingresos debe soportar los esquemas laborales habituales en México: `catorcenal` (cada 14 días exactos), `quincenal_15_ultimo` (días 15 y último día del mes según el mes del calendario, considerando años bisiestos) y `mensual`.
- **Regla de Negocio**: [RN-INC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L48-L56).
- **Fuente Original**: [generate_recurrence_dates()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L86-L160).
- **Criterios de Aceptación**:
  - *Dado* un esquema `quincenal_15_ultimo` para el año bisiesto 2024, *cuando* se generan las fechas de febrero, *entonces* las fechas generadas son exactamente `2024-02-15` y `2024-02-29`.
  - *Dado* un esquema `catorcenal` iniciando el `2026-01-02`, *cuando* se proyecta a 3 ciclos, *entonces* las fechas resultantes son exactamente `2026-01-16`, `2026-01-30` y `2026-02-13`.
- **Verificación**: Prueba unitaria parametrizada de generación de fechas sobre múltiples años y meses calendario.

---

## 4. Módulo de Gastos y Movimientos Consolidados (Libro Mayor)

### REQ-EXP-01: Diferenciación de Gasto Devengado según Medio de Pago
- **Descripción**: Al registrar un gasto con tarjeta de crédito (`payment_method = 'tarjeta_credito'`), el sistema debe reconocer inmediatamente el gasto económico devengado en la fecha del consumo, pero no debe descontar saldo de ninguna cuenta bancaria; en su lugar, incrementa la deuda de la tarjeta y reduce el crédito disponible.
- **Regla de Negocio**: [RN-EXP-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L66-L70).
- **Fuente Original**: [FinancialEngine.create_expense()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L958-L965).
- **Criterios de Aceptación**:
  - *Dado* una tarjeta con límite de $\$50,000.00$ y deuda de $\$10,000.00$, *cuando* se registra un gasto con tarjeta por $\$5,000.00$, *entonces*:
    1. Se crea la transacción `type = 'expense'` por $\$5,000.00$.
    2. El saldo de las cuentas bancarias permanece intacto.
    3. La deuda de la tarjeta pasa a $\$15,000.00$.
    4. El crédito disponible pasa a $\$35,000.00$.
- **Verificación**: Prueba de integración verificando aislamiento de efectivo y mutación de tarjeta.

---

## 5. Módulo de Tarjetas de Crédito y Ciclos de Facturación

### REQ-CRD-01: Fechas Dinámicas de Corte y Pago en México
- **Descripción**: El motor debe calcular las fechas de corte y límite de pago a partir del día de corte (`cut_day`) y los días naturales para pago (`payment_due_days`, normalmente 20 días). Si el mes tiene menos días que el `cut_day`, se ajusta al último día del mes.
- **Regla de Negocio**: [RN-CRD-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L86-L92).
- **Fuente Original**: [compute_next_cut_and_due_dates()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L30-L84).
- **Criterios de Aceptación**:
  - *Dado* un `cut_day = 31` en el mes de abril (que tiene 30 días), *cuando* se calcula el corte, *entonces* la fecha de corte asignada es el 30 de abril.
  - *Dado* un corte el día 10 del mes y `payment_due_days = 20`, *cuando* se computa la fecha límite de pago, *entonces* la fecha es exactamente 20 días naturales posteriores al corte.
- **Verificación**: Pruebas unitarias de calendario sobre tarjetas BBVA, Banamex y Santander.

### REQ-CRD-02: Pago de Tarjeta sin Duplicidad de Gasto
- **Descripción**: El pago de una tarjeta de crédito (`card_payment`) debe descontar efectivo de la cuenta bancaria emisora, reducir la deuda acumulada de la tarjeta y restablecer crédito disponible, sin crear ningún registro de gasto económico (`expense`).
- **Regla de Negocio**: [RN-CRD-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L93-L100).
- **Fuente Original**: [FinancialEngine.register_card_payment()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1780-L1896).
- **Criterios de Aceptación**:
  - *Dado* un pago de tarjeta de $\$8,000.00$ realizado desde Cuenta BBVA Nómina, *cuando* se ejecuta, *entonces*:
    1. Se descuentan $\$8,000.00$ de `accounts.current_balance`.
    2. Se reduce la deuda de la tarjeta en $\$8,000.00$ y aumenta el crédito disponible en $\$8,000.00$.
    3. Se crea una transacción de tipo `card_payment`.
    4. Los reportes de consumo mensual y presupuestos no muestran ningún gasto adicional de $\$8,000.00$.
- **Verificación**: Verificación de bitácora transaccional y totales de reporte contable.

### REQ-CRD-03: Seguridad Bancaria Estricta de Tarjetas
- **Descripción**: El sistema debe prohibir estrictamente la persistencia o recepción de Números de Tarjeta Completos (PAN > 4 dígitos), Códigos de Seguridad (CVV/CVC) o NIPs. Únicamente se permiten los últimos 4 dígitos (`last_four`).
- **Regla de Negocio**: [RN-CRD-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L101-L107).
- **Criterios de Aceptación**:
  - *Dado* cualquier payload HTTP hacia `/api/cards` que contenga un campo `cvv`, `nip` o un valor de `last_four` con longitud mayor a 4 caracteres, *cuando* llega al servidor, *entonces* el backend rechaza inmediatamente la petición con excepción de validación (`400 Bad Request`).
- **Verificación**: Prueba de validación de DTO con Hibernate Validator y anotaciones `@Pattern`.

---

## 6. Módulo de Compras a Meses Sin Intereses (MSI)

### REQ-MSI-01: Contabilización Única de Gasto y Reparto Exacto de Centavos
- **Descripción**: Toda compra a MSI debe generar un único gasto económico maestro en la fecha de la compra por el importe total financiado. Las $N$ cuotas se dividen con precisión de centavos con redondeo `ROUND_HALF_UP`, asignando cualquier centavo residual a la última mensualidad ($N$).
- **Reglas de Negocio**: [RN-MSI-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L114-L117), [RN-MSI-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L118-L126).
- **Fuente Original**: [FinancialEngine.create_msi_purchase()](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1447-L1486).
- **Criterios de Aceptación**:
  - *Dado* una compra de $\$10,000.00$ a 6 MSI, *cuando* se calculan las cuotas, *entonces*:
    - Cuotas 1 a 5: $\$1,666.67$ cada una (Total = $\$8,333.35$).
    - Cuota 6: $\$1,666.65$ ($\$10,000.00 - \$8,333.35$).
    - La suma exacta de las 6 cuotas es idéntica a $\$10,000.00$ al centavo.
  - *Dado* que los meses transcurren, *cuando* se consulta el gasto de cada mes subsecuente, *entonces* las mensualidades no se contabilizan como gastos nuevos.
- **Verificación**: Prueba unitaria con divisiones periódicas complejas (3, 6, 7, 9, 12, 18, 24 MSI).

### REQ-MSI-02: Preservación de Regla de Pagos Pasados por Defecto
- **Descripción**: Al registrar una compra MSI con fecha en el pasado, el sistema debe marcar por defecto las cuotas cuya fecha estimada sea anterior a la fecha actual como pagadas (`status = 'pagada'`), asignando `payment_id = NULL` y clasificándolas formalmente con `payment_origin = 'historical_default'`.
- **Regla de Negocio**: [RN-MSI-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L127-L151).
- **Criterios de Aceptación**:
  - *Dado* una compra de $\$14,000.00$ a 12 MSI iniciada hace 8 meses, *cuando* se registra con `auto_mark_past_paid = true`, *entonces*:
    1. Las 8 cuotas pasadas reciben `status = 'pagada'` y `payment_id = NULL`.
    2. Las 4 cuotas restantes quedan en `status = 'futura'`.
    3. La deuda agregada a la tarjeta es de exactamente $\$4,666.64$ (las 4 cuotas vivas), sin descontar fondos de cuentas bancarias.
- **Verificación**: Prueba de integración reproduciendo el caso certificado de Banamex Costco.

---

## 7. Módulo de Metas de Ahorro y Patrimonio Neto

### REQ-PAT-01: Aislamiento del Límite de Crédito del Patrimonio Neto
- **Descripción**: El cálculo de patrimonio neto debe sumar exclusivamente activos reales (cuentas bancarias, efectivo, inversiones y metas de ahorro marcadas como computables) y restar pasivos reales (deuda acumulada de tarjetas de crédito y saldo insoluto de préstamos). El límite de crédito ni el crédito disponible pueden sumarse bajo ninguna circunstancia.
- **Regla de Negocio**: [RN-PAT-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L175-L181).
- **Fórmula**:
  $$\text{Patrimonio Neto} = \sum \text{Saldos de Cuentas} + \sum \text{Metas de Inversión} - \sum \text{Deuda Tarjetas} - \sum \text{Saldo Insoluto Préstamos}$$
- **Criterios de Aceptación**:
  - *Dado* un usuario con $\$50,000.00$ en cuentas bancarias, $\$20,000.00$ en CETES, $\$15,000.00$ de deuda en tarjetas (con límite de crédito de $\$200,000.00$) y un préstamo de $\$10,000.00$, *cuando* se calcula el patrimonio neto, *entonces*:
    - $\text{Activos} = \$50,000.00 + \$20,000.00 = \$70,000.00$.
    - $\text{Pasivos} = \$15,000.00 + \$10,000.00 = \$25,000.00$.
    - $\text{Patrimonio Neto} = \$70,000.00 - \$25,000.00 = \$45,000.00$.
    - Los $\$185,000.00$ de crédito disponible no forman parte de la ecuación.
- **Verificación**: Prueba unitaria verificando invariantes financieras del patrimonio neto.

---

## 8. Módulo de Operación Offline, Idempotencia y Sincronización

### REQ-SYNC-01: Idempotencia en Operaciones de Mutación Financiera
- **Descripción**: Todas las operaciones que alteren saldo, creen gastos, apliquen pagos o transfieran fondos deben soportar la cabecera HTTP `Idempotency-Key` (UUIDv4 generado por el cliente). El backend debe almacenar el resultado de la operación durante 24 horas; solicitudes posteriores con la misma clave deben responder con la misma carga útil sin volver a mutar la base de datos.
- **Criterios de Aceptación**:
  - *Dado* un cliente móvil que envía `POST /api/cards/pay` con `Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000`, *cuando* la conexión falla antes de recibir respuesta y el cliente reintenta la misma petición 10 segundos después, *entonces*:
    1. Se realiza un único cargo en la cuenta bancaria.
    2. La segunda petición responde con el mismo código HTTP `200/201` y cuerpo original.
    3. Cero duplicaciones en la tabla `transactions` y `payments`.
- **Verificación**: Prueba de integración simulando timeout de red y reintento concurrente con la misma `Idempotency-Key`.

### REQ-SYNC-02: Cola de Mutaciones Offline y Sincronización Incremental
- **Descripción**: Los clientes (Web, iOS, Android) deben disponer de una base de datos local persistente (IndexedDB en Web, SQLite/WatermelonDB/Room/CoreData en móviles) donde se almacenen las operaciones creadas sin conexión en una cola ordenada de mutaciones (`sync_mutation_queue`), distinguiendo estados: `pendiente`, `sincronizado`, `rechazado` y `conflicto`.
- **Criterios de Aceptación**:
  - *Dado* un dispositivo sin acceso a internet, *cuando* el usuario registra un gasto en efectivo o con tarjeta, *entonces*:
    1. El gasto se guarda localmente con identificador temporal `tx_local_uuid`.
    2. Se actualiza el saldo local de la cuenta con indicador visual "Pendiente de sincronizar".
    3. Al recuperar la conexión o abrir la aplicación, la mutación se envía al backend, se valida y se actualiza a estado "Sincronizado" con su ID definitivo de servidor.
- **Verificación**: Suite de pruebas de sincronización cliente-servidor con desconexión y reconexión programada.
