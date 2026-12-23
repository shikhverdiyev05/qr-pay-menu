'use client';

import {
  RESERVATION_STATUSES,
  RESERVATION_TRANSITIONS,
  type ReservationInput,
  type ReservationStatus,
  type ReservationView,
} from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, MessageSquareText, Phone, Plus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { addDays, bakuToday } from '@/components/site/hours';
import { Button, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';

export default function ReservationsPage() {
  return (
    <Gate permission="reservation:manage">
      <Reservations />
    </Gate>
  );
}

const RANGES = [
  { key: 'today', from: 0, to: 0 },
  { key: 'tomorrow', from: 1, to: 1 },
  { key: 'week', from: 0, to: 6 },
  { key: 'month', from: 0, to: 29 },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

// Theme colours only, so both light and dark modes read well.
const STATUS_STYLE: Record<ReservationStatus, string> = {
  pending: 'bg-tan/30 text-ink ring-1 ring-tan',
  confirmed: 'bg-accent text-on-accent',
  arrived: 'bg-bg text-ink ring-1 ring-line',
  declined: 'bg-line/70 text-muted',
  cancelled: 'bg-line/70 text-muted',
  no_show: 'bg-danger/15 text-danger',
};

const dotted = (date: string) => date.split('-').reverse().join('.');
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

function Reservations() {
  const t = useTranslations('admin.reservations');
  const days = useTranslations('admin.settings.day');
  const client = useQueryClient();
  const [range, setRange] = useState<RangeKey>('week');
  const [status, setStatus] = useState<ReservationStatus | 'all'>('all');
  const [adding, setAdding] = useState(false);

  const today = bakuToday();
  const chosen = RANGES.find((r) => r.key === range) ?? RANGES[2];
  const from = addDays(today, chosen.from);
  const to = addDays(today, chosen.to);
  const query = `from=${from}&to=${to}${status === 'all' ? '' : `&status=${status}`}`;
  const list = useQuery({
    queryKey: ['reservations', query],
    queryFn: () => authed<ReservationView[]>('GET', `/admin/reservations?${query}`),
    refetchInterval: 30_000,
  });
  const reload = () => void client.invalidateQueries({ queryKey: ['reservations'] });

  const change = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ReservationStatus }) =>
      authed('PATCH', `/admin/reservations/${id}/status`, { status: next }),
    onSettled: reload,
  });

  const byDate = new Map<string, ReservationView[]>();
  for (const r of list.data ?? []) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);

  const chip = (active: boolean) =>
    `min-h-10 shrink-0 rounded-xl border px-3 text-sm font-semibold transition-colors ${
      active
        ? 'border-accent bg-accent text-on-accent'
        : 'border-line bg-surface text-ink hover:border-ink'
    }`;

  return (
    <PageBody
      title={t('title')}
      actions={
        <Button onClick={() => setAdding(true)}>
          <Plus size={18} /> {t('add')}
        </Button>
      }
    >
      <div className="grid gap-3">
        <div
          role="group"
          aria-label={t('range')}
          className="no-scrollbar flex gap-2 overflow-x-auto"
        >
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={chip(range === r.key)}
            >
              {t(`ranges.${r.key}`)}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label={t('statusFilter')}
          className="no-scrollbar flex gap-2 overflow-x-auto"
        >
          {(['all', ...RESERVATION_STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className={chip(status === s)}
            >
              {t(`status.${s}`)}
            </button>
          ))}
        </div>
      </div>

      <ErrorText error={list.error ?? change.error} />
      {!list.data && !list.error && <Skeleton />}
      {list.data?.length === 0 && <Notice title={t('empty')}>{t('emptyText')}</Notice>}

      {[...byDate].map(([date, rows]) => (
        <section key={date} className="grid gap-3">
          <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg font-bold">
            {date === today ? t('ranges.today') : days(String(weekday(date)))}
            <span className="text-sm font-semibold text-muted tabular-nums">
              {dotted(date)} ·{' '}
              {t('summary', {
                count: rows.length,
                guests: rows
                  .filter((r) => ['pending', 'confirmed', 'arrived'].includes(r.status))
                  .reduce((sum, r) => sum + r.partySize, 0),
              })}
            </span>
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <li key={r.id} className={`grid content-start gap-3 p-4 ${cardClass}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-2xl font-bold tabular-nums">{r.time}</p>
                    <p className="truncate font-semibold">{r.name}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${STATUS_STYLE[r.status]}`}
                  >
                    {t(`status.${r.status}`)}
                  </span>
                </div>
                <dl className="grid gap-1.5 text-sm">
                  <div className="flex items-center gap-2">
                    <dt className="sr-only">{t('guests')}</dt>
                    <Users size={16} className="text-muted" aria-hidden />
                    <dd>{t('people', { count: r.partySize })}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="sr-only">{t('phone')}</dt>
                    <Phone size={16} className="text-muted" aria-hidden />
                    <dd>
                      <a
                        href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {r.phone}
                      </a>
                    </dd>
                  </div>
                  {r.note && (
                    <div className="flex items-start gap-2">
                      <dt className="sr-only">{t('note')}</dt>
                      <MessageSquareText
                        size={16}
                        className="mt-0.5 shrink-0 text-muted"
                        aria-hidden
                      />
                      <dd className="text-muted">{r.note}</dd>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <dt className="sr-only">{t('source')}</dt>
                    {r.source === 'site' ? (
                      <Globe size={14} aria-hidden />
                    ) : (
                      <Phone size={14} aria-hidden />
                    )}
                    <dd>
                      {t(`sources.${r.source}`)} · <span className="font-mono">{r.code}</span>
                    </dd>
                  </div>
                </dl>
                {RESERVATION_TRANSITIONS[r.status].length > 0 && (
                  <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                    {RESERVATION_TRANSITIONS[r.status].map((next, i) => (
                      <Button
                        key={next}
                        variant={i === 0 ? 'primary' : 'secondary'}
                        className={`w-full whitespace-nowrap ${i === 0 ? 'col-span-2' : ''}`}
                        disabled={change.isPending}
                        onClick={() => change.mutate({ id: r.id, next })}
                      >
                        {t(`actions.${next}`)}
                      </Button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {adding && (
        <PhoneBooking
          today={today}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </PageBody>
  );
}

/** A booking the staff took on the phone. It is confirmed at once. */
function PhoneBooking({
  today,
  onClose,
  onSaved,
}: {
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.reservations');
  const common = useTranslations('admin');
  const save = useMutation({
    mutationFn: (body: ReservationInput) => authed('POST', '/admin/reservations', body),
    onSuccess: onSaved,
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => (form.get(name) as string | null)?.trim() ?? '';
    save.mutate({
      name: text('name'),
      phone: text('phone'),
      partySize: Number(form.get('partySize')),
      date: text('date'),
      time: text('time'),
      note: text('note') || null,
    });
  }
  return (
    <Sheet title={t('add')} onClose={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <h2 className="text-xl font-bold">{t('add')}</h2>
        <Field label={t('name')} name="name" minLength={2} maxLength={100} autoFocus />
        <Field label={t('phone')} name="phone" type="tel" maxLength={30} />
        <div className="grid grid-cols-3 gap-3">
          <Field label={t('date')} name="date" type="date" defaultValue={today} />
          <Field label={t('time')} name="time" type="time" defaultValue="19:00" />
          <Field
            label={t('guests')}
            name="partySize"
            type="number"
            min={1}
            max={30}
            defaultValue={2}
          />
        </div>
        <Field label={t('note')} name="note" maxLength={500} required={false} />
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={save.isPending}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
