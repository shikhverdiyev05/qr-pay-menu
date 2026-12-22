import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditLog, Category, Image, MenuItem } from '../src/models';
import { importMenu } from '../src/modules/menu/import';
import { app, resetDb, startDb, stopDb } from './helpers';
import { createCafe, type Cafe } from './menu-fixture';

const source = () => mongoose.connection.getClient().db('qrpay_test_source');

const tr = (name: string, en: string, ru: string, extra: Record<string, string> = {}) => ({
  AZE: { name, ...extra },
  ENG: { name: en },
  РУС: { name: ru },
});

let pictures: Server;
let imageBase: string;
let a: Cafe;
let b: Cafe;

beforeAll(async () => {
  await startDb();
  const jpeg = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: '#663311' },
  })
    .jpeg()
    .toBuffer();
  pictures = createServer((req, res) => {
    if (req.url === '/images/espresso.jpg')
      res.writeHead(200, { 'content-type': 'image/jpeg' }).end(jpeg);
    else res.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>');
  });
  await new Promise<void>((resolve) => pictures.listen(0, '127.0.0.1', resolve));
  imageBase = `http://127.0.0.1:${String((pictures.address() as AddressInfo).port)}`;
});
afterAll(async () => {
  await source().dropDatabase();
  pictures.close();
  await stopDb();
});
beforeEach(async () => {
  await resetDb();
  await source().dropDatabase();
  a = await createCafe('cafe-a');
  b = await createCafe('cafe-b');
  await source()
    .collection('categories')
    .insertMany([
      { id: 'all', name: 'Hamısı', translations: tr('Hamısı', 'All', 'Все') },
      { id: 'espresso', name: 'Espresso', translations: tr('Espresso', 'Espresso', 'Эспрессо') },
    ]);
  await source()
    .collection('products')
    .insertMany([
      {
        id: 2,
        name: 'Cappuccino',
        category: 'Südlü qəhvələr',
        categoryId: 'milk',
        description: 'Süd köpüklü',
        size: '220 ml',
        price: 5.5,
        image: '/images/cappuccino.jpg',
        inStock: false,
        translations: {
          AZE: { name: 'Cappuccino', category: 'Südlü qəhvələr', size: '220 ml' },
          ENG: { name: 'Cappuccino', category: 'Milk Coffees', description: 'With foam' },
          РУС: { name: 'Капучино', category: 'Молочный кофе', size: '220 мл' },
        },
      },
      {
        id: 1,
        name: 'Classic Espresso',
        categoryId: 'espresso',
        description: 'Güclü dad',
        size: '30 ml',
        price: 3.5,
        image: '/images/espresso.jpg',
        inStock: true,
      },
      { id: 3, name: 'No price', categoryId: 'espresso' },
    ]);
});

describe('menu import', () => {
  it('copies the source menu into one venue, with pictures, and replaces the old menu', async () => {
    const warnings: string[] = [];
    const run = () =>
      importMenu({
        venueId: a.venueId,
        source: source(),
        imageBase,
        replace: true,
        warn: (m) => warnings.push(m),
      });
    const first = await run();
    expect(first).toEqual({
      categories: { created: 2, updated: 0 },
      items: { created: 2, updated: 0, skipped: 1 },
      images: { copied: 1, failed: 1 },
      removed: { categories: 1, items: 2 },
    });
    expect(warnings.join('\n')).toMatch(/No price|cappuccino\.jpg/);

    const categories = await Category.find({ venueId: a.venueId }).sort({ sortOrder: 1 }).lean();
    expect(categories.map((c) => [c.name.az, c.name.en])).toEqual([
      ['Espresso', 'Espresso'],
      ['Südlü qəhvələr', 'Milk Coffees'],
    ]);
    const items = await MenuItem.find({ venueId: a.venueId }).sort({ sortOrder: 1 }).lean();
    expect(items.map((i) => [i.name.az, i.price, i.inStock])).toEqual([
      ['Classic Espresso', 350, true],
      ['Cappuccino', 550, false],
    ]);
    expect(items[1]?.name.ru).toBe('Капучино');
    expect(items[1]?.description).toEqual({
      az: '220 ml · Süd köpüklü',
      en: 'With foam',
      ru: '220 мл',
    });
    expect(items[1]?.categoryId.toString()).toBe(categories[1]?._id.toString());

    // The copied picture is re-encoded and served like an uploaded one.
    const served = await request(app).get(items[0]?.imageUrl ?? '');
    expect(served.headers['content-type']).toBe('image/webp');
    expect((await sharp(served.body as Buffer).metadata()).width).toBe(1200);

    // The other venue is untouched.
    expect(await MenuItem.countDocuments({ venueId: b.venueId })).toBe(2);
    expect(await AuditLog.countDocuments({ action: 'menu.imported', venueId: a.venueId })).toBe(1);

    // A second run updates in place, keeps panel settings and does not copy the picture again.
    await MenuItem.updateOne(
      { _id: items[0]?._id, venueId: a.venueId },
      { $set: { allergens: ['milk'] } },
    );
    await source()
      .collection('products')
      .updateOne({ id: 1 }, { $set: { price: 4 } });
    const second = await run();
    expect(second.categories).toEqual({ created: 0, updated: 2 });
    expect(second.items).toEqual({ created: 0, updated: 2, skipped: 1 });
    expect(second.images.copied).toBe(0);
    const espresso = await MenuItem.findOne({ _id: items[0]?._id, venueId: a.venueId }).lean();
    expect([espresso?.price, espresso?.allergens, espresso?.imageUrl]).toEqual([
      400,
      ['milk'],
      items[0]?.imageUrl,
    ]);
    expect(await Image.countDocuments()).toBe(1);
  });

  it('keeps the existing menu without --replace and does not need pictures', async () => {
    const result = await importMenu({ venueId: a.venueId, source: source() });
    expect(result.images).toEqual({ copied: 0, failed: 0 });
    expect(result.removed).toEqual({ categories: 0, items: 0 });
    expect(await MenuItem.countDocuments({ venueId: a.venueId })).toBe(4);
  });
});
