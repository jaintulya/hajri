import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SPACING, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic } from '../utils/feedback';
import { SpinnerArcIcon } from './HajriIcons';

const GOOGLE_G_LOGO = require('../../assets/google-g.png');

/**
 * Shared white Google Sign-In button matching reference design (#747775 border, official G icon).
 */
export function GoogleButtonView({ label, onPress, disabled = false, loading = false }) {
  const { fonts, language, type } = useLanguage();
  const isBlocked = disabled || loading;
  const labelSize = Math.max(15, type.label);

  return (
    <Pressable
      onPress={() => {
        if (!isBlocked) {
          triggerLightHaptic();
          if (onPress) onPress();
        }
      }}
      disabled={isBlocked}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [
        styles.btn,
        { opacity: isBlocked ? 0.55 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? (
        <SpinnerArcIcon size={20} trackColor={COLORS.border} arcColor={COLORS.primary} />
      ) : (
        <View style={styles.content}>
          <Image
            source={GOOGLE_G_LOGO}
            style={styles.gIcon}
            resizeMode="contain"
          />
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {
                fontSize: labelSize,
                lineHeight: getLineHeight(labelSize, language),
                fontFamily: fonts.medium,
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
  btn: {
    marginTop: 14,
    minHeight: TOUCH.googleButton,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.googleBorder,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  gIcon: {
    width: 20,
    height: 20,
  },
  label: {
    color: COLORS.googleText,
    textAlign: 'center',
  },
});
