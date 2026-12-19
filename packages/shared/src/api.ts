import type { Role } from './constants';

export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: { code: string; message: string } };

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  venueId: string | null;
  twoFactorEnabled: boolean;
  /** True when the role needs 2FA and it is not enabled yet: only the setup routes work. */
  twoFactorSetupRequired: boolean;
}
