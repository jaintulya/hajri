const express = require('express');
const mongoose = require('mongoose');
const { Entry } = require('../models/Entry');
const { Settlement } = require('../models/Settlement');
const { createAuthMiddleware } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');

function createSettlementsRouter({ jwtSecret } = {}) {
  const router = express.Router();
  const requireAuth = asyncHandler(createAuthMiddleware(jwtSecret));

  router.use(requireAuth);

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Settlement not found.' });
      }

      const settlement = await Settlement.findOne({
        _id: req.params.id,
        ownerId: req.ownerId,
      }).lean();

      if (!settlement) {
        return res.status(404).json({ message: 'Settlement not found.' });
      }

      // Rule 11: Only the latest settlement can be reopened.
      const latest = await Settlement.findOne({
        ownerId: req.ownerId,
        workerId: settlement.workerId,
      })
        .sort({ cycleStart: -1 })
        .select('_id')
        .lean();

      if (!latest || String(latest._id) !== String(settlement._id)) {
        return res.status(409).json({
          message: 'Only the latest settlement can be reopened.',
        });
      }

      await Entry.deleteMany({
        ownerId: req.ownerId,
        workerId: settlement.workerId,
        carriedFrom: settlement._id,
      });

      await Settlement.deleteOne({
        _id: settlement._id,
        ownerId: req.ownerId,
      });

      return res.json({
        reopened: true,
        id: String(settlement._id),
        workerId: String(settlement.workerId),
        cycleStart: settlement.cycleStart,
      });
    })
  );

  return router;
}

module.exports = { createSettlementsRouter };
