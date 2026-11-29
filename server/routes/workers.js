const express = require('express');
const mongoose = require('mongoose');
const { Worker } = require('../models/Worker');
const { Attendance } = require('../models/Attendance');
const { Entry } = require('../models/Entry');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { getTodayKolkata } = require('../lib/dates');
const { getOldestUnpaidCycle, getEmployedRange } = require('../lib/salary');
const {
  validateText,
  validateMobile,
  validateCategory,
  validateWholeRupees,
  validateCycleStartDay,
  validateWeeklyOff,
  validateDateString,
} = require('../lib/validators');

function serializeWorker(workerDoc, paidCycleStarts = []) {
  const oldestUnpaid = getOldestUnpaidCycle({
    startDate: workerDoc.startDate,
    leftDate: workerDoc.leftDate || null,
    cycleStartDay: workerDoc.cycleStartDay,
    paidCycleStarts,
  });

  let nextSalaryDate = null;
  if (oldestUnpaid) {
    const employed = getEmployedRange({
      cycleStart: oldestUnpaid.cycleStart,
      cycleEnd: oldestUnpaid.cycleEnd,
      startDate: workerDoc.startDate,
      leftDate: workerDoc.leftDate || null,
    });
    nextSalaryDate = employed.employedEnd || oldestUnpaid.cycleEnd;
  }

  return {
    id: String(workerDoc._id),
    name: workerDoc.name,
    mobile: workerDoc.mobile || null,
    category: workerDoc.category,
    role: workerDoc.role,
    monthlySalary: workerDoc.monthlySalary,
    cycleStartDay: workerDoc.cycleStartDay,
    startDate: workerDoc.startDate,
    weeklyOff: workerDoc.weeklyOff === undefined ? null : workerDoc.weeklyOff,
    leftDate: workerDoc.leftDate || null,
    hasSettlements: paidCycleStarts.length > 0,
    nextSalaryDate,
    createdAt: workerDoc.createdAt,
    updatedAt: workerDoc.updatedAt,
  };
}

function validateWorkerPayload(body, existingWorker = null) {
  const fields = {};

  if (!existingWorker || body.name !== undefined) {
    const check = validateText(body.name, 'Worker name', 80);
    if (!check.ok) return { ok: false, message: check.message };
    fields.name = check.value;
  }

  if (!existingWorker || body.mobile !== undefined) {
    const check = validateMobile(body.mobile, { required: false });
    if (!check.ok) return { ok: false, message: check.message };
    fields.mobile = check.value;
  }

  if (!existingWorker || body.category !== undefined) {
    const check = validateCategory(body.category);
    if (!check.ok) return { ok: false, message: check.message };
    fields.category = check.value;
  }

  if (!existingWorker || body.role !== undefined) {
    const check = validateText(body.role, 'Role', 50);
    if (!check.ok) return { ok: false, message: check.message };
    fields.role = check.value;
  }

  if (!existingWorker || body.monthlySalary !== undefined) {
    const check = validateWholeRupees(body.monthlySalary, 'Monthly salary');
    if (!check.ok) return { ok: false, message: check.message };
    fields.monthlySalary = check.value;
  }

  if (!existingWorker || body.cycleStartDay !== undefined) {
    const check = validateCycleStartDay(body.cycleStartDay);
    if (!check.ok) return { ok: false, message: check.message };
    fields.cycleStartDay = check.value;
  }

  if (!existingWorker || body.startDate !== undefined) {
    const check = validateDateString(body.startDate, 'Start date');
    if (!check.ok) return { ok: false, message: check.message };
    fields.startDate = check.value;
  }

  if (!existingWorker || body.weeklyOff !== undefined) {
    const check = validateWeeklyOff(body.weeklyOff);
    if (!check.ok) return { ok: false, message: check.message };
    fields.weeklyOff = check.value;
  }

  return { ok: true, fields };
}

