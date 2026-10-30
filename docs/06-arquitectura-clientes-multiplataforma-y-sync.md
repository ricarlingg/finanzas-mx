# Comparativa y Arquitectura de Clientes (Web, iOS y Android) y Contratos de API

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Alcance**: Selección Tecnológica de Clientes y Estrategia de Compatibilidad de API  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Principio Fundamental: Una Sola API Autoritativa

Los tres clientes (Web, iOS y Android) deben operar como consumidores de **la misma API REST central provista por el backend Spring Boot**:

```mermaid
flowchart TD
    API["API REST Spring Boot 3.3+ (Java 21 / PostgreSQL 16)\nReglas de Negocio Autoritativas | Transacciones ACID | Idempotency-Key"]

    Web["Cliente Web (SPA)\nIndexedDB + ServiceWorker"] -->|HTTPS / Bearer / JSON| API
    iOS["Cliente iOS\nSQLite + SQLCipher + Keychain"] -->|HTTPS / Bearer / JSON| API
    Android["Cliente Android\nSQLite + SQLCipher + Keystore"] -->|HTTPS / Bearer / JSON| API
```

### Reglas de Diseño de la API Compartida:
1. **Reglas de Negocio y Autorización Centralizadas**:
   - El servidor es la única entidad con autoridad legal y contable para dictaminar si una operación es válida, si un saldo es suficiente y si un usuario tiene permisos sobre un recurso.
   - Los clientes pueden y deben aplicar validaciones locales optimistas (ej. formato de correo, importes positivos, cálculo preliminar de cuotas MSI) para ofrecer una experiencia de usuario fluida e instantánea en modo offline, pero **el backend re-valida rigurosamente toda regla al sincronizar**.
2. **Estrategia de Versionado y Compatibilidad Retroactiva**:
   - Todos los endpoints de la API se prefijan con `/api/v1/` (manteniendo alias de transición hacia `/api/*` para paridad con el frontend SPA existente).
   - Principio de Aditividad: Nuevos campos en las respuestas JSON son siempre aditivos (no destructivos). No se eliminan ni renombran campos existentes sin un ciclo formal de deprecación de al menos 2 versiones menores.
3. **Manejo Homogéneo de Errores (RFC 7807 / RFC 9457)**:
   - Toda respuesta de error devuelve un objeto estructurado `ProblemDetail`:
     ```json
     {
       "type": "https://finanzasmx.com/errors/insufficient-credit",
       "title": "Crédito Disponible Insuficiente",
       "status": 400,
       "detail": "La tarjeta BBVA Oro solo dispone de $1,200.00 de crédito disponible.",
       "instance": "/api/v1/expenses",
       "code": "FIN_CRD_003",
       "timestamp": "2026-10-30T15:45:00Z"
     }
     ```

---

## 2. Comparativa Tecnológica de Soluciones para Clientes

Analizamos con rigor técnico y neutralidad tres alternativas arquitectónicas para abarcar Web, iOS y Android:

### Opción 1: Web Independiente y Aplicación Móvil Multiplataforma (React Native / Expo o Flutter)
- **Descripción**: Se mantiene la aplicación Web como una SPA independiente (o PWA) y se construye una única aplicación móvil compartida para iOS y Android utilizando **React Native con Expo** (o Flutter), compilando a código binario nativo.
- **Persistencia Local**: Base de datos SQLite local (`expo-sqlite` o `drift` en Flutter) con motor de sincronización por eventos.
- **Acceso a Hardware**: Acceso completo a FaceID/TouchID en iOS, BiometricPrompt en Android, notificaciones locales y almacenamiento seguro (Keychain/Keystore).
- **Ventajas**:
  - Código móvil 90%+ compartido entre iOS y Android.
  - Gran ecosistema de componentes UI, gráficas financieras y manejo de bases de datos locales offline.
  - Mantenimiento por un equipo reducido o por un único desarrollador.
- **Desventajas**:
  - La lógica de interfaz web y móvil no es 100% idéntica (requiere adaptar layout móvil táctil vs escritorio).
  - Requiere pipeline de compilación React Native / Expo.

### Opción 2: Web y Aplicaciones Móviles Nativas Independientes (Swift + Kotlin)
- **Descripción**: Tres bases de código completamente separadas:
  1. Web: SPA en JavaScript/TypeScript.
  2. iOS: Nativo en **Swift** y **SwiftUI** con **SwiftData / CoreData**.
  3. Android: Nativo en **Kotlin** y **Jetpack Compose** con **Room (SQLite)**.
