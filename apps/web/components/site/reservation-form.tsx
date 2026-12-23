'use client';

import type { PublicVenueView, ReservationInput, ReservationReceipt } from '@qrpay/shared';
import { useMutation } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ErrorText } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, bakuToday, bookingSlots } from './hours';

const DAYS_AHEAD = 60;
const input =
  'min-h-12 w-full rounded-xl border border-line bg-bg px-3 font-normal text-ink placeholder:text-muted/70';

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      {text}
      {children}
    </label>
  );
}

/** The site's booking form. The venue answers later; the guest keeps the code. */
export function ReservationForm({ slug, venue }: { slug: string; venue: PublicVenueView }) {
  const t = useTranslations('site.form');
  // Today is the visitor's clock, so it is only known in the browser.
  const [today, setToday] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  useEffect(() => {
    const now = bakuToday();
    setToday(now);
    setDate(now);
  }, []);
  const slots = useMemo(
    () => (date ? bookingSlots(venue.workingHours, date) : []),
    [venue.workingHours, date],
  );
  useEffect(() => {
    if (!slots.includes(time)) setTime(slots.find((s) => s >= '19:00') ?? slots.at(0) ?? '');
  }, [slots, time]);

  const send = useMutation({
    mutationFn: (body: ReservationInput) =>
      api.post<ReservationReceipt>(`/public/venues/${slug}/reservations`, body),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => (form.get(name) as string | null)?.trim() ?? '';
    send.mutate({
      name: text('name'),
      phone: text('phone'),
      email: text('email') || null,
      partySize: Number(form.get('partySize')),
      date,
      time,
      note: text('note') || null,
    });
  }

  if (send.data) {
    const r = send.data;
    return (
      <div className="grid justify-items-start gap-4 rounded-3xl bg-surface p-6 text-ink sm:p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-header text-brand">
          <CalendarCheck size={24} aria-hidden />
        </span>
        <h3 className="text-2xl font-bold">{t('sentTitle', { name: r.name })}</h3>
        <p className="text-muted">{t('sentText')}</p>
        <dl className="grid w-full grid-cols-3 gap-3 rounded-2xl border border-line p-4">
          <div>
            <dt className="text-xs font-semibold text-brand">{t('code')}</dt>
            <dd className="font-mono text-lg font-bold tracking-wider">{r.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-brand">{t('when')}</dt>
            <dd className="font-semibold tabular-nums">
              {r.date.split('-').reverse().join('.')} · {r.time}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-brand">{t('guests')}</dt>
            <dd className="font-semibold">{r.partySize}</dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={() => send.reset()}
          className="font-semibold text-brand underline-offset-4 hover:underline"
        >
          {t('another')}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      aria-label={t('title')}
      className="grid gap-4 rounded-3xl bg-surface p-5 text-ink shadow-xl shadow-black/20 sm:grid-cols-2 sm:p-7"
    >
      <Label text={t('name')}>
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          className={input}
        />
      </Label>
      <Label text={t('phone')}>
        <input
          name="phone"
          type="tel"
          required
          maxLength={30}
          pattern="\+?[\d\s()\-]{7,30}"
          autoComplete="tel"
          placeholder="+994 50 000 00 00"
          className={input}
        />
      </Label>
      <Label text={t('date')}>
        <input
          type="date"
          required
          value={date}
          min={today ?? undefined}
          max={today ? addDays(today, DAYS_AHEAD) : undefined}
          onChange={(e) => setDate(e.target.value)}
          className={input}
        />
      </Label>
      <Label text={t('time')}>
        <select
          required
          value={time}
          disabled={slots.length === 0}
          onChange={(e) => setTime(e.target.value)}
          className={input}
        >
          {slots.length === 0 && <option value="">{t('noSlots')}</option>}
          {slots.map((slot) => (
            <option key={slot} value={slot}>
              {slot}
            </option>
          ))}
        </select>
      </Label>
      <Label text={t('guests')}>
        <select name="partySize" defaultValue="2" className={input}>
          {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {t('people', { count: n })}
            </option>
          ))}
        </select>
      </Label>
      <Label text={t('email')}>
        <input name="email" type="email" maxLength={254} autoComplete="email" className={input} />
      </Label>
      <div className="sm:col-span-2">
        <Label text={t('note')}>
          <textarea
            name="note"
            rows={2}
            maxLength={500}
            placeholder={t('notePlaceholder')}
            className={`${input} py-3`}
          />
        </Label>
      </div>
      <div className="grid gap-3 sm:col-span-2">
        <ErrorText error={send.error} />
        <button
          type="submit"
          disabled={send.isPending || !time}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 font-semibold text-on-accent transition hover:opacity-90 disabled:opacity-50"
        >
          {send.isPending ? t('sending') : t('submit')}
        </button>
        <p className="text-xs text-muted">{t('privacy')}</p>
      </div>
    </form>
  );
}
