const test = require('node:test');
const assert = require('node:assert/strict');
const {
  addDays,
  inclusiveDays,
  isValidYMD,
  getTodayKolkata,
} = require('../lib/dates');
const {
  getCycleForDate,
  getCycleForAnchor,
  getNextCycle,
  getPreviousCycle,
  getOldestUnpaidCycle,
  calculateCycleSalary,
  validateAttendanceMark,
  validateEntryDate,
  canMarkCycleAsPaid,
} = require('../lib/salary');

test('Required Case A: 9000 over Nov 5..Dec 4 with 2 absent, 1 half, 1 paid_leave, 1000 advance = 7250', () => {
  const worker = {
    startDate: '2026-11-05',
    cycleStartDay: 5,
    monthlySalary: 9000,
    weeklyOff: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-05',
    attendance: [
      { date: '2026-11-10', status: 'absent' },
      { date: '2026-11-11', status: 'absent' },
      { date: '2026-11-15', status: 'half' },
      { date: '2026-11-20', status: 'paid_leave' },
    ],
    entries: [{ type: 'advance', amount: 1000, date: '2026-11-18' }],
    today: '2026-12-05',
  });

  assert.equal(result.cycleStart, '2026-11-05');
  assert.equal(result.cycleEnd, '2026-12-04');
  assert.equal(result.cycleDays, 30);
  assert.equal(result.employedDays, 30);
  assert.equal(result.unpaidDays, 2.5);
  assert.equal(result.paidDays, 27.5);
  assert.equal(result.earnedSalary, 8250);
  assert.equal(result.payable, 7250);
  assert.equal(result.paymentAmount, 7250);
  assert.equal(result.displayLabel, 'Salary to pay');
});

test('Required Case B: 9000 over Nov 5..Dec 4 with startDate 2026-11-20 and nothing marked = 4500', () => {
  const worker = {
    startDate: '2026-11-20',
    cycleStartDay: 5,
    monthlySalary: 9000,
    weeklyOff: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-05',
    attendance: [],
    entries: [],
    today: '2026-12-05',
  });

  assert.equal(result.cycleDays, 30);
  assert.equal(result.employedStart, '2026-11-20');
  assert.equal(result.employedEnd, '2026-12-04');
  assert.equal(result.employedDays, 15);
  assert.equal(result.notEmployedDays, 15);
  assert.equal(result.payable, 4500);
});

test('Required Case C: 12000 over Dec 1..Dec 31 with 1 absent = 11613 (round once)', () => {
  const worker = {
    startDate: '2026-12-01',
    cycleStartDay: 1,
    monthlySalary: 12000,
    weeklyOff: 0,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-12-01',
    attendance: [{ date: '2026-12-10', status: 'absent' }],
    entries: [],
    today: '2027-01-01',
  });

  assert.equal(result.cycleDays, 31);
  assert.equal(result.paidDays, 30);
  assert.equal(result.earnedSalary, 11613);
  assert.equal(result.payable, 11613);
});

test('Required Case D: cycleStartDay 31 in non-leap 2027 clamps Jan 31..Feb 27 (28d) then Feb 28..Mar 30', () => {
  const c1 = getCycleForDate('2027-01-31', 31);
  assert.equal(c1.cycleStart, '2027-01-31');
  assert.equal(c1.cycleEnd, '2027-02-27');
  assert.equal(c1.nextCycleStart, '2027-02-28');
  assert.equal(c1.cycleDays, 28);

  const c2 = getNextCycle(c1.cycleStart, 31);
  assert.equal(c2.cycleStart, '2027-02-28');
  assert.equal(c2.cycleEnd, '2027-03-30');
  assert.equal(c2.nextCycleStart, '2027-03-31');
  assert.equal(c2.cycleDays, 31);

  const back = getPreviousCycle(c2.cycleStart, 31);
  assert.equal(back.cycleStart, '2027-01-31');
});

