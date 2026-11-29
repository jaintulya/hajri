const { OAuth2Client } = require('google-auth-library');

function getConfiguredGoogleClientIds() {
  const ids = [
    process.env.GOOGLE_WEB_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  if (process.env.GOOGLE_CLIENT_IDS) {
    for (const part of process.env.GOOGLE_CLIENT_IDS.split(',')) {
      const trimmed = part.trim();
      if (trimmed) ids.push(trimmed);
    }
  }
  return [...new Set(ids)];
}

async function verifyGoogleToken({ idToken, accessToken }) {
  const allowedClientIds = getConfiguredGoogleClientIds();
  if (allowedClientIds.length === 0) {
    const err = new Error(
      'Google sign-in is not configured on the server yet. Add GOOGLE_WEB_CLIENT_ID or GOOGLE_ANDROID_CLIENT_ID in server/.env.'
    );
    err.status = 503;
    throw err;
  }

  if (typeof idToken === 'string' && idToken.trim()) {
    try {
      const client = new OAuth2Client();
      const ticket = await client.verifyIdToken({
        idToken: idToken.trim(),
        audience: allowedClientIds,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
        const err = new Error('Google account email is not verified.');
        err.status = 401;
        throw err;
      }
      return {
        googleId: payload.sub,
        email: payload.email.toLowerCase(),
        name: (payload.name || payload.email.split('@')[0] || 'Hajri Owner').trim(),
      };
    } catch (err) {
      if (err && err.status) throw err;
      const authErr = new Error('Google sign-in could not be verified. Please try again.');
      authErr.status = 401;
      throw authErr;
    }
  }

  if (typeof accessToken === 'string' && accessToken.trim()) {
    const token = accessToken.trim();
    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
    );
    if (!infoRes.ok) {
      const err = new Error('Google sign-in could not be verified. Please try again.');
      err.status = 401;
      throw err;
    }
    const info = await infoRes.json();
    const audience = info.aud || info.azp;
    const isVerified = info.email_verified === true || info.email_verified === 'true';
    if (!audience || !allowedClientIds.includes(audience) || !isVerified) {
      const err = new Error('Google sign-in token is invalid for this app.');
      err.status = 401;
      throw err;
    }

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) {
      const err = new Error('Could not fetch Google account details.');
      err.status = 401;
      throw err;
    }
    const profile = await userRes.json();
    if (!profile || !profile.sub || !profile.email) {
      const err = new Error('Google account profile is incomplete.');
      err.status = 401;
      throw err;
    }
    return {
      googleId: profile.sub,
      email: profile.email.toLowerCase(),
      name: (profile.name || profile.email.split('@')[0] || 'Hajri Owner').trim(),
    };
  }

  const err = new Error('Google sign-in token is required.');
  err.status = 400;
  throw err;
}

module.exports = { verifyGoogleToken, getConfiguredGoogleClientIds };
