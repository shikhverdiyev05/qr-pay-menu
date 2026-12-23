import { Schema, model, type HydratedDocument, type InferSchemaType, type Types } from 'mongoose';
import { randomCode, randomToken } from '../lib/crypto';
import { ref } from './fields';
import { tenantGuard } from './tenant-guard';

const tableSchema = new Schema(
  {
    venueId: ref('Venue'),
    name: { type: String, required: true, trim: true, maxlength: 50 },
    zone: { type: String, trim: true, maxlength: 50 },
    /** Random and replaceable. The older QR address /t/<token>; printed codes keep working. */
    qrToken: { type: String, required: true, unique: true, default: () => randomToken(24) },
    /** The table number in the QR address /masa/<number>/<code>. Unique in the venue. */
    number: { type: Number, min: 1, max: 999, validate: Number.isInteger },
    /**
     * Random and replaceable, like the token. The number alone could be guessed, so an order from
     * outside the venue needs this code too.
     */
    code: { type: String, default: () => randomCode() },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
tableSchema.index({ venueId: 1, name: 1 }, { unique: true });
// Partial: tables made before numbers existed get theirs from the migration at start.
tableSchema.index(
  { venueId: 1, number: 1 },
  { unique: true, partialFilterExpression: { number: { $exists: true } } },
);
tableSchema.index(
  { code: 1 },
  { unique: true, partialFilterExpression: { code: { $exists: true } } },
);

/** A new table takes the number in its name ("Masa 7" is 7) when it is free, else the next one. */
tableSchema.pre('validate', async function () {
  if (this.number != null) return;
  const model = this.constructor as typeof Table;
  this.number = await freeTableNumber(model, this.venueId, this.name);
});

export async function freeTableNumber(
  model: typeof Table,
  venueId: Types.ObjectId,
  name: string,
): Promise<number> {
  const taken = new Set(
    (await model.find({ venueId, number: { $exists: true } }, { number: 1 })).map((t) => t.number),
  );
  const fromName = Number(/\d+/.exec(name)?.[0]);
  if (Number.isInteger(fromName) && fromName >= 1 && fromName <= 999 && !taken.has(fromName)) {
    return fromName;
  }
  let next = 1;
  while (taken.has(next)) next++;
  return next;
}
tableSchema.plugin(tenantGuard);

const tableSessionSchema = new Schema(
  {
    venueId: ref('Venue'),
    tableId: ref('Table'),
    tokenHash: { type: String, required: true, unique: true },
    status: { type: String, enum: ['active', 'closed'], required: true, default: 'active' },
    startedAt: { type: Date, required: true, default: () => new Date() },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
tableSessionSchema.index({ venueId: 1, tableId: 1, status: 1 });
tableSessionSchema.plugin(tenantGuard);

export type TableDoc = HydratedDocument<InferSchemaType<typeof tableSchema>>;
export const Table = model('Table', tableSchema);
export const TableSession = model('TableSession', tableSessionSchema);
