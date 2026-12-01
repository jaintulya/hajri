import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatTemplate } from '../strings';
import { formatDateWithDay } from '../utils/format';
import { PrimaryButton } from './PrimaryButton';
import { AvatarBadge, SheetHeader } from './LedgerUI';

export function GiveHolidayModal({
  visible,
  date,
  workers,
  submitting,
  onClose,
  onConfirm,
}) {
  const { t, fonts, language, type } = useLanguage();
  const { showConfirm } = useConfirm();
  const eligible = workers.filter((w) => !w.isLocked);
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (visible) {
      setSelectedIds([]);
    }
  }, [visible, date]);

  function toggleWorker(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function selectAll() {
    setSelectedIds(eligible.map((w) => w.id));
  }

  function clearAll() {
    setSelectedIds([]);
  }

  function handleApply() {
    if (selectedIds.length === 0 || submitting) return;

    const alreadyMarkedCount = eligible.filter(
      (w) => selectedIds.includes(w.id) && w.status !== null
    ).length;

    if (alreadyMarkedCount > 0) {
      showConfirm({
        title: t.today.alreadyMarkedConfirmTitle,
        message: formatTemplate(t.today.alreadyMarkedConfirmBody, {
          count: alreadyMarkedCount,
          date: formatDateWithDay(date, { language }),
        }),
        buttons: [
          { text: t.common.cancel, style: 'cancel' },
          {
            text: t.today.keepExisting,
            onPress: () => onConfirm(selectedIds, false),
          },
          {
            text: t.today.replaceWithHoliday,
            onPress: () => onConfirm(selectedIds, true),
          },
        ],
      });
      return;
    }

    onConfirm(selectedIds, false);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <SheetHeader
            title={t.today.giveHolidayTitle}
            subtitle={formatTemplate(t.today.giveHolidaySubtitle, {
              date: formatDateWithDay(date, { language }),
            })}
            onClose={onClose}
          />

          <View style={styles.quickRow}>
            <Pressable onPress={selectAll} style={styles.quickBtn}>
              <MaterialIcons name="done-all" size={18} color={COLORS.primary} />
              <Text style={[styles.quickText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                {t.common.selectAll}
              </Text>
            </Pressable>
            <Pressable onPress={clearAll} style={styles.quickBtn}>
              <MaterialIcons name="clear" size={18} color={COLORS.secondaryInk} />
              <Text
                style={[
                  styles.quickText,
                  { color: COLORS.secondaryInk, fontFamily: fonts.semiBold, fontSize: type.label },
                ]}
              >
                {t.common.clearSelection}
              </Text>
            </Pressable>
          </View>

          <ScrollView style={styles.list}>
            {eligible.map((worker, index) => {
              const checked = selectedIds.includes(worker.id);
              const statusText = worker.status ? t.statuses[worker.status] : null;
              return (
                <Pressable
                  key={worker.id}
                  onPress={() => toggleWorker(worker.id)}
                  style={[styles.row, index > 0 && styles.rowBorder, checked && styles.rowChecked]}
                >
                  <AvatarBadge
                    name={worker.name}
                    category={worker.category}
                    status={worker.status}
                    size={38}
                  />
                  <View style={styles.rowBody}>
                    <Text style={[styles.rowName, { fontFamily: fonts.bold, fontSize: type.body }]}>
                      {worker.name}
                    </Text>
                    <Text style={[styles.rowMeta, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                      {worker.role}
                      {statusText
                        ? ` • ${formatTemplate(t.today.currentlyMarked, { status: statusText })}`
                        : ''}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={checked ? 'check-box' : 'check-box-outline-blank'}
                    size={24}
                    color={checked ? COLORS.primary : COLORS.mutedInk}
                  />
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.actions}>
            <PrimaryButton
              label={formatTemplate(t.today.applyHoliday, { count: selectedIds.length })}
              onPress={handleApply}
              disabled={selectedIds.length === 0}
              loading={submitting}
              icon="event"
            />
          </View>
        </View>
      </View>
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
    maxHeight: '86%',
  },
  quickRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceElevated,
  },
  quickText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  list: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    marginVertical: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    minHeight: TOUCH.mainButton,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  rowChecked: {
    backgroundColor: COLORS.primaryTint,
  },
  rowBody: {
    flex: 1,
  },
  rowName: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  rowMeta: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 1,
  },
  actions: {
    marginTop: SPACING.xs,
  },
});
