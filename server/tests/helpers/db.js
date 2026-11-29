const crypto = require('node:crypto');
const http = require('node:http');
const mongoose = require('mongoose');
const { createApp } = require('../../app');

const TEST_JWT_SECRET = 'test-secret-key-for-hajri-unit-tests';

async function connectTestDb() {
  const suffix = crypto.randomUUID().slice(0, 8);
  const uri =
    process.env.TEST_MONGODB_URI || `mongodb://127.0.0.1:27017/hajri_test_${process.pid}_${suffix}`;

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return uri;
}

async function disconnectTestDb() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

async function startTestApp(options = {}) {
  const app = createApp({
    jwtSecret: TEST_JWT_SECRET,
    ...options,
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    app,
    server,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function apiRequest(baseUrl, path, { method = 'GET', token = null, body = undefined } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, body: json };
}

module.exports = {
  TEST_JWT_SECRET,
  connectTestDb,
  disconnectTestDb,
  startTestApp,
  apiRequest,
};
