import {
  activateFallbackDemoMode,
  demoRequest,
  isDemoModeActive,
} from './demoBackend.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const HAS_EXPLICIT_API_URL = Boolean(import.meta.env.VITE_API_URL);

const ACCESS_KEY = 'pulsecrm_access_token';
const REFRESH_KEY = 'pulsecrm_refresh_token';

export { isDemoModeActive };

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function saveTokens(accessToken, refreshToken) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_KEY, refreshToken);
  }
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let refreshPromise = null;

async function tryRefreshToken() {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return false;

  if (isDemoModeActive()) {
    try {
      const data = await demoRequest('/auth/refresh', { method: 'POST' }, { auth: false });
      saveTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      clearTokens();
      return false;
    }
  }

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then(async (res) => {
        if (!res.ok) {
          clearTokens();
          return false;
        }
        const data = await res.json();
        saveTokens(data.access_token, data.refresh_token);
        return true;
      })
      .catch(() => {
        clearTokens();
        return false;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(path, options = {}, { auth = true, retry = true } = {}) {
  if (isDemoModeActive()) {
    return demoRequest(path, options, { auth });
  }

  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const { accessToken } = getStoredTokens();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    if (!HAS_EXPLICIT_API_URL) {
      activateFallbackDemoMode();
      return demoRequest(path, options, { auth });
    }
    throw new ApiError('Unable to reach the API server. Make sure the backend is running.', 0);
  }

  const contentType = res.headers.get('content-type') || '';
  if (
    !HAS_EXPLICIT_API_URL &&
    (res.status >= 502 || (res.status === 500 && !contentType.includes('application/json')))
  ) {
    activateFallbackDemoMode();
    return demoRequest(path, options, { auth });
  }

  if (res.status === 401 && auth && retry) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return apiRequest(path, options, { auth: true, retry: false });
    }
  }

  if (res.status === 204) {
    return null;
  }

  let data = null;
  if (contentType.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d) => d.msg).join(', ')
          : `Request failed (${res.status})`;
    throw new ApiError(detail, res.status);
  }

  return data;
}

export const api = {
  getMeta: () => apiRequest('/meta', {}, { auth: false }),
  register: (payload) =>
    apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, { auth: false }),
  login: (payload) =>
    apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }, { auth: false }),
  me: () => apiRequest('/auth/me'),

  getOverview: () => apiRequest('/stats/overview'),
  getTrend: (days = 90, bucket = 'day') =>
    apiRequest(`/stats/trend?days=${days}&bucket=${bucket}`),
  getByCategory: () => apiRequest('/stats/by-category'),
  getByStatus: () => apiRequest('/stats/by-status'),

  listLeads: ({ search, status, category, limit = 12, offset = 0 } = {}) => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (category) params.set('category', category);
    return apiRequest(`/leads?${params.toString()}`);
  },
  createLead: (payload) =>
    apiRequest('/leads', { method: 'POST', body: JSON.stringify(payload) }),
  updateLead: (id, payload) =>
    apiRequest(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteLead: (id) =>
    apiRequest(`/leads/${id}`, { method: 'DELETE' }),
};
