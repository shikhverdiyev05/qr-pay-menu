'use client';

import {
  MAX_ITEM_QUANTITY,
  bonusLimit,
  calculateTotals,
  discountAmount,
  formatMoney,
  hasPermission,
  lineTotal,
  menuItemsOf,
  moneyInput,
  pickText,
  shortOrderNumber,
  type DiscountInput,
  type MenuItemView,
  type OrderView,
  type PosCatalogView,
  type PosOrderInput,
} from '@qrpay/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Banknote, CreditCard, Gift, Percent, Printer, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { ItemSheet } from '@/components/customer/item-sheet';
import { Quantity } from '@/components/customer/quantity';
import { Button, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { useRouter } from '@/i18n/navigation';
import { authed } from '@/lib/api';
import { lineKey, uuid, type CartLine } from '@/stores/cart';
import { CustomerSheet, type GuestChoice } from '../loyalty/customer-sheet';
import { useLoyalty } from '../loyalty/use-loyalty';
import { cardClass, useUser } from '../shell';
import { DiscountSheet } from './discount-sheet';
import { MoneyField, useMoney } from './money-field';
import { SplitSheet } from './split-sheet';

type Payment = PosOrderInput['payment'];
interface Ticket {
  /** Changes with the ticket, so sending the same one again cannot sell it twice. */
  requestId: string;
  tableId: string;
  lines: CartLine[];
  note: string;
  discount: DiscountInput | null;
  guest: GuestChoice | null;
}
const emptyTicket = (): Ticket => ({
  requestId: uuid(),
  tableId: '',
  lines: [],
  note: '',
  discount: null,
  guest: null,
});

export function Sale({ onSold }: { onSold: () => void }) {
  const catalog = useQuery({
    queryKey: ['pos-catalog'],
    queryFn: () => authed<PosCatalogView>('GET', '/admin/pos/catalog'),
    refetchInterval: 60_000,
  });
  if (!catalog.data) return catalog.error ? <ErrorText error={catalog.error} /> : <Skeleton />;
  return <Till catalog={catalog.data} onSold={onSold} />;
}

function Till({ catalog, onSold }: { catalog: PosCatalogView; onSold: () => void }) {
  const t = useTranslations('admin.pos');
  const common = useTranslations('admin');
  const loyalty = useTranslations('admin.loyalty');
  const errors = useTranslations('errors');
  const locale = useLocale();
  const router = useRouter();
  const [ticket, setTicket] = useState(emptyTicket);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState<MenuItemView | null>(null);
  const user = useUser();
  const [paying, setPaying] = useState<NonNullable<Payment>['method'] | null>(null);
  const [discounting, setDiscounting] = useState(false);
  const [choosingGuest, setChoosingGuest] = useState(false);
  const rules = useLoyalty().data;
  const [sold, setSold] = useState<{ order: OrderView; change: number } | null>(null);

  const change = (part: Partial<Ticket>) =>
    setTicket((old) => ({ ...old, ...part, requestId: uuid() }));
  const add = (line: Omit<CartLine, 'key'>) =>
    setTicket((old) => {
      const key = lineKey(line);
      const same = old.lines.find((l) => l.key === key);
      const quantity = Math.min((same?.quantity ?? 0) + line.quantity, MAX_ITEM_QUANTITY);
      return {
        ...old,
        requestId: uuid(),
        lines: same
          ? old.lines.map((l) => (l.key === key ? { ...l, quantity } : l))
          : [...old.lines, { ...line, key }],
      };
    });

  const items = menuItemsOf(catalog.menu);
  const byId = new Map(items.map((i) => [i.id, i]));
  const section = catalog.menu.categories.find((c) => c.id === category);
  const wanted = search.trim().toLocaleLowerCase(locale);
  const shown = (
    section ? [...section.items, ...section.subcategories.flatMap((s) => s.items)] : items
  ).filter((i) => pickText(i.name, locale).toLocaleLowerCase(locale).includes(wanted));

  // Only for the screen: the server prices the sale itself.
  const lines = ticket.lines.flatMap((line) => {
    const item = byId.get(line.menuItemId);
    if (!item) return [];
    const options = item.modifierGroups
      .flatMap((g) => g.options)
      .filter((o) => line.optionIds.includes(o.id));
    const priced = {
      unitPrice: item.price,
      modifierPrices: options.map((o) => o.price),
      quantity: line.quantity,
    };
    return [{ line, item, options, priced }];
  });
  const priced = lines.map((l) => l.priced);
  const { subtotal } = calculateTotals(priced, 0);
  const wantedDiscount = ticket.discount ? discountAmount(subtotal, ticket.discount) : 0;
  // Items were removed after the discount was given, and it no longer fits.
  const discountTooLarge = wantedDiscount > 0 && wantedDiscount >= subtotal;
  const discount = discountTooLarge ? 0 : wantedDiscount;
  const guest = rules?.isActive ? ticket.guest : null;
  // The ticket may have become smaller since the bonus was chosen.
  const bonus =
    guest && rules
      ? Math.min(
          guest.bonus,
          bonusLimit(subtotal - discount, rules.maxSharePercent, guest.customer.balance),
        )
      : 0;
  const totals = calculateTotals(
    priced,
    ticket.tableId ? catalog.serviceFeeBps : 0,
    discount + bonus,
  );
  const blocked = lines.length === 0 || discountTooLarge;

  const sell = useMutation({
    mutationFn: (payment: Payment) =>
      authed<OrderView>('POST', '/admin/pos/orders', {
        clientRequestId: ticket.requestId,
        tableId: ticket.tableId || null,
        items: lines.map(({ line }) => ({
          menuItemId: line.menuItemId,
          quantity: line.quantity,
          optionIds: line.optionIds,
          ...(line.note ? { note: line.note } : {}),
        })),
        ...(ticket.note.trim() ? { note: ticket.note.trim() } : {}),
        payment,
        discount: ticket.discount,
        customer: guest && { id: guest.customer.id, bonus },
      }),
    onSuccess: (order, payment) => {
      setPaying(null);
      setTicket(emptyTicket());
      setSold({
        order,
        change:
          payment?.method === 'cash' && payment.cashReceived
            ? Math.max(0, payment.cashReceived - order.total)
            : 0,
      });
      onSold();
    },
  });

  const chip = (active: boolean) =>
    `min-h-10 shrink-0 rounded-xl border px-3 text-sm font-semibold ${
      active ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface hover:border-ink'
    }`;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label={t('all')} className="grid min-w-0 gap-3">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3">
          <Search size={18} aria-hidden className="text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            aria-label={t('search')}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {[{ id: '', label: t('all') }]
            .concat(
              catalog.menu.categories.map((c) => ({ id: c.id, label: pickText(c.name, locale) })),
            )
            .map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={chip(category === c.id)}
              >
                {c.label}
              </button>
            ))}
        </div>
        {shown.length === 0 && <p className="py-10 text-center text-muted">{t('nothing')}</p>}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={!item.inStock}
                onClick={() =>
                  item.modifierGroups.length > 0
                    ? setChoosing(item)
                    : add({ menuItemId: item.id, optionIds: [], quantity: 1, note: '' })
                }
                className="flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-2xl border border-line bg-surface p-3 text-left hover:border-ink disabled:opacity-45"
              >
                <span className="font-semibold break-words">{pickText(item.name, locale)}</span>
                <span className="text-sm font-semibold text-brand tabular-nums">
                  {item.inStock ? formatMoney(item.price) : t('soldOut')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label={t('ticket')}
        className={`grid gap-4 p-4 lg:sticky lg:top-6 ${cardClass}`}
      >
        <label className="grid gap-2 font-semibold">
          {t('where')}
          <select
            value={ticket.tableId}
            onChange={(e) => change({ tableId: e.target.value })}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
          >
            <option value="">{common('takeaway')}</option>
            {catalog.tables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.zone ? `${table.name} · ${table.zone}` : table.name}
              </option>
            ))}
          </select>
        </label>
        {lines.length === 0 ? (
          <p className="py-6 text-center text-muted">{t('empty')}</p>
        ) : (
          <ul className="grid max-h-[40dvh] gap-3 overflow-y-auto">
            {lines.map(({ line, item, options, priced }) => (
              <li key={line.key} className="grid gap-2 border-b border-line pb-3 last:border-0">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">
                    <span className="font-semibold">{pickText(item.name, locale)}</span>
                    {options.length > 0 && (
                      <span className="block text-sm text-muted">
                        {options.map((o) => pickText(o.name, locale)).join(', ')}
                      </span>
                    )}
                    {line.note && <span className="block text-sm">“{line.note}”</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatMoney(lineTotal(priced))}</span>
                </div>
                <div className="flex items-center justify-between">
                  <Quantity
                    value={line.quantity}
                    min={1}
                    onChange={(quantity) =>
                      change({
                        lines: ticket.lines.map((l) =>
                          l.key === line.key ? { ...l, quantity } : l,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label={`${t('remove')}: ${pickText(item.name, locale)}`}
                    onClick={() =>
                      change({ lines: ticket.lines.filter((l) => l.key !== line.key) })
                    }
                    className="min-h-11 px-2 text-sm font-semibold text-danger"
                  >
                    {t('remove')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <input
          value={ticket.note}
          maxLength={500}
          onChange={(e) => change({ note: e.target.value })}
          placeholder={t('note')}
          aria-label={t('note')}
          className="min-h-11 rounded-xl border border-line bg-bg px-3"
        />
        <dl className="grid gap-1">
          {(totals.serviceFee > 0 || discount > 0 || bonus > 0) && (
            <Row label={t('subtotal')} value={formatMoney(totals.subtotal)} />
          )}
          {discount > 0 && <Row label={t('discount')} value={`−${formatMoney(discount)}`} />}
          {bonus > 0 && <Row label={loyalty('bonus')} value={`−${formatMoney(bonus)}`} />}
          {totals.serviceFee > 0 && (
            <Row label={t('serviceFee')} value={formatMoney(totals.serviceFee)} />
          )}
          <div className="flex justify-between text-xl font-bold">
            <dt>{t('total')}</dt>
            <dd className="tabular-nums">{formatMoney(totals.total)}</dd>
          </div>
        </dl>
        {hasPermission(user.role, 'order:discount') && lines.length > 0 && (
          <Button variant="secondary" onClick={() => setDiscounting(true)}>
            <Percent size={18} /> {t(ticket.discount ? 'discountChange' : 'discountAdd')}
          </Button>
        )}
        {rules?.isActive && lines.length > 0 && (
          <Button variant="secondary" onClick={() => setChoosingGuest(true)}>
            <Gift size={18} aria-hidden className="shrink-0" />
            <span className="min-w-0 truncate">{guest?.customer.name ?? loyalty('guestAdd')}</span>
          </Button>
        )}
        {discountTooLarge && (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors('DISCOUNT_TOO_LARGE')}
          </p>
        )}
        {!paying && <ErrorText error={sell.error} />}
        <div className="grid grid-cols-2 gap-2">
          {(['cash', 'pos'] as const).map((method) => (
            <Button
              key={method}
              disabled={blocked || sell.isPending}
              onClick={() => {
                sell.reset();
                setPaying(method);
              }}
            >
              {method === 'cash' ? <Banknote size={18} /> : <CreditCard size={18} />}
              {t(method === 'cash' ? 'payCash' : 'payCard')}
            </Button>
          ))}
          <Button
            variant="secondary"
            className="col-span-2"
            disabled={blocked || sell.isPending}
            onClick={() => {
              sell.reset();
              setPaying('split');
            }}
          >
            {t('split')}
          </Button>
          {ticket.tableId && (
            <Button
              variant="secondary"
              className="col-span-2"
              disabled={blocked || sell.isPending}
              onClick={() => sell.mutate(null)}
            >
              {t('payLater')}
            </Button>
          )}
        </div>
      </section>

      {choosing && <ItemSheet item={choosing} onAdd={add} onClose={() => setChoosing(null)} />}
      {paying === 'cash' && (
        <CashSheet
          total={totals.total}
          pending={sell.isPending}
          error={sell.error}
          onClose={() => setPaying(null)}
          onPay={(cashReceived) => sell.mutate({ method: 'cash', cashReceived })}
        />
      )}
      {discounting && (
        <DiscountSheet
          subtotal={subtotal}
          hasDiscount={ticket.discount !== null}
          onSave={(next) => {
            change({ discount: next });
            setDiscounting(false);
          }}
          onClose={() => setDiscounting(false)}
        />
      )}
      {choosingGuest && rules && (
        <CustomerSheet
          net={subtotal - discount}
          rules={rules}
          current={guest && { ...guest, bonus }}
          onSave={(next) => {
            change({ guest: next });
            setChoosingGuest(false);
          }}
          onClose={() => setChoosingGuest(false)}
        />
      )}
      {paying === 'split' && (
        <SplitSheet
          total={totals.total}
          pending={sell.isPending}
          error={sell.error}
          onClose={() => setPaying(null)}
          onPay={(cashAmount) => sell.mutate({ method: 'split', cashAmount })}
        />
      )}
      {paying === 'pos' && (
        <Sheet title={t('cardTitle')} onClose={() => setPaying(null)}>
          <div className="grid gap-4 p-5">
            <h2 className="text-xl font-bold">{t('cardTitle')}</h2>
            <p>{t('cardText', { amount: formatMoney(totals.total) })}</p>
            <ErrorText error={sell.error} />
            <SheetButtons onClose={() => setPaying(null)}>
              <Button
                className="flex-1"
                disabled={sell.isPending}
                onClick={() => sell.mutate({ method: 'pos' })}
              >
                {t('cardDone')}
              </Button>
            </SheetButtons>
          </div>
        </Sheet>
      )}
      {sold && (
        <Sheet title={t('done')} onClose={() => setSold(null)}>
          <div className="grid gap-4 p-5 text-center">
            <h2 className="text-xl font-bold">
              {t(sold.order.paymentStatus === 'paid' ? 'done' : 'sent')}
            </h2>
            <p className="text-muted">
              {t('number', { number: shortOrderNumber(sold.order.orderNumber) })} ·{' '}
              {formatMoney(sold.order.total)}
            </p>
            {sold.change > 0 && (
              <p>
                {t('change')}
                <span className="block text-4xl font-bold tabular-nums">
                  {formatMoney(sold.change)}
                </span>
              </p>
            )}
            {sold.order.loyalty && sold.order.loyalty.earned > 0 && (
              <p>
                {loyalty('earned')}: <b>{formatMoney(sold.order.loyalty.earned)}</b>
              </p>
            )}
            <Button
              variant="secondary"
              onClick={() => router.push(`/admin/pos/receipt/${sold.order.id}?print=1`)}
            >
              <Printer size={18} /> {t('printReceipt')}
            </Button>
            <Button autoFocus onClick={() => setSold(null)}>
              {t('newSale')}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between text-sm text-muted">
    <dt>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

function SheetButtons({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const t = useTranslations('admin');
  return (
    <div className="flex gap-2">
      <Button variant="secondary" className="flex-1" onClick={onClose}>
        {t('back')}
      </Button>
      {children}
    </div>
  );
}

/** Notes a guest is likely to hand over: the next multiples of 5, 10, 20, 50 and 100 AZN. */
function likelyCash(total: number): number[] {
  const rounded = [500, 1000, 2000, 5000, 10_000].map((n) => Math.ceil(total / n) * n);
  return [...new Set(rounded)].filter((n) => n > total).slice(0, 4);
}

function CashSheet({
  total,
  pending,
  error,
  onPay,
  onClose,
}: {
  total: number;
  pending: boolean;
  error: unknown;
  onPay: (received: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.pos');
  const cash = useMoney();
  const enough = cash.amount !== null && cash.amount >= total;
  return (
    <Sheet title={t('cashTitle')} onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (enough && cash.amount !== null) onPay(cash.amount);
        }}
      >
        <h2 className="flex justify-between gap-3 text-xl font-bold">
          {t('cashTitle')}
          <span className="tabular-nums">{formatMoney(total)}</span>
        </h2>
        <MoneyField label={t('received')} money={cash} autoFocus />
        <div className="flex flex-wrap gap-2">
          {[total, ...likelyCash(total)].map((amount) => (
            <Button
              key={amount}
              variant="secondary"
              onClick={() => cash.setText(moneyInput(amount))}
            >
              {amount === total ? t('exact') : formatMoney(amount)}
            </Button>
          ))}
        </div>
        <p aria-live="polite" className="flex items-baseline justify-between">
          <span className="font-semibold">{t('change')}</span>
          <span className="text-3xl font-bold tabular-nums">
            {enough && cash.amount !== null ? formatMoney(cash.amount - total) : '–'}
          </span>
        </p>
        <ErrorText error={error} />
        <SheetButtons onClose={onClose}>
          <Button type="submit" className="flex-1" disabled={!enough || pending}>
            {t('finish')}
          </Button>
        </SheetButtons>
      </form>
    </Sheet>
  );
}
