const express = require('express');
const mongoose = require('mongoose');
const { Worker } = require('../models/Worker');
const { Entry } = require('../models/Entry');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { getCycleForDate } = require('../lib/salary');

function createEntriesRouter({ jwtSecret } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Entry not found.' });
      }

      const entry = await Entry.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      }).lean();

      if (!entry) {
        return res.status(404).json({ message: 'Entry not found.' });
      }

      if (entry.carriedFrom) {
        return res.status(409).json({
          message:
            'This advance was carried forward from a paid cycle. Reopen that settlement to remove it.',
        });
      }

      const worker = await Worker.findOne({
        _id: entry.workerId,
        ownerId: req.ownerId,
      }).lean();

      if (!worker) {
        return res.status(404).json({ message: 'Worker not found.' });
      }

      const cycle = getCycleForDate(entry.date, worker.cycleStartDay);
      const paidCycle = await Settlement.exists({
        ownerId: req.ownerId,
        workerId: worker._id,
        cycleStart: cycle.cycleStart,
      });
      if (paidCycle) {
        return res.status(409).json({
          message: 'This salary cycle is already marked as paid. Entries cannot be deleted.',
        });
      }

      await Entry.deleteOne({ _id: entry._id, ownerId: req.ownerId });

      return res.json({
        deleted: true,
        id: String(entry._id),
      });
    })
  );

  return router;
}

module.exports = { createEntriesRouter };
