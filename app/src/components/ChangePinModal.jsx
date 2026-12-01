import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, RADII, SPACING } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isValidPin } from '../utils/format';
import { FormField } from './FormField';
import { SheetHeader } from './LedgerUI';
import { PrimaryButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';

/**
 * Authenticated-only bottom sheet allowing username + PIN owners to update their 6-digit PIN.
 */
export function ChangePinModal({ visible, onClose, onSuccess }) {
  const { changePin } = useAuth();
  const { t } = useLanguage();

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (visible) {
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setFieldErrors({});
      setServerError('');
      setSlow(false);
    }
  }, [visible]);

  async function handleSave() {
    if (submitting) return;
    setServerError('');

    const errors = {};
    if (!isValidPin(currentPin)) errors.currentPin = t.auth.errors.pinInvalid;
    if (!isValidPin(newPin)) errors.newPin = t.auth.errors.pinInvalid;
    if (!isValidPin(confirmNewPin)) {
      errors.confirmNewPin = t.auth.errors.pinInvalid;
    } else if (newPin !== confirmNewPin) {
      errors.confirmNewPin = t.auth.errors.confirmPinMismatch;
    }
    if (!errors.currentPin && !errors.newPin && currentPin === newPin) {
      errors.newPin = t.settings.changePinSameError;
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    try {
      await changePin({
        currentPin,
        newPin,
        confirmNewPin,
        onSlowChange: setSlow,
      });
      onSuccess();
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
      setSlow(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={submitting ? undefined : onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <SheetHeader
              title={t.settings.changePinTitle}
              subtitle={t.settings.changePinSubtitle}
              onClose={submitting ? undefined : onClose}
            />

            {slow ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
              </View>
            ) : null}

            {serverError ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            <FormField
              label={t.settings.currentPinLabel}
              value={currentPin}
              onChangeText={(txt) => {
                setCurrentPin(txt.replace(/\D/g, '').slice(0, 6));
                if (fieldErrors.currentPin) setFieldErrors((e) => ({ ...e, currentPin: null }));
              }}
              placeholder={t.settings.currentPinPlaceholder}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry={!showCurrent}
              editable={!submitting}
              error={fieldErrors.currentPin}
              rightAction={{
                icon: showCurrent ? 'visibility-off' : 'visibility',
                label: showCurrent ? t.auth.hidePin : t.auth.showPin,
                onPress: () => setShowCurrent((v) => !v),
              }}
            />

            <FormField
              label={t.settings.newPinLabel}
              value={newPin}
              onChangeText={(txt) => {
                setNewPin(txt.replace(/\D/g, '').slice(0, 6));
                if (fieldErrors.newPin) setFieldErrors((e) => ({ ...e, newPin: null }));
              }}
              placeholder={t.settings.newPinPlaceholder}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry={!showNew}
              editable={!submitting}
              error={fieldErrors.newPin}
              rightAction={{
                icon: showNew ? 'visibility-off' : 'visibility',
                label: showNew ? t.auth.hidePin : t.auth.showPin,
                onPress: () => setShowNew((v) => !v),
              }}
            />

            <FormField
              label={t.settings.confirmNewPinLabel}
              value={confirmNewPin}
              onChangeText={(txt) => {
                setConfirmNewPin(txt.replace(/\D/g, '').slice(0, 6));
                if (fieldErrors.confirmNewPin) setFieldErrors((e) => ({ ...e, confirmNewPin: null }));
              }}
              placeholder={t.settings.confirmNewPinPlaceholder}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry={!showConfirm}
              editable={!submitting}
              error={fieldErrors.confirmNewPin}
              rightAction={{
                icon: showConfirm ? 'visibility-off' : 'visibility',
                label: showConfirm ? t.auth.hidePin : t.auth.showPin,
                onPress: () => setShowConfirm((v) => !v),
              }}
            />

            <PrimaryButton
              label={t.settings.changePinSave}
              onPress={handleSave}
              loading={submitting}
              icon="lock-reset"
              style={styles.saveBtn}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.lg,
    maxHeight: '88%',
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  saveBtn: {
    marginTop: SPACING.xs,
  },
});
