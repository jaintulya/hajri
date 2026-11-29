const express = require('express');
const mongoose = require('mongoose');
const { Worker } = require('../models/Worker');
const { Attendance } = require('../models/Attendance');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { getTodayKolkata, dayOfWeek } = require('../lib/dates');
const {
  ATTENDANCE_STATUSES,
  getCycleForDate,
  validateAttendanceMark,
} = require('../lib/salary');
const { validateDateString, validateCategory } = require('../lib/validators');

async function isCyclePaidForDate(ownerId, worker, date) {
  const cycle = getCycleForDate(date, worker.cycleStartDay);
  const existing = await Settlement.exists({
    ownerId,
    workerId: worker._id,
    cycleStart: cycle.cycleStart,
  });
  return Boolean(existing);
}

function createAttendanceRouter({ jwtSecret, getToday = getTodayKolkata } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.put(
    '/',
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { workerId, date, status } = body;

      if (!workerId || !mongoose.isValidObjectId(workerId)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const worker = await Worker.findOne({ _id: workerId, ownerId: req.ownerId }).lean();
      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const today = getToday();
      const validation = validateAttendanceMark({ date, status, worker, today });
      if (!validation.ok) {
        return res.status(400).json({ message: validation.message });
      }

      if (await isCyclePaidForDate(req.ownerId, worker, date)) {
        return res.status(409).json({
          message: 'This salary cycle is already marked as paid. Reopen the payment before changing attendance.',
        });
      }

      const existing = await Attendance.findOne({
        ownerId: req.ownerId,
        workerId: worker._id,
        date,
      })
        .select('status')
        .lean();

      const updated = await Attendance.findOneAndUpdate(
        { ownerId: req.ownerId, workerId: worker._id, date },
        { $set: { status } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();

      return res.json({
        attendance: {
          id: String(updated._id),
          workerId: String(updated.workerId),
          date: updated.date,
          status: updated.status,
        },
        previousStatus: existing ? existing.status : null,
      });
    })
  );

  router.delete(
    '/',
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const workerId = req.query.workerId || body.workerId;
      const date = req.query.date || body.date;

      if (!workerId || !mongoose.isValidObjectId(workerId)) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const dateCheck = validateDateString(date, 'Date');
      if (!dateCheck.ok) {
        return res.status(400).json({ message: dateCheck.message });
      }

      const worker = await Worker.findOne({ _id: workerId, ownerId: req.ownerId }).lean();
      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      if (await isCyclePaidForDate(req.ownerId, worker, dateCheck.value)) {
        return res.status(409).json({
          message: 'This salary cycle is already marked as paid. Attendance cannot be cleared.',
        });
      }

      const deleted = await Attendance.findOneAndDelete({
        ownerId: req.ownerId,
        workerId: worker._id,
        date: dateCheck.value,
      }).lean();

      return res.json({
        cleared: true,
        workerId: String(worker._id),
        date: dateCheck.value,
        previousStatus: deleted ? deleted.status : null,
      });
    })
  );

  router.post(
    '/bulk',
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const {
        date,
        status,
        workerIds,
        category,
        overwrite = false,
        skipWeeklyOff = false,
      } = body;

      const dateCheck = validateDateString(date, 'Date');
      if (!dateCheck.ok) {
        return res.status(400).json({ message: dateCheck.message });
      }

      if (!ATTENDANCE_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid attendance status.' });
      }

      const today = getToday();
      if (
        dateCheck.value > today &&
        (status === 'present' || status === 'half' || status === 'absent')
      ) {
        return res.status(400).json({
          message:
            'Present, Half, and Absent cannot be marked on future dates. Only Paid leave and Holiday can be set in advance.',
        });
      }

      let targetWorkers = [];
      if (Array.isArray(workerIds)) {
        if (workerIds.length === 0) {
          return res.status(400).json({ message: 'Select at least one worker.' });
        }
        const uniqueIds = [...new Set(workerIds.map(String))];
        if (uniqueIds.some((id) => !mongoose.isValidObjectId(id))) {
          return res.status(404).json({ message: 'One or more workers were not found.' });
        }
        targetWorkers = await Worker.find({
          _id: { $in: uniqueIds },
          ownerId: req.ownerId,
        }).lean();

        if (targetWorkers.length !== uniqueIds.length) {
          return res.status(404).json({ message: 'One or more workers were not found.' });
        }

        const ineligible = targetWorkers.find(
          (w) =>
            w.startDate > dateCheck.value ||
            (w.leftDate && w.leftDate < dateCheck.value)
        );
        if (ineligible) {
          return res.status(400).json({
            message: `${ineligible.name} was not employed on ${dateCheck.value}.`,
          });
        }
      } else {
        const filter = {
          ownerId: req.ownerId,
          startDate: { $lte: dateCheck.value },
          $or: [{ leftDate: null }, { leftDate: { $gte: dateCheck.value } }],
        };
        if (category !== undefined && category !== '') {
          const catCheck = validateCategory(category);
          if (!catCheck.ok) {
            return res.status(400).json({ message: catCheck.message });
          }
          filter.category = catCheck.value;
        }
        targetWorkers = await Worker.find(filter).lean();
      }

      if (targetWorkers.length === 0) {
        return res.json({
          date: dateCheck.value,
          status,
          updatedCount: 0,
          skippedCount: 0,
          updatedWorkerIds: [],
          previous: [],
        });
      }

      const targetObjectIds = targetWorkers.map((w) => w._id);
      const [existingMarks, paidSettlements] = await Promise.all([
        Attendance.find({
          ownerId: req.ownerId,
          workerId: { $in: targetObjectIds },
          date: dateCheck.value,
        }).lean(),
        Settlement.find({
          ownerId: req.ownerId,
          workerId: { $in: targetObjectIds },
          cycleStart: { $lte: dateCheck.value },
          cycleEnd: { $gte: dateCheck.value },
        })
          .select('workerId')
          .lean(),
      ]);

      const markMap = new Map(existingMarks.map((m) => [String(m.workerId), m.status]));
      const paidWorkerSet = new Set(paidSettlements.map((s) => String(s.workerId)));
      const dow = dayOfWeek(dateCheck.value);

      const toUpdate = [];
      let skippedCount = 0;

      for (const worker of targetWorkers) {
        const wid = String(worker._id);
        const existingStatus = markMap.get(wid) || null;
        const isWeeklyOff =
          worker.weeklyOff !== null &&
          worker.weeklyOff !== undefined &&
          worker.weeklyOff === dow;

        if (skipWeeklyOff && isWeeklyOff) {
          skippedCount += 1;
          continue;
        }
        if (!overwrite && existingStatus !== null) {
          skippedCount += 1;
          continue;
        }

        if (paidWorkerSet.has(wid)) {
          if (Array.isArray(workerIds)) {
            return res.status(409).json({
              message: `${worker.name}'s salary cycle for ${dateCheck.value} is already paid and locked.`,
            });
          }
          skippedCount += 1;
          continue;
        }

        toUpdate.push({ worker, previousStatus: existingStatus });
      }

      if (toUpdate.length > 0) {
        const ops = toUpdate.map(({ worker }) => ({
          updateOne: {
            filter: { ownerId: req.ownerId, workerId: worker._id, date: dateCheck.value },
            update: { $set: { status } },
            upsert: true,
          },
        }));
        await Attendance.bulkWrite(ops);
      }

      return res.json({
        date: dateCheck.value,
        status,
        updatedCount: toUpdate.length,
        skippedCount,
        updatedWorkerIds: toUpdate.map(({ worker }) => String(worker._id)),
        previous: toUpdate.map(({ worker, previousStatus }) => ({
          workerId: String(worker._id),
          previousStatus,
        })),
      });
    })
  );

  return router;
}

module.exports = { createAttendanceRouter };
