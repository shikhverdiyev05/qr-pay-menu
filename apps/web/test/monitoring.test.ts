import { expect, it } from 'vitest';
import { scrubUrl } from '../lib/monitoring';

it('removes tokens from addresses before error reporting', () => {
  expect(scrubUrl('https://menu.example/t/Qx9aZ_3kLm0pRt7Vw2yB4cD6eF8gH1jK')).toBe(
    'https://menu.example/t/[token]',
  );
  expect(scrubUrl('https://menu.example/ru/t/abc?x=1')).toBe('https://menu.example/ru/t/[token]');
  expect(scrubUrl('https://menu.example/admin/reset-password#token=secret')).toBe(
    'https://menu.example/admin/reset-password',
  );
  expect(scrubUrl('/menu?q=latte')).toBe('/menu');
  expect(scrubUrl('/tables')).toBe('/tables');
});
