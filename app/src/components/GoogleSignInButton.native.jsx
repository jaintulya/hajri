import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

let googleConfiguredForClient = '';

function getNativeGoogleSignIn() {
  // Prevent TurboModuleRegistry.getEnforcing crash inside Expo Go sandbox
  if (!TurboModuleRegistry.get('RNGoogleSignin')) {
    return null;
  }
  return require('@react-native-google-signin/google-signin');
}

/**
 * Native Android/iOS implementation using Play Services / Google Sign-In SDK (no browser URI redirect).
 */
export function GoogleSignInButton({ disabled = false, onBusyChange, onError, onSlowChange }) {
  const { loginWithGoogle } = useAuth();
  const { t, fonts, type } = useLanguage();
  const [busy, setBusy] = useState(false);

  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();

  async function handlePress() {
    if (disabled || busy) return;
    onError('');

    const nativeSdk = getNativeGoogleSignIn();
    if (!nativeSdk) {
      onError(t.auth.googleApkOnly);
      return;
    }

    if (!webClientId) {
      onError(t.auth.googleNotConfigured);
      return;
    }

    const { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } = nativeSdk;

    setBusy(true);
    if (onBusyChange) onBusyChange(true);

    try {
      if (googleConfiguredForClient !== webClientId) {
        GoogleSignin.configure({
          webClientId,
          scopes: ['profile', 'email'],
        });
        googleConfiguredForClient = webClientId;
      }

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();

      if (isCancelledResponse && isCancelledResponse(res)) {
        return;
      }
      if (!res || res.type !== 'success' || !res.data || !res.data.idToken) {
        onError(t.auth.googleFailed);
        return;
      }

      await loginWithGoogle({ idToken: res.data.idToken, onSlowChange });
    } catch (err) {
      if (isErrorWithCode && isErrorWithCode(err)) {
        if (err.code === statusCodes.SIGN_IN_CANCELLED) {
          return;
        }
        if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          onError(t.auth.googlePlayServices);
          return;
        }
      }
      onError(err && err.message ? err.message : t.auth.googleFailed);
    } finally {
      setBusy(false);
      if (onBusyChange) onBusyChange(false);
      if (onSlowChange) onSlowChange(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={[styles.dividerText, { fontFamily: fonts.medium, fontSize: type.caption }]}>
          {t.auth.orDivider}
        </Text>
        <View style={styles.dividerLine} />
      </View>

      <Pressable
        onPress={handlePress}
        disabled={disabled || busy}
        accessibilityRole="button"
        accessibilityLabel={t.auth.continueWithGoogle}
        accessibilityState={{ disabled: disabled || busy, busy }}
        style={({ pressed }) => [
          styles.btn,
          { opacity: disabled || busy ? 0.55 : pressed ? 0.85 : 1 },
        ]}
      >
        {busy ? (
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
              {t.auth.continueWithGoogle}
            </Text>
          </View>
        )}
      </Pressable>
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
