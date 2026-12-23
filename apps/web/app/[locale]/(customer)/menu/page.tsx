'use client';

import {
  formatMoney,
  pickText,
  type MenuItemView,
  type MenuView,
  type TableSessionView,
} from '@qrpay/shared';
import { ReceiptText, Search, ShoppingBag } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useMenu } from '@/components/customer/hooks';
import { ItemSheet } from '@/components/customer/item-sheet';
import { CustomerShell } from '@/components/customer/shell';
import { LanguageSwitch } from '@/components/language-switch';
import { LegalLinks } from '@/components/legal-links';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { useCart } from '@/stores/cart';

export default function MenuPage() {
  return <CustomerShell>{(session) => <Menu session={session} />}</CustomerShell>;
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
      <header className="flex items-start justify-between gap-3 px-4 pt-5 pb-3">
        {session.venue.logoUrl && (
          <img src={session.venue.logoUrl} alt="" className="size-14 rounded-xl object-contain" />
        )}
        <div className="mr-auto">
          <h1 className="text-2xl font-bold">{session.venue.name}</h1>
          <p className="text-muted">{session.table.name}</p>
        </div>
        <div className="flex items-center gap-1">
          <LanguageSwitch />
          <Link
            href="/orders"
            aria-label={t('myOrders')}
            className="grid size-11 place-items-center rounded-xl"
          >
            <ReceiptText size={22} />
          </Link>
        </div>
      </header>
      <div className="px-4 pb-2">
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-ink">
          <Search size={18} className="text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            aria-label={t('search')}
            className="w-full bg-transparent outline-none"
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
      {data && categories.length > 0 && <Tabs categories={categories} />}
      {data && categories.length === 0 && (
        <Notice title={term ? t('nothingFound') : t('emptyMenu')} />
      )}
      <main className="grid gap-8 px-4 pt-4 pb-8">
        {categories.map((category) => (
          <section key={category.id} id={`c-${category.id}`} className="scroll-mt-16">
            <h2 className="mb-3 text-lg font-semibold">{pickText(category.name, locale)}</h2>
            {category.items.length > 0 && <ItemList items={category.items} onPick={setItem} />}
            {category.subcategories.map((sub) => (
              <div key={sub.id} className="mt-5">
                <h3 className="mb-2 font-semibold text-muted">{pickText(sub.name, locale)}</h3>
                <ItemList items={sub.items} onPick={setItem} />
              </div>
            ))}
          </section>
        ))}
      </main>
      {count > 0 && (
        <div className="sticky bottom-0 p-4">
          <Link
            href="/cart"
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-on-accent shadow-lg"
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

function ItemList({
  items,
  onPick,
}: {
  items: MenuItemView[];
  onPick: (item: MenuItemView) => void;
}) {
  const t = useTranslations('customer');
  const locale = useLocale();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => onPick(i)}
            disabled={!i.inStock}
            className="flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-bg disabled:opacity-50"
          >
            {i.imageUrl && (
              <img
                src={i.imageUrl}
                alt=""
                loading="lazy"
                className="size-16 shrink-0 rounded-xl object-cover"
              />
            )}
            <span className="mr-auto">
              <span className="block font-medium">{pickText(i.name, locale)}</span>
              {i.description && (
                <span className="line-clamp-2 text-sm text-muted">
                  {pickText(i.description, locale)}
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {i.inStock ? formatMoney(i.price) : t('soldOut')}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Tabs({ categories }: { categories: MenuView['categories'] }) {
  const t = useTranslations('customer');
  const locale = useLocale();
  const [active, setActive] = useState(categories[0]?.id);
  const ids = categories.map((c) => c.id).join();

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (visible) setActive(visible.target.id.slice(2));
      },
      { rootMargin: '-64px 0px -70% 0px' },
    );
    for (const id of ids.split(',')) {
      const section = document.getElementById(`c-${id}`);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [ids]);

  return (
    <nav
      aria-label={t('categories')}
      className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-bg px-4"
    >
      {categories.map((c) => (
        <a
          key={c.id}
          href={`#c-${c.id}`}
          aria-current={c.id === active ? 'true' : undefined}
          className={`grid min-h-12 shrink-0 place-items-center border-b-2 px-2 ${
            c.id === active ? 'border-accent font-semibold' : 'border-transparent text-muted'
          }`}
        >
          {pickText(c.name, locale)}
        </a>
      ))}
    </nav>
  );
}
