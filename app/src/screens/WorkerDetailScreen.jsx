import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import { formatDateShort, formatPerDayRate, formatRupees } from '../utils/format';
import { buildSalarySlipText } from '../utils/salarySlip';
import { confirmDeleteWorker } from '../utils/workerActions';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { ErrorState, LoadingState } from '../components/StatusViews';
import { DayMarkModal } from '../components/DayMarkModal';
import { AddEntryModal } from '../components/AddEntryModal';
import { SettleLeftModal } from '../components/SettleLeftModal';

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
  const { t, fonts, language } = useLanguage();

  const [cycleDate, setCycleDate] = useState(null);
  const [cycleData, setCycleData] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const hasLoadedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  const [busyAction, setBusyAction] = useState(false);

  const loadData = useCallback(
    async (targetDate = cycleDate, { silent = false, isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      setLoadError('');
      try {
        const cycleQuery = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
        const [cycleRes, settlementsRes] = await Promise.all([
          apiFetch(`/api/workers/${workerId}/cycle${cycleQuery}`, { language }),
          apiFetch(`/api/workers/${workerId}/settlements`, { language }),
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

  async function handleSaveDayStatus(date, status) {
    if (savingDay) return;
    setSavingDay(true);
    setActionError('');
    try {
      await apiFetch('/api/attendance', {
        method: 'PUT',
        language,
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
    if (savingDay) return;
    setSavingDay(true);
    setActionError('');
    try {
      await apiFetch(
        `/api/attendance?workerId=${encodeURIComponent(workerId)}&date=${encodeURIComponent(date)}`,
        { method: 'DELETE', language }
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

  async function handleAddEntry({ type, amount, date, note }) {
    if (entrySubmitting) return;
    setEntrySubmitting(true);
    setEntryError('');
    try {
      await apiFetch(`/api/workers/${workerId}/entries`, {
        method: 'POST',
        language,
        body: { type, amount, date, note },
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
    Alert.alert(
      t.workerDetail.deleteEntryTitle,
      formatTemplate(t.workerDetail.deleteEntryBody, {
        type: typeLabel,
        amount: formatRupees(entry.amount),
        date: formatDateShort(entry.date, { includeYear: true, language }),
      }),
      [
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
              });
              await loadData(cycleData.cycle.cycleStart, { silent: true });
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setBusyAction(false);
            }
          },
        },
      ]
    );
  }

  async function handleShareSlip() {
    if (!cycleData) return;
    try {
      const message = buildSalarySlipText({
        worker: cycleData.worker,
        cycle: cycleData.cycle,
        summary: cycleData.summary,
        isPaid: cycleData.isPaid,
        settlement: cycleData.settlement,
        language,
      });
      await Share.share({
        message,
        title: t.salarySlip.header,
      });
    } catch {
      setActionError(t.common.shareFailed);
    }
  }

  function handlePressMarkPaid() {
    if (!cycleData || !cycleData.canMarkPaid || busyAction) return;
    const { summary, worker, cycle } = cycleData;

    const proceedToPay = () => {
      navigation.navigate('MarkPaid', { worker, cycle, summary });
    };

    if (summary.unmarkedDays > 0) {
      Alert.alert(
        formatTemplate(t.workerDetail.unmarkedWarnTitle, { count: summary.unmarkedDays }),
        formatTemplate(t.workerDetail.unmarkedWarnBody, { count: summary.unmarkedDays }),
        [
          { text: t.workerDetail.unmarkedWarnReview, style: 'cancel' },
          { text: t.workerDetail.unmarkedWarnContinue, onPress: proceedToPay },
        ]
      );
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
        body: { leftDate },
      });

      const freshRes = await apiFetch(
        `/api/workers/${workerId}/cycle?date=${encodeURIComponent(leftDate)}`,
        { language }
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
    Alert.alert(
      t.workerDetail.reopenTitle,
      formatTemplate(t.workerDetail.reopenBody, { range: rangeText }),
      [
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
              });
              await loadData(cycleData.cycle.cycleStart, { silent: true });
            } catch (err) {
              setActionError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setBusyAction(false);
            }
          },
        },
      ]
    );
  }

  if (loading && !cycleData) {
    return (
      <ScreenContainer>
        <LoadingState />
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

  return (
    <ScreenContainer
      contentStyle={styles.screenPadding}
      refreshing={refreshing}
      onRefresh={() => loadData(cycle.cycleStart, { isRefresh: true })}
    >
      {/* Worker Header */}
      <View style={styles.workerHeaderCard}>
        <View style={styles.workerHeaderText}>
          <Text style={[styles.workerName, { fontFamily: fonts.bold }]}>{worker.name}</Text>
          <Text style={[styles.workerRole, { fontFamily: fonts.regular }]}>
            {worker.role} •{' '}
            {worker.category === 'house' ? t.common.house : t.common.business}
          </Text>
          {worker.weeklyOff !== null && worker.weeklyOff !== undefined ? (
            <Text style={[styles.workerSub, { fontFamily: fonts.regular }]}>
              {formatTemplate(t.workers.weeklyOffValue, {
                day: t.daysFull[worker.weeklyOff],
              })}
            </Text>
          ) : null}
          {worker.leftDate ? (
            <Text style={[styles.leftTag, { fontFamily: fonts.semiBold }]}>
              {formatTemplate(t.workers.leftOn, {
                date: formatDateShort(worker.leftDate, { includeYear: true, language }),
              })}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={() => navigation.navigate('WorkerForm', { worker })}
          accessibilityRole="button"
          style={styles.editBtn}
        >
          <MaterialIcons name="edit" size={20} color={COLORS.primary} />
          <Text style={[styles.editBtnText, { fontFamily: fonts.semiBold }]}>
            {t.common.edit}
          </Text>
        </Pressable>
      </View>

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
          <MaterialIcons name="chevron-left" size={22} color={COLORS.primary} />
          <Text style={[styles.cycleArrowText, { fontFamily: fonts.semiBold }]}>
            {t.common.prev}
          </Text>
        </Pressable>

        <View style={styles.cycleCenter}>
          <Text style={[styles.cycleRangeText, { fontFamily: fonts.bold }]}>
            {cycleRangeText}
          </Text>
          <Text
            style={[
              styles.cycleBadgeText,
              {
                color: isPaid
                  ? COLORS.present
                  : summary.isCycleEnded
                    ? COLORS.half
                    : COLORS.primary,
                fontFamily: fonts.semiBold,
              },
            ]}
          >
            {isPaid
              ? t.workerDetail.cycleStatusPaid
              : summary.isCycleEnded
                ? t.workerDetail.cycleStatusEnded
                : t.workerDetail.cycleStatusRunning}{' '}
            • {formatTemplate(t.workerDetail.cycleDaysCount, { days: summary.cycleDays })}
          </Text>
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
          <Text style={[styles.cycleArrowText, { fontFamily: fonts.semiBold }]}>
            {t.common.next}
          </Text>
          <MaterialIcons name="chevron-right" size={22} color={COLORS.primary} />
        </Pressable>
      </View>

      {/* Month Register Calendar */}
      <View style={styles.sectionBox}>
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold }]}>
          {t.workerDetail.calendarHeading}
        </Text>
        <Text style={[styles.sectionHint, { fontFamily: fonts.regular }]}>
          {isPaid ? t.workerDetail.calendarPaidLocked : t.workerDetail.calendarTapHint}
        </Text>

        <View style={styles.weekHeaderRow}>
          {t.daysShort.map((d) => (
            <View key={d} style={styles.weekHeaderCell}>
              <Text style={[styles.weekHeaderText, { fontFamily: fonts.semiBold }]}>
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
              const statusColor = day.status ? STATUS_COLORS[day.status] : COLORS.secondaryInk;
              const bg = !day.isEmployed
                ? '#EAE5D8'
                : day.status
                  ? STATUS_TINTS[day.status]
                  : day.isWeeklyOff
                    ? COLORS.rowAlt
                    : COLORS.surface;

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
                        day.date === today ? COLORS.primary : COLORS.border,
                      borderWidth: day.date === today ? 2 : 1,
                      opacity: !day.isEmployed ? 0.5 : pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[styles.dayDateText, { fontFamily: fonts.medium }]}
                  >
                    {dateLabel}
                  </Text>
                  <Text
                    style={[
                      styles.dayStampText,
                      {
                        color: statusColor,
                        fontFamily: day.status ? fonts.bold : fonts.regular,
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

        <Text style={[styles.legendText, { fontFamily: fonts.regular }]}>
          {t.workerDetail.legendText}
        </Text>
        <Text style={[styles.legendText, { fontFamily: fonts.regular }]}>
          {t.workerDetail.weeklyOffLegend}
        </Text>
      </View>

      {/* Big Salary Summary + Line-by-line Working */}
      <View style={styles.sectionBox}>
        <Text style={[styles.heroLabel, { fontFamily: fonts.semiBold }]}>{heroLabel}</Text>
        <Text style={[styles.heroMoney, { color: heroColor, fontFamily: fonts.bold }]}>
          {formatRupees(heroAmount)}
        </Text>

        {isPaid && settlement ? (
          <Text style={[styles.heroNote, { fontFamily: fonts.medium }]}>
            {formatTemplate(t.workerDetail.paidOnMethod, {
              date: formatDateShort(settlement.paidOn, { includeYear: true, language }),
              method: t.paymentMethods[settlement.method] || settlement.method,
            })}
          </Text>
        ) : !isPaid && summary.isCycleRunning ? (
          <Text style={[styles.heroNote, { fontFamily: fonts.regular }]}>
            {t.workerDetail.runningNote}
          </Text>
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

        <Text style={[styles.workingHeading, { fontFamily: fonts.bold }]}>
          {t.workerDetail.workingHeading}
        </Text>

        <View style={styles.workingRow}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {formatTemplate(t.workerDetail.fullSalary, { days: summary.cycleDays })}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatRupees(summary.monthlySalary)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {formatTemplate(t.workerDetail.perDayRateRow, {
              salary: formatRupees(summary.monthlySalary),
              days: summary.cycleDays,
            })}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workerDetail.perDayRateVal, {
              rate: formatPerDayRate(summary.monthlySalary, summary.cycleDays),
            })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.workedDaysRow}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workerDetail.workedDaysVal, {
              employed: summary.employedDays,
              total: summary.cycleDays,
            })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.daysNotEmployed}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workerDetail.daysUnit, { count: summary.notEmployedDays })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.absentDays}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workerDetail.daysUnit, { count: summary.absentCount })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.halfDays}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.workerDetail.daysUnit, { count: summary.halfCount })}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.medium }]}>
            {formatTemplate(t.workerDetail.earnedPay, {
              paid: summary.paidDays,
              total: summary.cycleDays,
            })}
          </Text>
          <Text style={[styles.workVal, { fontFamily: fonts.bold }]}>
            {formatRupees(summary.earnedSalary)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.advanceRow}
          </Text>
          <Text style={[styles.workVal, { color: COLORS.absent, fontFamily: fonts.semiBold }]}>
            -{formatRupees(summary.advancesTotal)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.rowBorder]}>
          <Text style={[styles.workKey, { fontFamily: fonts.regular }]}>
            {t.workerDetail.extraRow}
          </Text>
          <Text style={[styles.workVal, { color: COLORS.present, fontFamily: fonts.semiBold }]}>
            +{formatRupees(summary.extrasTotal)}
          </Text>
        </View>

        <View style={[styles.workingRow, styles.totalRowBorder]}>
          <Text style={[styles.totalKey, { fontFamily: fonts.bold }]}>
            {summary.workerOwes > 0 ? t.workerDetail.workerOwes : heroLabel}
          </Text>
          <Text style={[styles.totalVal, { color: heroColor, fontFamily: fonts.bold }]}>
            {formatRupees(heroAmount)}
          </Text>
        </View>

        {!isPaid ? (
          <View style={styles.actionStack}>
            <View style={styles.entryBtnsRow}>
              <PrimaryButton
                label={t.workerDetail.addAdvance}
                onPress={() => {
                  setEntryError('');
                  setEntryModalType('advance');
                }}
                variant="outlined"
                icon="remove-circle-outline"
                style={styles.halfBtn}
              />
              <PrimaryButton
                label={t.workerDetail.addExtra}
                onPress={() => {
                  setEntryError('');
                  setEntryModalType('extra');
                }}
                variant="outlined"
                icon="add-circle-outline"
                style={styles.halfBtn}
              />
            </View>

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
                variant="outlined"
                disabled={busyAction}
                icon="person-off"
              />
            ) : null}

            {!canMarkPaid && markPaidBlockedReason ? (
              <Text style={[styles.blockedHint, { fontFamily: fonts.regular }]}>
                {markPaidBlockedReason}
              </Text>
            ) : null}
          </View>
        ) : null}

        <PrimaryButton
          label={t.workerDetail.shareSlip}
          onPress={handleShareSlip}
          variant="outlined"
          icon="share"
          style={styles.shareBtn}
        />
      </View>

      {/* Entries in this cycle */}
      <View style={styles.sectionBox}>
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold }]}>
          {t.workerDetail.entriesHeading}
        </Text>

        {entries.length === 0 ? (
          <Text style={[styles.emptyInlineText, { fontFamily: fonts.regular }]}>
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
                      {
                        color: isAdvance ? COLORS.absent : COLORS.present,
                        fontFamily: fonts.bold,
                      },
                    ]}
                  >
                    {isAdvance ? t.workerDetail.advanceRow : t.workerDetail.extraRow}:{' '}
                    {formatRupees(entry.amount)}
                  </Text>
                  <Text style={[styles.entryMeta, { fontFamily: fonts.regular }]}>
                    {formatDateShort(entry.date, { includeYear: true, language })}
                    {entry.note ? ` • ${entry.note}` : ''}
                  </Text>
                  {entry.carriedFrom ? (
                    <Text style={[styles.carriedTag, { fontFamily: fonts.semiBold }]}>
                      {t.workerDetail.carriedFromBadge}
                    </Text>
                  ) : null}
                </View>

                {!isPaid && !entry.carriedFrom ? (
                  <Pressable
                    onPress={() => confirmDeleteEntry(entry)}
                    disabled={busyAction}
                    accessibilityRole="button"
                    style={styles.smallDangerBtn}
                  >
                    <MaterialIcons name="delete-outline" size={20} color={COLORS.absent} />
                    <Text style={[styles.smallDangerText, { fontFamily: fonts.semiBold }]}>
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
        <Text style={[styles.sectionTitle, { fontFamily: fonts.bold }]}>
          {t.workerDetail.pastPaymentsHeading}
        </Text>

        {settlements.length === 0 ? (
          <Text style={[styles.emptyInlineText, { fontFamily: fonts.regular }]}>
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
                  <Text style={[styles.settlementRange, { fontFamily: fonts.bold }]}>
                    {range}
                  </Text>
                  <Text style={[styles.settlementAmount, { fontFamily: fonts.semiBold }]}>
                    {formatRupees(item.payable)}
                    {carryAmt > 0
                      ? ` (${formatTemplate(t.workerDetail.carriedShort, { amount: formatRupees(carryAmt) })})`
                      : owesAmt > 0
                        ? ` (${t.workerDetail.workerOwes} ${formatRupees(owesAmt)})`
                        : ''}
                  </Text>
                  <Text style={[styles.settlementMeta, { fontFamily: fonts.regular }]}>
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
                    <MaterialIcons name="visibility" size={18} color={COLORS.primary} />
                    <Text style={[styles.smallPrimaryText, { fontFamily: fonts.semiBold }]}>
                      {t.workerDetail.viewCycle}
                    </Text>
                  </Pressable>

                  {item.canReopen ? (
                    <Pressable
                      onPress={() => confirmReopenSettlement(item)}
                      disabled={busyAction}
                      style={styles.smallDangerBtn}
                    >
                      <MaterialIcons name="lock-open" size={18} color={COLORS.absent} />
                      <Text style={[styles.smallDangerText, { fontFamily: fonts.semiBold }]}>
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

      <View style={styles.sectionBox}>
        <PrimaryButton
          label={t.workerDetail.deleteWorkerButton}
          onPress={() =>
            confirmDeleteWorker({
              worker,
              language,
              onStart: () => {
                setBusyAction(true);
                setActionError('');
              },
              onSuccess: () => navigation.goBack(),
              onError: (msg) => setActionError(msg),
              onFinally: () => setBusyAction(false),
            })
          }
          variant="danger"
          disabled={busyAction}
          icon="delete-forever"
        />
      </View>

      <DayMarkModal
        visible={Boolean(selectedDay)}
        day={selectedDay}
        saving={savingDay}
        onClose={() => setSelectedDay(null)}
        onSelect={handleSaveDayStatus}
        onClear={handleClearDayStatus}
      />

      <AddEntryModal
        visible={Boolean(entryModalType)}
        entryType={entryModalType || 'advance'}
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
        entries={entries}
        today={today}
        submitting={settleLeftSubmitting}
        serverError={settleLeftError}
        onClose={() => setSettleLeftVisible(false)}
        onConfirm={handleConfirmSettleLeft}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenPadding: {
    paddingHorizontal: 12,
  },
  gap: {
    marginBottom: SPACING.md,
  },
  workerHeaderCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  workerHeaderText: {
    flex: 1,
  },
  workerName: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
  },
  workerSub: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  leftTag: {
    fontSize: TYPE.label,
    color: COLORS.absent,
    marginTop: SPACING.xs,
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
  cycleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.xs,
    marginBottom: SPACING.md,
  },
  cycleArrowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.xs + 2,
  },
  cycleArrowText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  disabledOpacity: {
    opacity: 0.35,
  },
  cycleCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
  },
  cycleRangeText: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    textAlign: 'center',
  },
  cycleBadgeText: {
    fontSize: TYPE.label,
    textAlign: 'center',
  },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: TYPE.title,
    color: COLORS.ink,
  },
  sectionHint: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
    marginBottom: SPACING.sm,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: SPACING.xs,
  },
  weekHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  weekHeaderText: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  dayCellBlank: {
    flex: 1,
    minHeight: 52,
    margin: 1,
  },
  dayCell: {
    flex: 1,
    minHeight: 52,
    margin: 1,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  dayDateText: {
    fontSize: TYPE.label,
    color: COLORS.ink,
  },
  dayStampText: {
    fontSize: TYPE.body,
    marginTop: 1,
  },
  legendText: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
  },
  heroLabel: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroMoney: {
    fontSize: TYPE.money,
    marginTop: SPACING.xs,
  },
  heroNote: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
  },
  noteGap: {
    marginTop: SPACING.sm,
  },
  workingHeading: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  workingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalRowBorder: {
    borderTopWidth: 2,
    borderTopColor: COLORS.ink,
    marginTop: SPACING.xs,
    paddingTop: SPACING.sm + 2,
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
  entryBtnsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  halfBtn: {
    flex: 1,
  },
  shareBtn: {
    marginTop: SPACING.sm,
  },
  blockedHint: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    textAlign: 'center',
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
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  carriedTag: {
    fontSize: TYPE.label,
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
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
  },
  settlementActions: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  smallPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 2,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: RADIUS,
  },
  smallPrimaryText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  smallDangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 2,
    borderWidth: 1,
    borderColor: COLORS.absent,
    borderRadius: RADIUS,
  },
  smallDangerText: {
    fontSize: TYPE.label,
    color: COLORS.absent,
  },
});
