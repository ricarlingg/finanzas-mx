/**
 * Test Harness Automatizado para Validación de Offline/Online y Motor de Sincronización
 * Finanzas MX - Fase 3 (Prueba Vertical Slice)
 */

const assert = require('assert');
const { OfflineSyncEngine, toCents, fromCents } = require('./src/services/offlineSyncEngine');

console.log("================================================================================");
console.log("INICIANDO TEST HARNESS DE SINCRONIZACIÓN OFFLINE/ONLINE - FINANZAS MX (FASE 3)");
console.log("================================================================================\n");

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
    if (err.stack) {
      console.error(err.stack.split('\n').slice(1, 4).join('\n'));
    }
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
    if (err.stack) {
      console.error(err.stack.split('\n').slice(1, 4).join('\n'));
    }
  }
}

async function main() {
  // 1. Cero Flotantes Binarios: Validación de Aritmética de Centavos Exactos (RN-01)
  runTest("Aritmética Exacta: Conversión bidireccional y preservación de centavos sin IEEE-754", () => {
    assert.strictEqual(toCents("100.50"), 10050n);
    assert.strictEqual(toCents("0.01"), 1n);
    assert.strictEqual(toCents("1234567.89"), 123456789n);
    assert.strictEqual(toCents("0.00"), 0n);

    assert.strictEqual(fromCents(10050n), "100.50");
    assert.strictEqual(fromCents(1n), "0.01");
    assert.strictEqual(fromCents(123456789n), "1234567.89");
    assert.strictEqual(fromCents(0n), "0.00");

    // Operación matemática con centavos
    const a = toCents("0.10");
    const b = toCents("0.20");
    const sum = a + b;
    assert.strictEqual(fromCents(sum), "0.30"); // Evita el 0.30000000000000004 de JavaScript
  });

  // Datos base para pruebas
  const initialSnapshot = {
    accounts: [
      { id: "acc_bbva_1", name: "BBVA Nómina", type: "DEBIT", currentBalance: "15000.00", currency: "MXN" }
    ],
    creditCards: [
      { id: "crd_plat_1", name: "BBVA Platinum", creditLimit: "50000.00", currentBalance: "12000.00" }
    ],
    transactions: [],
    mutationQueue: []
  };

  // 2. Registro de Gasto con Débito en Offline Pleno (REQ-01 / RN-01)
  let engine = new OfflineSyncEngine(initialSnapshot);
  let localDebitTxId = null;

  runTest("Offline Débito: Deducción optimista inmediata en cuenta bancaria y encolamiento", () => {
    const res = engine.createOfflineExpense("usr_test_1", {
      amount: "1450.50",
      paymentMethod: "debito",
      accountId: "acc_bbva_1",
      categoryId: "cat_super",
      description: "Supermercado Semanal",
      date: "2026-11-19"
    });

    assert.strictEqual(res.isSynced, false);
    assert.strictEqual(res.pendingQueueSize, 1);
    assert.strictEqual(res.updatedAccountBalance, "13549.50"); // 15000.00 - 1450.50
    assert.strictEqual(engine.accounts.get("acc_bbva_1").currentBalance, "13549.50");
    
    localDebitTxId = res.localTransaction.id;
    assert.strictEqual(res.localTransaction.status, "pending");
    assert.strictEqual(engine.mutationQueue[0].payload.amount, "1450.50");
    assert.ok(engine.mutationQueue[0].idempotencyKey.length > 20, "Debe generar IdempotencyKey UUID");
  });

  // 3. Registro de Gasto con Tarjeta de Crédito en Offline Pleno (REQ-01 / RN-03)
  runTest("Offline Crédito: Aumento de deuda y reducción de crédito disponible sin alterar efectivo", () => {
    const res = engine.createOfflineExpense("usr_test_1", {
      amount: "3200.00",
      paymentMethod: "tarjeta_credito",
      cardId: "crd_plat_1",
      categoryId: "cat_electronica",
      description: "Monitor de Trabajo",
      date: "2026-11-19"
    });

    assert.strictEqual(res.isSynced, false);
    assert.strictEqual(res.pendingQueueSize, 2);
    // Deuda previa 12000.00 + 3200.00 = 15200.00
    assert.strictEqual(res.updatedCardDebt, "15200.00");
    // Disponible previo (50000 - 12000 = 38000) - 3200 = 34800.00
    assert.strictEqual(res.updatedAvailableCredit, "34800.00");
    // Cuenta bancaria intacta
    assert.strictEqual(engine.accounts.get("acc_bbva_1").currentBalance, "13549.50");
  });

  // 4. Validación de Límite de Crédito Excedido en Local
  runTest("Offline Crédito: Rechazo local ante sobregiro de límite de crédito", () => {
    assert.throws(() => {
      engine.createOfflineExpense("usr_test_1", {
        amount: "40000.00", // Disponible es 34800.00
        paymentMethod: "tarjeta_credito",
        cardId: "crd_plat_1",
        categoryId: "cat_lujo",
        description: "Compra fuera de límite",
        date: "2026-11-19"
      });
    }, /Crédito insuficiente en tarjeta local/);

    // Cola no debe haber aumentado
    assert.strictEqual(engine.mutationQueue.length, 2);
  });

  // 5. Simulación de Muerte de Proceso / Persistencia en Disco (Crash Resilience)
  let hydratedEngine = null;
  runTest("Resiliencia Local: Persistencia y rehidratación de snapshot preservando estado y cola", () => {
    const persistedSnapshot = engine.exportSnapshot();
    
    // Simular nueva instancia / apertura de la app tras crash o cierre
    hydratedEngine = new OfflineSyncEngine(persistedSnapshot);

    assert.strictEqual(hydratedEngine.accounts.get("acc_bbva_1").currentBalance, "13549.50");
    assert.strictEqual(hydratedEngine.creditCards.get("crd_plat_1").currentBalance, "15200.00");
    assert.strictEqual(hydratedEngine.transactions.size, 2);
    assert.strictEqual(hydratedEngine.mutationQueue.length, 2);
    assert.strictEqual(hydratedEngine.transactions.get(localDebitTxId).status, "pending");
  });

  // 6. Despacho de Sincronización Online y Reconciliación Canónica
  await runAsyncTest("Sincronización Online: Envío exitoso, reemplazo de ID cliente por ID servidor y vaciado de cola", async () => {
    let callCount = 0;
    const mockServerApi = async (mutation) => {
      callCount++;
      return {
        status: "completed",
        id: `srv_tx_${callCount}_uuid`,
        serverTxId: `srv_tx_${callCount}_uuid`,
        idempotencyKey: mutation.idempotencyKey,
        amount: mutation.payload.amount
      };
    };

    const syncReport = await hydratedEngine.syncQueue(mockServerApi);

    assert.strictEqual(syncReport.totalProcessed, 2);
    assert.strictEqual(syncReport.remainingInQueue, 0);
    assert.strictEqual(hydratedEngine.mutationQueue.length, 0);

    // Las transacciones locales deben haberse actualizado con el ID canónico de servidor
    const allTxs = Array.from(hydratedEngine.transactions.values());
    assert.strictEqual(allTxs.length, 2);
    assert.ok(allTxs.every(tx => tx.status === 'synchronized'));
    assert.ok(allTxs.some(tx => tx.id === 'srv_tx_1_uuid'));
    assert.ok(allTxs.some(tx => tx.id === 'srv_tx_2_uuid'));
  });

  // 7. Simulación de Falla de Red y Reintento Seguro con Idempotencia
  await runAsyncTest("Falla de Red y Reintento Idempotente: Cola retiene mutación fallida y se reintenta sin duplicados", async () => {
    const testEngine = new OfflineSyncEngine(initialSnapshot);
    testEngine.createOfflineExpense("usr_test_1", {
      amount: "250.00",
      paymentMethod: "debito",
      accountId: "acc_bbva_1",
      description: "Gasolina en carretera",
      date: "2026-11-19"
    });

    assert.strictEqual(testEngine.mutationQueue.length, 1);
    const originalKey = testEngine.mutationQueue[0].idempotencyKey;

    // Intento 1: Servidor cae con 503 / Timeout
    const failingApi = async () => {
      throw new Error("503 Service Unavailable / Network Timeout");
    };

    const failReport = await testEngine.syncQueue(failingApi);
    assert.strictEqual(failReport.remainingInQueue, 1);
    assert.strictEqual(testEngine.mutationQueue[0].retryCount, 1);
    assert.strictEqual(testEngine.mutationQueue[0].status, 'failed');

    // Intento 2: Red restaurada -> reenvío con EXACTAMENTE la misma Idempotency-Key
    let receivedKeyAtServer = null;
    const recoveredApi = async (mutation) => {
      receivedKeyAtServer = mutation.idempotencyKey;
      return {
        status: "completed",
        id: "srv_tx_gas_999",
        serverTxId: "srv_tx_gas_999"
      };
    };

    const successReport = await testEngine.syncQueue(recoveredApi);
    assert.strictEqual(successReport.remainingInQueue, 0);
    assert.strictEqual(receivedKeyAtServer, originalKey, "La clave de idempotencia debe conservarse intacta en el reintento");
    assert.strictEqual(testEngine.transactions.get("srv_tx_gas_999").status, 'synchronized');
  });

  console.log("\n================================================================================");
  console.log(`RESULTADO FINAL DE PRUEBAS CLIENTE OFFLINE/ONLINE: ${passedTests}/${totalTests} PASADAS`);
  console.log("================================================================================");

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error("Fallo inesperado en test harness:", err);
  process.exit(1);
});
