const test = require('node:test');
const assert = require('node:assert/strict');

const {
  connectTestDb,
  disconnectTestDb,
  startTestApp,
  apiRequest,
} = require('./helpers/db');

let serverCtx;

test.before(async () => {
  await connectTestDb();
  serverCtx = await startTestApp({
    verifyGoogleToken: async ({ idToken, accessToken }) => {
      const token = idToken || accessToken;
      if (token === 'valid-google-1') {
        return {
          googleId: 'g-sub-1',
          email: 'meera@example.com',
          name: 'Meera Shah',
        };
      }
      if (token === 'valid-google-2') {
        return {
          googleId: 'g-sub-2',
          email: 'vikram@example.com',
          name: 'Vikram Joshi',
        };
      }
      const err = new Error('Google sign-in could not be verified. Please try again.');
      err.status = 401;
      throw err;
    },
  });
});

test.after(async () => {
  if (serverCtx) {
    await serverCtx.close();
  }
  await disconnectTestDb();
});

test('Google auth: creates user without mobile, reuses existing user, isolates multiple Google accounts', async () => {
  const { baseUrl } = serverCtx;

  const missing = await apiRequest(baseUrl, '/api/auth/google', {
    method: 'POST',
    body: {},
  });
  assert.equal(missing.status, 400);

  const invalid = await apiRequest(baseUrl, '/api/auth/google', {
    method: 'POST',
    body: { idToken: 'bad-token' },
  });
  assert.equal(invalid.status, 401);

  const g1First = await apiRequest(baseUrl, '/api/auth/google', {
    method: 'POST',
    body: { idToken: 'valid-google-1' },
  });
  assert.equal(g1First.status, 200);
  assert.equal(g1First.body.user.email, 'meera@example.com');
  assert.equal(g1First.body.user.mobile, null);
  assert.equal(g1First.body.user.authProvider, 'google');
  assert.ok(g1First.body.token);

  // Repeat login returns the exact same user
  const g1Second = await apiRequest(baseUrl, '/api/auth/google', {
    method: 'POST',
    body: { accessToken: 'valid-google-1' },
  });
  assert.equal(g1Second.status, 200);
  assert.equal(g1Second.body.user.id, g1First.body.user.id);

  // Second Google user with no mobile number succeeds without partial index conflict
  const g2 = await apiRequest(baseUrl, '/api/auth/google', {
    method: 'POST',
    body: { idToken: 'valid-google-2' },
  });
  assert.equal(g2.status, 200);
  assert.notEqual(g2.body.user.id, g1First.body.user.id);

  // /api/auth/me works for Google token
  const me = await apiRequest(baseUrl, '/api/auth/me', { token: g1First.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'meera@example.com');
  assert.equal(me.body.user.authProvider, 'google');

  // Worker isolation between Google users
  const w1 = await apiRequest(baseUrl, '/api/workers', {
    method: 'POST',
    token: g1First.body.token,
    body: {
      name: 'Kanta',
      category: 'house',
      role: 'Maid',
      monthlySalary: 7000,
      cycleStartDay: 1,
      startDate: '2026-11-01',
    },
  });
  assert.equal(w1.status, 201);

  const g2GetW1 = await apiRequest(baseUrl, `/api/workers/${w1.body.worker.id}`, {
    token: g2.body.token,
  });
  assert.equal(g2GetW1.status, 404);
});
