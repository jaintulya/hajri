import { getStrings } from '../strings';
import { handleLocalRequest } from '../local/localDb';

const SLOW_THRESHOLD_MS = 5000;
const REQUEST_TIMEOUT_MS = 90000;

let activeSlowCount = 0;
const slowListeners = new Set();
let unauthorizedHandler = null;

function notifySlowListeners() {
  const isSlow = activeSlowCount > 0;
  for (const listener of slowListeners) {
    listener(isSlow);
  }
}

export function subscribeSlowRequests(listener) {
  slowListeners.add(listener);
  listener(activeSlowCount > 0);
  return () => {
    slowListeners.delete(listener);
  };
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, { status = 0, isNetworkError = false, isTimeout = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

export function getApiBaseUrl() {
  const raw = process.env.EXPO_PUBLIC_API_URL;
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  return raw.trim().replace(/\/+$/, '');
}

export function isLocalGuestMode() {
  return process.env.EXPO_PUBLIC_USE_REMOTE_SERVER !== 'true';
}

export async function apiFetch(
  path,
  {
    method = 'GET',
    token = null,
    body = undefined,
    language = 'en',
    skipUnauthorizedHandler = false,
  } = {}
) {
  const t = getStrings(language).common;

  if (isLocalGuestMode()) {
    try {
      return await handleLocalRequest(path, { method, body });
    } catch (err) {
      throw new ApiError(
        (err && err.message) || t.unexpectedError,
        { status: (err && err.status) || 400 }
      );
    }
  }

  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(t.missingApiUrl, { isNetworkError: true });
  }

  const controller = new AbortController();
  let didTimeout = false;
  let markedSlow = false;

  const slowTimer = setTimeout(() => {
    markedSlow = true;
    activeSlowCount += 1;
    notifySlowListeners();
  }, SLOW_THRESHOLD_MS);

  const timeoutTimer = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const headers = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && !skipUnauthorizedHandler && unauthorizedHandler) {
        unauthorizedHandler();
      }
      const message =
        (parsed && typeof parsed.message === 'string' && parsed.message) || t.unexpectedError;
      throw new ApiError(message, { status: response.status });
    }

    return parsed || {};
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (didTimeout || (err && err.name === 'AbortError')) {
      throw new ApiError(t.timeoutError, { isNetworkError: true, isTimeout: true });
    }
    throw new ApiError(t.networkError, { isNetworkError: true });
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(timeoutTimer);
    if (markedSlow) {
      activeSlowCount = Math.max(0, activeSlowCount - 1);
      notifySlowListeners();
    }
  }
}
