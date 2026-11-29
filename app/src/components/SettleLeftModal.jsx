import React, { useEffect, useMemo, useState } from 'react';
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
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { calculateCycleSalary } from '../local/salary';
import {
  formatDateShort,
  formatPerDayRate,
  formatRupees,
  pickerDateToYMD,
  ymdToPickerDate,
} from '../utils/format';
import { PrimaryButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';

export function SettleLeftModal({
  visible,
  worker,
  cycle,
  days = [],
  entries = [],
  today,
  submitting,
  serverError,
  onClose,
  onConfirm,
}) {
  const { t, fonts, language } = useLanguage();

  const maxAllowedDate = today >= worker.startDate ? today : worker.startDate;
  const [leftDate, setLeftDate] = useState(maxAllowedDate);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (visible) {
      setLeftDate(today >= worker.startDate ? today : worker.startDate);
      setShowPicker(false);
    }
  }, [visible, today, worker.startDate]);

  const isInCurrentCycle =
    leftDate >= cycle.cycleStart && leftDate <= cycle.cycleEnd;

  const attendanceRows = useMemo(
    () => days.filter((d) => d.status).map((d) => ({ date: d.date, status: d.status })),
    [days]
  );

  const preview = useMemo(() => {
    if (!isInCurrentCycle) return null;
    return calculateCycleSalary({
      worker: { ...worker, leftDate },
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      attendance: attendanceRows,
      entries,
      today,
    });
  }, [isInCurrentCycle, worker, leftDate, cycle, attendanceRows, entries, today]);

  const rateText = preview
    ? `${formatRupees(preview.monthlySalary)} ÷ ${preview.cycleDays} = ${formatPerDayRate(
        preview.monthlySalary,
        preview.cycleDays
      )}`
    : '';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { fontFamily: fonts.bold }]}>
              {t.settleLeft.title}
            </Text>
            <Text style={[styles.subtitle, { fontFamily: fonts.regular }]}>
              {t.settleLeft.subtitle}
            </Text>

            {serverError ? (
              <View style={styles.gap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
              {t.settleLeft.lastDayLabel}
            </Text>
            <Pressable
              onPress={() => setShowPicker(true)}
              accessibilityRole="button"
              style={styles.dateBtn}
            >
              <MaterialIcons name="event" size={20} color={COLORS.primary} />
              <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold }]}>
                {formatDateShort(leftDate, { includeYear: true, language })}
              </Text>
              <Text style={[styles.changeText, { fontFamily: fonts.semiBold }]}>
                {t.workerForm.pickDate}
              </Text>
            </Pressable>

            {showPicker ? (
              <DateTimePicker
                value={ymdToPickerDate(leftDate)}
                mode="date"
                minimumDate={ymdToPickerDate(worker.startDate)}
                maximumDate={ymdToPickerDate(maxAllowedDate)}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(event, pickedDate) => {
                  setShowPicker(false);
                  if (event.type === 'set' && pickedDate) {
                    setLeftDate(pickerDateToYMD(pickedDate));
                  }
                }}
              />
            ) : null}

            {preview ? (
              <View style={styles.summaryCard}>
                <View style={styles.row}>
                  <Text style={[styles.key, { fontFamily: fonts.regular }]}>
                    {t.settleLeft.periodLabel}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold }]}>
                    {formatDateShort(preview.employedStart, { language })} {t.common.toWord}{' '}
                    {formatDateShort(preview.employedEnd, { includeYear: true, language })} (
                    {formatTemplate(t.workerDetail.daysUnit, { count: preview.employedDays })})
                  </Text>
                </View>

                <View style={[styles.row, styles.rowBorder]}>
                  <Text style={[styles.key, { fontFamily: fonts.regular }]}>
                    {t.settleLeft.rateLabel}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold }]}>
                    {rateText}
                  </Text>
                </View>

                <View style={[styles.row, styles.rowBorder]}>
                  <Text style={[styles.key, { fontFamily: fonts.regular }]}>
                    {formatTemplate(t.settleLeft.earnedLabel, {
                      paid: preview.paidDays,
                      total: preview.cycleDays,
                    })}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold }]}>
                    {formatRupees(preview.earnedSalary)}
                  </Text>
                </View>

                {preview.advancesTotal > 0 ? (
                  <View style={[styles.row, styles.rowBorder]}>
                    <Text style={[styles.key, { fontFamily: fonts.regular }]}>
                      {t.workerDetail.advanceRow}
                    </Text>
                    <Text style={[styles.val, { color: COLORS.absent, fontFamily: fonts.semiBold }]}>
                      -{formatRupees(preview.advancesTotal)}
                    </Text>
                  </View>
                ) : null}

                {preview.extrasTotal > 0 ? (
                  <View style={[styles.row, styles.rowBorder]}>
                    <Text style={[styles.key, { fontFamily: fonts.regular }]}>
                      {t.workerDetail.extraRow}
                    </Text>
                    <Text style={[styles.val, { color: COLORS.present, fontFamily: fonts.semiBold }]}>
                      +{formatRupees(preview.extrasTotal)}
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.row, styles.totalBorder]}>
                  <Text style={[styles.totalKey, { fontFamily: fonts.bold }]}>
                    {preview.workerOwes > 0
                      ? t.workerDetail.workerOwes
                      : t.settleLeft.finalPayLabel}
                  </Text>
                  <Text
                    style={[
                      styles.totalVal,
                      {
                        color: preview.workerOwes > 0 ? COLORS.absent : COLORS.present,
                        fontFamily: fonts.bold,
                      },
                    ]}
                  >
                    {formatRupees(
                      preview.workerOwes > 0 ? preview.workerOwes : preview.paymentAmount
                    )}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.gap}>
                <InlineBanner tone="warning" message={t.settleLeft.crossCycleNote} />
              </View>
            )}

            {preview && preview.unmarkedDays > 0 ? (
              <View style={styles.gap}>
                <InlineBanner
                  tone="warning"
                  message={formatTemplate(t.settleLeft.unmarkedNote, {
                    count: preview.unmarkedDays,
                  })}
                />
              </View>
            ) : null}

            <View style={styles.actions}>
              <PrimaryButton
                label={t.settleLeft.payNowButton}
                onPress={() => onConfirm({ leftDate, payNow: true })}
                loading={submitting}
                icon="payments"
              />
              <PrimaryButton
                label={t.settleLeft.markOnlyButton}
                onPress={() => onConfirm({ leftDate, payNow: false })}
                variant="outlined"
                disabled={submitting}
                icon="person-off"
              />
              <PrimaryButton
                label={t.common.cancel}
                onPress={onClose}
                variant="outlined"
                disabled={submitting}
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
    backgroundColor: 'rgba(31, 36, 33, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    maxHeight: '90%',
  },
  title: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
    marginBottom: SPACING.md,
  },
  gap: {
    marginTop: SPACING.md,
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
    borderRadius: RADIUS,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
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
  summaryCard: {
    marginTop: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    backgroundColor: COLORS.rowAlt,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalBorder: {
    borderTopWidth: 2,
    borderTopColor: COLORS.ink,
  },
  key: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    flexShrink: 1,
  },
  val: {
    fontSize: TYPE.label,
    color: COLORS.ink,
  },
  totalKey: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  totalVal: {
    fontSize: TYPE.title,
  },
  actions: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
});
