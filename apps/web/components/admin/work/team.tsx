'use client';

import type { Page, TeamWorkRow, WorkEntryView } from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ConfirmSheet, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { cardClass } from '../shell';
import { dateInBaku } from '../stats';
import { EntryRow } from './entry-row';
import { clockInBaku, useDuration } from './shared';

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl hover:bg-bg';
type Open =
  { type: 'edit'; entry: WorkEntryView | null } | { type: 'delete'; entry: WorkEntryView };

/** Who is at work now, everyone's hours in the range, and the entries behind them. */
export function Team({ from, to }: { from: string; to: string }) {
  const t = useTranslations('admin.work');
  const role = useTranslations('admin.staff.role');
  const duration = useDuration();
  const team = useQuery({
    queryKey: ['work', 'team', from, to],
    queryFn: () => authed<TeamWorkRow[]>('GET', `/admin/work/team?from=${from}&to=${to}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const rows = team.data;
  const forgotten = rows?.reduce((sum, r) => sum + r.forgotten, 0) ?? 0;
  return (
    <>
      <ErrorText error={team.error} />
      {!rows && !team.error && <Skeleton rows={3} />}
      {forgotten > 0 && (
        <p className={`flex items-center gap-3 p-4 ${cardClass}`}>
          <AlertTriangle size={20} aria-hidden className="shrink-0 text-brand" />
          {t('forgottenTeam', { count: forgotten })}
        </p>
      )}
      {rows?.length === 0 && <p className={`p-5 text-muted ${cardClass}`}>{t('noWorkers')}</p>}
      {rows && rows.length > 0 && (
        <ul aria-label={t('tabs.team')} className={`divide-y divide-line ${cardClass}`}>
          {rows.map((r) => (
            <li key={r.userId} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1 basis-44">
                <p className="font-semibold break-words">{r.name}</p>
                <p className="text-sm text-muted">
                  {role(r.role)} · {t('days', { count: r.entries })}
                </p>
              </div>
              {r.openSince && (
                <span className="rounded-lg bg-accent px-2.5 py-1 text-sm font-semibold text-on-accent">
                  {t('here', { time: clockInBaku(r.openSince) })}
                </span>
              )}
              <p className="font-bold tabular-nums">{duration(r.minutes)}</p>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length > 0 && <Entries key={`${from}-${to}`} from={from} to={to} team={rows} />}
    </>
  );
}

function Entries({ from, to, team }: { from: string; to: string; team: TeamWorkRow[] }) {
  const t = useTranslations('admin.work');
  const dates = useDates();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open | null>(null);
  const list = useQuery({
    queryKey: ['work', 'entries', from, to, page],
    queryFn: () =>
      authed<Page<WorkEntryView>>('GET', `/admin/work/entries?from=${from}&to=${to}&page=${page}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const done = () => {
    setOpen(null);
    void client.invalidateQueries({ queryKey: ['work'] });
    void client.invalidateQueries({ queryKey: ['finance'] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => authed('DELETE', `/admin/work/entries/${id}`),
    onSuccess: done,
  });
  const editable = team.filter((r) => r.canEdit);
  const label = (e: WorkEntryView) => `${e.name}, ${dates.date(`${e.date}T12:00:00Z`)}`;
  return (
    <section aria-label={t('entries')} className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('entries')}</h2>
        {editable.some((r) => r.isActive) && (
          <Button onClick={() => setOpen({ type: 'edit', entry: null })}>
            <Plus size={18} aria-hidden /> {t('add')}
          </Button>
        )}
      </div>
      <ErrorText error={list.error} />
      {list.data?.rows.length === 0 && (
        <p className={`p-5 text-muted ${cardClass}`}>{t('noEntries')}</p>
      )}
      <ul className={list.data?.rows.length ? `divide-y divide-line ${cardClass}` : ''}>
        {list.data?.rows.map((e) => (
          <EntryRow
            key={e.id}
            entry={e}
            withName
            actions={
              editable.some((r) => r.userId === e.userId) && (
                <div className="flex">
                  <button
                    type="button"
                    className={iconButton}
                    title={t('edit')}
                    aria-label={`${t('edit')}: ${label(e)}`}
                    onClick={() => setOpen({ type: 'edit', entry: e })}
                  >
                    <Pencil size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`${iconButton} text-danger`}
                    title={t('delete')}
                    aria-label={`${t('delete')}: ${label(e)}`}
                    onClick={() => {
                      remove.reset();
                      setOpen({ type: 'delete', entry: e });
                    }}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              )
            }
          />
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      {open?.type === 'edit' && (
        <EntrySheet
          entry={open.entry}
          workers={editable.filter((r) => r.isActive)}
          onDone={done}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.type === 'delete' && (
        <ConfirmSheet
          title={t('delete')}
          text={t('deleteText', { name: label(open.entry) })}
          confirmLabel={t('delete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(open.entry.id)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function EntrySheet({
  entry,
  workers,
  onDone,
  onClose,
}: {
  entry: WorkEntryView | null;
  workers: TeamWorkRow[];
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.work');
  const common = useTranslations('admin');
  const [userId, setUserId] = useState(entry?.userId ?? '');
  const [date, setDate] = useState(entry?.date ?? dateInBaku());
  const [start, setStart] = useState(entry ? clockInBaku(entry.startedAt) : '');
  const [end, setEnd] = useState(
    entry?.endedAt && !entry.forgotten ? clockInBaku(entry.endedAt) : '',
  );
  const [note, setNote] = useState(entry?.note ?? '');
  const save = useMutation({
    mutationFn: () => {
      const times = { date, start, end, note: note.trim() || null };
      return entry
        ? authed('PUT', `/admin/work/entries/${entry.id}`, times)
        : authed('POST', '/admin/work/entries', { ...times, userId });
    },
    onSuccess: onDone,
  });
  const title = t(entry ? 'edit' : 'add');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        {entry ? (
          <p className="font-semibold">{entry.name}</p>
        ) : (
          <label className="grid gap-2 font-semibold">
            {t('worker')}
            <select
              required
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
            >
              <option value="" disabled>
                {t('choose')}
              </option>
              {workers.map((w) => (
                <option key={w.userId} value={w.userId}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Field
          label={t('date')}
          type="date"
          value={date}
          max={dateInBaku()}
          onChange={(e) => setDate(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t('came')}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Field
            label={t('left')}
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
        {start && end && end <= start && <p className="text-sm text-muted">{t('nextDay')}</p>}
        <Field
          label={t('comment')}
          value={note}
          required={false}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
        />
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
