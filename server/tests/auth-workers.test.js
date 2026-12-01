const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const { connectDb, disconnectDb } = require('../config/db');
const { createApp } = require('../app');
const { verifyFirebaseIdToken } = require('../lib/googleAuth');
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

  test('Register username rules (no min length), confirm PIN, duplicate guard, hashed PIN, login USER_NOT_FOUND vs WRONG_PIN, change-pin, and /auth/me', async () => {
    await clearAllTestData();

    // Validation errors for missing capital / number / special character & PIN mismatch
    for (const badUsername of ['raju@1', 'Raju@', 'Raju1', 'Raju @1']) {
      const res = await apiJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { name: 'Raju', username: badUsername, pin: '123456', confirmPin: '123456' },
      });
      assert.equal(res.status, 400);
      assert.ok(res.data.message);
    }

    const badPin = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Raju', username: 'Raju@1', pin: '12ab', confirmPin: '12ab' },
    });
    assert.equal(badPin.status, 400);

    const mismatchPin = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Raju', username: 'Raju@1', pin: '123456', confirmPin: '654321' },
    });
    assert.equal(mismatchPin.status, 400);
    assert.equal(mismatchPin.data.code, 'PIN_MISMATCH');

    // Short 3-char valid username (no minimum length beyond required classes)
    const shortReg = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Short User', username: 'A1@', pin: '123456', confirmPin: '123456' },
    });
    assert.equal(shortReg.status, 201);
    assert.equal(shortReg.data.user.username, 'A1@');

    // Register main owner
    const reg = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: '  Raju Sharma ',
        username: 'Raju@1',
        pin: '123456',
        confirmPin: '123456',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    assert.equal(reg.data.user.name, 'Raju Sharma');
    assert.equal(reg.data.user.username, 'Raju@1');
    assert.equal(reg.data.user.canChangePin, true);
    assert.equal(reg.data.user.authProvider, 'username');
    assert.equal(reg.data.user.pinHash, undefined);

    const decoded = jwt.verify(reg.data.token, process.env.JWT_SECRET);
    assert.equal(decoded.sub, reg.data.user.id);
    assert.equal(decoded.exp - decoded.iat, 30 * 24 * 60 * 60);

    // Ensure pinHash is excluded by default and stored as bcrypt hash
    const defaultFindUser = await User.findById(reg.data.user.id).lean();
    assert.equal(defaultFindUser.pinHash, undefined);
    const storedUser = await User.findById(reg.data.user.id).select('+pinHash').lean();
    assert.notEqual(storedUser.pinHash, '123456');
    assert.ok(storedUser.pinHash.startsWith('$2'));

    // Duplicate username returns 409 USERNAME_EXISTS
    const dup = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Someone Else', username: 'Raju@1', pin: '654321', confirmPin: '654321' },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.code, 'USERNAME_EXISTS');

    // Unknown username on login returns 404 USER_NOT_FOUND
    const missingUser = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'NewUser@9', pin: '123456' },
    });
    assert.equal(missingUser.status, 404);
    assert.equal(missingUser.data.code, 'USER_NOT_FOUND');

    // Wrong PIN returns 401 WRONG_PIN
    const wrongPin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Raju@1', pin: '000000' },
    });
    assert.equal(wrongPin.status, 401);
    assert.equal(wrongPin.data.code, 'WRONG_PIN');

    // Valid login + /me
    const login = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Raju@1', pin: '123456' },
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    const unauthMe = await apiJson(baseUrl, '/api/auth/me');
    assert.equal(unauthMe.status, 401);

    const me = await apiJson(baseUrl, '/api/auth/me', { token: login.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.id, reg.data.user.id);
    assert.equal(me.data.user.username, 'Raju@1');
    assert.equal(me.data.user.canChangePin, true);

    // Unauthenticated change-pin is blocked
    const unauthChange = await apiJson(baseUrl, '/api/auth/change-pin', {
      method: 'POST',
      body: { currentPin: '123456', newPin: '654321', confirmNewPin: '654321' },
    });
    assert.equal(unauthChange.status, 401);

    // Wrong current PIN on change-pin
    const wrongCurrent = await apiJson(baseUrl, '/api/auth/change-pin', {
      method: 'POST',
      token: login.data.token,
      body: { currentPin: '999999', newPin: '654321', confirmNewPin: '654321' },
    });
    assert.equal(wrongCurrent.status, 401);
    assert.equal(wrongCurrent.data.code, 'WRONG_CURRENT_PIN');

    // Valid change-pin updates hash so old PIN fails & new PIN logs in
    const changed = await apiJson(baseUrl, '/api/auth/change-pin', {
      method: 'POST',
      token: login.data.token,
      body: { currentPin: '123456', newPin: '654321', confirmNewPin: '654321' },
    });
    assert.equal(changed.status, 200);

    const oldPinLogin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Raju@1', pin: '123456' },
    });
    assert.equal(oldPinLogin.status, 401);

    const newPinLogin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Raju@1', pin: '654321' },
    });
    assert.equal(newPinLogin.status, 200);
  });

  test('Login route enforces rate limiting (429 after threshold)', async (t) => {
    const limitedApp = createApp({ loginLimit: 3 });
    const limited = await listenApp(limitedApp);
    t.after(() => new Promise((resolve) => limited.server.close(resolve)));

    for (let i = 0; i < 3; i += 1) {
      const attempt = await apiJson(limited.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'Raju@1', pin: '999999' },
      });
      assert.equal(attempt.status, 401);
    }

    const blocked = await apiJson(limited.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Raju@1', pin: '999999' },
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
    assert.equal(g1First.data.user.username, null);
    assert.equal(g1First.data.user.canChangePin, false);
    assert.equal(g1First.data.user.authProvider, 'google');

    // Google-only owner cannot call /change-pin
    const googleChangePin = await apiJson(googleSrv.baseUrl, '/api/auth/change-pin', {
      method: 'POST',
      token: g1First.data.token,
      body: { currentPin: '123456', newPin: '654321', confirmNewPin: '654321' },
    });
    assert.equal(googleChangePin.status, 400);
    assert.equal(googleChangePin.data.code, 'CHANGE_PIN_UNAVAILABLE');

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
        mobile: '9876543299',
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

  test('Firebase Auth ID token verification checks RS256 signature, project audience, issuer, and Google provider', async (t) => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const kid = 'test-firebase-kid-1';
    const certs = { [kid]: publicKey };
    const now = Math.floor(Date.now() / 1000);

    function signFirebaseJwt(payload) {
      return jwt.sign(payload, privateKey, {
        algorithm: 'RS256',
        header: { kid },
      });
    }

    const validToken = signFirebaseJwt({
      aud: 'hajri-3c1f5',
      iss: 'https://securetoken.google.com/hajri-3c1f5',
      sub: 'firebase-uid-abc',
      auth_time: now - 30,
      iat: now - 30,
      exp: now + 3600,
      email: 'Tulya.FB@example.com',
      email_verified: true,
      name: 'Tulya Firebase',
      firebase: {
        sign_in_provider: 'google.com',
        identities: { 'google.com': ['1089999999999999'] },
      },
    });

    const verified = await verifyFirebaseIdToken(validToken, {
      allowedProjects: ['hajri-3c1f5'],
      getCerts: async () => certs,
    });
    assert.deepEqual(verified, {
      sub: '1089999999999999',
      email: 'tulya.fb@example.com',
      name: 'Tulya Firebase',
    });

    // Reject unconfigured project list
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(validToken, {
          allowedProjects: [],
          getCerts: async () => certs,
        }),
      (err) => err && err.status === 503
    );

    // Reject wrong project audience
    const wrongAudToken = signFirebaseJwt({
      aud: 'wrong-project',
      iss: 'https://securetoken.google.com/hajri-3c1f5',
      sub: 'firebase-uid-abc',
      auth_time: now - 30,
      iat: now - 30,
      exp: now + 3600,
      email: 'tulya.fb@example.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(wrongAudToken, {
          allowedProjects: ['hajri-3c1f5'],
          getCerts: async () => certs,
        }),
      (err) => err && err.status === 401
    );

    // Reject non-Google Firebase provider
    const passwordProviderToken = signFirebaseJwt({
      aud: 'hajri-3c1f5',
      iss: 'https://securetoken.google.com/hajri-3c1f5',
      sub: 'firebase-uid-abc',
      auth_time: now - 30,
      iat: now - 30,
      exp: now + 3600,
      email: 'tulya.fb@example.com',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    });
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(passwordProviderToken, {
          allowedProjects: ['hajri-3c1f5'],
          getCerts: async () => certs,
        }),
      (err) => err && err.status === 401
    );

    // Route forwards firebaseIdToken cleanly
    const fbRouteApp = createApp({
      verifyGoogleToken: async ({ firebaseIdToken }) => {
        assert.equal(firebaseIdToken, validToken);
        return verified;
      },
    });
    const fbSrv = await listenApp(fbRouteApp);
    t.after(() => new Promise((resolve) => fbSrv.server.close(resolve)));

    const routeRes = await apiJson(fbSrv.baseUrl, '/api/auth/google', {
      method: 'POST',
      body: { firebaseIdToken: validToken },
    });
    assert.equal(routeRes.status, 201);
    assert.equal(routeRes.data.user.email, 'tulya.fb@example.com');
    assert.equal(routeRes.data.user.authProvider, 'google');
  });

  test('Workers CRUD, validation, ownership isolation, settlement lock (Rule 12), and mark-left', async () => {
    await clearAllTestData();

    const ownerA = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner A', username: 'OwnerA@1', pin: '111111', confirmPin: '111111' },
    });
    const ownerB = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner B', username: 'OwnerB@2', pin: '222222', confirmPin: '222222' },
    });
    const tokenA = ownerA.data.token;
    const tokenB = ownerB.data.token;

    // Require token
    const noTokenList = await apiJson(baseUrl, '/api/workers');
    assert.equal(noTokenList.status, 401);

    // Missing mandatory mobile returns 400
    const missingMobile = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'No Mobile',
        category: 'house',
        role: 'Cook',
        monthlySalary: 9000,
        cycleStartDay: 1,
        startDate: '2026-11-01',
      },
    });
    assert.equal(missingMobile.status, 400);

    const badSalary = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Bad Worker',
        mobile: '9876500001',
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
        mobile: '9876500002',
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
        mobile: '9876543210',
        category: 'business',
        role: 'Shop helper',
        monthlySalary: 12000,
        cycleStartDay: 1,
        startDate: '2026-11-01',
        weeklyOffDays: [0, 6],
      },
    });
    assert.equal(w2Res.status, 201);
    assert.deepEqual(w2Res.data.worker.weeklyOffDays, [0, 6]);

    // Other category with customCategory + role
    const w3Res = await apiJson(baseUrl, '/api/workers', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Kiran Tailor',
        mobile: '9876543211',
        category: 'other',
        customCategory: 'Workshop',
        role: 'Master Cutter',
        monthlySalary: 14000,
        cycleStartDay: 1,
        startDate: '2026-11-01',
        weeklyOffDays: [],
      },
    });
    assert.equal(w3Res.status, 201);
    assert.equal(w3Res.data.worker.category, 'other');
    assert.equal(w3Res.data.worker.customCategory, 'Workshop');

    // List + filter
    const listAll = await apiJson(baseUrl, '/api/workers', { token: tokenA });
    assert.equal(listAll.status, 200);
    assert.equal(listAll.data.workers.length, 3);
    assert.equal(listAll.data.workers[0].name, 'Aman Verma');

    const listOther = await apiJson(baseUrl, '/api/workers?category=other', { token: tokenA });
    assert.equal(listOther.status, 200);
    assert.equal(listOther.data.workers.length, 1);
    assert.equal(listOther.data.workers[0].id, w3Res.data.worker.id);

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

    // Rejoin clears leftDate cleanly
    const rejoinCross = await apiJson(baseUrl, `/api/workers/${w1.id}/rejoin`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(rejoinCross.status, 404);

    const rejoinOk = await apiJson(baseUrl, `/api/workers/${w1.id}/rejoin`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(rejoinOk.status, 200);
    assert.equal(rejoinOk.data.worker.leftDate, null);

    // Delete worker cascades attendance, entries, settlements and respects ownership
    const delCross = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(delCross.status, 404);

    const delOk = await apiJson(baseUrl, `/api/workers/${w1.id}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delOk.status, 200);
    assert.equal(delOk.data.deleted, true);
    assert.equal(await Attendance.countDocuments({ workerId: w1.id }), 0);
    assert.equal(await Entry.countDocuments({ workerId: w1.id }), 0);
    assert.equal(await Settlement.countDocuments({ workerId: w1.id }), 0);
  });
});
