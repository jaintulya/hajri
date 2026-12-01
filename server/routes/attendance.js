const express = require('express');
const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const Attendance = require('../models/Attendance');
const { requireAuth } = require('../middleware/auth');
const { dayOfWeek, getTodayKolkata } = require('../lib/dates');
const {
  ATTENDANCE_STATUSES,
  getCycleForDate,
  normalizeWeeklyOffDays,
  validateAttendanceMark,
} = require('../lib/salary');
const {
  findOwnedWorker,
  getPaidCycleStartsMap,
  isCyclePaidForDate,
} = require('../lib/workerRepo');
const {
  asyncHandler,
  createHttpError,
  validateCategory,
  validateDateString,
} = require('../lib/validators');

const todayRouter = express.Router();
todayRouter.use(requireAuth);

todayRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const today = getTodayKolkata();
    let targetDate = today;

    if (req.query.date !== undefined && req.query.date !== '') {
      const dc = validateDateString(req.query.date, 'Date');
      if (!dc.ok) throw createHttpError(dc.message, 400);
      targetDate = dc.value;
    }

    const filter = {
      ownerId: req.userId,
      startDate: { $lte: targetDate },
      $or: [{ leftDate: null }, { leftDate: { $gte: targetDate } }],
    };

    if (req.query.category !== undefined && req.query.category !== '') {
      const catCheck = validateCategory(req.query.category);
      if (!catCheck.ok) throw createHttpError(catCheck.message, 400);
      filter.category = catCheck.value;
    }

    const workers = await Worker.find(filter).sort({ name: 1, createdAt: 1 }).lean();
    const workerIds = workers.map((w) => w._id);

    const [attendanceDocs, paidMap] = await Promise.all([
      workerIds.length
        ? Attendance.find({
            ownerId: req.userId,
            workerId: { $in: workerIds },
            date: targetDate,
          })
            .select('workerId status')
            .lean()
        : [],
      getPaidCycleStartsMap(req.userId, workerIds),
    ]);

    const attMap = new Map(attendanceDocs.map((a) => [String(a.workerId), a.status]));
    const dow = dayOfWeek(targetDate);

    let marked = 0;
    let pending = 0;
    let weeklyOffUnmarked = 0;

    const items = workers.map((w) => {
      const wIdStr = String(w._id);
      const status = attMap.get(wIdStr) || null;
      const weeklyOffDays = normalizeWeeklyOffDays(w);
      const isWeeklyOff = weeklyOffDays.includes(dow);
      const cycle = getCycleForDate(targetDate, w.cycleStartDay);
      const paidCycles = paidMap.get(wIdStr) || [];
      const isLocked = paidCycles.includes(cycle.cycleStart);

      if (status) marked += 1;
      else if (isWeeklyOff) weeklyOffUnmarked += 1;
      else pending += 1;

      return {
        id: wIdStr,
        name: w.name,
        category: w.category,
        customCategory: w.category === 'other' ? w.customCategory || '' : '',
        role: w.role,
        monthlySalary: w.monthlySalary,
        weeklyOff: weeklyOffDays.length > 0 ? weeklyOffDays[0] : null,
        weeklyOffDays,
        isWeeklyOff,
        startDate: w.startDate,
        leftDate: w.leftDate || null,
        cycleStart: cycle.cycleStart,
        cycleEnd: cycle.cycleEnd,
        status,
        isLocked,
      };
    });

    return res.json({
      date: targetDate,
      today,
      isFuture: targetDate > today,
      counts: { total: items.length, marked, pending, weeklyOffUnmarked },
      workers: items,
    });
  })
);

const attendanceRouter = express.Router();
attendanceRouter.use(requireAuth);

attendanceRouter.put(
  '/',
  asyncHandler(async (req, res) => {
    const today = getTodayKolkata();
    const { workerId, date, status } = req.body || {};

    const worker = await findOwnedWorker(workerId, req.userId);
    const check = validateAttendanceMark({ date, status, worker, today });
    if (!check.ok) throw createHttpError(check.message, 400);

    if (await isCyclePaidForDate(req.userId, worker, date)) {
      throw createHttpError(
        'This salary cycle is already marked as paid. Reopen the payment before changing attendance.',
        409
      );
    }

    const existing = await Attendance.findOne({
      ownerId: req.userId,
      workerId: worker._id,
      date,
    }).lean();
    const previousStatus = existing ? existing.status : null;

    const record = await Attendance.findOneAndUpdate(
      { ownerId: req.userId, workerId: worker._id, date },
      { $set: { status }, $setOnInsert: { ownerId: req.userId, workerId: worker._id, date } },
      { upsert: true, new: true, runValidators: true }
    );

    return res.json({
      attendance: {
        id: String(record._id),
        workerId: String(record.workerId),
        date: record.date,
        status: record.status,
      },
      previousStatus,
    });
  })
);

