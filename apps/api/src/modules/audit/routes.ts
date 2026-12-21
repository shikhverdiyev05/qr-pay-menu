import { pageQuerySchema, type AuditRow, type Page } from '@qrpay/shared';
import { Router } from 'express';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { AuditLog, User } from '../../models';
import { forVenue } from '../../models/tenant-repository';

const PAGE_SIZE = 50;
export const auditRouter = Router();

auditRouter.get('/', authorize('audit:read'), async (req, res) => {
  const { page } = pageQuerySchema.parse(req.query);
  const entries = await forVenue(AuditLog, tenantId(req))
    .find()
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const users = await User.find({ _id: { $in: entries.map((e) => e.actorId) } });
  const names = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<AuditRow>>(res, {
    hasMore: entries.length > PAGE_SIZE,
    rows: entries.slice(0, PAGE_SIZE).map((e) => ({
      id: e._id.toString(),
      action: e.action,
      actor: names.get(e.actorId?.toString() ?? '') ?? null,
      changes: (e.changes as Record<string, unknown> | undefined) ?? null,
      ip: e.ip,
      createdAt: e.createdAt.toISOString(),
    })),
  });
});
