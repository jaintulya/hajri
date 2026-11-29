import { getStrings } from '../strings';
import { handleLocalRequest } from '../local/localDb';

export class ApiError extends Error {
  constructor(message, { status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiFetch(path, { method = 'GET', body = undefined, language = 'en' } = {}) {
  const t = getStrings(language).common;
  try {
    return await handleLocalRequest(path, { method, body });
  } catch (err) {
    throw new ApiError(
      (err && err.message) || t.unexpectedError,
      { status: (err && err.status) || 400 }
    );
  }
}
