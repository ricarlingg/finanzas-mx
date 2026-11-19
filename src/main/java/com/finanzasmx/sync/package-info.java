/**
 * Módulo de Sincronización Offline/Online e Idempotencia.
 * 
 * Implementa el protocolo de sincronización bidireccional, procesamiento por lotes
 * de mutaciones locales con Idempotency-Key (UUIDv4), resolución determinista de conflictos
 * y preservación de registros de idempotencia por 24 horas.
 */
package com.finanzasmx.sync;
