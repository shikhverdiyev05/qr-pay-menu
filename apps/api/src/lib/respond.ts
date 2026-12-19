import type { ApiResponse } from '@qrpay/shared';
import type { Response } from 'express';

export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data, error: null } satisfies ApiResponse<T>);
}

export function fail(res: Response, status: number, code: string, message: string): void {
  res
    .status(status)
    .json({ success: false, data: null, error: { code, message } } satisfies ApiResponse<never>);
}
