import { formatTemplate, getStrings } from '../strings';
import { formatDateShort, formatPerDayRate, formatRupees } from './format';

export function buildSalarySlipText({
  worker,
  cycle,
  summary,
  isPaid,
  settlement,
  language = 'en',
}) {
  const t = getStrings(language);
  const s = t.salarySlip;

  const range = `${formatDateShort(cycle.cycleStart, { language })} ${t.common.toWord} ${formatDateShort(cycle.cycleEnd, { includeYear: true, language })}`;

  let statusLine = s.statusEnded;
  if (isPaid && settlement) {
    statusLine = formatTemplate(s.statusPaid, {
      date: formatDateShort(settlement.paidOn, { includeYear: true, language }),
      method: t.paymentMethods[settlement.method] || settlement.method,
    });
  } else if (summary.isCycleRunning) {
    statusLine = s.statusRunning;
  }

  const lines = [
    `*${s.header}*`,
    formatTemplate(s.workerLine, { name: worker.name, role: worker.role }),
    formatTemplate(s.cycleLine, { range, days: summary.cycleDays }),
    statusLine,
    '',
    formatTemplate(s.monthlySalary, { amount: formatRupees(summary.monthlySalary) }),
    formatTemplate(s.perDayRate, {
      salary: formatRupees(summary.monthlySalary),
      days: summary.cycleDays,
      rate: formatPerDayRate(summary.monthlySalary, summary.cycleDays),
    }),
    formatTemplate(s.daysEmployed, {
      employed: summary.employedDays,
      total: summary.cycleDays,
    }),
  ];

  if (summary.notEmployedDays > 0) {
    lines.push(formatTemplate(s.notEmployed, { count: summary.notEmployedDays }));
  }
  lines.push(formatTemplate(s.absent, { count: summary.absentCount }));
  lines.push(formatTemplate(s.half, { count: summary.halfCount }));
  if (summary.paidLeaveCount > 0) {
    lines.push(formatTemplate(s.paidLeave, { count: summary.paidLeaveCount }));
  }
  if (summary.holidayCount > 0) {
    lines.push(formatTemplate(s.holiday, { count: summary.holidayCount }));
  }

  lines.push(formatTemplate(s.earned, { amount: formatRupees(summary.earnedSalary) }));
  lines.push(formatTemplate(s.advance, { amount: formatRupees(summary.advancesTotal) }));
  lines.push(formatTemplate(s.extra, { amount: formatRupees(summary.extrasTotal) }));
  lines.push('--------------------');

  if (summary.workerOwes > 0) {
    lines.push(`*${formatTemplate(s.workerOwes, { amount: formatRupees(summary.workerOwes) })}*`);
    lines.push(formatTemplate(s.paymentRecorded, { amount: formatRupees(0) }));
  } else if (summary.carryForwardAmount > 0) {
    lines.push(`*${formatTemplate(s.paymentRecorded, { amount: formatRupees(0) })}*`);
    lines.push(formatTemplate(s.carriedForward, { amount: formatRupees(summary.carryForwardAmount) }));
  } else if (isPaid && settlement) {
    lines.push(`*${t.workerDetail.paidLabel}: ${formatRupees(settlement.payable)}*`);
  } else {
    const label = summary.isCycleEnded ? t.workerDetail.salaryToPay : t.workerDetail.expectedSalary;
    lines.push(`*${label}: ${formatRupees(summary.payable)}*`);
  }

  if (!isPaid && summary.isCycleRunning) {
    if (summary.daysToDate > 0 && summary.earnedToDate !== undefined) {
      lines.push(
        formatTemplate(t.workerDetail.earnedSoFar, {
          days: summary.daysToDate,
          amount: formatRupees(summary.earnedToDate),
        })
      );
    }
    lines.push(s.runningNote);
  }

  return lines.join('\n');
}
