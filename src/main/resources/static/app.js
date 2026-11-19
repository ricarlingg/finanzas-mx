/**
 * FinanzasMX — Aplicación Web Integral de Finanzas Personales para México (MXN / es-MX)
 * Incluye navegación completa por los 13 módulos, 8 gráficos vectoriales interactivos,
 * motor contable de precisión, calendarios (mensual/semanal/diario), proyecciones (3/6/12m)
 * y exportación real a CSV, Excel (.xlsx) y PDF.
 */

const State = {
  token: localStorage.getItem("finanzas_mx_token") || null,
  user: null,
  theme: localStorage.getItem("finanzas_mx_theme") || "dark",
  activeSection: "dashboard",
  sidebarOpen: false,
  dashboardPeriod: "current_month",
  customStart: "",
  customEnd: "",
  calendarYear: new Date().getFullYear(),
  calendarMonth: new Date().getMonth(), // 0 = Enero ... 11 = Diciembre
  calendarView: "month", // 'month' | 'multi_month' | 'week' | 'day'
  calendarFilterType: "",
  calendarFilterAccount: "",
  calendarFilterCard: "",
  calendarFilterStatus: "",
  projectionMonths: 6,
  projectionScenario: "esperado",
  disabledIncomeIds: [],
  includeOptionalExpenses: true,
  txFilters: {
    search: "",
    type: "",
    status: "",
    category_id: "",
    account_id: "",
    card_id: "",
    min_amount: "",
    max_amount: "",
    start_date: "",
    end_date: "",
  },
  selectedCardId: null,
  insuranceFilterType: "",
  cache: {
    categories: [],
    accounts: [],
    cards: [],
    cardsSummary: {},
    dashboard: null,
    incomes: null,
    transactions: [],
    templates: [],
    msi: null,
    calendar: null,
    projection: null,
    budgets: null,
    loans: null,
    insurances: null,
    savings: null,
    reports: null,
    notifications: null,
    auditLogs: [],
  },
};

document.documentElement.setAttribute("data-theme", State.theme);

// Formateadores Regionales México (MXN y es-MX)
const fmtMXN = (val) => {
  const num = Number(val || 0);
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

const fmtDateMX = (isoStr) => {
  if (!isoStr) return "-";
  const clean = String(isoStr).slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const todayISO = () => new Date().toISOString().slice(0, 10);

function showToast(msg, isError = false) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${isError ? "error" : ""}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function apiFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (State.token) {
    headers["Authorization"] = `Bearer ${State.token}`;
  }
  const resp = await fetch(path, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401) {
      State.token = null;
      State.user = null;
      localStorage.removeItem("finanzas_mx_token");
      renderApp();
    }
    throw new Error(data.error || `Error HTTP ${resp.status}`);
  }
  return data;
}

// ============================================================================
// GENERADORES DE GRÁFICOS VECTORIALES SVG INTERACTIVOS
// ============================================================================
function renderBarComparisonChart(series) {
  if (!series || !series.length) {
    return `<p class="section-subtitle">Sin datos registrados en este periodo.</p>`;
  }
  const maxVal = Math.max(...series.map((s) => Math.max(s.income || 0, s.expenses || 0)), 100);
  const width = 560;
  const height = 210;
  const padLeft = 55;
  const padBottom = 30;
  const chartW = width - padLeft - 20;
  const chartH = height - padBottom - 20;
  const groupW = chartW / series.length;

  let bars = "";
  series.forEach((item, i) => {
    const xBase = padLeft + i * groupW + groupW * 0.16;
    const w = Math.max(10, groupW * 0.3);
    const hInc = Math.round(((item.income || 0) / maxVal) * chartH);
    const hExp = Math.round(((item.expenses || 0) / maxVal) * chartH);
    const yInc = 15 + (chartH - hInc);
    const yExp = 15 + (chartH - hExp);
    bars += `
      <rect x="${xBase}" y="${yInc}" width="${w}" height="${hInc}" rx="4" fill="#10b981">
        <title>${item.month} Ingresos: ${fmtMXN(item.income)}</title>
      </rect>
      <rect x="${xBase + w + 4}" y="${yExp}" width="${w}" height="${hExp}" rx="4" fill="#ef4444">
        <title>${item.month} Gastos: ${fmtMXN(item.expenses)}</title>
      </rect>
      <text x="${xBase + w}" y="${height - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${item.month}</text>
    `;
  });

  return `
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;">
      <line x1="${padLeft}" y1="15" x2="${padLeft}" y2="${15 + chartH}" stroke="var(--border-subtle)" />
      <line x1="${padLeft}" y1="${15 + chartH}" x2="${width - 15}" y2="${15 + chartH}" stroke="var(--border-subtle)" />
      <text x="6" y="25" fill="var(--text-muted)" font-size="9">${fmtMXN(maxVal)}</text>
      <text x="6" y="${15 + chartH}" fill="var(--text-muted)" font-size="9">$0</text>
      ${bars}
    </svg>
    <div style="display:flex;gap:1rem;font-size:0.76rem;color:var(--text-secondary);margin-top:0.35rem;">
      <span><strong style="color:#10b981;">●</strong> Ingresos recibidos</span>
      <span><strong style="color:#ef4444;">●</strong> Gastos económicos</span>
    </div>
  `;
}

function renderHorizontalCategoryChart(items) {
  if (!items || !items.length) {
    return `<p class="section-subtitle">No hay gastos por categoría en el periodo.</p>`;
  }
  const total = items.reduce((acc, x) => acc + (x.amount || 0), 0) || 1;
  return items
    .slice(0, 7)
    .map((it) => {
      const pct = Math.min(100, Math.round((it.amount / total) * 1000) / 10);
      return `
      <div style="margin-bottom:0.65rem;">
        <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:0.2rem;">
          <span><strong style="color:${it.color || "#10b981"};">●</strong> ${it.category}</span>
          <span><strong>${fmtMXN(it.amount)}</strong> (${pct}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;background:${it.color || "#10b981"};"></div>
        </div>
      </div>
    `;
    })
    .join("");
}

function renderLineProjectionChart(monthlyProjection) {
  if (!monthlyProjection || !monthlyProjection.length) {
    return `<p class="section-subtitle">Sin proyección disponible.</p>`;
  }
  const vals = monthlyProjection.map((m) => m.projected_balance || 0);
  const minV = Math.min(0, ...vals);
  const maxV = Math.max(1000, ...vals);
  const range = Math.max(1, maxV - minV);
  const width = 560;
  const height = 200;
  const padL = 60;
  const padB = 28;
  const chartW = width - padL - 25;
  const chartH = height - padB - 20;

  const pts = monthlyProjection.map((m, idx) => {
    const x = padL + (idx / Math.max(1, monthlyProjection.length - 1)) * chartW;
    const y = 15 + chartH - ((m.projected_balance - minV) / range) * chartH;
    return { x, y, m };
  });

  const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const zeroY = 15 + chartH - ((0 - minV) / range) * chartH;

  return `
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;">
      <line x1="${padL}" y1="${zeroY}" x2="${width - 20}" y2="${zeroY}" stroke="rgba(239,68,68,0.4)" stroke-dasharray="4 4" />
      <polyline fill="none" stroke="#10b981" stroke-width="3" points="${polyPoints}" />
      ${pts
        .map(
          (p) => `
        <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${p.m.projected_balance < 0 ? "#ef4444" : "#10b981"}">
          <title>${p.m.month}: Saldo proyectado ${fmtMXN(p.m.projected_balance)}</title>
        </circle>
        <text x="${p.x}" y="${height - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${p.m.month}</text>
      `
        )
        .join("")}
      <text x="5" y="24" fill="var(--text-muted)" font-size="9">${fmtMXN(maxV)}</text>
      <text x="5" y="${zeroY}" fill="#ef4444" font-size="9">$0</text>
    </svg>
  `;
}

// ============================================================================
// CARGA DE DATOS CENTRAL
// ============================================================================
async function loadBaseData() {
  if (!State.token) return;
  try {
    const [meRes, catRes, accRes, cardRes, notifRes] = await Promise.all([
      apiFetch("/api/auth/me"),
      apiFetch("/api/categories"),
      apiFetch("/api/accounts?include_archived=1"),
      apiFetch("/api/cards"),
      apiFetch("/api/notifications"),
    ]);
    State.user = meRes.user;
    State.cache.categories = catRes.categories || [];
    State.cache.accounts = accRes.accounts || [];
    State.cache.cards = cardRes.cards || [];
    State.cache.cardsSummary = cardRes.summary || {};
    State.cache.notifications = notifRes;
    if (State.user && State.user.theme) {
      State.theme = State.user.theme;
      document.documentElement.setAttribute("data-theme", State.theme);
    }
    await loadSectionData(State.activeSection);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function loadSectionData(section) {
  if (!State.token) return;
  try {
    if (section === "dashboard" || section === "dashboard_avanzado") {
      const q = new URLSearchParams({
        period: State.dashboardPeriod,
        start_date: State.customStart,
        end_date: State.customEnd,
      });
      State.cache.dashboard = await apiFetch(`/api/dashboard?${q.toString()}`);
    } else if (section === "movimientos" || section === "gastos") {
      const q = new URLSearchParams();
      Object.entries(State.txFilters).forEach(([k, v]) => {
        if (v !== "" && v !== null) q.set(k, v);
      });
      const res = await apiFetch(`/api/transactions?${q.toString()}`);
      State.cache.transactions = res.transactions || [];
      State.cache.templates = res.templates || [];
    } else if (section === "ingresos") {
      State.cache.incomes = await apiFetch("/api/incomes");
    } else if (section === "cuentas") {
      const accRes = await apiFetch("/api/accounts?include_archived=1");
      State.cache.accounts = accRes.accounts || [];
    } else if (section === "tarjetas") {
      const cardRes = await apiFetch("/api/cards");
      State.cache.cards = cardRes.cards || [];
      State.cache.cardsSummary = cardRes.summary || {};
    } else if (section === "msi") {
      State.cache.msi = await apiFetch("/api/msi");
    } else if (section === "calendario") {
      const y = State.calendarYear;
      const m = State.calendarMonth; // 0-indexed
      const startIso = `${y}-${String(m + 1).padStart(2, "0")}-01`;
      const spanMonths = State.calendarView === "multi_month" ? 3 : 1;
      const endDt = new Date(y, m + spanMonths, 0); // último día del mes final
      const endIso = `${endDt.getFullYear()}-${String(endDt.getMonth() + 1).padStart(2, "0")}-${String(endDt.getDate()).padStart(2, "0")}`;

      const q = new URLSearchParams({
        start_date: startIso,
        end_date: endIso,
      });
      if (State.calendarFilterType) q.set("event_type", State.calendarFilterType);
      if (State.calendarFilterAccount) q.set("account_id", State.calendarFilterAccount);
      if (State.calendarFilterCard) q.set("card_id", State.calendarFilterCard);
      if (State.calendarFilterStatus) q.set("status", State.calendarFilterStatus);
      State.cache.calendar = await apiFetch(`/api/calendar?${q.toString()}`);
    } else if (section === "proyecciones") {
      const q = new URLSearchParams({
        months: String(State.projectionMonths),
        scenario: State.projectionScenario,
        disabled_income_ids: State.disabledIncomeIds.join(","),
        include_optional_expenses: State.includeOptionalExpenses ? "1" : "0",
      });
      State.cache.projection = await apiFetch(`/api/projections?${q.toString()}`);
    } else if (section === "presupuestos") {
      State.cache.budgets = await apiFetch("/api/budgets");
    } else if (section === "deudas") {
      State.cache.loans = await apiFetch("/api/loans");
    } else if (section === "seguros") {
      State.cache.insurances = await apiFetch("/api/insurances");
    } else if (section === "ahorro") {
      State.cache.savings = await apiFetch("/api/savings");
    } else if (section === "reportes") {
      const q = new URLSearchParams({
        period: State.dashboardPeriod,
        start_date: State.customStart,
        end_date: State.customEnd,
      });
      State.cache.reports = await apiFetch(`/api/reports?${q.toString()}`);
    } else if (section === "configuracion") {
      const [notifRes, audRes] = await Promise.all([apiFetch("/api/notifications"), apiFetch("/api/audit")]);
      State.cache.notifications = notifRes;
      State.cache.auditLogs = audRes.audit_logs || [];
    }
    renderApp();
  } catch (err) {
    showToast(err.message, true);
  }
}

function navigateTo(section) {
  State.activeSection = section;
  State.sidebarOpen = false;
  loadSectionData(section);
}

function toggleTheme() {
  State.theme = State.theme === "dark" ? "light" : "dark";
  localStorage.setItem("finanzas_mx_theme", State.theme);
  document.documentElement.setAttribute("data-theme", State.theme);
  if (State.token) {
    apiFetch("/api/settings", { method: "POST", body: JSON.stringify({ theme: State.theme }) }).catch(() => {});
  }
  renderApp();
}

// ============================================================================
// PANTALLA DE AUTENTICACIÓN (Login / Registro / Demo México)
// ============================================================================
function renderAuthView() {
  return `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="brand-logo" style="margin-bottom:0.5rem;">
          <span class="brand-badge">MX</span>
          <span>FinanzasMX</span>
        </div>
        <p class="section-subtitle" style="margin-bottom:1.5rem;">
          Plataforma integral de finanzas personales, nómina mexicana, tarjetas de crédito, MSI y proyección de flujo de efectivo.
        </p>

        <div style="margin-bottom:1.25rem;">
          <button class="btn btn-primary" style="width:100%;padding:0.75rem;" onclick="handleDemoLogin()">
            🚀 Entrar con Perfil Demostrativo México (Datos Precargados)
          </button>
        </div>

        <div style="text-align:center;font-size:0.75rem;color:var(--text-muted);margin:1rem 0;">— O INICIA SESIÓN / REGÍSTRATE —</div>

        <form onsubmit="handleLoginSubmit(event)">
          <div class="form-group">
            <label>Correo electrónico</label>
            <input type="email" id="auth-email" class="form-control" placeholder="tu@correo.mx" value="demo@finanzasmx.com" required />
          </div>
          <div class="form-group">
            <label>Contraseña</label>
            <input type="password" id="auth-password" class="form-control" placeholder="••••••••" value="DemoMX2026!" required />
          </div>
          <div class="form-group">
            <label>Nombre completo (solo si creas cuenta nueva)</label>
            <input type="text" id="auth-name" class="form-control" placeholder="Ej. Sofía Hernández" />
          </div>
          <div style="display:flex;gap:0.6rem;margin-top:1rem;">
            <button type="submit" class="btn btn-navy" style="flex:1;">Iniciar Sesión</button>
            <button type="button" class="btn btn-outline" style="flex:1;" onclick="handleRegisterSubmit()">Crear Cuenta</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function handleDemoLogin() {
  try {
    const res = await apiFetch("/api/auth/demo-login", { method: "POST", body: "{}" });
    State.token = res.token;
    State.user = res.user;
    localStorage.setItem("finanzas_mx_token", res.token);
    showToast(`Bienvenido, ${res.user.name}`);
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  try {
    const email = document.getElementById("auth-email").value;
    const password = document.getElementById("auth-password").value;
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    State.token = res.token;
    State.user = res.user;
    localStorage.setItem("finanzas_mx_token", res.token);
    showToast("Sesión iniciada correctamente");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleRegisterSubmit() {
  try {
    const email = document.getElementById("auth-email").value;
    const password = document.getElementById("auth-password").value;
    const name = document.getElementById("auth-name").value || "Usuario México";
    const res = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name, theme: State.theme }),
    });
    State.token = res.token;
    State.user = res.user;
    localStorage.setItem("finanzas_mx_token", res.token);
    showToast("Cuenta creada exitosamente en MXN");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleLogout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST", body: "{}" });
  } catch (_) {}
  State.token = null;
  State.user = null;
  localStorage.removeItem("finanzas_mx_token");
  renderApp();
}

// ============================================================================
// SECCIÓN 1A: DASHBOARD PRINCIPAL SIMPLIFICADO (Vista Rápida y Clara)
// ============================================================================
function renderDashboardSection() {
  const d = State.cache.dashboard;
  if (!d) return `<div class="card">Cargando resumen financiero...</div>`;
  const k = d.kpis;
  const ch = d.charts;
  const alerts = (d.alerts || []).slice(0, 4);
  const upcoming = (d.upcoming_events || []).slice(0, 5);

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Resumen de Tus Finanzas</h1>
        <p class="section-subtitle">Vista simple del mes actual • Lo esencial de tu dinero hoy</p>
      </div>
      <button class="btn btn-outline btn-sm" onclick="navigateTo('dashboard_avanzado')">
        🔬 Ver Dashboards Avanzados
      </button>
    </div>

    <!-- 4 Indicadores Esenciales y Fáciles de Leer -->
    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Dinero Disponible Hoy</span>
        <span class="kpi-value">${fmtMXN(k.consolidated_cash_balance)}</span>
        <span class="kpi-sub">Total en tus cuentas y efectivo</span>
      </div>

      <div class="card kpi-card" style="border-color:rgba(16,185,129,0.35);">
        <span class="kpi-label">Libre para Gastar</span>
        <span class="kpi-value" style="color:var(--emerald);">${fmtMXN(k.safe_to_spend)}</span>
        <span class="kpi-sub">Apartando ${fmtMXN(k.immediate_obligations_30d)} de próximos pagos</span>
      </div>

      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Gastos de Este Mes</span>
        <span class="kpi-value">${fmtMXN(k.expenses_period)}</span>
        <span class="kpi-sub">Ingresos recibidos: ${fmtMXN(k.received_income_period)}</span>
      </div>

      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Próximo Pago de Tarjetas</span>
        <span class="kpi-value">${fmtMXN(k.upcoming_card_payment)}</span>
        <span class="kpi-sub">Deuda total TDC: ${fmtMXN(k.total_card_debt)}</span>
      </div>
    </div>

    <div class="grid-2">
      <!-- En qué has gastado este mes -->
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.75rem;">
          <h3 style="font-size:0.95rem;">📊 ¿En qué has gastado este mes?</h3>
          <button class="btn btn-outline btn-sm" onclick="navigateTo('gastos')">Ver Gastos</button>
        </div>
        ${renderHorizontalCategoryChart(ch.expenses_by_category)}
      </div>

      <!-- Próximos pagos y vencimientos cercanos -->
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.75rem;">
          <h3 style="font-size:0.95rem;">📅 Próximos Pagos y Movimientos</h3>
          <button class="btn btn-outline btn-sm" onclick="navigateTo('calendario')">Calendario</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.45rem;">
          ${
            upcoming.length
              ? upcoming
                  .map(
                    (ev) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.55rem 0.7rem;background:var(--bg-input);border-radius:8px;font-size:0.8rem;">
                <div style="min-width:0;">
                  <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;">${ev.title}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted);">${fmtDateMX(ev.date)} • ${ev.event_type}</div>
                </div>
                <strong style="color:${ev.direction === "inflow" ? "var(--emerald)" : "var(--text-primary)"};flex-shrink:0;">
                  ${ev.direction === "inflow" ? "+" : ""}${fmtMXN(ev.amount)}
                </strong>
              </div>
            `
                  )
                  .join("")
              : `<p class="section-subtitle">No tienes pagos próximos programados.</p>`
          }
        </div>
      </div>
    </div>

    ${
      alerts.length
        ? `
      <div class="card" style="margin-bottom:1rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.65rem;">
          <h3 style="font-size:0.92rem;">🔔 Avisos Importantes</h3>
          <button class="btn btn-outline btn-sm" onclick="navigateTo('dashboard_avanzado')">Ir a Analítica Avanzada →</button>
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          ${alerts
            .map(
              (al) => `
            <div style="padding:0.6rem 0.75rem;border-radius:8px;background:var(--bg-input);border-left:3px solid ${
              al.priority === "critical" ? "var(--red)" : al.priority === "high" ? "var(--amber)" : "var(--emerald)"
            };">
              <div style="font-size:0.8rem;font-weight:700;">${al.title}</div>
              <div style="font-size:0.74rem;color:var(--text-secondary);margin-top:0.15rem;">${al.message}</div>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `
        : ""
    }
  `;
}

