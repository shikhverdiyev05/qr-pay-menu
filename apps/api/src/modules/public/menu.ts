import type { LocalizedText, MenuView } from '@qrpay/shared';
import type { Types } from 'mongoose';
import { Category, MenuItem } from '../../models';
import { forVenue } from '../../models/tenant-repository';

/** Copies the languages only, without Mongoose internals. */
export const toText = (text: {
  az: string;
  en?: string | null;
  ru?: string | null;
}): LocalizedText => ({ az: text.az, en: text.en ?? null, ru: text.ru ?? null });

export async function loadMenu(venueId: Types.ObjectId): Promise<MenuView> {
  const [categories, items] = await Promise.all([
    forVenue(Category, venueId).find({ isActive: true }).sort({ sortOrder: 1 }),
    forVenue(MenuItem, venueId).find().sort({ sortOrder: 1 }),
  ]);
  return {
    categories: categories
      .map((category) => ({
        id: category._id.toString(),
        name: toText(category.name),
        items: items
          .filter((item) => item.categoryId.equals(category._id))
          .map((item) => ({
            id: item._id.toString(),
            name: toText(item.name),
            description: item.description ? toText(item.description) : null,
            price: item.price,
            imageUrl: item.imageUrl ?? null,
            allergens: [...item.allergens],
            inStock: item.inStock,
            modifierGroups: item.modifierGroups.map((group) => ({
              id: group._id.toString(),
              name: toText(group.name),
              minSelect: group.minSelect,
              maxSelect: group.maxSelect,
              options: group.options.map((option) => ({
                id: option._id.toString(),
                name: toText(option.name),
                price: option.price,
                isAvailable: option.isAvailable,
              })),
            })),
          })),
      }))
      .filter((category) => category.items.length > 0),
  };
}
