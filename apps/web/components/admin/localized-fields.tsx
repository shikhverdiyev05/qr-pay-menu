'use client';

import { LOCALES, type LocalizedText } from '@qrpay/shared';
import { Field } from './auth-form';

/** One field per language. Only Azerbaijani is required. */
export function LocalizedFields({
  label,
  value,
  onChange,
  maxLength,
  required = true,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  maxLength: number;
  required?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {LOCALES.map((l) => (
        <Field
          key={l}
          label={`${label} (${l.toUpperCase()})`}
          value={value[l] ?? ''}
          required={required && l === 'az'}
          maxLength={maxLength}
          onChange={(e) => onChange({ ...value, [l]: e.target.value })}
        />
      ))}
    </div>
  );
}
