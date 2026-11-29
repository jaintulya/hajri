const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { User, serializeUser } = require('../models/User');
const { signAuthToken, createAuthMiddleware } = require('../middleware/auth');
const { validateText, validateMobile, validatePin } = require('../lib/validators');
const { verifyGoogleToken: defaultVerifyGoogleToken } = require('../lib/googleAuth');
const { asyncHandler } = require('../lib/asyncHandler');

function createAuthRouter({
  jwtSecret,
  loginLimiterOptions = {},
  verifyGoogleToken = defaultVerifyGoogleToken,
} = {}) {
  const router = express.Router();
  const requireAuth = createAuthMiddleware(jwtSecret);

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many login attempts. Please wait a few minutes and try again.' },
    ...loginLimiterOptions,
  });

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const nameCheck = validateText(body.name, 'Name', 80);
      if (!nameCheck.ok) {
        return res.status(400).json({ message: nameCheck.message });
      }
      const mobileCheck = validateMobile(body.mobile, { required: true });
      if (!mobileCheck.ok) {
        return res.status(400).json({ message: mobileCheck.message });
      }
      const pinCheck = validatePin(body.pin);
      if (!pinCheck.ok) {
        return res.status(400).json({ message: pinCheck.message });
      }

      const existing = await User.findOne({ mobile: mobileCheck.value }).select('_id').lean();
      if (existing) {
        return res.status(409).json({ message: 'An account with this mobile number already exists.' });
      }

      const pinHash = await bcrypt.hash(pinCheck.value, 10);

      let user;
      try {
        user = await User.create({
          name: nameCheck.value,
          mobile: mobileCheck.value,
          authProvider: 'pin',
          pinHash,
        });
      } catch (err) {
        if (err && err.code === 11000) {
          return res.status(409).json({ message: 'An account with this mobile number already exists.' });
        }
        throw err;
      }

      const token = signAuthToken(user._id, jwtSecret);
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
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const mobileCheck = validateMobile(body.mobile, { required: true });
      if (!mobileCheck.ok) {
        return res.status(400).json({ message: mobileCheck.message });
      }
      const pinCheck = validatePin(body.pin);
      if (!pinCheck.ok) {
        return res.status(400).json({ message: pinCheck.message });
      }

      const user = await User.findOne({ mobile: mobileCheck.value });
      if (!user || !user.pinHash) {
        return res.status(401).json({ message: 'Invalid mobile number or PIN.' });
      }

      const isMatch = await bcrypt.compare(pinCheck.value, user.pinHash);
      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid mobile number or PIN.' });
      }

      const token = signAuthToken(user._id, jwtSecret);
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
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { idToken, accessToken } = body;

      if (!idToken && !accessToken) {
        return res.status(400).json({ message: 'Google sign-in token is required.' });
      }

      const profile = await verifyGoogleToken({ idToken, accessToken });
      const cleanName = profile.name.slice(0, 80) || 'Hajri Owner';

      let user = await User.findOne({
        $or: [{ googleId: profile.googleId }, { email: profile.email }],
      });

      if (user) {
        let changed = false;
        if (!user.googleId) {
          user.googleId = profile.googleId;
          changed = true;
        }
        if (!user.email) {
          user.email = profile.email;
          changed = true;
        }
        const nextProvider = user.pinHash ? 'both' : 'google';
        if (user.authProvider !== nextProvider) {
          user.authProvider = nextProvider;
          changed = true;
        }
        if (changed) {
          await user.save();
        }
      } else {
        try {
          user = await User.create({
            name: cleanName,
            email: profile.email,
            googleId: profile.googleId,
            authProvider: 'google',
            pinHash: null,
          });
        } catch (err) {
          if (err && err.code === 11000) {
            user = await User.findOne({
              $or: [{ googleId: profile.googleId }, { email: profile.email }],
            });
          } else {
            throw err;
          }
        }
      }

      const token = signAuthToken(user._id, jwtSecret);
      return res.json({
        token,
        user: serializeUser(user),
      });
    })
  );

  router.get('/me', asyncHandler(requireAuth), (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}

module.exports = { createAuthRouter };
