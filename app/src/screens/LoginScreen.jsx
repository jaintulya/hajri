import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { AuthFormLayout } from '../components/AuthFormLayout';
import { FormField } from '../components/FormField';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { PrimaryButton } from '../components/PrimaryButton';

export function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const { t } = useLanguage();

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  const isBusy = submitting || googleBusy;

  async function handleLogin() {
    if (isBusy) return;
    setServerError('');

    const errors = {};
    if (!/^\d{10}$/.test(mobile)) {
      errors.mobile = t.auth.errors.mobileInvalid;
    }
    if (!/^\d{6}$/.test(pin)) {
      errors.pin = t.auth.errors.pinInvalid;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    try {
      await login({ mobile, pin, onSlowChange: setSlow });
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
      setSlow(false);
    }
  }

  return (
    <AuthFormLayout
      title={t.auth.loginTitle}
      subtitle={t.auth.loginSubtitle}
      slowConnection={slow}
      serverError={serverError}
      switchLabel={t.auth.goToRegister}
      onSwitchPress={() => navigation.navigate('Register')}
      submitting={isBusy}
    >
      <FormField
        label={t.auth.mobileLabel}
        value={mobile}
        onChangeText={(txt) => {
          setMobile(txt.replace(/\D/g, '').slice(0, 10));
          if (fieldErrors.mobile) setFieldErrors((e) => ({ ...e, mobile: null }));
        }}
        placeholder={t.auth.mobilePlaceholder}
        keyboardType="number-pad"
        maxLength={10}
        editable={!isBusy}
        error={fieldErrors.mobile}
      />

      <FormField
        label={t.auth.pinLabel}
        value={pin}
        onChangeText={(txt) => {
          setPin(txt.replace(/\D/g, '').slice(0, 6));
          if (fieldErrors.pin) setFieldErrors((e) => ({ ...e, pin: null }));
        }}
        placeholder={t.auth.pinPlaceholder}
        keyboardType="number-pad"
        maxLength={6}
        secureTextEntry={!showPin}
        editable={!isBusy}
        error={fieldErrors.pin}
        rightAction={{
          icon: showPin ? 'visibility-off' : 'visibility',
          label: showPin ? t.auth.hidePin : t.auth.showPin,
          onPress: () => setShowPin((v) => !v),
        }}
      />

      <PrimaryButton
        label={t.auth.loginButton}
        onPress={handleLogin}
        loading={submitting}
        disabled={googleBusy}
        icon="login"
      />

      <GoogleSignInButton
        disabled={submitting}
        onBusyChange={setGoogleBusy}
        onError={setServerError}
        onSlowChange={setSlow}
      />
    </AuthFormLayout>
  );
}
