'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui';

export function Pager({
  page,
  hasMore,
  onChange,
}: {
  page: number;
  hasMore: boolean;
  onChange: (page: number) => void;
}) {
  const t = useTranslations('admin');
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label={t('pages')} className="flex items-center justify-center gap-4">
      <Button variant="secondary" disabled={page === 1} onClick={() => onChange(page - 1)}>
        {t('newer')}
      </Button>
      <span className="tabular-nums">{page}</span>
      <Button variant="secondary" disabled={!hasMore} onClick={() => onChange(page + 1)}>
        {t('older')}
      </Button>
    </nav>
  );
}
