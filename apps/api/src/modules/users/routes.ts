import { assignableRoles, createUserSchema, objectIdSchema } from '@qrpay/shared';
import { Router } from 'express';
import { audit } from '../../lib/audit';
import { forbidden, notFound } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { ok } from '../../lib/respond';
import { authorize, currentUser, tenantId } from '../../middleware/auth';
import { forVenue } from '../../models/tenant-repository';
import { User, type UserDoc } from '../../models/user';
import { revokeAllSessions } from '../auth/session';

const toView = (user: UserDoc) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt ?? null,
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

/** Deactivates instead of deleting, so orders and audit entries keep their author. */
usersRouter.delete('/:id', async (req, res) => {
  const id = objectIdSchema.parse(req.params.id);
  const user = await forVenue(User, tenantId(req)).findOneAndUpdate(
    { _id: id, role: { $in: [...assignableRoles(currentUser(req).role)] } },
    { $set: { isActive: false } },
  );
  if (!user) throw notFound('User not found');
  await revokeAllSessions(id);
  await audit(req, { action: 'user.deactivated', targetType: 'User', targetId: id });
  ok(res, toView(user));
});
