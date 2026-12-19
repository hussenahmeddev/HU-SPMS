const isTestMode = import.meta.env.MODE === 'test';

export const ENV = {
  API_BASE_URL: isTestMode ? '' : import.meta.env.VITE_API_BASE_URL?.trim() || '',
  USE_MOCK_API: isTestMode
    ? true
    : import.meta.env.VITE_USE_MOCK_API !== 'false' || !import.meta.env.VITE_API_BASE_URL?.trim(),
  APP_NAME: import.meta.env.VITE_APP_NAME || 'HU-SPMS',
  INSTITUTION_NAME: import.meta.env.VITE_INSTITUTION_NAME || 'Haramaya University',
} as const;
