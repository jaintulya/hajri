import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGES as LANG_OPTIONS } from '../strings';
import { InlineBanner, ScreenContainer } from './ScreenContainer';

export function AuthFormLayout({
  title,
  subtitle,
  slowConnection = false,
  serverError = '',
  serverAction = null,
  children,
  switchLabel,
  onSwitchPress,
  submitting = false,
}) {
  const { language, setLanguage, t, fonts, type } = useLanguage();

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <View style={styles.brandWrap}>
          <Text style={[styles.appName, { fontFamily: fonts.bold, fontSize: Math.max(26, type.heading + 2) }]}>
            {t.appName}
          </Text>
          <Text style={[styles.appTagline, { fontFamily: fonts.regular, fontSize: type.caption }]}>
            {t.appTagline}
          </Text>
        </View>
      </View>

      <View style={styles.langBar}>
        {LANG_OPTIONS.map((item) => {
          const selected = language === item.code;
          return (
            <Pressable
              key={item.code}
              onPress={() => setLanguage(item.code)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.langChip,
                {
                  backgroundColor: selected ? COLORS.primary : COLORS.surface,
                  borderColor: selected ? COLORS.primary : COLORS.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[
                  styles.langText,
                  {
                    color: selected ? COLORS.surface : COLORS.ink,
                    fontFamily: selected ? fonts.bold : fonts.semiBold,
                    fontSize: type.caption,
                  },
                ]}
              >
                {item.nativeLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.panel}>
        <Text style={[styles.title, { fontFamily: fonts.bold, fontSize: type.heading }]}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { fontFamily: fonts.regular, fontSize: type.body }]}>
          {subtitle}
        </Text>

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
                onPress={serverAction.onPress}
                disabled={submitting}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.errorActionBtn,
                  { opacity: submitting ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.errorActionText, { fontFamily: fonts.bold, fontSize: type.body - 1 }]}>
                  {serverAction.label}
                </Text>
                <MaterialIcons name="arrow-forward" size={18} color={COLORS.primary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {children}

        <View style={styles.recoveryNoteRow}>
          <MaterialIcons name="info-outline" size={18} color={COLORS.secondaryInk} />
          <Text style={[styles.recoveryNote, { fontFamily: fonts.regular, fontSize: type.caption }]}>
            {t.auth.pinRecoveryNote}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onSwitchPress}
        disabled={submitting}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.switchBtn,
          { opacity: submitting ? 0.5 : pressed ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.switchText, { fontFamily: fonts.bold, fontSize: type.body }]}>
          {switchLabel}
        </Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    marginBottom: SPACING.sm,
  },
  brandWrap: {
    gap: 2,
  },
  appName: {
    fontSize: 26,
    color: COLORS.ink,
  },
  appTagline: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  langBar: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  langChip: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  langText: {
    fontSize: TYPE.caption,
    textAlign: 'center',
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  title: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  errorActionBtn: {
    marginTop: SPACING.xs + 2,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  errorActionText: {
    color: COLORS.primary,
  },
  recoveryNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  recoveryNote: {
    flex: 1,
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    lineHeight: 21,
  },
  switchBtn: {
    minHeight: TOUCH.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  switchText: {
    fontSize: TYPE.body,
    color: COLORS.primary,
    textAlign: 'center',
  },
});
