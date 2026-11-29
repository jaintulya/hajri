const MS_PER_DAY = 86400000;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns the number of calendar days in a given year and 1-based month (1-12).
 */
function daysInMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid year/month: ${year}-${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Formats integer year, 1-based month, and day into "YYYY-MM-DD".
 */
function formatYMD(year, month, day) {
  return (
    String(year).padStart(4, '0') +
    '-' +
    String(month).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0')
  );
}

/**
 * Parses a "YYYY-MM-DD" string into { year, month, day } or returns null if invalid.
 */
function parseYMD(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) {
    return null;
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1) {
    return null;
  }
  if (day > daysInMonth(year, month)) {
    return null;
  }
  return { year, month, day };
}

/**
 * Returns true if dateStr is a valid real calendar date in "YYYY-MM-DD" format.
 */
function isValidYMD(dateStr) {
  return parseYMD(dateStr) !== null;
}

/**
 * Converts a valid "YYYY-MM-DD" string to UTC midnight milliseconds.
 */
function toUTCMs(dateStr) {
  const parsed = parseYMD(dateStr);
  if (!parsed) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day);
}

/**
 * Adds deltaDays (integer, positive or negative) to a "YYYY-MM-DD" date using UTC arithmetic.
 */
function addDays(dateStr, deltaDays) {
  const ms = toUTCMs(dateStr) + deltaDays * MS_PER_DAY;
  const dt = new Date(ms);
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Returns signed calendar days from startStr to endStr (endStr - startStr).
 */
function diffDays(startStr, endStr) {
  return Math.round((toUTCMs(endStr) - toUTCMs(startStr)) / MS_PER_DAY);
}

/**
 * Returns inclusive calendar day count between startStr and endStr (0 if endStr < startStr).
 */
function inclusiveDays(startStr, endStr) {
  if (!isValidYMD(startStr) || !isValidYMD(endStr)) {
    throw new Error(`Invalid date range: ${startStr} to ${endStr}`);
  }
  if (endStr < startStr) {
    return 0;
  }
  return diffDays(startStr, endStr) + 1;
}

/**
 * Returns UTC day of week (0 = Sunday .. 6 = Saturday) for a "YYYY-MM-DD" string.
 */
function dayOfWeek(dateStr) {
  return new Date(toUTCMs(dateStr)).getUTCDay();
}

/**
 * Iterates every "YYYY-MM-DD" string from startStr to endStr inclusive.
 */
function eachDateInRange(startStr, endStr) {
  if (!isValidYMD(startStr) || !isValidYMD(endStr)) {
    throw new Error(`Invalid date range: ${startStr} to ${endStr}`);
  }
  if (endStr < startStr) {
    return [];
  }
  const total = inclusiveDays(startStr, endStr);
  const startMs = toUTCMs(startStr);
  const dates = new Array(total);
  for (let i = 0; i < total; i += 1) {
    const dt = new Date(startMs + i * MS_PER_DAY);
    dates[i] = formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return dates;
}

function minDate(a, b) {
  return a <= b ? a : b;
}

function maxDate(a, b) {
  return a >= b ? a : b;
}

const kolkataFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Returns today's calendar date in Asia/Kolkata as "YYYY-MM-DD".
 */
function getTodayKolkata(now = new Date()) {
  const parts = kolkataFormatter.formatToParts(now);
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

module.exports = {
  MS_PER_DAY,
  daysInMonth,
  formatYMD,
  parseYMD,
  isValidYMD,
  toUTCMs,
  addDays,
  diffDays,
  inclusiveDays,
  dayOfWeek,
  eachDateInRange,
  minDate,
  maxDate,
  getTodayKolkata,
};
