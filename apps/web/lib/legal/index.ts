import type { Locale } from '@qrpay/shared';
import { az } from './az';
import { en } from './en';
import { ru } from './ru';
import type { LegalDocs } from './slugs';

/** Templates. A lawyer must review them and the [PLACEHOLDERS] must be filled in before launch. */
export const LEGAL: Record<Locale, LegalDocs> = { az, en, ru };
