const express = require('express');
const Worker = require('../models/Worker');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');
const { requireAuth } = require('../middleware/auth');
const { serializeWorker } = require('../lib/serializers');
const { findOwnedWorker, getPaidCycleStartsMap } = require('../lib/workerRepo');
const {
  asyncHandler,
  createHttpError,
  validateCategory,
  validateDateString,
  validateWorkerPayload,
} = require('../lib/validators');

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = { ownerId: req.userId };
    if (req.query.category !== undefined && req.query.category !== '') {
      const catCheck = validateCategory(req.query.category);
      if (!catCheck.ok) throw createHttpError(catCheck.message, 400);
      filter.category = catCheck.value;
    }

    const workers = await Worker.find(filter).sort({ name: 1, createdAt: 1 }).lean();
    const paidMap = await getPaidCycleStartsMap(
      req.userId,
      workers.map((w) => w._id)
    );

    return res.json({
      workers: workers.map((w) => serializeWorker(w, paidMap.get(String(w._id)) || [])),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const check = validateWorkerPayload(req.body, null);
    if (!check.ok) throw createHttpError(check.message, 400);

    const worker = await Worker.create({
      ownerId: req.userId,
      ...check.fields,
    });

    return res.status(201).json({
      worker: serializeWorker(worker, []),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const paidDocs = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .select('cycleStart')
      .lean();
    const paidCycleStarts = paidDocs.map((s) => s.cycleStart);

    return res.json({
      worker: serializeWorker(worker, paidCycleStarts),
    });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const check = validateWorkerPayload(req.body, worker);
    if (!check.ok) throw createHttpError(check.message, 400);

    const paidDocs = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .select('cycleStart')
      .lean();
    const paidCycleStarts = paidDocs.map((s) => s.cycleStart);

    const nextStartDate = check.fields.startDate !== undefined ? check.fields.startDate : worker.startDate;
    const nextCycleDay =
      check.fields.cycleStartDay !== undefined ? check.fields.cycleStartDay : worker.cycleStartDay;

    if (
      paidCycleStarts.length > 0 &&
      (nextStartDate !== worker.startDate || nextCycleDay !== worker.cycleStartDay)
    ) {
      throw createHttpError(
        'Start counting date and salary cycle day cannot change after the first salary payment.',
        409
      );
    }

    if (worker.leftDate && nextStartDate > worker.leftDate) {
      throw createHttpError("Start date cannot be after the worker's leaving date.", 400);
    }

    if (nextStartDate > worker.startDate) {
      const [hasEarlierAtt, hasEarlierEntry] = await Promise.all([
        Attendance.exists({ ownerId: req.userId, workerId: worker._id, date: { $lt: nextStartDate } }),
        Entry.exists({ ownerId: req.userId, workerId: worker._id, date: { $lt: nextStartDate } }),
      ]);
      if (hasEarlierAtt || hasEarlierEntry) {
        throw createHttpError(
          'Cannot move start date forward past existing attendance or money entries.',
          400
        );
      }
    }

    Object.assign(worker, check.fields);
    await worker.save();

    return res.json({
      worker: serializeWorker(worker, paidCycleStarts),
    });
  })
);

router.post(
  '/:id/left',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const leftCheck = validateDateString(req.body && req.body.leftDate, 'Leaving date');
    if (!leftCheck.ok) throw createHttpError(leftCheck.message, 400);

    const leftDate = leftCheck.value;
    if (leftDate < worker.startDate) {
      throw createHttpError("Leaving date cannot be before the worker's start date.", 400);
    }

    const paidDocs = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .select('cycleStart')
      .lean();
    const paidCycleStarts = paidDocs.map((s) => s.cycleStart);

    if (paidCycleStarts.some((cs) => cs > leftDate)) {
      throw createHttpError(
        'Leaving date cannot be before an already paid salary cycle.',
        400
      );
    }

    const laterEntry = await Entry.exists({
      ownerId: req.userId,
      workerId: worker._id,
      date: { $gt: leftDate },
    });
    if (laterEntry) {
      throw createHttpError(
        'Cannot set leaving date before an existing advance or extra entry.',
        400
      );
    }

    await Attendance.deleteMany({
      ownerId: req.userId,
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

router.post(
  '/:id/rejoin',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    const paidDocs = await Settlement.find({
      ownerId: req.userId,
      workerId: worker._id,
    })
      .select('cycleStart')
      .lean();
    const paidCycleStarts = paidDocs.map((s) => s.cycleStart);

    worker.leftDate = null;
    await worker.save();

    return res.json({
      worker: serializeWorker(worker, paidCycleStarts),
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const worker = await findOwnedWorker(req.params.id, req.userId);
    await Promise.all([
      Attendance.deleteMany({ ownerId: req.userId, workerId: worker._id }),
      Entry.deleteMany({ ownerId: req.userId, workerId: worker._id }),
      Settlement.deleteMany({ ownerId: req.userId, workerId: worker._id }),
      Worker.deleteOne({ _id: worker._id, ownerId: req.userId }),
    ]);

    return res.json({
      deleted: true,
      id: String(worker._id),
    });
  })
);

module.exports = router;
