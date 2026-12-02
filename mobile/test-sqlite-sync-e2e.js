/**
 * Prueba End-to-End Real de Persistencia SQLite en Disco + Sincronización HTTP contra Spring Boot
 * Verifica:
 * 1. Persistencia real en archivo `.sqlite` (cierre y reapertura simulando reinicio de app).
 * 2. 10 transacciones offline + mutación inválida en cola SQLite persistente.
 * 3. Sincronización real contra backend Spring Boot (/sync/batch + /sync/pull).
 * 4. Estados 'synchronized', 'rejected' y 'conflict' (REQUIRES_RESOLUTION P-11).
 * 5. Aislamiento por usuario al cambiar de cuenta (retención si hay cola pendiente vs purge confirmado).
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { SqliteOfflineStore } = require('./src/storage/sqliteStore');
const { MobileApiClient } = require('./src/api/client');

const API_URL = process.env.FINANZAS_API_URL || 'http://127.0.0.1:18080/api/v1';

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finanzas-mx-sqlite-'));
  const dbPath = path.join(tmpDir, 'finanzas_mx_test.sqlite');
  console.log(`[SQLite E2E] Usando base SQLite en disco: ${dbPath}`);
  console.log(`[SQLite E2E] Conectando a backend real: ${API_URL}`);

  const client = new MobileApiClient(API_URL, 'node_sqlite_e2e');
  const emailA = `sqlite_e2e_${Date.now()}@finanzasmx.test`;
  const regA = await client.register('SQLite User A', emailA, 'Password123!', 'MXN');
  const userA = regA.user.id;

  const accRes = await client.request('/accounts', {
    method: 'POST',
    body: { name: 'Débito SQLite', account_type: 'debito', initial_balance: '5000.00' },
  });
  const accId = accRes.id;

  // 1. Primer arranque: descargar estado inicial a SQLite y registrar 10 gastos offline
  let store = SqliteOfflineStore.forNodeFile(dbPath);
  await store.init();
  await store.switchUser(userA);
  const initialPull = await client.syncPull();
  await store.savePullSnapshot(userA, initialPull);

  const localAccounts = await store.getAccounts(userA);
  assert.strictEqual(localAccounts.length, 1);
  assert.strictEqual(localAccounts[0].current_balance, '5000.00');

  for (let i = 0; i < 10; i++) {
    await store.createOfflineExpense(userA, {
      account_id: accId,
      amount: '50.00',
      description: `Offline SQLite #${i + 1}`,
      payment_method: 'debito',
      date: '2026-12-01',
    });
  }

  // Encolar manualmente una mutación inválida para verificar estado 'rejected'
  await store.adapter.run(
    `INSERT INTO mutation_queue(mutation_id, user_id, entity_name, operation_type, idempotency_key, client_timestamp, payload_json, status, retry_count, created_at)
     VALUES(?, ?, 'transaction', 'CREATE', ?, ?, ?, 'pending', 0, ?)`,
    [
      crypto.randomUUID(),
      userA,
      crypto.randomUUID(),
      new Date().toISOString(),
      JSON.stringify({
        client_tx_id: 'tx_bad_sqlite',
        account_id: accId,
        amount: '0.00',
        description: 'Inválida',
        payment_method: 'debito',
        date: '2026-12-01',
      }),
      new Date().toISOString(),
    ]
  );

  // Cerrar SQLite completamente simulando cierre de app
  await store.close();
  assert(fs.existsSync(dbPath), 'El archivo .sqlite debe existir en disco');

  // 2. Reabrir SQLite desde disco: verificar que los 11 ítems pendientes y saldo optimista sobrevivieron
  store = SqliteOfflineStore.forNodeFile(dbPath);
  await store.init();
  const pendingBeforeSync = await store.getQueue(userA, 'pending');
  assert.strictEqual(pendingBeforeSync.length, 11, 'La cola debe sobrevivir en SQLite tras cierre/reapertura');
  const reopenedAccs = await store.getAccounts(userA);
  assert.strictEqual(reopenedAccs[0].current_balance, '4500.00');

  // 3. Sincronizar contra Spring Boot real
  const syncSummary = await store.syncWithServer(userA, client);
  assert.strictEqual(syncSummary.remainingPending, 0);
  const syncedQueue = await store.getQueue(userA, 'synchronized');
  const rejectedQueue = await store.getQueue(userA, 'rejected');
  assert.strictEqual(syncedQueue.length, 10, '10 mutaciones válidas deben pasar a synchronized');
  assert.strictEqual(rejectedQueue.length, 1, '1 mutación inválida debe quedar en rejected');

  // Saldo autoritativo del servidor sincronizado en SQLite debe ser 5000.00 - 10 * 50.00 = 4500.00
  const postSyncAccs = await store.getAccounts(userA);
  assert.strictEqual(postSyncAccs[0].current_balance, '4500.00');

  // 4. Probar estado 'conflict' (REQUIRES_RESOLUTION)
  const targetTxId = syncedQueue[0].canonical_id;
  await client.syncBatch([
    {
      mutation_id: crypto.randomUUID(),
      entity_name: 'transaction',
      operation_type: 'UPDATE',
      entity_id: targetTxId,
      base_version: 1,
      idempotency_key: crypto.randomUUID(),
      payload: { description: 'Actualizado por otro dispositivo' },
    },
  ]);

  await store.adapter.run(
    `INSERT INTO mutation_queue(mutation_id, user_id, entity_name, operation_type, entity_id, base_version, idempotency_key, client_timestamp, payload_json, status, retry_count, created_at)
     VALUES(?, ?, 'transaction', 'UPDATE', ?, 1, ?, ?, ?, 'pending', 0, ?)`,
    [
      crypto.randomUUID(),
      userA,
      targetTxId,
      crypto.randomUUID(),
      new Date().toISOString(),
      JSON.stringify({ description: 'Edición local obsoleta' }),
      new Date().toISOString(),
    ]
  );

  await store.syncWithServer(userA, client);
  const conflictQueue = await store.getQueue(userA, 'conflict');
  assert.strictEqual(conflictQueue.length, 1, 'Debe registrar estado conflict al ocurrir REQUIRES_RESOLUTION');
  const serverState = JSON.parse(conflictQueue[0].server_state_json);
  assert.strictEqual(serverState.description, 'Actualizado por otro dispositivo');

  // 5. Aislamiento por usuario: cambiar a User B sin confirmar -> bloqueado por mutación en conflicto pendiente
  const blockedSwitch = await store.switchUser('usr_other_b', { forcePurge: false });
  assert.strictEqual(blockedSwitch.switched, false);
  assert.strictEqual(blockedSwitch.requiresConfirmation, true);
  assert.strictEqual(blockedSwitch.pendingCount, 1);

  // Confirmar cambio con forcePurge -> datos de User A limpiados totalmente
  const forcedSwitch = await store.switchUser('usr_other_b', { forcePurge: true });
  assert.strictEqual(forcedSwitch.switched, true);
  assert.strictEqual((await store.getAccounts(userA)).length, 0);
  assert.strictEqual((await store.getTransactions(userA)).length, 0);
  assert.strictEqual((await store.getQueue(userA)).length, 0);

  await store.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('ALL_SQLITE_E2E_SYNC_TESTS_PASSED (10/10 synced, 1 rejected, 1 conflict, user isolation verified)');
}

main().catch((err) => {
  console.error('SQLite E2E failed:', err);
  process.exit(1);
});
