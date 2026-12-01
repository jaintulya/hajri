require('dotenv').config();
const { createApp } = require('./app');
const { connectDb } = require('./config/db');

async function start() {
  if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
    throw new Error('JWT_SECRET environment variable is required.');
  }

  await connectDb();
  const User = require('./models/User');
  await User.syncIndexes();
  const app = createApp();
  const port = Number(process.env.PORT) || 4000;

  app.listen(port, () => {
    console.log(`Hajri server listening on port ${port}`);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start Hajri server:', err.message);
    process.exit(1);
  });
}

module.exports = { start };
