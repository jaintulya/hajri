const test = require('node:test');
const assert = require('node:assert/strict');

const {
  isValidYMD,
  addDays,
  inclusiveDays,
  dayOfWeek,
  getTodayKolkata,
} = require('../lib/dates');

const {
  getCycleForDate,
  getNextCycle,
  getPreviousCycle,
  getOldestUnpaidCycle,
  calculateCycleSalary,
  validateAttendanceMark,
  validateEntryDate,
  canMarkCycleAsPaid,
} = require('../lib/salary');

test('Date helpers: UTC arithmetic, leap year validation, and Asia/Kolkata boundary', () => {
  assert.equal(isValidYMD('2028-02-29'), true);
  assert.equal(isValidYMD('2026-02-29'), false);
  assert.equal(isValidYMD('2026-04-31'), false);
  assert.equal(isValidYMD('2026-11-5'), false);

  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(inclusiveDays('2026-11-05', '2026-12-04'), 30);

  // 2026-11-29 is Sunday (0)
  assert.equal(dayOfWeek('2026-11-29'), 0);

  // 2026-11-28T18:00:00Z = 23:30 IST on 2026-11-28
  assert.equal(getTodayKolkata(new Date('2026-11-28T18:00:00Z')), '2026-11-28');
  // 2026-11-28T20:00:00Z = 01:30 IST on 2026-11-29
  assert.equal(getTodayKolkata(new Date('2026-11-28T20:00:00Z')), '2026-11-29');
});

test('Required Test A: salary 9000, cycle 2026-11-05 to 2026-12-04, 2 absent, 1 half, 1 paid_leave, advance 1000 = 7250', () => {
  const worker = {
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-10-01',
    weeklyOff: 0,
    leftDate: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-05',
    cycleEnd: '2026-12-04',
    attendance: [
      { date: '2026-11-06', status: 'absent' },
      { date: '2026-11-07', status: 'absent' },
      { date: '2026-11-10', status: 'half' },
      { date: '2026-11-12', status: 'paid_leave' },
    ],
    entries: [{ type: 'advance', amount: 1000, date: '2026-11-15' }],
    today: '2026-12-05',
  });

  assert.equal(result.cycleDays, 30);
  assert.equal(result.employedDays, 30);
  assert.equal(result.absentCount, 2);
  assert.equal(result.halfCount, 1);
  assert.equal(result.paidLeaveCount, 1);
  assert.equal(result.unpaidDays, 2.5);
  assert.equal(result.earnedSalary, 8250);
  assert.equal(result.advancesTotal, 1000);
  assert.equal(result.payable, 7250);
  assert.equal(result.paymentAmount, 7250);
  assert.equal(result.displayLabel, 'Salary to pay');
});

test('Required Test B: salary 9000, cycle 2026-11-05 to 2026-12-04, startDate 2026-11-20, nothing marked = 4500', () => {
  const worker = {
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-11-20',
    weeklyOff: null,
    leftDate: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-05',
    cycleEnd: '2026-12-04',
    attendance: [],
    entries: [],
    today: '2026-12-05',
  });

  assert.equal(result.cycleDays, 30);
  assert.equal(result.employedStart, '2026-11-20');
  assert.equal(result.employedEnd, '2026-12-04');
  assert.equal(result.employedDays, 15);
  assert.equal(result.notEmployedDays, 15);
  assert.equal(result.unpaidDays, 0);
  assert.equal(result.payable, 4500);
});

test('Required Test C: salary 12000, cycle 2026-12-01 to 2026-12-31, 1 absent = 11613 (round once)', () => {
  const worker = {
    monthlySalary: 12000,
    cycleStartDay: 1,
    startDate: '2026-01-01',
    weeklyOff: null,
    leftDate: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-12-01',
    cycleEnd: '2026-12-31',
    attendance: [{ date: '2026-12-10', status: 'absent' }],
    entries: [],
    today: '2027-01-01',
  });

  assert.equal(result.cycleDays, 31);
  assert.equal(result.employedDays, 31);
  assert.equal(result.unpaidDays, 1);
  assert.equal(result.payable, 11613);
});

test('Required Test D: cycleStartDay 31 across January, February 2027 (28 days), and March', () => {
  const janCycle = getCycleForDate('2027-01-31', 31);
  assert.equal(janCycle.cycleStart, '2027-01-31');
  assert.equal(janCycle.cycleEnd, '2027-02-27');
  assert.equal(janCycle.cycleDays, 28);

  const febCycle = getNextCycle(janCycle.cycleStart, 31);
  assert.equal(febCycle.cycleStart, '2027-02-28');
  assert.equal(febCycle.cycleEnd, '2027-03-30');
  assert.equal(febCycle.cycleDays, 31);

  assert.deepEqual(getCycleForDate('2027-02-27', 31), janCycle);
  assert.deepEqual(getCycleForDate('2027-02-28', 31), febCycle);
  assert.deepEqual(getPreviousCycle(febCycle.cycleStart, 31), janCycle);
});

