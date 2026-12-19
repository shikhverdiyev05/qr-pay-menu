import type { Aggregate, Query, Schema } from 'mongoose';

const GUARDED = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'countDocuments',
  'distinct',
] as const;

/**
 * Safety net for tenant isolation: a query on a tenant model that does not name a venue throws
 * instead of reading every venue's data. Code that really must cross venues (QR lookup, payment
 * callback) says so with the query option `crossTenant: true`.
 */
export function tenantGuard(schema: Schema): void {
  for (const operation of GUARDED) {
    schema.pre(
      operation,
      { query: true, document: false },
      function (this: Query<unknown, unknown>) {
        if ((this.getOptions() as { crossTenant?: boolean }).crossTenant === true) return;
        if (this.getFilter().venueId === undefined) {
          throw new Error(`Tenant guard: ${this.model.modelName}.${operation} without venueId`);
        }
      },
    );
  }
  schema.pre('aggregate', function (this: Aggregate<unknown>) {
    const first = this.pipeline()[0] as { $match?: { venueId?: unknown } } | undefined;
    if (first?.$match?.venueId === undefined) {
      throw new Error('Tenant guard: aggregate must start with a $match on venueId');
    }
  });
}
