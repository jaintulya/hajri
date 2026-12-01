import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic } from '../utils/feedback';
import { MainArrowIcon, MainTickIcon, PlusIcon, SlipShareIcon, SpinnerArcIcon } from './HajriIcons';

function renderLeadingOrTrailingIcon(icon, color, size) {
  if (!icon) return null;
  if (React.isValidElement(icon)) return icon;
  if (icon === 'arrow' || icon === 'login') {
    return <MainArrowIcon color={color} />;
  }
  if (icon === 'check' || icon === 'check-circle' || icon === 'done-all' || icon === 'payments') {
    return <MainTickIcon color={color} />;
  }
  if (icon === 'plus' || icon === 'add') {
    return <PlusIcon color={color} size={size} />;
  }
  if (icon === 'slip' || icon === 'share') {
    return <SlipShareIcon color={color} size={size} />;
  }
  return <MaterialIcons name={icon} size={size} color={color} />;
}

/**
 * Reusable action button matching the Hajri design reference:
 * primary (ink blue), outlined (white + light blue border), soft, danger, subtleDanger, and text.
 */
export function PrimaryButton({
  label,
  savingLabel = null,
  onPress,
  variant = 'primary', // primary | outlined | soft | danger | subtleDanger | text
  size = 'md', // md | sm
  loading = false,
  disabled = false,
  forcePressed = false, // Showcase static pressed state cleanly on Buttons sheet
  icon = null,
  style,
}) {
  const { fonts, language, type } = useLanguage();
  const [pressedState, setPressedState] = useState(false);

  const isDisabledOnly = disabled && !loading;
  const isBlocked = disabled || loading;
  const isPressed = forcePressed || (pressedState && !isBlocked);
  const isSmall = size === 'sm';

  if (variant === 'text') {
    const textSize = Math.max(16, type.label);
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
          styles.textBtn,
          { opacity: isDisabledOnly ? 0.5 : pressed ? 0.65 : 1 },
          style,
        ]}
      >
        <Text
          style={{
            fontSize: textSize,
            lineHeight: getLineHeight(textSize, language),
            color: COLORS.primary,
            fontFamily: fonts.semiBold,
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }

  let bg = COLORS.primary;
  let border = 'transparent';
  let borderWidth = 0;
  let textColor = COLORS.textOnBlue;
  let iconColor = COLORS.marigold;

  if (variant === 'primary') {
    if (isDisabledOnly) {
      bg = COLORS.disabledBg;
      textColor = COLORS.secondaryInk;
      iconColor = COLORS.secondaryInk;
    } else if (isPressed) {
      bg = COLORS.primaryPressed;
    }
  } else if (variant === 'outlined') {
    bg = isPressed ? COLORS.surfaceElevated : COLORS.surface;
    border = COLORS.outlineBorder;
    borderWidth = 1;
    textColor = COLORS.primary;
    iconColor = COLORS.primary;
  } else if (variant === 'soft') {
    bg = COLORS.primaryTint;
    border = COLORS.outlineBorder;
    borderWidth = 1;
    textColor = COLORS.primary;
    iconColor = COLORS.primary;
  } else if (variant === 'danger' || variant === 'subtleDanger') {
    bg = variant === 'subtleDanger' ? COLORS.absentTint : isPressed ? '#FFF5F4' : COLORS.surface;
    border = COLORS.dangerBorder;
    borderWidth = 1;
    textColor = COLORS.absent;
    iconColor = COLORS.absent;
  }

  const minHeight = isSmall ? TOUCH.minTarget : TOUCH.mainButton;
  const labelSize = variant === 'primary' ? (isSmall ? type.body - 1 : type.body + 1) : isSmall ? type.label : type.body;
  const displayLabel = loading && savingLabel ? savingLabel : label;
  const trailingMode = variant === 'primary';
  const showShadow = variant === 'primary' && !isDisabledOnly;

  return (
    <Pressable
      onPress={() => {
        if (!isBlocked && onPress) {
          onPress();
        }
      }}
      onPressIn={() => {
        if (!isBlocked) {
          setPressedState(true);
          triggerLightHaptic();
        }
      }}
      onPressOut={() => setPressedState(false)}
      disabled={isBlocked}
      accessibilityRole="button"
      accessibilityLabel={displayLabel}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={[
        styles.button,
        showShadow && (isPressed ? SHADOW.buttonPressed : SHADOW.buttonPrimary),
        {
          minHeight,
          backgroundColor: bg,
          borderColor: border,
          borderWidth,
          opacity: isDisabledOnly && variant !== 'primary' ? 0.5 : 1,
          transform: [{ scale: isPressed && variant === 'primary' ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.content}>
        {!trailingMode && !loading && icon
          ? renderLeadingOrTrailingIcon(icon, iconColor, isSmall ? 18 : 20)
          : null}

        <Text
          numberOfLines={2}
          style={[
            styles.label,
            {
              fontSize: labelSize,
              lineHeight: getLineHeight(labelSize, language),
              color: textColor,
              fontFamily: fonts.semiBold,
              letterSpacing: variant === 'primary' ? 0.2 : 0,
            },
          ]}
        >
          {displayLabel}
        </Text>

        {loading ? (
          <SpinnerArcIcon
            size={20}
            trackColor={variant === 'primary' ? COLORS.headerRing : COLORS.border}
            arcColor={variant === 'primary' ? COLORS.marigold : COLORS.primary}
          />
        ) : trailingMode && icon && !isDisabledOnly ? (
          renderLeadingOrTrailingIcon(icon, iconColor, 20)
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Header pill button on deep ink-blue headers (EN selector, Back, Edit, Quick Add).
 */
export function HeaderButton({ label, onPress, leftIcon = null, accessibilityLabel, style }) {
  const { fonts, language, type } = useLanguage();
  const labelSize = type.label;

  return (
    <Pressable
      onPress={() => {
        triggerLightHaptic();
        if (onPress) onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={({ pressed }) => [
        styles.headerBtn,
        !label && styles.headerIconOnlyBtn,
        { opacity: pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {leftIcon}
      {label ? (
        <Text
          numberOfLines={1}
          style={{
            fontSize: labelSize,
            lineHeight: getLineHeight(labelSize, language),
            color: COLORS.textOnBlue,
            fontFamily: fonts.semiBold,
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * Filter pill group matching the Today header pills (selected = ink blue, unselected = white card).
 */
export function FilterPills({ items, value, onChange, style }) {
  const { fonts, language, type } = useLanguage();

  return (
    <View style={[styles.filterRow, style]}>
      {items.map((item) => {
        const selected = item.key === value;
        const textSize = type.label;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (!selected) triggerLightHaptic();
              onChange(item.key);
            }}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.filterPill,
              {
                backgroundColor: selected ? COLORS.primary : COLORS.surface,
                borderColor: selected ? COLORS.primary : COLORS.border,
                borderWidth: selected ? 0 : 1,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                fontSize: textSize,
                lineHeight: getLineHeight(textSize, language),
                color: selected ? COLORS.textOnBlue : COLORS.ink,
                fontFamily: selected ? fonts.semiBold : fonts.medium,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md + 4,
    paddingVertical: SPACING.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
  textBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  headerBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    backgroundColor: COLORS.headerBtnBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  headerIconOnlyBtn: {
    width: TOUCH.minTarget,
    paddingHorizontal: 0,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  filterPill: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 18,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
