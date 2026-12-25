import type { StockUnit } from './constants';

/** Amounts are integers in grams, millilitres or pieces. */
export interface RecipeLine {
  ingredientId: string;
  /** In an option's recipe it may be negative: oat milk takes the ordinary milk away. */
  quantity: number;
}

/** What one portion uses: the item's own recipe with those of the chosen options. */
export function recipeNeeds(parts: readonly (readonly RecipeLine[])[]): Map<string, number> {
  const needs = new Map<string, number>();
  for (const { ingredientId, quantity } of parts.flat()) {
    needs.set(ingredientId, (needs.get(ingredientId) ?? 0) + quantity);
  }
  // An option can remove an ingredient, but not put any back in stock.
  for (const [id, quantity] of needs) if (quantity <= 0) needs.delete(id);
  return needs;
}

/** Qəpik for `quantity` units at a price per 1000 units (a kilogram, a litre, 1000 pieces). */
export const stockCost = (quantity: number, costPer1000: number): number =>
  Math.round((quantity * costPer1000) / 1000);

/** Rounds once, at the end, so cheap ingredients are not lost. */
export function needsCost(
  needs: ReadonlyMap<string, number>,
  costPer1000: (ingredientId: string) => number,
  portions = 1,
): number {
  let sum = 0;
  for (const [id, quantity] of needs) sum += quantity * costPer1000(id);
  return Math.round((sum * portions) / 1000);
}

/** The price per 1000 units after a delivery, weighted by how much was left. */
export function averageCost(
  stock: { quantity: number; costPer1000: number },
  delivery: { quantity: number; cost: number },
): number {
  // Nothing left, or less than nothing after uncounted sales: the old price says nothing.
  const left = Math.max(0, stock.quantity);
  const value = left * stock.costPer1000 + delivery.cost * 1000;
  return Math.round(value / (left + delivery.quantity));
}

export type DisplayUnit = StockUnit | 'kg' | 'l';
const LARGE: Record<StockUnit, DisplayUnit> = { g: 'kg', ml: 'l', pcs: 'pcs' };
/** The unit deliveries and counts are entered in. */
export const largeUnit = (unit: StockUnit): { unit: DisplayUnit; factor: 1 | 1000 } => ({
  unit: LARGE[unit],
  factor: unit === 'pcs' ? 1 : 1000,
});

/** 1250 g -> 1,25 kg; 300 g -> 300 g. */
export function displayQuantity(
  quantity: number,
  unit: StockUnit,
): { text: string; unit: DisplayUnit } {
  const large = largeUnit(unit);
  const useLarge = large.factor === 1000 && Math.abs(quantity) >= 1000;
  const value = useLarge ? quantity / 1000 : quantity;
  return {
    text: String(value).replace('-', '−').replace('.', ','),
    unit: useLarge ? large.unit : unit,
  };
}

/** "1,25" with factor 1000 -> 1250. Null when the text is not an amount. */
export function parseQuantity(text: string, factor: 1 | 1000): number | null {
  const pattern = factor === 1 ? /^(-?)(\d{1,7})$/ : /^(-?)(\d{1,5})(?:[.,](\d{1,3}))?$/;
  const match = pattern.exec(text.trim().replace('−', '-'));
  if (!match) return null;
  const value = Number(match[2]) * factor + Number((match[3] ?? '').padEnd(3, '0')) || 0;
  return match[1] && value ? -value : value;
}

/** 1250 with factor 1000 -> "1,25", for form fields. */
export const quantityInput = (quantity: number, factor: 1 | 1000): string =>
  String(quantity / factor).replace('.', ',');
