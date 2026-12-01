import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE, getLineHeight } from '../theme';
import { LANGUAGES as LANG_OPTIONS } from '../strings';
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
      : category === 'other'
        ? { bg: COLORS.holidayTint, border: '#B9CEDD', text: COLORS.holiday }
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
          borderRadius: 14,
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
  const { fonts, language, type } = useLanguage();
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
              selected && SHADOW.segmentActive,
              pressed && !selected && { opacity: 0.72 },
            ]}
          >
            {item.icon ? (
              <MaterialIcons
                name={item.icon}
                size={17}
                color={selected ? COLORS.textOnBlue : COLORS.secondaryInk}
              />
            ) : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.segmentText,
                {
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                  color: selected ? COLORS.textOnBlue : COLORS.ink,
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
  const { t, fonts, type } = useLanguage();
  return (
    <View style={styles.sheetHeaderWrap}>
      <View style={styles.dragHandle} />
      <View style={styles.sheetHeaderRow}>
        <View style={styles.sheetTitleWrap}>
          <Text
            style={[styles.sheetTitle, { fontSize: type.title, fontFamily: fonts.bold }]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.sheetSubtitle, { fontSize: type.label, fontFamily: fonts.regular }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {onClose ? (
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            style={({ pressed }) => [
              styles.closeBtn,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <MaterialIcons name="close" size={18} color={COLORS.secondaryInk} />
            <Text style={[styles.closeLabel, { fontSize: type.label, fontFamily: fonts.semiBold }]}>
              {t.common.close}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function LanguagePickerModal({ visible, onClose }) {
  const { language, setLanguage, t, fonts, type } = useLanguage();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.langSheet} onPress={() => {}}>
          <SheetHeader title={t.today.chooseLanguageTitle} onClose={onClose} />
          <View style={styles.langList}>
            {LANG_OPTIONS.map((item) => {
              const selected = language === item.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => {
                    setLanguage(item.code);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.langOption,
                    {
                      backgroundColor: selected ? COLORS.primary : COLORS.surfaceElevated,
                      borderColor: selected ? COLORS.primary : COLORS.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.langOptionText,
                      {
                        fontSize: type.body,
                        color: selected ? COLORS.surface : COLORS.ink,
                        fontFamily: selected ? fonts.bold : fonts.semiBold,
                      },
                    ]}
                  >
                    {item.nativeLabel}
                  </Text>
                  <MaterialIcons
                    name={selected ? 'check-circle' : 'radio-button-unchecked'}
                    size={20}
                    color={selected ? COLORS.surface : COLORS.mutedInk}
                  />
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: SPACING.sm,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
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
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADII.md,
    backgroundColor: COLORS.rowAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  closeLabel: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
  },
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'flex-end',
  },
  langSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.lg,
  },
  langList: {
    gap: SPACING.sm,
  },
  langOption: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langOptionText: {
    fontSize: TYPE.body,
  },
});
