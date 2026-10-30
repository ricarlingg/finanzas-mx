# Preguntas Abiertas, Decisiones de Diseño y Ambigüedades Identificadas

Este documento recopila las decisiones de arquitectura, dilemas de diseño y preguntas abiertas detectadas durante la auditoría de **Finanzas MX**, con el fin de alinearlas con las preferencias del usuario antes de comenzar la implementación en Spring Boot.

---

## 1. Preguntas de Dominio Financiero y Lógica de Negocio

### P-01: Adopción Formal de la Columna `payment_origin` en Mensualidades MSI
- **Contexto**: La auditoría demostró que las 12 mensualidades con `status = 'pagada'` y `payment_id IS NULL` corresponden a la regla de negocio solicitada por el usuario (marcar pagos anteriores como pagados por defecto al registrar compras históricas).
- **Dilema**: Actualmente el motor deduce esto de forma indirecta (`payment_id IS NULL`).
- **Pregunta**: ¿Se aprueba agregar formalmente la columna `payment_origin` con los valores `'unpaid'`, `'historical_default'`, `'app_payment'`, `'early_settlement'`?
- **Impacto**: Elimina al 100% el riesgo de que una cuota futura se considere pagada sin pago bancario, y preserva la regla de negocio preferida del usuario de forma explícita y auditable.

### P-02: Automatización de la Generación de Nóminas a Largo Plazo
- **Contexto**: Al crear una regla de nómina (ej. quincenal 15 y último), el sistema actual pre-genera 12 meses de cuotas en `scheduled_incomes`.
- **Dilema**: Si el usuario utiliza la aplicación durante más de un año, actualmente las nóminas dejarán de aparecer a menos que edite la regla o cree una nueva.
- **Pregunta**: En Spring Boot, ¿desea que implementemos una tarea programada `@Scheduled` (ej. ejecutada el primer día de cada mes a las 00:00 UTC) que mantenga siempre una ventana móvil de 12 meses futuros proyectados de nómina?

### P-03: Conciliación de Pagos Generales a Tarjetas vs Mensualidades MSI Facturadas
- **Contexto**: En México, cuando un usuario paga el estado de cuenta de su tarjeta de crédito (`allocation_type = 'estado_de_cuenta'`), el importe cubre tanto las compras normales como la mensualidad MSI que cortó en ese ciclo.
- **Dilema**: El código actual solo marca la cuota MSI como pagada si se usa `allocation_type = 'msi_especifico'`. Si el usuario paga el total del estado de cuenta, la mensualidad permanece como `facturada`.
- **Pregunta**: ¿Desea que al registrar un pago general de tarjeta con `allocation_type = 'estado_de_cuenta'` o `'saldo_actual'`, el sistema concilie automáticamente (en orden FIFO) las cuotas MSI que estén facturadas en ese corte, asociando su `payment_id`?

### P-04: Liquidación Anticipada de MSI (`early_payoff`)
- **Contexto**: En la pantalla de MSI existe la acción de liquidación anticipada.
- **Dilema**: Actualmente marca todas las cuotas futuras como pagadas sin exigir una cuenta bancaria de donde salga el dinero, lo que reduce la deuda de la tarjeta a cero de forma artificial.
- **Pregunta**: En Spring Boot, ¿la liquidación anticipada debe:
  - **Opción A**: Exigir una cuenta bancaria y registrar la salida de efectivo real mediante un pago de tarjeta.
  - **Opción B**: Trasladar las mensualidades futuras como exigibles en el corte actual (`status = 'facturada'`), conservando el saldo de la tarjeta hasta que se pague.

---

## 2. Preguntas de Arquitectura y Persistencia

### P-05: Modelo de Sesiones: ¿Tokens Opacos en BD o JWTs?
- **Contexto**: La aplicación actual almacena un token hexadecimal de 32 bytes en `user_sessions` y consulta la base de datos en cada petición HTTP para validar la sesión.
- **Opciones**:
  - **Opción A (Tokens opacos con hash SHA-256 en BD)**: Idéntico al actual, permite revocación inmediata de sesiones desde cualquier dispositivo.
  - **Opción B (JSON Web Tokens - JWT firmados)**: Validación sin consultar la base de datos en cada request, con tiempo de expiración y clave secreta.
- **Pregunta**: ¿Prefiere mantener el modelo de tokens opacos en BD (más seguro para revocación) o migrar a JWT sin estado?

### P-06: Estructura de Divisiones de Gasto (`splits`)
- **Contexto**: La tabla `transactions` tiene una columna `split_details_json` que almacena un array JSON de subcategorías y montos divididos.
- **Dilema**: En PostgreSQL se puede modelar como columna nativa `JSONB` o como una tabla relacional normalizada `transaction_splits (id, transaction_id, category_id, amount, notes)`.
- **Pregunta**: ¿Prefiere conservar la columna `JSONB` en `transactions` (más sencilla y ágil) o normalizarla a una tabla independiente?

### P-07: Despliegue de la Interfaz Web: ¿Monolito con SPA Embebida o Frontend Separado?
- **Contexto**: Actualmente `app.py` sirve tanto los endpoints REST `/api/*` como los archivos estáticos (`index.html`, `styles.css`, `app.js`).
- **Opciones**:
  - **Opción A (Monolito todo en uno)**: Colocar el frontend en `src/main/resources/static/` dentro de Spring Boot. Se empaqueta en un único archivo `finanzas-mx.jar` que se ejecuta con `java -jar` y levanta tanto la interfaz como la API en el mismo puerto `8080`.
  - **Opción B (Separación de frontend y backend)**: Desplegar el frontend estático detrás de Nginx o CDN y la API Spring Boot en un puerto interno.
- **Pregunta**: ¿Desea mantener la simplicidad operativa de un único artefacto ejecutable (`.jar`) que sirva la interfaz y el backend?

---

## 3. Preguntas de Seguridad y Migración

### P-08: Transición de Algoritmo de Contraseñas
- **Contexto**: Las contraseñas existentes están encriptadas con PBKDF2-HMAC-SHA256 (210,000 iteraciones).
- **Estrategia Propuesta**: Spring Boot soportará `Pbkdf2PasswordEncoder` para validar las contraseñas actuales de forma transparente. Adicionalmente, se puede configurar un `DelegatingPasswordEncoder` que actualice la contraseña a **Argon2id** de forma automática y transparente la próxima vez que el usuario inicie sesión.
- **Pregunta**: ¿Se aprueba esta actualización transparente a Argon2id al iniciar sesión?

### P-09: Idempotencia en Endpoints Financieros
- **Contexto**: Un doble clic del usuario en "Pagar Tarjeta" o "Registrar Gasto" podría duplicar el movimiento si la conexión de red es inestable.
- **Propuesta**: Incorporar soporte para la cabecera estándar `Idempotency-Key` en Spring Boot, almacenando las claves durante 24 horas para garantizar que reintentos de red devuelvan la misma respuesta sin duplicar cargos ni abonos.
- **Pregunta**: ¿Se aprueba la incorporación de `Idempotency-Key` en las operaciones de escritura financiera?
