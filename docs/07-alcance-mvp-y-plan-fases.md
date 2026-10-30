# Alcance Propuesto del MVP y Plan Maestro por Fases

**Proyecto**: Finanzas MX  
**Fase**: Fase 1 — Consolidación  
**Coordinador Técnico**: Antigravity Technical Coordinator  

---

## 1. Definición del Alcance del MVP (Producto Mínimo Viable)

El MVP tiene como objetivo entregar una solución financiera de calidad bancaria, completamente funcional, con paridad contable matemática con el sistema original en Python, soporte offline robusto y disponibilidad en Web, validando el protocolo de sincronización multiplataforma.

### 1.1 Funcionalidades Incluidas en el MVP (Fases 2 a 4)

```mermaid
mindmap
  root((Finanzas MX MVP))
    Seguridad y Sesiones
      Registro y Login PBKDF2/Argon2
      Tokens Bearer con revocación en BD
      Preferencia tema Claro/Oscuro
    Cuentas y Efectivo
      Cuentas debito, nomina, ahorro, efectivo
      Determinismo estricto de saldo
      Transferencias propias neutrales
      Alerta de saldo bajo
    Tarjetas y MSI
      Tarjetas BBVA, Banamex, etc.
      Cálculo de corte mexicano y fecha limite
      Compras MSI reparto exacto de centavos
      Regla de cuotas pasadas por defecto
      Pagos a tarjeta sin duplicidad de gasto
    Ingresos y Gastos
      Nómina quincenal 15/último y catorcenal
      Gastos debito, efectivo y crédito
      Detección pasiva de duplicados +-2 días
      Catálogo de 46 categorías
    Planeación y Control
      Presupuestos mensuales con alertas 70/90/100%
      Dashboard con 12 KPIs y Safe to Spend
      Patrimonio neto con crédito aislado
    Offline e Idempotencia
      Cola local de mutaciones (sync_mutation_queue)
      Cabecera Idempotency-Key
      Sincronización incremental bidireccional
```

1. **Núcleo de Seguridad y Cuentas de Usuario**:
   - Registro y login seguro con soporte para contraseñas existentes en PBKDF2 y actualización transparente a Argon2id.
   - Tokens Bearer con expiración y revocación. Perfil demo con resiembra controlada.
2. **Cuentas Bancarias y Efectivo**:
   - Cuentas de débito, nómina, ahorro y efectivo.
   - Algoritmo determinista de recálculo de saldo por transacciones `completed`.
   - Transferencias entre cuentas propias contablemente neutrales.
3. **Ingresos y Reglas de Nómina**:
   - Esquemas laborales estándar de México: quincenal (15 y último) y catorcenal (14 días).
   - Confirmación de cobro de nómina en un solo clic.
4. **Gastos y Libro Mayor**:
   - Registro de consumos diferenciando débito (descuenta cuenta) vs tarjeta (incrementa deuda).
   - Catálogo base de 46 categorías con iconos y colores.
   - Detección pasiva de duplicados en ventana de $\pm 2$ días.
5. **Tarjetas de Crédito y Meses Sin Intereses (MSI)**:
   - Tarjetas bancarias con día de corte dinámico y 20 días de plazo de pago.
   - Cálculo en tiempo real de deuda acumulada y crédito disponible.
   - Compras a MSI con distribución exacta al centavo y absorción de residuo en la cuota $N$.
   - **Preservación total de la regla de negocio de cuotas pasadas marcadas por defecto**.
   - Registro de pago de tarjetas debitando cuenta bancaria sin duplicar gastos.
6. **Presupuestos y Control**:
   - Presupuestos por categoría con alertas escalonadas (70%, 90% y 100%).
7. **Dashboard y KPIs Financieros**:
   - Indicadores consolidados de liquidez, deuda, cobros esperados y *Safe to Spend*.
   - Cálculo de patrimonio neto con aislamiento estricto de líneas de crédito.
8. **Motor Offline e Idempotencia**:
   - Persistencia local para alta de gastos y consultas sin conexión.
   - Cola de mutaciones con reintentos y soporte obligatorio para `Idempotency-Key`.