// ============================================================================
// SECCIÓN 1B: DASHBOARDS AVANZADOS Y ANALÍTICA DETALLADA
// ============================================================================
function renderAdvancedDashboardSection() {
  const d = State.cache.dashboard;
  if (!d) return `<div class="card">Cargando dashboards avanzados...</div>`;
  const k = d.kpis;
  const ch = d.charts;
  const alerts = d.alerts || [];

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Dashboards Avanzados y Analítica Detallada</h1>
        <p class="section-subtitle">11 KPIs contables, comparativas históricas, utilización de crédito, MSI, flujo proyectado y desglose por naturaleza</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center;">
        <button class="btn btn-outline btn-sm" onclick="navigateTo('dashboard')">← Volver al Resumen Simple</button>
        <select class="form-control" style="width:auto;" onchange="handlePeriodChange(this.value)">
          <option value="current_month" ${State.dashboardPeriod === "current_month" ? "selected" : ""}>Mes actual</option>
          <option value="previous_month" ${State.dashboardPeriod === "previous_month" ? "selected" : ""}>Mes anterior</option>
          <option value="last_3_months" ${State.dashboardPeriod === "last_3_months" ? "selected" : ""}>Últimos 3 meses</option>
          <option value="last_6_months" ${State.dashboardPeriod === "last_6_months" ? "selected" : ""}>Últimos 6 meses</option>
          <option value="current_year" ${State.dashboardPeriod === "current_year" ? "selected" : ""}>Año actual</option>
          <option value="custom" ${State.dashboardPeriod === "custom" ? "selected" : ""}>Rango personalizado</option>
        </select>
        ${
          State.dashboardPeriod === "custom"
            ? `
          <input type="date" class="form-control" style="width:auto;" value="${State.customStart || d.period.start_date}" onchange="State.customStart=this.value;loadSectionData('dashboard_avanzado')" />
          <input type="date" class="form-control" style="width:auto;" value="${State.customEnd || d.period.end_date}" onchange="State.customEnd=this.value;loadSectionData('dashboard_avanzado')" />
        `
            : ""
        }
      </div>
    </div>

    <!-- Todos los KPIs Financieros Detallados -->
    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Saldo Real Disponible (Cuentas + Efectivo)</span>
        <span class="kpi-value">${fmtMXN(k.consolidated_cash_balance)}</span>
        <span class="kpi-sub">Efectivo líquido real (excluye crédito)</span>
      </div>
      <div class="card kpi-card" style="border-color:rgba(16,185,129,0.35);">
        <span class="kpi-label">Libre para Gastar sin Comprometer Pagos</span>
        <span class="kpi-value" style="color:var(--emerald);">${fmtMXN(k.safe_to_spend)}</span>
        <span class="kpi-sub">Descontando ${fmtMXN(k.immediate_obligations_30d)} de compromisos 30d</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Ingresos Recibidos del Periodo</span>
        <span class="kpi-value">${fmtMXN(k.received_income_period)}</span>
        <span class="kpi-sub">Efectivamente depositados en cuentas</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Ingresos Futuros Programados</span>
        <span class="kpi-value">${fmtMXN(k.scheduled_future_income)}</span>
        <span class="kpi-sub">${k.committed_future_income_pct}% comprometido en obligaciones</span>
      </div>
      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Gastos Económicos del Periodo</span>
        <span class="kpi-value">${fmtMXN(k.expenses_period)}</span>
        <span class="kpi-sub">Pendientes por ejecutar: ${fmtMXN(k.pending_expenses)}</span>
      </div>
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Deuda Total de Tarjetas</span>
        <span class="kpi-value">${fmtMXN(k.total_card_debt)}</span>
        <span class="kpi-sub">Próximo pago estimado: ${fmtMXN(k.upcoming_card_payment)}</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Crédito Disponible Total</span>
        <span class="kpi-value">${fmtMXN(k.total_available_credit)}</span>
        <span class="kpi-sub">No forma parte del efectivo disponible</span>
      </div>
      <div class="card kpi-card kpi-purple">
        <span class="kpi-label">Mensualidades MSI del Mes</span>
        <span class="kpi-value">${fmtMXN(k.current_month_msi_total)}</span>
        <span class="kpi-sub">Gastos fijos y seguros: ${fmtMXN(k.upcoming_fixed_expenses)}</span>
      </div>
      <div class="card kpi-card ${k.budget_consumed_pct >= 90 ? "kpi-danger" : k.budget_consumed_pct >= 70 ? "kpi-warn" : ""}">
        <span class="kpi-label">Presupuesto Consumido</span>
        <span class="kpi-value">${k.budget_consumed_pct}%</span>
        <span class="kpi-sub">${fmtMXN(k.budget_spent)} de ${fmtMXN(k.budget_limit)}</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-label">Ahorro Acumulado</span>
        <span class="kpi-value">${fmtMXN(k.accumulated_savings)}</span>
        <span class="kpi-sub">Cuentas de ahorro + metas activas</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Patrimonio Neto Consolidado</span>
        <span class="kpi-value">${fmtMXN(k.net_worth)}</span>
        <span class="kpi-sub">Activos reales menos pasivos totales</span>
      </div>
    </div>

    <!-- 6 Gráficos Interactivos del Dashboard Avanzado -->
    <div class="grid-2">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">1. Ingresos Recibidos vs. Gastos Económicos (6 Meses)</h3>
        ${renderBarComparisonChart(ch.income_vs_expenses)}
      </div>
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">2. Proyección del Flujo de Efectivo y Evolución de Saldos</h3>
        ${renderLineProjectionChart(ch.cashflow_projection)}
      </div>
    </div>

    <div class="grid-3">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">3. Distribución de Gastos por Categoría</h3>
        ${renderHorizontalCategoryChart(ch.expenses_by_category)}
      </div>

      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">4. Deuda y Utilización por Tarjeta</h3>
        ${
          (ch.expenses_by_card || []).length
            ? ch.expenses_by_card
                .map((c) => {
                  const pct = c.limit > 0 ? Math.min(100, Math.round((c.debt / c.limit) * 100)) : 0;
                  return `
                  <div style="margin-bottom:0.85rem;">
                    <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:0.2rem;">
                      <strong>${c.card}</strong>
                      <span>${fmtMXN(c.debt)} / ${fmtMXN(c.limit)}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${pct >= 70 ? "danger" : pct >= 40 ? "warn" : ""}" style="width:${pct}%;"></div>
                    </div>
                    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.15rem;">
                      MSI pendiente: ${fmtMXN(c.msi)} (${pct}% utilizado)
                    </div>
                  </div>
                `;
                })
                .join("")
            : `<p class="section-subtitle">Sin tarjetas registradas.</p>`
        }
      </div>

      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">5. Gastos Fijos, Variables y Hormiga</h3>
        <div style="display:flex;flex-direction:column;gap:0.55rem;font-size:0.84rem;">
          <div style="display:flex;justify-content:space-between;"><span>Gastos Fijos:</span><strong>${fmtMXN(ch.fixed_vs_variable.fijo)}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Gastos Variables:</span><strong>${fmtMXN(ch.fixed_vs_variable.variable)}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Extraordinarios / MSI:</span><strong>${fmtMXN(ch.fixed_vs_variable.extraordinario)}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>Recurrentes:</span><strong>${fmtMXN(ch.fixed_vs_variable.recurrente)}</strong></div>
          <div style="display:flex;justify-content:space-between;padding-top:0.4rem;border-top:1px solid var(--border-subtle);color:var(--amber);">
            <span>🐜 Gastos Hormiga detectados:</span><strong>${fmtMXN(ch.fixed_vs_variable.hormiga)}</strong>
          </div>
        </div>
        <h3 style="font-size:0.95rem;margin:1rem 0 0.5rem;">6. Presupuesto vs. Gasto Real</h3>
        ${
          (ch.budget_vs_actual || []).length
            ? ch.budget_vs_actual
                .map(
                  (b) => `
              <div style="margin-bottom:0.55rem;">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;">
                  <span>${b.name}</span>
                  <span>${fmtMXN(b.spent)} / ${fmtMXN(b.limit)} (${b.pct}%)</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill ${b.pct >= 90 ? "danger" : b.pct >= 70 ? "warn" : ""}" style="width:${Math.min(100, b.pct)}%;"></div>
                </div>
              </div>
            `
                )
                .join("")
            : `<p class="section-subtitle">Sin presupuestos activos.</p>`
        }
      </div>
    </div>

    <!-- Calendario Resumido de Próximos Movimientos y Alertas Importantes -->
    <div class="grid-2">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
          <h3 style="font-size:0.95rem;">📅 Próximos Compromisos y Movimientos (30 días)</h3>
          <button class="btn btn-outline btn-sm" onclick="navigateTo('calendario')">Ver Calendario Completo</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Fecha</th><th>Evento</th><th>Tipo</th><th>Importe</th></tr>
            </thead>
            <tbody>
              ${
                (d.upcoming_events || []).length
                  ? d.upcoming_events
                      .map(
                        (ev) => `
                  <tr>
                    <td>${fmtDateMX(ev.date)}</td>
                    <td><strong>${ev.title}</strong></td>
                    <td><span class="badge badge-info">${ev.event_type}</span></td>
                    <td style="font-weight:700;color:${ev.direction === "inflow" ? "var(--emerald)" : "var(--text-primary)"};">
                      ${ev.direction === "inflow" ? "+" : ""}${fmtMXN(ev.amount)}
                    </td>
                  </tr>
                `
                      )
                      .join("")
                  : `<tr><td colspan="4">No hay eventos próximos programados.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
          <h3 style="font-size:0.95rem;">🔔 Centro de Alertas Financieras</h3>
          <button class="btn btn-outline btn-sm" onclick="navigateTo('configuracion')">Configurar Alertas</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.6rem;">
          ${
            alerts.length
              ? alerts
                  .map(
                    (al) => `
                <div style="padding:0.7rem;border-radius:10px;background:var(--bg-input);border-left:4px solid ${
                  al.priority === "critical" ? "var(--red)" : al.priority === "high" ? "var(--amber)" : "var(--emerald)"
                };">
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem;font-weight:700;">
                    <span>${al.title}</span>
                    <span class="badge ${al.priority === "critical" ? "badge-danger" : al.priority === "high" ? "badge-warn" : "badge-success"}">${al.priority.toUpperCase()}</span>
                  </div>
                  <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:0.2rem;">${al.message}</div>
                </div>
              `
                  )
                  .join("")
              : `<p class="section-subtitle">Todo en orden. No hay alertas críticas pendientes.</p>`
          }
        </div>
      </div>
    </div>
  `;
}

function handlePeriodChange(val) {
  State.dashboardPeriod = val;
  if (val !== "custom") {
    loadSectionData(State.activeSection);
  } else {
    renderApp();
  }
}

