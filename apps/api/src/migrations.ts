import { randomCode } from './lib/crypto';
import { logger } from './lib/logger';
import { Table, freeTableNumber } from './models/table';

/**
 * Tables made before the /masa/<number>/<code> address get a number and a code. Runs before the
 * indexes are built, on every start, and does nothing once every table has both.
 */
export async function backfillTableAddresses(): Promise<number> {
  const missing = await Table.find({
    $or: [{ number: { $exists: false } }, { code: { $exists: false } }],
  })
    .sort({ venueId: 1, name: 1 })
    .collation({ locale: 'en', numericOrdering: true })
    .setOptions({ crossTenant: true })
    // Raw documents: a hydrated one would show the schema's default code as if it were stored.
    .lean();
  for (const table of missing) {
    const set: { number?: number; code?: string } = {};
    if (table.number == null) set.number = await freeTableNumber(Table, table.venueId, table.name);
    if (!table.code) set.code = randomCode();
    await Table.updateOne({ _id: table._id, venueId: table.venueId }, { $set: set });
  }
  if (missing.length > 0) logger.info(`table addresses added to ${missing.length} tables`);
  return missing.length;
}
