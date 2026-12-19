import type { Model, QueryFilter, Types, UpdateQuery } from 'mongoose';

/** Every operation is limited to one venue. `venueId` is applied last, so callers cannot override it. */
export function forVenue<T>(model: Model<T>, venueId: Types.ObjectId) {
  const scope = (filter: QueryFilter<T> = {}) => ({ ...filter, venueId }) as QueryFilter<T>;

  return {
    find: (filter?: QueryFilter<T>) => model.find(scope(filter)),
    findOne: (filter?: QueryFilter<T>) => model.findOne(scope(filter)),
    count: (filter?: QueryFilter<T>) => model.countDocuments(scope(filter)),
    create: (data: Partial<T>) => model.create({ ...data, venueId } as Partial<T>),
    /** Accepts `$` operators only and cannot move a document to another venue. */
    findOneAndUpdate: (filter: QueryFilter<T>, update: UpdateQuery<T>) => {
      for (const [operator, fields] of Object.entries(update)) {
        if (!operator.startsWith('$') || (fields && Object.hasOwn(fields as object, 'venueId'))) {
          throw new Error('Tenant repository: update may not replace a document or its venueId');
        }
      }
      return model.findOneAndUpdate(scope(filter), update, {
        returnDocument: 'after',
        runValidators: true,
      });
    },
    deleteOne: (filter: QueryFilter<T>) => model.deleteOne(scope(filter)),
  };
}
