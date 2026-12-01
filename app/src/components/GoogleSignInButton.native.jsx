import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { signInWithNativeFirebaseGoogle } from '../utils/firebaseAuth';
import { GoogleButtonView } from './GoogleButtonView';

/**
 * Native Android/iOS implementation using Google Sign-In + Firebase Authentication.
 */
export function GoogleSignInButton({ disabled = false, onBusyChange, onError, onSlowChange }) {
  const { loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);

  async function handlePress() {
    if (disabled || busy) return;
    onError('');
    setBusy(true);
    if (onBusyChange) onBusyChange(true);

    try {
      const result = await signInWithNativeFirebaseGoogle({
        apkOnlyMessage: t.auth.googleApkOnly,
        notConfiguredMessage: t.auth.googleNotConfigured,
        playServicesMessage: t.auth.googlePlayServices,
        developerErrorMessage: t.auth.googleDeveloperError,
        failedMessage: t.auth.googleFailed,
      });

      if (!result || result.cancelled) {
        return;
      }

      await loginWithGoogle({
        firebaseIdToken: result.firebaseIdToken,
        idToken: result.googleIdToken,
        onSlowChange,
      });
    } catch (err) {
      onError(err && err.message ? err.message : t.auth.googleFailed);
    } finally {
      setBusy(false);
      if (onBusyChange) onBusyChange(false);
      if (onSlowChange) onSlowChange(false);
    }
  }

  return (
    <GoogleButtonView
      label={t.auth.continueWithGoogle}
      onPress={handlePress}
      disabled={disabled}
      loading={busy}
    />
  );
}
