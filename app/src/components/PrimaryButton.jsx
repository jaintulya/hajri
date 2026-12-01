import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary', // primary | outlined | soft | danger | subtleDanger
  size = 'md', // md | sm
  loading = false,
  disabled = false,
  icon = null,
  style,
}) {
  const { fonts, type } = useLanguage();
  const isDisabled = disabled || loading;

  const paletteMap = {
    primary: { bg: COLORS.primary, border: COLORS.primary, text: COLORS.surface },
    outlined: { bg: COLORS.surface, border: COLORS.borderStrong, text: COLORS.primary },
    soft: { bg: COLORS.primaryTint, border: COLORS.primaryTint, text: COLORS.primary },
    danger: { bg: COLORS.absent, border: COLORS.absent, text: COLORS.surface },
    subtleDanger: { bg: COLORS.absentTint, border: '#EDC5C2', text: COLORS.absent },
  };
  const palette = paletteMap[variant] || paletteMap.primary;
  const isSmall = size === 'sm';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && !isDisabled && SHADOW.card,
        {
          minHeight: isSmall ? TOUCH.minTarget : TOUCH.mainButton,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.5 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.99 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <View style={styles.content}>
          {icon ? (
            <MaterialIcons name={icon} size={isSmall ? 18 : 20} color={palette.text} />
          ) : null}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[
              styles.label,
              {
                fontSize: isSmall ? type.label : type.body,
                color: palette.text,
                fontFamily: fonts.semiBold,
              },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  label: {
    textAlign: 'center',
  },
});
