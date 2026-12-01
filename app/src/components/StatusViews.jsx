import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TYPE, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { PrimaryButton } from './PrimaryButton';

export function LoadingState({ message, slow = false }) {
  const { t, fonts, language, type } = useLanguage();
  const displayMsg = slow ? t.common.connectingSlow : message || t.common.loading;
  return (
    <View style={[styles.box, SHADOW.card]}>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text
        style={[
          styles.body,
          {
            fontFamily: fonts.regular,
            fontSize: type.body,
            lineHeight: getLineHeight(type.body, language),
            marginTop: SPACING.sm,
          },
        ]}
      >
        {displayMsg}
      </Text>
    </View>
  );
}

export function EmptyState({ icon = 'menu-book', title, body, actionLabel, onAction }) {
  const { fonts, language, type } = useLanguage();
  return (
    <View style={[styles.box, SHADOW.card]}>
      <View style={styles.iconCircle}>
        <MaterialIcons name={icon} size={28} color={COLORS.primary} />
      </View>
      <Text
        style={[
          styles.title,
          {
            fontFamily: fonts.extraBold,
            fontSize: type.title,
            lineHeight: getLineHeight(type.title, language),
          },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          styles.body,
          {
            fontFamily: fonts.regular,
            fontSize: type.body,
            lineHeight: getLineHeight(type.body, language),
          },
        ]}
      >
        {body}
      </Text>
      {actionLabel && onAction ? (
        <PrimaryButton
          label={actionLabel}
          onPress={onAction}
          style={styles.actionBtn}
        />
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry, secondaryLabel, onSecondary }) {
  const { t, fonts, language, type } = useLanguage();
  return (
    <View style={[styles.box, SHADOW.card]}>
      <View style={[styles.iconCircle, { backgroundColor: COLORS.absentTint }]}>
        <MaterialIcons name="error-outline" size={28} color={COLORS.absent} />
      </View>
      <Text
        style={[
          styles.title,
          {
            fontFamily: fonts.bold,
            fontSize: type.title,
            lineHeight: getLineHeight(type.title, language),
            color: COLORS.absent,
          },
        ]}
      >
        {message || t.common.unexpectedError}
      </Text>
      {onRetry ? (
        <PrimaryButton
          label={t.common.retry}
          onPress={onRetry}
          icon="refresh"
          style={styles.actionBtn}
        />
      ) : null}
      {secondaryLabel && onSecondary ? (
        <PrimaryButton
          label={secondaryLabel}
          onPress={onSecondary}
          variant="outlined"
          style={styles.actionBtn}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: SPACING.md,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    textAlign: 'center',
    marginTop: SPACING.sm + 4,
  },
  body: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    textAlign: 'center',
    marginTop: SPACING.xs,
    lineHeight: 23,
  },
  actionBtn: {
    marginTop: SPACING.md,
    alignSelf: 'stretch',
  },
});
