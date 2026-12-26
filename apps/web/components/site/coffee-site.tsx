'use client';

import {
  formatMoney,
  menuItemsOf,
  pickText,
  type MenuItemView,
  type MenuView,
  type PublicVenueView,
} from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Coffee,
  Croissant,
  AtSign,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Sofa,
  Wheat,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMenu } from '@/components/customer/hooks';
import { LanguageSwitch } from '@/components/language-switch';
import { Reveal } from '@/components/reveal';
import { ScrollRow } from '@/components/scroll-row';
import { ThemeSwitch } from '@/components/theme-switch';
import { Button, Skeleton } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { LEGAL_SLUGS } from '@/lib/legal/slugs';
import { motionAllowed, useActiveSection, useOnScroll } from '@/lib/motion';
import { Hero } from './hero';
import { groupHours } from './hours';
import { ReservationForm } from './reservation-form';

const SECTIONS = ['menu', 'about', 'reserve', 'visit'] as const;
const IDS = ['top', ...SECTIONS] as const;
const shell = 'mx-auto w-full max-w-6xl px-4 sm:px-6';

const useVenueInfo = (slug: string) =>
  useQuery({
    queryKey: ['site-venue', slug],
    queryFn: () => api.get<PublicVenueView>(`/public/venues/${slug}`),
    staleTime: 5 * 60_000,
  });

/** One from each category in turn, so the choice shows everything the place makes. */
function pickFavourites(menu: MenuView | undefined): MenuItemView[] {
  const rows = (menu?.categories ?? []).map((c) => {
    const items = [...c.items, ...c.subcategories.flatMap((s) => s.items)].filter(
      (i) => i.imageUrl && i.inStock,
    );
    // A latte makes the best first picture of a coffee house.
    const latte = items.findIndex((i) => /^latte$/i.test(i.name.en ?? ''));
    return latte > 0 ? [...items.splice(latte, 1), ...items] : items;
  });
  const longest = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: longest }, (_, n) => rows.flatMap((r) => r[n] ?? []))
    .flat()
    .slice(0, 10);
}

/** The venue's own public site: what it serves, its prices, where it is and when it is open. */
export function CoffeeSite({ slug, fallbackName }: { slug: string; fallbackName: string }) {
  const venue = useVenueInfo(slug);
  const menu = useMenu(slug);
  const name = venue.data?.name ?? fallbackName;
  const items = menu.data ? menuItemsOf(menu.data) : [];
  const pictured = items.filter((i) => i.imageUrl && i.inStock);
  const favourites = pickFavourites(menu.data);

  return (
    <div className="min-h-dvh">
      <SiteHeader name={name} logoUrl={venue.data?.logoUrl ?? null} />
      <main>
        <Hero name={name} items={favourites.slice(0, 4)} venue={venue.data} />
        <Band items={items} />
        <Features />
        <Popular items={favourites} loading={menu.isPending} />
        <MenuSection menu={menu.data} error={menu.isError} retry={() => void menu.refetch()} />
        <About
          name={name}
          text={venue.data?.about ?? null}
          imageUrl={pictured.at(5)?.imageUrl ?? pictured.at(0)?.imageUrl ?? null}
          detailUrl={favourites.at(-1)?.imageUrl ?? null}
          itemCount={items.length}
          categoryCount={menu.data?.categories.length ?? 0}
        />
        <Reserve slug={slug} venue={venue.data} />
        <Visit venue={venue.data} />
      </main>
      <SiteFooter name={name} venue={venue.data} />
    </div>
  );
}

function Logo({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  return (
    <a href="#top" className="flex min-h-11 min-w-0 items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-header text-ink ring-1 ring-line">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="size-full object-cover" />
        ) : (
          <Coffee size={20} aria-hidden />
        )}
      </span>
      <span className="truncate text-lg font-bold">{name}</span>
    </a>
  );
}

