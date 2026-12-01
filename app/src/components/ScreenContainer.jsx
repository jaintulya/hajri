import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TYPE, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';

export function ScreenContainer({
  children,
  scroll = true,
  edges = ['top', 'left', 'right'],
  contentStyle,
  refreshing = false,
  onRefresh = null,
}) {
  return (
    <SafeAreaView style={styles.safeArea} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.scrollContent, contentStyle]}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[COLORS.primary]}
                />
              ) : undefined
            }
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
  },
});

export function InlineBanner({ tone = 'error', message, iconName }) {
  const { fonts, language, type } = useLanguage();
  if (!message) return null;

  const isError = tone === 'error';
  const isWarning = tone === 'warning';
  const isSuccess = tone === 'success';
  const bg = isError
    ? COLORS.absentTint
    : isWarning
      ? COLORS.halfTint
      : isSuccess
        ? COLORS.presentTint
        : COLORS.primaryTint;
  const fg = isError
    ? COLORS.absent
    : isWarning
      ? COLORS.half
      : isSuccess
        ? COLORS.present
        : COLORS.primary;
  const icon =
    iconName ||
    (isError
      ? 'error-outline'
      : isWarning
        ? 'warning-amber'
        : isSuccess
          ? 'check-circle-outline'
          : 'info-outline');

  return (
    <View style={[bannerStyles.box, { backgroundColor: bg, borderColor: fg }]}>
      <MaterialIcons name={icon} size={20} color={fg} />
      <Text
        style={[
          bannerStyles.text,
          {
            color: fg,
            fontFamily: fonts.medium,
            fontSize: type.label,
            lineHeight: getLineHeight(type.label, language),
          },
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

const bannerStyles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.sm + 4,
    borderRadius: RADIUS,
    borderWidth: 1,
  },
  text: {
    flex: 1,
    fontSize: TYPE.label,
    lineHeight: 21,
  },
});
