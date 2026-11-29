import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { clearAllLocalData, getLocalStats } from '../local/localDb';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate, LANGUAGES as LANG_OPTIONS } from '../strings';
import { COLORS, RADII, SHADOW, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';

export function SettingsScreen({ navigation }) {
  const { language, setLanguage, t, fonts } = useLanguage();
  const [clearing, setClearing] = useState(false);
  const [stats, setStats] = useState({ workersCount: 0, settlementsCount: 0 });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getLocalStats()
        .then((res) => {
          if (active && res) setStats(res);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [])
  );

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
            await clearAllLocalData();
            setStats({ workersCount: 0, settlementsCount: 0 });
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

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold }]}>
        {t.settings.accountSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <View style={styles.infoRow}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.primaryTint }]}>
            <MaterialIcons name="person-outline" size={20} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular }]}>
              {t.settings.modeLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold }]}>
              {t.settings.modeGuest}
            </Text>
          </View>
        </View>

        <View style={[styles.infoRow, styles.rowDivider]}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.presentTint }]}>
            <MaterialIcons name="smartphone" size={20} color={COLORS.present} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular }]}>
              {t.settings.storageLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold }]}>
              {t.settings.storageDevice}
            </Text>
          </View>
        </View>

        <View style={[styles.infoRow, styles.rowDivider]}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.halfTint }]}>
            <MaterialIcons name="folder-open" size={20} color={COLORS.half} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular }]}>
              {t.settings.recordsLabel}
            </Text>
            <Text style={[styles.rowVal, TABULAR_NUMS, { fontFamily: fonts.semiBold }]}>
              {formatTemplate(t.settings.recordsSummary, {
                workers: stats.workersCount,
                payments: stats.settlementsCount,
              })}
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold }]}>
        {t.settings.languageSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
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
                style={({ pressed }) => [
                  styles.langBtn,
                  {
                    backgroundColor: selected ? COLORS.primary : COLORS.surfaceElevated,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.langLabel,
                    {
                      color: selected ? COLORS.surface : COLORS.ink,
                      fontFamily: selected ? fonts.bold : fonts.semiBold,
                    },
                  ]}
                >
                  {item.nativeLabel}
                </Text>
                <MaterialIcons
                  name={selected ? 'check-circle' : 'radio-button-unchecked'}
                  size={19}
                  color={selected ? COLORS.surface : COLORS.mutedInk}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold }]}>
        {t.settings.aboutSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <Text style={[styles.aboutText, { fontFamily: fonts.regular }]}>
          {t.settings.aboutText}
        </Text>
        <Text style={[styles.versionText, { fontFamily: fonts.semiBold }]}>
          {t.settings.versionLabel}
        </Text>
      </View>

      <PrimaryButton
        label={t.settings.clearDataButton}
        onPress={confirmClearData}
        variant="subtleDanger"
        size="sm"
        icon="delete-forever"
        loading={clearing}
        style={styles.clearBtn}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontSize: 26,
    color: COLORS.ink,
    marginBottom: SPACING.md,
  },
  sectionLabel: {
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs + 2,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    paddingVertical: SPACING.sm + 2,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextWrap: {
    flex: 1,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  rowKey: {
    fontSize: TYPE.caption,
    color: COLORS.secondaryInk,
  },
  rowVal: {
    fontSize: TYPE.body,
    color: COLORS.ink,
    marginTop: 1,
  },
  helpText: {
    fontSize: TYPE.caption + 1,
    color: COLORS.secondaryInk,
    paddingTop: SPACING.xs + 2,
    marginBottom: SPACING.sm,
  },
  langRow: {
    gap: SPACING.xs + 3,
    paddingBottom: SPACING.sm,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH.minTarget,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  langLabel: {
    fontSize: TYPE.body,
  },
  aboutText: {
    fontSize: TYPE.body - 1,
    color: COLORS.ink,
    lineHeight: 22,
    paddingTop: SPACING.xs + 2,
    paddingBottom: SPACING.xs,
  },
  versionText: {
    fontSize: TYPE.caption,
    color: COLORS.mutedInk,
    paddingBottom: SPACING.xs + 2,
  },
  clearBtn: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
});
