const { OAuth2Client } = require('google-auth-library');
const { createHttpError } = require('./validators');

const oAuthClient = new OAuth2Client();

function parseAllowedClientIds(raw = process.env.GOOGLE_CLIENT_ID) {
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Verifies a Google OIDC ID token or OAuth2 access token against configured client IDs.
 */
async function verifyGoogleCredentials({ idToken, accessToken }) {
  const allowedClientIds = parseAllowedClientIds();
  if (allowedClientIds.length === 0) {
    throw createHttpError('Google Sign-In is not configured on the server yet.', 503);
  }

  if (typeof idToken === 'string' && idToken.trim()) {
    try {
      const ticket = await oAuthClient.verifyIdToken({
        idToken: idToken.trim(),
        audience: allowedClientIds,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
        throw createHttpError('Google account email is not verified.', 401);
      }
      return {
        sub: String(payload.sub),
        email: String(payload.email).trim().toLowerCase(),
        name:
          (typeof payload.name === 'string' && payload.name.trim()) ||
          String(payload.email).split('@')[0],
      };
    } catch (err) {
      if (err && err.status) throw err;
      throw createHttpError('Invalid or expired Google sign-in token.', 401);
    }
  }

  if (typeof accessToken === 'string' && accessToken.trim()) {
    const cleanToken = accessToken.trim();
    try {
      const infoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(cleanToken)}`
      );
      if (!infoRes.ok) {
        throw createHttpError('Invalid or expired Google access token.', 401);
      }
      const info = await infoRes.json();
      const aud = String(info.aud || info.azp || '');
      if (!allowedClientIds.includes(aud) || Number(info.expires_in) <= 0) {
        throw createHttpError('Google token does not match this app.', 401);
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${cleanToken}` },
      });
      if (!profileRes.ok) {
        throw createHttpError('Could not load Google account profile.', 401);
      }
      const profile = await profileRes.json();
      if (!profile || !profile.sub || !profile.email || profile.email_verified !== true) {
        throw createHttpError('Google account email is not verified.', 401);
      }
      return {
        sub: String(profile.sub),
        email: String(profile.email).trim().toLowerCase(),
        name:
          (typeof profile.name === 'string' && profile.name.trim()) ||
          String(profile.email).split('@')[0],
      };
    } catch (err) {
      if (err && err.status) throw err;
      throw createHttpError('Unable to verify Google sign-in right now.', 401);
    }
  }

  throw createHttpError('Google sign-in credential is required.', 400);
}

module.exports = {
  parseAllowedClientIds,
  verifyGoogleCredentials,
};
