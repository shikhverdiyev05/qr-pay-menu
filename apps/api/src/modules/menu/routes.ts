import {
  categorySchema,
  menuItemSchema,
  objectIdSchema,
  reorderSchema,
  type AdminCategoryView,
  type MenuItemInput,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { Types, type Model } from 'mongoose';
import { audit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { deleteImage, imageBody, saveImage } from '../../lib/images';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Category, MenuItem, Recipe, type CategoryDoc, type MenuItemDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import { toMenuItemView, toText } from '../public/menu';

export const menuRouter = Router();
menuRouter.use(authorize('menu:manage'));

const categories = (req: Request) => forVenue(Category, tenantId(req));
const items = (req: Request) => forVenue(MenuItem, tenantId(req));
const idOf = (req: Request) => objectIdSchema.parse(req.params.id);

menuRouter.get('/', async (req, res) => {
  const [allCategories, allItems] = await Promise.all([
    categories(req).find().sort({ sortOrder: 1 }),
    items(req).find().sort({ sortOrder: 1 }),
  ]);
  const view = (c: CategoryDoc): AdminCategoryView => ({
    id: c._id.toString(),
    name: toText(c.name),
    isActive: c.isActive,
    parentId: c.parentId?.toString() ?? null,
    items: allItems.filter((i) => i.categoryId.equals(c._id)).map(toMenuItemView),
  });
  const known = new Set(allCategories.map((c) => c._id.toString()));
  // A subcategory whose parent is gone is listed as a category, so nothing gets lost.
  const top = allCategories.filter((c) => !c.parentId || !known.has(c.parentId.toString()));
  ok<AdminCategoryView[]>(
    res,
    top.flatMap((c) => [
      view(c),
      ...allCategories.filter((sub) => sub.parentId?.equals(c._id)).map(view),
    ]),
  );
});

/** The parent must be a category of this venue that is not itself a subcategory. */
async function assertParent(req: Request, parentId: string | null, selfId?: string) {
  if (!parentId) return;
  const parent = await categories(req).findOne({ _id: parentId });
  if (!parent || parent.parentId || parentId === selfId) {
    throw conflict('INVALID_PARENT', 'A subcategory can only belong to a top-level category');
  }
  if (selfId && (await categories(req).count({ parentId: selfId })) > 0) {
    throw conflict('INVALID_PARENT', 'A category with subcategories cannot become one');
  }
}

menuRouter.post('/categories', async (req, res) => {
  const input = categorySchema.parse(req.body);
  await assertParent(req, input.parentId);
  const sortOrder = await categories(req).count({ parentId: input.parentId });
  const category = await Category.create({ ...input, venueId: tenantId(req), sortOrder });
  ok(res, { id: category._id.toString() }, 201);
});

/** Saves the whole order at once. Ids of another venue match nothing. */
async function reorder(model: Model<never>, req: Request) {
  const { ids } = reorderSchema.parse(req.body);
  const venueId = tenantId(req);
  await model.bulkWrite(
    ids.map((id, sortOrder) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(id), venueId },
        update: { $set: { sortOrder } },
      },
    })) as never,
  );
}
menuRouter.put('/categories/order', async (req, res) => {
  await reorder(Category as unknown as Model<never>, req);
  ok(res, null);
});
menuRouter.put('/items/order', async (req, res) => {
  await reorder(MenuItem as unknown as Model<never>, req);
  ok(res, null);
});

menuRouter.put('/categories/:id', async (req, res) => {
  const input = categorySchema.parse(req.body);
  await assertParent(req, input.parentId, idOf(req));
  const category = await categories(req).findOneAndUpdate({ _id: idOf(req) }, { $set: input });
  if (!category) throw notFound('Category not found');
  ok(res, null);
});

menuRouter.delete('/categories/:id', async (req, res) => {
  const id = idOf(req);
  if ((await items(req).count({ categoryId: id })) > 0) {
    throw conflict('CATEGORY_NOT_EMPTY', 'Move or delete the items of this category first');
  }
  if ((await categories(req).count({ parentId: id })) > 0) {
    throw conflict('CATEGORY_NOT_EMPTY', 'Move or delete the subcategories first');
  }
  const { deletedCount } = await categories(req).deleteOne({ _id: id });
  if (deletedCount === 0) throw notFound('Category not found');
  await audit(req, { action: 'category.deleted', targetType: 'Category', targetId: id });
  ok(res, null);
});

/** Keeps the ids of groups and options this item already has and ignores any other id. */
function modifierGroups(input: MenuItemInput, current?: MenuItemDoc) {
  const known = new Set(
    current?.modifierGroups.flatMap((g) => [
      g._id.toString(),
      ...g.options.map((o) => o._id.toString()),
    ]),
  );
  const withId = <T extends { id?: string | undefined }>({ id, ...rest }: T) =>
    id && known.has(id) ? { _id: new Types.ObjectId(id), ...rest } : rest;
  return input.modifierGroups.map((g) => withId({ ...g, options: g.options.map(withId) }));
}

async function assertCategory(req: Request, id: string) {
  if ((await categories(req).count({ _id: id })) === 0) throw notFound('Category not found');
}

menuRouter.post('/items', async (req, res) => {
  const input = menuItemSchema.parse(req.body);
  await assertCategory(req, input.categoryId);
  const item = new MenuItem({
    ...input,
    modifierGroups: modifierGroups(input),
    venueId: tenantId(req),
    sortOrder: await items(req).count({ categoryId: input.categoryId }),
  });
  await item.save();
  const id = item._id.toString();
  await audit(req, {
    action: 'item.created',
    targetType: 'MenuItem',
    targetId: id,
    changes: { name: input.name.az, price: input.price },
  });
  ok(res, toMenuItemView(item), 201);
});

async function findItem(req: Request): Promise<MenuItemDoc> {
  const item = await items(req).findOne({ _id: idOf(req) });
  if (!item) throw notFound('Item not found');
  return item;
}

menuRouter.put('/items/:id', async (req, res) => {
  const input = menuItemSchema.parse(req.body);
  const item = await findItem(req);
  await assertCategory(req, input.categoryId);
  const oldPrice = item.price;
  item.set({ ...input, modifierGroups: modifierGroups(input, item) });
  await item.save();
  if (oldPrice !== input.price) {
    await audit(req, {
      action: 'item.price_changed',
      targetType: 'MenuItem',
      targetId: item._id.toString(),
      changes: { name: input.name.az, from: oldPrice, to: input.price },
    });
  }
  ok(res, toMenuItemView(item));
});

menuRouter.put('/items/:id/image', imageBody, async (req, res) => {
  const item = await findItem(req);
  const previous = item.imageUrl;
  item.imageUrl = await saveImage(req.body, 1200);
  await item.save();
  await deleteImage(previous);
  ok(res, toMenuItemView(item));
});

/** Past orders keep their own copy of the item, so deleting is safe. */
menuRouter.delete('/items/:id', async (req, res) => {
  const item = await findItem(req);
  await items(req).deleteOne({ _id: item._id });
  await forVenue(Recipe, tenantId(req)).deleteOne({ menuItemId: item._id });
  await deleteImage(item.imageUrl);
  await audit(req, {
    action: 'item.deleted',
    targetType: 'MenuItem',
    targetId: item._id.toString(),
    changes: { name: item.name.az },
  });
  ok(res, null);
});