// ============================================================================
// SECCIÓN 2 y 5: MOVIMIENTOS Y GASTOS (Con Filtros, Plantillas y Gastos Hormiga)
// ============================================================================
function renderTransactionsAndExpensesSection(isExpensesOnly = false) {
  const txs = State.cache.transactions || [];
  const templates = State.cache.templates || [];
  const antExpenses = txs.filter((t) => t.is_ant_expense === 1 && t.status !== "cancelled");
  const antTotal = antExpenses.reduce((acc, t) => acc + (t.amount_num || 0), 0);

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">${isExpensesOnly ? "Módulo de Gastos y Control de Consumo" : "Libro Mayor de Movimientos"}</h1>
        <p class="section-subtitle">
          Filtra por fecha, categoría, cuenta, tarjeta, comercio o rango de importes. Los gastos pendientes no descuentan saldo real antes de ejecutarse.
        </p>
      </div>
      <div style="display:flex;gap:0.5rem;">
        <button class="btn btn-primary" onclick="openExpenseModal()">+ Registrar Gasto</button>
        <button class="btn btn-navy" onclick="openTransferModal()">⇄ Transferir entre Cuentas</button>
      </div>
    </div>

    ${
      isExpensesOnly
        ? `
      <div class="grid-2">
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.5rem;">⚡ Plantillas de Gastos Frecuentes (1 Clic)</h3>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
            ${
              templates.length
                ? templates
                    .map(
                      (tpl) => `
                  <button class="btn btn-outline btn-sm" onclick='applyExpenseTemplate(${JSON.stringify(tpl).replace(/'/g, "&#39;")})'>
                    ⚡ ${tpl.description} (${fmtMXN(tpl.amount)})
                  </button>
                `
                    )
                    .join("")
                : `<span class="section-subtitle">Marca "Guardar como plantilla" al registrar un gasto para tenerlo aquí a un clic.</span>`
            }
          </div>
        </div>
        <div class="card">
          <h3 style="font-size:0.95rem;margin-bottom:0.35rem;">🐜 Resumen de Gastos Hormiga Detectados</h3>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:1.3rem;font-weight:800;color:var(--amber);">${fmtMXN(antTotal)}</div>
              <div class="section-subtitle">${antExpenses.length} microgastos cotidianos acumulados en la vista actual</div>
            </div>
            <button class="btn btn-outline btn-sm" onclick="State.txFilters.is_ant_expense = State.txFilters.is_ant_expense ? '' : '1'; loadSectionData('${State.activeSection}')">
              ${State.txFilters.is_ant_expense ? "Ver Todos" : "Filtrar Solo Hormiga"}
            </button>
          </div>
        </div>
      </div>
    `
        : ""
    }

    <!-- Barra de Filtros -->
    <div class="card" style="margin-bottom:1.25rem;">
      <div class="form-grid">
        <div class="form-group">
          <label>Búsqueda (Descripción, comercio, etiqueta)</label>
          <input type="text" class="form-control" value="${State.txFilters.search}" placeholder="Ej. Walmart, Starbucks, Renta..." onchange="State.txFilters.search=this.value;loadSectionData('${State.activeSection}')" />
        </div>
        <div class="form-group">
          <label>Categoría</label>
          <select class="form-control" onchange="State.txFilters.category_id=this.value;loadSectionData('${State.activeSection}')">
            <option value="">Todas las categorías</option>
            ${State.cache.categories
              .map((c) => `<option value="${c.id}" ${State.txFilters.category_id === c.id ? "selected" : ""}>${c.name}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Cuenta Bancaria / Efectivo</label>
          <select class="form-control" onchange="State.txFilters.account_id=this.value;loadSectionData('${State.activeSection}')">
            <option value="">Todas las cuentas</option>
            ${State.cache.accounts
              .map((a) => `<option value="${a.id}" ${State.txFilters.account_id === a.id ? "selected" : ""}>${a.name}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Tarjeta de Crédito</label>
          <select class="form-control" onchange="State.txFilters.card_id=this.value;loadSectionData('${State.activeSection}')">
            <option value="">Todas las tarjetas</option>
            ${State.cache.cards
              .map((c) => `<option value="${c.id}" ${State.txFilters.card_id === c.id ? "selected" : ""}>${c.bank} - ${c.name}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Estado</label>
          <select class="form-control" onchange="State.txFilters.status=this.value;loadSectionData('${State.activeSection}')">
            <option value="">Todos los estados</option>
            <option value="completed" ${State.txFilters.status === "completed" ? "selected" : ""}>Completado</option>
            <option value="scheduled" ${State.txFilters.status === "scheduled" ? "selected" : ""}>Programado</option>
            <option value="pending" ${State.txFilters.status === "pending" ? "selected" : ""}>Pendiente</option>
            <option value="cancelled" ${State.txFilters.status === "cancelled" ? "selected" : ""}>Cancelado</option>
          </select>
        </div>
        <div class="form-group">
          <label>Rango Importe Mín / Máx (MXN)</label>
          <div style="display:flex;gap:0.4rem;">
            <input type="number" class="form-control" placeholder="Mín" value="${State.txFilters.min_amount}" onchange="State.txFilters.min_amount=this.value;loadSectionData('${State.activeSection}')" />
            <input type="number" class="form-control" placeholder="Máx" value="${State.txFilters.max_amount}" onchange="State.txFilters.max_amount=this.value;loadSectionData('${State.activeSection}')" />
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Descripción / Comercio</th>
              <th>Categoría</th>
              <th>Instrumento / Pago</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Importe</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${
              txs.length
                ? txs
                    .map(
                      (t) => `
                <tr style="${t.status === "cancelled" ? "opacity:0.5;" : ""}">
                  <td>${fmtDateMX(t.date)}</td>
                  <td>
                    <div><strong>${t.description}</strong> ${t.is_ant_expense ? '<span class="badge badge-warn">🐜 Hormiga</span>' : ""}</div>
                    <div style="font-size:0.74rem;color:var(--text-muted);">
                      ${t.merchant ? `Comercio: ${t.merchant}` : ""}
                      ${t.tags ? ` • Etiquetas: ${t.tags}` : ""}
                      ${t.split_details && t.split_details.length ? ` • Dividido en ${t.split_details.length} categorías` : ""}
                    </div>
                  </td>
                  <td>${t.category_name || "General"} ${t.subcategory_name ? `<span style="color:var(--text-muted);">/ ${t.subcategory_name}</span>` : ""}</td>
                  <td>${t.account_name || t.card_name || "-"} <span class="badge badge-info">${t.payment_method}</span></td>
                  <td><span class="badge badge-purple">${t.type}</span></td>
                  <td>
                    <span class="badge ${
                      t.status === "completed" ? "badge-success" : t.status === "cancelled" ? "badge-danger" : "badge-warn"
                    }">${t.status}</span>
                  </td>
                  <td style="font-weight:700;color:${
                    t.type === "income" || t.type === "transfer_in" ? "var(--emerald)" : "var(--text-primary)"
                  };">
                    ${t.type === "income" || t.type === "transfer_in" ? "+" : "-"}${fmtMXN(t.amount)}
                  </td>
                  <td>
                    <div style="display:flex;gap:0.35rem;">
                      ${
                        t.status === "pending" || t.status === "scheduled"
                          ? `<button class="btn btn-primary btn-sm" onclick="handleExecuteTransaction('${t.id}')">Ejecutar Ahora</button>`
                          : ""
                      }
                      ${
                        t.status !== "cancelled"
                          ? `<button class="btn btn-danger btn-sm" onclick="handleCancelTransaction('${t.id}')">Cancelar</button>`
                          : ""
                      }
                    </div>
                  </td>
                </tr>
              `
                    )
                    .join("")
                : `<tr><td colspan="8">No se encontraron movimientos con los filtros seleccionados.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function handleExecuteTransaction(txId) {
  try {
    await apiFetch("/api/transactions/execute", {
      method: "POST",
      body: JSON.stringify({ transaction_id: txId, date: todayISO() }),
    });
    showToast("Movimiento ejecutado y aplicado al saldo real");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleCancelTransaction(txId) {
  if (!confirm("¿Confirmas cancelar este movimiento? Se excluirá de los saldos activos conservando el historial auditable.")) return;
  try {
    await apiFetch("/api/transactions/cancel", {
      method: "POST",
      body: JSON.stringify({ transaction_id: txId, reason: "Cancelado desde interfaz" }),
    });
    showToast("Movimiento cancelado; saldos recalculados");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// SECCIÓN 4: MÓDULO DE INGRESOS Y NÓMINAS (Catorcenal, Quincenal, Único, etc.)
// ============================================================================
function renderIncomesSection() {
  const incData = State.cache.incomes || { scheduled_incomes: [], recurring_incomes: [] };
  const sched = incData.scheduled_incomes || [];
  const recs = incData.recurring_incomes || [];

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Módulo de Ingresos y Calendario de Nómina</h1>
        <p class="section-subtitle">
          Soporta nómina catorcenal (exactamente +14 días), quincenal (días 15 y último o días configurables), mensual y única.
          Los ingresos esperados no aumentan el saldo real hasta confirmar su recepción.
        </p>
      </div>
      <button class="btn btn-primary" onclick="openIncomeModal()">+ Agregar Ingreso / Nómina</button>
    </div>

    <div class="card" style="margin-bottom:1.25rem;">
      <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">🔄 Esquemas de Nómina e Ingresos Recurrentes Configurados</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Fuente</th>
              <th>Frecuencia</th>
              <th>Cuenta Destino</th>
              <th>Importe Neto</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${
              recs.length
                ? recs
                    .map(
                      (r) => `
                <tr>
                  <td><strong>${r.name}</strong></td>
                  <td>${r.source}</td>
                  <td><span class="badge badge-info">${r.frequency}</span></td>
                  <td>${r.account_name || "-"}</td>
                  <td><strong>${fmtMXN(r.net_amount)}</strong></td>
                  <td><span class="badge ${r.status === "active" ? "badge-success" : "badge-warn"}">${r.status}</span></td>
                  <td>
                    <button class="btn btn-outline btn-sm" onclick='openEditRecurringIncomeModal(${JSON.stringify(r).replace(/'/g, "&#39;")})'>
                      Editar / Pausar
                    </button>
                  </td>
                </tr>
              `
                    )
                    .join("")
                : `<tr><td colspan="7">No hay esquemas recurrentes registrados.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">📅 Calendario de Ingresos Recibidos y Programados</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Fecha Esperada</th>
              <th>Fecha Recepción</th>
              <th>Concepto / Fuente</th>
              <th>Cuenta Destino</th>
              <th>Bruto / Deducciones</th>
              <th>Neto a Recibir</th>
              <th>Estado</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            ${
              sched.length
                ? sched
                    .map(
                      (s) => `
                <tr>
                  <td>${fmtDateMX(s.expected_date)}</td>
                  <td>${fmtDateMX(s.actual_date)}</td>
                  <td>
                    <strong>${s.name}</strong>
                    <div style="font-size:0.74rem;color:var(--text-muted);">${s.source} • ${s.frequency}</div>
                  </td>
                  <td>${s.account_name || "-"}</td>
                  <td style="font-size:0.78rem;color:var(--text-muted);">
                    ${s.gross_amount ? `Bruto: ${fmtMXN(s.gross_amount)} / Ded: ${fmtMXN(s.deductions || 0)}` : "N/A"}
                  </td>
                  <td style="font-weight:800;color:var(--emerald);">${fmtMXN(s.net_amount)}</td>
                  <td>
                    <span class="badge ${
                      s.status === "recibido"
                        ? "badge-success"
                        : s.status === "retrasado"
                        ? "badge-danger"
                        : s.status === "cancelado"
                        ? "badge-danger"
                        : "badge-warn"
                    }">${s.status.toUpperCase()}</span>
                  </td>
                  <td>
                    ${
                      s.status === "esperado" || s.status === "retrasado"
                        ? `<button class="btn btn-primary btn-sm" onclick="handleReceiveIncome('${s.id}')">✓ Marcar Recibido</button>`
                        : `<span style="font-size:0.75rem;color:var(--text-muted);">En saldo real</span>`
                    }
                  </td>
                </tr>
              `
                    )
                    .join("")
                : `<tr><td colspan="8">No hay ingresos registrados.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function handleReceiveIncome(scheduledId) {
  try {
    await apiFetch("/api/incomes/receive", {
      method: "POST",
      body: JSON.stringify({ scheduled_id: scheduledId, actual_date: todayISO() }),
    });
    showToast("Ingreso recibido y sumado al saldo real de la cuenta");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// SECCIÓN 6: CUENTAS BANCARIAS, TRANSFERENCIAS Y CONCILIACIÓN AUDITABLE
// ============================================================================
function renderAccountsSection() {
  const accounts = State.cache.accounts || [];
  const totalActive = accounts
    .filter((a) => a.status === "active")
    .reduce((acc, a) => acc + (a.current_balance_num || 0), 0);

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Cuentas Bancarias y Efectivo</h1>
        <p class="section-subtitle">
          Saldo consolidado activo: <strong>${fmtMXN(totalActive)}</strong> • Incluye transferencias sin duplicar gasto y conciliación auditable.
        </p>
      </div>
      <div style="display:flex;gap:0.5rem;">
        <button class="btn btn-primary" onclick="openAccountModal()">+ Nueva Cuenta</button>
        <button class="btn btn-navy" onclick="openTransferModal()">⇄ Transferir entre Cuentas</button>
      </div>
    </div>

    <div class="grid-3">
      ${accounts
        .map(
          (a) => `
        <div class="card" style="${a.status === "archived" ? "opacity:0.6;" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;">
            <div>
              <span class="badge badge-info" style="margin-bottom:0.35rem;">${a.account_type.toUpperCase()}</span>
              <h3 style="font-size:1.05rem;">${a.name}</h3>
              <div class="section-subtitle">${a.institution || "Efectivo / Personalizada"} • ${a.currency}</div>
            </div>
            <span class="badge ${a.status === "active" ? "badge-success" : "badge-warn"}">${a.status}</span>
          </div>
          <div style="margin:1.1rem 0;">
            <div class="kpi-label">Saldo Actual Calculado</div>
            <div class="kpi-value" style="color:var(--emerald);">${fmtMXN(a.current_balance)}</div>
            <div class="kpi-sub">Saldo inicial (${fmtDateMX(a.initial_date)}): ${fmtMXN(a.initial_balance)}</div>
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick='openReconcileModal(${JSON.stringify(a).replace(/'/g, "&#39;")})'>
              ⚖️ Conciliar Saldo
            </button>
            <button class="btn btn-outline btn-sm" onclick="State.txFilters.account_id='${a.id}';navigateTo('movimientos')">
              Ver Movimientos
            </button>
          </div>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

// ============================================================================
// SECCIÓN 7: TARJETAS DE CRÉDITO Y CICLOS DE FACTURACIÓN
// ============================================================================
function renderCreditCardsSection() {
  const cards = State.cache.cards || [];
  const s = State.cache.cardsSummary || {};

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Tarjetas de Crédito y Estados de Cuenta</h1>
        <p class="section-subtitle">
          Distingue deuda total, saldo facturado, saldo por facturar, MSI pendientes y pagos reales del estado de cuenta bancario.
        </p>
      </div>
      <div style="display:flex;gap:0.5rem;">
        <button class="btn btn-primary" onclick="openCardModal()">+ Agregar Tarjeta</button>
        <button class="btn btn-navy" onclick="openCardPaymentModal()">💳 Realizar Pago de Tarjeta</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Deuda Total Consolidada TDC</span>
        <span class="kpi-value">${fmtMXN(s.total_debt)}</span>
        <span class="kpi-sub">Utilización global: ${s.overall_utilization_pct || 0}%</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Crédito Disponible Total</span>
        <span class="kpi-value">${fmtMXN(s.total_available_credit)}</span>
        <span class="kpi-sub">Límite total: ${fmtMXN(s.total_credit_limit)}</span>
      </div>
      <div class="card kpi-card kpi-purple">
        <span class="kpi-label">Deuda Total en MSI Pendientes</span>
        <span class="kpi-value">${fmtMXN(s.total_msi_pending)}</span>
        <span class="kpi-sub">Compromisos financiados a meses</span>
      </div>
      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Próximo Pago Estimado Total</span>
        <span class="kpi-value">${fmtMXN(s.total_estimated_next_payment)}</span>
        <span class="kpi-sub">Suma de cortes vigentes</span>
      </div>
    </div>

    <div class="grid-2">
      ${cards
        .map(
          (c) => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.75rem;">
            <div>
              <span class="badge badge-info">${c.bank}</span>
              <h3 style="font-size:1.15rem;margin-top:0.25rem;">
                ${c.name} ${c.last_four ? `<span style="color:var(--text-muted);font-size:0.85rem;">•••• ${c.last_four}</span>` : ""}
              </h3>
            </div>
            <span class="badge ${c.statement_data_origin === "estado_de_cuenta_manual" ? "badge-success" : "badge-purple"}">
              Origen: ${c.statement_data_origin}
            </span>
          </div>

          <div style="margin-bottom:0.9rem;">
            <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:0.25rem;">
              <span>Utilización de línea: <strong>${c.utilization_pct}%</strong></span>
              <span>Disponible: <strong style="color:var(--emerald);">${fmtMXN(c.available_credit)}</strong> de ${fmtMXN(c.credit_limit)}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${c.utilization_pct >= 70 ? "danger" : c.utilization_pct >= 40 ? "warn" : ""}" style="width:${Math.min(100, c.utilization_pct)}%;"></div>
            </div>
          </div>

          <div class="grid-2" style="gap:0.65rem;margin-bottom:0.9rem;font-size:0.82rem;background:var(--bg-input);padding:0.8rem;border-radius:10px;">
            <div>
              <div style="color:var(--text-muted);">Deuda Total Actual:</div>
              <div style="font-size:1.05rem;font-weight:800;">${fmtMXN(c.current_balance)}</div>
            </div>
            <div>
              <div style="color:var(--text-muted);">Saldo Facturado / Al Corte:</div>
              <div style="font-size:1.05rem;font-weight:800;color:var(--amber);">${fmtMXN(c.statement_balance_num)}</div>
            </div>
            <div>
              <div style="color:var(--text-muted);">Saldo Pendiente de Facturar:</div>
              <div style="font-weight:700;">${fmtMXN(c.unbilled_balance_num)}</div>
            </div>
            <div>
              <div style="color:var(--text-muted);">Compras MSI Pendientes:</div>
              <div style="font-weight:700;color:var(--purple);">${fmtMXN(c.msi_pending_total)}</div>
            </div>
            <div>
              <div style="color:var(--text-muted);">Pago para No Generar Intereses:</div>
              <div style="font-weight:700;color:var(--emerald);">
                ${c.no_interest_payment_num !== null ? `${fmtMXN(c.no_interest_payment_num)} (Estado de cuenta)` : `Est: ${fmtMXN(c.estimated_next_payment_num)}`}
              </div>
            </div>
            <div>
              <div style="color:var(--text-muted);">Pago Mínimo Bancario:</div>
              <div style="font-weight:700;">
                ${c.minimum_payment_num !== null ? fmtMXN(c.minimum_payment_num) : "No registrado en Edo. Cta."}
              </div>
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-secondary);margin-bottom:0.9rem;">
            <span>✂️ Próximo corte: <strong>${fmtDateMX(c.next_cut_date)}</strong> (Día ${c.cut_day})</span>
            <span>📅 Fecha límite de pago: <strong style="color:var(--red);">${fmtDateMX(c.next_due_date)}</strong></span>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
            <button class="btn btn-primary btn-sm" onclick="openCardPaymentModal('${c.id}')">Pagar Tarjeta</button>
            <button class="btn btn-outline btn-sm" onclick='openCardStatementModal(${JSON.stringify(c).replace(/'/g, "&#39;")})'>
              📄 Capturar Estado de Cuenta / Fechas
            </button>
            <button class="btn btn-outline btn-sm" onclick="State.txFilters.card_id='${c.id}';navigateTo('movimientos')">
              Historial de Movimientos
            </button>
          </div>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

// ============================================================================
// SECCIÓN 8: COMPRAS A MESES SIN INTERESES (MSI)
// ============================================================================
function renderMsiSection() {
  const msiData = State.cache.msi || { purchases: [], summary: {} };
  const purchases = msiData.purchases || [];
  const s = msiData.summary || {};

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Compras a Meses Sin Intereses (MSI)</h1>
        <p class="section-subtitle">
          Precisión centavo a centavo en las mensualidades. Ninguna mensualidad se marca como pagada sola sin pago o cargo registrado.
        </p>
      </div>
      <button class="btn btn-primary" onclick="openMsiModal()">+ Registrar Compra MSI</button>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card kpi-purple">
        <span class="kpi-label">Compras MSI Activas</span>
        <span class="kpi-value">${s.active_msi_count || 0}</span>
        <span class="kpi-sub">Planes en curso</span>
      </div>
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Deuda Pendiente Total MSI</span>
        <span class="kpi-value">${fmtMXN(s.total_msi_pending_debt)}</span>
        <span class="kpi-sub">Saldo por devengar/pagar</span>
      </div>
      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Mensualidades MSI del Mes Actual</span>
        <span class="kpi-value">${fmtMXN(s.current_month_installments)}</span>
        <span class="kpi-sub">Exigibles en los cortes de este mes</span>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      ${
        purchases.length
          ? purchases
              .map(
                (p) => `
          <div class="card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:0.75rem;">
              <div>
                <span class="badge badge-info">${p.card_bank} - ${p.card_name}</span>
                <span class="badge ${p.status === "active" ? "badge-success" : "badge-warn"}">${p.status.toUpperCase()}</span>
                <h3 style="font-size:1.1rem;margin-top:0.25rem;">${p.name} — ${p.merchant}</h3>
                <div class="section-subtitle">
                  Compra: ${fmtDateMX(p.purchase_date)} • Total Financiado: <strong>${fmtMXN(p.total_amount)}</strong> •
                  Pagado: <strong>${fmtMXN(p.paid_amount)}</strong> • Pendiente: <strong style="color:var(--amber);">${fmtMXN(p.pending_amount)}</strong>
                </div>
              </div>
              <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                ${
                  p.status === "active"
                    ? `
                  <button class="btn btn-primary btn-sm" onclick="handleMsiAction('${p.id}', 'early_payoff')">⚡ Liquidación Anticipada</button>
                  <button class="btn btn-danger btn-sm" onclick="handleMsiAction('${p.id}', 'return')">↩ Devolución / Cancelar</button>
                `
                    : ""
                }
              </div>
            </div>

            <div style="margin-bottom:0.85rem;">
              <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:0.25rem;">
                <strong>Progreso: ${p.progress_label}</strong>
                <span>${p.progress_pct}% completado</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${p.progress_pct}%;"></div>
              </div>
            </div>

            <details>
              <summary style="cursor:pointer;font-size:0.82rem;font-weight:600;color:var(--emerald);">
                Ver Calendario Detallado de ${p.total_months} Mensualidades y Trazabilidad
              </summary>
              <div class="table-wrap" style="margin-top:0.75rem;">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Fecha Estimada</th>
                      <th>Importe Exacto</th>
                      <th>Saldo Restante Después</th>
                      <th>Estado</th>
                      <th>Fecha Cargo / Pago</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${p.installments
                      .map(
                        (inst) => `
                      <tr>
                        <td><strong>${inst.installment_number} / ${inst.total_installments}</strong></td>
                        <td>${fmtDateMX(inst.estimated_date)}</td>
                        <td><strong>${fmtMXN(inst.amount)}</strong></td>
                        <td>${fmtMXN(inst.remaining_balance_after)}</td>
                        <td>
                          <span class="badge ${
                            inst.status === "pagada"
                              ? "badge-success"
                              : inst.status === "facturada"
                              ? "badge-info"
                              : inst.status === "cancelada"
                              ? "badge-danger"
                              : "badge-warn"
                          }">${inst.status.toUpperCase()}</span>
                        </td>
                        <td style="font-size:0.75rem;">
                          Cargo: ${fmtDateMX(inst.actual_charge_date)} | Pago: ${fmtDateMX(inst.payment_date)}
                        </td>
                        <td>
                          <div style="display:flex;gap:0.3rem;">
                            ${
                              inst.status === "futura"
                                ? `<button class="btn btn-outline btn-sm" onclick="handleMsiInstStatus('${inst.id}', 'facturada')">Marcar Facturada</button>`
                                : ""
                            }
                            ${
                              inst.status === "futura" || inst.status === "facturada"
                                ? `<button class="btn btn-primary btn-sm" onclick="handleMsiInstStatus('${inst.id}', 'pagada')">Marcar Pagada</button>`
                                : ""
                            }
                          </div>
                        </td>
                      </tr>
                    `
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        `
              )
              .join("")
          : `<div class="card">No hay compras MSI registradas.</div>`
      }
    </div>
  `;
}

async function handleMsiInstStatus(instId, status) {
  try {
    await apiFetch("/api/msi/installment-status", {
      method: "POST",
      body: JSON.stringify({ installment_id: instId, status }),
    });
    showToast(`Mensualidad actualizada a '${status}'`);
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleMsiAction(msiId, action) {
  const label = action === "early_payoff" ? "liquidar anticipadamente las mensualidades futuras" : "cancelar/devolver esta compra MSI";
  if (!confirm(`¿Confirmas ${label}? Se conservará el historial auditable de los cargos previos.`)) return;
  try {
    await apiFetch("/api/msi/action", {
      method: "POST",
      body: JSON.stringify({ msi_id: msiId, action, reason: "Ejecutado por el usuario" }),
    });
    showToast("Operación MSI aplicada correctamente");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// SECCIÓN 10: CALENDARIO FINANCIERO (Navegación por Meses + Resumen Lateral)
// ============================================================================
const MONTH_NAMES_MX = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function changeCalendarMonth(delta) {
  const dt = new Date(State.calendarYear, State.calendarMonth + delta, 1);
  State.calendarYear = dt.getFullYear();
  State.calendarMonth = dt.getMonth();
  loadSectionData("calendario");
}

function setCalendarMonth(monthIdx) {
  State.calendarMonth = Number(monthIdx);
  loadSectionData("calendario");
}

function setCalendarYear(yearVal) {
  State.calendarYear = Number(yearVal);
  loadSectionData("calendario");
}

function resetCalendarToToday() {
  const now = new Date();
  State.calendarYear = now.getFullYear();
  State.calendarMonth = now.getMonth();
  loadSectionData("calendario");
}

function setCalendarViewMode(mode) {
  State.calendarView = mode;
  loadSectionData("calendario");
}

function computeClientMonthSummary(monthEvents, backendSummary) {
  if (backendSummary && typeof backendSummary.total_incomes === "number") {
    return backendSummary;
  }
  let total_incomes = 0;
  let received_incomes = 0;
  let expected_incomes = 0;
  let total_msi = 0;
  let paid_msi = 0;
  let pending_msi = 0;
  let msi_count = 0;
  let total_expenses = 0;
  let total_insurances = 0;
  let total_subscriptions = 0;
  let total_loans = 0;
  let total_card_due = 0;
  let already_paid = 0;
  let pending_to_pay = 0;

  (monthEvents || []).forEach((ev) => {
    const amt = Number(ev.amount || 0);
    const etype = ev.event_type;
    const st = ev.status;

    if (etype === "nomina" || etype === "ingreso") {
      if (st !== "cancelado") {
        total_incomes += amt;
        if (st === "recibido") received_incomes += amt;
        else expected_incomes += amt;
      }
    } else if (etype === "msi") {
      total_msi += amt;
      msi_count += 1;
      if (st === "pagada") {
        paid_msi += amt;
        already_paid += amt;
      } else {
        pending_msi += amt;
        pending_to_pay += amt;
      }
    } else if (etype === "gasto" || etype === "gasto_recurrente") {
      if (st !== "cancelled") {
        total_expenses += amt;
        if (st === "completed") already_paid += amt;
        else pending_to_pay += amt;
      }
    } else if (etype === "seguro") {
      total_insurances += amt;
      pending_to_pay += amt;
    } else if (etype === "suscripcion") {
      total_subscriptions += amt;
      pending_to_pay += amt;
    } else if (etype === "prestamo") {
      total_loans += amt;
      pending_to_pay += amt;
    } else if (etype === "pago_deuda" && st === "completed") {
      already_paid += amt;
    } else if (etype === "fecha_limite_pago") {
      total_card_due += amt;
    }
  });

  const total_to_pay = total_expenses + total_msi + total_insurances + total_subscriptions + total_loans;
  const net_balance = total_incomes - total_to_pay;

  return {
    total_incomes,
    received_incomes,
    expected_incomes,
    total_msi,
    paid_msi,
    pending_msi,
    msi_count,
    total_expenses,
    total_insurances,
    total_subscriptions,
    total_loans,
    total_card_due,
    total_to_pay,
    already_paid,
    pending_to_pay,
    net_balance,
    events_count: (monthEvents || []).length,
  };
}

function renderCalendarMonthSummarySidebar(year, monthIdx, monthEvents, backendMonthSummary) {
  const s = computeClientMonthSummary(monthEvents, backendMonthSummary);
  const monthLabel = `${MONTH_NAMES_MX[monthIdx]} ${year}`;
  const paidPct = s.total_to_pay > 0 ? Math.min(100, Math.round((s.already_paid / s.total_to_pay) * 100)) : 0;

  return `
    <div class="card" style="border-top:3px solid var(--emerald);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.65rem;">
        <div>
          <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);font-weight:700;">
            Resumen del Mes
          </div>
          <h3 style="font-size:1.05rem;font-weight:800;">📅 ${monthLabel}</h3>
        </div>
        <span class="badge badge-info">${s.events_count} eventos</span>
      </div>

      <div style="display:flex;flex-direction:column;gap:0.5rem;">
        <!-- Total Ingresos -->
        <div class="cal-summary-row" style="border-left:3px solid var(--emerald);">
          <div class="label">
            <span>💵 Total Ingresos</span>
            <span class="sub">Recibidos: ${fmtMXN(s.received_incomes)} • Por recibir: ${fmtMXN(s.expected_incomes)}</span>
          </div>
          <span class="val" style="color:var(--emerald);">${fmtMXN(s.total_incomes)}</span>
        </div>

        <!-- Total Compras MSI -->
        <div class="cal-summary-row" style="border-left:3px solid var(--purple);">
          <div class="label">
            <span>🗓️ Total Compras MSI</span>
            <span class="sub">${s.msi_count} mensualidades (Pagadas: ${fmtMXN(s.paid_msi)} • Pend.: ${fmtMXN(s.pending_msi)})</span>
          </div>
          <span class="val" style="color:var(--purple);">${fmtMXN(s.total_msi)}</span>
        </div>

        <!-- Total Gastos del Mes -->
        <div class="cal-summary-row" style="border-left:3px solid var(--red);">
          <div class="label">
            <span>🛒 Total Gastos Directos</span>
            <span class="sub">Gastos fijos, variables y programados</span>
          </div>
          <span class="val">${fmtMXN(s.total_expenses)}</span>
        </div>

        <!-- Seguros y Suscripciones -->
        <div class="cal-summary-row" style="border-left:3px solid #0d9488;">
          <div class="label">
            <span>🛡️ Seguros y Suscripciones</span>
            <span class="sub">Seguros: ${fmtMXN(s.total_insurances)} • Suscrip.: ${fmtMXN(s.total_subscriptions)}</span>
          </div>
          <span class="val">${fmtMXN(s.total_insurances + s.total_subscriptions)}</span>
        </div>

        <!-- Préstamos y Pagos TDC -->
        <div class="cal-summary-row" style="border-left:3px solid var(--amber);">
          <div class="label">
            <span>💳 Préstamos y Corte TDC</span>
            <span class="sub">Préstamos: ${fmtMXN(s.total_loans)} • Exigible TDC: ${fmtMXN(s.total_card_due)}</span>
          </div>
          <span class="val">${fmtMXN(s.total_loans)}</span>
        </div>

        <!-- Total General a Pagar -->
        <div class="cal-summary-row" style="background:rgba(245,158,11,0.1);border-color:rgba(245,158,11,0.35);">
          <div class="label">
            <span style="color:var(--text-primary);font-weight:800;">📌 Total a Pagar en el Mes</span>
            <span class="sub">Gastos + MSI + Seguros + Suscripciones + Préstamos</span>
          </div>
          <span class="val" style="color:var(--amber);font-size:0.98rem;">${fmtMXN(s.total_to_pay)}</span>
        </div>

        <!-- Avance de Pagos del Mes -->
        <div style="padding:0.55rem 0.65rem;background:var(--bg-input);border-radius:8px;border:1px solid var(--border-subtle);">
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;margin-bottom:0.3rem;">
            <span>✅ Pagado: <strong>${fmtMXN(s.already_paid)}</strong></span>
            <span>⏳ Por pagar: <strong style="color:var(--amber);">${fmtMXN(s.pending_to_pay)}</strong></span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${paidPct}%;"></div>
          </div>
        </div>

        <!-- Balance Neto del Mes -->
        <div class="cal-summary-row" style="background:${s.net_balance >= 0 ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)"};border-color:${s.net_balance >= 0 ? "rgba(16,185,129,0.35)" : "rgba(239,68,68,0.35)"};">
          <div class="label">
            <span style="color:var(--text-primary);font-weight:800;">⚖️ Balance Libre del Mes</span>
            <span class="sub">Total Ingresos menos Total a Pagar</span>
          </div>
          <span class="val" style="color:${s.net_balance >= 0 ? "var(--emerald)" : "var(--red)"};font-size:0.98rem;">
            ${fmtMXN(s.net_balance)}
          </span>
        </div>
      </div>
    </div>
  `;
}

function getMonthEventsEnriched(events, year, monthIdx) {
  const ymKey = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
  const list = events.filter((e) => String(e.date || "").startsWith(ymKey)).slice();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  (State.cache.cards || []).forEach((c) => {
    if (State.calendarFilterCard && State.calendarFilterCard !== c.id) return;

    const hasCut = list.some((e) => e.event_type === "fecha_corte" && e.card_id === c.id);
    if (!hasCut && (!State.calendarFilterType || State.calendarFilterType === "fecha_corte")) {
      const cutDay = Math.min(Number(c.cut_day || 15), daysInMonth);
      const cutIso = `${ymKey}-${String(cutDay).padStart(2, "0")}`;
      list.push({
        id: `fecha_corte_${c.id}_${cutIso}`,
        entity_id: c.id,
        event_type: "fecha_corte",
        title: `Corte TDC: ${c.bank} ${c.name}`,
        date: cutIso,
        amount: Number(c.current_balance_num || c.current_balance || 0),
        direction: "info",
        status: "scheduled",
        card_id: c.id,
        card_name: c.name,
        color: "#06b6d4",
      });
    }

    const hasDue = list.some((e) => e.event_type === "fecha_limite_pago" && e.card_id === c.id);
    if (!hasDue && (!State.calendarFilterType || State.calendarFilterType === "fecha_limite_pago")) {
      const dueDay = c.payment_due_day
        ? Math.min(Number(c.payment_due_day), daysInMonth)
        : Math.min(daysInMonth, ((Number(c.cut_day || 15) + Number(c.payment_due_days || 20) - 1) % daysInMonth) + 1);
      const dueIso = `${ymKey}-${String(dueDay).padStart(2, "0")}`;
      list.push({
        id: `fecha_limite_pago_${c.id}_${dueIso}`,
        entity_id: c.id,
        event_type: "fecha_limite_pago",
        title: `Límite Pago TDC: ${c.bank} ${c.name}`,
        date: dueIso,
        amount: Number(c.estimated_next_payment_num || c.estimated_next_payment || 0),
        direction: "outflow",
        status: "scheduled",
        card_id: c.id,
        card_name: c.name,
        color: "#ec4899",
      });
    }
  });

  list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return list;
}

function renderCalendarSection() {
  const cal = State.cache.calendar || { events: [], monthly_summaries: {} };
  const events = cal.events || [];
  const monthlySummaries = cal.monthly_summaries || {};
  const today = todayISO();
  const year = State.calendarYear;
  const month = State.calendarMonth;
  const ymKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const currentMonthEvents = getMonthEventsEnriched(events, year, month);

  const yearOptions = [year - 2, year - 1, year, year + 1, year + 2];

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Calendario Financiero por Mes</h1>
        <p class="section-subtitle">
          Explora cualquier mes pasado o futuro y consulta su resumen financiero al costado.
        </p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
        <button class="btn ${State.calendarView === "month" ? "btn-primary" : "btn-outline"} btn-sm" onclick="setCalendarViewMode('month')">Vista Mensual</button>
        <button class="btn ${State.calendarView === "multi_month" ? "btn-primary" : "btn-outline"} btn-sm" onclick="setCalendarViewMode('multi_month')">Vista 3 Meses</button>
        <button class="btn ${State.calendarView === "week" ? "btn-primary" : "btn-outline"} btn-sm" onclick="setCalendarViewMode('week')">Vista Semanal</button>
        <button class="btn ${State.calendarView === "day" ? "btn-primary" : "btn-outline"} btn-sm" onclick="setCalendarViewMode('day')">Agenda del Mes</button>
      </div>
    </div>

    <!-- Barra de Navegación de Meses y Filtros -->
    <div class="cal-month-nav" style="margin-bottom:1rem;">
      <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" onclick="changeCalendarMonth(-1)">◀ Mes Anterior</button>
        <select class="form-control" style="width:auto;font-weight:700;" onchange="setCalendarMonth(this.value)">
          ${MONTH_NAMES_MX.map((mName, idx) => `<option value="${idx}" ${idx === month ? "selected" : ""}>${mName}</option>`).join("")}
        </select>
        <select class="form-control" style="width:auto;font-weight:700;" onchange="setCalendarYear(this.value)">
          ${yearOptions.map((yOpt) => `<option value="${yOpt}" ${yOpt === year ? "selected" : ""}>${yOpt}</option>`).join("")}
        </select>
        <button class="btn btn-outline btn-sm" onclick="changeCalendarMonth(1)">Mes Siguiente ▶</button>
        <button class="btn btn-navy btn-sm" onclick="resetCalendarToToday()">Hoy</button>
      </div>

      <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
        <select class="form-control" style="width:auto;font-size:0.78rem;padding:0.35rem 0.55rem;" onchange="State.calendarFilterType=this.value;loadSectionData('calendario')">
          <option value="">Todos los compromisos</option>
          <option value="nomina" ${State.calendarFilterType === "nomina" ? "selected" : ""}>Nóminas</option>
          <option value="ingreso" ${State.calendarFilterType === "ingreso" ? "selected" : ""}>Otros Ingresos</option>
          <option value="gasto" ${State.calendarFilterType === "gasto" ? "selected" : ""}>Gastos</option>
          <option value="msi" ${State.calendarFilterType === "msi" ? "selected" : ""}>Mensualidades MSI</option>
          <option value="seguro" ${State.calendarFilterType === "seguro" ? "selected" : ""}>Seguros</option>
          <option value="fecha_corte" ${State.calendarFilterType === "fecha_corte" ? "selected" : ""}>Fechas de Corte TDC</option>
          <option value="fecha_limite_pago" ${State.calendarFilterType === "fecha_limite_pago" ? "selected" : ""}>Fechas Límite Pago TDC</option>
          <option value="prestamo" ${State.calendarFilterType === "prestamo" ? "selected" : ""}>Préstamos</option>
          <option value="suscripcion" ${State.calendarFilterType === "suscripcion" ? "selected" : ""}>Suscripciones</option>
        </select>
        <select class="form-control" style="width:auto;font-size:0.78rem;padding:0.35rem 0.55rem;" onchange="State.calendarFilterCard=this.value;loadSectionData('calendario')">
          <option value="">Todas las tarjetas</option>
          ${State.cache.cards.map((c) => `<option value="${c.id}" ${State.calendarFilterCard === c.id ? "selected" : ""}>${c.name}</option>`).join("")}
        </select>
      </div>
    </div>

    ${
      State.calendarView === "multi_month"
        ? renderMultiMonthCalendarWithSummaries(events, monthlySummaries, today, year, month)
        : `
      <div class="calendar-layout">
        <div class="calendar-main-pane">
          ${
            State.calendarView === "month"
              ? renderMonthCalendarGrid(currentMonthEvents, today, year, month)
              : renderAgendaListCalendar(currentMonthEvents, State.calendarView === "week" ? 7 : 31, year, month)
          }
        </div>
        <aside class="calendar-summary-pane">
          ${renderCalendarMonthSummarySidebar(year, month, currentMonthEvents, monthlySummaries[ymKey])}
        </aside>
      </div>
    `
    }
  `;
}

function renderMultiMonthCalendarWithSummaries(events, monthlySummaries, todayStr, startYear, startMonth) {
  let blocks = "";
  for (let offset = 0; offset < 3; offset++) {
    const dt = new Date(startYear, startMonth + offset, 1);
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const ymKey = `${y}-${String(m + 1).padStart(2, "0")}`;
    const mEvents = getMonthEventsEnriched(events, y, m);

    blocks += `
      <div class="calendar-layout" style="margin-bottom:1.25rem;">
        <div class="calendar-main-pane">
          ${renderMonthCalendarGrid(mEvents, todayStr, y, m)}
        </div>
        <aside class="calendar-summary-pane">
          ${renderCalendarMonthSummarySidebar(y, m, mEvents, monthlySummaries[ymKey])}
        </aside>
      </div>
    `;
  }
  return blocks;
}

function renderMonthCalendarGrid(events, todayStr, year, month) {
  const y = typeof year === "number" ? year : State.calendarYear;
  const m = typeof month === "number" ? month : State.calendarMonth;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const firstDayWeek = (new Date(y, m, 1).getDay() + 6) % 7; // 0 = Lunes ... 6 = Domingo
  const dayNames = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

  let cells = dayNames.map((d) => `<div class="cal-day-header">${d}</div>`).join("");

  // Celdas vacías previas al día 1 para alinear día de la semana en escritorio
  for (let e = 0; e < firstDayWeek; e++) {
    cells += `<div class="cal-cell empty"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayEvs = events.filter((e) => e.date === iso);
    cells += `
      <div class="cal-cell ${iso === todayStr ? "today" : ""}">
        <div class="cal-date-num">${d} ${MONTH_NAMES_MX[m].slice(0, 3)}</div>
        ${dayEvs
          .map(
            (ev) => `
          <div class="cal-event-pill" style="background:${ev.color || "#3b82f6"};" onclick='openCalendarEventModal(${JSON.stringify(ev).replace(/'/g, "&#39;")})'>
            ${ev.title} (${fmtMXN(ev.amount)})
          </div>
        `
          )
          .join("")}
      </div>
    `;
  }
  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
        <h3 style="font-size:1rem;font-weight:800;">🗓️ ${MONTH_NAMES_MX[m]} ${y}</h3>
        <span style="font-size:0.76rem;color:var(--text-muted);">${events.length} movimientos en este mes</span>
      </div>
      <div class="calendar-grid">${cells}</div>
    </div>
  `;
}

function renderAgendaListCalendar(events, maxDays, year, month) {
  const y = typeof year === "number" ? year : State.calendarYear;
  const m = typeof month === "number" ? month : State.calendarMonth;
  return `
    <div class="card">
      <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">
        Agenda ${maxDays === 7 ? "Semanal" : "Completa"} de ${MONTH_NAMES_MX[m]} ${y}
      </h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Fecha</th><th>Categoría Evento</th><th>Descripción</th><th>Estado</th><th>Importe</th><th>Acción</th></tr>
          </thead>
          <tbody>
            ${
              events.length
                ? events
                    .slice(0, maxDays === 7 ? 15 : 80)
                    .map(
                      (ev) => `
                  <tr>
                    <td><strong>${fmtDateMX(ev.date)}</strong></td>
                    <td><span class="badge" style="background:${ev.color};color:#fff;">${ev.event_type}</span></td>
                    <td>${ev.title}</td>
                    <td>${ev.status}</td>
                    <td><strong>${fmtMXN(ev.amount)}</strong></td>
                    <td>
                      <button class="btn btn-outline btn-sm" onclick='openCalendarEventModal(${JSON.stringify(ev).replace(/'/g, "&#39;")})'>Abrir Detalle</button>
                    </td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="6">No hay eventos registrados en ${MONTH_NAMES_MX[m]} ${y}.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SECCIÓN 11: PROYECCIÓN DEL FLUJO DE EFECTIVO (3, 6 Y 12 MESES + ESCENARIOS)
// ============================================================================
function renderProjectionsSection() {
  const p = State.cache.projection;
  if (!p) return `<div class="card">Calculando proyecciones financieras...</div>`;

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Proyección del Flujo de Efectivo (3, 6 y 12 Meses)</h1>
        <p class="section-subtitle">${p.disclaimer}</p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <select class="form-control" onchange="State.projectionMonths=Number(this.value);loadSectionData('proyecciones')">
          <option value="3" ${State.projectionMonths === 3 ? "selected" : ""}>Horizonte: 3 Meses</option>
          <option value="6" ${State.projectionMonths === 6 ? "selected" : ""}>Horizonte: 6 Meses</option>
          <option value="12" ${State.projectionMonths === 12 ? "selected" : ""}>Horizonte: 12 Meses</option>
        </select>
        <select class="form-control" onchange="State.projectionScenario=this.value;loadSectionData('proyecciones')">
          <option value="conservador" ${State.projectionScenario === "conservador" ? "selected" : ""}>Escenario Conservador (-10% ing / +12% gastos)</option>
          <option value="esperado" ${State.projectionScenario === "esperado" ? "selected" : ""}>Escenario Esperado (Base 100%)</option>
          <option value="optimista" ${State.projectionScenario === "optimista" ? "selected" : ""}>Escenario Optimista (+8% ing / -8% variables)</option>
        </select>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Saldo Inicial Real Hoy</span>
        <span class="kpi-value">${fmtMXN(p.initial_real_balance)}</span>
        <span class="kpi-sub">Efectivo real actual en cuentas</span>
      </div>
      <div class="card kpi-card ${p.final_projected_balance < 0 ? "kpi-danger" : "kpi-blue"}">
        <span class="kpi-label">Saldo Proyectado a ${p.horizon_months} Meses</span>
        <span class="kpi-value">${fmtMXN(p.final_projected_balance)}</span>
        <span class="kpi-sub">Escenario: ${p.scenario.toUpperCase()}</span>
      </div>
      <div class="card kpi-card ${p.lowest_projected_balance < 0 ? "kpi-danger" : "kpi-warn"}">
        <span class="kpi-label">Punto Mínimo de Liquidez</span>
        <span class="kpi-value">${fmtMXN(p.lowest_projected_balance)}</span>
        <span class="kpi-sub">Saldo mínimo estimado en el periodo</span>
      </div>
      <div class="card kpi-card ${p.first_insufficient_balance_date ? "kpi-danger" : ""}">
        <span class="kpi-label">Primer Día con Saldo Insuficiente</span>
        <span class="kpi-value" style="color:${p.first_insufficient_balance_date ? "var(--red)" : "var(--emerald)"};">
          ${p.first_insufficient_balance_date ? fmtDateMX(p.first_insufficient_balance_date) : "Sin déficit proyectado"}
        </span>
        <span class="kpi-sub">${p.first_insufficient_balance_date ? "¡Atención! Liquidez < $0.00" : "Liquidez suficiente en todo el horizonte"}</span>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Simulador Interactivo de Supuestos (Activar / Desactivar)</h3>
        <div style="margin-bottom:0.75rem;">
          <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.86rem;">
            <input type="checkbox" ${State.includeOptionalExpenses ? "checked" : ""} onchange="State.includeOptionalExpenses=this.checked;loadSectionData('proyecciones')" />
            Incluir gastos opcionales, variables y suscripciones en la proyección
          </label>
        </div>
        <div style="font-size:0.8rem;font-weight:600;color:var(--text-muted);margin-bottom:0.4rem;">Ingresos Recurrentes Esperados:</div>
        ${(p.configurable_incomes || [])
          .map(
            (inc) => `
          <label style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid var(--border-subtle);font-size:0.84rem;cursor:pointer;">
            <span>
              <input type="checkbox" ${inc.enabled ? "checked" : ""} onchange="toggleProjectionIncome('${inc.id}')" />
              ${inc.name} (${inc.frequency})
            </span>
            <strong>${fmtMXN(inc.net_amount_num)}</strong>
          </label>
        `
          )
          .join("")}
      </div>

      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Curva de Evolución del Saldo Proyectado</h3>
        ${renderLineProjectionChart(p.monthly_projection)}
      </div>
    </div>

    <div class="card">
      <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Desglose Mensual Proyectado</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mes</th>
              <th>Saldo Inicial</th>
              <th>+ Ingresos Esperados</th>
              <th>- Gastos Fijos y Prog.</th>
              <th>- Mensualidades MSI</th>
              <th>- Pagos Deuda / TDC</th>
              <th>= Saldo Proyectado Final</th>
            </tr>
          </thead>
          <tbody>
            ${(p.monthly_projection || [])
              .map(
                (m) => `
              <tr>
                <td><strong>${m.month}</strong></td>
                <td>${fmtMXN(m.starting_balance)}</td>
                <td style="color:var(--emerald);">+${fmtMXN(m.expected_incomes)}</td>
                <td>-${fmtMXN(m.fixed_expenses + m.scheduled_expenses)}</td>
                <td style="color:var(--purple);">-${fmtMXN(m.msi_installments)}</td>
                <td style="color:var(--amber);">-${fmtMXN(m.debt_payments)}</td>
                <td style="font-weight:800;color:${m.projected_balance < 0 ? "var(--red)" : "var(--emerald)"};">
                  ${fmtMXN(m.projected_balance)}
                </td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function toggleProjectionIncome(incId) {
  const idx = State.disabledIncomeIds.indexOf(incId);
  if (idx >= 0) {
    State.disabledIncomeIds.splice(idx, 1);
  } else {
    State.disabledIncomeIds.push(incId);
  }
  loadSectionData("proyecciones");
}

// ============================================================================
// SECCIÓN 12: PRESUPUESTOS
// ============================================================================
function renderBudgetsSection() {
  const bData = State.cache.budgets || { budgets: [], summary: {} };
  const budgets = bData.budgets || [];
  const s = bData.summary || {};

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Presupuestos y Control de Límites</h1>
        <p class="section-subtitle">
          Mensuales, quincenales, catorcenales y semanales con alertas al 70%, 90%, 100% y personalizadas. No duplica pagos de tarjeta.
        </p>
      </div>
      <button class="btn btn-primary" onclick="openBudgetModal()">+ Crear Presupuesto</button>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Total Presupuestado</span>
        <span class="kpi-value">${fmtMXN(s.total_assigned)}</span>
      </div>
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Gasto Real Acumulado</span>
        <span class="kpi-value">${fmtMXN(s.total_spent)}</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Importe Restante Disponible</span>
        <span class="kpi-value">${fmtMXN(s.total_remaining)}</span>
      </div>
      <div class="card kpi-card ${s.overall_consumed_pct >= 90 ? "kpi-danger" : ""}">
        <span class="kpi-label">Porcentaje Global Consumido</span>
        <span class="kpi-value">${s.overall_consumed_pct || 0}%</span>
      </div>
    </div>

    <div class="grid-2">
      ${
        budgets.length
          ? budgets
              .map(
                (b) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.5rem;">
              <div>
                <span class="badge badge-info">${b.period.toUpperCase()}</span>
                <h3 style="font-size:1.05rem;margin-top:0.2rem;">${b.name}</h3>
                <div class="section-subtitle">Categoría: ${b.category_name || "Global (Todas)"} • Ventana: ${fmtDateMX(b.window_start)} al ${fmtDateMX(b.window_end)}</div>
              </div>
              <strong style="font-size:1.1rem;">${b.consumed_pct}%</strong>
            </div>
            <div class="progress-track" style="margin:0.65rem 0;">
              <div class="progress-fill ${b.consumed_pct >= 90 ? "danger" : b.consumed_pct >= 70 ? "warn" : ""}" style="width:${Math.min(100, b.consumed_pct)}%;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;">
              <span>Gastado: <strong>${fmtMXN(b.spent_amount)}</strong></span>
              <span>Límite: <strong>${fmtMXN(b.limit_amount)}</strong></span>
              <span>Restante: <strong style="color:${b.remaining_amount_num < 0 ? "var(--red)" : "var(--emerald)"};">${fmtMXN(b.remaining_amount)}</strong></span>
            </div>
            ${
              (b.active_alerts || []).length
                ? `<div style="margin-top:0.6rem;font-size:0.76rem;color:var(--amber);">⚠️ Alertas activas: ${b.active_alerts.join(" | ")}</div>`
                : ""
            }
          </div>
        `
              )
              .join("")
          : `<div class="card">No hay presupuestos configurados.</div>`
      }
    </div>
  `;
}

// ============================================================================
// SECCIÓN 13: DEUDAS, PRÉSTAMOS Y SUSCRIPCIONES RECURRENTES
// ============================================================================
function renderLoansAndSubscriptionsSection() {
  const data = State.cache.loans || { loans: [], subscriptions: [], total_remaining_debt: 0, monthly_equivalent_total: 0 };
  const loans = data.loans || [];
  const subs = data.subscriptions || [];

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Deudas, Préstamos y Suscripciones Recurrentes</h1>
        <p class="section-subtitle">
          Administra préstamos personales, automotrices, hipotecarios y servicios recurrentes con historial de abonos parciales.
        </p>
      </div>
      <div style="display:flex;gap:0.5rem;">
        <button class="btn btn-primary" onclick="openLoanModal()">+ Registrar Préstamo / Deuda</button>
        <button class="btn btn-navy" onclick="openSubscriptionModal()">+ Agregar Suscripción</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">🏦 Préstamos y Créditos Activos (Saldo Pendiente: ${fmtMXN(data.total_remaining_debt)})</h3>
        ${
          loans.length
            ? loans
                .map(
                  (ln) => `
              <div style="padding:0.85rem;background:var(--bg-input);border-radius:10px;margin-bottom:0.75rem;border:1px solid var(--border-subtle);">
                <div style="display:flex;justify-content:space-between;">
                  <strong>${ln.name} (${ln.creditor})</strong>
                  <span class="badge ${ln.status === "active" ? "badge-warn" : "badge-success"}">${ln.status}</span>
                </div>
                <div style="font-size:0.8rem;color:var(--text-secondary);margin:0.35rem 0;">
                  Inicial: ${fmtMXN(ln.initial_balance)} • Pendiente: <strong style="color:var(--amber);">${fmtMXN(ln.remaining_balance)}</strong> • Tasa: ${ln.interest_rate}% anual
                </div>
                <div class="progress-track" style="margin-bottom:0.5rem;">
                  <div class="progress-fill" style="width:${ln.progress_pct}%;"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;">
                  <span>Próximo pago (${fmtDateMX(ln.next_payment_date)}): <strong>${fmtMXN(ln.scheduled_payment)}</strong></span>
                  ${
                    ln.status === "active"
                      ? `<button class="btn btn-primary btn-sm" onclick="openLoanPaymentModal('${ln.id}', '${ln.name}', '${ln.scheduled_payment}')">Registrar Abono</button>`
                      : ""
                  }
                </div>
              </div>
            `
                )
                .join("")
            : `<p class="section-subtitle">No tienes préstamos registrados.</p>`
        }
      </div>

      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">🔁 Suscripciones y Cargos Domiciliados (${fmtMXN(data.monthly_equivalent_total)} / mes)</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Servicio</th><th>Frecuencia</th><th>Próximo Cargo</th><th>Medio de Cargo</th><th>Importe</th></tr>
            </thead>
            <tbody>
              ${
                subs.length
                  ? subs
                      .map(
                        (sb) => `
                  <tr>
                    <td><strong>${sb.name}</strong></td>
                    <td><span class="badge badge-info">${sb.frequency}</span></td>
                    <td>${fmtDateMX(sb.next_billing_date)}</td>
                    <td>${sb.card_name || sb.account_name || sb.payment_method}</td>
                    <td><strong>${fmtMXN(sb.amount)}</strong></td>
                  </tr>
                `
                      )
                      .join("")
                  : `<tr><td colspan="5">No hay suscripciones registradas.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// SECCIÓN ESPECIAL: PÓLIZAS DE SEGUROS MENSUALES (Auto, Dispositivos, Hogar, Salud)
// ============================================================================
function renderInsurancesSection() {
  const insData = State.cache.insurances || { insurances: [], summary: {} };
  const allPolicies = insData.insurances || [];
  const s = insData.summary || {};
  const byType = s.by_type_monthly || {};

  const filtered = State.insuranceFilterType
    ? allPolicies.filter((p) => p.insurance_type === State.insuranceFilterType)
    : allPolicies;

  const typeMeta = {
    auto: { icon: "🚗", label: "Seguro de Auto / Moto", badge: "badge-info" },
    dispositivos: { icon: "📱", label: "Dispositivos (Celular, Laptop, AppleCare+)", badge: "badge-purple" },
    hogar: { icon: "🏠", label: "Hogar y Contenidos", badge: "badge-success" },
    gastos_medicos: { icon: "🏥", label: "Gastos Médicos Mayores / Salud", badge: "badge-danger" },
    vida: { icon: "❤️", label: "Seguro de Vida", badge: "badge-warn" },
    mascotas: { icon: "🐾", label: "Seguro de Mascotas", badge: "badge-info" },
    otro: { icon: "🛡️", label: "Otro Seguro / Protección", badge: "badge-info" },
  };

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Seguros Mensuales y Pólizas (Auto, Dispositivos, Hogar y Salud)</h1>
        <p class="section-subtitle">
          Administra los seguros que pagas mensualmente o por periodo: vehículo, celular/laptop, departamento/casa, gastos médicos y vida. Integrados con tu calendario y flujo de efectivo.
        </p>
      </div>
      <button class="btn btn-primary" onclick="openInsuranceModal()">+ Agregar Póliza de Seguro</button>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Pólizas de Seguro Activas</span>
        <span class="kpi-value">${s.active_policies_count || 0}</span>
        <span class="kpi-sub">De ${s.total_policies_count || 0} pólizas registradas</span>
      </div>
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Gasto Mensual en Seguros</span>
        <span class="kpi-value">${fmtMXN(s.monthly_equivalent_total)}</span>
        <span class="kpi-sub">Compromiso fijo mensualizado</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Inversión Anual en Protección</span>
        <span class="kpi-value">${fmtMXN(s.annual_equivalent_total)}</span>
        <span class="kpi-sub">Costo anualizado total (12 meses)</span>
      </div>
      <div class="card kpi-card kpi-purple">
        <span class="kpi-label">Principales Coberturas Mensuales</span>
        <div style="font-size:0.78rem;margin-top:0.35rem;display:flex;flex-direction:column;gap:0.2rem;">
          <span>🚗 Auto: <strong>${fmtMXN(byType.auto || 0)}/mes</strong></span>
          <span>📱 Dispositivos: <strong>${fmtMXN(byType.dispositivos || 0)}/mes</strong></span>
          <span>🏠 Hogar: <strong>${fmtMXN(byType.hogar || 0)}/mes</strong></span>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom:1.25rem;display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center;justify-content:space-between;">
      <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
        <button class="btn ${State.insuranceFilterType === "" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='';renderApp()">
          Todos (${allPolicies.length})
        </button>
        <button class="btn ${State.insuranceFilterType === "auto" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='auto';renderApp()">
          🚗 Auto
        </button>
        <button class="btn ${State.insuranceFilterType === "dispositivos" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='dispositivos';renderApp()">
          📱 Dispositivos
        </button>
        <button class="btn ${State.insuranceFilterType === "hogar" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='hogar';renderApp()">
          🏠 Hogar
        </button>
        <button class="btn ${State.insuranceFilterType === "gastos_medicos" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='gastos_medicos';renderApp()">
          🏥 Gastos Médicos
        </button>
        <button class="btn ${State.insuranceFilterType === "vida" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='vida';renderApp()">
          ❤️ Vida
        </button>
        <button class="btn ${State.insuranceFilterType === "mascotas" ? "btn-primary" : "btn-outline"} btn-sm" onclick="State.insuranceFilterType='mascotas';renderApp()">
          🐾 Mascotas
        </button>
      </div>
    </div>

    <div class="grid-2">
      ${
        filtered.length
          ? filtered
              .map((ins) => {
                const meta = typeMeta[ins.insurance_type] || typeMeta.otro;
                const instrumentLabel =
                  ins.payment_method === "tarjeta_credito"
                    ? `💳 TDC: ${ins.card_bank ? ins.card_bank + " " : ""}${ins.card_name || "Tarjeta"}`
                    : `🏦 Cuenta: ${ins.account_name || ins.payment_method}`;
                return `
              <div class="card" style="${ins.status !== "active" ? "opacity:0.68;" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;margin-bottom:0.65rem;">
                  <div>
                    <div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap;margin-bottom:0.3rem;">
                      <span class="badge ${meta.badge}">${meta.icon} ${meta.label}</span>
                      <span class="badge badge-info">${ins.insurer}</span>
                      ${ins.policy_number ? `<span style="font-size:0.74rem;color:var(--text-muted);">Póliza: <strong>${ins.policy_number}</strong></span>` : ""}
                    </div>
                    <h3 style="font-size:1.1rem;">${ins.name}</h3>
                    ${
                      ins.covered_item
                        ? `<div style="font-size:0.83rem;color:var(--emerald);font-weight:600;margin-top:0.15rem;">🎯 Bien protegido: ${ins.covered_item}</div>`
                        : ""
                    }
                  </div>
                  <span class="badge ${
                    ins.status === "active" ? "badge-success" : ins.status === "paused" ? "badge-warn" : "badge-danger"
                  }">
                    ${ins.status === "active" ? "ACTIVA" : ins.status.toUpperCase()}
                  </span>
                </div>

                <div class="grid-2" style="gap:0.65rem;background:var(--bg-input);padding:0.8rem;border-radius:10px;margin:0.75rem 0;font-size:0.82rem;">
                  <div>
                    <div style="color:var(--text-muted);">Pago (${ins.frequency.toUpperCase()}):</div>
                    <div style="font-size:1.1rem;font-weight:800;color:var(--emerald);">${fmtMXN(ins.amount)}</div>
                    ${
                      ins.frequency !== "mensual"
                        ? `<div style="font-size:0.73rem;color:var(--text-muted);">Equivalente mensual: ${fmtMXN(ins.monthly_equivalent_num)}</div>`
                        : ""
                    }
                  </div>
                  <div>
                    <div style="color:var(--text-muted);">Próxima Fecha de Cobro:</div>
                    <div style="font-size:1rem;font-weight:800;color:var(--amber);">📅 ${fmtDateMX(ins.next_billing_date)}</div>
                    <div style="font-size:0.73rem;color:var(--text-muted);">Día de cargo: ${ins.billing_day}</div>
                  </div>
                  <div>
                    <div style="color:var(--text-muted);">Medio de Pago Domiciliado:</div>
                    <div style="font-weight:700;">${instrumentLabel}</div>
                  </div>
                  <div>
                    <div style="color:var(--text-muted);">Vigencia de Póliza:</div>
                    <div style="font-weight:600;">${fmtDateMX(ins.start_date)} ${ins.end_date ? "al " + fmtDateMX(ins.end_date) : "• Renovación continua"}</div>
                  </div>
                </div>

                ${
                  ins.deductible_info
                    ? `<div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:0.45rem;">🛡️ <strong>Cobertura / Deducible:</strong> ${ins.deductible_info}</div>`
                    : ""
                }
                ${
                  ins.notes
                    ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:0.75rem;">📝 ${ins.notes}</div>`
                    : ""
                }

                <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.5rem;">
                  ${
                    ins.status === "active"
                      ? `
                    <button class="btn btn-primary btn-sm" onclick="handlePayInsurance('${ins.id}')">
                      ✓ Registrar Pago del Seguro (${fmtMXN(ins.amount)})
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="handleInsuranceStatus('${ins.id}', 'paused')">
                      ⏸ Pausar
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="handleInsuranceStatus('${ins.id}', 'cancelled')">
                      ✕ Cancelar Póliza
                    </button>
                  `
                      : `
                    <button class="btn btn-primary btn-sm" onclick="handleInsuranceStatus('${ins.id}', 'active')">
                      ▶ Reactivar Póliza
                    </button>
                  `
                  }
                </div>
              </div>
            `;
              })
              .join("")
          : `<div class="card">No hay pólizas de seguro registradas en esta categoría. Haz clic en "+ Agregar Póliza de Seguro".</div>`
      }
    </div>
  `;
}

async function handlePayInsurance(policyId) {
  try {
    const res = await apiFetch("/api/insurances/pay", {
      method: "POST",
      body: JSON.stringify({ policy_id: policyId, payment_date: todayISO() }),
    });
    State.cache.insurances = res;
    showToast("Pago de seguro registrado en Gastos y próxima fecha de cobro actualizada");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleInsuranceStatus(policyId, status) {
  try {
    const res = await apiFetch("/api/insurances/status", {
      method: "POST",
      body: JSON.stringify({ policy_id: policyId, status }),
    });
    State.cache.insurances = res;
    showToast(`Estado de la póliza actualizado a '${status}'`);
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// SECCIÓN 14: METAS DE AHORRO Y PATRIMONIO NETO
// ============================================================================
function renderSavingsAndPatrimonySection() {
  const sData = State.cache.savings || { goals: [], patrimony: {} };
  const goals = sData.goals || [];
  const pat = sData.patrimony || {};

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Metas de Ahorro, Inversiones y Patrimonio Neto</h1>
        <p class="section-subtitle">
          Calcula tu aportación requerida por periodo y tu patrimonio real (nunca suma el límite de crédito de tarjetas al patrimonio).
        </p>
      </div>
      <button class="btn btn-primary" onclick="openSavingsGoalModal()">+ Nueva Meta de Ahorro / Inversión</button>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Activos Líquidos en Cuentas</span>
        <span class="kpi-value">${fmtMXN(pat.cash_and_bank_assets)}</span>
      </div>
      <div class="card kpi-card kpi-blue">
        <span class="kpi-label">Inversiones y Activos Independientes</span>
        <span class="kpi-value">${fmtMXN(pat.investment_and_goal_assets)}</span>
      </div>
      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Pasivos Totales (Tarjetas + Préstamos)</span>
        <span class="kpi-value">${fmtMXN(pat.total_liabilities)}</span>
        <span class="kpi-sub">TDC: ${fmtMXN(pat.card_debt_liabilities)} | Préstamos: ${fmtMXN(pat.loan_debt_liabilities)}</span>
      </div>
      <div class="card kpi-card" style="border-color:var(--emerald);">
        <span class="kpi-label">Patrimonio Neto Real</span>
        <span class="kpi-value" style="color:var(--emerald);">${fmtMXN(pat.net_worth)}</span>
        <span class="kpi-sub">Total Activos (${fmtMXN(pat.total_assets)}) - Pasivos</span>
      </div>
    </div>

    <div class="grid-2">
      ${
        goals.length
          ? goals
              .map(
                (g) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <span class="badge badge-info">${g.asset_type.toUpperCase()}</span>
                <h3 style="font-size:1.1rem;margin-top:0.25rem;">${g.name}</h3>
                <div class="section-subtitle">Fecha objetivo: ${fmtDateMX(g.target_date)} (${g.days_remaining} días restantes)</div>
              </div>
              <span class="badge badge-success">${g.progress_pct}%</span>
            </div>
            <div class="progress-track" style="margin:0.75rem 0;">
              <div class="progress-fill" style="width:${g.progress_pct}%;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:0.65rem;">
              <span>Acumulado: <strong style="color:var(--emerald);">${fmtMXN(g.current_amount)}</strong></span>
              <span>Meta: <strong>${fmtMXN(g.target_amount)}</strong></span>
              <span>Faltante: <strong>${fmtMXN(g.missing_amount_num)}</strong></span>
            </div>
            <div style="padding:0.65rem;background:var(--bg-input);border-radius:8px;font-size:0.8rem;display:flex;justify-content:space-between;align-items:center;">
              <span>Aportación sugerida (${g.contribution_frequency}): <strong>${fmtMXN(g.required_contribution_per_period_num)}</strong></span>
              <button class="btn btn-primary btn-sm" onclick="openContributeGoalModal('${g.id}', '${g.name}')">+ Abonar a Meta</button>
            </div>
          </div>
        `
              )
              .join("")
          : `<div class="card">No hay metas de ahorro registradas.</div>`
      }
    </div>
  `;
}

// ============================================================================
// SECCIÓN 15: REPORTES, ESTADÍSTICAS Y EXPORTACIÓN REAL (CSV, EXCEL, PDF)
// ============================================================================
function renderReportsSection() {
  const r = State.cache.reports;
  if (!r) return `<div class="card">Generando reportes contables...</div>`;
  const ab = r.accounting_breakdown || {};
  const ant = r.ant_expenses_report || { total: 0, count: 0, items: [] };

  const exportQuery = new URLSearchParams({
    token: State.token || "",
    period: State.dashboardPeriod,
    start_date: r.period.start_date,
    end_date: r.period.end_date,
  }).toString();

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Reportes Contables, Estadísticas y Exportación</h1>
        <p class="section-subtitle">
          Periodo: ${fmtDateMX(r.period.start_date)} al ${fmtDateMX(r.period.end_date)} • Separa Gasto Económico, Flujo de Efectivo y Pago de Deuda.
        </p>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <a class="btn btn-primary" href="/api/export/csv?${exportQuery}" download="reporte_finanzas_mx.csv">⬇ Exportar CSV</a>
        <a class="btn btn-navy" href="/api/export/xlsx?${exportQuery}" download="reporte_finanzas_mx.xlsx">📊 Exportar Excel (.xlsx)</a>
        <a class="btn btn-outline" href="/api/export/pdf?${exportQuery}" download="reporte_finanzas_mx.pdf">📄 Exportar PDF</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <span class="kpi-label">Entradas de Efectivo (Ingresos)</span>
        <span class="kpi-value">${fmtMXN(ab.cash_inflow)}</span>
        <span class="kpi-sub">Ingresos reales depositados</span>
      </div>
      <div class="card kpi-card kpi-danger">
        <span class="kpi-label">Gasto Económico del Periodo</span>
        <span class="kpi-value">${fmtMXN(ab.economic_spending)}</span>
        <span class="kpi-sub">Compras débito + tarjeta + MSI en fecha de compra</span>
      </div>
      <div class="card kpi-card kpi-warn">
        <span class="kpi-label">Salida Real de Efectivo Bancario</span>
        <span class="kpi-value">${fmtMXN(ab.cash_outflow)}</span>
        <span class="kpi-sub">Gastos efectivo/débito + pagos a tarjetas/deudas</span>
      </div>
      <div class="card kpi-card kpi-purple">
        <span class="kpi-label">Liquidación / Pago de Deuda</span>
        <span class="kpi-value">${fmtMXN(ab.debt_repayment)}</span>
        <span class="kpi-sub">Pagos a TDC y préstamos (no duplica consumo)</span>
      </div>
    </div>

    <div class="grid-3">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Gastos por Categoría</h3>
        ${renderHorizontalCategoryChart(r.expenses_by_category)}
      </div>
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Gastos por Comercio Principal</h3>
        ${
          (r.expenses_by_merchant || []).length
            ? r.expenses_by_merchant
                .slice(0, 7)
                .map(
                  (m) => `
              <div style="display:flex;justify-content:space-between;padding:0.4rem 0;border-bottom:1px solid var(--border-subtle);font-size:0.83rem;">
                <span>${m.merchant}</span>
                <strong>${fmtMXN(m.amount)}</strong>
              </div>
            `
                )
                .join("")
            : `<p class="section-subtitle">Sin registros por comercio.</p>`
        }
      </div>
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">Gastos por Cuenta y Tarjeta</h3>
        ${
          (r.expenses_by_instrument || []).length
            ? r.expenses_by_instrument
                .map(
                  (inst) => `
              <div style="display:flex;justify-content:space-between;padding:0.4rem 0;border-bottom:1px solid var(--border-subtle);font-size:0.83rem;">
                <span>${inst.instrument}</span>
                <strong>${fmtMXN(inst.amount)}</strong>
              </div>
            `
                )
                .join("")
            : `<p class="section-subtitle">Sin movimientos.</p>`
        }
        <div style="margin-top:1rem;padding-top:0.75rem;border-top:1px solid var(--border-subtle);">
          <h4 style="font-size:0.85rem;color:var(--amber);">🐜 Reporte de Gastos Hormiga</h4>
          <p style="font-size:0.8rem;color:var(--text-secondary);margin-top:0.25rem;">
            Total acumulado: <strong>${fmtMXN(ant.total)}</strong> en <strong>${ant.count}</strong> microgastos.
          </p>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// SECCIÓN 16, 17 y 18: CONFIGURACIÓN, NOTIFICACIONES, CATEGORÍAS Y AUDITORÍA
// ============================================================================
function renderSettingsSection() {
  const notifData = State.cache.notifications || { config: {}, delivery_channels: {} };
  const cfg = notifData.config || {};
  const channels = notifData.delivery_channels || {};
  const logs = State.cache.auditLogs || [];

  const notifLabels = {
    upcoming_payments: "Pagos próximos de tarjetas y préstamos",
    cut_dates: "Fechas de corte de tarjetas",
    expected_payroll: "Nóminas e ingresos esperados",
    delayed_income: "Ingresos retrasados",
    exceeded_budgets: "Presupuestos excedidos (70%, 90%, 100%)",
    high_card_utilization: "Utilización elevada de líneas de crédito",
    insufficient_balance: "Posibles saldos insuficientes en proyección",
    upcoming_subscriptions: "Suscripciones próximas a renovarse",
    pending_msi: "Compras MSI con mensualidades pendientes",
  };

  return `
    <div class="section-header">
      <div>
        <h1 class="section-title">Configuración, Categorías, Alertas y Respaldo</h1>
        <p class="section-subtitle">Personaliza anticipación y prioridad de notificaciones, crea categorías y descarga copias de seguridad.</p>
      </div>
      <a class="btn btn-primary" href="/api/export/backup?token=${encodeURIComponent(State.token || "")}" download="respaldo_finanzas_mx.json">
        💾 Descargar Respaldo Completo (JSON)
      </a>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">🔔 Configuración de Notificaciones In-App</h3>
        <div style="display:flex;flex-direction:column;gap:0.65rem;">
          ${Object.entries(notifLabels)
            .map(([key, label]) => {
              const item = cfg[key] || { enabled: true, days_ahead: 3, priority: "medium" };
              return `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.5rem;background:var(--bg-input);border-radius:8px;font-size:0.82rem;">
                <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;">
                  <input type="checkbox" ${item.enabled ? "checked" : ""} onchange="updateNotifSetting('${key}', 'enabled', this.checked)" />
                  <span>${label}</span>
                </label>
                <div style="display:flex;gap:0.4rem;align-items:center;">
                  <select class="form-control" style="padding:0.25rem 0.4rem;font-size:0.75rem;" onchange="updateNotifSetting('${key}', 'priority', this.value)">
                    <option value="low" ${item.priority === "low" ? "selected" : ""}>Baja</option>
                    <option value="medium" ${item.priority === "medium" ? "selected" : ""}>Media</option>
                    <option value="high" ${item.priority === "high" ? "selected" : ""}>Alta</option>
                    <option value="critical" ${item.priority === "critical" ? "selected" : ""}>Crítica</option>
                  </select>
                </div>
              </div>
            `;
            })
            .join("")}
        </div>

        <h4 style="font-size:0.85rem;margin:1rem 0 0.5rem;">Estado Real de Canales e Integraciones</h4>
        <div style="font-size:0.78rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.4rem;">
          <div>✅ <strong>Notificaciones In-App:</strong> Activas y operativas en tiempo real.</div>
          <div>ℹ️ <strong>Correo SMTP:</strong> ${channels.email_smtp ? channels.email_smtp.description : "No configurado."}</div>
          <div>ℹ️ <strong>PostgreSQL / Supabase RLS:</strong> Esquema listo en <code>backend/supabase_schema.sql</code>. Motor activo actual: SQLite 3.45 Relacional local.</div>
        </div>
      </div>

      <div class="card">
        <h3 style="font-size:0.95rem;margin-bottom:0.75rem;">🏷️ Crear Categoría Personalizada</h3>
        <form onsubmit="handleCreateCategory(event)">
          <div class="form-grid">
            <div class="form-group">
              <label>Nombre de la Categoría</label>
              <input type="text" id="new-cat-name" class="form-control" placeholder="Ej. Colegiaturas, Mascotas, Gimnasio" required />
            </div>
            <div class="form-group">
              <label>Tipo</label>
              <select id="new-cat-type" class="form-control">
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
                <option value="both">Ambos</option>
              </select>
            </div>
            <div class="form-group">
              <label>Color Distintivo</label>
              <input type="color" id="new-cat-color" class="form-control" value="#10b981" style="height:38px;" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">+ Guardar Categoría</button>
        </form>

        <h3 style="font-size:0.95rem;margin:1.25rem 0 0.65rem;">🛡️ Bitácora Auditable de Cambios y Conciliaciones</h3>
        <div style="max-height:260px;overflow-y:auto;font-size:0.76rem;">
          ${logs
            .slice(0, 18)
            .map(
              (l) => `
            <div style="padding:0.4rem 0;border-bottom:1px solid var(--border-subtle);">
              <strong>[${l.entity_type} • ${l.action}]</strong> ${fmtDateMX(l.created_at)}
              ${l.reason ? ` — <em>${l.reason}</em>` : ""}
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;
}

async function updateNotifSetting(key, field, value) {
  try {
    const cur = (State.cache.notifications && State.cache.notifications.config) || {};
    const updated = { ...cur, [key]: { ...(cur[key] || {}), [field]: value } };
    await apiFetch("/api/settings", {
      method: "POST",
      body: JSON.stringify({ notification_config: updated }),
    });
    showToast("Preferencia de notificación actualizada");
    await loadSectionData("configuracion");
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleCreateCategory(e) {
  e.preventDefault();
  try {
    const name = document.getElementById("new-cat-name").value;
    const type = document.getElementById("new-cat-type").value;
    const color = document.getElementById("new-cat-color").value;
    await apiFetch("/api/categories", {
      method: "POST",
      body: JSON.stringify({ name, type, color }),
    });
    showToast(`Categoría '${name}' creada`);
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ============================================================================
// MODALES OPERATIVOS (Gasto Rápido/Avanzado, Ingreso, MSI, Tarjeta, Pago, etc.)
// ============================================================================
function closeModal() {
  const root = document.getElementById("modal-root");
  if (root) root.innerHTML = "";
}

function showModal(title, bodyHtml) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)closeModal()">
      <div class="modal-box">
        <div class="modal-header">
          <h3 style="font-size:1.1rem;font-weight:800;">${title}</h3>
          <button class="btn btn-outline btn-sm" onclick="closeModal()">✕ Cerrar</button>
        </div>
        ${bodyHtml}
      </div>
    </div>
  `;
}

function openExpenseModal(prefill = {}) {
  const expCats = State.cache.categories.filter((c) => c.type === "expense" || c.type === "both");
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  const cards = State.cache.cards;

  showModal(
    "Registrar Gasto (Modo Rápido y Detallado)",
    `
    <form onsubmit="submitExpenseForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Descripción del Gasto *</label>
          <input type="text" id="exp-desc" class="form-control" value="${prefill.description || ""}" placeholder="Ej. Supermercado, Gasolina, Cena..." required />
        </div>
        <div class="form-group">
          <label>Importe (MXN) *</label>
          <input type="number" step="0.01" min="0.01" id="exp-amount" class="form-control" value="${prefill.amount || ""}" placeholder="0.00" required />
        </div>
        <div class="form-group">
          <label>Fecha de Compra *</label>
          <input type="date" id="exp-date" class="form-control" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label>Categoría Principal *</label>
          <select id="exp-cat" class="form-control">
            ${expCats.map((c) => `<option value="${c.id}" ${prefill.category_id === c.id ? "selected" : ""}>${c.name}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Forma de Pago *</label>
          <select id="exp-method" class="form-control" onchange="toggleExpenseInstrument(this.value)">
            <option value="debito" ${prefill.payment_method === "debito" ? "selected" : ""}>Tarjeta de Débito</option>
            <option value="efectivo" ${prefill.payment_method === "efectivo" ? "selected" : ""}>Efectivo</option>
            <option value="transferencia" ${prefill.payment_method === "transferencia" ? "selected" : ""}>Transferencia SPEI</option>
            <option value="tarjeta_credito" ${prefill.payment_method === "tarjeta_credito" ? "selected" : ""}>Tarjeta de Crédito</option>
          </select>
        </div>
        <div class="form-group" id="exp-acc-wrap" style="${prefill.payment_method === "tarjeta_credito" ? "display:none;" : ""}">
          <label>Cuenta Bancaria o Efectivo</label>
          <select id="exp-acc" class="form-control">
            ${accs.map((a) => `<option value="${a.id}" ${prefill.account_id === a.id ? "selected" : ""}>${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group" id="exp-card-wrap" style="${prefill.payment_method === "tarjeta_credito" ? "" : "display:none;"}">
          <label>Tarjeta de Crédito</label>
          <select id="exp-card" class="form-control">
            ${cards.map((c) => `<option value="${c.id}" ${prefill.card_id === c.id ? "selected" : ""}>${c.bank} - ${c.name} (Disp: ${fmtMXN(c.available_credit)})</option>`).join("")}
          </select>
        </div>
      </div>

      <details style="margin:0.75rem 0;">
        <summary style="cursor:pointer;font-size:0.84rem;font-weight:600;color:var(--emerald);">
          + Abrir Opciones Avanzadas (Subcategoría, Comercio, Estado, División por Categorías, Gasto Hormiga)
        </summary>
        <div class="form-grid" style="margin-top:0.75rem;">
          <div class="form-group">
            <label>Comercio / Establecimiento</label>
            <input type="text" id="exp-merchant" class="form-control" value="${prefill.merchant || ""}" placeholder="Ej. Walmart, Oxxo, CFE" />
          </div>
          <div class="form-group">
            <label>Subcategoría</label>
            <input type="text" id="exp-subcat" class="form-control" value="${prefill.subcategory_name || ""}" placeholder="Ej. Despensa, Combustible" />
          </div>
          <div class="form-group">
            <label>Naturaleza del Gasto</label>
            <select id="exp-type" class="form-control">
              <option value="variable">Variable</option>
              <option value="fijo">Fijo</option>
              <option value="extraordinario">Extraordinario</option>
              <option value="recurrente">Recurrente</option>
            </select>
          </div>
          <div class="form-group">
            <label>Estado del Gasto</label>
            <select id="exp-status" class="form-control">
              <option value="completed">Ejecutado / Pagado (Descuenta ahora)</option>
              <option value="scheduled">Programado (No descuenta hasta su fecha)</option>
              <option value="pending">Pendiente por pagar</option>
            </select>
          </div>
          <div class="form-group">
            <label>Etiquetas (separadas por coma)</label>
            <input type="text" id="exp-tags" class="form-control" placeholder="Ej. deducible, viaje, familia" />
          </div>
          <div class="form-group">
            <label>Folio / Comprobante (Opcional)</label>
            <input type="text" id="exp-receipt" class="form-control" placeholder="Ej. Factura A-9021" />
          </div>
        </div>
        <div style="display:flex;gap:1.25rem;flex-wrap:wrap;margin:0.5rem 0;font-size:0.82rem;">
          <label><input type="checkbox" id="exp-ant" /> 🐜 Marcar como Gasto Hormiga</label>
          <label><input type="checkbox" id="exp-tpl" /> ⚡ Guardar como Plantilla Frecuente</label>
        </div>
      </details>

      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Gasto</button>
      </div>
    </form>
  `
  );
}

function toggleExpenseInstrument(method) {
  const accW = document.getElementById("exp-acc-wrap");
  const cardW = document.getElementById("exp-card-wrap");
  if (method === "tarjeta_credito") {
    accW.style.display = "none";
    cardW.style.display = "";
  } else {
    accW.style.display = "";
    cardW.style.display = "none";
  }
}

function applyExpenseTemplate(tpl) {
  openExpenseModal(tpl);
}

async function submitExpenseForm(e) {
  e.preventDefault();
  try {
    const method = document.getElementById("exp-method").value;
    const payload = {
      description: document.getElementById("exp-desc").value,
      amount: document.getElementById("exp-amount").value,
      date: document.getElementById("exp-date").value,
      category_id: document.getElementById("exp-cat").value,
      payment_method: method,
      account_id: method !== "tarjeta_credito" ? document.getElementById("exp-acc")?.value : null,
      card_id: method === "tarjeta_credito" ? document.getElementById("exp-card")?.value : null,
      merchant: document.getElementById("exp-merchant")?.value || "",
      subcategory_name: document.getElementById("exp-subcat")?.value || "",
      expense_type: document.getElementById("exp-type")?.value || "variable",
      status: document.getElementById("exp-status")?.value || "completed",
      tags: document.getElementById("exp-tags")?.value || "",
      receipt_ref: document.getElementById("exp-receipt")?.value || "",
      is_ant_expense: document.getElementById("exp-ant")?.checked || false,
      save_as_template: document.getElementById("exp-tpl")?.checked || false,
    };
    const res = await apiFetch("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
    closeModal();
    if (res.potential_duplicates && res.potential_duplicates.length) {
      showToast(`Gasto registrado. Aviso: se detectó ${res.potential_duplicates.length} movimiento similar en fechas cercanas.`);
    } else {
      showToast("Gasto registrado correctamente");
    }
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openIncomeModal() {
  const incCats = State.cache.categories.filter((c) => c.type === "income" || c.type === "both");
  const accs = State.cache.accounts.filter((a) => a.status === "active");

  showModal(
    "Agregar Ingreso o Configurar Nómina Recurrente",
    `
    <form onsubmit="submitIncomeForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre o Descripción *</label>
          <input type="text" id="inc-name" class="form-control" placeholder="Ej. Nómina Quincenal, Bono, Aguinaldo..." required />
        </div>
        <div class="form-group">
          <label>Fuente de Ingreso *</label>
          <select id="inc-source" class="form-control">
            <option value="Sueldo">Sueldo / Nómina</option>
            <option value="Bonos">Bonos</option>
            <option value="Comisiones">Comisiones</option>
            <option value="Horas Extra">Horas Extra</option>
            <option value="Aguinaldo">Aguinaldo</option>
            <option value="Reparto de Utilidades (PTU)">Reparto de Utilidades (PTU)</option>
            <option value="Trabajos Independientes">Trabajos Independientes / Freelance</option>
            <option value="Ventas">Ventas</option>
            <option value="Rentas">Rentas</option>
            <option value="Otros">Otros Ingresos</option>
          </select>
        </div>
        <div class="form-group">
          <label>Importe Neto Recibido (MXN) *</label>
          <input type="number" step="0.01" min="0.01" id="inc-net" class="form-control" placeholder="0.00" required />
        </div>
        <div class="form-group">
          <label>Importe Bruto (Opcional)</label>
          <input type="number" step="0.01" id="inc-gross" class="form-control" placeholder="0.00" />
        </div>
        <div class="form-group">
          <label>Deducciones ISR/IMSS (Opcional)</label>
          <input type="number" step="0.01" id="inc-ded" class="form-control" placeholder="0.00" />
        </div>
        <div class="form-group">
          <label>Cuenta de Destino *</label>
          <select id="inc-acc" class="form-control">
            ${accs.map((a) => `<option value="${a.id}">${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Categoría</label>
          <select id="inc-cat" class="form-control">
            ${incCats.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Fecha Inicial / Esperada *</label>
          <input type="date" id="inc-date" class="form-control" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label>Frecuencia *</label>
          <select id="inc-freq" class="form-control">
            <option value="unico">Único</option>
            <option value="quincenal_15_ultimo">Quincenal (Días 15 y último del mes)</option>
            <option value="catorcenal">Catorcenal (Exactamente cada 14 días)</option>
            <option value="quincenal_fechas">Quincenal por fechas configurables (Ej. 10 y 25)</option>
            <option value="semanal">Semanal (Cada 7 días)</option>
            <option value="mensual">Mensual</option>
            <option value="anual">Anual</option>
            <option value="personalizada">Personalizada (Cada N días)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Estado Inicial</label>
          <select id="inc-status" class="form-control">
            <option value="recibido">Recibido (Suma al saldo real hoy)</option>
            <option value="esperado">Esperado / Programado (No suma hasta recibirse)</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Ingreso</button>
      </div>
    </form>
  `
  );
}

async function submitIncomeForm(e) {
  e.preventDefault();
  try {
    const payload = {
      name: document.getElementById("inc-name").value,
      source: document.getElementById("inc-source").value,
      net_amount: document.getElementById("inc-net").value,
      gross_amount: document.getElementById("inc-gross").value || null,
      deductions: document.getElementById("inc-ded").value || null,
      account_id: document.getElementById("inc-acc").value,
      category_id: document.getElementById("inc-cat").value,
      expected_date: document.getElementById("inc-date").value,
      frequency: document.getElementById("inc-freq").value,
      status: document.getElementById("inc-status").value,
    };
    await apiFetch("/api/incomes", { method: "POST", body: JSON.stringify(payload) });
    closeModal();
    showToast("Ingreso y calendario registrados correctamente");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openEditRecurringIncomeModal(rec) {
  showModal(
    `Editar Recurrencia: ${rec.name}`,
    `
    <form onsubmit="submitEditRecurringIncome(event, '${rec.id}')">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre</label>
          <input type="text" id="erec-name" class="form-control" value="${rec.name}" required />
        </div>
        <div class="form-group">
          <label>Importe Neto (MXN)</label>
          <input type="number" step="0.01" id="erec-net" class="form-control" value="${rec.net_amount}" required />
        </div>
        <div class="form-group">
          <label>Estado de la Recurrencia</label>
          <select id="erec-status" class="form-control">
            <option value="active" ${rec.status === "active" ? "selected" : ""}>Activa</option>
            <option value="paused" ${rec.status === "paused" ? "selected" : ""}>Pausada</option>
            <option value="cancelled" ${rec.status === "cancelled" ? "selected" : ""}>Cancelada</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;">
          <input type="checkbox" id="erec-apply-sched" checked />
          Aplicar este cambio también a los ingresos ya programados pendientes ('esperado')
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Actualizar Recurrencia</button>
      </div>
    </form>
  `
  );
}

async function submitEditRecurringIncome(e, recId) {
  e.preventDefault();
  try {
    await apiFetch("/api/incomes/recurring/update", {
      method: "POST",
      body: JSON.stringify({
        recurring_id: recId,
        name: document.getElementById("erec-name").value,
        net_amount: document.getElementById("erec-net").value,
        status: document.getElementById("erec-status").value,
        apply_to_scheduled: document.getElementById("erec-apply-sched").checked,
      }),
    });
    closeModal();
    showToast("Recurrencia actualizada");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function computeCutDateAfterPurchase(purchaseDateStr, cutDay) {
  if (!purchaseDateStr) return todayISO();
  const [y, m, d] = purchaseDateStr.split("-").map(Number);
  const cDay = Number(cutDay || 18);
  const lastDayCur = new Date(y, m, 0).getDate();
  const candDay = Math.min(cDay, lastDayCur);
  if (candDay >= d) {
    return `${y}-${String(m).padStart(2, "0")}-${String(candDay).padStart(2, "0")}`;
  }
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const lastDayNext = new Date(nextYear, nextMonth, 0).getDate();
  const nextCandDay = Math.min(cDay, lastDayNext);
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(nextCandDay).padStart(2, "0")}`;
}

function addMonthsISO(isoStr, monthsToAdd) {
  const [y, m, d] = isoStr.split("-").map(Number);
  const totalM = m - 1 + monthsToAdd;
  const newY = y + Math.floor(totalM / 12);
  const newM = (totalM % 12) + 1;
  const lastDay = new Date(newY, newM, 0).getDate();
  return `${newY}-${String(newM).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

function syncMsiFirstInstallmentDate() {
  const pDate = document.getElementById("msi-date")?.value;
  const cardId = document.getElementById("msi-card")?.value;
  const firstInput = document.getElementById("msi-first-date");
  if (!pDate || !firstInput) return;
  const card = (State.cache.cards || []).find((c) => c.id === cardId) || State.cache.cards[0];
  firstInput.value = computeCutDateAfterPurchase(pDate, card ? card.cut_day : 18);
  updateMsiPastPreview();
}

function updateMsiPastPreview() {
  const firstDate = document.getElementById("msi-first-date")?.value;
  const totalMonths = Number(document.getElementById("msi-months")?.value || 6);
  const autoMark = document.getElementById("msi-auto-past-paid")?.checked ?? true;
  const previewEl = document.getElementById("msi-past-preview");
  if (!firstDate || !previewEl) return;

  const today = todayISO();
  let pastCount = 0;
  for (let i = 0; i < totalMonths; i++) {
    if (addMonthsISO(firstDate, i) < today) {
      pastCount++;
    }
  }
  if (autoMark && pastCount > 0) {
    previewEl.innerHTML = `✅ <strong>${pastCount} de ${totalMonths} mensualidades</strong> tienen fecha anterior a hoy (${fmtDateMX(today)}) y se registrarán automáticamente como <strong>PAGADAS</strong>.`;
    previewEl.style.display = "block";
  } else if (pastCount > 0) {
    previewEl.innerHTML = `ℹ️ Hay ${pastCount} mensualidades con fecha pasada, pero desactivaste el marcado automático (quedarán como futuras).`;
    previewEl.style.display = "block";
  } else {
    previewEl.innerHTML = `ℹ️ Todas las mensualidades (${totalMonths}) tienen fecha igual o posterior a hoy y se programarán como futuras.`;
    previewEl.style.display = "block";
  }
}

function openMsiModal() {
  const cards = State.cache.cards;
  const cats = State.cache.categories.filter((c) => c.type === "expense" || c.type === "both");
  if (!cards.length) {
    showToast("Primero agrega una tarjeta de crédito para registrar compras MSI", true);
    return openCardModal();
  }
  const initialFirstDate = computeCutDateAfterPurchase(todayISO(), cards[0]?.cut_day || 18);
  showModal(
    "Registrar Compra a Meses Sin Intereses (MSI)",
    `
    <form onsubmit="submitMsiForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Artículo o Concepto *</label>
          <input type="text" id="msi-name" class="form-control" placeholder="Ej. Refrigerador, Vuelo, Laptop..." required />
        </div>
        <div class="form-group">
          <label>Comercio *</label>
          <input type="text" id="msi-merchant" class="form-control" placeholder="Ej. Liverpool, Amazon, MercadoLibre" required />
        </div>
        <div class="form-group">
          <label>Importe Total Financiado (MXN) *</label>
          <input type="number" step="0.01" min="1" id="msi-total" class="form-control" placeholder="0.00" required />
        </div>
        <div class="form-group">
          <label>Plazo de Mensualidades *</label>
          <select id="msi-months" class="form-control" onchange="updateMsiPastPreview()">
            <option value="3">3 MSI</option>
            <option value="6" selected>6 MSI</option>
            <option value="9">9 MSI</option>
            <option value="12">12 MSI</option>
            <option value="18">18 MSI</option>
            <option value="24">24 MSI</option>
          </select>
        </div>
        <div class="form-group">
          <label>Tarjeta Utilizada *</label>
          <select id="msi-card" class="form-control" onchange="syncMsiFirstInstallmentDate()">
            ${cards.map((c) => `<option value="${c.id}">${c.bank} - ${c.name} (Disp: ${fmtMXN(c.available_credit)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Categoría</label>
          <select id="msi-cat" class="form-control">
            ${cats.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Fecha de Compra *</label>
          <input type="date" id="msi-date" class="form-control" value="${todayISO()}" onchange="syncMsiFirstInstallmentDate()" required />
        </div>
        <div class="form-group">
          <label>Fecha Estimada 1ª Mensualidad *</label>
          <input type="date" id="msi-first-date" class="form-control" value="${initialFirstDate}" onchange="updateMsiPastPreview()" required />
        </div>
      </div>
      <div class="form-group" style="margin-top:0.35rem;">
        <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.84rem;">
          <input type="checkbox" id="msi-auto-past-paid" checked onchange="updateMsiPastPreview()" />
          Marcar por defecto como <strong>pagados</strong> los pagos anteriores a la fecha actual
        </label>
      </div>
      <div id="msi-past-preview" style="padding:0.65rem 0.85rem;border-radius:8px;background:var(--emerald-soft);color:var(--emerald);font-size:0.8rem;margin-bottom:0.75rem;">
        ℹ️ Si seleccionas una fecha de compra o 1ª mensualidad en meses pasados, las mensualidades anteriores a hoy aparecerán como pagadas por defecto.
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Generar Plan MSI Exacto</button>
      </div>
    </form>
  `
  );
}

async function submitMsiForm(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/msi", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("msi-name").value,
        merchant: document.getElementById("msi-merchant").value,
        total_amount: document.getElementById("msi-total").value,
        total_months: Number(document.getElementById("msi-months").value),
        card_id: document.getElementById("msi-card").value,
        category_id: document.getElementById("msi-cat").value,
        purchase_date: document.getElementById("msi-date").value,
        first_installment_date: document.getElementById("msi-first-date").value,
        auto_mark_past_paid: document.getElementById("msi-auto-past-paid")?.checked ?? true,
      }),
    });
    closeModal();
    const paidCount = res.msi_purchase?.paid_installments_count || 0;
    const totalM = res.msi_purchase?.total_months || 0;
    showToast(
      paidCount > 0
        ? `Compra MSI registrada (${paidCount} de ${totalM} pagos anteriores marcados como pagados por defecto)`
        : "Compra MSI y calendario de mensualidades creados"
    );
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openCardModal() {
  showModal(
    "Agregar Tarjeta de Crédito",
    `
    <form onsubmit="submitCardForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Banco o Institución *</label>
          <input type="text" id="crd-bank" class="form-control" placeholder="Ej. BBVA, Citibanamex, Nu, Banorte" required />
        </div>
        <div class="form-group">
          <label>Nombre Personalizado *</label>
          <input type="text" id="crd-name" class="form-control" placeholder="Ej. Azul, Oro, Platino" required />
        </div>
        <div class="form-group">
          <label>Últimos 4 Dígitos (Opcional, nunca PAN completo)</label>
          <input type="text" maxlength="4" pattern="\\d{4}" id="crd-last4" class="form-control" placeholder="Ej. 4821" />
        </div>
        <div class="form-group">
          <label>Límite de Crédito (MXN) *</label>
          <input type="number" step="0.01" min="1" id="crd-limit" class="form-control" placeholder="50000.00" required />
        </div>
        <div class="form-group">
          <label>Saldo Inicial Deuda (MXN)</label>
          <input type="number" step="0.01" min="0" id="crd-init" class="form-control" value="0.00" />
        </div>
        <div class="form-group">
          <label>Día de Corte (1-31) *</label>
          <input type="number" min="1" max="31" id="crd-cut" class="form-control" value="18" required />
        </div>
        <div class="form-group">
          <label>Días Naturales para Fecha Límite de Pago *</label>
          <input type="number" min="10" max="45" id="crd-due-days" class="form-control" value="20" required />
        </div>
      </div>
      <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.75rem;">
        🔒 Por seguridad jamás solicitamos ni almacenamos el número completo de tarjeta, CVV ni NIP.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Tarjeta</button>
      </div>
    </form>
  `
  );
}

async function submitCardForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/cards", {
      method: "POST",
      body: JSON.stringify({
        bank: document.getElementById("crd-bank").value,
        name: document.getElementById("crd-name").value,
        last_four: document.getElementById("crd-last4").value,
        credit_limit: document.getElementById("crd-limit").value,
        initial_balance: document.getElementById("crd-init").value,
        cut_day: Number(document.getElementById("crd-cut").value),
        payment_due_days: Number(document.getElementById("crd-due-days").value),
      }),
    });
    closeModal();
    showToast("Tarjeta de crédito registrada");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openCardStatementModal(card) {
  showModal(
    `Estado de Cuenta Bancario: ${card.bank} ${card.name}`,
    `
    <form onsubmit="submitCardStatementForm(event, '${card.id}')">
      <p class="section-subtitle" style="margin-bottom:0.85rem;">
        Registra los importes reales de tu estado de cuenta bancario sin fórmulas inventadas, o ajusta fechas por día inhábil bancario.
      </p>
      <div class="form-grid">
        <div class="form-group">
          <label>Saldo al Corte (Estado de Cuenta MXN)</label>
          <input type="number" step="0.01" id="stmt-bal" class="form-control" value="${card.statement_balance_num || 0}" required />
        </div>
        <div class="form-group">
          <label>Pago para No Generar Intereses (MXN)</label>
          <input type="number" step="0.01" id="stmt-noint" class="form-control" value="${card.no_interest_payment_num || card.estimated_next_payment_num || 0}" />
        </div>
        <div class="form-group">
          <label>Pago Mínimo Bancario (MXN)</label>
          <input type="number" step="0.01" id="stmt-min" class="form-control" value="${card.minimum_payment_num || ""}" placeholder="Según estado de cuenta" />
        </div>
        <div class="form-group">
          <label>Origen del Dato</label>
          <select id="stmt-origin" class="form-control">
            <option value="estado_de_cuenta_manual">Estado de cuenta bancario manual</option>
            <option value="excepcion_bancaria">Ajuste por excepción / día inhábil bancario</option>
            <option value="calculado">Calculado automáticamente</option>
          </select>
        </div>
        <div class="form-group">
          <label>Fecha de Corte del Ciclo</label>
          <input type="date" id="stmt-cut" class="form-control" value="${card.next_cut_date}" />
        </div>
        <div class="form-group">
          <label>Fecha Límite de Pago del Ciclo</label>
          <input type="date" id="stmt-due" class="form-control" value="${card.next_due_date}" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Estado de Cuenta</button>
      </div>
    </form>
  `
  );
}

async function submitCardStatementForm(e, cardId) {
  e.preventDefault();
  try {
    await apiFetch("/api/cards/statement", {
      method: "POST",
      body: JSON.stringify({
        card_id: cardId,
        statement_balance: document.getElementById("stmt-bal").value,
        no_interest_payment: document.getElementById("stmt-noint").value,
        minimum_payment: document.getElementById("stmt-min").value,
        data_origin: document.getElementById("stmt-origin").value,
        custom_next_cut_date: document.getElementById("stmt-cut").value,
        custom_next_due_date: document.getElementById("stmt-due").value,
      }),
    });
    closeModal();
    showToast("Estado de cuenta bancario guardado con trazabilidad");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openCardPaymentModal(selectedCardId = "") {
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  const cards = State.cache.cards;
  if (!cards.length || !accs.length) {
    showToast("Necesitas al menos una cuenta activa y una tarjeta para registrar un pago", true);
    return;
  }
  const targetCard = cards.find((c) => c.id === selectedCardId) || cards[0];

  showModal(
    "Realizar Pago de Tarjeta de Crédito",
    `
    <form onsubmit="submitCardPaymentForm(event)">
      <p class="section-subtitle" style="margin-bottom:0.85rem;">
        El pago de una tarjeta desde tu cuenta bancaria liquida pasivo: reduce tu efectivo y tu deuda sin duplicar el gasto en presupuestos ni reportes.
      </p>
      <div class="form-grid">
        <div class="form-group">
          <label>Cuenta Bancaria de Origen *</label>
          <select id="pay-acc" class="form-control">
            ${accs.map((a) => `<option value="${a.id}">${a.name} (Saldo: ${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Tarjeta a Pagar *</label>
          <select id="pay-card" class="form-control">
            ${cards
              .map(
                (c) =>
                  `<option value="${c.id}" ${c.id === targetCard.id ? "selected" : ""}>${c.bank} - ${c.name} (Deuda: ${fmtMXN(c.current_balance)})</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Importe del Pago (MXN) *</label>
          <input type="number" step="0.01" min="0.01" id="pay-amount" class="form-control" value="${targetCard.estimated_next_payment_num || targetCard.current_balance_num || ""}" required />
        </div>
        <div class="form-group">
          <label>Fecha de Pago *</label>
          <input type="date" id="pay-date" class="form-control" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label>Concepto al que Corresponde el Pago</label>
          <select id="pay-alloc" class="form-control">
            <option value="estado_de_cuenta">Saldo al corte / Estado de cuenta</option>
            <option value="saldo_actual">Abono a deuda corriente total</option>
            <option value="otro">Pago parcial específico</option>
          </select>
        </div>
        <div class="form-group">
          <label>Notas</label>
          <input type="text" id="pay-notes" class="form-control" placeholder="Ej. Pago para no generar intereses" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Confirmar Pago de Tarjeta</button>
      </div>
    </form>
  `
  );
}

async function submitCardPaymentForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/cards/pay", {
      method: "POST",
      body: JSON.stringify({
        from_account_id: document.getElementById("pay-acc").value,
        card_id: document.getElementById("pay-card").value,
        amount: document.getElementById("pay-amount").value,
        payment_date: document.getElementById("pay-date").value,
        allocation_type: document.getElementById("pay-alloc").value,
        notes: document.getElementById("pay-notes").value,
      }),
    });
    closeModal();
    showToast("Pago de tarjeta aplicado sin duplicar gasto");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openAccountModal() {
  showModal(
    "Nueva Cuenta Bancaria o de Efectivo",
    `
    <form onsubmit="submitAccountForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre de la Cuenta *</label>
          <input type="text" id="acc-name" class="form-control" placeholder="Ej. BBVA Nómina, Nu Cajita, Efectivo..." required />
        </div>
        <div class="form-group">
          <label>Banco o Institución (Opcional)</label>
          <input type="text" id="acc-inst" class="form-control" placeholder="Ej. BBVA, Banorte, Santander" />
        </div>
        <div class="form-group">
          <label>Tipo de Cuenta *</label>
          <select id="acc-type" class="form-control">
            <option value="debito">Débito / Nómina</option>
            <option value="ahorro">Ahorro / Rendimiento</option>
            <option value="efectivo">Efectivo</option>
            <option value="inversion">Inversión</option>
            <option value="personalizada">Personalizada</option>
          </select>
        </div>
        <div class="form-group">
          <label>Saldo Inicial (MXN) *</label>
          <input type="number" step="0.01" min="0" id="acc-init" class="form-control" value="0.00" required />
        </div>
        <div class="form-group">
          <label>Fecha del Saldo Inicial *</label>
          <input type="date" id="acc-date" class="form-control" value="${todayISO()}" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Crear Cuenta</button>
      </div>
    </form>
  `
  );
}

async function submitAccountForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/accounts", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("acc-name").value,
        institution: document.getElementById("acc-inst").value,
        account_type: document.getElementById("acc-type").value,
        initial_balance: document.getElementById("acc-init").value,
        initial_date: document.getElementById("acc-date").value,
      }),
    });
    closeModal();
    showToast("Cuenta creada exitosamente");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openTransferModal() {
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  if (accs.length < 2) {
    showToast("Necesitas al menos 2 cuentas activas para realizar una transferencia", true);
    return;
  }
  showModal(
    "Transferencia entre Cuentas Propias",
    `
    <form onsubmit="submitTransferForm(event)">
      <p class="section-subtitle" style="margin-bottom:0.85rem;">
        Descuenta de la cuenta de origen y abona a la cuenta de destino de forma atómica sin contabilizarse como ingreso ni gasto.
      </p>
      <div class="form-grid">
        <div class="form-group">
          <label>Cuenta de Origen *</label>
          <select id="trf-from" class="form-control">
            ${accs.map((a) => `<option value="${a.id}">${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Cuenta de Destino *</label>
          <select id="trf-to" class="form-control">
            ${accs.map((a, idx) => `<option value="${a.id}" ${idx === 1 ? "selected" : ""}>${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Importe a Transferir (MXN) *</label>
          <input type="number" step="0.01" min="0.01" id="trf-amount" class="form-control" placeholder="0.00" required />
        </div>
        <div class="form-group">
          <label>Fecha *</label>
          <input type="date" id="trf-date" class="form-control" value="${todayISO()}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Concepto / Nota</label>
        <input type="text" id="trf-desc" class="form-control" placeholder="Ej. Traspaso a cuenta de ahorro" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Ejecutar Transferencia</button>
      </div>
    </form>
  `
  );
}

async function submitTransferForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/accounts/transfer", {
      method: "POST",
      body: JSON.stringify({
        from_account_id: document.getElementById("trf-from").value,
        to_account_id: document.getElementById("trf-to").value,
        amount: document.getElementById("trf-amount").value,
        transfer_date: document.getElementById("trf-date").value,
        description: document.getElementById("trf-desc").value,
      }),
    });
    closeModal();
    showToast("Transferencia realizada con éxito");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openReconcileModal(acc) {
  showModal(
    `Conciliación Auditable de Saldo: ${acc.name}`,
    `
    <form onsubmit="submitReconcileForm(event, '${acc.id}')">
      <p class="section-subtitle" style="margin-bottom:0.85rem;">
        Saldo actual calculado en sistema: <strong>${fmtMXN(acc.current_balance)}</strong>.
        Si el saldo real en tu banco o cartera difiere, se creará un movimiento de ajuste auditable.
      </p>
      <div class="form-grid">
        <div class="form-group">
          <label>Saldo Real Observado (MXN) *</label>
          <input type="number" step="0.01" id="rec-target" class="form-control" value="${acc.current_balance}" required />
        </div>
        <div class="form-group">
          <label>Motivo de Conciliación / Ajuste *</label>
          <input type="text" id="rec-reason" class="form-control" placeholder="Ej. Ajuste por comisión bancaria o redondeo de efectivo" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Aplicar Conciliación Auditable</button>
      </div>
    </form>
  `
  );
}

async function submitReconcileForm(e, accId) {
  e.preventDefault();
  try {
    await apiFetch("/api/accounts/reconcile", {
      method: "POST",
      body: JSON.stringify({
        account_id: accId,
        target_balance: document.getElementById("rec-target").value,
        reason: document.getElementById("rec-reason").value,
      }),
    });
    closeModal();
    showToast("Cuenta conciliada y registrada en bitácora de auditoría");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openBudgetModal() {
  const expCats = State.cache.categories.filter((c) => c.type === "expense" || c.type === "both");
  showModal(
    "Crear Presupuesto por Categoría o Global",
    `
    <form onsubmit="submitBudgetForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre del Presupuesto *</label>
          <input type="text" id="bdg-name" class="form-control" placeholder="Ej. Supermercado y Despensa" required />
        </div>
        <div class="form-group">
          <label>Categoría</label>
          <select id="bdg-cat" class="form-control">
            <option value="">Global (Todas las categorías)</option>
            ${expCats.map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Importe Límite (MXN) *</label>
          <input type="number" step="0.01" min="1" id="bdg-limit" class="form-control" placeholder="5000.00" required />
        </div>
        <div class="form-group">
          <label>Periodo *</label>
          <select id="bdg-period" class="form-control">
            <option value="mensual">Mensual</option>
            <option value="quincenal">Quincenal</option>
            <option value="catorcenal">Catorcenal (14 días)</option>
            <option value="semanal">Semanal</option>
          </select>
        </div>
        <div class="form-group">
          <label>Alerta Personalizada % (Adicional a 70%, 90%, 100%)</label>
          <input type="number" min="10" max="150" id="bdg-custom-pct" class="form-control" placeholder="Ej. 85" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Presupuesto</button>
      </div>
    </form>
  `
  );
}

async function submitBudgetForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/budgets", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("bdg-name").value,
        category_id: document.getElementById("bdg-cat").value || null,
        limit_amount: document.getElementById("bdg-limit").value,
        period: document.getElementById("bdg-period").value,
        custom_alert_pct: document.getElementById("bdg-custom-pct").value || null,
      }),
    });
    closeModal();
    showToast("Presupuesto creado correctamente");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openLoanModal() {
  showModal(
    "Registrar Préstamo o Deuda",
    `
    <form onsubmit="submitLoanForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre del Crédito / Deuda *</label>
          <input type="text" id="lon-name" class="form-control" placeholder="Ej. Crédito Automotriz, Préstamo Personal" required />
        </div>
        <div class="form-group">
          <label>Acreedor / Institución *</label>
          <input type="text" id="lon-cred" class="form-control" placeholder="Ej. BBVA, Infonavit, Familiar" required />
        </div>
        <div class="form-group">
          <label>Importe Original (MXN) *</label>
          <input type="number" step="0.01" min="1" id="lon-init" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Saldo Pendiente Actual (MXN) *</label>
          <input type="number" step="0.01" min="0" id="lon-rem" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Pago Periódico Programado (MXN) *</label>
          <input type="number" step="0.01" min="0" id="lon-pay" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Tasa de Interés Anual % (Opcional)</label>
          <input type="number" step="0.01" id="lon-rate" class="form-control" value="0.00" />
        </div>
        <div class="form-group">
          <label>Próxima Fecha de Pago *</label>
          <input type="date" id="lon-next" class="form-control" value="${todayISO()}" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Préstamo</button>
      </div>
    </form>
  `
  );
}

async function submitLoanForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/loans", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("lon-name").value,
        creditor: document.getElementById("lon-cred").value,
        initial_balance: document.getElementById("lon-init").value,
        remaining_balance: document.getElementById("lon-rem").value,
        scheduled_payment: document.getElementById("lon-pay").value,
        interest_rate: document.getElementById("lon-rate").value,
        next_payment_date: document.getElementById("lon-next").value,
      }),
    });
    closeModal();
    showToast("Préstamo registrado");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openLoanPaymentModal(loanId, loanName, defaultAmt) {
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  showModal(
    `Registrar Abono a Préstamo: ${loanName}`,
    `
    <form onsubmit="submitLoanPaymentForm(event, '${loanId}')">
      <div class="form-grid">
        <div class="form-group">
          <label>Cuenta Bancaria de Origen *</label>
          <select id="lpay-acc" class="form-control">
            ${accs.map((a) => `<option value="${a.id}">${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Importe del Abono (MXN) *</label>
          <input type="number" step="0.01" min="0.01" id="lpay-amt" class="form-control" value="${defaultAmt || ""}" required />
        </div>
        <div class="form-group">
          <label>Fecha del Pago *</label>
          <input type="date" id="lpay-date" class="form-control" value="${todayISO()}" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Confirmar Abono</button>
      </div>
    </form>
  `
  );
}

async function submitLoanPaymentForm(e, loanId) {
  e.preventDefault();
  try {
    await apiFetch("/api/loans/pay", {
      method: "POST",
      body: JSON.stringify({
        loan_id: loanId,
        from_account_id: document.getElementById("lpay-acc").value,
        amount: document.getElementById("lpay-amt").value,
        payment_date: document.getElementById("lpay-date").value,
      }),
    });
    closeModal();
    showToast("Abono registrado y saldo pendiente actualizado");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openSubscriptionModal() {
  const cards = State.cache.cards;
  showModal(
    "Agregar Suscripción o Servicio Recurrente",
    `
    <form onsubmit="submitSubscriptionForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre del Servicio *</label>
          <input type="text" id="sub-name" class="form-control" placeholder="Ej. Netflix, Telmex, Gimnasio" required />
        </div>
        <div class="form-group">
          <label>Importe (MXN) *</label>
          <input type="number" step="0.01" min="1" id="sub-amt" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Frecuencia *</label>
          <select id="sub-freq" class="form-control">
            <option value="mensual">Mensual</option>
            <option value="anual">Anual</option>
            <option value="quincenal">Quincenal</option>
            <option value="semanal">Semanal</option>
          </select>
        </div>
        <div class="form-group">
          <label>Próxima Fecha de Cargo *</label>
          <input type="date" id="sub-date" class="form-control" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label>Tarjeta de Cargo</label>
          <select id="sub-card" class="form-control">
            ${cards.map((c) => `<option value="${c.id}">${c.bank} - ${c.name}</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Suscripción</button>
      </div>
    </form>
  `
  );
}

async function submitSubscriptionForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/subscriptions", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("sub-name").value,
        amount: document.getElementById("sub-amt").value,
        frequency: document.getElementById("sub-freq").value,
        next_billing_date: document.getElementById("sub-date").value,
        card_id: document.getElementById("sub-card").value || null,
      }),
    });
    closeModal();
    showToast("Suscripción agregada");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function toggleInsuranceInstrument(method) {
  const accW = document.getElementById("ins-acc-wrap");
  const cardW = document.getElementById("ins-card-wrap");
  if (!accW || !cardW) return;
  if (method === "tarjeta_credito") {
    accW.style.display = "none";
    cardW.style.display = "";
  } else {
    accW.style.display = "";
    cardW.style.display = "none";
  }
}

function openInsuranceModal() {
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  const cards = State.cache.cards;
  const defaultMethod = cards.length ? "tarjeta_credito" : "debito";

  showModal(
    "Agregar Póliza de Seguro (Auto, Dispositivos, Hogar, Salud...)",
    `
    <form onsubmit="submitInsuranceForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Tipo de Seguro *</label>
          <select id="ins-type" class="form-control">
            <option value="auto">🚗 Seguro de Auto / Moto</option>
            <option value="dispositivos">📱 Seguro de Dispositivos (Celular, Laptop, AppleCare+)</option>
            <option value="hogar">🏠 Seguro de Hogar / Contenidos</option>
            <option value="gastos_medicos">🏥 Gastos Médicos Mayores / Salud</option>
            <option value="vida">❤️ Seguro de Vida</option>
            <option value="mascotas">🐾 Seguro de Mascotas</option>
            <option value="otro">🛡️ Otro Seguro</option>
          </select>
        </div>
        <div class="form-group">
          <label>Nombre de la Póliza o Cobertura *</label>
          <input type="text" id="ins-name" class="form-control" placeholder="Ej. Cobertura Amplia Auto, AppleCare+ iPhone, Seguro Hogar" required />
        </div>
        <div class="form-group">
          <label>Aseguradora *</label>
          <input type="text" id="ins-insurer" class="form-control" placeholder="Ej. Quálitas, GNP, AXA, BBVA Seguros, AppleCare+, Chubb" required />
        </div>
        <div class="form-group">
          <label>Bien Asegurado (Vehículo, Dispositivo, Inmueble...)</label>
          <input type="text" id="ins-item" class="form-control" placeholder="Ej. Mazda 3 2024, iPhone 16 Pro, Departamento CDMX" />
        </div>
        <div class="form-group">
          <label>Número de Póliza (Opcional)</label>
          <input type="text" id="ins-policy-num" class="form-control" placeholder="Ej. POL-MX-90812" />
        </div>
        <div class="form-group">
          <label>Importe del Pago / Prima (MXN) *</label>
          <input type="number" step="0.01" min="1" id="ins-amount" class="form-control" placeholder="1250.00" required />
        </div>
        <div class="form-group">
          <label>Frecuencia de Pago *</label>
          <select id="ins-freq" class="form-control">
            <option value="mensual" selected>Mensual</option>
            <option value="trimestral">Trimestral (Cada 3 meses)</option>
            <option value="semestral">Semestral (Cada 6 meses)</option>
            <option value="anual">Anual</option>
            <option value="quincenal">Quincenal</option>
          </select>
        </div>
        <div class="form-group">
          <label>Próxima Fecha de Cobro *</label>
          <input type="date" id="ins-next-date" class="form-control" value="${todayISO()}" required />
        </div>
        <div class="form-group">
          <label>Método de Pago Domiciliado *</label>
          <select id="ins-method" class="form-control" onchange="toggleInsuranceInstrument(this.value)">
            <option value="tarjeta_credito" ${defaultMethod === "tarjeta_credito" ? "selected" : ""}>Tarjeta de Crédito</option>
            <option value="debito" ${defaultMethod === "debito" ? "selected" : ""}>Cuenta de Débito / Nómina</option>
            <option value="transferencia">Transferencia SPEI</option>
            <option value="efectivo">Efectivo</option>
          </select>
        </div>
        <div class="form-group" id="ins-card-wrap" style="${defaultMethod === "tarjeta_credito" ? "" : "display:none;"}">
          <label>Tarjeta de Cargo</label>
          <select id="ins-card" class="form-control">
            ${cards.map((c) => `<option value="${c.id}">${c.bank} - ${c.name}</option>`).join("")}
          </select>
        </div>
        <div class="form-group" id="ins-acc-wrap" style="${defaultMethod === "tarjeta_credito" ? "display:none;" : ""}">
          <label>Cuenta Bancaria de Cargo</label>
          <select id="ins-acc" class="form-control">
            ${accs.map((a) => `<option value="${a.id}">${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Inicio de Vigencia</label>
          <input type="date" id="ins-start-date" class="form-control" value="${todayISO()}" />
        </div>
        <div class="form-group">
          <label>Fin de Vigencia / Renovación (Opcional)</label>
          <input type="date" id="ins-end-date" class="form-control" />
        </div>
      </div>
      <div class="form-group">
        <label>Deducible / Detalles de Cobertura (Opcional)</label>
        <input type="text" id="ins-deductible" class="form-control" placeholder="Ej. 5% daños materiales / 10% robo total / $580 MXN pantalla" />
      </div>
      <div class="form-group">
        <label>Notas Adicionales</label>
        <input type="text" id="ins-notes" class="form-control" placeholder="Ej. Teléfono cabina siniestros 800-..." />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar Póliza de Seguro</button>
      </div>
    </form>
  `
  );
}

async function submitInsuranceForm(e) {
  e.preventDefault();
  try {
    const method = document.getElementById("ins-method").value;
    const res = await apiFetch("/api/insurances", {
      method: "POST",
      body: JSON.stringify({
        insurance_type: document.getElementById("ins-type").value,
        name: document.getElementById("ins-name").value,
        insurer: document.getElementById("ins-insurer").value,
        covered_item: document.getElementById("ins-item").value,
        policy_number: document.getElementById("ins-policy-num").value,
        amount: document.getElementById("ins-amount").value,
        frequency: document.getElementById("ins-freq").value,
        next_billing_date: document.getElementById("ins-next-date").value,
        payment_method: method,
        card_id: method === "tarjeta_credito" ? document.getElementById("ins-card")?.value || null : null,
        account_id: method !== "tarjeta_credito" ? document.getElementById("ins-acc")?.value || null : null,
        start_date: document.getElementById("ins-start-date").value || todayISO(),
        end_date: document.getElementById("ins-end-date").value || null,
        deductible_info: document.getElementById("ins-deductible").value,
        notes: document.getElementById("ins-notes").value,
      }),
    });
    State.cache.insurances = res;
    closeModal();
    showToast("Póliza de seguro registrada e integrada en tu calendario y proyecciones");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openSavingsGoalModal() {
  showModal(
    "Crear Meta de Ahorro o Activo de Patrimonio",
    `
    <form onsubmit="submitSavingsGoalForm(event)">
      <div class="form-grid">
        <div class="form-group">
          <label>Nombre de la Meta o Activo *</label>
          <input type="text" id="gol-name" class="form-control" placeholder="Ej. Fondo de Emergencia, CETES Directo, Enganche..." required />
        </div>
        <div class="form-group">
          <label>Tipo de Activo *</label>
          <select id="gol-type" class="form-control">
            <option value="meta_ahorro">Meta de Ahorro</option>
            <option value="fondo_emergencia">Fondo de Emergencia</option>
            <option value="cetes_bonos">CETES / Bonos Gubernamentales</option>
            <option value="inversion">Inversión Bursátil / Fondo</option>
            <option value="afore_retiro">Afore / Retiro</option>
            <option value="inmueble_activo">Inmueble / Otro Activo</option>
          </select>
        </div>
        <div class="form-group">
          <label>Importe Objetivo (MXN) *</label>
          <input type="number" step="0.01" min="1" id="gol-target" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Saldo Acumulado Actual (MXN) *</label>
          <input type="number" step="0.01" min="0" id="gol-curr" class="form-control" value="0.00" required />
        </div>
        <div class="form-group">
          <label>Fecha Deseada de Cumplimiento *</label>
          <input type="date" id="gol-date" class="form-control" value="2027-06-30" required />
        </div>
        <div class="form-group">
          <label>Frecuencia de Aportación Planeada</label>
          <select id="gol-freq" class="form-control">
            <option value="quincenal">Quincenal</option>
            <option value="mensual">Mensual</option>
            <option value="catorcenal">Catorcenal</option>
            <option value="semanal">Semanal</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Crear Meta</button>
      </div>
    </form>
  `
  );
}

async function submitSavingsGoalForm(e) {
  e.preventDefault();
  try {
    await apiFetch("/api/savings", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("gol-name").value,
        asset_type: document.getElementById("gol-type").value,
        target_amount: document.getElementById("gol-target").value,
        current_amount: document.getElementById("gol-curr").value,
        target_date: document.getElementById("gol-date").value,
        contribution_frequency: document.getElementById("gol-freq").value,
      }),
    });
    closeModal();
    showToast("Meta de ahorro creada");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openContributeGoalModal(goalId, goalName) {
  const accs = State.cache.accounts.filter((a) => a.status === "active");
  showModal(
    `Registrar Aportación a: ${goalName}`,
    `
    <form onsubmit="submitContributeGoalForm(event, '${goalId}')">
      <div class="form-grid">
        <div class="form-group">
          <label>Importe a Aportar (MXN) *</label>
          <input type="number" step="0.01" min="1" id="cgol-amt" class="form-control" required />
        </div>
        <div class="form-group">
          <label>Descontar de Cuenta Bancaria (Opcional)</label>
          <select id="cgol-acc" class="form-control">
            <option value="">Aportación externa (sin descontar de cuenta)</option>
            ${accs.map((a) => `<option value="${a.id}">${a.name} (${fmtMXN(a.current_balance)})</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Abonar a Meta</button>
      </div>
    </form>
  `
  );
}

async function submitContributeGoalForm(e, goalId) {
  e.preventDefault();
  try {
    await apiFetch("/api/savings/contribute", {
      method: "POST",
      body: JSON.stringify({
        goal_id: goalId,
        amount: document.getElementById("cgol-amt").value,
        from_account_id: document.getElementById("cgol-acc").value || null,
      }),
    });
    closeModal();
    showToast("Aportación sumada a la meta de ahorro");
    await loadBaseData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openCalendarEventModal(ev) {
  let actionBtn = "";
  if ((ev.event_type === "nomina" || ev.event_type === "ingreso") && ev.status !== "recibido") {
    actionBtn = `<button class="btn btn-primary" onclick="closeModal();handleReceiveIncome('${ev.entity_id}')">✓ Marcar Ingreso como Recibido</button>`;
  } else if (ev.event_type === "gasto" && (ev.status === "scheduled" || ev.status === "pending")) {
    actionBtn = `<button class="btn btn-primary" onclick="closeModal();handleExecuteTransaction('${ev.entity_id}')">✓ Ejecutar Gasto Ahora</button>`;
  } else if (ev.event_type === "msi" && ev.status !== "pagada") {
    actionBtn = `<button class="btn btn-primary" onclick="closeModal();handleMsiInstStatus('${ev.entity_id}', 'pagada')">✓ Marcar Mensualidad Pagada</button>`;
  } else if (ev.event_type === "fecha_limite_pago") {
    actionBtn = `<button class="btn btn-primary" onclick="closeModal();openCardPaymentModal('${ev.entity_id}')">💳 Pagar Tarjeta Ahora</button>`;
  } else if (ev.event_type === "seguro") {
    actionBtn = `<button class="btn btn-primary" onclick="closeModal();handlePayInsurance('${ev.entity_id}')">🛡️ Registrar Pago de Seguro</button>`;
  }

  showModal(
    "Detalle del Evento en Calendario",
    `
    <div style="display:flex;flex-direction:column;gap:0.65rem;font-size:0.9rem;">
      <div><strong>Título:</strong> ${ev.title}</div>
      <div><strong>Fecha:</strong> ${fmtDateMX(ev.date)}</div>
      <div><strong>Tipo:</strong> <span class="badge badge-info">${ev.event_type}</span></div>
      <div><strong>Estado Actual:</strong> <span class="badge badge-warn">${ev.status}</span></div>
      <div><strong>Importe:</strong> <span style="font-size:1.15rem;font-weight:800;">${fmtMXN(ev.amount)}</span></div>
      ${ev.account_name ? `<div><strong>Cuenta:</strong> ${ev.account_name}</div>` : ""}
      ${ev.card_name ? `<div><strong>Tarjeta:</strong> ${ev.card_name}</div>` : ""}
    </div>
    <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1.25rem;">
      <button class="btn btn-outline" onclick="closeModal()">Cerrar</button>
      ${actionBtn}
    </div>
  `
  );
}

// ============================================================================
// RENDERIZADO PRINCIPAL DE LA APLICACIÓN (Shell + Menú + Vista Activa)
// ============================================================================
function renderActiveView() {
  switch (State.activeSection) {
    case "dashboard":
      return renderDashboardSection();
    case "dashboard_avanzado":
      return renderAdvancedDashboardSection();
    case "movimientos":
      return renderTransactionsAndExpensesSection(false);
    case "ingresos":
      return renderIncomesSection();
    case "gastos":
      return renderTransactionsAndExpensesSection(true);
    case "cuentas":
      return renderAccountsSection();
    case "tarjetas":
      return renderCreditCardsSection();
    case "msi":
      return renderMsiSection();
    case "calendario":
      return renderCalendarSection();
    case "proyecciones":
      return renderProjectionsSection();
    case "presupuestos":
      return renderBudgetsSection();
    case "deudas":
      return renderLoansAndSubscriptionsSection();
    case "seguros":
      return renderInsurancesSection();
    case "ahorro":
      return renderSavingsAndPatrimonySection();
    case "reportes":
      return renderReportsSection();
    case "configuracion":
      return renderSettingsSection();
    default:
      return renderDashboardSection();
  }
}

function renderApp() {
  const root = document.getElementById("app-root");
  if (!root) return;

  if (!State.token) {
    root.innerHTML = renderAuthView();
    return;
  }

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: "📊", group: "Principal" },
    { id: "dashboard_avanzado", label: "Dashboards Avanzados", icon: "🔬", group: "Principal" },
    { id: "movimientos", label: "Movimientos", icon: "📑", group: "Principal" },
    { id: "ingresos", label: "Ingresos y Nómina", icon: "💵", group: "Operación" },
    { id: "gastos", label: "Gastos", icon: "🛒", group: "Operación" },
    { id: "cuentas", label: "Cuentas y Efectivo", icon: "🏦", group: "Operación" },
    { id: "tarjetas", label: "Tarjetas de Crédito", icon: "💳", group: "Crédito" },
    { id: "msi", label: "Compras a MSI", icon: "🗓️", group: "Crédito" },
    { id: "seguros", label: "Seguros (Auto, Hogar...)", icon: "🛡️", group: "Planeación" },
    { id: "calendario", label: "Calendario Financiero", icon: "📅", group: "Planeación" },
    { id: "proyecciones", label: "Flujo 3, 6 y 12 Meses", icon: "📈", group: "Planeación" },
    { id: "presupuestos", label: "Presupuestos", icon: "🎯", group: "Planeación" },
    { id: "deudas", label: "Deudas y Préstamos", icon: "⚖️", group: "Patrimonio" },
    { id: "ahorro", label: "Metas de Ahorro", icon: "🌱", group: "Patrimonio" },
    { id: "reportes", label: "Reportes y Estadísticas", icon: "📉", group: "Análisis" },
    { id: "configuracion", label: "Configuración", icon: "⚙️", group: "Análisis" },
  ];

  const notifCount = ((State.cache.notifications && State.cache.notifications.notifications) || []).length;

  root.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-backdrop ${State.sidebarOpen ? "visible" : ""}" onclick="State.sidebarOpen=false;renderApp()"></div>

      <aside class="sidebar ${State.sidebarOpen ? "expanded" : ""}">
        <div class="sidebar-header">
          <button
            class="rail-toggle-btn"
            onclick="State.sidebarOpen=!State.sidebarOpen;renderApp()"
            title="${State.sidebarOpen ? "Contraer menú a solo iconos" : "Desplegar nombres del menú"}"
            aria-label="Menú lateral"
          >
            ${State.sidebarOpen ? "✕" : "☰"}
          </button>
          <span class="sidebar-brand-text">FinanzasMX</span>
        </div>

        <nav class="sidebar-nav">
          ${navItems
            .map(
              (item) => `
            <button
              class="nav-btn ${State.activeSection === item.id ? "active" : ""}"
              onclick="navigateTo('${item.id}')"
              title="${item.label}"
              aria-label="${item.label}"
            >
              <span class="nav-icon">${item.icon}</span>
              <span class="nav-label">${item.label}</span>
            </button>
          `
            )
            .join("")}
        </nav>

        <div class="sidebar-footer">
          <div class="sidebar-user-meta">
            <div style="font-weight:700;color:#fff;margin-bottom:0.15rem;overflow:hidden;text-overflow:ellipsis;">${State.user ? State.user.name : "Usuario"}</div>
            <div style="font-size:0.72rem;overflow:hidden;text-overflow:ellipsis;">${State.user ? State.user.email : ""} • MXN</div>
          </div>
          <button
            class="nav-btn"
            onclick="toggleTheme()"
            title="Cambiar tema (${State.theme === "dark" ? "Claro" : "Oscuro"})"
          >
            <span class="nav-icon">${State.theme === "dark" ? "☀️" : "🌙"}</span>
            <span class="nav-label">${State.theme === "dark" ? "Modo Claro" : "Modo Oscuro"}</span>
          </button>
          <button
            class="nav-btn"
            style="color:var(--red);"
            onclick="handleLogout()"
            title="Cerrar sesión"
          >
            <span class="nav-icon">🚪</span>
            <span class="nav-label">Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <!-- Barra Superior Compacta y Discreta -->
        <header class="topbar">
          <div class="quick-actions-bar">
            <button class="btn-topbar accent" onclick="openExpenseModal()" title="Registrar un gasto">+ Gasto</button>
            <button class="btn-topbar" onclick="openIncomeModal()" title="Agregar un ingreso">+ Ingreso</button>
            <button class="btn-topbar" onclick="openMsiModal()" title="Registrar compra a MSI">+ MSI</button>
            <button class="btn-topbar" onclick="openCardModal()" title="Agregar tarjeta de crédito">+ Tarjeta</button>
            <button class="btn-topbar" onclick="openCardPaymentModal()" title="Realizar pago de tarjeta">💳 Pagar</button>
          </div>

          <div class="topbar-right-actions">
            <button class="btn-topbar" onclick="navigateTo('configuracion')" title="Alertas y Notificaciones">
              🔔 <span>${notifCount}</span>
            </button>
            <button class="btn-topbar" onclick="toggleTheme()" title="Alternar modo claro/oscuro">
              ${State.theme === "dark" ? "☀️" : "🌙"}
            </button>
          </div>
        </header>

        <main class="content-container">
          ${renderActiveView()}
        </main>
      </div>
    </div>
  `;
}

// Inicialización automática
window.addEventListener("DOMContentLoaded", async () => {
  if (State.token) {
    await loadBaseData();
  } else {
    // Iniciar automáticamente con el perfil demostrativo de México si no hay sesión previa,
    // permitiendo cerrar sesión o cambiar de usuario en cualquier momento
    await handleDemoLogin();
  }
});
