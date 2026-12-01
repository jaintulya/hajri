const { OAuth2Client } = require('google-auth-library');
const { createHttpError } = require('./validators');

const oAuthClient = new OAuth2Client();
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let firebaseCertsCache = {
  certs: null,
  expiresAtMs: 0,
};

function parseAllowedClientIds(raw = process.env.GOOGLE_CLIENT_ID) {
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseAllowedFirebaseProjects(raw = process.env.FIREBASE_PROJECT_ID) {
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseMaxAgeSeconds(cacheControl) {
  if (typeof cacheControl !== 'string') return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const secs = Number(match[1]);
  return Number.isFinite(secs) && secs > 0 ? secs : 3600;
}

async function fetchFirebaseCerts() {
  const now = Date.now();
  if (firebaseCertsCache.certs && now < firebaseCertsCache.expiresAtMs) {
    return firebaseCertsCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw createHttpError('Unable to verify Firebase sign-in certificates right now.', 503);
  }
  const certs = await res.json();
  if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
    throw createHttpError('Unable to verify Firebase sign-in certificates right now.', 503);
  }

  const maxAgeSecs = parseMaxAgeSeconds(res.headers.get('cache-control'));
  firebaseCertsCache = {
    certs,
    expiresAtMs: now + maxAgeSecs * 1000,
  };
  return certs;
}

/**
 * Verifies a Firebase Auth ID token issued for one of the configured Firebase projects.
 */
async function verifyFirebaseIdToken(
  firebaseIdToken,
  { allowedProjects = parseAllowedFirebaseProjects(), getCerts = fetchFirebaseCerts } = {}
) {
  if (allowedProjects.length === 0) {
    throw createHttpError('Firebase Authentication is not configured on the server yet.', 503);
  }

  const cleanToken = typeof firebaseIdToken === 'string' ? firebaseIdToken.trim() : '';
  if (!cleanToken) {
    throw createHttpError('Firebase sign-in token is required.', 400);
  }

  const certs = await getCerts();
  const issuers = allowedProjects.map((projectId) => `https://securetoken.google.com/${projectId}`);

  let payload;
  try {
    const ticket = await oAuthClient.verifySignedJwtWithCertsAsync(
      cleanToken,
      certs,
      allowedProjects,
      issuers
    );
    payload = ticket.getPayload();
  } catch (err) {
    if (err && err.status) throw err;
    throw createHttpError('Invalid or expired Firebase sign-in token.', 401);
  }

  const nowSecs = Math.floor(Date.now() / 1000);
  const authTime = Number(payload && payload.auth_time);
  if (
    !payload ||
    typeof payload.sub !== 'string' ||
    !payload.sub.trim() ||
    payload.sub.length > 128 ||
    !Number.isFinite(authTime) ||
    authTime > nowSecs + 300
  ) {
    throw createHttpError('Invalid or expired Firebase sign-in token.', 401);
  }

  const signInProvider = payload.firebase && payload.firebase.sign_in_provider;
  if (signInProvider !== 'google.com') {
    throw createHttpError('Only Google sign-in is supported for Firebase tokens.', 401);
  }

  if (!payload.email || payload.email_verified !== true) {
    throw createHttpError('Google account email is not verified.', 401);
  }

  const googleIdentities =
    payload.firebase &&
    payload.firebase.identities &&
    Array.isArray(payload.firebase.identities['google.com'])
      ? payload.firebase.identities['google.com']
      : null;
  const sub =
    googleIdentities && googleIdentities[0] ? String(googleIdentities[0]) : String(payload.sub);

  return {
    sub,
    email: String(payload.email).trim().toLowerCase(),
    name:
      (typeof payload.name === 'string' && payload.name.trim()) ||
      String(payload.email).split('@')[0],
  };
}

/**
 * Verifies a Firebase ID token, Google OIDC ID token, or OAuth2 access token.
 */
async function verifyGoogleCredentials({ idToken, accessToken, firebaseIdToken }) {
  const allowedClientIds = parseAllowedClientIds();
  const allowedProjects = parseAllowedFirebaseProjects();

  if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim()) {
    if (allowedProjects.length > 0) {
      return verifyFirebaseIdToken(firebaseIdToken.trim(), { allowedProjects });
    }
    // If Firebase project ID is not configured on the server yet, allow fallback to Google OIDC if also supplied
    const hasGoogleFallback =
      allowedClientIds.length > 0 &&
      ((typeof idToken === 'string' && idToken.trim()) ||
        (typeof accessToken === 'string' && accessToken.trim()));
    if (!hasGoogleFallback) {
      throw createHttpError('Google Sign-In is not configured on the server yet.', 503);
    }
  }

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
  parseAllowedFirebaseProjects,
  verifyFirebaseIdToken,
  verifyGoogleCredentials,
};
