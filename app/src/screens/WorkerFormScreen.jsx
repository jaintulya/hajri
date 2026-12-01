import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialIcons } from '@expo/vector-icons';
import { apiFetch } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  getTodayKolkataLocal,
  isValidYMD,
  pickerDateToYMD,
  previewCycleDetails,
  ymdToPickerDate,
} from '../utils/format';
import { confirmDeleteWorker } from '../utils/workerActions';
import { COLORS, RADII, SHADOW, SPACING, TOUCH, TYPE } from '../theme';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { SegmentedTabs } from '../components/LedgerUI';

export function WorkerFormScreen({ navigation, route }) {
  const editingWorker = route.params?.worker || null;
  const isEditing = Boolean(editingWorker);
  const isLockedCycleFields = Boolean(editingWorker && editingWorker.hasSettlements);

  const { t, fonts, language, type } = useLanguage();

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

  useEffect(() => {
    navigation.setOptions({
      title: isEditing ? t.workerForm.editTitle : t.workerForm.addTitle,
    });
  }, [navigation, isEditing, t.workerForm.addTitle, t.workerForm.editTitle]);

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
    setCategory(nextCat);
    if (selectedRoleChip !== 'other') {
      const nextChips = t.roles[nextCat];
      setSelectedRoleChip(nextChips[0]);
    }
  }

  function handleCycleModeSelect(mode) {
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
    try {
      if (isEditing) {
        await apiFetch(`/api/workers/${editingWorker.id}`, {
          method: 'PUT',
          language,
          body: payload,
        });
      } else {
        await apiFetch('/api/workers', {
          method: 'POST',
          language,
          body: payload,
        });
      }
      navigation.goBack();
    } catch (err) {
      setServerError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setSubmitting(false);
    }
  }

  function handleMarkLeftConfirm(chosenLeftDate) {
    if (submitting || !editingWorker) return;
    Alert.alert(
      formatTemplate(t.workerForm.markLeftConfirmTitle, { name: editingWorker.name }),
      formatTemplate(t.workerForm.markLeftConfirmBody, {
        date: formatDateShort(chosenLeftDate, { includeYear: true, language }),
      }),
      [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.workerForm.markLeftConfirmAction,
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true);
            setServerError('');
            try {
              await apiFetch(`/api/workers/${editingWorker.id}/left`, {
                method: 'POST',
                language,
                body: { leftDate: chosenLeftDate },
              });
              navigation.goBack();
            } catch (err) {
              setServerError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  }

  function handleRejoinConfirm() {
    if (submitting || !editingWorker) return;
    Alert.alert(
      formatTemplate(t.workerForm.rejoinConfirmTitle, { name: editingWorker.name }),
      t.workerForm.rejoinConfirmBody,
      [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.workerForm.rejoinConfirmAction,
          onPress: async () => {
            setSubmitting(true);
            setServerError('');
            try {
              await apiFetch(`/api/workers/${editingWorker.id}/rejoin`, {
                method: 'POST',
                language,
              });
              navigation.goBack();
            } catch (err) {
              setServerError(err && err.message ? err.message : t.common.unexpectedError);
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  }

  return (
    <ScreenContainer>
      {serverError ? (
        <View style={styles.bannerGap}>
          <InlineBanner tone="error" message={serverError} />
        </View>
      ) : null}

      {/* Section 1: Staff details */}
      <Text style={[styles.sectionHeader, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.workerForm.sectionDetails}
      </Text>
      <View style={[styles.panel, SHADOW.card]}>
        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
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

        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
          {t.workerForm.roleLabel}
        </Text>
        <View style={styles.chipWrap}>
          {roleChips.map((roleLabel) => {
            const selected = selectedRoleChip === roleLabel;
            return (
              <Pressable
                key={roleLabel}
                onPress={() => {
                  setSelectedRoleChip(roleLabel);
                  if (fieldErrors.role) setFieldErrors((e) => ({ ...e, role: null }));
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surfaceElevated,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
                      fontFamily: fonts.semiBold,
                      fontSize: type.label,
                    },
                  ]}
                >
                  {roleLabel}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => {
              setSelectedRoleChip('other');
              if (fieldErrors.role) setFieldErrors((e) => ({ ...e, role: null }));
            }}
            style={[
              styles.chip,
              {
                backgroundColor: selectedRoleChip === 'other' ? COLORS.primary : COLORS.surfaceElevated,
                borderColor: selectedRoleChip === 'other' ? COLORS.primary : COLORS.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: selectedRoleChip === 'other' ? COLORS.surface : COLORS.ink,
                  fontFamily: fonts.semiBold,
                  fontSize: type.label,
                },
              ]}
            >
              {t.roles.other}
            </Text>
          </Pressable>
        </View>
        {fieldErrors.role && selectedRoleChip !== 'other' ? (
          <Text style={[styles.errorText, { fontFamily: fonts.medium, fontSize: type.label }]}>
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
      <Text style={[styles.sectionHeader, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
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
          <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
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
                backgroundColor: isLockedCycleFields ? COLORS.rowAlt : COLORS.surface,
                borderColor: fieldErrors.startDate ? COLORS.absent : COLORS.border,
              },
            ]}
          >
            <MaterialIcons name="calendar-today" size={19} color={COLORS.primary} />
            <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {formatDateShort(startDate, { includeYear: true, language })}
            </Text>
            {!isLockedCycleFields ? (
              <Text style={[styles.changeDateText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
                {t.workerForm.pickDate}
              </Text>
            ) : null}
          </Pressable>
          <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
            {t.workerForm.startDateHelp}
          </Text>
          {fieldErrors.startDate ? (
            <Text style={[styles.errorText, { fontFamily: fonts.medium, fontSize: type.label }]}>
              {fieldErrors.startDate}
            </Text>
          ) : null}
        </View>

        {showStartPicker ? (
          <DateTimePicker
            value={ymdToPickerDate(startDate)}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, pickedDate) => {
              setShowStartPicker(false);
              if (event.type === 'set' && pickedDate) {
                const nextStart = pickerDateToYMD(pickedDate);
                setStartDate(nextStart);
                if (matchStartDay) {
                  setCycleStartDay(String(Number(nextStart.slice(8, 10))));
                  if (fieldErrors.cycleStartDay) {
                    setFieldErrors((e) => ({ ...e, cycleStartDay: null }));
                  }
                }
                if (fieldErrors.startDate) setFieldErrors((e) => ({ ...e, startDate: null }));
              }
            }}
          />
        ) : null}

        {!isLockedCycleFields ? (
          <>
            <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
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
            <Text style={[styles.ratePreviewText, { fontFamily: fonts.semiBold, fontSize: type.label }]}>
              {cycleHelperText}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Section 3: Weekly Off */}
      <Text style={[styles.sectionHeader, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.workerForm.sectionWeeklyOff}
      </Text>
      <View style={[styles.panel, SHADOW.card]}>
        <View style={styles.chipWrap}>
          <Pressable
            onPress={() => setWeeklyOff(null)}
            style={[
              styles.chip,
              {
                backgroundColor: weeklyOff === null ? COLORS.primary : COLORS.surfaceElevated,
                borderColor: weeklyOff === null ? COLORS.primary : COLORS.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: weeklyOff === null ? COLORS.surface : COLORS.ink,
                  fontFamily: fonts.semiBold,
                  fontSize: type.label,
                },
              ]}
            >
              {t.workerForm.noWeeklyOff}
            </Text>
          </Pressable>
          {t.daysShort.map((dayName, idx) => {
            const selected = weeklyOff === idx;
            return (
              <Pressable
                key={dayName}
                onPress={() => setWeeklyOff(idx)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surfaceElevated,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
                      fontFamily: fonts.semiBold,
                      fontSize: type.label,
                    },
                  ]}
                >
                  {dayName}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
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

      {/* Lifecycle Actions when editing */}
      {isEditing && !editingWorker.leftDate ? (
        <View style={[styles.panel, SHADOW.card, styles.lifecycleCard]}>
          <Text style={[styles.leftTitle, { fontFamily: fonts.bold, fontSize: type.title }]}>
            {t.workerForm.markLeftTitle}
          </Text>
          <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
            {t.workerForm.markLeftHelp}
          </Text>

          <Pressable
            onPress={() => setShowLeftPicker(true)}
            style={[styles.dateBtn, { marginTop: SPACING.sm }]}
          >
            <MaterialIcons name="event" size={19} color={COLORS.absent} />
            <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {formatDateShort(leftDateDraft, { includeYear: true, language })}
            </Text>
            <Text style={[styles.changeDateText, { color: COLORS.absent, fontFamily: fonts.semiBold, fontSize: type.label }]}>
              {t.workerForm.pickDate}
            </Text>
          </Pressable>

          {showLeftPicker ? (
            <DateTimePicker
              value={ymdToPickerDate(leftDateDraft)}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(event, pickedDate) => {
                setShowLeftPicker(false);
                if (event.type === 'set' && pickedDate) {
                  setLeftDateDraft(pickerDateToYMD(pickedDate));
                }
              }}
            />
          ) : null}

          <PrimaryButton
            label={t.workerForm.markLeftButton}
            onPress={() => handleMarkLeftConfirm(leftDateDraft)}
            variant="subtleDanger"
            size="sm"
            disabled={submitting}
            icon="person-off"
            style={styles.actionGap}
          />
        </View>
      ) : isEditing && editingWorker.leftDate ? (
        <View style={[styles.panel, SHADOW.card, styles.lifecycleCard]}>
          <Text style={[styles.rejoinTitle, { fontFamily: fonts.bold, fontSize: type.title }]}>
            {t.workerForm.rejoinTitle}
          </Text>
          <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
            {t.workerForm.rejoinHelp}
          </Text>
          <PrimaryButton
            label={t.workerForm.rejoinButton}
            onPress={handleRejoinConfirm}
            variant="soft"
            size="sm"
            disabled={submitting}
            icon="person-add"
            style={styles.actionGap}
          />
        </View>
      ) : null}

      {isEditing ? (
        <PrimaryButton
          label={t.workerForm.deleteWorkerButton}
          onPress={() =>
            confirmDeleteWorker({
              worker: editingWorker,
              language,
              onStart: () => {
                setSubmitting(true);
                setServerError('');
              },
              onSuccess: () => navigation.popToTop(),
              onError: (msg) => setServerError(msg),
              onFinally: () => setSubmitting(false),
            })
          }
          variant="subtleDanger"
          size="sm"
          disabled={submitting}
          icon="delete-forever"
          style={styles.deleteBtn}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: SPACING.xs + 2,
    marginTop: SPACING.sm,
  },
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  bannerGap: {
    marginBottom: SPACING.md,
  },
  segmentGap: {
    marginBottom: SPACING.md,
  },
  fieldGroup: {
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    marginBottom: SPACING.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 3,
    marginBottom: SPACING.sm,
  },
  chip: {
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: TYPE.label,
  },
  dateBtn: {
    minHeight: TOUCH.minTarget + 4,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dateBtnText: {
    flex: 1,
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  changeDateText: {
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  helpText: {
    marginTop: SPACING.xs,
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    lineHeight: 20,
  },
  ratePreviewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm,
  },
  ratePreviewText: {
    flex: 1,
    fontSize: TYPE.label,
    color: COLORS.primary,
  },
  errorText: {
    marginTop: SPACING.xs,
    fontSize: TYPE.label,
    color: COLORS.absent,
  },
  saveBtn: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  lifecycleCard: {
    marginTop: SPACING.xs,
  },
  leftTitle: {
    fontSize: TYPE.title,
    color: COLORS.absent,
  },
  rejoinTitle: {
    fontSize: TYPE.title,
    color: COLORS.primary,
  },
  actionGap: {
    marginTop: SPACING.md,
  },
  deleteBtn: {
    marginBottom: SPACING.lg,
  },
});
