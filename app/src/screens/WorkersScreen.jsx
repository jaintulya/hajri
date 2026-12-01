import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateShort, formatRupees, getTodayKolkataLocal } from '../utils/format';
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { AvatarBadge, SegmentedTabs } from '../components/LedgerUI';

export function WorkersScreen({ navigation }) {
  const { t, fonts, language, type } = useLanguage();

  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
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
        const res = await apiFetch('/api/workers', {
          language,
          onSlowChange: setSlowRequest,
        });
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

  function renderWorkerRow(worker, index, isLeftSection = false) {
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
        style={[
          styles.rowWrap,
          index > 0 && styles.rowDivider,
          isLeftSection && styles.leftRowBg,
        ]}
      >
        <View style={styles.rowPressable}>
          <Pressable
            onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
            accessibilityRole="button"
            accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
            style={({ pressed }) => [{ opacity: pressed ? 0.72 : 1 }]}
          >
            <View style={styles.rowTop}>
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
                <Text style={[styles.rowRole, { fontFamily: fonts.regular, fontSize: type.caption }]} numberOfLines={1}>
                  {worker.role} •{' '}
                  {worker.category === 'house' ? t.common.house : t.common.business}
                </Text>
              </View>

              <View style={styles.salaryCol}>
                <Text style={[styles.salaryNum, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.body }]}>
                  {formatRupees(worker.monthlySalary)}
                </Text>
                <Text style={[styles.salarySub, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                  {t.workers.perMonthUnit}
                </Text>
              </View>
            </View>
          </Pressable>

          <View style={styles.rowFooter}>
            <Pressable
              onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
              accessibilityRole="button"
              accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
              style={({ pressed }) => [styles.badgesCol, { opacity: pressed ? 0.72 : 1 }]}
            >
              <View style={[styles.statusPill, { backgroundColor: badgeTheme.bg }]}>
                <MaterialIcons name={badgeTheme.icon} size={15} color={badgeTheme.color} />
                <Text style={[styles.statusPillText, { color: badgeTheme.color, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                  {salaryDateText}
                </Text>
              </View>

              {worker.leftDate ? (
                <View style={[styles.statusPill, { backgroundColor: COLORS.absentTint }]}>
                  <MaterialIcons name="person-off" size={15} color={COLORS.absent} />
                  <Text style={[styles.statusPillText, { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                    {formatTemplate(t.workers.leftOn, {
                      date: formatDateShort(worker.leftDate, { includeYear: true, language }),
                    })}
                  </Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('WorkerForm', { worker })}
              accessibilityRole="button"
              accessibilityLabel={`${t.common.edit} ${worker.name}`}
              style={({ pressed }) => [styles.editBtn, { opacity: pressed ? 0.65 : 1 }]}
            >
              <MaterialIcons name="edit" size={16} color={COLORS.primary} />
              <Text style={[styles.editBtnText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                {t.common.edit}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => loadWorkers({ isRefresh: true })}
    >
      <Text style={[styles.title, { fontFamily: fonts.bold, fontSize: type.heading }]}>
        {t.workers.title}
      </Text>

      <PrimaryButton
        label={t.workers.addWorker}
        onPress={() => navigation.navigate('WorkerForm')}
        icon="person-add"
        style={styles.addMainBtn}
      />

      {slowRequest && !loading ? (
        <View style={styles.bannerGap}>
          <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
        </View>
      ) : null}

      {/* Flat Payroll Summary Bar */}
      {workers.length > 0 ? (
        <View style={styles.overviewBox}>
          <View style={styles.overviewTop}>
            <View style={styles.overviewLeft}>
              <Text style={[styles.overviewLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                {t.workers.monthlyPayrollLabel}
              </Text>
              <Text style={[styles.overviewMoney, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.money }]}>
                {formatRupees(stats.totalPayroll)}
              </Text>
            </View>

            <View style={styles.overviewStatPill}>
              <MaterialIcons name="people" size={16} color={COLORS.primary} />
              <Text style={[styles.overviewStatText, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.caption }]}>
                {stats.activeCount} {t.workers.activeStaffLabel}
              </Text>
            </View>
          </View>

          {stats.dueCount > 0 ? (
            <Pressable
              onPress={() => setFilter((prev) => (prev === 'due' ? 'all' : 'due'))}
              accessibilityRole="button"
              style={({ pressed }) => [styles.dueBannerBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <MaterialIcons name="schedule" size={17} color={COLORS.half} />
              <Text style={[styles.dueBadgeText, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.label }]}>
                {formatTemplate(t.workers.dueNowBanner, { count: stats.dueCount })}
              </Text>
            </Pressable>
          ) : null}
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

          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={20} color={COLORS.secondaryInk} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t.workers.searchPlaceholder}
              placeholderTextColor={COLORS.mutedInk}
              style={[styles.searchInput, { fontFamily: fonts.regular, fontSize: type.body }]}
            />
            {search.length > 0 ? (
              <Pressable
                onPress={() => setSearch('')}
                accessibilityRole="button"
                accessibilityLabel={t.common.clear}
                style={styles.clearBtn}
              >
                <MaterialIcons name="close" size={17} color={COLORS.primary} />
                <Text style={[styles.clearText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                  {t.common.clear}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {/* List Content */}
      {loading ? (
        <LoadingState slow={slowRequest} />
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
            <View style={styles.registerBox}>
              {activeWorkers.map((w, idx) => renderWorkerRow(w, idx, false))}
            </View>
          ) : leftWorkers.length > 0 ? (
            <View style={styles.emptyInlineCard}>
              <Text style={[styles.rowRole, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                {t.workers.noActiveNotice}
              </Text>
            </View>
          ) : null}

          {leftWorkers.length > 0 ? (
            <View style={styles.leftSection}>
              <Text style={[styles.sectionHeading, { fontFamily: fonts.bold, fontSize: type.caption }]}>
                {formatTemplate(t.workers.leftWorkersHeading, { count: leftWorkers.length })}
              </Text>
              <View style={styles.registerBox}>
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
  title: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
    marginBottom: SPACING.sm,
  },
  addMainBtn: {
    marginBottom: SPACING.md,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  overviewBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  overviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  overviewLeft: {
    flex: 1,
    minWidth: 160,
  },
  overviewLabel: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  overviewMoney: {
    fontSize: TYPE.money,
    color: COLORS.primary,
    marginTop: 2,
  },
  overviewStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.xs + 2,
  },
  overviewStatText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  dueBannerBtn: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH.minTarget,
  },
  dueBadgeText: {
    fontSize: TYPE.label,
    color: COLORS.half,
  },
  filterTrack: {
    marginBottom: SPACING.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    minHeight: TOUCH.minTarget,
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
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
  },
  clearText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  registerBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  rowWrap: {
    backgroundColor: COLORS.surface,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  leftRowBg: {
    backgroundColor: COLORS.surfaceElevated,
  },
  rowPressable: {
    padding: SPACING.md,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  nameBlock: {
    flex: 1,
  },
  rowName: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  rowRole: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  salaryCol: {
    alignItems: 'flex-end',
  },
  salaryNum: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  salarySub: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexWrap: 'wrap',
  },
  badgesCol: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  statusPillText: {
    fontSize: TYPE.caption,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editBtnText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  emptyInlineCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  leftSection: {
    marginTop: SPACING.lg,
  },
  sectionHeading: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
});
