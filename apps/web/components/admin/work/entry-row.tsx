'use client';

import type { WorkEntryView } from '@qrpay/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useDates } from '@/lib/dates';
import { clockInBaku, useDuration } from './shared';

/** One stay at work: who, when, how long. */
export function EntryRow({
  entry,
  withName = false,
  actions,
}: {
  entry: WorkEntryView;
  withName?: boolean;
  actions?: ReactNode;
}) {
  const t = useTranslations('admin.work');
  const dates = useDates();
  const duration = useDuration();
  const day = dates.date(`${entry.date}T12:00:00Z`);
  const start = clockInBaku(entry.startedAt);
  const times = entry.forgotten
    ? `${start}–?`
    : `${start}–${entry.endedAt ? clockInBaku(entry.endedAt) : ''}`;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-semibold break-words">{withName ? entry.name : day}</p>
        <p className="text-sm break-words text-muted tabular-nums">
          {[
            withName && day,
            times,
            entry.note,
            entry.editedBy && t('editedBy', { name: entry.editedBy }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <p className={`font-bold tabular-nums ${entry.forgotten ? 'text-danger' : ''}`}>
        {entry.forgotten ? t('forgotten') : entry.endedAt ? duration(entry.minutes) : t('atWork')}
      </p>
      {actions}
    </li>
  );
}
