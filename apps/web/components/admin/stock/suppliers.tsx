'use client';

import {
  formatMoney,
  moneyInput,
  type Page,
  type SupplierEntryInput,
  type SupplierEntryView,
  type SupplierInput,
  type SupplierView,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ConfirmSheet, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { signedMoney } from '@/lib/signed-money';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { MoneyField, useMoney } from '../pos/money-field';
import { cardClass } from '../shell';
import { Buttons } from './ingredients';
import { useSuppliers } from './shared';

type Open =
  | { type: 'edit'; supplier: SupplierView | null }
  | { type: 'delete' | 'payment' | 'adjust' | 'history'; supplier: SupplierView };

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl hover:bg-bg';

/** Who brings the ingredients, and what the venue owes them. */
export function Suppliers() {
  const t = useTranslations('admin.purchasing');
  const client = useQueryClient();
  const list = useSuppliers();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const done = () => {
    close();
    void client.invalidateQueries({ queryKey: ['stock'] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => authed('DELETE', `/admin/purchasing/suppliers/${id}`),
    onSuccess: done,
  });
  if (!list.data) return list.error ? <ErrorText error={list.error} /> : <Skeleton />;
  const owed = list.data.reduce((sum, s) => sum + Math.max(0, s.owed), 0);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto">
          {t('owedAll')}: <span className="font-bold tabular-nums">{formatMoney(owed)}</span>
        </p>
        <Button onClick={() => setOpen({ type: 'edit', supplier: null })}>
          <Plus size={18} aria-hidden /> {t('addSupplier')}
        </Button>
      </div>
      {list.data.length === 0 && (
        <Notice icon={<Truck size={48} />} title={t('noSuppliers')}>
          {t('noSuppliersText')}
        </Notice>
      )}
      {list.data.length > 0 && (
        <ul className={`divide-y divide-line ${cardClass}`}>
          {list.data.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:flex-nowrap"
            >
              <div className="min-w-0 flex-1 basis-40">
                <h2 className="font-semibold break-words">{s.name}</h2>
                <p className="text-sm break-words text-muted">
                  {[s.phone, s.note].filter(Boolean).join(' · ')}
                </p>
              </div>
              <p className="text-right">
                <span className="block text-sm text-muted">
                  {t(s.owed < 0 ? 'advance' : 'owed')}
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {formatMoney(Math.abs(s.owed))}
                </span>
              </p>
              <div className="flex w-full flex-wrap gap-2 lg:w-auto">
                <Button onClick={() => setOpen({ type: 'payment', supplier: s })}>
                  {t('pay')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setOpen({ type: 'history', supplier: s })}
                >
                  {t('history')}
                </Button>
                <span className="ml-auto flex">
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`${t('editSupplier')}: ${s.name}`}
                    onClick={() => setOpen({ type: 'edit', supplier: s })}
                  >
                    <Pencil size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`${iconButton} text-danger`}
                    aria-label={`${t('deleteSupplier')}: ${s.name}`}
                    onClick={() => {
                      remove.reset();
                      setOpen({ type: 'delete', supplier: s });
                    }}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">{t('debtHint')}</p>
      {open?.type === 'edit' && (
        <SupplierSheet supplier={open.supplier} onDone={done} onClose={close} />
      )}
      {open?.type === 'delete' && (
        <ConfirmSheet
          title={t('deleteSupplier')}
          text={t('deleteText', { name: open.supplier.name })}
          confirmLabel={t('deleteSupplier')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(open.supplier.id)}
          onClose={close}
        />
      )}
      {(open?.type === 'payment' || open?.type === 'adjust') && (
        <EntrySheet type={open.type} supplier={open.supplier} onDone={done} onClose={close} />
      )}
      {open?.type === 'history' && (
        <History
          supplier={open.supplier}
          onAdjust={() => setOpen({ type: 'adjust', supplier: open.supplier })}
          onClose={close}
        />
      )}
    </>
  );
}

function SupplierSheet({
  supplier,
  onDone,
  onClose,
}: {
  supplier: SupplierView | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.purchasing');
  const stock = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const [name, setName] = useState(supplier?.name ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [note, setNote] = useState(supplier?.note ?? '');
  const save = useMutation({
    mutationFn: (input: SupplierInput) =>
      supplier
        ? authed('PUT', `/admin/purchasing/suppliers/${supplier.id}`, input)
        : authed('POST', '/admin/purchasing/suppliers', input),
    onSuccess: onDone,
  });
  const title = t(supplier ? 'editSupplier' : 'addSupplier');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate({
            name: name.trim(),
            phone: phone.trim() || null,
            note: note.trim() || null,
          });
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <Field
          label={stock('name')}
          value={name}
          maxLength={100}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label={t('phone')}
          type="tel"
          value={phone}
          required={false}
          maxLength={30}
          pattern="\+?[\d\s\(\)\-]{7,30}"
          placeholder="+994 50 000 00 00"
          onChange={(e) => setPhone(e.target.value)}
        />
        <Field
          label={stock('note')}
          value={note}
          required={false}
          maxLength={200}
          placeholder={t('supplierNote')}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText error={save.error} />
        <Buttons
          disabled={save.isPending || name.trim() === ''}
          label={common('save')}
          onClose={onClose}
        />
      </form>
    </Sheet>
  );
}

function EntrySheet({
  type,
  supplier,
  onDone,
  onClose,
}: {
  type: SupplierEntryInput['type'];
  supplier: SupplierView;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.purchasing');
  const stock = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const isPayment = type === 'payment';
  const money = useMoney(isPayment && supplier.owed > 0 ? moneyInput(supplier.owed) : '');
  const [sign, setSign] = useState<1 | -1>(1);
  const [note, setNote] = useState('');
  const save = useMutation({
    mutationFn: (input: SupplierEntryInput) =>
      authed('POST', `/admin/purchasing/suppliers/${supplier.id}/entries`, input),
    onSuccess: onDone,
  });
  const title = t(isPayment ? 'pay' : 'adjust');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!money.amount) return;
          const words = note.trim();
          save.mutate(
            type === 'payment'
              ? { type, amount: money.amount, note: words || null }
              : { type, amount: sign * money.amount, note: words },
          );
        }}
      >
        <h2 className="text-xl font-bold break-words">
          {title}: {supplier.name}
        </h2>
        <p>
          {t('owed')}: <b className="tabular-nums">{signedMoney(supplier.owed)}</b>
        </p>
        {!isPayment && (
          <div role="group" aria-label={title} className="grid grid-cols-2 gap-2">
            {([1, -1] as const).map((s) => (
              <Button
                key={s}
                variant={sign === s ? 'primary' : 'secondary'}
                aria-pressed={sign === s}
                onClick={() => setSign(s)}
              >
                {t(s === 1 ? 'more' : 'less')}
              </Button>
            ))}
          </div>
        )}
        <MoneyField label={t('amount')} money={money} />
        <Field
          label={stock(isPayment ? 'note' : 'reason')}
          value={note}
          required={!isPayment}
          minLength={3}
          maxLength={200}
          placeholder={isPayment ? undefined : t('adjustPlaceholder')}
          onChange={(e) => setNote(e.target.value)}
        />
        {isPayment && <p className="text-sm text-muted">{t('payHint')}</p>}
        <ErrorText error={save.error} />
        <Buttons
          disabled={save.isPending || !money.amount}
          label={common('save')}
          onClose={onClose}
        />
      </form>
    </Sheet>
  );
}