test('Leap year February 2028 handling (cycleStartDay 31, 29, and 1)', () => {
  const leapJan = getCycleForAnchor(2028, 1, 31);
  assert.equal(leapJan.cycleStart, '2028-01-31');
  assert.equal(leapJan.cycleEnd, '2028-02-28');
  assert.equal(leapJan.nextCycleStart, '2028-02-29');
  assert.equal(leapJan.cycleDays, 29);

  const leapFeb = getCycleForAnchor(2028, 2, 31);
  assert.equal(leapFeb.cycleStart, '2028-02-29');
  assert.equal(leapFeb.cycleEnd, '2028-03-30');
  assert.equal(leapFeb.cycleDays, 31);

  const leapFullMonth = getCycleForAnchor(2028, 2, 1);
  assert.equal(leapFullMonth.cycleStart, '2028-02-01');
  assert.equal(leapFullMonth.cycleEnd, '2028-02-29');
  assert.equal(leapFullMonth.cycleDays, 29);

  assert.equal(isValidYMD('2028-02-29'), true);
  assert.equal(isValidYMD('2027-02-29'), false);
});

test('Mid-cycle leftDate prorates employed days and scopes entries/attendance correctly', () => {
  const worker = {
    startDate: '2026-11-01',
    leftDate: '2026-11-10',
    cycleStartDay: 1,
    monthlySalary: 15000,
    weeklyOff: null,
  };

  const result = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-01',
    attendance: [
      { date: '2026-11-05', status: 'absent' },
      { date: '2026-11-06', status: 'holiday' },
      { date: '2026-11-15', status: 'absent' }, // after leftDate -> ignored
    ],
    entries: [
      { type: 'extra', amount: 500, date: '2026-11-09' },
      { type: 'advance', amount: 1000, date: '2026-10-31' }, // outside cycle -> ignored
    ],
    today: '2026-11-12',
  });

  // Employed Nov 1..10 = 10 days; 1 absent -> 9 paid days out of 30 => 4500 + 500 extra = 5000
  assert.equal(result.employedDays, 10);
  assert.equal(result.notEmployedDays, 20);
  assert.equal(result.absentCount, 1);
  assert.equal(result.paidDays, 9);
  assert.equal(result.earnedSalary, 4500);
  assert.equal(result.extrasTotal, 500);
  assert.equal(result.advancesTotal, 0);
  assert.equal(result.payable, 5000);
  assert.equal(result.isCycleEnded, true);
  assert.equal(result.displayLabel, 'Salary to pay');
});

test('Negative payable: carryForward for active worker vs workerOwes when left', () => {
  const activeWorker = {
    startDate: '2026-11-01',
    cycleStartDay: 1,
    monthlySalary: 9000,
    weeklyOff: null,
  };

  const resActive = calculateCycleSalary({
    worker: activeWorker,
    cycleStart: '2026-11-01',
    attendance: [{ date: '2026-11-02', status: 'absent' }],
    entries: [{ type: 'advance', amount: 10000, date: '2026-11-05' }],
    today: '2026-12-02',
  });
  // Earned = 9000 * 29 / 30 = 8700; payable = -1300
  assert.equal(resActive.payable, -1300);
  assert.equal(resActive.paymentAmount, 0);
  assert.equal(resActive.carryForwardAmount, 1300);
  assert.equal(resActive.carryForwardDate, '2026-12-01');
  assert.equal(resActive.workerOwes, 0);

  const leftWorker = { ...activeWorker, leftDate: '2026-11-15' };
  const resLeft = calculateCycleSalary({
    worker: leftWorker,
    cycleStart: '2026-11-01',
    attendance: [],
    entries: [{ type: 'advance', amount: 6000, date: '2026-11-05' }],
    today: '2026-11-20',
  });
  // Earned = 9000 * 15 / 30 = 4500; payable = -1500
  assert.equal(resLeft.payable, -1500);
  assert.equal(resLeft.paymentAmount, 0);
  assert.equal(resLeft.carryForwardAmount, 0);
  assert.equal(resLeft.carryForwardDate, null);
  assert.equal(resLeft.workerOwes, 1500);
});

