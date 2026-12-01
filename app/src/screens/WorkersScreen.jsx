import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatRupees,
  formatWorkerCategory,
  getTodayKolkataLocal,
} from '../utils/format';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { PlusIcon, TallyLogoMark } from '../components/HajriIcons';
import { FilterPills, HeaderButton, PrimaryButton } from '../components/PrimaryButton';
import { InlineBanner } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { AvatarBadge } from '../components/LedgerUI';

export function WorkersScreen({ navigation }) {
  const { t, fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();

  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [error, setError] = useState('');
  const [workers, setWorkers] = useState([]);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filter, setFilter] = useState('all'); // all | due | house | business | other
  const today = getTodayKolkataLocal();

  const sheetAnim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      sheetAnim.setValue(1);
      return;
    }
    Animated.timing(sheetAnim, {
      toValue: 1,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reduceMotion, sheetAnim]);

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
    const otherCount = workers.filter((w) => w.category === 'other').length;
    return {
      activeCount: active.length,
      totalPayroll,
      dueCount,
      otherCount,
    };
  }, [workers, today]);

  const filtered = useMemo(() => {
    let list = workers;
    if (filter === 'due') {
      list = list.filter((w) => w.nextSalaryDate && w.nextSalaryDate <= today);
    } else if (filter === 'house' || filter === 'business' || filter === 'other') {
      list = list.filter((w) => w.category === filter);
    }

    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q) ||
        (w.customCategory && w.customCategory.toLowerCase().includes(q)) ||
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
        : { bg: COLORS.inputBg, color: COLORS.secondaryInk, icon: 'event' };
    }

    return (
      <View
        key={worker.id}
        style={[
          styles.workerCard,
          SHADOW.card,
          isLeftSection && styles.leftCardTint,
        ]}
      >
        <Pressable
          onPress={() => {
            triggerLightHaptic();
            navigation.navigate('WorkerDetail', { workerId: worker.id });
          }}
          accessibilityRole="button"
          accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
          style={({ pressed }) => [styles.cardTopPress, { opacity: pressed ? 0.76 : 1 }]}
        >
          <AvatarBadge
            name={worker.name}
            category={worker.category}
            isLeft={isLeftSection}
            size={48}
          />

          <View style={styles.nameBlock}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.workerName - 1,
                lineHeight: getLineHeight(type.workerName - 1, language),
                color: COLORS.ink,
              }}
            >
              {worker.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 2,
              }}
            >
              {worker.role} • {formatWorkerCategory(worker, t)}
            </Text>
          </View>

          <View style={styles.salaryCol}>
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontFamily: fonts.extraBold,
                  fontSize: type.body,
                  lineHeight: getLineHeight(type.body, language),
                  color: COLORS.ink,
                },
              ]}
            >
              {formatRupees(worker.monthlySalary)}
            </Text>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.micro,
                lineHeight: getLineHeight(type.micro, language),
                color: COLORS.secondaryInk,
              }}
            >
              {t.workers.perMonthUnit}
            </Text>
          </View>
        </Pressable>

        <View style={styles.cardFooter}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              navigation.navigate('WorkerDetail', { workerId: worker.id });
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t.workers.openDetail} ${worker.name}`}
            style={({ pressed }) => [styles.badgesCol, { opacity: pressed ? 0.76 : 1 }]}
          >
            <View style={[styles.statusPill, { backgroundColor: badgeTheme.bg }]}>
              <MaterialIcons name={badgeTheme.icon} size={15} color={badgeTheme.color} />
              <Text
                style={{
                  color: badgeTheme.color,
                  fontFamily: fonts.semiBold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  flexShrink: 1,
                }}
              >
                {salaryDateText}
              </Text>
            </View>

            {worker.leftDate ? (
              <View style={[styles.statusPill, { backgroundColor: COLORS.absentTint }]}>
                <MaterialIcons name="person-off" size={15} color={COLORS.absent} />
                <Text
                  style={{
                    color: COLORS.absent,
                    fontFamily: fonts.bold,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                  }}
                >
                  {formatTemplate(t.workers.leftOn, {
                    date: formatDateShort(worker.leftDate, { includeYear: true, language }),
                  })}
                </Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => {
              triggerLightHaptic();
              navigation.navigate('WorkerDetail', { workerId: worker.id });
            }}
            accessibilityRole="button"
            accessibilityLabel={`${t.common.viewDetails} ${worker.name}`}
            style={({ pressed }) => [styles.editBtn, { opacity: pressed ? 0.72 : 1 }]}
          >
            <MaterialIcons name="visibility" size={16} color={COLORS.primary} />
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.primary,
              }}
            >
              {t.common.viewDetails}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const sheetAnimatedStyle = {
    opacity: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
    transform: [
      {
        translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
      },
    ],
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Deep Ink-Blue Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <TallyLogoMark width={28} height={24} />
            <Text
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.heading,
                lineHeight: getLineHeight(type.heading, language),
                color: COLORS.textOnBlue,
              }}
            >
              {t.workers.title}
            </Text>
          </View>

          <HeaderButton
            leftIcon={<PlusIcon color={COLORS.textOnBlue} size={16} />}
            label={t.today.addShort}
            accessibilityLabel={t.workers.addWorker}
            onPress={() => navigation.navigate('WorkerForm')}
          />
        </View>

        {workers.length > 0 ? (
          <View style={styles.statsRow}>
            <View style={styles.payrollLeft}>
              <Text
                style={{
                  fontFamily: fonts.medium,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.textOnBlueMuted,
                }}
              >
                {t.workers.monthlyPayrollLabel}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                style={[
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.extraBold,
                    fontSize: type.money,
                    lineHeight: Math.ceil(type.money * 1.12),
                    color: COLORS.marigold,
                    letterSpacing: -1,
                  },
                ]}
              >
                {formatRupees(stats.totalPayroll)}
              </Text>
            </View>

            <View style={styles.headerStatsRight}>
              <View style={styles.headerStatPill}>
                <MaterialIcons name="people" size={16} color={COLORS.textOnBlueMuted} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontFamily: fonts.bold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.textOnBlue,
                    },
                  ]}
                >
                  {stats.activeCount} {t.workers.activeStaffLabel}
                </Text>
              </View>

              {stats.dueCount > 0 ? (
                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    setFilter((prev) => (prev === 'due' ? 'all' : 'due'));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={formatTemplate(t.workers.dueNowBanner, {
                    count: stats.dueCount,
                  })}
                  style={({ pressed }) => [
                    styles.headerDuePill,
                    filter === 'due' && styles.headerDuePillActive,
                    { opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <MaterialIcons
                    name="schedule"
                    size={16}
                    color={filter === 'due' ? COLORS.ink : COLORS.marigold}
                  />
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontFamily: fonts.bold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: filter === 'due' ? COLORS.ink : COLORS.marigold,
                      },
                    ]}
                  >
                    {formatTemplate(t.workers.dueNowBanner, { count: stats.dueCount })}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>

      {/* Rising Pale-Blue Sheet */}
      <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadWorkers({ isRefresh: true })}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          <PrimaryButton
            label={t.workers.addWorker}
            onPress={() => navigation.navigate('WorkerForm')}
            icon="plus"
            style={styles.addMainBtn}
          />

          {slowRequest && !loading ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
            </View>
          ) : null}

          {workers.length > 0 ? (
            <View style={styles.controlsGap}>
              <FilterPills
                value={filter}
                onChange={setFilter}
                items={[
                  { key: 'all', label: t.common.all },
                  {
                    key: 'due',
                    label: formatTemplate(t.workers.dueFilter, { count: stats.dueCount }),
                  },
                  { key: 'house', label: t.common.house },
                  { key: 'business', label: t.common.business },
                  ...(stats.otherCount > 0 || filter === 'other'
                    ? [{ key: 'other', label: t.common.other }]
                    : []),
                ]}
              />

              <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
                <MaterialIcons name="search" size={20} color={COLORS.secondaryInk} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  placeholder={t.workers.searchPlaceholder}
                  placeholderTextColor={COLORS.placeholderInk}
                  style={[
                    styles.searchInput,
                    {
                      fontFamily: fonts.regular,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                    },
                  ]}
                />
                {search.length > 0 ? (
                  <Pressable
                    onPress={() => setSearch('')}
                    accessibilityRole="button"
                    accessibilityLabel={t.common.clear}
                    style={styles.clearBtn}
                  >
                    <MaterialIcons name="close" size={18} color={COLORS.primary} />
                    <Text
                      style={{
                        fontFamily: fonts.semiBold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.primary,
                      }}
                    >
                      {t.common.clear}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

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
              title={
                filter === 'due' && !search
                  ? t.workers.dueEmptyTitle
                  : t.workers.searchEmptyTitle
              }
              body={
                filter === 'due' && !search
                  ? t.workers.dueEmptyBody
                  : t.workers.searchEmptyBody
              }
              actionLabel={t.common.all}
              onAction={() => {
                setFilter('all');
                setSearch('');
              }}
            />
          ) : (
            <View style={styles.cardsColumn}>
              {activeWorkers.length > 0 ? (
                <View style={styles.cardsColumn}>
                  {activeWorkers.map((w) => renderWorkerCard(w, false))}
                </View>
              ) : leftWorkers.length > 0 ? (
                <View style={[styles.emptyInlineCard, SHADOW.card]}>
                  <Text
                    style={{
                      fontFamily: fonts.regular,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                      color: COLORS.secondaryInk,
                    }}
                  >
                    {t.workers.noActiveNotice}
                  </Text>
                </View>
              ) : null}

              {leftWorkers.length > 0 ? (
                <View style={styles.leftSection}>
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.secondaryInk,
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                      marginBottom: 8,
                    }}
                  >
                    {formatTemplate(t.workers.leftWorkersHeading, {
                      count: leftWorkers.length,
                    })}
                  </Text>
                  <View style={styles.cardsColumn}>
                    {leftWorkers.map((w) => renderWorkerCard(w, true))}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  blueHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  orbRing: {
    position: 'absolute',
    right: -66,
    top: -65,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 28,
    borderColor: COLORS.headerDeepRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH.minTarget,
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  statsRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  payrollLeft: {
    flex: 1,
    minWidth: 160,
  },
  headerStatsRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  headerStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
  },
  headerDuePill: {
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.marigoldEdge,
  },
  headerDuePillActive: {
    backgroundColor: COLORS.marigold,
    borderColor: COLORS.marigold,
  },
  sheetBody: {
    flex: 1,
    backgroundColor: COLORS.page,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
  },
  addMainBtn: {
    marginBottom: 12,
  },
  bannerGap: {
    marginBottom: 12,
  },
  controlsGap: {
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
  },
  searchBoxFocused: {
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: COLORS.ink,
    paddingVertical: 8,
  },
  clearBtn: {
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  cardsColumn: {
    gap: 10,
  },
  workerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 14,
  },
  leftCardTint: {
    backgroundColor: '#F6F8FC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTopPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: TOUCH.minTarget,
  },
  nameBlock: {
    flex: 1,
    minWidth: 0,
  },
  salaryCol: {
    alignItems: 'flex-end',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EAEEF7',
    flexWrap: 'wrap',
  },
  badgesCol: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    minHeight: TOUCH.minTarget,
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADII.badge,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  editBtn: {
    minHeight: TOUCH.minTarget,
    minWidth: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.outlineBorder,
  },
  emptyInlineCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 16,
  },
  leftSection: {
    marginTop: 12,
  },
});
