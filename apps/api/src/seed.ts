import type { Allergen, Role } from '@qrpay/shared';
import mongoose from 'mongoose';
import { connectDb } from './config/db';
import { env, isProduction } from './config/env';
import { redis } from './config/redis';
import { randomToken } from './lib/crypto';
import { hashPassword } from './lib/password';
import { Category, MenuItem, Table, User, Venue } from './models';

const SLUG = 'demo-coffee';

type Name = [az: string, en: string, ru: string];
type Item = [name: Name, price: number, allergens?: Allergen[]];
const text = ([az, en, ru]: Name) => ({ az, en, ru });

const SIZES = {
  name: text(['Ölçü', 'Size', 'Размер']),
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: text(['Kiçik', 'Small', 'Маленький']), price: 0 },
    { name: text(['Orta', 'Medium', 'Средний']), price: 100 },
    { name: text(['Böyük', 'Large', 'Большой']), price: 200 },
  ],
};

const MENU: { name: Name; sizes?: boolean; items: Item[] }[] = [
  {
    name: ['İsti qəhvə', 'Hot coffee', 'Горячий кофе'],
    sizes: true,
    items: [
      [['Espresso', 'Espresso', 'Эспрессо'], 350],
      [['Amerikano', 'Americano', 'Американо'], 400],
      [['Kapuçino', 'Cappuccino', 'Капучино'], 550, ['milk']],
      [['Latte', 'Latte', 'Латте'], 600, ['milk']],
      [['Flat White', 'Flat White', 'Флэт уайт'], 600, ['milk']],
    ],
  },
  {
    name: ['Soyuq içkilər', 'Cold drinks', 'Холодные напитки'],
    sizes: true,
    items: [
      [['Buzlu latte', 'Iced latte', 'Айс латте'], 650, ['milk']],
      [['Cold Brew', 'Cold Brew', 'Колд брю'], 600],
      [['Buzlu amerikano', 'Iced americano', 'Айс американо'], 450],
      [['Ev limonadı', 'Homemade lemonade', 'Домашний лимонад'], 500],
      [['Mango smuzi', 'Mango smoothie', 'Смузи манго'], 750, ['milk']],
    ],
  },
  {
    name: ['Çay', 'Tea', 'Чай'],
    items: [
      [['Qara çay', 'Black tea', 'Чёрный чай'], 300],
      [['Yaşıl çay', 'Green tea', 'Зелёный чай'], 350],
      [['Kəklikotulu çay', 'Thyme tea', 'Чай с чабрецом'], 400],
      [['Çobanyastığı çayı', 'Chamomile tea', 'Ромашковый чай'], 400],
      [['Matça latte', 'Matcha latte', 'Матча латте'], 700, ['milk']],
    ],
  },
  {
    name: ['Desertlər', 'Desserts', 'Десерты'],
    items: [
      [['San Sebastian', 'San Sebastian', 'Сан-Себастьян'], 850, ['milk', 'eggs', 'gluten']],
      [['Tiramisu', 'Tiramisu', 'Тирамису'], 800, ['milk', 'eggs', 'gluten']],
      [
        ['Şokoladlı brauni', 'Chocolate brownie', 'Брауни'],
        600,
        ['milk', 'eggs', 'gluten', 'nuts'],
      ],
      [['Paxlava', 'Baklava', 'Пахлава'], 450, ['gluten', 'nuts', 'milk']],
      [['Kruassan', 'Croissant', 'Круассан'], 400, ['gluten', 'milk', 'eggs']],
    ],
  },
  {
    name: ['Səhər yeməyi və sendviç', 'Breakfast & sandwiches', 'Завтраки и сэндвичи'],
    items: [
      [['Avokadolu tost', 'Avocado toast', 'Тост с авокадо'], 950, ['gluten']],
      [['Omlet', 'Omelette', 'Омлет'], 700, ['eggs', 'milk']],
      [['Toyuqlu sendviç', 'Chicken sandwich', 'Сэндвич с курицей'], 890, ['gluten', 'mustard']],
      [['Pendirli tost', 'Grilled cheese', 'Тост с сыром'], 650, ['gluten', 'milk']],
      [['Qranola və qatıq', 'Granola with yoghurt', 'Гранола с йогуртом'], 750, ['milk', 'nuts']],
    ],
  },
];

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

  for (const [sortOrder, group] of MENU.entries()) {
    const category = await Category.create({ venueId, name: text(group.name), sortOrder });
    await MenuItem.create(
      group.items.map(([name, price, allergens = []], index) => ({
        venueId,
        categoryId: category._id,
        name: text(name),
        price,
        allergens,
        modifierGroups: group.sizes ? [SIZES] : [],
        sortOrder: index,
      })),
    );
  }

  console.log(`Venue "${venue.name}" created: 10 tables, 5 categories, 25 items.`);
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