test('leftDate mid-cycle: caps employedDays, ignores out-of-range marks, includes entries in cycle', () => {
  const worker = {
    monthlySalary: 9000,
    cycleStartDay: 1,
    startDate: '2026-01-01',
    weeklyOff: 0,
    leftDate: '2026-11-15',
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-01',
    cycleEnd: '2026-11-30',
    attendance: [
      { date: '2026-11-10', status: 'absent' },
      // Should be ignored because it is after leftDate
      { date: '2026-11-20', status: 'absent' },
    ],
    entries: [
      { type: 'extra', amount: 500, date: '2026-11-12' },
      { type: 'advance', amount: 200, date: '2026-11-05' },
      // Entry outside cycle should be ignored
      { type: 'advance', amount: 999, date: '2026-12-01' },
    ],
    today: '2026-11-20',
  });

  assert.equal(result.cycleDays, 30);
  assert.equal(result.employedStart, '2026-11-01');
  assert.equal(result.employedEnd, '2026-11-15');
  assert.equal(result.employedDays, 15);
  assert.equal(result.notEmployedDays, 15);
  assert.equal(result.absentCount, 1);
  // round(9000 * (15 - 1) / 30) = 4200; 4200 - 200 + 500 = 4500
  assert.equal(result.earnedSalary, 4200);
  assert.equal(result.payable, 4500);
  // Since today (Nov 20) > employedEnd (Nov 15), cycle has ended for this worker
  assert.equal(result.isCycleEnded, true);
  assert.equal(result.displayLabel, 'Salary to pay');
});

test('Negative payable: active worker carries forward to next cycle; left worker shows Worker owes', () => {
  const activeWorker = {
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-10-01',
    weeklyOff: null,
    leftDate: null,
  };

  const activeResult = calculateCycleSalary({
    worker: activeWorker,
    cycleStart: '2026-11-05',
    cycleEnd: '2026-12-04',
    attendance: [],
    entries: [
      { type: 'advance', amount: 11000, date: '2026-11-10' },
      { type: 'extra', amount: 500, date: '2026-11-15' },
    ],
    today: '2026-12-05',
  });

  assert.equal(activeResult.payable, -1500);
  assert.equal(activeResult.paymentAmount, 0);
  assert.equal(activeResult.carryForwardAmount, 1500);
  assert.equal(activeResult.carryForwardDate, '2026-12-05');
  assert.equal(activeResult.workerOwes, 0);

  const leftWorker = {
    ...activeWorker,
    leftDate: '2026-11-24',
  };

  const leftResult = calculateCycleSalary({
    worker: leftWorker,
    cycleStart: '2026-11-05',
    cycleEnd: '2026-12-04',
    attendance: [],
    entries: [{ type: 'advance', amount: 7500, date: '2026-11-10' }],
    today: '2026-12-05',
  });

  // employedDays = Nov 5..Nov 24 = 20 days; earned = 9000 * 20 / 30 = 6000; payable = -1500
  assert.equal(leftResult.employedDays, 20);
  assert.equal(leftResult.earnedSalary, 6000);
  assert.equal(leftResult.payable, -1500);
  assert.equal(leftResult.paymentAmount, 0);
  assert.equal(leftResult.carryForwardAmount, 0);
  assert.equal(leftResult.carryForwardDate, null);
  assert.equal(leftResult.workerOwes, 1500);
});

test('Leap year February 2028 cycles and salary calculation', () => {
  const feb1 = getCycleForDate('2028-02-15', 1);
  assert.equal(feb1.cycleStart, '2028-02-01');
  assert.equal(feb1.cycleEnd, '2028-02-29');
  assert.equal(feb1.cycleDays, 29);

  const jan31 = getCycleForDate('2028-01-31', 31);
  assert.equal(jan31.cycleStart, '2028-01-31');
  assert.equal(jan31.cycleEnd, '2028-02-28');
  assert.equal(jan31.cycleDays, 29);

  const feb29From31 = getNextCycle(jan31.cycleStart, 31);
  assert.equal(feb29From31.cycleStart, '2028-02-29');
  assert.equal(feb29From31.cycleEnd, '2028-03-30');
  assert.equal(feb29From31.cycleDays, 31);

  const feb29From29 = getCycleForDate('2028-02-29', 29);
  assert.equal(feb29From29.cycleStart, '2028-02-29');
  assert.equal(feb29From29.cycleEnd, '2028-03-28');
  assert.equal(feb29From29.cycleDays, 29);

  const salaryInLeapFeb = calculateCycleSalary({
    worker: {
      monthlySalary: 10000,
      cycleStartDay: 1,
      startDate: '2028-01-01',
      weeklyOff: null,
      leftDate: null,
    },
    cycleStart: '2028-02-01',
    cycleEnd: '2028-02-29',
    attendance: [{ date: '2028-02-10', status: 'absent' }],
    entries: [],
    today: '2028-03-01',
  });

  // round(10000 * 28 / 29) = round(9655.1724...) = 9655
  assert.equal(salaryInLeapFeb.payable, 9655);
});

