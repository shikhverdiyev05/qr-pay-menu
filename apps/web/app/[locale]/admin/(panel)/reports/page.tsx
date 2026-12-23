'use client';

import { formatMoney, pickText, type ReportView } from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Ban, Download, Receipt, ShoppingBag, Wallet } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { SalesChart } from '@/components/admin/sales-chart';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import {
  BarList,
  HourChart,
  Panel,
  RangePicker,
  StatTile,
  useRange,
} from '@/components/admin/stats';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { authed, download } from '@/lib/api';

export default function ReportsPage() {
  return (
    <Gate permission="report:read">
      <Reports />
    </Gate>
  );
}

function Reports() {
  const t = useTranslations('admin.reports');
  const payment = useTranslations('payment');
  const locale = useLocale();
  const range = useRange();
  const { from, to, query } = range;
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

  return (
    <PageBody
      title={t('title')}
      actions={
        <Button variant="secondary" disabled={csv.isPending} onClick={() => csv.mutate()}>
          <Download size={18} /> {t('export')}
        </Button>
      }
    >
      <RangePicker range={range} />
      <ErrorText error={report.error ?? csv.error} />
      {!data && !report.error && <Skeleton />}
      {data && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatTile
              icon={Wallet}
              label={t('revenue')}
              value={formatMoney(data.revenue)}
              now={data.revenue}
              before={data.previous.revenue}
            />
            <StatTile
              icon={ShoppingBag}
              label={t('paidOrders')}
              value={data.paidOrders}
              now={data.paidOrders}
              before={data.previous.paidOrders}
            />
            <StatTile
              icon={Receipt}
              label={t('averageCheck')}
              value={formatMoney(data.averageCheck)}
              now={data.averageCheck}
              before={data.previous.averageCheck}
            />
            <StatTile
              icon={Ban}
              label={t('stoppedOrders')}
              value={data.stoppedOrders}
              now={data.stoppedOrders}
              before={data.previous.stoppedOrders}
            />
          </dl>
          <div className="grid gap-4 lg:grid-cols-3">
            <section className={`p-4 lg:col-span-2 lg:p-5 ${cardClass}`}>
              <SalesChart days={data.days} />
            </section>
            <Panel title={t('byHour')}>
              <HourChart hours={data.byHour} />
            </Panel>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={t('topItems')}>
              <BarList
                empty={t('noSales')}
                rows={data.topItems.map((i, n) => ({
                  key: `${n}`,
                  name: pickText(i.name, locale),
                  detail: t('pieces', { count: i.quantity }),
                  value: i.revenue,
                  label: formatMoney(i.revenue),
                }))}
              />
            </Panel>
            <div className="grid content-start gap-4">
              <Panel title={t('byPayment')}>
                <BarList
                  empty={t('noSales')}
                  rows={data.byPaymentType.map((p) => ({
                    key: p.type,
                    name: payment(p.type),
                    detail: t('ordersCount', { count: p.orders }),
                    value: p.revenue,
                    label: formatMoney(p.revenue),
                  }))}
                />
              </Panel>
              <Panel title={t('topTables')}>
                <BarList
                  empty={t('noSales')}
                  rows={data.topTables.map((table) => ({
                    key: table.name,
                    name: table.name,
                    detail: t('ordersCount', { count: table.orders }),
                    value: table.revenue,
                    label: formatMoney(table.revenue),
                  }))}
                />
              </Panel>
            </div>
          </div>
          <p className="text-sm text-muted">{t('note')}</p>
        </>
      )}
    </PageBody>
  );
}
