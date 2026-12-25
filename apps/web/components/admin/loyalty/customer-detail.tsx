'use client';

import {
  formatMoney,
  type BonusEntryView,
  type CustomerInput,
  type CustomerView,
  type Page,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { showPhone } from '@/lib/phone';
import { signedMoney } from '@/lib/signed-money';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { MoneyField, useMoney } from '../pos/money-field';

type Mode = 'view' | 'edit' | 'adjust' | 'delete';

/** One guest: the balance, every change of it, and what a manager can do. */
export function CustomerDetail({
  customer: start,
  onClose,
}: {
  customer: CustomerView;
  onClose: () => void;
}) {
  const t = useTranslations('admin.loyalty');
  const common = useTranslations('admin');
  const client = useQueryClient();
  const [customer, setCustomer] = useState(start);
  const [mode, setMode] = useState<Mode>('view');
  const refresh = () => client.invalidateQueries({ queryKey: ['loyalty'] });
  const saved = (updated: CustomerView) => {
    setCustomer(updated);
    setMode('view');
    void refresh();
  };
  const path = `/admin/loyalty/customers/${customer.id}`;
  const remove = useMutation({
    mutationFn: () => authed('DELETE', path),
    onSuccess: () => {
      onClose();
      client.removeQueries({ queryKey: ['loyalty', 'entries', customer.id] });
      void refresh();
    },
  });
  const back = () => setMode('view');
  return (
    <Sheet title={customer.name} onClose={onClose}>
      <div className="grid gap-5 p-5">
        <div>
          <h2 className="text-xl font-bold break-words">{customer.name}</h2>
          <p className="text-muted tabular-nums">{showPhone(customer.phone)}</p>
        </div>
        {mode === 'edit' && <Edit customer={customer} path={path} onDone={saved} onBack={back} />}
        {mode === 'adjust' && <Adjust path={path} onDone={saved} onBack={back} />}
        {mode === 'delete' && (
          <div className="grid gap-4">
            <p>{t('deleteText')}</p>
            <ErrorText error={remove.error} />
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={back}>
                {common('back')}
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                {t('delete')}
              </Button>
            </div>
          </div>
        )}
        {mode === 'view' && (
          <>
            <dl className="grid grid-cols-3 gap-3 rounded-2xl bg-bg p-4">
              {[
                [t('balance'), signedMoney(customer.balance)],
                [t('visitsTitle'), String(customer.visits)],
                [t('spent'), formatMoney(customer.spent)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => setMode('adjust')}>{t('adjust')}</Button>
              <Button variant="secondary" onClick={() => setMode('edit')}>
                {t('edit')}
              </Button>
            </div>
            <Entries id={customer.id} path={path} />
            <Button
              variant="danger"
              onClick={() => {
                remove.reset();
                setMode('delete');
              }}
            >
              {t('delete')}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              {common('back')}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Entries({ id, path }: { id: string; path: string }) {
  const t = useTranslations('admin.loyalty');
  const dates = useDates();
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({
    queryKey: ['loyalty', 'entries', id, page],
    queryFn: () => authed<Page<BonusEntryView>>('GET', `${path}/entries?page=${page}`),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  return (
    <section aria-label={t('history')} className="grid gap-2">
      <h3 className="font-bold">{t('history')}</h3>
      <ErrorText error={error} />
      {!data && !error && <Skeleton rows={2} />}
      {data?.rows.length === 0 && <p className="text-muted">{t('noHistory')}</p>}
      <ul className="divide-y divide-line">
        {data?.rows.map((e) => (
          <li key={e.id} className="flex justify-between gap-4 py-2.5">
            <div className="min-w-0">
              <p className="font-semibold">{t(`entry.${e.type}`)}</p>
              <p className="text-sm break-words text-muted">
                {[dates.dateTime(e.at), e.orderNumber && `№ ${e.orderNumber}`, e.note, e.by]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <p className="shrink-0 text-right tabular-nums">
              <span className="block font-bold">
                {e.amount > 0 ? '+' : ''}
                {signedMoney(e.amount)}
              </span>
              <span className="text-sm text-muted">{signedMoney(e.balance)}</span>
            </p>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={data?.hasMore ?? false} onChange={setPage} />
    </section>
  );
}

interface FormProps {
  path: string;
  onDone: (customer: CustomerView) => void;
  onBack: () => void;
}

function FormButtons({ disabled, onBack }: { disabled: boolean; onBack: () => void }) {
  const common = useTranslations('admin');
  return (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" onClick={onBack}>
        {common('back')}
      </Button>
      <Button type="submit" className="flex-1" disabled={disabled}>
        {common('save')}
      </Button>
    </div>
  );
}

function Edit({ customer, path, onDone, onBack }: FormProps & { customer: CustomerView }) {
  const t = useTranslations('admin.loyalty');
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(showPhone(customer.phone));
  const save = useMutation({
    mutationFn: (input: CustomerInput) => authed<CustomerView>('PUT', path, input),
    onSuccess: onDone,
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ name: name.trim(), phone });
      }}
    >
      <Field
        label={t('name')}
        value={name}
        maxLength={100}
        autoComplete="off"
        onChange={(e) => setName(e.target.value)}
      />
      <Field
        label={t('phone')}
        type="tel"
        value={phone}
        maxLength={30}
        autoComplete="off"
        onChange={(e) => setPhone(e.target.value)}
      />
      <ErrorText error={save.error} />
      <FormButtons disabled={save.isPending} onBack={onBack} />
    </form>
  );
}

function Adjust({ path, onDone, onBack }: FormProps) {
  const t = useTranslations('admin.loyalty');
  const [sign, setSign] = useState<1 | -1>(1);
  const [note, setNote] = useState('');
  const money = useMoney();
  const save = useMutation({
    mutationFn: (input: { amount: number; note: string }) =>
      authed<CustomerView>('POST', `${path}/adjust`, input),
    onSuccess: onDone,
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (money.amount) save.mutate({ amount: sign * money.amount, note: note.trim() });
      }}
    >
      <div role="group" aria-label={t('adjust')} className="grid grid-cols-2 gap-2">
        {([1, -1] as const).map((s) => (
          <Button
            key={s}
            variant={sign === s ? 'primary' : 'secondary'}
            aria-pressed={sign === s}
            onClick={() => setSign(s)}
          >
            {t(s === 1 ? 'give' : 'take')}
          </Button>
        ))}
      </div>
      <MoneyField label={t('amount')} money={money} />
      <Field
        label={t('reason')}
        value={note}
        minLength={3}
        maxLength={200}
        placeholder={t('reasonHint')}
        onChange={(e) => setNote(e.target.value)}
      />
      <ErrorText error={save.error} />
      <FormButtons disabled={save.isPending || !money.amount} onBack={onBack} />
    </form>
  );
}
