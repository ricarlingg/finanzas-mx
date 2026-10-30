# Reglas de Trabajo y Coordinación de Finanzas MX

Este archivo establece las directrices permanentes para todos los agentes y desarrolladores que colaboren en el proyecto Finanzas MX.

## 1. Principios Financieros y de Precisión Numérica
- **Cero Flotantes Binarios**: Queda estrictamente prohibido el uso de `float` o `double` para cualquier representación de dinero, saldos, cuotas, deudas o tasas en la lógica de backend o persistencia.
- **Precisión Obligatoria**: En Java / Spring Boot se utiliza exclusivamente `BigDecimal` con escala 2 y redondeo `RoundingMode.HALF_UP`. En base de datos PostgreSQL se utiliza `NUMERIC(14,2)`.
- **Backend Autoritativo**: El servidor Spring Boot es la única fuente autoritativa de la verdad para reglas financieras, cómputo de saldos y conciliación. Los clientes web, iOS y Android aplican validaciones locales únicamente para experiencia de usuario offline, pero el backend valida y autoriza toda transacción al sincronizar.
- **Aislamiento de Crédito**: El límite de crédito ni el crédito disponible forman parte de los activos o patrimonio neto. El patrimonio neto es estrictamente: Activos (cuentas de efectivo + ahorros/inversiones) menos Pasivos (deuda actual de tarjetas + saldo insoluto de préstamos).

## 2. Reglas de Coordinación entre Agentes
- **Límite de Concurrencia**: Máximo 2 subagentes activos simultáneamente.
- **Especialización y Roles**:
  - `Documentalista`: Inventario, índices y trazabilidad documental. No decide reglas ni arquitectura. Herramientas de solo lectura.
  - `Analista de Dominio`: Requisitos, criterios de aceptación, glosario, matriz offline/online y preguntas abiertas. Herramientas de solo lectura.
  - `Arquitecto Spring Boot`: Contratos de API, diseño modular, persistencia, seguridad y protocolo de sincronización.
  - `Implementador`: Desarrollo de código y pruebas conforme a contratos y criterios. No modifica contratos compartidos unilateralmente.
  - `Verificador Independiente`: Revisión exhaustiva contra requisitos y evidencia de ejecución. No modifica código; reporta hallazgos al implementador.
- **Entregables Verificables**: Todo cambio debe estar asociado a identificadores de requisitos (REQ-*), reglas de negocio (RN-*) y contar con pruebas automatizadas o criterios de aceptación comprobables.
- **Preservación Documental**: La carpeta `migration-audit/` contiene la auditoría original de referencia y no debe modificarse. Los entregables derivados se ubican en `docs/`.
