import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';

/**
 * 64dp+ tall field with inside top label, matching Hajri design reference (#F4F6FB idle,
 * white + #102F63 focused border, #8A1F15 error border).
 */
export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  maxLength,
  secureTextEntry = false,
  error = null,
  helperText = null,
  prefixText = null,
  rightAction = null,
  autoCapitalize = 'none',
  editable = true,
  forceFocused = false, // Used only on Buttons sheet preview
}) {
  const { fonts, language, type } = useLanguage();
  const [focused, setFocused] = useState(false);

  const isFocused = forceFocused || focused;
  const hasError = Boolean(error);

  const borderColor = hasError
    ? COLORS.absent
    : isFocused
      ? COLORS.primary
      : COLORS.inputBorder;
  const borderWidth = hasError || isFocused ? 1.5 : 1;
  const bgColor = !editable
    ? COLORS.disabledBg
    : hasError || isFocused
      ? COLORS.surface
      : COLORS.inputBg;
  const labelColor = hasError
    ? COLORS.absent
    : isFocused
      ? COLORS.primary
      : COLORS.secondaryInk;

  const labelSize = Math.max(13, type.small - 1);
  const inputSize = Math.min(22, type.body + 2);
  const errorSize = type.small;
  const isMaskedPin = Boolean(secureTextEntry && value && value.length > 0);

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.fieldBox,
          {
            borderColor,
            borderWidth,
            backgroundColor: bgColor,
          },
        ]}
      >
        <View style={styles.inputCol}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: labelSize,
              lineHeight: getLineHeight(labelSize, language),
              fontFamily: fonts.semiBold,
              color: labelColor,
            }}
          >
            {label}
          </Text>

          <View style={styles.valueRow}>
            {prefixText ? (
              <Text
                style={{
                  fontSize: inputSize,
                  lineHeight: getLineHeight(inputSize, language),
                  fontFamily: fonts.bold,
                  color: COLORS.ink,
                }}
              >
                {prefixText}
              </Text>
            ) : null}

            <TextInput
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              placeholderTextColor={COLORS.placeholderInk}
              keyboardType={keyboardType}
              maxLength={maxLength}
              secureTextEntry={secureTextEntry}
              autoCapitalize={autoCapitalize}
              editable={editable}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              accessibilityLabel={label}
              style={[
                styles.input,
                keyboardType === 'number-pad' && TABULAR_NUMS,
                {
                  fontSize: inputSize,
                  lineHeight: getLineHeight(inputSize, language),
                  fontFamily: fonts.semiBold,
                  letterSpacing: isMaskedPin ? 6 : 0,
                  color: COLORS.ink,
                },
              ]}
            />
          </View>
        </View>

        {rightAction ? (
          <Pressable
            onPress={rightAction.onPress}
            accessibilityRole="button"
            accessibilityLabel={rightAction.label}
            style={({ pressed }) => [
              styles.rightAction,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text
              style={{
                fontSize: type.label,
                lineHeight: getLineHeight(type.label, language),
                fontFamily: fonts.bold,
                color: COLORS.primary,
              }}
            >
              {rightAction.label}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {hasError ? (
        <Text
          style={[
            styles.feedbackText,
            {
              fontSize: errorSize,
              lineHeight: getLineHeight(errorSize, language),
              fontFamily: fonts.medium,
              color: COLORS.absent,
            },
          ]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text
          style={[
            styles.feedbackText,
            {
              fontSize: errorSize,
              lineHeight: getLineHeight(errorSize, language),
              fontFamily: fonts.regular,
              color: COLORS.secondaryInk,
            },
          ]}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.md - 2,
  },
  fieldBox: {
    minHeight: TOUCH.field,
    borderRadius: RADII.md,
    paddingLeft: 18,
    paddingRight: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputCol: {
    flex: 1,
    justifyContent: 'center',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    margin: 0,
  },
  rightAction: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackText: {
    marginTop: 4,
    paddingHorizontal: 2,
  },
});
