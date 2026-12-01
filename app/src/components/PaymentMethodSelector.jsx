import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic } from '../utils/feedback';

/**
 * Payment method / segmented pill track matching the reference design:
 * #DDE3F0 track, selected segment is #FFFFFF pill with subtle blue shadow and ✓ prefix.
 */
export function PaymentMethodSelector({ items, value, onChange, disabled = false, style }) {
  const { fonts, language, type } = useLanguage();
  const labelSize = Math.max(15, type.body - 1);

  return (
    <View style={[styles.track, style]}>
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (!disabled && !selected) {
                triggerLightHaptic();
                onChange(item.key);
              }
            }}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.segmentActive,
              selected && SHADOW.segmentActive,
              { opacity: disabled && !selected ? 0.55 : pressed && !selected ? 0.75 : 1 },
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontSize: labelSize,
                lineHeight: getLineHeight(labelSize, language),
                fontFamily: selected ? fonts.bold : fonts.medium,
                color: selected ? COLORS.primary : COLORS.ink,
                textAlign: 'center',
              }}
            >
              {selected ? `✓ ${item.label}` : item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    minHeight: 56,
    padding: 4,
    borderRadius: RADII.md,
    backgroundColor: COLORS.paymentTrack,
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: 11,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: COLORS.surface,
  },
});
