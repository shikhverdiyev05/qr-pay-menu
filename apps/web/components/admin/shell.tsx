'use client';

import { hasPermission, type Permission, type SessionUser, type VenueView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Calculator,
  CalendarDays,
  ChefHat,
  ClipboardList,
  Clock,
  Coffee,
  CreditCard,
  Gift,
  Globe2,
  History,
  Lock,
  LogOut,
  Package,
  PiggyBank,
  QrCode,
  Settings,
  Store,
  UtensilsCrossed,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { authed, chosenVenue } from '@/lib/api';
import { LanguageSwitch } from '../language-switch';
import { ThemeSwitch } from '../theme-switch';
import { Notice, Skeleton } from '../ui';
import { useMe } from './use-me';

interface NavItem {
  href: string;
  key: string;
  permission: Permission;
  icon: LucideIcon;
}

/** Across all venues: only the platform admin, and usable before a venue is chosen. */
const PLATFORM_NAV: NavItem[] = [
  { href: '/admin/platform', key: 'platform', permission: 'venue:create', icon: Globe2 },
  { href: '/admin/venues', key: 'venues', permission: 'venue:create', icon: Store },
];
const VENUE_NAV: NavItem[] = [
  { href: '/admin', key: 'orders', permission: 'order:read', icon: ClipboardList },
  { href: '/admin/kitchen', key: 'kitchen', permission: 'order:update_status', icon: ChefHat },
  { href: '/admin/pos', key: 'pos', permission: 'pos:use', icon: Calculator },
  {
    href: '/admin/reservations',
    key: 'reservations',
    permission: 'reservation:manage',
    icon: CalendarDays,
  },
  { href: '/admin/work', key: 'work', permission: 'work:use', icon: Clock },
  { href: '/admin/reports', key: 'reports', permission: 'report:read', icon: BarChart3 },
  { href: '/admin/finance', key: 'finance', permission: 'finance:manage', icon: PiggyBank },
  { href: '/admin/menu', key: 'menu', permission: 'menu:manage', icon: UtensilsCrossed },
  { href: '/admin/stock', key: 'stock', permission: 'stock:manage', icon: Package },
  { href: '/admin/customers', key: 'loyalty', permission: 'loyalty:manage', icon: Gift },
  { href: '/admin/tables', key: 'tables', permission: 'table:manage', icon: QrCode },
  { href: '/admin/payments', key: 'payments', permission: 'payment:read', icon: CreditCard },
  { href: '/admin/staff', key: 'staff', permission: 'user:manage', icon: Users },
  { href: '/admin/settings', key: 'settings', permission: 'venue:update', icon: Settings },
  { href: '/admin/audit', key: 'audit', permission: 'audit:read', icon: History },
];
const PLATFORM_PAGES = PLATFORM_NAV.map((i) => i.href);

const UserContext = createContext<SessionUser | null>(null);
export function useUser(): SessionUser {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser needs PanelShell');
  return user;
}

export const useVenue = (enabled = true) =>
  useQuery({
    queryKey: ['venue'],
    queryFn: () => authed<VenueView>('GET', '/admin/venue'),
    staleTime: 300_000,
    enabled,
  });

/** Hides a page from roles that cannot use it. The API checks the permission itself. */
export function Gate({ permission, children }: { permission: Permission; children: ReactNode }) {
  const t = useTranslations('admin');
  const user = useUser();
  return hasPermission(user.role, permission) ? (
    children
  ) : (
    <Notice icon={<Lock size={48} />} title={t('forbiddenTitle')}>
      {t('forbiddenText')}
    </Notice>
  );
}

export function PanelShell({ children }: { children: ReactNode }) {
  const me = useMe('panel');
  if (!me.data || me.data.twoFactorSetupRequired) return <Skeleton />;
  return (
    <UserContext value={me.data}>
      <Frame user={me.data}>{children}</Frame>
    </UserContext>
  );
}

function Frame({ user, children }: { user: SessionUser; children: ReactNode }) {
  const t = useTranslations('admin');
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const onPlatformPage = PLATFORM_PAGES.includes(pathname);
  const hasVenue = user.role !== 'super_admin' || chosenVenue.get() !== null;
  const venue = useVenue(hasVenue);
  useEffect(() => {
    if (!hasVenue && !onPlatformPage) router.replace('/admin/platform');
  }, [hasVenue, onPlatformPage, router]);

  const logout = useMutation({
    mutationFn: () => authed('POST', '/auth/logout'),
    onSuccess: () => {
      chosenVenue.clear();
      client.clear();
      router.replace('/admin/login');
    },
  });

  // Guests waiting for an answer, shown on the bookings link.
  const canBook = hasVenue && hasPermission(user.role, 'reservation:manage');
  const pendingBookings = useQuery({
    queryKey: ['reservations', 'pending-count'],
    queryFn: () => authed<{ count: number }>('GET', '/admin/reservations/pending-count'),
    enabled: canBook,
    refetchInterval: 60_000,
  });
  // Ingredients that ran out or soon will.
  const lowStock = useQuery({
    queryKey: ['stock', 'low-count'],
    queryFn: () => authed<{ count: number }>('GET', '/admin/stock/low-count'),
    enabled: hasVenue && hasPermission(user.role, 'stock:manage'),
    refetchInterval: 120_000,
  });
  const badges: Record<string, number> = {
    reservations: pendingBookings.data?.count ?? 0,
    stock: lowStock.data?.count ?? 0,
  };

  const allowed = (items: NavItem[]) =>
    items.filter((item) => hasPermission(user.role, item.permission));
  const groups = [
    { key: 'groupPlatform', items: allowed(PLATFORM_NAV) },
    { key: 'groupVenue', items: hasVenue ? allowed(VENUE_NAV) : [] },
  ].filter((g) => g.items.length > 0);
  const showGroups = groups.length > 1;
  const venueName = venue.data?.name ?? (hasVenue ? '' : t('platformName'));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-line bg-header px-3 pt-2 print:hidden lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-0 lg:border-r lg:border-b-0 lg:p-0">
        <div className="mr-auto flex min-w-0 items-center gap-3 lg:mr-0 lg:border-b lg:border-line lg:px-4 lg:py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
            <Coffee size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight">{venueName || '\u00a0'}</p>
            <p className="truncate text-xs font-medium text-muted">QR Pay Menu</p>
          </div>
        </div>

        <nav
          aria-label={t('sections')}
          className="no-scrollbar order-last -mx-3 flex w-[calc(100%+1.5rem)] gap-1 overflow-x-auto px-3 pt-1 pb-2 lg:order-none lg:mx-0 lg:w-auto lg:flex-1 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:p-3"
        >
          {groups.map((group) => (
            <div key={group.key} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
              {showGroups && (
                <p
                  aria-hidden
                  className="hidden px-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase lg:block"
                >
                  {t(group.key)}
                </p>
              )}
              {group.items.map(({ href, key, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-semibold lg:min-h-10 ${
                      active
                        ? 'bg-accent text-on-accent'
                        : 'text-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <Icon size={18} aria-hidden className="hidden shrink-0 sm:block" />
                    {t(`nav.${key}`)}
                    {(badges[key] ?? 0) > 0 && (
                      <span
                        aria-label={t(key === 'stock' ? 'nav.low' : 'nav.waiting', {
                          count: badges[key] ?? 0,
                        })}
                        className={`ml-auto grid min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${
                          active ? 'bg-on-accent text-accent' : 'bg-brand text-white'
                        }`}
                      >
                        {badges[key]}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-2 lg:grid lg:grid-cols-[1fr_auto_auto] lg:border-t lg:border-line lg:p-3">
          <div className="hidden min-w-0 lg:col-span-3 lg:mb-2 lg:block lg:px-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{t(`staff.role.${user.role}`)}</p>
          </div>
          <LanguageSwitch />
          <ThemeSwitch />
          <button
            type="button"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
            aria-label={t('signOut')}
            title={t('signOut')}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink hover:border-ink disabled:opacity-50"
          >
            <LogOut size={18} aria-hidden />
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        {hasVenue || onPlatformPage ? children : <Skeleton />}
      </div>
    </div>
  );
}

export function PageBody({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid w-full max-w-6xl content-start gap-5 p-4 pb-16 lg:p-8">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="mr-auto text-2xl font-bold tracking-tight lg:text-3xl">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}

export const cardClass = 'rounded-2xl border border-line bg-surface shadow-sm shadow-ink/5';
