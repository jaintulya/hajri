const express = require('express');
const { Worker } = require('../models/Worker');
const { Attendance } = require('../models/Attendance');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { getTodayKolkata, dayOfWeek } = require('../lib/dates');
const { getCycleForDate } = require('../lib/salary');
const { validateDateString, validateCategory } = require('../lib/validators');

function createTodayRouter({ jwtSecret, getToday = getTodayKolkata } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const today = getToday();
      let targetDate = today;

      if (req.query.date !== undefined && req.query.date !== '') {
        const dateCheck = validateDateString(req.query.date, 'Date');
        if (!dateCheck.ok) {
          return res.status(400).json({ message: dateCheck.message });
        }
        targetDate = dateCheck.value;
      }

      const workerFilter = {
        ownerId: req.ownerId,
        startDate: { $lte: targetDate },
        $or: [{ leftDate: null }, { leftDate: { $gte: targetDate } }],
      };

      if (req.query.category !== undefined && req.query.category !== '') {
        const catCheck = validateCategory(req.query.category);
        if (!catCheck.ok) {
          return res.status(400).json({ message: catCheck.message });
        }
        workerFilter.category = catCheck.value;
      }

      const workers = await Worker.find(workerFilter).sort({ name: 1 }).lean();
      const workerIds = workers.map((w) => w._id);

      const [attendanceRows, settlements] = await Promise.all([
        workerIds.length > 0
          ? Attendance.find({
              ownerId: req.ownerId,
              workerId: { $in: workerIds },
              date: targetDate,
            }).lean()
          : [],
        workerIds.length > 0
          ? Settlement.find({
              ownerId: req.ownerId,
              workerId: { $in: workerIds },
              cycleStart: { $lte: targetDate },
              cycleEnd: { $gte: targetDate },
            })
              .select('workerId cycleStart')
              .lean()
          : [],
      ]);

      const statusByWorker = new Map();
      for (const row of attendanceRows) {
        statusByWorker.set(String(row.workerId), row.status);
      }

      const lockedByWorker = new Set();
      for (const s of settlements) {
        lockedByWorker.add(String(s.workerId));
      }

      const dow = dayOfWeek(targetDate);
      let marked = 0;
      let pending = 0;
      let weeklyOffUnmarked = 0;

      const items = workers.map((w) => {
        const id = String(w._id);
        const status = statusByWorker.get(id) || null;
        const isWeeklyOff = w.weeklyOff !== null && w.weeklyOff !== undefined && w.weeklyOff === dow;
        const cycle = getCycleForDate(targetDate, w.cycleStartDay);
        const isLocked = lockedByWorker.has(id);

        if (status) {
          marked += 1;
        } else if (isWeeklyOff) {
          weeklyOffUnmarked += 1;
        } else {
          pending += 1;
        }

        return {
          id,
          name: w.name,
          category: w.category,
          role: w.role,
          monthlySalary: w.monthlySalary,
          weeklyOff: w.weeklyOff === undefined ? null : w.weeklyOff,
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
        counts: {
          total: items.length,
          marked,
          pending,
          weeklyOffUnmarked,
        },
        workers: items,
      });
    })
  );

  return router;
}

module.exports = { createTodayRouter };
