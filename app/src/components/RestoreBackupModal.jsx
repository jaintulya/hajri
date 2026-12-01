import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, RADII, SPACING, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { parseBackupPayload } from '../local/localDb';
import { PrimaryButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';
import { SheetHeader } from './LedgerUI';

export function RestoreBackupModal({ visible, restoring, serverError, onClose, onRestore }) {
  const { t, fonts, type } = useLanguage();
  const [rawText, setRawText] = useState('');

  useEffect(() => {
    if (visible) {
      setRawText('');
    }
  }, [visible]);

  const parsedCheck = useMemo(() => {
    if (!rawText.trim()) return { empty: true, ok: false, data: null, error: '' };
    try {
      const data = parseBackupPayload(rawText);
      return { empty: false, ok: true, data, error: '' };
    } catch (err) {
      return {
        empty: false,
        ok: false,
        data: null,
        error: err && err.message ? err.message : t.common.unexpectedError,
      };
    }
  }, [rawText, t.common.unexpectedError]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <SheetHeader
              title={t.settings.restoreTitle}
              subtitle={t.settings.restoreSubtitle}
              onClose={restoring ? undefined : onClose}
            />

            {serverError ? (
              <View style={styles.gap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            <TextInput
              value={rawText}
              onChangeText={setRawText}
              placeholder={t.settings.restorePlaceholder}
              placeholderTextColor={COLORS.mutedInk}
              multiline
              textAlignVertical="top"
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.textArea,
                { fontSize: type.label, fontFamily: fonts.regular },
              ]}
            />

            {!parsedCheck.empty && parsedCheck.error ? (
              <View style={styles.gap}>
                <InlineBanner tone="error" message={parsedCheck.error} />
              </View>
            ) : null}

            {parsedCheck.ok && parsedCheck.data ? (
              <View style={styles.gap}>
                <InlineBanner
                  tone="info"
                  iconName="check-circle-outline"
                  message={formatTemplate(t.settings.restorePreview, {
                    workers: parsedCheck.data.workers.length,
                    attendance: parsedCheck.data.attendance.length,
                    entries: parsedCheck.data.entries.length,
                    payments: parsedCheck.data.settlements.length,
                  })}
                />
                <Text style={[styles.warningText, { fontSize: type.caption, fontFamily: fonts.semiBold }]}>
                  {t.settings.restoreWarning}
                </Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              <PrimaryButton
                label={t.settings.restoreConfirmButton}
                onPress={() => onRestore(rawText)}
                disabled={!parsedCheck.ok}
                loading={restoring}
                icon="restore"
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 35, 31, 0.48)',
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
  textArea: {
    minHeight: 150,
    maxHeight: 240,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceElevated,
    padding: SPACING.sm + 4,
    color: COLORS.ink,
    fontSize: TYPE.label,
  },
  gap: {
    marginTop: SPACING.sm + 2,
  },
  warningText: {
    color: COLORS.half,
    marginTop: SPACING.xs + 2,
  },
  actions: {
    marginTop: SPACING.md,
  },
});
