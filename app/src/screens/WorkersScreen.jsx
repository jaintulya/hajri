import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateShort, formatRupees, getTodayKolkataLocal } from '../utils/format';
import { COLORS, RADII, SHADOW, SPACING, TABULAR_NUMS, TYPE } from '../theme';
import { ScreenContainer } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { AvatarBadge, SegmentedTabs } from '../components/LedgerUI';

export function WorkersScreen({ navigation }) {
  const { t, fonts, language, type } = useLanguage();

  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [workers, setWorkers] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | due | house | business
  const today = getTodayKolkataLocal();

  const loadWorkers = useCallback(
    async ({ silent = false, isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setError('');
      try {
        const res = await apiFetch('/api/workers', { language });
        hasLoadedRef.current = true;
        setWorkers(Array.isArray(res.workers) ? res.workers : []);
      } catch (err) {
        setError(err && err.message ? err.message : t.common.unexpectedError);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [language, t.common.unexpectedError]
  );

  useFocusEffect(
    useCallback(() => {
      loadWorkers({ silent: hasLoadedRef.current });
    }, [loadWorkers])
  );

  const stats = useMemo(() => {
    const active = workers.filter((w) => !w.leftDate);
    const totalPayroll = active.reduce((sum, w) => sum + (Number(w.monthlySalary) || 0), 0);
    const dueCount = workers.filter(
      (w) => w.nextSalaryDate && w.nextSalaryDate <= today
    ).length;
    return {
      activeCount: active.length,
      totalPayroll,
      dueCount,
    };
  }, [workers, today]);

  const filtered = useMemo(() => {
    let list = workers;
    if (filter === 'due') {
      list = list.filter((w) => w.nextSalaryDate && w.nextSalaryDate <= today);
    } else if (filter === 'house' || filter === 'business') {
      list = list.filter((w) => w.category === filter);
    }

    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q) ||
        (w.mobile && w.mobile.includes(q))
    );
  }, [workers, filter, search, today]);

  const activeWorkers = useMemo(() => filtered.filter((w) => !w.leftDate), [filtered]);
  const leftWorkers = useMemo(() => filtered.filter((w) => Boolean(w.leftDate)), [filtered]);

  function renderWorkerCard(worker, isLeftSection = false) {
    const isDue = worker.nextSalaryDate && worker.nextSalaryDate <= today;
    let salaryDateText = t.workers.settledAll;
    let badgeTheme = { bg: COLORS.presentTint, color: COLORS.present, icon: 'check-circle' };

    if (worker.nextSalaryDate) {
      salaryDateText = formatTemplate(
        isDue ? t.workers.salaryDue : t.workers.nextSalary,
        { date: formatDateShort(worker.nextSalaryDate, { includeYear: true, language }) }
      );
      badgeTheme = isDue
        ? { bg: COLORS.halfTint, color: COLORS.half, icon: 'schedule' }
        : { bg: COLORS.rowAlt, color: COLORS.secondaryInk, icon: 'event' };
    }

    return (
      <View
        key={worker.id}
        style={[styles.card, SHADOW.card, isLeftSection && styles.leftCard]}
      >
        <Pressable
          onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
          accessibilityRole="button"
          accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
          style={({ pressed }) => [styles.cardMain, { opacity: pressed ? 0.72 : 1 }]}
        >
          <View style={styles.cardTopRow}>
            <AvatarBadge
              name={worker.name}
              category={worker.category}
              isLeft={isLeftSection}
              size={44}
            />

            <View style={styles.nameBlock}>
              <Text style={[styles.rowName, { fontFamily: fonts.bold, fontSize: type.body + 1 }]} numberOfLines={1}>
                {worker.name}
              </Text>
              <Text style={[styles.rowRole, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]} numberOfLines={1}>
                {worker.role} •{' '}
                {worker.category === 'house' ? t.common.house : t.common.business}
              </Text>
            </View>

            <View style={styles.salaryCol}>
              <Text style={[styles.salaryNum, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.body + 1 }]}>
                {formatRupees(worker.monthlySalary)}
              </Text>
              <Text style={[styles.salarySub, { fontFamily: fonts.regular, fontSize: Math.max(12, type.caption - 1) }]}>
                {t.workers.perMonthUnit}
              </Text>
            </View>

            <Pressable
              onPress={() => navigation.navigate('WorkerForm', { worker })}
              accessibilityRole="button"
              accessibilityLabel={`${t.common.edit} ${worker.name}`}
              hitSlop={6}
              style={({ pressed }) => [styles.editCircle, { opacity: pressed ? 0.65 : 1 }]}
            >
              <MaterialIcons name="edit" size={18} color={COLORS.primary} />
            </Pressable>
          </View>

          <View style={styles.cardFooter}>
            <View style={[styles.statusPill, { backgroundColor: badgeTheme.bg }]}>
              <MaterialIcons name={badgeTheme.icon} size={14} color={badgeTheme.color} />
              <Text style={[styles.statusPillText, { color: badgeTheme.color, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                {salaryDateText}
              </Text>
            </View>

            {worker.leftDate ? (
              <View style={[styles.statusPill, { backgroundColor: COLORS.absentTint }]}>
                <Text style={[styles.statusPillText, { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                  {formatTemplate(t.workers.leftOn, {
                    date: formatDateShort(worker.leftDate, { includeYear: true, language }),
                  })}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => loadWorkers({ isRefresh: true })}
    >
      {/* Top Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { fontFamily: fonts.bold, fontSize: Math.max(26, type.heading + 2) }]}>
          {t.workers.title}
        </Text>
        <Pressable
          onPress={() => navigation.navigate('WorkerForm')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addPillBtn, SHADOW.card, { opacity: pressed ? 0.85 : 1 }]}
        >
          <MaterialIcons name="person-add" size={18} color={COLORS.surface} />
          <Text style={[styles.addPillText, { fontFamily: fonts.bold, fontSize: type.label }]}>
            {t.workers.addWorker}
          </Text>
        </Pressable>
      </View>

      {/* Payroll Overview Card */}
      {workers.length > 0 ? (
        <View style={[styles.overviewCard, SHADOW.card]}>
          <View style={styles.overviewLeft}>
            <Text style={[styles.overviewLabel, { fontFamily: fonts.medium, fontSize: type.caption }]}>
              {t.workers.monthlyPayrollLabel}
            </Text>
            <Text style={[styles.overviewMoney, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.money - 4 }]}>
              {formatRupees(stats.totalPayroll)}
            </Text>
          </View>

          <View style={styles.overviewRight}>
            <View style={styles.overviewStatPill}>
              <Text style={[styles.overviewStatText, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                {stats.activeCount} {t.workers.activeStaffLabel}
              </Text>
            </View>
            {stats.dueCount > 0 ? (
              <Pressable
                onPress={() => setFilter((prev) => (prev === 'due' ? 'all' : 'due'))}
                style={({ pressed }) => [styles.dueBadge, { opacity: pressed ? 0.8 : 1 }]}
              >
                <MaterialIcons name="notifications-active" size={14} color={COLORS.half} />
                <Text style={[styles.dueBadgeText, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.caption }]}>
                  {formatTemplate(t.workers.dueNowBanner, { count: stats.dueCount })}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Filter & Search */}
      {workers.length > 0 ? (
        <>
          <SegmentedTabs
            value={filter}
            onChange={setFilter}
            style={styles.filterTrack}
            items={[
              { key: 'all', label: t.common.all },
              { key: 'due', label: formatTemplate(t.workers.dueFilter, { count: stats.dueCount }) },
              { key: 'house', label: t.common.house },
              { key: 'business', label: t.common.business },
            ]}
          />

          <View style={[styles.searchBox, SHADOW.card]}>
            <MaterialIcons name="search" size={20} color={COLORS.mutedInk} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t.workers.searchPlaceholder}
              placeholderTextColor={COLORS.mutedInk}
              style={[styles.searchInput, { fontFamily: fonts.regular, fontSize: type.body }]}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8} style={styles.clearBtn}>
                <MaterialIcons name="close" size={18} color={COLORS.primary} />
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {/* List Content */}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadWorkers()} />
      ) : workers.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={t.workers.emptyTitle}
          body={t.workers.emptyBody}
          actionLabel={t.workers.addWorker}
          onAction={() => navigation.navigate('WorkerForm')}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={filter === 'due' ? 'check-circle-outline' : 'search-off'}
          title={filter === 'due' && !search ? t.workers.dueEmptyTitle : t.workers.searchEmptyTitle}
          body={filter === 'due' && !search ? t.workers.dueEmptyBody : t.workers.searchEmptyBody}
          actionLabel={t.common.all}
          onAction={() => {
            setFilter('all');
            setSearch('');
          }}
        />
      ) : (
        <View>
          {activeWorkers.length > 0 ? (
            <View style={styles.cardsStack}>
              {activeWorkers.map((w) => renderWorkerCard(w, false))}
            </View>
          ) : leftWorkers.length > 0 ? (
            <View style={[styles.emptyInlineCard, SHADOW.card]}>
              <Text style={[styles.rowRole, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
                {t.workers.noActiveNotice}
              </Text>
            </View>
          ) : null}

          {leftWorkers.length > 0 ? (
            <View style={styles.leftSection}>
              <Text style={[styles.sectionHeading, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
                {formatTemplate(t.workers.leftWorkersHeading, { count: leftWorkers.length })}
              </Text>
              <View style={styles.cardsStack}>
                {leftWorkers.map((w) => renderWorkerCard(w, true))}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  title: {
    fontSize: 26,
    color: COLORS.ink,
  },
  addPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primary,
  },
  addPillText: {
    fontSize: TYPE.label,
    color: COLORS.surface,
  },
  overviewCard: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  overviewLeft: {
    flex: 1,
  },
  overviewLabel: {
    fontSize: TYPE.caption,
    color: 'rgba(255,255,255,0.78)',
  },
  overviewMoney: {
    fontSize: 28,
    color: COLORS.surface,
    marginTop: 2,
  },
  overviewRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  overviewStatPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  overviewStatText: {
    fontSize: TYPE.caption,
    color: COLORS.surface,
  },
  dueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.halfTint,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dueBadgeText: {
    fontSize: TYPE.caption,
    color: COLORS.half,
  },
  filterTrack: {
    marginBottom: SPACING.sm + 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    minHeight: 46,
    paddingHorizontal: SPACING.sm + 4,
    marginBottom: SPACING.md,
  },
  searchInput: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
    paddingVertical: SPACING.xs + 2,
  },
  clearBtn: {
    padding: 4,
  },
  cardsStack: {
    gap: SPACING.sm + 2,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
  },
  leftCard: {
    backgroundColor: COLORS.surfaceElevated,
    opacity: 0.9,
  },
  cardMain: {
    padding: SPACING.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  nameBlock: {
    flex: 1,
  },
  rowName: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  rowRole: {
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    marginTop: 1,
  },
  salaryCol: {
    alignItems: 'flex-end',
  },
  salaryNum: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  salarySub: {
    fontSize: 12,
    color: COLORS.mutedInk,
  },
  editCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.rowAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.sm + 2,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: TYPE.caption,
  },
  emptyInlineCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  leftSection: {
    marginTop: SPACING.lg,
  },
  sectionHeading: {
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
});
