const assert = require('assert');
const { toCents, fromCents, addMoney, subMoney, isLowBalance } = require('./src/utils/money');
const { OfflineSyncEngine } = require('./src/services/offlineSyncEngine');

console.log('=== Pruebas de Regresión Monetaria (BigInt / Cero Flotantes) ===');

// 1. Casos positivos, cero y decimales cortos
assert.strictEqual(toCents('0'), 0n);
assert.strictEqual(toCents('0.00'), 0n);
assert.strictEqual(toCents('-0.00'), 0n);
assert.strictEqual(fromCents(0n), '0.00');
assert.strictEqual(toCents('100.5'), 10050n);
assert.strictEqual(toCents('1250.99'), 125099n);
assert.strictEqual(fromCents(125099n), '1250.99');

// 2. Casos críticos negativos (bug original de signo)
assert.strictEqual(toCents('-0.50'), -50n, 'Debe conservar signo negativo entre -1 y 0');
assert.strictEqual(fromCents(-50n), '-0.50');
assert.strictEqual(toCents('-1.50'), -150n, 'Debe restar centavos del entero negativo (-150n, no -50n)');
assert.strictEqual(fromCents(-150n), '-1.50');
assert.strictEqual(toCents('-0.01'), -1n);
assert.strictEqual(fromCents(-1n), '-0.01');
assert.strictEqual(subMoney('-1.25', '0.25'), '-1.50');
assert.strictEqual(addMoney('-1.50', '1.00'), '-0.50');

// 3. Operaciones consecutivas con sobregiro negativo en OfflineSyncEngine
const engine = new OfflineSyncEngine({
  accounts: [{ id: 'acc_neg', name: 'Débito', currentBalance: '10.00' }],
  creditCards: []
});
const op1 = engine.createOfflineExpense('usr_1', {
  accountId: 'acc_neg',
  amount: '11.50',
  paymentMethod: 'debito',
  description: 'Sobregiro 1',
  date: '2026-12-01'
});
assert.strictEqual(op1.updatedAccountBalance, '-1.50');
assert.strictEqual(op1.lowBalanceAlert, true);

const op2 = engine.createOfflineExpense('usr_1', {
  accountId: 'acc_neg',
  amount: '2.25',
  paymentMethod: 'debito',
  description: 'Sobregiro 2 desde negativo',
  date: '2026-12-01'
});
assert.strictEqual(op2.updatedAccountBalance, '-3.75');
assert.strictEqual(isLowBalance('499.99'), true);
assert.strictEqual(isLowBalance('500.00'), false);

// 4. Rechazo de entradas inválidas, >2 decimales, números binarios y desbordamiento NUMERIC(14,2)
assert.throws(() => toCents(100.5), TypeError);
assert.throws(() => toCents(null), TypeError);
assert.throws(() => toCents('10.123'), RangeError);
assert.throws(() => toCents('-10.123'), RangeError);
assert.throws(() => toCents('abc'), RangeError);
assert.throws(() => toCents(''), RangeError);
assert.throws(() => toCents('1000000000000.00'), RangeError); // 13 enteros > NUMERIC(14,2)
assert.strictEqual(toCents('999999999999.99'), 99999999999999n); // máximo NUMERIC(14,2)

console.log('ALL_MONEY_REGRESSION_TESTS_PASSED (0 failures)');
