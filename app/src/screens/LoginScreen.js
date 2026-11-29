import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPE } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { LanguagePills } from '../components/LanguagePills';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';

export function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const { t, fonts } = useLanguage();

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    if (submitting) return;
    setServerError('');

    const errors = {};
    if (!/^\d{10}$/.test(mobile)) {
      errors.mobile = t.auth.mobileInvalid;
    }
    if (!/^\d{6}$/.test(pin)) {
      errors.pin = t.auth.pinInvalid;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ mobile, pin });
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.brand, { fontFamily: fonts.bold }]}>{t.appName}</Text>
        <Text style={[styles.title, { fontFamily: fonts.bold }]}>{t.auth.loginTitle}</Text>
        <Text style={[styles.subtitle, { fontFamily: fonts.regular }]}>
          {t.auth.loginSubtitle}
        </Text>
      </View>

      <LanguagePills />

      <View style={styles.panel}>
        {serverError ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="error" message={serverError} />
          </View>
        ) : null}

        <GoogleSignInButton disabled={submitting} onError={setServerError} />

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={[styles.dividerText, { fontFamily: fonts.medium }]}>
            {t.auth.orDivider}
          </Text>
          <View style={styles.dividerLine} />
        </View>

        <FormField
          label={t.auth.mobileLabel}
          value={mobile}
          onChangeText={(text) => {
            setMobile(text.replace(/\D/g, '').slice(0, 10));
            if (fieldErrors.mobile) setFieldErrors((e) => ({ ...e, mobile: null }));
          }}
          placeholder={t.auth.mobilePlaceholder}
          keyboardType="number-pad"
          maxLength={10}
          error={fieldErrors.mobile}
        />

        <FormField
          label={t.auth.pinLabel}
          value={pin}
          onChangeText={(text) => {
            setPin(text.replace(/\D/g, '').slice(0, 6));
            if (fieldErrors.pin) setFieldErrors((e) => ({ ...e, pin: null }));
          }}
          placeholder={t.auth.pinPlaceholder}
          keyboardType="number-pad"
          maxLength={6}
          secureTextEntry={!showPin}
          error={fieldErrors.pin}
          rightAction={{
            icon: showPin ? 'visibility-off' : 'visibility',
            label: showPin ? t.common.hide : t.common.show,
            onPress: () => setShowPin((v) => !v),
          }}
        />

        <View style={styles.bannerGap}>
          <InlineBanner tone="info" message={t.auth.pinRecoveryNotice} />
        </View>

        <PrimaryButton
          label={t.auth.loginButton}
          onPress={handleLogin}
          loading={submitting}
        />
      </View>

      <PrimaryButton
        label={t.auth.goToRegister}
        onPress={() => navigation.navigate('Register')}
        variant="outlined"
        disabled={submitting}
        style={styles.switchBtn}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: SPACING.md,
    marginBottom: SPACING.md,
  },
  brand: {
    fontSize: TYPE.label,
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
    marginTop: SPACING.xs,
  },
  subtitle: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.md,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginVertical: SPACING.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
  },
  switchBtn: {
    marginTop: SPACING.md,
  },
});
