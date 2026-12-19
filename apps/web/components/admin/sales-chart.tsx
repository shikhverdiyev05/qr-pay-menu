'use client';

import { formatMoney, type ReportView } from '@qrpay/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useDates } from '@/lib/dates';

/** Longer ranges are grouped by month, because daily bars would be thinner than a pixel. */
const MAX_DAILY = 62;

function toBars(days: ReportView['days']) {
  if (days.length <= MAX_DAILY) return { monthly: false, bars: days };
  const months = new Map<string, ReportView['days'][number]>();
  for (const d of days) {
    const day = `${d.day.slice(0, 7)}-01`;
    const sum = months.get(day) ?? { day, revenue: 0, orders: 0 };
    months.set(day, {
      day,
      revenue: sum.revenue + d.revenue,
      orders: sum.orders + d.orders,
    });
  }
  return { monthly: true, bars: [...months.values()] };
}

/** A round top value, at least 1 AZN, so the axis labels are easy to read. */
function niceMax(value: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 100)));
  return [1, 2, 4, 5, 10].map((m) => m * step).find((m) => m >= value) ?? value;
}

export function SalesChart({ days }: { days: ReportView['days'] }) {
  const t = useTranslations('admin.reports');
  const dates = useDates();
  const [active, setActive] = useState<number | null>(null);
  const { monthly, bars } = toBars(days);
  const max = niceMax(Math.max(...bars.map((b) => b.revenue)));
  const label = (day: string) => {
    // Noon UTC is the same date in Baku.
    const noon = `${day}T12:00:00Z`;
    return monthly ? dates.month(noon) : dates.dayMonth(noon);
  };
  const shown = active === null ? undefined : bars[active];
  const first = bars[0];
  const last = bars.at(-1);

  return (
    <figure className="grid gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{monthly ? t('byMonth') : t('byDay')}</span>
        <span className="text-sm text-muted tabular-nums" aria-live="polite">
          {shown
            ? `${label(shown.day)}: ${formatMoney(shown.revenue)} · ${t('ordersCount', { count: shown.orders })}`
            : t('chartHint')}
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
        <div className="flex h-48 flex-col justify-between text-right text-xs text-muted tabular-nums">
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="-my-2">
              {formatMoney(Math.round(v))}
            </span>
          ))}
        </div>
        <div className="relative h-48" onMouseLeave={() => setActive(null)}>
          {[0, 50, 100].map((top) => (
            <div key={top} className="absolute inset-x-0 h-px bg-line" style={{ top: `${top}%` }} />
          ))}
          <div className="absolute inset-0 flex gap-0.5">
            {bars.map((bar, i) => (
              <button
                key={bar.day}
                type="button"
                aria-label={`${label(bar.day)}: ${formatMoney(bar.revenue)}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                className="flex min-w-0 flex-1 items-end justify-center"
              >
                <span
                  className={`block w-full max-w-10 rounded-t bg-accent ${
                    active === null || active === i ? '' : 'opacity-50'
                  }`}
                  style={{ height: `${(bar.revenue / max) * 100}%` }}
                />
              </button>
            ))}
          </div>
        </div>
        <span />
        <div className="flex justify-between pt-2 text-xs text-muted">
          {first && <span>{label(first.day)}</span>}
          {last && bars.length > 1 && <span>{label(last.day)}</span>}
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-muted">{t('asTable')}</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-medium">{t('date')}</th>
                <th className="py-1 text-right font-medium">{t('orders')}</th>
                <th className="py-1 text-right font-medium">{t('revenue')}</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.day} className="border-t border-line">
                  <td className="py-1">{label(bar.day)}</td>
                  <td className="py-1 text-right">{bar.orders}</td>
                  <td className="py-1 text-right">{formatMoney(bar.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
