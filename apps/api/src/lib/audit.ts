import type { Request } from 'express';
import type { Types } from 'mongoose';
import { AuditLog } from '../models/audit-log';

interface AuditEntry {
  action: string;
  actorId?: Types.ObjectId | null;
  venueId?: Types.ObjectId | null;
  targetType?: string;
  targetId?: string;
  /** Pass chosen fields only, never a whole document or request body. */
  changes?: Record<string, unknown>;
}

export async function audit(req: Request, entry: AuditEntry): Promise<void> {
  await AuditLog.create({
    ...entry,
    actorId: entry.actorId ?? req.auth?.user._id ?? null,
    venueId: entry.venueId ?? req.venueId ?? req.auth?.user.venueId ?? null,
    ip: req.ip ?? '',
    userAgent: (req.get('user-agent') ?? '').slice(0, 300),
  });
}
