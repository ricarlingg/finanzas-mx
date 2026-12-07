/**
 * FinanzasMX — Web SPA MVP Optimizada para Escritorio y Móvil Web
 * Cero aritmética flotante binaria: cálculos locales en BigInt centavos.
 */
(function () {
  const API_BASE = '/api/v1';
  const STORAGE_TOKEN_KEY = 'finanzasmx_token';
  const STORAGE_USER_KEY = 'finanzasmx_user';
  const STORAGE_THEME_KEY = 'finanzasmx_theme';

  const savedTheme = localStorage.getItem(STORAGE_THEME_KEY) || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const state = {
    token: localStorage.getItem(STORAGE_TOKEN_KEY) || null,
    user: JSON.parse(localStorage.getItem(STORAGE_USER_KEY) || 'null'),
    view: 'dashboard',
    sidebarExpanded: window.innerWidth >= 1025,
    theme: savedTheme,
    online: navigator.onLine,
    monthYear: new Date().toISOString().slice(0, 7),
    dashboard: null,
    accounts: [],
    cards: [],
    cardStatements: {},
    categories: [],
    transactions: [],
    transfers: [],
    msiPurchases: [],
    budgets: [],
    incomes: [],
    pendingQueue: [],
    allQueue: [],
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

  function fmtMXN(str) {
    const cents = toCents(str || '0.00');
    const neg = cents < 0n;
    const abs = neg ? -cents : cents;
    const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const frac = (abs % 100n).toString().padStart(2, '0');
    return `${neg ? '-' : ''}$${whole}.${frac}`;
  }

  function esc(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function showToast(msg, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'error' : ''}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  async function apiFetch(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers || {}),
    };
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

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_THEME_KEY, state.theme);
    document.documentElement.setAttribute('data-theme', state.theme);
    render();
  }

  async function refreshAllData() {
    if (!state.token || !state.user) return;
    try {
      const ymParam = encodeURIComponent(state.monthYear);
      const [dashboard, accounts, cards, categories, transactions, transfers, msiPurchases, budgets, incomes] =
        await Promise.all([
          apiFetch(`/analytics/dashboard?month_year=${ymParam}`),
          apiFetch('/accounts'),
          apiFetch('/cards'),
          apiFetch('/categories'),
          apiFetch('/transactions'),
          apiFetch('/transfers'),
          apiFetch('/msi/purchases'),
          apiFetch(`/budgets?month_year=${ymParam}`),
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
        const snap = await window.FinanzasOfflineDB.getSnapshot(state.user.id);
        state.allQueue = snap.mutation_queue || [];
        state.pendingQueue = state.allQueue.filter((m) => m.status === 'pending' || m.status === 'conflict');
      }
    } catch {
      state.online = false;
      if (window.FinanzasOfflineDB && state.user) {
        const snap = await window.FinanzasOfflineDB.getSnapshot(state.user.id);
        state.accounts = snap.accounts || [];
        state.cards = snap.cards || [];
        state.categories = snap.categories || [];
        state.transactions = snap.transactions || [];
        state.allQueue = snap.mutation_queue || [];
        state.pendingQueue = state.allQueue.filter((m) => m.status === 'pending' || m.status === 'conflict');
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
    try {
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
          item.error_detail = null;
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
      showToast('Sincronización completada');
    } catch (err) {
      showToast(err.message, 'error');
    }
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

  function renderAuth() {
    document.getElementById('app-root').innerHTML = `
      <div class="auth-wrapper">
        <div class="auth-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.1rem;">
            <div class="brand-logo">
              <span class="brand-badge">FM</span>
              <div>
                <div>FinanzasMX</div>
                <div style="font-size:0.75rem;font-weight:500;color:var(--text-muted);">Finanzas Personales · México (MXN)</div>
              </div>
            </div>
            <button id="btn-auth-theme" class="btn-topbar" type="button">${state.theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}</button>
          </div>

          <div class="grid-2" style="gap:1rem;grid-template-columns:1fr;">
            <form id="login-form">
              <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Iniciar Sesión</h3>
              <div class="form-group">
                <label for="login-email">Correo electrónico</label>
                <input id="login-email" class="form-control" type="email" placeholder="tu@correo.com" required />
              </div>
              <div class="form-group">
                <label for="login-pass">Contraseña</label>
                <input id="login-pass" class="form-control" type="password" placeholder="••••••••" required />
              </div>
              <button type="submit" id="btn-login" class="btn btn-primary" style="width:100%;">Ingresar</button>
            </form>

            <div style="border-top:1px solid var(--border-subtle);padding-top:1rem;">
              <form id="register-form">
                <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Crear Cuenta Nueva</h3>
                <div class="form-group">
                  <label for="reg-name">Nombre completo</label>
                  <input id="reg-name" class="form-control" type="text" placeholder="Nombre Apellido" required />
                </div>
                <div class="form-grid" style="gap:0.5rem;">
                  <div class="form-group">
                    <label for="reg-email">Correo electrónico</label>
                    <input id="reg-email" class="form-control" type="email" placeholder="nuevo@correo.com" required />
                  </div>
                  <div class="form-group">
                    <label for="reg-pass">Contraseña (mín. 8)</label>
                    <input id="reg-pass" class="form-control" type="password" placeholder="Mín. 8 caracteres" required />
                  </div>
                </div>
                <button type="submit" id="btn-register" class="btn btn-navy" style="width:100%;">Crear Cuenta (23 Categorías)</button>
              </form>
            </div>

            <div style="border-top:1px solid var(--border-subtle);padding-top:0.85rem;">
              <button id="btn-demo" type="button" class="btn btn-outline" style="width:100%;">Acceso Rápido Demo (demo@finanzasmx.com)</button>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('btn-auth-theme').onclick = toggleTheme;
    document.getElementById('login-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/auth/login', {
          method: 'POST',
          body: {
            email: document.getElementById('login-email').value,
            password: document.getElementById('login-pass').value,
          },
        });
        await saveSession(res);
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
        await saveSession(res);
      } catch (err) { showToast(err.message, 'error'); }
    };
    document.getElementById('btn-demo').onclick = async () => {
      try {
        const res = await apiFetch('/auth/demo-login', { method: 'POST' });
        await saveSession(res);
      } catch (err) { showToast(err.message, 'error'); }
    };
  }

  function render() {
    if (!state.token || !state.user) {
      renderAuth();
      return;
    }

    const navItems = [
      ['dashboard', '📊', 'Dashboard'],
      ['accounts', '🏦', 'Cuentas'],
      ['transfers', '🔁', 'Transferencias'],
      ['incomes', '💰', 'Ingresos / Nómina'],
      ['expenses', '🧾', 'Gastos'],
      ['categories', '🏷️', 'Categorías'],
      ['cards', '💳', 'Tarjetas'],
      ['msi', '🗓️', 'MSI'],
      ['budgets', '🎯', 'Presupuestos'],
      ['offline', '🔄', `Offline (${state.pendingQueue.length})`],
    ];

    const navHtml = navItems.map(([id, icon, label]) => `
      <button data-nav="${id}" class="nav-btn ${state.view === id ? 'active' : ''}" title="${esc(label)}">
        <span class="nav-icon">${icon}</span>
        <span class="nav-label">${esc(label)}</span>
      </button>`).join('');

    const shellClass = state.sidebarExpanded ? 'app-shell sidebar-open' : 'app-shell';
    const sidebarClass = state.sidebarExpanded ? 'sidebar expanded' : 'sidebar';

    document.getElementById('app-root').innerHTML = `
      <div class="${shellClass}">
        <div class="sidebar-backdrop ${state.sidebarExpanded && window.innerWidth < 1025 ? 'visible' : ''}" id="sidebar-backdrop"></div>
        <aside class="${sidebarClass}" id="sidebar">
          <div class="sidebar-header">
            <div class="brand-logo">
              <span class="brand-badge">FM</span>
              <span class="sidebar-brand-text">FinanzasMX</span>
            </div>
            <button id="btn-toggle-sidebar" class="rail-toggle-btn" title="Expandir / contraer menú">☰</button>
          </div>
          <nav class="sidebar-nav">${navHtml}</nav>
          <div class="sidebar-footer">
            <div class="sidebar-user-meta">
              <div style="font-weight:700;color:#f8fafc;">${esc(state.user.name)}</div>
              <div style="font-size:0.7rem;">${esc(state.user.email)}</div>
            </div>
            <button id="btn-logout" class="btn btn-danger btn-sm" style="width:100%;">Cerrar sesión</button>
          </div>
        </aside>

        <div class="main-area">
          <header class="topbar">
            <div class="quick-actions-bar">
              <span id="conn-badge" class="badge ${state.online ? 'badge-success' : 'badge-warn'}">
                ${state.online ? 'ONLINE · Spring Boot' : 'OFFLINE · IndexedDB'}
              </span>
              <button class="btn-topbar accent" data-quick="expenses">+ Gasto</button>
              <button class="btn-topbar" data-quick="transfers">+ Transferencia</button>
              <button class="btn-topbar" data-quick="cards">+ Pago / Tarjeta</button>
              <button class="btn-topbar" data-quick="msi">+ Compra MSI</button>
            </div>
            <div class="topbar-right-actions">
              <input id="global-month" type="month" class="btn-topbar" value="${esc(state.monthYear)}" title="Mes de análisis" />
              <button id="btn-export-csv" class="btn-topbar" type="button">CSV</button>
              <button id="btn-export-xlsx" class="btn-topbar" type="button">XLSX</button>
              <button id="btn-theme" class="btn-topbar" type="button">${state.theme === 'dark' ? 'Claro' : 'Oscuro'}</button>
            </div>
          </header>

          <main class="content-container" id="view-container"></main>
        </div>
      </div>`;

    document.getElementById('btn-toggle-sidebar').onclick = () => {
      state.sidebarExpanded = !state.sidebarExpanded;
      render();
    };
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) {
      backdrop.onclick = () => { state.sidebarExpanded = false; render(); };
    }
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => {
        state.view = btn.getAttribute('data-nav');
        if (window.innerWidth < 1025) state.sidebarExpanded = false;
        render();
      };
    });
    document.querySelectorAll('[data-quick]').forEach((btn) => {
      btn.onclick = () => { state.view = btn.getAttribute('data-quick'); render(); };
    });
    document.getElementById('global-month').onchange = (e) => {
      if (e.target.value) { state.monthYear = e.target.value; refreshAllData(); }
    };
    document.getElementById('btn-logout').onclick = logout;
    document.getElementById('btn-theme').onclick = toggleTheme;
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
      showToast(`Descargado ${filename}`);
    } catch (err) { showToast(err.message, 'error'); }
  }

  function renderCurrentView() {
    const el = document.getElementById('view-container');
    if (state.view === 'dashboard') return renderDashboard(el);
    if (state.view === 'accounts') return renderAccounts(el);
    if (state.view === 'transfers') return renderTransfers(el);
    if (state.view === 'incomes') return renderIncomes(el);
    if (state.view === 'expenses') return renderExpenses(el);
    if (state.view === 'categories') return renderCategories(el);
    if (state.view === 'cards') return renderCards(el);
    if (state.view === 'msi') return renderMsi(el);
    if (state.view === 'budgets') return renderBudgets(el);
    if (state.view === 'offline') return renderOffline(el);
  }

  function renderDashboard(el) {
    const k = state.dashboard || {};
    const recentTx = state.transactions.slice(0, 8);
    el.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Tablero Patrimonial (${esc(state.monthYear)})</h2>
          <p class="section-subtitle">Resumen de liquidez, deuda revolvente/MSI, flujo mensual y presupuestos</p>
        </div>
        <button id="btn-refresh-dash" class="btn btn-outline btn-sm">Actualizar Datos</button>
      </div>

      <div class="kpi-grid">
        <div class="card kpi-card"><div class="kpi-label">Activos Totales</div><div class="kpi-value" id="kpi-assets">${fmtMXN(k.total_assets)}</div><div class="kpi-sub">Efectivo y bancos</div></div>
        <div class="card kpi-card kpi-danger"><div class="kpi-label">Pasivos Tarjetas</div><div class="kpi-value" id="kpi-liabilities">${fmtMXN(k.total_liabilities)}</div><div class="kpi-sub">Utilización ${esc(k.credit_utilization_rate || '0.00')}%</div></div>
        <div class="card kpi-card kpi-blue"><div class="kpi-label">Patrimonio Neto</div><div class="kpi-value" id="kpi-networth">${fmtMXN(k.net_worth)}</div><div class="kpi-sub">Activos menos pasivos</div></div>
        <div class="card kpi-card kpi-purple"><div class="kpi-label">Safe to Spend</div><div class="kpi-value" id="kpi-safe">${fmtMXN(k.safe_to_spend)}</div><div class="kpi-sub">Disponible tras obligaciones</div></div>
        <div class="card kpi-card"><div class="kpi-label">Ingresos del Mes</div><div class="kpi-value">${fmtMXN(k.month_income)}</div><div class="kpi-sub">Tasa ahorro ${esc(k.savings_rate || '0.00')}%</div></div>
        <div class="card kpi-card kpi-warn"><div class="kpi-label">Gastos del Mes</div><div class="kpi-value">${fmtMXN(k.month_expense)}</div><div class="kpi-sub">Ahorro neto ${fmtMXN(k.month_net_savings)}</div></div>
        <div class="card kpi-card kpi-warn"><div class="kpi-label">Cuotas MSI Mes</div><div class="kpi-value">${fmtMXN(k.upcoming_msi_amount)}</div><div class="kpi-sub">Presupuestado ${fmtMXN(k.total_budget_limit)}</div></div>
        <div class="card kpi-card kpi-blue"><div class="kpi-label">Crédito Disponible</div><div class="kpi-value">${fmtMXN(k.total_available_credit)}</div><div class="kpi-sub">Solo informativo (no activo)</div></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="section-header" style="margin-bottom:0.65rem;">
            <h3 style="font-size:0.95rem;">Movimientos Recientes</h3>
            <button class="btn btn-outline btn-sm" id="dash-go-exp">Ver todos</button>
          </div>
          ${recentTx.length === 0 ? '<p class="section-subtitle">Aún no tienes movimientos registrados.</p>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Método</th><th>Monto</th></tr></thead>
              <tbody>
                ${recentTx.map((t) => `<tr><td>${esc(t.date)}</td><td>${esc(t.description)}</td><td><span class="badge badge-info">${esc(t.payment_method)}</span></td><td><strong>${fmtMXN(t.amount)}</strong></td></tr>`).join('')}
              </tbody>
            </table>
          </div>`}
        </div>

        <div class="card">
          <div class="section-header" style="margin-bottom:0.65rem;">
            <h3 style="font-size:0.95rem;">Alertas de Presupuesto</h3>
            <button class="btn btn-outline btn-sm" id="dash-go-bdg">Gestionar</button>
          </div>
          ${state.budgets.length === 0 ? '<p class="section-subtitle">Sin presupuestos configurados para este mes.</p>' : state.budgets.map((b) => {
            const pct = Math.min(100, Number(b.percentage_spent || 0));
            const barCls = b.alert_level === 'exceeded' || b.alert_level === 'warning_90' ? 'danger' : b.alert_level === 'warning_70' ? 'warn' : '';
            return `
              <div style="margin-bottom:0.75rem;">
                <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:0.25rem;">
                  <span><strong>${esc(b.name)}</strong> (${esc(b.category_name)})</span>
                  <span>${fmtMXN(b.spent_amount)} / ${fmtMXN(b.limit_amount)} (${esc(b.percentage_spent)}%)</span>
                </div>
                <div class="progress-track"><div class="progress-fill ${barCls}" style="width:${pct}%;"></div></div>
              </div>`;
          }).join('')}
        </div>
      </div>`;
    document.getElementById('btn-refresh-dash').onclick = refreshAllData;
    document.getElementById('dash-go-exp').onclick = () => { state.view = 'expenses'; render(); };
    document.getElementById('dash-go-bdg').onclick = () => { state.view = 'budgets'; render(); };
  }

  function renderAccounts(el) {
    el.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Cuentas (${state.accounts.length})</h2>
          <p class="section-subtitle">Efectivo, débito, nómina y ahorro con conciliación bancaria</p>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Nueva Cuenta</h3>
          <form id="acc-form">
            <div class="form-group"><label>Nombre</label><input id="acc-name" class="form-control" placeholder="Ej. BBVA Nómina" required /></div>
            <div class="form-grid">
              <div class="form-group"><label>Tipo</label><select id="acc-type" class="form-control"><option value="debito">Débito</option><option value="nomina">Nómina</option><option value="ahorro">Ahorro</option><option value="efectivo">Efectivo</option></select></div>
              <div class="form-group"><label>Saldo inicial (MXN)</label><input id="acc-bal" class="form-control" value="0.00" required /></div>
            </div>
            <button type="submit" id="btn-create-acc" class="btn btn-primary">Crear Cuenta</button>
          </form>
        </div>

        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Conciliar Saldo Real</h3>
          <form id="reconcile-form">
            <div class="form-group"><label>Cuenta</label><select id="rec-acc" class="form-control">${state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMXN(a.current_balance)})</option>`).join('')}</select></div>
            <div class="form-grid">
              <div class="form-group"><label>Saldo real en banco</label><input id="rec-bal" class="form-control" placeholder="1500.00" required /></div>
              <div class="form-group"><label>Notas</label><input id="rec-notes" class="form-control" placeholder="Estado de cuenta" /></div>
            </div>
            <button type="submit" class="btn btn-navy" ${state.accounts.length === 0 ? 'disabled' : ''}>Aplicar Conciliación</button>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Nombre</th><th>Tipo</th><th>Saldo Actual</th><th>Estado</th><th>Versión</th></tr></thead>
            <tbody>
              ${state.accounts.map((a) => {
                const neg = toCents(a.current_balance) < 0n;
                return `<tr><td><strong>${esc(a.name)}</strong></td><td>${esc(a.account_type)}</td><td><span class="badge ${neg ? 'badge-danger' : 'badge-success'}">${fmtMXN(a.current_balance)}</span></td><td>${esc(a.status)}</td><td>v${esc(a.version || 1)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    document.getElementById('acc-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/accounts', {
          method: 'POST',
          body: {
            name: document.getElementById('acc-name').value,
            account_type: document.getElementById('acc-type').value,
            initial_balance: document.getElementById('acc-bal').value,
          },
        });
        await refreshAllData();
        showToast('Cuenta creada');
      } catch (err) { showToast(err.message, 'error'); }
    };
    document.getElementById('reconcile-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const id = document.getElementById('rec-acc').value;
        await apiFetch(`/accounts/${id}/reconcile`, {
          method: 'POST',
          idempotent: true,
          body: {
            real_balance: document.getElementById('rec-bal').value,
            notes: document.getElementById('rec-notes').value,
          },
        });
        await refreshAllData();
        showToast('Saldo conciliado');
      } catch (err) { showToast(err.message, 'error'); }
    };
  }

  function renderTransfers(el) {
    const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMXN(a.current_balance)})</option>`).join('');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Transferencias Entre Cuentas (${state.transfers.length})</h2><p class="section-subtitle">Movimientos neutros que no distorsionan gastos ni presupuestos</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="trf-form" class="form-grid">
          <div class="form-group"><label>Cuenta Origen</label><select id="trf-from" class="form-control">${accOpts}</select></div>
          <div class="form-group"><label>Cuenta Destino</label><select id="trf-to" class="form-control">${accOpts}</select></div>
          <div class="form-group"><label>Monto (MXN)</label><input id="trf-amount" class="form-control" placeholder="500.00" required /></div>
          <div class="form-group"><label>Fecha</label><input id="trf-date" type="date" class="form-control" value="${new Date().toISOString().slice(0, 10)}" required /></div>
          <div class="form-group"><label>Notas</label><input id="trf-notes" class="form-control" placeholder="Ahorro / Traspaso" /></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary" ${state.accounts.length < 2 ? 'disabled' : ''}>Transferir</button></div>
        </form>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Fecha</th><th>Origen</th><th>Destino</th><th>Monto</th><th>Notas</th></tr></thead>
            <tbody>
              ${state.transfers.map((t) => `<tr><td>${esc(t.transfer_date)}</td><td>${esc(t.from_account_id)}</td><td>${esc(t.to_account_id)}</td><td><strong>${fmtMXN(t.amount)}</strong></td><td>${esc(t.notes || '-')}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    document.getElementById('trf-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/transfers', {
          method: 'POST',
          idempotent: true,
          body: {
            from_account_id: document.getElementById('trf-from').value,
            to_account_id: document.getElementById('trf-to').value,
            amount: document.getElementById('trf-amount').value,
            date: document.getElementById('trf-date').value,
            notes: document.getElementById('trf-notes').value || null,
          },
        });
        await refreshAllData();
        showToast(res.low_balance_alert ? 'Transferencia realizada (Alerta: saldo bajo en origen < $500.00)' : 'Transferencia completada');
      } catch (err) { showToast(err.message, 'error'); }
    };
  }

  function renderIncomes(el) {
    const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    const catOpts = state.categories.filter((c) => c.type === 'income').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    const scheduled = state.transactions.filter((t) => t.type === 'income' && t.status === 'scheduled');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Ingresos y Nómina Recurrente (${state.incomes.length})</h2><p class="section-subtitle">Generación automática móvil a 12 meses (quincenal 15/último, catorcenal o mensual)</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="inc-form" class="form-grid">
          <div class="form-group"><label>Nombre</label><input id="inc-name" class="form-control" placeholder="Nómina Empresa" required /></div>
          <div class="form-group"><label>Cuenta Depósito</label><select id="inc-acc" class="form-control">${accOpts}</select></div>
          <div class="form-group"><label>Categoría</label><select id="inc-cat" class="form-control">${catOpts}</select></div>
          <div class="form-group"><label>Frecuencia</label><select id="inc-freq" class="form-control"><option value="quincenal_15_ultimo">Quincenal (15 y último)</option><option value="catorcenal">Catorcenal (14 días)</option><option value="mensual">Mensual</option></select></div>
          <div class="form-group"><label>Monto Neto (MXN)</label><input id="inc-amount" class="form-control" placeholder="12500.00" required /></div>
          <div class="form-group"><label>Inicio</label><input id="inc-start" type="date" class="form-control" value="${new Date().toISOString().slice(0, 10)}" required /></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary" ${state.accounts.length === 0 ? 'disabled' : ''}>Crear Regla</button></div>
        </form>
      </div>
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Reglas Activas</h3>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Nombre</th><th>Frecuencia</th><th>Monto</th><th>Próx. Gen.</th></tr></thead>
            <tbody>${state.incomes.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.frequency)}</td><td><strong>${fmtMXN(r.amount)}</strong></td><td>${esc(r.next_generation_date)}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Ingresos Programados (${scheduled.length})</h3>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Monto</th><th>Acción</th></tr></thead>
            <tbody>${scheduled.slice(0, 12).map((t) => `<tr><td>${esc(t.date)}</td><td>${esc(t.description)}</td><td>${fmtMXN(t.amount)}</td><td><button class="btn btn-primary btn-sm" data-exec-tx="${esc(t.id)}">Confirmar Cobro</button></td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>`;
    document.getElementById('inc-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/incomes', {
          method: 'POST',
          body: {
            account_id: document.getElementById('inc-acc').value,
            category_id: document.getElementById('inc-cat').value || null,
            name: document.getElementById('inc-name').value,
            amount: document.getElementById('inc-amount').value,
            frequency: document.getElementById('inc-freq').value,
            start_date: document.getElementById('inc-start').value,
          },
        });
        await refreshAllData();
        showToast('Regla de ingreso creada (12 meses proyectados)');
      } catch (err) { showToast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-exec-tx]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiFetch(`/transactions/${b.getAttribute('data-exec-tx')}/execute`, { method: 'POST', idempotent: true });
          await refreshAllData();
          showToast('Ingreso aplicado a saldo real');
        } catch (err) { showToast(err.message, 'error'); }
      };
    });
  }

  function renderExpenses(el) {
    const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMXN(a.current_balance)})</option>`).join('');
    const cardOpts = state.cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (Disp: ${fmtMXN(c.available_credit)})</option>`).join('');
    const catOpts = state.categories.filter((c) => c.type === 'expense').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Gastos y Libro Mayor (${state.transactions.length})</h2><p class="section-subtitle">Registro idempotente con detección de duplicados y reversión segura</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="exp-form" class="form-grid">
          <div class="form-group"><label>Método de Pago</label><select id="exp-method" class="form-control"><option value="debito">Débito</option><option value="efectivo">Efectivo</option><option value="tarjeta_credito">Tarjeta de Crédito</option></select></div>
          <div class="form-group"><label>Cuenta (Débito/Efectivo)</label><select id="exp-acc" class="form-control">${accOpts}</select></div>
          <div class="form-group"><label>Tarjeta (Crédito)</label><select id="exp-card" class="form-control">${cardOpts}</select></div>
          <div class="form-group"><label>Categoría</label><select id="exp-cat" class="form-control">${catOpts}</select></div>
          <div class="form-group"><label>Monto (MXN)</label><input id="exp-amount" class="form-control" placeholder="150.00" required /></div>
          <div class="form-group"><label>Descripción</label><input id="exp-desc" class="form-control" placeholder="Ej. Despensa" required /></div>
          <div class="form-group"><label>Comercio</label><input id="exp-merchant" class="form-control" placeholder="Opcional" /></div>
          <div class="form-group"><label>Fecha</label><input id="exp-date" type="date" class="form-control" value="${new Date().toISOString().slice(0, 10)}" required /></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" id="btn-create-exp" class="btn btn-primary">Registrar Gasto</button></div>
        </form>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Método</th><th>Monto</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>
              ${state.transactions.slice(0, 40).map((t) => `
                <tr>
                  <td>${esc(t.date)}</td>
                  <td>${esc(t.type)}</td>
                  <td><strong>${esc(t.description)}</strong></td>
                  <td>${esc(t.payment_method)}</td>
                  <td><strong>${fmtMXN(t.amount)}</strong></td>
                  <td><span class="badge ${t.status === 'completed' ? 'badge-success' : t.status === 'cancelled' ? 'badge-danger' : 'badge-warn'}">${esc(t.status)}</span></td>
                  <td>${t.status === 'completed' ? `<button class="btn btn-danger btn-sm" data-cancel-tx="${esc(t.id)}">Cancelar</button>` : '-'}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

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
        merchant: document.getElementById('exp-merchant').value || '',
        payment_method: method,
        date: document.getElementById('exp-date').value,
      };
      if (!navigator.onLine && window.FinanzasOfflineDB) {
        await window.FinanzasOfflineDB.enqueueMutation(state.user.id, {
          entity_name: 'transaction',
          operation_type: 'CREATE',
          payload,
        });
        await refreshAllData();
        showToast('Sin conexión: gasto encolado en IndexedDB');
        return;
      }
      try {
        const res = await apiFetch('/expenses', { method: 'POST', idempotent: true, body: payload });
        await refreshAllData();
        showToast(res.low_balance_alert ? 'Gasto registrado (Alerta: saldo bajo < $500.00)' : 'Gasto registrado');
      } catch (err) { showToast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-cancel-tx]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiFetch(`/transactions/${b.getAttribute('data-cancel-tx')}/cancel`, { method: 'POST', idempotent: true });
          await refreshAllData();
          showToast('Transacción cancelada y saldo revertido');
        } catch (err) { showToast(err.message, 'error'); }
      };
    });
  }

  function renderCategories(el) {
    const expCats = state.categories.filter((c) => c.type === 'expense');
    const incCats = state.categories.filter((c) => c.type === 'income');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Categorías (${state.categories.length})</h2><p class="section-subtitle">Catálogo base mexicano (14 de gasto + 9 de ingreso) extensible por usuario</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="cat-form" class="form-grid">
          <div class="form-group"><label>Nombre</label><input id="cat-name" class="form-control" placeholder="Nueva categoría" required /></div>
          <div class="form-group"><label>Tipo</label><select id="cat-type" class="form-control"><option value="expense">Gasto</option><option value="income">Ingreso</option></select></div>
          <div class="form-group"><label>Color</label><input id="cat-color" type="color" class="form-control" value="#10b981" style="height:38px;" /></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">Agregar Categoría</button></div>
        </form>
      </div>
      <div class="grid-2">
        <div class="card"><h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Gastos (${expCats.length})</h3>
          <div class="table-wrap"><table class="data-table"><tbody>${expCats.map((c) => `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(c.color)};margin-right:8px;"></span>${esc(c.name)}</td><td style="text-align:right;"><button class="btn btn-outline btn-sm" data-del-cat="${esc(c.id)}">Eliminar</button></td></tr>`).join('')}</tbody></table></div>
        </div>
        <div class="card"><h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Ingresos (${incCats.length})</h3>
          <div class="table-wrap"><table class="data-table"><tbody>${incCats.map((c) => `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(c.color)};margin-right:8px;"></span>${esc(c.name)}</td><td style="text-align:right;"><button class="btn btn-outline btn-sm" data-del-cat="${esc(c.id)}">Eliminar</button></td></tr>`).join('')}</tbody></table></div>
        </div>
      </div>`;
    document.getElementById('cat-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/categories', {
          method: 'POST',
          body: {
            name: document.getElementById('cat-name').value,
            type: document.getElementById('cat-type').value,
            color: document.getElementById('cat-color').value,
          },
        });
        await refreshAllData();
        showToast('Categoría creada');
      } catch (err) { showToast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-del-cat]').forEach((b) => {
      b.onclick = async () => {
        try {
          await apiFetch(`/categories/${b.getAttribute('data-del-cat')}`, { method: 'DELETE' });
          await refreshAllData();
          showToast('Categoría eliminada');
        } catch (err) { showToast(err.message, 'error'); }
      };
    });
  }

  function renderCards(el) {
    const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMXN(a.current_balance)})</option>`).join('');
    const cardOpts = state.cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (Deuda: ${fmtMXN(c.current_balance)})</option>`).join('');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Tarjetas de Crédito (${state.cards.length})</h2><p class="section-subtitle">Solo últimos 4 dígitos (prohibido PAN/CVV/NIP); cálculo de fecha de corte y pago</p></div></div>
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Registrar Tarjeta</h3>
          <form id="crd-form" class="form-grid">
            <div class="form-group"><label>Banco</label><input id="crd-bank" class="form-control" placeholder="BBVA / Banamex" required /></div>
            <div class="form-group"><label>Nombre</label><input id="crd-name" class="form-control" placeholder="Oro / Platinum" required /></div>
            <div class="form-group"><label>Últimos 4</label><input id="crd-last4" class="form-control" maxlength="4" placeholder="1234" /></div>
            <div class="form-group"><label>Límite (MXN)</label><input id="crd-limit" class="form-control" placeholder="25000.00" required /></div>
            <div class="form-group"><label>Día de corte</label><input id="crd-cut" type="number" class="form-control" min="1" max="31" value="15" required /></div>
            <div class="form-group" style="justify-content:flex-end;"><button type="submit" id="btn-create-crd" class="btn btn-primary">Agregar Tarjeta</button></div>
          </form>
        </div>

        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.65rem;">Pagar Tarjeta (Conciliación FIFO MSI)</h3>
          <form id="pay-form" class="form-grid">
            <div class="form-group"><label>Tarjeta</label><select id="pay-card" class="form-control">${cardOpts}</select></div>
            <div class="form-group"><label>Desde Cuenta</label><select id="pay-acc" class="form-control">${accOpts}</select></div>
            <div class="form-group"><label>Monto</label><input id="pay-amt" class="form-control" placeholder="1500.00" required /></div>
            <div class="form-group"><label>Fecha</label><input id="pay-date" type="date" class="form-control" value="${new Date().toISOString().slice(0, 10)}" required /></div>
            <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-navy" ${state.cards.length === 0 || state.accounts.length === 0 ? 'disabled' : ''}>Ejecutar Pago</button></div>
          </form>
        </div>
      </div>

      <div class="kpi-grid">
        ${state.cards.map((c) => {
          const st = state.cardStatements[c.id];
          return `
            <div class="card kpi-card kpi-blue">
              <div class="kpi-label">${esc(c.bank)} · **** ${esc(c.last_four || '----')}</div>
              <div class="kpi-value">${esc(c.name)}</div>
              <div class="kpi-sub">Deuda: <strong>${fmtMXN(c.current_balance)}</strong> / Límite: ${fmtMXN(c.credit_limit)}</div>
              <div class="kpi-sub">Disponible: <strong>${fmtMXN(c.available_credit)}</strong> · Corte día ${esc(c.cut_day)}</div>
              ${st ? `<div class="kpi-sub">Próx. corte: ${esc(st.next_cut_date)} · Límite pago: ${esc(st.payment_due_date)}</div>` : ''}
              <button class="btn btn-outline btn-sm" data-stmt="${esc(c.id)}" style="margin-top:0.45rem;">Ver Corte y Fecha Límite</button>
            </div>`;
        }).join('')}
      </div>`;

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
        showToast('Tarjeta agregada');
      } catch (err) { showToast(err.message, 'error'); }
    };
    document.getElementById('pay-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const cardId = document.getElementById('pay-card').value;
        const res = await apiFetch(`/cards/${cardId}/payments`, {
          method: 'POST',
          idempotent: true,
          body: {
            from_account_id: document.getElementById('pay-acc').value,
            amount: document.getElementById('pay-amt').value,
            payment_date: document.getElementById('pay-date').value,
            allocation_type: 'saldo_actual',
          },
        });
        await refreshAllData();
        showToast(`Pago aplicado (${res.reconciled_msi_installments_count} cuotas MSI conciliadas)`);
      } catch (err) { showToast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-stmt]').forEach((b) => {
      b.onclick = async () => {
        try {
          const cid = b.getAttribute('data-stmt');
          state.cardStatements[cid] = await apiFetch(`/cards/${cid}/statement`);
          render();
        } catch (err) { showToast(err.message, 'error'); }
      };
    });
  }

  function renderMsi(el) {
    const cardOpts = state.cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    const accOpts = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Meses Sin Intereses (${state.msiPurchases.length})</h2><p class="section-subtitle">Absorción exacta de centavos en la última cuota, regla retroactiva y liquidación anticipada</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="msi-form" class="form-grid">
          <div class="form-group"><label>Tarjeta</label><select id="msi-card" class="form-control">${cardOpts}</select></div>
          <div class="form-group"><label>Concepto</label><input id="msi-name" class="form-control" placeholder="Laptop / Vuelo" required /></div>
          <div class="form-group"><label>Monto Total</label><input id="msi-amount" class="form-control" placeholder="12000.00" required /></div>
          <div class="form-group"><label>Plazo (meses)</label><input id="msi-months" type="number" min="2" max="48" value="12" class="form-control" required /></div>
          <div class="form-group"><label>Fecha Compra</label><input id="msi-pdate" type="date" value="${new Date().toISOString().slice(0, 10)}" class="form-control" required /></div>
          <div class="form-group"><label>1ra Cuota</label><input id="msi-fdate" type="date" value="${new Date().toISOString().slice(0, 10)}" class="form-control" required /></div>
          <div class="form-group"><label><input id="msi-auto" type="checkbox" checked /> Auto-marcar cuotas pasadas como pagadas</label></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary" ${state.cards.length === 0 ? 'disabled' : ''}>Crear Plan MSI</button></div>
        </form>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Concepto</th><th>Total</th><th>Plazo</th><th>Deuda Pendiente</th><th>Estado</th><th>Liquidar Anticipado</th></tr></thead>
            <tbody>
              ${state.msiPurchases.map((p) => `
                <tr>
                  <td><strong>${esc(p.name)}</strong></td>
                  <td>${fmtMXN(p.total_amount)}</td>
                  <td>${esc(p.total_months)} meses</td>
                  <td><strong>${fmtMXN(p.remaining_debt)}</strong></td>
                  <td><span class="badge ${p.status === 'completed' ? 'badge-success' : 'badge-info'}">${esc(p.status)}</span></td>
                  <td>${p.status === 'active' && state.accounts.length > 0 ? `<div style="display:flex;gap:4px;"><select class="form-control" id="payoff-acc-${esc(p.id)}" style="width:140px;padding:0.25rem;">${accOpts}</select><button class="btn btn-navy btn-sm" data-payoff="${esc(p.id)}">Liquidar</button></div>` : '-'}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    document.getElementById('msi-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/msi/purchases', {
          method: 'POST',
          idempotent: true,
          body: {
            card_id: document.getElementById('msi-card').value,
            name: document.getElementById('msi-name').value,
            total_amount: document.getElementById('msi-amount').value,
            total_months: Number(document.getElementById('msi-months').value),
            purchase_date: document.getElementById('msi-pdate').value,
            first_installment_date: document.getElementById('msi-fdate').value,
            auto_mark_past_paid: document.getElementById('msi-auto').checked,
          },
        });
        await refreshAllData();
        showToast('Compra MSI registrada');
      } catch (err) { showToast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-payoff]').forEach((b) => {
      b.onclick = async () => {
        try {
          const pid = b.getAttribute('data-payoff');
          const accId = document.getElementById(`payoff-acc-${pid}`).value;
          await apiFetch(`/msi/purchases/${pid}/early-payoff`, {
            method: 'POST',
            idempotent: true,
            body: { from_account_id: accId, payment_date: new Date().toISOString().slice(0, 10) },
          });
          await refreshAllData();
          showToast('Plan MSI liquidado anticipadamente');
        } catch (err) { showToast(err.message, 'error'); }
      };
    });
  }

  function renderBudgets(el) {
    const expCats = state.categories.filter((c) => c.type === 'expense').map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    el.innerHTML = `
      <div class="section-header"><div><h2 class="section-title">Presupuestos (${esc(state.monthYear)})</h2><p class="section-subtitle">Alertas automáticas al 70%, 90% y 100% del límite</p></div></div>
      <div class="card" style="margin-bottom:1rem;">
        <form id="bdg-form" class="form-grid">
          <div class="form-group"><label>Nombre</label><input id="bdg-name" class="form-control" placeholder="Súper mensual" required /></div>
          <div class="form-group"><label>Categoría</label><select id="bdg-cat" class="form-control">${expCats}</select></div>
          <div class="form-group"><label>Límite (MXN)</label><input id="bdg-limit" class="form-control" placeholder="4500.00" required /></div>
          <div class="form-group"><label>Mes</label><input id="bdg-month" type="month" class="form-control" value="${esc(state.monthYear)}" required /></div>
          <div class="form-group" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">Guardar Presupuesto</button></div>
        </form>
      </div>
      <div class="kpi-grid">
        ${state.budgets.map((b) => {
          const pct = Math.min(100, Number(b.percentage_spent || 0));
          const barCls = b.alert_level === 'exceeded' || b.alert_level === 'warning_90' ? 'danger' : b.alert_level === 'warning_70' ? 'warn' : '';
          return `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
                <strong>${esc(b.name)}</strong>
                <span class="badge ${barCls === 'danger' ? 'badge-danger' : barCls === 'warn' ? 'badge-warn' : 'badge-success'}">${esc(b.alert_level)}</span>
              </div>
              <div class="kpi-sub" style="margin-bottom:0.4rem;">${esc(b.category_name)} · Gastado ${fmtMXN(b.spent_amount)} de ${fmtMXN(b.limit_amount)}</div>
              <div class="progress-track"><div class="progress-fill ${barCls}" style="width:${pct}%;"></div></div>
            </div>`;
        }).join('')}
      </div>`;

    document.getElementById('bdg-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/budgets', {
          method: 'POST',
          body: {
            name: document.getElementById('bdg-name').value,
            category_id: document.getElementById('bdg-cat').value,
            limit_amount: document.getElementById('bdg-limit').value,
            month_year: document.getElementById('bdg-month').value,
          },
        });
        await refreshAllData();
        showToast('Presupuesto guardado');
      } catch (err) { showToast(err.message, 'error'); }
    };
  }

  function renderOffline(el) {
    el.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Cola Offline IndexedDB (${state.pendingQueue.length} pendientes)</h2>
          <p class="section-subtitle">Persistencia local resiliente por usuario y sincronización idempotente</p>
        </div>
        <div style="display:flex;gap:0.5rem;">
          <button id="btn-sync-now" class="btn btn-primary">Sincronizar Pendientes</button>
          <button id="btn-pull-now" class="btn btn-outline">Descargar Delta</button>
        </div>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Entidad</th><th>Operación</th><th>Estado</th><th>Detalle</th><th>Fecha</th></tr></thead>
            <tbody>
              ${state.allQueue.length === 0 ? '<tr><td colspan="5">Sin mutaciones registradas en IndexedDB.</td></tr>' : state.allQueue.map((m) => `
                <tr>
                  <td>${esc(m.entity_name)}</td>
                  <td>${esc(m.operation_type)}</td>
                  <td><span class="badge ${m.status === 'synchronized' ? 'badge-success' : m.status === 'pending' ? 'badge-warn' : 'badge-danger'}">${esc(m.status)}</span></td>
                  <td>${esc(m.error_detail || '-')}</td>
                  <td>${esc(m.created_at)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    document.getElementById('btn-sync-now').onclick = syncPendingOfflineQueue;
    document.getElementById('btn-pull-now').onclick = refreshAllData;
  }

  window.addEventListener('online', () => { state.online = true; syncPendingOfflineQueue(); });
  window.addEventListener('offline', () => { state.online = false; render(); });
  window.addEventListener('resize', () => {
    const desktop = window.innerWidth >= 1025;
    if (state.sidebarExpanded !== desktop && state.token) {
      state.sidebarExpanded = desktop;
      render();
    }
  });

  registerServiceWorker();
  if (state.token && state.user) {
    refreshAllData();
  } else {
    render();
  }
})();
