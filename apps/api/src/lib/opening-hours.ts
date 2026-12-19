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
