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
import { COLORS, RADII, SHADOW, TOUCH, getLineHeight } from '../theme';
import { LANGUAGES as LANG_OPTIONS } from '../strings';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { PrimaryButton } from '../components/PrimaryButton';
import { ChangePinModal } from '../components/ChangePinModal';
import { TallyLogoMark } from '../components/HajriIcons';
import { InlineBanner } from '../components/ScreenContainer';
import { SegmentedTabs } from '../components/LedgerUI';

export function SettingsScreen({ navigation }) {
  const { language, setLanguage, textSize, setTextSize, t, fonts, type } = useLanguage();
  const { user, logout } = useAuth();
  const { showConfirm } = useConfirm();
  const reduceMotion = useReduceMotion();

  const [loggingOut, setLoggingOut] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [changePinVisible, setChangePinVisible] = useState(false);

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

  async function handleLogout() {
    if (loggingOut) return;
    setActionError('');
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
      setLoggingOut(false);
    }
  }

  const isGoogleOnly = Boolean(user && user.email && !user.username);
  const canChangePin = Boolean(
    user && user.username && (user.canChangePin ?? user.authProvider !== 'google')
  );

  function confirmLogout() {
    if (loggingOut) return;
    showConfirm({
      title: t.settings.logoutConfirmTitle,
      message: isGoogleOnly ? t.settings.logoutGoogleConfirmBody : t.settings.logoutConfirmBody,
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.settings.logoutConfirmAction,
          style: 'destructive',
          onPress: handleLogout,
        },
      ],
    });
  }

  const contactLabel = isGoogleOnly ? t.auth.emailLabel : t.auth.usernameLabel;
  const contactDisplay = isGoogleOnly
    ? user.email
    : user && user.username
      ? user.username
      : '—';
  const nameDisplay = user && user.name ? user.name : '—';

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
      {/* Deep Ink-Blue Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.headerRow}>
          <TallyLogoMark width={28} height={24} />
          <Text
            style={{
              fontFamily: fonts.extraBold,
              fontSize: type.heading,
              lineHeight: getLineHeight(type.heading, language),
              color: COLORS.textOnBlue,
              flex: 1,
            }}
          >
            {t.settings.title}
          </Text>
        </View>

        <Text
          numberOfLines={1}
          style={{
            fontFamily: fonts.medium,
            fontSize: type.small,
            lineHeight: getLineHeight(type.small, language),
            color: COLORS.textOnBlueMuted,
            marginTop: 4,
          }}
        >
          {nameDisplay} • {contactDisplay}
        </Text>
      </View>

      {/* Rising Pale-Blue Sheet */}
      <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {actionError ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="error" message={actionError} />
            </View>
          ) : null}

          {actionSuccess ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="success" message={actionSuccess} />
            </View>
          ) : null}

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
            {t.settings.accountSection}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            <View style={styles.infoRow}>
              <View style={[styles.iconTile, { backgroundColor: COLORS.primaryTint }]}>
                <MaterialIcons name="person-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.rowTextWrap}>
                <Text
                  style={{
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                  }}
                >
                  {t.settings.accountHolderLabel}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: type.body,
                    lineHeight: getLineHeight(type.body, language),
                    color: COLORS.ink,
                  }}
                >
                  {nameDisplay}
                </Text>
              </View>
            </View>

            <View style={[styles.infoRow, styles.rowDivider]}>
              <View style={[styles.iconTile, { backgroundColor: COLORS.presentTint }]}>
                <MaterialIcons
                  name={isGoogleOnly ? 'mail-outline' : 'alternate-email'}
                  size={20}
                  color={COLORS.present}
                />
              </View>
              <View style={styles.rowTextWrap}>
                <Text
                  style={{
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                  }}
                >
                  {contactLabel}
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: type.body,
                    lineHeight: getLineHeight(type.body, language),
                    color: COLORS.ink,
                  }}
                >
                  {contactDisplay}
                </Text>
              </View>
            </View>

            {canChangePin ? (
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  setActionSuccess('');
                  setActionError('');
                  setChangePinVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t.settings.changePinButton}
                style={({ pressed }) => [
                  styles.infoRow,
                  styles.rowDivider,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <View style={[styles.iconTile, { backgroundColor: COLORS.halfTint }]}>
                  <MaterialIcons name="lock-reset" size={20} color={COLORS.half} />
                </View>
                <View style={styles.rowTextWrap}>
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                      color: COLORS.ink,
                    }}
                  >
                    {t.settings.changePinButton}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={COLORS.secondaryInk} />
              </Pressable>
            ) : null}
          </View>

          <ChangePinModal
            visible={changePinVisible}
            onClose={() => setChangePinVisible(false)}
            onSuccess={() => {
              setChangePinVisible(false);
              setActionSuccess(t.settings.changePinSuccess);
            }}
          />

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
            {t.settings.languageSection}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 8,
                marginBottom: 10,
              }}
            >
              {t.settings.languageHelp}
            </Text>
            <View style={styles.langList}>
              {LANG_OPTIONS.map((item) => {
                const selected = language === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => {
                      triggerLightHaptic();
                      setLanguage(item.code);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.langBtn,
                      {
                        backgroundColor: selected ? COLORS.primary : COLORS.surfaceElevated,
                        borderColor: selected ? COLORS.primary : COLORS.border,
                        opacity: pressed ? 0.84 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? COLORS.textOnBlue : COLORS.ink,
                        fontFamily: selected ? fonts.bold : fonts.semiBold,
                        fontSize: type.body,
                        lineHeight: getLineHeight(type.body, language),
                      }}
                    >
                      {item.nativeLabel}
                    </Text>
                    <MaterialIcons
                      name={selected ? 'check-circle' : 'radio-button-unchecked'}
                      size={20}
                      color={selected ? COLORS.marigold : COLORS.secondaryInk}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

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
            {t.settings.textSizeLabel}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 8,
                marginBottom: 10,
              }}
            >
              {t.settings.textSizeHelp}
            </Text>
            <SegmentedTabs
              value={textSize}
              onChange={(nextSize) => {
                triggerLightHaptic();
                setTextSize(nextSize);
              }}
              style={styles.textSizeTabs}
              items={[
                { key: 'normal', label: t.settings.textSizeNormal },
                { key: 'large', label: t.settings.textSizeLarge },
              ]}
            />
          </View>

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
            {t.settings.rulesSection}
          </Text>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              navigation.navigate('SalaryRules');
            }}
            accessibilityRole="button"
            accessibilityLabel={t.settings.rulesButtonTitle}
            style={({ pressed }) => [
              styles.sectionCard,
              styles.rulesCardHighlight,
              SHADOW.card,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <View style={styles.infoRow}>
              <View style={[styles.iconTile, { backgroundColor: COLORS.halfTint }]}>
                <MaterialIcons name="calculate" size={22} color={COLORS.half} />
              </View>
              <View style={styles.rowTextWrap}>
                <View style={styles.rulesTitleRow}>
                  <Text
                    style={{
                      fontFamily: fonts.extraBold,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                      color: COLORS.ink,
                      flexShrink: 1,
                    }}
                  >
                    {t.settings.rulesButtonTitle}
                  </Text>
                  <View style={styles.rulesBadgePill}>
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: type.micro,
                        lineHeight: getLineHeight(type.micro, language),
                        color: COLORS.primary,
                      }}
                    >
                      {t.settings.rulesBadge}
                    </Text>
                  </View>
                </View>
                <Text
                  style={{
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                    marginTop: 2,
                  }}
                >
                  {t.settings.rulesButtonSubtitle}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color={COLORS.primary} />
            </View>
          </Pressable>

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
            {t.settings.aboutSection}
          </Text>
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.label,
                lineHeight: getLineHeight(type.label, language),
                color: COLORS.ink,
                paddingTop: 10,
              }}
            >
              {t.settings.aboutText}
            </Text>
            <Text
              style={{
                fontFamily: fonts.semiBold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 6,
                paddingBottom: 10,
              }}
            >
              {t.settings.versionLabel}
            </Text>
          </View>

          <PrimaryButton
            label={t.settings.logoutButton}
            onPress={confirmLogout}
            variant="danger"
            icon="logout"
            loading={loggingOut}
            style={styles.logoutBtn}
          />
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: TOUCH.minTarget,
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
    paddingBottom: 28,
  },
  bannerGap: {
    marginBottom: 12,
  },
  sectionLabel: {
    color: COLORS.secondaryInk,
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    minHeight: TOUCH.minTarget,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#EAEEF7',
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  langList: {
    gap: 8,
    paddingBottom: 12,
  },
  langBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textSizeTabs: {
    marginBottom: 12,
  },
  rulesCardHighlight: {
    borderWidth: 1,
    borderColor: '#DFC59B',
  },
  rulesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  rulesBadgePill: {
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADII.badge,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  logoutBtn: {
    marginTop: 6,
  },
});
