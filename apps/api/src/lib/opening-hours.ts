interface Hours {
  timezone: string;
  workingHours: { day: number; open: string; close: string }[];
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localParts(timezone: string, at: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    weekday: 'short',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    day: DAYS.indexOf(get('weekday')),
    time: `${get('hour')}:${get('minute')}`,
    date: `${get('year')}${get('month')}${get('day')}`,
  };
}

/** Local date of the venue as YYMMDD. */
export const localDate = (timezone: string, at = new Date()): string =>
  localParts(timezone, at).date;

/** Local date of the venue as YYYY-MM-DD. */
export const localDay = (timezone: string, at = new Date()): string =>
  localDate(timezone, at).replace(/^(..)(..)(..)$/, '20$1-$2-$3');

/** "HH:MM" strings compare correctly as text. The closing minute itself is already closed. */
export function isWithinHours({ timezone, workingHours }: Hours, at = new Date()): boolean {
  const { day, time } = localParts(timezone, at);
  const yesterday = (day + 6) % 7;
  return workingHours.some(({ day: d, open, close }) => {
    if (open === close) return d === day;
    if (open < close) return d === day && time >= open && time < close;
    // Open past midnight: the evening of one day and the early hours of the next.
    return (d === day && time >= open) || (d === yesterday && time < close);
  });
}

/** The moment a local date ("2026-12-24") and time ("19:30") mean in a time zone. */
export function zonedInstant(timezone: string, date: string, time: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  // How far the zone's clock is ahead of UTC at a moment.
  const offset = (at: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(at));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - at;
  };
  // A second pass settles a guess that crossed a clock change.
  const first = wanted - offset(wanted);
  return new Date(wanted - offset(first));
}
