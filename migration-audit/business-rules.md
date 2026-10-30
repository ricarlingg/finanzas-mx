# Catálogo de Reglas de Negocio y Lógica Financiera de Finanzas MX

Este catálogo documenta las reglas de negocio reales, explícitas e implícitas, implementadas en el código fuente de **Finanzas MX**. Cada regla cuenta con su trazabilidad exacta a archivos, funciones y líneas de código, identificando su tipo contable, clasificación y comportamiento operativo.

---

## Clasificación de Reglas

Las reglas se clasifican en:
1. **[EXPLÍCITA]**: Regla diseñada, codificada y documentada con intención clara.
2. **[ACCIDENTAL]**: Comportamiento derivado de efectos secundarios del código o combinaciones no previstas.
3. **[IMPLÍCITA]**: Supuesto en el que se basa el sistema sin una validación o comprobación formal.
4. **[INDETERMINADA]**: Comportamiento cuya justificación de negocio no es concluyente en el código.

---

## 1. Cuentas Bancarias, Movimientos y Saldos de Efectivo

### Regla RN-ACC-01: El Saldo Real Solo se Modifica por Movimientos Confirmados [EXPLÍCITA]
- **Descripción**: El saldo disponible de una cuenta bancaria (`accounts.current_balance`) solo se altera por transacciones con estado `completed`. Los movimientos con estado `scheduled`, `pending` o `delayed` representan compromisos o expectativas futuras y **no modifican el saldo disponible**.
- **Implementación**: [`FinancialEngine.recalculate_account_balance()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L235-L269).
- **Código y Consulta**:
  ```python
  # Solo suma transacciones 'completed'
  txs = self.db.fetch_all(
      "SELECT type, amount, status FROM transactions WHERE user_id = ? AND account_id = ? AND status = 'completed'",
      (user_id, account_id),
  )
  ```
- **Fórmula**:
  $$\text{Saldo} = \text{Saldo Inicial} + \sum \text{Ingresos} - \sum \text{Gastos} + \sum \text{Traspasos Entrantes} - \sum \text{Traspasos Salientes} - \sum \text{Pagos Tarjeta/Préstamo}$$
- **Prueba que la certifica**: `test_01_income_increases_account_balance_and_scheduled_does_not` en [tests/test_phases_1_to_3.py#L38-L59](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L38-L59).

### Regla RN-ACC-02: Transferencias Propias Neutrales [EXPLÍCITA]
- **Descripción**: Una transferencia entre cuentas propias del usuario mueve liquidez de una cuenta origen a una cuenta destino. No constituye un ingreso ni un gasto económico en ningún reporte, gráfica o presupuesto.
- **Implementación**: [`FinancialEngine.transfer_between_accounts()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L313-L380).
- **Mecanismo**: Genera una transacción `transfer_out` en la cuenta emisora y una `transfer_in` en la receptora. Los reportes excluyen ambos tipos de las métricas de consumo e ingreso.
- **Prueba**: `test_05_transfers_and_payroll_recurrences` en [tests/test_phases_1_to_3.py#L202-L211](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L202-L211).

### Regla RN-ACC-03: Saldo Negativo Permitido pero Notificado [IMPLÍCITA]
- **Descripción**: El sistema no bloquea transacciones si el saldo de la cuenta desciende por debajo de `$0.00` (permite descubiertos bancarios o sobregiros). Sin embargo, el motor de notificaciones dispara una alerta de alta prioridad `"Saldo Bajo o Crítico"` si el saldo es menor a `$500.00` o negativo.
- **Implementación**: [backend/exports_and_notifications.py#L190-L208](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/exports_and_notifications.py#L190-L208).

---

## 2. Ingresos, Frecuencias y Reglas de Nómina

### Regla RN-INC-01: Frecuencias de Nómina de México [EXPLÍCITA]
- **Descripción**: El generador de calendarios de ingresos soporta los esquemas laborales estándar en México:
  1. `catorcenal`: Se calcula estrictamente sumando $14 \times k$ días naturales a la fecha de inicio.
  2. `quincenal_15_ultimo`: Se proyecta para el día 15 de cada mes y el último día calendario del mes (`calendar.monthrange(year, month)[1]`), manejando años bisiestos y meses de 28, 29, 30 y 31 días.
  3. `quincenal_fechas`: Fechas fijas mensuales (ej. días 10 y 25).
  4. `mensual`: Mismo día de cada mes (o último día del mes si el día supera los días del mes).
- **Implementación**: [`generate_recurrence_dates()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L86-L160).
- **Prueba**: [tests/test_phases_1_to_3.py#L212-L252](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L212-L252).

### Regla RN-INC-02: Generación Anticipada de Cuotas (Horizonte de 12 Meses) [IMPLÍCITA]
- **Descripción**: Al crear una regla de nómina recurrente, el sistema pre-genera las cuotas en `scheduled_incomes` para un horizonte predeterminado de 12 meses (`horizon_months = 12`).
- **Implementación**: [`FinancialEngine._populate_recurring_income_schedule()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L573-L621).
- **Límite**: Si se alcanza el fin del horizonte, actualmente no existe un cron o worker automático en segundo plano que genere los siguientes 12 meses; se depende de la edición o re-invocación manual.

---

## 3. Gastos y Consumos

### Regla RN-EXP-01: Gasto con Tarjeta no Disminuye Efectivo Bancario [EXPLÍCITA]
- **Descripción**: Un gasto realizado con `payment_method = 'tarjeta_credito'` se reconoce inmediatamente como gasto económico devengado en la fecha del consumo, pero **no reduce el saldo de ninguna cuenta bancaria ni de efectivo**. En su lugar, incrementa la deuda de la tarjeta y reduce su crédito disponible.
- **Implementación**: [`FinancialEngine.create_expense()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L958-L965).
- **Prueba**: [tests/test_phases_1_to_3.py#L112-L128](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L112-L128).

### Regla RN-EXP-02: Detección Pasiva de Gastos Duplicados [EXPLÍCITA]
- **Descripción**: Al registrar un gasto, el motor busca transacciones previas con idéntico monto y comercio en una ventana de $\pm 2$ días. Si las encuentra, **no bloquea la operación**, sino que devuelve una advertencia informativa (`potential_duplicates`) en la respuesta JSON para que la interfaz alerte al usuario.
- **Implementación**: [`FinancialEngine.detect_duplicate_expenses()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L788-L810).

---

## 4. Tarjetas de Crédito, Límites y Saldos

### Regla RN-CRD-01: Cálculo de Deuda y Crédito Disponible [EXPLÍCITA]
- **Descripción**: La deuda actual de una tarjeta de crédito (`current_balance`) se calcula como:
  $$\text{Deuda} = \text{Saldo Inicial} + \text{Compras Normales} + \text{Total MSI Financiado} - \text{Pagos Realizados} - \text{MSI Pagadas sin Vincular}$$
  $$\text{Crédito Disponible} = \max(0, \text{Límite de Crédito} - \text{Deuda})$$
- **Implementación**: [`FinancialEngine.recalculate_card_balances()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1141-L1214).
- **Prueba**: [tests/test_phases_1_to_3.py#L125-L128](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L125-L128).

### Regla RN-CRD-02: Fechas Dinámicas de Corte y Pago en México [EXPLÍCITA]
- **Descripción**: Dado el día de corte (`cut_day`, entre 1 y 31) y los días para pagar (`payment_due_days`, típicamente 20 días en México):
  - Si el día actual es posterior al día de corte del mes, el próximo corte es el mes siguiente.
  - Si el mes tiene menos días que el `cut_day` (ej. 31 en febrero o abril), se ajusta automáticamente al último día de ese mes.
  - La fecha límite de pago se calcula sumando exactamente `payment_due_days` naturales a la fecha de corte.
- **Implementación**: [`compute_next_cut_and_due_dates()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L30-L84).

### Regla RN-CRD-03: Pago de Tarjeta sin Duplicidad de Gasto [EXPLÍCITA]
- **Descripción**: El pago de una tarjeta de crédito (`card_payment`):
  1. Disminuye el efectivo de la cuenta bancaria de origen (`accounts.current_balance`).
  2. Disminuye la deuda de la tarjeta (`credit_cards.current_balance`) y restituye crédito disponible.
  3. **No se registra como gasto económico (`expense`)**. El gasto ya ocurrió en el momento del consumo.
- **Implementación**: [`FinancialEngine.register_card_payment()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1780-L1896).
- **Prueba**: [tests/test_phases_1_to_3.py#L144-L148](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L144-L148).

### Regla RN-CRD-04: Seguridad Bancaria Estricta de Tarjetas [EXPLÍCITA]
- **Descripción**: Por cumplimiento de seguridad bancaria, está estrictamente prohibido almacenar números de tarjeta completos (PAN), códigos de seguridad (CVV/CVC) o NIPs.
  - El sistema solo admite los últimos 4 dígitos (`last_four`).
  - Si un usuario o cliente intenta enviar un PAN (> 4 dígitos) o cualquier campo `cvv` / `nip`, el backend rechaza inmediatamente la petición con `ValueError`.
- **Implementación**: [`FinancialEngine.create_credit_card()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1101-L1110).
- **Prueba**: [tests/test_phases_1_to_3.py#L262-L273](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L262-L273).

---

## 5. Regla Especial de Compras a Meses Sin Intereses (MSI)

Esta sección responde detalladamente a los requerimientos del Punto 3 del informe de auditoría.

### RN-MSI-01: Contabilización Única del Gasto Económico [EXPLÍCITA]
- **Descripción**: Una compra a MSI se registra como un único gasto económico (`type = 'msi_purchase'`) en la fecha de la compra por el importe total financiado. Las mensualidades subsecuentes representan un compromiso de flujo de efectivo y asignación de crédito, pero **nunca se contabilizan como gastos nuevos cada mes**.
- **Implementación**: [backend/financial_engine.py#L1463-L1486](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1463-L1486).

### RN-MSI-02: Distribución Exacta de Centavos sin Redondeo Pérdido [EXPLÍCITA]
- **Descripción**: Al dividir un monto entre $N$ meses, la división con centavos puede generar residuos periódicos (ej. $\$10,000.00 / 6 = 1,666.6666...$).
  - Las mensualidades 1 a $N-1$ reciben el importe base redondeado a 2 decimales con `ROUND_HALF_UP` ($\$1,666.67$).
  - La última mensualidad ($N$) ajusta la diferencia exacta:
    $$\text{Cuota}_N = \text{Total Financiado} - \sum_{i=1}^{N-1} \text{Cuota}_i$$
    En el ejemplo: $\$10,000.00 - (5 \times 1,666.67) = \$1,666.65$. La suma de las 6 cuotas es exactamente $\$10,000.00$.
- **Implementación**: [backend/financial_engine.py#L1447-L1458](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1447-L1458).
- **Prueba**: [tests/test_phases_1_to_3.py#L154-L171](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py#L154-L171).

### RN-MSI-03: Mensualidades Pasadas Marcadas como Pagadas por Defecto [EXPLÍCITA - SOLICITADA POR EL USUARIO]
- **Investigación de Comportamiento Actual**:
  1. **Dónde se establece el estado inicial**: En [`FinancialEngine.create_msi_purchase()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1514-L1535).
  2. **Opción en la interfaz**: Sí, existe un checkbox en el modal de compra MSI en [frontend/app.js#L3327](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js#L3327):
     ```html
     <input type="checkbox" id="msi-auto-past-paid" checked onchange="updateMsiPastPreview()" />
     Marcar por defecto como pagados los pagos anteriores a la fecha actual
     ```
     Viene marcado por defecto (`checked`), enviando `auto_mark_past_paid = true`. El usuario puede desmarcarlo si lo desea.
  3. **¿Crea un registro de pago?**: **No**. Al crearse las cuotas pasadas con `status = 'pagada'`, se asigna `payment_id = NULL` y `notes = 'Pago anterior registrado como pagado por defecto'`. No se crea ninguna fila en la tabla `payments` ni ninguna transacción `card_payment`.
  4. **Qué sucede cuando tiene estado `pagada` y no tiene `payment_id`**:
     En [`recalculate_card_balances()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1187-L1203), el sistema las consulta como `unlinked_paid_msi_rows`:
     ```python
     SELECT mi.amount FROM msi_installments mi WHERE mi.status = 'pagada' AND (mi.payment_id IS NULL OR mi.payment_id = '')
     ```
     Suma sus importes (`unlinked_paid_msi_total`) y los **resta directamente de la deuda actual de la tarjeta**:
     $$\text{current\_debt} = \text{init\_bal} + \text{normal\_purchases} + \text{msi\_financed\_total} - \text{payments\_total} - \text{unlinked\_paid\_msi\_total}$$
  5. **Cómo afecta al saldo de la tarjeta y crédito disponible**:
     Como la compra MSI se sumó completa en `msi_financed_total`, restar las cuotas pasadas (`unlinked_paid_msi_total`) hace que la tarjeta compute **únicamente las mensualidades futuras que aún están vivas**.
     *Ejemplo real verificado*: En Banamex Costco, compra de $\$14,000.00$ a 12 MSI. 8 cuotas pasadas marcadas por defecto ($\$9,333.36$). La deuda computada por MSI es $\$14,000.00 - \$9,333.36 = \$4,666.64$ (exactamente las 4 cuotas restantes por pagar).
  6. **¿Distingue el sistema entre preferencia de interfaz y pago real?**:
     Actualmente **no tiene una columna separada** en la base de datos (ambas filas tienen `status = 'pagada'`). Solo se distinguen de manera indirecta por `payment_id IS NULL` vs `payment_id IS NOT NULL`.
  7. **¿Existen tareas automáticas que cambien estados según las fechas?**:
     **No existen cron jobs ni tareas automáticas en segundo plano**. El marcado ocurre **únicamente en el momento puntual en que el usuario hace clic en guardar la compra**. Si el calendario avanza en el futuro, las cuotas futuras **no** se marcan solas como pagadas.

### RN-MSI-04: Ambigüedades e Inconsistencias de la Lógica MSI Actual [INDETERMINADA / ACCIDENTAL]
- **Inconsistencia 1 (Actualización manual de estado)**: Si en meses posteriores un usuario entra a la pantalla de MSI y cambia manualmente una mensualidad de `futura` a `pagada` invocando `POST /api/msi/installment-status` ([#L1597-L1605](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1597-L1605)), la mensualidad queda con `status = 'pagada'` y `payment_id = NULL`. La tarjeta la absorbe en `unlinked_paid_msi_total` y reduce la deuda de la tarjeta **sin que haya salido dinero de ninguna cuenta bancaria**.
- **Inconsistencia 2 (Liquidación anticipada)**: En `POST /api/msi/action` con `early_payoff`, todas las mensualidades futuras se marcan como `pagada` con `payment_id = NULL`, borrando la deuda de la tarjeta sin vincular un abono bancario.
- **Inconsistencia 3 (Pago normal de tarjeta)**: Cuando el usuario registra un pago general a la tarjeta (`allocation_type = 'estado_de_cuenta'`), ninguna cuota MSI facturada pasa a `pagada` a menos que se use `allocation_type = 'msi_especifico'`.

---

## 6. Presupuestos y Alertas

### Regla RN-BUD-01: Ventana Temporal y Regla de Consumo [EXPLÍCITA]
- **Descripción**: El cálculo de gasto consumido de un presupuesto evalúa transacciones `completed` asociadas al `category_id` dentro del periodo (ej. del 1 al último día del mes en curso).
- **Exclusión Contable**: Excluye transferencias entre cuentas y pagos a tarjetas.
- **Alertas Escalonadas**: Se evalúan umbrales de advertencia en:
  - 70% del límite.
  - 90% del límite.
  - 100% del límite (presupuesto rebasado).
- **Implementación**: [`PlanningAndAnalyticsService.get_budget()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L130-L195).
- **Prueba**: [tests/test_phases_4_to_6.py#L42-L90](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L42-L90).

---

## 7. Metas de Ahorro y Patrimonio Neto

### Regla RN-PAT-01: Aislamiento del Límite de Crédito del Patrimonio Neto [EXPLÍCITA]
- **Descripción**: El límite de crédito ni el crédito disponible de las tarjetas bancarias se consideran patrimonio ni activos del usuario.
- **Fórmula de Patrimonio Neto**:
  $$\text{Patrimonio Neto} = \sum \text{Saldos de Cuentas} + \sum \text{Metas de Ahorro/Inversión} - \sum \text{Deuda de Tarjetas} - \sum \text{Deuda de Préstamos}$$
- **Implementación**: [`PlanningAndAnalyticsService.get_savings_and_net_worth()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/planning_and_analytics.py#L782-L832).
- **Prueba**: [tests/test_phases_4_to_6.py#L91-L137](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py#L91-L137).

---

## 8. Precisión Decimal y Manejo Numérico

### Regla RN-NUM-01: Precisión Monetaria de 2 Decimales con ROUND_HALF_UP [EXPLÍCITA]
- **Descripción**: Todas las operaciones monetarias se realizan con la clase `Decimal` de Python utilizando cuantización obligatoria a 2 decimales (`Decimal('0.01')`) y modo de redondeo bancario estándar `ROUND_HALF_UP`.
- **Implementación**: [`backend/db.py#L25-L35`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L25-L35).
- **Almacenamiento en Base de Datos**: Los valores monetarios se persisten como cadenas de texto formateadas (`TEXT` con formato `'0.00'`), evitando cualquier pérdida de precisión por punto flotante binario IEEE-754.
- **Regla para Spring Boot**: En la arquitectura Java, todos los montos deben ser estrictamente `BigDecimal` con escala 2 y `RoundingMode.HALF_UP`, persistidos en PostgreSQL como `NUMERIC(14,2)`.
