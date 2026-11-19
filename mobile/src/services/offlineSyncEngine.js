/**
 * Motor de Sincronización Offline e Idempotencia para Clientes Finanzas MX
 * Compatible con React Native (expo-sqlite) y ejecutable bajo Node.js para testing.
 */

const crypto = require('crypto');

// Utilidad de cálculo de centavos exactos para evitar flotantes binarios IEEE-754
function toCents(decimalStr) {
  const parts = decimalStr.trim().split('.');
  const whole = BigInt(parts[0]);
  const fraction = parts.length > 1 ? parts[1].padEnd(2, '0').slice(0, 2) : '00';
  return whole * 100n + BigInt(fraction);
}

function fromCents(cents) {
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const fracStr = frac.toString().padStart(2, '0');
  return (isNegative ? '-' : '') + whole.toString() + '.' + fracStr;
}

class OfflineSyncEngine {
  constructor(initialData = null) {
    this.accounts = new Map();
    this.creditCards = new Map();
    this.transactions = new Map();
    this.mutationQueue = [];

    if (initialData) {
      this.loadSnapshot(initialData);
    }
  }

  loadSnapshot(snapshot) {
    if (snapshot.accounts) {
      snapshot.accounts.forEach(acc => this.accounts.set(acc.id, { ...acc }));
    }
    if (snapshot.creditCards) {
      snapshot.creditCards.forEach(crd => this.creditCards.set(crd.id, { ...crd }));
    }
    if (snapshot.transactions) {
      snapshot.transactions.forEach(tx => this.transactions.set(tx.id, { ...tx }));
    }
    if (snapshot.mutationQueue) {
      this.mutationQueue = [...snapshot.mutationQueue];
    }
  }

  exportSnapshot() {
    return {
      accounts: Array.from(this.accounts.values()),
      creditCards: Array.from(this.creditCards.values()),
      transactions: Array.from(this.transactions.values()),
      mutationQueue: [...this.mutationQueue]
    };
  }

  /**
   * Registra un gasto en modo desconectado (Offline Pleno)
   */
  createOfflineExpense(userId, payload) {
    const clientTxId = payload.clientTxId || `tx_loc_${crypto.randomUUID()}`;
    const idempotencyKey = crypto.randomUUID();
    const amountCents = toCents(payload.amount);

    if (amountCents <= 0n) {
      throw new Error("El importe debe ser estrictamente mayor a cero");
    }

    let updatedAccountBalance = null;
    let updatedCardDebt = null;
    let updatedAvailableCredit = null;

    const method = payload.paymentMethod.toLowerCase();

    if (method === 'debito' || method === 'efectivo') {
      const account = this.accounts.get(payload.accountId);
      if (!account) {
        throw new Error(`Cuenta bancaria no encontrada en almacenamiento local: ${payload.accountId}`);
      }
      const currentCents = toCents(account.currentBalance);
      const newCents = currentCents - amountCents;
      account.currentBalance = fromCents(newCents);
      updatedAccountBalance = account.currentBalance;

    } else if (method === 'tarjeta_credito') {
      const card = this.creditCards.get(payload.cardId);
      if (!card) {
        throw new Error(`Tarjeta de crédito no encontrada en almacenamiento local: ${payload.cardId}`);
      }
      const limitCents = toCents(card.creditLimit);
      const debtCents = toCents(card.currentBalance);
      const availableCents = limitCents - debtCents;

      if (amountCents > availableCents) {
        throw new Error(`Crédito insuficiente en tarjeta local. Disponible: ${fromCents(availableCents)}, Solicitado: ${payload.amount}`);
      }

      const newDebtCents = debtCents + amountCents;
      card.currentBalance = fromCents(newDebtCents);
      updatedCardDebt = card.currentBalance;
      updatedAvailableCredit = fromCents(limitCents - newDebtCents);
    } else {
      throw new Error(`Método de pago no soportado: ${payload.paymentMethod}`);
    }

    // Persistir transacción local con estado 'pending'
    const localTx = {
      id: clientTxId,
      clientTxId: clientTxId,
      userId: userId,
      accountId: payload.accountId || null,
      cardId: payload.cardId || null,
      categoryId: payload.categoryId || null,
      type: 'expense',
      amount: payload.amount,
      description: payload.description,
      merchant: payload.merchant || '',
      paymentMethod: method,
      date: payload.date,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.transactions.set(clientTxId, localTx);

    // Encolar mutación en cola persistente
    const mutation = {
      mutationId: crypto.randomUUID(),
      idempotencyKey: idempotencyKey,
      entityName: 'transaction',
      operationType: 'CREATE',
      payload: { ...payload, clientTxId },
      retryCount: 0,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.mutationQueue.push(mutation);

    return {
      localTransaction: localTx,
      updatedAccountBalance,
      updatedCardDebt,
      updatedAvailableCredit,
      isSynced: false,
      pendingQueueSize: this.mutationQueue.length
    };
  }

  /**
   * Sincroniza la cola local contra el backend (Simulado o HTTP real)
   */
  async syncQueue(apiDispatcher) {
    const results = [];
    const pending = [...this.mutationQueue];

    for (const mutation of pending) {
      try {
        const response = await apiDispatcher(mutation);

        if (response && response.status === 'completed') {
          // Reconciliación: actualizar el ID local por el ID canónico de servidor
          const oldTx = this.transactions.get(mutation.payload.clientTxId);
          if (oldTx) {
            this.transactions.delete(oldTx.id);
            oldTx.id = response.serverTxId || response.id;
            oldTx.status = 'synchronized';
            this.transactions.set(oldTx.id, oldTx);
          }

          // Remover mutación completada de la cola
          const index = this.mutationQueue.findIndex(m => m.mutationId === mutation.mutationId);
          if (index !== -1) {
            this.mutationQueue.splice(index, 1);
          }

          results.push({ mutationId: mutation.mutationId, success: true, serverTxId: oldTx ? oldTx.id : null });
        }
      } catch (err) {
        mutation.retryCount += 1;
        mutation.status = 'failed';
        results.push({ mutationId: mutation.mutationId, success: false, error: err.message });
      }
    }

    return {
      totalProcessed: pending.length,
      remainingInQueue: this.mutationQueue.length,
      results
    };
  }
}

module.exports = {
  OfflineSyncEngine,
  toCents,
  fromCents
};
