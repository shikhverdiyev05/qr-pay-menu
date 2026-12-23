'use client';

import { tableQrPath, type TableView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, Printer, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { Gate, PageBody, cardClass, useVenue } from '@/components/admin/shell';
import { Button, ConfirmSheet, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed, saveUrl } from '@/lib/api';
import { drawTableQr } from '@/lib/table-qr';

export default function TablesPage() {
  return (
    <Gate permission="table:manage">
      <Tables />
    </Gate>
  );
}

function Tables() {
  const t = useTranslations('admin.tables');
  const client = useQueryClient();
  const venue = useVenue();
  const [site, setSite] = useState(() => window.location.origin);
  const [editing, setEditing] = useState<TableView | 'new' | null>(null);
  const [rotating, setRotating] = useState<TableView | null>(null);
  const tables = useQuery({
    queryKey: ['tables'],
    queryFn: () => authed<TableView[]>('GET', '/admin/tables'),
  });
  const reload = () => void client.invalidateQueries({ queryKey: ['tables'] });
  const rotate = useMutation({
    mutationFn: (id: string) => authed('POST', `/admin/tables/${id}/rotate`),
    onSuccess: () => {
      setRotating(null);
      reload();
    },
  });

  const isLocal = /\/\/(localhost|127\.)/.test(site);
  const ready = /^https?:\/\/[^/\s]+$/.test(site.replace(/\/+$/, ''));
  const active = tables.data?.filter((table) => table.isActive) ?? [];
  const codes = useQuery({
    queryKey: ['qr', site, venue.data?.logoUrl, active.map((a) => tableQrPath(a))],
    enabled: ready && venue.isSuccess && active.length > 0,
    staleTime: Infinity,
    queryFn: async () => {
      const base = site.replace(/\/+$/, '');
      const images: Record<string, string> = {};
      for (const table of active) {
        images[table.id] = await drawTableQr(
          `${base}${tableQrPath(table)}`,
          venue.data?.logoUrl ?? null,
        );
      }
      return images;
    },
  });

  return (
    <PageBody
      title={t('title')}
      actions={
        <>
          <Button variant="secondary" disabled={!codes.data} onClick={() => window.print()}>
            <Printer size={18} /> {t('print')}
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus size={18} /> {t('add')}
          </Button>
        </>
      }
    >
      <div className={`grid gap-2 p-4 print:hidden ${cardClass}`}>
        <Field
          label={t('site')}
          type="url"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        />
        <p className={isLocal ? 'text-sm font-medium text-danger' : 'text-sm text-muted'}>
          {isLocal ? t('siteLocal') : t('siteHint')}
        </p>
      </div>
      <ErrorText error={tables.error ?? codes.error} />
      {!tables.data && !tables.error && <Skeleton />}
      {tables.data?.length === 0 && <Notice title={t('empty')} />}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        {tables.data?.map((table) => {
          const image = codes.data?.[table.id];
          return (
            <li key={table.id} className={`grid content-start gap-3 p-4 ${cardClass}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{table.name}</h2>
                <span className="text-sm text-muted">{table.zone}</span>
              </div>
              <p className="font-mono text-xs text-muted">{tableQrPath(table)}</p>
              {table.isActive ? (
                image ? (
                  <img
                    src={image}
                    alt={t('qrOf', { name: table.name })}
                    className="mx-auto w-40 rounded-lg"
                  />
                ) : (
                  <div className="mx-auto size-40 rounded-lg bg-line/60" />
                )
              ) : (
                <p className="text-muted">{t('inactive')}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={!image}
                  onClick={() => image && saveUrl(image, `${table.name}.png`)}
                >
                  <Download size={18} /> PNG
                </Button>
                <Button variant="secondary" onClick={() => setEditing(table)}>
                  <Pencil size={18} /> {t('edit')}
                </Button>
                <Button variant="secondary" onClick={() => setRotating(table)}>
                  <RefreshCw size={18} /> {t('rotate')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="hidden grid-cols-2 gap-6 bg-white text-black print:grid">
        {active.map((table) => (
          <div
            key={table.id}
            className="grid break-inside-avoid justify-items-center gap-1 border border-black/30 p-4"
          >
            <p className="text-xl font-bold">{venue.data?.name}</p>
            {codes.data?.[table.id] && <img src={codes.data[table.id]} alt="" className="w-64" />}
            <p className="text-lg font-semibold">{table.name}</p>
            <p className="text-sm">{t('printHint')}</p>
          </div>
        ))}
      </div>
      {editing && (
        <TableForm
          table={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {rotating && (
        <ConfirmSheet
          title={t('rotateTitle', { name: rotating.name })}
          text={t('rotateText')}
          confirmLabel={t('rotate')}
          pending={rotate.isPending}
          error={rotate.error}
          onConfirm={() => rotate.mutate(rotating.id)}
          onClose={() => setRotating(null)}
        />
      )}
    </PageBody>
  );
}

function TableForm({
  table,
  onClose,
  onSaved,
}: {
  table: TableView | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.tables');
  const common = useTranslations('admin');
  const save = useMutation({
    mutationFn: (body: object) =>
      table
        ? authed('PUT', `/admin/tables/${table.id}`, body)
        : authed('POST', '/admin/tables', body),
    onSuccess: onSaved,
  });
  const title = table ? t('edit') : t('add');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const zone = (form.get('zone') as string).trim();
          save.mutate({
            name: form.get('name'),
            zone: zone || null,
            isActive: form.get('isActive') === 'on',
          });
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <Field label={t('name')} name="name" defaultValue={table?.name} maxLength={50} autoFocus />
        <Field
          label={t('zone')}
          name="zone"
          defaultValue={table?.zone ?? ''}
          maxLength={50}
          required={false}
        />
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            name="isActive"
            className="size-5 accent-(--accent)"
            defaultChecked={table?.isActive ?? true}
          />
          {t('active')}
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
