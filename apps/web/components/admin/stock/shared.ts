'use client';

import {
  displayQuantity,
  type IngredientView,
  type StockUnit,
  type SupplierView,
} from '@qrpay/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { authed } from '@/lib/api';

export const useIngredients = () =>
  useQuery({
    queryKey: ['stock', 'ingredients'],
    queryFn: () => authed<IngredientView[]>('GET', '/admin/stock/ingredients'),
    // Sales change it at any moment, so a cached copy is only shown until the new one arrives.
    staleTime: 0,
  });

export const useSuppliers = () =>
  useQuery({
    queryKey: ['stock', 'suppliers'],
    queryFn: () => authed<SupplierView[]>('GET', '/admin/purchasing/suppliers'),
    staleTime: 0,
  });

/** 1250 g -> "1,25 kq". */
export function useQuantityText() {
  const t = useTranslations('admin.stock.unit');
  return (quantity: number, unit: StockUnit): string => {
    const shown = displayQuantity(quantity, unit);
    return `${shown.text} ${t(shown.unit)}`;
  };
}
