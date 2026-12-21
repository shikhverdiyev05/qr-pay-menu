'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { FormEvent } from 'react';
import { AuthCard, Field } from '@/components/admin/auth-form';
import { Button, ErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';

export default function ForgotPasswordPage() {
  const t = useTranslations('admin');
  const send = useMutation({
    mutationFn: (email: unknown) => api.post('/auth/password/forgot', { email }),
  });
  return (
    <AuthCard title={t('forgotTitle')}>
      {send.isSuccess ? (
        <p role="status">{t('forgotSent')}</p>
      ) : (
        <form
          method="post"
          className="grid gap-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            send.mutate(new FormData(e.currentTarget).get('email'));
          }}
        >
          <p className="text-muted">{t('forgotText')}</p>
          <Field label={t('email')} name="email" type="email" autoComplete="username" />
          <ErrorText error={send.error} />
          <Button type="submit" disabled={send.isPending}>
            {t('sendLink')}
          </Button>
        </form>
      )}
      <Link href="/admin/login" className="text-center underline">
        {t('toLogin')}
      </Link>
    </AuthCard>
  );
}
