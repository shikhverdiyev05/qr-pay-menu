import {
  bonusAdjustSchema,
  customerLookupSchema,
  customerQuerySchema,
  customerSchema,
  loyaltySettingsSchema,
  normalizePhone,
  objectIdSchema,
  pageQuerySchema,
  type BonusEntryView,
  type CustomerView,
  type LoyaltySettings,
  type Page,
} from '@qrpay/shared';
import { Router, type Request } from 'express';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { BonusEntry, Customer, User, Venue } from '../../models';
import { forVenue } from '../../models/tenant-repository';
import {
  adjustBonus,
  createCustomer,
  deleteCustomer,
  findCustomer,
  settingsOf,
  toCustomerView,
  updateCustomer,
} from './service';

const PAGE_SIZE = 50;
export const loyaltyRouter = Router();
const idOf = (req: Request) => objectIdSchema.parse(req.params.id);

async function findVenue(req: Request) {
  const venue = await Venue.findById(tenantId(req));
  if (!venue) throw notFound('Venue not found');
  return venue;
}

loyaltyRouter.get('/settings', authorize('loyalty:use'), async (req, res) => {
  ok<LoyaltySettings>(res, settingsOf(await findVenue(req)));
});

loyaltyRouter.put('/settings', authorize('loyalty:manage'), async (req, res) => {
  const input = loyaltySettingsSchema.parse(req.body);
  const venue = await findVenue(req);
  venue.set({ loyalty: input });
  await venue.save();
  await audit(req, {
    action: 'loyalty.updated',
    targetType: 'Venue',
    targetId: venue._id.toString(),
    changes: { ...input },
  });
  ok(res, settingsOf(venue));
});

/** By the whole number only, so the staff cannot browse the guests' contacts. */
loyaltyRouter.get('/lookup', authorize('loyalty:use'), async (req, res) => {
  const { phone } = customerLookupSchema.parse(req.query);
  const customer = await forVenue(Customer, tenantId(req)).findOne({ phone });
  ok<CustomerView | null>(res, customer ? toCustomerView(customer) : null);
});

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

loyaltyRouter.get('/customers', authorize('loyalty:manage'), async (req, res) => {
  const { page, search } = customerQuerySchema.parse(req.query);
  const digits = search?.replace(/\D/g, '').replace(/^0+/, '');
  const phone = search && normalizePhone(search);
  const filter = !search
    ? {}
    : phone
      ? { phone }
      : {
          $or: [
            { name: { $regex: escapeRegex(search), $options: 'i' } },
            ...(digits && digits.length >= 3 ? [{ phone: { $regex: digits } }] : []),
          ],
        };
  const found = await forVenue(Customer, tenantId(req))
    .find(filter)
    .sort({ lastVisitAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  ok<Page<CustomerView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: found.slice(0, PAGE_SIZE).map(toCustomerView),
  });
});

loyaltyRouter.post('/customers', authorize('loyalty:use'), async (req, res) => {
  const input = customerSchema.parse(req.body);
  ok(res, toCustomerView(await createCustomer(tenantId(req), input)), 201);
});

loyaltyRouter.put('/customers/:id', authorize('loyalty:manage'), async (req, res) => {
  const input = customerSchema.parse(req.body);
  ok(res, toCustomerView(await updateCustomer(tenantId(req), idOf(req), input)));
});

loyaltyRouter.delete('/customers/:id', authorize('loyalty:manage'), async (req, res) => {
  await deleteCustomer(tenantId(req), idOf(req));
  // Without the name and the number: the guest asked to be forgotten.
  await audit(req, { action: 'customer.deleted', targetType: 'Customer', targetId: idOf(req) });
  ok(res, null);
});

loyaltyRouter.post('/customers/:id/adjust', authorize('loyalty:manage'), async (req, res) => {
  const input = bonusAdjustSchema.parse(req.body);
  const customer = await adjustBonus(tenantId(req), idOf(req), input, currentUser(req)._id);
  await audit(req, {
    action: 'customer.bonus_adjusted',
    targetType: 'Customer',
    targetId: customer._id.toString(),
    changes: { bonus: input.amount, reason: input.note },
  });
  ok(res, toCustomerView(customer), 201);
});

loyaltyRouter.get('/customers/:id/entries', authorize('loyalty:manage'), async (req, res) => {
  const { page } = pageQuerySchema.parse(req.query);
  const customer = await findCustomer(tenantId(req), idOf(req));
  const found = await forVenue(BonusEntry, tenantId(req))
    .find({ customerId: customer._id })
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE + 1);
  const rows = found.slice(0, PAGE_SIZE);
  const users = await User.find({ _id: { $in: rows.map((e) => e.byUserId) } }, { name: 1 });
  const nameOf = new Map(users.map((u) => [u._id.toString(), u.name]));
  ok<Page<BonusEntryView>>(res, {
    hasMore: found.length > PAGE_SIZE,
    rows: rows.map((e) => ({
      id: e._id.toString(),
      type: e.type,
      amount: e.amount,
      balance: e.balance,
      orderNumber: e.orderNumber ?? null,
      note: e.note ?? null,
      by: nameOf.get(e.byUserId.toString()) ?? null,
      at: e.createdAt.toISOString(),
    })),
  });
});
