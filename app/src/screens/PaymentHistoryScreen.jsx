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
} from '../utils/format';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { TallyLogoMark } from '../components/HajriIcons';
import { FilterPills } from '../components/PrimaryButton';
import { InlineBanner } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { AvatarBadge } from '../components/LedgerUI';

export function PaymentHistoryScreen({ navigation }) {
  const { t, fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();

  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [error, setError] = useState('');
  const [settlements, setSettlements] = useState([]);
  const [methodFilter, setMethodFilter] = useState('all'); // all | cash | upi | bank
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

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

  const loadHistory = useCallback(
    async ({ silent = false, isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setError('');
      try {
        const res = await apiFetch('/api/settlements', {
          language,
          onSlowChange: setSlowRequest,
        });
        hasLoadedRef.current = true;
        setSettlements(Array.isArray(res.settlements) ? res.settlements : []);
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
      loadHistory({ silent: hasLoadedRef.current });
    }, [loadHistory])
  );

  const filtered = useMemo(() => {
    let list = settlements;
    if (methodFilter !== 'all') {
      list = list.filter((item) => item.method === methodFilter);
    }
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => {
      const w = item.worker || {};
      return (
        String(w.name || '').toLowerCase().includes(q) ||
        String(w.role || '').toLowerCase().includes(q) ||
        String(w.customCategory || '').toLowerCase().includes(q)
      );
    });
  }, [settlements, methodFilter, search]);

  const totalPaidAmount = useMemo(
    () => filtered.reduce((sum, item) => sum + (Number(item.payable) || 0), 0),
    [filtered]
  );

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
      {/* Ink-Blue Hero Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <TallyLogoMark width={28} height={24} />
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.heading,
                lineHeight: getLineHeight(type.heading, language),
                color: COLORS.textOnBlue,
                flex: 1,
              }}
            >
              {t.paymentsHistory.title}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.totalLeft}>
            <Text
              style={{
                fontFamily: fonts.medium,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.textOnBlueMuted,
              }}
            >
              {t.paymentsHistory.totalPaidLabel}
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
              {formatRupees(totalPaidAmount)}
            </Text>
          </View>

          <View style={styles.countPill}>
            <MaterialIcons name="receipt-long" size={16} color={COLORS.textOnBlueMuted} />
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
              {formatTemplate(t.paymentsHistory.recordsCount, { count: filtered.length })}
            </Text>
          </View>
        </View>
      </View>

      {/* Pale-Blue Sheet */}
      <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadHistory({ isRefresh: true })}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          {slowRequest && !loading ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
            </View>
          ) : null}

          {settlements.length > 0 ? (
            <View style={styles.controlsGap}>
              <FilterPills
                value={methodFilter}
                onChange={setMethodFilter}
                items={[
                  { key: 'all', label: t.common.all },
                  { key: 'cash', label: t.paymentMethods.cash },
                  { key: 'upi', label: t.paymentMethods.upi },
                  { key: 'bank', label: t.paymentMethods.bank },
                ]}
              />

              <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
                <MaterialIcons name="search" size={20} color={COLORS.secondaryInk} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  placeholder={t.paymentsHistory.searchPlaceholder}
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
            <ErrorState message={error} onRetry={() => loadHistory()} />
          ) : settlements.length === 0 ? (
            <EmptyState
              icon="receipt-long"
              title={t.paymentsHistory.emptyTitle}
              body={t.paymentsHistory.emptyBody}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="filter-list"
              title={t.paymentsHistory.filterEmptyTitle}
              body={t.paymentsHistory.filterEmptyBody}
              actionLabel={t.common.all}
              onAction={() => {
                setMethodFilter('all');
                setSearch('');
              }}
            />
          ) : (
            <View style={styles.cardsColumn}>
              {filtered.map((item) => {
                const w = item.worker || {};
                const range = `${formatDateShort(item.cycleStart, { language })} ${t.common.toWord} ${formatDateShort(item.cycleEnd, { includeYear: true, language })}`;
                const carryAmt = item.breakdown?.carryForwardAmount || 0;
                const owesAmt = item.breakdown?.workerOwes || 0;
                const methodLabel = t.paymentMethods[item.method] || item.method;
                const categoryLabel = w.category ? formatWorkerCategory(w, t) : '';

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      triggerLightHaptic();
                      navigation.navigate('WorkerDetail', {
                        workerId: item.workerId,
                        initialCycleStart: item.cycleStart,
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${w.name || ''} ${formatRupees(item.payable)}`}
                    style={({ pressed }) => [
                      styles.card,
                      SHADOW.card,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <View style={styles.cardTop}>
                      <AvatarBadge
                        name={w.name || '?'}
                        category={w.category || 'house'}
                        size={48}
                      />

                      <View style={styles.workerInfo}>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: fonts.extraBold,
                            fontSize: type.workerName - 1,
                            lineHeight: getLineHeight(type.workerName - 1, language),
                            color: COLORS.ink,
                          }}
                        >
                          {w.name || '—'}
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
                          {w.role ? `${w.role}${categoryLabel ? ` • ${categoryLabel}` : ''}` : range}
                        </Text>
                      </View>

                      <View style={styles.amountCol}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontFamily: fonts.extraBold,
                              fontSize: type.workerName,
                              lineHeight: getLineHeight(type.workerName, language),
                              color: COLORS.present,
                            },
                          ]}
                        >
                          {formatRupees(item.payable)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardMetaRow}>
                      <View style={styles.badgesRow}>
                        <View style={styles.methodPill}>
                          <Text
                            style={{
                              fontFamily: fonts.bold,
                              fontSize: type.micro,
                              lineHeight: getLineHeight(type.micro, language),
                              color: COLORS.paidLeave,
                            }}
                          >
                            {methodLabel}
                          </Text>
                        </View>
                        <Text
                          style={{
                            fontFamily: fonts.medium,
                            fontSize: type.small,
                            lineHeight: getLineHeight(type.small, language),
                            color: COLORS.secondaryInk,
                          }}
                        >
                          {formatDateShort(item.paidOn, { includeYear: true, language })} • {range}
                        </Text>
                      </View>

                      <View style={styles.detailChip}>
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
                        <MaterialIcons name="chevron-right" size={18} color={COLORS.primary} />
                      </View>
                    </View>

                    {carryAmt > 0 ? (
                      <Text
                        style={{
                          marginTop: 6,
                          fontFamily: fonts.semiBold,
                          fontSize: type.small,
                          lineHeight: getLineHeight(type.small, language),
                          color: COLORS.half,
                        }}
                      >
                        {formatTemplate(t.workerDetail.carriedShort, {
                          amount: formatRupees(carryAmt),
                        })}
                      </Text>
                    ) : owesAmt > 0 ? (
                      <Text
                        style={{
                          marginTop: 6,
                          fontFamily: fonts.semiBold,
                          fontSize: type.small,
                          lineHeight: getLineHeight(type.small, language),
                          color: COLORS.absent,
                        }}
                      >
                        {t.workerDetail.workerOwes} {formatRupees(owesAmt)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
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
    minHeight: TOUCH.minTarget,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  statsRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  totalLeft: {
    flex: 1,
    minWidth: 160,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  workerInfo: {
    flex: 1,
    minWidth: 0,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  cardMetaRow: {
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
  badgesRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodPill: {
    backgroundColor: COLORS.paidLeaveTint,
    borderRadius: RADII.badge,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  detailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 36,
  },
});
