'use client';

import {
  formatMoney,
  pickText,
  type MenuItemView,
  type MenuView,
  type TableSessionView,
} from '@qrpay/shared';
import { Coffee, Plus, ReceiptText, Search, ShoppingBag } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useMenu } from '@/components/customer/hooks';
import { ItemSheet } from '@/components/customer/item-sheet';
import { CustomerShell } from '@/components/customer/shell';
import { LanguageSwitch } from '@/components/language-switch';
import { Reveal } from '@/components/reveal';
import { ScrollRow } from '@/components/scroll-row';
import { ThemeSwitch } from '@/components/theme-switch';
import { LegalLinks } from '@/components/legal-links';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { useActiveSection } from '@/lib/motion';
import { useCart } from '@/stores/cart';

export default function MenuPage() {
  return <CustomerShell wide>{(session) => <Menu session={session} />}</CustomerShell>;
}

function Menu({ session }: { session: TableSessionView }) {
  const t = useTranslations('customer');
  const locale = useLocale();
  const errorText = useErrorText();
  const { data, error, refetch } = useMenu(session.venue.slug);
  const [search, setSearch] = useState('');
  const [item, setItem] = useState<MenuItemView | null>(null);
  const count = useCart((s) => s.lines.reduce((sum, l) => sum + l.quantity, 0));

  const lower = (text: string) => text.toLocaleLowerCase(locale);
  const term = lower(search.trim());
  const matching = (items: MenuItemView[]) =>
    items.filter((i) => lower(pickText(i.name, locale)).includes(term));
  const categories = (data?.categories ?? [])
    .map((c) => ({
      ...c,
      items: matching(c.items),
      subcategories: c.subcategories
        .map((sub) => ({ ...sub, items: matching(sub.items) }))
        .filter((sub) => sub.items.length > 0),
    }))
    .filter((c) => c.items.length > 0 || c.subcategories.length > 0);

  return (
    <>
      {/* Leaves with the page: on a phone the dishes need the room, and the categories stay. */}
      <header className="border-b border-line bg-header">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3">
          {session.venue.logoUrl ? (
            <img
              src={session.venue.logoUrl}
              alt=""
              className="size-12 rounded-xl bg-surface object-contain"
            />
          ) : (
            <span className="grid size-12 place-items-center rounded-xl bg-line text-ink">
              <Coffee size={24} aria-hidden />
            </span>
          )}
          <div className="mr-auto min-w-0">
            <h1 className="truncate text-lg font-bold">{session.venue.name}</h1>
            <p className="text-sm text-muted">{session.table.name}</p>
          </div>
          <LanguageSwitch />
          <ThemeSwitch />
          <Link
            href="/orders"
            aria-label={t('myOrders')}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface hover:border-ink"
          >
            <ReceiptText size={20} />
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-5">
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-ink">
          <Search size={18} className="text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            aria-label={t('search')}
            className="w-full bg-transparent outline-none placeholder:text-muted"
          />
        </label>
      </div>
      {!data && !error && <Skeleton />}
      {!data && error && (
        <Notice
          title={errorText(error)}
          action={<Button onClick={() => void refetch()}>{t('retry')}</Button>}
        />
      )}
      {data && categories.length > 0 && <Chips categories={categories} />}
      {data && categories.length === 0 && (
        <Notice title={term ? t('nothingFound') : t('emptyMenu')} />
      )}
      <main className="mx-auto grid max-w-6xl gap-10 px-4 pt-4 pb-10">
        {categories.map((category) => (
          <section key={category.id} id={`c-${category.id}`} className="scroll-mt-20">
            <h2 className="mb-4 text-2xl font-bold">{pickText(category.name, locale)}</h2>
            {category.items.length > 0 && (
              <ItemGrid items={category.items} tag={null} onPick={setItem} />
            )}
            {category.subcategories.map((sub) => {
              const name = pickText(sub.name, locale);
              return (
                <div key={sub.id} className="mt-6 first:mt-0">
                  <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
                    <span aria-hidden className="h-5 w-1 rounded-full bg-brand" />
                    {name}
                  </h3>
                  <ItemGrid items={sub.items} tag={name} onPick={setItem} />
                </div>
              );
            })}
          </section>
        ))}
      </main>
      {count > 0 && (
        <div className="notice-pop sticky bottom-0 z-10 mx-auto max-w-2xl p-4">
          <Link
            // A new key plays the little jump again whenever something is added.
            key={count}
            href="/cart"
            className="bump flex min-h-14 items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-on-accent shadow-lg shadow-ink/25"
          >
            <ShoppingBag size={20} /> {t('openCart', { count })}
          </Link>
        </div>
      )}
      <LegalLinks />
      {item && <ItemSheet item={item} onClose={() => setItem(null)} />}
    </>
  );
}

