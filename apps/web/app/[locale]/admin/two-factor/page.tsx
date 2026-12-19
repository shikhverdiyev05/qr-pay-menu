'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toDataURL } from 'qrcode';
import type { FormEvent } from 'react';
import { AuthCard, CodeField } from '@/components/admin/auth-form';
import { useMe } from '@/components/admin/use-me';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';

export default function TwoFactorPage() {
  const t = useTranslations('admin');
  const client = useQueryClient();
  const me = useMe('two-factor');
  const setup = useMutation({
    mutationFn: async () => {
      const { secret, uri } = await authed<{ secret: string; uri: string }>(
        'POST',
        '/auth/2fa/setup',
      );
      // Drawn in the browser, so the secret is not sent anywhere else.
      return { secret, image: await toDataURL(uri, { width: 220, margin: 2 }) };
    },
  });
  const enable = useMutation({
    mutationFn: (code: unknown) => authed('POST', '/auth/2fa/enable', { code }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  });

  if (!me.data) return <Skeleton rows={2} />;
  return (
    <AuthCard title={t('twoFactorTitle')}>
      <p className="text-muted">{t('twoFactorText')}</p>
      {setup.data ? (
        <form
          className="grid gap-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            enable.mutate(new FormData(e.currentTarget).get('code'));
          }}
        >
          <img src={setup.data.image} alt={t('twoFactorQr')} className="mx-auto rounded-xl" />
          <p className="text-center text-sm break-all text-muted">{setup.data.secret}</p>
          <CodeField />
          <ErrorText error={enable.error} />
          <Button type="submit" disabled={enable.isPending}>
            {t('enable')}
          </Button>
        </form>
      ) : (
        <>
          <ErrorText error={setup.error} />
          <Button onClick={() => setup.mutate()} disabled={setup.isPending}>
            {t('start')}
          </Button>
        </>
      )}
    </AuthCard>
  );
}
