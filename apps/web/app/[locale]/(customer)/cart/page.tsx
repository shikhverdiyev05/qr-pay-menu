'use client';

import {
  calculateTotals,
  formatMoney,
  lineTotal,
  pickText,
  type MenuView,
  type OrderView,
  type TableSessionView,
} from '@qrpay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { BackHeader } from '@/components/customer/back-header';
import { useMenu } from '@/components/customer/hooks';
import { Quantity } from '@/components/customer/quantity';
import { CustomerShell } from '@/components/customer/shell';
import { Button, ErrorText, Notice, Skeleton } from '@/components/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { useCart, type CartLine } from '@/stores/cart';

export default function CartPage() {
  return <CustomerShell>{(session) => <Cart session={session} />}</CustomerShell>;
}

/** Joins a cart line with the current menu. Null when the item or an option is gone. */
function resolve(line: CartLine, menu: MenuView) {
  const item = menu.categories.flatMap((c) => c.items).find((i) => i.id === line.menuItemId);
  const options = item?.modifierGroups
    .flatMap((g) => g.options)
    .filter((o) => line.optionIds.includes(o.id) && o.isAvailable);
  if (!item?.inStock || options?.length !== line.optionIds.length) return null;
  const modifierPrices = options.map((o) => o.price);
  return {
    item,
    options,
    price: { unitPrice: item.price, modifierPrices, quantity: line.quantity },
  };
}

function Cart({ session }: { session: TableSessionView }) {
  const t = useTranslations('customer');
  const payment = useTranslations('payment');
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const cart = useCart();
  const menu = useMenu(session.venue.slug);
  // A saved choice counts only while the venue still offers it.
  const paymentType = session.venue.paymentTypes.find((type) => type === cart.paymentType);

  const send = useMutation({
    mutationFn: () =>
      api.post<OrderView>('/public/orders', {
        clientRequestId: cart.requestId,
        paymentType,
        note: cart.note.trim() || undefined,
        items: cart.lines.map(({ menuItemId, optionIds, quantity, note }) => ({
          menuItemId,
          optionIds,
          quantity,
          note: note || undefined,
        })),
      }),
    onSuccess: (order) => {
      void client.invalidateQueries({ queryKey: ['orders'] });
      router.replace(`/orders/${order.id}`);
      cart.clear();
    },
    // The menu may have changed since it was loaded.
    onError: () => void menu.refetch(),
  });

  if (cart.lines.length === 0) {
    if (send.isSuccess) return <Skeleton />;
    return (
      <Notice
        icon={<ShoppingBag size={48} />}
        title={t('emptyCart')}
        action={
          <Link href="/menu" className="font-semibold underline">
            {t('toMenu')}
          </Link>
        }
      />
    );
  }
  if (!menu.data) return menu.error ? <Notice title={t('menuFailed')} /> : <Skeleton />;

  const menuData = menu.data;
  const lines = cart.lines.map((line) => ({ line, found: resolve(line, menuData) }));
  const allAvailable = lines.every((l) => l.found);
  const totals = calculateTotals(
    lines.flatMap((l) => (l.found ? [l.found.price] : [])),
    session.venue.serviceFeeBps,
  );

  return (
    <>
      <BackHeader title={t('cart')} detail={session.table.name} />
      <main className="grid gap-5 px-4 pb-8">
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {lines.map(({ line, found }) => (
            <li key={line.key} className="flex items-center justify-between gap-3 p-4">
              {found ? (
                <>
                  <div className="min-w-0">
                    <p className="font-medium">{pickText(found.item.name, locale)}</p>
                    {found.options.length > 0 && (
                      <p className="text-sm text-muted">
                        {found.options.map((o) => pickText(o.name, locale)).join(', ')}
                      </p>
                    )}
                    {line.note && <p className="text-sm break-words text-muted">“{line.note}”</p>}
                    <p className="mt-1 font-semibold tabular-nums">
                      {formatMoney(lineTotal(found.price))}
                    </p>
                  </div>
                  <Quantity
                    value={line.quantity}
                    min={0}
                    onChange={(q) => cart.setQuantity(line.key, q)}
                  />
                </>
              ) : (
                <>
                  <p className="font-medium text-danger">{t('unavailable')}</p>
                  <Button variant="secondary" onClick={() => cart.setQuantity(line.key, 0)}>
                    <Trash2 size={18} /> {t('remove')}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <label className="grid gap-2 font-semibold">
          {t('orderNote')}
          <textarea
            value={cart.note}
            onChange={(e) => cart.setNote(e.target.value)}
            maxLength={500}
            rows={2}
            className="rounded-xl border border-line bg-surface p-3 font-normal"
          />
        </label>
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-semibold">{t('paymentTitle')}</legend>
          {session.venue.paymentTypes.map((type) => (
            <label
              key={type}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2 has-checked:border-accent"
            >
              <input
                type="radio"
                name="payment"
                checked={type === paymentType}
                onChange={() => cart.setPaymentType(type)}
                className="size-5 accent-(--accent)"
              />
              <span>
                <span className="block font-medium">{payment(type)}</span>
                <span className="text-sm text-muted">{t(`paymentHint.${type}`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <dl className="grid grid-cols-2 gap-y-2 tabular-nums [&>dd]:text-right">
          <dt className="text-muted">{t('subtotal')}</dt>
          <dd>{formatMoney(totals.subtotal)}</dd>
          {session.venue.serviceFeeBps > 0 && (
            <>
              <dt className="text-muted">
                {t('serviceFee', { percent: session.venue.serviceFeeBps / 100 })}
              </dt>
              <dd>{formatMoney(totals.serviceFee)}</dd>
            </>
          )}
          <dt className="text-lg font-bold">{t('total')}</dt>
          <dd className="text-lg font-bold">{formatMoney(totals.total)}</dd>
        </dl>
        <ErrorText error={send.error} />
        <Button
          className="min-h-14"
          disabled={!allAvailable || !paymentType || send.isPending || !session.venue.isOpen}
          onClick={() => send.mutate()}
        >
          {send.isPending
            ? t('sending')
            : paymentType === 'online'
              ? t('toPayment')
              : paymentType
                ? t('sendOrder')
                : t('choosePayment')}
        </Button>
        <p className="text-center text-sm text-muted">
          {t('legalNote')}{' '}
          <Link href="/legal/terms" className="underline">
            {t('readTerms')}
          </Link>
        </p>
      </main>
    </>
  );
}
