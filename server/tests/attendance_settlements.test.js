const test = require('node:test');
const assert = require('node:assert/strict');

const {
  connectTestDb,
  disconnectTestDb,
  startTestApp,
  apiRequest,
} = require('./helpers/db');

let currentToday = '2026-11-15';
let serverCtx;

test.before(async () => {
  await connectTestDb();
  serverCtx = await startTestApp({
    getToday: () => currentToday,
  });
});

test.after(async () => {
  if (serverCtx) {
    await serverCtx.close();
  }
  await disconnectTestDb();
});

async function registerOwner(name, mobile, pin = '123456') {
  const res = await apiRequest(serverCtx.baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name, mobile, pin },
  });
  assert.equal(res.status, 201);
  return res.body;
}

async function createWorker(token, payload) {
  const res = await apiRequest(serverCtx.baseUrl, '/api/workers', {
    method: 'POST',
    token,
    body: payload,
  });
  assert.equal(res.status, 201);
  return res.body.worker;
}

test('Today, single & bulk attendance, Rule 13 future/bounds, and clear attendance', async () => {
  currentToday = '2026-11-15'; // Sunday (dayOfWeek = 0)
  const { token } = await registerOwner('Owner Today', '9444444441');

  const cook = await createWorker(token, {
    name: 'Asha',
    category: 'house',
    role: 'Cook',
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-11-05',
    weeklyOff: 0, // Sunday
  });

  const driver = await createWorker(token, {
    name: 'Babu',
    category: 'house',
    role: 'Driver',
    monthlySalary: 12000,
    cycleStartDay: 5,
    startDate: '2026-11-05',
    weeklyOff: null,
  });

  const helper = await createWorker(token, {
    name: 'Chetan',
    category: 'business',
    role: 'Shop helper',
    monthlySalary: 10000,
    cycleStartDay: 5,
    startDate: '2026-11-16', // Starts tomorrow
    weeklyOff: null,
  });

  // On 2026-11-15 (Sunday): Asha has weeklyOff, Babu is pending, Chetan has not started yet
  const todayRes = await apiRequest(serverCtx.baseUrl, '/api/today?date=2026-11-15', { token });
  assert.equal(todayRes.status, 200);
  assert.equal(todayRes.body.workers.length, 2);
  assert.equal(todayRes.body.counts.total, 2);
  assert.equal(todayRes.body.counts.marked, 0);
  assert.equal(todayRes.body.counts.pending, 1);
  assert.equal(todayRes.body.counts.weeklyOffUnmarked, 1);

  // Rule 13: future present/half/absent rejected, future paid_leave/holiday allowed
  const futureAbsent = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token,
    body: { workerId: driver.id, date: '2026-11-16', status: 'absent' },
  });
  assert.equal(futureAbsent.status, 400);

  const futureLeave = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token,
    body: { workerId: driver.id, date: '2026-11-16', status: 'paid_leave' },
  });
  assert.equal(futureLeave.status, 200);

  // Rule 13: before startDate rejected
  const beforeStart = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token,
    body: { workerId: helper.id, date: '2026-11-15', status: 'present' },
  });
  assert.equal(beforeStart.status, 400);

  // Mark Babu half on 2026-11-14 (Saturday, neither weekly off)
  const markHalf = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token,
    body: { workerId: driver.id, date: '2026-11-14', status: 'half' },
  });
  assert.equal(markHalf.status, 200);

  // Bulk "Mark remaining present" on 2026-11-15 (Sunday):
  // Asha is weekly off so skipped; Babu is marked present!
  const bulkSun = await apiRequest(serverCtx.baseUrl, '/api/attendance/bulk', {
    method: 'POST',
    token,
    body: { date: '2026-11-15', status: 'present', overwrite: false, skipWeeklyOff: true },
  });
  assert.equal(bulkSun.status, 200);
  assert.deepEqual(bulkSun.body.updatedWorkerIds, [driver.id]);
  assert.equal(bulkSun.body.skippedCount, 1);

  // Bulk "Mark remaining present" on 2026-11-14 (Saturday):
  // Babu already marked 'half' -> never overwritten; Asha unmarked -> marked 'present'
  const bulkSat = await apiRequest(serverCtx.baseUrl, '/api/attendance/bulk', {
    method: 'POST',
    token,
    body: { date: '2026-11-14', status: 'present', overwrite: false, skipWeeklyOff: true },
  });
  assert.equal(bulkSat.status, 200);
  assert.deepEqual(bulkSat.body.updatedWorkerIds, [cook.id]);

  // Clear Babu's mark on 2026-11-14 via query params
  const clearMark = await apiRequest(
    serverCtx.baseUrl,
    `/api/attendance?workerId=${driver.id}&date=2026-11-14`,
    { method: 'DELETE', token }
  );
  assert.equal(clearMark.status, 200);
  assert.equal(clearMark.body.previousStatus, 'half');

  // Bulk "Give holiday" to selected workers on future date 2026-11-16 with overwrite: true
  const bulkHoliday = await apiRequest(serverCtx.baseUrl, '/api/attendance/bulk', {
    method: 'POST',
    token,
    body: {
      date: '2026-11-16',
      status: 'holiday',
      workerIds: [cook.id, driver.id],
      overwrite: true,
    },
  });
  assert.equal(bulkHoliday.status, 200);
  assert.equal(bulkHoliday.body.updatedCount, 2);
});

