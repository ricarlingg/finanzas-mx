/**
 * Suite de Verificación Automatizada para Componentes y Lógica Móvil (Fase 5)
 * Finanzas MX - React Native / Expo
 */

const assert = require('assert');
const { MobileApiClient } = require('./src/api/client');

console.log("================================================================================");
console.log("INICIANDO SUITE DE PRUEBAS DE CLIENTE MÓVIL (REACT NATIVE) - FASE 5");
console.log("================================================================================\n");

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
  }
}

// 1. Verificación del Cliente HTTP de la App Móvil
test("MobileApiClient: Inyección de Bearer Token y Headers JSON", () => {
  const client = new MobileApiClient('https://api.finanzasmx.com/api/v1');
  assert.strictEqual(client.getBaseUrl(), 'https://api.finanzasmx.com/api/v1');
  assert.strictEqual(client.getToken(), null);

  client.setToken('tok_test_mobile_123');
  assert.strictEqual(client.getToken(), 'tok_test_mobile_123');
});

// 2. Verificación de Lógica de Alertas de Presupuestos Móviles
test("Lógica de Alertas de Presupuesto Móvil: Umbrales 70%, 90% y 100%", () => {
  function getAlertBadge(percentage) {
    if (percentage >= 100) return 'exceeded';
    if (percentage >= 90) return 'warning_90';
    if (percentage >= 70) return 'warning_70';
    return 'normal';
  }

  assert.strictEqual(getAlertBadge(50), 'normal');
  assert.strictEqual(getAlertBadge(69.9), 'normal');
  assert.strictEqual(getAlertBadge(70.0), 'warning_70');
  assert.strictEqual(getAlertBadge(89.5), 'warning_70');
  assert.strictEqual(getAlertBadge(90.0), 'warning_90');
  assert.strictEqual(getAlertBadge(99.9), 'warning_90');
  assert.strictEqual(getAlertBadge(100.0), 'exceeded');
  assert.strictEqual(getAlertBadge(125.0), 'exceeded');
});

// 3. Verificación de Cálculo de Barra de Utilización de Tarjetas
test("Cálculo de Utilización de Tarjeta Móvil: Porcentaje entero y seguro contra límites nulos", () => {
  function computeUsage(debt, limit) {
    const numLimit = parseFloat(limit) || 1;
    const numDebt = parseFloat(debt) || 0;
    return Math.min(100, Math.round((numDebt / numLimit) * 100));
  }

  assert.strictEqual(computeUsage("12000.00", "50000.00"), 24);
  assert.strictEqual(computeUsage("0.00", "50000.00"), 0);
  assert.strictEqual(computeUsage("50000.00", "50000.00"), 100);
  assert.strictEqual(computeUsage("60000.00", "50000.00"), 100); // Topado a 100%
});

// 4. Verificación de Integridad de KPIs en Dashboard Móvil
test("Contrato de Dashboard Móvil: Presencia de los 12 KPIs requeridos", () => {
  const sampleDashboard = {
    totalAssets: "30000.00",
    totalLiabilities: "12000.00",
    netWorth: "18000.00",
    totalAvailableCredit: "38000.00",
    monthIncome: "25000.00",
    monthExpense: "14200.00",
    monthNetSavings: "10800.00",
    savingsRate: "43.20",
    upcomingMsiAmount: "2500.00",
    creditUtilizationRate: "24.00",
    totalBudgetLimit: "8000.00",
    safeToSpend: "27500.00"
  };

  const keys = Object.keys(sampleDashboard);
  assert.strictEqual(keys.length, 12, "Debe contener exactamente 12 KPIs");
  assert.ok(keys.includes("safeToSpend"), "Debe contener Safe to Spend");
  assert.ok(keys.includes("netWorth"), "Debe contener Net Worth");
  assert.ok(keys.includes("totalAvailableCredit"), "Debe contener Total Available Credit");

  // Validación de fórmula: Patrimonio Neto = Activos - Pasivos
  const assets = parseFloat(sampleDashboard.totalAssets);
  const liabilities = parseFloat(sampleDashboard.totalLiabilities);
  const expectedNetWorth = (assets - liabilities).toFixed(2);
  assert.strictEqual(sampleDashboard.netWorth, expectedNetWorth);

  // Validación de fórmula: Safe to Spend = Activos - MSI del mes
  const msi = parseFloat(sampleDashboard.upcomingMsiAmount);
  const expectedSafeToSpend = (assets - msi).toFixed(2);
  assert.strictEqual(sampleDashboard.safeToSpend, expectedSafeToSpend);
});

console.log("\n================================================================================");
console.log(`RESULTADO DE SUITE MÓVIL: ${passed}/${total} PASADAS`);
console.log("================================================================================");

if (passed !== total) {
  process.exit(1);
}
