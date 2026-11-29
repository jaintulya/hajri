import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';

export function MoreMarkModal({
  visible,
  worker,
  onClose,
  onSelectStatus,
  onClear,
  onOpenDetail,
}) {
  const { t, fonts } = useLanguage();

  if (!worker) return null;

  const isPaidLeave = worker.status === 'paid_leave';
  const isHoliday = worker.status === 'holiday';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={[styles.title, { fontFamily: fonts.bold }]}>
            {formatTemplate(t.today.moreTitle, { name: worker.name })}
          </Text>

          <Pressable
            onPress={() => onSelectStatus('paid_leave')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.optionBtn,
              {
                backgroundColor: isPaidLeave ? COLORS.paidLeave : COLORS.surface,
                borderColor: COLORS.paidLeave,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialIcons
              name="event-available"
              size={22}
              color={isPaidLeave ? COLORS.surface : COLORS.paidLeave}
            />
            <Text
              style={[
                styles.optionText,
                {
                  color: isPaidLeave ? COLORS.surface : COLORS.paidLeave,
                  fontFamily: fonts.semiBold,
                },
              ]}
            >
              {t.statuses.paid_leave}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onSelectStatus('holiday')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.optionBtn,
              {
                backgroundColor: isHoliday ? COLORS.holiday : COLORS.surface,
                borderColor: COLORS.holiday,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MaterialIcons
              name="event"
              size={22}
              color={isHoliday ? COLORS.surface : COLORS.holiday}
            />
            <Text
              style={[
                styles.optionText,
                {
                  color: isHoliday ? COLORS.surface : COLORS.holiday,
                  fontFamily: fonts.semiBold,
                },
              ]}
            >
              {t.statuses.holiday}
            </Text>
          </Pressable>

          {worker.status ? (
            <Pressable
              onPress={onClear}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.optionBtn,
                {
                  backgroundColor: COLORS.surface,
                  borderColor: COLORS.absent,
                  opacity: pressed ? 0.85 : 1,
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

          {onOpenDetail ? (
            <Pressable
              onPress={onOpenDetail}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.optionBtn,
                {
                  backgroundColor: COLORS.surface,
                  borderColor: COLORS.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialIcons name="menu-book" size={22} color={COLORS.primary} />
              <Text
                style={[
                  styles.optionText,
                  { color: COLORS.primary, fontFamily: fonts.semiBold },
                ]}
              >
                {t.today.viewRegister}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.cancelBtn,
              { opacity: pressed ? 0.75 : 1 },
            ]}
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
    gap: SPACING.sm,
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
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
    marginTop: SPACING.xs,
  },
  cancelText: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
  },
});
