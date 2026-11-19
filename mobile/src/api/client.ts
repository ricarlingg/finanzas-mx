/**
 * Cliente HTTP y Adaptador de Sincronización para Backend Spring Boot
 * Finanzas MX - Cliente Móvil (iOS / Android)
 */

export interface ApiConfig {
  baseUrl: string;
  token: string | null;
}

export class MobileApiClient {
  private config: ApiConfig;

  constructor(baseUrl = 'http://localhost:8080/api/v1') {
    this.config = {
      baseUrl,
      token: null,
    };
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

    const fetchOptions: RequestInit = {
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
        // Usa el texto plano si no es JSON
      }
      throw new Error(errorMessage);
    }

    return response.json() as Promise<T>;
  }

  // Métodos de conveniencia
  async getDashboard(monthYear?: string) {
    const query = monthYear ? `?monthYear=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/analytics/dashboard${query}`);
  }

  async getCards() {
    return this.request('/cards');
  }

  async getAccounts() {
    return this.request('/accounts');
  }

  async getBudgets(monthYear?: string) {
    const query = monthYear ? `?monthYear=${encodeURIComponent(monthYear)}` : '';
    return this.request(`/budgets${query}`);
  }

  async syncBatch(mutations: unknown[]) {
    return this.request('/sync/batch', {
      method: 'POST',
      body: { mutations },
    });
  }
}

export const apiClient = new MobileApiClient();
