import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  addDaysYMD,
  formatDateWithDay,
  formatRupees,
  getTodayKolkataLocal,
} from '../utils/format';
import { COLORS, RADII, SHADOW, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { InlineBanner } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { CrossPlatformDatePicker } from '../components/CrossPlatformDatePicker';
import { MoreMarkModal } from '../components/MoreMarkModal';
import { GiveHolidayModal } from '../components/GiveHolidayModal';
import { AddEntryModal } from '../components/AddEntryModal';
import { AvatarBadge, LanguagePickerModal, SegmentedTabs } from '../components/LedgerUI';

const STAMP_ACCENT = {
  present: COLORS.present,
  half: COLORS.half,
  absent: COLORS.absent,
  paid_leave: COLORS.paidLeave,
  holiday: COLORS.holiday,
};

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
  const { t, fonts, language, type } = useLanguage();

  const [selectedDate, setSelectedDate] = useState(() => getTodayKolkataLocal());
  const [serverToday, setServerToday] = useState(() => getTodayKolkataLocal());
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [workers, setWorkers] = useState([]);
  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [slowRequest, setSlowRequest] = useState(false);

  const [filter, setFilter] = useState('all'); // all | house | business
  const [search, setSearch] = useState('');
  const [pendingWorkerIds, setPendingWorkerIds] = useState({});
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [undoSubmitting, setUndoSubmitting] = useState(false);

  const [moreWorkerId, setMoreWorkerId] = useState(null);
  const [holidayModalVisible, setHolidayModalVisible] = useState(false);
  const [langModalVisible, setLangModalVisible] = useState(false);

  const [moneyWorker, setMoneyWorker] = useState(null);
  const [moneySubmitting, setMoneySubmitting] = useState(false);
  const [moneyError, setMoneyError] = useState('');

  const [undoState, setUndoState] = useState(null);
  const undoTimerRef = useRef(null);

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const showUndo = useCallback((nextUndo) => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    setUndoState(nextUndo);
    undoTimerRef.current = setTimeout(() => {
      setUndoState(null);
      undoTimerRef.current = null;
    }, 6500);
  }, []);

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
          language,
          onSlowChange: setSlowRequest,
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
    [language, t.common.unexpectedError]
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

  const categoryWorkers = useMemo(() => {
    if (filter === 'all') return workers;
    return workers.filter((w) => w.category === filter);
  }, [workers, filter]);

  const visibleWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categoryWorkers;
    return categoryWorkers.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q)
    );
  }, [categoryWorkers, search]);

  const counts = useMemo(() => computeVisibleCounts(categoryWorkers), [categoryWorkers]);

  const progressRatio = useMemo(() => {
    const eligibleCount = counts.marked + counts.pending;
    if (eligibleCount <= 0) return 0;
    return Math.min(1, counts.marked / eligibleCount);
  }, [counts]);

  const moreWorker = useMemo(
    () => workers.find((w) => w.id === moreWorkerId) || null,
    [workers, moreWorkerId]
  );

  async function applyMark(worker, nextStatus) {
    if (pendingWorkerIds[worker.id] || bulkSubmitting || undoSubmitting || worker.isLocked) return;
    if (isFuture && (nextStatus === 'present' || nextStatus === 'half' || nextStatus === 'absent')) {
      setActionError(t.today.futureNotice);
      return;
    }

    setActionError('');
    const prevStatus = worker.status;
    if (prevStatus === nextStatus) return;

    const prevWorkersSnapshot = workers;
    setPendingWorkerIds((prev) => ({ ...prev, [worker.id]: true }));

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
          { method: 'DELETE', language, onSlowChange: setSlowRequest }
        );
      } else {
        await apiFetch('/api/attendance', {
          method: 'PUT',
          language,
          body: { workerId: worker.id, date: selectedDate, status: nextStatus },
          onSlowChange: setSlowRequest,
        });
      }
    } catch (err) {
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
    if (bulkSubmitting || undoSubmitting || isFuture) return;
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
        language,
        onSlowChange: setSlowRequest,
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
    if (bulkSubmitting || undoSubmitting || selectedIds.length === 0) return;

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
        language,
        onSlowChange: setSlowRequest,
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

  async function handleSaveQuickMoney({ type: entryType, amount, date, note }) {
    if (!moneyWorker || moneySubmitting) return;
    setMoneySubmitting(true);
    setMoneyError('');
    try {
      await apiFetch(`/api/workers/${moneyWorker.id}/entries`, {
        method: 'POST',
        language,
        onSlowChange: setSlowRequest,
        body: { type: entryType, amount, date, note },
      });
      const targetName = moneyWorker.name;
      const typeLabel =
        entryType === 'advance' ? t.workerDetail.advanceRow : t.workerDetail.extraRow;
      setMoneyWorker(null);
      showUndo({
        label: `${targetName} • ${typeLabel} ${formatRupees(amount)}`,
        infoOnly: true,
      });
    } catch (err) {
      setMoneyError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setMoneySubmitting(false);
    }
  }

  async function handleUndo() {
    if (!undoState || undoState.infoOnly || bulkSubmitting || undoSubmitting) return;
    const { changes, date } = undoState;
    setUndoSubmitting(true);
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
              { method: 'DELETE', language, onSlowChange: setSlowRequest }
            );
          }
          return apiFetch('/api/attendance', {
            method: 'PUT',
            language,
            body: { workerId, date, status: previousStatus },
            onSlowChange: setSlowRequest,
          });
        })
      );
    } catch (err) {
      if (date === selectedDate) {
        setWorkers(prevSnapshot);
      }
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setUndoSubmitting(false);
    }
  }

  function renderStatusButton(worker, statusKey, iconName, colorHex) {
    const selected = worker.status === statusKey;
    const disabledByFuture = isFuture;
    const disabled =
      worker.isLocked ||
      disabledByFuture ||
      Boolean(pendingWorkerIds[worker.id]) ||
      bulkSubmitting ||
      undoSubmitting;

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
            borderColor: selected ? colorHex : disabled ? COLORS.border : colorHex,
            opacity: disabled && !selected ? 0.45 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <MaterialIcons
          name={iconName}
          size={18}
          color={selected ? COLORS.surface : disabled ? COLORS.mutedInk : colorHex}
        />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            styles.statusBtnText,
            {
              color: selected ? COLORS.surface : disabled ? COLORS.mutedInk : colorHex,
              fontFamily: selected ? fonts.bold : fonts.semiBold,
              fontSize: type.label,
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
        {/* Top App Title + Language & Quick Add */}
        <View style={styles.topHeader}>
          <View style={styles.brandBlock}>
            <Text style={[styles.appName, { fontFamily: fonts.bold, fontSize: Math.max(24, type.heading) }]}>
              {t.appName}
            </Text>
            <Text style={[styles.appTagline, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.appTagline}
            </Text>
          </View>

          <View style={styles.topActionsRow}>
            <Pressable
              onPress={() => setLangModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={t.today.chooseLanguageTitle}
              style={({ pressed }) => [styles.langBtn, { opacity: pressed ? 0.78 : 1 }]}
            >
              <MaterialIcons name="translate" size={17} color={COLORS.primary} />
              <Text style={[styles.langBtnText, { fontFamily: fonts.bold, fontSize: type.caption }]}>
                {language === 'hi' ? 'हिं' : language === 'gu' ? 'ગુજ' : 'EN'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('WorkerForm')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.topAddBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <MaterialIcons name="person-add" size={18} color={COLORS.primary} />
              <Text style={[styles.topAddText, { fontFamily: fonts.bold, fontSize: type.label }]}>
                {t.today.addShort}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Date Switcher */}
        <View style={styles.dateHeader}>
          <Pressable
            onPress={() => changeDate(addDaysYMD(selectedDate, -1))}
            accessibilityRole="button"
            accessibilityLabel={t.common.prev}
            style={({ pressed }) => [styles.arrowBtn, { opacity: pressed ? 0.65 : 1 }]}
          >
            <MaterialIcons name="chevron-left" size={20} color={COLORS.primary} />
            <Text style={[styles.arrowLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
              {t.common.prev}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowDatePicker(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.dateCenter, { opacity: pressed ? 0.75 : 1 }]}
          >
            <MaterialIcons name="calendar-today" size={16} color={COLORS.primary} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={[styles.dateMain, { fontFamily: fonts.bold, fontSize: type.body }]}
            >
              {formatDateWithDay(selectedDate, { language })}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => changeDate(addDaysYMD(selectedDate, 1))}
            accessibilityRole="button"
            accessibilityLabel={t.common.next}
            style={({ pressed }) => [styles.arrowBtn, { opacity: pressed ? 0.65 : 1 }]}
          >
            <Text style={[styles.arrowLabel, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
              {t.common.next}
            </Text>
            <MaterialIcons name="chevron-right" size={20} color={COLORS.primary} />
          </Pressable>
        </View>

        {selectedDate !== serverToday ? (
          <Pressable
            onPress={() => changeDate(serverToday)}
            style={({ pressed }) => [styles.jumpTodayBtn, { opacity: pressed ? 0.75 : 1 }]}
          >
            <MaterialIcons name="today" size={17} color={COLORS.primary} />
            <Text style={[styles.jumpTodayText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
              {t.today.jumpToToday}
            </Text>
          </Pressable>
        ) : null}

        <CrossPlatformDatePicker
          visible={showDatePicker}
          valueYMD={selectedDate}
          onClose={() => setShowDatePicker(false)}
          onSelectYMD={(pickedYmd) => changeDate(pickedYmd)}
        />

        {/* Counts Strip */}
        {workers.length > 0 ? (
          <View style={styles.countsWrap}>
            <View style={styles.countChipsRow}>
              <View style={[styles.countChip, { backgroundColor: COLORS.presentTint }]}>
                <MaterialIcons name="check-circle" size={15} color={COLORS.present} />
                <Text style={[styles.countChipText, TABULAR_NUMS, { color: COLORS.present, fontFamily: fonts.bold, fontSize: type.caption }]}>
                  {formatTemplate(t.today.markedChip, { count: counts.marked })}
                </Text>
              </View>

              <View
                style={[
                  styles.countChip,
                  {
                    backgroundColor: counts.pending > 0 ? COLORS.halfTint : COLORS.rowAlt,
                  },
                ]}
              >
                <MaterialIcons
                  name="schedule"
                  size={15}
                  color={counts.pending > 0 ? COLORS.half : COLORS.secondaryInk}
                />
                <Text
                  style={[
                    styles.countChipText,
                    TABULAR_NUMS,
                    {
                      color: counts.pending > 0 ? COLORS.half : COLORS.secondaryInk,
                      fontFamily: fonts.bold,
                      fontSize: type.caption,
                    },
                  ]}
                >
                  {formatTemplate(t.today.pendingChip, { count: counts.pending })}
                </Text>
              </View>

              {counts.weeklyOffUnmarked > 0 ? (
                <View style={[styles.countChip, { backgroundColor: COLORS.rowAlt }]}>
                  <MaterialIcons name="weekend" size={15} color={COLORS.secondaryInk} />
                  <Text style={[styles.countChipText, TABULAR_NUMS, { color: COLORS.secondaryInk, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                    {formatTemplate(t.today.weeklyOffChip, { count: counts.weeklyOffUnmarked })}
                  </Text>
                </View>
              ) : null}
            </View>

            {counts.marked + counts.pending > 0 ? (
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(progressRatio * 100)}%` },
                  ]}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Category Filter Tabs */}
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          style={styles.filterTrack}
          items={[
            { key: 'all', label: t.common.all },
            { key: 'house', label: t.common.house, icon: 'home' },
            { key: 'business', label: t.common.business, icon: 'store' },
          ]}
        />

        {workers.length >= 6 ? (
          <View style={styles.searchPill}>
            <MaterialIcons name="search" size={20} color={COLORS.secondaryInk} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t.today.searchPlaceholder}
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
                <Text style={[styles.clearBtnText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                  {t.common.clear}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {slowRequest && !loading ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
          </View>
        ) : null}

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
              <MaterialIcons name="done-all" size={18} color={COLORS.present} />
              <Text style={[styles.bulkBtnText, { color: COLORS.present, fontFamily: fonts.bold, fontSize: type.label }]}>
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
                  borderColor: COLORS.borderStrong,
                  opacity:
                    bulkSubmitting || visibleWorkers.every((w) => w.isLocked)
                      ? 0.45
                      : pressed
                        ? 0.8
                        : 1,
                },
              ]}
            >
              <MaterialIcons name="event" size={18} color={COLORS.holiday} />
              <Text style={[styles.bulkBtnText, { color: COLORS.ink, fontFamily: fonts.semiBold, fontSize: type.label }]}>
                {t.today.giveHoliday}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Worker Register Rows */}
        {loading ? (
          <LoadingState slow={slowRequest} />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => fetchDay(selectedDate)} />
        ) : workers.length === 0 ? (
          <EmptyState
            icon="fact-check"
            title={t.today.emptyTitle}
            body={t.today.emptyBody}
            actionLabel={t.workers.addWorker}
            onAction={() => navigation.navigate('WorkerForm')}
          />
        ) : visibleWorkers.length === 0 ? (
          <EmptyState
            icon="filter-list"
            title={t.today.emptyFilteredTitle}
            body={t.today.emptyFilteredBody}
            actionLabel={t.common.all}
            onAction={() => {
              setFilter('all');
              setSearch('');
            }}
          />
        ) : (
          <View style={styles.registerBox}>
            {visibleWorkers.map((worker, index) => {
              const isOtherStatus =
                worker.status === 'paid_leave' || worker.status === 'holiday';
              const isPendingUnmarked =
                !worker.status && !worker.isWeeklyOff && !worker.isLocked;
              const accentColor = worker.status ? STAMP_ACCENT[worker.status] : COLORS.border;

              return (
                <View
                  key={worker.id}
                  style={[
                    styles.workerRow,
                    index > 0 && styles.workerRowDivider,
                    worker.isWeeklyOff && !worker.status && styles.weeklyOffRow,
                  ]}
                >
                  <View style={[styles.leftStripe, { backgroundColor: accentColor }]} />

                  <View style={styles.workerCardBody}>
                    <View style={styles.workerHeader}>
                      <Pressable
                        onPress={() => navigation.navigate('WorkerDetail', { workerId: worker.id })}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.workerMetaRow, { opacity: pressed ? 0.72 : 1 }]}
                      >
                        <AvatarBadge
                          name={worker.name}
                          category={worker.category}
                          status={worker.status}
                          size={44}
                        />

                        <View style={styles.workerTextBlock}>
                          <Text style={[styles.workerName, { fontFamily: fonts.bold, fontSize: type.body + 1 }]}>
                            {worker.name}
                          </Text>
                          <Text style={[styles.workerRole, { fontFamily: fonts.regular, fontSize: type.caption }]}>
                            {worker.role} •{' '}
                            {worker.category === 'house' ? t.common.house : t.common.business}
                          </Text>
                          <Text style={[styles.openHint, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                            {t.today.openAccountHint}
                          </Text>

                          {worker.isWeeklyOff || worker.isLocked || isOtherStatus || isPendingUnmarked ? (
                            <View style={styles.tagRow}>
                              {isPendingUnmarked ? (
                                <View style={[styles.tag, { backgroundColor: COLORS.rowAlt }]}>
                                  <MaterialIcons name="schedule" size={14} color={COLORS.secondaryInk} />
                                  <Text style={[styles.tagText, { color: COLORS.secondaryInk, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                                    {t.today.pendingTag}
                                  </Text>
                                </View>
                              ) : null}

                              {worker.isWeeklyOff ? (
                                <View style={[styles.tag, { backgroundColor: COLORS.rowAlt }]}>
                                  <MaterialIcons name="weekend" size={14} color={COLORS.secondaryInk} />
                                  <Text style={[styles.tagText, { color: COLORS.secondaryInk, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
                                    {t.today.weeklyOffTag}
                                  </Text>
                                </View>
                              ) : null}

                              {worker.isLocked ? (
                                <View style={[styles.tag, { backgroundColor: COLORS.primaryTint }]}>
                                  <MaterialIcons name="lock" size={14} color={COLORS.primary} />
                                  <Text style={[styles.tagText, { color: COLORS.primary, fontFamily: fonts.semiBold, fontSize: type.caption }]}>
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
                                        worker.status === 'paid_leave'
                                          ? COLORS.paidLeaveTint
                                          : COLORS.holidayTint,
                                    },
                                  ]}
                                >
                                  <MaterialIcons
                                    name="event-available"
                                    size={14}
                                    color={
                                      worker.status === 'paid_leave'
                                        ? COLORS.paidLeave
                                        : COLORS.holiday
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.tagText,
                                      {
                                        color:
                                          worker.status === 'paid_leave'
                                            ? COLORS.paidLeave
                                            : COLORS.holiday,
                                        fontFamily: fonts.bold,
                                        fontSize: type.caption,
                                      },
                                    ]}
                                  >
                                    {t.statuses[worker.status]}
                                  </Text>
                                </View>
                              ) : null}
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
                          { opacity: worker.isLocked ? 0.4 : pressed ? 0.7 : 1 },
                        ]}
                      >
                        <MaterialIcons name="more-horiz" size={18} color={COLORS.primary} />
                        <Text style={[styles.moreBtnText, { fontFamily: fonts.bold, fontSize: type.caption }]}>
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
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {undoState ? (
        <View style={[styles.undoBar, SHADOW.floating]}>
          <Text style={[styles.undoText, { fontFamily: fonts.medium, fontSize: type.label }]} numberOfLines={2}>
            {undoState.label}
          </Text>
          {!undoState.infoOnly ? (
            <Pressable
              onPress={handleUndo}
              disabled={undoSubmitting}
              accessibilityRole="button"
              style={({ pressed }) => [styles.undoBtn, { opacity: undoSubmitting ? 0.5 : pressed ? 0.8 : 1 }]}
            >
              <MaterialIcons name="undo" size={18} color={COLORS.surface} />
              <Text style={[styles.undoBtnText, { fontFamily: fonts.bold, fontSize: type.label }]}>
                {t.today.undo}
              </Text>
            </Pressable>
          ) : null}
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
        onAddMoney={() => {
          const target = moreWorker;
          setMoreWorkerId(null);
          if (target) {
            setMoneyError('');
            setMoneyWorker(target);
          }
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

      <AddEntryModal
        visible={Boolean(moneyWorker)}
        entryType="advance"
        allowTypeSwitch
        subtitle={moneyWorker ? `${moneyWorker.name} • ${moneyWorker.role}` : null}
        defaultDate={selectedDate}
        minDate={moneyWorker ? moneyWorker.startDate : undefined}
        maxDate={moneyWorker && moneyWorker.leftDate ? moneyWorker.leftDate : undefined}
        submitting={moneySubmitting}
        serverError={moneyError}
        onClose={() => setMoneyWorker(null)}
        onSave={handleSaveQuickMoney}
      />

      <GiveHolidayModal
        visible={holidayModalVisible}
        date={selectedDate}
        workers={visibleWorkers}
        submitting={bulkSubmitting}
        onClose={() => setHolidayModalVisible(false)}
        onConfirm={handleApplyHoliday}
      />

      <LanguagePickerModal
        visible={langModalVisible}
        onClose={() => setLangModalVisible(false)}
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
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  scrollWithUndo: {
    paddingBottom: 96,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  brandBlock: {
    flex: 1,
  },
  appName: {
    fontSize: 24,
    lineHeight: 30,
    color: COLORS.ink,
  },
  appTagline: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langBtnText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  topAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 6,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  topAddText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.xs,
    gap: SPACING.xs,
  },
  arrowBtn: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  arrowLabel: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  dateCenter: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  dateMain: {
    fontSize: TYPE.body,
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
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
  },
  jumpTodayText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  countsWrap: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  countChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.md,
  },
  countChipText: {
    fontSize: TYPE.caption,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.track,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.present,
  },
  filterTrack: {
    marginBottom: SPACING.sm,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 4,
    marginBottom: SPACING.sm,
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
  clearBtnText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  bulkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  bulkBtn: {
    flexGrow: 1,
    flexBasis: 145,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.xs,
  },
  bulkBtnText: {
    fontSize: TYPE.label,
    textAlign: 'center',
  },
  registerBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  workerRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
  },
  workerRowDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  weeklyOffRow: {
    backgroundColor: COLORS.surfaceElevated,
  },
  leftStripe: {
    width: 4,
  },
  workerCardBody: {
    flex: 1,
    padding: SPACING.md,
  },
  workerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  workerMetaRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  workerTextBlock: {
    flex: 1,
  },
  workerName: {
    fontSize: TYPE.body + 1,
    color: COLORS.ink,
  },
  workerRole: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
    marginTop: 2,
  },
  openHint: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
    marginTop: 2,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
    marginTop: SPACING.xs + 2,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: TYPE.caption,
  },
  moreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.md,
    backgroundColor: COLORS.rowAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  moreBtnText: {
    fontSize: TYPE.caption,
    color: COLORS.primary,
  },
  statusRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  statusBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: SPACING.xs + 2,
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
    borderRadius: RADII.md,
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
    borderRadius: RADII.sm,
    backgroundColor: COLORS.primary,
  },
  undoBtnText: {
    fontSize: TYPE.label,
    color: COLORS.surface,
  },
});
