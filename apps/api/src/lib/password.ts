import { hash, verify } from '@node-rs/argon2';

// The library default algorithm is argon2id. Cost follows the OWASP recommendation.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string): Promise<string> => hash(password, OPTIONS);

let dummyHash: Promise<string> | undefined;

/** Does the same work for an unknown user, so timing does not reveal which e-mails exist. */
export async function verifyPassword(stored: string | undefined, input: string): Promise<boolean> {
  dummyHash ??= hashPassword('no-such-user');
  const matches = await verify(stored ?? (await dummyHash), input);
  return stored !== undefined && matches;
}
