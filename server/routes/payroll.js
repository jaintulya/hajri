const express = require('express');
const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');
const { requireAuth } = require('../middleware/auth');
const { dayOfWeek, eachDateInRange, getTodayKolkata } = require('../lib/dates');
const {
  ENTRY_TYPES,
  PAYMENT_METHODS,
  calculateCycleSalary,
  canMarkCycleAsPaid,
  getCycleForDate,
  getNextCycle,
  getOldestUnpaidCycle,
  getPreviousCycle,
  normalizeWeeklyOffDays,
  validateEntryDate,
} = require('../lib/salary');
const { serializeEntry, serializeSettlement, serializeWorker } = require('../lib/serializers');
const { findOwnedWorker, isCyclePaidForDate } = require('../lib/workerRepo');
const {
  asyncHandler,
  createHttpError,
  validateDateString,
  validateWholeRupees,
} = require('../lib/validators');

const workerPayrollRouter = express.Router();
workerPayrollRouter.use(requireAuth);

workerPayrollRouter.get(
  '/:id/cycle',
  asyncHandler(async (req, res) => {
    const today = getTodayKolkata();
    const worker = await findOwnedWorker(req.params.id, req.userId);

    let targetDate = worker.leftDate && worker.leftDate < today ? worker.leftDate : today;
    if (req.query.date !== undefined && req.query.date !== '') {
      const dc = validateDateString(req.query.date, 'Date');
      if (!dc.ok) throw createHttpError(dc.message, 400);
      targetDate = dc.value;
    }

    const cycle = getCycleForDate(targetDate, worker.cycleStartDay);
    const firstCycle = getCycleForDate(worker.startDate, worker.cycleStartDay);
    const previousCycle = getPreviousCycle(cycle.cycleStart, worker.cycleStartDay);
    const nextCycle = getNextCycle(cycle.cycleStart, worker.cycleStartDay);

    const [attendanceRows, entryRows, settlements] = await Promise.all([
      Attendance.find({
        ownerId: req.userId,
        workerId: worker._id,
        date: { $gte: cycle.cycleStart, $lte: cycle.cycleEnd },
      }).lean(),
      Entry.find({
        ownerId: req.userId,
        workerId: worker._id,
        date: { $gte: cycle.cycleStart, $lte: cycle.cycleEnd },
      })
        .sort({ date: 1, createdAt: 1 })
        .lean(),
      Settlement.find({
        ownerId: req.userId,
        workerId: worker._id,
      })
        .sort({ cycleStart: -1 })
        .lean(),
    ]);

    const paidCycleStarts = settlements.map((s) => s.cycleStart);
    const settlementForCycle =
      settlements.find((s) => s.cycleStart === cycle.cycleStart) || null;
    const latestSettlement = settlements.length > 0 ? settlements[0] : null;
    const canReopen = Boolean(
      settlementForCycle &&
        latestSettlement &&
        String(settlementForCycle._id) === String(latestSettlement._id)
    );

    const oldestUnpaid = getOldestUnpaidCycle({
      startDate: worker.startDate,
      leftDate: worker.leftDate || null,
      cycleStartDay: worker.cycleStartDay,
      paidCycleStarts,
    });

    const liveSummary = calculateCycleSalary({
      worker,
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      attendance: attendanceRows,
      entries: entryRows,
      today,
    });
    const summary = settlementForCycle ? settlementForCycle.breakdown : liveSummary;

    const attendanceMap = new Map(attendanceRows.map((a) => [a.date, a.status]));
    const weeklyOffSet = new Set(normalizeWeeklyOffDays(worker));

    const days = eachDateInRange(cycle.cycleStart, cycle.cycleEnd).map((d) => {
      const dow = dayOfWeek(d);
      const isEmployed = Boolean(
        liveSummary.employedStart &&
          d >= liveSummary.employedStart &&
          d <= liveSummary.employedEnd
      );
      return {
        date: d,
        dayOfWeek: dow,
        isWeeklyOff: weeklyOffSet.has(dow),
        isEmployed,
        isFuture: d > today,
        status: attendanceMap.get(d) || null,
      };
    });

    const markPaidCheck = canMarkCycleAsPaid({
      worker,
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      oldestUnpaidCycleStart: oldestUnpaid ? oldestUnpaid.cycleStart : null,
      isAlreadyPaid: Boolean(settlementForCycle),
      today,
    });

    return res.json({
      today,
      worker: serializeWorker(worker, paidCycleStarts),
      cycle: {
        cycleStart: cycle.cycleStart,
        cycleEnd: cycle.cycleEnd,
        cycleDays: cycle.cycleDays,
        previousCycleDate: previousCycle.cycleStart,
        nextCycleDate: nextCycle.cycleStart,
        hasPreviousCycle: cycle.cycleStart > firstCycle.cycleStart,
        hasNextCycle: !worker.leftDate || nextCycle.cycleStart <= worker.leftDate,
      },
      days,
      entries: entryRows.map(serializeEntry),
      summary,
      isPaid: Boolean(settlementForCycle),
      settlement: settlementForCycle
        ? serializeSettlement(settlementForCycle, canReopen)
        : null,
      isOldestUnpaid: Boolean(
        !settlementForCycle &&
          oldestUnpaid &&
          oldestUnpaid.cycleStart === cycle.cycleStart
      ),
      canMarkPaid: markPaidCheck.ok,
      markPaidBlockedReason: markPaidCheck.ok ? null : markPaidCheck.message,
      canReopen,
    });
  })
);

