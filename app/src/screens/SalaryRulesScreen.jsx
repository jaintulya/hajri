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
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { BackArrowIcon, TallyLogoMark } from '../components/HajriIcons';
import { FilterPills } from '../components/PrimaryButton';

const TONE_PALETTE = {
  present: { bg: COLORS.presentTint, ink: COLORS.present, border: COLORS.present },
  half: { bg: COLORS.halfTint, ink: COLORS.half, border: COLORS.half },
  absent: { bg: COLORS.absentTint, ink: COLORS.absent, border: COLORS.absent },
  leave: { bg: COLORS.paidLeaveTint, ink: COLORS.paidLeave, border: COLORS.paidLeave },
  holiday: { bg: COLORS.holidayTint, ink: COLORS.holiday, border: COLORS.holiday },
  primary: { bg: COLORS.primaryTint, ink: COLORS.primary, border: COLORS.primary },
  neutral: { bg: COLORS.inputBg, ink: COLORS.secondaryInk, border: COLORS.borderStrong },
};

const QUICK_LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'gu', label: 'ગુ' },
];

/**
 * Interactive visual guide explaining how attendance marks, proration, advances, extras, and cycle rounding work.
 */
export function SalaryRulesScreen({ navigation }) {
  const { language, setLanguage, t, fonts, type } = useLanguage();
  const reduceMotion = useReduceMotion();
  const [storyIndex, setStoryIndex] = useState(0);

  const sheetAnim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      sheetAnim.setValue(1);
      return;
    }
    Animated.timing(sheetAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reduceMotion, sheetAnim]);

  const guide = t.rulesGuide;
  const stories = Array.isArray(guide.stories) ? guide.stories : [];
  const activeStory = stories[storyIndex] || stories[0];

  const sheetAnimatedStyle = {
    opacity: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
    transform: [
      {
        translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
      },
    ],
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Deep Ink-Blue Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              navigation.goBack();
            }}
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.78 : 1 }]}
          >
            <BackArrowIcon color={COLORS.textOnBlue} size={20} />
          </Pressable>

          <View style={styles.brandRow}>
            <TallyLogoMark width={24} height={20} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.workerName + 1,
                lineHeight: getLineHeight(type.workerName + 1, language),
                color: COLORS.textOnBlue,
                flexShrink: 1,
              }}
            >
              {guide.title}
            </Text>
          </View>

          <View style={styles.langPillGroup}>
            {QUICK_LANGS.map((item) => {
              const selected = language === item.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => {
                    triggerLightHaptic();
                    setLanguage(item.code);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  style={({ pressed }) => [
                    styles.langQuickPill,
                    selected && styles.langQuickPillActive,
                    { opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: selected ? fonts.extraBold : fonts.semiBold,
                      fontSize: type.micro,
                      lineHeight: getLineHeight(type.micro, language),
                      color: selected ? COLORS.primary : COLORS.textOnBlue,
                    }}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text
          style={{
            fontFamily: fonts.regular,
            fontSize: type.small,
            lineHeight: getLineHeight(type.small, language),
            color: COLORS.textOnBlueMuted,
            marginTop: 8,
          }}
        >
          {guide.subtitle}
        </Text>
      </View>

      {/* Rising Sheet */}
      <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Block 1: 1-Line Formula */}
          <Text
            style={[
              styles.sectionLabel,
              {
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
              },
            ]}
          >
            {guide.formulaHeading}
          </Text>
          <View style={[styles.receiptCard, SHADOW.card]}>
            <View style={styles.marigoldTopBar} />
            <View style={styles.receiptInner}>
              <View style={styles.formulaBox}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.primary,
                  }}
                >
                  {guide.formulaRateLabel}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: COLORS.ink,
                    marginTop: 2,
                  }}
                >
                  {guide.formulaRateText}
                </Text>
              </View>

              <View style={[styles.formulaBox, styles.formulaBoxHighlight]}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.present,
                  }}
                >
                  {guide.formulaFinalLabel}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.body,
                    lineHeight: getLineHeight(type.body, language),
                    color: COLORS.ink,
                    marginTop: 2,
                  }}
                >
                  {guide.formulaFinalText}
                </Text>
              </View>

              <View style={styles.tipBanner}>
                <MaterialIcons name="auto-awesome" size={18} color={COLORS.marigoldEdge} />
                <Text
                  style={{
                    flex: 1,
                    fontFamily: fonts.medium,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.ink,
                  }}
                >
                  {guide.formulaNote}
                </Text>
              </View>
            </View>
          </View>

          {/* Block 2: Interactive Real-Life Examples */}
          <Text
            style={[
              styles.sectionLabel,
              {
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
              },
            ]}
          >
            {guide.storiesHeading}
          </Text>
          <FilterPills
            value={String(storyIndex)}
            onChange={(val) => {
              triggerLightHaptic();
              setStoryIndex(Number(val) || 0);
            }}
            style={styles.storiesFilter}
            items={stories.map((st, idx) => ({
              key: String(idx),
              label: st.tab,
            }))}
          />

          {activeStory ? (
            <View style={[styles.receiptCard, SHADOW.card]}>
              <View style={styles.storyHeader}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.title,
                    lineHeight: getLineHeight(type.title, language),
                    color: COLORS.ink,
                  }}
                >
                  {activeStory.person}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                    marginTop: 2,
                  }}
                >
                  {activeStory.setup}
                </Text>
              </View>

              <View style={styles.storyLines}>
                {activeStory.lines.map((line, idx) => {
                  const palette = TONE_PALETTE[line.tone] || TONE_PALETTE.neutral;
                  return (
                    <View
                      key={`${line.label}-${idx}`}
                      style={[styles.storyRow, idx > 0 && styles.rowDivider]}
                    >
                      <Text
                        style={{
                          flex: 1,
                          fontFamily: fonts.medium,
                          fontSize: type.label,
                          lineHeight: getLineHeight(type.label, language),
                          color: COLORS.ink,
                          paddingRight: 8,
                        }}
                      >
                        {line.label}
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontFamily: fonts.bold,
                            fontSize: type.label,
                            lineHeight: getLineHeight(type.label, language),
                            color: palette.ink,
                            textAlign: 'right',
                          },
                        ]}
                      >
                        {line.value}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <View style={styles.storyTotalBar}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.body,
                    lineHeight: getLineHeight(type.body, language),
                    color: COLORS.ink,
                    flex: 1,
                  }}
                >
                  {activeStory.totalLabel}
                </Text>
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontFamily: fonts.extraBold,
                      fontSize: type.workerName + 3,
                      lineHeight: getLineHeight(type.workerName + 3, language),
                      color: COLORS.primary,
                    },
                  ]}
                >
                  {activeStory.totalValue}
                </Text>
              </View>

              <View style={styles.takeawayBox}>
                <MaterialIcons name="lightbulb-outline" size={18} color={COLORS.primary} />
                <Text
                  style={{
                    flex: 1,
                    fontFamily: fonts.semiBold,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.primary,
                  }}
                >
                  {activeStory.takeaway}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Block 3: All 7 Day Types */}
          <Text
            style={[
              styles.sectionLabel,
              {
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
              },
            ]}
          >
            {guide.marksHeading}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginBottom: 10,
              }}
            >
              {guide.marksSub}
            </Text>

            {guide.marks.map((item, idx) => {
              const palette = TONE_PALETTE[item.tone] || TONE_PALETTE.neutral;
              return (
                <View
                  key={`${item.code}-${idx}`}
                  style={[styles.markRow, idx > 0 && styles.rowDivider]}
                >
                  <View
                    style={[
                      styles.stampBox,
                      {
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.65}
                      style={{
                        fontFamily: fonts.extraBold,
                        fontSize: item.code.length > 2 ? 12 : 17,
                        color: palette.ink,
                      }}
                    >
                      {item.code}
                    </Text>
                  </View>

                  <View style={styles.markBody}>
                    <View style={styles.markTitleLine}>
                      <Text
                        style={{
                          fontFamily: fonts.extraBold,
                          fontSize: type.body,
                          lineHeight: getLineHeight(type.body, language),
                          color: COLORS.ink,
                          flexShrink: 1,
                        }}
                      >
                        {item.name}
                      </Text>
                      <View style={[styles.impactPill, { backgroundColor: palette.bg }]}>
                        <Text
                          style={{
                            fontFamily: fonts.bold,
                            fontSize: type.micro,
                            lineHeight: getLineHeight(type.micro, language),
                            color: palette.ink,
                          }}
                        >
                          {item.badge}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={{
                        fontFamily: fonts.regular,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.secondaryInk,
                        marginTop: 3,
                      }}
                    >
                      {item.detail}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Block 4: What Adds (+), Cuts (-), or Stays Out */}
          <Text
            style={[
              styles.sectionLabel,
              {
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
              },
            ]}
          >
            {guide.moneyHeading}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            {guide.moneyItems.map((item, idx) => {
              const palette = TONE_PALETTE[item.tone] || TONE_PALETTE.neutral;
              return (
                <View
                  key={`${item.sign}-${idx}`}
                  style={[styles.moneyRow, idx > 0 && styles.rowDivider]}
                >
                  <View
                    style={[
                      styles.signBadge,
                      { backgroundColor: palette.bg, borderColor: palette.border },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.extraBold,
                        fontSize: 20,
                        color: palette.ink,
                      }}
                    >
                      {item.sign}
                    </Text>
                  </View>
                  <View style={styles.markBody}>
                    <Text
                      style={{
                        fontFamily: fonts.extraBold,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                        color: COLORS.ink,
                      }}
                    >
                      {item.title}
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
                      {item.detail}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Block 5: Smart Safety & Fairness Guards */}
          <Text
            style={[
              styles.sectionLabel,
              {
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
              },
            ]}
          >
            {guide.smartHeading}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            {guide.smartGuards.map((guard, idx) => (
              <View
                key={`${guard.icon}-${idx}`}
                style={[styles.moneyRow, idx > 0 && styles.rowDivider]}
              >
                <View style={styles.guardIconTile}>
                  <MaterialIcons name={guard.icon} size={20} color={COLORS.primary} />
                </View>
                <View style={styles.markBody}>
                  <Text
                    style={{
                      fontFamily: fonts.extraBold,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                      color: COLORS.ink,
                    }}
                  >
                    {guard.title}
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
                    {guard.detail}
                  </Text>
                </View>
              </View>
            ))}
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
    paddingBottom: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  orbRing: {
    position: 'absolute',
    right: -66,
    top: -65,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 28,
    borderColor: COLORS.headerDeepRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  brandRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langPillGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  langQuickPill: {
    minWidth: 34,
    minHeight: 34,
    paddingHorizontal: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    backgroundColor: COLORS.headerBtnBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langQuickPillActive: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.surface,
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
    paddingTop: 16,
    paddingBottom: 32,
  },
  sectionLabel: {
    color: COLORS.secondaryInk,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  receiptCard: {
    backgroundColor: COLORS.slipBg,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 16,
  },
  marigoldTopBar: {
    height: 6,
    backgroundColor: COLORS.marigold,
  },
  receiptInner: {
    padding: 16,
    gap: 10,
  },
  formulaBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    padding: 12,
  },
  formulaBoxHighlight: {
    backgroundColor: COLORS.presentTint,
    borderColor: '#B3D9BE',
  },
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.halfTint,
    borderRadius: RADII.md,
    padding: 12,
  },
  storiesFilter: {
    marginBottom: 10,
  },
  storyHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEEF7',
  },
  storyLines: {
    paddingHorizontal: 16,
  },
  storyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#EAEEF7',
  },
  storyTotalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.primaryTint,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.outlineBorder,
  },
  takeawayBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 14,
    backgroundColor: COLORS.surface,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  markRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
  },
  stampBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markBody: {
    flex: 1,
    minWidth: 0,
  },
  markTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  impactPill: {
    borderRadius: RADII.badge,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  moneyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
  },
  signBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardIconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
