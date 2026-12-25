/**
 * AEOLUS (WindAI) API client and authentication layer.
 * - Base URL is configurable (runtime config, meta tag, sessionStorage, or hostname default).
 * - Tokens live in sessionStorage['aeolusSession'] with single-flight refresh token rotation.
 * - Tracks slow header responses (>4s) to surface a friendly "server is waking up" state.
 * - Header-phase timeout clears as soon as response headers arrive so SSE streams stay open.
 */

export const HOSTED_API_BASE = 'https://aeolus-planner-api.onrender.com/api/v1';
export const LOCAL_API_BASE = 'http://localhost:8000/api/v1';
export const SESSION_KEY = 'aeolusSession';
export const API_BASE_STORAGE_KEY = 'aeolusApiBase';
export const WAKING_THRESHOLD_MS = 4000;
export const DEFAULT_TIMEOUT_MS = 125000;

const WAKING_MESSAGE =
  'Server is waking up — on the free plan the first request after idle can take up to 2 minutes.';

function stripTrailingSlashes(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

/**
 * Resolve the API base URL from runtime overrides or the current hostname.
 * Priority: AEOLUS_CONFIG.apiBase -> <meta name="aeolus-api-base"> -> sessionStorage -> hostname default.
 */
export function resolveApiBase(env = globalThis) {
  const configured = env?.AEOLUS_CONFIG?.apiBase;
  if (typeof configured === 'string' && configured.trim()) {
    return stripTrailingSlashes(configured);
  }

  const meta = env?.document?.querySelector?.('meta[name="aeolus-api-base"]')?.getAttribute?.('content');
  if (typeof meta === 'string' && meta.trim()) {
    return stripTrailingSlashes(meta);
  }

  try {
    const stored = env?.sessionStorage?.getItem?.(API_BASE_STORAGE_KEY);
    if (typeof stored === 'string' && stored.trim()) {
      return stripTrailingSlashes(stored);
    }
  } catch {
    /* sessionStorage may be unavailable or blocked */
  }

  const host = env?.location?.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1') {
    return LOCAL_API_BASE;
  }
  return HOSTED_API_BASE;
}

/**
 * Derive the root /health endpoint URL from an API base URL.
 */
export function deriveHealthUrl(apiBase) {
  const clean = stripTrailingSlashes(apiBase);
  if (clean.endsWith('/api/v1')) {
    return `${clean.slice(0, -'/api/v1'.length)}/health`;
  }
  try {
    return `${new URL(clean).origin}/health`;
  } catch {
    return `${clean}/health`;
  }
}

export const API_CONFIG = Object.freeze({
  baseUrl: resolveApiBase(),
  healthUrl: deriveHealthUrl(resolveApiBase()),
  wakingThresholdMs: WAKING_THRESHOLD_MS,
  defaultTimeoutMs: DEFAULT_TIMEOUT_MS,
});

/**
 * Structured error thrown by Api.request / Api.health and timeout/network failures.
 */
export class ApiError extends Error {
  constructor(
    message,
    {
      status = 0,
      code = '',
      details = null,
      retryAfter = null,
      isTimeout = false,
      isNetworkError = false,
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
    this.friendlyMessage = message;
    this.isAuthError = status === 401;
    this.isNotFound = status === 404;
    this.isRateLimited = status === 429;
    this.isUnavailable = status === 503 || status === 502 || status === 504;
    this.isTimeout = isTimeout;
    this.isNetworkError = isNetworkError;
  }
}

function parseRetryAfter(headers) {
  const raw = headers?.get?.('Retry-After');
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/**
 * Format an HTTP error response into a clear, user-facing message.
 */
export function formatHttpError(status, body, headers = null, context = 'default') {
  const retryAfter = parseRetryAfter(headers);
  const waitText = retryAfter ? ` ${retryAfter} seconds` : ' a moment';

  if (status === 401) {
    if (context === 'login') {
      return body?.error?.message || 'Invalid email or password.';
    }
    return 'Your session has expired. Please sign in again.';
  }

  if (status === 404) {
    return body?.error?.message || 'The requested resource was not found.';
  }

  if (status === 422) {
    const customField = body?.error?.details?.fields?.[0];
    if (customField?.message) {
      return customField.field ? `${customField.field}: ${customField.message}` : customField.message;
    }
    const validationItem = Array.isArray(body?.detail) ? body.detail[0] : null;
    if (validationItem?.msg) {
      const loc = Array.isArray(validationItem.loc)
        ? validationItem.loc.filter((part) => part !== 'body').join('.')
        : '';
      return loc ? `${loc}: ${validationItem.msg}` : validationItem.msg;
    }
    return body?.error?.message || 'Please check your input and try again.';
  }

  if (status === 429) {
    if (context === 'login') {
      return `Too many sign-in attempts (limit 5/min). Please wait${waitText} and try again.`;
    }
    return `Too many requests. Please wait${waitText} and try again.`;
  }

  if (status === 503) {
    if (context === 'chat') {
      return body?.error?.message || 'AI chat is temporarily unavailable. Please try again shortly.';
    }
    return body?.error?.message || 'The service is temporarily unavailable. Please try again shortly.';
  }

  if (status === 502 || status === 504) {
    return 'The server is waking up or temporarily unreachable. Please wait a moment and try again.';
  }

  if (body?.error?.message) return body.error.message;
  if (typeof body?.detail === 'string' && body.detail.trim()) return body.detail;
  return `Request failed (${status}).`;
}

function getHeaderCaseInsensitive(headers, name) {
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) return headers[key];
  }
  return undefined;
}

