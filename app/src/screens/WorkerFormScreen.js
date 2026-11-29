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
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  getTodayKolkataLocal,
  isValidYMD,
  pickerDateToYMD,
  previewCycleLabel,
  ymdToPickerDate,
} from '../utils/format';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';

export function WorkerFormScreen({ navigation, route }) {
  const editingWorker = route.params?.worker || null;
  const isEditing = Boolean(editingWorker);
  const isLockedCycleFields = Boolean(editingWorker && editingWorker.hasSettlements);

  const { token } = useAuth();
  const { t, fonts, language } = useLanguage();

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
  const [monthlySalary, setMonthlySalary] = useState(
    editingWorker ? String(editingWorker.monthlySalary) : ''
  );
  const [cycleStartDay, setCycleStartDay] = useState(
    editingWorker ? String(editingWorker.cycleStartDay) : '1'
  );
  const [startDate, setStartDate] = useState(
    editingWorker ? editingWorker.startDate : getTodayKolkataLocal()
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

  const cyclePreview = useMemo(
    () => previewCycleLabel(cycleStartDay, startDate, language),
    [cycleStartDay, startDate, language]
  );

  function handleSelectCategory(nextCat) {
    if (nextCat === category) return;
    setCategory(nextCat);
    if (selectedRoleChip !== 'other') {
      const nextChips = t.roles[nextCat];
      setSelectedRoleChip(nextChips[0]);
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
          token,
          language,
          body: payload,
        });
      } else {
        await apiFetch('/api/workers', {
          method: 'POST',
          token,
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
                token,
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

  return (
    <ScreenContainer>
      <View style={styles.panel}>
        {serverError ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone="error" message={serverError} />
          </View>
        ) : null}

        {/* Work type */}
        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
          {t.workerForm.categoryLabel}
        </Text>
        <View style={styles.twoColRow}>
          {[
            { key: 'house', label: t.common.house, icon: 'home' },
            { key: 'business', label: t.common.business, icon: 'store' },
          ].map((item) => {
            const selected = category === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => handleSelectCategory(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surface,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <MaterialIcons
                  name={item.icon}
                  size={20}
                  color={selected ? COLORS.surface : COLORS.ink}
                />
                <Text
                  style={[
                    styles.toggleBtnText,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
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

        {/* Role chips + Other */}
        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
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
                    backgroundColor: selected ? COLORS.primary : COLORS.surface,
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
                backgroundColor: selectedRoleChip === 'other' ? COLORS.primary : COLORS.surface,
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
                },
              ]}
            >
              {t.roles.other}
            </Text>
          </Pressable>
        </View>
        {fieldErrors.role && selectedRoleChip !== 'other' ? (
          <Text style={[styles.errorText, { fontFamily: fonts.medium }]}>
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

        <FormField
          label={t.workerForm.cycleStartDayLabel}
          value={cycleStartDay}
          onChangeText={(txt) => {
            setCycleStartDay(txt.replace(/\D/g, '').slice(0, 2));
            if (fieldErrors.cycleStartDay) {
              setFieldErrors((e) => ({ ...e, cycleStartDay: null }));
            }
          }}
          placeholder={t.workerForm.cycleStartDayPlaceholder}
          keyboardType="number-pad"
          maxLength={2}
          editable={!isLockedCycleFields}
          error={fieldErrors.cycleStartDay}
          helperText={
            cyclePreview
              ? formatTemplate(t.workerForm.cyclePreview, { range: cyclePreview })
              : null
          }
        />

        {/* Start counting from */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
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
            <MaterialIcons name="calendar-today" size={20} color={COLORS.primary} />
            <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold }]}>
              {formatDateShort(startDate, { includeYear: true, language })}
            </Text>
            {!isLockedCycleFields ? (
              <Text style={[styles.changeDateText, { fontFamily: fonts.semiBold }]}>
                {t.workerForm.pickDate}
              </Text>
            ) : null}
          </Pressable>
          <Text style={[styles.helpText, { fontFamily: fonts.regular }]}>
            {t.workerForm.startDateHelp}
          </Text>
          {fieldErrors.startDate ? (
            <Text style={[styles.errorText, { fontFamily: fonts.medium }]}>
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
                setStartDate(pickerDateToYMD(pickedDate));
                if (fieldErrors.startDate) setFieldErrors((e) => ({ ...e, startDate: null }));
              }
            }}
          />
        ) : null}

        {/* Weekly off day */}
        <Text style={[styles.fieldLabel, { fontFamily: fonts.semiBold }]}>
          {t.workerForm.weeklyOffLabel}
        </Text>
        <View style={styles.chipWrap}>
          <Pressable
            onPress={() => setWeeklyOff(null)}
            style={[
              styles.chip,
              {
                backgroundColor: weeklyOff === null ? COLORS.primary : COLORS.surface,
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
                },
              ]}
            >
              {t.common.none}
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
                    backgroundColor: selected ? COLORS.primary : COLORS.surface,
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
                    },
                  ]}
                >
                  {dayName}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton
          label={isEditing ? t.workerForm.saveEdit : t.workerForm.saveAdd}
          onPress={handleSave}
          loading={submitting}
          icon="check"
          style={styles.saveBtn}
        />
      </View>

      {isEditing && !editingWorker.leftDate ? (
        <View style={styles.leftPanel}>
          <Text style={[styles.leftTitle, { fontFamily: fonts.bold }]}>
            {t.workerForm.markLeftTitle}
          </Text>
          <Text style={[styles.helpText, { fontFamily: fonts.regular }]}>
            {t.workerForm.markLeftHelp}
          </Text>

          <Pressable
            onPress={() => setShowLeftPicker(true)}
            style={[styles.dateBtn, { marginTop: SPACING.sm }]}
          >
            <MaterialIcons name="event" size={20} color={COLORS.absent} />
            <Text style={[styles.dateBtnText, { fontFamily: fonts.semiBold }]}>
              {formatDateShort(leftDateDraft, { includeYear: true, language })}
            </Text>
            <Text style={[styles.changeDateText, { color: COLORS.absent, fontFamily: fonts.semiBold }]}>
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
            variant="danger"
            disabled={submitting}
            icon="person-off"
            style={styles.markLeftBtn}
          />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    padding: SPACING.md,
  },
  bannerGap: {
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
  twoColRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  toggleBtn: {
    flex: 1,
    minHeight: TOUCH.minTarget + 4,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
  },
  toggleBtnText: {
    fontSize: TYPE.body,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  chip: {
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1.5,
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
    borderRadius: RADIUS,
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
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    lineHeight: 21,
  },
  errorText: {
    marginTop: SPACING.xs,
    fontSize: TYPE.label,
    color: COLORS.absent,
  },
  saveBtn: {
    marginTop: SPACING.sm,
  },
  leftPanel: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.absent,
    borderRadius: RADIUS,
    padding: SPACING.md,
  },
  leftTitle: {
    fontSize: TYPE.title,
    color: COLORS.absent,
  },
  markLeftBtn: {
    marginTop: SPACING.md,
  },
});
