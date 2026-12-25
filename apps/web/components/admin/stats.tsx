'use client';

import { formatMoney, type ReportView } from '@qrpay/shared';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Button } from '../ui';
import { cardClass } from './shell';

/** Calendar date in Baku, `daysAgo` days back, as YYYY-MM-DD. */
export const dateInBaku = (daysAgo = 0) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(
    Date.now() - daysAgo * 86_400_000,
  );
const PRESETS = [1, 7, 30, 90] as const;

/** The first day of a month in Baku, `monthsAgo` months back. */
export function monthStart(monthsAgo = 0): string {
  const [year = 0, month = 1] = dateInBaku().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 - monthsAgo, 1)).toISOString().slice(0, 10);
}
const dayBefore = (day: string) =>
  new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);

/** The chosen date range, last 7 days unless the page starts elsewhere. */
export function useRange(start = dateInBaku(6)) {
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(() => dateInBaku());
  return { from, to, setFrom, setTo, query: `from=${from}&to=${to}` };
}

export function RangePicker({
  range,
  months = false,
}: {
  range: ReturnType<typeof useRange>;
  /** Offers this and the last month instead of a number of days. */
  months?: boolean;
}) {
  const t = useTranslations('admin.reports');
  const input = 'min-h-11 rounded-xl border border-line bg-surface px-3 text-sm';
  const today = dateInBaku();
  const presets = months
    ? [
        { key: 'thisMonth', from: monthStart(), to: today },
        { key: 'lastMonth', from: monthStart(1), to: dayBefore(monthStart()) },
      ]
    : PRESETS.map((days) => ({ key: String(days), from: dateInBaku(days - 1), to: today }));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label={t('period')} className="flex flex-wrap gap-2">
        {presets.map(({ key, from, to }) => {
          const selected = range.from === from && range.to === to;
          return (
            <Button
              key={key}
              variant={selected ? 'primary' : 'secondary'}
              aria-pressed={selected}
              onClick={() => {
                range.setFrom(from);
                range.setTo(to);
              }}
            >
              {t(`preset.${key}`)}
            </Button>
          );
        })}
      </div>
      <input
        type="date"
        aria-label={t('from')}
        value={range.from}
        max={range.to}
        onChange={(e) => range.setFrom(e.target.value)}
        className={input}
      />
      <input
        type="date"
        aria-label={t('to')}
        value={range.to}
        min={range.from}
        onChange={(e) => range.setTo(e.target.value)}
        className={input}
      />
    </div>
  );
}

/** Change against the previous period, with an arrow and a sign, so colour is not needed. */
function Delta({ now, before }: { now: number; before: number }) {
  const t = useTranslations('admin.reports');
  if (before === 0) {
    return <span className="text-xs text-muted">{now === 0 ? t('noChange') : t('new')}</span>;
  }
  const change = Math.round(((now - before) / before) * 100);
  const Icon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className="inline-flex items-center gap-0.5 rounded-md bg-header px-1.5 py-0.5 font-semibold text-ink tabular-nums">
        <Icon size={14} aria-hidden />
        {change > 0 ? '+' : ''}
        {change}%
      </span>
      <span className="text-muted">{t('vsPrevious')}</span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  now,
  before,
  icon: Icon,
}: {
  label: string;
  value: ReactNode;
  now?: number;
  before?: number;
  icon: LucideIcon;
}) {
  return (
    <div className={`grid content-start gap-3 p-4 lg:p-5 ${cardClass}`}>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-sm font-medium text-muted">{label}</dt>
        <span className="grid size-9 place-items-center rounded-xl bg-header text-brand">
          <Icon size={18} aria-hidden />
        </span>
      </div>
      <dd className="grid gap-1.5">
        <span className="text-2xl font-bold tracking-tight tabular-nums lg:text-3xl">{value}</span>
        {now !== undefined && before !== undefined && <Delta now={now} before={before} />}
      </dd>
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
  className = '',
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`grid content-start gap-3 p-4 lg:p-5 ${cardClass} ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A ranked list with a bar for each row's share of the largest value. */
export function BarList({
  rows,
  empty,
}: {
  rows: { key: string; name: ReactNode; detail: string; value: number; label: string }[];
  empty: string;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="grid gap-2">
      {rows.map((row, i) => (
        <li key={row.key} className="grid gap-1">
          <div className="flex items-baseline gap-3 text-sm">
            <span className="w-5 shrink-0 text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
            <span className="shrink-0 text-muted tabular-nums">{row.detail}</span>
            <span className="w-24 shrink-0 text-right font-semibold tabular-nums">{row.label}</span>
          </div>
          <div className="ml-8 h-1.5 rounded-full bg-header">
            <div
              className="h-full rounded-full bg-tan"
              style={{ width: `${Math.max((row.value / max) * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Paid orders by the hour they were placed, so busy hours stand out. */
export function HourChart({ hours }: { hours: ReportView['byHour'] }) {
  const t = useTranslations('admin.reports');
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...hours.map((h) => h.orders), 1);
  const busiest = hours.reduce((best, h) => (h.orders > best.orders ? h : best), hours[0]!);
  const shown = active === null ? undefined : hours[active];
  const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

  return (
    <figure className="grid gap-3">
      <figcaption className="text-sm text-muted tabular-nums" aria-live="polite">
        {shown
          ? `${hourLabel(shown.hour)}: ${t('ordersCount', { count: shown.orders })} · ${formatMoney(shown.revenue)}`
          : busiest.orders > 0
            ? t('busiest', { hour: hourLabel(busiest.hour) })
            : t('noSales')}
      </figcaption>
      <div className="flex h-32 items-end gap-0.5" onMouseLeave={() => setActive(null)}>
        {hours.map((h, i) => (
          <button
            key={h.hour}
            type="button"
            aria-label={`${hourLabel(h.hour)}: ${t('ordersCount', { count: h.orders })}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={`block w-full rounded-t-sm ${h.orders ? 'bg-accent' : 'bg-line'} ${
                active === null || active === i ? '' : 'opacity-50'
              }`}
              style={{ height: h.orders ? `${Math.max((h.orders / max) * 100, 4)}%` : '2px' }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted tabular-nums">
        {[0, 6, 12, 18, 23].map((hour) => (
          <span key={hour}>{hourLabel(hour)}</span>
        ))}
      </div>
    </figure>
  );
}
