import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidPin, isValidUsername } from '../utils/format';
import { AuthFormLayout } from '../components/AuthFormLayout';
import { FormField } from '../components/FormField';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { PrimaryButton } from '../components/PrimaryButton';

export function LoginScreen({ navigation, route }) {
  const { login } = useAuth();
  const { t } = useLanguage();

  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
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

  async function handleLogin() {
    if (isBusy) return;
    setServerError('');
    setServerAction(null);

    const cleanUsername = username.trim();
    const errors = {};
    if (!isValidUsername(cleanUsername)) {
      errors.username = t.auth.errors.usernameInvalid;
    }
    if (!isValidPin(pin)) {
      errors.pin = t.auth.errors.pinInvalid;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    try {
      await login({ username: cleanUsername, pin, onSlowChange: setSlow });
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
      if (err && (err.code === 'USER_NOT_FOUND' || err.status === 404)) {
        setServerAction({
          label: t.auth.userNotFoundAction,
          onPress: () => navigation.navigate('Register', { prefillUsername: cleanUsername }),
        });
      }
    } finally {
      setSubmitting(false);
      setSlow(false);
    }
  }

  return (
    <AuthFormLayout
      headlineTop={t.auth.loginHeadlineTop}
      headlineAccent={t.auth.loginHeadlineAccent}
      showSampleSlip
      slowConnection={slow}
      serverError={serverError}
      serverAction={serverAction}
      switchPrompt={t.auth.newHerePrompt}
      switchActionLabel={t.auth.createAccountLink}
      onSwitchPress={() => navigation.navigate('Register', { prefillUsername: username.trim() })}
      submitting={isBusy}
      footerSlot={
        <View style={styles.previewWrap}>
          <PrimaryButton
            label={t.preview.openButton}
            variant="text"
            onPress={() => navigation.navigate('ButtonsPreview')}
            style={styles.previewBtn}
          />
        </View>
      }
    >
      <FormField
        label={t.auth.usernameLabel}
        value={username}
        onChangeText={(txt) => {
          setUsername(txt.replace(/\s/g, '').slice(0, 50));
          if (fieldErrors.username) setFieldErrors((e) => ({ ...e, username: null }));
          if (serverAction) setServerAction(null);
        }}
        placeholder={t.auth.usernamePlaceholder}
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

      <PrimaryButton
        label={t.auth.loginButton}
        onPress={handleLogin}
        loading={submitting}
        disabled={googleBusy}
        icon="arrow"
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
  previewWrap: {
    alignItems: 'center',
    marginTop: 4,
  },
  previewBtn: {
    alignSelf: 'center',
  },
});
