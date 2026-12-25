import type { Permission } from '@qrpay/shared';
import {
  BarChart3,
  Calculator,
  CalendarDays,
  ChefHat,
  ClipboardList,
  Clock,
  ConciergeBell,
  CreditCard,
  Gift,
  Globe2,
  History,
  Package,
  PiggyBank,
  QrCode,
  Settings,
  SlidersHorizontal,
  Store,
  Truck,
  UtensilsCrossed,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  key: string;
  permission: Permission;
  icon: LucideIcon;
}
export interface NavSection {
  key: string;
  items: NavItem[];
}
export interface NavArea {
  key: 'daily' | 'manage';
  icon: LucideIcon;
  sections: NavSection[];
}

/** Across all venues: only the platform admin, and usable before a venue is chosen. */
const PLATFORM: NavSection = {
  key: 'platform',
  items: [
    { href: '/admin/platform', key: 'platform', permission: 'venue:create', icon: Globe2 },
    { href: '/admin/venues', key: 'venues', permission: 'venue:create', icon: Store },
  ],
};
export const PLATFORM_PAGES = PLATFORM.items.map((i) => i.href);

/** What is used all day at the counter, and what the business is run with. */
export const NAV_AREAS: NavArea[] = [
  {
    key: 'daily',
    icon: ConciergeBell,
    sections: [
      {
        key: 'service',
        items: [
          { href: '/admin', key: 'orders', permission: 'order:read', icon: ClipboardList },
          {
            href: '/admin/kitchen',
            key: 'kitchen',
            permission: 'order:update_status',
            icon: ChefHat,
          },
          { href: '/admin/pos', key: 'pos', permission: 'pos:use', icon: Calculator },
          {
            href: '/admin/reservations',
            key: 'reservations',
            permission: 'reservation:manage',
            icon: CalendarDays,
          },
          { href: '/admin/work', key: 'work', permission: 'work:use', icon: Clock },
        ],
      },
    ],
  },
  {
    key: 'manage',
    icon: SlidersHorizontal,
    sections: [
      PLATFORM,
      {
        key: 'results',
        items: [
          { href: '/admin/reports', key: 'reports', permission: 'report:read', icon: BarChart3 },
          { href: '/admin/finance', key: 'finance', permission: 'finance:manage', icon: PiggyBank },
          {
            href: '/admin/payments',
            key: 'payments',
            permission: 'payment:read',
            icon: CreditCard,
          },
        ],
      },
      {
        key: 'supply',
        items: [
          { href: '/admin/stock', key: 'stock', permission: 'stock:manage', icon: Package },
          { href: '/admin/purchasing', key: 'purchasing', permission: 'stock:manage', icon: Truck },
        ],
      },
      {
        key: 'guests',
        items: [
          { href: '/admin/menu', key: 'menu', permission: 'menu:manage', icon: UtensilsCrossed },
          { href: '/admin/tables', key: 'tables', permission: 'table:manage', icon: QrCode },
          { href: '/admin/customers', key: 'loyalty', permission: 'loyalty:manage', icon: Gift },
        ],
      },
      {
        key: 'venue',
        items: [
          { href: '/admin/staff', key: 'staff', permission: 'user:manage', icon: Users },
          { href: '/admin/settings', key: 'settings', permission: 'venue:update', icon: Settings },
          { href: '/admin/audit', key: 'audit', permission: 'audit:read', icon: History },
        ],
      },
    ],
  },
];

/** The areas and sections a person may see. Before a venue is chosen, only the platform. */
export function visibleAreas(can: (p: Permission) => boolean, hasVenue: boolean): NavArea[] {
  return NAV_AREAS.map((area) => ({
    ...area,
    sections: area.sections
      .filter((s) => hasVenue || s === PLATFORM)
      .map((s) => ({ ...s, items: s.items.filter((i) => can(i.permission)) }))
      .filter((s) => s.items.length > 0),
  })).filter((a) => a.sections.length > 0);
}
