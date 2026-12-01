import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatTemplate } from '../strings';
import { formatDateShort, formatPerDayRate, formatRupees } from '../utils/format';
import { buildSalarySlipText } from '../utils/salarySlip';
import { COLORS, RADII, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { ErrorState, LoadingState } from '../components/StatusViews';
import { DayMarkModal } from '../components/DayMarkModal';
import { AddEntryModal } from '../components/AddEntryModal';
import { SettleLeftModal } from '../components/SettleLeftModal';
import { SlipPreviewModal } from '../components/SlipPreviewModal';
import { AvatarBadge } from '../components/LedgerUI';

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

export function WorkerDetailScreen({ navigation, route }) {
  const { workerId } = route.params;
  const { t, fonts, language, type } = useLanguage();
  const { showConfirm } = useConfirm();

  const [cycleDate, setCycleDate] = useState(null);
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

  async function handleShareSlip() {
    if (!cycleData) return;
    if (Platform.OS === 'web') {
      setSlipModalVisible(true);
      return;
    }
    try {
      await Share.share({
        message: buildCurrentSlip(),
        title: t.salarySlip.header,
      });
    } catch {
      setSlipModalVisible(true);
    }
  }

  async function handleWhatsAppSlip() {
    if (!cycleData || !cycleData.worker.mobile) return;
    const msg = encodeURIComponent(buildCurrentSlip());
    const url = `https://wa.me/91${cycleData.worker.mobile}?text=${msg}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await handleShareSlip();
      }
    } catch {
      await handleShareSlip();
    }
  }

  async function handleCallWorker() {
    if (!cycleData || !cycleData.worker.mobile) return;
    try {
      await Linking.openURL(`tel:${cycleData.worker.mobile}`);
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

  if (loading && !cycleData) {
    return (
      <ScreenContainer>
        <LoadingState slow={slowRequest} />
      </ScreenContainer>
    );
  }

  if (loadError && !cycleData) {
    return (
      <ScreenContainer>
        <ErrorState message={loadError} onRetry={() => loadData(cycleDate)} />
      </ScreenContainer>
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

  let heroLabel = summary.isCycleEnded
    ? t.workerDetail.salaryToPay
    : t.workerDetail.expectedSalary;
  let heroAmount = summary.payable;
  let heroColor = COLORS.ink;

  if (isPaid && settlement) {
    heroLabel = t.workerDetail.paidLabel;
    heroAmount = settlement.payable;
    heroColor = COLORS.present;
  } else if (summary.workerOwes > 0) {
    heroLabel = t.workerDetail.workerOwes;
    heroAmount = summary.workerOwes;
    heroColor = COLORS.absent;
  }

  const cycleStatusText = isPaid
    ? t.workerDetail.cycleStatusPaid
    : summary.isCycleEnded
      ? t.workerDetail.cycleStatusEnded
      : t.workerDetail.cycleStatusRunning;
  const cycleStatusColor = isPaid
    ? COLORS.present
    : summary.isCycleEnded
      ? COLORS.half
      : COLORS.primary;
  const cycleStatusBg = isPaid
    ? COLORS.presentTint
    : summary.isCycleEnded
      ? COLORS.halfTint
      : COLORS.primaryTint;

  return (
    <ScreenContainer
      contentStyle={styles.screenPadding}
      refreshing={refreshing}
      onRefresh={() => loadData(cycle.cycleStart, { isRefresh: true })}
    >
      {/* Profile Panel */}
      <View style={styles.sectionBox}>
        <View style={styles.profileTop}>
          <AvatarBadge
            name={worker.name}
            category={worker.category}
            isLeft={Boolean(worker.leftDate)}
            size={48}
          />
          <View style={styles.profileText}>
            <Text style={[styles.workerName, { fontFamily: fonts.bold, fontSize: Math.max(22, type.title + 2) }]}>
              {worker.name}
            </Text>
            <Text style={[styles.workerRole, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {worker.role} • {worker.category === 'house' ? t.common.house : t.common.business}
            </Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('WorkerForm', { worker })}
            accessibilityRole="button"
            accessibilityLabel={t.common.edit}
            style={({ pressed }) => [styles.editBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <MaterialIcons name="edit" size={17} color={COLORS.primary} />
            <Text style={[styles.editBtnText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
              {t.common.edit}
            </Text>
          </Pressable>
        </View>

        {worker.weeklyOff !== null && worker.weeklyOff !== undefined || worker.leftDate || worker.mobile ? (
          <View style={styles.profileFooter}>
            {worker.weeklyOff !== null && worker.weeklyOff !== undefined ? (
              <View style={styles.metaPill}>
                <MaterialIcons name="weekend" size={15} color={COLORS.secondaryInk} />
                <Text style={[styles.metaPillText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                  {formatTemplate(t.workers.weeklyOffValue, {
                    day: t.daysFull[worker.weeklyOff],
                  })}
                </Text>
              </View>
            ) : null}

            {worker.leftDate ? (
              <View style={[styles.metaPill, { backgroundColor: COLORS.absentTint }]}>
                <MaterialIcons name="person-off" size={15} color={COLORS.absent} />
                <Text style={[styles.metaPillText, { color: COLORS.absent, fontFamily: fonts.bold, fontSize: type.caption }]}>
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
                  style={({ pressed }) => [
                    styles.contactPill,
                    { backgroundColor: COLORS.primaryTint, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <MaterialIcons name="call" size={16} color={COLORS.primary} />
                  <Text style={[styles.contactPillText, { color: COLORS.primary, fontFamily: fonts.bold, fontSize: type.caption }]}>
                    {t.workerDetail.callWorker}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleWhatsAppSlip}
                  style={({ pressed }) => [
                    styles.contactPill,
                    { backgroundColor: COLORS.presentTint, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <MaterialIcons name="chat" size={16} color={COLORS.whatsapp} />
                  <Text style={[styles.contactPillText, { color: COLORS.whatsapp, fontFamily: fonts.bold, fontSize: type.caption }]}>
                    {t.workerDetail.whatsappWorker}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : null}
      </View>

      {slowRequest && !loading ? (
        <View style={styles.gap}>
          <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
        </View>
      ) : null}

      {actionError ? (
        <View style={styles.gap}>
          <InlineBanner tone="error" message={actionError} />
        </View>
      ) : null}

      {/* Cycle Switcher */}
      <View style={styles.cycleBar}>
        <Pressable
          onPress={() => {
            if (cycle.hasPreviousCycle) {
              setActionError('');
              setCycleDate(cycle.previousCycleDate);
            }
          }}
          disabled={!cycle.hasPreviousCycle}
          accessibilityRole="button"
          style={[styles.cycleArrowBtn, !cycle.hasPreviousCycle && styles.disabledOpacity]}
        >
          <MaterialIcons name="chevron-left" size={20} color={COLORS.primary} />
          <Text style={[styles.cycleArrowLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
            {t.common.prev}
          </Text>
        </Pressable>

        <View style={styles.cycleCenter}>
          <Text style={[styles.cycleRangeText, { fontFamily: fonts.bold, fontSize: type.body }]}>
            {cycleRangeText}
          </Text>
          <View style={[styles.cycleStatusPill, { backgroundColor: cycleStatusBg }]}>
            <Text style={[styles.cycleBadgeText, TABULAR_NUMS, { color: cycleStatusColor, fontFamily: fonts.bold, fontSize: type.caption }]}>
              {cycleStatusText} • {formatTemplate(t.workerDetail.cycleDaysCount, { days: summary.cycleDays })}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            if (cycle.hasNextCycle) {
              setActionError('');
              setCycleDate(cycle.nextCycleDate);
            }
          }}
          disabled={!cycle.hasNextCycle}
          accessibilityRole="button"
          style={[styles.cycleArrowBtn, !cycle.hasNextCycle && styles.disabledOpacity]}
        >
          <Text style={[styles.cycleArrowLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
            {t.common.next}
          </Text>
          <MaterialIcons name="chevron-right" size={20} color={COLORS.primary} />
        </Pressable>
      </View>

      {/* Financial Ledger Section */}
      <View style={styles.sectionBox}>
        <View style={styles.heroHeaderRow}>
          <Text style={[styles.heroLabel, { fontFamily: fonts.bold, fontSize: type.caption }]}>
            {heroLabel}
          </Text>
          <Pressable
            onPress={handleShareSlip}
            accessibilityRole="button"
            style={({ pressed }) => [styles.slipPillBtn, { opacity: pressed ? 0.75 : 1 }]}
          >
            <MaterialIcons name="share" size={16} color={COLORS.primary} />
            <Text style={[styles.slipPillText, { fontFamily: fonts.bold, fontSize: type.caption }]}>
              {t.workerDetail.slipBtn}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.heroMoney, TABULAR_NUMS, { color: heroColor, fontFamily: fonts.bold, fontSize: type.money }]}>
          {formatRupees(heroAmount)}
        </Text>

        {isPaid && settlement ? (
          <Text style={[styles.heroNote, { fontFamily: fonts.medium, fontSize: type.caption }]}>
            {formatTemplate(t.workerDetail.paidOnMethod, {
              date: formatDateShort(settlement.paidOn, { includeYear: true, language }),
              method: t.paymentMethods[settlement.method] || settlement.method,
            })}
          </Text>
        ) : !isPaid && summary.isCycleRunning ? (
          <View>
            <Text style={[styles.heroNote, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.workerDetail.runningNote}
            </Text>
            {summary.daysToDate > 0 ? (
              <View style={styles.earnedSoFarPill}>
                <MaterialIcons name="today" size={16} color={COLORS.primary} />
                <Text
                  style={[
                    styles.earnedSoFarText,
                    TABULAR_NUMS,
                    { fontFamily: fonts.bold, fontSize: type.caption },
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

        {summary.carryForwardAmount > 0 ? (
          <View style={styles.noteGap}>
            <InlineBanner
              tone="warning"
              message={formatTemplate(t.workerDetail.carriedNote, {
                amount: formatRupees(summary.carryForwardAmount),
              })}
            />
          </View>
        ) : null}

        {summary.workerOwes > 0 ? (
          <View style={styles.noteGap}>
            <InlineBanner tone="error" message={t.workerDetail.workerOwesNote} />
          </View>
        ) : null}

        {!isPaid ? (
          <View style={styles.quickMoneyRow}>
            <Pressable
              onPress={() => {
                setEntryError('');
                setEntryModalType('advance');
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.quickMoneyPill,
                { backgroundColor: COLORS.absentTint, borderColor: COLORS.absent, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <MaterialIcons name="remove-circle-outline" size={18} color={COLORS.absent} />
              <Text style={[styles.quickMoneyText, { color: COLORS.absent, fontFamily: fonts.bold, fontSize: type.label }]}>
                {t.workerDetail.addAdvance}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setEntryError('');
                setEntryModalType('extra');
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.quickMoneyPill,
                { backgroundColor: COLORS.presentTint, borderColor: COLORS.present, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <MaterialIcons name="add-circle-outline" size={18} color={COLORS.present} />
              <Text style={[styles.quickMoneyText, { color: COLORS.present, fontFamily: fonts.bold, fontSize: type.label }]}>
                {t.workerDetail.addExtra}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Line-by-line Salary Working */}
        <Text style={[styles.workingHeading, { fontFamily: fonts.bold, fontSize: type.title }]}>
          {t.workerDetail.workingHeading}
        </Text>

        <View style={styles.workingRow}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.fullSalary, { days: summary.cycleDays })}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatRupees(summary.monthlySalary)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.perDayRateRow, {
              salary: formatRupees(summary.monthlySalary),
              days: summary.cycleDays,
            })}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.perDayRateVal, {
              rate: formatPerDayRate(summary.monthlySalary, summary.cycleDays),
            })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.workedDaysRow}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.workedDaysVal, {
              employed: summary.employedDays,
              total: summary.cycleDays,
            })}
          </Text>
        </View>

        {summary.notEmployedDays > 0 ? (
          <View style={[styles.workingRow, styles.rowBorder]}>
            <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
              {t.workerDetail.daysNotEmployed}
            </Text>
            <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {formatTemplate(t.workerDetail.daysUnit, { count: summary.notEmployedDays })}
            </Text>
          </View>
        ) : null}

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.absentDays}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.daysUnit, { count: summary.absentCount })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.halfDays}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.daysUnit, { count: summary.halfCount })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.medium, fontSize: type.body }]}>
            {formatTemplate(t.workerDetail.earnedPay, {
              paid: summary.paidDays,
              total: summary.cycleDays,
            })}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.body }]}>
            {formatRupees(summary.earnedSalary)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.advanceRow}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.body }]}>
            -{formatRupees(summary.advancesTotal)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.extraRow}
          </Text>
          <Text style={[styles.workVal, TABULAR_NUMS, { color: COLORS.present, fontFamily: fonts.semiBold, fontSize: type.body }]}>
            +{formatRupees(summary.extrasTotal)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.totalRowBorder]}>
          <Text style={[styles.totalKey, { fontFamily: fonts.bold, fontSize: type.body + 1 }]}>
            {summary.workerOwes > 0 ? t.workerDetail.workerOwes : heroLabel}
          </Text>
          <Text style={[styles.totalVal, TABULAR_NUMS, { color: heroColor, fontFamily: fonts.bold, fontSize: type.title }]}>
            {formatRupees(heroAmount)}
          </Text>
        </View>

        {!isPaid ? (
          <View style={styles.actionStack}>
            <PrimaryButton
              label={t.workerDetail.markAsPaid}
              onPress={handlePressMarkPaid}
              disabled={!canMarkPaid || busyAction}
              icon="payments"
            />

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
              <Text style={[styles.blockedHint, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                {markPaidBlockedReason}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Month Register Calendar */}
      <View style={styles.sectionBox}>
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold, fontSize: type.title }]}>
          {t.workerDetail.calendarHeading}
        </Text>
        <Text style={[styles.sectionHint, { fontFamily: fonts.regular, fontSize: type.caption }]}>
          {isPaid ? t.workerDetail.calendarPaidLocked : t.workerDetail.calendarTapHint}
        </Text>

        {!isPaid && unmarkedFillTargets.length > 0 ? (
          <Pressable
            onPress={handleFillUnmarkedPresent}
            disabled={busyAction}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.fillPresentBtn,
              { opacity: busyAction ? 0.5 : pressed ? 0.8 : 1 },
            ]}
          >
            <MaterialIcons name="done-all" size={18} color={COLORS.present} />
            <Text style={[styles.fillPresentText, { fontFamily: fonts.bold, fontSize: type.label }]}>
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
                minimumFontScale={0.75}
                style={[styles.weekHeaderText, { fontFamily: fonts.bold, fontSize: type.caption }]}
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
              const dateLabel = showMonth ? formatDateShort(day.date, { language }) : String(dayNum);
              const stamp = day.status ? t.statusStamps[day.status] : '·';
              const statusColor = day.status ? STATUS_COLORS[day.status] : COLORS.mutedInk;
              const bg = !day.isEmployed
                ? '#ECE7DB'
                : day.status
                  ? STATUS_TINTS[day.status]
                  : day.isWeeklyOff
                    ? COLORS.rowAlt
                    : COLORS.surfaceElevated;

              return (
                <Pressable
                  key={day.date}
                  disabled={!day.isEmployed}
                  onPress={() => {
                    if (isPaid) {
                      setActionError(t.workerDetail.calendarPaidLocked);
                      return;
                    }
                    setActionError('');
                    setSelectedDay(day);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDateShort(day.date, { language })} ${day.status || ''}`}
                  style={({ pressed }) => [
                    styles.dayCell,
                    {
                      backgroundColor: bg,
                      borderColor:
                        day.date === today
                          ? COLORS.primary
                          : day.status
                            ? statusColor
                            : COLORS.border,
                      borderWidth: day.date === today ? 2 : 1,
                      opacity: !day.isEmployed ? 0.45 : pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[styles.dayDateText, TABULAR_NUMS, { fontFamily: fonts.medium, fontSize: type.caption }]}
                  >
                    {dateLabel}
                  </Text>
                  <Text
                    style={[
                      styles.dayStampText,
                      {
                        color: statusColor,
                        fontFamily: day.status ? fonts.bold : fonts.regular,
                        fontSize: type.body,
                      },
                    ]}
                  >
                    {day.isEmployed ? stamp : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}

        {/* Legend (symbol + text + swatch color) */}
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
              <Text style={[styles.legendItemText, { fontFamily: fonts.medium, fontSize: type.caption }]}>
                {t.statusStamps[item.key]} {t.statuses[item.key]}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[styles.legendSubText, { fontFamily: fonts.regular, fontSize: type.caption }]}>
          {t.workerDetail.weeklyOffLegend}
        </Text>
      </View>

      {/* Entries in this cycle */}
      <View style={styles.sectionBox}>
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold, fontSize: type.title }]}>
          {t.workerDetail.entriesHeading}
        </Text>

        {entries.length === 0 ? (
          <Text style={[styles.emptyInlineText, { fontFamily: fonts.regular, fontSize: type.body }]}>
            {t.workerDetail.noEntries}
          </Text>
        ) : (
          entries.map((entry, idx) => {
            const isAdvance = entry.type === 'advance';
            return (
              <View
                key={entry.id}
                style={[styles.entryRow, idx > 0 && styles.rowBorder]}
              >
                <View style={styles.entryMain}>
                  <Text
                    style={[
                      styles.entryAmount,
                      TABULAR_NUMS,
                      {
                        color: isAdvance ? COLORS.absent : COLORS.present,
                        fontFamily: fonts.bold,
                        fontSize: type.body,
                      },
                    ]}
                  >
                    {isAdvance ? t.workerDetail.advanceRow : t.workerDetail.extraRow}:{' '}
                    {formatRupees(entry.amount)}
                  </Text>
                  <Text style={[styles.entryMeta, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                    {formatDateShort(entry.date, { includeYear: true, language })}
                    {entry.note ? ` • ${entry.note}` : ''}
                  </Text>
                  {entry.carriedFrom ? (
                    <Text style={[styles.carriedTag, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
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
                    style={styles.smallDangerPill}
                  >
                    <MaterialIcons name="delete-outline" size={18} color={COLORS.absent} />
                    <Text style={[styles.smallDangerText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                      {t.common.delete}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })
        )}
      </View>

      {/* Past Payments */}
      <View style={styles.sectionBox}>
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold, fontSize: type.title }]}>
          {t.workerDetail.pastPaymentsHeading}
        </Text>

        {settlements.length === 0 ? (
          <Text style={[styles.emptyInlineText, { fontFamily: fonts.regular, fontSize: type.body }]}>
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
                style={[styles.settlementRow, idx > 0 && styles.rowBorder]}
              >
                <View style={styles.settlementMain}>
                  <Text style={[styles.settlementRange, { fontFamily: fonts.bold, fontSize: type.body }]}>
                    {range}
                  </Text>
                  <Text style={[styles.settlementAmount, TABULAR_NUMS, { fontFamily: fonts.bold, fontSize: type.body }]}>
                    {formatRupees(item.payable)}
                    {carryAmt > 0
                      ? ` (${formatTemplate(t.workerDetail.carriedShort, { amount: formatRupees(carryAmt) })})`
                      : owesAmt > 0
                        ? ` (${t.workerDetail.workerOwes} ${formatRupees(owesAmt)})`
                        : ''}
                  </Text>
                  <Text style={[styles.settlementMeta, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                    {formatTemplate(t.workerDetail.paidOnMethod, {
                      date: formatDateShort(item.paidOn, { includeYear: true, language }),
                      method: t.paymentMethods[item.method] || item.method,
                    })}
                  </Text>
                </View>

                <View style={styles.settlementActions}>
                  <Pressable
                    onPress={() => setCycleDate(item.cycleStart)}
                    style={styles.smallPrimaryBtn}
                  >
                    <MaterialIcons name="visibility" size={17} color={COLORS.primary} />
                    <Text style={[styles.smallPrimaryText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                      {t.workerDetail.viewCycle}
                    </Text>
                  </Pressable>

                  {item.canReopen ? (
                    <Pressable
                      onPress={() => confirmReopenSettlement(item)}
                      disabled={busyAction}
                      style={styles.smallDangerPill}
                    >
                      <MaterialIcons name="lock-open" size={17} color={COLORS.absent} />
                      <Text style={[styles.smallDangerText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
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
        subtitle={`${worker.name} • ${worker.role}`}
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
        workerMobile={worker.mobile}
        onClose={() => setSlipModalVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenPadding: {
    paddingHorizontal: SPACING.md,
  },
  gap: {
    marginBottom: SPACING.md,
  },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  profileText: {
    flex: 1,
  },
  workerName: {
    fontSize: 22,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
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
  profileFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.rowAlt,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
  },
  metaPillText: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  contactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.sm + 4,
  },
  contactPillText: {
    fontSize: TYPE.caption,
  },
  cycleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.xs,
    marginBottom: SPACING.md,
    gap: SPACING.xs,
  },
  cycleArrowBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  cycleArrowLabel: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  disabledOpacity: {
    opacity: 0.35,
  },
  cycleCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    gap: 4,
  },
  cycleRangeText: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    textAlign: 'center',
  },
  cycleStatusPill: {
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  cycleBadgeText: {
    fontSize: TYPE.caption,
    textAlign: 'center',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroLabel: {
    flexShrink: 1,
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  slipPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: TOUCH.minTarget,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 4,
  },
  slipPillText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  heroMoney: {
    fontSize: TYPE.money,
    marginTop: 2,
  },
  heroNote: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  earnedSoFarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primaryTint,
  },
  earnedSoFarText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  noteGap: {
    marginTop: SPACING.sm,
  },
  quickMoneyRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  quickMoneyPill: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  quickMoneyText: {
    fontSize: TYPE.label,
  },
  workingHeading: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginTop: SPACING.md + 4,
    marginBottom: SPACING.xs,
  },
  workingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm + 2,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalRowBorder: {
    borderTopWidth: 2,
    borderTopColor: COLORS.ink,
    marginTop: SPACING.xs,
    paddingTop: SPACING.sm + 4,
  },
  workKey: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    flexShrink: 1,
  },
  workVal: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  totalKey: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  totalVal: {
    fontSize: TYPE.title,
  },
  actionStack: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  blockedHint: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: TYPE.title,
    color: COLORS.ink,
  },
  sectionHint: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
    marginBottom: SPACING.sm,
  },
  fillPresentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.presentTint,
    borderWidth: 1,
    borderColor: COLORS.present,
    borderRadius: RADII.md,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  fillPresentText: {
    fontSize: TYPE.label,
    color: COLORS.present,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: SPACING.xs,
  },
  weekHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekHeaderText: {
    fontSize: TYPE.caption,
    color: COLORS.mutedInk,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  dayCellBlank: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    margin: 1.5,
  },
  dayCell: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    margin: 1.5,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  dayDateText: {
    fontSize: TYPE.caption,
    color: COLORS.ink,
  },
  dayStampText: {
    fontSize: TYPE.body,
    marginTop: 1,
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendItemText: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  legendSubText: {
    fontSize: TYPE.caption,
    color: COLORS.mutedInk,
    marginTop: 4,
  },
  emptyInlineText: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
    marginTop: SPACING.sm,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm + 2,
  },
  entryMain: {
    flex: 1,
  },
  entryAmount: {
    fontSize: TYPE.body,
  },
  entryMeta: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  carriedTag: {
    fontSize: TYPE.caption,
    color: COLORS.half,
    marginTop: 2,
  },
  settlementRow: {
    paddingVertical: SPACING.sm + 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  settlementMain: {
    flex: 1,
    minWidth: 180,
  },
  settlementRange: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  settlementAmount: {
    fontSize: TYPE.body,
    color: COLORS.present,
  },
  settlementMeta: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  settlementActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  smallPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.primaryTint,
  },
  smallPrimaryText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  smallDangerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#E8C5C2',
    backgroundColor: COLORS.absentTint,
  },
  smallDangerText: {
    fontSize: TYPE.caption,
    color: COLORS.absent,
  },
});
