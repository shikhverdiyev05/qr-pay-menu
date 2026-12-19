'use client';

import { useTranslations } from 'next-intl';
import type { InputHTMLAttributes, ReactNode } from 'react';

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="grid w-full max-w-sm gap-5 rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function Field({
  label,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="grid gap-2 font-semibold">
      {label}
      <input
        required
        className={`min-h-12 w-full rounded-xl border border-line bg-bg px-3 font-normal text-ink ${className}`}
        {...props}
      />
    </label>
  );
}

export function CodeField() {
  const t = useTranslations('admin');
  return (
    <Field
      label={t('code')}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      autoFocus
      className="text-center text-xl tracking-[0.4em]"
    />
  );
}
