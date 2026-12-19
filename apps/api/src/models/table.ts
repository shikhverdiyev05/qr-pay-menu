import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { randomToken } from '../lib/crypto';
import { ref } from './fields';
import { tenantGuard } from './tenant-guard';

const tableSchema = new Schema(
  {
    venueId: ref('Venue'),
    name: { type: String, required: true, trim: true, maxlength: 50 },
    zone: { type: String, trim: true, maxlength: 50 },
    /** Random and replaceable. This goes into the QR code, never the table id. */
    qrToken: { type: String, required: true, unique: true, default: () => randomToken(24) },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
tableSchema.index({ venueId: 1, name: 1 }, { unique: true });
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
