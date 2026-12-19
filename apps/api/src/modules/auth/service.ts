import type { SessionUser } from '@qrpay/shared';
import type { Request } from 'express';
import { env } from '../../config/env';
import { audit } from '../../lib/audit';
import { hashToken, randomToken } from '../../lib/crypto';
import { AppError, unauthorized } from '../../lib/errors';
import { mailer } from '../../lib/mailer';
import { hashPassword, verifyPassword } from '../../lib/password';
import { User, type UserDoc } from '../../models/user';
import { revokeAllSessions, verifyTwoFactorChallenge } from './session';
import { consumeTwoFactorCode, needsTwoFactorSetup } from './two-factor';

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

// One answer for unknown e-mail, wrong password, inactive and locked account.
const badCredentials = () =>
  unauthorized(
    'INVALID_CREDENTIALS',
    'E-mail or password is wrong, or the account is temporarily locked',
  );

export const toSessionUser = (user: UserDoc): SessionUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  venueId: user.venueId?.toString() ?? null,
  twoFactorEnabled: user.twoFactorEnabled,
  twoFactorSetupRequired: needsTwoFactorSetup(user),
});

const isLocked = (user: UserDoc) => !!user.lockedUntil && user.lockedUntil.getTime() > Date.now();

async function recordFailure(req: Request, user: UserDoc): Promise<void> {
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $inc: { failedLogins: 1 } },
    { returnDocument: 'after' },
  ).select('+failedLogins');
  const locked = (updated?.failedLogins ?? 0) >= MAX_FAILED_LOGINS;
  if (locked) {
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } },
    );
  }
  await audit(req, {
    action: locked ? 'auth.account_locked' : 'auth.login_failed',
    actorId: user._id,
    venueId: user.venueId,
  });
}

/** Called only after every factor passed, so a known password cannot reset the 2FA attempts. */
export async function recordLogin(req: Request, user: UserDoc): Promise<void> {
  await User.updateOne(
    { _id: user._id },
    { $set: { failedLogins: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } },
  );
  await audit(req, { action: 'auth.login', actorId: user._id, venueId: user.venueId });
}

export async function checkPassword(req: Request, email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash +lockedUntil');
  const matches = await verifyPassword(user?.passwordHash, password);
  if (!user || !user.isActive || isLocked(user)) throw badCredentials();
  if (!matches) {
    await recordFailure(req, user);
    throw badCredentials();
  }
  return user;
}

export async function checkTwoFactor(req: Request, challengeToken: string, code: string) {
  const userId = await verifyTwoFactorChallenge(challengeToken);
  if (!userId) throw unauthorized('CHALLENGE_EXPIRED', 'Sign in again');
  const user = await User.findById(userId).select('+lockedUntil');
  if (!user?.isActive || !user.twoFactorEnabled || isLocked(user)) throw badCredentials();
  if (!(await consumeTwoFactorCode(userId, code))) {
    await recordFailure(req, user);
    throw unauthorized('INVALID_CODE', 'The code is wrong or was already used');
  }
  return user;
}

export async function requestPasswordReset(req: Request, email: string): Promise<void> {
  const token = randomToken();
  // A new request replaces the previous token.
  const user = await User.findOneAndUpdate(
    { email, isActive: true },
    {
      $set: {
        passwordReset: {
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
        },
      },
    },
  );
  if (!user) return;
  await audit(req, {
    action: 'auth.password_reset_requested',
    actorId: user._id,
    venueId: user.venueId,
  });
  // The token is in the fragment, so it reaches neither server logs nor the Referer header.
  await mailer.sendPasswordReset(
    user.email,
    `${env.WEB_ORIGINS[0]}/admin/reset-password#token=${token}`,
  );
}

export async function resetPassword(req: Request, token: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  // Finding and removing the token in one step makes it single-use.
  const user = await User.findOneAndUpdate(
    {
      isActive: true,
      'passwordReset.tokenHash': hashToken(token),
      'passwordReset.expiresAt': { $gt: new Date() },
    },
    {
      $set: { passwordHash, failedLogins: 0 },
      $unset: { passwordReset: 1, lockedUntil: 1 },
    },
  );
  if (!user) throw new AppError(400, 'INVALID_RESET_TOKEN', 'The link is invalid or has expired');
  await revokeAllSessions(user._id.toString());
  await audit(req, { action: 'auth.password_reset', actorId: user._id, venueId: user.venueId });
}
