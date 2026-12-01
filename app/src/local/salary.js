import {
  daysInMonth,
  formatYMD,
  parseYMD,
  isValidYMD,
  addDays,
  inclusiveDays,
  dayOfWeek,
  eachDateInRange,
  minDate,
  maxDate,
  getTodayKolkata,
} from './dates';

export const ATTENDANCE_STATUSES = ['present', 'half', 'absent', 'paid_leave', 'holiday'];
export const ENTRY_TYPES = ['advance', 'extra'];
export const PAYMENT_METHODS = ['cash', 'upi', 'bank'];

function assertValidCycleStartDay(cycleStartDay) {
  if (!Number.isInteger(cycleStartDay) || cycleStartDay < 1 || cycleStartDay > 31) {
    throw new Error(`Invalid cycleStartDay: ${cycleStartDay}. Must be an integer between 1 and 31.`);
  }
}

function stepAnchorMonth(year, month, deltaMonths) {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function getCycleStartForAnchor(year, month, cycleStartDay) {
  assertValidCycleStartDay(cycleStartDay);
  const clampedDay = Math.min(cycleStartDay, daysInMonth(year, month));
  return formatYMD(year, month, clampedDay);
}

export function getCycleForAnchor(year, month, cycleStartDay) {
  const cycleStart = getCycleStartForAnchor(year, month, cycleStartDay);
  const nextAnchor = stepAnchorMonth(year, month, 1);
  const nextCycleStart = getCycleStartForAnchor(nextAnchor.year, nextAnchor.month, cycleStartDay);
  const cycleEnd = addDays(nextCycleStart, -1);
  const cycleDays = inclusiveDays(cycleStart, cycleEnd);
  return { cycleStart, cycleEnd, nextCycleStart, cycleDays };
}

export function getCycleForDate(dateStr, cycleStartDay) {
  const parsed = parseYMD(dateStr);
  if (!parsed) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  assertValidCycleStartDay(cycleStartDay);

  const thisMonthStart = getCycleStartForAnchor(parsed.year, parsed.month, cycleStartDay);
  if (dateStr >= thisMonthStart) {
    return getCycleForAnchor(parsed.year, parsed.month, cycleStartDay);
  }
  const prevAnchor = stepAnchorMonth(parsed.year, parsed.month, -1);
  return getCycleForAnchor(prevAnchor.year, prevAnchor.month, cycleStartDay);
}

export function getNextCycle(cycleStart, cycleStartDay) {
  const parsed = parseYMD(cycleStart);
  if (!parsed) {
    throw new Error(`Invalid cycleStart: ${cycleStart}`);
  }
  const nextAnchor = stepAnchorMonth(parsed.year, parsed.month, 1);
  return getCycleForAnchor(nextAnchor.year, nextAnchor.month, cycleStartDay);
}

export function getPreviousCycle(cycleStart, cycleStartDay) {
  const parsed = parseYMD(cycleStart);
  if (!parsed) {
    throw new Error(`Invalid cycleStart: ${cycleStart}`);
  }
  const prevAnchor = stepAnchorMonth(parsed.year, parsed.month, -1);
  return getCycleForAnchor(prevAnchor.year, prevAnchor.month, cycleStartDay);
}

export function getEmployedRange({ cycleStart, cycleEnd, startDate, leftDate = null }) {
  if (!isValidYMD(cycleStart) || !isValidYMD(cycleEnd) || !isValidYMD(startDate)) {
    throw new Error('Invalid date provided to getEmployedRange.');
  }
  if (leftDate !== null && leftDate !== undefined && !isValidYMD(leftDate)) {
    throw new Error(`Invalid leftDate: ${leftDate}`);
  }

  const employedStart = maxDate(cycleStart, startDate);
  const employedEnd = leftDate ? minDate(cycleEnd, leftDate) : cycleEnd;

  if (employedStart > employedEnd) {
    return { employedStart: null, employedEnd: null, employedDays: 0 };
  }
  return {
    employedStart,
    employedEnd,
    employedDays: inclusiveDays(employedStart, employedEnd),
  };
}

export function getOldestUnpaidCycle({
  startDate,
  leftDate = null,
  cycleStartDay,
  paidCycleStarts = [],
}) {
  const paidSet = paidCycleStarts instanceof Set ? paidCycleStarts : new Set(paidCycleStarts);
  let cycle = getCycleForDate(startDate, cycleStartDay);
  const MAX_CYCLES = 1200;

  for (let i = 0; i < MAX_CYCLES; i += 1) {
    if (leftDate && cycle.cycleStart > leftDate) {
      return null;
    }
    if (!paidSet.has(cycle.cycleStart)) {
      return cycle;
    }
    cycle = getNextCycle(cycle.cycleStart, cycleStartDay);
  }
  throw new Error('Exceeded maximum cycle scan limit.');
}

function buildAttendanceWindowStats(attendance, startDate, endDate) {
  const attendanceMap = new Map();
  if (startDate && endDate && startDate <= endDate) {
    for (const record of attendance) {
      if (
        record &&
        isValidYMD(record.date) &&
        record.date >= startDate &&
        record.date <= endDate &&
        ATTENDANCE_STATUSES.includes(record.status)
      ) {
        attendanceMap.set(record.date, record.status);
      }
    }
  }

  let presentCount = 0;
  let halfCount = 0;
  let absentCount = 0;
  let paidLeaveCount = 0;
  let holidayCount = 0;

  for (const status of attendanceMap.values()) {
    if (status === 'present') presentCount += 1;
    else if (status === 'half') halfCount += 1;
    else if (status === 'absent') absentCount += 1;
    else if (status === 'paid_leave') paidLeaveCount += 1;
    else if (status === 'holiday') holidayCount += 1;
  }

  return {
    attendanceMap,
    presentCount,
    halfCount,
    absentCount,
    paidLeaveCount,
    holidayCount,
  };
}

export function calculateEarnedToDate({
  worker,
  cycleStart,
  cycleEnd = null,
  attendance = [],
  today = getTodayKolkata(),
}) {
  if (!worker || !isValidYMD(worker.startDate)) {
    return { daysToDate: 0, paidDaysToDate: 0, earnedToDate: 0 };
  }
  const cycle = cycleEnd
    ? {
        cycleStart,
        cycleEnd,
        cycleDays: inclusiveDays(cycleStart, cycleEnd),
      }
    : getCycleForDate(cycleStart, worker.cycleStartDay);

  const employed = getEmployedRange({
    cycleStart: cycle.cycleStart,
    cycleEnd: cycle.cycleEnd,
    startDate: worker.startDate,
    leftDate: worker.leftDate || null,
  });
  if (employed.employedDays === 0 || today < employed.employedStart) {
    return { daysToDate: 0, paidDaysToDate: 0, earnedToDate: 0 };
  }

  const endSoFar = minDate(employed.employedEnd, today);
  const daysToDate = inclusiveDays(employed.employedStart, endSoFar);
  const stats = buildAttendanceWindowStats(attendance, employed.employedStart, endSoFar);
  const unpaidToDate = stats.absentCount + 0.5 * stats.halfCount;
  const paidDaysToDate = Math.max(0, daysToDate - unpaidToDate);
  const earnedToDate = Math.round((worker.monthlySalary * paidDaysToDate) / cycle.cycleDays);

  return { daysToDate, paidDaysToDate, earnedToDate };
}

export function calculateCycleSalary({
  worker,
  cycleStart,
  cycleEnd = null,
  attendance = [],
  entries = [],
  today = getTodayKolkata(),
}) {
  if (!worker || !isValidYMD(worker.startDate)) {
    throw new Error('Worker with valid startDate is required.');
  }
  if (!Number.isInteger(worker.monthlySalary) || worker.monthlySalary <= 0) {
    throw new Error('Worker monthlySalary must be a whole rupee amount above 0.');
  }
  assertValidCycleStartDay(worker.cycleStartDay);

  const cycle = cycleEnd
    ? {
        cycleStart,
        cycleEnd,
        nextCycleStart: addDays(cycleEnd, 1),
        cycleDays: inclusiveDays(cycleStart, cycleEnd),
      }
    : getCycleForDate(cycleStart, worker.cycleStartDay);

  const leftDate = worker.leftDate || null;
  const weeklyOff =
    worker.weeklyOff === 0 || (Number.isInteger(worker.weeklyOff) && worker.weeklyOff >= 0 && worker.weeklyOff <= 6)
      ? worker.weeklyOff
      : null;

  const employed = getEmployedRange({
    cycleStart: cycle.cycleStart,
    cycleEnd: cycle.cycleEnd,
    startDate: worker.startDate,
    leftDate,
  });

  const notEmployedDays = cycle.cycleDays - employed.employedDays;

  const {
    attendanceMap,
    presentCount,
    halfCount,
    absentCount,
    paidLeaveCount,
    holidayCount,
  } =
    employed.employedDays > 0
      ? buildAttendanceWindowStats(attendance, employed.employedStart, employed.employedEnd)
      : {
          attendanceMap: new Map(),
          presentCount: 0,
          halfCount: 0,
          absentCount: 0,
          paidLeaveCount: 0,
          holidayCount: 0,
        };

  let weeklyOffDays = 0;
  let unmarkedDays = 0;
  let remainingDays = 0;

  if (employed.employedDays > 0) {
    if (weeklyOff !== null) {
      for (const d of eachDateInRange(employed.employedStart, employed.employedEnd)) {
        if (dayOfWeek(d) === weeklyOff) {
          weeklyOffDays += 1;
        }
      }
    }

    const checkEnd = minDate(employed.employedEnd, today);
    if (checkEnd >= employed.employedStart) {
      for (const d of eachDateInRange(employed.employedStart, checkEnd)) {
        if (!attendanceMap.has(d) && (weeklyOff === null || dayOfWeek(d) !== weeklyOff)) {
          unmarkedDays += 1;
        }
      }
    }

    if (today < employed.employedStart) {
      remainingDays = employed.employedDays;
    } else if (today < employed.employedEnd) {
      remainingDays = inclusiveDays(addDays(today, 1), employed.employedEnd);
    }
  }

  const unpaidDays = absentCount + 0.5 * halfCount;
  const paidDays = employed.employedDays - unpaidDays;
  const earnedSalary =
    employed.employedDays > 0
      ? Math.round((worker.monthlySalary * paidDays) / cycle.cycleDays)
      : 0;

  let advancesTotal = 0;
  let extrasTotal = 0;
  for (const entry of entries) {
    if (
      entry &&
      isValidYMD(entry.date) &&
      entry.date >= cycle.cycleStart &&
      entry.date <= cycle.cycleEnd
    ) {
      if (entry.type === 'advance') {
        advancesTotal += entry.amount;
      } else if (entry.type === 'extra') {
        extrasTotal += entry.amount;
      }
    }
  }

  const payable = earnedSalary - advancesTotal + extrasTotal;

  const hasLeftInOrBeforeCycle = Boolean(leftDate && leftDate <= cycle.cycleEnd);
  let paymentAmount = payable;
  let carryForwardAmount = 0;
  let carryForwardDate = null;
  let workerOwes = 0;

  if (payable < 0) {
    paymentAmount = 0;
    if (hasLeftInOrBeforeCycle) {
      workerOwes = Math.abs(payable);
    } else {
      carryForwardAmount = Math.abs(payable);
      carryForwardDate = cycle.nextCycleStart;
    }
  }

  const isCycleEnded =
    employed.employedDays > 0 ? today > employed.employedEnd : today > cycle.cycleEnd;
  const isCycleRunning = !isCycleEnded;
  const displayLabel = isCycleEnded ? 'Salary to pay' : 'Expected salary';

  return {
    cycleStart: cycle.cycleStart,
    cycleEnd: cycle.cycleEnd,
    nextCycleStart: cycle.nextCycleStart,
    cycleDays: cycle.cycleDays,
    employedStart: employed.employedStart,
    employedEnd: employed.employedEnd,
    employedDays: employed.employedDays,
    notEmployedDays,
    weeklyOffDays,
    presentCount,
    halfCount,
    absentCount,
    paidLeaveCount,
    holidayCount,
    markedDays: attendanceMap.size,
    unmarkedDays,
    remainingDays,
    unpaidDays,
    paidDays,
    monthlySalary: worker.monthlySalary,
    dailyRate: Number((worker.monthlySalary / cycle.cycleDays).toFixed(2)),
    earnedSalary,
    advancesTotal,
    extrasTotal,
    payable,
    paymentAmount,
    carryForwardAmount,
    carryForwardDate,
    workerOwes,
    isCycleEnded,
    isCycleRunning,
    displayLabel,
  };
}

export function validateAttendanceMark({ date, status, worker, today = getTodayKolkata() }) {
  if (!isValidYMD(date)) {
    return { ok: false, message: 'Date must be a valid YYYY-MM-DD date.' };
  }
  if (!ATTENDANCE_STATUSES.includes(status)) {
    return { ok: false, message: 'Invalid attendance status.' };
  }
  if (!worker || !isValidYMD(worker.startDate)) {
    return { ok: false, message: 'Worker start date is invalid.' };
  }
  if (date < worker.startDate) {
    return { ok: false, message: 'Cannot mark attendance before the worker\'s start date.' };
  }
  if (worker.leftDate && date > worker.leftDate) {
    return { ok: false, message: 'Cannot mark attendance after the worker\'s leaving date.' };
  }
  if (date > today && (status === 'present' || status === 'half' || status === 'absent')) {
    return {
      ok: false,
      message:
        'Present, Half, and Absent cannot be marked on future dates. Only Paid leave and Holiday can be set in advance.',
    };
  }
  return { ok: true };
}

export function validateEntryDate({ date, worker }) {
  if (!isValidYMD(date)) {
    return { ok: false, message: 'Date must be a valid YYYY-MM-DD date.' };
  }
  if (date < worker.startDate) {
    return { ok: false, message: 'Entry date cannot be before the worker\'s start date.' };
  }
  if (worker.leftDate && date > worker.leftDate) {
    return { ok: false, message: 'Entry date cannot be after the worker\'s leaving date.' };
  }
  return { ok: true };
}

export function canMarkCycleAsPaid({
  worker,
  cycleStart,
  cycleEnd,
  oldestUnpaidCycleStart,
  isAlreadyPaid = false,
  today = getTodayKolkata(),
}) {
  if (isAlreadyPaid) {
    return { ok: false, message: 'This salary cycle is already marked as paid.' };
  }
  if (!oldestUnpaidCycleStart || cycleStart !== oldestUnpaidCycleStart) {
    return { ok: false, message: 'Only the oldest unpaid salary cycle can be marked as paid.' };
  }
  const employed = getEmployedRange({
    cycleStart,
    cycleEnd,
    startDate: worker.startDate,
    leftDate: worker.leftDate || null,
  });
  if (employed.employedDays === 0) {
    return { ok: false, message: 'Worker was not employed during this cycle.' };
  }
  if (today < employed.employedEnd) {
    return {
      ok: false,
      message: `This cycle can only be marked as paid on or after ${employed.employedEnd}.`,
    };
  }
  return { ok: true, lastEmployedDay: employed.employedEnd };
}
