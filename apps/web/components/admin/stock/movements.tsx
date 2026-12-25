'use client';

import { formatMoney, type Page, type StockMovementView } from '@qrpay/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ErrorText, Notice, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { useDates } from '@/lib/dates';
import { Pager } from '../pager';
import { cardClass } from '../shell';
import { useIngredients, useQuantityText } from './shared';

export function Movements() {
  const t = useTranslations('admin.stock');
  const dates = useDates();
  const quantityText = useQuantityText();
  const ingredients = useIngredients();
  const [page, setPage] = useState(1);
  const [ingredientId, setIngredientId] = useState('');
  const list = useQuery({
    queryKey: ['stock', 'movements', page, ingredientId],
    queryFn: () =>
      authed<Page<StockMovementView>>(
        'GET',
        `/admin/stock/movements?page=${page}${ingredientId ? `&ingredientId=${ingredientId}` : ''}`,
      ),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  return (
    <>
      <label className="flex flex-wrap items-center gap-3 font-semibold">
        {t('ingredient')}
        <select
          value={ingredientId}
          onChange={(e) => {
            setIngredientId(e.target.value);
            setPage(1);
          }}
          className="min-h-11 rounded-xl border border-line bg-surface px-3 font-normal"
        >
          <option value="">{t('all')}</option>
          {ingredients.data?.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      <ErrorText error={list.error} />
      {!list.data && !list.error && <Skeleton />}
      {list.data?.rows.length === 0 && <Notice title={t('noMovements')} />}
      <ul className={list.data?.rows.length ? `divide-y divide-line ${cardClass}` : ''}>
        {list.data?.rows.map((row) => (
          <li key={row.id} className="flex justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold break-words">{row.ingredient}</p>
              <p className="text-sm break-words text-muted">
                {[
                  t(`movement.${row.type}`),
                  row.orderNumber && `№ ${row.orderNumber}`,
                  row.note,
                  row.by,
                  dates.dateTime(row.at),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-bold">
                {row.quantity > 0 ? '+' : ''}
                {quantityText(row.quantity, row.unit)}
              </p>
              <p className="text-sm text-muted">
                {formatMoney(row.cost)} · {t('left')}: {quantityText(row.balance, row.unit)}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <Pager page={page} hasMore={list.data?.hasMore ?? false} onChange={setPage} />
    </>
  );
}
