'use client';

import type { CustomerView, Page } from '@qrpay/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useState } from 'react';
import { CustomerDetail } from '@/components/admin/loyalty/customer-detail';
import { Rules } from '@/components/admin/loyalty/rules';
import { useLoyalty } from '@/components/admin/loyalty/use-loyalty';
import { Pager } from '@/components/admin/pager';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { ErrorText, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { showPhone } from '@/lib/phone';
import { signedMoney } from '@/lib/signed-money';

export default function CustomersPage() {
  return (
    <Gate permission="loyalty:manage">
      <Customers />
    </Gate>
  );
}

function Customers() {
  const t = useTranslations('admin.loyalty');
  const dates = useDates();
  const rules = useLoyalty();
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<CustomerView | null>(null);
  const search = useDeferredValue(text.trim());
  const list = useQuery({
    queryKey: ['loyalty', 'customers', search, page],
    queryFn: () =>
      authed<Page<CustomerView>>(
        'GET',
        `/admin/loyalty/customers?page=${page}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  return (
    <PageBody title={t('title')}>
      <ErrorText error={rules.error ?? list.error} />
      {rules.data && <Rules rules={rules.data} />}
      <section aria-label={t('guests')} className="grid gap-3">
        <h2 className="text-lg font-bold">{t('guests')}</h2>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3">
          <Search size={18} aria-hidden className="text-muted" />
          <input
            type="search"
            value={text}
            maxLength={100}
            onChange={(e) => {
              setText(e.target.value);
              setPage(1);
            }}
            placeholder={t('search')}
            aria-label={t('search')}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        {!list.data && !list.error && <Skeleton rows={3} />}
        {list.data?.rows.length === 0 && (
          <p className={`p-5 text-muted ${cardClass}`}>{t(search ? 'nothing' : 'empty')}</p>
        )}
        <ul className={list.data?.rows.length ? `divide-y divide-line ${cardClass}` : ''}>
          {list.data?.rows.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setOpen(c)}
                className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-bg"
              >
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{c.name}</span>
                  <span className="block text-sm text-muted">
                    {[
                      showPhone(c.phone),
                      t('visits', { count: c.visits }),
                      c.lastVisitAt && dates.date(c.lastVisitAt),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">{signedMoney(c.balance)}</span>
              </button>
            </li>
          ))}
        </ul>
        <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      </section>
      {open && <CustomerDetail customer={open} onClose={() => setOpen(null)} />}
    </PageBody>
  );
}
