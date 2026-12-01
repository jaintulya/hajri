import React, { useRef, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { COLORS, RADII, SHADOW, SPACING, getLineHeight } from '../theme';
import { formatTemplate } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  formatRupees,
  formatWorkerCategory,
  openWhatsAppChat,
} from '../utils/format';
import { useLanguage } from '../context/LanguageContext';
import { PrimaryButton } from './PrimaryButton';
import { SalarySlipCard } from './SalarySlipCard';
import { SheetHeader } from './LedgerUI';
import { InlineBanner } from './ScreenContainer';

/**
 * Generates an offscreen HTML5 canvas PNG on Web so Web users can download the visual salary slip too.
 */
function downloadWebSlipPng({ worker, cycle, summary, isPaid, settlement, t }) {
  if (typeof document === 'undefined') return false;
  const width = 760;
  const height = 860;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#102F63';
  ctx.fillRect(0, 0, width, 130);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(t.salarySlip.header, 36, 56);

  const range = `${formatDateShort(cycle.cycleStart, { language: 'en' })} to ${formatDateShort(cycle.cycleEnd, { includeYear: true, language: 'en' })}`;
  ctx.fillStyle = '#C6D4EE';
  ctx.font = '22px sans-serif';
  ctx.fillText(`${range} (${summary.cycleDays} days)`, 36, 98);

  ctx.fillStyle = '#101A2E';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(worker.name, 36, 192);

  ctx.fillStyle = '#4B5873';
  ctx.font = '22px sans-serif';
  ctx.fillText(
    `${worker.role} • ${formatWorkerCategory(worker, t)}${worker.mobile ? ` • ${worker.mobile}` : ''}`,
    36,
    228
  );

  const rows = [
    [formatTemplate(t.workerDetail.fullSalary, { days: summary.cycleDays }), formatRupees(summary.monthlySalary)],
    [
      formatTemplate(t.workerDetail.perDayRateRow, {
        salary: formatRupees(summary.monthlySalary),
        days: summary.cycleDays,
      }),
      `${formatPerDayRate(summary.monthlySalary, summary.cycleDays)}/day`,
    ],
    [
      t.workerDetail.workedDaysRow,
      formatTemplate(t.workerDetail.workedDaysVal, {
        employed: summary.employedDays,
        total: summary.cycleDays,
      }),
    ],
    [t.workerDetail.absentDays, `${summary.absentCount} days`],
    [t.workerDetail.halfDays, `${summary.halfCount} days`],
    [
      formatTemplate(t.workerDetail.earnedPay, { paid: summary.paidDays, total: summary.cycleDays }),
      formatRupees(summary.earnedSalary),
    ],
    [t.workerDetail.advanceRow, `-${formatRupees(summary.advancesTotal)}`],
    [t.workerDetail.extraRow, `+${formatRupees(summary.extrasTotal)}`],
  ];

  let y = 290;
  ctx.font = '22px sans-serif';
  for (const [k, v] of rows) {
    ctx.fillStyle = '#4B5873';
    ctx.textAlign = 'left';
    ctx.fillText(k, 36, y);
    ctx.fillStyle = '#101A2E';
    ctx.textAlign = 'right';
    ctx.fillText(v, width - 36, y);
    y += 50;
  }

  ctx.strokeStyle = '#A9B4C9';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(36, y + 6);
  ctx.lineTo(width - 36, y + 6);
  ctx.stroke();
  ctx.setLineDash([]);

  const netLabel =
    isPaid && settlement
      ? t.workerDetail.paidLabel
      : summary.workerOwes > 0
        ? t.workerDetail.workerOwes
        : summary.isCycleEnded
          ? t.workerDetail.salaryToPay
          : t.workerDetail.expectedSalary;
  const netVal =
    isPaid && settlement
      ? settlement.payable
      : summary.workerOwes > 0
        ? summary.workerOwes
        : summary.payable;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#101A2E';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(netLabel, 36, y + 64);

  ctx.textAlign = 'right';
  ctx.fillStyle = isPaid ? '#14532D' : summary.workerOwes > 0 ? '#8A1F15' : '#102F63';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(formatRupees(netVal), width - 36, y + 64);

  const link = document.createElement('a');
  link.download = `hajri-slip-${String(worker.name || 'worker').replace(/\s+/g, '-').toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}

/**
 * Salary slip modal supporting both visual PNG image sharing/download and text slip sharing/copy.
 */
export function SlipPreviewModal({
  visible,
  text,
  worker,
  cycle,
  summary,
  isPaid = false,
  settlement = null,
  onClose,
}) {
  const { t, fonts, language, type } = useLanguage();
  const { width: winWidth } = useWindowDimensions();
  const slipShotRef = useRef(null);

  const [copied, setCopied] = useState(false);
  const [sharingImage, setSharingImage] = useState(false);
  const [actionError, setActionError] = useState('');

  const cardWidth = Math.min(390, Math.max(280, winWidth - 68));
  const hasCardData = Boolean(worker && cycle && summary);

  async function handleCopy() {
    setActionError('');
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        await Share.share({ message: text, title: t.salarySlip.header });
      }
    } catch {
      setActionError(t.common.shareFailed);
    }
  }

  async function handleShareImage() {
    if (sharingImage || !hasCardData) return;
    setActionError('');
    setSharingImage(true);
    try {
      if (Platform.OS === 'web') {
        const ok = downloadWebSlipPng({ worker, cycle, summary, isPaid, settlement, t });
        if (!ok) setActionError(t.salarySlip.imageShareFailed);
        return;
      }

      const uri = await captureRef(slipShotRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        setActionError(t.salarySlip.imageShareFailed);
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: t.salarySlip.header,
        UTI: 'public.png',
      });
    } catch {
      setActionError(t.salarySlip.imageShareFailed);
    } finally {
      setSharingImage(false);
    }
  }

  async function handleShareText() {
    setActionError('');
    if (Platform.OS === 'web') {
      await handleCopy();
      return;
    }
    try {
      await Share.share({
        message: text,
        title: t.salarySlip.header,
      });
    } catch {
      setActionError(t.common.shareFailed);
    }
  }

  async function handleOpenWhatsApp() {
    setActionError('');
    try {
      await openWhatsAppChat(worker ? worker.mobile : '', text);
    } catch {
      setActionError(t.common.shareFailed);
    }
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

          {actionError ? (
            <View style={styles.bannerGap}>
              <InlineBanner tone="error" message={actionError} />
            </View>
          ) : null}

          <ScrollView style={styles.previewScroll} showsVerticalScrollIndicator={false}>
            {hasCardData ? (
              <View style={styles.shotCenter}>
                <View ref={slipShotRef} collapsable={false} style={styles.shotFrame}>
                  <SalarySlipCard
                    worker={worker}
                    cycle={cycle}
                    summary={summary}
                    isPaid={isPaid}
                    settlement={settlement}
                    language={language}
                    cardWidth={cardWidth}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.slipTextCard}>
              <Text
                style={{
                  fontFamily: fonts.regular,
                  fontSize: type.small,
                  lineHeight: getLineHeight(type.small, language),
                  color: COLORS.ink,
                }}
              >
                {text}
              </Text>
            </View>
          </ScrollView>

          <View style={styles.actions}>
            {hasCardData ? (
              <PrimaryButton
                label={
                  Platform.OS === 'web'
                    ? t.salarySlip.downloadImageButton
                    : t.salarySlip.shareImageButton
                }
                onPress={handleShareImage}
                loading={sharingImage}
                icon="image"
              />
            ) : null}

            <View style={styles.secondaryRow}>
              <PrimaryButton
                label={
                  Platform.OS === 'web'
                    ? t.salarySlip.copyButton
                    : t.salarySlip.shareTextButton
                }
                onPress={handleShareText}
                variant="outlined"
                icon={Platform.OS === 'web' ? 'content-copy' : 'share'}
                style={styles.halfBtn}
              />

              <PrimaryButton
                label={t.workerDetail.whatsappWorker}
                onPress={handleOpenWhatsApp}
                variant="outlined"
                icon="chat"
                style={styles.halfBtn}
              />
            </View>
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
    maxHeight: '90%',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.md + 4,
  },
  bannerGap: {
    marginBottom: SPACING.sm,
  },
  previewScroll: {
    maxHeight: 420,
    marginBottom: SPACING.md,
  },
  shotCenter: {
    alignItems: 'center',
    marginBottom: 12,
  },
  shotFrame: {
    backgroundColor: COLORS.slipBg,
    borderRadius: RADII.lg,
  },
  slipTextCard: {
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    borderRadius: RADII.md,
    padding: 14,
  },
  actions: {
    gap: SPACING.sm,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  halfBtn: {
    flex: 1,
  },
});
