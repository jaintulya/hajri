const { getOldestUnpaidCycle, getEmployedRange } = require('./salary');

function serializeUser(doc) {
  const hasGoogle = Boolean(doc.googleId);
  const hasPin = Boolean(doc.mobile && doc.pinHash);
  return {
    id: String(doc._id),
    name: doc.name,
    mobile: doc.mobile || null,
    email: doc.email || null,
    authProvider: hasGoogle && hasPin ? 'both' : hasGoogle ? 'google' : 'pin',
    createdAt: doc.createdAt,
  };
}

/**
 * Formats a worker document alongside computed hasSettlements and nextSalaryDate.
 */
function serializeWorker(doc, paidCycleStarts = []) {
  const oldestUnpaid = getOldestUnpaidCycle({
    startDate: doc.startDate,
    leftDate: doc.leftDate || null,
    cycleStartDay: doc.cycleStartDay,
    paidCycleStarts,
  });

  let nextSalaryDate = null;
  if (oldestUnpaid) {
    const employed = getEmployedRange({
      cycleStart: oldestUnpaid.cycleStart,
      cycleEnd: oldestUnpaid.cycleEnd,
      startDate: doc.startDate,
      leftDate: doc.leftDate || null,
    });
    nextSalaryDate = employed.employedEnd || oldestUnpaid.cycleEnd;
  }

  return {
    id: String(doc._id),
    ownerId: String(doc.ownerId),
    name: doc.name,
    mobile: doc.mobile || null,
    category: doc.category,
    role: doc.role,
    monthlySalary: doc.monthlySalary,
    cycleStartDay: doc.cycleStartDay,
    startDate: doc.startDate,
    weeklyOff: doc.weeklyOff === undefined ? null : doc.weeklyOff,
    leftDate: doc.leftDate || null,
    hasSettlements: paidCycleStarts.length > 0,
    nextSalaryDate,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function serializeEntry(doc) {
  return {
    id: String(doc._id),
    workerId: String(doc.workerId),
    type: doc.type,
    amount: doc.amount,
    date: doc.date,
    note: doc.note || '',
    carriedFrom: doc.carriedFrom ? String(doc.carriedFrom) : null,
    createdAt: doc.createdAt,
  };
}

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

module.exports = {
  serializeUser,
  serializeWorker,
  serializeEntry,
  serializeSettlement,
};
