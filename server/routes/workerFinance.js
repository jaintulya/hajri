const express = require('express');
const mongoose = require('mongoose');
const { Worker } = require('../models/Worker');
const { Attendance } = require('../models/Attendance');
const { Entry, serializeEntry } = require('../models/Entry');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { getTodayKolkata, eachDateInRange, dayOfWeek } = require('../lib/dates');
const {
  ENTRY_TYPES,
  PAYMENT_METHODS,
  getCycleForDate,
  getNextCycle,
  getPreviousCycle,
  getOldestUnpaidCycle,
  calculateCycleSalary,
  validateEntryDate,
  canMarkCycleAsPaid,
} = require('../lib/salary');
const { validateDateString, validateWholeRupees } = require('../lib/validators');
const { serializeWorker } = require('./workers');

function serializeSettlement(doc, canReopen = false) {
  return {
    id: String(doc._id),
    workerId: String(doc.workerId),
    cycleStart: doc.cycleStart,
    cycleEnd: doc.cycleEnd,
    breakdown: doc.breakdown,
    payable: doc.payable,
    paidOn: doc.paidOn,
    method: doc.method,
    canReopen,
    createdAt: doc.createdAt,
  };
}

function createWorkerFinanceRouter({ jwtSecret, getToday = getTodayKolkata } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.get(
    '/:id/cycle',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      }).lean();

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const today = getToday();
      let targetDate = worker.leftDate && worker.leftDate < today ? worker.leftDate : today;
      if (req.query.date !== undefined && req.query.date !== '') {
        const dateCheck = validateDateString(req.query.date, 'Date');
        if (!dateCheck.ok) {
          return res.status(400).json({ message: dateCheck.message });
        }
        targetDate = dateCheck.value;
      }

      const cycle = getCycleForDate(targetDate, worker.cycleStartDay);
      const firstCycle = getCycleForDate(worker.startDate, worker.cycleStartDay);
      const previousCycle = getPreviousCycle(cycle.cycleStart, worker.cycleStartDay);
      const nextCycle = getNextCycle(cycle.cycleStart, worker.cycleStartDay);

      const [attendanceRows, entryRows, settlements] = await Promise.all([
        Attendance.find({
          ownerId: req.ownerId,
          workerId: worker._id,
          date: { $gte: cycle.cycleStart, $lte: cycle.cycleEnd },
        }).lean(),
        Entry.find({
          ownerId: req.ownerId,
          workerId: worker._id,
          date: { $gte: cycle.cycleStart, $lte: cycle.cycleEnd },
        })
          .sort({ date: 1, createdAt: 1 })
          .lean(),
        Settlement.find({
          ownerId: req.ownerId,
          workerId: worker._id,
        })
          .sort({ cycleStart: -1 })
          .lean(),
      ]);

      const paidCycleStarts = settlements.map((s) => s.cycleStart);
      const settlementForCycle = settlements.find((s) => s.cycleStart === cycle.cycleStart) || null;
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
      const weeklyOff =
        worker.weeklyOff === undefined ? null : worker.weeklyOff;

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
          isWeeklyOff: weeklyOff !== null && dow === weeklyOff,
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
        settlement: settlementForCycle ? serializeSettlement(settlementForCycle, canReopen) : null,
        isOldestUnpaid: Boolean(
          !settlementForCycle && oldestUnpaid && oldestUnpaid.cycleStart === cycle.cycleStart
        ),
        canMarkPaid: markPaidCheck.ok,
        markPaidBlockedReason: markPaidCheck.ok ? null : markPaidCheck.message,
        canReopen,
      });
    })
  );

  router.post(
    '/:id/entries',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      }).lean();

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { type, amount, date, note } = body;

      if (!ENTRY_TYPES.includes(type)) {
        return res.status(400).json({ message: 'Entry type must be advance or extra.' });
      }

      const amountCheck = validateWholeRupees(amount, 'Amount');
      if (!amountCheck.ok) {
        return res.status(400).json({ message: amountCheck.message });
      }

      const dateCheck = validateEntryDate({ date, worker });
      if (!dateCheck.ok) {
        return res.status(400).json({ message: dateCheck.message });
      }

      let cleanNote = '';
      if (note !== undefined && note !== null) {
        if (typeof note !== 'string') {
          return res.status(400).json({ message: 'Note must be text.' });
        }
        cleanNote = note.trim();
        if (cleanNote.length > 200) {
          return res.status(400).json({ message: 'Note must be at most 200 characters.' });
        }
      }

      const cycle = getCycleForDate(date, worker.cycleStartDay);
      const paidCycle = await Settlement.exists({
        ownerId: req.ownerId,
        workerId: worker._id,
        cycleStart: cycle.cycleStart,
      });
      if (paidCycle) {
        return res.status(409).json({
          message: 'This salary cycle is already marked as paid. Entries cannot be added.',
        });
      }

      const entry = await Entry.create({
        ownerId: req.ownerId,
        workerId: worker._id,
        type,
        amount: amountCheck.value,
        date,
        note: cleanNote,
        carriedFrom: null,
      });

      return res.status(201).json({ entry: serializeEntry(entry) });
    })
  );

  router.get(
    '/:id/settlements',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      })
        .select('_id')
        .lean();

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const settlements = await Settlement.find({
        ownerId: req.ownerId,
        workerId: worker._id,
      })
        .sort({ cycleStart: -1 })
        .lean();

      return res.json({
        settlements: settlements.map((s, idx) => serializeSettlement(s, idx === 0)),
      });
    })
  );

  router.post(
    '/:id/settlements',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      }).lean();

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const today = getToday();
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { cycleStart, method } = body;

      const cycleStartCheck = validateDateString(cycleStart, 'Cycle start date');
      if (!cycleStartCheck.ok) {
        return res.status(400).json({ message: cycleStartCheck.message });
      }

      if (!PAYMENT_METHODS.includes(method)) {
        return res.status(400).json({ message: 'Payment method must be cash, upi, or bank.' });
      }

      let paidOn = today;
      if (body.paidOn !== undefined && body.paidOn !== '') {
        const paidOnCheck = validateDateString(body.paidOn, 'Paid date');
        if (!paidOnCheck.ok) {
          return res.status(400).json({ message: paidOnCheck.message });
        }
        paidOn = paidOnCheck.value;
      }

      const expectedCycle = getCycleForDate(cycleStartCheck.value, worker.cycleStartDay);
      if (expectedCycle.cycleStart !== cycleStartCheck.value) {
        return res.status(400).json({
          message: 'Invalid cycleStart for this worker\'s salary cycle.',
        });
      }

      const [settlements, attendanceRows, entryRows] = await Promise.all([
        Settlement.find({
          ownerId: req.ownerId,
          workerId: worker._id,
        }).lean(),
        Attendance.find({
          ownerId: req.ownerId,
          workerId: worker._id,
          date: { $gte: expectedCycle.cycleStart, $lte: expectedCycle.cycleEnd },
        }).lean(),
        Entry.find({
          ownerId: req.ownerId,
          workerId: worker._id,
          date: { $gte: expectedCycle.cycleStart, $lte: expectedCycle.cycleEnd },
        }).lean(),
      ]);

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
        return res.status(isAlreadyPaid ? 409 : 400).json({ message: paidCheck.message });
      }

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
          ownerId: req.ownerId,
          workerId: worker._id,
          cycleStart: expectedCycle.cycleStart,
          cycleEnd: expectedCycle.cycleEnd,
          breakdown: summary,
          payable: summary.paymentAmount,
          paidOn,
          method,
        });
      } catch (err) {
        if (err && err.code === 11000) {
          return res.status(409).json({ message: 'This salary cycle is already marked as paid.' });
        }
        throw err;
      }

      let carriedEntry = null;
      if (summary.carryForwardAmount > 0 && summary.carryForwardDate) {
        try {
          carriedEntry = await Entry.create({
            ownerId: req.ownerId,
            workerId: worker._id,
            type: 'advance',
            amount: summary.carryForwardAmount,
            date: summary.carryForwardDate,
            note: `Carried forward from ${expectedCycle.cycleStart} to ${expectedCycle.cycleEnd}`,
            carriedFrom: settlement._id,
          });
        } catch (err) {
          await Settlement.deleteOne({ _id: settlement._id, ownerId: req.ownerId });
          throw err;
        }
      }

      return res.status(201).json({
        settlement: serializeSettlement(settlement, true),
        carriedEntry: carriedEntry ? serializeEntry(carriedEntry) : null,
      });
    })
  );

  return router;
}

module.exports = { createWorkerFinanceRouter, serializeSettlement };
