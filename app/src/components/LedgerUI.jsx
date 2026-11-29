import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';

function extractInitials(name = '') {
  const parts = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const STATUS_BADGE_THEME = {
  present: { bg: COLORS.presentTint, border: COLORS.present, text: COLORS.present },
  half: { bg: COLORS.halfTint, border: COLORS.half, text: COLORS.half },
  absent: { bg: COLORS.absentTint, border: COLORS.absent, text: COLORS.absent },
  paid_leave: { bg: COLORS.paidLeaveTint, border: COLORS.paidLeave, text: COLORS.paidLeave },
  holiday: { bg: COLORS.holidayTint, border: COLORS.holiday, text: COLORS.holiday },
};

export function AvatarBadge({ name, category = 'house', status = null, size = 42, isLeft = false }) {
  const { fonts } = useLanguage();
  const initials = extractInitials(name);

  let palette =
    category === 'business'
      ? { bg: COLORS.halfTint, border: '#DFC59B', text: COLORS.half }
      : { bg: COLORS.primaryTint, border: '#B9CEDD', text: COLORS.primary };

  if (isLeft) {
    palette = { bg: COLORS.rowAlt, border: COLORS.borderStrong, text: COLORS.secondaryInk };
  } else if (status && STATUS_BADGE_THEME[status]) {
    palette = STATUS_BADGE_THEME[status];
  }

  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}
    >
      <Text
        style={[
          styles.avatarText,
          {
            fontSize: size >= 48 ? TYPE.body + 1 : TYPE.label,
            color: palette.text,
            fontFamily: fonts.bold,
          },
        ]}
      >
        {initials}
      </Text>
    </View>
  );
}

export function SegmentedTabs({ items, value, onChange, style }) {
  const { fonts } = useLanguage();
  return (
    <View style={[styles.segmentTrack, style]}>
      {items.map((item) => {
        const selected = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.segmentBtn,
              selected && styles.segmentBtnActive,
              selected && SHADOW.card,
              pressed && !selected && { opacity: 0.7 },
            ]}
          >
            {item.icon ? (
              <MaterialIcons
                name={item.icon}
                size={17}
                color={selected ? COLORS.primary : COLORS.secondaryInk}
              />
            ) : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.segmentText,
                {
                  color: selected ? COLORS.ink : COLORS.secondaryInk,
                  fontFamily: selected ? fonts.bold : fonts.medium,
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SheetHeader({ title, subtitle = null, onClose }) {
  const { fonts } = useLanguage();
  return (
    <View style={styles.sheetHeaderWrap}>
      <View style={styles.dragHandle} />
      <View style={styles.sheetHeaderRow}>
        <View style={styles.sheetTitleWrap}>
          <Text style={[styles.sheetTitle, { fontFamily: fonts.bold }]} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.sheetSubtitle, { fontFamily: fonts.regular }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {onClose ? (
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [
              styles.closeCircle,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <MaterialIcons name="close" size={20} color={COLORS.secondaryInk} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    letterSpacing: 0.3,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.track,
    borderRadius: RADII.md,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.sm + 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: SPACING.sm,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segmentText: {
    fontSize: TYPE.label,
    textAlign: 'center',
  },
  sheetHeaderWrap: {
    marginBottom: SPACING.sm + 2,
  },
  dragHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    marginBottom: SPACING.sm + 2,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sheetTitleWrap: {
    flex: 1,
  },
  sheetTitle: {
    fontSize: TYPE.title,
    color: COLORS.ink,
  },
  sheetSubtitle: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  closeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.rowAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
