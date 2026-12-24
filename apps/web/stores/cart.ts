import { MAX_ITEM_QUANTITY, type PaymentType } from '@qrpay/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  key: string;
  menuItemId: string;
  optionIds: string[];
  quantity: number;
  note: string;
}

interface CartState {
  /** A cart belongs to one venue and is emptied in another. */
  slug: string | null;
  lines: CartLine[];
  note: string;
  /** Null until the customer chooses. */
  paymentType: PaymentType | null;
  /** Stays the same while the cart does, so sending again cannot create a second order. */
  requestId: string;
  enter: (slug: string) => void;
  add: (line: Omit<CartLine, 'key'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  setNote: (note: string) => void;
  setPaymentType: (paymentType: PaymentType) => void;
  clear: () => void;
}

/** crypto.randomUUID is missing on plain http, which phones use in development. */
export function uuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** The same item with the same options and note is one line. */
export const lineKey = (line: Omit<CartLine, 'key'>): string =>
  [line.menuItemId, ...[...line.optionIds].sort(), line.note].join('|');

const empty = () => ({ lines: [], note: '', paymentType: null, requestId: uuid() });

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      slug: null,
      ...empty(),
      enter: (slug) => set((s) => (s.slug === slug ? s : { slug, ...empty() })),
      add: (line) =>
        set((s) => {
          const key = lineKey(line);
          const quantity = (s.lines.find((l) => l.key === key)?.quantity ?? 0) + line.quantity;
          const merged = { ...line, key, quantity: Math.min(quantity, MAX_ITEM_QUANTITY) };
          const exists = s.lines.some((l) => l.key === key);
          return {
            requestId: uuid(),
            lines: exists ? s.lines.map((l) => (l.key === key ? merged : l)) : [...s.lines, merged],
          };
        }),
      setQuantity: (key, quantity) =>
        set((s) => ({
          requestId: uuid(),
          lines:
            quantity < 1
              ? s.lines.filter((l) => l.key !== key)
              : s.lines.map((l) =>
                  l.key === key ? { ...l, quantity: Math.min(quantity, MAX_ITEM_QUANTITY) } : l,
                ),
        })),
      setNote: (note) => set({ note, requestId: uuid() }),
      setPaymentType: (paymentType) => set({ paymentType, requestId: uuid() }),
      clear: () => set(empty()),
    }),
    {
      name: 'qrpay-cart',
      version: 2,
      migrate: () => ({ slug: null, ...empty() }) as unknown as CartState,
    },
  ),
);
