'use client';

import { hasPermission, type Permission, type SessionUser, type VenueView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { authed, chosenVenue } from '@/lib/api';
import { LanguageSwitch } from '../language-switch';
import { Button, Notice, Skeleton } from '../ui';
import { useMe } from './use-me';

const NAV: { href: string; key: string; permission: Permission }[] = [
  { href: '/admin', key: 'orders', permission: 'order:read' },
  { href: '/admin/menu', key: 'menu', permission: 'menu:manage' },
  { href: '/admin/tables', key: 'tables', permission: 'table:manage' },
  { href: '/admin/payments', key: 'payments', permission: 'payment:read' },
  { href: '/admin/reports', key: 'reports', permission: 'report:read' },
  { href: '/admin/staff', key: 'staff', permission: 'user:manage' },
  { href: '/admin/settings', key: 'settings', permission: 'venue:update' },
  { href: '/admin/audit', key: 'audit', permission: 'audit:read' },
  { href: '/admin/venues', key: 'venues', permission: 'venue:create' },
];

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
  const choosing = pathname === '/admin/venues';
  const hasVenue = user.role !== 'super_admin' || chosenVenue.get() !== null;
  const venue = useVenue(hasVenue);
  useEffect(() => {
    if (!hasVenue && !choosing) router.replace('/admin/venues');
  }, [hasVenue, choosing, router]);

  const logout = useMutation({
    mutationFn: () => authed('POST', '/auth/logout'),
    onSuccess: () => {
      chosenVenue.clear();
      client.clear();
      router.replace('/admin/login');
    },
  });

  const links = NAV.filter(
    (item) =>
      hasPermission(user.role, item.permission) && (hasVenue || item.href === '/admin/venues'),
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface print:hidden">
        <div className="flex items-center gap-3 px-4 py-2">
          <p className="mr-auto text-lg font-bold">{venue.data?.name ?? 'QR Pay Menu'}</p>
          <LanguageSwitch />
          <Button variant="secondary" disabled={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut size={18} /> {t('signOut')}
          </Button>
        </div>
        <nav aria-label={t('sections')} className="flex gap-1 overflow-x-auto px-2">
          {links.map(({ href, key }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className={`grid min-h-11 shrink-0 place-items-center border-b-2 px-3 ${
                pathname === href
                  ? 'border-accent font-semibold'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
      </header>
      {hasVenue || choosing ? children : <Skeleton />}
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
    <main className="mx-auto grid w-full max-w-5xl content-start gap-5 p-4 pb-16">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <h1 className="mr-auto text-2xl font-bold">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}

export const cardClass = 'rounded-2xl border border-line bg-surface';
