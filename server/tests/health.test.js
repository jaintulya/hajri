const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../app');

function startTestServer() {
  const app = createApp();
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ app, server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Server skeleton: /health outside /api, trust proxy = 1, JSON error responses', async () => {
  const { app, server, baseUrl } = await startTestServer();
  try {
    assert.equal(app.get('trust proxy'), 1);

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');
    assert.match(healthJson.today, /^\d{4}-\d{2}-\d{2}$/);

    const notFoundRes = await fetch(`${baseUrl}/api/nonexistent`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.equal(typeof notFoundJson.message, 'string');

    const badJsonRes = await fetch(`${baseUrl}/api/nonexistent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(typeof badJsonBody.message, 'string');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
