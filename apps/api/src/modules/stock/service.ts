import {
  averageCost,
  needsCost,
  recipeNeeds,
  stockCost,
  type IngredientInput,
  type IngredientView,
  type RecipeInput,
  type RecipeLine,
  type RecipeView,
  type StockChangeInput,
} from '@qrpay/shared';
import mongoose, { type ClientSession, type Types } from 'mongoose';
import { AppError, conflict, notFound } from '../../lib/errors';
import {
  Category,
  Ingredient,
  MenuItem,
  PurchaseOrder,
  Recipe,
  StockMovement,
  type IngredientDoc,
  type OrderDoc,
} from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { toText } from '../public/menu';

/** Finished, or down to the amount the venue wants to be warned at. */
export const LOW_STOCK = {
  isActive: true,
  $or: [{ quantity: { $lte: 0 } }, { $expr: { $lte: ['$quantity', '$lowStockAt'] } }],
};

export const toIngredientView = (i: IngredientDoc): IngredientView => ({
  id: i._id.toString(),
  name: i.name,
  unit: i.unit,
  quantity: i.quantity,
  lowStockAt: i.lowStockAt ?? null,
  costPer1000: i.costPer1000,
  isLow: i.quantity <= 0 || (i.lowStockAt != null && i.quantity <= i.lowStockAt),
  supplierId: i.supplierId?.toString() ?? null,
});

const missing = () => notFound('Ingredient not found');

async function uniqueName<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: unknown }).code !== 11000) throw err;
    throw conflict('INGREDIENT_EXISTS', 'There is already an ingredient with this name');
  }
}

export const createIngredient = (venueId: Types.ObjectId, input: IngredientInput) =>
  uniqueName(Ingredient.create({ ...input, lowStockAt: input.lowStockAt ?? undefined, venueId }));

export async function updateIngredient(
  venueId: Types.ObjectId,
  id: string,
  { name, unit, lowStockAt }: IngredientInput,
): Promise<IngredientDoc> {
  const ingredient = await forVenue(Ingredient, venueId).findOne({ _id: id, isActive: true });
  if (!ingredient) throw missing();
  // Recipes and past movements count in the old unit.
  if (unit !== ingredient.unit) throw conflict('UNIT_FIXED', 'The unit cannot be changed');
  ingredient.set({ name, lowStockAt: lowStockAt ?? undefined });
  return uniqueName(ingredient.save());
}

export async function deleteIngredient(
  venueId: Types.ObjectId,
  id: string,
): Promise<IngredientDoc> {
  const used = (await loadRecipes(venueId)).some((r) =>
    [r.lines, ...r.options.map((o) => o.lines)].flat().some((l) => l.ingredientId === id),
  );
  if (used) throw conflict('INGREDIENT_IN_USE', 'Take the ingredient out of the recipes first');
  const ordered = await forVenue(PurchaseOrder, venueId).count({
    status: 'ordered',
    'lines.ingredientId': id,
  });
  if (ordered > 0) throw conflict('INGREDIENT_ORDERED', 'The ingredient is in an open order');
  const ingredient = await forVenue(Ingredient, venueId).findOneAndUpdate(
    { _id: id, isActive: true },
    { $set: { isActive: false } },
  );
  if (!ingredient) throw missing();
  return ingredient;
}

/** A delivery, a loss or a count. The amount and its history change together. */
export const changeStock = (
  venueId: Types.ObjectId,
  id: string,
  input: StockChangeInput,
  byUserId: Types.ObjectId,
): Promise<IngredientDoc> =>
  mongoose.connection.transaction((session) =>
    applyStockChange(venueId, id, input, byUserId, session),
  );

/** The same inside the caller's transaction. */
export async function applyStockChange(
  venueId: Types.ObjectId,
  id: string | Types.ObjectId,
  input: StockChangeInput,
  byUserId: Types.ObjectId,
  session: ClientSession,
  supplierId?: Types.ObjectId,
): Promise<IngredientDoc> {
  const ingredient = await forVenue(Ingredient, venueId)
    .findOne({ _id: id, isActive: true })
    .session(session);
  if (!ingredient) throw missing();
  let delta: number;
  let cost: number;
  if (input.type === 'purchase') {
    delta = input.quantity;
    cost = input.cost;
    ingredient.costPer1000 = averageCost(ingredient, input);
  } else {
    delta = input.type === 'waste' ? -input.quantity : input.quantity - ingredient.quantity;
    cost = stockCost(Math.abs(delta), ingredient.costPer1000);
  }
  ingredient.quantity += delta;
  if (supplierId) ingredient.supplierId = supplierId;
  // A sale at the same moment conflicts with this write, and MongoDB runs it again.
  await ingredient.save({ session });
  await StockMovement.create(
    [
      {
        venueId,
        ingredientId: ingredient._id,
        type: input.type,
        quantity: delta,
        cost,
        balance: ingredient.quantity,
        byUserId,
        ...(input.note ? { note: input.note } : {}),
      },
    ],
    { session },
  );
  return ingredient;
}

const plainLines = (lines: { ingredientId: Types.ObjectId; quantity: number }[]): RecipeLine[] =>
  lines.map((l) => ({ ingredientId: l.ingredientId.toString(), quantity: l.quantity }));

