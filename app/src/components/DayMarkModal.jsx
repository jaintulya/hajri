import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateWithDay } from '../utils/format';
import { InlineBanner } from './ScreenContainer';
import { SheetHeader } from './LedgerUI';

const STATUS_OPTIONS = [
  { key: 'present', icon: 'check', color: COLORS.present, tint: COLORS.presentTint, futureAllowed: false },
  { key: 'half', icon: 'timelapse', color: COLORS.half, tint: COLORS.halfTint, futureAllowed: false },
  { key: 'absent', icon: 'close', color: COLORS.absent, tint: COLORS.absentTint, futureAllowed: false },
  { key: 'paid_leave', icon: 'event-available', color: COLORS.paidLeave, tint: COLORS.paidLeaveTint, futureAllowed: true },
  { key: 'holiday', icon: 'event', color: COLORS.holiday, tint: COLORS.holidayTint, futureAllowed: true },
];

export function DayMarkModal({ visible, day, saving, onClose, onSelect, onClear }) {
  const { t, fonts, language, type } = useLanguage();
  if (!day) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={saving ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <SheetHeader
            title={formatTemplate(t.workerDetail.dayModalTitle, {
              date: formatDateWithDay(day.date, { language }),
            })}
            onClose={saving ? undefined : onClose}
          />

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
                      backgroundColor: selected ? opt.color : opt.tint,
                      borderColor: disabled && !selected ? COLORS.border : selected ? opt.color : COLORS.border,
                      opacity: disabled && !selected ? 0.45 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.stampPill,
                      { backgroundColor: selected ? 'rgba(255,255,255,0.22)' : COLORS.surface },
                    ]}
                  >
                    <Text
                      style={[
                        styles.stampText,
                        { color: selected ? COLORS.surface : opt.color, fontFamily: fonts.bold, fontSize: type.body },
                      ]}
                    >
                      {t.statusStamps[opt.key]}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.optionText,
                      {
                        color: selected
                          ? COLORS.surface
                          : disabled
                            ? COLORS.secondaryInk
                            : COLORS.ink,
                        fontFamily: fonts.semiBold,
                        fontSize: type.body,
                      },
                    ]}
                  >
                    {t.statuses[opt.key]}
                  </Text>
                  <MaterialIcons
                    name={selected ? 'check-circle' : opt.icon}
                    size={20}
                    color={selected ? COLORS.surface : disabled ? COLORS.mutedInk : opt.color}
                  />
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
                    borderColor: '#ECC2BF',
                    opacity: saving ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                <MaterialIcons name="backspace" size={20} color={COLORS.absent} />
                <Text
                  style={[
                    styles.optionText,
                    { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.body },
                  ]}
                >
                  {t.statuses.clear}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 35, 31, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.lg,
    maxHeight: '85%',
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  optionsList: {
    gap: SPACING.sm,
  },
  optionBtn: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  stampPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampText: {
    fontSize: TYPE.label,
  },
  optionText: {
    flex: 1,
    fontSize: TYPE.body,
  },
});
