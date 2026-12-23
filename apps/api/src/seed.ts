import type { Role } from '@qrpay/shared';
import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';
import { connectDb } from './config/db';
import { env, isProduction } from './config/env';
import { redis } from './config/redis';
import { randomToken } from './lib/crypto';
import { DEMO_IMAGES } from './demo-images';
import { DEMO_MENU, MILK, SIZES, text } from './demo-menu';
import { saveImage } from './lib/images';
import { hashPassword } from './lib/password';
import { Category, MenuItem, Table, User, Venue } from './models';

const SLUG = 'demo-coffee';

/** Downloads a demo picture and stores it like an upload. A failure leaves the item without one. */
async function demoImage(key: string): Promise<string | undefined> {
  const image = DEMO_IMAGES[key];
  if (!image || process.argv.includes('--no-images')) return undefined;
  // The image host limits how fast one client may download, so wait and retry when it asks.
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(image.url, {
        headers: { 'user-agent': 'QRPayDemoSeed/1.0' },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 429 && attempt < 4) {
        await sleep(attempt * 10_000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
      const url = await saveImage(Buffer.from(await res.arrayBuffer()), 1200);
      await sleep(1_000);
      return url;
    } catch (err) {
      console.warn(`No picture for ${key}: ${(err as Error).message}`);
      return undefined;
    }
  }
}

async function seed(): Promise<void> {
  const reset = process.argv.includes('--reset');
  const existing = await Venue.findOne({ slug: SLUG });
  if (existing && !reset) {
    console.log('Demo venue already exists. Run `pnpm seed --reset` to delete and recreate it.');
    return;
  }

  const password = process.env.SEED_PASSWORD || randomToken(12);
  if (password.length < 12) throw new Error('SEED_PASSWORD must have at least 12 characters');
  const passwordHash = await hashPassword(password);

  if (existing) {
    const venueId = existing._id;
    await Promise.all(
      Object.values(mongoose.models)
        .filter((model) => model.schema.path('venueId'))
        // Uses the driver, because the audit log model refuses deletes.
        .map((model) => model.collection.deleteMany({ venueId })),
    );
    await Venue.deleteOne({ _id: venueId });
  }

  const venue = await Venue.create({
    name: 'Demo Coffee',
    slug: SLUG,
    address: 'Bakı, Azərbaycan',
    phone: '+994 50 000 00 00',
    email: 'hello@demo.test',
    instagram: 'democoffee',
    serviceFeeBps: 1000,
    workingHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '00:00', close: '00:00' })),
  });
  const venueId = venue._id;

  const accounts: { name: string; email: string; role: Role }[] = [
    { name: 'Demo Owner', email: 'owner@demo.test', role: 'owner' },
    { name: 'Demo Manager', email: 'manager@demo.test', role: 'manager' },
    { name: 'Demo Staff', email: 'staff@demo.test', role: 'staff' },
  ];
  await User.create(accounts.map((account) => ({ ...account, passwordHash, venueId })));
  await User.deleteOne({ email: 'admin@demo.test', role: 'super_admin' });
  await User.create({
    name: 'Platform Admin',
    email: 'admin@demo.test',
    role: 'super_admin',
    passwordHash,
  });

  await Table.create(
    Array.from({ length: 10 }, (_, i) => ({
      venueId,
      name: `Masa ${i + 1}`,
      zone: i < 6 ? 'Zal' : 'Terras',
    })),
  );

  let items = 0;
  let pictures = 0;
  for (const [sortOrder, group] of DEMO_MENU.entries()) {
    const category = await Category.create({ venueId, name: text(group.name), sortOrder });
    for (const [subOrder, sub] of group.subcategories.entries()) {
      const subcategory = await Category.create({
        venueId,
        name: text(sub.name),
        parentId: category._id,
        sortOrder: subOrder,
      });
      for (const [index, item] of sub.items.entries()) {
        const imageUrl = await demoImage(item.key);
        if (imageUrl) pictures += 1;
        await MenuItem.create({
          venueId,
          categoryId: subcategory._id,
          name: text(item.name),
          description: text(item.description),
          price: item.price,
          allergens: item.allergens ?? [],
          modifierGroups: (item.options ?? []).map((o) => (o === 'sizes' ? SIZES : MILK)),
          sortOrder: index,
          ...(imageUrl ? { imageUrl } : {}),
        });
        items += 1;
      }
    }
  }

  const subcategories = DEMO_MENU.reduce((sum, c) => sum + c.subcategories.length, 0);
  console.log(
    `Venue "${venue.name}" created: 10 tables, ${String(DEMO_MENU.length)} categories, ` +
      `${String(subcategories)} subcategories, ${String(items)} items, ${String(pictures)} pictures.`,
  );
  console.log('Users: admin@demo.test, owner@demo.test, manager@demo.test, staff@demo.test');
  console.log(process.env.SEED_PASSWORD ? 'Password: SEED_PASSWORD' : `Password: ${password}`);
}

// It creates accounts and --reset deletes data, so a shared database needs an explicit yes.
const isLocal = /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)(:\d+)?\//.test(env.MONGODB_URI);
if (!isLocal && !process.argv.includes('--remote')) {
  throw new Error('MONGODB_URI is not a local database. Add --remote if you really mean it');
}
if (isProduction) throw new Error('The seed creates demo accounts and must not run in production');
await connectDb();
try {
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await seed();
} finally {
  await mongoose.disconnect();
  await redis.quit();
}
