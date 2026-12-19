'use client';

import type { SessionUser } from '@qrpay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { AuthCard, CodeField, Field } from '@/components/admin/auth-form';
import { Button, ErrorText } from '@/components/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { ApiError, api, chosenVenue } from '@/lib/api';

type LoginResult =
  | { twoFactorRequired: true; challengeToken: string }
  | { twoFactorRequired: false; user: SessionUser };

export default function LoginPage() {
  const t = useTranslations('admin');
  const router = useRouter();
  const client = useQueryClient();
  const [challenge, setChallenge] = useState<string | null>(null);

  function onSuccess(result: LoginResult) {
    if (result.twoFactorRequired) return setChallenge(result.challengeToken);
    client.clear();
    chosenVenue.clear();
    client.setQueryData(['me'], result.user);
    router.replace(result.user.twoFactorSetupRequired ? '/admin/two-factor' : '/admin');
  }
  const login = useMutation({
    mutationFn: (body: object) => api.post<LoginResult>('/auth/login', body),
    onSuccess,
  });
  const verify = useMutation({
    mutationFn: (body: object) => api.post<LoginResult>('/auth/login/2fa', body),
    onSuccess,
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'CHALLENGE_EXPIRED') setChallenge(null);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (challenge) verify.mutate({ challengeToken: challenge, code: form.get('code') });
    else login.mutate({ email: form.get('email'), password: form.get('password') });
  }

  return (
    <AuthCard title={challenge ? t('codeTitle') : t('loginTitle')}>
      {/* post: if scripts fail to load, the password must not end up in the URL. */}
      <form
        key={challenge ? 'code' : 'password'}
        method="post"
        onSubmit={submit}
        className="grid gap-4"
      >
        {challenge ? (
          <CodeField />
        ) : (
          <>
            <Field label={t('email')} name="email" type="email" autoComplete="username" />
            <Field
              label={t('password')}
              name="password"
              type="password"
              autoComplete="current-password"
            />
          </>
        )}
        <ErrorText error={challenge ? verify.error : (login.error ?? verify.error)} />
        <Button type="submit" disabled={login.isPending || verify.isPending}>
          {t('signIn')}
        </Button>
      </form>
      <Link href="/admin/forgot-password" className="text-center underline">
        {t('forgot')}
      </Link>
    </AuthCard>
  );
}
