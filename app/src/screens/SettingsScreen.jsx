import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  clearAllLocalData,
  exportLocalBackup,
  getLocalStats,
  importLocalBackup,
} from '../local/localDb';
import { useLanguage } from '../context/LanguageContext';
import { formatTemplate, LANGUAGES as LANG_OPTIONS } from '../strings';
import { COLORS, RADII, SHADOW, SPACING, TABULAR_NUMS, TOUCH, TYPE } from '../theme';
import { InlineBanner, ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { SegmentedTabs } from '../components/LedgerUI';
import { RestoreBackupModal } from '../components/RestoreBackupModal';

export function SettingsScreen({ navigation }) {
  const { language, setLanguage, textSize, setTextSize, t, fonts, type } = useLanguage();
  const [clearing, setClearing] = useState(false);
  const [stats, setStats] = useState({ workersCount: 0, settlementsCount: 0 });
  const [exporting, setExporting] = useState(false);
  const [restoreVisible, setRestoreVisible] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [backupNotice, setBackupNotice] = useState(null);

  const refreshStats = useCallback(async () => {
    const res = await getLocalStats();
    if (res) setStats(res);
  }, []);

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

  async function handleExportBackup() {
    if (exporting) return;
    setBackupNotice(null);
    if (stats.workersCount === 0) {
      setBackupNotice({ tone: 'error', message: t.settings.exportEmptyError });
      return;
    }
    setExporting(true);
    try {
      const json = await exportLocalBackup();
      await Share.share({
        message: json,
        title: t.settings.exportBackupButton,
      });
    } catch {
      setBackupNotice({ tone: 'error', message: t.common.shareFailed });
    } finally {
      setExporting(false);
    }
  }

  async function handleRestoreBackup(rawText) {
    if (restoring) return;
    setRestoring(true);
    setRestoreError('');
    try {
      const result = await importLocalBackup(rawText);
      setRestoreVisible(false);
      await refreshStats();
      setBackupNotice({
        tone: 'success',
        message: formatTemplate(t.settings.restoreSuccess, {
          workers: result.workersCount,
        }),
      });
    } catch (err) {
      setRestoreError(err && err.message ? err.message : t.common.unexpectedError);
    } finally {
      setRestoring(false);
    }
  }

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
            setBackupNotice(null);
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
      <Text style={[styles.pageTitle, { fontFamily: fonts.bold, fontSize: Math.max(26, type.heading + 2) }]}>
        {t.settings.title}
      </Text>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.accountSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <View style={styles.infoRow}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.primaryTint }]}>
            <MaterialIcons name="person-outline" size={20} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.settings.modeLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {t.settings.modeGuest}
            </Text>
          </View>
        </View>

        <View style={[styles.infoRow, styles.rowDivider]}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.presentTint }]}>
            <MaterialIcons name="smartphone" size={20} color={COLORS.present} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.settings.storageLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {t.settings.storageDevice}
            </Text>
          </View>
        </View>

        <View style={[styles.infoRow, styles.rowDivider]}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.halfTint }]}>
            <MaterialIcons name="folder-open" size={20} color={COLORS.half} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.settings.recordsLabel}
            </Text>
            <Text style={[styles.rowVal, TABULAR_NUMS, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {formatTemplate(t.settings.recordsSummary, {
                workers: stats.workersCount,
                payments: stats.settlementsCount,
              })}
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.languageSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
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
                      fontSize: type.body,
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

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.textSizeLabel}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <Text style={[styles.helpText, { fontFamily: fonts.regular, fontSize: type.caption + 1 }]}>
          {t.settings.textSizeHelp}
        </Text>
        <SegmentedTabs
          value={textSize}
          onChange={setTextSize}
          style={styles.textSizeTabs}
          items={[
            { key: 'normal', label: t.settings.textSizeNormal },
            { key: 'large', label: t.settings.textSizeLarge },
          ]}
        />
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.backupSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        {backupNotice ? (
          <View style={styles.bannerGap}>
            <InlineBanner tone={backupNotice.tone} message={backupNotice.message} />
          </View>
        ) : null}

        <View style={styles.backupActions}>
          <PrimaryButton
            label={t.settings.exportBackupButton}
            onPress={handleExportBackup}
            variant="soft"
            size="sm"
            icon="upload-file"
            loading={exporting}
          />
          <PrimaryButton
            label={t.settings.restoreBackupButton}
            onPress={() => {
              setRestoreError('');
              setBackupNotice(null);
              setRestoreVisible(true);
            }}
            variant="outlined"
            size="sm"
            icon="restore"
          />
        </View>
      </View>

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.aboutSection}
      </Text>
      <View style={[styles.sectionBox, SHADOW.card]}>
        <Text style={[styles.aboutText, { fontFamily: fonts.regular, fontSize: type.body - 1 }]}>
          {t.settings.aboutText}
        </Text>
        <Text style={[styles.versionText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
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

      <RestoreBackupModal
        visible={restoreVisible}
        restoring={restoring}
        serverError={restoreError}
        onClose={() => setRestoreVisible(false)}
        onRestore={handleRestoreBackup}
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
  textSizeTabs: {
    marginBottom: SPACING.sm,
  },
  bannerGap: {
    paddingTop: SPACING.xs + 2,
  },
  backupActions: {
    gap: SPACING.xs + 3,
    paddingVertical: SPACING.sm,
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