### 1.2 Funcionalidades Diferidas (Post-MVP / Versión 2.0)
- Simulación multiescenario de proyección a 12 meses (optimista/conservador) con algoritmos de Monte Carlo.
- Pólizas de seguros multirramo complejas con desglose de deducible y coaseguro.
- Módulo de préstamos bancarios con tablas de amortización francesa/alemana.
- Exportador de PDFs nativo con plantillas de imprenta complejas (el MVP incluirá exportación CSV y Excel XLSX).
- Integración directa con APIs bancarias de Open Banking en México.

---

## 2. Plan Maestro de Ejecución por Fases

A continuación se detalla la hoja de ruta integral, especificando para cada fase sus entradas, entregables, dependencias técnicas y criterios de aceptación verificables:

```mermaid
flowchart LR
    F0["Fase 0\nPreparación"] --> F1["Fase 1\nConsolidación"]
    F1 --> F2["Fase 2\nArquitectura"]
    F2 --> F3["Fase 3\nPrueba Offline/Online"]
    F3 --> F4["Fase 4\nMVP Web"]
    F4 --> F5["Fase 5\nClientes Móviles"]
    F5 --> F6["Fase 6\nPiloto y Despliegue"]
```

---

### Fase 0: Preparación y Entorno Base
- **Estado**: **COMPLETADA**
- **Entradas**: Código preexistente en `../Expenses`, carpeta `migration-audit/`.
- **Entregables**:
  1. Repositorio Git inicializado con `.gitignore` exhaustivo.
  2. Commit baseline que preserva intacta la documentación de auditoría original (`cb3ad5b`).
  3. Definición y configuración de agentes especializados en `.agents/agents/`.
  4. Reglas permanentes del proyecto en `AGENTS.md`.
  5. Registro activo de subagentes en el entorno Antigravity (`define_subagent`).
- **Criterio de Finalización**: Repositorio limpio, git operativo, agentes listados y reglas establecidas.

---

### Fase 1: Consolidación y Especificación
- **Estado**: **COMPLETADA (En este entregable)**
- **Entradas**: Documentación original de `migration-audit/`, análisis de código fuente.
- **Entregables**:
  1. `docs/01-indice-maestro-y-trazabilidad.md`: Catálogo y mapa de trazabilidad.
  2. `docs/02-requisitos-trazables-y-criterios-aceptacion.md`: Requisitos funcionales con IDs y criterios.
  3. `docs/03-glosario-terminos-financieros.md`: Glosario bancario y técnico mexicano.
  4. `docs/04-matriz-funcionalidades-online-offline.md`: Matriz de operaciones y diseño de sincronización.
  5. `docs/05-registro-preguntas-abiertas-y-contradicciones.md`: Registro de decisiones pendientes y contradicciones.
  6. `docs/06-arquitectura-clientes-multiplataforma-y-sync.md`: Comparativa y selección de tecnología cliente.
  7. `docs/07-alcance-mvp-y-plan-fases.md`: Alcance del MVP y plan maestro.
  8. `docs/PROGRESS.md`: Bitácora de seguimiento para reanudación autónoma.
- **Criterio de Finalización**: Cero vacíos no documentados; todas las preguntas abiertas formuladas explícitamente para el usuario; documentación derivada separada de los originales.

---

### Fase 2: Arquitectura y Contratos Técnicos
- **Estado**: **AUTORIZADA PARA INICIAR (Siguiente Paso)**
- **Entradas**: Documentación consolidada de la Fase 1 y respuestas del usuario a preguntas clave (P-01 a P-11).
- **Entregables**:
  1. Estructura de paquetes del Monolito Modular en Spring Boot (`com.finanzasmx.*`).
  2. Especificación formal de contratos OpenAPI 3.1 (`openapi.yaml`) de los módulos del MVP.
  3. Scripts DDL de base de datos Flyway (`V1__initial_schema.sql`) para PostgreSQL con precisión `NUMERIC(14,2)` y JSONB.
  4. Diseño del protocolo REST de sincronización (`POST /api/v1/sync/push`, `GET /api/v1/sync/pull`).
  5. Documento de Decisiones de Arquitectura (ADRs) registrando las opciones aprobadas.
