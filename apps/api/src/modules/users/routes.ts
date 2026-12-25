import { assignableRoles, createUserSchema, objectIdSchema, type UserView } from '@qrpay/shared';
import { Router, type Request } from 'express';
import { Types, type UpdateQuery } from 'mongoose';
import { audit } from '../../lib/audit';
import { forbidden, notFound } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { forVenue } from '../../models/tenant-repository';
import { User, type UserData, type UserDoc } from '../../models/user';
import { Venue } from '../../models/venue';
import { revokeAllSessions } from '../auth/session';
import { endEmployment } from '../work/service';

const toView = (user: UserDoc): UserView => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  twoFactorEnabled: user.twoFactorEnabled,
  lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
});

export const usersRouter = Router();
usersRouter.use(authorize('user:manage'));

usersRouter.get('/', async (req, res) => {
  const users = await forVenue(User, tenantId(req)).find().sort({ name: 1 });
  ok(res, users.map(toView));
});

usersRouter.post('/', async (req, res) => {
  const { password, ...input } = createUserSchema.parse(req.body);
  if (!assignableRoles(currentUser(req).role).includes(input.role)) {
    throw forbidden('ROLE_NOT_ASSIGNABLE', 'You cannot assign this role');
  }
  const user = await forVenue(User, tenantId(req)).create({
    ...input,
    passwordHash: await hashPassword(password),
  });
  await audit(req, {
    action: 'user.created',
    targetType: 'User',
    targetId: user._id.toString(),
    changes: { role: user.role },
  });
  ok(res, toView(user), 201);
});

/** Changes a user of this venue whose role is below the role of the person asking. */
async function changeUser(req: Request, update: UpdateQuery<UserData>, action: string) {
  const id = objectIdSchema.parse(req.params.id);
  const user = await forVenue(User, tenantId(req)).findOneAndUpdate(
    { _id: id, role: { $in: [...assignableRoles(currentUser(req).role)] } },
    update,
  );
  if (!user) throw notFound('User not found');
  await revokeAllSessions(id);
  await audit(req, { action, targetType: 'User', targetId: id, changes: { name: user.name } });
  return toView(user);
}

/** Deactivates instead of deleting, so orders and audit entries keep their author. */
usersRouter.delete('/:id', async (req, res) => {
  const user = await changeUser(req, { $set: { isActive: false } }, 'user.deactivated');
  const venue = await Venue.findById(tenantId(req));
  if (venue) await endEmployment(venue, new Types.ObjectId(user.id), currentUser(req)._id);
  ok(res, user);
});

usersRouter.post('/:id/activate', async (req, res) => {
  ok(res, await changeUser(req, { $set: { isActive: true } }, 'user.activated'));
});

/** For a lost phone. The user sets 2FA up again at the next sign-in. */
usersRouter.post('/:id/reset-2fa', async (req, res) => {
  const update = { $set: { twoFactorEnabled: false }, $unset: { twoFactorSecretEncrypted: 1 } };
  ok(res, await changeUser(req, update, 'user.2fa_reset'));
});
