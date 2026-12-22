import mongoose from 'mongoose';
import { connectDb } from './config/db';
import { env } from './config/env';
import { Venue } from './models';
import { importMenu } from './modules/menu/import';

/**
 * pnpm menu:import --venue=<slug> [--source-db=coffee_shop] [--images=https://site] [--replace]
 *
 * Reads `categories` and `products` from the source database and copies them into the venue's
 * menu. The source is read only. MENU_SOURCE_URI points at another cluster; unset, the source is
 * a database beside this one, on the same connection.
 */
const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key = '', ...value] = arg.replace(/^--/, '').split('=');
    return [key, value.join('=') || 'true'] as const;
  }),
);
const slug = args.get('venue');
const sourceDb = args.get('source-db') ?? 'coffee_shop';
const imageBase = args.get('images');
if (!slug || slug === 'true') {
  throw new Error(
    'Usage: pnpm menu:import --venue=<slug> [--source-db=coffee_shop] [--images=URL]',
  );
}
if (imageBase && !/^https?:\/\//.test(imageBase))
  throw new Error('--images must be an http(s) URL');

// It writes to the menu, so a shared database needs an explicit yes, as the seed does.
const isLocal = /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)(:\d+)?\//.test(env.MONGODB_URI);
if (!isLocal && !args.has('remote')) {
  throw new Error('MONGODB_URI is not a local database. Add --remote if you really mean it');
}

await connectDb();
const external = process.env.MENU_SOURCE_URI
  ? await mongoose.createConnection(process.env.MENU_SOURCE_URI).asPromise()
  : undefined;
try {
  const target = mongoose.connection.name;
  if (target === sourceDb && !external)
    throw new Error('The source and the target are one database');
  const venue = await Venue.findOne({ slug });
  if (!venue) throw new Error(`No venue with the slug "${slug}"`);
  const source = (external ?? mongoose.connection).getClient().db(sourceDb);
  const result = await importMenu({
    venueId: venue._id,
    source,
    imageBase,
    replace: args.has('replace'),
    warn: (message) => console.warn(`warning: ${message}`),
  });
  console.log(`Menu of "${venue.name}" (database ${target}) imported from ${sourceDb}:`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await external?.close();
  await mongoose.disconnect();
}
