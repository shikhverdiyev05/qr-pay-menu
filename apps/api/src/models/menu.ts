import { ALLERGENS } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { localized, money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

const categorySchema = new Schema(
  {
    venueId: ref('Venue'),
    name: { type: localized, required: true },
    sortOrder: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, required: true, default: true },
    /** Set on a subcategory. One level only: the parent itself has no parent. */
    parentId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    /** Set by `pnpm menu:import`: the record in the source menu this one copies. */
    importKey: String,
  },
  { timestamps: true },
);
categorySchema.index({ venueId: 1, sortOrder: 1 });
categorySchema.index(
  { venueId: 1, importKey: 1 },
  { unique: true, partialFilterExpression: { importKey: { $type: 'string' } } },
);
categorySchema.plugin(tenantGuard);

const modifierGroup = new Schema({
  name: { type: localized, required: true },
  minSelect: { type: Number, required: true, default: 0, min: 0 },
  maxSelect: { type: Number, required: true, default: 1, min: 1 },
  options: {
    type: [
      new Schema({
        name: { type: localized, required: true },
        /** Added to the item price. */
        price: money,
        isAvailable: { type: Boolean, required: true, default: true },
      }),
    ],
    required: true,
  },
});

const menuItemSchema = new Schema(
  {
    venueId: ref('Venue'),
    categoryId: ref('Category'),
    name: { type: localized, required: true },
    description: localized,
    price: money,
    imageUrl: String,
    allergens: { type: [{ type: String, enum: ALLERGENS }], required: true },
    modifierGroups: { type: [modifierGroup], required: true },
    inStock: { type: Boolean, required: true, default: true },
    sortOrder: { type: Number, required: true, default: 0 },
    /** Set by `pnpm menu:import`: the source record, and the source picture already copied. */
    importKey: String,
    importedImage: String,
  },
  { timestamps: true },
);
menuItemSchema.index({ venueId: 1, categoryId: 1, sortOrder: 1 });
menuItemSchema.index(
  { venueId: 1, importKey: 1 },
  { unique: true, partialFilterExpression: { importKey: { $type: 'string' } } },
);
menuItemSchema.plugin(tenantGuard);

export type CategoryDoc = HydratedDocument<InferSchemaType<typeof categorySchema>>;
export type MenuItemDoc = HydratedDocument<InferSchemaType<typeof menuItemSchema>>;
export const Category = model('Category', categorySchema);
export const MenuItem = model('MenuItem', menuItemSchema);
