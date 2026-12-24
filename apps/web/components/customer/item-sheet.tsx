'use client';

import {
  MAX_NOTE_LENGTH,
  formatMoney,
  lineTotal,
  pickText,
  type MenuItemView,
  type ModifierGroupView,
} from '@qrpay/shared';
import { X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCart, type CartLine } from '@/stores/cart';
import { Button, Sheet } from '../ui';
import { Quantity } from './quantity';

/** A required single choice starts with its first available option. */
const initialOptions = (item: MenuItemView) =>
  item.modifierGroups.flatMap((g) => {
    const first = g.options.find((o) => o.isAvailable);
    return g.minSelect === 1 && g.maxSelect === 1 && first ? [first.id] : [];
  });

interface Props {
  item: MenuItemView;
  onClose: () => void;
  /** Where the choice goes. The guest's own cart unless the register asks for it. */
  onAdd?: (line: Omit<CartLine, 'key'>) => void;
}

export function ItemSheet({ item, onClose, onAdd }: Props) {
  const t = useTranslations('customer');
  const allergen = useTranslations('allergens');
  const locale = useLocale();
  const addToCart = useCart((s) => s.add);
  const add = onAdd ?? addToCart;
  const [selected, setSelected] = useState(() => initialOptions(item));
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  const countIn = (group: ModifierGroupView, ids = selected) =>
    group.options.filter((o) => ids.includes(o.id)).length;
  const complete = item.modifierGroups.every((g) => countIn(g) >= g.minSelect);
  const modifierPrices = item.modifierGroups
    .flatMap((g) => g.options)
    .filter((o) => selected.includes(o.id))
    .map((o) => o.price);

  function toggle(group: ModifierGroupView, id: string) {
    setSelected((current) => {
      if (group.maxSelect === 1) {
        const others = current.filter((s) => !group.options.some((o) => o.id === s));
        const deselect = current.includes(id) && group.minSelect === 0;
        return deselect ? others : [...others, id];
      }
      if (current.includes(id)) return current.filter((s) => s !== id);
      return countIn(group, current) < group.maxSelect ? [...current, id] : current;
    });
  }

  return (
    <Sheet title={pickText(item.name, locale)} onClose={onClose}>
      {item.imageUrl && (
        <img src={item.imageUrl} alt="" className="aspect-[16/10] max-h-80 w-full object-cover" />
      )}
      <div className="grid gap-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-balance">{pickText(item.name, locale)}</h2>
            <p className="mt-1 text-lg font-semibold text-brand tabular-nums">
              {formatMoney(item.price)}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('close')}
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-bg"
          >
            <X size={20} />
          </button>
        </div>
        {item.description && <p>{pickText(item.description, locale)}</p>}
        {item.allergens.length > 0 && (
          <p className="text-sm text-muted">
            {t('allergens')}: {item.allergens.map((a) => allergen(a)).join(', ')}
          </p>
        )}
        {item.modifierGroups.map((group) => (
          <fieldset key={group.id} className="grid gap-2">
            <legend className="mb-2 font-semibold">{pickText(group.name, locale)}</legend>
            {group.options.map((option) => (
              <label
                key={option.id}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 has-checked:border-ink has-checked:bg-header has-disabled:opacity-45"
              >
                <input
                  type={group.maxSelect === 1 && group.minSelect === 1 ? 'radio' : 'checkbox'}
                  name={group.id}
                  checked={selected.includes(option.id)}
                  disabled={!option.isAvailable}
                  onChange={() => toggle(group, option.id)}
                  className="size-5 accent-(--accent)"
                />
                <span className="flex-1">{pickText(option.name, locale)}</span>
                {option.price > 0 && (
                  <span className="text-muted">+{formatMoney(option.price)}</span>
                )}
              </label>
            ))}
          </fieldset>
        ))}
        <label className="grid gap-2 font-semibold">
          {t('itemNote')}
          <input
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('itemNotePlaceholder')}
            className="min-h-12 rounded-xl border border-line bg-bg px-3 font-normal"
          />
        </label>
      </div>
      <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-surface p-4">
        <Quantity value={quantity} min={1} onChange={setQuantity} />
        <Button
          className="flex-1"
          disabled={!complete || !item.inStock}
          onClick={() => {
            add({ menuItemId: item.id, optionIds: selected, quantity, note: note.trim() });
            onClose();
          }}
        >
          {item.inStock
            ? `${t('add')} · ${formatMoney(lineTotal({ unitPrice: item.price, modifierPrices, quantity }))}`
            : t('soldOut')}
        </Button>
      </div>
    </Sheet>
  );
}
