import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatRupees,
  getTodayKolkataLocal,
} from '../utils/format';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { InlineBanner } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { PaymentMethodSelector } from '../components/PaymentMethodSelector';
import { BackArrowIcon } from '../components/HajriIcons';
import { AvatarBadge } from '../components/LedgerUI';
import { CrossPlatformDatePicker } from '../components/CrossPlatformDatePicker';

const METHODS = ['cash', 'upi', 'bank'];

export function MarkPaidScreen({ navigation, route }) {
  const { worker, cycle, summary } = route.params;
  const { t, fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();

  const [method, setMethod] = useState('cash');
  const [paidOn, setPaidOn] = useState(() => getTodayKolkataLocal());
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [serverError, setServerError] = useState('');

  const sheetAnim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      sheetAnim.setValue(1);
      return;
    }
    Animated.timing(sheetAnim, {
      toValue: 1,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reduceMotion, sheetAnim]);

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

  const sheetAnimatedStyle = {
    opacity: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
    transform: [
      {
        translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
      },
    ],
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Ink-Blue Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              navigation.goBack();
            }}
            accessibilityRole="button"
            accessibilityLabel={t.common.back}
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.78 : 1 }]}
          >
            <BackArrowIcon color={COLORS.textOnBlue} size={20} />
          </Pressable>

          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: fonts.extraBold,
              fontSize: type.workerName + 2,
              lineHeight: getLineHeight(type.workerName + 2, language),
              color: COLORS.textOnBlue,
            }}
          >
            {t.markPaid.title}
          </Text>
        </View>

        <View style={styles.heroAmountBlock}>
          <Text
            style={{
              fontFamily: fonts.semiBold,
              fontSize: type.label,
              lineHeight: getLineHeight(type.label, language),
              color: COLORS.textOnBlueMuted,
            }}
          >
            {amountLabel}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.68}
            style={[
              TABULAR_NUMS,
              {
                fontFamily: fonts.extraBold,
                fontSize: type.moneyLarge - 8,
                lineHeight: Math.ceil((type.moneyLarge - 8) * 1.06),
                color: COLORS.marigold,
                letterSpacing: -1.5,
                marginTop: 2,
              },
            ]}
          >
            {formatRupees(summary.paymentAmount)}
          </Text>
        </View>
      </View>

      {/* Pale-Blue Sheet with Overlapping Payment Card */}
      <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={[styles.panel, SHADOW.receipt]}>
            <View style={styles.workerHeader}>
              <AvatarBadge name={worker.name} category={worker.category} size={48} />
              <View style={styles.workerMeta}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.workerName,
                    lineHeight: getLineHeight(type.workerName, language),
                    color: COLORS.ink,
                  }}
                >
                  {worker.name}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                    marginTop: 2,
                  }}
                >
                  {worker.role} • {formatDateShort(cycle.cycleStart, { language })}{' '}
                  {t.common.toWord}{' '}
                  {formatDateShort(cycle.cycleEnd, { includeYear: true, language })}
                </Text>
              </View>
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

            <Text
              style={[
                styles.fieldLabel,
                {
                  fontFamily: fonts.bold,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                },
              ]}
            >
              {t.markPaid.methodLabel}
            </Text>
            <PaymentMethodSelector
              value={method}
              disabled={submitting}
              onChange={setMethod}
              style={styles.methodTrack}
              items={METHODS.map((key) => ({
                key,
                label: t.paymentMethods[key],
              }))}
            />

            <Text
              style={[
                styles.fieldLabel,
                {
                  fontFamily: fonts.bold,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                },
              ]}
            >
              {t.markPaid.paidOnLabel}
            </Text>
            <Pressable
              onPress={() => {
                if (!submitting) setShowPicker(true);
              }}
              disabled={submitting}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.dateBtn,
                { opacity: submitting ? 0.55 : pressed ? 0.8 : 1 },
              ]}
            >
              <MaterialIcons name="calendar-today" size={20} color={COLORS.primary} />
              <Text
                style={{
                  flex: 1,
                  fontFamily: fonts.bold,
                  fontSize: type.body,
                  lineHeight: getLineHeight(type.body, language),
                  color: COLORS.ink,
                }}
              >
                {formatDateShort(paidOn, { includeYear: true, language })}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.primary,
                }}
              >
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
              icon="check"
            />
          </View>
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  blueHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  orbRing: {
    position: 'absolute',
    right: -66,
    top: -45,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 28,
    borderColor: COLORS.headerDeepRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: TOUCH.minTarget,
  },
  backBtn: {
    width: TOUCH.minTarget,
    height: TOUCH.minTarget,
    borderRadius: 14,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAmountBlock: {
    marginTop: 14,
  },
  sheetBody: {
    flex: 1,
    backgroundColor: COLORS.page,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 32,
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 18,
  },
  workerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEEF7',
  },
  workerMeta: {
    flex: 1,
    minWidth: 0,
  },
  bannerGap: {
    marginBottom: 14,
  },
  fieldLabel: {
    color: COLORS.ink,
    marginBottom: 8,
  },
  methodTrack: {
    marginBottom: 16,
  },
  dateBtn: {
    minHeight: TOUCH.field,
    borderWidth: 1.5,
    borderColor: COLORS.inputBorder,
    borderRadius: RADII.md,
    backgroundColor: COLORS.inputBg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
});
