'use client';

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
          className="mx-auto flex max-w-2xl flex-wrap items-center gap-3 border-t border-line bg-surface p-4 text-sm print:hidden"
        >
          <p className="flex-1 basis-60">
            {t('cookieText')}{' '}
            <Link href="/legal/cookies" className="underline">
              {t('cookieMore')}
            </Link>
          </p>
          <Button
            variant="secondary"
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
