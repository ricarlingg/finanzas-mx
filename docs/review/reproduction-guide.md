# Guía de Reproducción para Revisión Independiente

**Repositorio**: `https://github.com/ricarlingg/finanzas-mx`  
**Rama / Commit base**: `main` / `aebc93e18e30bd8a1795b3914706f8b359bc044d`

---

## 1. Requisitos Previos y Versiones

| Componente | Versión Mínima / Revisada | Propósito |
| :--- | :--- | :--- |
| **Java JDK** | `21 LTS` (probado con `21.0.13.1`) | Compilar y ejecutar Spring Boot `3.3.5` |
| **Apache Maven** | `3.9.x` (probado con `3.9.9`) | Pruebas JUnit 5 y empaquetado JAR |
| **Node.js / npm** | `v20.x` / `10.x` (probado con `v20.18.0` / `10.8.2`) | Ejecutar scripts de prueba en `mobile/` y `tests/` |
| **curl / Python 3** | Estándar Linux | Reproducir pruebas HTTP manuales y parsear JSON |
| **Docker / PostgreSQL 16** | *(Opcional para perfil `prod`)* | Validar Flyway y concurrencia fuera de H2 |

---

## 2. Configuración de Ejemplo (Sin Secretos)

El proyecto arranca por defecto con el perfil `local` definido en [`../../src/main/resources/application.yml`](../../src/main/resources/application.yml#L28-L58), que usa **H2 en memoria** (`jdbc:h2:mem:finanzasmx;MODE=PostgreSQL`), por lo que **no requiere contraseñas ni servicios externos** para verificación local segura.

Para pruebas contra un PostgreSQL 16 local de pruebas (opcional), crea un archivo temporal `.env.local` fuera de Git con placeholders ficticios:

```ini
SPRING_PROFILES_ACTIVE=prod
PORT=8080
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=finanzasmx_test_local
DB_USER=<USUARIO_POSTGRES_LOCAL>
DB_PASSWORD=<PASSWORD_TEMPORAL_DE_PRUEBA>
```

> [!CAUTION]
> Nunca ejecutes pruebas ni migraciones apuntando a una base de datos productiva ni uses credenciales reales en archivos versionados.

---

## 3. Cómo Iniciar el Backend y Clientes

### 3.1 Compilar y levantar el Backend (Perfil `local` — H2 en memoria)
```bash
export JAVA_HOME="/home/rick/.local/jdk-21"
export PATH="$JAVA_HOME/bin:/home/rick/.local/maven/bin:/home/rick/.local/node/bin:$PATH"

# Empaquetar el JAR ejecutable
mvn -DskipTests package

# Levantar en puerto seguro local 18080 (sin tocar producción)
java -jar target/finanzas-mx-backend-0.0.1-SNAPSHOT.jar \
  --spring.profiles.active=local \
  --server.port=18080
```
- Swagger / OpenAPI en vivo: `http://127.0.0.1:18080/swagger-ui.html` (`GET /v3/api-docs`).
- Consola H2 (solo perfil `local`): `http://127.0.0.1:18080/h2-console`.

### 3.2 Cliente Web SPA Embebido
- Se sirve automáticamente en `http://127.0.0.1:18080/` al iniciar Spring Boot.
- **Limitación actual**: Aunque `index.html` carga (`HTTP 200`), tras iniciar sesión la interfaz invoca `/api/categories` y `/api/dashboard`, que actualmente devuelven `HTTP 500` (ver `known-issues.md` `KI-01`).

### 3.3 Cliente Móvil (`mobile/`)
- Actualmente **no es compilable ni ejecutable** en Expo/iOS/Android sin trabajo adicional: faltan `node_modules`, `tsconfig.json`, `app.json` y enlace real con `expo-sqlite`. Solo pueden ejecutarse sus scripts Node.js de pruebas (`mobile/test-offline-sync-harness.js` y `mobile/test-mobile-suite.js`).

---

## 4. Cómo Cargar Datos Ficticios y Crear Usuarios de Prueba

Con el backend ejecutándose en `http://127.0.0.1:18080`:

```bash
# Opción A: Crear usuario de prueba sintético
curl -s -X POST http://127.0.0.1:18080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Usuario Revisor",
    "email": "revisor.ficticio@example.test",
    "password": "CambiarPasswordPrueba123!"
  }'

# Opción B: Usar usuario demo efímero en memoria
curl -s -X POST http://127.0.0.1:18080/api/v1/auth/demo-login
```

Guarda el valor `"token"` de la respuesta en una variable de sesión efímera de terminal (sin guardarlo en archivos):

```bash
export TEST_TOKEN="<PEGAR_TOKEN_EFIMERO_AQUI>"

# Crear cuenta bancaria ficticia
curl -s -X POST http://127.0.0.1:18080/api/v1/accounts \
  -H "Authorization: Bearer $TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Nomina Ficticia","account_type":"nomina","initial_balance":"10000.00"}'

# Crear tarjeta de crédito ficticia (solo últimos 4 dígitos)
curl -s -X POST http://127.0.0.1:18080/api/v1/cards \
  -H "Authorization: Bearer $TEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"bank":"BancoPrueba","name":"Oro Ficticia","last_four":"1234","credit_limit":"20000.00","cut_day":15,"initial_balance":"0.00"}'
```

---

## 5. Cómo Ejecutar las Pruebas Automáticas Existentes

Todas las suites utilizan perfil `test` (H2 en memoria) o memoria local JS:

```bash
export JAVA_HOME="/home/rick/.local/jdk-21"
export PATH="$JAVA_HOME/bin:/home/rick/.local/maven/bin:/home/rick/.local/node/bin:$PATH"

# 1. Backend Spring Boot (18 tests: 1 SpringBootTest + 17 Mockito)
mvn test

# 2. Motor de sincronización offline en Node.js (7 tests en memoria)
node mobile/test-offline-sync-harness.js

# 3. Suite de contratos/funciones móviles en Node.js (4 tests)
node mobile/test-mobile-suite.js

# 4. Auditoría estática y concurrencia simulada en Node.js (5 tests)
node tests/test-concurrency-and-security.js
```

---

## 6. Cómo Reproducir las Pruebas Manuales Principales (HTTP)

Sustituyendo `<ACC_ID>` y `<CRD_ID>` con los IDs devueltos en la sección 4:

1. **Idempotencia en gastos**:
   ```bash
   UUID_KEY="11111111-2222-4333-8444-555555555555"
   for i in 1 2; do
     curl -s -X POST http://127.0.0.1:18080/api/v1/expenses \
       -H "Authorization: Bearer $TEST_TOKEN" \
       -H "Idempotency-Key: $UUID_KEY" \
       -H "Content-Type: application/json" \
       -d '{"client_tx_id":"tx_loc_1","account_id":"<ACC_ID>","amount":"100.00","description":"Prueba Idempotencia","payment_method":"debito","date":"2026-12-01"}'
     echo ""
   done
   # Verificar que el saldo de <ACC_ID> bajó solo 100.00 (a 9900.00)
   curl -s -H "Authorization: Bearer $TEST_TOKEN" http://127.0.0.1:18080/api/v1/accounts/<ACC_ID>
   ```

2. **Compra MSI con ajuste en cuota N y pago con conciliación FIFO**:
   ```bash
   curl -s -X POST http://127.0.0.1:18080/api/v1/msi/purchases \
     -H "Authorization: Bearer $TEST_TOKEN" -H "Content-Type: application/json" \
     -d '{"cardId":"<CRD_ID>","name":"TV Prueba","totalAmount":100.00,"purchaseDate":"2026-12-01","totalMonths":3,"firstInstallmentDate":"2027-01-10"}'

   curl -s -X POST http://127.0.0.1:18080/api/v1/cards/<CRD_ID>/payments \
     -H "Authorization: Bearer $TEST_TOKEN" -H "Content-Type: application/json" \
     -d '{"fromAccountId":"<ACC_ID>","amount":66.66,"paymentDate":"2026-12-01"}'
   ```

3. **Rechazo de PAN > 4 dígitos**:
   ```bash
   curl -i -X POST http://127.0.0.1:18080/api/v1/cards \
     -H "Authorization: Bearer $TEST_TOKEN" -H "Content-Type: application/json" \
     -d '{"bank":"Test","name":"PAN","last_four":"1234567890123456","credit_limit":"10000.00","cut_day":10}'
   # Esperado: HTTP 400 Validación Fallida
   ```

4. **Revocación de sesión**:
   ```bash
   curl -i -X POST -H "Authorization: Bearer $TEST_TOKEN" http://127.0.0.1:18080/api/v1/auth/logout
   curl -i -H "Authorization: Bearer $TEST_TOKEN" http://127.0.0.1:18080/api/v1/auth/me
   # Esperado: 204 en logout y 401 en /me
   ```

---

## 7. Cómo Limpiar o Restablecer el Entorno de Pruebas

- Como el perfil `local` y `test` usan **H2 en memoria**, basta con detener el proceso JVM (`Ctrl+C` o `kill <PID>`) para destruir por completo todos los usuarios, sesiones, cuentas y transacciones de prueba.
- Para limpiar compilaciones locales de Maven:
  ```bash
  mvn clean
  ```
- Para limpiar la variable efímera de terminal:
  ```bash
  unset TEST_TOKEN
  ```

---

## 8. Equipo, Servicios y Accesos Adicionales Requeridos para Completar la Revisión

Para poder elevar las fases **Parcialmente Verificadas** y **No Verificadas** a una verificación completa se necesita:

1. **Base de datos PostgreSQL 16+** (local, Docker con Testcontainers habilitado para el usuario o instancia de QA) para probar Flyway `V1`/`V2`, bloqueos `PESSIMISTIC_WRITE`, pruebas de carga HTTP reales (`< 250 ms`) y respaldo/restauración con `pg_dump`/`pg_restore`.
2. **Entorno Android** (Android Studio / Android SDK + emulador o dispositivo físico + `adb`) y acceso a registry npm para instalar `mobile/node_modules` y compilar Expo/React Native.
3. **Entorno iOS** (equipo **macOS** con Xcode, CocoaPods y simulador o dispositivo físico iPhone) para compilar y probar `expo-sqlite` + `SQLCipher` + Keychain.
4. **Suite de navegador E2E** (Playwright o Cypress) una vez que se corrija la incompatibilidad de rutas/contratos entre `src/main/resources/static/app.js` y el backend Spring Boot.
5. **Ambiente piloto aislado** con usuarios de prueba, observabilidad real (`spring-boot-starter-actuator`) y bitácora formal de incidencias y aceptación.
