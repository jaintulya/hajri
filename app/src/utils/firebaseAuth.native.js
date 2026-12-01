import { TurboModuleRegistry } from 'react-native';

let configuredWebClientId = '';

function isNativeFirebaseAvailable() {
  return Boolean(
    TurboModuleRegistry.get('NativeRNFBTurboApp') &&
      TurboModuleRegistry.get('NativeRNFBTurboAuth')
  );
}

function isNativeGoogleSignInAvailable() {
  return isNativeFirebaseAvailable() && Boolean(TurboModuleRegistry.get('RNGoogleSignin'));
}

function resolveGoogleWebClientId() {
  const envClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();
  if (envClientId) return envClientId;

  try {
    const config = require('../../google-services.json');
    const clients = config && Array.isArray(config.client) ? config.client : [];
    for (const entry of clients) {
      const oauthClients = entry && Array.isArray(entry.oauth_client) ? entry.oauth_client : [];
      const webClient = oauthClients.find((c) => c && c.client_type === 3 && c.client_id);
      if (webClient && webClient.client_id) {
        return String(webClient.client_id).trim();
      }
    }
  } catch {
    // Ignore if google-services.json is unavailable in JS bundle
  }
  return '';
}

function getFirebaseAuthInstance() {
  if (!isNativeFirebaseAvailable()) return null;
  try {
    const { getApp, getApps } = require('@react-native-firebase/app');
    const { getAuth } = require('@react-native-firebase/auth');
    const apps = getApps();
    if (!apps || apps.length === 0) {
      return null;
    }
    return getAuth(getApp());
  } catch {
    return null;
  }
}

export function waitForRestoredFirebaseUser(timeoutMs = 2000) {
  const auth = getFirebaseAuthInstance();
  if (!auth) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe = null;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        if (typeof unsubscribe === 'function') unsubscribe();
        resolve(auth.currentUser || null);
      }
    }, timeoutMs);

    try {
      const { onAuthStateChanged } = require('@react-native-firebase/auth');
      unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          if (typeof unsubscribe === 'function') unsubscribe();
          resolve(fbUser || null);
        }
      });
    } catch {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }
  });
}

export function subscribeFirebaseAuthState(onChange) {
  const auth = getFirebaseAuthInstance();
  if (!auth) return () => {};

  try {
    const { onAuthStateChanged } = require('@react-native-firebase/auth');
    return onAuthStateChanged(auth, onChange);
  } catch {
    return () => {};
  }
}

export async function getFreshFirebaseIdToken(fbUser) {
  if (!fbUser || typeof fbUser.getIdToken !== 'function') return null;
  return fbUser.getIdToken();
}

function mapNativeAuthError(err, messages) {
  const code = err && err.code ? String(err.code) : '';
  if (
    code === '10' ||
    code === 'DEVELOPER_ERROR' ||
    code === 'auth/developer-error'
  ) {
    return messages.developerErrorMessage || messages.failedMessage;
  }
  if (err && err.message) {
    return err.message;
  }
  return messages.failedMessage;
}

/**
 * Interactive Android/iOS sign-in: opens Google account selector, authenticates Firebase
 * via GoogleAuthProvider credential, and returns the Firebase ID token + Google ID token.
 */
export async function signInWithNativeFirebaseGoogle(messages) {
  if (!isNativeGoogleSignInAvailable()) {
    throw new Error(messages.apkOnlyMessage);
  }

  const webClientId = resolveGoogleWebClientId();
  if (!webClientId) {
    throw new Error(messages.notConfiguredMessage);
  }

  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error(messages.notConfiguredMessage);
  }

  const {
    GoogleSignin,
    isCancelledResponse,
    isErrorWithCode,
    isSuccessResponse,
    statusCodes,
  } = require('@react-native-google-signin/google-signin');
  const { GoogleAuthProvider, signInWithCredential } = require('@react-native-firebase/auth');

  try {
    if (configuredWebClientId !== webClientId) {
      GoogleSignin.configure({
        webClientId,
        scopes: ['profile', 'email'],
      });
      configuredWebClientId = webClientId;
    }

    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    // Clear any cached Google account so the Android account picker prompts explicitly
    if (typeof GoogleSignin.hasPreviousSignIn === 'function' && GoogleSignin.hasPreviousSignIn()) {
      await GoogleSignin.signOut().catch(() => {});
    }

    const response = await GoogleSignin.signIn();

    if (
      (isCancelledResponse && isCancelledResponse(response)) ||
      (response && response.type === 'cancelled')
    ) {
      return { cancelled: true };
    }

    if (isSuccessResponse && !isSuccessResponse(response)) {
      throw new Error(messages.failedMessage);
    }

    const googleIdToken = response && response.data && response.data.idToken;
    if (!googleIdToken) {
      throw new Error(messages.failedMessage);
    }

    const credential = GoogleAuthProvider.credential(googleIdToken);
    const userCredential = await signInWithCredential(auth, credential);
    const firebaseIdToken = await userCredential.user.getIdToken();

    return {
      cancelled: false,
      firebaseIdToken,
      googleIdToken,
      firebaseUser: userCredential.user,
    };
  } catch (err) {
    if (isErrorWithCode && isErrorWithCode(err)) {
      if (
        err.code === statusCodes.SIGN_IN_CANCELLED ||
        err.code === statusCodes.IN_PROGRESS
      ) {
        return { cancelled: true };
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error(messages.playServicesMessage);
      }
    }
    throw new Error(mapNativeAuthError(err, messages));
  }
}

export async function signOutNativeFirebaseGoogle() {
  const auth = getFirebaseAuthInstance();
  if (auth) {
    try {
      const { signOut } = require('@react-native-firebase/auth');
      await signOut(auth);
    } catch {
      // Ignore if no Firebase session exists.
    }
  }

  if (TurboModuleRegistry.get('RNGoogleSignin')) {
    try {
      const { GoogleSignin } = require('@react-native-google-signin/google-signin');
      await GoogleSignin.signOut();
    } catch {
      // Ignore if user signed in with PIN or no cached Google session exists.
    }
  }
}
