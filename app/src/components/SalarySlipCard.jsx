import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { formatTemplate, getStrings } from '../strings';
import {
  formatDateShort,
  formatPerDayRate,
  formatRupees,
  formatWorkerCategory,
} from '../utils/format';
import { COLORS, RADII, TABULAR_NUMS, getFonts, getLineHeight } from '../theme';
import { TallyLogoMark } from './HajriIcons';

/**
 * Visual salary receipt card rendered on cream slip paper (#FFFDF8) for PNG image capture & preview.
 */
export function SalarySlipCard({
  worker,
  cycle,
  summary,
  isPaid,
  settlement,
  language = 'en',
  cardWidth = 340,
}) {
  const t = getStrings(language);
  const s = t.salarySlip;
  const fonts = getFonts(language);

  const range = `${formatDateShort(cycle.cycleStart, { language })} ${t.common.toWord} ${formatDateShort(cycle.cycleEnd, { includeYear: true, language })}`;
  const categoryLabel = formatWorkerCategory(worker, t);

  let statusText = t.workerDetail.cycleStatusEnded;
  let statusBg = COLORS.halfTint;
  let statusColor = COLORS.half;

  if (isPaid && settlement) {
    statusText = formatTemplate(t.workerDetail.paidOnMethod, {
      date: formatDateShort(settlement.paidOn, { includeYear: true, language }),
      method: t.paymentMethods[settlement.method] || settlement.method,
    });
    statusBg = COLORS.presentTint;
    statusColor = COLORS.present;
  } else if (summary.isCycleRunning) {
    statusText = t.workerDetail.cycleStatusRunning;
    statusBg = COLORS.paidLeaveTint;
    statusColor = COLORS.paidLeave;
  }

  let totalLabel = summary.isCycleEnded
    ? t.workerDetail.salaryToPay
    : t.workerDetail.expectedSalary;
  let totalAmount = summary.payable;
  let totalColor = COLORS.ink;

  if (isPaid && settlement) {
    totalLabel = t.workerDetail.paidLabel;
    totalAmount = settlement.payable;
    totalColor = COLORS.present;
  } else if (summary.workerOwes > 0) {
    totalLabel = t.workerDetail.workerOwes;
    totalAmount = summary.workerOwes;
    totalColor = COLORS.absent;
  }

  const lineWidth = Math.max(200, cardWidth - 36);

  return (
    <View style={[styles.card, { width: cardWidth }]}>
      <View style={styles.headerBand}>
        <View style={styles.brandRow}>
          <TallyLogoMark width={24} height={20} />
          <Text
            style={{
              fontFamily: fonts.extraBold,
              fontSize: 18,
              lineHeight: getLineHeight(18, language),
              color: COLORS.textOnBlue,
            }}
          >
            {s.header}
          </Text>
        </View>
        <Text
          style={{
            fontFamily: fonts.medium,
            fontSize: 13,
            lineHeight: getLineHeight(13, language),
            color: COLORS.textOnBlueMuted,
            marginTop: 4,
          }}
        >
          {range} ({formatTemplate(t.workerDetail.cycleDaysCount, { days: summary.cycleDays })})
        </Text>
      </View>

      <View style={styles.body}>
        <View style={styles.workerHeader}>
          <View style={styles.workerCol}>
            <Text
              style={{
                fontFamily: fonts.extraBold,
                fontSize: 19,
                lineHeight: getLineHeight(19, language),
                color: COLORS.ink,
              }}
            >
              {worker.name}
            </Text>
            <Text
              style={{
                fontFamily: fonts.regular,
                fontSize: 13,
                lineHeight: getLineHeight(13, language),
                color: COLORS.secondaryInk,
                marginTop: 2,
              }}
            >
              {worker.role} • {categoryLabel}
              {worker.mobile ? ` • ${worker.mobile}` : ''}
            </Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 12,
                lineHeight: getLineHeight(12, language),
                color: statusColor,
              }}
            >
              {statusText}
            </Text>
          </View>
        </View>

        <View style={styles.rowsBlock}>
          <SlipRow
            label={formatTemplate(t.workerDetail.fullSalary, { days: summary.cycleDays })}
            value={formatRupees(summary.monthlySalary)}
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={formatTemplate(t.workerDetail.perDayRateRow, {
              salary: formatRupees(summary.monthlySalary),
              days: summary.cycleDays,
            })}
            value={formatTemplate(t.workerDetail.perDayRateVal, {
              rate: formatPerDayRate(summary.monthlySalary, summary.cycleDays),
            })}
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={t.workerDetail.workedDaysRow}
            value={formatTemplate(t.workerDetail.workedDaysVal, {
              employed: summary.employedDays,
              total: summary.cycleDays,
            })}
            fonts={fonts}
            language={language}
          />
          {summary.notEmployedDays > 0 ? (
            <SlipRow
              label={t.workerDetail.daysNotEmployed}
              value={formatTemplate(t.workerDetail.daysUnit, { count: summary.notEmployedDays })}
              fonts={fonts}
              language={language}
            />
          ) : null}
          <SlipRow
            label={t.workerDetail.absentDays}
            value={formatTemplate(t.workerDetail.daysUnit, { count: summary.absentCount })}
            valueColor={summary.absentCount > 0 ? COLORS.absent : COLORS.ink}
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={t.workerDetail.halfDays}
            value={formatTemplate(t.workerDetail.daysUnit, { count: summary.halfCount })}
            valueColor={summary.halfCount > 0 ? COLORS.half : COLORS.ink}
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={formatTemplate(t.workerDetail.earnedPay, {
              paid: summary.paidDays,
              total: summary.cycleDays,
            })}
            value={formatRupees(summary.earnedSalary)}
            boldLabel
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={t.workerDetail.advanceRow}
            value={`-${formatRupees(summary.advancesTotal)}`}
            valueColor={COLORS.absent}
            fonts={fonts}
            language={language}
          />
          <SlipRow
            label={t.workerDetail.extraRow}
            value={`+${formatRupees(summary.extrasTotal)}`}
            valueColor={COLORS.present}
            fonts={fonts}
            language={language}
          />
        </View>

        <View style={styles.dashedWrap}>
          <Svg width={lineWidth} height={2}>
            <Line
              x1={0}
              y1={1}
              x2={lineWidth}
              y2={1}
              stroke={COLORS.borderStrong}
              strokeWidth={2}
              strokeDasharray="6, 4"
            />
          </Svg>
        </View>

        <View style={styles.totalRow}>
          <Text
            style={{
              fontFamily: fonts.extraBold,
              fontSize: 18,
              lineHeight: getLineHeight(18, language),
              color: COLORS.ink,
              flex: 1,
            }}
          >
            {totalLabel}
          </Text>
          <View style={styles.doubleLineWrap}>
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontFamily: fonts.extraBold,
                  fontSize: 22,
                  lineHeight: getLineHeight(22, language),
                  color: totalColor,
                },
              ]}
            >
              {formatRupees(totalAmount)}
            </Text>
            <View style={styles.doubleBar} />
            <View style={styles.doubleBar} />
          </View>
        </View>

        {summary.carryForwardAmount > 0 ? (
          <Text
            style={{
              fontFamily: fonts.semiBold,
              fontSize: 12,
              lineHeight: getLineHeight(12, language),
              color: COLORS.half,
              marginTop: 8,
            }}
          >
            {formatTemplate(s.carriedForward, {
              amount: formatRupees(summary.carryForwardAmount),
            })}
          </Text>
        ) : null}

        {!isPaid && summary.isCycleRunning ? (
          <Text
            style={{
              fontFamily: fonts.regular,
              fontSize: 12,
              lineHeight: getLineHeight(12, language),
              color: COLORS.slipMutedInk,
              marginTop: 8,
            }}
          >
            {s.runningNote}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function SlipRow({ label, value, valueColor = COLORS.ink, boldLabel = false, fonts, language }) {
  return (
    <View style={styles.row}>
      <Text
        style={{
          flex: 1,
          fontFamily: boldLabel ? fonts.semiBold : fonts.regular,
          fontSize: 14,
          lineHeight: getLineHeight(14, language),
          color: boldLabel ? COLORS.ink : COLORS.secondaryInk,
        }}
      >
        {label}
      </Text>
      <Text
        style={[
          TABULAR_NUMS,
          {
            fontFamily: boldLabel ? fonts.bold : fonts.semiBold,
            fontSize: 14,
            lineHeight: getLineHeight(14, language),
            color: valueColor,
            textAlign: 'right',
          },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.slipBg,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    overflow: 'hidden',
  },
  headerBand: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  body: {
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  workerHeader: {
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5DFCE',
  },
  workerCol: {
    minWidth: 0,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rowsBlock: {
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 5,
  },
  dashedWrap: {
    marginTop: 8,
    marginBottom: 8,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  doubleLineWrap: {
    alignItems: 'flex-end',
  },
  doubleBar: {
    width: '100%',
    height: 1.5,
    backgroundColor: COLORS.ink,
    marginTop: 2,
  },
});
