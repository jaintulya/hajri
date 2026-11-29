import { getStrings } from '../strings';
import { getCycleForDate } from '../local/salary';

const MONTHS_BY_LANG = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
  gu: ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિ', 'મે', 'જૂન', 'જુલા', 'ઓગ', 'સપ્ટે', 'ઓક્ટો', 'નવે', 'ડિસે'],
};

const MS_PER_DAY = 86400000;

export function isValidYMD(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return false;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= maxDay;
}

export function addDaysYMD(ymd, deltaDays) {
  if (!isValidYMD(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * MS_PER_DAY);
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function ymdToPickerDate(ymd) {
  if (!isValidYMD(ymd)) return new Date();
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function pickerDateToYMD(dateObj) {
  const y = String(dateObj.getFullYear()).padStart(4, '0');
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayKolkataLocal() {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    let year = '';
    let month = '';
    let day = '';
    for (const part of parts) {
      if (part.type === 'year') year = part.value;
      else if (part.type === 'month') month = part.value;
      else if (part.type === 'day') day = part.value;
    }
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback using fixed +05:30 offset if Intl timezone data is unavailable.
  }
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return (
    String(ist.getUTCFullYear()).padStart(4, '0') +
    '-' +
    String(ist.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(ist.getUTCDate()).padStart(2, '0')
  );
}

/**
 * Formats an integer rupee amount in Indian numbering format (e.g. ₹1,25,000 or -₹1,500).
 */
export function formatRupees(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return '₹0';
  }
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded));
  if (digits.length <= 3) {
    return `${sign}₹${digits}`;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}₹${rest},${lastThree}`;
}

/**
 * Formats a per-day rate from monthly salary and cycle days (whole rupee if exact, else 2 decimals).
 */
export function formatPerDayRate(monthlySalary, cycleDays) {
  const sal = Number(monthlySalary);
  const days = Number(cycleDays);
  if (!Number.isFinite(sal) || sal <= 0 || !Number.isFinite(days) || days <= 0) {
    return '₹0';
  }
  if (sal % days === 0) {
    return formatRupees(sal / days);
  }
  const exact = (sal / days).toFixed(2);
  const [intPart, decPart] = exact.split('.');
  return `${formatRupees(Number(intPart))}.${decPart}`;
}

/**
 * Formats "YYYY-MM-DD" as "5 Nov" (or "5 Nov 2026" when includeYear is true).
 */
export function formatDateShort(ymd, { includeYear = false, language = 'en' } = {}) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return ymd || '';
  }
  const months = MONTHS_BY_LANG[language] || MONTHS_BY_LANG.en;
  const [yStr, mStr, dStr] = ymd.split('-');
  const monthName = months[Number(mStr) - 1] || mStr;
  const dayNum = Number(dStr);
  return includeYear ? `${dayNum} ${monthName} ${yStr}` : `${dayNum} ${monthName}`;
}

/**
 * Formats "YYYY-MM-DD" as "Sun, 29 Nov 2026" using UTC day-of-week arithmetic.
 */
export function formatDateWithDay(ymd, { language = 'en' } = {}) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return ymd || '';
  }
  const days = getStrings(language).daysShort;
  const months = MONTHS_BY_LANG[language] || MONTHS_BY_LANG.en;
  const [yStr, mStr, dStr] = ymd.split('-');
  const utc = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
  const dayName = days[utc.getUTCDay()];
  const monthName = months[Number(mStr) - 1];
  return `${dayName}, ${Number(dStr)} ${monthName} ${yStr}`;
}

/**
 * Returns { label, cycleDays, cycleStart, cycleEnd } from cycleStartDay and a reference date.
 */
export function previewCycleDetails(cycleStartDay, refYmd, language = 'en') {
  const dayInt = Number(cycleStartDay);
  if (!Number.isInteger(dayInt) || dayInt < 1 || dayInt > 31) return null;
  const base = isValidYMD(refYmd) ? refYmd : getTodayKolkataLocal();
  const cycle = getCycleForDate(base, dayInt);
  const toWord = getStrings(language).common.toWord;
  const label = `${formatDateShort(cycle.cycleStart, { language })} ${toWord} ${formatDateShort(cycle.cycleEnd, { language })}`;
  return {
    label,
    cycleDays: cycle.cycleDays,
    cycleStart: cycle.cycleStart,
    cycleEnd: cycle.cycleEnd,
  };
}

/**
 * Formats a cycle label preview like "5 Nov to 4 Dec" from cycleStartDay and a reference date.
 */
export function previewCycleLabel(cycleStartDay, refYmd, language = 'en') {
  const details = previewCycleDetails(cycleStartDay, refYmd, language);
  return details ? details.label : '';
}
