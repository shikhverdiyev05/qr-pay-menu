'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Gate, PageBody } from '@/components/admin/shell';
import { Ingredients } from '@/components/admin/stock/ingredients';
import { Movements } from '@/components/admin/stock/movements';
import { Recipes } from '@/components/admin/stock/recipes';
import { Button } from '@/components/ui';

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
      {tab === 'movements' && <Movements />}
    </PageBody>
  );
}
