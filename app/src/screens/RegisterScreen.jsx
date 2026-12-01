import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { AuthFormLayout } from '../components/AuthFormLayout';
import { FormField } from '../components/FormField';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { PrimaryButton } from '../components/PrimaryButton';

export function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const { t } = useLanguage();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  const isBusy = submitting || googleBusy;

  async function handleRegister() {
    if (isBusy) return;
    setServerError('');

    const errors = {};
    if (!name.trim()) {
      errors.name = t.auth.errors.nameRequired;
    }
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
      await register({ name: name.trim(), mobile, pin, onSlowChange: setSlow });
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
      setSlow(false);
    }
  }

  return (
    <AuthFormLayout
      title={t.auth.registerTitle}
      subtitle={t.auth.registerSubtitle}
      slowConnection={slow}
      serverError={serverError}
      switchLabel={t.auth.goToLogin}
      onSwitchPress={() => navigation.navigate('Login')}
      submitting={isBusy}
    >
      <FormField
        label={t.auth.nameLabel}
        value={name}
        onChangeText={(txt) => {
          setName(txt);
          if (fieldErrors.name) setFieldErrors((e) => ({ ...e, name: null }));
        }}
        placeholder={t.auth.namePlaceholder}
        autoCapitalize="words"
        maxLength={80}
        editable={!isBusy}
        error={fieldErrors.name}
      />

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
        label={t.auth.registerButton}
        onPress={handleRegister}
        loading={submitting}
        disabled={googleBusy}
        icon="person-add"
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
