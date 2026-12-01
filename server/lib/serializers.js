const {
  getOldestUnpaidCycle,
  getEmployedRange,
  normalizeWeeklyOffDays,
} = require('./salary');

function serializeUser(doc) {
  const hasGoogle = Boolean(doc.googleId);
  const hasUsername = Boolean(doc.username);
  return {
    id: String(doc._id),
    name: doc.name,
    username: doc.username || null,
    email: doc.email || null,
    authProvider: hasGoogle && hasUsername ? 'both' : hasGoogle ? 'google' : 'username',
    canChangePin: hasUsername,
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

  const weeklyOffDays = normalizeWeeklyOffDays(doc);

  return {
    id: String(doc._id),
    ownerId: String(doc.ownerId),
    name: doc.name,
    mobile: doc.mobile || null,
    category: doc.category,
    customCategory: doc.category === 'other' ? doc.customCategory || '' : '',
    role: doc.role,
    monthlySalary: doc.monthlySalary,
    cycleStartDay: doc.cycleStartDay,
    startDate: doc.startDate,
    weeklyOff: weeklyOffDays.length > 0 ? weeklyOffDays[0] : null,
    weeklyOffDays,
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

function serializeSettlement(doc, canReopen = false, worker = null) {
  const payload = {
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
  if (worker) {
    payload.worker = {
      id: String(worker._id),
      name: worker.name,
      role: worker.role,
      category: worker.category,
      customCategory: worker.category === 'other' ? worker.customCategory || '' : '',
      mobile: worker.mobile || null,
    };
  }
  return payload;
}

module.exports = {
  serializeUser,
  serializeWorker,
  serializeEntry,
  serializeSettlement,
};
