import { ROLES } from '@qrpay/shared';
import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    /** Null only for super_admin. */
    venueId: {
      type: Schema.Types.ObjectId,
      ref: 'Venue',
      default: null,
      validate: {
        validator(this: unknown, value: unknown) {
          // Update validators have no document; role and venue are only set on creation.
          const role = (this as { role?: string }).role;
          return role === undefined || (role === 'super_admin') === (value === null);
        },
        message: 'Every user except super_admin belongs to a venue',
      },
    },
    isActive: { type: Boolean, required: true, default: true },
    twoFactorEnabled: { type: Boolean, required: true, default: false },
    twoFactorSecretEncrypted: { type: String, select: false },
    /** Last accepted TOTP time step, so a code cannot be used twice. */
    twoFactorLastStep: { type: Number, required: true, default: 0, select: false },
    failedLogins: { type: Number, required: true, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    passwordReset: {
      type: new Schema(
        { tokenHash: { type: String, required: true }, expiresAt: { type: Date, required: true } },
        { _id: false },
      ),
      select: false,
    },
    lastLoginAt: Date,
  },
  { timestamps: true },
);
userSchema.index({ venueId: 1, role: 1 });
userSchema.index({ 'passwordReset.tokenHash': 1 }, { sparse: true });

export type UserData = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserData>;
export const User = model('User', userSchema);
