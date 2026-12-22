import { ENV } from '@/config/env';
import { ApiError } from '@/types/domain';

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  params?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
}

type UnauthorizedHandler = () => void;

let onUnauthorizedCallback: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorizedCallback = handler;
}

export function getStoredToken(): string | null {
  return localStorage.getItem('hu_spms_auth_token');
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem('hu_spms_auth_token', token);
  } else {
    localStorage.removeItem('hu_spms_auth_token');
  }
}

export class HttpClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private buildUrl(path: string, params?: RequestOptions['params']): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${cleanPath}`, window.location.origin);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      });
    }
    return url.toString();
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    if (!this.baseUrl && ENV.USE_MOCK_API) {
      throw {
        status: 503,
        message: 'Backend API URL (VITE_API_BASE_URL) is not configured.',
        code: 'API_NOT_CONFIGURED',
      } satisfies ApiError;
    }

    const { params, body, headers, ...rest } = options;
    const token = getStoredToken();
    const isFormData = body instanceof FormData;

    const response = await fetch(this.buildUrl(path, params), {
      ...rest,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401) {
      onUnauthorizedCallback?.();
      throw {
        status: 401,
        message: 'Session expired. Please sign in again.',
        code: 'SESSION_EXPIRED',
      } satisfies ApiError;
    }

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      try {
        const errPayload = (await response.json()) as { message?: string; error?: string };
        errorMessage = errPayload.message || errPayload.error || errorMessage;
      } catch {
        // Use HTTP status message fallback
      }
      throw {
        status: response.status,
        message: errorMessage,
      } satisfies ApiError;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const json = (await response.json()) as unknown;
    // Unwrap standard HU-SPMS NestJS API envelope { success, message, data, meta }
    if (
      json &&
      typeof json === 'object' &&
      'success' in json &&
      'data' in json
    ) {
      return (json as { data: T }).data;
    }
    return json as T;
  }

  async getBlob(path: string, params?: RequestOptions['params']): Promise<Blob> {
    if (!this.baseUrl && ENV.USE_MOCK_API) {
      throw {
        status: 503,
        message: 'Backend API URL (VITE_API_BASE_URL) is not configured.',
        code: 'API_NOT_CONFIGURED',
      } satisfies ApiError;
    }
    const token = getStoredToken();
    const response = await fetch(this.buildUrl(path, params), {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (response.status === 401) {
      onUnauthorizedCallback?.();
      throw {
        status: 401,
        message: 'Session expired. Please sign in again.',
        code: 'SESSION_EXPIRED',
      } satisfies ApiError;
    }

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      try {
        const errPayload = (await response.json()) as { message?: string; error?: string };
        errorMessage = errPayload.message || errPayload.error || errorMessage;
      } catch {
        // Use HTTP status message fallback
      }
      throw {
        status: response.status,
        message: errorMessage,
      } satisfies ApiError;
    }

    return response.blob();
  }

  get<T>(path: string, params?: RequestOptions['params']) {
    return this.request<T>(path, { method: 'GET', params });
  }

  post<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body });
  }

  put<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PUT', body });
  }

  patch<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PATCH', body });
  }

  delete<T>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}

export const apiClient = new HttpClient(ENV.API_BASE_URL);
