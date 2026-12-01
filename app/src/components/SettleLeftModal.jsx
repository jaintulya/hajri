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
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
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
import { SheetHeader } from './LedgerUI';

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
  const { t, fonts, language, type } = useLanguage();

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
            <SheetHeader
              title={t.settleLeft.title}
              subtitle={t.settleLeft.subtitle}
              onClose={onClose}
            />

            {serverError ? (
              <View style={styles.gap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
              {t.settleLeft.lastDayLabel}
            </Text>
            <Pressable
              onPress={() => setShowPicker(true)}
              accessibilityRole="button"
              style={styles.dateBtn}
            >
              <MaterialIcons name="event" size={20} color={COLORS.primary} />
              <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
                {formatDateShort(leftDate, { includeYear: true, language })}
              </Text>
              <Text style={[styles.changeText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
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
                  <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                    {t.settleLeft.periodLabel}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                    {formatDateShort(preview.employedStart, { language })} {t.common.toWord}{' '}
                    {formatDateShort(preview.employedEnd, { includeYear: true, language })} (
                    {formatTemplate(t.workerDetail.daysUnit, { count: preview.employedDays })})
                  </Text>
                </View>

                <View style={[styles.row, styles.rowBorder]}>
                  <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                    {t.settleLeft.rateLabel}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                    {rateText}
                  </Text>
                </View>

                <View style={[styles.row, styles.rowBorder]}>
                  <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                    {formatTemplate(t.settleLeft.earnedLabel, {
                      paid: preview.paidDays,
                      total: preview.cycleDays,
                    })}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                    {formatRupees(preview.earnedSalary)}
                  </Text>
                </View>

                {preview.advancesTotal > 0 ? (
                  <View style={[styles.row, styles.rowBorder]}>
                    <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                      {t.workerDetail.advanceRow}
                    </Text>
                    <Text style={[styles.val, { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.label }]}>
                      -{formatRupees(preview.advancesTotal)}
                    </Text>
                  </View>
                ) : null}

                {preview.extrasTotal > 0 ? (
                  <View style={[styles.row, styles.rowBorder]}>
                    <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                      {t.workerDetail.extraRow}
                    </Text>
                    <Text style={[styles.val, { color: COLORS.present, fontFamily: fonts.semiBold, fontSize: type.label }]}>
                      +{formatRupees(preview.extrasTotal)}
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.row, styles.totalBorder]}>
                  <Text style={[styles.totalKey, { fontFamily: fonts.bold, fontSize: type.body }]}>
                    {preview.workerOwes > 0
                      ? t.workerDetail.workerOwes
                      : t.settleLeft.finalPayLabel}
                  </Text>
                  <Text
                    style={[
                      styles.totalVal,
                      TABULAR_NUMS,
                      {
                        color: preview.workerOwes > 0 ? COLORS.absent : COLORS.present,
                        fontFamily: fonts.bold,
                        fontSize: type.title,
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
                variant="soft"
                size="sm"
                disabled={submitting}
                icon="person-off"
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
    borderRadius: RADII.md,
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
    borderRadius: RADII.lg,
    backgroundColor: COLORS.surfaceElevated,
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
