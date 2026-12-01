import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic } from '../utils/feedback';

/**
 * Dark #101A2E floating undo bar with marigold Undo button (reference 6.5s confirmation banner).
 */
export function UndoBar({
  message,
  undoLabel = 'Undo',
  onUndo = null,
  disabled = false,
  style,
}) {
  const { fonts, language, type } = useLanguage();
  if (!message) return null;

  const textSize = Math.max(15, type.body - 1);

  return (
    <View style={[styles.bar, SHADOW.floating, style]}>
      <Text
        numberOfLines={2}
        style={[
          styles.message,
          {
            fontSize: textSize,
            lineHeight: getLineHeight(textSize, language),
            fontFamily: fonts.medium,
            color: COLORS.textOnBlue,
          },
        ]}
      >
        {message}
      </Text>

      {onUndo ? (
        <Pressable
          onPress={() => {
            if (!disabled) {
              triggerLightHaptic();
              onUndo();
            }
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={undoLabel}
          style={({ pressed }) => [
            styles.undoBtn,
            { opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
          ]}
        >
          <Text
            style={{
              fontSize: textSize,
              lineHeight: getLineHeight(textSize, language),
              fontFamily: fonts.bold,
              color: COLORS.marigold,
            }}
          >
            {undoLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.md,
    backgroundColor: COLORS.undoBg,
    paddingLeft: 18,
    paddingRight: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  message: {
    flex: 1,
  },
  undoBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
