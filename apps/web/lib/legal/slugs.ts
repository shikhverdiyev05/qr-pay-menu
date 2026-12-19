export const LEGAL_SLUGS = [
  'privacy',
  'terms',
  'refund',
  'payment-security',
  'cookies',
  'about',
] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];
/** Sections of one document: a heading and its text. */
export type LegalDocs = Record<LegalSlug, [heading: string, text: string][]>;
