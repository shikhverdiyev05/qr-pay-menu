import { STOCK_MOVEMENT_TYPES, STOCK_UNITS } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

const integer = {
  type: Number,
  required: true,
  validate: { validator: Number.isSafeInteger, message: '{PATH} must be an integer' },
} as const;

const ingredientSchema = new Schema(
  {
    venueId: ref('Venue'),
    name: { type: String, required: true, trim: true, maxlength: 100 },
    unit: { type: String, enum: STOCK_UNITS, required: true },
    /** In `unit`. Below zero when more was sold than was entered: a count corrects it. */
    quantity: { ...integer, default: 0 },
    /** Warn at this amount or less. */
    lowStockAt: { ...integer, required: false, min: 0 },
    /** Weighted average price in qəpik of 1000 units: a kilogram, a litre, 1000 pieces. */
    costPer1000: { ...money, default: 0 },
    /** Who brought it last, so the next order to them can offer it. */
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    /** Deleted ingredients stay, because past movements name them. */
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
ingredientSchema.index(
  { venueId: 1, name: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
    collation: { locale: 'en', strength: 2 },
    name: 'ingredient_name',
  },
);
ingredientSchema.plugin(tenantGuard);

/** Every change of an amount, never edited. */
const stockMovementSchema = new Schema(
  {
    venueId: ref('Venue'),
    ingredientId: ref('Ingredient'),
    type: { type: String, enum: STOCK_MOVEMENT_TYPES, required: true },
    /** Positive when stock went up. */
    quantity: integer,
    /** What the moved amount is worth, in qəpik, without a sign. */
    cost: money,
    /** The amount after the change. */
    balance: integer,
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    orderNumber: String,
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
stockMovementSchema.index({ venueId: 1, createdAt: -1 });
stockMovementSchema.index({ venueId: 1, ingredientId: 1, createdAt: -1 });
stockMovementSchema.plugin(tenantGuard);

const recipeLines = {
  type: [new Schema({ ingredientId: ref('Ingredient'), quantity: integer }, { _id: false })],
  required: true,
};
/** Kept apart from the menu item, so guests never receive it and menu edits do not touch it. */
const recipeSchema = new Schema(
  {
    venueId: ref('Venue'),
    menuItemId: ref('MenuItem'),
    lines: recipeLines,
    options: {
      type: [
        new Schema(
          { optionId: { type: Schema.Types.ObjectId, required: true }, lines: recipeLines },
          { _id: false },
        ),
      ],
      required: true,
    },
  },
  { timestamps: true },
);
recipeSchema.index({ venueId: 1, menuItemId: 1 }, { unique: true });
recipeSchema.plugin(tenantGuard);

export type IngredientDoc = HydratedDocument<InferSchemaType<typeof ingredientSchema>>;
export type StockMovementDoc = HydratedDocument<InferSchemaType<typeof stockMovementSchema>>;
export const Ingredient = model('Ingredient', ingredientSchema);
export const StockMovement = model('StockMovement', stockMovementSchema);
export const Recipe = model('Recipe', recipeSchema);
