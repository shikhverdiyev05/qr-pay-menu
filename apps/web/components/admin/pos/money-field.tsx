'use client';

import { parseMoney } from '@qrpay/shared';
import { useState } from 'react';
import { Field } from '../auth-form';

/** An amount being typed. `amount` is null while the text is not one. */
export function useMoney(initial = '') {
  const [text, setText] = useState(initial);
  return { text, setText, amount: parseMoney(text) };
}

export function MoneyField({
  label,
  money,
  autoFocus,
  required = true,
}: {
  label: string;
  money: ReturnType<typeof useMoney>;
  autoFocus?: boolean;
  required?: boolean;
}) {
  return (
    <Field
      label={label}
      value={money.text}
      inputMode="decimal"
      autoComplete="off"
      autoFocus={autoFocus}
      required={required}
      aria-invalid={money.text !== '' && money.amount === null}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => money.setText(e.target.value)}
      className="text-xl font-semibold tabular-nums"
    />
  );
}
