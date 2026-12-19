'use client';

import { formatMoney, shortOrderNumber } from '@qrpay/shared';
import { ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { BackHeader } from '@/components/customer/back-header';
import { useOrders } from '@/components/customer/hooks';
import { CustomerShell } from '@/components/customer/shell';
import { Notice, Skeleton, useErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';

export default function OrdersPage() {
  return <CustomerShell>{() => <Orders />}</CustomerShell>;
}

function Orders() {
  const t = useTranslations('customer');
  const status = useTranslations('status');
  const errorText = useErrorText();
  const { data, error } = useOrders();
  return (
    <>
      <BackHeader title={t('myOrders')} />
      {!data && (error ? <Notice title={errorText(error)} /> : <Skeleton rows={3} />)}
      {data?.length === 0 && <Notice icon={<ReceiptText size={48} />} title={t('noOrders')} />}
      <ul className="grid gap-3 px-4">
        {data?.map((order) => (
          <li key={order.id}>
            <Link
              href={`/orders/${order.id}`}
              className="flex items-center justify-between rounded-2xl border border-line bg-surface p-4"
            >
              <span>
                <span className="block font-semibold">№ {shortOrderNumber(order.orderNumber)}</span>
                <span className="text-muted">{status(order.status)}</span>
              </span>
              <span className="font-semibold tabular-nums">{formatMoney(order.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
