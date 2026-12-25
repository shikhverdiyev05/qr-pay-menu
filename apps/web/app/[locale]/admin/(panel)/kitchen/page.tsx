'use client';

import { pickText, type OrderView } from '@qrpay/shared';
import { Bell, BellOff, ChefHat, Maximize, Minimize } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { KitchenTicket, ReadyTicket, acceptedAt } from '@/components/admin/kitchen-ticket';
import { Gate } from '@/components/admin/shell';
import { useBoard, useNow } from '@/components/admin/use-board';
import { useChime } from '@/components/admin/use-chime';
import { useFullscreen, useStored, useWakeLock } from '@/components/admin/use-kitchen-screen';
import { Button, Notice, Skeleton, useErrorText } from '@/components/ui';
import { Link } from '@/i18n/navigation';

const LATE_AFTER = [5, 10, 15, 20, 30] as const;
type LateAfter = (typeof LATE_AFTER)[number];
const isLateAfter = (v: unknown): v is LateAfter => (LATE_AFTER as readonly unknown[]).includes(v);

/** Lines already made, by order: positions in its item list. */
type Made = Record<string, number[]>;
const isMade = (v: unknown): v is Made =>
  typeof v === 'object' && v !== null && Object.values(v).every(Array.isArray);

export default function KitchenPage() {
  return (
    <Gate permission="order:update_status">
      <Kitchen />
    </Gate>
  );
}

function Kitchen() {
  const t = useTranslations('admin');
  const k = useTranslations('admin.kitchen');
  const errorText = useErrorText();
  const { board, connected, apply, reload } = useBoard();
  const now = useNow();
  const chime = useChime();
  const screen = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(screen);
  const [lateAfter, setLateAfter] = useStored<LateAfter>('qp_kitchen_late', 15, isLateAfter);
  const [made, setMade] = useStored<Made>('qp_kitchen_made', {}, isMade);
  useWakeLock();

  const orders = board.data ?? [];
  const waiting = orders.filter((o) => o.status === 'pending').length;
  const queue = orders
    .filter((o) => o.status === 'confirmed' || o.status === 'preparing')
    .sort((a, b) => acceptedAt(a) - acceptedAt(b));
  const ready = orders.filter((o) => o.status === 'ready');
  useNewTicket(board.data && queue.map((o) => o.id), chime.play);

  const toggleLine = (order: OrderView, line: number) => {
    const lines = made[order.id] ?? [];
    // Orders that left the screen are forgotten here.
    const open = Object.fromEntries(
      Object.entries(made).filter(([id]) => orders.some((o) => o.id === id)),
    );
    setMade({
      ...open,
      [order.id]: lines.includes(line) ? lines.filter((l) => l !== line) : [...lines, line],
    });
  };

  return (
    <div ref={screen} className="flex flex-1 flex-col gap-4 overflow-y-auto bg-bg p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t('nav.kitchen')}</h1>
        <p role="status" className="mr-auto text-sm text-muted">
          {connected ? t('live') : t('reconnecting')}
        </p>
        <label className="flex items-center gap-2 text-sm font-medium">
          {k('lateAfter')}
          <select
            value={lateAfter}
            onChange={(e) => setLateAfter(Number(e.target.value) as LateAfter)}
            className="min-h-11 rounded-xl border border-line bg-surface px-3 font-semibold"
          >
            {LATE_AFTER.map((count) => (
              <option key={count} value={count}>
                {t('minutes', { count })}
              </option>
            ))}
          </select>
        </label>
        <Button variant={chime.enabled ? 'secondary' : 'primary'} onClick={chime.toggle}>
          {chime.enabled ? <Bell size={18} /> : <BellOff size={18} />}
          {chime.enabled ? t('soundOn') : t('turnSoundOn')}
        </Button>
        {fullscreen.supported && (
          <Button variant="secondary" onClick={fullscreen.toggle}>
            {fullscreen.active ? <Minimize size={18} /> : <Maximize size={18} />}
            {fullscreen.active ? k('exitFullscreen') : k('fullscreen')}
          </Button>
        )}
      </div>

      {waiting > 0 && (
        <Link
          href="/admin"
          className="rounded-2xl border-2 border-accent bg-surface p-3 text-lg font-semibold"
        >
          {k('waiting', { count: waiting })}
        </Link>
      )}
      {!board.data && !board.error && <Skeleton />}
      {!board.data && board.error && (
        <Notice
          title={errorText(board.error)}
          action={<Button onClick={reload}>{t('retry')}</Button>}
        />
      )}
      {board.data && queue.length === 0 && (
        <Notice icon={<ChefHat size={56} />} title={k('empty')}>
          {k('emptyText')}
        </Notice>
      )}
      {queue.length > 0 && (
        <>
          <Totals orders={queue} made={made} />
          <main>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(19rem,100%),1fr))] items-start gap-4">
              {queue.map((order) => (
                <KitchenTicket
                  key={order.id}
                  order={order}
                  now={now}
                  lateAfter={lateAfter}
                  made={made[order.id] ?? []}
                  onToggleLine={(line) => toggleLine(order, line)}
                  onChanged={apply}
                  onConflict={reload}
                />
              ))}
            </ul>
          </main>
        </>
      )}
      {ready.length > 0 && (
        <section aria-label={k('ready')} className="mt-auto border-t border-line pt-4">
          <h2 className="mb-3 text-lg font-bold">
            {k('ready')} <span className="text-muted tabular-nums">{ready.length}</span>
          </h2>
          <ul className="flex flex-wrap gap-3">
            {ready.map((order) => (
              <ReadyTicket key={order.id} order={order} onChanged={apply} onConflict={reload} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** How many of each product are still to be made, so equal ones can be made together. */
function Totals({ orders, made }: { orders: OrderView[]; made: Made }) {
  const k = useTranslations('admin.kitchen');
  const locale = useLocale();
  const totals = new Map<string, number>();
  for (const order of orders) {
    order.items.forEach((item, i) => {
      if (made[order.id]?.includes(i)) return;
      const name = pickText(item.name, locale);
      totals.set(name, (totals.get(name) ?? 0) + item.quantity);
    });
  }
  if (totals.size === 0) return null;
  return (
    <section aria-label={k('totals')}>
      <h2 className="mb-2 text-sm font-semibold text-muted">{k('totals')}</h2>
      <ul className="flex flex-wrap gap-2">
        {[...totals]
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => (
            <li key={name} className="rounded-xl bg-header px-3 py-1.5 font-medium">
              <span className="font-bold tabular-nums">{count} ×</span> {name}
            </li>
          ))}
      </ul>
    </section>
  );
}

/**
 * Rings when an order reaches the kitchen, whether by an event or by polling. The orders already
 * there when the screen opens stay silent.
 */
function useNewTicket(ids: string[] | undefined, ring: () => void): void {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!ids) return;
    if (seen.current && ids.some((id) => !seen.current?.has(id))) ring();
    seen.current = new Set([...(seen.current ?? []), ...ids]);
  });
}
