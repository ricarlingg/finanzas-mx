/**
 * FinanzasMX — Web SPA MVP (Spring Boot /api/v1/* + IndexedDB + Service Worker)
 * Cero aritmética flotante binaria: cálculos monetarios locales en BigInt centavos.
 */
(function () {
  const API_BASE = '/api/v1';
  const STORAGE_TOKEN_KEY = 'finanzasmx_token';
  const STORAGE_USER_KEY = 'finanzasmx_user';

  const state = {
    token: localStorage.getItem(STORAGE_TOKEN_KEY) || null,
    user: JSON.parse(localStorage.getItem(STORAGE_USER_KEY) || 'null'),
    view: 'dashboard',
    online: navigator.onLine,
    dashboard: null,
    accounts: [],
    cards: [],
    categories: [],
    transactions: [],
    transfers: [],
    msiPurchases: [],
    budgets: [],
    incomes: [],
    pendingQueue: [],
  };

  function toCents(str) {
    if (typeof str !== 'string') str = String(str ?? '0');
    const m = /^([+-])?(\d+)(?:\.(\d{1,2}))?$/.exec(str.trim());
    if (!m) return 0n;
    const sign = m[1] === '-' ? -1n : 1n;
    const whole = BigInt(m[2]);
    const frac = BigInt((m[3] || '').padEnd(2, '0'));
    const abs = whole * 100n + frac;
    return abs === 0n ? 0n : sign * abs;
  }

  function fromCents(cents) {
    const neg = cents < 0n;
    const abs = neg ? -cents : cents;
    return (neg ? '-' : '') + (abs / 100n).toString() + '.' + (abs % 100n).toString().padStart(2, '0');
  }

  function fmtMXN(str) {
    const cents = toCents(str || '0.00');
    const neg = cents < 0n;
    const abs = neg ? -cents : cents;
    const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const frac = (abs % 100n).toString().padStart(2, '0');
    return `${neg ? '-' : ''}$${whole}.${frac}`;
  }

  function esc(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showToast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  async function apiFetch(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', ...(options.headers || {}) };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    if (options.idempotent) headers['Idempotency-Key'] = crypto.randomUUID();

    const res = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    if (res.status === 204) return null;
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      const msg = (data && (data.detail || data.title || data.message)) || `Error HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  async function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('/sw.js'); } catch { /* ignore */ }
    }
  }

  async function refreshAllData() {
    if (!state.token || !state.user) return;
    try {
      const [dashboard, accounts, cards, categories, transactions, transfers, msiPurchases, budgets, incomes] =
        await Promise.all([
          apiFetch('/analytics/dashboard'),
          apiFetch('/accounts'),
          apiFetch('/cards'),
          apiFetch('/categories'),
          apiFetch('/transactions'),
          apiFetch('/transfers'),
          apiFetch('/msi/purchases'),
          apiFetch('/budgets'),
          apiFetch('/incomes'),
        ]);
      state.dashboard = dashboard;
      state.accounts = accounts || [];
      state.cards = cards || [];
      state.categories = categories || [];
      state.transactions = transactions || [];
      state.transfers = transfers || [];
      state.msiPurchases = msiPurchases || [];
      state.budgets = budgets || [];
      state.incomes = incomes || [];
      state.online = true;

      if (window.FinanzasOfflineDB) {
        await window.FinanzasOfflineDB.ensureActiveUserIsolation(state.user.id);
        await window.FinanzasOfflineDB.applyPullDelta(state.user.id, {
          accounts: state.accounts,
          cards: state.cards,
          categories: state.categories,
          transactions: state.transactions,
          server_timestamp: new Date().toISOString(),
        });
        state.pendingQueue = await window.FinanzasOfflineDB.getPendingQueue(state.user.id);
      }
    } catch (err) {
      state.online = false;
      if (window.FinanzasOfflineDB && state.user) {
        const snap = await window.FinanzasOfflineDB.getSnapshot(state.user.id);
        state.accounts = snap.accounts || [];
        state.cards = snap.cards || [];
        state.categories = snap.categories || [];
        state.transactions = snap.transactions || [];
        state.pendingQueue = (snap.mutation_queue || []).filter((m) => m.status === 'pending' || m.status === 'conflict');
      }
    }
    render();
  }

  async function syncPendingOfflineQueue() {
    if (!window.FinanzasOfflineDB || !state.user) return;
    const pending = await window.FinanzasOfflineDB.getPendingQueue(state.user.id);
    if (pending.length === 0) {
      showToast('No hay mutaciones pendientes por sincronizar');
      return;
    }
    const res = await apiFetch('/sync/batch', {
      method: 'POST',
      body: {
        client_id: 'web_spa_client',
        mutations: pending.map((m) => ({
          mutation_id: m.mutation_id,
          entity_name: m.entity_name,
          operation_type: m.operation_type,
          entity_id: m.entity_id,
          base_version: m.base_version,
          client_timestamp: m.client_timestamp,
          idempotency_key: m.idempotency_key,
          payload: m.payload,
        })),
      },
    });
    for (const r of res.results || []) {
      const item = pending.find((p) => p.mutation_id === r.mutation_id);
      if (!item) continue;
      if (r.status === 'APPLIED' || r.status === 'IDEMPOTENT_REPLAY') {
        item.status = 'synchronized';
      } else if (r.status === 'REQUIRES_RESOLUTION') {
        item.status = 'conflict';
        item.error_detail = r.error_detail;
      } else {
        item.status = 'rejected';
        item.error_detail = r.error_detail;
      }
      await window.FinanzasOfflineDB.putRecords('mutation_queue', [item]);
    }
    await refreshAllData();
    showToast('Sincronización completada', 'success');
  }

  function renderAuth() {
    document.getElementById('app-root').innerHTML = `
      <div class="auth-wrapper" style="max-width:420px;margin:60px auto;padding:24px;background:#1e293b;border-radius:12px;">
        <h1 style="margin-bottom:8px;">FinanzasMX</h1>
        <p style="opacity:0.8;margin-bottom:20px;">Control Financiero Personal (MVP)</p>
        <form id="login-form" style="display:grid;gap:12px;">
          <input id="login-email" type="email" placeholder="Correo electrónico" required style="padding:10px;border-radius:6px;" />
          <input id="login-pass" type="password" placeholder="Contraseña" required style="padding:10px;border-radius:6px;" />
          <button type="submit" id="btn-login" style="padding:10px;border-radius:6px;cursor:pointer;">Iniciar Sesión</button>
        </form>
        <hr style="margin:18px 0;opacity:0.2;" />
        <form id="register-form" style="display:grid;gap:10px;">
          <input id="reg-name" type="text" placeholder="Nombre completo" required style="padding:10px;border-radius:6px;" />
          <input id="reg-email" type="email" placeholder="Correo nuevo" required style="padding:10px;border-radius:6px;" />
          <input id="reg-pass" type="password" placeholder="Contraseña (mín. 8)" required style="padding:10px;border-radius:6px;" />
          <button type="submit" id="btn-register" style="padding:10px;border-radius:6px;cursor:pointer;">Crear Cuenta</button>
        </form>
        <button id="btn-demo" style="margin-top:12px;width:100%;padding:10px;border-radius:6px;cursor:pointer;">Acceso Demo</button>
      </div>`;

    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/auth/login', {
          method: 'POST',
          body: { email: document.getElementById('login-email').value, password: document.getElementById('login-pass').value },
        });
        saveSession(res);
      } catch (err) { showToast(err.message, 'error'); }
    };
    document.getElementById('register-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/auth/register', {
          method: 'POST',
          body: {
            name: document.getElementById('reg-name').value,
            email: document.getElementById('reg-email').value,
            password: document.getElementById('reg-pass').value,
            currency: 'MXN',
          },
        });
        saveSession(res);
      } catch (err) { showToast(err.message, 'error'); }
    };
    document.getElementById('btn-demo').onclick = async () => {
      try {
        const res = await apiFetch('/auth/demo-login', { method: 'POST' });
        saveSession(res);
      } catch (err) { showToast(err.message, 'error'); }
    };
  }

  async function saveSession(res) {
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem(STORAGE_TOKEN_KEY, res.token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.user));
    await refreshAllData();
  }

  async function logout() {
    try { await apiFetch('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    state.token = null;
    state.user = null;
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    render();
  }

  function render() {
    if (!state.token || !state.user) {
      renderAuth();
      return;
    }

    const navItems = [
      ['dashboard', 'Dashboard'],
      ['accounts', 'Cuentas'],
      ['transfers', 'Transferencias'],
      ['incomes', 'Ingresos / Nómina'],
      ['expenses', 'Gastos'],
      ['categories', 'Categorías'],
      ['cards', 'Tarjetas'],
      ['msi', 'MSI'],
      ['budgets', 'Presupuestos'],
      ['offline', `Offline (${state.pendingQueue.length})`],
    ];

    const navHtml = navItems.map(([id, label]) =>
      `<button data-nav="${id}" class="nav-btn ${state.view === id ? 'active' : ''}" style="padding:8px 12px;margin:2px;cursor:pointer;">${esc(label)}</button>`
    ).join('');

    document.getElementById('app-root').innerHTML = `
      <div style="display:flex;flex-direction:column;min-height:100vh;padding:16px;max-width:1200px;margin:0 auto;">
        <header style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px;">
          <div>
            <strong>FinanzasMX</strong> — ${esc(state.user.name)}
            <span id="conn-badge" style="margin-left:8px;padding:2px 8px;border-radius:999px;font-size:12px;background:${state.online ? '#065f46' : '#92400e'};">
              ${state.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div>
            <button id="btn-export-csv" style="padding:6px 10px;cursor:pointer;">CSV</button>
            <button id="btn-export-xlsx" style="padding:6px 10px;cursor:pointer;">XLSX</button>
            <button id="btn-logout" style="padding:6px 10px;cursor:pointer;">Salir</button>
          </div>
        </header>
        <nav style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:16px;">${navHtml}</nav>
        <main id="view-container"></main>
      </div>`;

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => { state.view = btn.getAttribute('data-nav'); render(); };
    });
    document.getElementById('btn-logout').onclick = logout;
    document.getElementById('btn-export-csv').onclick = () => downloadExport('/exports/transactions.csv', 'finanzasmx-transacciones.csv');
    document.getElementById('btn-export-xlsx').onclick = () => downloadExport('/exports/transactions.xlsx', 'finanzasmx-transacciones.xlsx');

    renderCurrentView();
  }

  async function downloadExport(path, filename) {
    try {
      const res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${state.token}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      showToast(`Descargado ${filename}`, 'success');
    } catch (err) { showToast(err.message, 'error'); }
  }

  function renderCurrentView() {
    const el = document.getElementById('view-container');
    if (state.view === 'dashboard') {
      const k = state.dashboard || {};
      el.innerHTML = `
        <h2>Tablero Principal</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
          <div class="kpi-card"><div>Activos Totales</div><strong id="kpi-assets">${fmtMXN(k.total_assets)}</strong></div>
          <div class="kpi-card"><div>Pasivos Tarjetas</div><strong id="kpi-liabilities">${fmtMXN(k.total_liabilities)}</strong></div>
          <div class="kpi-card"><div>Patrimonio Neto</div><strong id="kpi-networth">${fmtMXN(k.net_worth)}</strong></div>
          <div class="kpi-card"><div>Safe to Spend</div><strong id="kpi-safe">${fmtMXN(k.safe_to_spend)}</strong></div>
        </div>`;
    } else if (state.view === 'accounts') {
      el.innerHTML = `
        <h2>Cuentas (${state.accounts.length})</h2>
        <form id="acc-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
          <input id="acc-name" placeholder="Nombre" required />
          <select id="acc-type"><option value="debito">Débito</option><option value="nomina">Nómina</option><option value="ahorro">Ahorro</option><option value="efectivo">Efectivo</option></select>
          <input id="acc-bal" placeholder="Saldo inicial (ej. 5000.00)" value="0.00" required />
          <button type="submit" id="btn-create-acc">Crear Cuenta</button>
        </form>
        <ul>${state.accounts.map((a) => `<li><strong>${esc(a.name)}</strong> (${esc(a.account_type)}) — ${fmtMXN(a.current_balance)}</li>`).join('')}</ul>`;
      document.getElementById('acc-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/accounts', {
            method: 'POST',
            body: { name: document.getElementById('acc-name').value, account_type: document.getElementById('acc-type').value, initial_balance: document.getElementById('acc-bal').value },
          });
          await refreshAllData();
          showToast('Cuenta creada', 'success');
        } catch (err) { showToast(err.message, 'error'); }
      };
    } else if (state.view === 'expenses') {
      const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMXN(a.current_balance)})</option>`).join('');
      const cardOpts = state.cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (Disp: ${fmtMXN(c.available_credit)})</option>`).join('');
      const catOpts = state.categories.filter((c) => c.type === 'expense').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
      el.innerHTML = `
        <h2>Gastos (${state.transactions.length})</h2>
        <form id="exp-form" style="display:grid;gap:8px;max-width:480px;margin-bottom:16px;">
          <select id="exp-method"><option value="debito">Débito</option><option value="efectivo">Efectivo</option><option value="tarjeta_credito">Tarjeta de Crédito</option></select>
          <select id="exp-acc">${accOpts}</select>
          <select id="exp-card">${cardOpts}</select>
          <select id="exp-cat">${catOpts}</select>
          <input id="exp-amount" placeholder="Monto (ej. 150.00)" required />
          <input id="exp-desc" placeholder="Descripción" required />
          <input id="exp-date" type="date" value="${new Date().toISOString().slice(0, 10)}" required />
          <button type="submit" id="btn-create-exp">Registrar Gasto</button>
        </form>
        <ul>${state.transactions.slice(0, 20).map((t) => `<li>${esc(t.date)} — <strong>${esc(t.description)}</strong> (${esc(t.payment_method)}) ${fmtMXN(t.amount)} [${esc(t.status)}]</li>`).join('')}</ul>`;
      document.getElementById('exp-form').onsubmit = async (e) => {
        e.preventDefault();
        const method = document.getElementById('exp-method').value;
        const payload = {
          client_tx_id: `tx_web_${crypto.randomUUID()}`,
          account_id: method === 'tarjeta_credito' ? null : document.getElementById('exp-acc').value,
          card_id: method === 'tarjeta_credito' ? document.getElementById('exp-card').value : null,
          category_id: document.getElementById('exp-cat').value || null,
          amount: document.getElementById('exp-amount').value,
          description: document.getElementById('exp-desc').value,
          payment_method: method,
          date: document.getElementById('exp-date').value,
        };
        if (!navigator.onLine && window.FinanzasOfflineDB) {
          await window.FinanzasOfflineDB.enqueueMutation(state.user.id, {
            entity_name: 'transaction',
            operation_type: 'CREATE',
            payload,
          });
          state.pendingQueue = await window.FinanzasOfflineDB.getPendingQueue(state.user.id);
          showToast('Gasto guardado offline en IndexedDB', 'info');
          render();
          return;
        }
        try {
          await apiFetch('/expenses', { method: 'POST', idempotent: true, body: payload });
          await refreshAllData();
          showToast('Gasto registrado', 'success');
        } catch (err) { showToast(err.message, 'error'); }
      };
    } else if (state.view === 'categories') {
      el.innerHTML = `<h2>Categorías (${state.categories.length})</h2><ul>${state.categories.map((c) => `<li>${esc(c.name)} (${esc(c.type)})</li>`).join('')}</ul>`;
    } else if (state.view === 'cards') {
      el.innerHTML = `
        <h2>Tarjetas (${state.cards.length})</h2>
        <form id="crd-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
          <input id="crd-bank" placeholder="Banco" required />
          <input id="crd-name" placeholder="Nombre" required />
          <input id="crd-last4" placeholder="Últimos 4" maxlength="4" />
          <input id="crd-limit" placeholder="Límite (ej. 20000.00)" required />
          <input id="crd-cut" type="number" min="1" max="31" value="15" required />
          <button type="submit" id="btn-create-crd">Agregar Tarjeta</button>
        </form>
        <ul>${state.cards.map((c) => `<li><strong>${esc(c.name)}</strong> (${esc(c.bank)}) — Deuda: ${fmtMXN(c.current_balance)} / Disp: ${fmtMXN(c.available_credit)}</li>`).join('')}</ul>`;
      document.getElementById('crd-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/cards', {
            method: 'POST',
            body: {
              bank: document.getElementById('crd-bank').value,
              name: document.getElementById('crd-name').value,
              last_four: document.getElementById('crd-last4').value,
              credit_limit: document.getElementById('crd-limit').value,
              cut_day: Number(document.getElementById('crd-cut').value),
              initial_balance: '0.00',
            },
          });
          await refreshAllData();
          showToast('Tarjeta agregada', 'success');
        } catch (err) { showToast(err.message, 'error'); }
      };
    } else if (state.view === 'offline') {
      el.innerHTML = `
        <h2>Cola Offline IndexedDB (${state.pendingQueue.length})</h2>
        <button id="btn-sync-now" style="padding:8px 14px;cursor:pointer;">Sincronizar Ahora</button>
        <ul>${state.pendingQueue.map((m) => `<li>${esc(m.entity_name)}/${esc(m.operation_type)} — ${esc(m.status)}</li>`).join('')}</ul>`;
      document.getElementById('btn-sync-now').onclick = syncPendingOfflineQueue;
    } else {
      el.innerHTML = `<h2>${esc(state.view.toUpperCase())}</h2><p>Módulo MVP conectado a /api/v1/${esc(state.view)}.</p>`;
    }
  }

  window.addEventListener('online', () => { state.online = true; syncPendingOfflineQueue(); });
  window.addEventListener('offline', () => { state.online = false; render(); });

  registerServiceWorker();
  if (state.token && state.user) {
    refreshAllData();
  } else {
    render();
  }
})();
