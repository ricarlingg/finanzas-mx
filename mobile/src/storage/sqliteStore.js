/**
 * Capa de Persistencia SQLite Real para Finanzas MX (Móvil / Node E2E)
 * - En React Native / Expo: usa `expo-sqlite` (openDatabaseAsync).
 * - En Node.js (pruebas de integración y persistencia en disco): usa `sql.js` sobre archivo `.sqlite` real.
 * Cero aritmética flotante binaria: usa exclusivamente `src/utils/money.js` (BigInt).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { toCents, fromCents, LOW_BALANCE_THRESHOLD_CENTS } = require('../utils/money');

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  current_balance TEXT NOT NULL,
  status TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS credit_cards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  bank TEXT NOT NULL,
  name TEXT NOT NULL,
  last_four TEXT NOT NULL,
  credit_limit TEXT NOT NULL,
  current_balance TEXT NOT NULL,
  available_credit TEXT NOT NULL,
  cut_day INTEGER NOT NULL,
  status TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  client_tx_id TEXT,
  user_id TEXT NOT NULL,
  account_id TEXT,
  card_id TEXT,
  category_id TEXT,
  type TEXT NOT NULL,
  amount TEXT NOT NULL,
  description TEXT NOT NULL,
  merchant TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS mutation_queue (
  mutation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  entity_name TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  entity_id TEXT,
  base_version INTEGER,
  idempotency_key TEXT NOT NULL,
  client_timestamp TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL,
  canonical_id TEXT,
  server_version INTEGER,
  error_detail TEXT,
  server_state_json TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_mq_user_status ON mutation_queue(user_id, status);
`;

class SqlJsAdapter {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
  }

  async open() {
    if (this.db) return;
    const initSqlJs = require('sql.js');
    const SQL = await initSqlJs();
    if (this.dbPath && fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }
    this.db.run(SCHEMA_SQL);
    this._persist();
  }

  _persist() {
    if (!this.dbPath || !this.db) return;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  async exec(sql) {
    this.db.run(sql);
    this._persist();
  }

  async run(sql, params = []) {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    while (stmt.step()) {
      // consume
    }
    stmt.free();
    this._persist();
  }

  async all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  async get(sql, params = []) {
    const rows = await this.all(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async close() {
    if (this.db) {
      this._persist();
      this.db.close();
      this.db = null;
    }
  }
}

class ExpoSqliteAdapter {
  constructor(dbName = 'finanzas_mx.db') {
    this.dbName = dbName;
    this.db = null;
  }

  async open() {
    if (this.db) return;
    // Carga dinámica para que Node.js no falle si expo-sqlite no está en runtime Node
    const ExpoSQLite = require('expo-sqlite');
    this.db = await ExpoSQLite.openDatabaseAsync(this.dbName);
    await this.db.execAsync(SCHEMA_SQL);
  }

  async exec(sql) {
    await this.db.execAsync(sql);
  }

  async run(sql, params = []) {
    await this.db.runAsync(sql, params);
  }

  async all(sql, params = []) {
    return this.db.getAllAsync(sql, params);
  }

  async get(sql, params = []) {
    return this.db.getFirstAsync(sql, params);
  }

  async close() {
    if (this.db && typeof this.db.closeAsync === 'function') {
      await this.db.closeAsync();
      this.db = null;
    }
  }
}

class SqliteOfflineStore {
  constructor(adapter) {
    this.adapter = adapter;
  }

  static forNodeFile(dbPath) {
    return new SqliteOfflineStore(new SqlJsAdapter(dbPath));
  }

  static forExpo(dbName = 'finanzas_mx.db') {
    return new SqliteOfflineStore(new ExpoSqliteAdapter(dbName));
  }

  async init() {
    await this.adapter.open();
  }

  async close() {
    await this.adapter.close();
  }

  async getMeta(key) {
    const row = await this.adapter.get('SELECT value FROM sync_meta WHERE key = ?', [key]);
    return row ? row.value : null;
  }

  async setMeta(key, value) {
    await this.adapter.run(
      'INSERT INTO sync_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, String(value)]
    );
  }

  async clearUserData(userId) {
    await this.adapter.run('DELETE FROM accounts WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM credit_cards WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM categories WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM transactions WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM mutation_queue WHERE user_id = ?', [userId]);
    await this.adapter.run('DELETE FROM sync_meta WHERE key = ?', [`last_sync_${userId}`]);
  }

  async switchUser(newUserId, { forcePurge = false } = {}) {
    const activeUser = await this.getMeta('active_user_id');
    if (activeUser && activeUser !== newUserId) {
      const pendingRows = await this.adapter.all(
        "SELECT mutation_id FROM mutation_queue WHERE user_id = ? AND status IN ('pending', 'conflict')",
        [activeUser]
      );
      if (pendingRows.length > 0 && !forcePurge) {
        return {
          switched: false,
          requiresConfirmation: true,
          pendingCount: pendingRows.length,
          previousUserId: activeUser,
        };
      }
      await this.clearUserData(activeUser);
    }
    await this.setMeta('active_user_id', newUserId);
    return { switched: true, requiresConfirmation: false, pendingCount: 0 };
  }

  async savePullSnapshot(userId, pullData) {
    if (pullData.accounts) {
      for (const acc of pullData.accounts) {
        await this.adapter.run(
          `INSERT INTO accounts(id, user_id, name, account_type, current_balance, status, version, updated_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, account_type=excluded.account_type,
             current_balance=excluded.current_balance, status=excluded.status,
             version=excluded.version, updated_at=excluded.updated_at`,
          [acc.id, userId, acc.name, acc.account_type, acc.current_balance, acc.status, acc.version || 1, acc.updated_at || null]
        );
      }
    }

    if (pullData.cards) {
      for (const c of pullData.cards) {
        await this.adapter.run(
          `INSERT INTO credit_cards(id, user_id, bank, name, last_four, credit_limit, current_balance, available_credit, cut_day, status, version, updated_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             bank=excluded.bank, name=excluded.name, last_four=excluded.last_four,
             credit_limit=excluded.credit_limit, current_balance=excluded.current_balance,
             available_credit=excluded.available_credit, cut_day=excluded.cut_day,
             status=excluded.status, version=excluded.version, updated_at=excluded.updated_at`,
          [c.id, userId, c.bank, c.name, c.last_four || '', c.credit_limit, c.current_balance, c.available_credit, c.cut_day, c.status, c.version || 1, c.updated_at || null]
        );
      }
    }

    if (pullData.categories) {
      for (const cat of pullData.categories) {
        await this.adapter.run(
          `INSERT INTO categories(id, user_id, name, type, icon, color, version, updated_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, type=excluded.type, icon=excluded.icon,
             color=excluded.color, version=excluded.version, updated_at=excluded.updated_at`,
          [cat.id, userId, cat.name, cat.type, cat.icon || 'tag', cat.color || '#10b981', cat.version || 1, cat.updated_at || null]
        );
      }
    }

    if (pullData.transactions) {
      for (const tx of pullData.transactions) {
        await this.adapter.run(
          `INSERT INTO transactions(id, client_tx_id, user_id, account_id, card_id, category_id, type, amount, description, merchant, payment_method, date, status, version, updated_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             account_id=excluded.account_id, card_id=excluded.card_id, category_id=excluded.category_id,
             amount=excluded.amount, description=excluded.description, merchant=excluded.merchant,
             payment_method=excluded.payment_method, date=excluded.date, status='synchronized',
             version=excluded.version, updated_at=excluded.updated_at`,
          [tx.id, null, userId, tx.account_id || null, tx.card_id || null, tx.category_id || null, tx.type, tx.amount, tx.description, tx.merchant || '', tx.payment_method, tx.date, 'synchronized', tx.version || 1, tx.updated_at || null]
        );
      }
    }

    if (pullData.tombstones) {
      for (const t of pullData.tombstones) {
        if (t.entity_name === 'account') await this.adapter.run('DELETE FROM accounts WHERE id = ? AND user_id = ?', [t.id, userId]);
        else if (t.entity_name === 'credit_card') await this.adapter.run('DELETE FROM credit_cards WHERE id = ? AND user_id = ?', [t.id, userId]);
        else if (t.entity_name === 'category') await this.adapter.run('DELETE FROM categories WHERE id = ? AND user_id = ?', [t.id, userId]);
        else if (t.entity_name === 'transaction') await this.adapter.run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [t.id, userId]);
      }
    }

    if (pullData.server_timestamp) {
      await this.setMeta(`last_sync_${userId}`, pullData.server_timestamp);
    }
  }

  async createOfflineExpense(userId, payload) {
    const clientTxId = payload.client_tx_id || `tx_loc_${crypto.randomUUID()}`;
    const idempotencyKey = payload.idempotency_key || crypto.randomUUID();
    const mutationId = crypto.randomUUID();
    const amountCents = toCents(payload.amount);
    if (amountCents <= 0n) {
      throw new Error('El importe debe ser estrictamente mayor a cero');
    }

    const method = payload.payment_method.toLowerCase();
    let updatedAccountBalance = null;
    let updatedCardDebt = null;
    let updatedAvailableCredit = null;
    let lowBalanceAlert = false;

    if (method === 'debito' || method === 'efectivo') {
      const account = await this.adapter.get(
        'SELECT * FROM accounts WHERE id = ? AND user_id = ?',
        [payload.account_id, userId]
      );
      if (!account) {
        throw new Error(`Cuenta no encontrada en SQLite local: ${payload.account_id}`);
      }
      const newCents = toCents(account.current_balance) - amountCents;
      updatedAccountBalance = fromCents(newCents);
      lowBalanceAlert = newCents < LOW_BALANCE_THRESHOLD_CENTS;
      await this.adapter.run('UPDATE accounts SET current_balance = ? WHERE id = ? AND user_id = ?', [
        updatedAccountBalance,
        account.id,
        userId,
      ]);
    } else if (method === 'tarjeta_credito') {
      const card = await this.adapter.get(
        'SELECT * FROM credit_cards WHERE id = ? AND user_id = ?',
        [payload.card_id, userId]
      );
      if (!card) {
        throw new Error(`Tarjeta no encontrada en SQLite local: ${payload.card_id}`);
      }
      const limitCents = toCents(card.credit_limit);
      const debtCents = toCents(card.current_balance);
      const availableCents = limitCents - debtCents;
      if (amountCents > availableCents) {
        throw new Error(`Crédito insuficiente local. Disponible: ${fromCents(availableCents)}`);
      }
      const newDebtCents = debtCents + amountCents;
      updatedCardDebt = fromCents(newDebtCents);
      updatedAvailableCredit = fromCents(limitCents - newDebtCents);
      await this.adapter.run(
        'UPDATE credit_cards SET current_balance = ?, available_credit = ? WHERE id = ? AND user_id = ?',
        [updatedCardDebt, updatedAvailableCredit, card.id, userId]
      );
    } else {
      throw new Error(`Método de pago no soportado: ${payload.payment_method}`);
    }

    const nowIso = new Date().toISOString();
    await this.adapter.run(
      `INSERT INTO transactions(id, client_tx_id, user_id, account_id, card_id, category_id, type, amount, description, merchant, payment_method, date, status, version, updated_at)
       VALUES(?, ?, ?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?, 'pending', 1, ?)`,
      [
        clientTxId,
        clientTxId,
        userId,
        payload.account_id || null,
        payload.card_id || null,
        payload.category_id || null,
        payload.amount,
        payload.description,
        payload.merchant || '',
        method,
        payload.date,
        nowIso,
      ]
    );

    const normalizedPayload = { ...payload, client_tx_id: clientTxId };
    await this.adapter.run(
      `INSERT INTO mutation_queue(mutation_id, user_id, entity_name, operation_type, entity_id, base_version, idempotency_key, client_timestamp, payload_json, status, retry_count, created_at)
       VALUES(?, ?, 'transaction', 'CREATE', NULL, NULL, ?, ?, ?, 'pending', 0, ?)`,
      [mutationId, userId, idempotencyKey, nowIso, JSON.stringify(normalizedPayload), nowIso]
    );

    return {
      client_tx_id: clientTxId,
      mutation_id: mutationId,
      idempotency_key: idempotencyKey,
      updated_account_balance: updatedAccountBalance,
      updated_card_debt: updatedCardDebt,
      updated_available_credit: updatedAvailableCredit,
      low_balance_alert: lowBalanceAlert,
      status: 'pending',
    };
  }

  async getAccounts(userId) {
    return this.adapter.all('SELECT * FROM accounts WHERE user_id = ? ORDER BY name ASC', [userId]);
  }

  async getCards(userId) {
    return this.adapter.all('SELECT * FROM credit_cards WHERE user_id = ? ORDER BY name ASC', [userId]);
  }

  async getTransactions(userId) {
    return this.adapter.all('SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, updated_at DESC', [userId]);
  }

  async getQueue(userId, statusFilter = null) {
    if (statusFilter) {
      return this.adapter.all(
        'SELECT * FROM mutation_queue WHERE user_id = ? AND status = ? ORDER BY created_at ASC',
        [userId, statusFilter]
      );
    }
    return this.adapter.all('SELECT * FROM mutation_queue WHERE user_id = ? ORDER BY created_at ASC', [userId]);
  }

  async syncWithServer(userId, apiClient, clientId = 'mobile_sqlite_client') {
    const pending = await this.getQueue(userId, 'pending');
    let batchResponse = null;

    if (pending.length > 0) {
      const mutations = pending.slice(0, 100).map((m) => ({
        mutation_id: m.mutation_id,
        entity_name: m.entity_name,
        operation_type: m.operation_type,
        entity_id: m.entity_id || null,
        base_version: m.base_version !== null && m.base_version !== undefined ? Number(m.base_version) : null,
        client_timestamp: m.client_timestamp,
        idempotency_key: m.idempotency_key,
        payload: JSON.parse(m.payload_json),
      }));

      batchResponse = await apiClient.syncBatch(mutations, clientId);

      for (const res of batchResponse.results || []) {
        if (res.status === 'APPLIED' || res.status === 'IDEMPOTENT_REPLAY') {
          await this.adapter.run(
            "UPDATE mutation_queue SET status = 'synchronized', canonical_id = ?, server_version = ?, error_detail = NULL WHERE mutation_id = ?",
            [res.canonical_id || null, res.server_version || 1, res.mutation_id]
          );
          if (res.temporary_id && res.canonical_id) {
            await this.adapter.run(
              "UPDATE transactions SET id = ?, status = 'synchronized', version = ? WHERE id = ? AND user_id = ?",
              [res.canonical_id, res.server_version || 1, res.temporary_id, userId]
            );
          }
        } else if (res.status === 'REQUIRES_RESOLUTION') {
          await this.adapter.run(
            "UPDATE mutation_queue SET status = 'conflict', canonical_id = ?, server_version = ?, error_detail = ?, server_state_json = ? WHERE mutation_id = ?",
            [
              res.canonical_id || null,
              res.server_version || null,
              res.error_detail || 'Conflicto de versión',
              res.server_state ? JSON.stringify(res.server_state) : null,
              res.mutation_id,
            ]
          );
        } else if (res.status === 'REJECTED') {
          await this.adapter.run(
            "UPDATE mutation_queue SET status = 'rejected', error_detail = ?, retry_count = retry_count + 1 WHERE mutation_id = ?",
            [res.error_detail || 'Rechazada por el servidor', res.mutation_id]
          );
        }
      }
    }

    const lastSync = await this.getMeta(`last_sync_${userId}`);
    const pullData = await apiClient.syncPull(lastSync);
    await this.savePullSnapshot(userId, pullData);

    return {
      batchResponse,
      pullData,
      remainingPending: (await this.getQueue(userId, 'pending')).length,
    };
  }
}

module.exports = {
  SqliteOfflineStore,
  SqlJsAdapter,
  ExpoSqliteAdapter,
  SCHEMA_SQL,
};
