import { PURCHASE_STATUSES, SUPPLIER_ENTRY_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ref } from './fields';
import { tenantGuard } from './tenant-guard';

const integer = {
  type: Number,
  validate: { validator: Number.isSafeInteger, message: '{PATH} must be an integer' },
} as const;

const supplierSchema = new Schema(
  {
    venueId: ref('Venue'),
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 30 },
    note: { type: String, trim: true, maxlength: 200 },
    /** Deleted suppliers stay, because past orders name them. */
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
supplierSchema.index(
  { venueId: 1, name: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
    collation: { locale: 'en', strength: 2 },
    name: 'supplier_name',
  },
);
supplierSchema.plugin(tenantGuard);

/** What the venue asked a supplier for, and what then arrived. */
const purchaseOrderSchema = new Schema(
  {
    venueId: ref('Venue'),
    supplierId: ref('Supplier'),
    status: { type: String, enum: PURCHASE_STATUSES, required: true, default: 'ordered' },
    lines: {
      type: [
        new Schema(
          {
            ingredientId: ref('Ingredient'),
            /** Asked for, in the unit of the ingredient. */
            quantity: { ...integer, required: true, min: 1 },
            /** Filled in when the goods arrive. */
            received: { ...integer, min: 0 },
            cost: { ...integer, min: 0 },
          },
          { _id: false },
        ),
      ],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    closedAt: Date,
  },
  { timestamps: true },
);
purchaseOrderSchema.index({ venueId: 1, status: 1, createdAt: -1 });
purchaseOrderSchema.index({ venueId: 1, supplierId: 1, status: 1 });
purchaseOrderSchema.plugin(tenantGuard);

/** Every change of what the venue owes a supplier, never edited. The debt is their sum. */
const supplierEntrySchema = new Schema(
  {
    venueId: ref('Venue'),
    supplierId: ref('Supplier'),
    type: { type: String, enum: SUPPLIER_ENTRY_TYPES, required: true },
    /** Qəpik. Positive when the debt grew. */
    amount: { ...integer, required: true },
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
supplierEntrySchema.index({ venueId: 1, supplierId: 1, createdAt: -1 });
supplierEntrySchema.plugin(tenantGuard);

export type SupplierDoc = HydratedDocument<InferSchemaType<typeof supplierSchema>>;
export const Supplier = model('Supplier', supplierSchema);
export type PurchaseOrderDoc = HydratedDocument<InferSchemaType<typeof purchaseOrderSchema>>;
export const PurchaseOrder = model('PurchaseOrder', purchaseOrderSchema);
export const SupplierEntry = model('SupplierEntry', supplierEntrySchema);
