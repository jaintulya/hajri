const { isValidYMD } = require('./dates');

function createHttpError(message, status = 400, code = null) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

/**
 * Wraps an async Express route handler so rejected promises route to Express error middleware.
 */
function asyncHandler(fn) {
  return function wrappedRoute(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function validateText(raw, label, maxLength = 80) {
  if (typeof raw !== 'string') {
    return { ok: false, message: `${label} is required.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: `${label} is required.` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, message: `${label} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

function validateMobile(raw, { required = true } = {}) {
  if (!required && (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === ''))) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string' || !/^\d{10}$/.test(raw.trim())) {
    return { ok: false, message: 'Mobile number must be 10 digits.' };
  }
  return { ok: true, value: raw.trim() };
}

function validateUsername(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, message: 'Username is required.' };
  }
  const value = raw.trim();
  if (value.length > 50) {
    return { ok: false, message: 'Username must be at most 50 characters.' };
  }
  if (
    /\s/.test(value) ||
    !/[A-Z]/.test(value) ||
    !/\d/.test(value) ||
    !/[^A-Za-z0-9\s]/.test(value)
  ) {
    return {
      ok: false,
      message:
        'Username must contain at least 1 capital letter, 1 number, and 1 special character (no spaces).',
    };
  }
  return { ok: true, value };
}

function validatePin(raw, label = 'PIN') {
  if (typeof raw !== 'string' || !/^\d{6}$/.test(raw.trim())) {
    return { ok: false, message: `${label} must be exactly 6 digits.` };
  }
  return { ok: true, value: raw.trim() };
}

function validateCategory(raw) {
  if (raw !== 'house' && raw !== 'business' && raw !== 'other') {
    return { ok: false, message: 'Category must be house, business, or other.' };
  }
  return { ok: true, value: raw };
}

function validateCustomCategory(raw, category) {
  if (category !== 'other') {
    return { ok: true, value: '' };
  }
  return validateText(raw, 'Work type', 40);
}

function parseWholeInt(raw) {
  if (typeof raw === 'number') {
    return Number.isInteger(raw) ? raw : NaN;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
  }
  return NaN;
}

function validateWholeRupees(raw, label = 'Monthly salary') {
  const num = parseWholeInt(raw);
  if (!Number.isInteger(num) || num <= 0) {
    return { ok: false, message: `${label} must be a whole rupee amount above 0.` };
  }
  return { ok: true, value: num };
}

function validateCycleStartDay(raw) {
  const num = parseWholeInt(raw);
  if (!Number.isInteger(num) || num < 1 || num > 31) {
    return { ok: false, message: 'Salary cycle start day must be between 1 and 31.' };
  }
  return { ok: true, value: num };
}

function validateWeeklyOff(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  const num = parseWholeInt(raw);
  if (!Number.isInteger(num) || num < 0 || num > 6) {
    return { ok: false, message: 'Weekly off must be 0 (Sunday) to 6 (Saturday), or none.' };
  }
  return { ok: true, value: num };
}

function validateWeeklyOffDays(raw) {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, message: 'Weekly off days must be an array.' };
  }
  const seen = new Set();
  for (const item of raw) {
    const num = parseWholeInt(item);
    if (!Number.isInteger(num) || num < 0 || num > 6) {
      return { ok: false, message: 'Each weekly off day must be 0 (Sunday) to 6 (Saturday).' };
    }
    seen.add(num);
  }
  return { ok: true, value: [...seen].sort((a, b) => a - b) };
}

function validateDateString(raw, label = 'Date') {
  if (!isValidYMD(raw)) {
    return { ok: false, message: `${label} must be a valid YYYY-MM-DD date.` };
  }
  return { ok: true, value: raw };
}

/**
 * Shared validator for worker creation (existingWorker = null) and updates.
 */
function validateWorkerPayload(body, existingWorker = null) {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Request body must be a JSON object.' };
  }

  const fields = {};
  const rules = [
    ['name', () => validateText(body.name, 'Worker name', 80)],
    ['mobile', () => validateMobile(body.mobile, { required: true })],
    ['category', () => validateCategory(body.category)],
    ['role', () => validateText(body.role, 'Role', 50)],
    ['monthlySalary', () => validateWholeRupees(body.monthlySalary, 'Monthly salary')],
    ['cycleStartDay', () => validateCycleStartDay(body.cycleStartDay)],
    ['startDate', () => validateDateString(body.startDate, 'Start date')],
  ];

  for (const [key, checkFn] of rules) {
    if (!existingWorker || body[key] !== undefined) {
      const check = checkFn();
      if (!check.ok) return check;
      fields[key] = check.value;
    }
  }

  const nextCategory =
    fields.category !== undefined
      ? fields.category
      : existingWorker
        ? existingWorker.category
        : null;

  if (nextCategory === 'other') {
    if (body.customCategory !== undefined) {
      const ccCheck = validateCustomCategory(body.customCategory, 'other');
      if (!ccCheck.ok) return ccCheck;
      fields.customCategory = ccCheck.value;
    } else if (!existingWorker || !existingWorker.customCategory) {
      return { ok: false, message: 'Work type is required when category is other.' };
    }
  } else if (fields.category !== undefined || body.customCategory !== undefined) {
    fields.customCategory = '';
  }

  if (body.weeklyOffDays !== undefined) {
    const check = validateWeeklyOffDays(body.weeklyOffDays);
    if (!check.ok) return check;
    fields.weeklyOffDays = check.value;
    fields.weeklyOff = check.value.length > 0 ? check.value[0] : null;
  } else if (body.weeklyOff !== undefined) {
    const check = validateWeeklyOff(body.weeklyOff);
    if (!check.ok) return check;
    fields.weeklyOff = check.value;
    fields.weeklyOffDays = check.value === null ? [] : [check.value];
  } else if (!existingWorker) {
    fields.weeklyOff = null;
    fields.weeklyOffDays = [];
  }

  return { ok: true, fields };
}

module.exports = {
  createHttpError,
  asyncHandler,
  validateText,
  validateUsername,
  validateMobile,
  validatePin,
  validateCategory,
  validateCustomCategory,
  validateWholeRupees,
  validateCycleStartDay,
  validateWeeklyOff,
  validateWeeklyOffDays,
  validateDateString,
  validateWorkerPayload,
};
