const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const { createApp } = require('../app');
const User = require('../models/User');
const Worker = require('../models/Worker');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');

function listenTestServer(app) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

test('Express skeleton configures trust proxy = 1, /health outside /api, and JSON 404/400 handlers', async (t) => {
  const app = createApp();
  assert.equal(app.get('trust proxy'), 1);

  const { server, baseUrl } = await listenTestServer(app);
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.status, 'ok');
  assert.match(healthJson.today, /^\d{4}-\d{2}-\d{2}$/);

  const missingApiRes = await fetch(`${baseUrl}/api/nonexistent`);
  assert.equal(missingApiRes.status, 404);
  const missingJson = await missingApiRes.json();
  assert.equal(typeof missingJson.message, 'string');
  assert.ok(missingJson.message.length > 0);

  const badJsonRes = await fetch(`${baseUrl}/api/nonexistent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid json',
  });
  assert.equal(badJsonRes.status, 400);
  const badJson = await badJsonRes.json();
  assert.equal(badJson.message, 'Invalid JSON request body.');
});

test('Mongoose schemas enforce field validators and unique compound indexes', () => {
  const ownerId = new mongoose.Types.ObjectId();
  const workerId = new mongoose.Types.ObjectId();

  const validUser = new User({ name: 'Owner', username: 'Owner@1', pinHash: 'hash' });
  assert.equal(validUser.validateSync(), undefined);
  assert.equal(validUser.usernameLower, 'owner@1');

  const validShortUser = new User({ name: 'Short Owner', username: 'A1@', pinHash: 'hash' });
  assert.equal(validShortUser.validateSync(), undefined);

  const validGoogleUser = new User({
    name: 'Google Owner',
    googleId: 'google-sub-123',
    email: 'owner@example.com',
  });
  assert.equal(validGoogleUser.validateSync(), undefined);

  const emptyAuthUser = new User({ name: 'Broken User' });
  assert.ok(emptyAuthUser.validateSync().errors.name);

  const badUser = new User({ name: 'Owner', username: 'no-cap-1@', pinHash: 'hash' });
  assert.ok(badUser.validateSync().errors.username);

  const validWorker = new Worker({
    ownerId,
    name: 'Sunita',
    category: 'house',
    role: 'Cook',
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-11-05',
    weeklyOff: 0,
  });
  assert.equal(validWorker.validateSync(), undefined);

  const badWorkerDate = new Worker({
    ownerId,
    name: 'Sunita',
    category: 'house',
    role: 'Cook',
    monthlySalary: 9000,
    cycleStartDay: 5,
    startDate: '2026-02-30',
  });
  assert.ok(badWorkerDate.validateSync().errors.startDate);

  const validAttendance = new Attendance({
    ownerId,
    workerId,
    date: '2026-11-05',
    status: 'present',
  });
  assert.equal(validAttendance.validateSync(), undefined);

  const validEntry = new Entry({
    ownerId,
    workerId,
    type: 'advance',
    amount: 500,
    date: '2026-11-06',
  });
  assert.equal(validEntry.validateSync(), undefined);

  const validSettlement = new Settlement({
    ownerId,
    workerId,
    cycleStart: '2026-11-05',
    cycleEnd: '2026-12-04',
    breakdown: { payable: 9000 },
    payable: 9000,
    paidOn: '2026-12-04',
    method: 'upi',
  });
  assert.equal(validSettlement.validateSync(), undefined);

  const attIndexes = Attendance.schema.indexes();
  assert.ok(
    attIndexes.some(([fields, opts]) => fields.workerId === 1 && fields.date === 1 && opts.unique),
    'Attendance requires unique workerId + date index'
  );

  const stlIndexes = Settlement.schema.indexes();
  assert.ok(
    stlIndexes.some(([fields, opts]) => fields.workerId === 1 && fields.cycleStart === 1 && opts.unique),
    'Settlement requires unique workerId + cycleStart index'
  );
});
