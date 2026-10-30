# Matriz de Funcionalidades Online/Offline y Protocolo de Sincronización

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Alcance**: Backend Spring Boot, Web SPA, Apps Móviles iOS y Android  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Clasificación Funcional: Matriz de Capacidades

Toda operación del sistema se clasifica estrictamente en una de tres categorías de disponibilidad:

```mermaid
flowchart TD
    subgraph Disponibilidad ["Matriz de Disponibilidad de Operaciones"]
        OFF["1. Disponible Offline Pleno\n(Alta y lectura local con cola)"]
        LIM["2. Offline con Limitaciones\n(Cálculo estimado y conciliación posterior)"]
        ONL["3. Exclusivamente Online\n(Requiere confirmación autoritativa en servidor)"]
    end

    OFF --> G1["Registro de Gastos Efectivo/Tarjeta"]
    OFF --> G2["Registro de Compras MSI"]
    OFF --> G3["Consulta de Saldos y Tarjetas"]
    OFF --> G4["Consulta de Presupuestos Locales"]

    LIM --> L1["Transferencias entre cuentas (estimado)"]
    LIM --> L2["Proyección de Flujo de Efectivo"]
    LIM --> L3["Marcado de Nómina como Recibida"]
    LIM --> L4["Edición de Categorías"]

    ONL --> O1["Autenticación inicial / Registro"]
    ONL --> O2["Conciliación Bancaria Formal"]
    ONL --> O3["Exportación de Reportes PDF/XLSX"]
    ONL --> O4["Generación de Respaldos JSON"]
    ONL --> O5["Restauración de Base de Datos"]
```

### Tabla Exhaustiva por Funcionalidad

| Operación / Funcionalidad | Categoría | Comportamiento en Cliente sin Conexión | Comportamiento al Sincronizar en Servidor |
| :--- | :---: | :--- | :--- |
| **Consulta de Dashboard y KPIs** | Disponible Offline | Renderiza métricas a partir de la base de datos local SQLite/IndexedDB con banner indicativo: *"Mostrando datos locales (hace X tiempo)"*. | Al recuperar conexión, solicita actualización incremental `/api/sync/pull` y refresca cifras en pantalla. |
| **Registro de Gasto (Débito/Efectivo)** | **Disponible Offline Pleno** | Se persiste inmediatamente en la BD local con `status = 'pending_sync'` y UUID temporal. El saldo local de la cuenta se ajusta de forma optimista con indicador visual de pendiente. | Se despacha en la cola de mutaciones con su `client_mutation_id`. El servidor valida reglas, asigna ID definitivo y confirma el saldo real. |
| **Registro de Gasto con Tarjeta** | **Disponible Offline Pleno** | Se crea en local, incrementa la deuda estimada de la tarjeta y reduce crédito disponible local. | El servidor valida límites, fecha de corte correspondiente y consolida la deuda. |
| **Registro de Compra a MSI** | **Disponible Offline Pleno** | Genera localmente la compra y el desglose de las $N$ cuotas exactas con la regla de pagos pasados por defecto. | El servidor valida la consistencia matemática de las cuotas al centavo y las inserta atómicamente. |
| **Transferencia entre Cuentas Propias** | Offline con Limitaciones | Registra el traspaso de forma provisional entre cuentas locales. Advierte al usuario que el saldo es preliminar. | El servidor verifica que ambas cuentas pertenezcan al usuario y que los saldos cuadren antes de formalizar el asiento contable. |
| **Confirmación de Cobro de Nómina** | Offline con Limitaciones | Marca la parcialidad esperada como recibida localmente y suma saldo optimista en la cuenta de nómina. | El servidor valida idempotencia (evita duplicar la recepción de la misma quincena) y emite la transacción definitiva. |
| **Registro de Pago a Tarjeta / Préstamo** | Offline con Limitaciones | Permite registrar el apunte contable local del pago manual. **No simula ejecución bancaria externa**. | El servidor procesa la amortización, recalcula la deuda y concilia cuotas MSI facturadas asociando `payment_id`. |
| **Consulta de Calendario Financiero** | Disponible Offline | Muestra los eventos programados que ya se encuentren en la memoria caché local. | Descarga nuevos eventos programados o modificaciones realizadas desde otros dispositivos. |
| **Proyecciones de Flujo de Efectivo** | Offline con Limitaciones | Ejecuta simulación con los datos locales disponibles, alertando que no contempla sincronizaciones pendientes de otros dispositivos. | Se actualiza automáticamente cuando la base local queda sincronizada con el servidor. |
| **Creación / Edición de Presupuestos** | Disponible Offline | Guarda cambios en local y evalúa alertas de consumo preliminares. | Resuelve conflictos mediante regla de última modificación válida en servidor. |
| **Gestión de Pólizas y Suscripciones** | Disponible Offline | Registra póliza o suscripción en cola local. | Persiste en PostgreSQL y programa próximas fechas de vencimiento. |
| **Autenticación (Login / Registro)** | **Exclusivamente Online** | Bloqueado si no hay credenciales locales válidas en Keychain/Keystore. Permite biometría (FaceID/Huella) si la sesión previa no ha expirado. | Valida PBKDF2/Argon2 contra PostgreSQL y emite token Bearer nuevo. |
| **Conciliación Bancaria Formal** | **Exclusivamente Online** | Deshabilitada sin conexión. No se pueden conciliar diferencias de saldos sin contacto con el servidor. | Ejecuta ajuste transaccional y genera registro en `audit_logs`. |
| **Exportación CSV / Excel / PDF** | **Exclusivamente Online** | Requiere conexión activa para garantizar que el reporte refleje el libro mayor autoritativo. | Genera documento binario y transmite stream de descarga. |
| **Respaldo y Restauración de Datos** | **Exclusivamente Online** | Operación crítica de sistema que requiere integridad global. | Ejecuta volcado lógico completo o importación transaccional. |

