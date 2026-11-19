/**
 * Cliente HTTP y Adaptador de Sincronización para Backend Spring Boot (JS / CommonJS)
 * Finanzas MX - Cliente Móvil (iOS / Android)
 */

class MobileApiClient {
  constructor(baseUrl = 'http://localhost:8080/api/v1') {
    this.config = {
      baseUrl,
      token: null,
    };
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

    const fetchOptions = {
      method,
      headers,
    };

    if (options.body) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.detail) errorMessage = errorJson.detail;
        else if (errorJson.message) errorMessage = errorJson.message;
      } catch {
        // Usa el texto plano
      }
      throw new Error(errorMessage);
    }

    return response.json();
  }

  async getDashboard(monthYear) {
    const query = monthYear ? `?monthYear=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/analytics/dashboard${query}`);
  }

  async getCards() {
    return this.request('/cards');
  }

  async getAccounts() {
    return this.request('/accounts');
  }

  async getBudgets(monthYear) {
    const query = monthYear ? `?monthYear=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/budgets${query}`);
  }

  async syncBatch(mutations) {
    return this.request('/sync/batch', {
      method: 'POST',
      body: { mutations },
    });
  }
}

const apiClient = new MobileApiClient();

module.exports = {
  MobileApiClient,
  apiClient,
};
