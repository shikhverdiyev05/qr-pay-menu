import type { PublicVenueView } from '@qrpay/shared';

type Hours = PublicVenueView['workingHours'];

// Monday first. Day 0 is Sunday.
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

const minutes = (clock: string) => {
  const [h = 0, m = 0] = clock.split(':').map(Number);
  return h * 60 + m;
};

/** The day and minute of the week now in Baku. */
function bakuNow(date = new Date()): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Baku',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

/**
 * Whether the venue is open now. Equal times mean around the clock, and a closing time before the
 * opening time runs past midnight into the next day.
 */
export function isOpenNow(hours: Hours, date = new Date()): boolean {
  const { day, minute } = bakuNow(date);
  return hours.some((h) => {
    const open = minutes(h.open);
    const close = minutes(h.close);
    if (open === close) return h.day === day;
    if (open < close) return h.day === day && minute >= open && minute < close;
    return (h.day === day && minute >= open) || ((h.day + 1) % 7 === day && minute < close);
  });
}

export const isAlwaysOpen = (hours: Hours): boolean =>
  WEEK.every((day) => hours.some((h) => h.day === day && h.open === h.close));

/** Days in a row with the same hours, as one line: "Monday – Friday 08:00 – 23:00". */
export function groupHours(hours: Hours): { from: number; to: number; times: string[] | null }[] {
  const rows: { from: number; to: number; times: string[] | null }[] = [];
  for (const day of WEEK) {
    const times = hours
      .filter((h) => h.day === day)
      .sort((a, b) => a.open.localeCompare(b.open))
      .map((h) => (h.open === h.close ? '24h' : `${h.open} – ${h.close}`));
    const value = times.length ? times : null;
    const last = rows.at(-1);
    if (last && JSON.stringify(last.times) === JSON.stringify(value)) last.to = day;
    else rows.push({ from: day, to: day, times: value });
  }
  return rows;
}
