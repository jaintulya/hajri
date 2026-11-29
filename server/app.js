const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const { getTodayKolkata } = require('./lib/dates');
const { createAuthRouter } = require('./routes/auth');
const { createWorkersRouter } = require('./routes/workers');
const { createWorkerFinanceRouter } = require('./routes/workerFinance');
const { createTodayRouter } = require('./routes/today');
const { createAttendanceRouter } = require('./routes/attendance');
const { createEntriesRouter } = require('./routes/entries');
const { createSettlementsRouter } = require('./routes/settlements');

function createApp(options = {}) {
  const {
    jwtSecret,
    loginLimiterOptions,
    getToday = getTodayKolkata,
    verifyGoogleToken,
  } = options;
  const app = express();

  // Behind reverse proxies (Render, Fly, Railway, Nginx) so rate limits see real client IPs.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      today: getToday(),
      dbConnected: mongoose.connection.readyState === 1,
    });
  });

  const apiRouter = express.Router();
  apiRouter.use(
    '/auth',
    createAuthRouter({ jwtSecret, loginLimiterOptions, verifyGoogleToken })
  );
  apiRouter.use('/workers', createWorkersRouter({ jwtSecret, getToday }));
  apiRouter.use('/workers', createWorkerFinanceRouter({ jwtSecret, getToday }));
  apiRouter.use('/today', createTodayRouter({ jwtSecret, getToday }));
  apiRouter.use('/attendance', createAttendanceRouter({ jwtSecret, getToday }));
  apiRouter.use('/entries', createEntriesRouter({ jwtSecret }));
  apiRouter.use('/settlements', createSettlementsRouter({ jwtSecret }));

  apiRouter.use((req, res) => {
    res.status(404).json({ message: 'API route not found.' });
  });
  app.use('/api', apiRouter);

  app.use((req, res) => {
    res.status(404).json({ message: 'Route not found.' });
  });

  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ message: 'Invalid JSON request body.' });
    }
    const status = err.status || 500;
    const message = status >= 500 ? 'Something went wrong on the server.' : err.message;
    return res.status(status).json({ message });
  });

  return app;
}

module.exports = { createApp };
