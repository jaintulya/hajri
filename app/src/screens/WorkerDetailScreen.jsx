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
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Line } from 'react-native-svg';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  formatRupees,
  formatWorkerCategory,
  getWorkerWeeklyOffDays,
  openPhoneCall,
  openWhatsAppChat,
} from '../utils/format';
import { buildSalarySlipText } from '../utils/salarySlip';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { InlineBanner } from '../components/ScreenContainer';
import { HeaderButton, PrimaryButton } from '../components/PrimaryButton';
import { BackArrowIcon, SlipShareIcon } from '../components/HajriIcons';
import { ErrorState, LoadingState } from '../components/StatusViews';
import { DayMarkModal } from '../components/DayMarkModal';
import { AddEntryModal } from '../components/AddEntryModal';
import { SettleLeftModal } from '../components/SettleLeftModal';
import { SlipPreviewModal } from '../components/SlipPreviewModal';

const STATUS_COLORS = {
  present: COLORS.present,
  half: COLORS.half,
  absent: COLORS.absent,
  paid_leave: COLORS.paidLeave,
  holiday: COLORS.holiday,
};

const STATUS_TINTS = {
  present: COLORS.presentTint,
  half: COLORS.halfTint,
  absent: COLORS.absentTint,
  paid_leave: COLORS.paidLeaveTint,
  holiday: COLORS.holidayTint,
};

