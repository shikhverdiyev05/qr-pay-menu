'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Gate, PageBody } from '@/components/admin/shell';
import { Ingredients } from '@/components/admin/stock/ingredients';
import { Movements } from '@/components/admin/stock/movements';
import { Purchases } from '@/components/admin/stock/purchases';
import { Recipes } from '@/components/admin/stock/recipes';
import { Suppliers } from '@/components/admin/stock/suppliers';
import { Button } from '@/components/ui';

const TABS = ['ingredients', 'recipes', 'purchases', 'suppliers', 'movements'] as const;

export default function StockPage() {
  return (
    <Gate permission="stock:manage">
      <Stock />
    </Gate>
  );
}

function Stock() {
  const t = useTranslations('admin.stock');
  const [tab, setTab] = useState<(typeof TABS)[number]>('ingredients');
  return (
    <PageBody
      title={t('title')}
      actions={
        <div role="group" aria-label={t('title')} className="flex flex-wrap gap-2">
          {TABS.map((key) => (
            <Button
              key={key}
              variant={tab === key ? 'primary' : 'secondary'}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {t(`tabs.${key}`)}
            </Button>
          ))}
        </div>
      }
    >
      {tab === 'ingredients' && <Ingredients />}
      {tab === 'recipes' && <Recipes />}
      {tab === 'purchases' && <Purchases onAddSupplier={() => setTab('suppliers')} />}
      {tab === 'suppliers' && <Suppliers />}
      {tab === 'movements' && <Movements />}
    </PageBody>
  );
}
