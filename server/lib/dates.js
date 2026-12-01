const MS_PER_DAY = 86400000;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns the number of calendar days in a given month (1-12) using UTC arithmetic.
 */
function daysInMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid year/month: ${year}-${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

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
 * Parses a strict "YYYY-MM-DD" calendar string without local timezone conversion.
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

function isValidYMD(dateStr) {
  return parseYMD(dateStr) !== null;
}

function toUTCMs(dateStr) {
  const parsed = parseYMD(dateStr);
  if (!parsed) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day);
}

function addDays(dateStr, deltaDays) {
  const ms = toUTCMs(dateStr) + deltaDays * MS_PER_DAY;
  const dt = new Date(ms);
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function diffDays(startStr, endStr) {
  return Math.round((toUTCMs(endStr) - toUTCMs(startStr)) / MS_PER_DAY);
}

function inclusiveDays(startStr, endStr) {
  if (!isValidYMD(startStr) || !isValidYMD(endStr)) {
    throw new Error(`Invalid date range: ${startStr} to ${endStr}`);
  }
  if (endStr < startStr) {
    return 0;
  }
  return diffDays(startStr, endStr) + 1;
}

function dayOfWeek(dateStr) {
  return new Date(toUTCMs(dateStr)).getUTCDay();
}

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

/**
 * Returns today's calendar date in Asia/Kolkata ("YYYY-MM-DD").
 */
function getTodayKolkata(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    let year = '';
    let month = '';
    let day = '';
    for (const part of parts) {
      if (part.type === 'year') year = part.value;
      else if (part.type === 'month') month = part.value;
      else if (part.type === 'day') day = part.value;
    }
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to fixed +05:30 IST offset.
  }
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return formatYMD(ist.getUTCFullYear(), ist.getUTCMonth() + 1, ist.getUTCDate());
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
