import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateShort, formatRupees, getTodayKolkataLocal } from '../utils/format';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';

export function WorkersScreen({ navigation }) {
  const { token } = useAuth();
  const { t, fonts, language } = useLanguage();

  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [workers, setWorkers] = useState([]);
  const [search, setSearch] = useState('');
  const today = getTodayKolkataLocal();

  const loadWorkers = useCallback(
    async ({ silent = false, isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setError('');
      try {
        const res = await apiFetch('/api/workers', { token, language });
        hasLoadedRef.current = true;
        setWorkers(Array.isArray(res.workers) ? res.workers : []);
      } catch (err) {
        setError(err && err.message ? err.message : t.common.unexpectedError);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, language, t.common.unexpectedError]
  );

  useFocusEffect(
    useCallback(() => {
      loadWorkers({ silent: hasLoadedRef.current });
    }, [loadWorkers])
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q) ||
        (w.mobile && w.mobile.includes(q))
    );
  }, [workers, search]);

  const activeWorkers = useMemo(() => filtered.filter((w) => !w.leftDate), [filtered]);
  const leftWorkers = useMemo(() => filtered.filter((w) => Boolean(w.leftDate)), [filtered]);

  function renderWorkerRow(worker, index, isLeftSection = false) {
    const isDue = worker.nextSalaryDate && worker.nextSalaryDate <= today;
    let salaryDateText = t.workers.settledAll;
    if (worker.nextSalaryDate) {
      salaryDateText = formatTemplate(
        isDue ? t.workers.salaryDue : t.workers.nextSalary,
        { date: formatDateShort(worker.nextSalaryDate, { includeYear: true, language }) }
      );
    }

    return (
      <View
        key={worker.id}
        style={[
          styles.row,
          index > 0 && styles.rowBorder,
          isLeftSection && styles.leftRowBg,
        ]}
      >
        <Pressable
          onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
          accessibilityRole="button"
          accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
          style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.rowName, { fontFamily: fonts.bold }]}>{worker.name}</Text>
          <Text style={[styles.rowRole, { fontFamily: fonts.regular }]}>
            {worker.role} • {worker.category === 'house' ? t.common.house : t.common.business}
          </Text>
          <Text style={[styles.rowSalary, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workers.perMonth, { amount: formatRupees(worker.monthlySalary) })}
          </Text>
          <Text
            style={[
              styles.rowNextDate,
              {
                color: isDue ? COLORS.half : COLORS.secondaryInk,
                fontFamily: isDue ? fonts.semiBold : fonts.regular,
              },
            ]}
          >
            {salaryDateText}
          </Text>
          {worker.leftDate ? (
            <Text style={[styles.rowLeftDate, { fontFamily: fonts.medium }]}>
              {formatTemplate(t.workers.leftOn, {
                date: formatDateShort(worker.leftDate, { includeYear: true, language }),
              })}
            </Text>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('WorkerForm', { worker })}
          accessibilityRole="button"
          accessibilityLabel={`${t.common.edit} ${worker.name}`}
          style={({ pressed }) => [styles.editBtn, { opacity: pressed ? 0.75 : 1 }]}
        >
          <MaterialIcons name="edit" size={20} color={COLORS.primary} />
          <Text style={[styles.editBtnText, { fontFamily: fonts.semiBold }]}>
            {t.common.edit}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => loadWorkers({ isRefresh: true })}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { fontFamily: fonts.bold }]}>{t.workers.title}</Text>
      </View>

      <PrimaryButton
        label={t.workers.addWorker}
        onPress={() => navigation.navigate('WorkerForm')}
        icon="person-add"
        style={styles.addBtn}
      />

      {workers.length > 0 ? (
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={22} color={COLORS.secondaryInk} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.workers.searchPlaceholder}
            placeholderTextColor={COLORS.secondaryInk}
            style={[styles.searchInput, { fontFamily: fonts.regular }]}
          />
          {search.length > 0 ? (
            <Pressable
              onPress={() => setSearch('')}
              accessibilityRole="button"
              style={styles.clearBtn}
            >
              <MaterialIcons name="close" size={18} color={COLORS.primary} />
              <Text style={[styles.clearText, { fontFamily: fonts.semiBold }]}>
                {t.common.clear}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadWorkers()} />
      ) : workers.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={t.workers.emptyTitle}
          body={t.workers.emptyBody}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="search-off"
          title={t.workers.searchEmptyTitle}
          body={t.workers.searchEmptyBody}
          actionLabel={t.common.clear}
          onAction={() => setSearch('')}
        />
      ) : (
        <View>
          {activeWorkers.length > 0 ? (
            <View style={styles.listBox}>
              {activeWorkers.map((w, idx) => renderWorkerRow(w, idx, false))}
            </View>
          ) : leftWorkers.length > 0 ? (
            <View style={styles.listBox}>
              <Text style={[styles.rowRole, { padding: SPACING.md, fontFamily: fonts.regular }]}>
                {t.workers.noActiveNotice}
              </Text>
            </View>
          ) : null}

          {leftWorkers.length > 0 ? (
            <View style={styles.leftSection}>
              <Text style={[styles.sectionHeading, { fontFamily: fonts.semiBold }]}>
                {formatTemplate(t.workers.leftWorkersHeading, { count: leftWorkers.length })}
              </Text>
              <View style={styles.listBox}>
                {leftWorkers.map((w, idx) => renderWorkerRow(w, idx, true))}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
  },
  addBtn: {
    marginBottom: SPACING.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    minHeight: TOUCH.minTarget + 4,
    paddingHorizontal: SPACING.sm + 4,
    marginBottom: SPACING.md,
  },
  searchInput: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
    paddingVertical: SPACING.sm,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.xs,
  },
  clearText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  listBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  leftRowBg: {
    backgroundColor: COLORS.rowAlt,
  },
  rowMain: {
    flex: 1,
  },
  rowName: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  rowRole: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  rowSalary: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    marginTop: SPACING.xs,
  },
  rowNextDate: {
    fontSize: TYPE.label,
    marginTop: 2,
  },
  rowLeftDate: {
    fontSize: TYPE.label,
    color: COLORS.absent,
    marginTop: 2,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: RADIUS,
    backgroundColor: COLORS.surface,
  },
  editBtnText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  leftSection: {
    marginTop: SPACING.lg,
  },
  sectionHeading: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
});
