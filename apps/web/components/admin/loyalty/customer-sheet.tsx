'use client';

import {
  bonusEarned,
  bonusLimit,
  formatMoney,
  moneyInput,
  type CustomerInput,
  type CustomerView,
  type LoyaltySettings,
} from '@qrpay/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText, Sheet } from '@/components/ui';
import { authed } from '@/lib/api';
import { showPhone } from '@/lib/phone';
import { signedMoney } from '@/lib/signed-money';
import { Field } from '../auth-form';
import { MoneyField, useMoney } from '../pos/money-field';

export interface GuestChoice {
  customer: CustomerView;
  bonus: number;
}

/** Finds a regular guest by phone, or signs one up, and asks how much bonus the order takes. */
export function CustomerSheet({
  net,
  rules,
  current,
  earnOnly = false,
  pending = false,
  error,
  onSave,
  onClose,
}: {
  /** Price of the order after the discount, before the service fee. */
  net: number;
  rules: LoyaltySettings;
  current: GuestChoice | null;
  /** The order is paid already, so bonus can no longer be spent on it. */
  earnOnly?: boolean;
  pending?: boolean;
  error?: unknown;
  onSave: (choice: GuestChoice | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.loyalty');
  const common = useTranslations('admin');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [customer, setCustomer] = useState(current?.customer ?? null);
  const money = useMoney(current?.bonus ? moneyInput(current.bonus) : '');
  const lookup = useMutation({
    mutationFn: () =>
      authed<CustomerView | null>(
        'GET',
        `/admin/loyalty/lookup?phone=${encodeURIComponent(phone)}`,
      ),
    onSuccess: setCustomer,
  });
  const join = useMutation({
    mutationFn: (input: CustomerInput) =>
      authed<CustomerView>('POST', '/admin/loyalty/customers', input),
    onSuccess: setCustomer,
  });
  const unknown = !customer && lookup.data === null;

  const limit =
    customer && !earnOnly ? bonusLimit(net, rules.maxSharePercent, customer.balance) : 0;
  const bonus = money.text.trim() === '' ? 0 : money.amount;
  const valid = customer !== null && bonus !== null && bonus <= limit;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (customer) {
      if (valid) onSave({ customer, bonus });
    } else if (unknown) join.mutate({ name: name.trim(), phone });
    else lookup.mutate();
  };
  return (
    <Sheet title={t('guest')} onClose={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <h2 className="text-xl font-bold">{t('guest')}</h2>
        {customer ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-bg p-4">
              <div className="min-w-0">
                <p className="text-lg font-bold break-words">{customer.name}</p>
                <p className="text-sm text-muted tabular-nums">{showPhone(customer.phone)}</p>
                <p className="text-sm text-muted">{t('visits', { count: customer.visits })}</p>
              </div>
              <p className="text-right">
                <span className="block text-sm text-muted">{t('balance')}</span>
                <span className="text-2xl font-bold tabular-nums">
                  {signedMoney(customer.balance)}
                </span>
              </p>
            </div>
            {limit > 0 && (
              <>
                <MoneyField label={t('useBonus')} money={money} required={false} />
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="secondary" onClick={() => money.setText(moneyInput(limit))}>
                    {t('useAll', { amount: formatMoney(limit) })}
                  </Button>
                  <p className="min-w-0 flex-1 basis-40 text-sm text-muted">
                    {t('limitHint', { percent: rules.maxSharePercent })}
                  </p>
                </div>
              </>
            )}
            <p className="text-sm">
              {t('willEarn', {
                amount: formatMoney(
                  bonusEarned(Math.max(0, net - (valid ? bonus : 0)), rules.earnPercent),
                ),
              })}
            </p>
          </>
        ) : (
          <>
            <Field
              label={t('phone')}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              autoFocus
              maxLength={30}
              placeholder="050 123 45 67"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                lookup.reset();
                join.reset();
              }}
              className="text-xl font-semibold tabular-nums"
            />
            {unknown && (
              <>
                <p role="status">{t('unknown')}</p>
                <Field
                  label={t('name')}
                  autoComplete="off"
                  autoFocus
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <p className="text-sm text-muted">{t('consent')}</p>
              </>
            )}
          </>
        )}
        <ErrorText error={error ?? lookup.error ?? join.error} />
        {customer && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setCustomer(null);
              money.setText('');
              lookup.reset();
            }}
          >
            {t('other')}
          </Button>
        )}
        {current && (
          <Button variant="danger" disabled={pending} onClick={() => onSave(null)}>
            {t('takeOff')}
          </Button>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={
              pending || lookup.isPending || join.isPending || (customer !== null && !valid)
            }
          >
            {t(customer ? 'choose' : unknown ? 'join' : 'find')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
