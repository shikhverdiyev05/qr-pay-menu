'use client';

import type { LoyaltySettings } from '@qrpay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText } from '@/components/ui';
import { authed } from '@/lib/api';
import { Field } from '../auth-form';
import { cardClass } from '../shell';

/** Turns the bonus programme on and sets how much is earned and spent. */
export function Rules({ rules }: { rules: LoyaltySettings }) {
  const t = useTranslations('admin.loyalty');
  const common = useTranslations('admin');
  const client = useQueryClient();
  const [isActive, setActive] = useState(rules.isActive);
  const [earn, setEarn] = useState(String(rules.earnPercent));
  const [share, setShare] = useState(String(rules.maxSharePercent));
  const save = useMutation({
    mutationFn: (input: LoyaltySettings) =>
      authed<LoyaltySettings>('PUT', '/admin/loyalty/settings', input),
    onSuccess: (saved) => client.setQueryData(['loyalty', 'settings'], saved),
  });
  const changed =
    isActive !== rules.isActive ||
    earn !== String(rules.earnPercent) ||
    share !== String(rules.maxSharePercent);
  return (
    <form
      aria-label={t('rules')}
      className={`grid gap-4 p-4 lg:p-6 ${cardClass}`}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save.mutate({ isActive, earnPercent: Number(earn), maxSharePercent: Number(share) });
      }}
    >
      <h2 className="text-lg font-bold">{t('rules')}</h2>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={isActive}
          onChange={(e) => setActive(e.target.checked)}
        />
        {t('active')}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('earnPercent')}
          type="number"
          min={1}
          max={50}
          value={earn}
          onChange={(e) => setEarn(e.target.value)}
        />
        <Field
          label={t('sharePercent')}
          type="number"
          min={1}
          max={99}
          value={share}
          onChange={(e) => setShare(e.target.value)}
        />
      </div>
      <p className="text-sm text-muted">{t('rulesHint')}</p>
      <ErrorText error={save.error} />
      <Button type="submit" className="justify-self-start" disabled={!changed || save.isPending}>
        {common('save')}
      </Button>
    </form>
  );
}
