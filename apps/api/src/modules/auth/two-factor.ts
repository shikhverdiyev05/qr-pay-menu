import { TWO_FACTOR_REQUIRED_ROLES, type Role } from '@qrpay/shared';
import { Secret, TOTP } from 'otpauth';
import { decrypt, encrypt } from '../../lib/crypto';
import { User } from '../../models/user';

const PERIOD_S = 30;
const context = (userId: string) => `user:${userId}:totp`;

const totpFor = (secret: string, label = '') =>
  new TOTP({ issuer: 'QR Pay Menu', label, secret: Secret.fromBase32(secret), period: PERIOD_S });

export const needsTwoFactorSetup = (user: { role: Role; twoFactorEnabled: boolean }): boolean =>
  TWO_FACTOR_REQUIRED_ROLES.includes(user.role) && !user.twoFactorEnabled;

export function createTwoFactorSecret(userId: string, email: string) {
  const secret = new Secret({ size: 20 }).base32;
  return {
    secret,
    uri: totpFor(secret, email).toString(),
    encrypted: encrypt(secret, context(userId)),
  };
}

/** Checks the code and marks its time step as used in one atomic write, so it works only once. */
export async function consumeTwoFactorCode(userId: string, code: string): Promise<boolean> {
  const user = await User.findById(userId).select('+twoFactorSecretEncrypted');
  if (!user?.twoFactorSecretEncrypted) return false;
  const totp = totpFor(decrypt(user.twoFactorSecretEncrypted, context(userId)));
  const now = Date.now();
  const delta = totp.validate({ token: code, window: 1, timestamp: now });
  if (delta === null) return false;
  const step = Math.floor(now / 1000 / PERIOD_S) + delta;
  const { modifiedCount } = await User.updateOne(
    { _id: userId, twoFactorLastStep: { $lt: step } },
    { $set: { twoFactorLastStep: step } },
  );
  return modifiedCount === 1;
}
