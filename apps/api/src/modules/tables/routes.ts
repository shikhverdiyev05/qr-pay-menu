import { objectIdSchema, tableSchema, type TableView } from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { randomCode, randomToken } from '../../lib/crypto';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, tenantId } from '../../middleware/auth';
import { Table, TableSession, type TableDoc } from '../../models';
import { forVenue } from '../../models/tenant-repository';

const toView = (table: TableDoc): TableView => ({
  id: table._id.toString(),
  name: table.name,
  zone: table.zone ?? null,
  isActive: table.isActive,
  qrToken: table.qrToken,
  number: table.number ?? 0,
  code: table.code ?? '',
});

export const tablesRouter = Router();
tablesRouter.use(authorize('table:manage'));

tablesRouter.get('/', async (req, res) => {
  const tables = await forVenue(Table, tenantId(req))
    .find()
    .sort({ number: 1, name: 1 })
    .collation({ locale: 'en', numericOrdering: true });
  ok(res, tables.map(toView));
});

tablesRouter.post('/', async (req, res) => {
  const table = await Table.create({ ...tableSchema.parse(req.body), venueId: tenantId(req) });
  ok(res, toView(table), 201);
});

tablesRouter.put('/:id', async (req, res) => {
  const table = await forVenue(Table, tenantId(req)).findOneAndUpdate(
    { _id: objectIdSchema.parse(req.params.id) },
    { $set: tableSchema.parse(req.body) },
  );
  if (!table) throw notFound('Table not found');
  ok(res, toView(table));
});

/** Makes the printed code useless and signs out every phone that used it. */
tablesRouter.post('/:id/rotate', async (req, res) => {
  const venueId = tenantId(req);
  const id = objectIdSchema.parse(req.params.id);
  const table = await forVenue(Table, venueId).findOneAndUpdate(
    { _id: id },
    { $set: { qrToken: randomToken(24), code: randomCode() } },
  );
  if (!table) throw notFound('Table not found');
  await TableSession.updateMany(
    { venueId, tableId: table._id, status: 'active' },
    { $set: { status: 'closed' } },
  );
  await audit(req, {
    action: 'table.qr_rotated',
    targetType: 'Table',
    targetId: id,
    changes: { name: table.name },
  });
  ok(res, toView(table));
});