- **Ventajas**:
  - Máximo rendimiento y aprovechamiento del 100% de las guías de diseño de Apple (Human Interface Guidelines) y Google (Material You).
  - Cero capas intermedias de abstracción ni puentes (*bridges*).
- **Desventajas**:
  - **Costo de desarrollo y mantenimiento multiplicado por 3**: Cada regla de sincronización offline, base de datos local y lógica de pantalla debe implementarse y probarse 3 veces por separado.
  - Riesgo elevado de desincronización funcional entre iOS y Android ante cambios futuros.
  - Desaconsejado para equipos ágiles sin especialistas dedicados en cada plataforma.

### Opción 3: Solución Híbrida Web Reutilizada (Capacitor / Ionic / WebView Envuelta)
- **Descripción**: Se empaqueta la misma aplicación web ([frontend/app.js](file:///home/rick/Escritorio/AntigravityProjects/Expenses/frontend/app.js)) dentro de un contenedor webview nativo mediante **Capacitor (Ionic)** o PWA instalable con plugins nativos.
- **Ventajas**:
  - Reutilización inmediata del 95% del código web existente.
  - Velocidad inicial de salida al mercado extremadamente alta.
- **Desventajas**:
  - Rendimiento inferior en transiciones complejas, listas largas de movimientos y animaciones de gráficas.
  - La persistencia offline depende de IndexedDB o plugins de SQLite sobre webview, con limitaciones de cuota de almacenamiento impuestas por el sistema operativo.
  - Experiencia de usuario menos fluida y "poco nativa" en gestos habituales de iOS y Android.

---

## 3. Matriz de Decisión y Evaluación

| Criterio de Selección | Peso | Opción 1: Multiplataforma (React Native / Expo) | Opción 2: Nativas Puras (Swift + Kotlin) | Opción 3: Híbrida (Capacitor Webview) |
| :--- | :---: | :---: | :---: | :---: |
| **Capacidad Offline y SQLite Local** | 25% | **Excelente (9/10)**: SQLite embebido con SQLCipher de alto rendimiento | **Excelente (10/10)**: Room y SwiftData nativos | **Regular (6/10)**: Cuotas de almacenamiento en webview |
| **Seguridad y Biometría Local** | 20% | **Excelente (9/10)**: Plugins estables de Keychain y Keystore | **Excelente (10/10)**: APIs directas de seguridad | **Buena (7/10)**: Plugins nativos vía bridge |
| **Costo de Mantenimiento y Evolución** | 20% | **Excelente (9/10)**: 1 base de código móvil para iOS y Android | **Pobre (4/10)**: 3 bases de código divergentes | **Excelente (10/10)**: 1 sola base de código |
| **Experiencia de Usuario y Rendimiento** | 15% | **Muy Buena (9/10)**: Componentes nativos reales de 60/120 fps | **Excelente (10/10)**: Rendimiento tope | **Aceptable (6/10)**: Se siente como web embebida |
| **Reutilización de Código Existente** | 10% | **Buena (7/10)**: Reutiliza modelos, lógica de negocio y APIs | **Pobre (3/10)**: Reescritura total | **Excelente (10/10)**: Reutiliza el HTML/JS actual |
| **Velocidad de Entrega (Time to Market)**| 10% | **Muy Buena (8.5/10)** | **Baja (4/10)** | **Máxima (9.5/10)** |
| **PUNTUACIÓN PONDERADA TOTAL** | **100%** | **8.85 / 10** | **7.15 / 10** | **7.35 / 10** |

---

## 4. Recomendación Arquitectónica Fundamentada

### Opción Recomendada: Estrategia Dual Progresiva
1. **Fase Inmediata (MVP y Web)**:
   - Consolidar la **Web SPA** servida directamente por Spring Boot o como PWA mejorada con **Service Workers e IndexedDB**, reutilizando y refinando la interfaz existente en `frontend/` para validar el 100% de los contratos de API y paridad contable.
2. **Fase Móvil (iOS y Android)**:
   - Desarrollar la aplicación móvil unificada mediante **React Native con Expo (TypeScript)** utilizando **SQLite embebido (expo-sqlite)** para la persistencia offline, **SQLCipher** para el cifrado de datos financieros locales y librerías biométricas estándar (`expo-local-authentication`).
   - Esta solución ofrece el balance perfecto entre:
     - Rendimiento y experiencia nativa en manos del usuario (60/120 Hz).
     - Persistencia offline sólida en base de datos SQLite real idéntica en estructura a la del backend.
     - Un solo esfuerzo de mantenimiento para iOS y Android.
     - Trazabilidad y consumo de la misma API REST con el protocolo de mutaciones idempotentes.
