import {
  displayQuantity,
  formatMoney,
  pickText,
  signedMoney,
  type DailyReportView,
  type Locale,
  type LocalizedText,
  type PaymentType,
} from '@qrpay/shared';
import { env } from '../../config/env';
import { localDay, zonedInstant } from '../../lib/opening-hours';
import { logger } from '../../lib/logger';
import { mailer } from '../../lib/mailer';
import {
  DAY_MS,
  byPaymentType,
  paidOnly,
  paymentTypes,
  periodTotals,
  rangeStages,
} from '../../lib/sales';
import { CashShift, DailyReport, Ingredient, Order, Venue, type VenueDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { toShiftViews } from '../pos/shifts';
import { listSuppliers } from '../purchasing/service';
import { LOW_STOCK } from '../stock/service';
import { REPORT_TEXT } from './daily-report-text';
import { loadProfit } from './profit';

type Section = DailyReportView['sections'][number];
type Row = Section['rows'][number];

const LISTED = 5;
const LOW_LISTED = 15;
const plusDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const readable = (day: string) => day.split('-').reverse().join('.');

/** The figures of one local day, in the words of the reader. Stock and debts are as of now. */
export async function buildDailyReport(
  venue: VenueDoc,
  day: string,
  locale: Locale,
): Promise<DailyReportView> {
  const t = REPORT_TEXT[locale];
  const { _id: venueId, timezone } = venue;
  const stages = (on: string) => rangeStages({ venueId }, on, on, timezone);
  const start = zonedInstant(timezone, day, '00:00');
  const end = zonedInstant(timezone, plusDays(day, 1), '00:00');

  const [totals, weekAgo, [facets], profit, shifts, low, suppliers] = await Promise.all([
    periodTotals(stages(day)),
    periodTotals(stages(plusDays(day, -7))),
    Order.aggregate<{
      types: { _id: PaymentType; revenue: number; orders: number }[];
      items: { name: LocalizedText; quantity: number; revenue: number }[];
    }>([
      ...stages(day),
      {
        $facet: {
          types: byPaymentType,
          items: [
            paidOnly,
            { $unwind: '$items' },
            {
              $group: {
                _id: '$items.menuItemId',
                name: { $last: '$items.name' },
                quantity: { $sum: '$items.quantity' },
                revenue: { $sum: '$items.lineTotal' },
              },
            },
            { $sort: { quantity: -1, revenue: -1 } },
            { $limit: LISTED },
          ],
        },
      },
    ]),
    loadProfit(venueId, { from: day, to: day }, timezone),
    forVenue(CashShift, venueId)
      .find({ $or: [{ status: 'open' }, { closedAt: { $gte: start, $lt: end } }] })
      .sort({ number: 1 })
      .then(toShiftViews),
    forVenue(Ingredient, venueId).find(LOW_STOCK).sort({ name: 1 }),
    listSuppliers(venueId),
  ]);

  const row = (label: string, value: string, strong = false): Row => ({ label, value, strong });
  const money = (label: string, amount: number) =>
    amount === 0 ? [] : [row(label, signedMoney(amount))];
  const debts = suppliers.filter((s) => s.owed > 0).sort((a, b) => b.owed - a.owed);
  const sumOf = (rows: { owed: number }[]) => rows.reduce((sum, s) => sum + s.owed, 0);

  const sections: Section[] = [
    {
      title: t.sales,
      rows: [
        row(t.revenue, formatMoney(totals.revenue), true),
        row(t.weekAgo, formatMoney(weekAgo.revenue)),
        row(t.orders, String(totals.paidOrders)),
        row(t.average, formatMoney(totals.averageCheck)),
        ...paymentTypes(facets?.types).map((p) => row(t[p.type], formatMoney(p.revenue))),
        ...(totals.stoppedOrders ? [row(t.stopped, String(totals.stoppedOrders))] : []),
      ],
    },
    {
      title: t.profit,
      rows: [
        ...money(t.ingredients, -profit.ingredients),
        ...money(t.stockLoss, -profit.stockLoss),
        ...money(t.expenses, -profit.expenses),
        ...money(t.payroll, -profit.payroll),
        row(profit.profit < 0 ? t.loss : t.profit, signedMoney(profit.profit), true),
        ...(profit.portionsWithoutCost
          ? [row(t.withoutCost, `${profit.portionsWithoutCost} / ${profit.portions}`)]
          : []),
      ],
    },
    {
      title: t.top,
      rows: (facets?.items ?? []).map((i) =>
        row(pickText(i.name, locale), `${i.quantity} ${t.pcs} · ${formatMoney(i.revenue)}`),
      ),
    },
    {
      title: t.drawer,
      rows: shifts.map(({ number, closedBy, openedBy, difference }) => {
        const label = `${t.shift} ${[number, closedBy ?? openedBy].filter(Boolean).join(' · ')}`;
        if (difference === null) return row(label, t.open);
        if (difference === 0) return row(label, t.exact);
        const word = difference < 0 ? t.short : t.over;
        return row(label, `${word}: ${formatMoney(Math.abs(difference))}`, true);
      }),
    },
    {
      title: t.stock,
      rows: [
        ...low.slice(0, LOW_LISTED).map((i) => {
          const { text, unit } = displayQuantity(i.quantity, i.unit);
          return row(i.name, `${text} ${t.unit[unit]}`);
        }),
        ...(low.length > LOW_LISTED ? [row(t.more, String(low.length - LOW_LISTED))] : []),
      ],
    },
    {
      title: t.suppliers,
      rows: [
        ...debts.slice(0, LISTED).map((s) => row(s.name, formatMoney(s.owed))),
        ...money(t.more, sumOf(debts.slice(LISTED))),
        ...(debts.length > 1 ? [row(t.total, formatMoney(sumOf(debts)), true)] : []),
      ],
    },
  ];
  return {
    day,
    title: `${t.subject}: ${venue.name}, ${readable(day)}`,
    note: day === localDay(timezone) ? t.soFar : null,
    sections: sections.filter((s) => s.rows.length > 0),
  };
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The same report as plain text and as a simple page that every mail program can show. */
export function renderDailyReport(report: DailyReportView, locale: Locale) {
  const t = REPORT_TEXT[locale];
  const link = `${env.WEB_ORIGINS[0]}/${locale}/admin/finance`;
  const text = [
    report.title,
    ...(report.note ? [report.note] : []),
    ...report.sections.flatMap((s) => [
      '',
      s.title.toUpperCase(),
      ...s.rows.map((r) => `${r.label}: ${r.value}`),
    ]),
    '',
    `${t.panel}: ${link}`,
    t.why,
  ].join('\n');

  const cell = 'padding:8px 0;border-top:1px solid #e6dcd0;vertical-align:top';
  const tables = report.sections.map(({ title, rows }) => {
    const lines = rows.map(({ label, value, strong }) => {
      const weight = strong ? ';font-weight:700' : '';
      return `<tr><td style="${cell}${weight}">${escapeHtml(label)}</td><td align="right" style="${cell};padding-left:16px${weight}">${escapeHtml(value)}</td></tr>`;
    });
    return `<h2 style="font-size:16px;margin:24px 0 8px">${escapeHtml(title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">${lines.join('')}</table>`;
  });
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f5ece3;color:#2b1a14;font-family:Arial,sans-serif"><div style="max-width:520px;margin:0 auto;padding:24px 16px"><div style="background:#fffefb;border-radius:12px;padding:20px"><h1 style="font-size:20px;margin:0">${escapeHtml(report.title)}</h1>${report.note ? `<p style="font-size:14px;color:#6b5a50">${escapeHtml(report.note)}</p>` : ''}${tables.join('')}<p style="margin:24px 0 0"><a href="${escapeHtml(link)}" style="color:#2b1a14;font-weight:700">${escapeHtml(t.panel)}</a></p></div><p style="font-size:12px;color:#6b5a50">${escapeHtml(t.why)}</p></div></body></html>`;
  return { subject: report.title, text, html };
}

/** Builds and sends the report of one day. Fails when the mail server does not take it. */
export async function sendDailyReport(venue: VenueDoc, day: string): Promise<void> {
  if (!venue.dailyReport) throw new Error('The venue has no report settings');
  const { recipients, locale } = venue.dailyReport;
  const report = await buildDailyReport(venue, day, locale);
  await mailer.sendReport({ to: recipients, ...renderDailyReport(report, locale) });
}

const LOCK_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;

/** True for the one caller that may send this day now. */
async function claim(venue: VenueDoc, day: string, now: Date): Promise<boolean> {
  try {
    const claimed = await DailyReport.findOneAndUpdate(
      {
        venueId: venue._id,
        day,
        sentAt: { $exists: false },
        lockedUntil: { $lt: now },
        attempts: { $lt: MAX_ATTEMPTS },
      },
      { $inc: { attempts: 1 }, $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
      { upsert: true, returnDocument: 'after' },
    );
    return Boolean(claimed);
  } catch (err) {
    // The day exists and does not match: sent, being sent, or given up.
    if ((err as { code?: unknown }).code === 11000) return false;
    throw err;
  }
}

/**
 * Sends the finished day (yesterday) of every venue that asked for it and has not got it yet.
 * It does not matter when this runs or how often, so a server that slept catches up.
 */
export async function sendDueReports(now = new Date()): Promise<number> {
  if (!mailer.isReady()) return 0;
  let sent = 0;
  const venues = await Venue.find({ 'dailyReport.isActive': true, status: { $ne: 'suspended' } });
  for (const venue of venues) {
    const day = plusDays(localDay(venue.timezone, now), -1);
    if (!venue.dailyReport || day < venue.dailyReport.since) continue;
    try {
      if (!(await claim(venue, day, now))) continue;
      await sendDailyReport(venue, day);
      await DailyReport.updateOne({ venueId: venue._id, day }, { $set: { sentAt: new Date() } });
      sent += 1;
    } catch (err) {
      // One venue must not keep the others from their reports. It is tried again after the lock.
      logger.error({ err, venueId: venue._id.toString(), day }, 'daily report not sent');
    }
  }
  return sent;
}

/** Checks at start, because a free server is woken for this, and then every few minutes. */
export function startDailyReports(every = 5 * 60_000): () => void {
  let isRunning = false;
  const run = () => {
    if (isRunning) return;
    isRunning = true;
    sendDueReports()
      .then((sent) => sent > 0 && logger.info({ sent }, 'daily reports sent'))
      .catch((err: unknown) => logger.error({ err }, 'daily reports failed'))
      .finally(() => (isRunning = false));
  };
  run();
  const timer = setInterval(run, every);
  timer.unref();
  return () => clearInterval(timer);
}
