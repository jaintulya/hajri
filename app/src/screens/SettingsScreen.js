import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGES as LANG_OPTIONS } from '../strings';
import { COLORS, RADIUS, SPACING, TOUCH, TYPE } from '../theme';
import { ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';

export function SettingsScreen({ navigation }) {
  const { clearAllData } = useAuth();
  const { language, setLanguage, t, fonts } = useLanguage();
  const [clearing, setClearing] = useState(false);

  function confirmClearData() {
    if (clearing) return;
    Alert.alert(t.settings.clearDataConfirmTitle, t.settings.clearDataConfirmBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.settings.clearDataConfirmAction,
        style: 'destructive',
        onPress: async () => {
          setClearing(true);
          try {
            await clearAllData();
            navigation.navigate('TodayTab');
          } finally {
            setClearing(false);
          }
        },
      },
    ]);
  }

  return (
    <ScreenContainer>
      <Text style={[styles.pageTitle, { fontFamily: fonts.bold }]}>{t.settings.title}</Text>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.semiBold }]}>
        {t.settings.accountSection}
      </Text>
      <View style={styles.sectionBox}>
        <View style={styles.infoRow}>
          <Text style={[styles.rowKey, { fontFamily: fonts.regular }]}>
            {t.settings.modeLabel}
          </Text>
          <Text style={[styles.rowVal, { fontFamily: fonts.semiBold }]}>
            {t.settings.modeGuest}
          </Text>
        </View>
        <View style={[styles.infoRow, styles.rowDivider]}>
          <Text style={[styles.rowKey, { fontFamily: fonts.regular }]}>
            {t.settings.storageLabel}
          </Text>
          <Text style={[styles.rowVal, { fontFamily: fonts.semiBold }]}>
            {t.settings.storageDevice}
          </Text>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.semiBold }]}>
        {t.settings.languageSection}
      </Text>
      <View style={styles.sectionBox}>
        <Text style={[styles.helpText, { fontFamily: fonts.regular }]}>
          {t.settings.languageHelp}
        </Text>
        <View style={styles.langRow}>
          {LANG_OPTIONS.map((item) => {
            const selected = language === item.code;
            return (
              <Pressable
                key={item.code}
                onPress={() => setLanguage(item.code)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.langBtn,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surface,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                  },
                ]}
              >
                <MaterialIcons
                  name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={20}
                  color={selected ? COLORS.surface : COLORS.secondaryInk}
                />
                <Text
                  style={[
                    styles.langLabel,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
                      fontFamily: fonts.semiBold,
                    },
                  ]}
                >
                  {item.nativeLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.semiBold }]}>
        {t.settings.aboutSection}
      </Text>
      <View style={styles.sectionBox}>
        <Text style={[styles.aboutText, { fontFamily: fonts.regular }]}>
          {t.settings.aboutText}
        </Text>
        <Text style={[styles.versionText, { fontFamily: fonts.medium }]}>
          {t.settings.versionLabel}
        </Text>
      </View>

      <PrimaryButton
        label={t.settings.clearDataButton}
        onPress={confirmClearData}
        variant="danger"
        icon="delete-forever"
        loading={clearing}
        style={styles.logoutBtn}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontSize: TYPE.heading,
    color: COLORS.ink,
    marginBottom: SPACING.md,
  },
  sectionLabel: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  rowKey: {
    fontSize: TYPE.body,
    color: COLORS.secondaryInk,
  },
  rowVal: {
    fontSize: TYPE.body,
    color: COLORS.ink,
  },
  helpText: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    paddingTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  langRow: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: TOUCH.minTarget,
    borderRadius: RADIUS,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  langLabel: {
    fontSize: TYPE.body,
  },
  aboutText: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    lineHeight: 24,
    paddingVertical: SPACING.xs,
  },
  versionText: {
    fontSize: TYPE.label,
    color: COLORS.secondaryInk,
    paddingBottom: SPACING.xs,
  },
  logoutBtn: {
    marginTop: SPACING.sm,
  },
});
