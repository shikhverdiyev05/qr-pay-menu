import type { RequestHandler } from 'express';
import { isAllowedOrigin } from '../config/origins';
import { AppError, forbidden } from '../lib/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const isSafeMethod = (method: string): boolean => SAFE_METHODS.has(method);

/** Browsers send Origin on every unsafe request. Covers login, where no CSRF token exists yet. */
export const checkOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (!isSafeMethod(req.method) && origin !== undefined && !isAllowedOrigin(origin)) {
    throw forbidden('ORIGIN_NOT_ALLOWED', 'Request origin is not allowed');
  }
  next();
};

/** Second line of defence against NoSQL injection, after the strict Zod schemas. */
export const rejectOperatorKeys: RequestHandler = (req, _res, next) => {
  if (hasOperatorKey(req.body)) {
    throw new AppError(400, 'INVALID_KEY', 'Request contains a forbidden key');
  }
  next();
};

function hasOperatorKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasOperatorKey);
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, child]) => key.startsWith('$') || key.includes('.') || hasOperatorKey(child),
  );
}
