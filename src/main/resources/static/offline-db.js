/**
 * Almacenamiento Offline IndexedDB para Web SPA Finanzas MX (REM-08 / REM-09)
 * Soporta persistencia tras recarga sin red, aislamiento por usuario y cola de mutaciones.
 */
(function (globalScope) {
  const DB_NAME = 'finanzas_mx_offline_db';
  const DB_VERSION = 1;
  const STORES = ['meta', 'accounts', 'cards', 'categories', 'transactions', 'mutation_queue'];

  function openOfflineDb() {
    return new Promise((resolve, reject) => {
      if (!globalScope.indexedDB) {
        reject(new Error('IndexedDB no disponible en este navegador'));
        return;
      }
      const req = globalScope.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('accounts')) {
          const s = db.createObjectStore('accounts', { keyPath: 'id' });
          s.createIndex('user_id', 'user_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('cards')) {
          const s = db.createObjectStore('cards', { keyPath: 'id' });
          s.createIndex('user_id', 'user_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('categories')) {
          const s = db.createObjectStore('categories', { keyPath: 'id' });
          s.createIndex('user_id', 'user_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('transactions')) {
          const s = db.createObjectStore('transactions', { keyPath: 'id' });
          s.createIndex('user_id', 'user_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('mutation_queue')) {
          const s = db.createObjectStore('mutation_queue', { keyPath: 'mutation_id' });
          s.createIndex('user_id', 'user_id', { unique: false });
          s.createIndex('status', 'status', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(storeName, mode, callback) {
    const db = await openOfflineDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = callback(store);
      tx.oncomplete = () => resolve(result._value !== undefined ? result._value : result.result);
      tx.onerror = () => reject(tx.error);
      if (result && typeof result === 'object' && 'onsuccess' in result) {
        result.onsuccess = () => {
          result._value = result.result;
        };
      }
    });
  }

  async function getAllByUser(storeName, userId) {
    const db = await openOfflineDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const idx = store.index('user_id');
      const req = idx.getAll(userId);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function putRecords(storeName, records) {
    if (!records || records.length === 0) return;
    const db = await openOfflineDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      records.forEach((rec) => store.put(rec));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function deleteRecord(storeName, key) {
    const db = await openOfflineDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearUserData(userId) {
    for (const storeName of ['accounts', 'cards', 'categories', 'transactions', 'mutation_queue']) {
      const rows = await getAllByUser(storeName, userId);
      const keyName = storeName === 'mutation_queue' ? 'mutation_id' : 'id';
      for (const row of rows) {
        await deleteRecord(storeName, row[keyName]);
      }
    }
    await deleteRecord('meta', `last_sync_${userId}`);
  }

  async function clearAllStores() {
    const db = await openOfflineDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES, 'readwrite');
      STORES.forEach((name) => tx.objectStore(name).clear());
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getMeta(key) {
    const row = await withStore('meta', 'readonly', (s) => s.get(key));
    return row ? row.value : null;
  }

  async function setMeta(key, value) {
    await putRecords('meta', [{ key, value }]);
  }

  async function ensureActiveUserIsolation(newUserId) {
    const prevUserId = await getMeta('active_user_id');
    if (prevUserId && prevUserId !== newUserId) {
      const prevQueue = await getAllByUser('mutation_queue', prevUserId);
      const pending = prevQueue.filter((m) => m.status === 'pending' || m.status === 'conflict');
      if (pending.length > 0) {
        return {
          switched: false,
          requiresConfirmation: true,
          pendingCount: pending.length,
          previousUserId: prevUserId,
        };
      }
      await clearUserData(prevUserId);
    }
    await setMeta('active_user_id', newUserId);
    return { switched: true, requiresConfirmation: false, pendingCount: 0 };
  }

  async function forceSwitchUser(newUserId) {
    const prevUserId = await getMeta('active_user_id');
    if (prevUserId && prevUserId !== newUserId) {
      await clearUserData(prevUserId);
    }
    await setMeta('active_user_id', newUserId);
  }

  async function enqueueMutation(userId, mutation) {
    const record = {
      mutation_id: mutation.mutation_id || crypto.randomUUID(),
      user_id: userId,
      entity_name: mutation.entity_name,
      operation_type: mutation.operation_type,
      entity_id: mutation.entity_id || null,
      base_version: mutation.base_version ?? null,
      idempotency_key: mutation.idempotency_key || crypto.randomUUID(),
      client_timestamp: mutation.client_timestamp || new Date().toISOString(),
      payload: mutation.payload,
      status: 'pending',
      error_detail: null,
      server_state: null,
      created_at: new Date().toISOString(),
    };
    await putRecords('mutation_queue', [record]);
    return record;
  }

  async function applyPullDelta(userId, pullData) {
    if (pullData.accounts) {
      await putRecords('accounts', pullData.accounts.map((a) => ({ ...a, user_id: userId })));
    }
    if (pullData.cards) {
      await putRecords('cards', pullData.cards.map((c) => ({ ...c, user_id: userId })));
    }
    if (pullData.categories) {
      await putRecords('categories', pullData.categories.map((cat) => ({ ...cat, user_id: userId })));
    }
    if (pullData.transactions) {
      await putRecords('transactions', pullData.transactions.map((t) => ({ ...t, user_id: userId })));
    }
    if (pullData.tombstones) {
      for (const tomb of pullData.tombstones) {
        if (tomb.entity_name === 'account') await deleteRecord('accounts', tomb.id);
        else if (tomb.entity_name === 'credit_card') await deleteRecord('cards', tomb.id);
        else if (tomb.entity_name === 'category') await deleteRecord('categories', tomb.id);
        else if (tomb.entity_name === 'transaction') await deleteRecord('transactions', tomb.id);
      }
    }
    if (pullData.server_timestamp) {
      await setMeta(`last_sync_${userId}`, pullData.server_timestamp);
    }
  }

  async function getPendingQueue(userId) {
    const all = await getAllByUser('mutation_queue', userId);
    return all.filter((m) => m.status === 'pending' || m.status === 'conflict');
  }

  async function getSnapshot(userId) {
    const [accounts, cards, categories, transactions, queue, lastSync] = await Promise.all([
      getAllByUser('accounts', userId),
      getAllByUser('cards', userId),
      getAllByUser('categories', userId),
      getAllByUser('transactions', userId),
      getAllByUser('mutation_queue', userId),
      getMeta(`last_sync_${userId}`),
    ]);
    return { accounts, cards, categories, transactions, mutation_queue: queue, last_sync: lastSync };
  }

  globalScope.FinanzasOfflineDB = {
    openOfflineDb,
    getAllByUser,
    putRecords,
    deleteRecord,
    clearUserData,
    clearAllStores,
    getMeta,
    setMeta,
    ensureActiveUserIsolation,
    forceSwitchUser,
    enqueueMutation,
    applyPullDelta,
    getPendingQueue,
    getSnapshot,
  };
})(typeof window !== 'undefined' ? window : globalThis);
