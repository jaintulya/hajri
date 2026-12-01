import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  formatRupees,
} from '../utils/format';
import { CrossPlatformDatePicker } from './CrossPlatformDatePicker';
import { PrimaryButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';
import { SheetHeader } from './LedgerUI';

const MS_PER_DAY = 86400000;

function countDaysInclusive(startYmd, endYmd) {
  if (!startYmd || !endYmd || endYmd < startYmd) return 0;
  const sMs = Date.UTC(
    Number(startYmd.slice(0, 4)),
    Number(startYmd.slice(5, 7)) - 1,
    Number(startYmd.slice(8, 10))
  );
  const eMs = Date.UTC(
    Number(endYmd.slice(0, 4)),
    Number(endYmd.slice(5, 7)) - 1,
    Number(endYmd.slice(8, 10))
  );
  return Math.round((eMs - sMs) / MS_PER_DAY) + 1;
}

export function SettleLeftModal({
  visible,
  worker,
  cycle,
  days = [],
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

  const isInCurrentCycle = leftDate >= cycle.cycleStart && leftDate <= cycle.cycleEnd;

  const periodSummary = useMemo(() => {
    if (!isInCurrentCycle) return null;
    const employedStart = worker.startDate > cycle.cycleStart ? worker.startDate : cycle.cycleStart;
    const employedDays = countDaysInclusive(employedStart, leftDate);
    const unmarkedDays = days.filter(
      (d) =>
        d.isEmployed &&
        d.date <= leftDate &&
        !d.isFuture &&
        !d.status &&
        !d.isWeeklyOff
    ).length;

    return { employedStart, employedEnd: leftDate, employedDays, unmarkedDays };
  }, [isInCurrentCycle, worker.startDate, cycle.cycleStart, leftDate, days]);

  const rateText = `${formatRupees(worker.monthlySalary)} ÷ ${cycle.cycleDays} = ${formatPerDayRate(
    worker.monthlySalary,
    cycle.cycleDays
  )}`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={submitting ? undefined : onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <SheetHeader
              title={t.settleLeft.title}
              subtitle={t.settleLeft.subtitle}
              onClose={submitting ? undefined : onClose}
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
              onPress={() => {
                if (!submitting) setShowPicker(true);
              }}
              disabled={submitting}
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

            <CrossPlatformDatePicker
              visible={showPicker}
              valueYMD={leftDate}
              minimumYMD={worker.startDate}
              maximumYMD={maxAllowedDate}
              onClose={() => setShowPicker(false)}
              onSelectYMD={(pickedYmd) => setLeftDate(pickedYmd)}
            />

            {periodSummary ? (
              <View style={styles.summaryCard}>
                <View style={styles.row}>
                  <Text style={[styles.key, { fontFamily: fonts.regular, fontSize: type.label }]}>
                    {t.settleLeft.periodLabel}
                  </Text>
                  <Text style={[styles.val, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                    {formatDateShort(periodSummary.employedStart, { language })} {t.common.toWord}{' '}
                    {formatDateShort(periodSummary.employedEnd, { includeYear: true, language })} (
                    {formatTemplate(t.workerDetail.daysUnit, { count: periodSummary.employedDays })})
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
              </View>
            ) : (
              <View style={styles.gap}>
                <InlineBanner tone="warning" message={t.settleLeft.crossCycleNote} />
              </View>
            )}

            {periodSummary && periodSummary.unmarkedDays > 0 ? (
              <View style={styles.gap}>
                <InlineBanner
                  tone="warning"
                  message={formatTemplate(t.settleLeft.unmarkedNote, {
                    count: periodSummary.unmarkedDays,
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
    borderRadius: RADII.md,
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
  key: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    flexShrink: 1,
  },
  val: {
    fontSize: TYPE.label,
    color: COLORS.ink,
  },
  actions: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
});
