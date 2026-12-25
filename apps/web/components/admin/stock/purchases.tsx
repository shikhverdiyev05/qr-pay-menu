'use client';

import {
  MAX_PURCHASE_LINES,
  displayQuantity,
  formatMoney,
  largeUnit,
  moneyInput,
  parseMoney,
  parseQuantity,
  quantityInput,
  stockCost,
  type IngredientView,
  type Page,
  type PurchaseOrderInput,
  type PurchaseOrderView,
  type ReceivePurchaseInput,
  type SupplierView,
} from '@qrpay/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Copy, MessageCircle, Plus, Trash2, Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ConfirmSheet, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Field } from '../auth-form';
import { Pager } from '../pager';
import { MoneyField, useMoney } from '../pos/money-field';
import { cardClass } from '../shell';
import { Buttons } from './ingredients';
import { useIngredients, useQuantityText, useSuppliers } from './shared';

type Open =
  | { type: 'edit'; order: PurchaseOrderView | null }
  | { type: 'receive' | 'cancel'; order: PurchaseOrderView };

/** Orders waiting for the goods, and the closed ones. */
export function Purchases({ onAddSupplier }: { onAddSupplier: () => void }) {
  const t = useTranslations('admin.purchasing');
  const client = useQueryClient();
  const suppliers = useSuppliers();
  const ingredients = useIngredients();
  const [isOpen, setIsOpen] = useState(true);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open | null>(null);
  const list = useQuery({
    queryKey: ['stock', 'purchases', isOpen, page],
    queryFn: () =>
      authed<Page<PurchaseOrderView>>(
        'GET',
        `/admin/purchasing/orders?open=${String(isOpen)}&page=${page}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const close = () => setOpen(null);
  const done = () => {
    close();
    void client.invalidateQueries({ queryKey: ['stock'] });
  };
  const cancel = useMutation({
    mutationFn: (id: string) => authed('POST', `/admin/purchasing/orders/${id}/cancel`),
    onSuccess: done,
  });
  if (!suppliers.data || !ingredients.data) {
    const error = suppliers.error ?? ingredients.error;
    return error ? <ErrorText error={error} /> : <Skeleton />;
  }
  if (suppliers.data.length === 0) {
    return (
      <Notice
        icon={<Truck size={48} />}
        title={t('noSuppliers')}
        action={<Button onClick={onAddSupplier}>{t('toSuppliers')}</Button>}
      >
        {t('noSuppliersText')}
      </Notice>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {[true, false].map((value) => (
          <Button
            key={String(value)}
            variant={isOpen === value ? 'primary' : 'secondary'}
            aria-pressed={isOpen === value}
            onClick={() => {
              setIsOpen(value);
              setPage(1);
            }}
          >
            {t(value ? 'open' : 'closed')}
          </Button>
        ))}
        <Button className="ml-auto" onClick={() => setOpen({ type: 'edit', order: null })}>
          <Plus size={18} aria-hidden /> {t('newOrder')}
        </Button>
      </div>
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton rows={2} />}
      {list.data?.rows.length === 0 && (
        <p className={`p-5 text-muted ${cardClass}`}>{t(isOpen ? 'noOpen' : 'noClosed')}</p>
      )}
      <ul className="grid gap-3">
        {list.data?.rows.map((o) => (
          <OrderRow
            key={o.id}
            order={o}
            onOpen={(type) => {
              cancel.reset();
              setOpen({ type, order: o });
            }}
          />
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
      {open?.type === 'edit' && (
        <OrderSheet
          order={open.order}
          suppliers={suppliers.data}
          ingredients={ingredients.data}
          onDone={done}
          onClose={close}
        />
      )}
      {open?.type === 'receive' && (
        <ReceiveSheet
          order={open.order}
          ingredients={ingredients.data}
          onDone={done}
          onClose={close}
        />
      )}
      {open?.type === 'cancel' && (
        <ConfirmSheet
          title={t('cancel')}
          text={t('cancelText', { name: open.order.supplier })}
          confirmLabel={t('cancel')}
          pending={cancel.isPending}
          error={cancel.error}
          onConfirm={() => cancel.mutate(open.order.id)}
          onClose={close}
        />
      )}
    </>
  );
}

function OrderRow({
  order,
  onOpen,
}: {
  order: PurchaseOrderView;
  onOpen: (type: 'edit' | 'receive' | 'cancel') => void;
}) {
  const t = useTranslations('admin.purchasing');
  const dates = useDates();
  const quantityText = useQuantityText();
  const [copied, setCopied] = useState(false);
  const text = [
    t('message'),
    ...order.lines.map((l) => `• ${l.name}: ${quantityText(l.quantity, l.unit)}`),
    ...(order.note ? [order.note] : []),
  ].join('\n');
  const digits = order.phone?.replace(/\D/g, '').replace(/^0(\d{9})$/, '994$1');
  const isOpen = order.status === 'ordered';
  return (
    <li className={`grid gap-3 p-4 ${cardClass}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold break-words">{order.supplier}</h2>
        <p className="font-bold tabular-nums">
          {order.status === 'received' ? formatMoney(order.total) : t(`status.${order.status}`)}
        </p>
      </div>
      <p className="text-sm break-words text-muted">
        {[
          t('orderedAt', { date: dates.dateTime(order.createdAt) }),
          order.by,
          order.closedAt && `${t(`status.${order.status}`)}: ${dates.dateTime(order.closedAt)}`,
          order.closedBy,
          order.note,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {order.lines.map((l) => (
          <li key={l.ingredientId} className="flex justify-between gap-4 py-2">
            <span className="min-w-0 break-words">{l.name}</span>
            <span className="shrink-0 text-right tabular-nums">
              {quantityText(l.received ?? l.quantity, l.unit)}
              {l.cost !== null && ` · ${formatMoney(l.cost)}`}
              {l.received !== null && l.received !== l.quantity && (
                <span className="block text-sm text-muted">
                  {t('wasOrdered', { quantity: quantityText(l.quantity, l.unit) })}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {isOpen && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onOpen('receive')}>{t('receive')}</Button>
          <Button variant="secondary" onClick={() => onOpen('edit')}>
            {t('edit')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(text).then(() => setCopied(true));
            }}
          >
            {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
            {t(copied ? 'copied' : 'copy')}
          </Button>
          {digits && (
            <a
              href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 font-semibold hover:border-ink"
            >
              <MessageCircle size={18} aria-hidden /> WhatsApp
            </a>
          )}
          <Button variant="danger" className="ml-auto" onClick={() => onOpen('cancel')}>
            {t('cancel')}
          </Button>
        </div>
      )}
    </li>
  );
}

interface Line {
  ingredientId: string;
  text: string;
}

/** Enough to reach twice the warning amount; empty when there is no such amount. */
function suggested(i: IngredientView): string {
  if (!i.lowStockAt) return '';
  const { factor } = largeUnit(i.unit);
  const missing = i.lowStockAt * 2 - Math.max(0, i.quantity);
  return quantityInput(Math.ceil(missing / factor) * factor, factor);
}

function OrderSheet({
  order,
  suppliers,
  ingredients,
  onDone,
  onClose,
}: {
  order: PurchaseOrderView | null;
  suppliers: SupplierView[];
  ingredients: IngredientView[];
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.purchasing');
  const stock = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const quantityText = useQuantityText();
  const [supplierId, setSupplierId] = useState(
    order?.supplierId ?? (suppliers.length === 1 ? suppliers[0]!.id : ''),
  );
  const [lines, setLines] = useState<Line[]>(
    order
      ? order.lines.map((l) => ({
          ingredientId: l.ingredientId,
          text: quantityInput(l.quantity, largeUnit(l.unit).factor),
        }))
      : [{ ingredientId: '', text: '' }],
  );
  const [note, setNote] = useState(order?.note ?? '');
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const parsed = lines.map((l) => {
    const ingredient = byId.get(l.ingredientId);
    const quantity = ingredient ? parseQuantity(l.text, largeUnit(ingredient.unit).factor) : null;
    return { ingredient, quantity };
  });
  const valid = lines.length > 0 && parsed.every((p) => p.quantity !== null && p.quantity > 0);
  const estimate = parsed.reduce(
    (sum, { ingredient, quantity }) =>
      sum + (ingredient && quantity ? stockCost(quantity, ingredient.costPer1000) : 0),
    0,
  );
  // Those of this supplier, and those nobody has brought yet.
  const low = ingredients.filter(
    (i) =>
      i.isLow &&
      (i.supplierId === null || i.supplierId === supplierId) &&
      !lines.some((l) => l.ingredientId === i.id),
  );
  const change = (index: number, part: Partial<Line>) =>
    setLines(lines.map((l, i) => (i === index ? { ...l, ...part } : l)));
  const save = useMutation({
    mutationFn: (input: PurchaseOrderInput) =>
      order
        ? authed('PUT', `/admin/purchasing/orders/${order.id}`, input)
        : authed('POST', '/admin/purchasing/orders', input),
    onSuccess: onDone,
  });
  const title = t(order ? 'edit' : 'newOrder');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!valid) return;
          save.mutate({
            supplierId,
            lines: lines.map((l, i) => ({
              ingredientId: l.ingredientId,
              quantity: parsed[i]?.quantity ?? 0,
            })),
            note: note.trim() || null,
          });
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <label className="grid gap-2 font-semibold">
          {t('supplier')}
          <select
            required
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
          >
            <option value="" disabled>
              {stock('choose')}
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {supplierId && low.length > 0 && (
          <Button
            variant="secondary"
            onClick={() =>
              setLines(
                [
                  ...lines.filter((l) => l.ingredientId),
                  ...low.map((i) => ({ ingredientId: i.id, text: suggested(i) })),
                ].slice(0, MAX_PURCHASE_LINES),
              )
            }
          >
            <AlertTriangle size={18} aria-hidden /> {t('addLow', { count: low.length })}
          </Button>
        )}
        <fieldset className="grid gap-3">
          <legend className="mb-2 font-semibold">{t('lines')}</legend>
          {lines.map((line, index) => {
            const ingredient = parsed[index]?.ingredient;
            const unit = ingredient && stock(`unit.${largeUnit(ingredient.unit).unit}`);
            return (
              <div key={index} className="grid gap-1">
                <div className="flex items-center gap-2">
                  <select
                    required
                    aria-label={stock('ingredient')}
                    value={line.ingredientId}
                    onChange={(e) => change(index, { ingredientId: e.target.value })}
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3"
                  >
                    <option value="" disabled>
                      {stock('choose')}
                    </option>
                    {ingredients
                      .filter(
                        (i) =>
                          i.id === line.ingredientId || !lines.some((l) => l.ingredientId === i.id),
                      )
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                  </select>
                  <input
                    required
                    aria-label={stock('quantity')}
                    inputMode="decimal"
                    autoComplete="off"
                    value={line.text}
                    aria-invalid={line.text !== '' && !parsed[index]?.quantity}
                    onChange={(e) => change(index, { text: e.target.value })}
                    className="min-h-11 w-20 rounded-xl border border-line bg-bg px-3 text-right tabular-nums"
                  />
                  <span className="w-9 text-sm text-muted">{unit}</span>
                  <button
                    type="button"
                    aria-label={`${stock('removeLine')}: ${ingredient?.name ?? index + 1}`}
                    onClick={() => setLines(lines.filter((_, i) => i !== index))}
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-bg"
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                {ingredient && (
                  <p className="text-sm text-muted">
                    {stock('now')}: {quantityText(ingredient.quantity, ingredient.unit)}
                  </p>
                )}
              </div>
            );
          })}
          {lines.length < Math.min(MAX_PURCHASE_LINES, ingredients.length) && (
            <Button
              variant="secondary"
              onClick={() => setLines([...lines, { ingredientId: '', text: '' }])}
            >
              <Plus size={18} aria-hidden /> {stock('addLine')}
            </Button>
          )}
        </fieldset>
        {ingredients.length === 0 && <p className="text-muted">{t('needIngredients')}</p>}
        {estimate > 0 && (
          <p className="flex justify-between gap-3">
            {t('estimate')} <b className="tabular-nums">≈ {formatMoney(estimate)}</b>
          </p>
        )}
        <Field
          label={stock('note')}
          value={note}
          required={false}
          maxLength={200}
          placeholder={t('notePlaceholder')}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText error={save.error} />
        <Buttons disabled={save.isPending || !valid} label={common('save')} onClose={onClose} />
      </form>
    </Sheet>
  );
}

function ReceiveSheet({
  order,
  ingredients,
  onDone,
  onClose,
}: {
  order: PurchaseOrderView;
  ingredients: IngredientView[];
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.purchasing');
  const stock = useTranslations('admin.stock');
  const client = useQueryClient();
  const [lines, setLines] = useState(() =>
    order.lines.map((l) => {
      const price = ingredients.find((i) => i.id === l.ingredientId)?.costPer1000 ?? 0;
      return {
        text: quantityInput(l.quantity, largeUnit(l.unit).factor),
        // The last price is a start; the bill says the real one.
        cost: price > 0 ? moneyInput(stockCost(l.quantity, price)) : '',
      };
    }),
  );
  const paid = useMoney('');
  const parsed = order.lines.map((l, i) => {
    const quantity = parseQuantity(lines[i]?.text ?? '', largeUnit(l.unit).factor);
    const cost = quantity === 0 ? 0 : parseMoney(lines[i]?.cost ?? '');
    return { ingredientId: l.ingredientId, quantity, cost };
  });
  const total = parsed.reduce((sum, p) => sum + (p.cost ?? 0), 0);
  const paidNow = paid.text.trim() === '' ? 0 : paid.amount;
  const valid =
    paidNow !== null &&
    parsed.every((p) => p.quantity !== null && p.quantity >= 0 && p.cost !== null) &&
    parsed.some((p) => (p.quantity ?? 0) > 0);
  const change = (index: number, part: Partial<{ text: string; cost: string }>) =>
    setLines(lines.map((l, i) => (i === index ? { ...l, ...part } : l)));
  const save = useMutation({
    mutationFn: (input: ReceivePurchaseInput) =>
      authed('POST', `/admin/purchasing/orders/${order.id}/receive`, input),
    onSuccess: onDone,
    // Someone else changed or closed it: the list shows its real state.
    onError: () => void client.invalidateQueries({ queryKey: ['stock', 'purchases'] }),
  });
  const input = 'min-h-11 w-full rounded-xl border border-line bg-bg px-3 text-right tabular-nums';
  return (
    <Sheet title={t('receive')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!valid) return;
          save.mutate({
            lines: parsed.map((p) => ({ ...p, quantity: p.quantity ?? 0, cost: p.cost ?? 0 })),
            paid: paidNow,
          });
        }}
      >
        <h2 className="text-xl font-bold break-words">
          {t('receive')}: {order.supplier}
        </h2>
        <p className="text-sm text-muted">{t('receiveHint')}</p>
        {order.lines.map((l, i) => {
          const { unit } = displayQuantity(1000, l.unit);
          const none = parsed[i]?.quantity === 0;
          return (
            <fieldset key={l.ingredientId} className="grid gap-2">
              <legend className="mb-1 font-semibold break-words">{l.name}</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm">
                  {t('came', { unit: stock(`unit.${unit}`) })}
                  <input
                    required
                    inputMode="decimal"
                    autoComplete="off"
                    value={lines[i]?.text ?? ''}
                    aria-invalid={parsed[i]?.quantity === null}
                    onChange={(e) => change(i, { text: e.target.value })}
                    className={input}
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  {t('cost')}
                  <input
                    required={!none}
                    disabled={none}
                    inputMode="decimal"
                    autoComplete="off"
                    value={none ? '' : (lines[i]?.cost ?? '')}
                    aria-invalid={lines[i]?.cost !== '' && parsed[i]?.cost === null}
                    onChange={(e) => change(i, { cost: e.target.value })}
                    className={`${input} disabled:opacity-50`}
                  />
                </label>
              </div>
            </fieldset>
          );
        })}
        <p className="flex items-baseline justify-between border-t border-line pt-3 font-semibold">
          {t('total')}
          <span className="text-2xl font-bold tabular-nums">{formatMoney(total)}</span>
        </p>
        <MoneyField label={t('paidNow')} money={paid} required={false} />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={total === 0}
            onClick={() => paid.setText(moneyInput(total))}
          >
            {t('paidAll')}
          </Button>
          <p className="min-w-0 flex-1 basis-40 text-sm">
            {t(total - (paidNow ?? 0) < 0 ? 'becomesAdvance' : 'becomesDebt', {
              amount: formatMoney(Math.abs(total - (paidNow ?? 0))),
            })}
          </p>
        </div>
        <ErrorText error={save.error} />
        <Buttons
          disabled={save.isPending || !valid}
          label={t('receiveConfirm')}
          onClose={onClose}
        />
      </form>
    </Sheet>
  );
}
