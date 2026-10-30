# Arquitectura Actual de Finanzas MX (Python / SQLite)

Este documento describe la arquitectura técnica, las capas de diseño, el flujo de ejecución desde el navegador hasta la persistencia, las funciones compartidas, la gestión de dependencias y el modelo de concurrencia de la aplicación actual **Finanzas MX**.

---

## 1. Diagrama de Arquitectura Actual

```mermaid
flowchart TD
    subgraph Cliente ["Cliente Web (SPA)"]
        UI["Interfaz Vanilla JS (app.js)\nHTML5 + CSS Variables\nModo Claro / Oscuro"]
    end

    subgraph Transporte ["Capa de Transporte HTTP"]
        Entry["app.py\nPunto de Entrada"] --> Server["backend/server.py\nThreadingHTTPServer\nFinanzasRequestHandler"]
        UI <-->|HTTP REST / JSON / Blob| Server
    end

    subgraph CapaServicios ["Capa de Servicios y Dominio"]
        Auth["backend/auth.py\nAuthService\nPBKDF2-HMAC-SHA256"]
        Engine["backend/financial_engine.py\nFinancialEngine\nCuentas, Gastos, Tarjetas, MSI"]
        Planning["backend/planning_and_analytics.py\nPlanningAndAnalyticsService\nPresupuestos, Préstamos, Proyecciones"]
        Export["backend/exports_and_notifications.py\nNotificationAndExportService\nAlertas, CSV, XLSX, PDF"]
        Seed["backend/seed_demo.py\nensure_demo_user()"]
        
        Server --> Auth
        Server --> Engine
        Server --> Planning
        Server --> Export
        Planning --> Engine
        Export --> Planning
        Export --> Engine
    end

    subgraph CapaDatos ["Capa de Persistencia"]
        DB["backend/db.py\nDatabase\nthreading.local() + SQLite WAL"]
        Config["backend/config.py\nConstantes, PBKDF2, Formatos"]
        SQLite[("data/finanzas_mx.sqlite3\n21 Tablas Relacionales\nForeign Keys ON\nModo WAL")]
        
        Auth --> DB
        Engine --> DB
        Planning --> DB
        Export --> DB
        DB --> SQLite
        Server --> Config
    end
```

---

## 2. Puntos de Entrada y Servidor Web

