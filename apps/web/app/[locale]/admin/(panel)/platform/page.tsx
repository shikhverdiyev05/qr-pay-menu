'use client';

import { formatMoney, type PlatformStatsView } from '@qrpay/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Receipt, ShoppingBag, Store, Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SalesChart } from '@/components/admin/sales-chart';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { BarList, Panel, RangePicker, StatTile, useRange } from '@/components/admin/stats';
import { ErrorText, Skeleton } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { authed, chosenVenue } from '@/lib/api';

export default function PlatformPage() {
  return (
    <Gate permission="venue:create">
      <PlatformStats />
    </Gate>
  );
}

function PlatformStats() {
  const t = useTranslations('admin.platform');
  const r = useTranslations('admin.reports');
  const payment = useTranslations('payment');
  const router = useRouter();
  const client = useQueryClient();
  const range = useRange();
  const { from, to, query } = range;
  const stats = useQuery({
    queryKey: ['platform-stats', from, to],
    queryFn: () => authed<PlatformStatsView>('GET', `/platform/stats?${query}`),
    enabled: Boolean(from && to),
    placeholderData: keepPreviousData,
  });
  const data = stats.data;

  function open(id: string) {
    chosenVenue.set(id);
    // Nothing loaded for the previous venue may stay on the screen.
    client.removeQueries({
      predicate: (q) => !['me', 'venues', 'platform-stats'].includes(q.queryKey[0] as string),
    });
    router.push('/admin/reports');
  }

  return (
    <PageBody title={t('title')}>
      <RangePicker range={range} />
      <ErrorText error={stats.error} />
      {!data && !stats.error && <Skeleton />}
      {data && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
            <StatTile
              icon={Wallet}
              label={r('revenue')}
              value={formatMoney(data.revenue)}
              now={data.revenue}
              before={data.previous.revenue}
            />
            <StatTile
              icon={ShoppingBag}
              label={r('paidOrders')}
              value={data.paidOrders}
              now={data.paidOrders}
              before={data.previous.paidOrders}
            />
            <StatTile
              icon={Receipt}
              label={r('averageCheck')}
              value={formatMoney(data.averageCheck)}
              now={data.averageCheck}
              before={data.previous.averageCheck}
            />
            <StatTile
              icon={Ban}
              label={r('stoppedOrders')}
              value={data.stoppedOrders}
              now={data.stoppedOrders}
              before={data.previous.stoppedOrders}
            />
            <StatTile icon={Store} label={t('venues')} value={data.venues.total} />
          </dl>
          <div className="grid gap-4 lg:grid-cols-3">
            <section className={`p-4 lg:col-span-2 lg:p-5 ${cardClass}`}>
              <SalesChart days={data.days} />
            </section>
            <Panel title={t('venueStates')}>
              <dl className="grid gap-2 text-sm">
                {(['active', 'closed', 'suspended'] as const).map((status) => (
                  <div
                    key={status}
                    className="flex items-center justify-between rounded-xl bg-header px-3 py-2.5"
                  >
                    <dt className="font-medium">{t(`status.${status}`)}</dt>
                    <dd className="font-bold tabular-nums">{data.venues[status]}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={t('topVenues')}>
              <BarList
                empty={r('noSales')}
                rows={data.topVenues.map((v) => ({
                  key: v.id,
                  name: (
                    <button
                      type="button"
                      onClick={() => open(v.id)}
                      className="max-w-full truncate text-left underline-offset-4 hover:underline"
                    >
                      {v.name}
                    </button>
                  ),
                  detail: r('ordersCount', { count: v.orders }),
                  value: v.revenue,
                  label: formatMoney(v.revenue),
                }))}
              />
            </Panel>
            <Panel title={r('byPayment')}>
              <BarList
                empty={r('noSales')}
                rows={data.byPaymentType.map((p) => ({
                  key: p.type,
                  name: payment(p.type),
                  detail: r('ordersCount', { count: p.orders }),
                  value: p.revenue,
                  label: formatMoney(p.revenue),
                }))}
              />
            </Panel>
          </div>
          <p className="text-sm text-muted">{t('note')}</p>
        </>
      )}
    </PageBody>
  );
}
