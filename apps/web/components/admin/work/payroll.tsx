'use client';

import {
  PAY_TYPES,
  formatMoney,
  moneyInput,
  type Page,
  type PayRateInput,
  type PayType,
  type PayoutInput,
  type PayoutView,
  type PayrollRow,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ConfirmSheet, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { signedMoney } from '@/lib/signed-money';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { MoneyField, useMoney } from '../pos/money-field';
import { cardClass } from '../shell';
import { dateInBaku, monthStart } from '../stats';
import { useDuration } from './shared';

type Open = { type: 'rate' | 'pay'; row: PayrollRow };

/** What everyone earned, was paid and is still owed. */
export function Payroll({ from, to }: { from: string; to: string }) {
  const t = useTranslations('admin.work');
  const duration = useDuration();
  const client = useQueryClient();
  const [open, setOpen] = useState<Open | null>(null);
  const payroll = useQuery({
    queryKey: ['work', 'payroll', from, to],
    queryFn: () => authed<PayrollRow[]>('GET', `/admin/work/payroll?from=${from}&to=${to}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const done = () => {
    setOpen(null);
    void client.invalidateQueries({ queryKey: ['work'] });
    void client.invalidateQueries({ queryKey: ['finance'] });
  };
  const rows = payroll.data;
  const total = (key: 'earned' | 'paid') => rows?.reduce((sum, r) => sum + r[key], 0) ?? 0;
  const owed = rows?.reduce((sum, r) => sum + Math.max(0, r.balance), 0) ?? 0;
  const rateText = (r: PayrollRow) =>
    r.rate
      ? t(r.rate.type === 'hourly' ? 'perHour' : 'perMonth', { amount: formatMoney(r.rate.amount) })
      : t('noRate');
  return (
    <>
      <ErrorText error={payroll.error} />
      {!rows && !payroll.error && <Skeleton rows={3} />}
      {rows?.length === 0 && <p className={`p-5 text-muted ${cardClass}`}>{t('noWorkers')}</p>}
      {rows && rows.length > 0 && (
        <>
          <dl className={`grid gap-4 p-4 sm:grid-cols-3 lg:p-6 ${cardClass}`}>
            {[
              [t('earned'), total('earned')] as const,
              [t('paid'), total('paid')] as const,
              [t('owedAll'), owed] as const,
            ].map(([label, amount]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums">{formatMoney(amount)}</dd>
              </div>
            ))}
          </dl>
          <ul aria-label={t('tabs.payroll')} className="grid gap-3">
            {rows.map((r) => (
              <li key={r.userId} className={`grid gap-3 p-4 ${cardClass}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mr-auto min-w-0">
                    <p className="font-semibold break-words">
                      {r.name}
                      {!r.isActive && <span className="text-muted"> · {t('gone')}</span>}
                    </p>
                    <p className="text-sm text-muted">
                      {rateText(r)} · {duration(r.minutes)}
                    </p>
                  </div>
                  <Button variant="secondary" onClick={() => setOpen({ type: 'rate', row: r })}>
                    {t('setRate')}
                  </Button>
                  <Button onClick={() => setOpen({ type: 'pay', row: r })}>{t('pay')}</Button>
                </div>
                <dl className="grid grid-cols-3 gap-3 border-t border-line pt-3">
                  {[
                    [t('earned'), formatMoney(r.earned)],
                    [t('paid'), formatMoney(r.paid)],
                    [t(r.balance < 0 ? 'overpaid' : 'owed'), formatMoney(Math.abs(r.balance))],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd className="font-bold tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
      <Payouts key={`${from}-${to}`} from={from} to={to} onDone={done} />
      <p className="text-sm text-muted">{t('payrollHint')}</p>
      {open?.type === 'rate' && (
        <RateSheet row={open.row} onDone={done} onClose={() => setOpen(null)} />
      )}
      {open?.type === 'pay' && (
        <PaySheet row={open.row} onDone={done} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

function Payouts({ from, to, onDone }: { from: string; to: string; onDone: () => void }) {
  const t = useTranslations('admin.work');
  const dates = useDates();
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<PayoutView | null>(null);
  const list = useQuery({
    queryKey: ['work', 'payouts', from, to, page],
    queryFn: () =>
      authed<Page<PayoutView>>('GET', `/admin/work/payouts?from=${from}&to=${to}&page=${page}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const remove = useMutation({
    mutationFn: (id: string) => authed('DELETE', `/admin/work/payouts/${id}`),
    onSuccess: () => {
      setDeleting(null);
      onDone();
    },
  });
  const label = (p: PayoutView) => `${p.name}, ${formatMoney(p.amount)}`;
  return (
    <section aria-label={t('payouts')} className="grid gap-3">
      <h2 className="text-lg font-bold">{t('payouts')}</h2>
      <ErrorText error={list.error} />
      {list.data?.rows.length === 0 && (
        <p className={`p-5 text-muted ${cardClass}`}>{t('noPayouts')}</p>
      )}
      <ul className={list.data?.rows.length ? `divide-y divide-line ${cardClass}` : ''}>
        {list.data?.rows.map((p) => (
          <li key={p.id} className="flex items-center gap-4 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{p.name}</p>
              <p className="text-sm break-words text-muted">
                {[dates.date(`${p.date}T12:00:00Z`), p.note, p.by].filter(Boolean).join(' · ')}
              </p>
            </div>
            <p className="font-bold tabular-nums">{formatMoney(p.amount)}</p>
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-bg"
              title={t('deletePayout')}
              aria-label={`${t('deletePayout')}: ${label(p)}`}
              onClick={() => {
                remove.reset();
                setDeleting(p);
              }}
            >
              <Trash2 size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      {deleting && (
        <ConfirmSheet
          title={t('deletePayout')}
          text={t('deleteText', { name: label(deleting) })}
          confirmLabel={t('deletePayout')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}

interface SheetProps {
  row: PayrollRow;
  onDone: () => void;
  onClose: () => void;
}

function RateSheet({ row, onDone, onClose }: SheetProps) {
  const t = useTranslations('admin.work');
  const common = useTranslations('admin');
  const [type, setType] = useState<PayType>(row.rate?.type ?? 'hourly');
  const [from, setFrom] = useState(row.rate ? dateInBaku() : monthStart());
  const money = useMoney(row.rate ? moneyInput(row.rate.amount) : '');
  const save = useMutation({
    mutationFn: (input: PayRateInput) => authed('PUT', `/admin/work/rates/${row.userId}`, input),
    onSuccess: onDone,
  });
  const ready = type === 'none' || Boolean(money.amount);
  return (
    <Sheet title={t('setRate')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) save.mutate({ type, from, amount: type === 'none' ? 0 : (money.amount ?? 0) });
        }}
      >
        <h2 className="text-xl font-bold break-words">
          {t('setRate')}: {row.name}
        </h2>
        <div role="group" aria-label={t('payType')} className="grid grid-cols-3 gap-2">
          {PAY_TYPES.map((key) => (
            <Button
              key={key}
              variant={type === key ? 'primary' : 'secondary'}
              aria-pressed={type === key}
              onClick={() => setType(key)}
            >
              {t(`payTypes.${key}`)}
            </Button>
          ))}
        </div>
        {type !== 'none' && (
          <MoneyField label={t(type === 'hourly' ? 'hourAmount' : 'monthAmount')} money={money} />
        )}
        <Field
          label={t('rateFrom')}
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <p className="text-sm text-muted">{t('rateHint')}</p>
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={!ready || save.isPending}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function PaySheet({ row, onDone, onClose }: SheetProps) {
  const t = useTranslations('admin.work');
  const common = useTranslations('admin');
  const [date, setDate] = useState(dateInBaku());
  const [note, setNote] = useState('');
  const money = useMoney(row.balance > 0 ? moneyInput(row.balance) : '');
  const save = useMutation({
    mutationFn: (input: PayoutInput) => authed('POST', '/admin/work/payouts', input),
    onSuccess: onDone,
  });
  return (
    <Sheet title={t('pay')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!money.amount) return;
          save.mutate({
            userId: row.userId,
            date,
            amount: money.amount,
            note: note.trim() || null,
          });
        }}
      >
        <h2 className="text-xl font-bold break-words">
          {t('pay')}: {row.name}
        </h2>
        <p>
          {t('balanceNow')}: <b className="tabular-nums">{signedMoney(row.balance)}</b>
        </p>
        <MoneyField label={t('amount')} money={money} />
        <Field
          label={t('date')}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Field
          label={t('comment')}
          value={note}
          required={false}
          maxLength={200}
          placeholder={t('payPlaceholder')}
          onChange={(e) => setNote(e.target.value)}
        />
        <p className="text-sm text-muted">{t('payHint')}</p>
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={!money.amount || save.isPending}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
