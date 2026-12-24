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
  ChevronDown,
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
import { useEffect, useState, type ReactNode } from 'react';
import { useMenu } from '@/components/customer/hooks';
import { LanguageSwitch } from '@/components/language-switch';
import { ThemeSwitch } from '@/components/theme-switch';
import { Button, Skeleton } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { LEGAL_SLUGS } from '@/lib/legal/slugs';
import { groupHours, isAlwaysOpen, isOpenNow } from './hours';
import { ReservationForm } from './reservation-form';

const SECTIONS = ['menu', 'about', 'reserve', 'visit'] as const;
const shell = 'mx-auto w-full max-w-6xl px-4 sm:px-6';

const useVenueInfo = (slug: string) =>
  useQuery({
    queryKey: ['site-venue', slug],
    queryFn: () => api.get<PublicVenueView>(`/public/venues/${slug}`),
    staleTime: 5 * 60_000,
  });

/** The venue's own public site: what it serves, its prices, where it is and when it is open. */
export function CoffeeSite({ slug, fallbackName }: { slug: string; fallbackName: string }) {
  const venue = useVenueInfo(slug);
  const menu = useMenu(slug);
  const name = venue.data?.name ?? fallbackName;
  const items = menu.data ? menuItemsOf(menu.data) : [];
  const pictured = items.filter((i) => i.imageUrl && i.inStock);
  const hero = pictured.find((i) => /^latte$/i.test(i.name.en ?? '')) ?? pictured.at(0) ?? null;

  return (
    <div className="min-h-dvh">
      <SiteHeader name={name} logoUrl={venue.data?.logoUrl ?? null} />
      <main>
        <Hero name={name} imageUrl={hero?.imageUrl ?? null} venue={venue.data} />
        <Features />
        <Popular items={pictured.slice(0, 4)} loading={menu.isPending} />
        <MenuSection menu={menu.data} error={menu.isError} retry={() => void menu.refetch()} />
        <About
          name={name}
          text={venue.data?.about ?? null}
          imageUrl={pictured.at(5)?.imageUrl ?? hero?.imageUrl ?? null}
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
  const [active, setActive] = useState<string | null>(null);

  // Underlines the section in view, like the reference site.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).at(0);
        if (seen) setActive(seen.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const id of ['top', ...SECTIONS]) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  const links = (
    <>
      {(['top', ...SECTIONS] as const).map((id) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? 'true' : undefined}
          className="relative inline-flex min-h-11 shrink-0 items-center px-1 text-[15px] font-medium text-ink transition-colors hover:text-brand aria-[current]:text-brand"
        >
          {t(id === 'top' ? 'home' : id)}
          <span
            aria-hidden
            className={`absolute inset-x-1 bottom-2 h-0.5 rounded-full bg-brand transition-opacity ${active === id ? 'opacity-100' : 'opacity-0'}`}
          />
        </a>
      ))}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-header/90 backdrop-blur">
      <div className={`${shell} flex h-16 items-center justify-between gap-4`}>
        <Logo name={name} logoUrl={logoUrl} />
        <nav aria-label={t('label')} className="hidden items-center gap-6 md:flex">
          {links}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitch />
          <ThemeSwitch />
        </div>
      </div>
      <nav
        aria-label={t('label')}
        className="no-scrollbar flex gap-5 overflow-x-auto border-t border-line px-4 md:hidden"
      >
        {links}
      </nav>
    </header>
  );
}

function OpenBadge({ venue }: { venue: PublicVenueView | undefined }) {
  const t = useTranslations('site');
  // The time is the visitor's, so it is only known in the browser.
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (venue) setOpen(venue.status === 'active' && isOpenNow(venue.workingHours));
  }, [venue]);
  if (!venue || open === null) return null;
  const label = open
    ? isAlwaysOpen(venue.workingHours)
      ? t('alwaysOpen')
      : t('openNow')
    : t('closedNow');
  return (
    <span className="inline-flex items-center gap-2 rounded-md bg-black/35 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/20 backdrop-blur">
      <span
        aria-hidden
        className={`size-2 rounded-full ${open ? 'bg-emerald-400' : 'bg-red-400'}`}
      />
      {label}
    </span>
  );
}