/** Two cards a row on a phone, more on wider screens. */
function ItemGrid({
  items,
  tag,
  onPick,
}: {
  items: MenuItemView[];
  tag: string | null;
  onPick: (item: MenuItemView) => void;
}) {
  const t = useTranslations('customer');
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {items.map((i, index) => (
        <Reveal as="li" key={i.id} delay={(index % 4) * 60}>
          <button
            type="button"
            onClick={() => onPick(i)}
            disabled={!i.inStock}
            className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition duration-200 hover:shadow-lg hover:shadow-ink/10 active:scale-[0.98] disabled:opacity-55"
          >
            <span className="relative block aspect-[4/3] w-full overflow-hidden bg-header">
              {i.imageUrl ? (
                <img
                  src={i.imageUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <Coffee size={32} className="absolute inset-0 m-auto text-line" aria-hidden />
              )}
              {tag && (
                <span
                  aria-hidden
                  className="absolute top-2 left-2 max-w-[85%] truncate rounded-md border border-line bg-surface/95 px-2 py-0.5 text-xs font-medium text-brand"
                >
                  {tag}
                </span>
              )}
            </span>
            <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
              <span className="font-bold sm:text-lg">{pickText(i.name, locale)}</span>
              {i.description && (
                <span className="line-clamp-2 text-sm text-muted">
                  {pickText(i.description, locale)}
                </span>
              )}
              <span className="mt-auto flex items-center justify-between gap-2 pt-2">
                <span className="font-bold tabular-nums">
                  {i.inStock ? formatMoney(i.price) : t('soldOut')}
                </span>
                {i.inStock && (
                  <span
                    aria-hidden
                    className="grid size-8 place-items-center rounded-md bg-accent text-on-accent"
                  >
                    <Plus size={18} />
                  </span>
                )}
              </span>
            </span>
          </button>
        </Reveal>
      ))}
    </ul>
  );
}

/** Category buttons like the coffee house site, following the section in view. */
function Chips({ categories }: { categories: MenuView['categories'] }) {
  const t = useTranslations('customer');
  const locale = useLocale();
  const [active, pick] = useActiveSection(
    categories.map((c) => `c-${c.id}`),
    120,
  );
  return (
    <nav
      aria-label={t('categories')}
      className="sticky top-0 z-10 mt-3 border-b border-line bg-bg/95 backdrop-blur"
    >
      <div className="mx-auto max-w-6xl">
        <ScrollRow active={active} className="gap-2 px-4 py-3">
          {categories.map((c) => {
            const isActive = active === `c-${c.id}`;
            return (
              <a
                key={c.id}
                href={`#c-${c.id}`}
                aria-current={isActive ? 'true' : undefined}
                data-active={isActive}
                onClick={() => pick(`c-${c.id}`)}
                className={`grid min-h-11 shrink-0 place-items-center rounded-xl border px-4 text-sm font-semibold transition-colors duration-300 ${
                  isActive
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-line bg-surface text-ink hover:border-ink'
                }`}
              >
                {pickText(c.name, locale)}
              </a>
            );
          })}
        </ScrollRow>
      </div>
    </nav>
  );
}
