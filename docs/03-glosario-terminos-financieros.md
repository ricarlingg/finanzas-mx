# Glosario Oficial de Términos Financieros y Técnicos

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Mercado Objetivo**: Sistema Financiero Mexicano (Bancos, Tarjetas, Nóminas y Créditos)  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Términos de Tarjetas de Crédito y Crédito al Consumo en México

### Día de Corte (`cut_day`)
- **Definición**: Día del mes calendario fijado por la institución bancaria en el cual concluye el periodo de facturación mensual y se totalizan las compras realizadas.
- **Rango y Comportamiento**: Entero entre 1 y 31. Si un mes calendario tiene menos días que el `cut_day` (ejemplo: 31 en febrero, abril o junio), el sistema ajusta automáticamente la fecha de corte al último día natural de ese mes.

### Fecha de Corte (`cut_date`)
- **Definición**: Fecha exacta (`LocalDate`, formato ISO-8601 `YYYY-MM-DD`) en la que cierra un ciclo de facturación específico. Todas las compras realizadas hasta las 23:59:59 de esa fecha forman parte del estado de cuenta de ese ciclo.

### Fecha Límite de Pago (`payment_due_date` / `due_date`)
- **Definición**: Último día natural en que el tarjetahabiente puede liquidar el saldo exigible de su tarjeta sin incurrir en intereses moratorios ni comisiones por pago tardío.
- **Regla en México**: Tradicionalmente se fija en **20 días naturales posteriores a la fecha de corte** (`payment_due_days = 20`). Si el banco estipula un día fijo de pago (`payment_due_day`), prevalece este último.

### Saldo al Corte (`statement_balance`)
- **Definición**: Monto total exigible que el banco refleja en el estado de cuenta mensual. Comprende: saldo del periodo anterior no liquidado + compras revolventes del ciclo + cuotas MSI facturadas del mes + intereses y comisiones aplicables - abonos recibidos durante el ciclo.

### Pago para no Generar Intereses (`no_interest_payment`)
- **Definición**: Importe exacto que debe liquidarse antes de la fecha límite de pago para evitar cualquier cobro de interés ordinario sobre el saldo financiado. Equivale al `statement_balance` consolidado.

### Pago Mínimo (`minimum_payment`)
- **Definición**: Monto mínimo legal exigido por el banco (típicamente entre el 1.25% y 1.5% del saldo deudor más cuotas MSI y cargos vencidos) para conservar la cuenta al corriente sin reportar mora al Buró de Crédito. **No exime del cálculo de intereses ordinarios sobre el saldo insoluto**.

### Deuda Total Acumulada (`current_balance` en tarjetas)
- **Definición**: Pasivo total acumulado vivo en la tarjeta en un instante dado.
- **Fórmula Matemática**:
  $$\text{Deuda Total} = \text{Saldo Inicial} + \sum \text{Compras Revolventes} + \sum \text{Compras MSI Financiadas} - \sum \text{Pagos Realizados} - \sum \text{MSI Pagadas sin Vincular}$$

### Línea de Crédito (`credit_limit`) y Crédito Disponible (`available_credit`)
- **Línea de Crédito**: Importe total máximo que el banco emisor autoriza al usuario para consumir.
- **Crédito Disponible**: Margen de endeudamiento remanente en tiempo real.
  $$\text{Crédito Disponible} = \max(0, \text{Línea de Crédito} - \text{Deuda Total})$$
- **Regla de Oro**: Ninguno de los dos conceptos representa liquidez ni dinero propio del usuario; jamás se consideran activos ni patrimonio.

---

## 2. Esquemas de Meses Sin Intereses (MSI)

### Compra a Meses Sin Intereses (MSI)
- **Definición**: Esquema de financiamiento comercial mexicano mediante el cual el importe total de una adquisición se prorratea en un plazo acordado de meses (ej. 3, 6, 9, 12, 18, 24 mensualidades) sin recargo de intereses financieros.

### Gasto Económico Maestro de MSI
- **Definición**: El registro contable del gasto devengado que se genera una sola vez en la fecha de la compra por el importe total financiado. Garantiza que el consumo se impute en el mes en que ocurrió, sin inflar el gasto de los meses posteriores.

### Cuota o Mensualidad MSI (`msi_installment`)
- **Definición**: Cada una de las $N$ parcialidades en las que se divide la compra. Cada mensualidad tiene: número de cuota (1 a $N$), fecha estimada de cargo, importe exacto en centavos y estado (`futura`, `facturada`, `pagada`, `vencida`, `cancelada`).

### Mensualidades Pasadas Marcadas por Defecto (`historical_default`)
- **Definición**: Mensualidades de compras MSI registradas de forma retroactiva cuya fecha estimada es anterior al día del alta en la aplicación. Se marcan como `pagada` con `payment_id = NULL` para reflejar que fueron amortizadas antes de comenzar a usar la app, deduciéndose de la deuda viva de la tarjeta sin descontar dinero de cuentas bancarias actuales.

