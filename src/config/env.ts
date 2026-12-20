const isTestMode = import.meta.env.MODE === 'test';

function normalizeApiBaseUrl(value?: string): string {
  const trimmed = value?.trim().replace(/\/+$/, '') || '';
  // Endpoint paths already include the /api/v1 prefix, so strip it from the
  // configured base URL to avoid duplicated prefixes like /api/v1/api/v1/...
  return trimmed.replace(/\/api\/v1$/i, '');
}

export const ENV = {
  API_BASE_URL: isTestMode ? '' : normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  USE_MOCK_API: isTestMode ? true : import.meta.env.VITE_USE_MOCK_API === 'true',
  APP_NAME: import.meta.env.VITE_APP_NAME || 'HU-SPMS',
  INSTITUTION_NAME: import.meta.env.VITE_INSTITUTION_NAME || 'Haramaya University',
} as const;