workerPayrollRouter.post(
  '/:id/entries',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const { type, amount, date, note } = req.body || {};

    if (!ENTRY_TYPES.includes(type)) {
      throw createHttpError('Entry type must be advance or extra.', 400);
    }

    const amountCheck = validateWholeRupees(amount, 'Amount');
    if (!amountCheck.ok) throw createHttpError(amountCheck.message, 400);

    const dateCheck = validateEntryDate({ date, worker });
    if (!dateCheck.ok) throw createHttpError(dateCheck.message, 400);

    let cleanNote = '';
    if (note !== undefined && note !== null) {
      if (typeof note !== 'string') {
        throw createHttpError('Note must be text.', 400);
      }
      cleanNote = note.trim().slice(0, 200);
    }

    if (await isCyclePaidForDate(req.userId, worker, date)) {
      throw createHttpError(
        'This salary cycle is already marked as paid. Entries cannot be added.',
        409
      );
    }

    const entry = await Entry.create({
      ownerId: req.userId,
      workerId: worker._id,
      type,
      amount: amountCheck.value,
      date,
      note: cleanNote,
      carriedFrom: null,
    });

    return res.status(201).json({
      entry: serializeEntry(entry),
    });
  })
);

workerPayrollRouter.get(
  '/:id/settlements',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const settlements = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .sort({ cycleStart: -1 })
      .lean();

    return res.json({
      settlements: settlements.map((s, idx) => serializeSettlement(s, idx === 0)),
    });
  })
);

workerPayrollRouter.post(
  '/:id/settlements',
  asyncHandler(async (req, res) => {
    const today = getTodayKolkata();
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const { cycleStart, method: payMethod, paidOn: rawPaidOn } = req.body || {};

    const csc = validateDateString(cycleStart, 'Cycle start date');
    if (!csc.ok) throw createHttpError(csc.message, 400);

    if (!PAYMENT_METHODS.includes(payMethod)) {
      throw createHttpError('Payment method must be cash, upi, or bank.', 400);
    }

    let paidOn = today;
    if (rawPaidOn !== undefined && rawPaidOn !== '') {
      const poc = validateDateString(rawPaidOn, 'Paid date');
      if (!poc.ok) throw createHttpError(poc.message, 400);
      paidOn = poc.value;
    }

    const expectedCycle = getCycleForDate(csc.value, worker.cycleStartDay);
    if (expectedCycle.cycleStart !== csc.value) {
      throw createHttpError("Invalid cycleStart for this worker's salary cycle.", 400);
    }

    const settlements = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .select('cycleStart')
      .lean();
    const paidCycleStarts = settlements.map((s) => s.cycleStart);
    const isAlreadyPaid = paidCycleStarts.includes(expectedCycle.cycleStart);

    const oldestUnpaid = getOldestUnpaidCycle({
      startDate: worker.startDate,
      leftDate: worker.leftDate || null,
      cycleStartDay: worker.cycleStartDay,
      paidCycleStarts,
    });

    const paidCheck = canMarkCycleAsPaid({
      worker,
      cycleStart: expectedCycle.cycleStart,
      cycleEnd: expectedCycle.cycleEnd,
      oldestUnpaidCycleStart: oldestUnpaid ? oldestUnpaid.cycleStart : null,
      isAlreadyPaid,
      today,
    });
    if (!paidCheck.ok) {
      throw createHttpError(paidCheck.message, isAlreadyPaid ? 409 : 400);
    }

    const [attendanceRows, entryRows] = await Promise.all([
      Attendance.find({
        ownerId: req.userId,
        workerId: worker._id,
        date: { $gte: expectedCycle.cycleStart, $lte: expectedCycle.cycleEnd },
      }).lean(),
      Entry.find({
        ownerId: req.userId,
        workerId: worker._id,
        date: { $gte: expectedCycle.cycleStart, $lte: expectedCycle.cycleEnd },
      }).lean(),
    ]);

    const summary = calculateCycleSalary({
      worker,
      cycleStart: expectedCycle.cycleStart,
      cycleEnd: expectedCycle.cycleEnd,
      attendance: attendanceRows,
      entries: entryRows,
      today,
    });

    let settlement;
    try {
      settlement = await Settlement.create({
        ownerId: req.userId,
        workerId: worker._id,
        cycleStart: expectedCycle.cycleStart,
        cycleEnd: expectedCycle.cycleEnd,
        breakdown: summary,
        payable: summary.paymentAmount,
        paidOn,
        method: payMethod,
      });
    } catch (err) {
      if (err && err.code === 11000) {
        throw createHttpError('This salary cycle is already marked as paid.', 409);
      }
      throw err;
    }

    let carriedEntry = null;
    if (summary.carryForwardAmount > 0 && summary.carryForwardDate) {
      carriedEntry = await Entry.create({
        ownerId: req.userId,
        workerId: worker._id,
        type: 'advance',
        amount: summary.carryForwardAmount,
        date: summary.carryForwardDate,
        note: `Carried forward from ${expectedCycle.cycleStart} to ${expectedCycle.cycleEnd}`,
        carriedFrom: settlement._id,
      });
    }

    return res.status(201).json({
      settlement: serializeSettlement(settlement, true),
      carriedEntry: carriedEntry ? serializeEntry(carriedEntry) : null,
    });
  })
);

