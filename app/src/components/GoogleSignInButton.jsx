import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

WebBrowser.maybeCompleteAuthSession();

function GoogleButtonView({ label, onPress, disabled, loading }) {
  const { fonts, type } = useLanguage();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.btn,
        { opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={COLORS.primary} />
      ) : (
        <View style={styles.content}>
          <View style={styles.badge}>
            <MaterialIcons name="account-circle" size={22} color={COLORS.primary} />
          </View>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[styles.label, { fontFamily: fonts.bold, fontSize: type.body }]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function ConfiguredGoogleButton({
  webClientId,
  androidClientId,
  disabled,
  onBusyChange,
  onError,
  onSlowChange,
}) {
  const { loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);

  const webRedirectUri =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: webClientId || undefined,
    androidClientId: androidClientId || undefined,
    iosClientId: webClientId || undefined,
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
 * Renders Google Sign-In button using Expo AuthSession when OAuth client IDs are configured.
 */
export function GoogleSignInButton({ disabled = false, onBusyChange, onError, onSlowChange }) {
  const { t, fonts, type } = useLanguage();
  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();
  const androidClientId = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '').trim();
  const activeClientId = Platform.select({
    web: webClientId,
    android: androidClientId,
    default: webClientId,
  });

  return (
    <View style={styles.wrap}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={[styles.dividerText, { fontFamily: fonts.medium, fontSize: type.caption }]}>
          {t.auth.orDivider}
        </Text>
        <View style={styles.dividerLine} />
      </View>

      {activeClientId ? (
        <ConfiguredGoogleButton
          webClientId={webClientId}
          androidClientId={androidClientId}
          disabled={disabled}
          onBusyChange={onBusyChange}
          onError={onError}
          onSlowChange={onSlowChange}
        />
      ) : (
        <GoogleButtonView
          label={t.auth.continueWithGoogle}
          onPress={() => {
            if (!disabled) onError(t.auth.googleNotConfigured);
          }}
          disabled={disabled}
          loading={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: SPACING.md,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
  },
  btn: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    textAlign: 'center',
  },
});
