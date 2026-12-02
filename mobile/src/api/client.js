/**
 * Cliente HTTP y Adaptador de Sincronización para Backend Spring Boot (JS / CommonJS)
 * Finanzas MX - Cliente Móvil (iOS / Android)
 */

class MobileApiClient {
  constructor(baseUrl = 'http://localhost:8080/api/v1', clientId = 'mobile_client_default') {
    this.config = {
      baseUrl,
      token: null,
      clientId,
    };
  }

  setBaseUrl(baseUrl) {
    this.config.baseUrl = baseUrl;
  }

  setToken(token) {
    this.config.token = token;
  }

  getToken() {
    return this.config.token;
  }

  getBaseUrl() {
    return this.config.baseUrl;
  }

  getHeaders(extraHeaders = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (this.config.token) {
      headers['Authorization'] = `Bearer ${this.config.token}`;
    }
    return headers;
  }

  async request(endpoint, options = {}) {
    const url = `${this.config.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const method = options.method || 'GET';
    const headers = this.getHeaders(options.headers);

    const fetchOptions = { method, headers };
    if (options.body !== undefined) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(url, fetchOptions);

    if (response.status === 204) {
      return null;
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      let errorCode = null;
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.detail) errorMessage = errorJson.detail;
        else if (errorJson.title) errorMessage = errorJson.title;
        else if (errorJson.message) errorMessage = errorJson.message;
        errorCode = errorJson.code || null;
      } catch {
        // Texto plano
      }
      const err = new Error(errorMessage);
      err.status = response.status;
      err.code = errorCode;
      throw err;
    }

    return response.json();
  }

  async register(name, email, password, currency = 'MXN') {
    const data = await this.request('/auth/register', {
      method: 'POST',
      body: { name, email, password, currency },
    });
    if (data && data.token) this.setToken(data.token);
    return data;
  }

  async login(email, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    if (data && data.token) this.setToken(data.token);
    return data;
  }

  async logout() {
    await this.request('/auth/logout', { method: 'POST' });
    this.setToken(null);
  }

  async getDashboard(monthYear) {
    const query = monthYear ? `?month_year=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/analytics/dashboard${query}`);
  }

  async getCards() {
    return this.request('/cards');
  }

  async getAccounts() {
    return this.request('/accounts');
  }

  async getBudgets(monthYear) {
    const query = monthYear ? `?month_year=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/budgets${query}`);
  }

  async syncBatch(mutations, clientId = this.config.clientId) {
    return this.request('/sync/batch', {
      method: 'POST',
      body: {
        client_id: clientId,
        mutations,
      },
    });
  }

  async syncPull(sinceTimestamp = null) {
    const query = sinceTimestamp ? `?since_timestamp=${encodeURIComponent(sinceTimestamp)}` : '';
    return this.request(`/sync/pull${query}`);
  }

  async syncStatus() {
    return this.request('/sync/status');
  }
}

const apiClient = new MobileApiClient();

module.exports = {
  MobileApiClient,
  apiClient,
};