test('Rules 5, 7, 8, 9, and 13: running labels, unmarkedDays, oldest-unpaid gating, and date rules', () => {
  const worker = {
    startDate: '2026-11-01',
    cycleStartDay: 1,
    monthlySalary: 9000,
    weeklyOff: 0, // Sunday
  };

  const running = calculateCycleSalary({
    worker,
    cycleStart: '2026-11-01',
    attendance: [
      { date: '2026-11-02', status: 'present' },
      { date: '2026-11-03', status: 'holiday' },
      { date: '2026-11-04', status: 'paid_leave' },
    ],
    entries: [],
    today: '2026-11-05',
  });
  // Nov 1 is Sunday (weeklyOff), Nov 2/3/4 marked, Nov 5 unmarked => unmarkedDays = 1
  assert.equal(running.unmarkedDays, 1);
  assert.equal(running.isCycleRunning, true);
  assert.equal(running.displayLabel, 'Expected salary');
  assert.equal(running.daysToDate, 5);
  assert.equal(running.paidDaysToDate, 5);
  assert.equal(running.earnedToDate, 1500);
  assert.equal(running.payable, 9000);

  // Mark-as-paid rules
  const oldest = getOldestUnpaidCycle({
    startDate: '2026-11-01',
    cycleStartDay: 1,
    paidCycleStarts: [],
  });
  assert.equal(oldest.cycleStart, '2026-11-01');

  assert.equal(
    canMarkCycleAsPaid({
      worker,
      cycleStart: '2026-11-01',
      cycleEnd: '2026-11-30',
      oldestUnpaidCycleStart: '2026-11-01',
      today: '2026-11-29',
    }).ok,
    false
  );
  assert.equal(
    canMarkCycleAsPaid({
      worker,
      cycleStart: '2026-11-01',
      cycleEnd: '2026-11-30',
      oldestUnpaidCycleStart: '2026-11-01',
      today: '2026-11-30',
    }).ok,
    true
  );

  // Rule 13 validations
  assert.equal(
    validateAttendanceMark({ date: '2026-11-10', status: 'present', worker, today: '2026-11-05' }).ok,
    false
  );
  assert.equal(
    validateAttendanceMark({ date: '2026-11-10', status: 'paid_leave', worker, today: '2026-11-05' }).ok,
    true
  );
  assert.equal(
    validateAttendanceMark({ date: '2026-11-10', status: 'holiday', worker, today: '2026-11-05' }).ok,
    true
  );
  assert.equal(
    validateAttendanceMark({ date: '2026-10-31', status: 'present', worker, today: '2026-11-05' }).ok,
    false
  );
  assert.equal(
    validateEntryDate({ date: '2026-10-31', worker }).ok,
    false
  );
});

test('UTC date arithmetic and Asia/Kolkata today resolution avoid local DST/offset drift', () => {
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(inclusiveDays('2026-11-05', '2026-12-04'), 30);
  // 2026-11-30T20:00:00Z is already 2026-12-01 01:30 AM in Asia/Kolkata
  assert.equal(getTodayKolkata(new Date('2026-11-30T20:00:00Z')), '2026-12-01');
});

test('Multi-day weeklyOffDays excludes all chosen weekdays from weeklyOffDays count and unmarkedDays', () => {
  const twoOffWorker = {
    startDate: '2026-11-01',
    cycleStartDay: 1,
    monthlySalary: 9000,
    weeklyOffDays: [0, 6], // Sunday + Saturday
  };
  const summary = calculateCycleSalary({
    worker: twoOffWorker,
    cycleStart: '2026-11-01',
    attendance: [],
    entries: [],
    today: '2026-11-08',
  });
  // Nov 1 (Sun), Nov 7 (Sat), Nov 8 (Sun) = 3 weekly off days out of Nov 1..8 (8 days) -> 5 unmarked days
  assert.equal(summary.unmarkedDays, 5);
  assert.equal(summary.weeklyOffDays, 9); // Nov 2026 has 5 Sundays + 4 Saturdays = 9
});
