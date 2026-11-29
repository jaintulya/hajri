const { isValidYMD } = require('./dates');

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
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Mobile number must be 10 digits.' };
  }
  const trimmed = raw.trim();
  if (!/^\d{10}$/.test(trimmed)) {
    return { ok: false, message: 'Mobile number must be 10 digits.' };
  }
  return { ok: true, value: trimmed };
}

function validatePin(raw) {
  if (typeof raw !== 'string' || !/^\d{6}$/.test(raw)) {
    return { ok: false, message: 'PIN must be exactly 6 digits.' };
  }
  return { ok: true, value: raw };
}

function validateCategory(raw) {
  if (raw !== 'house' && raw !== 'business') {
    return { ok: false, message: 'Category must be house or business.' };
  }
  return { ok: true, value: raw };
}

function validateWholeRupees(raw, label = 'Amount') {
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: `${label} must be a whole rupee amount above 0.` };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num <= 0 || num > 100000000) {
    return { ok: false, message: `${label} must be a whole rupee amount above 0.` };
  }
  return { ok: true, value: num };
}

function validateCycleStartDay(raw) {
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: 'Cycle start day must be a whole number from 1 to 31.' };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 1 || num > 31) {
    return { ok: false, message: 'Cycle start day must be a whole number from 1 to 31.' };
  }
  return { ok: true, value: num };
}

function validateWeeklyOff(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: 'Weekly off must be a day from 0 (Sunday) to 6 (Saturday), or none.' };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 0 || num > 6) {
    return { ok: false, message: 'Weekly off must be a day from 0 (Sunday) to 6 (Saturday), or none.' };
  }
  return { ok: true, value: num };
}

function validateDateString(raw, label = 'Date') {
  if (!isValidYMD(raw)) {
    return { ok: false, message: `${label} must be a valid YYYY-MM-DD date.` };
  }
  return { ok: true, value: raw };
}

module.exports = {
  validateText,
  validateMobile,
  validatePin,
  validateCategory,
  validateWholeRupees,
  validateCycleStartDay,
  validateWeeklyOff,
  validateDateString,
};