function buildCalendarWeeks(days) {
  if (!Array.isArray(days) || days.length === 0) return [];
  const leadingBlanks = days[0].dayOfWeek;
  const cells = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push(null);
  }
  for (const day of days) {
    cells.push(day);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function DashedReceiptDivider({ width }) {
  const safeWidth = Math.max(180, width);
  return (
    <View style={styles.dashedDividerWrap}>
      <Svg width={safeWidth} height={2}>
        <Line
          x1={0}
          y1={1}
          x2={safeWidth}
          y2={1}
          stroke={COLORS.borderStrong}
          strokeWidth={2}
          strokeDasharray="6, 4"
        />
      </Svg>
    </View>
  );
}

export function WorkerDetailScreen({ navigation, route }) {
  const { workerId, initialCycleStart = null } = route.params;
  const { t, fonts, language, type } = useLanguage();
  const { showConfirm } = useConfirm();
  const { width: winWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const [cycleDate, setCycleDate] = useState(initialCycleStart);

  useEffect(() => {
    if (route.params?.initialCycleStart) {
      setCycleDate(route.params.initialCycleStart);
    }
  }, [route.params?.initialCycleStart]);
  const [cycleData, setCycleData] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const hasLoadedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  const [selectedDay, setSelectedDay] = useState(null);
  const [savingDay, setSavingDay] = useState(false);

  const [entryModalType, setEntryModalType] = useState(null);
  const [entrySubmitting, setEntrySubmitting] = useState(false);
  const [entryError, setEntryError] = useState('');

  const [settleLeftVisible, setSettleLeftVisible] = useState(false);
  const [settleLeftSubmitting, setSettleLeftSubmitting] = useState(false);
  const [settleLeftError, setSettleLeftError] = useState('');
  const [slipModalVisible, setSlipModalVisible] = useState(false);

  const [busyAction, setBusyAction] = useState(false);

  const sheetAnim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const didAnimateRef = useRef(false);

  useEffect(() => {
    if (!cycleData || didAnimateRef.current) return;
    didAnimateRef.current = true;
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
  }, [cycleData, reduceMotion, sheetAnim]);

  const loadData = useCallback(
    async (targetDate = cycleDate, { silent = false, isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setLoadError('');
      try {
        const cycleQuery = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
        const [cycleRes, settlementsRes] = await Promise.all([
          apiFetch(`/api/workers/${workerId}/cycle${cycleQuery}`, {
            language,
            onSlowChange: setSlowRequest,
          }),
          apiFetch(`/api/workers/${workerId}/settlements`, {
            language,
            onSlowChange: setSlowRequest,
          }),
        ]);
        hasLoadedRef.current = true;
        setCycleData(cycleRes);
        setSettlements(
          Array.isArray(settlementsRes.settlements) ? settlementsRes.settlements : []
        );
        if (!targetDate && cycleRes.cycle?.cycleStart) {
          setCycleDate(cycleRes.cycle.cycleStart);
        }
      } catch (err) {
        setLoadError(err && err.message ? err.message : t.common.unexpectedError);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workerId, cycleDate, language, t.common.unexpectedError]
  );

  useFocusEffect(
    useCallback(() => {
      loadData(cycleDate, { silent: hasLoadedRef.current });
    }, [cycleDate, loadData])
  );

  const weeks = useMemo(
    () => buildCalendarWeeks(cycleData ? cycleData.days : []),
    [cycleData]
  );

  const unmarkedFillTargets = useMemo(() => {
    if (!cycleData || cycleData.isPaid) return [];
    return (cycleData.days || []).filter(
      (d) => d.isEmployed && !d.isFuture && !d.status && !d.isWeeklyOff
    );
  }, [cycleData]);

  async function handleSaveDayStatus(date, status) {
    if (savingDay || busyAction) return;
    setSavingDay(true);
    setActionError('');
    try {
      await apiFetch('/api/attendance', {
        method: 'PUT',
        language,
        onSlowChange: setSlowRequest,
        body: { workerId, date, status },
      });
      setSelectedDay(null);
      await loadData(cycleData.cycle.cycleStart, { silent: true });
    } catch (err) {
      setSelectedDay(null);
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSavingDay(false);
    }
  }

  async function handleClearDayStatus(date) {
    if (savingDay || busyAction) return;
    setSavingDay(true);
    setActionError('');
    try {
      await apiFetch(
        `/api/attendance?workerId=${encodeURIComponent(workerId)}&date=${encodeURIComponent(date)}`,
        { method: 'DELETE', language, onSlowChange: setSlowRequest }
      );
      setSelectedDay(null);
      await loadData(cycleData.cycle.cycleStart, { silent: true });
    } catch (err) {
      setSelectedDay(null);
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSavingDay(false);
    }
  }

  async function handleFillUnmarkedPresent() {
    if (busyAction || !cycleData || cycleData.isPaid || unmarkedFillTargets.length === 0) return;
    setBusyAction(true);
    setActionError('');
    try {
      await Promise.all(
        unmarkedFillTargets.map((d) =>
          apiFetch('/api/attendance', {
            method: 'PUT',
            language,
            onSlowChange: setSlowRequest,
            body: { workerId, date: d.date, status: 'present' },
          })
        )
      );
      await loadData(cycleData.cycle.cycleStart, { silent: true });
    } catch (err) {
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleAddEntry({ type: entryType, amount, date, note }) {
    if (entrySubmitting) return;
    setEntrySubmitting(true);
    setEntryError('');
    try {
      await apiFetch(`/api/workers/${workerId}/entries`, {
        method: 'POST',
        language,
        onSlowChange: setSlowRequest,
        body: { type: entryType, amount, date, note },
      });
      setEntryModalType(null);
      await loadData(cycleData.cycle.cycleStart, { silent: true });
    } catch (err) {
      setEntryError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setEntrySubmitting(false);
    }
  }

  function confirmDeleteEntry(entry) {
    if (busyAction) return;
    const typeLabel =
      entry.type === 'advance' ? t.workerDetail.advanceRow : t.workerDetail.extraRow;
    showConfirm({
      title: t.workerDetail.deleteEntryTitle,
      message: formatTemplate(t.workerDetail.deleteEntryBody, {
        type: typeLabel,
        amount: formatRupees(entry.amount),
        date: formatDateShort(entry.date, { includeYear: true, language }),
      }),
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            setBusyAction(true);
            setActionError('');
            try {
              await apiFetch(`/api/entries/${entry.id}`, {
                method: 'DELETE',
                language,
                onSlowChange: setSlowRequest,
              });
              await loadData(cycleData.cycle.cycleStart, { silent: true });
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setBusyAction(false);
            }
          },
        },
      ],
    });
  }

  function buildCurrentSlip() {
    return buildSalarySlipText({
      worker: cycleData.worker,
      cycle: cycleData.cycle,
      summary: cycleData.summary,
      isPaid: cycleData.isPaid,
      settlement: cycleData.settlement,
      language,
    });
  }

  function handleShareSlip() {
    if (!cycleData) return;
    setSlipModalVisible(true);
  }

  async function handleWhatsAppSlip() {
    if (!cycleData || !cycleData.worker.mobile) return;
    try {
      const opened = await openWhatsAppChat(cycleData.worker.mobile, buildCurrentSlip());
      if (!opened) {
        setSlipModalVisible(true);
      }
    } catch {
      setSlipModalVisible(true);
    }
  }

  async function handleCallWorker() {
    if (!cycleData || !cycleData.worker.mobile) return;
    try {
      const opened = await openPhoneCall(cycleData.worker.mobile);
      if (!opened) {
        setActionError(t.workerForm.errors.mobileInvalid);
      }
    } catch {
      setActionError(t.common.unexpectedError);
    }
  }

  function handlePressMarkPaid() {
    if (!cycleData || !cycleData.canMarkPaid || busyAction) return;
    const { summary, worker, cycle } = cycleData;

    const proceedToPay = () => {
      navigation.navigate('MarkPaid', { worker, cycle, summary });
    };

    if (summary.unmarkedDays > 0) {
      showConfirm({
        title: formatTemplate(t.workerDetail.unmarkedWarnTitle, { count: summary.unmarkedDays }),
        message: formatTemplate(t.workerDetail.unmarkedWarnBody, { count: summary.unmarkedDays }),
        buttons: [
          { text: t.workerDetail.unmarkedWarnReview, style: 'cancel' },
          { text: t.workerDetail.unmarkedWarnContinue, onPress: proceedToPay },
        ],
      });
      return;
    }

    proceedToPay();
  }

  async function handleConfirmSettleLeft({ leftDate, payNow }) {
    if (settleLeftSubmitting) return;
    setSettleLeftSubmitting(true);
    setSettleLeftError('');
    setActionError('');
    try {
      await apiFetch(`/api/workers/${workerId}/left`, {
        method: 'POST',
        language,
        onSlowChange: setSlowRequest,
        body: { leftDate },
      });

      const freshRes = await apiFetch(
        `/api/workers/${workerId}/cycle?date=${encodeURIComponent(leftDate)}`,
        { language, onSlowChange: setSlowRequest }
      );
      setCycleDate(freshRes.cycle.cycleStart);
      setCycleData(freshRes);
      setSettleLeftVisible(false);

      if (payNow) {
        if (freshRes.canMarkPaid) {
          navigation.navigate('MarkPaid', {
            worker: freshRes.worker,
            cycle: freshRes.cycle,
            summary: freshRes.summary,
          });
        } else if (freshRes.worker?.nextSalaryDate) {
          await loadData(freshRes.worker.nextSalaryDate, { silent: true });
          setCycleDate(freshRes.worker.nextSalaryDate);
          if (freshRes.markPaidBlockedReason) {
            setActionError(freshRes.markPaidBlockedReason);
          }
        }
      } else {
        await loadData(freshRes.cycle.cycleStart, { silent: true });
      }
    } catch (err) {
      setSettleLeftError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSettleLeftSubmitting(false);
    }
  }

  function confirmReopenSettlement(settlementItem) {
    if (busyAction) return;
    const rangeText = `${formatDateShort(settlementItem.cycleStart, { language })} – ${formatDateShort(settlementItem.cycleEnd, { includeYear: true, language })}`;
    showConfirm({
      title: t.workerDetail.reopenTitle,
      message: formatTemplate(t.workerDetail.reopenBody, { range: rangeText }),
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.workerDetail.reopenConfirm,
          style: 'destructive',
          onPress: async () => {
            setBusyAction(true);
            setActionError('');
            try {
              await apiFetch(`/api/settlements/${settlementItem.id}`, {
                method: 'DELETE',
                language,
                onSlowChange: setSlowRequest,
              });
              await loadData(cycleData.cycle.cycleStart, { silent: true });
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setBusyAction(false);
            }
          },
        },
      ],
    });
  }

  function confirmRejoinWorker() {
    if (!cycleData || busyAction) return;
    const targetWorker = cycleData.worker;
    showConfirm({
      title: formatTemplate(t.workerForm.rejoinConfirmTitle, { name: targetWorker.name }),
      message: t.workerForm.rejoinConfirmBody,
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.workerForm.rejoinConfirmAction,
          onPress: async () => {
            setBusyAction(true);
            setActionError('');
            try {
              await apiFetch(`/api/workers/${workerId}/rejoin`, {
                method: 'POST',
                language,
                onSlowChange: setSlowRequest,
              });
              await loadData(cycleData.cycle.cycleStart, { silent: true });
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setBusyAction(false);
            }
          },
        },
      ],
    });
  }

  function confirmDeleteWorker() {
    if (!cycleData || busyAction) return;
    const targetWorker = cycleData.worker;
    showConfirm({
      title: t.workerForm.deleteWorkerTitle,
      message: formatTemplate(t.workerForm.deleteWorkerBody, { name: targetWorker.name }),
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            setBusyAction(true);
            setActionError('');
            try {
              await apiFetch(`/api/workers/${workerId}`, {
                method: 'DELETE',
                language,
                onSlowChange: setSlowRequest,
              });
              navigation.goBack();
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
              setBusyAction(false);
            }
          },
        },
      ],
    });
  }

  function renderFallbackHeader() {
    return (
      <View style={styles.fallbackHeader}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t.common.back}
          style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.78 : 1 }]}
        >
          <BackArrowIcon color={COLORS.textOnBlue} size={20} />
        </Pressable>
        <Text
          style={{
            fontFamily: fonts.extraBold,
            fontSize: type.workerName,
            lineHeight: getLineHeight(type.workerName, language),
            color: COLORS.textOnBlue,
            flex: 1,
          }}
        >
          {t.workerDetail.title}
        </Text>
      </View>
    );
  }

  if (loading && !cycleData) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {renderFallbackHeader()}
        <View style={styles.fallbackBody}>
          <LoadingState slow={slowRequest} />
        </View>
      </SafeAreaView>
    );
  }

  if (loadError && !cycleData) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {renderFallbackHeader()}
        <View style={styles.fallbackBody}>
          <ErrorState message={loadError} onRetry={() => loadData(cycleDate)} />
        </View>
      </SafeAreaView>
    );
  }

  if (!cycleData) return null;

  const {
    today,
    worker,
    cycle,
    entries,
    summary,
    isPaid,
    settlement,
    canMarkPaid,
    markPaidBlockedReason,
  } = cycleData;

  const cycleRangeText = `${formatDateShort(cycle.cycleStart, { language })} ${t.common.toWord} ${formatDateShort(cycle.cycleEnd, { includeYear: true, language })}`;

  const defaultEntryDate = (() => {
    const startBound = summary.employedStart || cycle.cycleStart;
    const endBound = summary.employedEnd || cycle.cycleEnd;
    if (today >= startBound && today <= endBound) return today;
    if (today > endBound) return endBound;
    return startBound;
  })();

  const isOwesState = !isPaid && summary.workerOwes > 0;
  let heroLabel = summary.isCycleEnded
    ? t.workerDetail.salaryToPay
    : t.workerDetail.expectedSalary;
  let heroAmount = summary.payable;
  let heroNumberColor = COLORS.marigold;
  let receiptTotalColor = COLORS.ink;
  let stateBadgeText = summary.isCycleEnded
    ? t.workerDetail.cycleStatusEnded
    : t.workerDetail.cycleStatusRunning;
  let stateBadgeBg = '#17396F';
  let stateBadgeTextColor = COLORS.textOnBlue;
  let stateBadgeBorder = COLORS.headerBtnBorder;

  if (isPaid && settlement) {
    heroLabel = t.workerDetail.paidLabel;
    heroAmount = settlement.payable;
    heroNumberColor = '#86EFAC';
    receiptTotalColor = COLORS.present;
    stateBadgeText = t.workerDetail.cycleStatusPaid;
    stateBadgeBg = COLORS.presentTint;
    stateBadgeTextColor = COLORS.present;
    stateBadgeBorder = COLORS.presentTint;
  } else if (isOwesState) {
    heroLabel = t.workerDetail.workerOwes;
    heroAmount = summary.workerOwes;
    heroNumberColor = '#FCA5A5';
    receiptTotalColor = COLORS.absent;
    stateBadgeText = t.workerDetail.workerOwes;
    stateBadgeBg = COLORS.absentTint;
    stateBadgeTextColor = COLORS.absent;
    stateBadgeBorder = COLORS.absentTint;
  }

  const heroMoneySize = winWidth < 375 ? 54 : type.moneyLarge;
  const subTitleSize = type.small;
  const workerTitleSize = type.workerName;

  const sheetAnimatedStyle = {
    opacity: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
    transform: [
      {
        translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
      },
    ],
  };

  const weeklyOffDays = getWorkerWeeklyOffDays(worker);
  const weeklyOffLabelText =
    weeklyOffDays.length === 1
      ? t.daysFull[weeklyOffDays[0]]
      : weeklyOffDays.map((d) => t.daysShort[d]).join(', ');

  const hasHeaderMeta =
    weeklyOffDays.length > 0 ||
    Boolean(worker.leftDate) ||
    Boolean(worker.mobile);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(cycle.cycleStart, { isRefresh: true })}
            tintColor={COLORS.marigold}
            colors={[COLORS.primary, COLORS.marigold]}
          />
        }
      >
        {/* Ink-Blue Salary Header */}
        <View style={styles.heroHeader}>
          <View style={styles.heroDeepRing} pointerEvents="none" />

          {/* Top Navigation Bar */}
          <View style={styles.topRow}>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                navigation.goBack();
              }}
              accessibilityRole="button"
              accessibilityLabel={t.common.back}
              style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.78 : 1 }]}
            >
              <BackArrowIcon color={COLORS.textOnBlue} size={20} />
            </Pressable>

            <View style={styles.topTitleCol}>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.extraBold,
                  fontSize: workerTitleSize,
                  lineHeight: getLineHeight(workerTitleSize, language),
                  color: COLORS.textOnBlue,
                }}
              >
                {worker.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.regular,
                  fontSize: subTitleSize,
                  lineHeight: getLineHeight(subTitleSize, language),
                  color: COLORS.textOnBlueMuted,
                }}
              >
                {worker.role} • {formatWorkerCategory(worker, t)}
              </Text>
            </View>

            <HeaderButton
              label={t.common.edit}
              accessibilityLabel={t.common.edit}
              onPress={() => navigation.navigate('WorkerForm', { worker })}
            />
          </View>

          {/* Optional Worker Info & Contact Actions */}
          {hasHeaderMeta ? (
            <View style={styles.headerMetaWrap}>
              {weeklyOffDays.length > 0 ? (
                <View style={styles.headerInfoChip}>
                  <MaterialIcons name="weekend" size={15} color={COLORS.textOnBlueMuted} />
                  <Text
                    style={{
                      fontFamily: fonts.semiBold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.textOnBlue,
                    }}
                  >
                    {formatTemplate(t.workers.weeklyOffValue, {
                      day: weeklyOffLabelText,
                    })}
                  </Text>
                </View>
              ) : null}

              {worker.leftDate ? (
                <View style={styles.headerLeftChip}>
                  <MaterialIcons name="person-off" size={15} color={COLORS.absent} />
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.absent,
                    }}
                  >
                    {formatTemplate(t.workers.leftOn, {
                      date: formatDateShort(worker.leftDate, { includeYear: true, language }),
                    })}
                  </Text>
                </View>
              ) : null}

              {worker.mobile ? (
                <>
                  <Pressable
                    onPress={handleCallWorker}
                    accessibilityRole="button"
                    accessibilityLabel={t.workerDetail.callWorker}
                    style={({ pressed }) => [
                      styles.headerActionChip,
                      { opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <MaterialIcons name="call" size={16} color={COLORS.marigold} />
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.textOnBlue,
                      }}
                    >
                      {t.workerDetail.callWorker}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleWhatsAppSlip}
                    accessibilityRole="button"
                    accessibilityLabel={t.workerDetail.whatsappWorker}
                    style={({ pressed }) => [
                      styles.headerActionChip,
                      { opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <MaterialIcons name="chat" size={16} color="#86EFAC" />
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.textOnBlue,
                      }}
                    >
                      {t.workerDetail.whatsappWorker}
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : null}

          {/* Cycle Switcher Row */}
          <View style={styles.cycleRow}>
            <Pressable
              onPress={() => {
                if (cycle.hasPreviousCycle) {
                  triggerLightHaptic();
                  setActionError('');
                  setCycleDate(cycle.previousCycleDate);
                }
              }}
              disabled={!cycle.hasPreviousCycle}
              accessibilityRole="button"
              accessibilityLabel={t.common.prev}
              style={({ pressed }) => [
                styles.cycleNavBtn,
                !cycle.hasPreviousCycle && styles.disabledNavBtn,
                { opacity: !cycle.hasPreviousCycle ? 0.42 : pressed ? 0.78 : 1 },
              ]}
            >
              <BackArrowIcon color={COLORS.textOnBlue} size={15} />
              <Text
                style={{
                  fontFamily: fonts.semiBold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.textOnBlue,
                }}
              >
                {t.common.prev}
              </Text>
            </Pressable>

            <View style={styles.cycleCenter}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={{
                  fontFamily: fonts.bold,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                  color: COLORS.textOnBlue,
                  textAlign: 'center',
                }}
              >
                {cycleRangeText}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.medium,
                    fontSize: type.micro,
                    lineHeight: getLineHeight(type.micro, language),
                    color: COLORS.textOnBlueMuted,
                    textAlign: 'center',
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.cycleDaysCount, { days: summary.cycleDays })}
              </Text>
            </View>

            <Pressable
              onPress={() => {
                if (cycle.hasNextCycle) {
                  triggerLightHaptic();
                  setActionError('');
                  setCycleDate(cycle.nextCycleDate);
                }
              }}
              disabled={!cycle.hasNextCycle}
              accessibilityRole="button"
              accessibilityLabel={t.common.next}
              style={({ pressed }) => [
                styles.cycleNavBtn,
                !cycle.hasNextCycle && styles.disabledNavBtn,
                { opacity: !cycle.hasNextCycle ? 0.42 : pressed ? 0.78 : 1 },
              ]}
            >
              <Text
                style={{
                  fontFamily: fonts.semiBold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.textOnBlue,
                }}
              >
                {t.common.next}
              </Text>
              <View style={styles.flipChevron}>
                <BackArrowIcon color={COLORS.textOnBlue} size={15} />
              </View>
            </Pressable>
          </View>

          {/* Giant Salary Hero Display */}
          <View style={styles.heroAmountBlock}>
            <View style={styles.heroLabelRow}>
              <Text
                style={{
                  fontFamily: fonts.semiBold,
                  fontSize: type.body - 1,
                  lineHeight: getLineHeight(type.body - 1, language),
                  color: COLORS.textOnBlueMuted,
                  flexShrink: 1,
                }}
              >
                {heroLabel}
              </Text>

              <View
                style={[
                  styles.statePill,
                  {
                    backgroundColor: stateBadgeBg,
                    borderColor: stateBadgeBorder,
                  },
                ]}
              >
                {isPaid ? (
                  <MaterialIcons name="check-circle" size={14} color={stateBadgeTextColor} />
                ) : isOwesState ? (
                  <MaterialIcons name="error-outline" size={14} color={stateBadgeTextColor} />
                ) : null}
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: type.micro,
                    lineHeight: getLineHeight(type.micro, language),
                    color: stateBadgeTextColor,
                  }}
                >
                  {stateBadgeText}
                </Text>
              </View>
            </View>

            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.62}
              style={[
                TABULAR_NUMS,
                {
                  fontFamily: fonts.extraBold,
                  fontSize: heroMoneySize,
                  lineHeight: Math.ceil(heroMoneySize * 1.05),
                  color: heroNumberColor,
                  letterSpacing: -2,
                  marginTop: 4,
                },
              ]}
            >
              {formatRupees(heroAmount)}
            </Text>

            {isPaid && settlement ? (
              <Text
                style={{
                  fontFamily: fonts.medium,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: '#DDF0E2',
                  marginTop: 4,
                }}
              >
                {formatTemplate(t.workerDetail.paidOnMethod, {
                  date: formatDateShort(settlement.paidOn, { includeYear: true, language }),
                  method: t.paymentMethods[settlement.method] || settlement.method,
                })}
              </Text>
            ) : !isPaid && summary.isCycleRunning ? (
              <View style={styles.runningHeroMeta}>
                <Text
                  style={{
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.textOnBlueMuted,
                  }}
                >
                  {t.workerDetail.runningNote}
                </Text>
                {summary.daysToDate > 0 ? (
                  <View style={styles.earnedTodayChip}>
                    <MaterialIcons name="today" size={15} color={COLORS.marigold} />
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontFamily: fonts.semiBold,
                          fontSize: type.small,
                          lineHeight: getLineHeight(type.small, language),
                          color: COLORS.textOnBlue,
                        },
                      ]}
                    >
                      {formatTemplate(t.workerDetail.earnedSoFar, {
                        days: summary.daysToDate,
                        amount: formatRupees(summary.earnedToDate),
                      })}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>

        {/* Body Content (Overlapping Receipt + Register + History) */}
        <Animated.View style={[styles.bodySheet, sheetAnimatedStyle]}>
          {/* Overlapping Receipt Card */}
          <View style={[styles.receiptCard, SHADOW.receipt]}>
            {slowRequest && !loading ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
              </View>
            ) : null}

            {actionError ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={actionError} />
              </View>
            ) : null}

            {summary.carryForwardAmount > 0 ? (
              <View style={styles.bannerGap}>
                <InlineBanner
                  tone="warning"
                  message={formatTemplate(t.workerDetail.carriedNote, {
                    amount: formatRupees(summary.carryForwardAmount),
                  })}
                />
              </View>
            ) : null}

            {summary.workerOwes > 0 ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={t.workerDetail.workerOwesNote} />
              </View>
            ) : null}

            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: type.body,
                lineHeight: getLineHeight(type.body, language),
                color: COLORS.ink,
                marginBottom: 8,
              }}
            >
              {t.workerDetail.workingHeading}
            </Text>

            <View style={styles.receiptRow}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.fullSalary, { days: summary.cycleDays })}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatRupees(summary.monthlySalary)}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.perDayRateRow, {
                  salary: formatRupees(summary.monthlySalary),
                  days: summary.cycleDays,
                })}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.perDayRateVal, {
                  rate: formatPerDayRate(summary.monthlySalary, summary.cycleDays),
                })}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {t.workerDetail.workedDaysRow}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.workedDaysVal, {
                  employed: summary.employedDays,
                  total: summary.cycleDays,
                })}
              </Text>
            </View>

            {summary.notEmployedDays > 0 ? (
              <View style={[styles.receiptRow, styles.receiptRowDivider]}>
                <Text
                  style={[
                    styles.receiptKey,
                    {
                      fontFamily: fonts.regular,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    },
                  ]}
                >
                  {t.workerDetail.daysNotEmployed}
                </Text>
                <Text
                  style={[
                    styles.receiptVal,
                    TABULAR_NUMS,
                    {
                      fontFamily: fonts.semiBold,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    },
                  ]}
                >
                  {formatTemplate(t.workerDetail.daysUnit, { count: summary.notEmployedDays })}
                </Text>
              </View>
            ) : null}

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.absentCount > 0 ? COLORS.absent : COLORS.secondaryInk,
                  },
                ]}
              >
                {t.workerDetail.absentDays}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.absentCount > 0 ? COLORS.absent : COLORS.ink,
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.daysUnit, { count: summary.absentCount })}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.halfCount > 0 ? COLORS.half : COLORS.secondaryInk,
                  },
                ]}
              >
                {t.workerDetail.halfDays}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.halfCount > 0 ? COLORS.half : COLORS.ink,
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.daysUnit, { count: summary.halfCount })}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: COLORS.ink,
                  },
                ]}
              >
                {formatTemplate(t.workerDetail.earnedPay, {
                  paid: summary.paidDays,
                  total: summary.cycleDays,
                })}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.bold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {formatRupees(summary.earnedSalary)}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.advancesTotal > 0 ? COLORS.absent : COLORS.secondaryInk,
                  },
                ]}
              >
                {t.workerDetail.advanceRow}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.bold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: COLORS.absent,
                  },
                ]}
              >
                -{formatRupees(summary.advancesTotal)}
              </Text>
            </View>

            <View style={[styles.receiptRow, styles.receiptRowDivider]}>
              <Text
                style={[
                  styles.receiptKey,
                  {
                    fontFamily: fonts.regular,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: summary.extrasTotal > 0 ? COLORS.present : COLORS.secondaryInk,
                  },
                ]}
              >
                {t.workerDetail.extraRow}
              </Text>
              <Text
                style={[
                  styles.receiptVal,
                  TABULAR_NUMS,
                  {
                    fontFamily: fonts.bold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: COLORS.present,
                  },
                ]}
              >
                +{formatRupees(summary.extrasTotal)}
              </Text>
            </View>

            <DashedReceiptDivider width={winWidth - 68} />

            <View style={styles.totalRow}>
              <Text
                style={{
                  fontFamily: fonts.extraBold,
                  fontSize: type.workerName,
                  lineHeight: getLineHeight(type.workerName, language),
                  color: COLORS.ink,
                  flex: 1,
                }}
              >
                {isOwesState ? t.workerDetail.workerOwes : t.workerDetail.totalRow}
              </Text>

              <View style={styles.doubleUnderlineWrap}>
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontFamily: fonts.extraBold,
                      fontSize: type.workerName,
                      lineHeight: getLineHeight(type.workerName, language),
                      color: receiptTotalColor,
                    },
                  ]}
                >
                  {formatRupees(heroAmount)}
                </Text>
                <View style={styles.doubleLinePrimary} />
                <View style={styles.doubleLineSecondary} />
              </View>
            </View>

            {!isPaid ? (
              <View style={styles.receiptActions}>
                <View style={styles.quickMoneyRow}>
                  <Pressable
                    onPress={() => {
                      triggerLightHaptic();
                      setEntryError('');
                      setEntryModalType('advance');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t.workerDetail.addAdvance}
                    style={({ pressed }) => [
                      styles.quickMoneyPill,
                      {
                        backgroundColor: COLORS.absentTint,
                        borderColor: COLORS.dangerBorder,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <MaterialIcons name="remove-circle-outline" size={18} color={COLORS.absent} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                      style={{
                        color: COLORS.absent,
                        fontFamily: fonts.bold,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                      }}
                    >
                      {t.workerDetail.addAdvance}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      triggerLightHaptic();
                      setEntryError('');
                      setEntryModalType('extra');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t.workerDetail.addExtra}
                    style={({ pressed }) => [
                      styles.quickMoneyPill,
                      {
                        backgroundColor: COLORS.presentTint,
                        borderColor: COLORS.present,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <MaterialIcons name="add-circle-outline" size={18} color={COLORS.present} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                      style={{
                        color: COLORS.present,
                        fontFamily: fonts.bold,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                      }}
                    >
                      {t.workerDetail.addExtra}
                    </Text>
                  </Pressable>
                </View>

                {!worker.leftDate ? (
                  <PrimaryButton
                    label={t.workerDetail.settleLeftButton}
                    onPress={() => {
                      setSettleLeftError('');
                      setSettleLeftVisible(true);
                    }}
                    variant="soft"
                    size="sm"
                    disabled={busyAction}
                    icon="person-off"
                  />
                ) : null}

                {!canMarkPaid && markPaidBlockedReason ? (
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.secondaryInk,
                      textAlign: 'center',
                      marginTop: 2,
                    }}
                  >
                    {markPaidBlockedReason}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Month Register Card */}
          <View style={[styles.sectionCard, SHADOW.card]}>
            <View style={styles.sectionHeaderRow}>
              <Text
                style={{
                  fontFamily: fonts.extraBold,
                  fontSize: type.workerName - 1,
                  lineHeight: getLineHeight(type.workerName - 1, language),
                  color: COLORS.ink,
                  flex: 1,
                }}
              >
                {t.workerDetail.calendarHeading}
              </Text>
              {weeklyOffDays.length > 0 ? (
                <Text
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: type.micro,
                    lineHeight: getLineHeight(type.micro, language),
                    color: COLORS.secondaryInk,
                  }}
                >
                  {formatTemplate(t.workers.weeklyOffValue, {
                    day: weeklyOffLabelText,
                  })}
                </Text>
              ) : null}
            </View>

            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 2,
                marginBottom: 12,
              }}
            >
              {isPaid ? t.workerDetail.calendarPaidLocked : t.workerDetail.calendarTapHint}
            </Text>

            {!isPaid && unmarkedFillTargets.length > 0 ? (
              <Pressable
                onPress={handleFillUnmarkedPresent}
                disabled={busyAction}
                accessibilityRole="button"
                accessibilityLabel={formatTemplate(t.workerDetail.markRestPresent, {
                  count: unmarkedFillTargets.length,
                })}
                style={({ pressed }) => [
                  styles.fillPresentBtn,
                  { opacity: busyAction ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <MaterialIcons name="done-all" size={18} color={COLORS.present} />
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                    color: COLORS.present,
                    flexShrink: 1,
                  }}
                >
                  {formatTemplate(t.workerDetail.markRestPresent, {
                    count: unmarkedFillTargets.length,
                  })}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.weekHeaderRow}>
              {t.daysShort.map((d) => (
                <View key={d} style={styles.weekHeaderCell}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: type.micro,
                      lineHeight: getLineHeight(type.micro, language),
                      color: COLORS.secondaryInk,
                    }}
                  >
                    {d}
                  </Text>
                </View>
              ))}
            </View>

            {weeks.map((week, wIdx) => (
              <View key={wIdx} style={styles.weekRow}>
                {week.map((day, cIdx) => {
                  if (!day) {
                    return <View key={`blank-${cIdx}`} style={styles.dayCellBlank} />;
                  }
                  const dayNum = Number(day.date.slice(8, 10));
                  const showMonth = dayNum === 1 || day.date === cycle.cycleStart;
                  const dateLabel = showMonth
                    ? formatDateShort(day.date, { language })
                    : String(dayNum);
                  const isAbsentSolid = day.isEmployed && day.status === 'absent';
                  const stamp = day.status ? t.statusStamps[day.status] : '·';
                  const statusColor = isAbsentSolid
                    ? COLORS.surface
                    : day.status
                      ? STATUS_COLORS[day.status]
                      : COLORS.secondaryInk;
                  const bg = !day.isEmployed
                    ? COLORS.holidayTint
                    : isAbsentSolid
                      ? COLORS.absent
                      : day.status
                        ? STATUS_TINTS[day.status]
                        : day.isWeeklyOff
                          ? COLORS.page
                          : COLORS.surfaceElevated;
                  const dateNumColor = isAbsentSolid
                    ? '#FBDAD4'
                    : day.isEmployed
                      ? COLORS.secondaryInk
                      : COLORS.secondaryInk;

                  return (
                    <Pressable
                      key={day.date}
                      disabled={!day.isEmployed}
                      onPress={() => {
                        if (isPaid) {
                          setActionError(t.workerDetail.calendarPaidLocked);
                          return;
                        }
                        triggerLightHaptic();
                        setActionError('');
                        setSelectedDay(day);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatDateShort(day.date, { language })} ${
                        day.status ? t.statuses[day.status] : ''
                      }`}
                      style={({ pressed }) => [
                        styles.dayCell,
                        {
                          backgroundColor: bg,
                          borderColor:
                            day.date === today
                              ? COLORS.primary
                              : isAbsentSolid
                                ? COLORS.absent
                                : day.status
                                  ? STATUS_COLORS[day.status]
                                  : COLORS.border,
                          borderWidth: day.date === today ? 2 : 1,
                          opacity: !day.isEmployed ? 0.45 : pressed ? 0.74 : 1,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.72}
                        style={[
                          TABULAR_NUMS,
                          {
                            fontFamily: fonts.medium,
                            fontSize: type.micro,
                            lineHeight: 14,
                            color: dateNumColor,
                          },
                        ]}
                      >
                        {dateLabel}
                      </Text>
                      <Text
                        style={{
                          fontFamily: day.status ? fonts.extraBold : fonts.regular,
                          fontSize: type.label,
                          lineHeight: 18,
                          color: statusColor,
                          marginTop: 1,
                        }}
                      >
                        {day.isEmployed ? stamp : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}

            {/* All Five Marks Legend */}
            <View style={styles.legendWrap}>
              {[
                { key: 'present', color: COLORS.present },
                { key: 'half', color: COLORS.half },
                { key: 'absent', color: COLORS.absent },
                { key: 'paid_leave', color: COLORS.paidLeave },
                { key: 'holiday', color: COLORS.holiday },
              ].map((item) => (
                <View key={item.key} style={styles.legendChip}>
                  <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.ink,
                    }}
                  >
                    {t.statusStamps[item.key]} {t.statuses[item.key]}
                  </Text>
                </View>
              ))}
            </View>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                color: COLORS.secondaryInk,
                marginTop: 6,
              }}
            >
              {t.workerDetail.weeklyOffLegend}
            </Text>
          </View>

          {/* Advances & Extras History Card */}
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.workerName - 1,
                lineHeight: getLineHeight(type.workerName - 1, language),
                color: COLORS.ink,
                marginBottom: 8,
              }}
            >
              {t.workerDetail.entriesHeading}
            </Text>

            {entries.length === 0 ? (
              <Text
                style={{
                  fontFamily: fonts.regular,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                  color: COLORS.secondaryInk,
                  paddingVertical: 4,
                }}
              >
                {t.workerDetail.noEntries}
              </Text>
            ) : (
              entries.map((entry, idx) => {
                const isAdvance = entry.type === 'advance';
                return (
                  <View
                    key={entry.id}
                    style={[styles.entryRow, idx > 0 && styles.receiptRowDivider]}
                  >
                    <View style={styles.entryMain}>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            color: isAdvance ? COLORS.absent : COLORS.present,
                            fontFamily: fonts.bold,
                            fontSize: type.body,
                            lineHeight: getLineHeight(type.body, language),
                          },
                        ]}
                      >
                        {isAdvance ? t.workerDetail.advanceRow : t.workerDetail.extraRow}:{' '}
                        {formatRupees(entry.amount)}
                      </Text>
                      <Text
                        style={{
                          fontFamily: fonts.regular,
                          fontSize: type.small,
                          lineHeight: getLineHeight(type.small, language),
                          color: COLORS.secondaryInk,
                          marginTop: 2,
                        }}
                      >
                        {formatDateShort(entry.date, { includeYear: true, language })}
                        {entry.note ? ` • ${entry.note}` : ''}
                      </Text>
                      {entry.carriedFrom ? (
                        <Text
                          style={{
                            fontFamily: fonts.semiBold,
                            fontSize: type.small,
                            lineHeight: getLineHeight(type.small, language),
                            color: COLORS.half,
                            marginTop: 2,
                          }}
                        >
                          {t.workerDetail.carriedFromBadge}
                        </Text>
                      ) : null}
                    </View>

                    {!isPaid && !entry.carriedFrom ? (
                      <Pressable
                        onPress={() => confirmDeleteEntry(entry)}
                        disabled={busyAction}
                        accessibilityRole="button"
                        accessibilityLabel={t.common.delete}
                        style={({ pressed }) => [
                          styles.smallDangerPill,
                          { opacity: busyAction ? 0.5 : pressed ? 0.78 : 1 },
                        ]}
                      >
                        <MaterialIcons name="delete-outline" size={18} color={COLORS.absent} />
                        <Text
                          style={{
                            fontFamily: fonts.semiBold,
                            fontSize: type.small,
                            lineHeight: getLineHeight(type.small, language),
                            color: COLORS.absent,
                          }}
                        >
                          {t.common.delete}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>

          {/* Past Payments Card */}
          <View style={[styles.sectionCard, SHADOW.card]}>
            <Text
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.workerName - 1,
                lineHeight: getLineHeight(type.workerName - 1, language),
                color: COLORS.ink,
                marginBottom: 8,
              }}
            >
              {t.workerDetail.pastPaymentsHeading}
            </Text>

            {settlements.length === 0 ? (
              <Text
                style={{
                  fontFamily: fonts.regular,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                  color: COLORS.secondaryInk,
                  paddingVertical: 4,
                }}
              >
                {t.workerDetail.noPastPayments}
              </Text>
            ) : (
              settlements.map((item, idx) => {
                const range = `${formatDateShort(item.cycleStart, { language })} – ${formatDateShort(item.cycleEnd, { includeYear: true, language })}`;
                const carryAmt = item.breakdown?.carryForwardAmount || 0;
                const owesAmt = item.breakdown?.workerOwes || 0;
                return (
                  <View
                    key={item.id}
                    style={[styles.settlementRow, idx > 0 && styles.receiptRowDivider]}
                  >
                    <View style={styles.settlementMain}>
                      <Text
                        style={{
                          fontFamily: fonts.bold,
                          fontSize: type.body,
                          lineHeight: getLineHeight(type.body, language),
                          color: COLORS.ink,
                        }}
                      >
                        {range}
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontFamily: fonts.bold,
                            fontSize: type.label,
                            lineHeight: getLineHeight(type.label, language),
                            color: COLORS.present,
                            marginTop: 2,
                          },
                        ]}
                      >
                        {formatRupees(item.payable)}
                        {carryAmt > 0
                          ? ` (${formatTemplate(t.workerDetail.carriedShort, {
                              amount: formatRupees(carryAmt),
                            })})`
                          : owesAmt > 0
                            ? ` (${t.workerDetail.workerOwes} ${formatRupees(owesAmt)})`
                            : ''}
                      </Text>
                      <Text
                        style={{
                          fontFamily: fonts.regular,
                          fontSize: type.small,
                          lineHeight: getLineHeight(type.small, language),
                          color: COLORS.secondaryInk,
                          marginTop: 2,
                        }}
                      >
                        {formatTemplate(t.workerDetail.paidOnMethod, {
                          date: formatDateShort(item.paidOn, { includeYear: true, language }),
                          method: t.paymentMethods[item.method] || item.method,
                        })}
                      </Text>
                    </View>

                    <View style={styles.settlementActions}>
                      <Pressable
                        onPress={() => setCycleDate(item.cycleStart)}
                        accessibilityRole="button"
                        accessibilityLabel={t.workerDetail.viewCycle}
                        style={({ pressed }) => [
                          styles.smallPrimaryBtn,
                          { opacity: pressed ? 0.78 : 1 },
                        ]}
                      >
                        <MaterialIcons name="visibility" size={17} color={COLORS.primary} />
                        <Text
                          style={{
                            fontFamily: fonts.semiBold,
                            fontSize: type.small,
                            lineHeight: getLineHeight(type.small, language),
                            color: COLORS.primary,
                          }}
                        >
                          {t.workerDetail.viewCycle}
                        </Text>
                      </Pressable>

                      {item.canReopen ? (
                        <Pressable
                          onPress={() => confirmReopenSettlement(item)}
                          disabled={busyAction}
                          accessibilityRole="button"
                          accessibilityLabel={t.workerDetail.reopen}
                          style={({ pressed }) => [
                            styles.smallDangerPill,
                            { opacity: busyAction ? 0.5 : pressed ? 0.78 : 1 },
                          ]}
                        >
                          <MaterialIcons name="lock-open" size={17} color={COLORS.absent} />
                          <Text
                            style={{
                              fontFamily: fonts.semiBold,
                              fontSize: type.small,
                              lineHeight: getLineHeight(type.small, language),
                              color: COLORS.absent,
                            }}
                          >
                            {t.workerDetail.reopen}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {worker.leftDate ? (
            <View style={[styles.sectionCard, SHADOW.card, styles.rejoinSectionCard]}>
              <Text
                style={{
                  fontFamily: fonts.extraBold,
                  fontSize: type.title,
                  lineHeight: getLineHeight(type.title, language),
                  color: COLORS.present,
                }}
              >
                {t.workerForm.rejoinTitle}
              </Text>
              <Text
                style={{
                  marginTop: 4,
                  fontFamily: fonts.regular,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.secondaryInk,
                }}
              >
                {t.workerForm.rejoinHelp}
              </Text>
              <PrimaryButton
                label={t.workerForm.rejoinButton}
                onPress={confirmRejoinWorker}
                disabled={busyAction}
                icon="person-add"
                style={styles.rejoinBtnGap}
              />
            </View>
          ) : null}

          <View style={[styles.sectionCard, SHADOW.card, styles.deleteSectionCard]}>
            <PrimaryButton
              label={t.workerDetail.deleteWorkerButton}
              onPress={confirmDeleteWorker}
              variant="danger"
              disabled={busyAction}
              icon="delete-outline"
            />
          </View>
        </Animated.View>
      </ScrollView>

      {/* Pinned Bottom Actions: Slip + Mark as paid */}
      <View
        style={[
          styles.pinnedFooter,
          { paddingBottom: Math.max(12, insets.bottom) },
        ]}
      >
        <PrimaryButton
          label={t.workerDetail.slipBtn}
          onPress={handleShareSlip}
          variant="outlined"
          icon={<SlipShareIcon color={COLORS.primary} size={20} />}
          style={styles.slipActionBtn}
        />

        {!isPaid ? (
          <PrimaryButton
            label={t.workerDetail.markAsPaid}
            onPress={handlePressMarkPaid}
            disabled={!canMarkPaid || busyAction}
            icon="check"
            style={styles.markPaidActionBtn}
          />
        ) : settlement?.canReopen ? (
          <PrimaryButton
            label={t.workerDetail.reopen}
            onPress={() => confirmReopenSettlement(settlement)}
            variant="danger"
            disabled={busyAction}
            icon="lock-open"
            style={styles.markPaidActionBtn}
          />
        ) : (
          <View style={styles.paidFooterBadge}>
            <MaterialIcons name="check-circle" size={20} color={COLORS.present} />
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: type.body,
                lineHeight: getLineHeight(type.body, language),
                color: COLORS.present,
              }}
            >
              {t.workerDetail.cycleStatusPaid}
            </Text>
          </View>
        )}
      </View>

      <DayMarkModal
        visible={Boolean(selectedDay)}
        day={selectedDay}
        saving={savingDay}
        onClose={() => {
          if (!savingDay) setSelectedDay(null);
        }}
        onSelect={handleSaveDayStatus}
        onClear={handleClearDayStatus}
      />

      <AddEntryModal
        visible={Boolean(entryModalType)}
        entryType={entryModalType || 'advance'}
        allowTypeSwitch
        subtitle={`${worker.name} • ${worker.role} (${formatWorkerCategory(worker, t)})`}
        defaultDate={defaultEntryDate}
        minDate={summary.employedStart || cycle.cycleStart}
        maxDate={summary.employedEnd || cycle.cycleEnd}
        submitting={entrySubmitting}
        serverError={entryError}
        onClose={() => setEntryModalType(null)}
        onSave={handleAddEntry}
      />

      <SettleLeftModal
        visible={settleLeftVisible}
        worker={worker}
        cycle={cycle}
        days={cycleData.days}
        today={today}
        submitting={settleLeftSubmitting}
        serverError={settleLeftError}
        onClose={() => setSettleLeftVisible(false)}
        onConfirm={handleConfirmSettleLeft}
      />

      <SlipPreviewModal
        visible={slipModalVisible}
        text={slipModalVisible ? buildCurrentSlip() : ''}
        worker={worker}
        cycle={cycle}
        summary={summary}
        isPaid={isPaid}
        settlement={settlement}
        onClose={() => setSlipModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  fallbackHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fallbackBody: {
    flex: 1,
    backgroundColor: COLORS.page,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    padding: 16,
  },
  scrollView: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  heroHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 46,
    position: 'relative',
    overflow: 'hidden',
  },
  heroDeepRing: {
    position: 'absolute',
    right: -70,
    top: 40,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 28,
    borderColor: COLORS.headerDeepRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: TOUCH.minTarget,
  },
  backBtn: {
    width: TOUCH.minTarget,
    height: TOUCH.minTarget,
    borderRadius: 14,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerMetaWrap: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  headerInfoChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerLeftChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.absentTint,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerActionChip: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cycleRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cycleNavBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  disabledNavBtn: {
    borderColor: COLORS.ringTrack,
  },
  flipChevron: {
    transform: [{ rotate: '180deg' }],
  },
  cycleCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  heroAmountBlock: {
    marginTop: 16,
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  runningHeroMeta: {
    marginTop: 6,
    gap: 8,
  },
  earnedTodayChip: {
    alignSelf: 'flex-start',
    borderRadius: RADII.pill,
    backgroundColor: COLORS.headerBtnBg,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bodySheet: {
    backgroundColor: COLORS.page,
  },
  receiptCard: {
    marginTop: -28,
    marginHorizontal: 16,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 16,
  },
  bannerGap: {
    marginBottom: 12,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
  },
  receiptRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#EAEEF7',
  },
  receiptKey: {
    flex: 1,
    color: COLORS.secondaryInk,
  },
  receiptVal: {
    color: COLORS.ink,
    textAlign: 'right',
  },
  dashedDividerWrap: {
    marginTop: 6,
    marginBottom: 8,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 4,
    paddingBottom: 4,
  },
  doubleUnderlineWrap: {
    alignItems: 'flex-end',
  },
  doubleLinePrimary: {
    width: '100%',
    height: 1.5,
    backgroundColor: COLORS.ink,
    marginTop: 2,
  },
  doubleLineSecondary: {
    width: '100%',
    height: 1.5,
    backgroundColor: COLORS.ink,
    marginTop: 2,
  },
  receiptActions: {
    marginTop: 14,
    gap: 10,
  },
  quickMoneyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickMoneyPill: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sectionCard: {
    marginTop: 14,
    marginHorizontal: 16,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fillPresentBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.presentTint,
    borderWidth: 1,
    borderColor: COLORS.present,
    paddingHorizontal: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 6,
  },
  weekHeaderCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 6,
  },
  dayCellBlank: {
    flex: 1,
    minHeight: TOUCH.minTarget,
  },
  dayCell: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  legendWrap: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  entryMain: {
    flex: 1,
    minWidth: 0,
  },
  smallDangerPill: {
    minHeight: TOUCH.minTarget,
    minWidth: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.absentTint,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  settlementRow: {
    paddingVertical: 12,
    gap: 10,
  },
  settlementMain: {
    minWidth: 0,
  },
  settlementActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  smallPrimaryBtn: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.outlineBorder,
    backgroundColor: COLORS.primaryTint,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pinnedFooter: {
    backgroundColor: COLORS.page,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  slipActionBtn: {
    minWidth: 112,
  },
  markPaidActionBtn: {
    flex: 1,
  },
  paidFooterBadge: {
    flex: 1,
    minHeight: TOUCH.mainButton,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.presentTint,
    borderWidth: 1.5,
    borderColor: COLORS.present,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rejoinSectionCard: {
    borderWidth: 1,
    borderColor: COLORS.present,
    backgroundColor: COLORS.presentTint,
  },
  rejoinBtnGap: {
    marginTop: 12,
  },
  deleteSectionCard: {
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
});
