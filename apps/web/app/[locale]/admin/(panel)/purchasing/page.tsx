'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Gate, PageBody } from '@/components/admin/shell';
import { Purchases } from '@/components/admin/stock/purchases';
import { Suppliers } from '@/components/admin/stock/suppliers';
import { Tabs } from '@/components/admin/tabs';

const TABS = ['purchases', 'suppliers'] as const;

export default function PurchasingPage() {
  return (
    <Gate permission="stock:manage">
      <Purchasing />
    </Gate>
  );
}

function Purchasing() {
  const t = useTranslations('admin.purchasing');
  const [tab, setTab] = useState<(typeof TABS)[number]>('purchases');
  return (
    <PageBody
      title={t('title')}
      actions={
        <Tabs
          label={t('title')}
          options={TABS.map((key) => ({ key, label: t(`tabs.${key}`) }))}
          value={tab}
          onChange={setTab}
        />
      }
    >
      {tab === 'purchases' && <Purchases onAddSupplier={() => setTab('suppliers')} />}
      {tab === 'suppliers' && <Suppliers />}
    </PageBody>
  );
}
