const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const User = require('../models/User');
const Worker = require('../models/Worker');
const Attendance = require('../models/Attendance');
const Entry = require('../models/Entry');
const Settlement = require('../models/Settlement');

function getTestMongoUri() {
  const raw = process.env.MONGODB_URI;
  if (!raw || !raw.trim()) {
    throw new Error('MONGODB_URI must be configured in server/.env to run integration tests.');
  }
  const url = new URL(raw.trim());
  url.pathname = '/hajri_test';
  return url.toString();
}

function listenApp(app) {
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

async function clearAllTestData() {
  await Promise.all([
    Settlement.deleteMany({}),
    Entry.deleteMany({}),
    Attendance.deleteMany({}),
    Worker.deleteMany({}),
    User.deleteMany({}),
  ]);
}

async function apiJson(baseUrl, pathname, { method = 'GET', token = null, body = undefined, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

module.exports = {
  getTestMongoUri,
  listenApp,
  clearAllTestData,
  apiJson,
};
