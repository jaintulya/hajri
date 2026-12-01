import React, { useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, SPACING, TYPE, getLineHeight } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { PrimaryButton } from './PrimaryButton';
import { SheetHeader } from './LedgerUI';
import { InlineBanner } from './ScreenContainer';

/**
 * Displays a copyable salary slip preview sheet (primarily for web desktop where native Share is absent).
 */
export function SlipPreviewModal({ visible, text, workerMobile, onClose }) {
  const { t, fonts, language, type } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Clipboard blocked or unavailable
    }
  }

  function handleOpenWhatsApp() {
    const cleanPhone = workerMobile ? `91${workerMobile}` : '';
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => {});
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOW.receipt]}>
          <SheetHeader title={t.salarySlip.header} onClose={onClose} />

          {copied ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="success" message={t.salarySlip.copiedNotice} iconName="check-circle" />
            </View>
          ) : null}

          <ScrollView style={styles.slipBox}>
            <Text
              style={[
                styles.slipText,
                {
                  fontFamily: fonts.regular,
                  fontSize: type.label,
                  lineHeight: getLineHeight(type.label, language),
                },
              ]}
            >
              {text}
            </Text>
          </ScrollView>

          <View style={styles.actions}>
            <PrimaryButton
              label={t.salarySlip.copyButton}
              onPress={handleCopy}
              icon="content-copy"
            />
            <PrimaryButton
              label={t.workerDetail.whatsappWorker}
              onPress={handleOpenWhatsApp}
              variant="outlined"
              icon="chat"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.md + 4,
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  slipBox: {
    backgroundColor: COLORS.slipBg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    maxHeight: 280,
  },
  slipText: {
    fontSize: TYPE.label,
    color: COLORS.ink,
    lineHeight: 23,
  },
  actions: {
    gap: SPACING.sm,
  },
});
