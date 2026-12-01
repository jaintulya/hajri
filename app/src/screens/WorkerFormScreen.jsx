import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useConfirm } from '../context/ConfirmContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  getTodayKolkataLocal,
  isValidYMD,
  previewCycleDetails,
} from '../utils/format';
import { triggerLightHaptic, useReduceMotion } from '../utils/feedback';
import { COLORS, RADII, SHADOW, TOUCH, getLineHeight } from '../theme';
import { CrossPlatformDatePicker } from '../components/CrossPlatformDatePicker';
import { FormField } from '../components/FormField';
import { BackArrowIcon } from '../components/HajriIcons';
import { PrimaryButton } from '../components/PrimaryButton';
import { InlineBanner } from '../components/ScreenContainer';
import { SegmentedTabs } from '../components/LedgerUI';

export function WorkerFormScreen({ navigation, route }) {
  const editingWorker = route.params?.worker || null;
  const isEditing = Boolean(editingWorker);
  const isLockedCycleFields = Boolean(editingWorker && editingWorker.hasSettlements);

  const { t, fonts, language, type } = useLanguage();
  const { showConfirm } = useConfirm();
  const reduceMotion = useReduceMotion();

  const initialCategory = editingWorker ? editingWorker.category : 'house';
  const initialRole = editingWorker ? editingWorker.role : t.roles[initialCategory][0];
  const presetRolesForInitial = t.roles[initialCategory];
  const startsAsOther = Boolean(editingWorker && !presetRolesForInitial.includes(initialRole));

  const [category, setCategory] = useState(initialCategory);
  const [selectedRoleChip, setSelectedRoleChip] = useState(
    startsAsOther ? 'other' : initialRole
  );
  const [customRole, setCustomRole] = useState(startsAsOther ? initialRole : '');
  const [name, setName] = useState(editingWorker ? editingWorker.name : '');
  const [mobile, setMobile] = useState(editingWorker?.mobile || '');

  const initialStartDate = editingWorker ? editingWorker.startDate : getTodayKolkataLocal();
  const initialStartDay = String(Number(initialStartDate.slice(8, 10)));
  const initialCycleDay = editingWorker ? String(editingWorker.cycleStartDay) : initialStartDay;

  const [monthlySalary, setMonthlySalary] = useState(
    editingWorker ? String(editingWorker.monthlySalary) : ''
  );
  const [startDate, setStartDate] = useState(initialStartDate);
  const [cycleStartDay, setCycleStartDay] = useState(initialCycleDay);
  const [matchStartDay, setMatchStartDay] = useState(
    !editingWorker || initialCycleDay === initialStartDay
  );
  const [weeklyOff, setWeeklyOff] = useState(
    editingWorker && editingWorker.weeklyOff !== null && editingWorker.weeklyOff !== undefined
      ? editingWorker.weeklyOff
      : null
  );

  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showLeftPicker, setShowLeftPicker] = useState(false);
  const [leftDateDraft, setLeftDateDraft] = useState(() => getTodayKolkataLocal());

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);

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

  const roleChips = t.roles[category] || t.roles.house;
  const resolvedRole = selectedRoleChip === 'other' ? customRole.trim() : selectedRoleChip;

  const cycleDetails = useMemo(
    () => previewCycleDetails(cycleStartDay, startDate, language),
    [cycleStartDay, startDate, language]
  );

  const cycleHelperText = useMemo(() => {
    if (!cycleDetails) return null;
    const salaryInt = /^\d+$/.test(monthlySalary) ? Number(monthlySalary) : 0;
    if (salaryInt > 0) {
      return formatTemplate(t.workerForm.cyclePreviewWithRate, {
        range: cycleDetails.label,
        days: cycleDetails.cycleDays,
        rate: formatPerDayRate(salaryInt, cycleDetails.cycleDays),
      });
    }
    return formatTemplate(t.workerForm.cyclePreview, {
      range: cycleDetails.label,
      days: cycleDetails.cycleDays,
    });
  }, [cycleDetails, monthlySalary, t.workerForm.cyclePreview, t.workerForm.cyclePreviewWithRate]);

  function handleSelectCategory(nextCat) {
    if (nextCat === category) return;
    triggerLightHaptic();
    setCategory(nextCat);
    if (selectedRoleChip !== 'other') {
      const nextChips = t.roles[nextCat];
      setSelectedRoleChip(nextChips[0]);
    }
  }

  function handleCycleModeSelect(mode) {
    triggerLightHaptic();
    if (mode === 'dateToDate') {
      setMatchStartDay(true);
      setCycleStartDay(String(Number(startDate.slice(8, 10))));
    } else {
      setMatchStartDay(false);
      setCycleStartDay('1');
    }
    if (fieldErrors.cycleStartDay) {
      setFieldErrors((e) => ({ ...e, cycleStartDay: null }));
    }
  }

  async function handleSave() {
    if (submitting) return;
    setServerError('');

    const errors = {};
    const trimmedName = name.trim();
    if (!trimmedName) errors.name = t.workerForm.errors.nameRequired;
    if (!resolvedRole) errors.role = t.workerForm.errors.roleRequired;
    if (mobile && !/^\d{10}$/.test(mobile)) {
      errors.mobile = t.workerForm.errors.mobileInvalid;
    }
    const salaryInt = /^\d+$/.test(monthlySalary) ? Number(monthlySalary) : 0;
    if (!Number.isInteger(salaryInt) || salaryInt <= 0) {
      errors.monthlySalary = t.workerForm.errors.salaryInvalid;
    }
    const cycleDayInt = /^\d+$/.test(cycleStartDay) ? Number(cycleStartDay) : 0;
    if (!Number.isInteger(cycleDayInt) || cycleDayInt < 1 || cycleDayInt > 31) {
      errors.cycleStartDay = t.workerForm.errors.cycleDayInvalid;
    }
    if (!isValidYMD(startDate)) {
      errors.startDate = t.workerForm.errors.startDateInvalid;
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = {
      name: trimmedName,
      mobile: mobile || null,
      category,
      role: resolvedRole,
      monthlySalary: salaryInt,
      cycleStartDay: cycleDayInt,
      startDate,
      weeklyOff,
    };

    setSubmitting(true);
    setSlowRequest(false);
    try {
      if (isEditing) {
        await apiFetch(`/api/workers/${editingWorker.id}`, {
          method: 'PUT',
          language,
          body: payload,
          onSlowChange: setSlowRequest,
        });
      } else {
        await apiFetch('/api/workers', {
          method: 'POST',
          language,
          body: payload,
          onSlowChange: setSlowRequest,
        });
      }
      navigation.goBack();
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
      setSlowRequest(false);
    }
  }

  function handleMarkLeftConfirm(chosenLeftDate) {
    if (submitting || !editingWorker) return;
    showConfirm({
      title: formatTemplate(t.workerForm.markLeftConfirmTitle, { name: editingWorker.name }),
      message: formatTemplate(t.workerForm.markLeftConfirmBody, {
        date: formatDateShort(chosenLeftDate, { includeYear: true, language }),
      }),
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.workerForm.markLeftConfirmAction,
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true);
            setSlowRequest(false);
            setServerError('');
            try {
              await apiFetch(`/api/workers/${editingWorker.id}/left`, {
                method: 'POST',
                language,
                body: { leftDate: chosenLeftDate },
                onSlowChange: setSlowRequest,
              });
              navigation.goBack();
            } catch (err) {
              setServerError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setSubmitting(false);
              setSlowRequest(false);
            }
          },
        },
      ],
    });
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

          <View style={styles.headerTitleCol}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.extraBold,
                fontSize: type.workerName + 2,
                lineHeight: getLineHeight(type.workerName + 2, language),
                color: COLORS.textOnBlue,
              }}
            >
              {isEditing ? t.workerForm.editTitle : t.workerForm.addTitle}
            </Text>
            {isEditing && editingWorker ? (
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.regular,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.textOnBlueMuted,
                }}
              >
                {editingWorker.name} • {editingWorker.role}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.sheetBody, sheetAnimatedStyle]}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {slowRequest ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="info" message={t.common.connectingSlow} iconName="schedule" />
              </View>
            ) : null}

            {serverError ? (
              <View style={styles.bannerGap}>
                <InlineBanner tone="error" message={serverError} />
              </View>
            ) : null}

            {/* Section 1: Staff details */}
            <Text
              style={[
                styles.sectionHeader,
                {
                  fontFamily: fonts.bold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                },
              ]}
            >
              {t.workerForm.sectionDetails}
            </Text>
            <View style={[styles.panel, SHADOW.card]}>
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {t.workerForm.categoryLabel}
              </Text>
              <SegmentedTabs
                value={category}
                onChange={handleSelectCategory}
                style={styles.segmentGap}
                items={[
                  { key: 'house', label: t.common.house, icon: 'home' },
                  { key: 'business', label: t.common.business, icon: 'store' },
                ]}
              />

              <Text
                style={[
                  styles.fieldLabel,
                  {
                    fontFamily: fonts.semiBold,
                    fontSize: type.label,
                    lineHeight: getLineHeight(type.label, language),
                  },
                ]}
              >
                {t.workerForm.roleLabel}
              </Text>
              <View style={styles.chipWrap}>
                {roleChips.map((roleLabel) => {
                  const selected = selectedRoleChip === roleLabel;
                  return (
                    <Pressable
                      key={roleLabel}
                      onPress={() => {
                        triggerLightHaptic();
                        setSelectedRoleChip(roleLabel);
                        if (fieldErrors.role) setFieldErrors((e) => ({ ...e, role: null }));
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? COLORS.primary : COLORS.inputBg,
                          borderColor: selected ? COLORS.primary : COLORS.inputBorder,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? COLORS.textOnBlue : COLORS.ink,
                          fontFamily: selected ? fonts.bold : fonts.semiBold,
                          fontSize: type.label,
                          lineHeight: getLineHeight(type.label, language),
                        }}
                      >
                        {roleLabel}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    setSelectedRoleChip('other');
                    if (fieldErrors.role) setFieldErrors((e) => ({ ...e, role: null }));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedRoleChip === 'other' }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor:
                        selectedRoleChip === 'other' ? COLORS.primary : COLORS.inputBg,
                      borderColor:
                        selectedRoleChip === 'other' ? COLORS.primary : COLORS.inputBorder,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selectedRoleChip === 'other' ? COLORS.textOnBlue : COLORS.ink,
                      fontFamily:
                        selectedRoleChip === 'other' ? fonts.bold : fonts.semiBold,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    }}
                  >
                    {t.roles.other}
                  </Text>
                </Pressable>
              </View>
              {fieldErrors.role && selectedRoleChip !== 'other' ? (
                <Text
                  style={[
                    styles.errorText,
                    {
                      fontFamily: fonts.medium,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    },
                  ]}
                >
                  {fieldErrors.role}
                </Text>
              ) : null}

              {selectedRoleChip === 'other' ? (
                <FormField
                  label={t.workerForm.customRoleLabel}
                  value={customRole}
                  onChangeText={(txt) => {
                    setCustomRole(txt);
                    if (fieldErrors.role) setFieldErrors((e) => ({ ...e, role: null }));
                  }}
                  placeholder={t.workerForm.customRolePlaceholder}
                  autoCapitalize="words"
                  maxLength={50}
                  error={fieldErrors.role}
                />
              ) : null}

              <FormField
                label={t.workerForm.nameLabel}
                value={name}
                onChangeText={(txt) => {
                  setName(txt);
                  if (fieldErrors.name) setFieldErrors((e) => ({ ...e, name: null }));
                }}
                placeholder={t.workerForm.namePlaceholder}
                autoCapitalize="words"
                maxLength={80}
                error={fieldErrors.name}
              />

              <FormField
                label={t.workerForm.mobileLabel}
                value={mobile}
                onChangeText={(txt) => {
                  setMobile(txt.replace(/\D/g, '').slice(0, 10));
                  if (fieldErrors.mobile) setFieldErrors((e) => ({ ...e, mobile: null }));
                }}
                placeholder={t.workerForm.mobilePlaceholder}
                keyboardType="number-pad"
                maxLength={10}
                error={fieldErrors.mobile}
              />
            </View>

            {/* Section 2: Salary & Date Cycle */}
            <Text
              style={[
                styles.sectionHeader,
                {
                  fontFamily: fonts.bold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                },
              ]}
            >
              {t.workerForm.sectionSchedule}
            </Text>
            <View style={[styles.panel, SHADOW.card]}>
              <FormField
                label={t.workerForm.salaryLabel}
                value={monthlySalary}
                onChangeText={(txt) => {
                  setMonthlySalary(txt.replace(/\D/g, ''));
                  if (fieldErrors.monthlySalary) {
                    setFieldErrors((e) => ({ ...e, monthlySalary: null }));
                  }
                }}
                placeholder={t.workerForm.salaryPlaceholder}
                keyboardType="number-pad"
                maxLength={8}
                error={fieldErrors.monthlySalary}
                helperText={isEditing ? t.workerForm.salaryEditNote : null}
              />

              {isLockedCycleFields ? (
                <View style={styles.bannerGap}>
                  <InlineBanner
                    tone="warning"
                    message={t.workerForm.lockedAfterPayment}
                    iconName="lock"
                  />
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      fontFamily: fonts.semiBold,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    },
                  ]}
                >
                  {t.workerForm.startDateLabel}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!isLockedCycleFields) setShowStartPicker(true);
                  }}
                  disabled={isLockedCycleFields}
                  accessibilityRole="button"
                  style={[
                    styles.dateBtn,
                    {
                      backgroundColor: isLockedCycleFields ? COLORS.disabledBg : COLORS.inputBg,
                      borderColor: fieldErrors.startDate ? COLORS.absent : COLORS.inputBorder,
                    },
                  ]}
                >
                  <MaterialIcons name="calendar-today" size={20} color={COLORS.primary} />
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: fonts.bold,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                      color: COLORS.ink,
                    }}
                  >
                    {formatDateShort(startDate, { includeYear: true, language })}
                  </Text>
                  {!isLockedCycleFields ? (
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: type.small,
                        lineHeight: getLineHeight(type.small, language),
                        color: COLORS.primary,
                      }}
                    >
                      {t.workerForm.pickDate}
                    </Text>
                  ) : null}
                </Pressable>
                <Text
                  style={{
                    marginTop: 6,
                    fontFamily: fonts.regular,
                    fontSize: type.small,
                    lineHeight: getLineHeight(type.small, language),
                    color: COLORS.secondaryInk,
                  }}
                >
                  {t.workerForm.startDateHelp}
                </Text>
                {fieldErrors.startDate ? (
                  <Text
                    style={[
                      styles.errorText,
                      {
                        fontFamily: fonts.medium,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                      },
                    ]}
                  >
                    {fieldErrors.startDate}
                  </Text>
                ) : null}
              </View>

              <CrossPlatformDatePicker
                visible={showStartPicker}
                valueYMD={startDate}
                onClose={() => setShowStartPicker(false)}
                onSelectYMD={(nextStart) => {
                  setStartDate(nextStart);
                  if (matchStartDay) {
                    setCycleStartDay(String(Number(nextStart.slice(8, 10))));
                    if (fieldErrors.cycleStartDay) {
                      setFieldErrors((e) => ({ ...e, cycleStartDay: null }));
                    }
                  }
                  if (fieldErrors.startDate) setFieldErrors((e) => ({ ...e, startDate: null }));
                }}
              />

              {!isLockedCycleFields ? (
                <>
                  <Text
                    style={[
                      styles.fieldLabel,
                      {
                        fontFamily: fonts.semiBold,
                        fontSize: type.label,
                        lineHeight: getLineHeight(type.label, language),
                      },
                    ]}
                  >
                    {t.workerForm.cycleModeLabel}
                  </Text>
                  <SegmentedTabs
                    value={matchStartDay ? 'dateToDate' : 'calendar'}
                    onChange={handleCycleModeSelect}
                    style={styles.segmentGap}
                    items={[
                      { key: 'dateToDate', label: t.workerForm.cycleModeDateToDate },
                      { key: 'calendar', label: t.workerForm.cycleModeCalendar },
                    ]}
                  />
                </>
              ) : null}

              <FormField
                label={t.workerForm.cycleStartDayLabel}
                value={cycleStartDay}
                onChangeText={(txt) => {
                  const digits = txt.replace(/\D/g, '').slice(0, 2);
                  setCycleStartDay(digits);
                  setMatchStartDay(digits === String(Number(startDate.slice(8, 10))));
                  if (fieldErrors.cycleStartDay) {
                    setFieldErrors((e) => ({ ...e, cycleStartDay: null }));
                  }
                }}
                placeholder={t.workerForm.cycleStartDayPlaceholder}
                keyboardType="number-pad"
                maxLength={2}
                editable={!isLockedCycleFields}
                error={fieldErrors.cycleStartDay}
              />

              {cycleHelperText ? (
                <View style={styles.ratePreviewPill}>
                  <MaterialIcons name="calculate" size={18} color={COLORS.primary} />
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: fonts.semiBold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.primary,
                    }}
                  >
                    {cycleHelperText}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Section 3: Weekly Off */}
            <Text
              style={[
                styles.sectionHeader,
                {
                  fontFamily: fonts.bold,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                },
              ]}
            >
              {t.workerForm.sectionWeeklyOff}
            </Text>
            <View style={[styles.panel, SHADOW.card]}>
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    setWeeklyOff(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: weeklyOff === null }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: weeklyOff === null ? COLORS.primary : COLORS.inputBg,
                      borderColor: weeklyOff === null ? COLORS.primary : COLORS.inputBorder,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: weeklyOff === null ? COLORS.textOnBlue : COLORS.ink,
                      fontFamily: weeklyOff === null ? fonts.bold : fonts.semiBold,
                      fontSize: type.label,
                      lineHeight: getLineHeight(type.label, language),
                    }}
                  >
                    {t.workerForm.noWeeklyOff}
                  </Text>
                </Pressable>
                {t.daysShort.map((dayName, idx) => {
                  const selected = weeklyOff === idx;
                  return (
                    <Pressable
                      key={dayName}
                      onPress={() => {
                        triggerLightHaptic();
                        setWeeklyOff(idx);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? COLORS.primary : COLORS.inputBg,
                          borderColor: selected ? COLORS.primary : COLORS.inputBorder,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? COLORS.textOnBlue : COLORS.ink,
                          fontFamily: selected ? fonts.bold : fonts.semiBold,
                          fontSize: type.label,
                          lineHeight: getLineHeight(type.label, language),
                        }}
                      >
                        {dayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text
                style={{
                  fontFamily: fonts.regular,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.secondaryInk,
                }}
              >
                {t.workerForm.weeklyOffHelp}
              </Text>
            </View>

            <PrimaryButton
              label={isEditing ? t.workerForm.saveEdit : t.workerForm.saveAdd}
              onPress={handleSave}
              loading={submitting}
              icon="check"
              style={styles.saveBtn}
            />

            {/* Mark Worker Left when editing an active worker */}
            {isEditing && !editingWorker.leftDate ? (
              <View style={[styles.panel, SHADOW.card, styles.lifecycleCard]}>
                <Text
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: type.title,
                    lineHeight: getLineHeight(type.title, language),
                    color: COLORS.absent,
                  }}
                >
                  {t.workerForm.markLeftTitle}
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
                  {t.workerForm.markLeftHelp}
                </Text>

                <Pressable
                  onPress={() => setShowLeftPicker(true)}
                  accessibilityRole="button"
                  style={[styles.dateBtn, { marginTop: 12, borderColor: COLORS.dangerBorder }]}
                >
                  <MaterialIcons name="event" size={20} color={COLORS.absent} />
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: fonts.bold,
                      fontSize: type.body,
                      lineHeight: getLineHeight(type.body, language),
                      color: COLORS.ink,
                    }}
                  >
                    {formatDateShort(leftDateDraft, { includeYear: true, language })}
                  </Text>
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: type.small,
                      lineHeight: getLineHeight(type.small, language),
                      color: COLORS.absent,
                    }}
                  >
                    {t.workerForm.pickDate}
                  </Text>
                </Pressable>

                <CrossPlatformDatePicker
                  visible={showLeftPicker}
                  valueYMD={leftDateDraft}
                  onClose={() => setShowLeftPicker(false)}
                  onSelectYMD={(pickedYmd) => setLeftDateDraft(pickedYmd)}
                />

                <PrimaryButton
                  label={t.workerForm.markLeftButton}
                  onPress={() => handleMarkLeftConfirm(leftDateDraft)}
                  variant="danger"
                  disabled={submitting}
                  icon="person-off"
                  style={styles.actionGap}
                />
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
  },
  flex: {
    flex: 1,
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
    gap: 12,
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
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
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
    paddingTop: 16,
    paddingBottom: 32,
  },
  bannerGap: {
    marginBottom: 12,
  },
  sectionHeader: {
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 16,
    marginBottom: 16,
  },
  fieldLabel: {
    color: COLORS.ink,
    marginBottom: 8,
  },
  segmentGap: {
    marginBottom: 14,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fieldGroup: {
    marginBottom: 14,
  },
  dateBtn: {
    minHeight: TOUCH.field,
    borderWidth: 1.5,
    borderColor: COLORS.inputBorder,
    borderRadius: RADII.md,
    backgroundColor: COLORS.inputBg,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratePreviewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    marginTop: 6,
    color: COLORS.absent,
  },
  saveBtn: {
    marginBottom: 16,
  },
  lifecycleCard: {
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
  actionGap: {
    marginTop: 14,
  },
});
