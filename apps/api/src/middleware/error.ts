import { TransitionError } from '@qrpay/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { reportError } from '../lib/monitoring';
import { fail } from '../lib/respond';

export const notFoundHandler: RequestHandler = (_req, res) =>
  fail(res, 404, 'NOT_FOUND', 'Not found');

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) return fail(res, err.status, err.code, err.message);
  if (err instanceof TransitionError) return fail(res, 409, err.code, err.message);
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    const field = issue?.path.join('.');
    const message = issue?.message ?? 'Invalid input';
    return fail(res, 400, 'VALIDATION_ERROR', field ? `${field}: ${message}` : message);
  }

  const known = err as { code?: unknown; name?: string; type?: string };
  if (known.code === 11000) return fail(res, 409, 'ALREADY_EXISTS', 'This record already exists');
  if (known.name === 'VersionError') {
    return fail(res, 409, 'CONCURRENT_UPDATE', 'Changed by someone else. Reload and try again');
  }
  if (known.type === 'entity.too.large') {
    return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request is too large');
  }
  if (known.type === 'entity.parse.failed') {
    return fail(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
  }

  logger.error({ err, method: req.method, path: req.path }, 'unhandled error');
  reportError(err, { method: req.method, path: req.path });
  return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again');
};
