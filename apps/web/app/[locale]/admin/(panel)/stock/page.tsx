'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Gate, PageBody } from '@/components/admin/shell';
import { Ingredients } from '@/components/admin/stock/ingredients';
import { Movements } from '@/components/admin/stock/movements';
import { Recipes } from '@/components/admin/stock/recipes';
import { Tabs } from '@/components/admin/tabs';

const TABS = ['ingredients', 'recipes', 'movements'] as const;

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
        <Tabs
          label={t('title')}
          options={TABS.map((key) => ({ key, label: t(`tabs.${key}`) }))}
          value={tab}
          onChange={setTab}
        />
      }
    >
      {tab === 'ingredients' && <Ingredients />}
      {tab === 'recipes' && <Recipes />}
      {tab === 'movements' && <Movements />}
    </PageBody>
  );
}