- **Dependencias**: Respuestas del usuario a las preguntas de arquitectura (P-04, P-05, P-07, P-08, P-09).
- **Criterio de Finalización**: Especificación OpenAPI validada sintácticamente, script Flyway probado sobre contenedor PostgreSQL con 21 tablas relacionales y claves foráneas.

---

### Fase 3: Prueba de Concepto Offline/Online (Slice Vertical)
- **Estado**: Pendiente
- **Entradas**: Contratos de API de Fase 2 y esquema Flyway.
- **Entregables**:
  1. Módulo vertical mínimo backend: Registro de Gastos con tarjeta/débito y filtro de idempotencia.
  2. Implementación de prueba en cliente: Almacenamiento local SQLite/IndexedDB, cola persistente de mutaciones y botón de sincronización.
  3. Prueba de flujo completo:
     - Registro sin conexión $\rightarrow$ reinicio/cierre de app $\rightarrow$ reconexión $\rightarrow$ envío con `Idempotency-Key` $\rightarrow$ confirmación en servidor sin duplicados ante reintentos.
  4. Prueba móvil temprana en iOS y Android con la tecnología seleccionada (React Native/Expo).
- **Dependencias**: Fase 2 finalizada.
- **Criterio de Finalización**: Evidencia comprobable de sincronización de 10 transacciones sin duplicación ante cortes forzados de red.

---

### Fase 4: MVP Web y Backend Spring Boot
- **Estado**: Pendiente
- **Entradas**: Aprendizajes de la Fase 3, contratos y catálogo de requisitos del MVP.
- **Entregables**:
  1. Implementación completa de los 8 paquetes de dominio en Spring Boot:
     - `auth`, `accounts`, `transactions`, `cards`, `msi`, `planning`, `analytics`, `exports`.
  2. Suite de pruebas automatizadas:
     - Unitarias (JUnit 5 + Mockito).
     - Integración con Testcontainers sobre PostgreSQL real.
     - Pruebas de paridad contable contra los resultados certificados de Python.
  3. Interfaz Web SPA conectada y validada al 100% contra el nuevo backend Spring Boot.
  4. Migración inicial de datos desde el archivo SQLite original (`finanzas_mx.sqlite3`).
- **Dependencias**: Fase 3 exitosa.
- **Criterio de Finalización**: 100% de paridad numérica al centavo con el backend de Python; suite de pruebas pasando en verde sin excepciones.

---

### Fase 5: Clientes Móviles (iOS y Android)
- **Estado**: Pendiente
- **Entradas**: Backend Spring Boot estabilizado en Fase 4 y contratos de sincronización.
- **Entregables**:
  1. Aplicación móvil multiplataforma completa en React Native / Expo (o nativas según decisión final).
  2. Implementación de base de datos local SQLite con SQLCipher y hardware Keychain/Keystore.
  3. Vistas completas de Dashboard, Cuentas, Gastos, Tarjetas, MSI y Presupuestos adaptadas a interfaces móviles táctiles.
  4. Pruebas de sincronización cruzada: mutación realizada en iPhone reflejada inmediatamente en Android y Web al sincronizar.
- **Dependencias**: Fase 4 finalizada.
- **Criterio de Finalización**: Compilaciones operativas en simulador/dispositivo iOS y Android sincronizando bidireccionalmente con el servidor.

---

### Fase 6: Piloto, Seguridad y Despliegue
- **Estado**: Pendiente
- **Entradas**: Clientes Web, iOS y Android funcionales, base de datos migrada.
- **Entregables**:
  1. Auditoría de seguridad (validación de tokens, sanitización de entradas, prevención de inyección SQL, cero PAN en logs).
  2. Procedimiento documentado y probado de respaldo y recuperación ante desastres (*Disaster Recovery*).
  3. Pruebas de carga y estrés sobre endpoints concurrentes de sincronización.
  4. Despliegue en ambiente piloto con usuarios reales seleccionados.
  5. Manual operativo de mantenimiento y actualización de versiones.
- **Dependencias**: Fase 5 finalizada.
- **Criterio de Finalización**: Cero vulnerabilidades críticas o altas; tiempo de respuesta medio en sincronización $< 250$ ms; aceptación formal de los usuarios piloto.
