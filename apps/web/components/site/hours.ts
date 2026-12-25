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
 * Whether the venue is open on a day (0 is Sunday) at a minute of that day. Equal times mean around
 * the clock, and a closing time before the opening time runs past midnight into the next day.
 */
export function isOpenAt(hours: Hours, day: number, minute: number): boolean {
  return hours.some((h) => {
    const open = minutes(h.open);
    const close = minutes(h.close);
    if (open === close) return h.day === day;
    if (open < close) return h.day === day && minute >= open && minute < close;
    return (h.day === day && minute >= open) || ((h.day + 1) % 7 === day && minute < close);
  });
}

export function isOpenNow(hours: Hours, date = new Date()): boolean {
  const { day, minute } = bakuNow(date);
  return isOpenAt(hours, day, minute);
}

/** Today's date in Baku, as YYYY-MM-DD. */
export const bakuToday = (date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku' }).format(date);

export const addDays = (isoDate: string, days: number): string =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** The server's 30 minutes, and 15 to fill the form in. */
const NOTICE_MINUTES = 45;

/**
 * Booking times of a date every half hour, while the venue is open for the next half hour too.
 * The server asks for half an hour's notice; today's start later, so there is time for the form.
 */
export function bookingSlots(hours: Hours, isoDate: string, date = new Date()): string[] {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  const now = bakuNow(date);
  const earliest = isoDate === bakuToday(date) ? now.minute + NOTICE_MINUTES : 0;
  const slots: string[] = [];
  for (let minute = 0; minute < 24 * 60; minute += 30) {
    if (minute < earliest) continue;
    const end = minute + 29;
    const openToEnd =
      end < 24 * 60 ? isOpenAt(hours, day, end) : isOpenAt(hours, (day + 1) % 7, end - 24 * 60);
    if (isOpenAt(hours, day, minute) && openToEnd) slots.push(clock(minute));
  }
  return slots;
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
