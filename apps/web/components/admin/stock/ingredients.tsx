'use client';

import {
  STOCK_UNITS,
  formatMoney,
  largeUnit,
  parseMoney,
  parseQuantity,
  quantityInput,
  stockCost,
  type IngredientInput,
  type IngredientView,
  type StockChangeInput,
  type StockUnit,
} from '@qrpay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ConfirmSheet, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { Field } from '../auth-form';
import { cardClass } from '../shell';
import { useIngredients, useQuantityText } from './shared';

type ChangeType = StockChangeInput['type'];
type Open =
  | { type: 'edit'; ingredient: IngredientView | null }
  | { type: 'delete'; ingredient: IngredientView }
  | { type: ChangeType; ingredient: IngredientView };

const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl hover:bg-bg';

export function Ingredients() {
  const t = useTranslations('admin.stock');
  const quantityText = useQuantityText();
  const client = useQueryClient();
  const list = useIngredients();
  const [open, setOpen] = useState<Open | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const close = () => setOpen(null);
  const done = () => {
    close();
    void client.invalidateQueries({ queryKey: ['stock'] });
  };
  const remove = useMutation({
    mutationFn: (id: string) => authed('DELETE', `/admin/stock/ingredients/${id}`),
    onSuccess: done,
  });

  if (!list.data) return list.error ? <ErrorText error={list.error} /> : <Skeleton />;
  const low = list.data.filter((i) => i.isLow);
  const shown = lowOnly ? low : list.data;
  const value = list.data.reduce(
    (sum, i) => sum + stockCost(Math.max(0, i.quantity), i.costPer1000),
    0,
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto">
          {t('value')}: <span className="font-bold tabular-nums">{formatMoney(value)}</span>
        </p>
        {(low.length > 0 || lowOnly) && (
          <Button
            variant={lowOnly ? 'primary' : 'secondary'}
            aria-pressed={lowOnly}
            onClick={() => setLowOnly(!lowOnly)}
          >
            <AlertTriangle size={18} aria-hidden /> {t('lowOnly', { count: low.length })}
          </Button>
        )}
        <Button onClick={() => setOpen({ type: 'edit', ingredient: null })}>
          <Plus size={18} aria-hidden /> {t('add')}
        </Button>
      </div>
      {list.data.length === 0 && (
        <Notice icon={<Package size={48} />} title={t('empty')}>
          {t('emptyText')}
        </Notice>
      )}
      {shown.length > 0 && (
        <ul className={`divide-y divide-line ${cardClass}`}>
          {shown.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:flex-nowrap"
            >
              <div className="min-w-0 flex-1 basis-40">
                <h2 className="font-semibold break-words">{i.name}</h2>
                <p className="text-sm text-muted">
                  {i.costPer1000 > 0
                    ? `${priceText(i)} / ${t(`unit.${largeUnit(i.unit).unit}`)}`
                    : t('noPrice')}
                </p>
              </div>
              <div className="text-right lg:w-36">
                <p className={`text-lg font-bold tabular-nums ${i.isLow ? 'text-danger' : ''}`}>
                  {quantityText(i.quantity, i.unit)}
                </p>
                {i.isLow && (
                  <p className="text-sm font-semibold text-danger">
                    {t(i.quantity <= 0 ? 'out' : 'low')}
                  </p>
                )}
              </div>
              <div className="flex w-full flex-wrap gap-2 lg:w-auto">
                <Button onClick={() => setOpen({ type: 'purchase', ingredient: i })}>
                  {t('change.purchase')}
                </Button>
                {(['count', 'waste'] as const).map((type) => (
                  <Button
                    key={type}
                    variant="secondary"
                    onClick={() => setOpen({ type, ingredient: i })}
                  >
                    {t(`change.${type}`)}
                  </Button>
                ))}
                <span className="ml-auto flex">
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`${t('edit')}: ${i.name}`}
                    onClick={() => setOpen({ type: 'edit', ingredient: i })}
                  >
                    <Pencil size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`${iconButton} text-danger`}
                    aria-label={`${t('delete')}: ${i.name}`}
                    onClick={() => {
                      remove.reset();
                      setOpen({ type: 'delete', ingredient: i });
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
      {open?.type === 'edit' && (
        <IngredientSheet ingredient={open.ingredient} onDone={done} onClose={close} />
      )}
      {open?.type === 'delete' && (
        <ConfirmSheet
          title={t('delete')}
          text={t('deleteText', { name: open.ingredient.name })}
          confirmLabel={t('confirmDelete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(open.ingredient.id)}
          onClose={close}
        />
      )}
      {(open?.type === 'purchase' || open?.type === 'count' || open?.type === 'waste') && (
        <ChangeSheet type={open.type} ingredient={open.ingredient} onDone={done} onClose={close} />
      )}
    </>
  );
}

/** The price of a kilogram, a litre or one piece. */
const priceText = ({ costPer1000, unit }: IngredientView) =>
  formatMoney(largeUnit(unit).factor === 1 ? Math.round(costPer1000 / 1000) : costPer1000);

function IngredientSheet({
  ingredient,
  onDone,
  onClose,
}: {
  ingredient: IngredientView | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const [name, setName] = useState(ingredient?.name ?? '');
  const [unit, setUnit] = useState<StockUnit>(ingredient?.unit ?? 'g');
  const [low, setLow] = useState(
    ingredient?.lowStockAt == null
      ? ''
      : quantityInput(ingredient.lowStockAt, largeUnit(ingredient.unit).factor),
  );
  const large = largeUnit(unit);
  const lowStockAt = low.trim() === '' ? null : parseQuantity(low, large.factor);
  const badLow = low.trim() !== '' && (lowStockAt === null || lowStockAt < 0);
  const save = useMutation({
    mutationFn: (input: IngredientInput) =>
      ingredient
        ? authed('PUT', `/admin/stock/ingredients/${ingredient.id}`, input)
        : authed('POST', '/admin/stock/ingredients', input),
    onSuccess: onDone,
  });
  const title = t(ingredient ? 'edit' : 'add');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate({ name: name.trim(), unit, lowStockAt });
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <Field
          label={t('name')}
          value={name}
          maxLength={100}
          autoFocus
          placeholder={t('namePlaceholder')}
          onChange={(e) => setName(e.target.value)}
        />
        {ingredient ? null : (
          <label className="grid gap-2 font-semibold">
            {t('measure')}
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as StockUnit)}
              className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
            >
              {STOCK_UNITS.map((u) => (
                <option key={u} value={u}>
                  {t(`measureOf.${u}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-1">
          <Field
            label={t('lowStockAt', { unit: t(`unit.${large.unit}`) })}
            value={low}
            required={false}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={badLow}
            onChange={(e) => setLow(e.target.value)}
          />
          <p className="text-sm text-muted">{t('lowStockHint')}</p>
        </div>
        <ErrorText error={save.error} />
        <Buttons
          disabled={save.isPending || badLow || name.trim() === ''}
          label={common('save')}
          onClose={onClose}
        />
      </form>
    </Sheet>
  );
}

function ChangeSheet({
  type,
  ingredient,
  onDone,
  onClose,
}: {
  type: ChangeType;
  ingredient: IngredientView;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const quantityText = useQuantityText();
  const large = largeUnit(ingredient.unit);
  const [text, setText] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const quantity = parseQuantity(text, large.factor);
  const cost = parseMoney(price);
  const valid =
    quantity !== null &&
    quantity >= (type === 'count' ? 0 : 1) &&
    (type !== 'purchase' || cost !== null);
  const save = useMutation({
    mutationFn: (input: StockChangeInput) =>
      authed('POST', `/admin/stock/ingredients/${ingredient.id}/movements`, input),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || quantity === null) return;
    const words = note.trim();
    if (type === 'purchase') {
      save.mutate({ type, quantity, cost: cost ?? 0, ...(words ? { note: words } : {}) });
    } else if (type === 'waste') save.mutate({ type, quantity, note: words });
    else save.mutate({ type, quantity, ...(words ? { note: words } : {}) });
  };
  const title = `${t(`change.${type}`)}: ${ingredient.name}`;
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="grid gap-4 p-5" onSubmit={submit}>
        <h2 className="text-xl font-bold break-words">{title}</h2>
        <p className="text-muted">
          {t('now')}: {quantityText(ingredient.quantity, ingredient.unit)}
        </p>
        <Field
          label={t(`amount.${type}`, { unit: t(`unit.${large.unit}`) })}
          value={text}
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          aria-invalid={text !== '' && quantity === null}
          onChange={(e) => setText(e.target.value)}
          className="text-xl font-semibold tabular-nums"
        />
        {type === 'purchase' && (
          <Field
            label={t('paid')}
            value={price}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={price !== '' && cost === null}
            onChange={(e) => setPrice(e.target.value)}
            className="text-xl font-semibold tabular-nums"
          />
        )}
        {type === 'count' && quantity !== null && (
          <p className="font-semibold">
            {t('difference')}: {quantityText(quantity - ingredient.quantity, ingredient.unit)}
          </p>
        )}
        <Field
          label={t(type === 'waste' ? 'reason' : 'note')}
          value={note}
          required={type === 'waste'}
          minLength={3}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText error={save.error} />
        <Buttons disabled={save.isPending || !valid} label={common('save')} onClose={onClose} />
      </form>
    </Sheet>
  );
}

export function Buttons({
  label,
  disabled,
  onClose,
}: {
  label: string;
  disabled: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('admin');
  return (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" onClick={onClose}>
        {t('back')}
      </Button>
      <Button type="submit" className="flex-1" disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}