const entriesRouter = express.Router();
entriesRouter.use(requireAuth);

entriesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createHttpError('Entry not found.', 404);
    }

    const entry = await Entry.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!entry) {
      throw createHttpError('Entry not found.', 404);
    }

    if (entry.carriedFrom) {
      throw createHttpError(
        'This advance was carried forward from a paid cycle. Reopen that settlement to remove it.',
        409
      );
    }

    const worker = await findOwnedWorker(entry.workerId, req.userId);
    if (await isCyclePaidForDate(req.userId, worker, entry.date)) {
      throw createHttpError(
        'This salary cycle is already marked as paid. Entries cannot be deleted.',
        409
      );
    }

    await Entry.deleteOne({ _id: entry._id, ownerId: req.userId });

    return res.json({
      deleted: true,
      id: String(entry._id),
    });
  })
);

const settlementsRouter = express.Router();
settlementsRouter.use(requireAuth);

settlementsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const [settlements, workers] = await Promise.all([
      Settlement.find({ ownerId: req.userId })
        .sort({ paidOn: -1, cycleStart: -1, createdAt: -1 })
        .lean(),
      Worker.find({ ownerId: req.userId })
        .select('name role category customCategory mobile')
        .lean(),
    ]);

    const workerMap = new Map(workers.map((w) => [String(w._id), w]));
    const latestCycleByWorker = new Map();
    for (const s of settlements) {
      const wId = String(s.workerId);
      const prev = latestCycleByWorker.get(wId);
      if (!prev || s.cycleStart > prev) {
        latestCycleByWorker.set(wId, s.cycleStart);
      }
    }

    return res.json({
      settlements: settlements.map((s) => {
        const wId = String(s.workerId);
        const canReopen = latestCycleByWorker.get(wId) === s.cycleStart;
        return serializeSettlement(s, canReopen, workerMap.get(wId) || null);
      }),
    });
  })
);

settlementsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createHttpError('Settlement not found.', 404);
    }

    const settlement = await Settlement.findOne({ _id: req.params.id, ownerId: req.userId });
    if (!settlement) {
      throw createHttpError('Settlement not found.', 404);
    }

    const latest = await Settlement.findOne({
      ownerId: req.userId,
      workerId: settlement.workerId,
    })
      .sort({ cycleStart: -1 })
      .select('_id')
      .lean();

    if (!latest || String(latest._id) !== String(settlement._id)) {
      throw createHttpError('Only the latest settlement can be reopened.', 409);
    }

    await Entry.deleteMany({ ownerId: req.userId, carriedFrom: settlement._id });
    await Settlement.deleteOne({ _id: settlement._id, ownerId: req.userId });

    return res.json({
      reopened: true,
      id: String(settlement._id),
      workerId: String(settlement.workerId),
      cycleStart: settlement.cycleStart,
    });
  })
);

module.exports = {
  workerPayrollRouter,
  entriesRouter,
  settlementsRouter,
};
