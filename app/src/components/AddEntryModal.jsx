import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatDateShort, pickerDateToYMD, ymdToPickerDate } from '../utils/format';
import { FormField } from './FormField';
import { PrimaryButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';
import { SegmentedTabs, SheetHeader } from './LedgerUI';

export function AddEntryModal({
  visible,
  entryType, // 'advance' | 'extra'
  allowTypeSwitch = false,
  subtitle = null,
  defaultDate,
  minDate,
  maxDate,
  submitting,
  serverError,
  onClose,
  onSave,
}) {
  const { t, fonts, language, type } = useLanguage();
  const [selectedType, setSelectedType] = useState(entryType || 'advance');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelectedType(entryType || 'advance');
      setAmount('');
      setNote('');
      setAmountError('');
      setDate(defaultDate);
      setShowDatePicker(false);
    }
  }, [visible, entryType, defaultDate]);

  function handleSubmit() {
    if (submitting) return;
    const amt = /^\d+$/.test(amount) ? Number(amount) : 0;
    if (!Number.isInteger(amt) || amt <= 0) {
      setAmountError(t.workerDetail.entryModal.amountError);
      return;
    }
    setAmountError('');
    onSave({ type: selectedType, amount: amt, date, note: note.trim() });
  }

  const isAdvance = selectedType === 'advance';
  const title = isAdvance
    ? t.workerDetail.entryModal.advanceTitle
    : t.workerDetail.entryModal.extraTitle;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <SheetHeader title={title} subtitle={subtitle} onClose={onClose} />

            {allowTypeSwitch ? (
              <SegmentedTabs
                value={selectedType}
                onChange={setSelectedType}
                style={styles.typeSwitch}
                items={[
                  { key: 'advance', label: t.workerDetail.advanceRow, icon: 'remove-circle-outline' },
                  { key: 'extra', label: t.workerDetail.extraRow, icon: 'add-circle-outline' },
                ]}
              />
            ) : null}

            {serverError ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            <FormField
              label={t.workerDetail.entryModal.amountLabel}
              value={amount}
              onChangeText={(txt) => {
                setAmount(txt.replace(/\D/g, ''));
                if (amountError) setAmountError('');
              }}
              placeholder={t.workerDetail.entryModal.amountPlaceholder}
              keyboardType="number-pad"
              maxLength={7}
              error={amountError}
            />

            <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
              {t.workerDetail.entryModal.dateLabel}
            </Text>
            <Pressable
              onPress={() => setShowDatePicker(true)}
              accessibilityRole="button"
              style={styles.dateBtn}
            >
              <MaterialIcons name="calendar-today" size={20} color={COLORS.primary} />
              <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
                {formatDateShort(date, { includeYear: true, language })}
              </Text>
              <Text style={[styles.changeText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                {t.workerForm.pickDate}
              </Text>
            </Pressable>

            {showDatePicker ? (
              <DateTimePicker
                value={ymdToPickerDate(date)}
                mode="date"
                minimumDate={minDate ? ymdToPickerDate(minDate) : undefined}
                maximumDate={maxDate ? ymdToPickerDate(maxDate) : undefined}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(event, pickedDate) => {
                  setShowDatePicker(false);
                  if (event.type === 'set' && pickedDate) {
                    setDate(pickerDateToYMD(pickedDate));
                  }
                }}
              />
            ) : null}

            <FormField
              label={t.workerDetail.entryModal.noteLabel}
              value={note}
              onChangeText={setNote}
              placeholder={t.workerDetail.entryModal.notePlaceholder}
              autoCapitalize="sentences"
              maxLength={200}
            />

            <View style={styles.actions}>
              <PrimaryButton
                label={
                  isAdvance
                    ? t.workerDetail.entryModal.saveAdvance
                    : t.workerDetail.entryModal.saveExtra
                }
                onPress={handleSubmit}
                loading={submitting}
                icon="check"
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
    maxHeight: '90%',
  },
  typeSwitch: {
    marginBottom: SPACING.md,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  dateBtn: {
    minHeight: TOUCH.minTarget + 4,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  dateBtnText: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  changeText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  actions: {
    marginTop: SPACING.xs,
  },
});
