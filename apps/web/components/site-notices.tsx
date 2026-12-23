'use client';

import { Cookie } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Link } from '@/i18n/navigation';
import { Button } from './ui';

const COOKIE_KEY = 'qp_cookie_notice';

function subscribe(update: () => void) {
  const events = ['online', 'offline', 'storage'];
  events.forEach((e) => window.addEventListener(e, update));
  return () => events.forEach((e) => window.removeEventListener(e, update));
}

export function SiteNotices() {
  const t = useTranslations('system');
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const seen = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(COOKIE_KEY) !== null,
    () => true,
  );
  return (
    <>
      {!online && (
        <p
          role="alert"
          className="fixed inset-x-0 top-0 z-20 bg-danger px-4 py-2 text-center font-medium text-bg"
        >
          {t('offline')}
        </p>
      )}
      {!seen && (
        <aside
          aria-label={t('cookieTitle')}
          className="notice-pop fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 grid gap-3 rounded-2xl border border-line bg-surface p-4 text-sm shadow-xl shadow-ink/10 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96 print:hidden"
        >
          <div className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-header text-brand">
              <Cookie size={18} aria-hidden />
            </span>
            <p className="leading-relaxed">
              {t('cookieText')}{' '}
              <Link href="/legal/cookies" className="font-semibold underline underline-offset-2">
                {t('cookieMore')}
              </Link>
            </p>
          </div>
          <Button
            className="w-full"
            onClick={() => {
              localStorage.setItem(COOKIE_KEY, '1');
              window.dispatchEvent(new Event('storage'));
            }}
          >
            {t('cookieOk')}
          </Button>
        </aside>
      )}
    </>
  );
}
