import { EXPENSE_CATEGORIES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { money, ref } from './fields';
import { tenantGuard } from './tenant-guard';

/** Money the venue spends apart from ingredients, whose cost comes from the recipes. */
const expenseSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** The venue's local date, YYYY-MM-DD. */
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: money,
    note: { type: String, trim: true, maxlength: 200 },
    byUserId: ref('User'),
  },
  { timestamps: true },
);
expenseSchema.index({ venueId: 1, date: -1, createdAt: -1 });
expenseSchema.plugin(tenantGuard);

export type ExpenseDoc = HydratedDocument<InferSchemaType<typeof expenseSchema>>;
export const Expense = model('Expense', expenseSchema);
