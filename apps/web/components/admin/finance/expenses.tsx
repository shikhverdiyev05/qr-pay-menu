'use client';

import {
  EXPENSE_CATEGORIES,
  formatMoney,
  moneyInput,
  type ExpenseCategory,
  type ExpenseInput,
  type ExpenseView,
  type Page,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ConfirmSheet, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { MoneyField, useMoney } from '../pos/money-field';
import { cardClass } from '../shell';
import { dateInBaku } from '../stats';

type Open =
  /** `id` is null for a new one, which may start as a copy of another. */
  | { type: 'edit'; id: string | null; start: ExpenseView | null }
  | { type: 'delete'; expense: ExpenseView };

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl hover:bg-bg';

export function Expenses({ from, to }: { from: string; to: string }) {
  // A new range starts at its first page.
  return <ExpenseList key={`${from}-${to}`} from={from} to={to} />;
}

function ExpenseList({ from, to }: { from: string; to: string }) {
  const t = useTranslations('admin.finance');
  const dates = useDates();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open | null>(null);
  const list = useQuery({
    queryKey: ['finance', 'expenses', from, to, page],
    queryFn: () =>
      authed<Page<ExpenseView>>(
        'GET',
        `/admin/finance/expenses?from=${from}&to=${to}&page=${page}`,
      ),
    placeholderData: keepPreviousData,
  });
  const close = () => setOpen(null);
  const done = () => {
    close();
    void client.invalidateQueries({ queryKey: ['finance'] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => authed('DELETE', `/admin/finance/expenses/${id}`),
    onSuccess: done,
  });
  const label = (e: ExpenseView) => `${t(`category.${e.category}`)} ${formatMoney(e.amount)}`;
  return (
    <section aria-label={t('expenses')} className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('expenses')}</h2>
        <Button onClick={() => setOpen({ type: 'edit', id: null, start: null })}>
          <Plus size={18} aria-hidden /> {t('add')}
        </Button>
      </div>
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton rows={2} />}
      {list.data?.rows.length === 0 && (
        <p className={`p-5 text-muted ${cardClass}`}>{t('noExpenses')}</p>
      )}
      <ul className={list.data?.rows.length ? `divide-y divide-line ${cardClass}` : ''}>
        {list.data?.rows.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
            <div className="min-w-0 flex-1 basis-44">
              <p className="font-semibold">{t(`category.${e.category}`)}</p>
              <p className="text-sm break-words text-muted">
                {[dates.date(`${e.date}T12:00:00Z`), e.note, e.by].filter(Boolean).join(' · ')}
              </p>
            </div>
            <p className="font-bold tabular-nums">{formatMoney(e.amount)}</p>
            <div className="ml-auto flex">
              <button
                type="button"
                className={iconButton}
                title={t('repeat')}
                aria-label={`${t('repeat')}: ${label(e)}`}
                onClick={() => setOpen({ type: 'edit', id: null, start: e })}
              >
                <Copy size={18} aria-hidden />
              </button>
              <button
                type="button"
                className={iconButton}
                title={t('edit')}
                aria-label={`${t('edit')}: ${label(e)}`}
                onClick={() => setOpen({ type: 'edit', id: e.id, start: e })}
              >
                <Pencil size={18} aria-hidden />
              </button>
              <button
                type="button"
                className={`${iconButton} text-danger`}
                title={t('delete')}
                aria-label={`${t('delete')}: ${label(e)}`}
                onClick={() => {
                  remove.reset();
                  setOpen({ type: 'delete', expense: e });
                }}
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      {open?.type === 'edit' && (
        <ExpenseSheet id={open.id} start={open.start} onDone={done} onClose={close} />
      )}
      {open?.type === 'delete' && (
        <ConfirmSheet
          title={t('delete')}
          text={t('deleteText', { name: label(open.expense) })}
          confirmLabel={t('delete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(open.expense.id)}
          onClose={close}
        />
      )}
    </section>
  );
}

function ExpenseSheet({
  id,
  start,
  onDone,
  onClose,
}: {
  id: string | null;
  start: ExpenseView | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.finance');
  const common = useTranslations('admin');
  const [category, setCategory] = useState<ExpenseCategory | ''>(start?.category ?? '');
  // A copy is for today: last month's rent paid again.
  const [date, setDate] = useState(id && start ? start.date : dateInBaku());
  const [note, setNote] = useState(start?.note ?? '');
  const money = useMoney(start ? moneyInput(start.amount) : '');
  const save = useMutation({
    mutationFn: (input: ExpenseInput) =>
      id
        ? authed('PUT', `/admin/finance/expenses/${id}`, input)
        : authed('POST', '/admin/finance/expenses', input),
    onSuccess: onDone,
  });
  const title = t(id ? 'edit' : 'add');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!category || !money.amount) return;
          save.mutate({ category, date, amount: money.amount, note: note.trim() || null });
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <label className="grid gap-2 font-semibold">
          {t('type')}
          <select
            required
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
          >
            <option value="" disabled>
              {t('choose')}
            </option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`category.${c}`)}
              </option>
            ))}
          </select>
          <span className="text-sm font-normal text-muted">
            {t(category === 'salary' ? 'salaryHint' : 'ingredientsHint')}
          </span>
        </label>
        <MoneyField label={t('amount')} money={money} />
        <Field
          label={t('date')}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Field
          label={t('comment')}
          value={note}
          required={false}
          maxLength={200}
          placeholder={t('commentPlaceholder')}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={save.isPending || !money.amount}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
