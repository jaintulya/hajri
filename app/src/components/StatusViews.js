import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { PrimaryButton } from './PrimaryButton';

export function LoadingState({ message }) {
  const { t, fonts } = useLanguage();
  return (
    <View style={styles.box}>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text style={[styles.body, { fontFamily: fonts.regular, marginTop: SPACING.sm }]}>
        {message || t.common.loading}
      </Text>
    </View>
  );
}

export function EmptyState({ icon = 'menu-book', title, body, actionLabel, onAction }) {
  const { fonts } = useLanguage();
  return (
    <View style={styles.box}>
      <MaterialIcons name={icon} size={36} color={COLORS.secondaryInk} />
      <Text style={[styles.title, { fontFamily: fonts.bold }]}>{title}</Text>
      <Text style={[styles.body, { fontFamily: fonts.regular }]}>{body}</Text>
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
  const { t, fonts } = useLanguage();
  return (
    <View style={styles.box}>
      <MaterialIcons name="error-outline" size={36} color={COLORS.absent} />
      <Text style={[styles.title, { fontFamily: fonts.bold, color: COLORS.absent }]}>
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
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: SPACING.md,
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  body: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    textAlign: 'center',
    marginTop: SPACING.xs,
    lineHeight: 24,
  },
  actionBtn: {
    marginTop: SPACING.md,
    alignSelf: 'stretch',
  },
});
