'use client';

import { formatMoney, pickText, type ReportView } from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { SalesChart } from '@/components/admin/sales-chart';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { authed, download } from '@/lib/api';

export default function ReportsPage() {
  return (
    <Gate permission="report:read">
      <Reports />
    </Gate>
  );
}

/** Calendar date in Baku, `daysAgo` days back, as YYYY-MM-DD. */
const dateInBaku = (daysAgo = 0) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(
    Date.now() - daysAgo * 86_400_000,
  );
const PRESETS = [1, 7, 30] as const;

function Reports() {
  const t = useTranslations('admin.reports');
  const payment = useTranslations('payment');
  const locale = useLocale();
  const [from, setFrom] = useState(() => dateInBaku(6));
  const [to, setTo] = useState(() => dateInBaku());
  const query = `from=${from}&to=${to}`;
  const report = useQuery({
    queryKey: ['report', from, to],
    queryFn: () => authed<ReportView>('GET', `/admin/reports?${query}`),
    enabled: Boolean(from && to),
    placeholderData: keepPreviousData,
  });
  const csv = useMutation({
    mutationFn: () => download(`/admin/reports/orders.csv?${query}`, `${from}-${to}.csv`),
  });
  const data = report.data;
  const tiles = data && [
    [t('revenue'), formatMoney(data.revenue)],
    [t('paidOrders'), data.paidOrders],
    [t('averageCheck'), formatMoney(data.averageCheck)],
    [t('stoppedOrders'), data.stoppedOrders],
  ];
  const dateInput = 'min-h-11 rounded-xl border border-line bg-surface px-3';

  return (
    <PageBody
      title={t('title')}
      actions={
        <Button variant="secondary" disabled={csv.isPending} onClick={() => csv.mutate()}>
          <Download size={18} /> {t('export')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((days) => {
          const start = dateInBaku(days - 1);
          const selected = from === start && to === dateInBaku();
          return (
            <Button
              key={days}
              variant={selected ? 'primary' : 'secondary'}
              aria-pressed={selected}
              onClick={() => {
                setFrom(start);
                setTo(dateInBaku());
              }}
            >
              {t(`preset.${days}`)}
            </Button>
          );
        })}
        <input
          type="date"
          aria-label={t('from')}
          value={from}
          max={to}
          onChange={(e) => setFrom(e.target.value)}
          className={dateInput}
        />
        <input
          type="date"
          aria-label={t('to')}
          value={to}
          min={from}
          onChange={(e) => setTo(e.target.value)}
          className={dateInput}
        />
      </div>
      <ErrorText error={report.error ?? csv.error} />
      {!data && !report.error && <Skeleton />}
      {data && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles?.map(([label, value]) => (
              <div key={label} className={`p-4 ${cardClass}`}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="mt-1 text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <section className={`p-4 ${cardClass}`}>
            <SalesChart days={data.days} />
          </section>
          <div className="grid gap-5 md:grid-cols-2">
            <RankTable
              title={t('topItems')}
              empty={t('noSales')}
              rows={data.topItems.map((i) => [
                pickText(i.name, locale),
                t('pieces', { count: i.quantity }),
                formatMoney(i.revenue),
              ])}
            />
            <RankTable
              title={t('byPayment')}
              empty={t('noSales')}
              rows={data.byPaymentType.map((p) => [
                payment(p.type),
                t('ordersCount', { count: p.orders }),
                formatMoney(p.revenue),
              ])}
            />
          </div>
          <p className="text-sm text-muted">{t('note')}</p>
        </>
      )}
    </PageBody>
  );
}

function RankTable({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: [string, string, string][];
  empty: string;
}) {
  return (
    <section className={`p-4 ${cardClass}`}>
      <h2 className="mb-2 font-semibold">{title}</h2>
      {rows.length === 0 && <p className="text-muted">{empty}</p>}
      <table className="w-full tabular-nums">
        <tbody className="divide-y divide-line">
          {rows.map(([name, count, sum]) => (
            <tr key={name}>
              <th scope="row" className="py-2 text-left font-medium">
                {name}
              </th>
              <td className="px-2 py-2 text-right text-muted">{count}</td>
              <td className="py-2 text-right">{sum}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