function Hero({
  name,
  imageUrl,
  venue,
}: {
  name: string;
  imageUrl: string | null;
  venue: PublicVenueView | undefined;
}) {
  const t = useTranslations('site');
  return (
    <section
      id="top"
      className="relative isolate flex min-h-[calc(100svh-7rem)] items-center overflow-hidden bg-[#2c1810] text-[#fffdf9] md:min-h-[calc(100svh-4rem)]"
    >
      {imageUrl && (
        <img
          src={imageUrl}
          alt=""
          className="hero-zoom absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(44,24,16,0.55),rgba(20,10,6,0.85))]"
      />
      <div className={`${shell} grid gap-6 py-20`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-md border border-[#d4a373]/60 bg-black/25 px-3 py-1 text-xs font-bold tracking-[0.18em] text-[#d4a373] uppercase">
            {t('heroEyebrow', { name })}
          </span>
          <OpenBadge venue={venue} />
        </div>
        <h1 className="max-w-3xl text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          {t('heroTitle')}
        </h1>
        <p className="max-w-xl text-lg text-[#f4ede4]/85">{t('heroText')}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href="#menu"
            className="inline-flex min-h-12 items-center rounded-xl bg-[#d4a373] px-6 font-semibold text-[#2c1810] transition hover:bg-[#e2b88c]"
          >
            {t('heroMenu')}
          </a>
          <a
            href="#reserve"
            className="inline-flex min-h-12 items-center rounded-xl border border-white/40 bg-black/25 px-6 font-semibold text-white backdrop-blur transition hover:bg-black/45"
          >
            {t('heroReserve')}
          </a>
        </div>
      </div>
      <a
        href="#features"
        className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase sm:flex"
      >
        {t('scroll')}
        <ChevronDown size={16} className="animate-bounce" aria-hidden />
      </a>
    </section>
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
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid max-w-2xl gap-3">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
        {text && <p className="text-lg text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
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
      <ul className="grid gap-4 md:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <li
            key={title}
            className="grid content-start gap-3 rounded-3xl border border-line bg-surface p-6 shadow-sm shadow-ink/5"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-header text-brand">
              <Icon size={24} aria-hidden />
            </span>
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="text-muted">{text}</p>
          </li>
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
    <section className={`${shell} grid gap-8 pb-16 sm:pb-20`}>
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
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {items.map((item) => (
            <li
              key={item.id}
              className="group overflow-hidden rounded-3xl border border-line bg-surface shadow-sm shadow-ink/5"
            >
              <div className="aspect-[4/3] overflow-hidden bg-header">
                <img
                  src={item.imageUrl ?? ''}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="grid gap-1 p-4">
                <h3 className="font-bold sm:text-lg">{pickText(item.name, locale)}</h3>
                {item.description && (
                  <p className="line-clamp-2 text-sm text-muted">
                    {pickText(item.description, locale)}
                  </p>
                )}
                <p className="pt-1 font-bold text-brand tabular-nums">{formatMoney(item.price)}</p>
              </div>
            </li>
          ))}
        </ul>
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

  return (
    <section id="menu" className="scroll-mt-28 border-y border-line bg-header/60 py-16 sm:py-20">
      <div className={`${shell} grid gap-8`}>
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
            <div
              role="tablist"
              aria-label={t('menuTitle')}
              className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
            >
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={c.id === category?.id}
                  onClick={() => setChosen(c.id)}
                  className="min-h-11 shrink-0 rounded-xl border border-line bg-surface px-4 font-semibold text-ink transition-colors hover:border-brand aria-selected:border-accent aria-selected:bg-accent aria-selected:text-on-accent"
                >
                  {pickText(c.name, locale)}
                </button>
              ))}
            </div>
            {category && (
              <div role="tabpanel" className="grid gap-10">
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
          className={`flex gap-4 rounded-2xl p-3 transition-colors hover:bg-surface ${item.inStock ? '' : 'opacity-60'}`}
        >
          <span className="size-16 shrink-0 overflow-hidden rounded-xl bg-surface ring-1 ring-line">
            {item.imageUrl ? (
              <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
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
              <span className="text-sm text-muted">{pickText(item.description, locale)}</span>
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
  itemCount,
  categoryCount,
}: {
  name: string;
  text: string | null;
  imageUrl: string | null;
  itemCount: number;
  categoryCount: number;
}) {
  const t = useTranslations('site');
  const stats = [
    { value: itemCount ? `${itemCount}+` : '—', label: t('statItems') },
    { value: categoryCount || '—', label: t('statCategories') },
    { value: '100%', label: t('statFresh') },
  ];
  return (
    <section
      id="about"
      className={`${shell} grid scroll-mt-28 items-center gap-10 py-16 sm:py-24 lg:grid-cols-2`}
    >
      <div className="relative order-last lg:order-first">
        <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-header ring-1 ring-line">
          {imageUrl && (
            <img src={imageUrl} alt="" loading="lazy" className="size-full object-cover" />
          )}
        </div>
        <div className="absolute -right-2 -bottom-6 hidden rounded-3xl border border-line bg-surface p-5 shadow-lg shadow-ink/10 sm:block">
          <Coffee size={28} className="text-brand" aria-hidden />
        </div>
      </div>
      <div className="grid gap-5">
        <Eyebrow>{t('aboutEyebrow')}</Eyebrow>
        <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          {t('aboutTitle')}
        </h2>
        <p className="text-lg whitespace-pre-line text-muted">{text ?? t('aboutText', { name })}</p>
        <dl className="grid grid-cols-3 gap-3 pt-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-line bg-surface p-4">
              <dt className="sr-only">{s.label}</dt>
              <dd className="text-2xl font-bold text-brand tabular-nums">{s.value}</dd>
              <dd className="text-sm text-muted">{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Reserve({ slug, venue }: { slug: string; venue: PublicVenueView | undefined }) {
  const t = useTranslations('site');
  const button =
    'inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 px-4 text-sm font-semibold transition hover:bg-white/10';
  return (
    <section id="reserve" className={`${shell} scroll-mt-28 pb-16 sm:pb-24`}>
      <div className="relative isolate grid gap-10 overflow-hidden rounded-3xl bg-[#2c1810] px-5 py-10 text-[#fffdf9] sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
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
      </div>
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
            <div className={card}>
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
            </div>
            <div className={card}>
              <h3 className={title}>
                <span className={icon}>
                  <Clock size={20} aria-hidden />
                </span>
                {t('hours')}
              </h3>
              <HoursList hours={venue.workingHours} />
            </div>
            <div className={card}>
              <h3 className={title}>
                <span className={icon}>
                  <Phone size={20} aria-hidden />
                </span>
                {t('contact')}
              </h3>
              <ContactLines venue={venue} />
            </div>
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
  if (lines.length === 0) return <p className="text-muted">{venue.address ?? venue.name}</p>;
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
      <div className={`${shell} grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4`}>
        <div className="grid content-start gap-4">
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
        <div className="grid content-start gap-3 text-sm">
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
