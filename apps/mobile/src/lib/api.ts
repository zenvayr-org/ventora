import { config } from './config';

export class ApiError extends Error {
  status: number; code: string; details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message); this.status = status; this.code = code; this.details = details;
  }
}
export function friendlyError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'Your session expired. Sign in again.';
    if (e.status === 403) return 'You do not have permission for that.';
    if (e.status === 409) return e.message || 'That changed while you were looking. Refresh and try again.';
    if (e.status === 422) return e.message || 'Check the highlighted fields.';
    if (e.status === 429) return 'Too many attempts. Wait a moment and try again.';
    if (e.status >= 500) return 'The server had a problem. Try again shortly.';
    return e.message;
  }
  if (e instanceof Error && e.name === 'AbortError') return 'Request timed out. Check your connection.';
  return 'No connection. Check your network and try again.';
}

// Session hooks injected by SessionProvider to avoid a circular import.
type SessionHooks = {
  getAccessToken: () => string | null;
  refresh: () => Promise<boolean>;
};
let hooks: SessionHooks = { getAccessToken: () => null, refresh: async () => false };
export function setSessionHooks(h: SessionHooks) { hooks = h; }

type Options = {
  method?: string; body?: unknown; auth?: boolean;
  idempotencyKey?: string; timeoutMs?: number; signal?: AbortSignal;
  _retried?: boolean;
};

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, auth = false, idempotencyKey, timeoutMs = 15000 } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onAbort);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      const token = hooks.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const res = await fetch(`${config.apiBaseUrl}${path}`, {
      method, headers, signal: controller.signal,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && auth && !opts._retried) {
      const ok = await hooks.refresh();
      if (ok) return api<T>(path, { ...opts, _retried: true });
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string; details?: unknown } })?.error;
      throw new ApiError(res.status, err?.code ?? 'HTTP_ERROR',
        err?.message ?? `Request failed (${res.status})`, err?.details);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

/** Authenticated binary fetch (ticket QR/PDF) with one refresh retry. */
export async function apiBinary(path: string): Promise<ArrayBuffer> {
  const run = async () => {
    const token = hooks.getAccessToken();
    return fetch(`${config.apiBaseUrl}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };
  let res = await run();
  if (res.status === 401 && await hooks.refresh()) res = await run();
  if (!res.ok) throw new ApiError(res.status, 'HTTP_ERROR', `Request failed (${res.status})`);
  return res.arrayBuffer();
}
export function authHeaders(): Record<string, string> {
  const token = hooks.getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
