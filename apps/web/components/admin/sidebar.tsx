'use client';

import type { SessionUser } from '@qrpay/shared';
import { Coffee, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { LanguageSwitch } from '../language-switch';
import { ThemeSwitch } from '../theme-switch';
import type { NavArea, NavItem } from './nav';

const STORE = 'qp_sidebar';
const readNarrow = () => {
  try {
    return localStorage.getItem(STORE) === 'narrow';
  } catch {
    // Storage may be switched off: then the choice lasts until the page is reloaded.
    return false;
  }
};

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink hover:border-ink disabled:opacity-50';

/**
 * A column beside the page, or a bar above it on phones and tablets. The column can be narrowed
 * to its icons; then the name of each link appears in a bubble beside it.
 */
export function Sidebar({
  user,
  venueName,
  areas,
  badges,
  onLogout,
  isLeaving,
}: {
  user: SessionUser;
  venueName: string;
  areas: NavArea[];
  badges: Record<string, number>;
  onLogout: () => void;
  isLeaving: boolean;
}) {
  const t = useTranslations('admin');
  const pathname = usePathname();
  // The panel is drawn in the browser only, once the user is known.
  const [isNarrow, setNarrow] = useState(readNarrow);
  const [tip, setTip] = useState<{ text: string; top: number } | null>(null);
  // Looking into the other area lasts until the next page.
  const [peek, setPeek] = useState<{ area: string; at: string } | null>(null);
  const itemsOf = (a: NavArea) => a.sections.flatMap((s) => s.items);
  const home = areas.find((a) => itemsOf(a).some((i) => i.href === pathname)) ?? areas[0];
  const area = (peek?.at === pathname && areas.find((a) => a.key === peek.area)) || home;

  const toggle = () => {
    setNarrow(!isNarrow);
    setTip(null);
    try {
      localStorage.setItem(STORE, isNarrow ? 'wide' : 'narrow');
    } catch {
      // See readNarrow.
    }
  };
  /** The bubble lies outside the scrolling list, which would cut it off. */
  const showTip = (e: SyntheticEvent) => {
    const target = (e.target as Element).closest<HTMLElement>('[data-tip]');
    const box = target?.getBoundingClientRect();
    setTip(
      target && box ? { text: target.dataset.tip ?? '', top: box.top + box.height / 2 } : null,
    );
  };
  const hideTip = () => setTip(null);
  const badgeText = (key: string, count: number) =>
    t(key === 'stock' ? 'nav.low' : 'nav.waiting', { count });
  /** Narrow only where the column exists; the bar of small screens keeps its names. */
  const wideOnly = isNarrow ? 'lg:sr-only' : '';

  return (
    <aside
      onPointerOver={showTip}
      onPointerLeave={hideTip}
      onFocus={showTip}
      onBlur={hideTip}
      onKeyDown={(e) => e.key === 'Escape' && hideTip()}
      className={`sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-line bg-header px-3 pt-2 print:hidden lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-0 lg:border-r lg:border-b-0 lg:p-0 ${isNarrow ? 'lg:w-18' : 'lg:w-62'}`}
    >
      <div
        className={`mr-auto flex min-w-0 items-center gap-3 lg:mr-0 lg:py-4 ${isNarrow ? 'lg:flex-col lg:px-3' : 'lg:px-4'}`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
          <Coffee size={20} aria-hidden />
        </span>
        <div className={`min-w-0 flex-1 ${isNarrow ? 'lg:hidden' : ''}`}>
          <p className="truncate leading-tight font-bold">{venueName || '\u00a0'}</p>
          <p
            title={t(`staff.role.${user.role}`)}
            className="truncate text-xs font-medium text-muted"
          >
            {user.name}
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!isNarrow}
          aria-label={t(isNarrow ? 'widen' : 'narrow')}
          data-tip={isNarrow ? t('widen') : undefined}
          className="hidden size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface hover:text-ink lg:grid"
        >
          {isNarrow ? (
            <PanelLeftOpen size={20} aria-hidden />
          ) : (
            <PanelLeftClose size={20} aria-hidden />
          )}
        </button>
      </div>

      <nav
        aria-label={t('sections')}
        onScroll={hideTip}
        className="no-scrollbar order-last -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-2 overflow-x-auto px-3 pt-1 pb-2 lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:flex-col lg:items-stretch lg:gap-3 lg:overflow-y-auto lg:p-3 lg:pt-0"
      >
        {areas.length > 1 && (
          <div
            role="group"
            aria-label={t('areas')}
            className={`flex shrink-0 gap-1 rounded-xl border border-line bg-bg p-1 ${isNarrow ? 'lg:flex-col' : ''}`}
          >
            {areas.map((a) => {
              const isShown = a.key === area?.key;
              const waiting = isShown ? [] : itemsOf(a).filter((i) => (badges[i.key] ?? 0) > 0);
              return (
                <button
                  key={a.key}
                  type="button"
                  aria-pressed={isShown}
                  data-tip={isNarrow ? t(`area.${a.key}`) : undefined}
                  onClick={() => setPeek({ area: a.key, at: pathname })}
                  className={`relative flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-[0.8125rem] font-semibold whitespace-nowrap focus-visible:-outline-offset-2 ${
                    isShown
                      ? 'bg-accent text-on-accent'
                      : 'text-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  <a.icon
                    size={18}
                    aria-hidden
                    className={`hidden shrink-0 ${isNarrow ? 'lg:block' : ''}`}
                  />
                  <span className={wideOnly}>{t(`area.${a.key}`)}</span>
                  {waiting.length > 0 && (
                    <>
                      <span
                        aria-hidden
                        className="absolute top-1 right-1 size-2 rounded-full bg-brand"
                      />
                      <span className="sr-only">
                        {waiting.map((i) => badgeText(i.key, badges[i.key] ?? 0)).join(', ')}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {area?.sections.map((section) => (
          <div
            key={section.key}
            className={`flex shrink-0 gap-1 lg:flex-col lg:gap-0.5 ${isNarrow ? 'lg:border-t lg:border-line lg:pt-3 lg:first:border-t-0 lg:first:pt-0' : ''}`}
          >
            {area.sections.length > 1 && !isNarrow && (
              <p
                aria-hidden
                className="hidden px-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase lg:block"
              >
                {t(`section.${section.key}`)}
              </p>
            )}
            {section.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                isActive={pathname === item.href}
                isNarrow={isNarrow}
                badge={badges[item.key] ?? 0}
                badgeText={badgeText}
              />
            ))}
          </div>
        ))}
      </nav>

      <div
        className={`flex items-center gap-2 lg:border-t lg:border-line lg:p-3 ${isNarrow ? 'lg:flex-col' : 'lg:grid lg:grid-cols-[1fr_auto_auto]'}`}
      >
        <LanguageSwitch />
        <ThemeSwitch />
        <button
          type="button"
          disabled={isLeaving}
          onClick={onLogout}
          aria-label={t('signOut')}
          title={t('signOut')}
          className={iconButton}
        >
          <LogOut size={18} aria-hidden />
        </button>
      </div>

      {isNarrow && tip && (
        <div
          aria-hidden
          style={{ top: tip.top }}
          className="pointer-events-none fixed left-20 z-50 hidden -translate-y-1/2 rounded-xl bg-ink px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-bg shadow-lg shadow-ink/20 before:absolute before:top-1/2 before:-left-1 before:size-2.5 before:-translate-y-1/2 before:rotate-45 before:bg-ink lg:block"
        >
          {tip.text}
        </div>
      )}
    </aside>
  );
}

function NavLink({
  item: { href, key, icon: Icon },
  isActive,
  isNarrow,
  badge,
  badgeText,
}: {
  item: NavItem;
  isActive: boolean;
  isNarrow: boolean;
  badge: number;
  badgeText: (key: string, count: number) => string;
}) {
  const t = useTranslations('admin.nav');
  const link = useRef<HTMLAnchorElement>(null);
  // On a low screen or a phone the open page may lie outside the visible part of the menu.
  useEffect(() => {
    if (isActive) link.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isActive]);
  return (
    <Link
      ref={link}
      href={href}
      aria-current={isActive ? 'page' : undefined}
      data-tip={isNarrow ? t(key) : undefined}
      className={`relative flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-semibold focus-visible:-outline-offset-2 lg:min-h-9 ${isNarrow ? 'lg:justify-center lg:px-0' : ''} ${
        isActive
          ? 'bg-surface text-ink shadow-sm shadow-ink/10'
          : 'text-muted hover:bg-surface/60 hover:text-ink'
      }`}
    >
      <Icon
        size={isNarrow ? 20 : 18}
        aria-hidden
        className={`hidden shrink-0 sm:block ${isActive ? 'text-brand' : ''}`}
      />
      <span className={isNarrow ? 'lg:sr-only' : ''}>{t(key)}</span>
      {badge > 0 && (
        <span
          aria-label={badgeText(key, badge)}
          className={`ml-auto grid min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-on-accent ${isNarrow ? 'lg:absolute lg:top-0 lg:right-0 lg:min-w-5 lg:px-1' : ''}`}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
