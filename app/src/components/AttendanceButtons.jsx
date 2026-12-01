import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, TOUCH, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';

const ATTENDANCE_OPTIONS = [
  {
    key: 'present',
    bg: COLORS.present,
    badgeBg: COLORS.presentTint,
    badgeText: COLORS.present,
  },
  {
    key: 'half',
    bg: COLORS.half,
    badgeBg: COLORS.halfTint,
    badgeText: COLORS.half,
  },
  {
    key: 'absent',
    bg: COLORS.absent,
    badgeBg: COLORS.absentTint,
    badgeText: COLORS.absent,
  },
];

function AttendanceChoiceButton({
  option,
  label,
  stamp,
  accessibilityLabel,
  selected,
  hasSelection,
  stacked,
  disabled,
  onPress,
}) {
  const { fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();
  const fillAnim = useRef(new Animated.Value(selected ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      fillAnim.setValue(selected ? 1 : 0);
      return;
    }
    Animated.timing(fillAnim, {
      toValue: selected ? 1 : 0,
      duration: 150,
      useNativeDriver: false,
    }).start();
  }, [fillAnim, reduceMotion, selected]);

  const idleBg = hasSelection ? COLORS.mutedBtnBg : COLORS.surface;
  const idleBorder = hasSelection ? COLORS.mutedBtnBorder : COLORS.border;
  const idleBadgeBg = hasSelection ? COLORS.holidayTint : option.badgeBg;
  const idleBadgeText = hasSelection ? COLORS.holiday : option.badgeText;
  const idleLabelColor = hasSelection ? COLORS.secondaryInk : COLORS.ink;

  const animatedBg = fillAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [idleBg, option.bg],
  });

  const labelSize = type.label;

  return (
    <Pressable
      onPress={() => {
        if (!disabled) {
          triggerLightHaptic();
          if (onPress) onPress(option.key);
        }
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.btnShell,
        { opacity: disabled && !selected ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      <Animated.View
        style={[
          styles.btnInner,
          stacked ? styles.btnStacked : styles.btnInline,
          {
            backgroundColor: animatedBg,
            borderColor: selected ? option.bg : idleBorder,
            borderWidth: selected ? 0 : 1,
          },
        ]}
      >
        {selected ? (
          <Text
            numberOfLines={stacked ? 2 : 1}
            style={[
              styles.btnLabel,
              {
                fontSize: labelSize,
                lineHeight: getLineHeight(labelSize, language),
                fontFamily: fonts.semiBold,
                color: COLORS.textOnBlue,
              },
            ]}
          >
            {`✓ ${label}`}
          </Text>
        ) : (
          <>
            <View style={[styles.stampBox, { backgroundColor: idleBadgeBg }]}>
              <Text
                style={{
                  fontSize: Math.max(13, type.small - 1),
                  lineHeight: 20,
                  fontFamily: fonts.bold,
                  color: idleBadgeText,
                  textAlign: 'center',
                }}
              >
                {stamp}
              </Text>
            </View>
            <Text
              numberOfLines={stacked ? 2 : 1}
              style={[
                styles.btnLabel,
                {
                  fontSize: labelSize,
                  lineHeight: getLineHeight(labelSize, language),
                  fontFamily: fonts.semiBold,
                  color: idleLabelColor,
                },
              ]}
            >
              {label}
            </Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Three equal attendance choice buttons matching "Attendance: before and after tap".
 * Automatically stacks letter badge above label when Hindi/Gujarati/Large text or narrow width needs room.
 */
export function AttendanceButtons({
  workerName = '',
  selectedStatus = null,
  disabled = false,
  onSelect,
}) {
  const { t, language, textSize } = useLanguage();
  const [rowWidth, setRowWidth] = useState(0);

  const stacked =
    language !== 'en' || textSize === 'large' || (rowWidth > 0 && rowWidth < 305);
  const hasSelection =
    selectedStatus === 'present' || selectedStatus === 'half' || selectedStatus === 'absent';

  return (
    <View
      style={styles.row}
      onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
    >
      {ATTENDANCE_OPTIONS.map((opt) => (
        <AttendanceChoiceButton
          key={opt.key}
          option={opt}
          label={t.statuses[opt.key]}
          stamp={t.statusStamps[opt.key]}
          accessibilityLabel={
            workerName ? `${workerName} ${t.statuses[opt.key]}` : t.statuses[opt.key]
          }
          selected={selectedStatus === opt.key}
          hasSelection={hasSelection}
          stacked={stacked}
          disabled={disabled}
          onPress={onSelect}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  btnShell: {
    flex: 1,
  },
  btnInner: {
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInline: {
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    gap: 7,
  },
  btnStacked: {
    minHeight: 68,
    paddingVertical: 8,
    flexDirection: 'column',
    gap: 4,
  },
  stampBox: {
    width: 22,
    height: 22,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLabel: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
