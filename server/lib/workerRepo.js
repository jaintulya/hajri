const mongoose = require('mongoose');
const Worker = require('../models/Worker');
const Settlement = require('../models/Settlement');
const { getCycleForDate } = require('./salary');
const { createHttpError } = require('./validators');

/**
 * Fetches a worker only if it belongs to ownerId, throwing 404 otherwise.
 */
async function findOwnedWorker(workerId, ownerId) {
  if (!mongoose.isValidObjectId(workerId)) {
    throw createHttpError('Worker not found.', 404);
  }
  const worker = await Worker.findOne({ _id: workerId, ownerId });
  if (!worker) {
    throw createHttpError('Worker not found.', 404);
  }
  return worker;
}

/**
 * Loads paid cycleStart strings keyed by workerId string in a single batched query.
 */
async function getPaidCycleStartsMap(ownerId, workerIds) {
  const map = new Map();
  if (!workerIds.length) return map;

  const settlements = await Settlement.find({
    ownerId,
    workerId: { $in: workerIds },
  })
    .select('workerId cycleStart')
    .lean();

  for (const s of settlements) {
    const key = String(s.workerId);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(s.cycleStart);
  }
  return map;
}

/**
 * Returns true if the salary cycle containing `dateStr` is already settled.
 */
async function isCyclePaidForDate(ownerId, worker, dateStr) {
  const cycle = getCycleForDate(dateStr, worker.cycleStartDay);
  const exists = await Settlement.exists({
    ownerId,
    workerId: worker._id,
    cycleStart: cycle.cycleStart,
  });
  return Boolean(exists);
}

module.exports = {
  findOwnedWorker,
  getPaidCycleStartsMap,
  isCyclePaidForDate,
};
