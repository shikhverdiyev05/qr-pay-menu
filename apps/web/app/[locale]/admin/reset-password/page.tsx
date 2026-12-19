'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { FormEvent } from 'react';
import { AuthCard, Field } from '@/components/admin/auth-form';
import { Button, ErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';

export default function ResetPasswordPage() {
  const t = useTranslations('admin');
  const save = useMutation({
    mutationFn: (password: unknown) =>
      api.post('/auth/password/reset', {
        // The token is in the fragment, which browsers never send to a server.
        token: new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '',
        password,
      }),
    // Removes the used token from the address bar and the history entry.
    onSuccess: () => window.history.replaceState(null, '', window.location.pathname),
  });
  return (
    <AuthCard title={t('resetTitle')}>
      {save.isSuccess ? (
        <p role="status">{t('resetDone')}</p>
      ) : (
        <form
          method="post"
          className="grid gap-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            save.mutate(new FormData(e.currentTarget).get('password'));
          }}
        >
          <Field
            label={t('newPassword')}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
          />
          <ErrorText error={save.error} />
          <Button type="submit" disabled={save.isPending}>
            {t('save')}
          </Button>
        </form>
      )}
      <Link href="/admin/login" className="text-center underline">
        {t('toLogin')}
      </Link>
    </AuthCard>
  );
}
