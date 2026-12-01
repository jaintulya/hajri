import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatRupees,
  getTodayKolkataLocal,
} from '../utils/format';
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { AvatarBadge, SegmentedTabs } from '../components/LedgerUI';
import { CrossPlatformDatePicker } from '../components/CrossPlatformDatePicker';

const METHODS = [
  { key: 'cash', icon: 'payments' },
  { key: 'upi', icon: 'qr-code' },
  { key: 'bank', icon: 'account-balance' },
];

export function MarkPaidScreen({ navigation, route }) {
  const { worker, cycle, summary } = route.params;
  const { t, fonts, language, type } = useLanguage();

  const [method, setMethod] = useState('cash');
  const [paidOn, setPaidOn] = useState(() => getTodayKolkataLocal());
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    navigation.setOptions({ title: t.markPaid.title });
  }, [navigation, t.markPaid.title]);

  async function handleConfirm() {
    if (submitting) return;
    setSubmitting(true);
    setSlowRequest(false);
    setServerError('');
    try {
      await apiFetch(`/api/workers/${worker.id}/settlements`, {
        method: 'POST',
        language,
        onSlowChange: setSlowRequest,
        body: {
          cycleStart: cycle.cycleStart,
          method,
          paidOn,
        },
      });
      navigation.goBack();
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
      setSlowRequest(false);
    }
  }

  const isNegative = summary.payable < 0;
  const amountLabel = isNegative ? t.markPaid.paymentToRecord : t.markPaid.amountToPay;

  return (
    <ScreenContainer>
      <View style={styles.panel}>
        <View style={styles.workerHeader}>
          <AvatarBadge name={worker.name} category={worker.category} size={46} />
          <View style={styles.workerMeta}>
            <Text style={[styles.workerName, { fontFamily: fonts.bold, fontSize: type.title }]}>
              {worker.name}
            </Text>
            <Text style={[styles.workerRole, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {worker.role} • {formatDateShort(cycle.cycleStart, { language })} {t.common.toWord}{' '}
              {formatDateShort(cycle.cycleEnd, { includeYear: true, language })}
            </Text>
          </View>
        </View>

        <View style={styles.amountRow}>
          <Text style={[styles.amountLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
            {amountLabel}
          </Text>
          <Text style={[styles.amountValue, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.money }]}>
            {formatRupees(summary.paymentAmount)}
          </Text>
        </View>

        {summary.carryForwardAmount > 0 ? (
          <View style={styles.bannerGap}>
            <InlineBanner
              tone="warning"
              message={formatTemplate(t.markPaid.carryNote, {
                amount: formatRupees(summary.carryForwardAmount),
              })}
            />
          </View>
        ) : null}

        {summary.workerOwes > 0 ? (
          <View style={styles.bannerGap}>
            <InlineBanner
              tone="error"
              message={formatTemplate(t.markPaid.owesNote, {
                amount: formatRupees(summary.workerOwes),
              })}
            />
          </View>
        ) : null}

        {summary.unmarkedDays > 0 ? (
          <View style={styles.bannerGap}>
            <InlineBanner
              tone="warning"
              message={formatTemplate(t.markPaid.unmarkedBanner, {
                count: summary.unmarkedDays,
              })}
            />
          </View>
        ) : null}

        {slowRequest ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
          </View>
        ) : null}

        {serverError ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="error" message={serverError} />
          </View>
        ) : null}

        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
          {t.markPaid.methodLabel}
        </Text>
        <SegmentedTabs
          value={method}
          onChange={(nextMethod) => {
            if (!submitting) setMethod(nextMethod);
          }}
          style={styles.methodTrack}
          items={METHODS.map((item) => ({
            key: item.key,
            label: t.paymentMethods[item.key],
            icon: item.icon,
          }))}
        />

        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
          {t.markPaid.paidOnLabel}
        </Text>
        <Pressable
          onPress={() => {
            if (!submitting) setShowPicker(true);
          }}
          disabled={submitting}
          accessibilityRole="button"
          style={styles.dateBtn}
        >
          <MaterialIcons name="calendar-today" size={19} color={COLORS.primary} />
          <Text style={[styles.dateText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatDateShort(paidOn, { includeYear: true, language })}
          </Text>
          <Text style={[styles.changeText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
            {t.workerForm.pickDate}
          </Text>
        </Pressable>

        <CrossPlatformDatePicker
          visible={showPicker}
          valueYMD={paidOn}
          onClose={() => setShowPicker(false)}
          onSelectYMD={(pickedYmd) => setPaidOn(pickedYmd)}
        />

        <PrimaryButton
          label={t.markPaid.confirmButton}
          onPress={handleConfirm}
          loading={submitting}
          icon="check-circle"
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  workerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  workerMeta: {
    flex: 1,
  },
  workerName: {
    fontSize: TYPE.title,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  amountRow: {
    backgroundColor: COLORS.presentTint,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.present,
    padding: SPACING.md,
    marginVertical: SPACING.md,
  },
  amountLabel: {
    fontSize: TYPE.caption,
    color: COLORS.present,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  amountValue: {
    fontSize: TYPE.money,
    color: COLORS.present,
    marginTop: 2,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  methodTrack: {
    marginBottom: SPACING.md,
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
    marginBottom: SPACING.lg,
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
});
