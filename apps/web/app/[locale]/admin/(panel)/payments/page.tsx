'use client';

import {
  formatMoney,
  hasPermission,
  moneyInput,
  parseMoney,
  shortOrderNumber,
  type Page,
  type PaymentRow,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { Pager } from '@/components/admin/pager';
import { PaymentOrder } from '@/components/admin/payment-order';
import { Gate, PageBody, cardClass, useUser } from '@/components/admin/shell';
import { Button, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';

export default function PaymentsPage() {
  return (
    <Gate permission="payment:read">
      <Payments />
    </Gate>
  );
}

const METHODS = ['cash', 'pos', 'card', 'apple_pay', 'google_pay'] as const;

function Payments() {
  const common = useTranslations('admin');
  const t = useTranslations('admin.payments');
  const payment = useTranslations('payment');
  const dates = useDates();
  const user = useUser();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState('');
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [viewing, setViewing] = useState<PaymentRow | null>(null);
  const list = useQuery({
    queryKey: ['payments', page, method],
    queryFn: () =>
      authed<Page<PaymentRow>>(
        'GET',
        `/admin/payments?page=${page}${method ? `&method=${method}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  });

  return (
    <PageBody
      title={t('title')}
      actions={
        <select
          aria-label={t('filter')}
          value={method}
          onChange={(e) => {
            setMethod(e.target.value);
            setPage(1);
          }}
          className="min-h-11 rounded-xl border border-line bg-surface px-3"
        >
          <option value="">{t('all')}</option>
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {payment(`method.${m}`)}
            </option>
          ))}
        </select>
      }
    >
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton />}
      {list.data?.rows.length === 0 && <Notice title={t('empty')} />}
      <ul className={`divide-y divide-line ${list.data?.rows.length ? cardClass : ''}`}>
        {list.data?.rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
            <div className="mr-auto">
              <p className="font-semibold">
                {p.tableName ?? common('takeaway')} · № {shortOrderNumber(p.orderNumber)}
              </p>
              <p className="text-sm text-muted">
                {dates.dateTime(p.createdAt)}
                {p.receivedBy && ` · ${p.receivedBy}`}
              </p>
              {p.refunds.map((r) => (
                <p key={r.at} className="text-sm break-words">
                  {t('refunded', { amount: formatMoney(r.amount) })}: {r.reason}
                </p>
              ))}
            </div>
            <div className="text-right">
              <p className="font-semibold tabular-nums">{formatMoney(p.amount)}</p>
              <p className="text-sm text-muted">
                {p.method && `${payment(`method.${p.method}`)} · `}
                {p.maskedCard && `${p.maskedCard} · `}
                {payment(`state.${p.status}`)}
              </p>
            </div>
            <Button variant="secondary" onClick={() => setViewing(p)}>
              {t('viewOrder')}
            </Button>
            {hasPermission(user.role, 'payment:refund') &&
              ['paid', 'partially_refunded'].includes(p.status) && (
                <Button variant="danger" onClick={() => setRefunding(p)}>
                  {t('refund')}
                </Button>
              )}
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      {viewing && <PaymentOrder payment={viewing} onClose={() => setViewing(null)} />}
      {refunding && (
        <RefundForm
          payment={refunding}
          onClose={() => setRefunding(null)}
          onSaved={() => {
            setRefunding(null);
            void client.invalidateQueries({ queryKey: ['payments'] });
          }}
        />
      )}
    </PageBody>
  );
}

function RefundForm({
  payment,
  onClose,
  onSaved,
}: {
  payment: PaymentRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.payments');
  const common = useTranslations('admin');
  const left = payment.amount - payment.refunded;
  const [text, setText] = useState(moneyInput(left));
  const amount = parseMoney(text);
  const valid = amount !== null && amount > 0 && amount <= left;
  const save = useMutation({
    mutationFn: (reason: string) =>
      authed('POST', `/admin/payments/${payment.id}/refund`, { amount, reason }),
    onSuccess: onSaved,
  });
  return (
    <Sheet title={t('refund')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          save.mutate((new FormData(e.currentTarget).get('reason') as string).trim());
        }}
      >
        <h2 className="text-xl font-bold">{t('refund')}</h2>
        <p>{t(payment.online ? 'refundHintOnline' : 'refundHint')}</p>
        <Field
          label={t('amount', { max: formatMoney(left) })}
          inputMode="decimal"
          value={text}
          aria-invalid={!valid}
          onChange={(e) => setText(e.target.value)}
        />
        <Field label={common('reasonTitle')} name="reason" minLength={3} maxLength={300} />
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button
            type="submit"
            variant="danger"
            className="flex-1"
            disabled={!valid || save.isPending}
          >
            {t('refund')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
