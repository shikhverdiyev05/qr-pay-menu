import { Schema, model } from 'mongoose';

/**
 * Menu pictures and logos, already re-encoded to WebP. They live in the database so that every API
 * instance serves them and hosts without a persistent disk keep them across restarts.
 */
const imageSchema = new Schema(
  {
    /** The random file name in the public URL. */
    _id: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const Image = model('Image', imageSchema);
