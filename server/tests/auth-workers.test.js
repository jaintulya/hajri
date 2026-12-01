const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { connectDb, disconnectDb } = require('../config/db');
const { createApp } = require('../app');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');
const { getTestMongoUri, listenApp, clearAllTestData, apiJson } = require('./helpers');

test.describe('Phase 2: Auth & Workers API (MongoDB Atlas integration)', () => {
  let server;
  let baseUrl;

  test.before(async () => {
    await connectDb(getTestMongoUri());
    await Promise.all([
      User.syncIndexes(),
      Attendance.syncIndexes(),
      Settlement.syncIndexes(),
    ]);
    await clearAllTestData();

    const app = createApp();
    const listening = await listenApp(app);
    server = listening.server;
    baseUrl = listening.baseUrl;
  });

  test.after(async () => {
    await clearAllTestData();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDb();
  });

  test('Register, duplicate mobile guard, PIN hashing, 30-day JWT, login, and /auth/me', async () => {
    await clearAllTestData();

    // Validation errors
    const badMobile = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Raju', mobile: '12345', pin: '123456' },
    });
    assert.equal(badMobile.status, 400);
    assert.ok(badMobile.data.message);

    const badPin = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Raju', mobile: '9876543210', pin: '12ab' },
    });
    assert.equal(badPin.status, 400);

    // Register valid owner
    const reg = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: '  Raju Sharma ', mobile: '9876543210', pin: '123456' },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    assert.equal(reg.data.user.name, 'Raju Sharma');
    assert.equal(reg.data.user.mobile, '9876543210');
    assert.equal(reg.data.user.pinHash, undefined);

    const decoded = jwt.verify(reg.data.token, process.env.JWT_SECRET);
    assert.equal(decoded.sub, reg.data.user.id);
    assert.equal(decoded.exp - decoded.iat, 30 * 24 * 60 * 60);

    const storedUser = await User.findById(reg.data.user.id).lean();
    assert.notEqual(storedUser.pinHash, '123456');

    // Duplicate mobile
    const dup = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Someone Else', mobile: '9876543210', pin: '654321' },
    });
    assert.equal(dup.status, 409);

    // Wrong PIN & unknown mobile
    const wrongPin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { mobile: '9876543210', pin: '000000' },
    });
    assert.equal(wrongPin.status, 401);

    const missingUser = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { mobile: '9000000000', pin: '123456' },
    });
    assert.equal(missingUser.status, 401);

    // Valid login + /me
    const login = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { mobile: '9876543210', pin: '123456' },
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    const unauthMe = await apiJson(baseUrl, '/api/auth/me');
    assert.equal(unauthMe.status, 401);

    const me = await apiJson(baseUrl, '/api/auth/me', { token: login.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.id, reg.data.user.id);
    assert.equal(me.data.user.mobile, '9876543210');
  });

  test('Login route enforces rate limiting (429 after threshold)', async (t) => {
    const limitedApp = createApp({ loginLimit: 3 });
    const limited = await listenApp(limitedApp);
    t.after(() => new Promise((resolve) => limited.server.close(resolve)));

    for (let i = 0; i < 3; i += 1) {
      const attempt = await apiJson(limited.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { mobile: '9876543210', pin: '999999' },
      });
      assert.equal(attempt.status, 401);
    }

    const blocked = await apiJson(limited.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { mobile: '9876543210', pin: '999999' },
    });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.data.message);
  });

  test('Google Sign-In verifies token config, allows multiple mobile-less Google owners, and isolates data', async (t) => {
    await clearAllTestData();

    // Without GOOGLE_CLIENT_ID configured, real Google verifier returns 503 plain message
    const prevGoogleClient = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    t.after(() => {
      if (prevGoogleClient !== undefined) process.env.GOOGLE_CLIENT_ID = prevGoogleClient;
      else delete process.env.GOOGLE_CLIENT_ID;
    });
    const unconfigured = await apiJson(baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { idToken: 'any-token' },
    });
    assert.equal(unconfigured.status, 503);
    assert.match(unconfigured.data.message, /Google Sign-In/i);

    const { createHttpError } = require('../lib/validators');
    const googleApp = createApp({
      verifyGoogleToken: async ({ idToken }) => {
        if (idToken === 'valid-g1') {
          return { sub: 'g-sub-1', email: 'tulya.one@example.com', name: 'Tulya One' };
        }
        if (idToken === 'valid-g2') {
          return { sub: 'g-sub-2', email: 'tulya.two@example.com', name: 'Tulya Two' };
        }
        throw createHttpError('Invalid or expired Google sign-in token.', 401);
      },
    });
    const googleSrv = await listenApp(googleApp);
    t.after(() => new Promise((resolve) => googleSrv.server.close(resolve)));

    const badGoogle = await apiJson(googleSrv.baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { idToken: 'tampered' },
    });
    assert.equal(badGoogle.status, 401);

    const g1First = await apiJson(googleSrv.baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { idToken: 'valid-g1' },
    });
    assert.equal(g1First.status, 201);
    assert.equal(g1First.data.user.email, 'tulya.one@example.com');
    assert.equal(g1First.data.user.mobile, null);
    assert.equal(g1First.data.user.authProvider, 'google');

    const g1Repeat = await apiJson(googleSrv.baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { idToken: 'valid-g1' },
    });
    assert.equal(g1Repeat.status, 200);
    assert.equal(g1Repeat.data.user.id, g1First.data.user.id);

    // Second Google owner with no mobile must not collide on unique index
    const g2 = await apiJson(googleSrv.baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { idToken: 'valid-g2' },
    });
    assert.equal(g2.status, 201);
    assert.notEqual(g2.data.user.id, g1First.data.user.id);

    // /me & workers ownership isolation work identically for Google owners
    const meG1 = await apiJson(googleSrv.baseUrl, '/api/auth/me', { token: g1First.data.token });
    assert.equal(meG1.status, 200);
    assert.equal(meG1.data.user.email, 'tulya.one@example.com');

    const createdWorker = await apiJson(googleSrv.baseUrl, '/api/workers', {
      method: 'POST',
      token: g1First.data.token,
      body: {
        name: 'Seema',
        category: 'house',
        role: 'Maid',
        monthlySalary: 6000,
        cycleStartDay: 1,
        startDate: '2026-11-01',
      },
    });
    assert.equal(createdWorker.status, 201);

    const g2List = await apiJson(googleSrv.baseUrl, '/api/workers', { token: g2.data.token });
    assert.equal(g2List.status, 200);
    assert.equal(g2List.data.workers.length, 0);
  });

  test('Workers CRUD, validation, ownership isolation, settlement lock (Rule 12), and mark-left', async () => {
    await clearAllTestData();

    const ownerA = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner A', mobile: '9111111111', pin: '111111' },
    });
    const ownerB = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner B', mobile: '9222222222', pin: '222222' },
    });
    const tokenA = ownerA.data.token;
    const tokenB = ownerB.data.token;

    // Require token
    const noTokenList = await apiJson(baseUrl, '/api/workers');
    assert.equal(noTokenList.status, 401);

    // Invalid inputs
    const badSalary = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Bad Worker',
        category: 'house',
        role: 'Cook',
        monthlySalary: 9000.5,
        cycleStartDay: 1,
        startDate: '2026-11-01',
      },
    });
    assert.equal(badSalary.status, 400);

    const badDate = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Bad Date',
        category: 'house',
        role: 'Cook',
        monthlySalary: 9000,
        cycleStartDay: 1,
        startDate: '2026-02-30',
      },
    });
    assert.equal(badDate.status, 400);

    // Create House + Business workers
    const w1Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Sunita Devi',
        mobile: '9988776655',
        category: 'house',
        role: 'Cook',
        monthlySalary: 9000,
        cycleStartDay: 5,
        startDate: '2026-11-05',
        weeklyOff: 0,
      },
    });
    assert.equal(w1Res.status, 201);
    const w1 = w1Res.data.worker;
    assert.equal(w1.hasSettlements, false);
    assert.equal(w1.nextSalaryDate, '2026-12-04');

    const w2Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Aman Verma',
        category: 'business',
        role: 'Shop helper',
        monthlySalary: 12000,
        cycleStartDay: 1,
        startDate: '2026-11-01',
        weeklyOff: null,
      },
    });
    assert.equal(w2Res.status, 201);

    // List + filter
    const listAll = await apiJson(baseUrl, '/api/workers', { token: tokenA });
    assert.equal(listAll.status, 200);
    assert.equal(listAll.data.workers.length, 2);
    assert.equal(listAll.data.workers[0].name, 'Aman Verma');

    const listHouse = await apiJson(baseUrl, '/api/workers?category=house', { token: tokenA });
    assert.equal(listHouse.status, 200);
    assert.equal(listHouse.data.workers.length, 1);
    assert.equal(listHouse.data.workers[0].id, w1.id);

    // Owner B cannot read or mutate Owner A's worker
    const listB = await apiJson(baseUrl, '/api/workers', { token: tokenB });
    assert.equal(listB.status, 200);
    assert.equal(listB.data.workers.length, 0);

    const readCross = await apiJson(baseUrl, `/api/workers/${w1.id}`, { token: tokenB });
    assert.equal(readCross.status, 404);

    const putCross = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'PUT',
      token: tokenB,
      body: { monthlySalary: 1000 },
    });
    assert.equal(putCross.status, 404);

    const leftCross = await apiJson(baseUrl, `/api/workers/${w1.id}/left`, {
      method: 'POST',
      token: tokenB,
      body: { leftDate: '2026-11-20' },
    });
    assert.equal(leftCross.status, 404);

    // Rule 12: update allowed before settlement
    const editBefore = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'PUT',
      token: tokenA,
      body: { monthlySalary: 9500, cycleStartDay: 6, startDate: '2026-11-06' },
    });
    assert.equal(editBefore.status, 200);
    assert.equal(editBefore.data.worker.monthlySalary, 9500);
    assert.equal(editBefore.data.worker.cycleStartDay, 6);
    assert.equal(editBefore.data.worker.startDate, '2026-11-06');

    // Simulate first settlement in DB
    await Settlement.create({
      ownerId: ownerA.data.user.id,
      workerId: w1.id,
      cycleStart: '2026-11-06',
      cycleEnd: '2026-12-05',
      breakdown: { payable: 9500 },
      payable: 9500,
      paidOn: '2026-12-05',
      method: 'cash',
    });

    // Rule 12: startDate & cycleStartDay locked after settlement, salary still editable
    const lockAttempt = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'PUT',
      token: tokenA,
      body: { startDate: '2026-11-10', cycleStartDay: 6 },
    });
    assert.equal(lockAttempt.status, 409);

    const salaryAfter = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'PUT',
      token: tokenA,
      body: { monthlySalary: 10000 },
    });
    assert.equal(salaryAfter.status, 200);
    assert.equal(salaryAfter.data.worker.hasSettlements, true);
    assert.equal(salaryAfter.data.worker.monthlySalary, 10000);
    assert.equal(salaryAfter.data.worker.nextSalaryDate, '2027-01-05');

    // Mark left validation & attendance trim
    await Attendance.create([
      { ownerId: ownerA.data.user.id, workerId: w1.id, date: '2026-12-10', status: 'present' },
      { ownerId: ownerA.data.user.id, workerId: w1.id, date: '2026-12-15', status: 'absent' },
    ]);
    await Entry.create({
      ownerId: ownerA.data.user.id,
      workerId: w1.id,
      type: 'advance',
      amount: 500,
      date: '2026-12-12',
    });

    const badLeftBeforePaid = await apiJson(baseUrl, `/api/workers/${w1.id}/left`, {
      method: 'POST',
      token: tokenA,
      body: { leftDate: '2026-11-05' },
    });
    assert.equal(badLeftBeforePaid.status, 400);

    const badLeftBeforeEntry = await apiJson(baseUrl, `/api/workers/${w1.id}/left`, {
      method: 'POST',
      token: tokenA,
      body: { leftDate: '2026-12-11' },
    });
    assert.equal(badLeftBeforeEntry.status, 400);

    const leftOk = await apiJson(baseUrl, `/api/workers/${w1.id}/left`, {
      method: 'POST',
      token: tokenA,
      body: { leftDate: '2026-12-13' },
    });
    assert.equal(leftOk.status, 200);
    assert.equal(leftOk.data.worker.leftDate, '2026-12-13');

    const remainingAtt = await Attendance.find({ workerId: w1.id }).lean();
    assert.equal(remainingAtt.length, 1);
    assert.equal(remainingAtt[0].date, '2026-12-10');
  });
});
