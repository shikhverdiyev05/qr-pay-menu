import { env } from './env';

// A phone on the same Wi-Fi opens the development site by the computer's private address.
const PRIVATE_HOST = /^http:\/\/(10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2,3}:3000$/;

export function isAllowedOrigin(origin: string): boolean {
  if (env.WEB_ORIGINS.includes(origin)) return true;
  return env.NODE_ENV === 'development' && PRIVATE_HOST.test(origin);
}
