const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { getTodayKolkata } = require('./lib/dates');
const { createAuthRouter } = require('./routes/auth');
const workersRouter = require('./routes/workers');
const { todayRouter, attendanceRouter } = require('./routes/attendance');
const {
  workerPayrollRouter,
  entriesRouter,
  settlementsRouter,
} = require('./routes/payroll');

/**
 * Builds the configured Express application without binding a port or connecting DB.
 */
function createApp({ loginLimit = 15, verifyGoogleToken } = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      today: getTodayKolkata(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.use('/api/auth', createAuthRouter({ loginLimit, verifyGoogleToken }));
  app.use('/api/today', todayRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/workers', workersRouter);
  app.use('/api/workers', workerPayrollRouter);
  app.use('/api/entries', entriesRouter);
  app.use('/api/settlements', settlementsRouter);

  app.use('/api', (req, res) => {
    res.status(404).json({ message: 'API route not found.' });
  });

  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Invalid JSON request body.' });
    }
    const status = Number.isInteger(err && err.status) ? err.status : 500;
    const message =
      (status < 500 || status === 503) && err && err.message
        ? err.message
        : 'Something went wrong on the server. Please try again.';
    const payload = { message };
    if (status < 500 && err && typeof err.code === 'string' && err.code) {
      payload.code = err.code;
    }
    return res.status(status).json(payload);
  });

  return app;
}

module.exports = { createApp };
