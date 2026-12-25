'use client';

import {
  LOCALES,
  MAX_REPORT_RECIPIENTS,
  type DailyReportSettings,
  type DailyReportSettingsView,
  type DailyReportView,
  type Locale,
} from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Field } from '../auth-form';
import { cardClass, useUser } from '../shell';

const PATH = '/admin/finance/daily-report';
const KEY = ['finance', 'daily-report'];

/** The report that is e-mailed after every day. */
export function DailyReport() {
  const { data, error } = useQuery({
    queryKey: KEY,
    queryFn: () => authed<DailyReportSettingsView>('GET', PATH),
  });
  if (!data) return error ? <ErrorText error={error} /> : <Skeleton rows={1} />;
  return <Settings saved={data} />;
}

const LANGUAGES: Record<Locale, string> = { az: 'Azərbaycanca', en: 'English', ru: 'Русский' };
const split = (text: string) => text.split(/[\s,;]+/).filter(Boolean);

function Settings({ saved }: { saved: DailyReportSettingsView }) {
  const t = useTranslations('admin.finance.daily');
  const common = useTranslations('admin');
  const dates = useDates();
  const user = useUser();
  const client = useQueryClient();
  const [isActive, setActive] = useState(saved.isActive);
  const [emails, setEmails] = useState(saved.recipients.join(', ') || user.email);
  const [locale, setLocale] = useState<Locale>(saved.locale);
  const [isPreview, setPreview] = useState(false);
  const save = useMutation({
    mutationFn: (input: DailyReportSettings) => authed<DailyReportSettingsView>('PUT', PATH, input),
    onSuccess: (view) => {
      client.setQueryData(KEY, view);
      setEmails(view.recipients.join(', '));
    },
  });
  const test = useMutation({ mutationFn: () => authed('POST', `${PATH}/test`) });
  const recipients = split(emails);
  const changed =
    isActive !== saved.isActive ||
    locale !== saved.locale ||
    recipients.join() !== saved.recipients.join();
  return (
    <section aria-labelledby="daily-report" className={`grid gap-4 p-4 lg:p-6 ${cardClass}`}>
      <div className="grid gap-1">
        <h2 id="daily-report" className="text-lg font-bold">
          {t('title')}
        </h2>
        <p className="text-sm text-muted">{t('about')}</p>
      </div>
      {!saved.isReady && (
        <p className="flex items-start gap-3">
          <AlertTriangle size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />
          {t('notReady')}
        </p>
      )}
      <form
        className="grid gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          test.reset();
          save.mutate({ isActive, recipients, locale });
        }}
      >
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={isActive}
            onChange={(e) => setActive(e.target.checked)}
          />
          {t('active')}
        </label>
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-1">
            <Field
              label={t('recipients')}
              inputMode="email"
              autoComplete="email"
              maxLength={800}
              value={emails}
              onChange={(e) => setEmails(e.target.value)}
            />
            <p className="text-sm text-muted">{t('several', { max: MAX_REPORT_RECIPIENTS })}</p>
          </div>
          <label className="grid gap-2 font-semibold">
            {t('language')}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
            >
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGES[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ErrorText error={save.error ?? test.error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!changed || save.isPending}>
            {common('save')}
          </Button>
          <Button variant="secondary" onClick={() => setPreview(true)}>
            {t('preview')}
          </Button>
          {saved.isReady && saved.recipients.length > 0 && (
            <Button
              variant="secondary"
              disabled={changed || test.isPending}
              onClick={() => test.mutate()}
            >
              {t('test')}
            </Button>
          )}
        </div>
        <p role="status" className="text-sm empty:hidden">
          {test.isSuccess
            ? t('testSent')
            : saved.lastSentAt && t('lastSent', { date: dates.dateTime(saved.lastSentAt) })}
        </p>
      </form>
      {isPreview && <Preview locale={locale} onClose={() => setPreview(false)} />}
    </section>
  );
}

function Preview({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const t = useTranslations('admin.finance.daily');
  const common = useTranslations('admin');
  const { data, error } = useQuery({
    queryKey: [...KEY, 'preview', locale],
    queryFn: () => authed<DailyReportView>('GET', `${PATH}/preview?locale=${locale}`),
    staleTime: 0,
  });
  return (
    <Sheet title={t('preview')} onClose={onClose}>
      <div className="grid gap-5 p-5">
        <ErrorText error={error} />
        {!data && !error && <Skeleton />}
        {data && (
          <div lang={locale} className="grid gap-5">
            <div className="grid gap-1">
              <h2 className="text-xl font-bold break-words">{data.title}</h2>
              {data.note && <p className="text-sm text-muted">{data.note}</p>}
            </div>
            {data.sections.map((s) => (
              <section key={s.title}>
                <h3 className="mb-1 font-bold">{s.title}</h3>
                <dl className="divide-y divide-line border-t border-line">
                  {s.rows.map((r, i) => (
                    <div
                      key={i}
                      className={`flex justify-between gap-4 py-2 ${r.strong ? 'font-bold' : ''}`}
                    >
                      <dt className="min-w-0 break-words">{r.label}</dt>
                      <dd className="shrink-0 text-right tabular-nums">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
        <Button variant="secondary" onClick={onClose}>
          {common('back')}
        </Button>
      </div>
    </Sheet>
  );
}
