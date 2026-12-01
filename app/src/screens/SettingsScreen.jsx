import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING, TOUCH, TYPE } from '../theme';
import { LANGUAGES as LANG_OPTIONS } from '../strings';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { ScreenContainer } from '../components/ScreenContainer';
import { PrimaryButton } from '../components/PrimaryButton';
import { ChangePinModal } from '../components/ChangePinModal';
import { InlineBanner, SegmentedTabs } from '../components/LedgerUI';

export function SettingsScreen({ navigation }) {
  const { language, setLanguage, textSize, setTextSize, t, fonts, type } = useLanguage();
  const { user, logout } = useAuth();
  const { showConfirm } = useConfirm();

  const [loggingOut, setLoggingOut] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [changePinVisible, setChangePinVisible] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setActionError('');
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      setActionError(err && err.message ? err.message : t.common.unexpectedError);
      setLoggingOut(false);
    }
  }

  const isGoogleOnly = Boolean(user && user.email && !user.username);
  const canChangePin = Boolean(user && user.username && (user.canChangePin ?? user.authProvider !== 'google'));

  function confirmLogout() {
    if (loggingOut) return;
    showConfirm({
      title: t.settings.logoutConfirmTitle,
      message: isGoogleOnly ? t.settings.logoutGoogleConfirmBody : t.settings.logoutConfirmBody,
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.settings.logoutConfirmAction,
          style: 'destructive',
          onPress: handleLogout,
        },
      ],
    });
  }

  const contactLabel = isGoogleOnly ? t.auth.emailLabel : t.auth.usernameLabel;
  const contactDisplay = isGoogleOnly
    ? user.email
    : user && user.username
      ? user.username
      : '—';
  const nameDisplay = user && user.name ? user.name : '—';

  return (
    <ScreenContainer>
      <Text style={[styles.pageTitle, { fontFamily: fonts.bold, fontSize: type.heading + 2 }]}>
        {t.settings.title}
      </Text>

      {actionError ? (
        <View style={styles.bannerWrap}>
          <InlineBanner tone="error" message={actionError} />
        </View>
      ) : null}

      {actionSuccess ? (
        <View style={styles.bannerWrap}>
          <InlineBanner tone="success" message={actionSuccess} />
        </View>
      ) : null}

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.accountSection}
      </Text>
      <View style={styles.sectionBox}>
        <View style={styles.infoRow}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.primaryTint }]}>
            <MaterialIcons name="person-outline" size={20} color={COLORS.primary} />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {t.settings.accountHolderLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {nameDisplay}
            </Text>
          </View>
        </View>

        <View style={[styles.infoRow, styles.rowDivider]}>
          <View style={[styles.iconTile, { backgroundColor: COLORS.presentTint }]}>
            <MaterialIcons
              name={isGoogleOnly ? 'mail-outline' : 'alternate-email'}
              size={20}
              color={COLORS.present}
            />
          </View>
          <View style={styles.rowTextWrap}>
            <Text style={[styles.rowKey, { fontFamily: fonts.regular, fontSize: type.caption }]}>
              {contactLabel}
            </Text>
            <Text style={[styles.rowVal, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
              {contactDisplay}
            </Text>
          </View>
        </View>

        {canChangePin ? (
          <Pressable
            onPress={() => {
              setActionSuccess('');
              setChangePinVisible(true);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.infoRow,
              styles.rowDivider,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <View style={[styles.iconTile, { backgroundColor: COLORS.halfTint }]}>
              <MaterialIcons name="lock-reset" size={20} color={COLORS.half} />
            </View>
            <View style={styles.rowTextWrap}>
              <Text style={[styles.rowVal, { fontFamily: fonts.semiBold, fontSize: type.body }]}>
                {t.settings.changePinButton}
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={COLORS.secondaryInk} />
          </Pressable>
        ) : null}
      </View>

      <ChangePinModal
        visible={changePinVisible}
        onClose={() => setChangePinVisible(false)}
        onSuccess={() => {
          setChangePinVisible(false);
          setActionSuccess(t.settings.changePinSuccess);
        }}
      />

      <Text style={[styles.sectionLabel, { fontFamily: fonts.bold, fontSize: type.caption + 1 }]}>
        {t.settings.languageSection}
      </Text>
      <View style={styles.sectionBox}>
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
                  size={20}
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
      <View style={styles.sectionBox}>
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
        {t.settings.aboutSection}
      </Text>
      <View style={styles.sectionBox}>
        <Text style={[styles.aboutText, { fontFamily: fonts.regular, fontSize: type.body - 1 }]}>
          {t.settings.aboutText}
        </Text>
        <Text style={[styles.versionText, { fontFamily: fonts.semiBold, fontSize: type.caption }]}>
          {t.settings.versionLabel}
        </Text>
      </View>

      <PrimaryButton
        label={t.preview.openButton}
        onPress={() => navigation.navigate('ButtonsPreview')}
        variant="outlined"
        size="sm"
        icon="palette"
        style={{ marginBottom: 12 }}
      />

      <PrimaryButton
        label={t.settings.logoutButton}
        onPress={confirmLogout}
        variant="subtleDanger"
        icon="logout"
        loading={loggingOut}
        style={styles.logoutBtn}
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
  bannerWrap: {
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
    borderRadius: RADII.md,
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
    width: 40,
    height: 40,
    borderRadius: RADII.md,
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
    gap: SPACING.sm,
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
  aboutText: {
    fontSize: TYPE.body - 1,
    color: COLORS.ink,
    lineHeight: 23,
    paddingTop: SPACING.xs + 2,
    paddingBottom: SPACING.xs,
  },
  versionText: {
    fontSize: TYPE.caption,
    color: COLORS.mutedInk,
    paddingBottom: SPACING.xs + 2,
  },
  logoutBtn: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.lg,
  },
});
