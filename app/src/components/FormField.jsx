import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';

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
  rightAction = null,
  autoCapitalize = 'none',
  editable = true,
}) {
  const { fonts, type } = useLanguage();
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? COLORS.absent
    : focused
      ? COLORS.primary
      : COLORS.border;

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { fontSize: type.label, fontFamily: fonts.semiBold }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            borderColor,
            backgroundColor: editable ? COLORS.surface : COLORS.rowAlt,
          },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.mutedInk}
          keyboardType={keyboardType}
          maxLength={maxLength}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            keyboardType === 'number-pad' && TABULAR_NUMS,
            { fontSize: type.body, fontFamily: fonts.regular },
          ]}
        />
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
            {rightAction.icon ? (
              <MaterialIcons name={rightAction.icon} size={20} color={COLORS.primary} />
            ) : null}
            <Text style={[styles.rightActionText, { fontSize: type.label, fontFamily: fonts.semiBold }]}>
              {rightAction.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.errorText, { fontSize: type.label, fontFamily: fonts.medium }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helperText, { fontSize: type.label, fontFamily: fonts.regular }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.md,
  },
  label: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH.minTarget + 4,
    borderWidth: 1.5,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 4,
  },
  input: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
    paddingVertical: SPACING.sm + 2,
  },
  rightAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
    justifyContent: 'center',
  },
  rightActionText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  errorText: {
    marginTop: SPACING.xs,
    fontSize: TYPE.label,
    color: COLORS.absent,
  },
  helperText: {
    marginTop: SPACING.xs,
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
  },
});
