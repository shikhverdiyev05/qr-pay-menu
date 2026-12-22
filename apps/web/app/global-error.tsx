'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/monitoring';
import './globals.css';

/** Replaces the whole page, so translations are not available here. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="az">
      <body>
        <main className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-4 p-6 text-center">
          <h1 className="text-xl font-semibold">Nəsə alınmadı</h1>
          <p>Something went wrong · Что-то пошло не так</p>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 rounded-xl bg-accent px-4 font-medium text-on-accent"
          >
            Yenidən cəhd et
          </button>
        </main>
      </body>
    </html>
  );
}
