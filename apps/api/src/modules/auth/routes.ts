import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  twoFactorEnableSchema,
  twoFactorLoginSchema,
} from '@qrpay/shared';
import { Router, type Request, type Response } from 'express';
import { audit } from '../../lib/audit';
import { readCookie } from '../../lib/cookies';
import { AppError, conflict, unauthorized } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { ok } from '../../lib/respond';
import { assertCsrf, currentUser, requireAuth } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rate-limit';
import { User, type UserDoc } from '../../models/user';
import { COOKIES, clearAuthCookies, setAccessCookies, setRefreshCookie } from './cookies';
import {
  checkPassword,
  checkTwoFactor,
  recordLogin,
  requestPasswordReset,
  resetPassword,
  toSessionUser,
} from './service';
import {
  createSession,
  parseRefreshToken,
  revokeSession,
  rotateSession,
  signAccessToken,
  signTwoFactorChallenge,
} from './session';
import { consumeTwoFactorCode, createTwoFactorSecret } from './two-factor';

const MINUTE = 60;
const loginLimit = rateLimit({ name: 'login', points: 20, duration: 15 * MINUTE });
const refreshLimit = rateLimit({ name: 'refresh', points: 60, duration: 15 * MINUTE });
const resetLimit = rateLimit({ name: 'pwreset', points: 5, duration: 60 * MINUTE });

export const authRouter = Router();

async function startSession(req: Request, res: Response, user: UserDoc) {
  const userId = user._id.toString();
  const { sessionId, refreshToken } = await createSession(userId);
  setAccessCookies(res, await signAccessToken(userId, sessionId), sessionId);
  setRefreshCookie(res, refreshToken);
  await recordLogin(req, user);
  ok(res, { twoFactorRequired: false, user: toSessionUser(user) });
}

authRouter.post('/login', loginLimit, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await checkPassword(req, email, password);
  if (user.twoFactorEnabled) {
    const challengeToken = await signTwoFactorChallenge(user._id.toString());
    return ok(res, { twoFactorRequired: true, challengeToken });
  }
  await startSession(req, res, user);
});

authRouter.post('/login/2fa', loginLimit, async (req, res) => {
  const { challengeToken, code } = twoFactorLoginSchema.parse(req.body);
  await startSession(req, res, await checkTwoFactor(req, challengeToken, code));
});

authRouter.post('/refresh', refreshLimit, async (req, res) => {
  const token = parseRefreshToken(readCookie(req, COOKIES.refresh));
  if (!token) throw unauthorized();
  assertCsrf(req, token.sessionId);

  const result = await rotateSession(token.sessionId, token.secret);
  if (result.status !== 'ok') {
    if (result.status === 'reuse') {
      logger.warn('refresh token reuse detected, session revoked');
      await audit(req, { action: 'auth.refresh_reuse' });
    }
    clearAuthCookies(res);
    throw unauthorized();
  }
  const user = await User.findById(result.userId);
  if (!user?.isActive) {
    await revokeSession(token.sessionId);
    clearAuthCookies(res);
    throw unauthorized();
  }
  setAccessCookies(res, await signAccessToken(result.userId, token.sessionId), token.sessionId);
  if (result.refreshToken) setRefreshCookie(res, result.refreshToken);
  ok(res, { user: toSessionUser(user) });
});

authRouter.post('/logout', requireAuth, async (req, res) => {
  if (req.auth) await revokeSession(req.auth.sessionId);
  await audit(req, { action: 'auth.logout' });
  clearAuthCookies(res);
  ok(res, null);
});

authRouter.get('/me', requireAuth, (req, res) => {
  ok(res, { user: toSessionUser(currentUser(req)) });
});

authRouter.post('/password/forgot', resetLimit, (req, res) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  // Not awaited: the answer and its timing are the same whether or not the account exists.
  requestPasswordReset(req, email).catch((err: unknown) =>
    logger.error({ err }, 'password reset request failed'),
  );
  ok(res, null, 202);
});

authRouter.post('/password/reset', resetLimit, async (req, res) => {
  const { token, password } = resetPasswordSchema.parse(req.body);
  await resetPassword(req, token, password);
  ok(res, null);
});

authRouter.post('/2fa/setup', requireAuth, loginLimit, async (req, res) => {
  const user = currentUser(req);
  const { secret, uri, encrypted } = createTwoFactorSecret(user._id.toString(), user.email);
  // The condition keeps an active secret from being replaced by a stolen session.
  const { matchedCount } = await User.updateOne(
    { _id: user._id, twoFactorEnabled: false },
    { $set: { twoFactorSecretEncrypted: encrypted } },
  );
  if (matchedCount === 0) {
    throw conflict('TWO_FACTOR_ALREADY_ENABLED', 'Two-factor authentication is already on');
  }
  res.set('Cache-Control', 'no-store');
  ok(res, { secret, uri });
});

authRouter.post('/2fa/enable', requireAuth, loginLimit, async (req, res) => {
  const { code } = twoFactorEnableSchema.parse(req.body);
  const user = currentUser(req);
  if (user.twoFactorEnabled) {
    throw conflict('TWO_FACTOR_ALREADY_ENABLED', 'Two-factor authentication is already on');
  }
  if (!(await consumeTwoFactorCode(user._id.toString(), code))) {
    throw new AppError(400, 'INVALID_CODE', 'The code is wrong or was already used');
  }
  await User.updateOne({ _id: user._id }, { $set: { twoFactorEnabled: true } });
  await audit(req, { action: 'auth.2fa_enabled' });
  ok(res, null);
});
