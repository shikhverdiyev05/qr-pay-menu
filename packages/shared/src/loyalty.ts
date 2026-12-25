/**
 * One form for a phone number, however it is typed: 050 123 45 67, 50 123 45 67 and
 * +994 50 123 45 67 are the same guest. Null when it cannot be a number.
 */
export function normalizePhone(text: string): string | null {
  const trimmed = text.trim();
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (!trimmed.startsWith('+')) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.length === 10 && digits.startsWith('0')) digits = `994${digits.slice(1)}`;
    else if (digits.length === 9) digits = `994${digits}`;
  }
  return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
}

/** The most bonus an order may take. `net` is its price after the discount, before the fee. */
export const bonusLimit = (net: number, sharePercent: number, balance: number): number =>
  Math.max(0, Math.min(balance, Math.floor((net * sharePercent) / 100)));

/** Rounds down, so small sums never earn more than their share. */
export const bonusEarned = (paid: number, earnPercent: number): number =>
  Math.floor((paid * earnPercent) / 100);
