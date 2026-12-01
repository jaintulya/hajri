import { getStrings } from '../strings';

export const SLOW_REQUEST_MS = 5000;
export const REQUEST_TIMEOUT_MS = 90000;

let authToken = null;
let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, isNetworkError = false, isTimeout = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

export function setApiAuthToken(token) {
  authToken = token || null;
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function resolveApiBaseUrl(rawUrl = process.env.EXPO_PUBLIC_API_URL) {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/\/+$/, '');
}

/**
 * Calls the Express JSON backend with Bearer token, 5s cold-start slow warning, and 90s timeout.
 */
export async function apiFetch(
  pathname,
  {
    method = 'GET',
    body = undefined,
    language = 'en',
    token = undefined,
    onSlowChange = null,
    skipAuthReset = false,
  } = {}
) {
  const t = getStrings(language).common;
  const baseUrl = resolveApiBaseUrl();

  if (!baseUrl) {
    throw new ApiError(t.serverUrlMissing, { status: 0, isNetworkError: true });
  }

  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const effectiveToken = token !== undefined ? token : authToken;

  const headers = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (effectiveToken) {
    headers.Authorization = `Bearer ${effectiveToken}`;
  }

  const controller = new AbortController();
  let timedOut = false;

  const slowTimer = setTimeout(() => {
    if (onSlowChange) onSlowChange(true);
  }, SLOW_REQUEST_MS);

  const abortTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}${normalizedPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      if (res.status === 401 && !skipAuthReset && effectiveToken && unauthorizedHandler) {
        unauthorizedHandler();
      }
      const message =
        data && typeof data.message === 'string' && data.message.trim()
          ? data.message
          : t.unexpectedError;
      const code = data && typeof data.code === 'string' ? data.code : null;
      throw new ApiError(message, { status: res.status, code });
    }

    return data || {};
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (timedOut || (err && err.name === 'AbortError')) {
      throw new ApiError(t.timeoutError, { status: 0, isNetworkError: true, isTimeout: true });
    }
    throw new ApiError(t.networkError, { status: 0, isNetworkError: true });
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(abortTimer);
    if (onSlowChange) onSlowChange(false);
  }
}
