import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateWithDay } from '../utils/format';
import { PrimaryButton } from './PrimaryButton';

export function GiveHolidayModal({
  visible,
  date,
  workers,
  submitting,
  onClose,
  onConfirm,
}) {
  const { t, fonts, language } = useLanguage();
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
      Alert.alert(
        t.today.alreadyMarkedConfirmTitle,
        formatTemplate(t.today.alreadyMarkedConfirmBody, {
          count: alreadyMarkedCount,
          date: formatDateWithDay(date, { language }),
        }),
        [
          { text: t.common.cancel, style: 'cancel' },
          {
            text: t.today.keepExisting,
            onPress: () => onConfirm(selectedIds, false),
          },
          {
            text: t.today.replaceWithHoliday,
            onPress: () => onConfirm(selectedIds, true),
          },
        ]
      );
      return;
    }

    onConfirm(selectedIds, false);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={[styles.title, { fontFamily: fonts.bold }]}>
            {t.today.giveHolidayTitle}
          </Text>
          <Text style={[styles.subtitle, { fontFamily: fonts.regular }]}>
            {formatTemplate(t.today.giveHolidaySubtitle, {
              date: formatDateWithDay(date, { language }),
            })}
          </Text>

          <View style={styles.quickRow}>
            <Pressable onPress={selectAll} style={styles.quickBtn}>
              <MaterialIcons name="done-all" size={18} color={COLORS.primary} />
              <Text style={[styles.quickText, { fontFamily: fonts.semiBold }]}>
                {t.common.selectAll}
              </Text>
            </Pressable>
            <Pressable onPress={clearAll} style={styles.quickBtn}>
              <MaterialIcons name="clear" size={18} color={COLORS.secondaryInk} />
              <Text
                style={[
                  styles.quickText,
                  { color: COLORS.secondaryInk, fontFamily: fonts.semiBold },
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
                  style={[styles.row, index > 0 && styles.rowBorder]}
                >
                  <MaterialIcons
                    name={checked ? 'check-box' : 'check-box-outline-blank'}
                    size={24}
                    color={checked ? COLORS.primary : COLORS.secondaryInk}
                  />
                  <View style={styles.rowBody}>
                    <Text style={[styles.rowName, { fontFamily: fonts.bold }]}>
                      {worker.name}
                    </Text>
                    <Text style={[styles.rowMeta, { fontFamily: fonts.regular }]}>
                      {worker.role}
                      {statusText
                        ? ` • ${formatTemplate(t.today.currentlyMarked, { status: statusText })}`
                        : ''}
                    </Text>
                  </View>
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
            <PrimaryButton
              label={t.common.cancel}
              onPress={onClose}
              variant="outlined"
              disabled={submitting}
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
    backgroundColor: 'rgba(31, 36, 33, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    maxHeight: '85%',
  },
  title: {
    fontSize: TYPE.title,
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
  },
  quickRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    backgroundColor: COLORS.background,
  },
  quickText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  list: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    marginVertical: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: TOUCH.minTarget + 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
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
  },
  actions: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
