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
  validateUsername,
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
      const body = req.body || {};
      const nameCheck = validateText(body.name, 'Name', 80);
      if (!nameCheck.ok) throw createHttpError(nameCheck.message, 400);

      const usernameCheck = validateUsername(body.username);
      if (!usernameCheck.ok) throw createHttpError(usernameCheck.message, 400);

      const pinCheck = validatePin(body.pin);
      if (!pinCheck.ok) throw createHttpError(pinCheck.message, 400);

      if (body.confirmPin !== undefined) {
        const confirmCheck = validatePin(body.confirmPin, 'Confirm PIN');
        if (!confirmCheck.ok) throw createHttpError(confirmCheck.message, 400);
        if (confirmCheck.value !== pinCheck.value) {
          throw createHttpError('PIN and Confirm PIN do not match.', 400, 'PIN_MISMATCH');
        }
      }

      const usernameLower = usernameCheck.value.toLowerCase();
      const existing = await User.exists({ usernameLower });
      if (existing) {
        throw createHttpError(
          'This username is already registered. Please log in instead.',
          409,
          'USERNAME_EXISTS'
        );
      }

      const pinHash = await bcrypt.hash(pinCheck.value, BCRYPT_ROUNDS);
      let user;
      try {
        user = await User.create({
          name: nameCheck.value,
          username: usernameCheck.value,
          usernameLower,
          pinHash,
        });
      } catch (err) {
        if (err && err.code === 11000) {
          throw createHttpError(
            'This username is already registered. Please log in instead.',
            409,
            'USERNAME_EXISTS'
          );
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
      const body = req.body || {};
      const usernameCheck = validateUsername(body.username);
      if (!usernameCheck.ok) throw createHttpError(usernameCheck.message, 400);

      const pinCheck = validatePin(body.pin);
      if (!pinCheck.ok) throw createHttpError(pinCheck.message, 400);

      const user = await User.findOne({ usernameLower: usernameCheck.value.toLowerCase() }).select(
        '+pinHash'
      );
      if (!user) {
        throw createHttpError(
          'No account found for this username. Please register first.',
          404,
          'USER_NOT_FOUND'
        );
      }
      if (!user.pinHash) {
        throw createHttpError(
          'This account uses Google Sign-In. Continue with Google instead.',
          401,
          'GOOGLE_ACCOUNT_ONLY'
        );
      }

      const matches = await bcrypt.compare(pinCheck.value, user.pinHash);
      if (!matches) {
        throw createHttpError('Incorrect 6-digit PIN.', 401, 'WRONG_PIN');
      }

      const token = signAuthToken(user);
      return res.json({
        token,
        user: serializeUser(user),
      });
    })
  );

  router.post(
    '/change-pin',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await User.findById(req.userId).select('+pinHash');
      if (!user) {
        throw createHttpError('Please log in again.', 401);
      }
      if (!user.username || !user.pinHash) {
        throw createHttpError(
          'Change PIN is only available for accounts signed in with a username and PIN.',
          400,
          'CHANGE_PIN_UNAVAILABLE'
        );
      }

      const body = req.body || {};
      const currentCheck = validatePin(body.currentPin, 'Current PIN');
      if (!currentCheck.ok) throw createHttpError(currentCheck.message, 400);

      const newCheck = validatePin(body.newPin, 'New PIN');
      if (!newCheck.ok) throw createHttpError(newCheck.message, 400);

      const confirmCheck = validatePin(body.confirmNewPin, 'Confirm new PIN');
      if (!confirmCheck.ok) throw createHttpError(confirmCheck.message, 400);

      if (newCheck.value !== confirmCheck.value) {
        throw createHttpError('New PIN and confirm PIN do not match.', 400, 'PIN_MISMATCH');
      }

      const currentMatches = await bcrypt.compare(currentCheck.value, user.pinHash);
      if (!currentMatches) {
        throw createHttpError('Current 6-digit PIN is incorrect.', 401, 'WRONG_CURRENT_PIN');
      }

      if (currentCheck.value === newCheck.value) {
        throw createHttpError(
          'New 6-digit PIN must be different from your current PIN.',
          400,
          'PIN_UNCHANGED'
        );
      }

      user.pinHash = await bcrypt.hash(newCheck.value, BCRYPT_ROUNDS);
      await user.save();

      return res.json({
        message: '6-digit PIN updated successfully.',
        user: serializeUser(user),
      });
    })
  );

  router.post(
    '/google',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const rawBody = req.body || {};
      const firebaseIdToken =
        typeof rawBody.firebaseIdToken === 'string' && rawBody.firebaseIdToken.trim()
          ? rawBody.firebaseIdToken.trim()
          : null;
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

      const googleUser = await verifyGoogleToken({ idToken, accessToken, firebaseIdToken });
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
