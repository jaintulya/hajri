const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { serializeUser } = require('../lib/serializers');
const { createHttpError } = require('../lib/validators');

const TOKEN_TTL = '30d';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== 'string' || !secret.trim()) {
    throw createHttpError('Server configuration error: JWT secret is missing.', 500);
  }
  return secret;
}

function signAuthToken(user) {
  return jwt.sign({ sub: String(user._id) }, getJwtSecret(), { expiresIn: TOKEN_TTL });
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (typeof header !== 'string' || !header.toLowerCase().startsWith('bearer ')) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    const token = header.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    const payload = jwt.verify(token, getJwtSecret());
    if (!payload || !payload.sub || !mongoose.isValidObjectId(payload.sub)) {
      return res.status(401).json({ message: 'Please log in again.' });
    }

    const user = await User.findById(payload.sub).select('-pinHash').lean();
    if (!user) {
      return res.status(401).json({ message: 'Please log in again.' });
    }

    req.userId = user._id;
    req.ownerIdStr = String(user._id);
    req.user = serializeUser(user);
    return next();
  } catch (err) {
    if (err && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')) {
      return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
    }
    return next(err);
  }
}

module.exports = { TOKEN_TTL, signAuthToken, requireAuth };
