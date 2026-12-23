import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../config/env';

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/** Letters and digits that cannot be mistaken for each other when typed from a printed code. */
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
/** A short random code for an address, such as the table code in /masa/5/<code>. */
export const randomCode = (length = 6): string =>
  Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

/** For high-entropy random tokens only. Passwords go through argon2id. */
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('base64url');

export function safeEqual(a: string, b: string): boolean {
  // Comparing digests gives equal lengths, so the length does not leak either.
  return timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );
}

export const hmac = (secret: string, value: string): string =>
  createHmac('sha256', secret).update(value).digest('base64url');

/**
 * AES-256-GCM. `context` is authenticated but not stored, so a ciphertext copied to another
 * record or field does not decrypt.
 */
export function encrypt(plaintext: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', env.ENCRYPTION_KEY, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), body]
    .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
    .join('.');
}

export function decrypt(payload: string, context: string): string {
  const [version, iv, tag, body] = payload.split('.');
  if (version !== 'v1' || !iv || !tag || body === undefined) {
    throw new Error('Unsupported ciphertext format');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    env.ENCRYPTION_KEY,
    Buffer.from(iv, 'base64url'),
    { authTagLength: 16 },
  );
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(body, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
