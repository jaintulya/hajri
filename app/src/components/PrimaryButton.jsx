import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary', // primary | outlined | danger
  loading = false,
  disabled = false,
  icon = null,
  style,
}) {
  const { fonts } = useLanguage();
  const isDisabled = disabled || loading;

  const isOutlined = variant === 'outlined';
  const isDanger = variant === 'danger';
  const bg = isOutlined ? COLORS.surface : isDanger ? COLORS.absent : COLORS.primary;
  const borderColor = isOutlined ? COLORS.primary : isDanger ? COLORS.absent : COLORS.primary;
  const textColor = isOutlined ? COLORS.primary : COLORS.surface;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={styles.content}>
          {icon ? <MaterialIcons name={icon} size={22} color={textColor} /> : null}
          <Text style={[styles.label, { color: textColor, fontFamily: fonts.semiBold }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  label: {
    fontSize: TYPE.body,
    textAlign: 'center',
  },
});