function normalizeHeaders(input) {
  if (!input) return {};
  if (typeof Headers !== 'undefined' && input instanceof Headers) {
    return Object.fromEntries(input.entries());
  }
  if (Array.isArray(input)) {
    return Object.fromEntries(input);
  }
  return { ...input };
}

function safeStorageGet(storage, key) {
  try {
    return storage?.getItem?.(key) ?? null;
  } catch {
    return null;
  }
}

function safeStorageSet(storage, key, value) {
  try {
    if (value == null) storage?.removeItem?.(key);
    else storage?.setItem?.(key, value);
  } catch {
    /* storage may be blocked */
  }
}

function buildUrl(baseUrl, path) {
  if (/^https?:\/\//i.test(path)) return path;
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${suffix}`;
}

/**
 * Create an AEOLUS API client instance.
 * Dependencies can be injected for isolated testing without globals.
 */
export function createApiClient(options = {}) {
  const baseUrl = stripTrailingSlashes(options.baseUrl ?? resolveApiBase());
  const healthUrl = deriveHealthUrl(baseUrl);
  const wakingThresholdMs = options.wakingThresholdMs ?? WAKING_THRESHOLD_MS;
  const defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchImpl ?? ((...args) => globalThis.fetch(...args));
  const storage =
    'storage' in options
      ? options.storage
      : (() => {
          try {
            return globalThis.sessionStorage ?? null;
          } catch {
            return null;
          }
        })();

  const authListeners = new Set();
  const statusListeners = new Set();

  let session = null;
  let user = null;
  let refreshing = null;
  let slowCount = 0;

  try {
    const raw = baseUrl ? safeStorageGet(storage, SESSION_KEY) : null;
    session = raw ? JSON.parse(raw) : null;
  } catch {
    session = null;
  }

  const emitAuth = (expired) => {
    const signedIn = !!session;
    for (const fn of authListeners) {
      try {
        fn(signedIn, expired);
      } catch (err) {
        console.error('Api auth listener error:', err);
      }
    }
  };

  const emitStatus = () => {
    const state = {
      waking: slowCount > 0,
      slowCount,
      message: slowCount > 0 ? WAKING_MESSAGE : '',
    };
    for (const fn of statusListeners) {
      try {
        fn(state);
      } catch (err) {
        console.error('Api status listener error:', err);
      }
    }
  };

  const saveSession = (next) => {
    session = next
      ? {
          accessToken: next.accessToken,
          refreshToken: next.refreshToken,
          tokenType: next.tokenType || 'bearer',
          expiresIn: next.expiresIn ?? null,
          savedAt: Date.now(),
        }
      : null;
    safeStorageSet(storage, SESSION_KEY, session ? JSON.stringify(session) : null);
  };

  const endSession = (expired) => {
    const hadSession = !!session;
    saveSession(null);
    user = null;
    if (hadSession) emitAuth(expired);
  };

  async function rawFetch(url, fetchOptions = {}, timeoutMs = defaultTimeoutMs) {
    const controller = new AbortController();
    const externalSignal = fetchOptions.signal;
    let timedOut = false;
    let markedSlow = false;
    let abortHandler = null;

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        abortHandler = () => controller.abort(externalSignal.reason);
        externalSignal.addEventListener('abort', abortHandler, { once: true });
      }
    }

    const wakingTimer =
      wakingThresholdMs > 0
        ? setTimeout(() => {
            markedSlow = true;
            slowCount += 1;
            emitStatus();
          }, wakingThresholdMs)
        : null;

    const timeoutTimer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;

    try {
      return await fetchFn(url, { ...fetchOptions, signal: controller.signal });
    } catch (err) {
      if (timedOut) {
        throw new ApiError(
          'The server took too long to respond while waking up. Please try again in a moment.',
          { isTimeout: true },
        );
      }
      if (externalSignal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      throw new ApiError(
        'Can’t reach the server. Check your connection or verify the backend is running.',
        { isNetworkError: true },
      );
    } finally {
      if (wakingTimer) clearTimeout(wakingTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (abortHandler && externalSignal) {
        externalSignal.removeEventListener('abort', abortHandler);
      }
      if (markedSlow) {
        slowCount = Math.max(0, slowCount - 1);
        emitStatus();
      }
    }
  }

  // Single-use refresh tokens must be shared across concurrent 401 responses.
  const refresh = () => {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const used = session;
      if (!used?.refreshToken) {
        endSession(true);
        return false;
      }
      const res = await rawFetch(buildUrl(baseUrl, '/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: used.refreshToken }),
      });
      if (session !== used) return !!session;
      if (res.ok) {
        saveSession(await res.json());
        return true;
      }
      if (res.status === 401 || res.status === 403) {
        endSession(true);
      }
      return false;
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  async function apiFetch(path, fetchOptions = {}) {
    const {
      auth = true,
      timeoutMs = defaultTimeoutMs,
      headers: customHeaders,
      ...rest
    } = fetchOptions;

    const buildInit = () => {
      const headers = normalizeHeaders(customHeaders);
      if (typeof rest.body === 'string' && !getHeaderCaseInsensitive(headers, 'Content-Type')) {
        headers['Content-Type'] = 'application/json';
      }
      if (auth && session?.accessToken && !getHeaderCaseInsensitive(headers, 'Authorization')) {
        headers.Authorization = `Bearer ${session.accessToken}`;
      }
      return { ...rest, headers };
    };

    const url = buildUrl(baseUrl, path);
    const used = session;
    let res = await rawFetch(url, buildInit(), timeoutMs);

    if (res.status !== 401 || !auth || !used) {
      return res;
    }

    if (session === used) {
      await refresh();
    }

    if (session && session !== used) {
      res = await rawFetch(url, buildInit(), timeoutMs);
      if (res.status === 401) {
        endSession(true);
      }
    }

    return res;
  }

  async function readErrorBody(res) {
    try {
      const clone = typeof res.clone === 'function' ? res.clone() : res;
      return await clone.json();
    } catch {
      return null;
    }
  }

  async function errorMessage(res, context = 'default') {
    const body = await readErrorBody(res);
    return formatHttpError(res.status, body, res.headers, context);
  }

  async function toApiError(res, context = 'default') {
    const body = await readErrorBody(res);
    const message = formatHttpError(res.status, body, res.headers, context);
    return new ApiError(message, {
      status: res.status,
      code: body?.error?.code || '',
      details: body?.error?.details ?? body?.detail ?? null,
      retryAfter: parseRetryAfter(res.headers),
    });
  }

  async function request(path, requestOptions = {}) {
    const { context = 'default', ...fetchOpts } = requestOptions;
    const res = await apiFetch(path, fetchOpts);
    if (!res.ok) {
      throw await toApiError(res, context);
    }
    if (res.status === 204) return null;
    const contentType = res.headers?.get?.('content-type') || '';
    if (contentType && !contentType.includes('application/json')) {
      return res.text();
    }
    return res.json();
  }

  return {
    baseUrl,
    healthUrl,
    get signedIn() {
      return !!session;
    },
    get user() {
      return user;
    },
    get isWaking() {
      return slowCount > 0;
    },
    onChange(fn) {
      authListeners.add(fn);
      return () => authListeners.delete(fn);
    },
    onStatus(fn) {
      statusListeners.add(fn);
      return () => statusListeners.delete(fn);
    },
    errorMessage,
    fetch: apiFetch,
    request,
    get(path, opts = {}) {
      return request(path, { ...opts, method: 'GET' });
    },
    post(path, body, opts = {}) {
      return request(path, {
        ...opts,
        method: 'POST',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    },
    patch(path, body, opts = {}) {
      return request(path, {
        ...opts,
        method: 'PATCH',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    },
    put(path, body, opts = {}) {
      return request(path, {
        ...opts,
        method: 'PUT',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    },
    del(path, opts = {}) {
      return request(path, { ...opts, method: 'DELETE' });
    },
    async login(email, password) {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        return errorMessage(res, 'login');
      }
      const tokens = await res.json();
      saveSession(tokens);
      user = null;
      emitAuth(false);
      return '';
    },
    logout() {
      const old = session;
      endSession(false);
      if (old?.refreshToken) {
        rawFetch(
          buildUrl(baseUrl, '/auth/logout'),
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(old.accessToken ? { Authorization: `Bearer ${old.accessToken}` } : {}),
            },
            body: JSON.stringify({ refreshToken: old.refreshToken }),
          },
          15000,
        ).catch(() => {});
      }
    },
    async me() {
      const profile = await request('/auth/me', { method: 'GET' });
      user = profile;
      return profile;
    },
    async health() {
      const res = await rawFetch(healthUrl, { method: 'GET' });
      if (!res.ok) {
        throw await toApiError(res, 'health');
      }
      return res.json();
    },
  };
}

export const Api = createApiClient();
