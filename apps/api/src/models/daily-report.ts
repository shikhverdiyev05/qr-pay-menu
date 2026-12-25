import { Schema, model } from 'mongoose';
import { ref } from './fields';
import { tenantGuard } from './tenant-guard';

/** One e-mailed report per venue and day. The unique key keeps two servers from sending both. */
const dailyReportSchema = new Schema(
  {
    venueId: ref('Venue'),
    /** The venue's local date, YYYY-MM-DD. */
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    attempts: { type: Number, required: true, default: 0 },
    /** Someone is sending it until then. After a failure it is also the time of the next try. */
    lockedUntil: { type: Date, required: true },
    sentAt: Date,
  },
  { timestamps: true },
);
dailyReportSchema.index({ venueId: 1, day: -1 }, { unique: true });
dailyReportSchema.plugin(tenantGuard);

export const DailyReport = model('DailyReport', dailyReportSchema);