---

## 2. Arquitectura de Almacenamiento Local por Plataforma

Para garantizar una experiencia offline robusta y unificada, cada cliente implementa un motor de persistencia local adaptado a su plataforma:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        ARQUITECTURA DE CLIENTES                        │
├───────────────────┬────────────────────────────┬───────────────────────┤
│    CLIENTE WEB    │       CLIENTE ANDROID      │      CLIENTE iOS      │
├───────────────────┼────────────────────────────┼───────────────────────┤
│ Vanilla / PWA     │ Kotlin / Jetpack Compose   │ Swift / SwiftUI       │
│ Base: IndexedDB   │ Base: Room (SQLite)        │ Base: SwiftData / SQLite│
│ Clave: Web Crypto │ Cifrado: SQLCipher + Keystore│ Cifrado: SQLCipher + Keychain│
└───────────────────┴────────────────────────────┴───────────────────────┘
                                   │
                    Protocolo JSON / Idempotency-Key
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                 BACKEND AUTORITATIVO (SPRING BOOT 3.3+)                │
│    PostgreSQL 16 (NUMERIC 14,2) + Flyway + Spring Security Stateless   │
└────────────────────────────────────────────────────────────────────────┘
```

### Alcance de Datos Descargados (Caché por Usuario)
- El dispositivo descarga y mantiene en local:
  - Catálogo de categorías del usuario.
  - Cuentas bancarias activas con sus saldos confirmados.
  - Tarjetas de crédito activas y ciclos de facturación vigentes.
  - Movimientos de los últimos 12 meses (el historial anterior se consulta bajo demanda online).
  - Compras MSI activas y sus cuotas pendientes.
  - Presupuestos, suscripciones, seguros y préstamos vigentes.
  - Cuotas de nómina programadas para los próximos 12 meses.
- **Protección de Datos Locales**: La base de datos local en dispositivos móviles se cifra mediante **SQLCipher** con clave derivada y almacenada en el hardware de seguridad (**Android Keystore** / **iOS Keychain**).

---

## 3. Cola Persistente de Mutaciones (`sync_mutation_queue`)

Toda operación de escritura ejecutada sin conexión o pendiente de confirmación se serializa de manera atómica en una tabla local dedicada:

```sql
CREATE TABLE sync_mutation_queue (
    mutation_id TEXT PRIMARY KEY,        -- UUIDv4 generado por el cliente
    user_id TEXT NOT NULL,
    entity_name TEXT NOT NULL,          -- 'transaction', 'account', 'msi_purchase', etc.
    operation_type TEXT NOT NULL,       -- 'CREATE', 'UPDATE', 'DELETE'
    client_timestamp TEXT NOT NULL,     -- Timestamp ISO-8601 UTC local del dispositivo
    idempotency_key TEXT NOT NULL,      -- Misma clave enviada en cabecera HTTP
    payload_json TEXT NOT NULL,         -- JSON serializado del request
    retry_count INTEGER DEFAULT 0,      -- Intentos de envío
    status TEXT DEFAULT 'pending',      -- 'pending', 'in_flight', 'failed', 'conflict'
    error_message TEXT DEFAULT '',
    created_at TEXT NOT NULL
);
```

### Ciclo de Vida de una Mutación:
1. **Encolado Inmediato**: Se escribe en la misma transacción SQLite que el cambio optimista local.
2. **Disparo de Sincronización**:
   - Automático al detectar conectividad de red (*Network Callback*).
   - Automático al reanudar la aplicación (*Foreground Lifecycle*).
   - Manual a petición del usuario (*Pull-to-refresh* o botón "Sincronizar").
3. **Confirmación Servidor**: Al recibir HTTP `200/201 OK`, la mutación se elimina de la cola y el registro local se marca como `synchronized` con el ID definitivo del backend.
4. **Manejo de Rechazo**: Si el servidor devuelve `400 Bad Request` por regla de negocio insatisfecha, pasa a estado `rejected` y se notifica al usuario para resolución manual.

---

## 4. Identificadores de Operación, Idempotencia y Versionado

### Identificadores Temporales vs Definitivos
- Los clientes generan identificadores con prefijo de cliente: `tx_loc_<UUIDv4>` o `msi_loc_<UUIDv4>`.
- El servidor recibe la mutación, genera el identificador maestro del sistema (`tx_<16hex>`) y devuelve el mapeo `{ "temporary_id": "tx_loc_...", "canonical_id": "tx_..." }`.
- El cliente actualiza sus referencias locales en una transacción interna.

### Cabecera de Idempotencia Obligatoria (`Idempotency-Key`)
- Cada mutación incluye la cabecera HTTP:
  ```http
  Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
  ```
- En el backend, un filtro intercepta la petición. Si la clave ya fue procesada en las últimas 24 horas, retorna la respuesta previa almacenada en la tabla `idempotency_records` sin reejecutar la transacción.

### Seguimiento de Versiones y Eliminación Segura (Soft Delete)
- Toda entidad compartida dispone de:
  - `version`: Entero secuencial incrementado en cada mutación en el backend.
  - `updated_at`: Timestamp ISO-8601 UTC de modificación.
  - `deleted_at`: Timestamp de baja lógica (*Tombstone*).
- **Prohibición de Borrado Físico Directo**: Las entidades financieras no se eliminan con `DELETE` directo; se marcan con `deleted_at = now()`. Al sincronizar, los demás dispositivos reciben el tombstone y eliminan o archivan el registro en su base local.

---

## 5. Matriz de Resolución de Conflictos por Entidad

Cuando dos dispositivos modifican concurrentemente la misma entidad sin conexión, el servidor aplica reglas especializadas según el tipo contable de la entidad:

| Entidad | Tipo de Conflicto | Regla de Resolución en Servidor | Acción Visible en Interfaz |
| :--- | :--- | :--- | :--- |
| **`transactions` (Gastos / Ingresos)** | Registro concurrente desde 2 dispositivos | **Aditiva sin Conflicto**: Ambos movimientos se conservan. Se evalúa detector de duplicados pasivo $\pm 2$ días. | Aparecen ambos movimientos. Si coinciden comercio y monto, muestra advertencia de posible duplicado. |
| **`accounts` (Saldo de cuenta)** | Edición concurrente de saldo | **Recálculo Autoritativo**: El servidor no acepta un saldo absoluto del cliente; recalcula `current_balance` sumando todos los movimientos confirmados. | El saldo local se ajusta al saldo matemático real del servidor. |
| **`categories`** | Modificación de nombre o color | **Última Escritura Gana (*Last-Write-Wins*)**: Prevalece la modificación con timestamp UTC más reciente. | Se actualiza silenciosamente al último estado. |
| **`budgets`** | Modificación de límite presupuestal | **Última Escritura Gana** basada en timestamp verificado de servidor. | El cliente adopta el nuevo límite y recalcula el porcentaje consumido. |
| **`msi_installments`** | Marcado de cuota como pagada desde un dispositivo y cancelación desde otro | **Prioridad de Integridad Financiera**: Prevalece el evento que extingue o cancela la deuda; si hay discrepancia de fondos, se marca con `requires_resolution`. | Se presenta una tarjeta de alerta al usuario: *"Conflicto en cuota MSI: se requiere confirmar el estado"*. |

---

## 6. Estados Visibles en la Experiencia de Usuario (UX)

Para garantizar total transparencia al usuario sobre la certeza de sus finanzas, cada registro muestra un indicador visual inequívoco:

1. **Confirmado y Sincronizado** (Ícono de verificación verde / sin badge): Datos certificados por el servidor central de Spring Boot.
2. **Pendiente de Sincronización** (Ícono de nube con flecha / reloj ámbar): Datos creados localmente sin conexión. El saldo de la cuenta muestra: *"Saldo local estimado: \$X (1 movimiento pendiente de subir)"*.
3. **Rechazado por Servidor** (Ícono de advertencia rojo): La transacción violó una regla de negocio en el backend (ej. cuenta archivada en otro dispositivo). Se permite editar y reenviar o descartar.
4. **Requiere Resolución / Conflicto** (Ícono de interrogación azul): Se detectó una mutación contradictoria concurrente; el usuario elige con 1 clic cuál versión prevalece.

---

## 7. Políticas de Sesión Vencida, Cierre de Sesión y Multiusuario

- **Sesión Vencida en Modo Offline**: Si el token expira mientras el usuario está sin conexión, la aplicación **no bloquea el acceso a la información local ni borra la cola**. Permite acceso mediante biometría local para consultar datos y registrar gastos en cola. Al recuperar conexión, solicita contraseña para refrescar el token antes de vaciar la cola.
- **Cierre de Sesión Voluntario (`Logout`)**:
  - Si existen mutaciones pendientes en la cola (`sync_mutation_queue`), la aplicación **advierte explícitamente**: *"Tienes movimientos sin sincronizar. Si cierras sesión ahora, deberás iniciar sesión con la misma cuenta para subirlos"*.
  - Los datos locales se asocian estrictamente al `user_id`.
- **Cambio de Usuario en el Mismo Dispositivo**:
  - Si un usuario distinto inicia sesión en el mismo dispositivo, la base de datos local del usuario anterior se aísla completamente o se purga de forma segura, evitando cualquier fuga o mezcla de información financiera entre usuarios (*Data Leakage Prevention*).
