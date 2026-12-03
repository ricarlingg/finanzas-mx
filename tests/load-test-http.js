/**
 * Prueba de Carga HTTP Medida contra Spring Boot (H2 local)
 * Mide latencias p50/p95/p99 y tasa de error en 100 peticiones concurrentes/secuenciales.
 */
const assert = require('assert');
const crypto = require('crypto');

const API = process.env.FINANZAS_API_URL || 'http://127.0.0.1:18080/api/v1';

async function timedFetch(url, opts) {
  const t0 = performance.now();
  const res = await fetch(url, opts);
  await res.text();
  return { status: res.status, ms: performance.now() - t0 };
}

async function main() {
  const email = `load_${Date.now()}@finanzasmx.test`;
  const reg = await (await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Load User', email, password: 'Password123!', currency: 'MXN' }),
  })).json();
  const token = reg.token;

  const acc = await (await fetch(`${API}/accounts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Load Acc', account_type: 'debito', initial_balance: '50000.00' }),
  })).json();

  const latencies = [];
  let errors = 0;

  // 50 lecturas dashboard + 50 escrituras de gasto idempotentes en lotes de 10 concurrentes
  for (let batch = 0; batch < 10; batch++) {
    const tasks = [];
    for (let i = 0; i < 5; i++) {
      tasks.push(timedFetch(`${API}/analytics/dashboard`, { headers: { Authorization: `Bearer ${token}` } }));
      tasks.push(timedFetch(`${API}/expenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          client_tx_id: `tx_load_${batch}_${i}`,
          account_id: acc.id,
          amount: '10.00',
          description: 'Load test',
          payment_method: 'debito',
          date: '2026-12-02',
        }),
      }));
    }
    const results = await Promise.all(tasks);
    for (const r of results) {
      latencies.push(r.ms);
      if (r.status >= 400) errors++;
    }
  }

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)];
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const p99 = latencies[Math.floor(latencies.length * 0.99)];

  console.log(`LOAD_TEST_RESULT total=${latencies.length} errors=${errors} p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms p99=${p99.toFixed(1)}ms`);
  assert.strictEqual(errors, 0, 'Cero errores HTTP esperados en prueba de carga');
  assert(p95 < 250, `p95 (${p95.toFixed(1)}ms) debe ser < 250ms`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
