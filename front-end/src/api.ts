const TOKEN_KEY = 'quizly_access_token';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/$/, '') ?? '';

export type SessionUser = { id: string; name: string; email: string; role: 'ADMIN' | 'USER'; avatarDataUrl?: string | null; equippedBorder?: string; equippedFont?: string };
export type AuthResult = { token: string; user: SessionUser };

export function getToken() { return window.localStorage.getItem(TOKEN_KEY); }
export function saveToken(token: string | null) { if (token) window.localStorage.setItem(TOKEN_KEY, token); else window.localStorage.removeItem(TOKEN_KEY); }

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const target = typeof input === 'string' && input.startsWith('/api/') ? API_BASE_URL + input : input;
  return fetch(target, { ...init, headers });
}

export async function responseMessage(response: Response, fallback: string) {
  try { const body = await response.json() as { message?: string; detail?: string }; return body.message ?? body.detail ?? fallback; }
  catch { return fallback; }
}