function createWorkersRouter({ jwtSecret, getToday = getTodayKolkata } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const filter = { ownerId: req.ownerId };
      if (req.query.category !== undefined && req.query.category !== '') {
        const catCheck = validateCategory(req.query.category);
        if (!catCheck.ok) {
          return res.status(400).json({ message: catCheck.message });
        }
        filter.category = catCheck.value;
      }

      const workers = await Worker.find(filter).sort({ name: 1 }).lean();
      const settlements = await Settlement.find({ ownerId: req.ownerId })
        .select('workerId cycleStart')
        .lean();

      const paidByWorker = new Map();
      for (const s of settlements) {
        const key = String(s.workerId);
        if (!paidByWorker.has(key)) paidByWorker.set(key, []);
        paidByWorker.get(key).push(s.cycleStart);
      }

      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      let serialized = workers.map((w) => serializeWorker(w, paidByWorker.get(String(w._id)) || []));

      if (search) {
        serialized = serialized.filter(
          (w) =>
            w.name.toLowerCase().includes(search) ||
            w.role.toLowerCase().includes(search) ||
            (w.mobile && w.mobile.includes(search))
        );
      }

      // Active workers first (sorted by name), then left workers (most recently left first).
      serialized.sort((a, b) => {
        const aLeft = a.leftDate ? 1 : 0;
        const bLeft = b.leftDate ? 1 : 0;
        if (aLeft !== bLeft) return aLeft - bLeft;
        if (aLeft === 1 && a.leftDate !== b.leftDate) {
          return b.leftDate.localeCompare(a.leftDate);
        }
        return a.name.localeCompare(b.name);
      });

      return res.json({ workers: serialized });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const parsed = validateWorkerPayload(body, null);
      if (!parsed.ok) {
        return res.status(400).json({ message: parsed.message });
      }

      const worker = await Worker.create({
        ownerId: req.ownerId,
        ...parsed.fields,
        leftDate: null,
      });

      return res.status(201).json({
        worker: serializeWorker(worker, []),
      });
    })
  );

  router.get(
    '/:id',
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

      const settlements = await Settlement.find({
        ownerId: req.ownerId,
        workerId: worker._id,
      })
        .select('cycleStart')
        .lean();

      const paidCycleStarts = settlements.map((s) => s.cycleStart);
      return res.json({
        worker: serializeWorker(worker, paidCycleStarts),
      });
    })
  );

  router.put(
    '/:id',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      });

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const parsed = validateWorkerPayload(body, worker);
      if (!parsed.ok) {
        return res.status(400).json({ message: parsed.message });
      }

      const settlements = await Settlement.find({
        ownerId: req.ownerId,
        workerId: worker._id,
      })
        .select('cycleStart')
        .lean();
      const paidCycleStarts = settlements.map((s) => s.cycleStart);
      const hasSettlements = paidCycleStarts.length > 0;

      // Rule 12: After the first settlement, startDate and cycleStartDay cannot change.
      if (hasSettlements) {
        if (parsed.fields.startDate !== undefined && parsed.fields.startDate !== worker.startDate) {
          return res.status(400).json({
            message: 'Start date cannot be changed after the first salary payment.',
          });
        }
        if (
          parsed.fields.cycleStartDay !== undefined &&
          parsed.fields.cycleStartDay !== worker.cycleStartDay
        ) {
          return res.status(400).json({
            message: 'Salary cycle start day cannot be changed after the first salary payment.',
          });
        }
      }

      const nextStartDate = parsed.fields.startDate !== undefined ? parsed.fields.startDate : worker.startDate;
      if (worker.leftDate && nextStartDate > worker.leftDate) {
        return res.status(400).json({
          message: 'Start date cannot be after the worker\'s leaving date.',
        });
      }

      if (nextStartDate > worker.startDate) {
        const [hasEarlierAttendance, hasEarlierEntry] = await Promise.all([
          Attendance.exists({
            ownerId: req.ownerId,
            workerId: worker._id,
            date: { $lt: nextStartDate },
          }),
          Entry.exists({
            ownerId: req.ownerId,
            workerId: worker._id,
            date: { $lt: nextStartDate },
          }),
        ]);
        if (hasEarlierAttendance || hasEarlierEntry) {
          return res.status(400).json({
            message: 'Start date cannot be moved after existing attendance or money entries.',
          });
        }
      }

      Object.assign(worker, parsed.fields);
      await worker.save();

      return res.json({
        worker: serializeWorker(worker, paidCycleStarts),
      });
    })
  );

  router.post(
    '/:id/left',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      });

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      let leftDate = getToday();
      if (body.leftDate !== undefined) {
        const dateCheck = validateDateString(body.leftDate, 'Leaving date');
        if (!dateCheck.ok) {
          return res.status(400).json({ message: dateCheck.message });
        }
        leftDate = dateCheck.value;
      }

      if (leftDate < worker.startDate) {
        return res.status(400).json({
          message: 'Leaving date cannot be before the worker\'s start date.',
        });
      }

      const [settlements, hasLaterEntry] = await Promise.all([
        Settlement.find({
          ownerId: req.ownerId,
          workerId: worker._id,
        })
          .select('cycleStart')
          .lean(),
        Entry.exists({
          ownerId: req.ownerId,
          workerId: worker._id,
          date: { $gt: leftDate },
        }),
      ]);
      const paidCycleStarts = settlements.map((s) => s.cycleStart);

      const hasPaidCycleAfterLeft = paidCycleStarts.some((cs) => cs > leftDate);
      if (hasPaidCycleAfterLeft) {
        return res.status(400).json({
          message: 'Leaving date cannot be before an already paid salary cycle.',
        });
      }

      if (hasLaterEntry) {
        return res.status(400).json({
          message: 'Cannot set leaving date before an existing advance or extra entry.',
        });
      }

      // Clean up any pre-marked future leaves/holidays beyond the leaving date.
      await Attendance.deleteMany({
        ownerId: req.ownerId,
        workerId: worker._id,
        date: { $gt: leftDate },
      });

      worker.leftDate = leftDate;
      await worker.save();

      return res.json({
        worker: serializeWorker(worker, paidCycleStarts),
      });
    })
  );

  return router;
}

module.exports = { createWorkersRouter, serializeWorker };
