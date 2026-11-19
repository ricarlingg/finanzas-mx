# Finanzas MX: Manual de Seguridad, Operaciones y Despliegue en Producción (Fase 6)

**Versión**: 1.0.0  
**Fecha**: 19 de Noviembre de 2026  
**Autor**: Antigravity Technical Coordinator  
**Estado**: Aprobado para Despliegue Piloto y Producción  

---

## 1. Resumen Ejecutivo y Auditoría de Seguridad

Finanzas MX es un sistema integral de finanzas personales diseñado con arquitectura desacoplada y autoritativa en Spring Boot 3.3+ (Java 21 LTS), base de datos relacional PostgreSQL 16+, cliente Web SPA embebido y clientes móviles para iOS y Android desarrollados en React Native / Expo con SQLite local.

### 1.1. Verificaciones de Seguridad Crítica Superadas
- **Cero Flotantes Binarios (RN-NUM-01)**: Queda verificado mediante suite automatizada que ninguna entidad, DTO o servicio utiliza `float` ni `double` para cálculos monetarios. Todo monto es procesado con `BigDecimal` (escala 2, redondeo `HALF_UP`) en Java y `NUMERIC(14,2)` en PostgreSQL / SQLite.
- **Cero Almacenamiento de PAN / CVV (PCI-DSS Scoping)**: El sistema nunca solicita, procesa ni almacena números completos de tarjetas bancarias (PAN de 16 dígitos) ni códigos de seguridad CVV. Únicamente se registran el banco emisor, nombre comercial y los últimos 4 dígitos (`last_four VARCHAR(4)`), eliminando el riesgo de compromiso de datos de tarjetas.
- **Autenticación con Tokens Opacos y Hash SHA-256 (P-05)**: Los clientes intercambian credenciales por tokens opacos aleatorios de 256 bits (`tok_<64_hex_chars>`). La base de datos nunca almacena el token en texto plano, sino su hash criptográfico SHA-256 en la tabla `user_sessions(token_hash)`.
- **Protección contra Inyección SQL**: Todas las consultas a la base de datos se ejecutan mediante Spring Data JPA parametrizado y migraciones inmutables de Flyway.
- **Idempotencia Garantizada (P-09)**: Todas las operaciones de mutación (`POST`, `PUT`, `DELETE`) encoladas por clientes móviles u offline soportan la cabecera `Idempotency-Key` (UUIDv4), previniendo cargos o erogaciones duplicadas ante reintentos de red.

---

## 2. Arquitectura de Despliegue en Producción

```
       [ Internet / Clientes ]
                  │
          (HTTPS / TLS 1.3)
                  ▼
     ┌────────────────────────┐
     │ Reverse Proxy (Nginx)  │  --> Terminación SSL, Rate Limiting (100 req/min), Compresión gzip
     └───────────┬────────────┘
                 │ (HTTP / Puerto 8080)
                 ▼
     ┌────────────────────────┐
     │ Spring Boot JAR 3.3.5  │  --> Monolito Modular Java 21 LTS
     │  - Web SPA (/static)   │  --> APIs REST (/api/v1/ y /api/)
     │  - Actuator (/actuator)│  --> Métricas y Healthchecks
     └───────────┬────────────┘
                 │ (Conexión HikariCP cifrada con SSL)
                 ▼
     ┌────────────────────────┐
     │  PostgreSQL 16 Cluster │  --> Almacenamiento Autoritativo con NUMERIC(14,2)
     │  + Flyway Migrations   │  --> Esquema inmutable versionado
     └────────────────────────┘
```

---

## 3. Procedimiento de Respaldo y Recuperación ante Desastres (Disaster Recovery)

### 3.1. Respaldo Lógico Automatizado Diario
Se ejecuta diariamente mediante un cron job seguro en el servidor de base de datos:

