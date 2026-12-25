'use client';

import { pickText, type ProfitTotals, type ProfitView } from '@qrpay/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { DailyReport } from '@/components/admin/finance/daily-report';
import { Expenses } from '@/components/admin/finance/expenses';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { BarList, Panel, RangePicker, monthStart, useRange } from '@/components/admin/stats';
import { ErrorText, Skeleton } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { signedMoney } from '@/lib/signed-money';

export default function FinancePage() {
  return (
    <Gate permission="finance:manage">
      <Finance />
    </Gate>
  );
}

function Finance() {
  const t = useTranslations('admin.finance');
  const locale = useLocale();
  const range = useRange(monthStart());
  const { from, to, query } = range;
  const profit = useQuery({
    queryKey: ['finance', 'profit', from, to],
    queryFn: () => authed<ProfitView>('GET', `/admin/finance/profit?${query}`),
    enabled: Boolean(from && to),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const data = profit.data;
  return (
    <PageBody title={t('title')}>
      <RangePicker range={range} months />
      <ErrorText error={profit.error} />
      {!data && !profit.error && <Skeleton />}
      {data && (
        <>
          <Statement data={data} />
          {data.portionsWithoutCost > 0 && (
            <p className={`flex flex-wrap items-center gap-3 p-4 ${cardClass}`}>
              <AlertTriangle size={20} aria-hidden className="shrink-0 text-brand" />
              <span className="min-w-0 flex-1 basis-60">
                {t('withoutCost', { count: data.portionsWithoutCost, all: data.portions })}
              </span>
              <Link href="/admin/stock" className="font-semibold underline underline-offset-4">
                {t('toRecipes')}
              </Link>
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={t('byCategory')}>
              <BarList
                empty={t('noExpenses')}
                rows={data.byCategory.map((c) => ({
                  key: c.category,
                  name: t(`category.${c.category}`),
                  detail: `${Math.round((c.amount / data.expenses) * 100)}%`,
                  value: c.amount,
                  label: signedMoney(c.amount),
                }))}
              />
            </Panel>
            <Panel title={t('topItems')}>
              <BarList
                empty={t('noItems')}
                rows={data.items.map((i, n) => ({
                  key: `${n}`,
                  name: pickText(i.name, locale),
                  detail: t('pieces', { count: i.quantity }),
                  value: i.revenue - i.cost,
                  label: signedMoney(i.revenue - i.cost),
                }))}
              />
            </Panel>
          </div>
        </>
      )}
      {from && to && <Expenses from={from} to={to} />}
      <p className="text-sm text-muted">{t('note')}</p>
      <DailyReport />
    </PageBody>
  );
}

const COSTS = ['ingredients', 'stockLoss', 'expenses', 'payroll'] as const;

/** Revenue down to profit, next to the period before. */
function Statement({ data }: { data: ProfitView }) {
  const t = useTranslations('admin.finance');
  const dates = useDates();
  const { previous } = data;
  const day = (date: string) => dates.dayMonth(`${date}T12:00:00Z`);
  const margin = (p: ProfitTotals) =>
    p.revenue > 0 && p.profit > 0
      ? t('ofRevenue', { percent: Math.round((p.profit / p.revenue) * 100) })
      : '';
  const cell = 'py-2.5 pl-4 text-right tabular-nums';
  return (
    <section className={`p-4 lg:p-6 ${cardClass}`}>
      <table className="w-full">
        <caption className="sr-only">{t('title')}</caption>
        <thead>
          <tr className="text-sm text-muted">
            <th scope="col" className="sr-only">
              {t('line')}
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              {t('now')}
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              {day(previous.from)}–{day(previous.to)}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          <tr>
            <th scope="row" className="py-2.5 text-left font-semibold">
              {t('revenue')}
            </th>
            <td className={`${cell} font-semibold`}>{signedMoney(data.revenue)}</td>
            <td className={`${cell} text-muted`}>{signedMoney(previous.revenue)}</td>
          </tr>
          {COSTS.map((key) => (
            <tr key={key}>
              <th scope="row" className="py-2.5 text-left font-normal">
                {t(key)}
              </th>
              {/* Costs are taken off, so they carry a minus; a found surplus is added. */}
              <td className={cell}>{signedMoney(-data[key])}</td>
              <td className={`${cell} text-muted`}>{signedMoney(-previous[key])}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink align-top">
            <th scope="row" className="pt-3 text-left text-lg font-bold">
              {t(data.profit < 0 ? 'loss' : 'profit')}
            </th>
            <td className="pt-3 pl-4 text-right tabular-nums">
              <span
                className={`block text-xl font-bold tracking-tight sm:text-2xl lg:text-3xl ${data.profit < 0 ? 'text-danger' : ''}`}
              >
                {signedMoney(data.profit)}
              </span>
              <span className="text-sm text-muted">{margin(data)}</span>
            </td>
            <td className="pt-3 pl-4 text-right text-muted tabular-nums">
              <span className="block font-semibold">{signedMoney(previous.profit)}</span>
              <span className="text-sm">{margin(previous)}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
