import { describe, expect, it } from 'vitest';
import { bonusEarned, bonusLimit, normalizePhone } from '../src';

describe('loyalty', () => {
  it('writes every form of a number the same way', () => {
    for (const same of ['0501234567', '050 123-45-67', '501234567', '+994 (50) 123 45 67']) {
      expect(normalizePhone(same)).toBe('+994501234567');
    }
    expect(normalizePhone('+90 532 123 45 67')).toBe('+905321234567');
    for (const wrong of ['', '123', 'abc0501234567', '05012345678901234', '+']) {
      expect(normalizePhone(wrong)).toBeNull();
    }
  });

  it('never gives more than the share, the balance or a whole qəpik', () => {
    expect(bonusLimit(601, 50, 1000)).toBe(300);
    expect(bonusLimit(601, 50, 100)).toBe(100);
    expect(bonusLimit(601, 50, -20)).toBe(0);
    expect(bonusEarned(199, 5)).toBe(9);
  });
});