```bash
#!/bin/bash
# /opt/scripts/backup-finanzasmx.sh
set -euo pipefail

BACKUP_DIR="/var/backups/finanzasmx"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/finanzasmx_backup_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

# Volcado binario comprimido con pg_dump
PGPASSWORD="${DB_PASSWORD}" pg_dump \
  -h "${DB_HOST:-localhost}" \
  -p "${DB_PORT:-5432}" \
  -U "${DB_USER:-finanzas_app}" \
  -F c -b -v \
  -f "${BACKUP_FILE}" \
  finanzasmx

# Retención: eliminar respaldos con más de 30 días
find "${BACKUP_DIR}" -type f -name "finanzasmx_backup_*.dump" -mtime +30 -delete

echo "[$(date)] Respaldo completado exitosamente: ${BACKUP_FILE}"
```

### 3.2. Procedimiento de Restauración
Para restaurar la base de datos a partir de un volcado:

1. Detener el servicio Spring Boot:
   ```bash
   sudo systemctl stop finanzas-mx.service
   ```
2. Ejecutar la restauración limpia con `pg_restore`:
   ```bash
   PGPASSWORD="${DB_PASSWORD}" pg_restore \
     -h "${DB_HOST:-localhost}" \
     -p "${DB_PORT:-5432}" \
     -U "${DB_USER:-finanzas_app}" \
     -d finanzasmx \
     --clean --if-exists \
     "/var/backups/finanzasmx/finanzasmx_backup_YYYYMMDD_HHMMSS.dump"
   ```
3. Reiniciar el servicio Spring Boot (Flyway verificará la integridad de las migraciones al iniciar):
   ```bash
   sudo systemctl start finanzas-mx.service
   ```

---

## 4. Guía de Ejecución como Servicio del Sistema (Systemd)

Archivo de servicio `/etc/systemd/system/finanzas-mx.service`:

```ini
[Unit]
Description=Finanzas MX Backend and Embedded SPA Service
After=syslog.target network.target postgresql.service

[Service]
Type=simple
User=finanzas
Group=finanzas
WorkingDirectory=/opt/finanzasmx
ExecStart=/home/rick/.local/jdk-21/bin/java \
  -Xms512m -Xmx1024m \
  -XX:+UseG1GC \
  -Dspring.profiles.active=prod \
  -jar /opt/finanzasmx/finanzas-mx-backend-0.0.1-SNAPSHOT.jar
Restart=always
RestartSec=10
EnvironmentFile=/opt/finanzasmx/.env

[Install]
WantedBy=multi-user.target
```

---

## 5. Parámetros de Configuración de Producción (`.env`)

```ini
# Configuración del Servidor
SERVER_PORT=8080
SPRING_PROFILES_ACTIVE=prod

# Base de Datos PostgreSQL
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=finanzasmx
DB_USER=finanzas_app
DB_PASSWORD=CAMBIAR_EN_PRODUCCION_SECRET_PASS_2026!

# Pool HikariCP
SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=20
SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=5
SPRING_DATASOURCE_HIKARI_CONNECTION_TIMEOUT=30000

# CORS y Seguridad
CORS_ALLOWED_ORIGINS=https://app.finanzasmx.com
```

---

## 6. Monitoreo y Observabilidad

El backend expone puntos de verificación para integración con sistemas de monitoreo (Prometheus, Grafana, Datadog o UptimeRobot):
- **Healthcheck General**: `GET http://localhost:8080/actuator/health`
- **Métricas de Rendimiento**: `GET http://localhost:8080/actuator/metrics`
- **Documentación OpenAPI en Vivo**: `GET http://localhost:8080/swagger-ui/index.html`

---

## 7. Aceptación del Piloto y Conclusiones de Fase 6

- **Backend Spring Boot**: 18 pruebas unitarias e integrales superadas con cero fallos.
- **Cliente Móvil React Native**: Motor de sincronización offline probado con 7/7 casos de idempotencia y resiliencia; suite de componentes móviles con 4/4 casos aprobados.
- **Auditoría de Seguridad**: 5/5 pruebas de seguridad superadas (Cero PAN, cero flotantes, SHA-256 en tokens, concurrencia masiva e idempotencia verificadas).
- **Listo para Despliegue**: Proyecto empaquetable y ejecutable con base de datos PostgreSQL y clientes multidispositivo.
