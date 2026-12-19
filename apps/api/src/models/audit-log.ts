import { Schema, model } from 'mongoose';

const auditLogSchema = new Schema(
  {
    /** Null for platform-level events. */
    venueId: { type: Schema.Types.ObjectId, ref: 'Venue', default: null },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true },
    targetType: String,
    targetId: String,
    changes: Schema.Types.Mixed,
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ venueId: 1, createdAt: -1 });

// Append-only: the application has no way to rewrite history.
for (const operation of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
] as const) {
  auditLogSchema.pre(operation, { query: true, document: false }, () => {
    throw new Error('Audit log is append-only');
  });
}

export const AuditLog = model('AuditLog', auditLogSchema);
