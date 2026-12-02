/**
 * Cliente HTTP y Adaptador de Sincronización para Backend Spring Boot
 * Finanzas MX - Cliente Móvil (iOS / Android)
 */

export interface ApiConfig {
  baseUrl: string;
  token: string | null;
  clientId: string;
}

export class MobileApiClient {
  private config: ApiConfig;

  constructor(baseUrl = 'http://localhost:8080/api/v1', clientId = 'mobile_client_default') {
    this.config = {
      baseUrl,
      token: null,
      clientId,
    };
  }

  setBaseUrl(baseUrl: string) {
    this.config.baseUrl = baseUrl;
  }

  setToken(token: string | null) {
    this.config.token = token;
  }

  getToken(): string | null {
    return this.config.token;
  }

  getBaseUrl(): string {
    return this.config.baseUrl;
  }

  private getHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (this.config.token) {
      headers['Authorization'] = `Bearer ${this.config.token}`;
    }
    return headers;
  }

  async request<T>(endpoint: string, options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
    const url = `${this.config.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const method = options.method || 'GET';
    const headers = this.getHeaders(options.headers);

    const fetchOptions: RequestInit = { method, headers };
    if (options.body !== undefined) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(url, fetchOptions);
    if (response.status === 204) {
      return undefined as T;
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.detail) errorMessage = errorJson.detail;
        else if (errorJson.title) errorMessage = errorJson.title;
        else if (errorJson.message) errorMessage = errorJson.message;
      } catch {
        // Usa texto plano
      }
      throw new Error(errorMessage);
    }

    return response.json() as Promise<T>;
  }

  async login(email: string, password: string) {
    const data = await this.request<{ token: string; user: { id: string; name: string; email: string } }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    if (data?.token) this.setToken(data.token);
    return data;
  }

  async register(name: string, email: string, password: string, currency = 'MXN') {
    const data = await this.request<{ token: string; user: { id: string; name: string; email: string } }>('/auth/register', {
      method: 'POST',
      body: { name, email, password, currency },
    });
    if (data?.token) this.setToken(data.token);
    return data;
  }

  async logout() {
    await this.request('/auth/logout', { method: 'POST' });
    this.setToken(null);
  }

  async getDashboard(monthYear?: string) {
    const query = monthYear ? `?month_year=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/analytics/dashboard${query}`);
  }

  async getCards() {
    return this.request('/cards');
  }

  async getAccounts() {
    return this.request('/accounts');
  }

  async getBudgets(monthYear?: string) {
    const query = monthYear ? `?month_year=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/budgets${query}`);
  }

  async syncBatch(mutations: unknown[], clientId = this.config.clientId) {
    return this.request('/sync/batch', {
      method: 'POST',
      body: { client_id: clientId, mutations },
    });
  }

  async syncPull(sinceTimestamp?: string) {
    const query = sinceTimestamp ? `?since_timestamp=${encodeURIComponent(sinceTimestamp)}` : '';
    return this.request(`/sync/pull${query}`);
  }

  async syncStatus() {
    return this.request('/sync/status');
  }
}

export const apiClient = new MobileApiClient();