function SiteHeader({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const t = useTranslations('site.nav');
  const reserve = useTranslations('site');
  const [active, pick] = useActiveSection(IDS, 180);
  // Clear over the first picture, a solid bar once the page moves.
  const [isSolid, setSolid] = useState(false);
  useOnScroll(() => setSolid(scrollY > 48));

  const links = (
    <>
      {(['top', ...SECTIONS] as const).map((id) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? 'true' : undefined}
          data-active={active === id}
          onClick={() => pick(id)}
          className={`relative inline-flex min-h-11 shrink-0 items-center px-1 text-[15px] font-medium transition-colors ${isSolid ? 'text-ink hover:text-brand aria-[current]:text-brand' : 'text-white hover:text-[#e2b88c]'}`}
        >
          {t(id === 'top' ? 'home' : id)}
          <span
            aria-hidden
            className={`absolute inset-x-1 bottom-2 h-0.5 rounded-full transition-transform duration-300 ${isSolid ? 'bg-brand' : 'bg-[#e2b88c]'} ${active === id ? '' : 'scale-x-0'}`}
          />
        </a>
      ))}
    </>
  );

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300 ${isSolid ? 'border-line bg-header/90 shadow-sm shadow-ink/5 backdrop-blur' : 'on-dark border-transparent bg-origin-border bg-linear-to-b from-black/55 to-transparent text-white'}`}
    >
      <div className={`${shell} flex h-16 items-center justify-between gap-4`}>
        <Logo name={name} logoUrl={logoUrl} />
        <nav aria-label={t('label')} className="hidden items-center gap-6 md:flex">
          {links}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href="#reserve"
            className={`hidden min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 lg:inline-flex ${isSolid ? '' : 'invisible opacity-0'}`}
          >
            {reserve('heroReserve')}
          </a>
          <LanguageSwitch />
          <ThemeSwitch />
        </div>
      </div>
      {/* On phones the links come with the solid bar, so the first screen is all picture. */}
      <nav
        aria-label={t('label')}
        className={`overflow-hidden transition-[height,visibility] duration-300 md:hidden ${isSolid ? 'h-11' : 'invisible h-0'}`}
      >
        <ScrollRow active={active} className="gap-5 px-4">
          {links}
        </ScrollRow>
      </nav>
    </header>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-bold tracking-[0.2em] text-brand uppercase">{children}</p>;
}

function SectionHead({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <Reveal className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-3">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
        {text && <p className="text-lg text-muted">{text}</p>}
      </div>
      {action}
    </Reveal>
  );
}

/** What is on the menu, passing by as the page moves. It says nothing the menu does not. */
function Band({ items }: { items: MenuItemView[] }) {
  const locale = useLocale();
  const row = useRef<HTMLDivElement>(null);
  useOnScroll(() => {
    const top = row.current?.parentElement?.getBoundingClientRect().top;
    if (!row.current || top === undefined || !motionAllowed()) return;
    row.current.style.transform = `translateX(${(top - innerHeight) * 0.45}px)`;
  });
  if (items.length === 0) return null;
  return (
    <div
      aria-hidden
      className="overflow-hidden border-b border-line bg-header py-5 text-2xl font-bold tracking-tight whitespace-nowrap text-ink/75 sm:text-3xl"
    >
      <div ref={row} className="flex w-max items-center gap-6 pl-4 will-change-transform">
        {items.slice(0, 24).map((item) => (
          <span key={item.id} className="flex items-center gap-6">
            {pickText(item.name, locale)}
            <Coffee size={22} className="text-brand" />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Counts up to a number the first time it is seen. */
function CountUp({ to, suffix }: { to: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !motionAllowed()) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const part = Math.min(1, (now - start) / 1100);
        element.textContent = `${Math.round(to * (1 - (1 - part) ** 3))}${suffix}`;
        if (part < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, suffix]);
  // One text node: the counter writes it, and React has nothing to change inside.
  return <span ref={ref}>{`${to}${suffix}`}</span>;
}

function Features() {
  const t = useTranslations('site.features');
  const features = [
    { icon: Wheat, title: t('beansTitle'), text: t('beansText') },
    { icon: Croissant, title: t('bakeryTitle'), text: t('bakeryText') },
    { icon: Sofa, title: t('spaceTitle'), text: t('spaceText') },
  ];
  return (
    <section id="features" className={`${shell} -mt-px py-16 sm:py-20`}>
      <ul className="grid gap-3 md:grid-cols-3 md:gap-4">
        {features.map(({ icon: Icon, title, text }, i) => (
          <Reveal as="li" key={title} delay={i * 110}>
            <div className="group grid h-full grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1 rounded-3xl border border-line bg-surface p-4 md:grid-cols-1 md:gap-3 md:p-6 shadow-sm shadow-ink/5 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-ink/10">
              <span className="row-span-2 grid size-12 place-items-center rounded-2xl bg-header text-brand transition md:row-span-1 duration-300 group-hover:scale-110 group-hover:bg-brand group-hover:text-surface">
                <Icon size={24} aria-hidden />
              </span>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="text-sm text-muted md:text-base">{text}</p>
            </div>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

function Popular({ items, loading }: { items: MenuItemView[]; loading: boolean }) {
  const t = useTranslations('site');
  const locale = useLocale();
  if (!loading && items.length === 0) return null;
  return (
    <section className={`${shell} grid grid-cols-[minmax(0,1fr)] gap-8 pb-16 sm:pb-20`}>
      <SectionHead
        eyebrow={t('popularEyebrow')}
        title={t('popularTitle')}
        action={
          <a
            href="#menu"
            className="inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-5 font-semibold hover:border-brand"
          >
            {t('popularAll')}
          </a>
        }
      />
      {loading ? (
        <Skeleton />
      ) : (
        <ScrollRow
          role="list"
          className="-mx-4 snap-x snap-mandatory scroll-px-4 gap-4 px-4 pt-1 pb-4 sm:mx-0 sm:scroll-px-0 sm:gap-5 sm:px-0"
        >
          {items.map((item, i) => (
            <div
              key={item.id}
              role="listitem"
              className="w-[70%] shrink-0 snap-start sm:w-[17.5rem]"
            >
              <Reveal delay={Math.min(i, 4) * 90} className="h-full">
                <a
                  href="#menu"
                  className="group relative block h-full overflow-hidden rounded-3xl bg-[#2c1810] text-[#fffdf9] shadow-md shadow-ink/10"
                >
                  <img
                    src={item.imageUrl ?? ''}
                    alt=""
                    loading="lazy"
                    className="aspect-[4/5] w-full object-cover transition-transform duration-700 group-hover:scale-108"
                  />
                  <span className="absolute top-3 right-3 rounded-md bg-[#fffdf9] px-2.5 py-1 text-sm font-bold text-[#2c1810] tabular-nums shadow">
                    {formatMoney(item.price)}
                  </span>
                  <span className="absolute inset-x-0 bottom-0 grid gap-1 bg-linear-to-t from-[#140a06] via-[#140a06]/80 to-transparent p-4 pt-16">
                    <span className="text-xl font-bold">{pickText(item.name, locale)}</span>
                    {item.description && (
                      <span className="line-clamp-2 text-sm text-[#f4ede4]/85">
                        {pickText(item.description, locale)}
                      </span>
                    )}
                  </span>
                </a>
              </Reveal>
            </div>
          ))}
        </ScrollRow>
      )}
    </section>
  );
}

function MenuSection({
  menu,
  error,
  retry,
}: {
  menu: MenuView | undefined;
  error: boolean;
  retry: () => void;
}) {
  const t = useTranslations('site');
  const locale = useLocale();
  const [chosen, setChosen] = useState<string | null>(null);
  const categories = menu?.categories ?? [];
  const category = categories.find((c) => c.id === chosen) ?? categories.at(0);
  const list = useRef<HTMLDivElement>(null);
  /** From deep inside a long list, the new one is shown from its beginning. */
  const choose = (id: string) => {
    setChosen(id);
    const top = list.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) list.current?.scrollIntoView();
  };

  return (
    <section id="menu" className="scroll-mt-28 border-y border-line bg-header/60 py-16 sm:py-20">
      <div className={`${shell} grid grid-cols-[minmax(0,1fr)] gap-8`}>
        <SectionHead eyebrow={t('menuEyebrow')} title={t('menuTitle')} text={t('menuText')} />
        {error ? (
          <div className="grid justify-items-start gap-3">
            <p className="font-semibold text-danger">{t('menuFailed')}</p>
            <Button variant="secondary" onClick={retry}>
              {t('retry')}
            </Button>
          </div>
        ) : !menu ? (
          <Skeleton />
        ) : (
          <>
            {/* Stays in reach while a long list is read. */}
            <div className="sticky top-27 z-10 -mx-4 bg-[color-mix(in_srgb,var(--header)_60%,var(--bg))] py-2 md:top-16 sm:mx-0">
              <ScrollRow
                role="tablist"
                aria-label={t('menuTitle')}
                active={category?.id}
                className="gap-2 px-4 sm:px-0"
              >
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={c.id === category?.id}
                    data-active={c.id === category?.id}
                    onClick={() => choose(c.id)}
                    className="min-h-11 shrink-0 rounded-xl border border-line bg-surface px-4 font-semibold text-ink transition-colors duration-300 hover:border-brand aria-selected:border-accent aria-selected:bg-accent aria-selected:text-on-accent"
                  >
                    {pickText(c.name, locale)}
                  </button>
                ))}
              </ScrollRow>
            </div>
            {category && (
              <div
                key={category.id}
                ref={list}
                role="tabpanel"
                className="panel-in grid scroll-mt-48 gap-10 md:scroll-mt-36"
              >
                {category.items.length > 0 && <PriceList items={category.items} />}
                {category.subcategories.map((sub) => (
                  <div key={sub.id} className="grid gap-4">
                    <h3 className="flex items-center gap-3 text-xl font-bold">
                      {pickText(sub.name, locale)}
                      <span aria-hidden className="h-px flex-1 bg-line" />
                    </h3>
                    <PriceList items={sub.items} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Menu rows like a printed café menu: name, dotted leader, price, and a line of description. */
function PriceList({ items }: { items: MenuItemView[] }) {
  const t = useTranslations('site');
  const locale = useLocale();
  return (
    <ul className="grid gap-x-10 gap-y-2 md:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.id}
          className={`group flex gap-4 rounded-2xl p-3 transition-colors hover:bg-surface ${item.inStock ? '' : 'opacity-60'}`}
        >
          <span className="size-20 shrink-0 overflow-hidden rounded-xl bg-surface ring-1 ring-line">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover transition-transform duration-500 group-hover:scale-110"
              />
            ) : (
              <Coffee size={22} className="m-auto h-full text-line" aria-hidden />
            )}
          </span>
          <span className="grid min-w-0 flex-1 content-start gap-1">
            <span className="flex items-baseline gap-2">
              <span className="font-bold">{pickText(item.name, locale)}</span>
              <span
                aria-hidden
                className="mb-1 min-w-4 flex-1 border-b-2 border-dotted border-line"
              />
              <span className="shrink-0 font-bold text-brand tabular-nums">
                {item.inStock ? formatMoney(item.price) : t('soldOut')}
              </span>
            </span>
            {item.description && (
              <span className="text-sm text-muted max-sm:line-clamp-2">
                {pickText(item.description, locale)}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function About({
  name,
  text,
  imageUrl,
  detailUrl,
  itemCount,
  categoryCount,
}: {
  name: string;
  text: string | null;
  imageUrl: string | null;
  detailUrl: string | null;
  itemCount: number;
  categoryCount: number;
}) {
  const t = useTranslations('site');
  const stats = [
    { value: itemCount, suffix: '+', label: t('statItems') },
    { value: categoryCount, suffix: '', label: t('statCategories') },
    { value: 100, suffix: '%', label: t('statFresh') },
  ];
  return (
    <section
      id="about"
      className={`${shell} grid scroll-mt-28 items-center gap-10 py-16 sm:py-24 lg:grid-cols-2`}
    >
      <Reveal className="relative order-last pb-14 sm:pr-14 lg:order-first">
        <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-header ring-1 ring-line">
          {imageUrl && (
            <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
          )}
        </div>
        {detailUrl && (
          <div className="absolute right-3 bottom-0 aspect-square w-2/5 overflow-hidden rounded-3xl border-4 border-bg shadow-xl shadow-ink/20 sm:right-0">
            <img src={detailUrl} alt="" loading="lazy" className="size-full object-cover" />
          </div>
        )}
      </Reveal>
      <Reveal delay={120} className="grid gap-5">
        <Eyebrow>{t('aboutEyebrow')}</Eyebrow>
        <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          {t('aboutTitle')}
        </h2>
        <p className="text-lg whitespace-pre-line text-muted">{text ?? t('aboutText', { name })}</p>
        <dl className="grid grid-cols-3 gap-3 pt-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-line bg-surface p-4">
              <dt className="sr-only">{s.label}</dt>
              <dd className="text-2xl font-bold text-brand tabular-nums">
                {s.value > 0 ? <CountUp to={s.value} suffix={s.suffix} /> : '—'}
              </dd>
              <dd className="text-sm text-muted">{s.label}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}

function Reserve({ slug, venue }: { slug: string; venue: PublicVenueView | undefined }) {
  const t = useTranslations('site');
  const button =
    'inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 px-4 text-sm font-semibold transition hover:bg-white/10';
  return (
    <section id="reserve" className={`${shell} scroll-mt-28 pb-16 sm:pb-24`}>
      <Reveal className="on-dark relative isolate grid gap-10 overflow-hidden rounded-3xl bg-[#2c1810] px-5 py-10 text-[#fffdf9] sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
        <Coffee
          aria-hidden
          size={260}
          className="absolute -bottom-16 -left-10 -z-10 -rotate-12 text-white/5"
        />
        <div className="grid content-start gap-4">
          <p className="text-xs font-bold tracking-[0.2em] text-[#d4a373] uppercase">
            {t('reserveEyebrow')}
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            {t('reserveTitle')}
          </h2>
          <p className="text-lg text-[#f4ede4]/80">{t('reserveText')}</p>
          {(venue?.phone ?? venue?.email) && (
            <div className="grid gap-3 pt-2">
              <p className="text-sm text-[#f4ede4]/70">{t('reserveOr')}</p>
              <div className="flex flex-wrap gap-2">
                {venue.phone && (
                  <a href={`tel:${venue.phone.replace(/[^\d+]/g, '')}`} className={button}>
                    <Phone size={16} aria-hidden /> {venue.phone}
                  </a>
                )}
                {venue.email && (
                  <a href={`mailto:${venue.email}`} className={button}>
                    <Mail size={16} aria-hidden /> {t('reserveWrite')}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
        {venue ? <ReservationForm slug={slug} venue={venue} /> : <Skeleton />}
      </Reveal>
    </section>
  );
}

function HoursList({ hours }: { hours: PublicVenueView['workingHours'] }) {
  const t = useTranslations('site');
  return (
    <ul className="grid gap-2">
      {groupHours(hours).map((row) => (
        <li key={row.from} className="flex flex-wrap justify-between gap-x-4">
          <span className="font-semibold">
            {t(`day.${row.from}`)}
            {row.to !== row.from && ` – ${t(`day.${row.to}`)}`}
          </span>
          <span className="text-muted tabular-nums">
            {row.times
              ? row.times.map((time) => (time === '24h' ? t('allDay') : time)).join(', ')
              : t('closed')}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Visit({ venue }: { venue: PublicVenueView | undefined }) {
  const t = useTranslations('site');
  const card = 'grid content-start gap-4 rounded-3xl border border-line bg-surface p-6';
  const title = 'flex items-center gap-3 text-lg font-bold';
  const icon = 'grid size-10 place-items-center rounded-xl bg-header text-brand';
  return (
    <section id="visit" className="scroll-mt-28 border-t border-line bg-header/60 py-16 sm:py-20">
      <div className={`${shell} grid gap-8`}>
        <SectionHead eyebrow={t('visitEyebrow')} title={t('visitTitle')} />
        {!venue ? (
          <Skeleton />
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Reveal delay={0} className={card}>
              <h3 className={title}>
                <span className={icon}>
                  <MapPin size={20} aria-hidden />
                </span>
                {t('address')}
              </h3>
              <p className="text-muted">{venue.address ?? venue.name}</p>
              {(venue.mapUrl ?? venue.address) && (
                <a
                  href={
                    // The venue's own link first. Without one, a search for its name and address.
                    venue.mapUrl ??
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name}, ${venue.address ?? ''}`)}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand underline-offset-4 hover:underline"
                >
                  {t('directions')} →
                </a>
              )}
            </Reveal>
            <Reveal delay={110} className={card}>
              <h3 className={title}>
                <span className={icon}>
                  <Clock size={20} aria-hidden />
                </span>
                {t('hours')}
              </h3>
              <HoursList hours={venue.workingHours} />
            </Reveal>
            <Reveal delay={220} className={card}>
              <h3 className={title}>
                <span className={icon}>
                  <Phone size={20} aria-hidden />
                </span>
                {t('contact')}
              </h3>
              <ContactLines venue={venue} />
            </Reveal>
          </div>
        )}
        <div className="flex items-start gap-4 rounded-3xl border border-dashed border-brand/50 p-5">
          <QrCode size={28} className="shrink-0 text-brand" aria-hidden />
          <div>
            <p className="font-bold">{t('qrTitle')}</p>
            <p className="text-muted">{t('qrText')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContactLines({ venue }: { venue: PublicVenueView }) {
  const t = useTranslations('site');
  const lines = [
    venue.phone && {
      label: t('phone'),
      text: venue.phone,
      href: `tel:${venue.phone.replace(/[^\d+]/g, '')}`,
    },
    venue.email && { label: t('email'), text: venue.email, href: `mailto:${venue.email}` },
    venue.instagram && {
      label: 'Instagram',
      text: `@${venue.instagram}`,
      href: `https://instagram.com/${venue.instagram}`,
    },
  ].filter((line) => !!line);
  // The address has its own card, so without a phone or e-mail the form is the way to write.
  if (lines.length === 0) {
    return (
      <a href="#reserve" className="font-semibold text-brand hover:underline">
        {t('heroReserve')} →
      </a>
    );
  }
  return (
    <dl className="grid gap-3">
      {lines.map((line) => (
        <div key={line.label}>
          <dt className="text-xs font-semibold text-brand">{line.label}</dt>
          <dd>
            <a href={line.href} className="hover:text-brand" rel="noreferrer">
              {line.text}
            </a>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SiteFooter({ name, venue }: { name: string; venue: PublicVenueView | undefined }) {
  const t = useTranslations('site');
  const legal = useTranslations('legal');
  const heading = 'text-sm font-bold tracking-[0.14em] uppercase';
  return (
    <footer className="border-t border-line bg-header">
      <div className={`${shell} grid grid-cols-2 gap-10 py-12 lg:grid-cols-4`}>
        <div className="col-span-2 grid content-start gap-4 sm:col-span-1">
          <Logo name={name} logoUrl={venue?.logoUrl ?? null} />
          <p className="text-sm text-muted">{t('footerText')}</p>
          {venue?.instagram && (
            <a
              href={`https://instagram.com/${venue.instagram}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              className="grid size-10 place-items-center rounded-xl border border-line bg-surface hover:text-brand"
            >
              <AtSign size={18} aria-hidden />
            </a>
          )}
        </div>
        <nav aria-label={t('nav.label')} className="grid content-start gap-3">
          <p className={heading}>{t('nav.menu')}</p>
          {(['top', ...SECTIONS] as const).map((id) => (
            <a key={id} href={`#${id}`} className="text-sm text-muted hover:text-brand">
              {t(`nav.${id === 'top' ? 'home' : id}`)}
            </a>
          ))}
        </nav>
        {/* On a phone the hours stand right above, in their own card. */}
        <div className="hidden content-start gap-3 text-sm sm:grid">
          <p className={heading}>{t('hours')}</p>
          {venue && <HoursList hours={venue.workingHours} />}
        </div>
        <div className="grid content-start gap-3 text-sm">
          <p className={heading}>{t('contact')}</p>
          {venue && (
            <>
              {venue.address && (
                <div>
                  <p className="text-xs font-semibold text-brand">{t('address')}</p>
                  <p>{venue.address}</p>
                </div>
              )}
              <ContactLines venue={venue} />
            </>
          )}
        </div>
      </div>
      <div className="border-t border-line">
        <div
          className={`${shell} flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-xs text-muted`}
        >
          <p>{t('rights', { year: new Date().getFullYear(), name })}</p>
          <nav aria-label={legal('label')} className="flex flex-wrap gap-x-4 gap-y-1">
            {LEGAL_SLUGS.map((slug) => (
              <Link key={slug} href={`/legal/${slug}`} className="py-1 hover:text-brand">
                {legal(`title.${slug}`)}
              </Link>
            ))}
            <Link href="/admin" className="py-1 hover:text-brand">
              {t('poweredBy')}
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
