import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatWorkerCategory } from '../utils/format';
import { SheetHeader } from './LedgerUI';

export function MoreMarkModal({
  visible,
  worker,
  onClose,
  onSelectStatus,
  onClear,
  onOpenDetail,
  onAddMoney,
}) {
  const { t, fonts, type } = useLanguage();

  if (!worker) return null;

  const isPaidLeave = worker.status === 'paid_leave';
  const isHoliday = worker.status === 'holiday';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <SheetHeader
            title={formatTemplate(t.today.moreTitle, { name: worker.name })}
            subtitle={`${worker.role} • ${formatWorkerCategory(worker, t)}`}
            onClose={onClose}
          />

          <View style={styles.group}>
            <Pressable
              onPress={() => onSelectStatus('paid_leave')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.optionBtn,
                {
                  backgroundColor: isPaidLeave ? COLORS.paidLeave : COLORS.paidLeaveTint,
                  borderColor: isPaidLeave ? COLORS.paidLeave : '#C9D9EE',
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialIcons
                name="event-available"
                size={21}
                color={isPaidLeave ? COLORS.surface : COLORS.paidLeave}
              />
              <Text
                style={[
                  styles.optionText,
                  {
                    color: isPaidLeave ? COLORS.surface : COLORS.paidLeave,
                    fontFamily: fonts.semiBold,
                    fontSize: type.body,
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
                  backgroundColor: isHoliday ? COLORS.holiday : COLORS.holidayTint,
                  borderColor: isHoliday ? COLORS.holiday : '#CFD7DE',
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialIcons
                name="event"
                size={21}
                color={isHoliday ? COLORS.surface : COLORS.holiday}
              />
              <Text
                style={[
                  styles.optionText,
                  {
                    color: isHoliday ? COLORS.surface : COLORS.holiday,
                    fontFamily: fonts.semiBold,
                    fontSize: type.body,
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
                    backgroundColor: COLORS.absentTint,
                    borderColor: '#ECC2BF',
                    opacity: pressed ? 0.85 : 1,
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
          </View>

          <View style={styles.divider} />

          <View style={styles.group}>
            {onAddMoney ? (
              <Pressable
                onPress={onAddMoney}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.linkBtn,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <MaterialIcons name="currency-rupee" size={20} color={COLORS.half} />
                <Text style={[styles.optionText, { color: COLORS.ink, fontFamily: fonts.semiBold, fontSize: type.body }]}>
                  {t.today.addMoneyQuick}
                </Text>
                <MaterialIcons name="chevron-right" size={20} color={COLORS.mutedInk} />
              </Pressable>
            ) : null}

            {onOpenDetail ? (
              <Pressable
                onPress={onOpenDetail}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.linkBtn,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <MaterialIcons name="menu-book" size={20} color={COLORS.primary} />
                <Text style={[styles.optionText, { color: COLORS.primary, fontFamily: fonts.semiBold, fontSize: type.body }]}>
                  {t.today.viewRegister}
                </Text>
                <MaterialIcons name="chevron-right" size={20} color={COLORS.primary} />
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.md + 4,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.lg,
  },
  group: {
    gap: SPACING.sm,
  },
  optionBtn: {
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  optionText: {
    flex: 1,
    fontSize: TYPE.body,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  linkBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
