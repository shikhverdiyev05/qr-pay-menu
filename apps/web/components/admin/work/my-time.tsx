'use client';

import type { MyWorkView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { cardClass } from '../shell';
import { EntryRow } from './entry-row';
import { useDuration } from './shared';

/** The person's own clock: come, leave, and the hours of this month. */
export function MyTime() {
  const t = useTranslations('admin.work');
  const dates = useDates();
  const duration = useDuration();
  const client = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const me = useQuery({
    queryKey: ['work', 'me'],
    queryFn: () => authed<MyWorkView>('GET', '/admin/work/me'),
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const press = useMutation({
    mutationFn: (action: 'start' | 'stop') => authed('POST', `/admin/work/${action}`),
    // Also after an error: the other tab or phone may have pressed it first.
    onSettled: () => {
      setNow(Date.now());
      return client.invalidateQueries({ queryKey: ['work'] });
    },
  });
  if (!me.data) return me.error ? <ErrorText error={me.error} /> : <Skeleton rows={3} />;
  const { openSince, minutes, entries } = me.data;
  const soFar = openSince ? Math.max(0, Math.floor((now - Date.parse(openSince)) / 60_000)) : 0;
  return (
    <>
      <section
        aria-label={t('tabs.mine')}
        className={`grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center lg:p-6 ${cardClass}`}
      >
        <div>
          <p className="text-2xl font-bold">{t(openSince ? 'atWork' : 'notAtWork')}</p>
          <p className="text-muted">
            {openSince
              ? t('since', { time: dates.dateTime(openSince), duration: duration(soFar) })
              : t('startHint')}
          </p>
        </div>
        <Button
          variant={openSince ? 'secondary' : 'primary'}
          className="min-h-14 px-6 text-lg"
          disabled={press.isPending}
          onClick={() => press.mutate(openSince ? 'stop' : 'start')}
        >
          {openSince ? <LogOut size={20} aria-hidden /> : <LogIn size={20} aria-hidden />}
          {t(openSince ? 'stop' : 'start')}
        </Button>
        <ErrorText error={press.error} />
      </section>
      <section aria-label={t('thisMonth')} className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{t('thisMonth')}</h2>
          <p className="font-bold tabular-nums">{duration(minutes)}</p>
        </div>
        {entries.length === 0 ? (
          <p className={`p-5 text-muted ${cardClass}`}>{t('noEntries')}</p>
        ) : (
          <ul className={`divide-y divide-line ${cardClass}`}>
            {entries.map((e) => (
              <EntryRow key={e.id} entry={e} />
            ))}
          </ul>
        )}
        {entries.some((e) => e.forgotten) && (
          <p className="text-sm text-muted">{t('forgottenMine')}</p>
        )}
      </section>
    </>
  );
}
