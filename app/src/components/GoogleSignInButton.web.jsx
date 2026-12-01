import React, { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { GoogleButtonView } from './GoogleButtonView';

WebBrowser.maybeCompleteAuthSession();

function ConfiguredWebGoogleButton({
  webClientId,
  disabled,
  onBusyChange,
  onError,
  onSlowChange,
}) {
  const { loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);

  const webRedirectUri =
    typeof window !== 'undefined' ? window.location.origin : undefined;

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId,
    redirectUri: webRedirectUri,
    selectAccount: true,
  });

  useEffect(() => {
    let active = true;
    async function finishGoogleSignIn() {
      if (!response) return;
      if (response.type === 'cancel' || response.type === 'dismiss') {
        if (active) {
          setBusy(false);
          if (onBusyChange) onBusyChange(false);
        }
        return;
      }
      if (response.type === 'error') {
        if (active) {
          setBusy(false);
          if (onBusyChange) onBusyChange(false);
          onError(t.auth.googleFailed);
        }
        return;
      }
      if (response.type !== 'success') return;

      const idToken =
        (response.params && response.params.id_token) ||
        (response.authentication && response.authentication.idToken) ||
        null;
      const accessToken =
        (response.authentication && response.authentication.accessToken) ||
        (response.params && response.params.access_token) ||
        null;

      if (!idToken && !accessToken) {
        if (active) {
          setBusy(false);
          if (onBusyChange) onBusyChange(false);
          onError(t.auth.googleFailed);
        }
        return;
      }

      try {
        await loginWithGoogle({ idToken, accessToken, onSlowChange });
      } catch (err) {
        if (active) {
          onError(err && err.message ? err.message : t.auth.googleFailed);
        }
      } finally {
        if (active) {
          setBusy(false);
          if (onBusyChange) onBusyChange(false);
          if (onSlowChange) onSlowChange(false);
        }
      }
    }

    finishGoogleSignIn();
    return () => {
      active = false;
    };
  }, [response, loginWithGoogle, onBusyChange, onError, onSlowChange, t.auth.googleFailed]);

  async function handlePress() {
    if (disabled || busy || !request) return;
    onError('');
    setBusy(true);
    if (onBusyChange) onBusyChange(true);
    try {
      await promptAsync();
    } catch {
      setBusy(false);
      if (onBusyChange) onBusyChange(false);
      onError(t.auth.googleFailed);
    }
  }

  return (
    <GoogleButtonView
      label={t.auth.continueWithGoogle}
      onPress={handlePress}
      disabled={disabled || !request}
      loading={busy}
    />
  );
}

/**
 * Web Chrome implementation using Expo AuthSession Google OAuth.
 */
export function GoogleSignInButton({ disabled = false, onBusyChange, onError, onSlowChange }) {
  const { t } = useLanguage();
  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();

  if (webClientId) {
    return (
      <ConfiguredWebGoogleButton
        webClientId={webClientId}
        disabled={disabled}
        onBusyChange={onBusyChange}
        onError={onError}
        onSlowChange={onSlowChange}
      />
    );
  }

  return (
    <GoogleButtonView
      label={t.auth.continueWithGoogle}
      onPress={() => {
        if (!disabled) onError(t.auth.googleNotConfigured);
      }}
      disabled={disabled}
      loading={false}
    />
  );
}
