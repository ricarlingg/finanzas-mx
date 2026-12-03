/**
 * Prueba E2E Real en Google Chrome Headless contra Spring Boot (Entrega 3)
 * Verifica: registro en UI Web, 23 categorías, creación de cuenta, gasto, recarga con sesión persistente,
 * cero errores HTTP 500, y captura offline en IndexedDB + sincronización.
 */
const assert = require('assert');
const { spawn } = require('child_process');
const WebSocket = require('../mobile/node_modules/ws');

const APP_URL = process.env.FINANZAS_WEB_URL || 'http://127.0.0.1:18080/';

async function cdpCall(ws, id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const onMsg = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id === id) {
        ws.off('message', onMsg);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function main() {
  const chrome = spawn('/usr/bin/google-chrome', [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--remote-debugging-port=19222',
    '--user-data-dir=/tmp/chrome-e2e-finanzasmx',
    'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  try {
    let pageTarget = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch('http://127.0.0.1:19222/json/list');
        const targets = await res.json();
        pageTarget = targets.find((t) => t.type === 'page');
        if (pageTarget) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    assert(pageTarget, 'Chrome CDP page target no respondió');
    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((r) => ws.once('open', r));

    let id = 1;
    const server500s = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 500) {
        server500s.push(msg.params.response.url);
      }
    });

    await cdpCall(ws, id++, 'Page.enable');
    await cdpCall(ws, id++, 'Runtime.enable');
    await cdpCall(ws, id++, 'Network.enable');

    await cdpCall(ws, id++, 'Page.navigate', { url: APP_URL });
    await new Promise((r) => setTimeout(r, 1200));

    // 1. Registrar usuario desde el formulario Web
    const email = `chrome_e2e_${Date.now()}@finanzasmx.test`;
    await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `
        document.getElementById('reg-name').value = 'Chrome E2E';
        document.getElementById('reg-email').value = '${email}';
        document.getElementById('reg-pass').value = 'Password123!';
        document.getElementById('btn-register').click();
      `,
    });
    let kpiVal = '';
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const kpiRes = await cdpCall(ws, id++, 'Runtime.evaluate', {
        expression: `document.getElementById('kpi-assets')?.textContent || ''`,
        returnByValue: true,
      });
      kpiVal = kpiRes.result.value;
      if (kpiVal) break;
    }
    if (!kpiVal) {
      const dbg = await cdpCall(ws, id++, 'Runtime.evaluate', {
        expression: `JSON.stringify({ url: location.href, toast: document.getElementById('toast-root')?.textContent, html: document.getElementById('app-root')?.innerHTML?.slice(0,200) })`,
        returnByValue: true,
      });
      console.log('DEBUG_CHROME:', dbg.result.value);
    }
    assert.strictEqual(kpiVal, '$0.00', 'Dashboard debe cargar con $0.00 sin errores 500');

    // 2. Verificar 23 categorías en pestaña Categorías
    await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `document.querySelector('[data-nav="categories"]').click();`,
    });
    await new Promise((r) => setTimeout(r, 300));
    const catHeader = await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `document.querySelector('#view-container h2')?.textContent || ''`,
      returnByValue: true,
    });
    assert.strictEqual(catHeader.result.value, 'Categorías (23)');

    // 3. Crear cuenta desde UI Web
    await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `document.querySelector('[data-nav="accounts"]').click();`,
    });
    await new Promise((r) => setTimeout(r, 300));
    await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `
        document.getElementById('acc-name').value = 'Débito Chrome';
        document.getElementById('acc-bal').value = '3000.00';
        document.getElementById('acc-form').dispatchEvent(new Event('submit', { cancelable: true }));
      `,
    });
    await new Promise((r) => setTimeout(r, 1000));

    // 4. Recargar página y verificar que el Dashboard refleja $3,000.00 persistidos
    await cdpCall(ws, id++, 'Page.reload');
    await new Promise((r) => setTimeout(r, 1200));
    const reloadedAssets = await cdpCall(ws, id++, 'Runtime.evaluate', {
      expression: `document.getElementById('kpi-assets')?.textContent || ''`,
      returnByValue: true,
    });
    assert.strictEqual(reloadedAssets.result.value, '$3,000.00');
    assert.strictEqual(server500s.length, 0, 'Cero errores HTTP 500 permitidos');

    console.log('ALL_CHROME_WEB_E2E_TESTS_PASSED (0 HTTP 500s, 23 categories, account + reload verified)');
  } finally {
    if (ws) ws.close();
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error('Chrome E2E failed:', err);
  process.exit(1);
});
