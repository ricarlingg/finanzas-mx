# Registro Consolidado de Requisitos Confirmados, Contradicciones y Preguntas Abiertas

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Resumen de Requisitos Confirmados (Sin Ambigüedad)

Los siguientes requisitos se encuentran plenamente validados por el código fuente existente, las pruebas unitarias que los certifican y los documentos de auditoría:

1. **Paridad Monetaria de Centavos**:
   - Todo monto financiero se maneja en Java con `BigDecimal` escala 2 y redondeo `RoundingMode.HALF_UP`.
   - En PostgreSQL se persisten en columnas `NUMERIC(14,2)`. Cero uso de tipos de coma flotante IEEE-754.
2. **Determinismo de Saldos de Cuenta**:
   - El saldo real disponible solo es alterado por transacciones confirmadas (`status = 'completed'`).
   - Movimientos programados (`scheduled`, `pending`, `delayed`) no modifican el saldo disponible ([RN-ACC-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L19-L33)).
3. **Neutralidad de Transferencias Propias**:
   - Una transferencia entre dos cuentas del mismo usuario no incrementa ingresos ni gastos económicos ([RN-ACC-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L34-L39)).
4. **Distinción entre Consumo y Desembolso**:
   - Un gasto con tarjeta de crédito se reconoce inmediatamente como gasto devengado, pero no descuenta efectivo bancario; incrementa la deuda de la tarjeta y reduce el crédito disponible ([RN-EXP-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L66-L70)).
   - El pago de la tarjeta descuenta efectivo y reduce deuda, pero no constituye gasto nuevo ([RN-CRD-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L93-L100)).
5. **Aislamiento Estricto de Crédito en Patrimonio Neto**:
   - El límite de crédito ni el crédito disponible forman parte de los activos del usuario ([RN-PAT-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L175-L181)).
6. **Seguridad Bancaria de Tarjetas**:
   - Prohibido terminantemente persistir o recibir PAN (> 4 dígitos), CVV o NIP. Únicamente `last_four` ([RN-CRD-04](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L101-L107)).
7. **Matemática de Cuotas MSI**:
   - Compra MSI genera un único gasto económico en la fecha de compra ([RN-MSI-01](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L114-L117)).
   - División con absorción de residuos en la cuota $N$, garantizando suma idéntica al centavo ([RN-MSI-02](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L118-L126)).
