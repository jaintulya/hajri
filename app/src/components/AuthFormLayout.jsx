import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic, triggerSuccessHaptic, useReduceMotion } from '../utils/feedback';
import { TallyLogoMark } from './HajriIcons';
import { LanguagePickerModal } from './LedgerUI';
import { HeaderButton } from './PrimaryButton';
import { InlineBanner } from './ScreenContainer';

function SamplePaidSlipDecoration({ cardMaxWidth }) {
  const reduceMotion = useReduceMotion();
  const hasPlayedRef = useRef(false);

  const slipProgress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const stampProgress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion || hasPlayedRef.current) {
      slipProgress.setValue(1);
      stampProgress.setValue(1);
      hasPlayedRef.current = true;
      return;
    }

    hasPlayedRef.current = true;
    const useNative = Platform.OS !== 'web';
    const seq = Animated.sequence([
      Animated.timing(slipProgress, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(stampProgress, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.back(1.4)),
        useNativeDriver: useNative,
      }),
    ]);

    seq.start(({ finished }) => {
      if (finished) {
        triggerSuccessHaptic();
      }
    });

    return () => seq.stop();
  }, [reduceMotion, slipProgress, stampProgress]);

  const slipTranslateY = slipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [28, 0],
  });
  const slipRotate = slipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['-8deg', '-4deg'],
  });
  const stampScale = stampProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1.55, 1],
  });

  const backCardWidth = Math.max(220, cardMaxWidth - 8);

  return (
    <View
      style={styles.slipWrap}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Sample salary slip: Sunita, November, 8,700 rupees, paid"
    >
      <View
        style={[
          styles.slipBackCard,
          { width: backCardWidth },
        ]}
      />

      <Animated.View
        style={[
          styles.slipFrontCard,
          SHADOW.floating,
          {
            width: cardMaxWidth,
            opacity: slipProgress,
            transform: [{ translateY: slipTranslateY }, { rotate: slipRotate }],
          },
        ]}
      >
        <View style={styles.slipTopRow}>
          <Text style={styles.slipWorkerName}>Sunita, Cook</Text>
          <Text style={styles.slipSampleTag}>Sample</Text>
        </View>
        <Text style={styles.slipSubLabel}>November salary</Text>
        <Text style={styles.slipAmount}>₹8,700</Text>

        <View style={styles.slipMarksRow}>
          {['P', 'P', 'P', 'A', 'P', 'P'].map((mark, idx) => {
            const isAbsent = mark === 'A';
            return (
              <View
                key={`sample-mark-${idx}`}
                style={[
                  styles.slipMarkChip,
                  { backgroundColor: isAbsent ? COLORS.absentTint : COLORS.presentTint },
                ]}
              >
                <Text
                  style={[
                    styles.slipMarkText,
                    { color: isAbsent ? COLORS.absent : COLORS.present },
                  ]}
                >
                  {mark}
                </Text>
              </View>
            );
          })}
        </View>
      </Animated.View>

      <Animated.View
        style={[
          styles.paidStampBox,
          {
            opacity: stampProgress,
            transform: [{ scale: stampScale }, { rotate: '10deg' }],
          },
        ]}
      >
        <Text style={styles.paidStampText}>PAID</Text>
      </Animated.View>
    </View>
  );
}

/**
 * Shared Login / Register layout matching B2-Login in hajri-design-reference.html:
 * deep ink-blue header with language selector, optional animated Sample slip, and 32px white rounded sheet.
 */
