import { Schema } from 'mongoose';

/** Amount in minor units (qəpik). */
export const money = {
  type: Number,
  required: true,
  min: 0,
  validate: { validator: Number.isSafeInteger, message: '{PATH} must be an integer' },
} as const;

export const ref = (model: string) =>
  ({ type: Schema.Types.ObjectId, ref: model, required: true }) as const;

export const localized = new Schema(
  {
    az: { type: String, required: true, trim: true, maxlength: 1000 },
    en: { type: String, trim: true, maxlength: 1000 },
    ru: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false },
);
