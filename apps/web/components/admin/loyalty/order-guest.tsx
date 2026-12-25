'use client';

import {
  canSettleOffline,
  type CustomerView,
  type LoyaltySettings,
  type OrderView,
} from '@qrpay/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { CustomerSheet, type GuestChoice } from './customer-sheet';
import { useLoyalty } from './use-loyalty';

/** The regular guest of an order: shown while the order can still get one. */
export function OrderGuest({
  order,
  onChanged,
}: {
  order: OrderView;
  onChanged: (order: OrderView) => void;
}) {
  const t = useTranslations('admin.loyalty');
  const rules = useLoyalty().data;
  const [open, setOpen] = useState(false);
  const unpaid = canSettleOffline(order.status, order.paymentStatus, order.paymentType);
  const earnOnly = order.paymentStatus === 'paid' && !order.loyalty;
  // A guest already on the order can be taken off after the programme is turned off.
  if (!rules || !(unpaid || earnOnly) || !(rules.isActive || order.loyalty)) return null;
  return (
    <>
      <Button
        variant="secondary"
        className="w-full whitespace-nowrap"
        onClick={() => setOpen(true)}
      >
        {t(order.loyalty ? 'guestChange' : 'guestAdd')}
      </Button>
      {open && (
        <GuestOfOrder
          order={order}
          rules={rules}
          earnOnly={earnOnly}
          onChanged={(updated) => {
            setOpen(false);
            onChanged(updated);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function GuestOfOrder({
  order,
  rules,
  earnOnly,
  onChanged,
  onClose,
}: {
  order: OrderView;
  rules: LoyaltySettings;
  earnOnly: boolean;
  onChanged: (order: OrderView) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.loyalty');
  const guest = useQuery({
    queryKey: ['loyalty', 'order', order.id],
    queryFn: () => authed<CustomerView | null>('GET', `/admin/orders/${order.id}/customer`),
    enabled: order.loyalty !== null,
    staleTime: 0,
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: (choice: GuestChoice | null) =>
      authed<OrderView>('PUT', `/admin/orders/${order.id}/customer`, {
        customer: choice && { id: choice.customer.id, bonus: choice.bonus },
      }),
    onSuccess: onChanged,
  });
  if (order.loyalty && guest.isPending) {
    return (
      <Sheet title={t('guest')} onClose={onClose}>
        <Skeleton rows={2} />
      </Sheet>
    );
  }
  return (
    <CustomerSheet
      net={order.subtotal - (order.discount?.amount ?? 0)}
      rules={rules}
      current={
        order.loyalty && guest.data ? { customer: guest.data, bonus: order.loyalty.bonus } : null
      }
      earnOnly={earnOnly}
      pending={save.isPending}
      error={save.error ?? guest.error}
      onSave={(choice) => save.mutate(choice)}
      onClose={onClose}
    />
  );
}
