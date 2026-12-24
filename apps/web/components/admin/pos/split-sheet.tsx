'use client';

import { formatMoney } from '@qrpay/shared';
import { useTranslations } from 'next-intl';
import { Button, ErrorText, Sheet } from '@/components/ui';
import { MoneyField, useMoney } from './money-field';

/** One bill paid in two ways: the cashier types the cash part, the rest goes on the card. */
export function SplitSheet({
  total,
  pending,
  error,
  onPay,
  onClose,
}: {
  total: number;
  pending: boolean;
  error: unknown;
  onPay: (cashAmount: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.pos');
  const common = useTranslations('admin');
  const cash = useMoney();
  const valid = cash.amount !== null && cash.amount > 0 && cash.amount < total;
  return (
    <Sheet title={t('split')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && cash.amount !== null) onPay(cash.amount);
        }}
      >
        <h2 className="flex justify-between gap-3 text-xl font-bold">
          {t('split')}
          <span className="tabular-nums">{formatMoney(total)}</span>
        </h2>
        <p>{t('splitText')}</p>
        <MoneyField label={t('splitCash')} money={cash} autoFocus />
        <p aria-live="polite" className="flex items-baseline justify-between">
          <span className="font-semibold">{t('splitCard')}</span>
          <span className="text-3xl font-bold tabular-nums">
            {valid && cash.amount !== null ? formatMoney(total - cash.amount) : '–'}
          </span>
        </p>
        <ErrorText error={error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={!valid || pending}>
            {t('splitDone')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
