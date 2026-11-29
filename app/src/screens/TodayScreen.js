import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  addDaysYMD,
  formatDateWithDay,
  getTodayKolkataLocal,
  pickerDateToYMD,
  ymdToPickerDate,
} from '../utils/format';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { InlineBanner, SlowServerBanner } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { MoreMarkModal } from '../components/MoreMarkModal';
import { GiveHolidayModal } from '../components/GiveHolidayModal';

function computeVisibleCounts(workers) {
  let marked = 0;
  let pending = 0;
  let weeklyOffUnmarked = 0;

  for (const w of workers) {
    if (w.status) {
      marked += 1;
    } else if (w.isWeeklyOff) {
      weeklyOffUnmarked += 1;
    } else {
      pending += 1;
    }
  }
  return { marked, pending, weeklyOffUnmarked };
}

export function TodayScreen({ navigation }) {
  const { token } = useAuth();
  const { t, fonts, language } = useLanguage();

  const [selectedDate, setSelectedDate] = useState(() => getTodayKolkataLocal());
  const [serverToday, setServerToday] = useState(() => getTodayKolkataLocal());
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [workers, setWorkers] = useState([]);
  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  const [filter, setFilter] = useState('all'); // all | house | business
  const [pendingWorkerIds, setPendingWorkerIds] = useState({});
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const [moreWorkerId, setMoreWorkerId] = useState(null);
  const [holidayModalVisible, setHolidayModalVisible] = useState(false);

  const [undoState, setUndoState] = useState(null);
  const undoTimerRef = useRef(null);

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const showUndo = useCallback(
    (nextUndo) => {
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
      setUndoState(nextUndo);
      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
        undoTimerRef.current = null;
      }, 6500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const fetchDay = useCallback(
    async (dateStr, { silent = false, isRefresh = false } = {}) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      setLoadError('');
      try {
        const res = await apiFetch(`/api/today?date=${encodeURIComponent(dateStr)}`, {
          token,
          language,
        });
        hasLoadedRef.current = true;
        setWorkers(Array.isArray(res.workers) ? res.workers : []);
        if (res.today) setServerToday(res.today);
        if (res.date) setSelectedDate(res.date);
      } catch (err) {
        setLoadError(err && err.message ? err.message : t.common.unexpectedError);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, language, t.common.unexpectedError]
  );

  useFocusEffect(
    useCallback(() => {
      fetchDay(selectedDate, { silent: hasLoadedRef.current });
    }, [selectedDate, fetchDay])
  );

  function changeDate(nextDate) {
    if (nextDate === selectedDate) return;
    clearUndo();
    setActionError('');
    hasLoadedRef.current = false;
    setSelectedDate(nextDate);
  }

  const isFuture = selectedDate > serverToday;

  const visibleWorkers = useMemo(() => {
    if (filter === 'all') return workers;
    return workers.filter((w) => w.category === filter);
  }, [workers, filter]);

  const counts = useMemo(() => computeVisibleCounts(visibleWorkers), [visibleWorkers]);

  const moreWorker = useMemo(
    () => workers.find((w) => w.id === moreWorkerId) || null,
    [workers, moreWorkerId]
  );

  async function applyMark(worker, nextStatus) {
    if (pendingWorkerIds[worker.id] || bulkSubmitting || worker.isLocked) return;
    if (isFuture && (nextStatus === 'present' || nextStatus === 'half' || nextStatus === 'absent')) {
      setActionError(t.today.futureNotice);
      return;
    }

    setActionError('');
    const prevStatus = worker.status;
    if (prevStatus === nextStatus) return;

    const prevWorkersSnapshot = workers;
    setPendingWorkerIds((prev) => ({ ...prev, [worker.id]: true }));

    // Instant optimistic update
    setWorkers((prev) =>
      prev.map((w) => (w.id === worker.id ? { ...w, status: nextStatus } : w))
    );

    const statusLabel = nextStatus ? t.statuses[nextStatus] : '';
    showUndo({
      label: nextStatus
        ? formatTemplate(t.today.undoMarked, { name: worker.name, status: statusLabel })
        : formatTemplate(t.today.undoCleared, { name: worker.name }),
      changes: [{ workerId: worker.id, previousStatus: prevStatus }],
      date: selectedDate,
    });

    try {
      if (nextStatus === null) {
        await apiFetch(
          `/api/attendance?workerId=${encodeURIComponent(worker.id)}&date=${encodeURIComponent(selectedDate)}`,
          { method: 'DELETE', token, language }
        );
      } else {
        await apiFetch('/api/attendance', {
          method: 'PUT',
          token,
          language,
          body: { workerId: worker.id, date: selectedDate, status: nextStatus },
        });
      }
    } catch (err) {
      // Roll back optimistic state on error
      setWorkers(prevWorkersSnapshot);
      clearUndo();
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setPendingWorkerIds((prev) => {
        const copy = { ...prev };
        delete copy[worker.id];
        return copy;
      });
    }
  }

  async function handleMarkRemainingPresent() {
    if (bulkSubmitting || isFuture) return;
    const eligibleToMark = visibleWorkers.filter(
      (w) => !w.status && !w.isWeeklyOff && !w.isLocked
    );
    if (eligibleToMark.length === 0) {
      setActionError(t.today.nothingPending);
      return;
    }

    setActionError('');
    setBulkSubmitting(true);
    const prevSnapshot = workers;
    const targetIds = eligibleToMark.map((w) => w.id);

    setWorkers((prev) =>
      prev.map((w) => (targetIds.includes(w.id) ? { ...w, status: 'present' } : w))
    );

    try {
      const res = await apiFetch('/api/attendance/bulk', {
        method: 'POST',
        token,
        language,
        body: {
          date: selectedDate,
          status: 'present',
          workerIds: targetIds,
          overwrite: false,
          skipWeeklyOff: true,
        },
      });
      if (res && Array.isArray(res.previous) && res.previous.length > 0) {
        showUndo({
          label: formatTemplate(t.today.undoBulk, {
            count: res.updatedCount,
            status: t.statuses.present,
          }),
          changes: res.previous,
          date: selectedDate,
        });
      }
    } catch (err) {
      setWorkers(prevSnapshot);
      clearUndo();
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setBulkSubmitting(false);
    }
  }

  async function handleApplyHoliday(selectedIds, overwrite) {
    if (bulkSubmitting || selectedIds.length === 0) return;

    setActionError('');
    setBulkSubmitting(true);
    const prevSnapshot = workers;

    setWorkers((prev) =>
      prev.map((w) => {
        if (!selectedIds.includes(w.id)) return w;
        if (!overwrite && w.status !== null) return w;
        return { ...w, status: 'holiday' };
      })
    );

    try {
      const res = await apiFetch('/api/attendance/bulk', {
        method: 'POST',
        token,
        language,
        body: {
          date: selectedDate,
          status: 'holiday',
          workerIds: selectedIds,
          overwrite,
        },
      });
      setHolidayModalVisible(false);
      if (res && Array.isArray(res.previous) && res.previous.length > 0) {
        showUndo({
          label: formatTemplate(t.today.undoBulk, {
            count: res.updatedCount,
            status: t.statuses.holiday,
          }),
          changes: res.previous,
          date: selectedDate,
        });
      }
    } catch (err) {
      setWorkers(prevSnapshot);
      clearUndo();
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setBulkSubmitting(false);
    }
  }

  async function handleUndo() {
    if (!undoState || bulkSubmitting) return;
    const { changes, date } = undoState;
    clearUndo();
    setActionError('');

    const prevSnapshot = workers;
    const changeMap = new Map(changes.map((c) => [c.workerId, c.previousStatus]));

    if (date === selectedDate) {
      setWorkers((prev) =>
        prev.map((w) => (changeMap.has(w.id) ? { ...w, status: changeMap.get(w.id) } : w))
      );
    }

    try {
      await Promise.all(
        changes.map(({ workerId, previousStatus }) => {
          if (previousStatus === null) {
            return apiFetch(
              `/api/attendance?workerId=${encodeURIComponent(workerId)}&date=${encodeURIComponent(date)}`,
              { method: 'DELETE', token, language }
            );
          }
          return apiFetch('/api/attendance', {
            method: 'PUT',
            token,
            language,
            body: { workerId, date, status: previousStatus },
          });
        })
      );
    } catch (err) {
      if (date === selectedDate) {
        setWorkers(prevSnapshot);
      }
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    }
  }

  function renderStatusButton(worker, statusKey, iconName, colorHex) {
    const selected = worker.status === statusKey;
    const disabledByFuture = isFuture;
    const disabled =
      worker.isLocked || disabledByFuture || Boolean(pendingWorkerIds[worker.id]) || bulkSubmitting;

    return (
      <Pressable
        key={statusKey}
        onPress={() => applyMark(worker, statusKey)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${worker.name} ${t.statuses[statusKey]}`}
        accessibilityState={{ selected, disabled }}
        style={({ pressed }) => [
          styles.statusBtn,
          {
            backgroundColor: selected ? colorHex : COLORS.surface,
            borderColor: disabledByFuture || worker.isLocked ? COLORS.border : colorHex,
            opacity: disabled && !selected ? 0.45 : pressed ? 0.82 : 1,
          },
        ]}
      >
        <MaterialIcons
          name={iconName}
          size={20}
          color={selected ? COLORS.surface : disabledByFuture || worker.isLocked ? COLORS.secondaryInk : colorHex}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[
            styles.statusBtnText,
            {
              color: selected
                ? COLORS.surface
                : disabledByFuture || worker.isLocked
                  ? COLORS.secondaryInk
                  : colorHex,
              fontFamily: fonts.semiBold,
            },
          ]}
        >
          {t.statuses[statusKey]}
        </Text>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <SlowServerBanner />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, undoState && styles.scrollWithUndo]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchDay(selectedDate, { isRefresh: true })}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Date Header Strip */}
        <View style={styles.dateHeader}>
          <Pressable
            onPress={() => changeDate(addDaysYMD(selectedDate, -1))}
            accessibilityRole="button"
            accessibilityLabel={t.common.prev}
            style={({ pressed }) => [styles.arrowBtn, { opacity: pressed ? 0.75 : 1 }]}
          >
            <MaterialIcons name="chevron-left" size={22} color={COLORS.primary} />
            <Text style={[styles.arrowText, { fontFamily: fonts.semiBold }]}>
              {t.common.prev}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowDatePicker(true)}
            accessibilityRole="button"
            style={styles.dateCenter}
          >
            <Text style={[styles.dateMain, { fontFamily: fonts.bold }]}>
              {formatDateWithDay(selectedDate, { language })}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => changeDate(addDaysYMD(selectedDate, 1))}
            accessibilityRole="button"
            accessibilityLabel={t.common.next}
            style={({ pressed }) => [styles.arrowBtn, { opacity: pressed ? 0.75 : 1 }]}
          >
            <Text style={[styles.arrowText, { fontFamily: fonts.semiBold }]}>
              {t.common.next}
            </Text>
            <MaterialIcons name="chevron-right" size={22} color={COLORS.primary} />
          </Pressable>
        </View>

        {selectedDate !== serverToday ? (
          <Pressable
            onPress={() => changeDate(serverToday)}
            style={styles.jumpTodayBtn}
          >
            <MaterialIcons name="today" size={18} color={COLORS.primary} />
            <Text style={[styles.jumpTodayText, { fontFamily: fonts.semiBold }]}>
              {t.today.jumpToToday}
            </Text>
          </Pressable>
        ) : null}

        {showDatePicker ? (
          <DateTimePicker
            value={ymdToPickerDate(selectedDate)}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, pickedDate) => {
              setShowDatePicker(false);
              if (event.type === 'set' && pickedDate) {
                changeDate(pickerDateToYMD(pickedDate));
              }
            }}
          />
        ) : null}

        {/* Counts + Filter Row */}
        <View style={styles.countsBar}>
          <Text style={[styles.countsText, { fontFamily: fonts.semiBold }]}>
            {formatTemplate(t.today.countsSummary, {
              marked: counts.marked,
              pending: counts.pending,
            })}
            {counts.weeklyOffUnmarked > 0
              ? formatTemplate(t.today.weeklyOffCount, { count: counts.weeklyOffUnmarked })
              : ''}
          </Text>
        </View>

        <View style={styles.filterRow}>
          {[
            { key: 'all', label: t.common.all },
            { key: 'house', label: t.common.house },
            { key: 'business', label: t.common.business },
          ].map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterBtn,
                  {
                    backgroundColor: active ? COLORS.primary : COLORS.surface,
                    borderColor: active ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterBtnText,
                    {
                      color: active ? COLORS.surface : COLORS.ink,
                      fontFamily: fonts.semiBold,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isFuture ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="info" message={t.today.futureNotice} iconName="event" />
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="error" message={actionError} />
          </View>
        ) : null}

        {/* Bulk Actions */}
        {visibleWorkers.length > 0 ? (
          <View style={styles.bulkRow}>
            <Pressable
              onPress={handleMarkRemainingPresent}
              disabled={bulkSubmitting || isFuture || counts.pending === 0}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  backgroundColor: COLORS.presentTint,
                  borderColor: COLORS.present,
                  opacity:
                    bulkSubmitting || isFuture || counts.pending === 0
                      ? 0.45
                      : pressed
                        ? 0.8
                        : 1,
                },
              ]}
            >
              <MaterialIcons name="done-all" size={20} color={COLORS.present} />
              <Text style={[styles.bulkBtnText, { color: COLORS.present, fontFamily: fonts.semiBold }]}>
                {t.today.markRemainingPresent}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setHolidayModalVisible(true)}
              disabled={bulkSubmitting || visibleWorkers.every((w) => w.isLocked)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  backgroundColor: COLORS.surface,
                  borderColor: COLORS.holiday,
                  opacity:
                    bulkSubmitting || visibleWorkers.every((w) => w.isLocked)
                      ? 0.45
                      : pressed
                        ? 0.8
                        : 1,
                },
              ]}
            >
              <MaterialIcons name="event" size={20} color={COLORS.holiday} />
              <Text style={[styles.bulkBtnText, { color: COLORS.holiday, fontFamily: fonts.semiBold }]}>
                {t.today.giveHoliday}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Register List */}
        {loading ? (
          <LoadingState />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => fetchDay(selectedDate)} />
        ) : workers.length === 0 ? (
          <EmptyState
            icon="fact-check"
            title={t.today.emptyTitle}
            body={t.today.emptyBody}
            actionLabel={t.today.goToWorkers}
            onAction={() => navigation.navigate('WorkersTab')}
          />
        ) : visibleWorkers.length === 0 ? (
          <EmptyState
            icon="filter-list"
            title={t.today.emptyFilteredTitle}
            body={t.today.emptyFilteredBody}
            actionLabel={t.common.all}
            onAction={() => setFilter('all')}
          />
        ) : (
          <View style={styles.registerBox}>
            {visibleWorkers.map((worker, index) => {
              const isOtherStatus =
                worker.status === 'paid_leave' || worker.status === 'holiday';

              return (
                <View
                  key={worker.id}
                  style={[
                    styles.workerRow,
                    index > 0 && styles.workerRowBorder,
                    worker.isWeeklyOff && styles.weeklyOffRow,
                  ]}
                >
                  <View style={styles.workerHeader}>
                    <Pressable
                      onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.workerMeta, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={[styles.workerName, { fontFamily: fonts.bold }]}>
                        {worker.name}
                      </Text>
                      <Text style={[styles.workerRole, { fontFamily: fonts.regular }]}>
                        {worker.role} • {worker.category === 'house' ? t.common.house : t.common.business}
                      </Text>

                      <View style={styles.tagRow}>
                        {worker.isWeeklyOff ? (
                          <View style={[styles.tag, { borderColor: COLORS.border, backgroundColor: COLORS.surface }]}>
                            <MaterialIcons name="weekend" size={16} color={COLORS.secondaryInk} />
                            <Text style={[styles.tagText, { color: COLORS.secondaryInk, fontFamily: fonts.semiBold }]}>
                              {t.today.weeklyOffTag}
                            </Text>
                          </View>
                        ) : null}

                        {worker.isLocked ? (
                          <View style={[styles.tag, { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint }]}>
                            <MaterialIcons name="lock" size={16} color={COLORS.primary} />
                            <Text style={[styles.tagText, { color: COLORS.primary, fontFamily: fonts.semiBold }]}>
                              {t.today.paidLockedTag}
                            </Text>
                          </View>
                        ) : null}

                        {isOtherStatus ? (
                          <View
                            style={[
                              styles.tag,
                              {
                                backgroundColor:
                                  worker.status === 'paid_leave' ? COLORS.paidLeave : COLORS.holiday,
                                borderColor:
                                  worker.status === 'paid_leave' ? COLORS.paidLeave : COLORS.holiday,
                              },
                            ]}
                          >
                            <MaterialIcons name="event-available" size={16} color={COLORS.surface} />
                            <Text style={[styles.tagText, { color: COLORS.surface, fontFamily: fonts.semiBold }]}>
                              {t.statuses[worker.status]}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>

                    <Pressable
                      onPress={() => setMoreWorkerId(worker.id)}
                      disabled={worker.isLocked || bulkSubmitting}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.today.more} ${worker.name}`}
                      style={({ pressed }) => [
                        styles.moreBtn,
                        { opacity: worker.isLocked ? 0.45 : pressed ? 0.75 : 1 },
                      ]}
                    >
                      <MaterialIcons name="more-horiz" size={20} color={COLORS.primary} />
                      <Text style={[styles.moreText, { fontFamily: fonts.semiBold }]}>
                        {t.today.more}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.statusRow}>
                    {renderStatusButton(worker, 'present', 'check', COLORS.present)}
                    {renderStatusButton(worker, 'half', 'timelapse', COLORS.half)}
                    {renderStatusButton(worker, 'absent', 'close', COLORS.absent)}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {undoState ? (
        <View style={styles.undoBar}>
          <Text style={[styles.undoText, { fontFamily: fonts.medium }]} numberOfLines={2}>
            {undoState.label}
          </Text>
          <Pressable
            onPress={handleUndo}
            accessibilityRole="button"
            style={({ pressed }) => [styles.undoBtn, { opacity: pressed ? 0.8 : 1 }]}
          >
            <MaterialIcons name="undo" size={20} color={COLORS.surface} />
            <Text style={[styles.undoBtnText, { fontFamily: fonts.bold }]}>
              {t.today.undo}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <MoreMarkModal
        visible={Boolean(moreWorker)}
        worker={moreWorker}
        onClose={() => setMoreWorkerId(null)}
        onOpenDetail={() => {
          const target = moreWorker;
          setMoreWorkerId(null);
          if (target) navigation.navigate('WorkerDetail', { workerId: target.id });
        }}
        onSelectStatus={(status) => {
          const target = moreWorker;
          setMoreWorkerId(null);
          if (target) applyMark(target, status);
        }}
        onClear={() => {
          const target = moreWorker;
          setMoreWorkerId(null);
          if (target) applyMark(target, null);
        }}
      />

      <GiveHolidayModal
        visible={holidayModalVisible}
        date={selectedDate}
        workers={visibleWorkers}
        submitting={bulkSubmitting}
        onClose={() => setHolidayModalVisible(false)}
        onConfirm={handleApplyHoliday}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  scrollWithUndo: {
    paddingBottom: 96,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.xs,
  },
  arrowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
  },
  arrowText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  dateCenter: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  dateMain: {
    fontSize: TYPE.title,
    color: COLORS.ink,
    textAlign: 'center',
  },
  jumpTodayBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xs,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  jumpTodayText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  countsBar: {
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  countsText: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  filterBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  filterBtnText: {
    fontSize: TYPE.label,
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  bulkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  bulkBtn: {
    flexGrow: 1,
    flexBasis: 150,
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm,
  },
  bulkBtnText: {
    fontSize: TYPE.label,
    textAlign: 'center',
  },
  registerBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
  },
  workerRow: {
    padding: SPACING.md,
  },
  workerRowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  weeklyOffRow: {
    backgroundColor: COLORS.rowAlt,
  },
  workerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  workerMeta: {
    flex: 1,
  },
  workerName: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  tagText: {
    fontSize: TYPE.label,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    backgroundColor: COLORS.background,
  },
  moreText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  statusRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  statusBtn: {
    flex: 1,
    minHeight: TOUCH.mainButton,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  statusBtnText: {
    fontSize: TYPE.label,
  },
  undoBar: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    bottom: SPACING.sm,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  undoText: {
    flex: 1,
    fontSize: TYPE.label,
    color: COLORS.surface,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADIUS,
    backgroundColor: COLORS.primary,
  },
  undoBtnText: {
    fontSize: TYPE.label,
    color: COLORS.surface,
  },
});
