'use client';

import { formatMoney, pickText, type MenuItemView, type PublicVenueView } from '@qrpay/shared';
import { ChevronDown, Pause, Play } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { motionAllowed, useOnScroll } from '@/lib/motion';
import { isAlwaysOpen, isOpenNow } from './hours';

const SLIDE_MS = 6500;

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
      <span className="relative grid size-2 place-items-center" aria-hidden>
        {open && (
          <span className="absolute size-2 rounded-full bg-emerald-400 motion-safe:animate-ping" />
        )}
        <span className={`size-2 rounded-full ${open ? 'bg-emerald-400' : 'bg-red-400'}`} />
      </span>
      {label}
    </span>
  );
}

/** The first screen: the venue's own pictures take turns behind the words. */
export function Hero({
  name,
  items,
  venue,
}: {
  name: string;
  items: MenuItemView[];
  venue: PublicVenueView | undefined;
}) {
  const t = useTranslations('site');
  const locale = useLocale();
  const [current, setCurrent] = useState(0);
  const [isPlaying, setPlaying] = useState(false);
  const pictures = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const count = items.length;

  useEffect(() => setPlaying(motionAllowed()), []);
  useEffect(() => {
    if (!isPlaying || count < 2) return;
    const timer = setTimeout(() => setCurrent((c) => (c + 1) % count), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, count, current]);

  // The picture stays behind and the words leave a little sooner than the page.
  useOnScroll(() => {
    if (!pictures.current || !words.current || scrollY > innerHeight || !motionAllowed()) return;
    pictures.current.style.transform = `translateY(${scrollY * 0.3}px)`;
    words.current.style.transform = `translateY(${scrollY * 0.12}px)`;
    words.current.style.opacity = String(Math.max(0, 1 - (scrollY / innerHeight) * 1.3));
  });

  const shown = items[current];
  return (
    <section
      id="top"
      className="on-dark relative isolate flex min-h-svh items-center overflow-hidden bg-[#2c1810] text-[#fffdf9]"
    >
      <div ref={pictures} aria-hidden className="absolute inset-0 -z-20">
        {items.map((item, i) => {
          // Only the picture on screen and the next one are loaded.
          const isNear =
            i === current || i === (current + 1) % count || i === (current + count - 1) % count;
          return (
            isNear && (
              <img
                key={item.id}
                src={item.imageUrl ?? ''}
                alt=""
                data-on={i === current}
                className="hero-slide absolute inset-0 size-full object-cover"
              />
            )
          );
        })}
      </div>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(20,10,6,0.92),rgba(20,10,6,0.62)_50%,rgba(20,10,6,0.45))] md:bg-[linear-gradient(100deg,rgba(20,10,6,0.92)_10%,rgba(20,10,6,0.66)_48%,rgba(20,10,6,0.22)_85%),linear-gradient(to_top,rgba(20,10,6,0.7),transparent_35%)]"
      />
      <div ref={words} className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-24 pb-32 sm:px-6">
        <div className="hero-in flex flex-wrap items-center gap-3">
          <span className="rounded-md border border-[#d4a373]/60 bg-black/25 px-3 py-1 text-xs font-bold tracking-[0.18em] text-[#d4a373] uppercase">
            {t('heroEyebrow', { name })}
          </span>
          <OpenBadge venue={venue} />
        </div>
        <h1 className="max-w-3xl text-[2.6rem] leading-[1.06] font-bold tracking-tight text-balance sm:text-6xl lg:text-7xl">
          {t('heroTitle')
            .split(' ')
            .map((word, i) => (
              <span key={i}>
                <span
                  className="hero-word inline-block"
                  style={{ animationDelay: `${120 + i * 70}ms` }}
                >
                  {word}
                </span>{' '}
              </span>
            ))}
        </h1>
        <p
          className="hero-in max-w-xl text-lg text-[#f4ede4]/90"
          style={{ animationDelay: '650ms' }}
        >
          {t('heroText')}
        </p>
        <div className="hero-in flex flex-wrap gap-3 pt-2" style={{ animationDelay: '800ms' }}>
          <a
            href="#menu"
            className="inline-flex min-h-13 items-center rounded-xl bg-[#d4a373] px-7 font-semibold text-[#2c1810] shadow-lg shadow-black/25 transition hover:-translate-y-0.5 hover:bg-[#e2b88c]"
          >
            {t('heroMenu')}
          </a>
          <a
            href="#reserve"
            className="inline-flex min-h-13 items-center rounded-xl border border-white/40 bg-black/25 px-7 font-semibold text-white backdrop-blur transition hover:-translate-y-0.5 hover:bg-black/45"
          >
            {t('heroReserve')}
          </a>
        </div>
      </div>

      {shown && (
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto flex max-w-6xl items-end justify-between gap-4 px-4 pb-6 sm:px-6">
            <a key={shown.id} href="#menu" className="hero-in min-w-0">
              <span className="block truncate text-lg font-bold">
                {pickText(shown.name, locale)}
              </span>
              <span className="font-semibold text-[#e2b88c] tabular-nums">
                {formatMoney(shown.price)}
              </span>
            </a>
            {count > 1 && (
              <div className="flex shrink-0 items-center gap-1">
                {items.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={pickText(item.name, locale)}
                    aria-current={i === current ? 'true' : undefined}
                    onClick={() => setCurrent(i)}
                    className="grid h-11 w-8 place-items-center sm:w-12"
                  >
                    <span className="block h-1 w-full overflow-hidden rounded-full bg-white/35">
                      <span
                        className={`block h-full rounded-full bg-[#d4a373] ${i === current ? (isPlaying ? 'hero-progress' : 'w-full') : 'w-0'}`}
                        style={{ animationDuration: `${SLIDE_MS}ms` }}
                      />
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t(isPlaying ? 'pause' : 'play')}
                  onClick={() => setPlaying(!isPlaying)}
                  className="grid size-11 place-items-center rounded-full hover:bg-white/15"
                >
                  {isPlaying ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <a
        href="#features"
        aria-label={t('scroll')}
        className="absolute bottom-6 left-1/2 hidden size-11 -translate-x-1/2 place-items-center rounded-full border border-white/30 text-white/80 hover:bg-white/15 lg:grid"
      >
        <ChevronDown size={18} className="motion-safe:animate-bounce" aria-hidden />
      </a>
    </section>
  );
}