### Punto de Entrada Principal: `app.py`
- **Ubicación**: [app.py#L1-L16](file:///home/rick/Escritorio/AntigravityProjects/Expenses/app.py#L1-L16).
- **Función**: Configura la ruta de la base de datos `data/finanzas_mx.sqlite3` y ejecuta `run_server(db_path, host="0.0.0.0", port=8080)`.

### Servidor HTTP Multihilo: `backend/server.py`
- **Clase Servidora**: `ThreadingHTTPServer` de la biblioteca estándar de Python ([backend/server.py#L430-L443](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L430-L443)).
- **Manejador de Solicitudes**: `FinanzasRequestHandler` (hereda de `BaseHTTPRequestHandler`).
- **Enrutamiento**: Se realiza mediante condicionales `if path == "/api/..."` dentro de `do_GET()` (24 rutas) y `do_POST()` (26 rutas). No utiliza frameworks externos como Flask, FastAPI o Django.
- **Servicio de Archivos Estáticos**: [`_serve_static()`](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/server.py#L407-L428) resuelve `index.html`, `styles.css` y `app.js` directamente desde el directorio `frontend/`.

---

## 3. Frontend y Experiencia de Usuario

- **Paradigma**: Single Page Application (SPA) construida en **Vanilla JavaScript ES6+**, sin frameworks (sin React, Angular ni Vue).
- **Estructura HTML**: [frontend/index.html](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/index.html) con 3 contenedores raíz:
  1. `<div id="app-root"></div>`: Contenedor principal donde se renderiza la barra lateral y la vista activa.
  2. `<div id="modal-root"></div>`: Contenedor dinámico de ventanas modales.
  3. `<div id="toast-root"></div>`: Contenedor de notificaciones flotantes (toasts).
- **Estilos**: [frontend/styles.css](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/styles.css) estructurado con variables CSS (`--bg-primary`, `--navy-dark`, `--emerald`, `--text-main`, etc.) con soporte completo para conmutación de temas Claro y Oscuro.
- **Comunicación**: Función central `apiFetch(path, options)` en [frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js) que inyecta automáticamente el token de sesión en el header `Authorization: Bearer <token>`, maneja serialización JSON y captura errores HTTP.

---

## 4. Módulos y Capas del Backend

### Capa de Persistencia (`backend/db.py`)
- **Gestión de Conexiones**: Implementa `threading.local()` ([backend/db.py#L48-L68](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L48-L68)) para garantizar que cada hilo del `ThreadingHTTPServer` disponga de su propia conexión SQLite independiente.
- **Pragmas de Alto Rendimiento e Integridad**:
  - `PRAGMA journal_mode = WAL;` (Write-Ahead Logging para lecturas y escrituras concurrentes sin bloqueo).
  - `PRAGMA foreign_keys = ON;` (Integridad referencial forzada en todas las operaciones).
  - `PRAGMA synchronous = NORMAL;`
  - `PRAGMA busy_timeout = 5000;` (Espera de hasta 5 segundos ante contención de bloqueos).
- **Gestor de Transacciones Atómicas**: Context manager `@contextmanager def transaction(self)` ([backend/db.py#L90-L106](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L90-L106)) que ejecuta `BEGIN IMMEDIATE;`, realiza `COMMIT` al salir limpiamente o `ROLLBACK` ante excepciones.

### Capa de Autenticación (`backend/auth.py`)
- Implementa `AuthService`: registro, login, logout, creación y validación de tokens Bearer de 32 bytes (`secrets.token_hex(32)`).
- Cifrado seguro de contraseñas mediante `hashlib.pbkdf2_hmac("sha256", password, salt, 210000)`.

### Capa de Dominio Financiero (`backend/financial_engine.py`)
- Implementa `FinancialEngine`: concentra la lógica contable y operativa para cuentas, transferencias, ingresos, reglas de nómina, gastos, tarjetas de crédito y compras a meses sin intereses (MSI).
- Garantiza que los pagos no dupliquen gastos y que las mensualidades se distribuyan con exactitud de centavos.

### Capa de Planeación y Analítica (`backend/planning_and_analytics.py`)
- Implementa `PlanningAndAnalyticsService`: presupuestos, préstamos, suscripciones, pólizas de seguro, metas de ahorro, patrimonio neto, calendario financiero multi-mes, proyección de flujo de efectivo a 3, 6 y 12 meses, dashboard y reportes contables.

### Capa de Exportación y Notificaciones (`backend/exports_and_notifications.py`)
- Implementa `NotificationAndExportService`: generación de notificaciones reactivas, exportador de CSV, exportador de hojas de cálculo OpenXML Excel (`.xlsx` generado mediante estructura de carpetas XML empaquetada en ZIP) y exportador de documentos PDF versión 1.4 sin bibliotecas externas.

---

## 5. Flujo de Ejecución Extremo a Extremo

```mermaid
sequenceDiagram
    autonumber
    actor Usuario
    participant Frontend as Frontend (app.js)
    participant Server as FinanzasRequestHandler
    participant Auth as AuthService
    participant Engine as FinancialEngine
    participant DB as Database (SQLite WAL)

    Usuario->>Frontend: Registra compra MSI ($12,000 / 6 MSI)
    Frontend->>Server: POST /api/msi {name, total_amount, ...} [Bearer Token]
    Server->>Auth: get_user_by_token(token)
    Auth->>DB: SELECT * FROM user_sessions WHERE token = ?
    DB-->>Auth: Sesión válida (user_id)
    Auth-->>Server: Retorna usuario autenticado
    Server->>Engine: create_msi_purchase(user_id, payload)
    
    rect rgb(20, 35, 45)
        Note over Engine,DB: Transacción Atómica (BEGIN IMMEDIATE)
        Engine->>DB: INSERT INTO transactions (type='msi_purchase', amount=12000.00)
        Engine->>DB: INSERT INTO msi_purchases (...)
        Engine->>DB: INSERT INTO msi_installments (x6 cuotas exactas)
        Engine->>Engine: recalculate_card_balances(user_id, card_id)
        Engine->>DB: UPDATE credit_cards SET current_balance = ...
        Engine->>DB: INSERT INTO audit_logs (...)
    end
    
    DB-->>Engine: Commit exitoso
    Engine-->>Server: Retorna compra MSI con sus 6 cuotas
    Server-->>Frontend: HTTP 201 Created {msi_purchase: {...}}
    Frontend->>Usuario: Muestra toast de éxito y actualiza saldos en vivo
```

---

## 6. Funciones y Utilidades Compartidas

El sistema implementa utilidades numéricas y de calendario de alta precisión en `backend/financial_engine.py` y `backend/db.py`:

| Función | Ubicación | Propósito |
| :--- | :--- | :--- |
| `to_decimal(val)` | [backend/db.py#L25](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L25) | Convierte `str`/`int`/`float` a `Decimal` cuantizado a `Decimal('0.01')` con `ROUND_HALF_UP`. |
| `dec_to_str(dec)` | [backend/db.py#L32](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L32) | Formatea `Decimal` a string con 2 decimales (`'0.00'`) para persistencia homogénea en BD. |
| `dec_to_float(dec)` | [backend/db.py#L36](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L36) | Conversión segura a `float` solo para serialización de gráficas en el JSON. |
| `new_id(prefix)` | [backend/db.py#L40](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L40) | Genera identificador seguro con prefijo (`usr_`, `tx_`, `acc_`, etc.) + 16 caracteres hexadecimales. |
| `now_iso()` | [backend/db.py#L44](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/db.py#L44) | Genera timestamp UTC en formato ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`). |
| `add_months(d, count)` | [backend/financial_engine.py#L21](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L21) | Suma $N$ meses calendario a un `date`, ajustando automáticamente si el mes resultante tiene menos días. |
| `compute_next_cut_and_due_dates()` | [backend/financial_engine.py#L30](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L30) | Calcula el corte anterior, próximo corte y fecha límite de pago para cualquier tarjeta bancaria. |
| `generate_recurrence_dates()` | [backend/financial_engine.py#L86](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/financial_engine.py#L86) | Generador de fechas para nómina quincenal, catorcenal y mensual con horizonte temporal. |

---

## 7. Dependencias Externas y Entorno de Ejecución

- **Dependencias de Terceros**: **Cero (0)**. El proyecto no requiere ningún paquete de `pip`. Corre 100% sobre la Biblioteca Estándar de Python 3.10+:
  - Red y HTTP: `http.server`, `urllib.parse`, `mimetypes`.
  - Base de datos: `sqlite3`.
  - Criptografía: `hashlib`, `hmac`, `secrets`.
  - Precisión numérica: `decimal`, `math`.
  - Fechas y horas: `datetime`, `calendar`.
  - Formatos y serialización: `json`, `zipfile`, `io`.
- **Configuración y Entorno**: [backend/config.py](file:///home/rick/Escritorio/AntigravityProjects/Expenses/backend/config.py) expone:
  - `PORT`: 8080 (predeterminado).
  - `HOST`: 0.0.0.0.
  - `DB_PATH`: `data/finanzas_mx.sqlite3`.
  - `DEFAULT_CURRENCY`: `MXN`.
  - `DEFAULT_LOCALE`: `es-MX`.
  - `SESSION_TTL_HOURS`: 168 (7 días).
  - `PBKDF2_ITERATIONS`: 210,000.
  - Soporte opcional para credenciales Supabase: `SUPABASE_URL`, `SUPABASE_KEY`.

---

## 8. Tareas Programadas y Tareas en Segundo Plano

- **Estado Actual**: **No existen cron jobs ni tareas automáticas en segundo plano**.
- **Evaluación Reactiva**: Las actualizaciones que habitualmente requerirían un worker o cron (como la evaluación de alertas de presupuesto o vencimiento de tarjetas) se ejecutan de manera **reactiva bajo demanda** cuando el usuario solicita `/api/dashboard`, `/api/notifications` o `/api/calendar`.

---

## 9. Manejo de Errores y Trazabilidad

- **Respuestas de Error en API**:
  - `401 Unauthorized`: Cuando el token no existe, está vacío o expiró (`PermissionError`).
  - `400 Bad Request`: Validaciones de negocio insatisfechas o datos incompletos (`ValueError`).
  - `500 Internal Server Error`: Errores no controlados, volcando traza con `traceback.print_exc()`.
- **Bitácora de Auditoría**: Las operaciones financieras de mutación crítica (altas de cuenta, conciliaciones, pagos, cambios de estado en MSI) llaman a `Database.log_audit()`, registrando en la tabla `audit_logs` el estado previo y posterior en JSON.

---

## 10. Sistema de Pruebas Automatizadas

La aplicación cuenta con una suite de pruebas construida con `unittest`:

| Archivo de Prueba | Cobertura | Casos de Prueba |
| :--- | :--- | :---: |
| [tests/test_phases_1_to_3.py](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_1_to_3.py) | Cuentas, nóminas catorcenal y quincenal, gastos, transferencias, tarjetas, compras MSI y seguridad bancaria. | 6 |
| [tests/test_phases_4_to_6.py](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_phases_4_to_6.py) | Presupuestos, patrimonio neto, préstamos, proyecciones a 3-12 meses, reportes contables y exportadores CSV/XLSX/PDF. | 4 |
| [tests/test_http_api_e2e.py](file:///home/rick/Escritorio/AntigravityProjects/Expenses/tests/test_http_api_e2e.py) | Integración end-to-end sobre servidor HTTP real en puerto dinámico, demo login, seguros mensuales y descargas. | 1 |

- **Comando de Ejecución**:
  ```bash
  python3 -m unittest discover -s tests -v
  ```
- **Resultado Actual**: 11 pruebas pasando exitosamente en 1.2 segundos sobre bases de datos temporales en memoria o directorio temporal aislado.
