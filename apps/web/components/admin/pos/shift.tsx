'use client';

import { formatMoney, type CashMovementType, type Page, type ShiftView } from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { cardClass } from '../shell';
import { MoneyField, useMoney } from './money-field';

/** formatMoney takes no negative amounts; a shortage is shown with a minus sign. */
const signed = (amount: number) =>
  `${amount < 0 ? '−' : amount > 0 ? '+' : ''}${formatMoney(Math.abs(amount))}`;

/** The numbers of a shift. Prints as the X or Z report. */
export function ShiftReport({
  shift,
  title,
  children,
}: {
  shift: ShiftView;
  title?: string;
  children?: ReactNode;
}) {
  const t = useTranslations('admin.pos');
  const dates = useDates();
  const rows: [string, string][] = [
    [t('startCash'), formatMoney(shift.openingCash)],
    [t('cashSales'), formatMoney(shift.sales.cash)],
    [t('cashRefunds'), formatMoney(shift.refunds.cash)],
    [t('cashIn'), formatMoney(shift.cashIn)],
    [t('cashOut'), formatMoney(shift.cashOut)],
  ];
  const people = (at: string, by: string | null) =>
    by ? `${dates.dateTime(at)} · ${by}` : dates.dateTime(at);
  return (
    <section
      className={`mx-auto grid w-full max-w-xl gap-4 p-5 print:border-0 print:p-0 print:shadow-none ${cardClass}`}
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-bold">{title ?? t('shiftNo', { number: shift.number })}</h2>
          {title && <p>{t('shiftNo', { number: shift.number })}</p>}
          <p className="text-sm text-muted">
            {t('openedAt')}: {people(shift.openedAt, shift.openedBy)}
          </p>
          {shift.closedAt && (
            <p className="text-sm text-muted">
              {t('closedAt')}: {people(shift.closedAt, shift.closedBy)}
            </p>
          )}
        </div>
        <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
          <Printer size={18} /> {t('printReport')}
        </Button>
      </div>
      <dl className="grid gap-2">
        {rows.map(([label, value]) => (
          <Line key={label} label={label} value={value} />
        ))}
        <Line label={t('expected')} value={signedPlain(shift.expectedCash)} strong />
        {shift.countedCash !== null && (
          <Line label={t('counted')} value={formatMoney(shift.countedCash)} strong />
        )}
        {shift.difference !== null && (
          <Line
            label={t('difference')}
            value={signed(shift.difference)}
            strong
            danger={shift.difference < 0}
          />
        )}
      </dl>
      <dl className="grid gap-2 border-t border-line pt-4">
        <Line label={t('cardSales')} value={formatMoney(shift.sales.pos)} />
        <Line label={t('cardRefunds')} value={formatMoney(shift.refunds.pos)} />
        <Line label={t('payments')} value={String(shift.payments)} />
      </dl>
      {shift.movements.length > 0 && (
        <div className="grid gap-2 border-t border-line pt-4">
          <h3 className="font-bold">{t('movements')}</h3>
          <ul className="grid gap-2">
            {shift.movements.map((m, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span className="min-w-0 break-words">
                  {m.reason}
                  <span className="block text-sm text-muted">{people(m.at, m.by)}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {signed(m.type === 'in' ? m.amount : -m.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {shift.note && <p className="rounded-lg bg-bg p-3 break-words">{shift.note}</p>}
      {children}
    </section>
  );
}

const signedPlain = (amount: number) => (amount < 0 ? signed(amount) : formatMoney(amount));

const Line = ({
  label,
  value,
  strong,
  danger,
}: {
  label: string;
  value: string;
  strong?: boolean;
  danger?: boolean;
}) => (
  <div className={`flex justify-between gap-4 ${strong ? 'font-bold' : ''}`}>
    <dt>{label}</dt>
    <dd className={`tabular-nums ${danger ? 'text-danger' : ''}`}>{value}</dd>
  </div>
);

export function ShiftPanel({
  shift,
  onChanged,
  onClosed,
}: {
  shift: ShiftView;
  onChanged: (shift: ShiftView) => void;
  onClosed: (shift: ShiftView) => void;
}) {
  const t = useTranslations('admin.pos');
  const [moving, setMoving] = useState<CashMovementType | null>(null);
  const [closing, setClosing] = useState(false);
  return (
    <ShiftReport shift={shift}>
      <div className="grid gap-2 sm:grid-cols-3 print:hidden">
        <Button variant="secondary" onClick={() => setMoving('in')}>
          {t('moveIn')}
        </Button>
        <Button variant="secondary" onClick={() => setMoving('out')}>
          {t('moveOut')}
        </Button>
        <Button onClick={() => setClosing(true)}>{t('close')}</Button>
      </div>
      {moving && (
        <AmountSheet
          title={t(moving === 'in' ? 'moveIn' : 'moveOut')}
          amountLabel={t('amount')}
          textLabel={t('reason')}
          textHint={t('reasonHint')}
          textRequired
          submitLabel={t('confirm')}
          onClose={() => setMoving(null)}
          send={(amount, reason) =>
            authed<ShiftView>('POST', '/admin/pos/shift/movements', {
              type: moving,
              amount,
              reason,
            })
          }
          onDone={(next) => {
            setMoving(null);
            onChanged(next);
          }}
        />
      )}
      {closing && (
        <AmountSheet
          title={t('close')}
          text={t('closeText')}
          amountLabel={t('openingCash')}
          textLabel={t('closeNote')}
          submitLabel={t('close')}
          onClose={() => setClosing(false)}
          send={(countedCash, note) =>
            authed<ShiftView>('POST', '/admin/pos/shift/close', {
              countedCash,
              ...(note ? { note } : {}),
            })
          }
          onDone={onClosed}
        />
      )}
    </ShiftReport>
  );
}

function AmountSheet({
  title,
  text,
  amountLabel,
  textLabel,
  textHint,
  textRequired = false,
  submitLabel,
  send,
  onDone,
  onClose,
}: {
  title: string;
  text?: string;
  amountLabel: string;
  textLabel: string;
  textHint?: string;
  textRequired?: boolean;
  submitLabel: string;
  send: (amount: number, text: string) => Promise<ShiftView>;
  onDone: (shift: ShiftView) => void;
  onClose: () => void;
}) {
  const common = useTranslations('admin');
  const cash = useMoney();
  const [note, setNote] = useState('');
  const save = useMutation({
    mutationFn: (amount: number) => send(amount, note.trim()),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (cash.amount !== null) save.mutate(cash.amount);
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <h2 className="text-xl font-bold">{title}</h2>
        {text && <p>{text}</p>}
        <MoneyField label={amountLabel} money={cash} autoFocus />
        <Field
          label={textLabel}
          placeholder={textHint}
          required={textRequired}
          minLength={textRequired ? 3 : undefined}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={cash.amount === null || save.isPending}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export function ShiftHistory() {
  const t = useTranslations('admin.pos');
  const dates = useDates();
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<ShiftView | null>(null);
  const list = useQuery({
    queryKey: ['shifts', page],
    queryFn: () => authed<Page<ShiftView>>('GET', `/admin/pos/shifts?page=${page}`),
    placeholderData: keepPreviousData,
  });
  if (viewing) {
    return (
      <ShiftReport shift={viewing}>
        <BackButton onClick={() => setViewing(null)} />
      </ShiftReport>
    );
  }
  return (
    <>
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton />}
      {list.data?.rows.length === 0 && <Notice title={t('noShifts')} />}
      <ul className={`divide-y divide-line ${list.data?.rows.length ? cardClass : ''}`}>
        {list.data?.rows.map((shift) => (
          <li key={shift.id}>
            <button
              type="button"
              onClick={() => setViewing(shift)}
              className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 p-4 text-left hover:bg-header"
            >
              <span className="mr-auto">
                <span className="block font-semibold">
                  {t('shiftNo', { number: shift.number })} · {t(`status.${shift.status}`)}
                </span>
                <span className="block text-sm text-muted">
                  {dates.dateTime(shift.openedAt)}
                  {shift.closedAt && ` – ${dates.dateTime(shift.closedAt)}`}
                  {shift.openedBy && ` · ${shift.openedBy}`}
                </span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block font-semibold">
                  {formatMoney(shift.sales.cash + shift.sales.pos)}
                </span>
                {shift.difference !== null && (
                  <span
                    className={`block text-sm ${shift.difference < 0 ? 'font-semibold text-danger' : 'text-muted'}`}
                  >
                    {t('difference')}: {signed(shift.difference)}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
    </>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations('admin');
  return (
    <Button variant="secondary" className="print:hidden" onClick={onClick}>
      {t('back')}
    </Button>
  );
}
