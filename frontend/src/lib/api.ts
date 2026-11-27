import type { Campaign, Payment, PublicConfig, SimulatableStatus, User } from './types';

const TOKEN_KEY = 'apoia-ai:token';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** Erros de validação por campo, quando a API devolve `details`. */
    public readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Armazenamento indisponível (ex.: modo privado): a sessão dura só enquanto a aba estiver aberta.
  }
}

let onUnauthorized: () => void = () => undefined;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'network_error', 'Não foi possível conectar ao servidor. Verifique sua conexão.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data?.error ?? {};
    const fieldErrors: Record<string, string> = {};
    if (Array.isArray(error.details)) {
      for (const detail of error.details) {
        if (detail?.field && !fieldErrors[detail.field]) fieldErrors[detail.field] = detail.message;
      }
    }
    if (response.status === 401 && token) onUnauthorized();
    throw new ApiError(
      response.status,
      error.code ?? 'unknown_error',
      error.message ?? 'Algo deu errado. Tente novamente.',
      fieldErrors,
    );
  }
  return data as T;
}

interface AuthResponse {
  token: string;
  user: User;
}

export const api = {
  config: () => request<PublicConfig>('/config'),

  register: (body: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) => request<AuthResponse>('/auth/login', { method: 'POST', body }),
  me: () => request<{ user: User }>('/auth/me'),

  campaigns: () => request<{ data: Campaign[] }>('/campaigns'),
  campaign: (id: number) => request<{ data: Campaign }>(`/campaigns/${id}`),

  createPayment: (body: { campaignId: number; amount: number; message?: string; simulateStatus?: SimulatableStatus }) =>
    request<{ data: Payment }>('/payments', { method: 'POST', body }),
  payment: (id: string) => request<{ data: Payment }>(`/payments/${encodeURIComponent(id)}`),
  payments: () => request<{ data: Payment[]; summary: { count: number; totalApproved: number } }>('/payments'),
};
