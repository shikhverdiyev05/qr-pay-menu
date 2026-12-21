'use client';

import { assignableRoles, type UserView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { Gate, PageBody, cardClass, useUser } from '@/components/admin/shell';
import { Button, ConfirmSheet, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';

export default function StaffPage() {
  return (
    <Gate permission="user:manage">
      <Staff />
    </Gate>
  );
}

type Action = 'deactivate' | 'activate' | 'reset-2fa';

function Staff() {
  const t = useTranslations('admin.staff');
  const dates = useDates();
  const me = useUser();
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<{ user: UserView; action: Action } | null>(null);
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => authed<UserView[]>('GET', '/admin/users'),
  });
  const reload = () => void client.invalidateQueries({ queryKey: ['users'] });
  const change = useMutation({
    mutationFn: ({ user, action }: { user: UserView; action: Action }) =>
      action === 'deactivate'
        ? authed('DELETE', `/admin/users/${user.id}`)
        : authed('POST', `/admin/users/${user.id}/${action}`),
    onSuccess: () => {
      setPending(null);
      reload();
    },
  });
  const roles = assignableRoles(me.role);

  return (
    <PageBody
      title={t('title')}
      actions={
        <Button onClick={() => setAdding(true)}>
          <Plus size={18} /> {t('add')}
        </Button>
      }
    >
      <ErrorText error={users.error} />
      {!users.data && !users.error && <Skeleton rows={3} />}
      <ul className={`divide-y divide-line ${cardClass}`}>
        {users.data?.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto min-w-0">
              <p className={`font-semibold ${user.isActive ? '' : 'text-muted line-through'}`}>
                {user.name}
              </p>
              <p className="text-sm break-all text-muted">
                {user.email} · {t(`role.${user.role}`)}
                {user.twoFactorEnabled && ' · 2FA'}
              </p>
              <p className="text-sm text-muted">
                {user.lastLoginAt
                  ? t('lastLogin', {
                      date: dates.dateTime(user.lastLoginAt),
                    })
                  : t('neverLoggedIn')}
              </p>
            </div>
            {roles.includes(user.role) && (
              <>
                {user.twoFactorEnabled && (
                  <Button
                    variant="secondary"
                    onClick={() => setPending({ user, action: 'reset-2fa' })}
                  >
                    {t('action.reset-2fa')}
                  </Button>
                )}
                <Button
                  variant={user.isActive ? 'danger' : 'secondary'}
                  onClick={() =>
                    setPending({ user, action: user.isActive ? 'deactivate' : 'activate' })
                  }
                >
                  {t(`action.${user.isActive ? 'deactivate' : 'activate'}`)}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      {pending && (
        <ConfirmSheet
          title={pending.user.name}
          text={t(`confirm.${pending.action}`)}
          confirmLabel={t(`action.${pending.action}`)}
          pending={change.isPending}
          error={change.error}
          onConfirm={() => change.mutate(pending)}
          onClose={() => setPending(null)}
        />
      )}
      {adding && (
        <AddUser
          roles={roles}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </PageBody>
  );
}

function AddUser({
  roles,
  onClose,
  onSaved,
}: {
  roles: ReturnType<typeof assignableRoles>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.staff');
  const common = useTranslations('admin');
  const save = useMutation({
    mutationFn: (body: object) => authed('POST', '/admin/users', body),
    onSuccess: onSaved,
  });
  return (
    <Sheet title={t('add')} onClose={onClose}>
      <form
        method="post"
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          save.mutate(Object.fromEntries(new FormData(e.currentTarget)));
        }}
      >
        <h2 className="text-xl font-bold">{t('add')}</h2>
        <Field label={t('name')} name="name" maxLength={100} autoFocus />
        <Field label={common('email')} name="email" type="email" autoComplete="off" />
        <Field
          label={common('newPassword')}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
        />
        <label className="grid gap-2 font-semibold">
          {t('roleLabel')}
          <select
            name="role"
            defaultValue={roles.at(-1)}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {t(`role.${role}`)}
              </option>
            ))}
          </select>
        </label>
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={save.isPending}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
