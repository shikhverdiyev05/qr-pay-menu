'use client';

import { useTranslations } from 'next-intl';

/** Minutes as "8 h 30 min". */
export function useDuration() {
  const t = useTranslations('admin.work');
  return (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return t('minutes', { count: rest });
    return rest === 0 ? t('hours', { count: hours }) : t('duration', { hours, minutes: rest });
  };
}

/** The clock in Baku, as a time input takes it: 09:05. */
export const clockInBaku = (at: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Baku',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
