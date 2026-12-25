import {
  ingredientSchema,
  objectIdSchema,
  recipeSchema,
  stockChangeSchema,
  stockMovementQuerySchema,
  type IngredientView,
  type Page,
  type RecipeView,
  type StockMovementView,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { Ingredient, StockMovement, User } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import {
  LOW_STOCK,
  changeStock,
  createIngredient,
  deleteIngredient,
  loadRecipes,
  saveRecipe,
  toIngredientView,
  updateIngredient,
} from './service';

const PAGE_SIZE = 50;
export const stockRouter = Router();
stockRouter.use(authorize('stock:manage'));
const idOf = (req: Request) => objectIdSchema.parse(req.params.id);

stockRouter.get('/ingredients', async (req, res) => {
  const found = await forVenue(Ingredient, tenantId(req))
    .find({ isActive: true })
    .sort({ name: 1 })
    .collation({ locale: 'az', strength: 2 });
  ok<IngredientView[]>(res, found.map(toIngredientView));
});

stockRouter.post('/ingredients', async (req, res) => {
  const input = ingredientSchema.parse(req.body);
  ok(res, toIngredientView(await createIngredient(tenantId(req), input)), 201);
});

stockRouter.put('/ingredients/:id', async (req, res) => {
  const input = ingredientSchema.parse(req.body);
  ok(res, toIngredientView(await updateIngredient(tenantId(req), idOf(req), input)));
});

stockRouter.delete('/ingredients/:id', async (req, res) => {
  const ingredient = await deleteIngredient(tenantId(req), idOf(req));
  await audit(req, {
    action: 'ingredient.deleted',
    targetType: 'Ingredient',
    targetId: ingredient._id.toString(),
    changes: { name: ingredient.name },
  });
  ok(res, null);
});

stockRouter.post('/ingredients/:id/movements', async (req, res) => {
  const input = stockChangeSchema.parse(req.body);
  const ingredient = await changeStock(tenantId(req), idOf(req), input, currentUser(req)._id);
  await audit(req, {
    action: `stock.${input.type}`,
    targetType: 'Ingredient',
    targetId: ingredient._id.toString(),
    changes: { name: ingredient.name, unit: ingredient.unit, ...input },
  });
  ok(res, toIngredientView(ingredient), 201);
});

/** Shown on the menu link of the panel. */
stockRouter.get('/low-count', async (req, res) => {
  ok(res, { count: await forVenue(Ingredient, tenantId(req)).count(LOW_STOCK) });
});

stockRouter.get('/movements', async (req, res) => {
  const { page, ingredientId } = stockMovementQuerySchema.parse(req.query);
  const found = await forVenue(StockMovement, tenantId(req))
    .find(ingredientId ? { ingredientId } : {})
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const rows = found.slice(0, PAGE_SIZE);
  const [ingredients, users] = await Promise.all([
    forVenue(Ingredient, tenantId(req)).find({ _id: { $in: rows.map((r) => r.ingredientId) } }),
    User.find({ _id: { $in: rows.map((r) => r.byUserId) } }, { name: 1 }),
  ]);
  const ingredientOf = new Map(ingredients.map((i) => [i._id.toString(), i]));
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<StockMovementView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: rows.map((r) => ({
      id: r._id.toString(),
      ingredient: ingredientOf.get(r.ingredientId.toString())?.name ?? '',
      unit: ingredientOf.get(r.ingredientId.toString())?.unit ?? 'pcs',
      type: r.type,
      quantity: r.quantity,
      balance: r.balance,
      cost: r.cost,
      orderNumber: r.orderNumber ?? null,
      note: r.note ?? null,
      by: nameOf.get(r.byUserId.toString()) ?? null,
      at: r.createdAt.toISOString(),
    })),
  });
});

stockRouter.get('/recipes', async (req, res) => {
  ok<RecipeView[]>(res, await loadRecipes(tenantId(req)));
});

stockRouter.put('/recipes/:id', async (req, res) => {
  const input = recipeSchema.parse(req.body);
  const name = await saveRecipe(tenantId(req), idOf(req), input);
  await audit(req, {
    action: 'recipe.saved',
    targetType: 'MenuItem',
    targetId: idOf(req),
    changes: { name },
  });
  ok(res, null);
});
