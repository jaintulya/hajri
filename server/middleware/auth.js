const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { User, serializeUser } = require('../models/User');

function resolveJwtSecret(explicitSecret) {
  const secret = explicitSecret || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured.');
  }
  return secret;
}

function signAuthToken(userId, explicitSecret) {
  const secret = resolveJwtSecret(explicitSecret);
  return jwt.sign({ sub: String(userId) }, secret, { expiresIn: '30d' });
}

function createAuthMiddleware(explicitSecret) {
  return async function requireAuth(req, res, next) {
    const header = req.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, resolveJwtSecret(explicitSecret));
    } catch (err) {
      if (err && err.name === 'TokenExpiredError') {
        return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
      }
      return res.status(401).json({ message: 'Invalid session. Please log in again.' });
    }

    if (!payload || !payload.sub || !mongoose.isValidObjectId(payload.sub)) {
      return res.status(401).json({ message: 'Invalid session. Please log in again.' });
    }

    const user = await User.findById(payload.sub)
      .select('_id name mobile email authProvider createdAt')
      .lean();
    if (!user) {
      return res.status(401).json({ message: 'Account not found. Please log in again.' });
    }

    req.ownerId = user._id;
    req.user = serializeUser(user);
    return next();
  };
}

module.exports = {
  signAuthToken,
  createAuthMiddleware,
};
