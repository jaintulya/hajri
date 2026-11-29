import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { PrimaryButton } from './PrimaryButton';

WebBrowser.maybeCompleteAuthSession();

function getGoogleClientConfig() {
  const androidClientId = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '').trim() || undefined;
  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim() || undefined;
  const iosClientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '').trim() || undefined;

  const isConfigured =
    Platform.OS === 'android'
      ? Boolean(androidClientId)
      : Platform.OS === 'ios'
        ? Boolean(iosClientId)
        : Boolean(webClientId);

  return { androidClientId, webClientId, iosClientId, isConfigured };
}

function ConfiguredGoogleButton({
  androidClientId,
  webClientId,
  iosClientId,
  disabled,
  onError,
}) {
  const { loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const [submitting, setSubmitting] = useState(false);

  const [request, response, promptAsync] = Google.useAuthRequest({
    androidClientId,
    webClientId,
    iosClientId,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (!response) return;

    if (response.type === 'cancel' || response.type === 'dismiss') {
      setSubmitting(false);
      onError(t.auth.googleCancelled);
      return;
    }

    if (response.type === 'error') {
      setSubmitting(false);
      onError(t.auth.googleFailed);
      return;
    }

    if (response.type === 'success') {
      const idToken =
        response.authentication?.idToken || response.params?.id_token || null;
      const accessToken =
        response.authentication?.accessToken || response.params?.access_token || null;

      if (!idToken && !accessToken) {
        setSubmitting(false);
        onError(t.auth.googleFailed);
        return;
      }

      setSubmitting(true);
      loginWithGoogle({ idToken, accessToken })
        .catch((err) => {
          onError(err && err.message ? err.message : t.auth.googleFailed);
        })
        .finally(() => {
          setSubmitting(false);
        });
    }
  }, [response, loginWithGoogle, onError, t.auth.googleCancelled, t.auth.googleFailed]);

  async function handlePress() {
    if (disabled || submitting || !request) return;
    onError('');
    setSubmitting(true);
    try {
      const res = await promptAsync();
      if (res && res.type !== 'success') {
        setSubmitting(false);
      }
    } catch {
      setSubmitting(false);
      onError(t.auth.googleFailed);
    }
  }

  return (
    <PrimaryButton
      label={t.auth.continueWithGoogle}
      onPress={handlePress}
      variant="outlined"
      icon="account-circle"
      loading={submitting}
      disabled={disabled || !request}
    />
  );
}

export function GoogleSignInButton({ disabled = false, onError }) {
  const { t } = useLanguage();
  const config = getGoogleClientConfig();

  if (!config.isConfigured) {
    return (
      <PrimaryButton
        label={t.auth.continueWithGoogle}
        onPress={() => onError(t.auth.googleNotConfigured)}
        variant="outlined"
        icon="account-circle"
        disabled={disabled}
      />
    );
  }

  return (
    <ConfiguredGoogleButton
      androidClientId={config.androidClientId}
      webClientId={config.webClientId}
      iosClientId={config.iosClientId}
      disabled={disabled}
      onError={onError}
    />
  );
}
