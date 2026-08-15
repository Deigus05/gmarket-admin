const DEFAULT_PRODUCTION_API = 'https://gmarket-backend-production.up.railway.app';

const pageHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const pageIsLocal = pageHost === 'localhost' || pageHost === '127.0.0.1';

/**
 * Em localhost o Vite faz proxy de `/api` e `/socket.io` para 127.0.0.1:3001
 * (mesma origem — evita CORS, IPv6 e "fetch failed").
 * Fora de localhost usa VITE_API_BASE_URL ou a Railway pública.
 */
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL
  || (pageIsLocal ? '' : DEFAULT_PRODUCTION_API)
).replace(/\/$/, '');

/** Socket.IO: origem actual em dev (proxy); URL absoluta em produção. */
export const SOCKET_URL = API_BASE_URL || undefined;

const TOKEN_KEY = 'gmarket.admin.token';
const UNAUTHORIZED_EVENT = 'gmarket:admin-unauthorized';

export function getAdminToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function onAdminUnauthorized(listener: () => void) {
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
}

function isAdminRequest(input: RequestInfo | URL) {
  const value = input instanceof Request ? input.url : String(input);
  try {
    const base = API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1');
    return new URL(value, base).pathname.startsWith('/api/admin');
  } catch {
    return value.includes('/api/admin');
  }
}

export async function adminFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  if (!isAdminRequest(input)) return fetch(input, init);

  const headers = new Headers(init.headers);
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(input, { ...init, headers });
  if (response.status === 401) {
    setAdminToken(null);
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return response;
}

export async function readApiBody<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null) as
    | { data?: T; message?: string; detail?: string }
    | T
    | null;
  if (!response.ok) {
    const errorBody = body as { message?: string; detail?: string } | null;
    throw new Error(errorBody?.detail || errorBody?.message || `Erro HTTP ${response.status}`);
  }
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}
