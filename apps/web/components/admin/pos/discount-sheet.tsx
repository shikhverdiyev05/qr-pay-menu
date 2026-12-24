'use client';

import { discountAmount, formatMoney, type DiscountInput } from '@qrpay/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ErrorText, Sheet } from '@/components/ui';
import { Field } from '../auth-form';
import { MoneyField, useMoney } from './money-field';

const PERCENTS = [5, 10, 15, 20];

/** Asks for a discount in percent or in money, always with the reason. */
export function DiscountSheet({
  subtotal,
  hasDiscount,
  pending = false,
  error,
  onSave,
  onClose,
}: {
  subtotal: number;
  hasDiscount: boolean;
  pending?: boolean;
  error?: unknown;
  onSave: (discount: DiscountInput | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.pos');
  const common = useTranslations('admin');
  const [type, setType] = useState<DiscountInput['type']>('percent');
  const [percent, setPercent] = useState('');
  const [reason, setReason] = useState('');
  const money = useMoney();
  const value =
    type === 'percent' ? (/^\d{1,2}$/.test(percent) ? Number(percent) : 0) : money.amount;
  const amount = value ? discountAmount(subtotal, { type, value }) : 0;
  const valid = amount > 0 && amount < subtotal;
  return (
    <Sheet title={t('discount')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && value) onSave({ type, value, reason: reason.trim() });
        }}
      >
        <h2 className="text-xl font-bold">{t('discount')}</h2>
        <div role="group" aria-label={t('discountType')} className="grid grid-cols-2 gap-2">
          {(['percent', 'amount'] as const).map((key) => (
            <Button
              key={key}
              variant={type === key ? 'primary' : 'secondary'}
              aria-pressed={type === key}
              onClick={() => setType(key)}
            >
              {t(`discountTypes.${key}`)}
            </Button>
          ))}
        </div>
        {type === 'percent' ? (
          <>
            <Field
              label={t('discountPercent')}
              value={percent}
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              onChange={(e) => setPercent(e.target.value)}
              className="text-xl font-semibold tabular-nums"
            />
            <div className="grid grid-cols-4 gap-2">
              {PERCENTS.map((p) => (
                <Button key={p} variant="secondary" onClick={() => setPercent(String(p))}>
                  {p}%
                </Button>
              ))}
            </div>
          </>
        ) : (
          <MoneyField label={t('amount')} money={money} />
        )}
        <Field
          label={t('reason')}
          placeholder={t('discountReasonHint')}
          minLength={3}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <p aria-live="polite" className="flex items-baseline justify-between">
          <span className="font-semibold">{t('discount')}</span>
          <span className="text-2xl font-bold tabular-nums">
            {valid ? `−${formatMoney(amount)}` : '–'}
          </span>
        </p>
        <ErrorText error={error} />
        {hasDiscount && (
          <Button variant="danger" disabled={pending} onClick={() => onSave(null)}>
            {t('discountRemove')}
          </Button>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={!valid || pending}>
            {t('confirm')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
