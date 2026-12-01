const test = require('node:test');
const assert = require('node:assert/strict');

const { connectDb, disconnectDb } = require('../config/db');
const { createApp } = require('../app');
const { addDays, dayOfWeek, getTodayKolkata } = require('../lib/dates');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');
const { getTestMongoUri, listenApp, clearAllTestData, apiJson } = require('./helpers');

test.describe('Phase 3: Attendance, Entries, Cycle Summary, Settlements & Ownership', () => {
  let server;
  let baseUrl;

  test.before(async () => {
    await connectDb(getTestMongoUri());
    await Promise.all([
      User.syncIndexes(),
      Attendance.syncIndexes(),
      Settlement.syncIndexes(),
    ]);
    await clearAllTestData();

    const app = createApp();
    const listening = await listenApp(app);
    server = listening.server;
    baseUrl = listening.baseUrl;
  });

  test.after(async () => {
    await clearAllTestData();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDb();
  });

  test('Daily /today counts, single mark/clear, bulk mark remaining, bulk holiday, and Rule 13 date guards', async () => {
    await clearAllTestData();
    const today = getTodayKolkata();
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);
    const todayDow = dayOfWeek(today);

    const reg = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner One', username: 'Owner@1', pin: '123456', confirmPin: '123456' },
    });
    const token = reg.data.token;

    // w1: no weekly off, w2: weekly off IS today, w3: started yesterday, left yesterday (not active today)
    const w1Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token,
      body: {
        name: 'Asha',
        mobile: '9876543101',
        category: 'house',
        role: 'Maid',
        monthlySalary: 9000,
        cycleStartDay: 1,
        startDate: addDays(today, -40),
        weeklyOff: null,
      },
    });
    const w2Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token,
      body: {
        name: 'Babu',
        mobile: '9876543102',
        category: 'business',
        role: 'Helper',
        monthlySalary: 12000,
        cycleStartDay: 1,
        startDate: addDays(today, -40),
        weeklyOff: todayDow,
      },
    });
    const w3Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token,
      body: {
        name: 'Chaman',
        mobile: '9876543103',
        category: 'business',
        role: 'Delivery',
        monthlySalary: 10000,
        cycleStartDay: 1,
        startDate: yesterday,
        weeklyOff: null,
      },
    });
    await apiJson(baseUrl, `/api/workers/${w3Res.data.worker.id}/left`, {
      method: 'POST',
      token,
      body: { leftDate: yesterday },
    });

    const w1Id = w1Res.data.worker.id;
    const w2Id = w2Res.data.worker.id;

    const todayInitial = await apiJson(baseUrl, `/api/today?date=${today}`, { token });
    assert.equal(todayInitial.status, 200);
    assert.equal(todayInitial.data.counts.total, 2);
    assert.equal(todayInitial.data.counts.marked, 0);
    assert.equal(todayInitial.data.counts.pending, 1);
    assert.equal(todayInitial.data.counts.weeklyOffUnmarked, 1);

    // Rule 13: Future date rejects present/half/absent, allows paid_leave & holiday
    const futurePresent = await apiJson(baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: w1Id, date: tomorrow, status: 'present' },
    });
    assert.equal(futurePresent.status, 400);

    const futureLeave = await apiJson(baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: w1Id, date: tomorrow, status: 'paid_leave' },
    });
    assert.equal(futureLeave.status, 200);
    assert.equal(futureLeave.data.attendance.status, 'paid_leave');

    // Mark w1 half today -> returns previousStatus null, then overwrite to absent -> previousStatus 'half'
    const markHalf = await apiJson(baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: w1Id, date: today, status: 'half' },
    });
    assert.equal(markHalf.status, 200);
    assert.equal(markHalf.data.previousStatus, null);

    const markAbsent = await apiJson(baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: w1Id, date: today, status: 'absent' },
    });
    assert.equal(markAbsent.status, 200);
    assert.equal(markAbsent.data.previousStatus, 'half');

    // Clear w1 mark
    const clearW1 = await apiJson(
      baseUrl,
      `/api/attendance?workerId=${w1Id}&date=${today}`,
      { method: 'DELETE', token }
    );
    assert.equal(clearW1.status, 200);
    assert.equal(clearW1.data.previousStatus, 'absent');

    // Bulk mark remaining present (overwrite: false, skipWeeklyOff: true) marks w1 only, skipping w2 (weekly off today)
    const bulkPresent = await apiJson(baseUrl, '/api/attendance/bulk', {
      method: 'POST',
      token,
      body: { date: today, status: 'present', overwrite: false, skipWeeklyOff: true },
    });
    assert.equal(bulkPresent.status, 200);
    assert.equal(bulkPresent.data.updatedCount, 1);
    assert.deepEqual(bulkPresent.data.previous, [{ workerId: w1Id, previousStatus: null }]);

    // Bulk holiday without overwrite skips w1 (already present) and updates w2
    const bulkHolidayNoOverwrite = await apiJson(baseUrl, '/api/attendance/bulk', {
      method: 'POST',
      token,
      body: {
        date: today,
        status: 'holiday',
        workerIds: [w1Id, w2Id],
        overwrite: false,
      },
    });
    assert.equal(bulkHolidayNoOverwrite.status, 200);
    assert.equal(bulkHolidayNoOverwrite.data.updatedCount, 1);
    assert.deepEqual(bulkHolidayNoOverwrite.data.previous, [{ workerId: w2Id, previousStatus: null }]);

    // Bulk holiday WITH overwrite replaces w1
    const bulkHolidayOverwrite = await apiJson(baseUrl, '/api/attendance/bulk', {
      method: 'POST',
      token,
      body: {
        date: today,
        status: 'holiday',
        workerIds: [w1Id, w2Id],
        overwrite: true,
      },
    });
    assert.equal(bulkHolidayOverwrite.status, 200);
    assert.equal(bulkHolidayOverwrite.data.updatedCount, 1);
    assert.deepEqual(bulkHolidayOverwrite.data.previous, [{ workerId: w1Id, previousStatus: 'present' }]);
  });

  test('Cycle summary, entries CRUD, oldest-unpaid gating, carry-forward, paid locks (Rule 11), reopen, and workerOwes on left', async () => {
    await clearAllTestData();

    const reg = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Payroll Owner', username: 'Payroll@2', pin: '123456', confirmPin: '123456' },
    });
    const token = reg.data.token;

    // Historical worker with two settled/ended past cycles (Oct & Nov 2025) so dates are guaranteed ended
    const wRes = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token,
      body: {
        name: 'Dinesh',
        mobile: '9876543104',
        category: 'business',
        role: 'Labourer',
        monthlySalary: 10000,
        cycleStartDay: 1,
        startDate: '2025-10-01',
        weeklyOff: null,
      },
    });
    const wId = wRes.data.worker.id;

    // Rule 9: cannot pay Nov 2025 before oldest unpaid Oct 2025 is paid
    const skipOrderPay = await apiJson(baseUrl, `/api/workers/${wId}/settlements`, {
      method: 'POST',
      token,
      body: { cycleStart: '2025-11-01', method: 'cash', paidOn: '2025-12-01' },
    });
    assert.equal(skipOrderPay.status, 400);

    // Current cycle cannot be marked paid before its employedEnd
    const today = getTodayKolkata();
    const curCycleRes = await apiJson(baseUrl, `/api/workers/${wId}/cycle?date=${today}`, { token });
    assert.equal(curCycleRes.status, 200);
    assert.equal(curCycleRes.data.summary.displayLabel, 'Expected salary');
    assert.equal(curCycleRes.data.canMarkPaid, false);

    // Add large advance in Oct 2025 -> triggers negative payable carry-forward to Nov 2025-11-01
    const octAdv = await apiJson(baseUrl, `/api/workers/${wId}/entries`, {
      method: 'POST',
      token,
      body: { type: 'advance', amount: 12000, date: '2025-10-15', note: 'Festival advance' },
    });
    assert.equal(octAdv.status, 201);

    const octExtra = await apiJson(baseUrl, `/api/workers/${wId}/entries`, {
      method: 'POST',
      token,
      body: { type: 'extra', amount: 500, date: '2025-10-20', note: 'Overtime' },
    });
    assert.equal(octExtra.status, 201);

    const octCycle = await apiJson(baseUrl, `/api/workers/${wId}/cycle?date=2025-10-10`, { token });
    assert.equal(octCycle.status, 200);
    assert.equal(octCycle.data.summary.earnedSalary, 10000);
    assert.equal(octCycle.data.summary.payable, -1500);
    assert.equal(octCycle.data.summary.paymentAmount, 0);
    assert.equal(octCycle.data.summary.carryForwardAmount, 1500);
    assert.equal(octCycle.data.canMarkPaid, true);

    // Settle Oct 2025 -> creates carried advance of 1500 on 2025-11-01
    const settleOct = await apiJson(baseUrl, `/api/workers/${wId}/settlements`, {
      method: 'POST',
      token,
      body: { cycleStart: '2025-10-01', method: 'upi', paidOn: '2025-11-02' },
    });
    assert.equal(settleOct.status, 201);
    assert.equal(settleOct.data.settlement.payable, 0);
    assert.ok(settleOct.data.carriedEntry);
    assert.equal(settleOct.data.carriedEntry.amount, 1500);
    assert.equal(settleOct.data.carriedEntry.date, '2025-11-01');
    const stlOctId = settleOct.data.settlement.id;
    const carriedId = settleOct.data.carriedEntry.id;

    // Duplicate settle blocked with 409
    const dupSettle = await apiJson(baseUrl, `/api/workers/${wId}/settlements`, {
      method: 'POST',
      token,
      body: { cycleStart: '2025-10-01', method: 'cash' },
    });
    assert.equal(dupSettle.status, 409);

    // Rule 11: Paid cycle rejects attendance put/clear & entry add/delete with 409
    const lockedAtt = await apiJson(baseUrl, '/api/attendance', {
      method: 'PUT',
      token,
      body: { workerId: wId, date: '2025-10-05', status: 'absent' },
    });
    assert.equal(lockedAtt.status, 409);

    const lockedAddEntry = await apiJson(baseUrl, `/api/workers/${wId}/entries`, {
      method: 'POST',
      token,
      body: { type: 'extra', amount: 100, date: '2025-10-05' },
    });
    assert.equal(lockedAddEntry.status, 409);

    const lockedDelEntry = await apiJson(baseUrl, `/api/entries/${octExtra.data.entry.id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(lockedDelEntry.status, 409);

    const delCarriedBlocked = await apiJson(baseUrl, `/api/entries/${carriedId}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(delCarriedBlocked.status, 409);

    // Nov 2025 sees carried advance (1500) reducing net payable from 10000 to 8500
    const novCycle = await apiJson(baseUrl, `/api/workers/${wId}/cycle?date=2025-11-10`, { token });
    assert.equal(novCycle.data.summary.advancesTotal, 1500);
    assert.equal(novCycle.data.summary.payable, 8500);

    const settleNov = await apiJson(baseUrl, `/api/workers/${wId}/settlements`, {
      method: 'POST',
      token,
      body: { cycleStart: '2025-11-01', method: 'bank', paidOn: '2025-12-01' },
    });
    assert.equal(settleNov.status, 201);
    const stlNovId = settleNov.data.settlement.id;

    // Settlements list marks only latest (Nov) as canReopen
    const stlList = await apiJson(baseUrl, `/api/workers/${wId}/settlements`, { token });
    assert.equal(stlList.status, 200);
    assert.equal(stlList.data.settlements.length, 2);
    assert.equal(stlList.data.settlements[0].id, stlNovId);
    assert.equal(stlList.data.settlements[0].canReopen, true);
    assert.equal(stlList.data.settlements[1].id, stlOctId);
    assert.equal(stlList.data.settlements[1].canReopen, false);

    // Owner-wide GET /api/settlements includes worker metadata
    const allSettlements = await apiJson(baseUrl, '/api/settlements', { token });
    assert.equal(allSettlements.status, 200);
    assert.equal(allSettlements.data.settlements.length, 2);
    assert.equal(allSettlements.data.settlements[0].worker.name, 'Dinesh');

    // Reopening non-latest Oct fails with 409
    const reopenNonLatest = await apiJson(baseUrl, `/api/settlements/${stlOctId}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(reopenNonLatest.status, 409);

    // Reopen Nov then Oct -> removes carried advance and unlocks Oct entries/attendance
    const reopenNov = await apiJson(baseUrl, `/api/settlements/${stlNovId}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(reopenNov.status, 200);
    assert.equal(reopenNov.data.reopened, true);

    const reopenOct = await apiJson(baseUrl, `/api/settlements/${stlOctId}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(reopenOct.status, 200);

    const carriedGone = await Entry.findById(carriedId).lean();
    assert.equal(carriedGone, null);

    // Now deleting Oct extra entry succeeds cleanly
    const delExtraOk = await apiJson(baseUrl, `/api/entries/${octExtra.data.entry.id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(delExtraOk.status, 200);

    // Left worker with excess advance shows workerOwes and does NOT create carried advance
    const wLeftRes = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token,
      body: {
        name: 'Gopal Temp',
        mobile: '9876543105',
        category: 'business',
        role: 'Helper',
        monthlySalary: 15000,
        cycleStartDay: 1,
        startDate: '2025-10-01',
        weeklyOff: null,
      },
    });
    const wLeftId = wLeftRes.data.worker.id;
    await apiJson(baseUrl, `/api/workers/${wLeftId}/entries`, {
      method: 'POST',
      token,
      body: { type: 'advance', amount: 7000, date: '2025-10-05' },
    });
    await apiJson(baseUrl, `/api/workers/${wLeftId}/left`, {
      method: 'POST',
      token,
      body: { leftDate: '2025-10-10' },
    });

    const settleLeft = await apiJson(baseUrl, `/api/workers/${wLeftId}/settlements`, {
      method: 'POST',
      token,
      body: { cycleStart: '2025-10-01', method: 'cash', paidOn: '2025-10-11' },
    });
    assert.equal(settleLeft.status, 201);
    assert.equal(settleLeft.data.carriedEntry, null);
    assert.equal(settleLeft.data.settlement.payable, 0);
    // Oct 1..10 = 10 of 31 days => Math.round(15000 * 10 / 31) = 4839 => owes 7000 - 4839 = 2161
    assert.equal(settleLeft.data.settlement.breakdown.workerOwes, 2161);
  });

  test('Strict cross-user ownership isolation across attendance, bulk, cycle, entries, and settlements', async () => {
    await clearAllTestData();
    const today = getTodayKolkata();

    const ownerA = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Alpha', username: 'Alpha@1', pin: '123456', confirmPin: '123456' },
    });
    const ownerB = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Beta', username: 'Beta@2', pin: '654321', confirmPin: '654321' },
    });
    const tokenA = ownerA.data.token;
    const tokenB = ownerB.data.token;

    const workerARes = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Alpha Worker',
        mobile: '9876543106',
        category: 'house',
        role: 'Cook',
        monthlySalary: 9000,
        cycleStartDay: 1,
        startDate: '2025-10-01',
        weeklyOff: null,
      },
    });
    const workerAId = workerARes.data.worker.id;

    const entryARes = await apiJson(baseUrl, `/api/workers/${workerAId}/entries`, {
      method: 'POST',
      token: tokenA,
      body: { type: 'advance', amount: 500, date: '2025-11-05' },
    });
    const entryAId = entryARes.data.entry.id;

    const stlARes = await apiJson(baseUrl, `/api/workers/${workerAId}/settlements`, {
      method: 'POST',
      token: tokenA,
      body: { cycleStart: '2025-10-01', method: 'cash', paidOn: '2025-11-01' },
    });
    const stlAId = stlARes.data.settlement.id;

    // Owner B cannot see Owner A's worker on /today
    const todayB = await apiJson(baseUrl, `/api/today?date=${today}`, { token: tokenB });
    assert.equal(todayB.status, 200);
    assert.equal(todayB.data.workers.length, 0);

    // Owner B bulk without workerIds does NOT affect Owner A's worker
    const bulkBNoIds = await apiJson(baseUrl, '/api/attendance/bulk', {
      method: 'POST',
      token: tokenB,
      body: { date: today, status: 'present' },
    });
    assert.equal(bulkBNoIds.status, 200);
    assert.equal(bulkBNoIds.data.updatedCount, 0);

    const attCountA = await Attendance.countDocuments({ workerId: workerAId, date: today });
    assert.equal(attCountA, 0);

    // Every single cross-owner target request by Owner B must return 404 without mutating Owner A data
    const forbiddenChecks = [
      await apiJson(baseUrl, '/api/attendance', {
        method: 'PUT',
        token: tokenB,
        body: { workerId: workerAId, date: today, status: 'present' },
      }),
      await apiJson(baseUrl, `/api/attendance?workerId=${workerAId}&date=${today}`, {
        method: 'DELETE',
        token: tokenB,
      }),
      await apiJson(baseUrl, '/api/attendance/bulk', {
        method: 'POST',
        token: tokenB,
        body: { date: today, status: 'present', workerIds: [workerAId] },
      }),
      await apiJson(baseUrl, `/api/workers/${workerAId}/cycle?date=${today}`, { token: tokenB }),
      await apiJson(baseUrl, `/api/workers/${workerAId}/entries`, {
        method: 'POST',
        token: tokenB,
        body: { type: 'advance', amount: 100, date: '2025-11-10' },
      }),
      await apiJson(baseUrl, `/api/entries/${entryAId}`, { method: 'DELETE', token: tokenB }),
      await apiJson(baseUrl, `/api/workers/${workerAId}/settlements`, { token: tokenB }),
      await apiJson(baseUrl, `/api/workers/${workerAId}/settlements`, {
        method: 'POST',
        token: tokenB,
        body: { cycleStart: '2025-11-01', method: 'cash', paidOn: '2025-12-01' },
      }),
      await apiJson(baseUrl, `/api/settlements/${stlAId}`, { method: 'DELETE', token: tokenB }),
    ];

    for (const res of forbiddenChecks) {
      assert.equal(res.status, 404);
      assert.ok(res.data.message);
    }

    // Owner B cannot see Owner A's settlements in owner-wide /api/settlements
    const stlListB = await apiJson(baseUrl, '/api/settlements', { token: tokenB });
    assert.equal(stlListB.status, 200);
    assert.equal(stlListB.data.settlements.length, 0);

    // Confirm Owner A's records are completely intact
    assert.ok(await Entry.findById(entryAId));
    assert.ok(await Settlement.findById(stlAId));
  });
});
