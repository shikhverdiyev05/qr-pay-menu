import type { Locale } from '@qrpay/shared';
import type { Types, mongo } from 'mongoose';
import { z } from 'zod';
import { deleteImage, saveImage } from '../../lib/images';
import { AuditLog, Category, MenuItem } from '../../models';
import { forVenue } from '../../models/tenant-repository';

/**
 * Copies a menu kept in another database (collections `categories` and `products`) into a venue.
 * It only reads the source. Running it again updates the copies: names, descriptions, prices,
 * stock, category and order follow the source, while options and allergens set in the panel stay.
 */

/** Translation keys the source may use for each language. */
const LOCALE_KEYS: Record<Locale, string[]> = {
  az: ['AZE', 'AZ', 'az'],
  en: ['ENG', 'EN', 'en'],
  ru: ['РУС', 'RUS', 'RU', 'ru'],
};

const translation = z
  .object({ name: z.string(), description: z.string(), size: z.string(), category: z.string() })
  .partial();
const translations = z.record(z.string(), translation).optional();

const sourceCategory = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  translations,
});

const sourceProduct = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.string().min(1),
  description: z.string().optional(),
  size: z.string().optional(),
  category: z.string().optional(),
  categoryId: z.string().min(1),
  price: z.number().nonnegative(),
  image: z.string().optional(),
  inStock: z.boolean().optional(),
  translations,
});

type Translations = z.infer<typeof translations>;
type Field = keyof z.infer<typeof translation>;

/** The categories the source uses as a filter for every product, not as a real group. */
const SKIPPED_CATEGORIES = new Set(['all']);

function text(fallback: string, all: Translations, field: Field) {
  const pick = (locale: Locale) => {
    for (const key of LOCALE_KEYS[locale]) {
      const value = all?.[key]?.[field]?.trim();
      if (value) return value;
    }
    return undefined;
  };
  return { az: pick('az') ?? fallback, en: pick('en'), ru: pick('ru') };
}

/** The size, such as "300 ml", goes in front of the description: the menu has no size field. */
function description(product: z.infer<typeof sourceProduct>) {
  const size = text(product.size ?? '', product.translations, 'size');
  const body = text(product.description ?? '', product.translations, 'description');
  const join = (locale: Locale) => {
    const parts = [size[locale], body[locale]].filter((part) => part?.trim());
    return parts.length > 0 ? parts.join(' · ') : undefined;
  };
  const az = join('az');
  return az ? { az, en: join('en'), ru: join('ru') } : undefined;
}

export interface ImportOptions {
  venueId: Types.ObjectId;
  source: mongo.Db;
  /** Where the source's relative picture paths (`/images/a.jpg`) are served. Unset: no pictures. */
  imageBase?: string;
  /** Deletes the venue's categories and items that did not come from the source. */
  replace?: boolean;
  warn?: (message: string) => void;
}

export interface ImportResult {
  categories: { created: number; updated: number };
  items: { created: number; updated: number; skipped: number };
  images: { copied: number; failed: number };
  removed: { categories: number; items: number };
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function fetchImage(url: URL): Promise<Buffer> {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
  if (!res.headers.get('content-type')?.startsWith('image/')) throw new Error('not an image');
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_IMAGE_BYTES) throw new Error('larger than 5 MB');
  return body;
}

export async function importMenu(options: ImportOptions): Promise<ImportResult> {
  const { venueId, source, imageBase, replace = false, warn = () => undefined } = options;
  const categories = forVenue(Category, venueId);
  const items = forVenue(MenuItem, venueId);
  const result: ImportResult = {
    categories: { created: 0, updated: 0 },
    items: { created: 0, updated: 0, skipped: 0 },
    images: { copied: 0, failed: 0 },
    removed: { categories: 0, items: 0 },
  };

  const products: z.infer<typeof sourceProduct>[] = [];
  for (const raw of await source.collection('products').find().toArray()) {
    const parsed = sourceProduct.safeParse(raw);
    if (parsed.success) products.push(parsed.data);
    else {
      result.items.skipped += 1;
      warn(`Skipped product ${String(raw._id)}: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
    }
  }
  products.sort((a, b) => String(a.id).localeCompare(String(b.id), 'en', { numeric: true }));

  // Categories in the source order, then any that only products mention.
  const groups = new Map<string, ReturnType<typeof text>>();
  for (const raw of await source.collection('categories').find().toArray()) {
    const parsed = sourceCategory.safeParse(raw);
    if (parsed.success && !SKIPPED_CATEGORIES.has(parsed.data.id)) {
      groups.set(parsed.data.id, text(parsed.data.name, parsed.data.translations, 'name'));
    }
  }
  for (const product of products) {
    if (!groups.has(product.categoryId)) {
      const name = product.category ?? product.categoryId;
      groups.set(product.categoryId, text(name, product.translations, 'category'));
    }
  }

  const categoryIds = new Map<string, Types.ObjectId>();
  for (const [sortOrder, [key, name]] of [...groups].entries()) {
    const importKey = `category:${key}`;
    const existing = await categories.findOneAndUpdate(
      { importKey },
      { $set: { name, sortOrder } },
    );
    if (existing) result.categories.updated += 1;
    else result.categories.created += 1;
    const category = existing ?? (await categories.create({ name, sortOrder, importKey }));
    categoryIds.set(key, category._id);
  }

  for (const [sortOrder, product] of products.entries()) {
    const price = Math.round(product.price * 100);
    const importKey = `product:${String(product.id)}`;
    const fields = {
      // Every category a product names was created above.
      categoryId: categoryIds.get(product.categoryId)!,
      name: text(product.name, product.translations, 'name'),
      description: description(product),
      price,
      inStock: product.inStock ?? true,
      sortOrder,
    };
    let item = await items.findOneAndUpdate({ importKey }, { $set: fields });
    if (item) result.items.updated += 1;
    else {
      item = await items.create({ ...fields, importKey });
      result.items.created += 1;
    }

    if (imageBase && product.image && product.image !== item.importedImage) {
      const url = new URL(product.image, imageBase);
      try {
        const imageUrl = await saveImage(await fetchImage(url), 1200);
        const previous = item.imageUrl;
        await items.findOneAndUpdate(
          { _id: item._id },
          { $set: { imageUrl, importedImage: product.image } },
        );
        await deleteImage(previous);
        result.images.copied += 1;
      } catch (err) {
        result.images.failed += 1;
        warn(`Picture of "${product.name}" (${url.href}): ${(err as Error).message}`);
      }
    }
  }

  if (replace) {
    const own = { importKey: { $exists: false } };
    for (const item of await items.find(own)) {
      await items.deleteOne({ _id: item._id });
      await deleteImage(item.imageUrl);
      result.removed.items += 1;
    }
    for (const category of await categories.find(own)) {
      // A category still holding an item from the source is kept.
      if ((await items.count({ categoryId: category._id })) > 0) continue;
      await categories.deleteOne({ _id: category._id });
      result.removed.categories += 1;
    }
  }

  await AuditLog.create({
    action: 'menu.imported',
    venueId,
    actorId: null,
    targetType: 'Venue',
    targetId: venueId.toString(),
    changes: { ...result },
  });
  return result;
}
