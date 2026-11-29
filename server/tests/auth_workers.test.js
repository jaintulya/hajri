const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { User } = require('../models/User');
const { Settlement } = require('../models/Settlement');
const {
  TEST_JWT_SECRET,
  connectTestDb,
  disconnectTestDb,
  startTestApp,
  apiRequest,
} = require('./helpers/db');

let serverCtx;

test.before(async () => {
  await connectTestDb();
  serverCtx = await startTestApp({
    loginLimiterOptions: { max: 4, windowMs: 60 * 1000 },
  });
});

test.after(async () => {
  if (serverCtx) {
    await serverCtx.close();
  }
  await disconnectTestDb();
});

test('Auth: register hashes PIN, signs 30d token, rejects invalid inputs and duplicate mobile', async () => {
  const { baseUrl } = serverCtx;

  // Invalid inputs
  const badMobile = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Ramesh', mobile: '12345', pin: '123456' },
  });
  assert.equal(badMobile.status, 400);
  assert.equal(typeof badMobile.body.message, 'string');

  const badPin = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Ramesh', mobile: '9876543210', pin: '12ab' },
  });
  assert.equal(badPin.status, 400);

  // Valid register
  const reg = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Ramesh Patel', mobile: '9876543210', pin: '123456' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.name, 'Ramesh Patel');
  assert.equal(reg.body.user.mobile, '9876543210');
  assert.equal(reg.body.user.pinHash, undefined);
  assert.ok(reg.body.token);

  // Verify 30d expiry
  const decoded = jwt.verify(reg.body.token, TEST_JWT_SECRET);
  const ttlSeconds = decoded.exp - decoded.iat;
  assert.equal(ttlSeconds, 30 * 24 * 60 * 60);

  // Verify PIN hashed in DB
  const dbUser = await User.findOne({ mobile: '9876543210' }).lean();
  assert.notEqual(dbUser.pinHash, '123456');
  assert.ok(dbUser.pinHash.startsWith('$2'));

  // Duplicate mobile rejected
  const dup = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Duplicate', mobile: '9876543210', pin: '654321' },
  });
  assert.equal(dup.status, 409);

  // /auth/me works with token and rejects missing/bad token
  const meOk = await apiRequest(baseUrl, '/api/auth/me', { token: reg.body.token });
  assert.equal(meOk.status, 200);
  assert.equal(meOk.body.user.id, reg.body.user.id);

  const meNoAuth = await apiRequest(baseUrl, '/api/auth/me');
  assert.equal(meNoAuth.status, 401);

  const meBadAuth = await apiRequest(baseUrl, '/api/auth/me', { token: 'bad.token.here' });
  assert.equal(meBadAuth.status, 401);
});

test('Auth: login succeeds, rejects wrong PIN, and enforces rate limit', async () => {
  const { baseUrl } = serverCtx;

  await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Sunita', mobile: '9111111111', pin: '246810' },
  });

  const ok = await apiRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { mobile: '9111111111', pin: '246810' },
  });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);

  // Use remaining rate-limit quota (max 4 in this test app)
  const fail1 = await apiRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { mobile: '9111111111', pin: '000000' },
  });
  assert.equal(fail1.status, 401);

  const fail2 = await apiRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { mobile: '9111111111', pin: '000000' },
  });
  assert.equal(fail2.status, 401);

  const fail3 = await apiRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { mobile: '9111111111', pin: '000000' },
  });
  assert.equal(fail3.status, 401);

  // 5th attempt triggers 429 rate limit
  const limited = await apiRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { mobile: '9111111111', pin: '246810' },
  });
  assert.equal(limited.status, 429);
  assert.equal(typeof limited.body.message, 'string');
});