attendanceRouter.delete(
  '/',
  asyncHandler(async (req, res) => {
    const workerId = req.query.workerId || (req.body && req.body.workerId);
    const date = req.query.date || (req.body && req.body.date);

    const worker = await findOwnedWorker(workerId, req.userId);
    const dc = validateDateString(date, 'Date');
    if (!dc.ok) throw createHttpError(dc.message, 400);

    if (await isCyclePaidForDate(req.userId, worker, dc.value)) {
      throw createHttpError(
        'This salary cycle is already marked as paid. Attendance cannot be cleared.',
        409
      );
    }

    const existing = await Attendance.findOneAndDelete({
      ownerId: req.userId,
      workerId: worker._id,
      date: dc.value,
    }).lean();

    return res.json({
      cleared: true,
      workerId: String(worker._id),
      date: dc.value,
      previousStatus: existing ? existing.status : null,
    });
  })
);

attendanceRouter.post(
  '/bulk',
  asyncHandler(async (req, res) => {
    const today = getTodayKolkata();
    const {
      date,
      status,
      workerIds,
      category,
      overwrite = false,
      skipWeeklyOff = false,
    } = req.body || {};

    const dc = validateDateString(date, 'Date');
    if (!dc.ok) throw createHttpError(dc.message, 400);
    const targetDate = dc.value;

    if (!ATTENDANCE_STATUSES.includes(status)) {
      throw createHttpError('Invalid attendance status.', 400);
    }
    if (
      targetDate > today &&
      (status === 'present' || status === 'half' || status === 'absent')
    ) {
      throw createHttpError(
        'Present, Half, and Absent cannot be marked on future dates. Only Paid leave and Holiday can be set in advance.',
        400
      );
    }

    let targets;
    if (Array.isArray(workerIds)) {
      if (workerIds.some((id) => !mongoose.isValidObjectId(id))) {
        throw createHttpError('One or more workers were not found.', 404);
      }
      const uniqueIds = [...new Set(workerIds.map(String))];
      const found = uniqueIds.length
        ? await Worker.find({ _id: { $in: uniqueIds }, ownerId: req.userId })
            .sort({ name: 1 })
            .lean()
        : [];
      if (found.length !== uniqueIds.length) {
        throw createHttpError('One or more workers were not found.', 404);
      }
      targets = found;
    } else {
      const filter = {
        ownerId: req.userId,
        startDate: { $lte: targetDate },
        $or: [{ leftDate: null }, { leftDate: { $gte: targetDate } }],
      };
      if (category !== undefined && category !== '') {
        const catCheck = validateCategory(category);
        if (!catCheck.ok) throw createHttpError(catCheck.message, 400);
        filter.category = catCheck.value;
      }
      targets = await Worker.find(filter).sort({ name: 1 }).lean();
    }

    const activeTargets = targets.filter(
      (w) => w.startDate <= targetDate && (!w.leftDate || w.leftDate >= targetDate)
    );
    const targetObjectIds = activeTargets.map((w) => w._id);

    const [existingDocs, paidMap] = await Promise.all([
      targetObjectIds.length
        ? Attendance.find({
            ownerId: req.userId,
            workerId: { $in: targetObjectIds },
            date: targetDate,
          })
            .select('workerId status')
            .lean()
        : [],
      getPaidCycleStartsMap(req.userId, targetObjectIds),
    ]);

    const existingMap = new Map(existingDocs.map((d) => [String(d.workerId), d.status]));
    const dow = dayOfWeek(targetDate);
    const previous = [];
    const ops = [];

    for (const w of activeTargets) {
      const wIdStr = String(w._id);
      const cycle = getCycleForDate(targetDate, w.cycleStartDay);
      const paidCycles = paidMap.get(wIdStr) || [];
      if (paidCycles.includes(cycle.cycleStart)) continue;

      const isWeeklyOff = normalizeWeeklyOffDays(w).includes(dow);
      if (skipWeeklyOff && isWeeklyOff) continue;

      const prevStatus = existingMap.has(wIdStr) ? existingMap.get(wIdStr) : null;
      if (!overwrite && prevStatus !== null) continue;
      if (prevStatus === status) continue;

      previous.push({ workerId: wIdStr, previousStatus: prevStatus });
      ops.push({
        updateOne: {
          filter: { ownerId: req.userId, workerId: w._id, date: targetDate },
          update: {
            $set: { status },
            $setOnInsert: { ownerId: req.userId, workerId: w._id, date: targetDate },
          },
          upsert: true,
        },
      });
    }

    if (ops.length > 0) {
      await Attendance.bulkWrite(ops, { ordered: true });
    }

    return res.json({
      date: targetDate,
      status,
      updatedCount: ops.length,
      previous,
    });
  })
);

module.exports = { todayRouter, attendanceRouter };
