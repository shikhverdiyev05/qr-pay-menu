'use client';

import { MAX_ITEM_QUANTITY } from '@qrpay/shared';
import { Minus, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Props {
  value: number;
  min: number;
  onChange: (value: number) => void;
}

export function Quantity({ value, min, onChange }: Props) {
  const t = useTranslations('customer');
  const button = 'grid size-11 place-items-center rounded-xl disabled:opacity-35';
  return (
    <div className="flex items-center rounded-xl border border-line">
      <button
        type="button"
        className={button}
        aria-label={t('decrease')}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={18} />
      </button>
      <span aria-live="polite" className="min-w-7 text-center font-semibold tabular-nums">
        {value}
      </span>
      <button
        type="button"
        className={button}
        aria-label={t('increase')}
        disabled={value >= MAX_ITEM_QUANTITY}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}
