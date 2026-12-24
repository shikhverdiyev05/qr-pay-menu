'use client';

import {
  OFFLINE_PAYMENT_TYPES,
  PAYMENT_TYPES,
  moneyInput,
  parseMoney,
  type VenueSettingsInput,
  type VenueView,
} from '@qrpay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/admin/auth-form';
import { ImageUpload } from '@/components/admin/image-upload';
import { Gate, PageBody, cardClass, useVenue } from '@/components/admin/shell';
import { Button, ErrorText, Notice, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';

export default function SettingsPage() {
  return (
    <Gate permission="venue:update">
      <Settings />
    </Gate>
  );
}

function Settings() {
  const t = useTranslations('admin.settings');
  const client = useQueryClient();
  const { data, error } = useVenue();
  if (!data) return error ? <Notice title={t('loadFailed')} /> : <Skeleton />;
  const reload = () => void client.invalidateQueries({ queryKey: ['venue'] });
  return (
    <PageBody title={t('title')}>
      <section className={`grid gap-3 p-4 ${cardClass}`}>
        <h2 className="text-lg font-semibold">{t('logo')}</h2>
        <ImageUpload url={data.logoUrl} path="/admin/venue/logo" onUploaded={reload} />
      </section>
      <SettingsForm key={data.id} venue={data} onSaved={reload} />
    </PageBody>
  );
}

// Monday first. Day 0 is Sunday.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DEFAULT_COLOR = '#14543f';

function SettingsForm({ venue, onSaved }: { venue: VenueView; onSaved: () => void }) {
  const t = useTranslations('admin.settings');
  const common = useTranslations('admin');
  const payment = useTranslations('payment');
  const [name, setName] = useState(venue.name);
  const [address, setAddress] = useState(venue.address ?? '');
  const [phone, setPhone] = useState(venue.phone ?? '');
  const [email, setEmail] = useState(venue.email ?? '');
  const [instagram, setInstagram] = useState(venue.instagram ?? '');
  const [about, setAbout] = useState(venue.about ?? '');
  const [mapUrl, setMapUrl] = useState(venue.mapUrl ?? '');
  const [color, setColor] = useState(venue.primaryColor);
  // Basis points and "10,50" percent differ by the same factor as qəpik and manat.
  const [fee, setFee] = useState(moneyInput(venue.serviceFeeBps));
  const [types, setTypes] = useState(venue.paymentTypes);
  const [isOpen, setIsOpen] = useState(venue.status === 'active');
  const [hours, setHours] = useState(venue.workingHours);
  const feeBps = parseMoney(fee);
  const validFee = feeBps !== null && feeBps <= 10_000;

  const save = useMutation({
    mutationFn: (body: VenueSettingsInput) => authed('PUT', '/admin/venue', body),
    onSuccess: onSaved,
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validFee) return;
    save.mutate({
      name,
      address: address.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      instagram: instagram.trim().replace(/^@/, '') || null,
      about: about.trim() || null,
      mapUrl: mapUrl.trim() || null,
      primaryColor: color,
      serviceFeeBps: feeBps,
      paymentTypes: types,
      status: isOpen ? 'active' : 'closed',
      workingHours: hours,
    });
  }
  const timeInput = 'min-h-11 rounded-xl border border-line bg-bg px-2';
  const check = 'size-5 accent-(--accent)';

  return (
    <form onSubmit={submit} className="grid gap-5">
      <section className={`grid gap-4 p-4 ${cardClass}`}>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className={check}
            checked={isOpen}
            onChange={(e) => setIsOpen(e.target.checked)}
          />
          {t('acceptOrders')}
        </label>
        <Field
          label={t('name')}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label={t('address')}
          value={address}
          maxLength={300}
          required={false}
          onChange={(e) => setAddress(e.target.value)}
        />
        <label className="grid gap-2 font-semibold">
          {t('mapUrl')}
          <input
            type="url"
            value={mapUrl}
            maxLength={500}
            placeholder="https://maps.app.goo.gl/..."
            onChange={(e) => setMapUrl(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-line bg-bg px-3 font-normal text-ink"
          />
          <span className="text-sm font-normal text-muted">
            {t('mapUrlHint')}
            {mapUrl.trim() && (
              <>
                {' '}
                <a
                  href={mapUrl.trim()}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ink underline"
                >
                  {t('mapUrlCheck')}
                </a>
              </>
            )}
          </span>
        </label>
        <Field
          label={t('phone')}
          type="tel"
          value={phone}
          maxLength={30}
          pattern="\+?[\d\s()\-]{5,30}"
          required={false}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Field
          label={t('email')}
          type="email"
          value={email}
          maxLength={254}
          required={false}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label={t('instagram')}
          value={instagram}
          maxLength={31}
          pattern="@?[A-Za-z0-9._]{1,30}"
          required={false}
          onChange={(e) => setInstagram(e.target.value)}
        />
        <label className="grid gap-2 font-semibold">
          {t('about')}
          <textarea
            value={about}
            maxLength={1000}
            rows={4}
            onChange={(e) => setAbout(e.target.value)}
            className="w-full rounded-xl border border-line bg-bg px-3 py-2 font-normal text-ink"
          />
          <span className="text-sm font-normal text-muted">{t('aboutHint')}</span>
        </label>
        <Field
          label={t('serviceFee')}
          inputMode="decimal"
          value={fee}
          aria-invalid={!validFee}
          onChange={(e) => setFee(e.target.value)}
        />
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-2 font-semibold">
            {t('color')}
            <input
              type="color"
              value={color ?? DEFAULT_COLOR}
              onChange={(e) => setColor(e.target.value)}
              className="h-11 w-20 cursor-pointer rounded-xl border border-line bg-bg p-1"
            />
          </label>
          {color && (
            <Button variant="secondary" onClick={() => setColor(null)}>
              {t('defaultColor')}
            </Button>
          )}
        </div>
      </section>
      <fieldset className={`grid gap-1 p-4 ${cardClass}`}>
        <legend className="sr-only">{t('payments')}</legend>
        <p className="text-lg font-semibold">{t('payments')}</p>
        {(venue.onlineAvailable ? PAYMENT_TYPES : OFFLINE_PAYMENT_TYPES).map((type) => (
          <label key={type} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className={check}
              checked={types.includes(type)}
              onChange={(e) =>
                setTypes(e.target.checked ? [...types, type] : types.filter((x) => x !== type))
              }
            />
            {payment(type)}
          </label>
        ))}
        {!venue.onlineAvailable && <p className="text-sm text-muted">{t('onlineLater')}</p>}
      </fieldset>
      <fieldset className={`grid gap-1 p-4 ${cardClass}`}>
        <legend className="sr-only">{t('hours')}</legend>
        <p className="text-lg font-semibold">{t('hours')}</p>
        <p className="mb-2 text-sm text-muted">{t('hoursHint')}</p>
        {WEEK.map((day) => {
          const entry = hours.find((h) => h.day === day);
          const others = hours.filter((h) => h !== entry);
          const label = t(`day.${day}`);
          return (
            <div key={day} className="flex min-h-12 flex-wrap items-center gap-3">
              <label className="flex w-44 items-center gap-3">
                <input
                  type="checkbox"
                  className={check}
                  checked={Boolean(entry)}
                  onChange={() =>
                    setHours(entry ? others : [...hours, { day, open: '09:00', close: '22:00' }])
                  }
                />
                {label}
              </label>
              {entry ? (
                <>
                  <input
                    type="time"
                    required
                    aria-label={t('opens', { day: label })}
                    value={entry.open}
                    className={timeInput}
                    onChange={(e) => setHours([...others, { ...entry, open: e.target.value }])}
                  />
                  <span aria-hidden>–</span>
                  <input
                    type="time"
                    required
                    aria-label={t('closes', { day: label })}
                    value={entry.close}
                    className={timeInput}
                    onChange={(e) => setHours([...others, { ...entry, close: e.target.value }])}
                  />
                </>
              ) : (
                <span className="text-muted">{t('dayOff')}</span>
              )}
            </div>
          );
        })}
      </fieldset>
      <ErrorText error={save.error} />
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={save.isPending || !validFee || types.length === 0}>
          {common('save')}
        </Button>
        {save.isSuccess && <p role="status">{t('saved')}</p>}
      </div>
    </form>
  );
}
