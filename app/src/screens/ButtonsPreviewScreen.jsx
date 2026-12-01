import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { AttendanceButtons } from '../components/AttendanceButtons';
import { FormField } from '../components/FormField';
import { BackArrowIcon } from '../components/HajriIcons';
import { LanguagePickerModal } from '../components/LedgerUI';
import { PaymentMethodSelector } from '../components/PaymentMethodSelector';
import { FilterPills, HeaderButton, PrimaryButton } from '../components/PrimaryButton';
import { UndoBar } from '../components/UndoBar';

function SectionLabel({ label }) {
  const { fonts, language, type } = useLanguage();
  const size = type.small;
  return (
    <Text
      style={[
        styles.sectionLabel,
        {
          fontSize: size,
          lineHeight: getLineHeight(size, language),
          fontFamily: fonts.bold,
        },
      ]}
    >
      {label}
    </Text>
  );
}

/**
 * Step 1 preview screen matching section "4. Buttons, fields and states" of hajri-design-reference.html,
 * with live language (EN / HI / GU) and text size switches to verify Anek fonts on phone.
 */
export function ButtonsPreviewScreen({ navigation }) {
  const { t, fonts, language, textSize, setTextSize, type } = useLanguage();

  const [langModalVisible, setLangModalVisible] = useState(false);
  const [idleMark, setIdleMark] = useState(null);
  const [activeMark, setActiveMark] = useState('half');
  const [filterVal, setFilterVal] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [emptyFieldVal, setEmptyFieldVal] = useState('');
  const [typingFieldVal, setTypingFieldVal] = useState('Sunita');
  const [errorFieldVal, setErrorFieldVal] = useState('0');
  const [undone, setUndone] = useState(false);

  const langChipLabel = language === 'hi' ? 'हिं ▾' : language === 'gu' ? 'ગુજ ▾' : 'EN ▾';
  const sizeChipLabel = `${t.preview.textSizeShort}: ${textSize === 'large' ? 'A+' : 'A'}`;
  const headerTitleSize = type.headerTitle;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.topActions}>
          {navigation.canGoBack() ? (
            <HeaderButton
              leftIcon={<BackArrowIcon color={COLORS.textOnBlue} size={20} />}
              accessibilityLabel={t.common.prev}
              onPress={() => navigation.goBack()}
            />
          ) : (
            <View />
          )}

          <View style={styles.headerRight}>
            <HeaderButton
              label={sizeChipLabel}
              accessibilityLabel={t.settings.textSizeLabel}
              onPress={() => setTextSize(textSize === 'large' ? 'normal' : 'large')}
            />
            <HeaderButton
              label={langChipLabel}
              accessibilityLabel={t.today.chooseLanguageTitle}
              onPress={() => setLangModalVisible(true)}
            />
          </View>
        </View>

        <Text
          style={[
            styles.headerTitle,
            {
              fontSize: headerTitleSize,
              lineHeight: getLineHeight(headerTitleSize, language),
              fontFamily: fonts.bold,
            },
          ]}
        >
          {t.preview.title}
        </Text>
      </View>

      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.section}>
          <SectionLabel label={t.preview.mainSection} />
          <View style={styles.stack}>
            <PrimaryButton
              label={t.preview.saveWorker}
              icon="check"
              onPress={() => setUndone(false)}
            />
            <PrimaryButton
              label={t.preview.pressedState}
              forcePressed
              icon="check"
              onPress={() => {}}
            />
            <PrimaryButton
              label={t.preview.saveWorker}
              savingLabel={t.preview.savingState}
              loading
              onPress={() => {}}
            />
            <PrimaryButton
              label={t.preview.disabledState}
              disabled
              onPress={() => {}}
            />
          </View>
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.otherSection} />
          <View style={styles.stack}>
            <PrimaryButton
              label={t.preview.addWorker}
              variant="outlined"
              icon="plus"
              onPress={() => {}}
            />
            <PrimaryButton
              label={t.preview.addAdvance}
              variant="outlined"
              icon="plus"
              onPress={() => {}}
            />
            <PrimaryButton
              label={t.preview.changeAction}
              variant="text"
              onPress={() => {}}
            />
            <PrimaryButton
              label={t.preview.deleteWorker}
              variant="danger"
              onPress={() => {}}
            />
          </View>
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.attendanceSection} />
          <View style={styles.stack}>
            <AttendanceButtons
              selectedStatus={idleMark}
              onSelect={(key) => setIdleMark((prev) => (prev === key ? null : key))}
            />
            <AttendanceButtons
              selectedStatus={activeMark}
              onSelect={(key) => setActiveMark((prev) => (prev === key ? null : key))}
            />
          </View>
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.filtersSection} />
          <FilterPills
            value={filterVal}
            onChange={setFilterVal}
            items={[
              { key: 'all', label: `${t.common.all} 4` },
              { key: 'house', label: `${t.common.house} 3` },
              { key: 'business', label: `${t.common.business} 1` },
            ]}
          />
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.paymentSection} />
          <PaymentMethodSelector
            value={paymentMethod}
            onChange={setPaymentMethod}
            items={[
              { key: 'cash', label: t.paymentMethods.cash },
              { key: 'upi', label: t.paymentMethods.upi },
              { key: 'bank', label: t.paymentMethods.bank },
            ]}
          />
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.fieldsSection} />
          <FormField
            label={t.preview.fieldEmptyLabel}
            value={emptyFieldVal}
            onChangeText={setEmptyFieldVal}
            placeholder={t.preview.fieldEmptyPlaceholder}
          />
          <FormField
            label={t.preview.fieldTypingLabel}
            value={typingFieldVal}
            onChangeText={setTypingFieldVal}
            forceFocused
          />
          <FormField
            label={t.preview.fieldErrorLabel}
            value={errorFieldVal}
            onChangeText={setErrorFieldVal}
            keyboardType="number-pad"
            error={t.preview.fieldErrorMessage}
          />
        </View>

        <View style={styles.section}>
          <SectionLabel label={t.preview.undoSection} />
          <UndoBar
            message={undone ? t.preview.undoRestoredSample : t.preview.undoSample}
            undoLabel={t.today.undo}
            onUndo={() => setUndone((v) => !v)}
          />
        </View>
      </ScrollView>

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
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm + 4,
    paddingBottom: SPACING.md + 4,
    gap: 10,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: COLORS.textOnBlue,
  },
  page: {
    flex: 1,
    backgroundColor: COLORS.page,
  },
  content: {
    paddingHorizontal: SPACING.md,
    paddingTop: 20,
    paddingBottom: SPACING.xl,
    gap: 18,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    color: COLORS.secondaryInk,
  },
  stack: {
    gap: 10,
  },
});
