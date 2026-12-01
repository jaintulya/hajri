const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { requireAuth, signAuthToken } = require('../middleware/auth');
const { serializeUser } = require('../lib/serializers');
const { verifyGoogleCredentials } = require('../lib/googleAuth');
const {
  asyncHandler,
  createHttpError,
  validateMobile,
  validatePin,
  validateText,
} = require('../lib/validators');

const BCRYPT_ROUNDS = 10;

function createAuthRouter({ loginLimit = 15, verifyGoogleToken = verifyGoogleCredentials } = {}) {
  const router = express.Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      message: 'Too many login attempts. Please wait 15 minutes and try again.',
    },
  });

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const nameCheck = validateText(req.body && req.body.name, 'Name', 80);
      if (!nameCheck.ok) throw createHttpError(nameCheck.message, 400);

      const mobileCheck = validateMobile(req.body && req.body.mobile, { required: true });
      if (!mobileCheck.ok) throw createHttpError(mobileCheck.message, 400);

      const pinCheck = validatePin(req.body && req.body.pin);
      if (!pinCheck.ok) throw createHttpError(pinCheck.message, 400);

      const existing = await User.exists({ mobile: mobileCheck.value });
      if (existing) {
        throw createHttpError('An account with this mobile number already exists.', 409);
      }

      const pinHash = await bcrypt.hash(pinCheck.value, BCRYPT_ROUNDS);
      let user;
      try {
        user = await User.create({
          name: nameCheck.value,
          mobile: mobileCheck.value,
          pinHash,
        });
      } catch (err) {
        if (err && err.code === 11000) {
          throw createHttpError('An account with this mobile number already exists.', 409);
        }
        throw err;
      }

      const token = signAuthToken(user);
      return res.status(201).json({
        token,
        user: serializeUser(user),
      });
    })
  );

  router.post(
    '/login',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const mobileCheck = validateMobile(req.body && req.body.mobile, { required: true });
      if (!mobileCheck.ok) throw createHttpError(mobileCheck.message, 400);

      const pinCheck = validatePin(req.body && req.body.pin);
      if (!pinCheck.ok) throw createHttpError(pinCheck.message, 400);

      const user = await User.findOne({ mobile: mobileCheck.value });
      if (!user) {
        throw createHttpError('Incorrect mobile number or PIN.', 401);
      }
      if (!user.pinHash) {
        throw createHttpError('This mobile is linked to Google Sign-In. Continue with Google instead.', 401);
      }

      const matches = await bcrypt.compare(pinCheck.value, user.pinHash);
      if (!matches) {
        throw createHttpError('Incorrect mobile number or PIN.', 401);
      }

      const token = signAuthToken(user);
      return res.json({
        token,
        user: serializeUser(user),
      });
    })
  );

  router.post(
    '/google',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const rawBody = req.body || {};
      const idToken =
        typeof rawBody.idToken === 'string' && rawBody.idToken.trim()
          ? rawBody.idToken.trim()
          : typeof rawBody.credential === 'string' && rawBody.credential.trim()
            ? rawBody.credential.trim()
            : null;
      const accessToken =
        typeof rawBody.accessToken === 'string' && rawBody.accessToken.trim()
          ? rawBody.accessToken.trim()
          : null;

      const googleUser = await verifyGoogleToken({ idToken, accessToken });
      const cleanName = String(googleUser.name || googleUser.email.split('@')[0] || 'Owner')
        .trim()
        .slice(0, 80);

      let user = await User.findOne({
        $or: [{ googleId: googleUser.sub }, { email: googleUser.email }],
      });
      let created = false;

      if (!user) {
        try {
          user = await User.create({
            name: cleanName,
            googleId: googleUser.sub,
            email: googleUser.email,
          });
          created = true;
        } catch (err) {
          if (err && err.code === 11000) {
            user = await User.findOne({
              $or: [{ googleId: googleUser.sub }, { email: googleUser.email }],
            });
          } else {
            throw err;
          }
        }
      } else {
        let dirty = false;
        if (!user.googleId) {
          user.googleId = googleUser.sub;
          dirty = true;
        }
        if (user.email !== googleUser.email) {
          user.email = googleUser.email;
          dirty = true;
        }
        if (dirty) await user.save();
      }

      const token = signAuthToken(user);
      return res.status(created ? 201 : 200).json({
        token,
        user: serializeUser(user),
      });
    })
  );

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}

module.exports = { createAuthRouter };