test('Running vs ended cycle label, unmarked days count (skipping weekly off), and non-deductible statuses', () => {
  const worker = {
    monthlySalary: 10000,
    cycleStartDay: 1,
    startDate: '2026-11-01',
    weeklyOff: 0, // Sunday
    leftDate: null,
  };

  // Nov 1 (Sun), Nov 2 (Mon), Nov 3 (Tue), Nov 4 (Wed), Nov 5 (Thu)
  const running = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-01',
    cycleEnd: '2026-11-30',
    attendance: [
      { date: '2026-11-02', status: 'present' },
      { date: '2026-11-03', status: 'holiday' },
      { date: '2026-11-04', status: 'half' },
    ],
    entries: [],
    today: '2026-11-05',
  });

  // Nov 1 is Sunday (weekly off, skipped), Nov 2-4 marked, Nov 5 unmarked => 1 unmarked day
  assert.equal(running.unmarkedDays, 1);
  assert.equal(running.remainingDays, 25);
  assert.equal(running.isCycleRunning, true);
  assert.equal(running.displayLabel, 'Expected salary');
  // round(10000 * 29.5 / 30) = round(9833.333...) = 9833
  assert.equal(running.payable, 9833);
});

test('Oldest unpaid cycle and mark-as-paid eligibility (Rule 9)', () => {
  const worker = {
    monthlySalary: 8000,
    cycleStartDay: 5,
    startDate: '2026-10-12',
    leftDate: null,
  };

  const firstUnpaid = getOldestUnpaidCycle({
    startDate: worker.startDate,
    leftDate: worker.leftDate,
    cycleStartDay: worker.cycleStartDay,
    paidCycleStarts: [],
  });
  assert.equal(firstUnpaid.cycleStart, '2026-10-05');
  assert.equal(firstUnpaid.cycleEnd, '2026-11-04');

  const secondUnpaid = getOldestUnpaidCycle({
    startDate: worker.startDate,
    leftDate: worker.leftDate,
    cycleStartDay: worker.cycleStartDay,
    paidCycleStarts: ['2026-10-05'],
  });
  assert.equal(secondUnpaid.cycleStart, '2026-11-05');

  // Trying to pay second cycle while first is unpaid fails
  assert.equal(
    canMarkCycleAsPaid({
      worker,
      cycleStart: '2026-11-05',
      cycleEnd: '2026-12-04',
      oldestUnpaidCycleStart: '2026-10-05',
      today: '2026-12-05',
    }).ok,
    false
  );

  // Trying to pay before last employed day fails
  assert.equal(
    canMarkCycleAsPaid({
      worker,
      cycleStart: '2026-10-05',
      cycleEnd: '2026-11-04',
      oldestUnpaidCycleStart: '2026-10-05',
      today: '2026-11-03',
    }).ok,
    false
  );

  // Allowed ON the last employed day
  assert.equal(
    canMarkCycleAsPaid({
      worker,
      cycleStart: '2026-10-05',
      cycleEnd: '2026-11-04',
      oldestUnpaidCycleStart: '2026-10-05',
      today: '2026-11-04',
    }).ok,
    true
  );

  // Worker with leftDate returns null once all employed cycles are paid
  assert.equal(
    getOldestUnpaidCycle({
      startDate: '2026-10-12',
      leftDate: '2026-10-28',
      cycleStartDay: 5,
      paidCycleStarts: ['2026-10-05'],
    }),
    null
  );
});

test('Attendance and entry date rules (Rule 13)', () => {
  const worker = {
    startDate: '2026-11-10',
    leftDate: '2026-11-25',
  };
  const today = '2026-11-20';

  assert.equal(validateAttendanceMark({ date: '2026-11-09', status: 'present', worker, today }).ok, false);
  assert.equal(validateAttendanceMark({ date: '2026-11-26', status: 'paid_leave', worker, today }).ok, false);
  assert.equal(validateAttendanceMark({ date: '2026-11-21', status: 'present', worker, today }).ok, false);
  assert.equal(validateAttendanceMark({ date: '2026-11-21', status: 'half', worker, today }).ok, false);
  assert.equal(validateAttendanceMark({ date: '2026-11-21', status: 'absent', worker, today }).ok, false);
  assert.equal(validateAttendanceMark({ date: '2026-11-21', status: 'paid_leave', worker, today }).ok, true);
  assert.equal(validateAttendanceMark({ date: '2026-11-25', status: 'holiday', worker, today }).ok, true);
  assert.equal(validateAttendanceMark({ date: '2026-11-20', status: 'present', worker, today }).ok, true);

  assert.equal(validateEntryDate({ date: '2026-11-09', worker }).ok, false);
  assert.equal(validateEntryDate({ date: '2026-11-26', worker }).ok, false);
  assert.equal(validateEntryDate({ date: '2026-11-15', worker }).ok, true);
});