export function AuthFormLayout({
  headlineTop,
  headlineAccent,
  showSampleSlip = false,
  slowConnection = false,
  serverError = '',
  serverAction = null,
  children,
  switchPrompt,
  switchActionLabel,
  onSwitchPress,
  footerSlot = null,
  submitting = false,
}) {
  const { language, t, fonts, type } = useLanguage();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [langModalVisible, setLangModalVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const subHide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const isShortScreen = winHeight < 740;
  const showSlipNow = showSampleSlip && !keyboardOpen && !isShortScreen;
  const langChipLabel = language === 'hi' ? 'हिं ▾' : language === 'gu' ? 'ગુજ ▾' : 'EN ▾';

  const baseHeadlineSize = language === 'en' ? type.headline : Math.min(type.headline, 34);
  const headlineSize = winWidth < 375 ? Math.min(baseHeadlineSize, 34) : baseHeadlineSize;
  const headlineLineHeight =
    language === 'en'
      ? Math.ceil(headlineSize * 1.08)
      : getLineHeight(headlineSize, language);

  const brandFontSize = Math.min(26, Math.max(24, type.title + 3));
  const slipCardWidth = Math.min(288, winWidth - 88);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <View style={styles.blueHeader}>
            {/* Decorative header rings (marigold circle only alongside slip so headline contrast always stays high) */}
            {showSlipNow ? <View style={styles.marigoldOrb} pointerEvents="none" /> : null}
            <View style={styles.outlineRingOrb} pointerEvents="none" />

            <View style={styles.topRow}>
              <View style={styles.brandRow}>
                <TallyLogoMark width={36} height={30} />
                <Text
                  style={[
                    styles.brandName,
                    {
                      fontSize: brandFontSize,
                      lineHeight: getLineHeight(brandFontSize, language),
                      fontFamily: fonts.extraBold,
                    },
                  ]}
                >
                  {t.appName}
                </Text>
              </View>

              <HeaderButton
                label={langChipLabel}
                accessibilityLabel={t.today.chooseLanguageTitle}
                onPress={() => setLangModalVisible(true)}
              />
            </View>

            {showSlipNow ? <SamplePaidSlipDecoration cardMaxWidth={slipCardWidth} /> : null}

            <View style={[styles.headlineWrap, !showSlipNow && styles.headlineCompact]}>
              <Text
                style={{
                  fontSize: headlineSize,
                  lineHeight: headlineLineHeight,
                  fontFamily: fonts.extraBold,
                  color: COLORS.textOnBlue,
                  letterSpacing: language === 'en' ? -0.5 : 0,
                }}
              >
                {headlineTop}
              </Text>
              <Text
                style={{
                  fontSize: headlineSize,
                  lineHeight: headlineLineHeight,
                  fontFamily: fonts.extraBold,
                  color: COLORS.marigold,
                  letterSpacing: language === 'en' ? -0.5 : 0,
                }}
              >
                {headlineAccent}
              </Text>
            </View>
          </View>

          <View style={styles.whiteSheet}>
            {slowConnection ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
              </View>
            ) : null}

            {serverError ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={serverError} />
                {serverAction ? (
                  <Pressable
                    onPress={() => {
                      if (!submitting) {
                        triggerLightHaptic();
                        serverAction.onPress();
                      }
                    }}
                    disabled={submitting}
                    accessibilityRole="button"
                    accessibilityLabel={serverAction.label}
                    style={({ pressed }) => [
                      styles.errorActionBtn,
                      { opacity: submitting ? 0.5 : pressed ? 0.8 : 1 },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                        color: COLORS.primary,
                      }}
                    >
                      {serverAction.label}
                    </Text>
                    <MaterialIcons name="arrow-forward" size={18} color={COLORS.primary} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {children}

            <Pressable
              onPress={() => {
                if (!submitting) {
                  triggerLightHaptic();
                  onSwitchPress();
                }
              }}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel={`${switchPrompt} ${switchActionLabel}`}
              style={({ pressed }) => [
                styles.switchRow,
                { opacity: submitting ? 0.5 : pressed ? 0.72 : 1 },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.max(16, type.label),
                  lineHeight: getLineHeight(Math.max(16, type.label), language),
                  fontFamily: fonts.regular,
                  color: COLORS.secondaryInk,
                }}
              >
                {switchPrompt}{' '}
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    color: COLORS.primary,
                  }}
                >
                  {switchActionLabel}
                </Text>
              </Text>
            </Pressable>

            <View style={styles.recoveryNoteRow}>
              <MaterialIcons name="info-outline" size={17} color={COLORS.secondaryInk} />
              <Text
                style={[
                  styles.recoveryNote,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                  },
                ]}
              >
                {t.auth.pinRecoveryNote}
              </Text>
            </View>

            {footerSlot}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <LanguagePickerModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    flexGrow: 1,
  },
  blueHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingTop: 18,
    paddingBottom: 22,
    position: 'relative',
    overflow: 'hidden',
  },
  marigoldOrb: {
    position: 'absolute',
    right: -80,
    top: 40,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.marigold,
  },
  outlineRingOrb: {
    position: 'absolute',
    right: -118,
    top: 2,
    width: 340,
    height: 340,
    borderRadius: 170,
    borderWidth: 1,
    borderColor: COLORS.headerRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH.minTarget,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    color: COLORS.textOnBlue,
  },
  slipWrap: {
    marginTop: 20,
    height: 188,
    position: 'relative',
  },
  slipBackCard: {
    position: 'absolute',
    left: 24,
    top: 24,
    height: 146,
    borderRadius: RADII.slip,
    backgroundColor: COLORS.slipBackBlue,
    transform: [{ rotate: '6deg' }],
  },
  slipFrontCard: {
    position: 'absolute',
    left: 4,
    top: 12,
    borderRadius: RADII.slip,
    backgroundColor: COLORS.slipBg,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  slipTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  slipWorkerName: {
    fontFamily: 'AnekLatin_700Bold',
    fontSize: 17,
    lineHeight: 22,
    color: COLORS.ink,
  },
  slipSampleTag: {
    fontFamily: 'AnekLatin_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.slipMutedInk,
  },
  slipSubLabel: {
    marginTop: 5,
    fontFamily: 'AnekLatin_400Regular',
    fontSize: 14,
    lineHeight: 18,
    color: COLORS.slipMutedInk,
  },
  slipAmount: {
    fontFamily: 'AnekLatin_800ExtraBold',
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1,
    color: COLORS.ink,
  },
  slipMarksRow: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 5,
  },
  slipMarkChip: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slipMarkText: {
    fontFamily: 'AnekLatin_800ExtraBold',
    fontSize: 14,
    lineHeight: 18,
  },
  paidStampBox: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    paddingHorizontal: 16,
    paddingVertical: 2,
    borderWidth: 4,
    borderColor: COLORS.presentStamp,
    borderRadius: RADII.badge,
    backgroundColor: COLORS.slipBg,
    shadowColor: '#030C20',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 6,
  },
  paidStampText: {
    fontFamily: 'AnekLatin_800ExtraBold',
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: 2,
    color: COLORS.presentStamp,
  },
  headlineWrap: {
    marginTop: 18,
  },
  headlineCompact: {
    marginTop: 22,
  },
  whiteSheet: {
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.lg,
    paddingTop: 24,
    paddingBottom: 22,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  errorActionBtn: {
    marginTop: SPACING.xs + 2,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  switchRow: {
    marginTop: 10,
    minHeight: TOUCH.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  recoveryNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.inputBorder,
  },
  recoveryNote: {
    flex: 1,
    color: COLORS.secondaryInk,
  },
});