function History({
  supplier,
  onAdjust,
  onClose,
}: {
  supplier: SupplierView;
  onAdjust: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.purchasing');
  const common = useTranslations('admin');
  const dates = useDates();
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({
    queryKey: ['stock', 'supplier-entries', supplier.id, page],
    queryFn: () =>
      authed<Page<SupplierEntryView>>(
        'GET',
        `/admin/purchasing/suppliers/${supplier.id}/entries?page=${page}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  return (
    <Sheet title={t('history')} onClose={onClose}>
      <div className="grid gap-4 p-5">
        <h2 className="text-xl font-bold break-words">
          {t('history')}: {supplier.name}
        </h2>
        <p>
          {t('owed')}: <b className="tabular-nums">{signedMoney(supplier.owed)}</b>
        </p>
        <ErrorText error={error} />
        {!data && !error && <Skeleton rows={2} />}
        {data?.rows.length === 0 && <p className="text-muted">{t('noHistory')}</p>}
        <ul className="divide-y divide-line">
          {data?.rows.map((e) => (
            <li key={e.id} className="flex justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="font-semibold">{t(`entry.${e.type}`)}</p>
                <p className="text-sm break-words text-muted">
                  {[dates.dateTime(e.at), e.note, e.by].filter(Boolean).join(' · ')}
                </p>
              </div>
              <p className="shrink-0 font-bold tabular-nums">
                {e.amount > 0 ? '+' : ''}
                {signedMoney(e.amount)}
              </p>
            </li>
          ))}
        </ul>
        <Pager page={page} hasMore={data?.hasMore ?? false} onChange={setPage} />
        <Button variant="secondary" onClick={onAdjust}>
          {t('adjust')}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {common('back')}
        </Button>
      </div>
    </Sheet>
  );
}
