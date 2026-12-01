import { getStrings } from '../strings';

const MONTHS_BY_LANG = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
  gu: ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિ', 'મે', 'જૂન', 'જુલા', 'ઓગ', 'સપ્ટે', 'ઓક્ટો', 'નવે', 'ડિસે'],
};

const MONTHS_FULL_BY_LANG = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  gu: ['જાન્યુઆરી', 'ફેબ્રુઆરી', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઓગસ્ટ', 'સપ્ટેમ્બર', 'ઓક્ટોબર', 'નવેમ્બર', 'ડિસેમ્બર'],
};

const MS_PER_DAY = 86400000;

function daysInMonthUTC(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatYMDUTC(year, month, day) {
  return (
    String(year).padStart(4, '0') +
    '-' +
    String(month).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0')
  );
}

export function isValidYMD(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return false;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonthUTC(y, m);
}

export function addDaysYMD(ymd, deltaDays) {
  if (!isValidYMD(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * MS_PER_DAY);
  return formatYMDUTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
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
  return formatYMDUTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, ist.getUTCDate());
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

export function getDateHeroParts(ymd, { language = 'en' } = {}) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return { dayNum: '', monthFull: '', weekdayFull: '', yearStr: '' };
  }
  const daysFull = getStrings(language).daysFull;
  const monthsFull = MONTHS_FULL_BY_LANG[language] || MONTHS_FULL_BY_LANG.en;
  const [yStr, mStr, dStr] = ymd.split('-');
  const monthIndex = Number(mStr) - 1;
  const utc = new Date(Date.UTC(Number(yStr), monthIndex, Number(dStr)));
  return {
    dayNum: String(Number(dStr)),
    monthFull: monthsFull[monthIndex] || mStr,
    weekdayFull: daysFull[utc.getUTCDay()] || '',
    yearStr: yStr,
  };
}

/**
 * Computes pure display date range { label, cycleDays, cycleStart, cycleEnd } for Add/Edit preview.
 */
export function previewCycleDetails(cycleStartDay, refYmd, language = 'en') {
  const dayInt = Number(cycleStartDay);
  if (!Number.isInteger(dayInt) || dayInt < 1 || dayInt > 31) return null;
  const base = isValidYMD(refYmd) ? refYmd : getTodayKolkataLocal();
  const [y, m] = base.split('-').map(Number);

  const clampedStartForAnchor = (ay, am) =>
    formatYMDUTC(ay, am, Math.min(dayInt, daysInMonthUTC(ay, am)));

  const thisStart = clampedStartForAnchor(y, m);
  let anchorYear = y;
  let anchorMonth = m;
  if (base < thisStart) {
    anchorYear = m === 1 ? y - 1 : y;
    anchorMonth = m === 1 ? 12 : m - 1;
  }

  const cycleStart = clampedStartForAnchor(anchorYear, anchorMonth);
  const nextYear = anchorMonth === 12 ? anchorYear + 1 : anchorYear;
  const nextMonth = anchorMonth === 12 ? 1 : anchorMonth + 1;
  const nextCycleStart = clampedStartForAnchor(nextYear, nextMonth);
  const cycleEnd = addDaysYMD(nextCycleStart, -1);

  const startMs = Date.UTC(
    Number(cycleStart.slice(0, 4)),
    Number(cycleStart.slice(5, 7)) - 1,
    Number(cycleStart.slice(8, 10))
  );
  const endMs = Date.UTC(
    Number(cycleEnd.slice(0, 4)),
    Number(cycleEnd.slice(5, 7)) - 1,
    Number(cycleEnd.slice(8, 10))
  );
  const cycleDays = Math.round((endMs - startMs) / MS_PER_DAY) + 1;

  const toWord = getStrings(language).common.toWord;
  const label = `${formatDateShort(cycleStart, { language })} ${toWord} ${formatDateShort(cycleEnd, { language })}`;
  return { label, cycleDays, cycleStart, cycleEnd };
}

export function isValidUsername(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 50 || /\s/.test(trimmed)) return false;
  return /[A-Z]/.test(trimmed) && /\d/.test(trimmed) && /[^A-Za-z0-9\s]/.test(trimmed);
}

export function isValidPin(raw) {
  return typeof raw === 'string' && /^\d{6}$/.test(raw.trim());
}
