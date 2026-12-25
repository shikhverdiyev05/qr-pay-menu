'use client';

import { type AuditRow, type Page } from '@qrpay/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Pager } from '@/components/admin/pager';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { ErrorText, Notice, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { signedMoney } from '@/lib/signed-money';

export default function AuditPage() {
  return (
    <Gate permission="audit:read">
      <Audit />
    </Gate>
  );
}

const show = (key: string, value: unknown): string => {
  if (['amount', 'price', 'cost', 'paid', 'bonus'].includes(key) && typeof value === 'number')
    return signedMoney(value);
  return typeof value === 'string' ? value : JSON.stringify(value);
};

function Audit() {
  const t = useTranslations('admin.audit');
  const dates = useDates();
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ['audit', page],
    queryFn: () => authed<Page<AuditRow>>('GET', `/admin/audit?page=${page}`),
    placeholderData: keepPreviousData,
  });
  // Dots separate levels in translation keys.
  const label = (action: string) => {
    const key = `action.${action.replaceAll('.', '_')}`;
    return t.has(key) ? t(key) : action;
  };
  return (
    <PageBody title={t('title')}>
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton />}
      {list.data?.rows.length === 0 && <Notice title={t('empty')} />}
      <ul className={`divide-y divide-line ${list.data?.rows.length ? cardClass : ''}`}>
        {list.data?.rows.map((row) => (
          <li key={row.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="font-medium">{label(row.action)}</p>
              {row.changes && (
                <p className="text-sm break-words text-muted">
                  {Object.entries(row.changes)
                    .map(([key, value]) => `${key}: ${show(key, value)}`)
                    .join(' · ')}
                </p>
              )}
            </div>
            <p className="text-sm text-muted sm:text-right">
              {row.actor ?? t('unknown')} · {row.ip.replace('::ffff:', '')}
              <br />
              {dates.dateTimeSeconds(row.createdAt)}
            </p>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
    </PageBody>
  );
}
