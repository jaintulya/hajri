import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Circle, G } from 'react-native-svg';
import { apiFetch } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  addDaysYMD,
  formatDateShort,
  formatWorkerCategory,
  getDateHeroParts,
  getTodayKolkataLocal,
} from '../utils/format';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TABULAR_NUMS, TOUCH, getLineHeight } from '../theme';
import { AttendanceButtons } from '../components/AttendanceButtons';
import { BackArrowIcon, PlusIcon, TallyLogoMark } from '../components/HajriIcons';
import { FilterPills, HeaderButton, PrimaryButton } from '../components/PrimaryButton';
import { InlineBanner } from '../components/ScreenContainer';
import { EmptyState, ErrorState, LoadingState } from '../components/StatusViews';
import { CrossPlatformDatePicker } from '../components/CrossPlatformDatePicker';
import { MoreMarkModal } from '../components/MoreMarkModal';
import { GiveHolidayModal } from '../components/GiveHolidayModal';
import { AddEntryModal } from '../components/AddEntryModal';
import { LanguagePickerModal } from '../components/LedgerUI';
import { UndoBar } from '../components/UndoBar';

const RING_SIZE = 92;
const RING_RADIUS = 39;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const STATUS_STYLE = {
  present: {
    bg: COLORS.presentTint,
    ink: COLORS.present,
  },
  half: {
    bg: COLORS.halfTint,
    ink: COLORS.half,
  },
  absent: {
    bg: COLORS.absentTint,
    ink: COLORS.absent,
  },
  paid_leave: {
    bg: COLORS.paidLeaveTint,
    ink: COLORS.paidLeave,
  },
  holiday: {
    bg: COLORS.holidayTint,
    ink: COLORS.holiday,
  },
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

function TodayProgressRing({ marked, total, labelWord }) {
  const { fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();
  const ratio = total > 0 ? Math.min(1, marked / total) : 0;
  const targetOffset = RING_CIRCUMFERENCE * (1 - ratio);

  const offsetAnim = useRef(new Animated.Value(targetOffset)).current;
  const [dashOffset, setDashOffset] = useState(targetOffset);

  useEffect(() => {
    const id = offsetAnim.addListener(({ value }) => {
      setDashOffset(value);
    });
    return () => {
      offsetAnim.removeListener(id);
    };
  }, [offsetAnim]);

  useEffect(() => {
    if (reduceMotion) {
      offsetAnim.stopAnimation();
      offsetAnim.setValue(targetOffset);
      setDashOffset(targetOffset);
      return;
    }
    Animated.timing(offsetAnim, {
      toValue: targetOffset,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [offsetAnim, reduceMotion, targetOffset]);

  const countSize = Math.min(26, type.workerName + 3);
  const subSize = Math.max(12, type.micro);

  return (
    <View
      style={styles.ringWrap}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${marked} of ${total} ${labelWord}`}
    >
      <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
        <G rotation={-90} originX={RING_SIZE / 2} originY={RING_SIZE / 2}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke={COLORS.ringTrack}
            strokeWidth={10}
          />
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke={COLORS.marigold}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={[RING_CIRCUMFERENCE]}
            strokeDashoffset={dashOffset}
          />
        </G>
      </Svg>

      <View style={styles.ringCenter} pointerEvents="none">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            TABULAR_NUMS,
            {
              fontSize: countSize,
              lineHeight: Math.ceil(countSize * 1.1),
              fontFamily: fonts.extraBold,
              color: COLORS.textOnBlue,
            },
          ]}
        >
          {`${marked}/${total}`}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontSize: subSize,
            lineHeight: getLineHeight(subSize, language),
            fontFamily: fonts.regular,
            color: COLORS.textOnBlueMuted,
          }}
        >
          {labelWord}
        </Text>
      </View>
    </View>
  );
}

const WorkerTodayCard = React.memo(function WorkerTodayCard({
  worker,
  index,
  isFuture,
  isBusy,
  onSelectStatus,
  onOpenDetail,
  onOpenMore,
}) {
  const { t, fonts, language, type } = useLanguage();
  const reduceMotion = useReduceMotion();

  const [expanded, setExpanded] = useState(false);
  const collapseAnim = useRef(new Animated.Value(1)).current;
  const collapseTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    };
  }, []);

  // Reset manual expansion if status is cleared externally (e.g. Undo / Clear)
  useEffect(() => {
    if (!worker.status) {
      setExpanded(false);
    }
  }, [worker.status]);

  function handleTapStatus(nextStatus) {
    if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    onSelectStatus(worker, nextStatus);

    if (reduceMotion) {
      setExpanded(false);
      return;
    }

    // Wait 180ms so the user sees the 150ms button solid fill + tick, then shrink cleanly in 200ms
    collapseTimerRef.current = setTimeout(() => {
      collapseAnim.setValue(0.88);
      setExpanded(false);
      Animated.timing(collapseAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }, 180);
  }

  const hasStatus = Boolean(worker.status);
  const showCollapsedRow = hasStatus && !expanded;

  if (showCollapsedRow) {
    const theme = STATUS_STYLE[worker.status] || STATUS_STYLE.holiday;
    const tilt = index % 2 === 0 ? '-7deg' : '6deg';
    const nameSize = Math.max(18, type.body + 1);
    const subSize = type.small;
    const stampText = t.statusStamps[worker.status] || '•';
    const statusLabel = t.statuses[worker.status] || '';

    return (
      <Animated.View
        style={[
          styles.stampedRow,
          {
            backgroundColor: theme.bg,
            opacity: collapseAnim,
            transform: [
              {
                scaleY: collapseAnim.interpolate({
                  inputRange: [0.88, 1],
                  outputRange: [1.06, 1],
                }),
              },
            ],
          },
        ]}
      >
        <Pressable
          onPress={() => {
            triggerLightHaptic();
            onOpenDetail(worker);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${worker.name}, ${statusLabel}. ${t.today.openAccountHint}`}
          style={({ pressed }) => [
            styles.stampedMainPress,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <View
            style={[
              styles.stampSquare,
              { borderColor: theme.ink, transform: [{ rotate: tilt }] },
            ]}
          >
            <Text
              style={{
                fontSize: 20,
                lineHeight: 24,
                fontFamily: fonts.extraBold,
                color: theme.ink,
              }}
            >
              {stampText}
            </Text>
          </View>

          <View style={styles.stampedTextCol}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: nameSize,
                lineHeight: getLineHeight(nameSize, language),
                fontFamily: fonts.extraBold,
                color: COLORS.ink,
              }}
            >
              {worker.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: subSize,
                lineHeight: getLineHeight(subSize, language),
                fontFamily: fonts.medium,
                color: theme.ink,
              }}
            >
              {worker.isLocked
                ? `${statusLabel} • ${t.today.paidLockedTag}`
                : statusLabel}
            </Text>
          </View>
        </Pressable>

        {!worker.isLocked ? (
          <PrimaryButton
            label={t.today.changeAction}
            variant="text"
            onPress={() => setExpanded(true)}
            style={styles.changeBtn}
          />
        ) : (
          <View style={styles.lockIconBox}>
            <MaterialIcons name="lock" size={18} color={COLORS.primary} />
          </View>
        )}
      </Animated.View>
    );
  }

  const isHouse = worker.category === 'house';
  const isBusiness = worker.category === 'business';
  const avatarBg = isHouse
    ? COLORS.absentTint
    : isBusiness
      ? COLORS.paidLeaveTint
      : COLORS.holidayTint;
  const avatarInk = isHouse
    ? COLORS.absent
    : isBusiness
      ? COLORS.primary
      : COLORS.holiday;
  const initial = (worker.name || '?').trim().slice(0, 1).toUpperCase();
  const categoryWord = formatWorkerCategory(worker, t);
  const nameSize = type.workerName;
  const roleSize = type.small;
  const tagSize = Math.max(12, type.micro);

  return (
    <View
      style={[
        styles.workerCard,
        SHADOW.card,
        worker.isWeeklyOff && !worker.status && styles.weeklyOffCard,
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <Pressable
          onPress={() => {
            triggerLightHaptic();
            onOpenDetail(worker);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${worker.name}, ${worker.role}. ${t.today.openAccountHint}`}
          style={({ pressed }) => [
            styles.cardMetaPress,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <View style={[styles.squareAvatar, { backgroundColor: avatarBg }]}>
            <Text
              style={{
                fontSize: 22,
                lineHeight: 26,
                fontFamily: fonts.extraBold,
                color: avatarInk,
              }}
            >
              {initial}
            </Text>
          </View>

          <View style={styles.cardTitleCol}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: nameSize,
                lineHeight: getLineHeight(nameSize, language),
                fontFamily: fonts.extraBold,
                color: COLORS.ink,
              }}
            >
              {worker.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: roleSize,
                lineHeight: getLineHeight(roleSize, language),
                fontFamily: fonts.regular,
                color: COLORS.secondaryInk,
              }}
            >
              {`${worker.role} • ${categoryWord}`}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            triggerLightHaptic();
            onOpenMore(worker.id);
          }}
          disabled={worker.isLocked || isBusy}
          accessibilityRole="button"
          accessibilityLabel={`${t.today.more} ${worker.name}`}
          style={({ pressed }) => [
            styles.moreBtn,
            { opacity: worker.isLocked ? 0.45 : pressed ? 0.72 : 1 },
          ]}
        >
          <MaterialIcons name="more-horiz" size={20} color={COLORS.primary} />
          <Text
            numberOfLines={1}
            style={{
              fontSize: Math.max(12, type.small - 1),
              lineHeight: getLineHeight(Math.max(12, type.small - 1), language),
              fontFamily: fonts.bold,
              color: COLORS.primary,
            }}
          >
            {t.today.more}
          </Text>
        </Pressable>
      </View>

      {worker.isWeeklyOff || worker.isLocked ? (
        <View style={styles.tagRow}>
          {worker.isWeeklyOff ? (
            <View style={[styles.tagChip, { backgroundColor: COLORS.holidayTint }]}>
              <Text
                style={{
                  fontSize: tagSize,
                  lineHeight: getLineHeight(tagSize, language),
                  fontFamily: fonts.semiBold,
                  color: COLORS.holiday,
                }}
              >
                {t.today.weeklyOffTag}
              </Text>
            </View>
          ) : null}

          {worker.isLocked ? (
            <View style={[styles.tagChip, { backgroundColor: COLORS.paidLeaveTint }]}>
              <Text
                style={{
                  fontSize: tagSize,
                  lineHeight: getLineHeight(tagSize, language),
                  fontFamily: fonts.bold,
                  color: COLORS.primary,
                }}
              >
                {t.today.paidLockedTag}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.attendanceWrap}>
        <AttendanceButtons
          workerName={worker.name}
          selectedStatus={worker.status}
          disabled={worker.isLocked || isFuture || isBusy}
          onSelect={handleTapStatus}
        />
      </View>
    </View>
  );
});

export function TodayScreen({ navigation }) {
  const { t, fonts, language, type } = useLanguage();
  const { showConfirm } = useConfirm();
  const { width: winWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion();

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

  const [filter, setFilter] = useState('all'); // all | house | business | other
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

  // One-time 250ms content sheet rise entrance animation
  const sheetRiseAnim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      sheetRiseAnim.setValue(1);
      return;
    }
    Animated.timing(sheetRiseAnim, {
      toValue: 1,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [reduceMotion, sheetRiseAnim]);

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
    }, 2500);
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

  const categoryCounts = useMemo(() => {
    let house = 0;
    let business = 0;
    let other = 0;
    for (const w of workers) {
      if (w.category === 'house') house += 1;
      else if (w.category === 'business') business += 1;
      else if (w.category === 'other') other += 1;
    }
    return { all: workers.length, house, business, other };
  }, [workers]);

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
        w.role.toLowerCase().includes(q) ||
        (w.customCategory || '').toLowerCase().includes(q)
    );
  }, [categoryWorkers, search]);

  const counts = useMemo(() => computeVisibleCounts(categoryWorkers), [categoryWorkers]);

  const eligiblePendingInVisible = useMemo(
    () => visibleWorkers.filter((w) => !w.status && !w.isWeeklyOff && !w.isLocked).length,
    [visibleWorkers]
  );

  const moreWorker = useMemo(
    () => workers.find((w) => w.id === moreWorkerId) || null,
    [workers, moreWorkerId]
  );

  const applyMark = useCallback(
    async (worker, nextStatus) => {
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
    },
    [
      bulkSubmitting,
      clearUndo,
      isFuture,
      language,
      pendingWorkerIds,
      selectedDate,
      showUndo,
      t.common.unexpectedError,
      t.statuses,
      t.today.futureNotice,
      t.today.undoCleared,
      t.today.undoMarked,
      undoSubmitting,
      workers,
    ]
  );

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

  function handleBulkMarkAll(targetStatus) {
    if (bulkSubmitting || undoSubmitting || isFuture) return;
    const unlocked = visibleWorkers.filter((w) => !w.isLocked);
    if (unlocked.length === 0) {
      showUndo({ label: t.today.bulkNothingToMark, infoOnly: true });
      return;
    }

    const targets = unlocked.filter((w) => w.status !== targetStatus);
    if (targets.length === 0) {
      showUndo({ label: t.today.bulkNothingToMark, infoOnly: true });
      return;
    }

    const dateLabel = formatDateShort(selectedDate, { language });
    const isAbsent = targetStatus === 'absent';
    const title = formatTemplate(
      isAbsent ? t.today.absentAllConfirmTitle : t.today.presentAllConfirmTitle,
      { count: targets.length }
    );
    const message = formatTemplate(
      isAbsent ? t.today.absentAllConfirmBody : t.today.presentAllConfirmBody,
      { count: targets.length, date: dateLabel }
    );
    const actionLabel = isAbsent ? t.today.absentAll : t.today.presentAll;

    showConfirm({
      title,
      message,
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: actionLabel,
          style: isAbsent ? 'destructive' : 'default',
          onPress: async () => {
            if (bulkSubmitting || undoSubmitting) return;
            setActionError('');
            setBulkSubmitting(true);
            const prevSnapshot = workers;
            const targetIds = targets.map((w) => w.id);

            setWorkers((prev) =>
              prev.map((w) => (targetIds.includes(w.id) ? { ...w, status: targetStatus } : w))
            );

            try {
              const res = await apiFetch('/api/attendance/bulk', {
                method: 'POST',
                language,
                onSlowChange: setSlowRequest,
                body: {
                  date: selectedDate,
                  status: targetStatus,
                  workerIds: targetIds,
                  overwrite: true,
                  skipWeeklyOff: false,
                },
              });
              if (res && Array.isArray(res.previous) && res.previous.length > 0) {
                showUndo({
                  label: formatTemplate(t.today.undoBulk, {
                    count: res.updatedCount,
                    status: t.statuses[targetStatus],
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
          },
        },
      ],
    });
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
        label: `${targetName} • ${typeLabel} ₹${amount}`,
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

  const openWorkerDetail = useCallback(
    (worker) => navigation.navigate('WorkerDetail', { workerId: worker.id }),
    [navigation]
  );

  const heroDate = useMemo(
    () => getDateHeroParts(selectedDate, { language }),
    [selectedDate, language]
  );

  const langChipLabel = language === 'hi' ? 'हिं ▾' : language === 'gu' ? 'ગુજ ▾' : 'EN ▾';
  const eligibleTotal = counts.marked + counts.pending;
  const heroNumSize =
    heroDate.dayNum.length > 1
      ? winWidth < 375
        ? 78
        : 92
      : winWidth < 375
        ? 92
        : type.dateHero;
  const monthFontSize =
    language === 'en' ? (winWidth < 375 ? 24 : 28) : winWidth < 375 ? 22 : 26;
  const weekdayLine =
    selectedDate === serverToday
      ? `${heroDate.weekdayFull}, ${t.today.todayWord}`
      : `${heroDate.weekdayFull}, ${heroDate.yearStr}`;

  const renderWorkerItem = useCallback(
    ({ item, index }) => (
      <WorkerTodayCard
        worker={item}
        index={index}
        isFuture={isFuture}
        isBusy={Boolean(pendingWorkerIds[item.id]) || bulkSubmitting || undoSubmitting}
        onSelectStatus={applyMark}
        onOpenDetail={openWorkerDetail}
        onOpenMore={setMoreWorkerId}
      />
    ),
    [applyMark, bulkSubmitting, isFuture, openWorkerDetail, pendingWorkerIds, undoSubmitting]
  );

  const listHeader = (
    <View style={styles.listHeaderWrap}>
      {workers.length > 0 ? (
        <View style={styles.filterBlock}>
          <FilterPills
            value={filter}
            onChange={setFilter}
            items={[
              {
                key: 'all',
                label: formatTemplate(t.today.filterAllCount, { count: categoryCounts.all }),
              },
              {
                key: 'house',
                label: formatTemplate(t.today.filterHouseCount, { count: categoryCounts.house }),
              },
              {
                key: 'business',
                label: formatTemplate(t.today.filterBusinessCount, { count: categoryCounts.business }),
              },
              ...(categoryCounts.other > 0 || filter === 'other'
                ? [
                    {
                      key: 'other',
                      label: formatTemplate(t.today.filterOtherCount, { count: categoryCounts.other }),
                    },
                  ]
                : []),
            ]}
          />

          {workers.length >= 6 ? (
            <View style={styles.searchBox}>
              <MaterialIcons name="search" size={20} color={COLORS.secondaryInk} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={t.today.searchPlaceholder}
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
          ) : null}

          {visibleWorkers.length > 0 ? (
            <View style={styles.bulkBlock}>
              <View style={styles.holidayStrip}>
                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    setHolidayModalVisible(true);
                  }}
                  disabled={bulkSubmitting || visibleWorkers.every((w) => w.isLocked)}
                  accessibilityRole="button"
                  accessibilityLabel={t.today.giveHoliday}
                  style={({ pressed }) => [
                    styles.holidayPill,
                    {
                      opacity:
                        bulkSubmitting || visibleWorkers.every((w) => w.isLocked)
                          ? 0.45
                          : pressed
                            ? 0.8
                            : 1,
                    },
                  ]}
                >
                  <MaterialIcons name="event" size={16} color={COLORS.primary} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.68}
                    style={{
                      fontFamily: fonts.semiBold,
                      fontSize: Math.min(14, type.small),
                      lineHeight: getLineHeight(Math.min(14, type.small), language),
                      color: COLORS.primary,
                      flexShrink: 1,
                    }}
                  >
                    {t.today.giveHoliday}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    handleBulkMarkAll('present');
                  }}
                  disabled={
                    bulkSubmitting || isFuture || visibleWorkers.every((w) => w.isLocked)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={t.today.presentAll}
                  style={({ pressed }) => [
                    styles.presentAllPill,
                    {
                      opacity:
                        bulkSubmitting || isFuture || visibleWorkers.every((w) => w.isLocked)
                          ? 0.45
                          : pressed
                            ? 0.8
                            : 1,
                    },
                  ]}
                >
                  <MaterialIcons name="check-circle" size={16} color={COLORS.present} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.68}
                    style={{
                      fontFamily: fonts.semiBold,
                      fontSize: Math.min(14, type.small),
                      lineHeight: getLineHeight(Math.min(14, type.small), language),
                      color: COLORS.present,
                      flexShrink: 1,
                    }}
                  >
                    {t.today.presentAll}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    handleBulkMarkAll('absent');
                  }}
                  disabled={
                    bulkSubmitting || isFuture || visibleWorkers.every((w) => w.isLocked)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={t.today.absentAll}
                  style={({ pressed }) => [
                    styles.absentAllPill,
                    {
                      opacity:
                        bulkSubmitting || isFuture || visibleWorkers.every((w) => w.isLocked)
                          ? 0.45
                          : pressed
                            ? 0.8
                            : 1,
                    },
                  ]}
                >
                  <MaterialIcons name="cancel" size={16} color={COLORS.absent} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.68}
                    style={{
                      fontFamily: fonts.semiBold,
                      fontSize: Math.min(14, type.small),
                      lineHeight: getLineHeight(Math.min(14, type.small), language),
                      color: COLORS.absent,
                      flexShrink: 1,
                    }}
                  >
                    {t.today.absentAll}
                  </Text>
                </Pressable>
              </View>

              {selectedDate !== serverToday ? (
                <View style={styles.jumpTodayRow}>
                  <Pressable
                    onPress={() => {
                      triggerLightHaptic();
                      changeDate(serverToday);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t.today.jumpToToday}
                    style={({ pressed }) => [
                      styles.jumpTodayPill,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <MaterialIcons name="today" size={17} color={COLORS.primary} />
                    <Text
                      style={{
                        fontFamily: fonts.semiBold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.primary,
                      }}
                    >
                      {t.today.jumpToToday}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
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
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Ink-Blue Hero Header */}
      <View style={styles.blueHeader}>
        <View style={styles.orbRing} pointerEvents="none" />

        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <TallyLogoMark width={28} height={24} />
            <Text
              style={[
                styles.brandName,
                {
                  fontSize: Math.max(22, type.title + 1),
                  lineHeight: getLineHeight(Math.max(22, type.title + 1), language),
                  fontFamily: fonts.extraBold,
                },
              ]}
            >
              {t.appName}
            </Text>
          </View>

          <View style={styles.topActions}>
            <HeaderButton
              leftIcon={<PlusIcon color={COLORS.textOnBlue} size={16} />}
              label={t.today.addShort}
              accessibilityLabel={t.workers.addWorker}
              onPress={() => navigation.navigate('WorkerForm')}
            />
            <HeaderButton
              label={langChipLabel}
              accessibilityLabel={t.today.chooseLanguageTitle}
              onPress={() => setLangModalVisible(true)}
            />
          </View>
        </View>

        <View style={styles.heroDateRow}>
          <Pressable
            onPress={() => setShowDatePicker(true)}
            accessibilityRole="button"
            accessibilityLabel={`${heroDate.dayNum} ${heroDate.monthFull}, ${weekdayLine}. ${t.workerForm.pickDate}`}
            style={({ pressed }) => [
              styles.heroDateLeft,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: heroNumSize,
                  lineHeight: heroNumSize,
                  fontFamily: fonts.extraBold,
                  color: COLORS.marigold,
                  letterSpacing: heroDate.dayNum.length > 1 ? -3 : -4,
                },
              ]}
            >
              {heroDate.dayNum}
            </Text>

            <View style={styles.heroDateTextCol}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={{
                  fontSize: monthFontSize,
                  lineHeight: getLineHeight(monthFontSize, language),
                  fontFamily: fonts.extraBold,
                  color: COLORS.textOnBlue,
                }}
              >
                {heroDate.monthFull}
              </Text>
              <Text
                numberOfLines={2}
                style={{
                  fontSize: type.body,
                  lineHeight: getLineHeight(type.body, language),
                  fontFamily: fonts.regular,
                  color: COLORS.textOnBlueMuted,
                }}
              >
                {weekdayLine}
              </Text>
            </View>
          </Pressable>

          <TodayProgressRing
            marked={counts.marked}
            total={eligibleTotal}
            labelWord={t.today.markedWord}
          />
        </View>

        {/* Date Switcher Arrows Row */}
        <View style={styles.dateArrowsRow}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              changeDate(addDaysYMD(selectedDate, -1));
            }}
            accessibilityRole="button"
            accessibilityLabel={t.common.prev}
            style={({ pressed }) => [styles.dateNavChip, { opacity: pressed ? 0.78 : 1 }]}
          >
            <BackArrowIcon color={COLORS.textOnBlue} size={16} />
            <Text
              style={{
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                fontFamily: fonts.semiBold,
                color: COLORS.textOnBlue,
              }}
            >
              {t.common.prev}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowDatePicker(true)}
            accessibilityRole="button"
            accessibilityLabel={t.workerForm.pickDate}
            style={({ pressed }) => [styles.dateCenterBtn, { opacity: pressed ? 0.8 : 1 }]}
          >
            <MaterialIcons name="calendar-today" size={16} color={COLORS.marigold} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={{
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                fontFamily: fonts.medium,
                color: COLORS.textOnBlueMuted,
              }}
            >
              {formatTemplate(t.today.countsSummary, {
                marked: counts.marked,
                pending: counts.pending,
              })}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerLightHaptic();
              changeDate(addDaysYMD(selectedDate, 1));
            }}
            accessibilityRole="button"
            accessibilityLabel={t.common.next}
            style={({ pressed }) => [styles.dateNavChip, { opacity: pressed ? 0.78 : 1 }]}
          >
            <Text
              style={{
                fontSize: type.small,
                lineHeight: getLineHeight(type.small, language),
                fontFamily: fonts.semiBold,
                color: COLORS.textOnBlue,
              }}
            >
              {t.common.next}
            </Text>
            <View style={styles.flipChevron}>
              <BackArrowIcon color={COLORS.textOnBlue} size={16} />
            </View>
          </Pressable>
        </View>
      </View>

      <CrossPlatformDatePicker
        visible={showDatePicker}
        valueYMD={selectedDate}
        onClose={() => setShowDatePicker(false)}
        onSelectYMD={(pickedYmd) => changeDate(pickedYmd)}
      />

      {/* Overlapping Rounded #EEF2FA Content Sheet */}
      <Animated.View
        style={[
          styles.sheetBody,
          {
            opacity: sheetRiseAnim,
            transform: [
              {
                translateY: sheetRiseAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [20, 0],
                }),
              },
            ],
          },
        ]}
      >
        <FlatList
          data={!loading && !loadError && workers.length > 0 ? visibleWorkers : []}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderWorkerItem}
          ListHeaderComponent={listHeader}
          ItemSeparatorComponent={() => <View style={styles.cardGap} />}
          contentContainerStyle={[
            styles.listContent,
            undoState && styles.listContentWithUndo,
          ]}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchDay(selectedDate, { isRefresh: true })}
              colors={[COLORS.primary]}
            />
          }
        />

        {undoState ? (
          <View style={styles.undoFloatingWrap}>
            <UndoBar
              message={undoState.label}
              undoLabel={t.today.undo}
              onUndo={undoState.infoOnly ? null : handleUndo}
              disabled={undoSubmitting}
            />
          </View>
        ) : null}

        {!loading && !loadError && visibleWorkers.length > 0 ? (
          <View style={styles.footerBar}>
            <PrimaryButton
              label={
                eligiblePendingInVisible > 0
                  ? formatTemplate(t.today.markRemainingPresent, {
                      count: eligiblePendingInVisible,
                    })
                  : t.today.allMarkedLabel
              }
              onPress={handleMarkRemainingPresent}
              loading={bulkSubmitting}
              disabled={eligiblePendingInVisible === 0 || isFuture || undoSubmitting}
              icon={eligiblePendingInVisible > 0 ? 'check' : null}
            />
          </View>
        ) : null}
      </Animated.View>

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
    backgroundColor: COLORS.primary,
  },
  blueHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  orbRing: {
    position: 'absolute',
    right: -66,
    top: -70,
    width: 230,
    height: 230,
    borderRadius: 115,
    borderWidth: 1,
    borderColor: COLORS.headerRing,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH.minTarget,
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    color: COLORS.textOnBlue,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroDateRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroDateLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: TOUCH.minTarget,
  },
  heroDateTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  dateArrowsRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dateNavChip: {
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.headerBtnBorder,
    backgroundColor: COLORS.headerBtnBg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  flipChevron: {
    transform: [{ rotate: '180deg' }],
  },
  dateCenterBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sheetBody: {
    flex: 1,
    backgroundColor: COLORS.page,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    overflow: 'hidden',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
  },
  listContentWithUndo: {
    paddingBottom: 80,
  },
  listHeaderWrap: {
    marginBottom: 10,
  },
  filterBlock: {
    gap: 10,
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
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    color: COLORS.ink,
  },
  clearBtn: {
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  bulkBlock: {
    gap: 8,
  },
  holidayStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    flexWrap: 'nowrap',
    gap: 6,
  },
  holidayPill: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.outlineBorder,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  presentAllPill: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.present,
    backgroundColor: COLORS.presentTint,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  absentAllPill: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.absent,
    backgroundColor: COLORS.absentTint,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  jumpTodayRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  jumpTodayPill: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.paidLeaveTint,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerGap: {
    marginTop: 10,
  },
  cardGap: {
    height: 10,
  },
  workerCard: {
    borderRadius: RADII.card,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  weeklyOffCard: {
    backgroundColor: '#FAFBFD',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardMetaPress: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  squareAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleCol: {
    flex: 1,
    justifyContent: 'center',
  },
  moreBtn: {
    minWidth: TOUCH.minTarget,
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tagRow: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  attendanceWrap: {
    marginTop: 10,
  },
  stampedRow: {
    minHeight: 62,
    borderRadius: RADII.card,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stampedMainPress: {
    flex: 1,
    minHeight: TOUCH.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stampSquare: {
    width: 40,
    height: 40,
    borderWidth: 3,
    borderRadius: RADII.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampedTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  changeBtn: {
    alignSelf: 'center',
    paddingHorizontal: 12,
  },
  lockIconBox: {
    width: TOUCH.minTarget,
    height: TOUCH.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoFloatingWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 76,
    zIndex: 10,
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
    backgroundColor: COLORS.page,
  },
});
