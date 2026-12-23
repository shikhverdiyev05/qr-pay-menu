import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export function BackHeader({ title, detail }: { title: string; detail?: string }) {
  const t = useTranslations('customer');
  return (
    <header className="flex items-center gap-2 border-b border-line px-2 py-3">
      <Link
        href="/menu"
        aria-label={t('toMenu')}
        className="grid size-11 place-items-center rounded-xl hover:bg-surface"
      >
        <ArrowLeft size={22} />
      </Link>
      <h1 className="text-xl font-bold">
        {title}
        {detail && <span className="font-normal text-muted"> · {detail}</span>}
      </h1>
    </header>
  );
}
