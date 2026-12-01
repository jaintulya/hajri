import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { isValidYMD, pickerDateToYMD, ymdToPickerDate } from '../utils/format';
import { PrimaryButton } from './PrimaryButton';

/**
 * Cross-platform date picker: native DateTimePicker on iOS/Android, HTML date input modal on Web.
 */
export function CrossPlatformDatePicker({
  visible,
  valueYMD,
  minimumYMD = undefined,
  maximumYMD = undefined,
  onSelectYMD,
  onClose,
}) {
  const { t, fonts, language, type } = useLanguage();
  const [draftYMD, setDraftYMD] = useState(valueYMD);

  useEffect(() => {
    if (visible) {
      setDraftYMD(valueYMD);
    }
  }, [visible, valueYMD]);

  if (!visible) return null;

  if (Platform.OS !== 'web') {
    return (
      <DateTimePicker
        value={ymdToPickerDate(valueYMD)}
        mode="date"
        minimumDate={minimumYMD ? ymdToPickerDate(minimumYMD) : undefined}
        maximumDate={maximumYMD ? ymdToPickerDate(maximumYMD) : undefined}
        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
        onChange={(event, pickedDate) => {
          onClose();
          if (event.type === 'set' && pickedDate) {
            onSelectYMD(pickerDateToYMD(pickedDate));
          }
        }}
      />
    );
  }

  const clampYMD = (raw) => {
    if (!isValidYMD(raw)) return;
    if (minimumYMD && raw < minimumYMD) {
      setDraftYMD(minimumYMD);
      return;
    }
    if (maximumYMD && raw > maximumYMD) {
      setDraftYMD(maximumYMD);
      return;
    }
    setDraftYMD(raw);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOW.receipt]}>
          <Text
            style={[
              styles.title,
              {
                fontFamily: fonts.bold,
                fontSize: type.title,
                lineHeight: getLineHeight(type.title, language),
              },
            ]}
          >
            {t.workerForm.pickDate}
          </Text>
          <View style={styles.webInputWrap}>
            {React.createElement('input', {
              type: 'date',
              value: draftYMD,
              min: minimumYMD || undefined,
              max: maximumYMD || undefined,
              onChange: (e) => clampYMD(e.target.value),
              style: {
                width: '100%',
                minHeight: 52,
                fontSize: 18,
                padding: '10px 14px',
                borderRadius: 14,
                border: `1.5px solid ${COLORS.inputBorder}`,
                backgroundColor: COLORS.inputBg,
                color: COLORS.ink,
                boxSizing: 'border-box',
              },
            })}
          </View>
          <View style={styles.btnRow}>
            <Pressable onPress={onClose} style={styles.cancelBtn} accessibilityRole="button">
              <Text style={[styles.cancelText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
                {t.common.cancel}
              </Text>
            </Pressable>
            <View style={styles.confirmWrap}>
              <PrimaryButton
                label={t.common.ok}
                size="sm"
                onPress={() => {
                  if (isValidYMD(draftYMD)) onSelectYMD(draftYMD);
                  onClose();
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginBottom: SPACING.md,
  },
  webInputWrap: {
    marginBottom: SPACING.md + 4,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  cancelBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  confirmWrap: {
    flex: 1,
  },
});