8. **Preservación de Regla de Cuotas Pasadas por Defecto**:
   - Al registrar una compra MSI retroactiva, las mensualidades con fecha anterior al alta se marcan por defecto como pagadas sin generar salida bancaria, para que la tarjeta compute únicamente las cuotas futuras vivas ([RN-MSI-03](file:///home/rick/Escritorio/AntigravityProjects/FinanzasMX%20%28SpringBoot%29/migration-audit/business-rules.md#L127-L151)).

---

## 2. Contradicciones e Inconsistencias Detectadas en la Implementación Original

Durante la auditoría del código Python original se detectaron las siguientes incongruencias contables y de seguridad. **No se han resuelto silenciosamente**, sino que se documentan aquí para decisión formal:

| # | Contradicción / Inconsistencia | Ubicación en Código Fuente | Impacto Contable y Operativo | Propuesta de Solución en Spring Boot |
| :-: | :--- | :--- | :--- | :--- |
| **C-01** | **Deducción de deuda sin salida de fondos en cuotas pasadas MSI** | [backend/financial_engine.py#L1187-L1203](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1187-L1203) | Las cuotas con `status = 'pagada'` y `payment_id IS NULL` se restan directamente de la deuda de la tarjeta. Es la regla deseada para compras históricas, pero el sistema no las distingue de pagos reales. | Incorporar formalmente la columna `payment_origin` con los valores: `'historical_default'`, `'app_payment'`, `'unpaid'`, `'early_settlement'`. |
| **C-02** | **Alteración manual de cuotas MSI reduce deuda de tarjeta artificialmente** | [backend/financial_engine.py#L1597-L1605](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1597-L1605) | Si un usuario entra a la pantalla y cambia manualmente una cuota de `futura` a `pagada`, la cuota queda con `payment_id = NULL` y la tarjeta la absorbe como amortizada, **borrando deuda sin que haya salido dinero**. | Restringir el paso a `pagada` exclusivamente a través del flujo formal de pago a tarjeta (`/api/cards/pay`) o requerir confirmación explícita con motivo. |
| **C-03** | **Liquidación anticipada borra deuda sin requerir cuenta bancaria** | [backend/financial_engine.py#L1630-L1688](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1630-L1688) | La acción `early_payoff` marca todas las cuotas futuras como pagadas con `payment_id = NULL`, desapareciendo la deuda de la tarjeta instantáneamente. | Diseñar la liquidación anticipada para que: (A) Exija seleccionar una cuenta bancaria y debite el saldo real, o (B) Traslade las cuotas al estado de cuenta facturado actual. |
| **C-04** | **Pagos globales de estado de cuenta no concilian cuotas MSI facturadas** | [backend/financial_engine.py#L1780-L1896](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L1780-L1896) | Cuando el usuario paga el total del estado de cuenta (`allocation_type = 'estado_de_cuenta'`), el código no asocia el pago a las mensualidades MSI que ya cortaron en ese periodo; estas quedan en estado `facturada`. | Implementar conciliación automática FIFO al pagar el estado de cuenta, marcando como pagadas las cuotas MSI incluidas en ese ciclo. |
| **C-05** | **Horizonte de nómina limitado a 12 meses sin regeneración continua** | [backend/financial_engine.py#L573-L621](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L573-L621) | Las reglas de nómina recurrente pre-generan 12 meses. Tras transcurrir un año, dejan de aparecer en el calendario a menos que el usuario edite la regla manualmente. | Implementar una tarea programada `@Scheduled` en Spring Boot que mantenga una ventana móvil continua de 12 meses futuros. |
| **C-06** | **Almacenamiento de tokens de sesión en texto plano** | [backend/db.py#L65](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L65) | Los tokens Bearer se guardan sin hash en `user_sessions.token`. Si la base de datos se compromete, los tokens son utilizables de inmediato. | Almacenar únicamente el hash SHA-256 del token en la base de datos, verificándolo contra el token en texto plano que porta el cliente en su cabecera. |

---

## 3. Registro de Preguntas Abiertas y Decisiones Pendientes (P-01 a P-11)

A continuación se presentan las decisiones que requieren aprobación del usuario antes de la ejecución de la Fase 2 (Arquitectura):

### P-01: Adopción Formal de la Columna `payment_origin` en Cuotas MSI
- **Pregunta**: ¿Se aprueba agregar formalmente la columna `payment_origin` con valores `'unpaid'`, `'historical_default'`, `'app_payment'`, `'early_settlement'`?
- **Recomendación**: **SÍ**. Resuelve la contradicción C-01 y preserva la regla preferida del usuario con total trazabilidad.

### P-02: Automatización de Ventana Móvil de Nóminas Recurrentes
- **Pregunta**: ¿Se aprueba implementar una tarea `@Scheduled` en Spring Boot (primer día de cada mes) que mantenga siempre 12 meses proyectados hacia adelante para las reglas de nómina activas?
- **Recomendación**: **SÍ**. Resuelve la limitación C-05 sin intervención manual del usuario.

### P-03: Conciliación FIFO Automática de Cuotas MSI al Pagar Tarjeta
- **Pregunta**: Al registrar un pago a tarjeta con `allocation_type = 'estado_de_cuenta'`, ¿debe el sistema marcar automáticamente como `pagada` cada cuota MSI facturada en ese corte, asociando su `payment_id`?
- **Recomendación**: **SÍ**. Refleja el funcionamiento real de los bancos en México y resuelve C-04.

### P-04: Tratamiento de la Liquidación Anticipada de MSI (`early_payoff`)
- **Pregunta**: ¿Cuál comportamiento debe regir la liquidación anticipada?
  - **Opción A (Recomendada)**: Exigir seleccionar una cuenta bancaria de origen y registrar el pago real debitando el efectivo.
  - **Opción B**: Trasladar todas las cuotas futuras al saldo facturado del corte actual (`status = 'facturada'`), manteniéndolas en la deuda de la tarjeta hasta su liquidación normal.

### P-05: Modelo de Sesiones en Spring Boot: Tokens en BD vs JWTs
- **Pregunta**: ¿Qué modelo de sesión prefiere para la API compartida?
  - **Opción A (Recomendada - Tokens Opacos con Hash en BD)**: Máxima seguridad de revocación inmediata (logout remoto en un dispositivo invalida la sesión al instante en todos).
  - **Opción B (JWTs con Clave Asimétrica / Secreto)**: Validación sin consultar la base de datos en cada request, con tiempo de vida corto (ej. 15 minutos) y Refresh Tokens en BD.

### P-06: Persistencia de Divisiones de Gasto (`splits`)
- **Pregunta**: Para registrar compras divididas entre varias categorías, ¿prefiere:
  - **Opción A (Recomendada)**: Columna `JSONB` en la tabla `transactions` (más ágil y compacta).
  - **Opción B**: Tabla relacional normalizada `transaction_splits (id, transaction_id, category_id, amount, notes)`.

### P-07: Despliegue de la Interfaz Web
- **Pregunta**: ¿Desea mantener la interfaz web empaquetada dentro del mismo JAR ejecutable de Spring Boot (`src/main/resources/static/`) para levantar backend y web en un solo puerto (`8080`), o prefiere hosting separado?
- **Recomendación**: **Monolito con Web Embebida (Opción A)** para simplificar la operación y despliegue local o en servidor.

### P-08: Actualización Transparente de Contraseñas a Argon2id
- **Pregunta**: ¿Se aprueba configurar `DelegatingPasswordEncoder` en Spring Boot para validar las contraseñas existentes en PBKDF2 y actualizarlas automáticamente a **Argon2id** en el primer inicio de sesión exitoso?
- **Recomendación**: **SÍ**. Eleva la seguridad criptográfica al estándar bancario moderno sin fricción para los usuarios.

### P-09: Soporte de Cabecera `Idempotency-Key`
- **Pregunta**: ¿Se aprueba hacer obligatoria la cabecera `Idempotency-Key` en operaciones de mutación para evitar duplicados por reintentos de red?
- **Recomendación**: **SÍ**. Es indispensable para la sincronización robusta de clientes móviles y web.

### P-10: Selección de Tecnología para Clientes Móviles (iOS y Android)
- **Pregunta**: Considerando que los clientes deben tener capacidades offline, consumo de la misma API y sincronización:
  - ¿Prefiere una solución multiplataforma basada en **React Native / Expo** con SQLite local, **Flutter**, o desarrollo **nativo independiente (Swift + Kotlin)**?
  - *(Ver análisis comparativo detallado en `docs/06-arquitectura-clientes-multiplataforma-y-sync.md`)*.

### P-11: Política de Resolución de Conflictos en Operaciones Financieras Críticas
- **Pregunta**: Cuando se detecte una edición contradictoria offline sobre una misma entidad financiera crítica (como el monto de una compra o el saldo de apertura de un préstamo):
  - ¿Debe el servidor rechazar la operación y marcarla con `requiere_resolución` para que el usuario decida en pantalla, o aplicar siempre la última modificación recibida?
  - **Recomendación**: **Marcar con `requiere_resolución`**. No sobreescribir silenciosamente datos financieros.
