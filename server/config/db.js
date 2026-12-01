const mongoose = require('mongoose');

/**
 * Connect to MongoDB Atlas using MONGODB_URI.
 */
async function connectDb(uri = process.env.MONGODB_URI) {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    throw new Error('MONGODB_URI is required to connect to the database.');
  }
  await mongoose.connect(uri.trim());
  return mongoose.connection;
}

async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDb, disconnectDb };