/** Every menu item in menu order, with its recipe or empty lists. */
export async function loadRecipes(venueId: Types.ObjectId): Promise<RecipeView[]> {
  const [categories, items, recipes] = await Promise.all([
    forVenue(Category, venueId).find().sort({ sortOrder: 1 }),
    forVenue(MenuItem, venueId).find().sort({ sortOrder: 1 }),
    forVenue(Recipe, venueId).find(),
  ]);
  const recipeOf = new Map(recipes.map((r) => [r.menuItemId.toString(), r]));
  const known = new Set(categories.map((c) => c._id.toString()));
  const top = categories.filter((c) => !c.parentId || !known.has(c.parentId.toString()));
  const ordered = top.flatMap((c) => [
    c,
    ...categories.filter((sub) => sub.parentId?.equals(c._id)),
  ]);
  return ordered.flatMap((category) =>
    items
      .filter((item) => item.categoryId.equals(category._id))
      .map((item) => {
        const recipe = recipeOf.get(item._id.toString());
        return {
          menuItemId: item._id.toString(),
          name: toText(item.name),
          category: toText(category.name),
          price: item.price,
          lines: plainLines(recipe?.lines ?? []),
          // Options deleted from the menu drop out here.
          options: item.modifierGroups.flatMap((group) =>
            group.options.map((option) => ({
              optionId: option._id.toString(),
              group: toText(group.name),
              name: toText(option.name),
              price: option.price,
              lines: plainLines(
                recipe?.options.find((o) => o.optionId.equals(option._id))?.lines ?? [],
              ),
            })),
          ),
        };
      }),
  );
}

/** Replaces the whole recipe. Returns the item's name for the audit log. */
export async function saveRecipe(
  venueId: Types.ObjectId,
  menuItemId: string,
  input: RecipeInput,
): Promise<string> {
  const item = await forVenue(MenuItem, venueId).findOne({ _id: menuItemId });
  if (!item) throw notFound('Item not found');
  const options = new Set(
    item.modifierGroups.flatMap((g) => g.options.map((o) => o._id.toString())),
  );
  if (input.options.some((o) => !options.has(o.optionId))) {
    throw new AppError(400, 'INVALID_OPTIONS', 'An option does not belong to this item');
  }
  const ids = new Set(
    [input.lines, ...input.options.map((o) => o.lines)].flat().map((l) => l.ingredientId),
  );
  const found = await forVenue(Ingredient, venueId).count({
    _id: { $in: [...ids] },
    isActive: true,
  });
  if (found !== ids.size) throw missing();
  await Recipe.updateOne(
    { venueId, menuItemId: item._id },
    { $set: { lines: input.lines, options: input.options.filter((o) => o.lines.length > 0) } },
    { upsert: true, runValidators: true },
  );
  return item.name.az;
}

/**
 * Takes an order's ingredients out of stock and writes what each line cost. Called when the
 * kitchen starts, once per order: an order cancelled before that used nothing, and one cancelled
 * later has already used them. Runs in the caller's transaction, and the caller saves the order.
 */
export async function takeIngredients(
  order: OrderDoc,
  byUserId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  if (order.stockTakenAt) return;
  order.stockTakenAt = new Date();
  const { venueId } = order;
  const recipes = await forVenue(Recipe, venueId)
    .find({ menuItemId: { $in: order.items.map((i) => i.menuItemId) } })
    .session(session);
  if (recipes.length === 0) return;

  const perItem = order.items.map((item) => {
    const recipe = recipes.find((r) => r.menuItemId.equals(item.menuItemId));
    if (!recipe) return null;
    const chosen = recipe.options.filter((o) =>
      item.modifiers.some((m) => m.optionId.equals(o.optionId)),
    );
    const needs = recipeNeeds([recipe, ...chosen].map((part) => plainLines(part.lines)));
    return needs.size > 0 ? { item, needs } : null;
  });
  const total = new Map<string, number>();
  for (const line of perItem) {
    for (const [id, quantity] of line?.needs ?? []) {
      total.set(id, (total.get(id) ?? 0) + quantity * line!.item.quantity);
    }
  }

  const prices = new Map<string, number>();
  const movements = [];
  // One after the other: a transaction runs a single operation at a time.
  for (const [id, quantity] of total) {
    const ingredient = await forVenue(Ingredient, venueId)
      .findOneAndUpdate({ _id: id }, { $inc: { quantity: -quantity } })
      .session(session);
    if (!ingredient) continue;
    prices.set(id, ingredient.costPer1000);
    movements.push({
      venueId,
      ingredientId: ingredient._id,
      type: 'sale' as const,
      quantity: -quantity,
      cost: stockCost(quantity, ingredient.costPer1000),
      balance: ingredient.quantity,
      orderId: order._id,
      orderNumber: order.orderNumber,
      byUserId,
    });
  }
  if (movements.length > 0) await StockMovement.create(movements, { session, ordered: true });
  for (const line of perItem) {
    if (line)
      line.item.cost = needsCost(line.needs, (id) => prices.get(id) ?? 0, line.item.quantity);
  }
}
