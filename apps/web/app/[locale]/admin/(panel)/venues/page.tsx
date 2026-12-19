'use client';

import type { VenueView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { Button, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { authed, chosenVenue } from '@/lib/api';

type Row = Pick<VenueView, 'id' | 'name' | 'slug' | 'status'>;

export default function VenuesPage() {
  return (
    <Gate permission="venue:create">
      <Venues />
    </Gate>
  );
}

function Venues() {
  const t = useTranslations('admin.venues');
  const router = useRouter();
  const client = useQueryClient();
  const [creating, setCreating] = useState(false);
  const list = useQuery({
    queryKey: ['venues'],
    queryFn: () => authed<Row[]>('GET', '/platform/venues'),
  });
  const reload = () => client.invalidateQueries({ queryKey: ['venues'] });
  const status = useMutation({
    mutationFn: (v: Row) =>
      authed('PATCH', `/platform/venues/${v.id}`, {
        status: v.status === 'suspended' ? 'active' : 'suspended',
      }),
    onSuccess: reload,
  });

  function open(id: string) {
    chosenVenue.set(id);
    // Nothing loaded for the previous venue may stay on the screen.
    client.removeQueries({ predicate: (q) => !['me', 'venues'].includes(q.queryKey[0] as string) });
    router.push('/admin');
  }

  return (
    <PageBody
      title={t('title')}
      actions={<Button onClick={() => setCreating(true)}>{t('add')}</Button>}
    >
      <ErrorText error={list.error ?? status.error} />
      {!list.data && !list.error && <Skeleton rows={3} />}
      <ul className={`divide-y divide-line ${cardClass}`}>
        {list.data?.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto">
              <p className="font-semibold">{v.name}</p>
              <p className="text-sm text-muted">
                {v.slug} · {t(`status.${v.status}`)}
              </p>
            </div>
            <Button
              variant={v.status === 'suspended' ? 'secondary' : 'danger'}
              disabled={status.isPending}
              onClick={() => status.mutate(v)}
            >
              {v.status === 'suspended' ? t('resume') : t('suspend')}
            </Button>
            <Button onClick={() => open(v.id)}>{t('open')}</Button>
          </li>
        ))}
      </ul>
      {creating && (
        <CreateVenue
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void reload();
          }}
        />
      )}
    </PageBody>
  );
}

function CreateVenue({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useTranslations('admin.venues');
  const common = useTranslations('admin');
  const save = useMutation({
    mutationFn: (body: object) => authed('POST', '/platform/venues', body),
    onSuccess: onSaved,
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name, slug, ...owner } = Object.fromEntries(new FormData(event.currentTarget));
    save.mutate({
      name,
      slug,
      owner: { name: owner.ownerName, email: owner.email, password: owner.password },
    });
  }
  return (
    <Sheet title={t('add')} onClose={onClose}>
      <form method="post" onSubmit={submit} className="grid gap-4 p-5">
        <h2 className="text-xl font-bold">{t('add')}</h2>
        <Field label={t('name')} name="name" maxLength={120} autoFocus />
        <Field label={t('slug')} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} />
        <Field label={t('ownerName')} name="ownerName" maxLength={100} />
        <Field label={common('email')} name="email" type="email" autoComplete="off" />
        <Field
          label={common('newPassword')}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
        />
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
