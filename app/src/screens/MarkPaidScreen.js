import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialIcons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatRupees,
  getTodayKolkataLocal,
  pickerDateToYMD,
  ymdToPickerDate,
} from '../utils/format';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';

const METHODS = [
  { key: 'cash', icon: 'payments' },
  { key: 'upi', icon: 'qr-code' },
  { key: 'bank', icon: 'account-balance' },
];

export function MarkPaidScreen({ navigation, route }) {
  const { worker, cycle, summary } = route.params;
  const { token } = useAuth();
  const { t, fonts, language } = useLanguage();

  const [method, setMethod] = useState('cash');
  const [paidOn, setPaidOn] = useState(() => getTodayKolkataLocal());
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    navigation.setOptions({ title: t.markPaid.title });
  }, [navigation, t.markPaid.title]);

  async function handleConfirm() {
    if (submitting) return;
    setSubmitting(true);
    setServerError('');
    try {
      await apiFetch(`/api/workers/${worker.id}/settlements`, {
        method: 'POST',
        token,
        language,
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
    }
  }

  const isNegative = summary.payable < 0;
  const amountLabel = isNegative ? t.markPaid.paymentToRecord : t.markPaid.amountToPay;

  return (
    <ScreenContainer>
      <View style={styles.panel}>
        <Text style={[styles.workerName, { fontFamily: fonts.bold }]}>{worker.name}</Text>
        <Text style={[styles.workerRole, { fontFamily: fonts.regular }]}>
          {worker.role} • {t.markPaid.cycleLabel}:{' '}
          {formatDateShort(cycle.cycleStart, { language })} {t.common.toWord}{' '}
          {formatDateShort(cycle.cycleEnd, { includeYear: true, language })}
        </Text>

        <View style={styles.amountBox}>
          <Text style={[styles.amountLabel, { fontFamily: fonts.semiBold }]}>
            {amountLabel}
          </Text>
          <Text style={[styles.amountValue, { fontFamily: fonts.bold }]}>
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

        {serverError ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="error" message={serverError} />
          </View>
        ) : null}

        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
          {t.markPaid.methodLabel}
        </Text>
        <View style={styles.methodRow}>
          {METHODS.map((item) => {
            const selected = method === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setMethod(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.methodBtn,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surface,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <MaterialIcons
                  name={item.icon}
                  size={20}
                  color={selected ? COLORS.surface : COLORS.ink}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[
                    styles.methodText,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
                      fontFamily: fonts.semiBold,
                    },
                  ]}
                >
                  {t.paymentMethods[item.key]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
          {t.markPaid.paidOnLabel}
        </Text>
        <Pressable
          onPress={() => setShowPicker(true)}
          accessibilityRole="button"
          style={styles.dateBtn}
        >
          <MaterialIcons name="calendar-today" size={20} color={COLORS.primary} />
          <Text style={[styles.dateText, { fontFamily: fonts.semiBold }]}>
            {formatDateShort(paidOn, { includeYear: true, language })}
          </Text>
          <Text style={[styles.changeText, { fontFamily: fonts.semiBold }]}>
            {t.workerForm.pickDate}
          </Text>
        </Pressable>

        {showPicker ? (
          <DateTimePicker
            value={ymdToPickerDate(paidOn)}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, pickedDate) => {
              setShowPicker(false);
              if (event.type === 'set' && pickedDate) {
                setPaidOn(pickerDateToYMD(pickedDate));
              }
            }}
          />
        ) : null}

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
    borderRadius: RADIUS,
    padding: SPACING.md,
  },
  workerName: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  amountBox: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.md,
    marginVertical: SPACING.md,
  },
  amountLabel: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amountValue: {
    fontSize: TYPE.money,
    color: COLORS.present,
    marginTop: SPACING.xs,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  methodRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  methodBtn: {
    flex: 1,
    minHeight: TOUCH.mainButton,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  methodText: {
    fontSize: TYPE.body,
  },
  dateBtn: {
    minHeight: TOUCH.minTarget + 4,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  dateText: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  changeText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
});