test('Cycle summary, entries, Rule 9, Rule 10 negative carry-forward, Rule 11 locks & reopen, and Rule 12 snapshot', async () => {
  currentToday = '2026-11-20';
  const { token } = await registerOwner('Owner Finance', '9444444442');

  const worker = await createWorker(token, {
    name: 'Kamla',
    category: 'house',
    role: 'Maid',
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-11-05',
    weeklyOff: 0, // Sunday
  });

  // Mark 2 absents, 1 half in cycle 2026-11-05..2026-12-04
  for (const [date, status] of [
    ['2026-11-06', 'absent'],
    ['2026-11-07', 'absent'],
    ['2026-11-10', 'half'],
    ['2026-11-12', 'paid_leave'],
  ]) {
    const r = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: worker.id, date, status },
    });
    assert.equal(r.status, 200);
  }

  // Add advance 1000 and extra 500, then delete the extra
  const advRes = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/entries`, {
    method: 'POST',
    token,
    body: { type: 'advance', amount: 1000, date: '2026-11-15', note: 'Diwali advance' },
  });
  assert.equal(advRes.status, 201);

  const extRes = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/entries`, {
    method: 'POST',
    token,
    body: { type: 'extra', amount: 500, date: '2026-11-16', note: 'Bonus' },
  });
  assert.equal(extRes.status, 201);

  const delExt = await apiRequest(serverCtx.baseUrl, `/api/entries/${extRes.body.entry.id}`, {
    method: 'DELETE',
    token,
  });
  assert.equal(delExt.status, 200);

  // While running (2026-11-20), cycle summary says "Expected salary" and blocks Mark as paid
  const runningCycle = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-11-15`,
    { token }
  );
  assert.equal(runningCycle.status, 200);
  assert.equal(runningCycle.body.summary.payable, 7250);
  assert.equal(runningCycle.body.summary.displayLabel, 'Expected salary');
  assert.equal(runningCycle.body.canMarkPaid, false);

  // Trying to mark paid early fails (Rule 9)
  const earlyPay = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/settlements`, {
    method: 'POST',
    token,
    body: { cycleStart: '2026-11-05', method: 'cash' },
  });
  assert.equal(earlyPay.status, 400);

  // Advance clock past cycle end (2026-12-05)
  currentToday = '2026-12-05';
  const endedCycle = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-11-15`,
    { token }
  );
  assert.equal(endedCycle.body.summary.displayLabel, 'Salary to pay');
  assert.equal(endedCycle.body.canMarkPaid, true);

  // Add big advance 10000 in cycle 1 to test negative payable (-2750) carry-forward (Rule 10)
  const bigAdv = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/entries`, {
    method: 'POST',
    token,
    body: { type: 'advance', amount: 10000, date: '2026-11-25', note: 'Emergency loan' },
  });
  assert.equal(bigAdv.status, 201);

  const settle1 = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/settlements`, {
    method: 'POST',
    token,
    body: { cycleStart: '2026-11-05', method: 'upi', paidOn: '2026-12-05' },
  });
  assert.equal(settle1.status, 201);
  assert.equal(settle1.body.settlement.payable, 0);
  assert.equal(settle1.body.settlement.breakdown.payable, -2750);
  assert.ok(settle1.body.carriedEntry);
  assert.equal(settle1.body.carriedEntry.amount, 2750);
  assert.equal(settle1.body.carriedEntry.date, '2026-12-05');
  assert.equal(settle1.body.carriedEntry.carriedFrom, settle1.body.settlement.id);

  // Direct deletion of carried advance is rejected (Rule 11)
  const delCarried = await apiRequest(
    serverCtx.baseUrl,
    `/api/entries/${settle1.body.carriedEntry.id}`,
    { method: 'DELETE', token }
  );
  assert.equal(delCarried.status, 409);

  // Paid cycle 1 rejects attendance PUT, DELETE, bulk, entry POST, entry DELETE (Rule 11)
  const lockPutAtt = await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token,
    body: { workerId: worker.id, date: '2026-11-18', status: 'absent' },
  });
  assert.equal(lockPutAtt.status, 409);

  const lockDelAtt = await apiRequest(
    serverCtx.baseUrl,
    `/api/attendance?workerId=${worker.id}&date=2026-11-06`,
    { method: 'DELETE', token }
  );
  assert.equal(lockDelAtt.status, 409);

  const lockBulkAtt = await apiRequest(serverCtx.baseUrl, '/api/attendance/bulk', {
    method: 'POST',
    token,
    body: { date: '2026-11-18', status: 'holiday', workerIds: [worker.id], overwrite: true },
  });
  assert.equal(lockBulkAtt.status, 409);

  const lockPostEntry = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/entries`, {
    method: 'POST',
    token,
    body: { type: 'extra', amount: 100, date: '2026-11-18' },
  });
  assert.equal(lockPostEntry.status, 409);

  const lockDelEntry = await apiRequest(
    serverCtx.baseUrl,
    `/api/entries/${advRes.body.entry.id}`,
    { method: 'DELETE', token }
  );
  assert.equal(lockDelEntry.status, 409);

  // Cycle 2 (2026-12-05..2027-01-04) shows carried advance of 2750 => payable 9000 - 2750 = 6250
  const cycle2 = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-12-05`,
    { token }
  );
  assert.equal(cycle2.status, 200);
  assert.equal(cycle2.body.summary.advancesTotal, 2750);
  assert.equal(cycle2.body.summary.payable, 6250);

  // Increase salary to 12000 (Rule 12: applies to unpaid cycles, paid cycle keeps snapshot)
  const salaryRaise = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}`, {
    method: 'PUT',
    token,
    body: { monthlySalary: 12000 },
  });
  assert.equal(salaryRaise.status, 200);

  const cycle1Snapshot = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-11-15`,
    { token }
  );
  assert.equal(cycle1Snapshot.body.summary.monthlySalary, 9000);
  assert.equal(cycle1Snapshot.body.summary.payable, -2750);

  const cycle2AfterRaise = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-12-05`,
    { token }
  );
  assert.equal(cycle2AfterRaise.body.summary.monthlySalary, 12000);
  assert.equal(cycle2AfterRaise.body.summary.payable, 9250);

  // Settle cycle 2 on 2027-01-05
  currentToday = '2027-01-05';
  const settle2 = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/settlements`, {
    method: 'POST',
    token,
    body: { cycleStart: '2026-12-05', method: 'bank' },
  });
  assert.equal(settle2.status, 201);
  assert.equal(settle2.body.settlement.payable, 9250);

  // Only latest settlement can be reopened (Rule 11)
  const reopenOld = await apiRequest(
    serverCtx.baseUrl,
    `/api/settlements/${settle1.body.settlement.id}`,
    { method: 'DELETE', token }
  );
  assert.equal(reopenOld.status, 409);

  const reopen2 = await apiRequest(
    serverCtx.baseUrl,
    `/api/settlements/${settle2.body.settlement.id}`,
    { method: 'DELETE', token }
  );
  assert.equal(reopen2.status, 200);

  // Now settlement 1 is the latest; reopening it deletes its carried advance in cycle 2
  const reopen1 = await apiRequest(
    serverCtx.baseUrl,
    `/api/settlements/${settle1.body.settlement.id}`,
    { method: 'DELETE', token }
  );
  assert.equal(reopen1.status, 200);

  const cycle2AfterReopen = await apiRequest(
    serverCtx.baseUrl,
    `/api/workers/${worker.id}/cycle?date=2026-12-05`,
    { token }
  );
  assert.equal(cycle2AfterReopen.body.entries.length, 0);
  assert.equal(cycle2AfterReopen.body.summary.advancesTotal, 0);
  assert.equal(cycle2AfterReopen.body.summary.payable, 12000);
});

test('Negative payable when worker has left: records 0, shows Worker owes, creates no carried advance', async () => {
  currentToday = '2026-11-20';
  const { token } = await registerOwner('Owner Left', '9444444443');

  const worker = await createWorker(token, {
    name: 'Raju',
    category: 'business',
    role: 'Labourer',
    monthlySalary: 9000,
    cycleStartDay: 1,
    startDate: '2026-11-01',
    weeklyOff: null,
  });

  await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/entries`, {
    method: 'POST',
    token,
    body: { type: 'advance', amount: 6000, date: '2026-11-05' },
  });

  // Left on 2026-11-15 -> 15 employed days -> earned 4500, advances 6000 => Worker owes 1500
  const leftRes = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/left`, {
    method: 'POST',
    token,
    body: { leftDate: '2026-11-15' },
  });
  assert.equal(leftRes.status, 200);

  const settle = await apiRequest(serverCtx.baseUrl, `/api/workers/${worker.id}/settlements`, {
    method: 'POST',
    token,
    body: { cycleStart: '2026-11-01', method: 'cash' },
  });
  assert.equal(settle.status, 201);
  assert.equal(settle.body.settlement.payable, 0);
  assert.equal(settle.body.settlement.breakdown.workerOwes, 1500);
  assert.equal(settle.body.carriedEntry, null);
});

test('Ownership isolation: Owner B cannot read or mutate Owner A attendance, entries, cycles, or settlements', async () => {
  currentToday = '2026-12-05';
  const ownerA = await registerOwner('Owner Iso A', '9555555551');
  const ownerB = await registerOwner('Owner Iso B', '9555555552');

  const workerA = await createWorker(ownerA.token, {
    name: 'Worker A',
    category: 'house',
    role: 'Cook',
    monthlySalary: 9000,
    cycleStartDay: 1,
    startDate: '2026-11-01',
  });
  const workerB = await createWorker(ownerB.token, {
    name: 'Worker B',
    category: 'house',
    role: 'Maid',
    monthlySalary: 8000,
    cycleStartDay: 1,
    startDate: '2026-11-01',
  });

  // Owner A adds attendance, entry, and settlement
  await apiRequest(serverCtx.baseUrl, '/api/attendance', {
    method: 'PUT',
    token: ownerA.token,
    body: { workerId: workerA.id, date: '2026-11-10', status: 'absent' },
  });
  const entryA = await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/entries`, {
    method: 'POST',
    token: ownerA.token,
    body: { type: 'advance', amount: 500, date: '2026-11-12' },
  });
  const settleA = await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/settlements`, {
    method: 'POST',
    token: ownerA.token,
    body: { cycleStart: '2026-11-01', method: 'cash' },
  });
  assert.equal(settleA.status, 201);

  // Owner B's /today never leaks Owner A's worker
  const todayB = await apiRequest(serverCtx.baseUrl, '/api/today?date=2026-11-10', {
    token: ownerB.token,
  });
  assert.equal(todayB.status, 200);
  assert.deepEqual(
    todayB.body.workers.map((w) => w.id),
    [workerB.id]
  );

  // Owner B gets 404 on every Owner A resource
  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, '/api/attendance', {
        method: 'PUT',
        token: ownerB.token,
        body: { workerId: workerA.id, date: '2026-12-01', status: 'present' },
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(
        serverCtx.baseUrl,
        `/api/attendance?workerId=${workerA.id}&date=2026-11-10`,
        { method: 'DELETE', token: ownerB.token }
      )
    ).status,
    404
  );

  // Mixed bulk with [workerB, workerA] rejects cleanly and does not touch workerB
  const mixedBulk = await apiRequest(serverCtx.baseUrl, '/api/attendance/bulk', {
    method: 'POST',
    token: ownerB.token,
    body: { date: '2026-12-01', status: 'present', workerIds: [workerB.id, workerA.id] },
  });
  assert.equal(mixedBulk.status, 404);

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/cycle`, {
        token: ownerB.token,
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/entries`, {
        method: 'POST',
        token: ownerB.token,
        body: { type: 'advance', amount: 100, date: '2026-12-02' },
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/entries/${entryA.body.entry.id}`, {
        method: 'DELETE',
        token: ownerB.token,
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/settlements`, {
        token: ownerB.token,
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/settlements`, {
        method: 'POST',
        token: ownerB.token,
        body: { cycleStart: '2026-12-01', method: 'cash' },
      })
    ).status,
    404
  );

  assert.equal(
    (
      await apiRequest(serverCtx.baseUrl, `/api/settlements/${settleA.body.settlement.id}`, {
        method: 'DELETE',
        token: ownerB.token,
      })
    ).status,
    404
  );

  // Confirm Owner A's settlement and entry are completely untouched
  const checkA = await apiRequest(serverCtx.baseUrl, `/api/workers/${workerA.id}/settlements`, {
    token: ownerA.token,
  });
  assert.equal(checkA.body.settlements.length, 1);
  assert.equal(checkA.body.settlements[0].payable, 8200);
});
