import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateWithDay } from '../utils/format';
import { InlineBanner } from './ScreenContainer';

const STATUS_OPTIONS = [
  { key: 'present', icon: 'check', color: COLORS.present, futureAllowed: false },
  { key: 'half', icon: 'timelapse', color: COLORS.half, futureAllowed: false },
  { key: 'absent', icon: 'close', color: COLORS.absent, futureAllowed: false },
  { key: 'paid_leave', icon: 'event-available', color: COLORS.paidLeave, futureAllowed: true },
  { key: 'holiday', icon: 'event', color: COLORS.holiday, futureAllowed: true },
];

export function DayMarkModal({ visible, day, saving, onClose, onSelect, onClear }) {
  const { t, fonts, language } = useLanguage();
  if (!day) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={saving ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={[styles.title, { fontFamily: fonts.bold }]}>
            {formatTemplate(t.workerDetail.dayModalTitle, {
              date: formatDateWithDay(day.date, { language }),
            })}
          </Text>

          {day.isFuture ? (
            <View style={styles.bannerGap}>
              <InlineBanner
                tone="info"
                message={t.workerDetail.dayModalFutureNote}
                iconName="event"
              />
            </View>
          ) : null}

          <ScrollView contentContainerStyle={styles.optionsList}>
            {STATUS_OPTIONS.map((opt) => {
              const selected = day.status === opt.key;
              const disabled = saving || (day.isFuture && !opt.futureAllowed);
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => onSelect(day.date, opt.key)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled }}
                  style={({ pressed }) => [
                    styles.optionBtn,
                    {
                      backgroundColor: selected ? opt.color : COLORS.surface,
                      borderColor: disabled && !selected ? COLORS.border : opt.color,
                      opacity: disabled && !selected ? 0.45 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <MaterialIcons
                    name={opt.icon}
                    size={22}
                    color={
                      selected
                        ? COLORS.surface
                        : disabled
                          ? COLORS.secondaryInk
                          : opt.color
                    }
                  />
                  <Text
                    style={[
                      styles.optionText,
                      {
                        color: selected
                          ? COLORS.surface
                          : disabled
                            ? COLORS.secondaryInk
                            : opt.color,
                        fontFamily: fonts.semiBold,
                      },
                    ]}
                  >
                    {t.statuses[opt.key]} ({t.statusStamps[opt.key]})
                  </Text>
                </Pressable>
              );
            })}

            {day.status ? (
              <Pressable
                onPress={() => onClear(day.date)}
                disabled={saving}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.optionBtn,
                  {
                    backgroundColor: COLORS.surface,
                    borderColor: COLORS.absent,
                    opacity: saving ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialIcons name="backspace" size={22} color={COLORS.absent} />
                <Text
                  style={[
                    styles.optionText,
                    { color: COLORS.absent, fontFamily: fonts.semiBold },
                  ]}
                >
                  {t.statuses.clear}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>

          <Pressable
            onPress={onClose}
            disabled={saving}
            accessibilityRole="button"
            style={styles.cancelBtn}
          >
            <MaterialIcons name="close" size={20} color={COLORS.secondaryInk} />
            <Text style={[styles.cancelText, { fontFamily: fonts.semiBold }]}>
              {t.common.cancel}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 36, 33, 0.45)',
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    maxHeight: '85%',
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginBottom: SPACING.sm,
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  optionsList: {
    gap: SPACING.sm,
  },
  optionBtn: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  optionText: {
    fontSize: TYPE.body,
  },
  cancelBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.md,
  },
  cancelText: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
  },
});