### Liquidación Anticipada de MSI (`early_payoff`)
- **Definición**: Cancelación acelerada de las mensualidades restantes de un plan MSI ante el banco. Debe trasladar la deuda insoluta como saldo exigible inmediato en el siguiente corte o exigir la salida de efectivo bancario.

---

## 3. Esquemas de Nómina e Ingresos en México

### Nómina Quincenal Tradicional (`quincenal_15_ultimo`)
- **Definición**: Esquema de remuneración laboral más extendido en México, pagado puntualmente el **día 15** de cada mes y el **último día calendario del mes** (día 28 o 29 en febrero; 30 en abril, junio, septiembre, noviembre; 31 en los restantes).

### Nómina Catorcenal (`catorcenal`)
- **Definición**: Esquema de pago utilizado frecuentemente en empresas manufactureras y maquiladoras en México, donde el sueldo se abona exactamente cada 14 días naturales (generando 26 pagos al año en lugar de 24).

### Sueldo Bruto (`gross_amount`) vs Sueldo Neto (`net_amount`)
- **Sueldo Bruto**: Salario pactado antes de retenciones tributarias y de seguridad social.
- **Sueldo Neto**: Efectivo líquido efectivamente transferido a la cuenta de depósito del trabajador.
- **Deducciones (`deductions`)**: Retenciones obligatorias en México por concepto de Impuesto sobre la Renta (ISR), aportaciones al Instituto Mexicano del Seguro Social (IMSS) y cuotas sindicales o de fondo de ahorro.

---

## 4. Conceptos Contables Fundamentales

### Gasto Económico Devengado
- **Definición**: Obligación o consumo en que incurre el usuario en el momento exacto en que adquiere un bien o servicio, con independencia de cuándo desembolse el dinero en efectivo. Una compra con tarjeta hoy es un gasto devengado hoy.

### Movimiento de Efectivo (Flujo de Caja)
- **Definición**: Salida o entrada material de dinero líquido desde o hacia una cuenta bancaria o efectivo físico. El pago de la tarjeta de crédito a fin de mes es un movimiento de efectivo, pero no un gasto económico nuevo.

### Amortización o Pago de Deuda
- **Definición**: Disminución de un pasivo financiero (tarjeta de crédito, préstamo bancario o hipoteca). Mueve liquidez (resta de cuenta) para extinguir una obligación previa, sin alterar el patrimonio neto.

### Conciliación Contable Tripartita
- **Definición**: Cuadre matemático que desglosa y demuestra en un periodo:
  $$\text{Total Gastos Devengados} \neq \text{Total Salidas de Efectivo} \neq \text{Total Amortización de Deuda}$$
  Evita el error común de duplicar consumos en los estados financieros del usuario.

### Dinero Seguro para Gastar (`Safe to Spend`)
- **Definición**: Métrica financiera prudencial que indica al usuario cuánto efectivo de sus cuentas bancarias puede destinar a consumo discrecional sin comprometer los compromisos financieros inminentes.
- **Fórmula**:
  $$\text{Safe to Spend} = \max\left(0, \text{Saldo Real Consolidado} - \sum \text{Obligaciones Inmediatas (Pagos Tarjeta + Préstamos + MSI + Fijos)}\right)$$

### Patrimonio Neto
- **Definición**: Valor monetario neto total de la riqueza del usuario.
- **Fórmula**:
  $$\text{Patrimonio Neto} = \text{Activos Líquidos y Financieros} - \text{Pasivos Totales}$$

---

## 5. Conceptos de Arquitectura, Concurrencia y Sincronización

### Monolito Modular (*Modular Monolith*)
- **Definición**: Patrón de arquitectura donde toda la aplicación se empaqueta y despliega como un único artefacto (JAR de Spring Boot), pero su código interno se estructura en módulos de dominio estrictamente desacoplados, con contratos claros y comunicación mediante servicios locales y transacciones `@Transactional`.

### Idempotencia (`Idempotency-Key`)
- **Definición**: Propiedad de un endpoint o servicio REST según la cual realizar la misma solicitud HTTP múltiples veces produce exactamente el mismo resultado y estado en el sistema que ejecutarla una sola vez. Se garantiza mediante un token UUID único enviado en la cabecera `Idempotency-Key`.

### Sincronización Offline Incremental
- **Definición**: Protocolo de comunicación cliente-servidor donde los dispositivos móviles y web pueden operar sin conexión a internet, acumulando mutaciones en una cola local persistente y transmitiendo al servidor únicamente los deltas o cambios ocurridos desde su última versión sincronizada (`since_version`).

### Vector de Versiones y Resolución de Conflictos
- **Definición**: Mecanismo de control de concurrencia optimista que asigna a cada registro una versión secuencial o timestamp UTC de modificación. Si dos dispositivos modifican la misma entidad fuera de línea, el servidor autoritativo aplica la regla de resolución establecida (ej. última escritura gana *Last-Write-Wins* para campos simples, o conciliación de saldos para movimientos contables).
