import { useLocale } from 'next-intl';

/**
 * Numeric dates in Baku time. Chrome has no Azerbaijani date data and prints "M12 19" for
 * December 19, so the Russian pattern (19.12.2026, 19:09) is used, which is also the local one.
 */
export function useDates() {
  const pattern = useLocale() === 'en' ? 'en-GB' : 'ru-RU';
  const format = (options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat(pattern, { timeZone: 'Asia/Baku', ...options });
    return (date: string | Date) => formatter.format(new Date(date));
  };
  const date = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  return {
    date: format(date),
    dateTime: format({ ...date, ...time }),
    dateTimeSeconds: format({ ...date, ...time, second: '2-digit' }),
    dayMonth: format({ day: '2-digit', month: '2-digit' }),
    month: format({ month: '2-digit', year: 'numeric' }),
  };
}
