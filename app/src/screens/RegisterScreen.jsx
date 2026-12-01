import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidPin, isValidUsername } from '../utils/format';
import { AuthFormLayout } from '../components/AuthFormLayout';
import { FormField } from '../components/FormField';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { PrimaryButton } from '../components/PrimaryButton';

export function RegisterScreen({ navigation, route }) {
  const { register } = useAuth();
  const { t } = useLanguage();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [serverAction, setServerAction] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  const isBusy = submitting || googleBusy;
  const prefillUsername = route && route.params && route.params.prefillUsername;

  useEffect(() => {
    if (typeof prefillUsername === 'string' && prefillUsername.trim()) {
      setUsername(prefillUsername.trim());
      setFieldErrors((e) => ({ ...e, username: null }));
      setServerError('');
      setServerAction(null);
    }
  }, [prefillUsername]);

  async function handleRegister() {
    if (isBusy) return;
    setServerError('');
    setServerAction(null);

    const cleanUsername = username.trim();
    const errors = {};
    if (!name.trim()) {
      errors.name = t.auth.errors.nameRequired;
    }
    if (!isValidUsername(cleanUsername)) {
      errors.username = t.auth.errors.usernameInvalid;
    }
    if (!isValidPin(pin)) {
      errors.pin = t.auth.errors.pinInvalid;
    }
    if (!isValidPin(confirmPin)) {
      errors.confirmPin = t.auth.errors.pinInvalid;
    } else if (confirmPin !== pin) {
      errors.confirmPin = t.auth.errors.confirmPinMismatch;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    try {
      await register({
        name: name.trim(),
        username: cleanUsername,
        pin,
        confirmPin,
        onSlowChange: setSlow,
      });
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
      if (err && (err.code === 'USERNAME_EXISTS' || err.status === 409)) {
        setServerAction({
          label: t.auth.usernameExistsAction,
          onPress: () => navigation.navigate('Login', { prefillUsername: cleanUsername }),
        });
      }
    } finally {
      setSubmitting(false);
      setSlow(false);
    }
  }

  return (
    <AuthFormLayout
      headlineTop={t.auth.registerHeadlineTop}
      headlineAccent={t.auth.registerHeadlineAccent}
      showSampleSlip={false}
      slowConnection={slow}
      serverError={serverError}
      serverAction={serverAction}
      switchPrompt={t.auth.alreadyHavePrompt}
      switchActionLabel={t.auth.logInLink}
      onSwitchPress={() => navigation.navigate('Login', { prefillUsername: username.trim() })}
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
        label={t.auth.usernameLabel}
        value={username}
        onChangeText={(txt) => {
          setUsername(txt.replace(/\s/g, '').slice(0, 50));
          if (fieldErrors.username) setFieldErrors((e) => ({ ...e, username: null }));
          if (serverAction) setServerAction(null);
        }}
        placeholder={t.auth.usernamePlaceholder}
        helperText={t.auth.usernameHelper}
        maxLength={50}
        editable={!isBusy}
        error={fieldErrors.username}
      />

      <FormField
        label={t.auth.pinLabel}
        value={pin}
        onChangeText={(txt) => {
          setPin(txt.replace(/\D/g, '').slice(0, 6));
          if (fieldErrors.pin) setFieldErrors((e) => ({ ...e, pin: null }));
        }}
        placeholder="••••••"
        keyboardType="number-pad"
        maxLength={6}
        secureTextEntry={!showPin}
        editable={!isBusy}
        error={fieldErrors.pin}
        rightAction={{
          label: showPin ? t.auth.hidePin : t.auth.showPin,
          onPress: () => setShowPin((v) => !v),
        }}
      />

      <FormField
        label={t.auth.confirmPinLabel}
        value={confirmPin}
        onChangeText={(txt) => {
          setConfirmPin(txt.replace(/\D/g, '').slice(0, 6));
          if (fieldErrors.confirmPin) setFieldErrors((e) => ({ ...e, confirmPin: null }));
        }}
        placeholder="••••••"
        keyboardType="number-pad"
        maxLength={6}
        secureTextEntry={!showConfirmPin}
        editable={!isBusy}
        error={fieldErrors.confirmPin}
        rightAction={{
          label: showConfirmPin ? t.auth.hidePin : t.auth.showPin,
          onPress: () => setShowConfirmPin((v) => !v),
        }}
      />

      <PrimaryButton
        label={t.auth.registerButton}
        onPress={handleRegister}
        loading={submitting}
        disabled={googleBusy}
        icon="check"
        style={styles.submitBtn}
      />

      <GoogleSignInButton
        disabled={submitting}
        onBusyChange={setGoogleBusy}
        onError={(msg) => {
          setServerAction(null);
          setServerError(msg);
        }}
        onSlowChange={setSlow}
      />
    </AuthFormLayout>
  );
}

const styles = StyleSheet.create({
  submitBtn: {
    marginTop: 4,
  },
});
