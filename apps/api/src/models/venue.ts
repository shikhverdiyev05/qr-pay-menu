import { CURRENCIES, LOCALES, PAYMENT_TYPES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const time = { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ } as const;

const workingHours = new Schema(
  { day: { type: Number, required: true, min: 0, max: 6 }, open: time, close: time },
  { _id: false },
);

const venueSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      match: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    },
    logoUrl: String,
    primaryColor: { type: String, match: /^#[0-9a-f]{6}$/i },
    address: { type: String, trim: true, maxlength: 300 },
    /** Shown on the venue's public site. */
    phone: { type: String, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    instagram: { type: String, trim: true, maxlength: 30 },
    about: { type: String, trim: true, maxlength: 1000 },
    /** Checked by the settings schema: an https Google Maps link. */
    mapUrl: { type: String, trim: true, maxlength: 500 },
    timezone: { type: String, required: true, default: 'Asia/Baku' },
    /**
     * Day 0 is Sunday. A closing time before the opening time means
     * after midnight, and equal times mean open around the clock.
     */
    workingHours: { type: [workingHours], required: true },
    currency: { type: String, enum: CURRENCIES, required: true, default: 'AZN' },
    /** Basis points: 1000 = 10%. */
    serviceFeeBps: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 10_000,
      validate: Number.isInteger,
    },
    paymentTypes: {
      type: [{ type: String, enum: PAYMENT_TYPES, required: true }],
      required: true,
      default: ['pos', 'cash'],
    },
    status: {
      type: String,
      enum: ['active', 'closed', 'suspended'],
      required: true,
      default: 'active',
    },
    /** The bonus programme. Off until the venue turns it on. */
    loyalty: {
      type: new Schema(
        {
          isActive: { type: Boolean, required: true },
          earnPercent: { type: Number, required: true, min: 1, max: 50 },
          maxSharePercent: { type: Number, required: true, min: 1, max: 99 },
        },
        { _id: false },
      ),
    },
    /** The e-mail after every day. Its figures are for the owner only. */
    dailyReport: {
      type: new Schema(
        {
          isActive: { type: Boolean, required: true },
          recipients: { type: [{ type: String, required: true }], required: true },
          locale: { type: String, enum: LOCALES, required: true },
          /** The first day to report, YYYY-MM-DD: the one it was turned on. */
          since: { type: String, required: true },
        },
        { _id: false },
      ),
    },
    /** Never returned unless selected explicitly. The private key is AES-256-GCM ciphertext. */
    paymentSettings: {
      type: new Schema(
        {
          provider: { type: String, enum: ['epoint'], required: true },
          publicKey: { type: String, required: true },
          privateKeyEncrypted: { type: String, required: true },
        },
        { _id: false },
      ),
      select: false,
    },
  },
  { timestamps: true },
);

export type VenueDoc = HydratedDocument<InferSchemaType<typeof venueSchema>>;
export const Venue = model('Venue', venueSchema);
