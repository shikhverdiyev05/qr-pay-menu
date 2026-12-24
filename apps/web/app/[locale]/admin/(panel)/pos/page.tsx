'use client';

import { hasPermission, moneyInput, type ShiftView } from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { MoneyField, useMoney } from '@/components/admin/pos/money-field';
import { Sale } from '@/components/admin/pos/sale';
import { ShiftHistory, ShiftPanel, ShiftReport } from '@/components/admin/pos/shift';
import { Gate, PageBody, cardClass, useUser } from '@/components/admin/shell';
import { Button, ErrorText, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';

export default function PosPage() {
  return (
    <Gate permission="pos:use">
      <Register />
    </Gate>
  );
}

type Tab = 'sale' | 'shift' | 'history';

function Register() {
  const t = useTranslations('admin.pos');
  const user = useUser();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('sale');
  /** The Z report just made, shown until the cashier leaves it. */
  const [closed, setClosed] = useState<ShiftView | null>(null);
  const shift = useQuery({
    queryKey: ['shift'],
    queryFn: () => authed<ShiftView | null>('GET', '/admin/pos/shift'),
    // Another till or the order board may take payments in the same shift.
    refetchInterval: 30_000,
  });
  const setShift = (next: ShiftView | null) => client.setQueryData(['shift'], next);
  const tabs: Tab[] = hasPermission(user.role, 'report:read')
    ? ['sale', 'shift', 'history']
    : ['sale', 'shift'];

  return (
    <PageBody
      title={t('title')}
      actions={
        <div role="group" aria-label={t('title')} className="flex flex-wrap gap-2">
          {tabs.map((key) => (
            <Button
              key={key}
              variant={tab === key ? 'primary' : 'secondary'}
              aria-pressed={tab === key}
              onClick={() => {
                setTab(key);
                setClosed(null);
              }}
            >
              {t(`tabs.${key}`)}
            </Button>
          ))}
        </div>
      }
    >
      <ErrorText error={shift.error} />
      {shift.data === undefined && !shift.error && <Skeleton />}
      {tab === 'history' ? (
        <ShiftHistory />
      ) : closed ? (
        <ShiftReport shift={closed} title={t('closed')} />
      ) : shift.data === null ? (
        <OpenShift onOpened={setShift} />
      ) : (
        shift.data && (
          <>
            {/* Stays mounted, so a look at the shift does not lose a half-entered sale. */}
            <div hidden={tab !== 'sale'}>
              <Sale onSold={() => void client.invalidateQueries({ queryKey: ['shift'] })} />
            </div>
            {tab === 'shift' && (
              <ShiftPanel
                shift={shift.data}
                onChanged={setShift}
                onClosed={(report) => {
                  setClosed(report);
                  setShift(null);
                  void client.invalidateQueries({ queryKey: ['shifts'] });
                }}
              />
            )}
          </>
        )
      )}
    </PageBody>
  );
}

function OpenShift({ onOpened }: { onOpened: (shift: ShiftView) => void }) {
  const t = useTranslations('admin.pos');
  const cash = useMoney(moneyInput(0));
  const open = useMutation({
    mutationFn: () =>
      authed<ShiftView>('POST', '/admin/pos/shift/open', { openingCash: cash.amount }),
    onSuccess: onOpened,
  });
  return (
    <form
      className={`mx-auto grid w-full max-w-md gap-4 p-6 ${cardClass}`}
      onSubmit={(e) => {
        e.preventDefault();
        open.mutate();
      }}
    >
      <h2 className="text-xl font-bold">{t('openTitle')}</h2>
      <p className="text-muted">{t('openText')}</p>
      <MoneyField label={t('openingCash')} money={cash} autoFocus />
      <ErrorText error={open.error} />
      <Button type="submit" disabled={open.isPending || cash.amount === null}>
        {t('openShift')}
      </Button>
    </form>
  );
}