test('Workers API: CRUD, validation, Rule 12 lock after settlement, mark left, and owner isolation', async () => {
  const { baseUrl } = serverCtx;

  const ownerA = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Owner A', mobile: '9222222221', pin: '111111' },
  });
  const ownerB = await apiRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'Owner B', mobile: '9222222222', pin: '222222' },
  });
  const tokenA = ownerA.body.token;
  const tokenB = ownerB.body.token;

  // Reject unauthenticated access
  const unauthWorkers = await apiRequest(baseUrl, '/api/workers');
  assert.equal(unauthWorkers.status, 401);

  // Validation checks
  const badSalary = await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Geeta',
      category: 'house',
      role: 'Cook',
      monthlySalary: 9000.5,
      cycleStartDay: 5,
      startDate: '2026-11-05',
      weeklyOff: 0,
    },
  });
  assert.equal(badSalary.status, 400);

  const badDate = await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Geeta',
      category: 'house',
      role: 'Cook',
      monthlySalary: 9000,
      cycleStartDay: 5,
      startDate: '2026-02-29',
      weeklyOff: 0,
    },
  });
  assert.equal(badDate.status, 400);

  // Create two workers for Owner A
  const create1 = await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Geeta Devi',
      mobile: '9333333333',
      category: 'house',
      role: 'Cook',
      monthlySalary: 9000,
      cycleStartDay: 5,
      startDate: '2026-11-05',
      weeklyOff: 0,
    },
  });
  assert.equal(create1.status, 201);
  const w1 = create1.body.worker;
  assert.equal(w1.nextSalaryDate, '2026-12-04');
  assert.equal(w1.hasSettlements, false);

  const create2 = await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Mahesh',
      category: 'business',
      role: 'Shop helper',
      monthlySalary: 12000,
      cycleStartDay: 1,
      startDate: '2026-11-01',
      weeklyOff: null,
    },
  });
  assert.equal(create2.status, 201);

  // Owner B creates a worker
  await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: tokenB,
    body: {
      name: 'Other Worker',
      category: 'house',
      role: 'Driver',
      monthlySalary: 15000,
      cycleStartDay: 1,
      startDate: '2026-11-01',
    },
  });

  // Owner A list + search + category filter
  const listAllA = await apiRequest(baseUrl, '/api/workers', { token: tokenA });
  assert.equal(listAllA.status, 200);
  assert.equal(listAllA.body.workers.length, 2);

  const listHouseA = await apiRequest(baseUrl, '/api/workers?category=house&search=geeta', {
    token: tokenA,
  });
  assert.equal(listHouseA.body.workers.length, 1);
  assert.equal(listHouseA.body.workers[0].id, w1.id);

  // Owner B cannot read, edit, or mark left on Owner A's worker
  const bGet = await apiRequest(baseUrl, `/api/workers/${w1.id}`, { token: tokenB });
  assert.equal(bGet.status, 404);

  const bPut = await apiRequest(baseUrl, `/api/workers/${w1.id}`, {
    method: 'PUT',
    token: tokenB,
    body: { monthlySalary: 1000 },
  });
  assert.equal(bPut.status, 404);

  const bLeft = await apiRequest(baseUrl, `/api/workers/${w1.id}/left`, {
    method: 'POST',
    token: tokenB,
    body: { leftDate: '2026-11-25' },
  });
  assert.equal(bLeft.status, 404);

  // Before settlement, startDate and cycleStartDay CAN be changed
  const updateBefore = await apiRequest(baseUrl, `/api/workers/${w1.id}`, {
    method: 'PUT',
    token: tokenA,
    body: {
      startDate: '2026-11-10',
      cycleStartDay: 10,
      monthlySalary: 9500,
    },
  });
  assert.equal(updateBefore.status, 200);
  assert.equal(updateBefore.body.worker.startDate, '2026-11-10');
  assert.equal(updateBefore.body.worker.cycleStartDay, 10);
  assert.equal(updateBefore.body.worker.nextSalaryDate, '2026-12-09');

  // Insert a settlement to verify Rule 12 lock
  await Settlement.create({
    ownerId: ownerA.body.user.id,
    workerId: w1.id,
    cycleStart: '2026-11-10',
    cycleEnd: '2026-12-09',
    breakdown: { payable: 9500 },
    payable: 9500,
    paidOn: '2026-12-09',
    method: 'cash',
  });

  // Changing startDate or cycleStartDay after settlement fails
  const changeStartAfter = await apiRequest(baseUrl, `/api/workers/${w1.id}`, {
    method: 'PUT',
    token: tokenA,
    body: { startDate: '2026-11-11' },
  });
  assert.equal(changeStartAfter.status, 400);

  const changeCycleAfter = await apiRequest(baseUrl, `/api/workers/${w1.id}`, {
    method: 'PUT',
    token: tokenA,
    body: { cycleStartDay: 15 },
  });
  assert.equal(changeCycleAfter.status, 400);

  // Changing salary (with unchanged startDate/cycleStartDay) succeeds after settlement
  const changeSalaryAfter = await apiRequest(baseUrl, `/api/workers/${w1.id}`, {
    method: 'PUT',
    token: tokenA,
    body: {
      startDate: '2026-11-10',
      cycleStartDay: 10,
      monthlySalary: 10000,
    },
  });
  assert.equal(changeSalaryAfter.status, 200);
  assert.equal(changeSalaryAfter.body.worker.monthlySalary, 10000);
  assert.equal(changeSalaryAfter.body.worker.hasSettlements, true);
  assert.equal(changeSalaryAfter.body.worker.nextSalaryDate, '2027-01-09');

  // Marking left before startDate fails
  const badLeft = await apiRequest(baseUrl, `/api/workers/${w1.id}/left`, {
    method: 'POST',
    token: tokenA,
    body: { leftDate: '2026-11-01' },
  });
  assert.equal(badLeft.status, 400);

  // Valid leftDate
  const goodLeft = await apiRequest(baseUrl, `/api/workers/${w1.id}/left`, {
    method: 'POST',
    token: tokenA,
    body: { leftDate: '2026-12-20' },
  });
  assert.equal(goodLeft.status, 200);
  assert.equal(goodLeft.body.worker.leftDate, '2026-12-20');
  assert.equal(goodLeft.body.worker.nextSalaryDate, '2026-12-20');
});
